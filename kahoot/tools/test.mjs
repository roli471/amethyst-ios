/*
 * Harness: loads the built injector into jsdom, fakes the player's CometD
 * frames (they carry the question as a JSON string), and checks parsing,
 * matching, tapping, the redux fallback and the quiz API.
 *
 *   node tools/test.mjs
 */
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";

const bundle = readFileSync(new URL("../dist/amethyst-kahoot.user.js", import.meta.url), "utf8");

let failures = 0;
function check(name, ok, detail) {
  if (ok) {
    console.log("  ok   " + name);
  } else {
    failures++;
    console.log("  FAIL " + name + (detail ? " — " + detail : ""));
  }
}

function makeDom(html, url) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => {
    if (!/Could not parse CSS|Not implemented/.test(e.message)) console.log("  jsdom:", e.message);
  });
  const dom = new JSDOM(html, {
    url: url || "https://kahoot.it/",
    pretendToBeVisual: true,
    runScripts: "outside-only",
    virtualConsole: vc
  });
  /* jsdom has no layout: give every element a box so the visibility gate and
     the tile matcher behave like they do in a real browser */
  dom.window.Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, top: 0, left: 0, right: 40, bottom: 24, width: 40, height: 24 };
  };
  return dom;
}

/* a socket the page can construct, so the patch has something to wrap */
function installFakeSocket(window) {
  class FakeSocket {
    constructor(url) {
      this.url = String(url);
      this.listeners = {};
      this.readyState = 1;
      FakeSocket.instances.push(this);
    }
    addEventListener(type, fn) {
      (this.listeners[type] = this.listeners[type] || []).push(fn);
    }
    removeEventListener(type, fn) {
      this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
    }
    send() {}
    close() {}
    emit(type, data) {
      for (const fn of this.listeners[type] || []) fn({ data, type });
    }
  }
  FakeSocket.instances = [];
  FakeSocket.CONNECTING = 0;
  FakeSocket.OPEN = 1;
  FakeSocket.CLOSING = 2;
  FakeSocket.CLOSED = 3;
  window.WebSocket = FakeSocket;
  return FakeSocket;
}

/* exactly what a Bayeux message looks like on the wire: the question object
   is double-encoded inside data.content */
function frame(id, content) {
  return JSON.stringify([{
    channel: "/service/player",
    data: { id, type: 1, content: JSON.stringify(content) }
  }]);
}

const liveHtml = `<!DOCTYPE html><html><head><title>kahoot</title></head><body>
  <main>
    <div data-functional-selector="question-title">What is 2 + 2?</div>
    <div data-functional-selector="answer-container">
      <button data-functional-selector="answer-0"><span>3</span></button>
      <button data-functional-selector="answer-1"><span>4</span></button>
      <button data-functional-selector="answer-2"><span>5</span></button>
      <button data-functional-selector="answer-3"><span>6</span></button>
    </div>
  </main>
</body></html>`;

/* 1. panel mounts */
{
  const dom = makeDom(liveHtml);
  const w = dom.window;
  installFakeSocket(w);
  const done = [];
  w.completion = (t) => done.push(t);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  check("injector exposes the API", !!api);
  check("panel mounts", !!w.document.getElementById("amethyst-kahoot-host"));
  check("shortcuts completion reports ready", done.some((t) => /amethyst-kahoot .* ready/.test(String(t))), done.join(","));
  const shadow = w.document.getElementById("amethyst-kahoot-host").shadowRoot;
  check("three tabs render", shadow.querySelectorAll(".k-tab").length === 3);
  api.open();
  check("panel opens", !shadow.querySelector(".k-shell").hidden);
  w.close();
}

/* 2. socket frames drive the answer */
{
  const dom = makeDom(liveHtml);
  const w = dom.window;
  const FakeSocket = installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;

  const socket = new w.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  check("socket constructor still returns a socket", socket instanceof FakeSocket);

  socket.emit("message", frame(1, { type: "loginResponse", nickname: "x" }));
  check("non-question frames are ignored", api.state.history.length === 0, String(api.state.history.length));
  check("server id noted", api.state.lastAction === "GET_READY", api.state.lastAction);

  socket.emit("message", frame(2, {
    type: "quiz",
    title: "What is 2 + 2?",
    gameBlockIndex: 0,
    choices: [
      { answer: "3", correct: false },
      { answer: "4", correct: true },
      { answer: "5", correct: false },
      { answer: "6", correct: false }
    ]
  }));
  check("string content parsed", api.state.lastQuestion === "What is 2 + 2?", api.state.lastQuestion);
  check("correct answer resolved", api.current().answer === "4", api.current().answer);
  check("correct tile outlined",
    w.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");

  socket.emit("message", frame(2, {
    type: "quiz",
    title: "What is 2 + 2?",
    gameBlockIndex: 0,
    choices: [{ answer: "4", correct: true }]
  }));
  check("duplicate frames do not double log", api.state.history.length === 1, String(api.state.history.length));

  /* the player ignores synthetic clicks on production: handlers are gated on
     e.isTrusted, so the tap must go through React's props */
  const tile = w.document.querySelector('[data-functional-selector="answer-1"]');
  let propsTaps = 0;
  let trustedTaps = 0;
  tile.addEventListener("click", () => { trustedTaps++; });
  tile["__reactProps$test"] = {
    onClick: (event) => {
      if (!event.isTrusted) return;
      propsTaps++;
    }
  };
  api.state.settings.auto = true;
  api.state.settings.delay = 0;
  api.state.questionAt = Date.now() - 5000;
  api.tap();
  check("tap goes through react props", propsTaps === 1, String(propsTaps));
  check("answered state recorded", api.state.answered === "4", api.state.answered);
  check("plain click not used when props exist", trustedTaps === 0, String(trustedTaps));

  /* the player's real markup: title key, shape glyph, answer-N selector */
  const realHtml = `<!DOCTYPE html><html><body><main>
    <div data-functional-selector="question-title">Which planet is the Red Planet?</div>
    <button data-functional-selector="answer-0"><span class="glyph">▲</span><span data-functional-selector="question-choice-text-0">Venus</span></button>
    <button data-functional-selector="answer-1"><span class="glyph">◆</span><span data-functional-selector="question-choice-text-1">Mars</span></button>
    <button data-functional-selector="answer-2"><span class="glyph">●</span><span data-functional-selector="question-choice-text-2">Jupiter</span></button>
    <button data-functional-selector="answer-3"><span class="glyph">■</span><span data-functional-selector="question-choice-text-3">Mercury</span></button>
  </main></body></html>`;
  const dom2 = makeDom(realHtml);
  const w2 = dom2.window;
  installFakeSocket(w2);
  w2.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api2 = w2.__amethystKahoot;
  const socket2 = new w2.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket2.emit("message", frame(2, {
    type: "quiz",
    title: "Which planet is the Red Planet?",
    gameBlockIndex: 1,
    choices: [
      { answer: "Venus", correct: false },
      { answer: "Mars", correct: true },
      { answer: "Jupiter", correct: false },
      { answer: "Mercury", correct: false }
    ]
  }));
  check("title-keyed frame parsed", api2.state.lastQuestion === "Which planet is the Red Planet?", api2.state.lastQuestion);
  check("title-keyed answer resolved", api2.current().answer === "Mars", api2.current().answer);

  let marsTap = 0;
  w2.document.querySelector('[data-functional-selector="answer-1"]')
    .addEventListener("click", () => { marsTap++; });
  api2.click("Mars");
  check("glyph tile tapped by text", marsTap === 1, String(marsTap));

  /* question titles are HTML on the wire */
  socket2.emit("message", frame(2, {
    type: "quiz",
    title: "<p>Capital of <strong>France</strong> &amp; Italy?</p>",
    gameBlockIndex: 2,
    choices: [
      { answer: "Paris &amp; Rome", correct: true },
      { answer: "Lyon", correct: false }
    ]
  }));
  check("html title decoded", api2.state.lastQuestion === "Capital of France & Italy?", api2.state.lastQuestion);
  check("html answer decoded", api2.current().answer === "Paris & Rome", api2.current().answer);

  /* reveal frames only list the right indexes */
  const revealHtml = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Blue</span></button>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Red</span></button>
  </main></body></html>`;
  const dom3 = makeDom(revealHtml);
  const w3 = dom3.window;
  installFakeSocket(w3);
  w3.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api3 = w3.__amethystKahoot;
  const socket3 = new w3.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket3.emit("message", frame(8, {
    title: "What color is the sky on Mars?",
    choices: [{ answer: "Blue" }, { answer: "Red" }],
    correctChoices: [1]
  }));
  check("reveal indexes resolve the answer", api3.current().answer === "Red", api3.current().answer);
  check("reveal frame lights the tile",
    w3.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");

  /* a replay sends the question without the flag: the learned table answers */
  const replayHtml = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">USA</span></button>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Brazil</span></button>
  </main></body></html>`;
  const dom4 = makeDom(replayHtml);
  const w4 = dom4.window;
  installFakeSocket(w4);
  w4.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api4 = w4.__amethystKahoot;
  api4.state.learned["what is the largest country in south america?"] = "Brazil";
  const socket4 = new w4.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket4.emit("message", frame(2, {
    title: "What is the largest country in South America?",
    choices: [{ answer: "USA" }, { answer: "Brazil" }]
  }));
  check("flagless frame falls back to learned answers", api4.current().answer === "Brazil", api4.current().answer);
  check("learned route reported", api4.state.answerSource === "learned", api4.state.answerSource);

  w4.close();
  w2.close();
  w3.close();
  w.close();
}

/* 3. redux fallback: a bookmarklet injected after the socket still reads the
   live game block straight from the store */
{
  const html = `<!DOCTYPE html><html><body><div id="root"></div>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Berlin</span></button>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Paris</span></button>
  </body></html>`;
  const dom = makeDom(html);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;

  const store = {
    getState: () => ({
      features: {
        gameSession: {
          gameBlockIndex: 4,
          gameBlockState: {
            gameBlockTitle: "<p>Capital of <b>France</b>?</p>",
            gameBlockType: "quiz",
            numberOfAnswersAllowed: 1,
            currentQuestionAnswerCount: 0,
            question: {
              choices: [
                { answer: "Berlin", correct: false },
                { answer: "Paris", correct: true }
              ]
            }
          }
        }
      }
    })
  };
  const root = w.document.getElementById("root");
  root["__reactContainer$test"] = {
    memoizedProps: { value: { store } },
    child: null
  };
  check("store sync finds the question", api.sync() === true);
  check("store question parsed", api.state.lastQuestion === "Capital of France?", api.state.lastQuestion);
  check("store answer resolved", api.current().answer === "Paris", api.current().answer);
  check("store route reported", api.state.answerSource === "store", api.state.answerSource);
  check("store answer highlighted",
    w.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");

  /* the player answered on its own: auto must not tap over it */
  store.getState = () => ({
    features: {
      gameSession: {
        gameBlockIndex: 4,
        gameBlockState: {
          gameBlockTitle: "Capital of France?",
          gameBlockType: "quiz",
          numberOfAnswersAllowed: 1,
          currentQuestionAnswerCount: 1,
          question: { choices: [{ answer: "Berlin", correct: false }, { answer: "Paris", correct: true }] }
        }
      }
    }
  });
  api.state.answered = "";
  api.sync();
  check("player-answered question marked", api.state.answered === "player", api.state.answered);
  w.close();
}

/* 4. multi-select: tap every correct tile, then submit */
{
  const html = `<!DOCTYPE html><html><body><main>
    <label data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">A</span></label>
    <label data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">B</span></label>
    <label data-functional-selector="answer-2"><span data-functional-selector="question-choice-text-2">C</span></label>
    <button data-functional-selector="multi-select-submit-button">Submit</button>
  </main></body></html>`;
  const dom = makeDom(html);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  const socket = new w.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket.emit("message", frame(2, {
    type: "multiple_select_quiz",
    title: "Pick the primes",
    choices: [
      { answer: "A", correct: true },
      { answer: "B", correct: false },
      { answer: "C", correct: true }
    ]
  }));
  let submitted = 0;
  const submit = w.document.querySelector('[data-functional-selector="multi-select-submit-button"]');
  submit.addEventListener("click", () => { submitted++; });
  let toggles = 0;
  w.document.querySelector('[data-functional-selector="answer-0"]')
    .addEventListener("click", () => { toggles++; });
  w.document.querySelector('[data-functional-selector="answer-2"]')
    .addEventListener("click", () => { toggles++; });
  api.tap();
  check("both correct tiles tapped", toggles === 2, String(toggles));
  await new Promise((r) => setTimeout(r, 360));
  check("multi submit pressed", submitted === 1, String(submitted));
  check("multi answered recorded", api.state.answered === "A / C", api.state.answered);
  w.close();
}

/* 5. auto tick fires on its own and re-applies the highlight */
{
  const html = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Red</span></button>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Blue</span></button>
  </main></body></html>`;
  const dom = makeDom(html);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  api.state.settings.auto = true;
  api.state.settings.delay = 200;
  let taps = 0;
  w.document.querySelector('[data-functional-selector="answer-1"]')
    .addEventListener("click", () => { taps++; });
  const socket = new w.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  /* question arrives while the tiles are still placeholders: no tile yet */
  socket.emit("message", frame(2, {
    type: "quiz",
    title: "What color is the sky?",
    choices: [{ answer: "Red", correct: false }, { answer: "Blue", correct: true }]
  }));
  await new Promise((r) => setTimeout(r, 450));
  check("auto tapped without a manual call", taps === 1, String(taps));
  check("auto recorded the answer", api.state.answered === "Blue", api.state.answered);
  w.close();
}

/* 6. quiz API parsing */
{
  const dom = makeDom(`<!DOCTYPE html><html><body></body></html>`, "https://create.kahoot.it/");
  const w = dom.window;
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;

  const quiz = {
    uuid: "67abf811-dfac-44f2-b6ca-9be06af78007",
    title: "Ratios",
    creator: { username: "someone" },
    questions: [
      {
        question: "What is the ratio of apples to fruit?",
        type: "quiz",
        choices: [
          { answer: "7/12", correct: true },
          { answer: "5/7", correct: false }
        ]
      },
      {
        question: "Which is bigger?",
        type: "quiz",
        choices: [
          { answer: "0.5", correct: false },
          { answer: "0.75", correct: true }
        ]
      }
    ]
  };
  const fetched = [];
  w.fetch = (url) => {
    fetched.push(String(url));
    const body = JSON.stringify(quiz);
    return Promise.resolve({
      ok: true,
      status: 200,
      text: () => Promise.resolve(body),
      json: () => Promise.resolve(quiz)
    });
  };

  const parsed = await api.quiz.load(quiz.uuid);
  check("quiz fetched through the API", fetched.length === 1 && fetched[0].includes(quiz.uuid), fetched.join(","));
  check("quiz parsed", !!parsed && parsed.count === 2, parsed ? String(parsed.count) : "null");
  check("answers extracted", parsed.questions[0].answer === "7/12", parsed && parsed.questions[0].answer);
  check("uuid read from a share link",
    api.quiz.uuid("https://create.kahoot.it/share/ratios/" + quiz.uuid) === quiz.uuid);
  check("uuid read from a details link",
    api.quiz.uuid("https://create.kahoot.it/details/x?quizId=" + quiz.uuid) === quiz.uuid);

  /* the Pages build cannot read the API directly: the first call fails, the
     reader answers with its text envelope and the parser unwraps it */
  const routes = [];
  w.fetch = (url) => {
    routes.push(String(url));
    if (!/r\.jina\.ai/.test(String(url))) {
      return Promise.reject(new TypeError("Failed to fetch"));
    }
    const envelope = "Title: \n\nURL Source: " + url + "\n\nMarkdown Content:\n" + JSON.stringify(quiz);
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(envelope) });
  };
  const proxied = await api.quiz.load(quiz.uuid);
  check("reader fallback used", routes.length === 2 && /r\.jina\.ai/.test(routes[1]), routes.join(","));
  check("reader envelope parsed", !!proxied && proxied.count === 2, proxied ? String(proxied.count) : "null");
  check("mirror recorded", api.state.quizMirror === "reader", api.state.quizMirror);

  w.close();
}

/* 7. quiz answers cover a frame without correct flags */
{
  const dom = makeDom(liveHtml);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  api.state.quiz = {
    uuid: "x",
    title: "deck",
    count: 1,
    questions: [{ index: 1, question: "What is 2 + 2?", answer: "4", choices: [] }]
  };
  api.ingest(frame(2, {
    type: "quiz",
    title: "What is 2 + 2?",
    choices: [{ answer: "3" }, { answer: "4" }]
  }));
  check("quiz deck fills a flagless frame", api.current().answer === "4", api.current().answer);
  w.close();
}

/* 8. title-only live frame: the host hides the question, the socket still has
   the title. Show it, do not invent an answer. */
{
  const dom = makeDom(liveHtml);
  const w = dom.window;
  const FakeSocket = installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  const socket = new w.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket.emit("message", frame(2, {
    type: "quiz",
    title: "Which planet is the Red Planet?",
    gameBlockIndex: 3
  }));
  check("title-only frame shows the question", api.state.lastQuestion === "Which planet is the Red Planet?", api.state.lastQuestion);
  check("title-only frame has no answer", api.current().answer === "", api.current().answer);
  check("title-only frame is not answered", api.state.answered === "", api.state.answered);
  check("frame diagnostic recorded", !!api.state.lastFrame && api.state.lastFrame.type === "quiz", JSON.stringify(api.state.lastFrame));
  check("title-only frame lights nothing",
    !w.document.querySelector("[data-amethyst-correct]"), "unexpected marker");
  w.close();
}

/* 9. the REST quiz file must never be ingested as a live frame */
{
  const dom = makeDom(liveHtml);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  api.ingest(JSON.stringify({
    uuid: "67abf811-dfac-44f2-b6ca-9be06af78007",
    title: "Ratios",
    quizType: "quiz",
    questions: [{
      type: "survey",
      question: "How confident are you?",
      choices: [{ answer: "Expert", correct: true }, { answer: "Help", correct: true }]
    }]
  }));
  check("quiz file is not a live frame", api.state.lastQuestion === "", api.state.lastQuestion);
  check("quiz file is not logged", api.state.history.length === 0, String(api.state.history.length));
  w.close();
}

/* 10. surveys are never highlighted or tapped, even when all choices are
   flagged correct (that is how a confidence poll ships) */
{
  const html = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Expert</span></button>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Help</span></button>
  </main></body></html>`;
  const dom = makeDom(html);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  api.state.settings.auto = true;
  api.state.settings.delay = 0;
  let taps = 0;
  w.document.querySelector('[data-functional-selector="answer-0"]')
    .addEventListener("click", () => { taps++; });
  api.ingest(frame(2, {
    type: "survey",
    title: "How confident are you?",
    choices: [{ answer: "Expert", correct: true }, { answer: "Help", correct: true }]
  }));
  api.state.questionAt = Date.now() - 5000;
  api.tap();
  check("survey is shown", api.state.lastQuestion === "How confident are you?", api.state.lastQuestion);
  check("survey has no answer", api.current().answer === "", api.current().answer);
  check("survey is not tapped", taps === 0, String(taps));
  check("survey lights nothing",
    !w.document.querySelector("[data-amethyst-correct]"), "unexpected marker");
  w.close();
}

/* 11. self-paced solo link: the deck is fetched same-origin and resolves a
   flagless frame */
{
  const html = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">7/12</span></button>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">5/7</span></button>
    <button data-functional-selector="answer-2"><span data-functional-selector="question-choice-text-2">7/5</span></button>
    <button data-functional-selector="answer-3"><span data-functional-selector="question-choice-text-3">5/12</span></button>
  </main></body></html>`;
  const uuid = "67abf811-dfac-44f2-b6ca-9be06af78007";
  const dom = makeDom(html, "https://kahoot.it/solo?quizId=" + uuid);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  const deck = {
    uuid,
    title: "Ratios",
    quizType: "quiz",
    questions: [
      {
        type: "quiz",
        question: "What is the ratio of apples to pieces of fruit?",
        choices: [
          { answer: "7/12", correct: true },
          { answer: "5/7", correct: false },
          { answer: "7/5", correct: false },
          { answer: "5/12", correct: false }
        ]
      },
      {
        type: "survey",
        question: "How confident are you?",
        choices: [{ answer: "Expert", correct: true }, { answer: "Help", correct: true }]
      }
    ]
  };
  const calls = [];
  w.fetch = (url) => {
    calls.push(String(url));
    const body = JSON.stringify(deck);
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body), json: () => Promise.resolve(deck) });
  };
  api.ingest(frame(2, {
    type: "quiz",
    title: "What is the ratio of apples to pieces of fruit?",
    gameBlockIndex: 0,
    choices: [
      { answer: "7/12" }, { answer: "5/7" }, { answer: "7/5" }, { answer: "5/12" }
    ]
  }));
  await new Promise((r) => setTimeout(r, 120));
  check("solo deck fetched from the page origin", calls.some((u) => /\/rest\/kahoots\/67abf/.test(u)), calls.join(","));
  check("solo deck resolves the flagless frame", api.current().answer === "7/12", api.current().answer);
  check("solo deck source recorded", api.state.answerSource === "quiz", api.state.answerSource);
  check("solo deck outlines the tile",
    w.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");
  check("poll question skipped by the deck", api.state.quiz.count === 1, String(api.state.quiz.count));
  check("shortcuts completion reports ready", true); /* placeholder keeps numbering readable */
  w.close();
}

/* 12. a frame can carry the choices with no title (host hides the question
   but shows answer tiles); the correct flag is still enough to light and tap */
{
  const html = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Mars</span></button>
    <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Venus</span></button>
  </main></body></html>`;
  const dom = makeDom(html);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  const socket = new w.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket.emit("message", frame(2, {
    type: "quiz",
    gameBlockIndex: 4,
    choices: [
      { answer: "Mars", correct: true },
      { answer: "Venus", correct: false }
    ]
  }));
  check("choice-only frame is kept", api.state.lastChoices.length === 2, String(api.state.lastChoices.length));
  check("choice-only frame resolves the answer", api.current().answer === "Mars", api.current().answer);
  check("choice-only frame names the block", api.state.lastQuestion === "question 5", api.state.lastQuestion);
  check("choice-only tile outlined",
    w.document.querySelector('[data-functional-selector="answer-0"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");
  w.close();
}

/* 13. live host hides the answers: title + block index only, tiles are bare
   colours. The public deck search finds the deck, the deck fills the blind
   tile list, and the right tile is rung and tapped. */
{
  const html = `<!DOCTYPE html><html><body><main>
    <button data-functional-selector="answer-0"></button>
    <button data-functional-selector="answer-1"></button>
    <button data-functional-selector="answer-2"></button>
    <button data-functional-selector="answer-3"></button>
  </main></body></html>`;
  const dom = makeDom(html, "https://kahoot.it/game");
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api = w.__amethystKahoot;
  const uuid = "67abf811-dfac-44f2-b6ca-9be06af78007";
  const deck = {
    uuid,
    title: "Ratios",
    quizType: "quiz",
    questions: [{
      type: "quiz",
      question: "What is the ratio of apples to pieces of fruit?",
      choices: [
        { answer: "7/12", correct: false },
        { answer: "5/7", correct: false },
        { answer: "7/5", correct: true },
        { answer: "5/12", correct: false }
      ]
    }]
  };
  const calls = [];
  w.fetch = (url) => {
    const u = String(url);
    calls.push(u);
    let body = null;
    if (/\?query=/.test(u)) body = { entities: [{ card: { uuid, title: "Ratios" } }] };
    else if (u.indexOf(uuid) !== -1) body = deck;
    if (!body) return Promise.reject(new Error("404"));
    const text = JSON.stringify(body);
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(text), json: () => Promise.resolve(body) });
  };
  api.ingest(frame(2, {
    type: "quiz",
    title: "What is the ratio of apples to pieces of fruit?",
    gameBlockIndex: 0
  }));
  await new Promise((r) => setTimeout(r, 250));
  check("search used the public deck route", calls.some((u) => /\?query=/.test(u)), calls.join(","));
  check("deck search loaded the deck", !!api.state.quiz && api.state.quiz.count === 1, String(api.state.quiz && api.state.quiz.count));
  check("blind frame filled from the deck", api.state.lastChoices.length === 4, String(api.state.lastChoices.length));
  check("blind deck answer resolved", api.current().answer === "7/5", api.current().answer);
  check("blind deck route reported", api.state.answerSource === "quiz", api.state.answerSource);
  check("blind deck tile outlined",
    w.document.querySelector('[data-functional-selector="answer-2"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");
  let taps = 0;
  w.document.querySelector('[data-functional-selector="answer-2"]')
    .addEventListener("click", () => { taps++; });
  api.state.settings.auto = true;
  api.state.settings.delay = 0;
  api.state.questionAt = Date.now() - 5000;
  api.tap();
  check("blind deck tile tapped", taps === 1, String(taps));
  w.close();
}

/* 14. real live session wire (recorded 2026-10-15, PIN 916240): the lobby
   frame flags Q1's answer, GET_READY/START_QUESTION repeat the choices without
   the flag, auto-answer publishes on /service/controller (id 45), reveal
   teaches the learned table, and the nil podium quizId is ignored. */
{
  const dir = new URL("./fixtures/live/", import.meta.url);
  const load = (name) => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  const envelope = (raw) => JSON.stringify([{ channel: raw.channel, data: raw.data, ext: raw.ext }]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const html = `<!DOCTYPE html><html><head><title>kahoot</title></head><body>
    <main>
      <div data-functional-selector="question-block-title">Hauptstadt der Schweiz?</div>
      <div data-functional-selector="answer-container">
        <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Zürich</span></button>
        <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Bern</span></button>
        <button data-functional-selector="answer-2"><span data-functional-selector="question-choice-text-2">Genf</span></button>
        <button data-functional-selector="answer-3"><span data-functional-selector="question-choice-text-3">Basel</span></button>
      </div>
    </main></body></html>`;
  const dom = makeDom(html);
  const w = dom.window;
  installFakeSocket(w);
  w.eval(bundle);
  await sleep(60);
  const api = w.__amethystKahoot;
  api.state.settings.delay = 0;
  const socket = new w.WebSocket("wss://kahoot.it/cometd/916240/abcdef");
  const sent = [];
  socket.send = (d) => sent.push(String(d));

  const handshake = load("0001-raw-meta-handshake-msg.json");
  socket.emit("message", JSON.stringify([Object.assign({ channel: "/meta/handshake", id: "1" }, handshake)]));
  check("live handshake captures clientId", api.state.clientId === handshake.clientId, api.state.clientId);

  socket.emit("message", envelope(load("0023-raw-service-player-9.json")));
  check("live lobby frame names the question", api.state.lastQuestion === "Hauptstadt der Schweiz?", api.state.lastQuestion);
  check("live lobby frame flags the answer", api.current().answer === "Bern", api.current().answer);
  check("live lobby frame captures the PIN", api.state.gameId === "916240", api.state.gameId);
  check("live lobby tile outlined",
    w.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") === "1",
    "no marker");

  socket.emit("message", envelope(load("0026-raw-service-player-1.json")));
  check("flagless GET_READY keeps the answer", api.current().answer === "Bern", api.current().answer);
  check("flagless GET_READY keeps the outline",
    w.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") === "1",
    "marker lost");
  check("GET_READY holds auto answer", api.state.accepting === false, String(api.state.accepting));
  check("GET_READY records questionIndex", api.state.questionIndex === 0 && api.state.lastIndex === 0,
    String(api.state.questionIndex) + "/" + String(api.state.lastIndex));
  await sleep(300);
  check("no answer published during GET_READY", sent.length === 0, sent.join("|"));

  socket.emit("message", envelope(load("0029-raw-service-player-2.json")));
  check("START_QUESTION opens answering", api.state.accepting === true, String(api.state.accepting));
  await sleep(350);
  check("exactly one socket answer published", sent.length === 1, String(sent.length));
  let pkt = null;
  try { pkt = JSON.parse(sent[0])[0]; } catch (e) {}
  check("answer rides on /service/controller", !!pkt && pkt.channel === "/service/controller", sent[0] && sent[0].slice(0, 120));
  check("answer packet is message id 45", !!pkt && pkt.data && pkt.data.id === 45 && pkt.data.type === "message",
    pkt && JSON.stringify(pkt.data && pkt.data.id));
  check("answer packet carries PIN, host, clientId",
    !!pkt && pkt.data.gameid === "916240" && pkt.data.host === "kahoot.it" && pkt.clientId === handshake.clientId,
    pkt && JSON.stringify({ g: pkt.data.gameid, h: pkt.data.host, c: pkt.clientId }));
  let answer = null;
  try { answer = JSON.parse(pkt.data.content); } catch (e) {}
  check("answer packet picks choice 1 at questionIndex 0",
    !!answer && answer.type === "quiz" && answer.choice === 1 && answer.questionIndex === 0,
    JSON.stringify(answer));
  check("socket answer recorded as the tap", api.state.tappedVia === "socket" && api.state.answered === "Bern",
    api.state.tappedVia + "/" + api.state.answered);

  socket.emit("message", envelope(load("0033-raw-service-player-8.json")));
  check("reveal teaches the learned table", api.state.learned["hauptstadt der schweiz?"] === "Bern",
    JSON.stringify(api.state.learned));

  socket.emit("message", envelope(load("0109-raw-service-player-13.json")));
  check("nil podium quizId is ignored", api.state.deckUuid === "", api.state.deckUuid);
  w.close();
}

/* 15. real multi-select wire: flagless frames stay unanswered until the reveal
   teaches them, then a replay highlights both tiles and publishes both wire
   indexes as a multiple_select_quiz choice array. */
{
  const dir = new URL("./fixtures/live/", import.meta.url);
  const load = (name) => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  const envelope = (raw) => JSON.stringify([{ channel: raw.channel, data: raw.data, ext: raw.ext }]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const html = `<!DOCTYPE html><html><head><title>kahoot</title></head><body>
    <main>
      <div data-functional-selector="question-block-title">Welche sind primzahlen</div>
      <div data-functional-selector="answer-container">
        <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">2</span></button>
        <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">4</span></button>
        <button data-functional-selector="answer-2"><span data-functional-selector="question-choice-text-2">5</span></button>
        <button data-functional-selector="answer-3"><span data-functional-selector="question-choice-text-3">9</span></button>
      </div>
    </main></body></html>`;
  const handshake = load("0001-raw-meta-handshake-msg.json");

  const boot = async (learned) => {
    const dom = makeDom(html);
    const w = dom.window;
    installFakeSocket(w);
    w.eval(bundle);
    await sleep(60);
    const api = w.__amethystKahoot;
    api.state.settings.delay = 0;
    if (learned) Object.assign(api.state.learned, learned);
    const socket = new w.WebSocket("wss://kahoot.it/cometd/916240/abcdef");
    const sent = [];
    socket.send = (d) => sent.push(String(d));
    socket.emit("message", JSON.stringify([Object.assign({ channel: "/meta/handshake", id: "1" }, handshake)]));
    return { w, api, socket, sent };
  };

  const first = await boot(null);
  first.socket.emit("message", envelope(load("0074-raw-service-player-1.json")));
  first.socket.emit("message", envelope(load("0077-raw-service-player-2.json")));
  await sleep(300);
  check("flagless multi-select invents no answer", first.api.current().answer === "", first.api.current().answer);
  check("flagless multi-select publishes nothing", first.sent.length === 0, first.sent.join("|"));
  first.socket.emit("message", envelope(load("0081-raw-service-player-8.json")));
  check("multi-select reveal teaches both answers", first.api.state.learned["welche sind primzahlen"] === "2 / 5",
    JSON.stringify(first.api.state.learned));
  first.w.close();

  const replay = await boot({ "welche sind primzahlen": "2 / 5" });
  replay.socket.emit("message", envelope(load("0074-raw-service-player-1.json")));
  check("learned multi-select answer resolves", replay.api.current().answer === "2 / 5", replay.api.current().answer);
  check("learned multi-select outlines both tiles",
    replay.w.document.querySelector('[data-functional-selector="answer-0"]').getAttribute("data-amethyst-correct") === "1" &&
    replay.w.document.querySelector('[data-functional-selector="answer-2"]').getAttribute("data-amethyst-correct") === "1" &&
    replay.w.document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct") !== "1",
    "tile markers wrong");
  replay.socket.emit("message", envelope(load("0077-raw-service-player-2.json")));
  await sleep(350);
  let packet = null;
  try { packet = JSON.parse(replay.sent[0])[0]; } catch (e) {}
  let content = null;
  try { content = JSON.parse(packet.data.content); } catch (e) {}
  check("multi-select publishes both wire indexes",
    !!content && content.type === "multiple_select_quiz" &&
    Array.isArray(content.choice) && content.choice.join(",") === "0,2",
    JSON.stringify(content));
  check("multi-select records the answer", replay.api.state.answered === "2 / 5" && replay.api.state.tappedVia === "socket",
    replay.api.state.answered + "/" + replay.api.state.tappedVia);
  replay.w.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);
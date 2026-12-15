/*
 * Harness: loads the built injector into jsdom, fakes a Kahoot socket frame,
 * and checks question parsing, answer matching, tapping and the quiz API.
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

const liveHtml = `<!DOCTYPE html><html><head><title>kahoot</title></head><body>
  <main>
    <div data-functional-selector="question-title">What is 2 + 2?</div>
    <div data-functional-selector="answer-container">
      <button data-functional-selector="question-choice-text-0"><span>3</span></button>
      <button data-functional-selector="question-choice-text-1"><span>4</span></button>
      <button data-functional-selector="question-choice-text-2"><span>5</span></button>
      <button data-functional-selector="question-choice-text-3"><span>6</span></button>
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
  socket.emit("message", JSON.stringify([
    { channel: "/service/player", data: { id: 45, content: { question: "What is 2 + 2?" } } }
  ]));
  check("empty frames are ignored", api.state.history.length === 0, String(api.state.history.length));

  socket.emit("message", JSON.stringify({
    channel: "/service/player",
    data: {
      id: 45,
      content: {
        question: "What is 2 + 2?",
        choices: [
          { answer: "3", correct: false },
          { answer: "4", correct: true },
          { answer: "5", correct: false },
          { answer: "6", correct: false }
        ]
      }
    }
  }));
  check("question parsed from the frame", api.state.lastQuestion === "What is 2 + 2?", api.state.lastQuestion);
  check("correct answer resolved", api.current().answer === "4", api.current().answer);

  socket.emit("message", JSON.stringify({
    channel: "/service/player",
    data: { content: { question: "What is 2 + 2?", choices: [{ answer: "4", correct: true }] } }
  }));
  check("duplicate frames do not double log", api.state.history.length === 1, String(api.state.history.length));

  api.state.settings.auto = true;
  api.state.settings.delay = 0;
  api.state.questionAt = Date.now() - 5000;
  const button = w.document.querySelectorAll('[data-functional-selector^="question-choice-text"]')[1];
  let tapped = 0;
  button.addEventListener("click", () => { tapped++; });
  api.click("4");
  check("answer tile tapped", tapped === 1, String(tapped));
  check("answered state recorded", api.state.answered === "4", api.state.answered);

  /* the player no longer sends `question`: the text rides in `title`, and the
     tiles carry a shape glyph before the answer span */
  const realHtml = `<!DOCTYPE html><html><body><main>
    <div data-functional-selector="question-title">Which planet is the Red Planet?</div>
    <button data-functional-selector="question-choice-0"><span class="glyph">▲</span><span data-functional-selector="question-choice-text-0">Venus</span></button>
    <button data-functional-selector="question-choice-1"><span class="glyph">◆</span><span data-functional-selector="question-choice-text-1">Mars</span></button>
    <button data-functional-selector="question-choice-2"><span class="glyph">●</span><span data-functional-selector="question-choice-text-2">Jupiter</span></button>
    <button data-functional-selector="question-choice-3"><span class="glyph">■</span><span data-functional-selector="question-choice-text-3">Mercury</span></button>
  </main></body></html>`;
  const dom2 = makeDom(realHtml);
  const w2 = dom2.window;
  const Fake2 = installFakeSocket(w2);
  w2.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api2 = w2.__amethystKahoot;
  const socket2 = new w2.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket2.emit("message", JSON.stringify([
    { channel: "/service/player", data: { id: 45, content: {
      title: "Which planet is the Red Planet?",
      gameBlockIndex: 1,
      choices: [
        { answer: "Venus", correct: false },
        { answer: "Mars", correct: true },
        { answer: "Jupiter", correct: false },
        { answer: "Mercury", correct: false }
      ]
    } } }
  ]));
  check("title-keyed frame parsed", api2.state.lastQuestion === "Which planet is the Red Planet?", api2.state.lastQuestion);
  check("title-keyed answer resolved", api2.current().answer === "Mars", api2.current().answer);

  let marsTap = 0;
  w2.document.querySelector('[data-functional-selector="question-choice-text-1"]')
    .closest("button").addEventListener("click", () => { marsTap++; });
  api2.click("Mars");
  check("glyph tile tapped by text", marsTap === 1, String(marsTap));

  /* reveal frames only list the right indexes */
  const revealHtml = `<!DOCTYPE html><html><body><main>
    <button><span data-functional-selector="question-choice-text-0">Blue</span></button>
    <button><span data-functional-selector="question-choice-text-1">Red</span></button>
  </main></body></html>`;
  const dom3 = makeDom(revealHtml);
  const w3 = dom3.window;
  installFakeSocket(w3);
  w3.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api3 = w3.__amethystKahoot;
  const socket3 = new w3.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket3.emit("message", JSON.stringify([
    { channel: "/service/player", data: { id: 48, content: {
      title: "What color is the sky on Mars?",
      choices: [{ answer: "Blue" }, { answer: "Red" }],
      correctChoices: [1]
    } } }
  ]));
  check("reveal indexes resolve the answer", api3.current().answer === "Red", api3.current().answer);
  check("reveal frame lights the tile",
    w3.document.querySelector('[data-functional-selector="question-choice-text-1"]').closest("button").getAttribute("data-amethyst-correct") === "1",
    "no marker");

  /* a replay sends the question without the flag: the learned table answers */
  const replayHtml = `<!DOCTYPE html><html><body><main>
    <button><span data-functional-selector="question-choice-text-0">USA</span></button>
    <button><span data-functional-selector="question-choice-text-1">Brazil</span></button>
  </main></body></html>`;
  const dom4 = makeDom(replayHtml);
  const w4 = dom4.window;
  installFakeSocket(w4);
  w4.eval(bundle);
  await new Promise((r) => setTimeout(r, 60));
  const api4 = w4.__amethystKahoot;
  api4.state.learned["what is the largest country in south america?"] = "Brazil";
  const socket4 = new w4.WebSocket("wss://kahoot.it/cometd/123456/abcdef");
  socket4.emit("message", JSON.stringify([
    { channel: "/service/player", data: { id: 45, content: {
      title: "What is the largest country in South America?",
      choices: [{ answer: "USA" }, { answer: "Brazil" }]
    } } }
  ]));
  check("flagless frame falls back to learned answers", api4.current().answer === "Brazil", api4.current().answer);
  check("learned route reported", api4.state.answerSource === "learned", api4.state.answerSource);

  w4.close();
  w2.close();
  w3.close();
  w.close();
}

/* 3. quiz API parsing */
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

/* 4. quiz answers cover a frame without correct flags */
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
  api.ingest(JSON.stringify({
    channel: "/service/player",
    data: { content: { question: "What is 2 + 2?", choices: [{ answer: "3" }, { answer: "4" }] } }
  }));
  check("quiz deck fills a flagless frame", api.current().answer === "4", api.current().answer);
  w.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);

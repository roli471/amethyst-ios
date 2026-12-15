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

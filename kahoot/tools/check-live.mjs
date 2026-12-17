#!/usr/bin/env node
/*
 * Offline live-mode check: builds a page that mirrors the player DOM, loads
 * the bundled injector, and pushes frames in the order the player sends them
 * (GET_READY before the tiles exist, then START_QUESTION). The question rides
 * in data.content as a JSON string, exactly like the real player.
 *
 *   node tools/check-live.mjs
 */
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const bundle = readFileSync(fileURLToPath(new URL("../web/amethyst-kahoot.js", import.meta.url)), "utf8");
let failures = 0;

function check(name, ok, detail) {
  if (ok) console.log("  ok   " + name);
  else {
    failures++;
    console.log("  FAIL " + name + (detail !== undefined ? " — " + detail : ""));
  }
}


/* no live network in the checks: a fake WebSocket the injector can wrap */
const fakeSocketInit = () => {
  class FakeSocket {
    constructor(url) {
      this.url = String(url);
      this.listeners = {};
      this.readyState = 1;
      window.__sock = this;
      window.__sent = [];
    }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
    send(data) { window.__sent.push(String(data)); }
    close() {}
  }
  FakeSocket.CONNECTING = 0;
  FakeSocket.OPEN = 1;
  FakeSocket.CLOSING = 2;
  FakeSocket.CLOSED = 3;
  window.WebSocket = FakeSocket;
  window.__emit = (data) => {
    const sock = window.__sock;
    if (!sock) return;
    for (const fn of sock.listeners.message || []) fn({ data });
  };
};

const pageHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>player</title></head>
<body>
  <main id="game">
    <div data-functional-selector="question-title">Which planet is the Red Planet?</div>
    <div id="tiles"></div>
  </main>
</body></html>`;

const tilesHtml = `
  <button data-functional-selector="answer-0" class="answer red">
    <span class="glyph">▲</span><span data-functional-selector="question-choice-text-0">Venus</span>
  </button>
  <button data-functional-selector="answer-1" class="answer blue">
    <span class="glyph">◆</span><span data-functional-selector="question-choice-text-1">Mars</span>
  </button>
  <button data-functional-selector="answer-2" class="answer yellow">
    <span class="glyph">●</span><span data-functional-selector="question-choice-text-2">Jupiter</span>
  </button>
  <button data-functional-selector="answer-3" class="answer green">
    <span class="glyph">■</span><span data-functional-selector="question-choice-text-3">Mercury</span>
  </button>`;

/* Bayeux envelope, double-encoded content */
function frame(id, content) {
  return JSON.stringify([{ channel: "/service/player", data: { id, type: 1, content: JSON.stringify(content) } }]);
}

const question = {
  type: "quiz",
  title: "Which planet is the Red Planet?",
  gameBlockIndex: 1,
  timeAvailable: 20000,
  choices: [
    { answer: "Venus", correct: false },
    { answer: "Mars", correct: true },
    { answer: "Jupiter", correct: false },
    { answer: "Mercury", correct: false }
  ]
};

for (const [label, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => route.abort());
  await page.route("https://kahoot.it/__amethyst_test", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: pageHtml })
  );
  await page.goto("https://kahoot.it/__amethyst_test", { waitUntil: "domcontentloaded" });
  await page.evaluate(fakeSocketInit);
  await page.addScriptTag({ content: bundle });
  await page.waitForTimeout(1200);

  check(label + ": panel mounted", await page.evaluate(() => !!document.getElementById("amethyst-kahoot-host")));

  /* swap in the player markup and record real clicks */
  await page.evaluate((html) => {
    document.getElementById("tiles").innerHTML = html;
    window.__taps = [];
    document.querySelectorAll("#tiles button").forEach((b) => {
      b.addEventListener("click", () => window.__taps.push(b.textContent.trim()));
    });
  }, tilesHtml);

  /* the player's handlers ignore untrusted events; emulate that guard with
     react-style props and prove the injector calls the prop instead of .click */
  await page.evaluate(() => {
    const tile = document.querySelector('[data-functional-selector="answer-1"]');
    window.__propTaps = 0;
    tile["__reactProps$test"] = {
      onClick: (event) => {
        if (!event.isTrusted) return;
        window.__propTaps++;
      }
    };
  });

  await page.evaluate(() => { new WebSocket("wss://kahoot.it/cometd/123456/session"); });
  await page.evaluate((data) => {
    window.__emit(data);
  }, frame(2, question));

  await page.waitForTimeout(1000);
  const state = await page.evaluate(() => ({
    question: window.__amethystKahoot.state.lastQuestion,
    answer: window.__amethystKahoot.current().answer,
    action: window.__amethystKahoot.state.lastAction,
    propTaps: window.__propTaps,
    clicks: window.__taps.length,
    marked: document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct")
  }));

  check(label + ": action noted", state.action === "START_QUESTION", state.action);
  check(label + ": title-keyed question parsed", state.question === question.title, state.question);
  check(label + ": correct answer resolved", state.answer === "Mars", state.answer);
  check(label + ": correct tile outlined", state.marked === "1", String(state.marked));
  check(label + ": tap went through react props", state.propTaps === 1, String(state.propTaps));
  check(label + ": no synthetic click needed", state.clicks === 0, String(state.clicks));

  /* duplicate frame must not re-tap or reset the "answered" flag */
  await page.evaluate((data) => {
    window.__emit(data);
  }, frame(2, Object.assign({}, question, { timeRemaining: 15000 })));
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({
    taps: window.__propTaps,
    answered: window.__amethystKahoot.state.answered
  }));
  check(label + ": repeat frame does not double tap", after.taps === 1, String(after.taps));
  check(label + ": answered stays recorded", after.answered === "Mars", after.answered);

  /* a reduced repeat frame must not lose the tile index */
  await page.evaluate((data) => {
    window.__emit(data);
  }, frame(2, {
    type: "quiz",
    title: question.title,
    gameBlockIndex: 1,
    choices: [{ answer: "Mars", correct: true }]
  }));
  await page.waitForTimeout(400);
  const reduced = await page.evaluate(() => ({
    count: window.__amethystKahoot.state.lastChoices.length,
    index: window.__amethystKahoot.current().choices.filter((c) => c.correct)[0].index
  }));
  check(label + ": reduced frame keeps the choice list", reduced.count === 4, String(reduced.count));
  check(label + ": reduced frame keeps the tile index", reduced.index === 1, String(reduced.index));

  /* reveal-only frame: choices with no flag, correctChoices indexes */
  await page.evaluate(() => {
    document.getElementById("tiles").innerHTML = `
      <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Blue</span></button>
      <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Red</span></button>`;
  });
  await page.evaluate((data) => {
    window.__emit(data);
  }, frame(8, {
    title: "What color is the sky on Mars?",
    choices: [{ answer: "Blue" }, { answer: "Red" }],
    correctChoices: [1]
  }));
  await page.waitForTimeout(600);
  const reveal = await page.evaluate(() => ({
    answer: window.__amethystKahoot.current().answer,
    marked: document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct")
  }));
  check(label + ": reveal frame resolves the answer", reveal.answer === "Red", reveal.answer);
  check(label + ": reveal frame outlines the tile", reveal.marked === "1", String(reveal.marked));

  check(label + ": no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await browser.close();
}

/* the redux fallback works in a real engine too */
for (const [label, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => route.abort());
  await page.route("https://kahoot.it/__amethyst_store", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!DOCTYPE html><html><body>
        <div id="root"></div>
        <button data-functional-selector="answer-0"><span data-functional-selector="question-choice-text-0">Berlin</span></button>
        <button data-functional-selector="answer-1"><span data-functional-selector="question-choice-text-1">Paris</span></button>
      </body></html>`
    })
  );
  await page.goto("https://kahoot.it/__amethyst_store", { waitUntil: "domcontentloaded" });
  await page.evaluate(fakeSocketInit);
  await page.addScriptTag({ content: bundle });
  await page.waitForTimeout(900);
  const sync = await page.evaluate(() => {
    const store = {
      getState: () => ({
        features: {
          gameSession: {
            gameBlockIndex: 2,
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
    document.getElementById("root")["__reactContainer$test"] = { memoizedProps: { value: { store } }, child: null };
    const ok = window.__amethystKahoot.sync();
    return {
      ok,
      question: window.__amethystKahoot.state.lastQuestion,
      answer: window.__amethystKahoot.current().answer,
      source: window.__amethystKahoot.state.answerSource,
      marked: document.querySelector('[data-functional-selector="answer-1"]').getAttribute("data-amethyst-correct")
    };
  });
  check(label + ": store sync ran", sync.ok === true);
  check(label + ": store title decoded", sync.question === "Capital of France?", sync.question);
  check(label + ": store answer resolved", sync.answer === "Paris", sync.answer);
  check(label + ": store route reported", sync.source === "store", sync.source);
  check(label + ": store tile outlined", sync.marked === "1", String(sync.marked));
  check(label + ": store page has no errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await browser.close();
}

/* typed blocks in a real engine: slider resolves from the wire range and
   publishes {type:"slider", choice:number}; non-scored blocks stay silent */
for (const [label, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => route.abort());
  await page.route("https://kahoot.it/__amethyst_typed", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!DOCTYPE html><html><body>
        <div data-functional-selector="question-block-title">How tall is the tower?</div>
        <div data-functional-selector="answer-container"></div>
      </body></html>`
    })
  );
  await page.goto("https://kahoot.it/__amethyst_typed", { waitUntil: "domcontentloaded" });
  await page.evaluate(fakeSocketInit);
  await page.addScriptTag({ content: bundle });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    new WebSocket("wss://kahoot.it/cometd/555111/session");
    window.__emit(JSON.stringify([{ channel: "/meta/handshake", clientId: "typedclient", id: "1" }]));
    window.__emit(JSON.stringify([{ channel: "/service/player", data: {
      id: 2, type: 1, gameid: 555111,
      content: JSON.stringify({
        type: "slider", title: "How tall is the tower?", gameBlockIndex: 0, questionIndex: 0,
        choices: [], choiceRange: { start: 0, end: 100, step: 5, correct: 65, unit: "m" }
      })
    } }]));
  });
  await page.waitForTimeout(900);
  const slider = await page.evaluate(() => {
    const parsed = window.__sent.map((s) => { try { return JSON.parse(JSON.parse(s)[0].data.content); } catch (e) { return null; } }).filter(Boolean);
    return {
      answer: window.__amethystKahoot.current().answer,
      kind: window.__amethystKahoot.current().kind,
      packet: parsed[0] || null,
      answered: window.__amethystKahoot.state.answered
    };
  });
  check(label + ": slider answer resolved from wire range", slider.answer === "65 m" && slider.kind === "number", slider.answer + "/" + slider.kind);
  check(label + ": slider publishes typed payload",
    !!slider.packet && slider.packet.type === "slider" && slider.packet.choice === 65 && slider.packet.questionIndex === 0,
    JSON.stringify(slider.packet));
  check(label + ": slider answered recorded", slider.answered === "65 m", slider.answered);

  await page.evaluate(() => {
    window.__sent = [];
    window.__emit(JSON.stringify([{ channel: "/service/player", data: {
      id: 2, type: 1, gameid: 555111,
      content: JSON.stringify({
        type: "poll", title: "Favourite colour?", gameBlockIndex: 1, questionIndex: 1,
        choices: [{ answer: "Red" }, { answer: "Blue" }]
      })
    } }]));
  });
  await page.waitForTimeout(700);
  const poll = await page.evaluate(() => ({
    answer: window.__amethystKahoot.current().answer,
    sent: window.__sent.length,
    note: document.getElementById("amethyst-kahoot-host").shadowRoot.querySelector(".k-note").textContent
  }));
  check(label + ": poll resolves no answer", poll.answer === "", poll.answer);
  check(label + ": poll publishes nothing", poll.sent === 0, String(poll.sent));
  check(label + ": poll panel explains no right answer", /no right answer/i.test(poll.note), poll.note);
  check(label + ": typed page has no errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await browser.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall live checks passed");
process.exit(failures ? 1 : 0);

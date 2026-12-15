#!/usr/bin/env node
/*
 * Offline live-mode check: builds a page that mirrors the player DOM, loads
 * the bundled injector, and pushes frames in the order the player sends them
 * (GET_READY before the tiles exist, then START_QUESTION).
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

const pageHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>player</title></head>
<body>
  <main id="game">
    <div data-functional-selector="question-title">Which planet is the Red Planet?</div>
    <div id="tiles"></div>
  </main>
</body></html>`;

const tilesHtml = `
  <button data-functional-selector="question-choice-0" class="answer red">
    <span class="glyph">▲</span><span data-functional-selector="question-choice-text-0">Venus</span>
  </button>
  <button data-functional-selector="question-choice-1" class="answer blue">
    <span class="glyph">◆</span><span data-functional-selector="question-choice-text-1">Mars</span>
  </button>
  <button data-functional-selector="question-choice-2" class="answer yellow">
    <span class="glyph">●</span><span data-functional-selector="question-choice-text-2">Jupiter</span>
  </button>
  <button data-functional-selector="question-choice-3" class="answer green">
    <span class="glyph">■</span><span data-functional-selector="question-choice-text-3">Mercury</span>
  </button>`;

function frame(id, content) {
  return JSON.stringify([{ channel: "/service/player", data: { id, content } }]);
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
  await page.route("https://kahoot.it/__amethyst_test", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: pageHtml })
  );
  await page.goto("https://kahoot.it/__amethyst_test", { waitUntil: "domcontentloaded" });
  await page.addScriptTag({ content: bundle });
  await page.waitForTimeout(1200);

  check(label + ": panel mounted", await page.evaluate(() => !!document.getElementById("amethyst-kahoot-host")));

  /* record clicks on the real tiles and swap in the player markup */
  await page.evaluate((html) => {
    document.getElementById("tiles").innerHTML = html;
    window.__taps = [];
    document.querySelectorAll("#tiles button").forEach((b) => {
      b.addEventListener("click", () => window.__taps.push(b.textContent.trim()));
    });
  }, tilesHtml);

  const sock = await page.evaluateHandle(() => {
    const s = new WebSocket("wss://kahoot.it/cometd/123456/session");
    window.__sock = s;
    return s;
  });
  await sock.evaluate(() => {});
  await page.evaluate((data) => {
    window.__sock.dispatchEvent(new MessageEvent("message", { data }));
  }, frame(43, question));

  await page.waitForTimeout(900);
  const state = await page.evaluate(() => ({
    question: window.__amethystKahoot.state.lastQuestion,
    answer: window.__amethystKahoot.current().answer,
    taps: window.__taps.slice(),
    marked: document.querySelector('[data-functional-selector="question-choice-text-1"]')
      .closest("button").getAttribute("data-amethyst-correct")
  }));

  check(label + ": title-keyed question parsed", state.question === question.title, state.question);
  check(label + ": correct answer resolved", state.answer === "Mars", state.answer);
  check(label + ": correct tile outlined", state.marked === "1", String(state.marked));
  check(label + ": auto tapped the tile", state.taps.length === 1 && /Mars/.test(state.taps[0]), JSON.stringify(state.taps));

  /* duplicate frame must not re-tap or reset the "answered" flag */
  await page.evaluate((data) => {
    window.__sock.dispatchEvent(new MessageEvent("message", { data }));
  }, frame(45, Object.assign({}, question, { timeRemaining: 15000 })));
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({
    taps: window.__taps.length,
    answered: window.__amethystKahoot.state.answered
  }));
  check(label + ": repeat frame does not double tap", after.taps === 1, String(after.taps));
  check(label + ": answered stays recorded", after.answered === "Mars", after.answered);

  /* reveal-only frame: choices with no flag, correctChoices indexes */
  await page.evaluate(() => {
    document.getElementById("tiles").innerHTML = `
      <button data-functional-selector="question-choice-0"><span data-functional-selector="question-choice-text-0">Blue</span></button>
      <button data-functional-selector="question-choice-1"><span data-functional-selector="question-choice-text-1">Red</span></button>`;
  });
  await page.evaluate((data) => {
    window.__sock.dispatchEvent(new MessageEvent("message", { data }));
  }, frame(48, {
    title: "What color is the sky on Mars?",
    choices: [{ answer: "Blue" }, { answer: "Red" }],
    correctChoices: [1]
  }));
  await page.waitForTimeout(600);
  const reveal = await page.evaluate(() => ({
    answer: window.__amethystKahoot.current().answer,
    marked: document.querySelector('[data-functional-selector="question-choice-text-1"]')
      .closest("button").getAttribute("data-amethyst-correct")
  }));
  check(label + ": reveal frame resolves the answer", reveal.answer === "Red", reveal.answer);
  check(label + ": reveal frame outlines the tile", reveal.marked === "1", String(reveal.marked));

  check(label + ": no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await browser.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall live checks passed");
process.exit(failures ? 1 : 0);

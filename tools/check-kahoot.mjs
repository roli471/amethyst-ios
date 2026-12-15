#!/usr/bin/env node
/*
 * Browser check for the Kahoot site: serves nothing itself, expects
 * `node kahoot/tools/serve.mjs` on port 4173 (or KAHOOT_URL).
 *
 *   node tools/check-kahoot.mjs
 */
import { chromium, webkit } from "playwright";

const base = process.env.KAHOOT_URL || "http://127.0.0.1:4173";
const QUIZ = "67abf811-dfac-44f2-b6ca-9be06af78007";
let failures = 0;

function check(name, ok, detail) {
  if (ok) {
    console.log("  ok   " + name);
  } else {
    failures++;
    console.log("  FAIL " + name + (detail !== undefined ? " — " + detail : ""));
  }
}

for (const [name, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(base + "/", { waitUntil: "networkidle" });
  check(name + ": index loads", (await page.title()).includes("Amethyst"));

  const links = await page.$$eval('a[href^="dist/"]', (as) =>
    as.map((a) => a.getAttribute("href")).filter(Boolean)
  );
  for (const href of [...new Set(links)]) {
    const res = await page.request.get(new URL(href, page.url()).toString());
    check(name + ": " + href, res.ok(), res.status());
  }

  const bookmarklet = await page.evaluate(async () => {
    const res = await fetch("dist/kahoot-bookmarklet.txt");
    return res.ok ? res.text() : "";
  });
  check(name + ": bookmarklet served", bookmarklet.startsWith("javascript:"), bookmarklet.length);

  await page.goto(base + "/demo.html", { waitUntil: "networkidle" });
  check(name + ": injector mounts", await page.evaluate(() => !!document.getElementById("amethyst-kahoot-host")));
  await page.click("#next");
  const current = await page.evaluate(() => window.__amethystKahoot.current());
  check(name + ": demo frame parsed", current.answer === "4", JSON.stringify(current.answer));
  await page.click("#auto");
  const status = await page.textContent("#status");
  check(name + ": demo taps the tile", /^tapped/.test(status || ""), status);

  await page.goto(base + "/quiz.html?id=" + QUIZ, { waitUntil: "networkidle" });
  try {
    await page.waitForSelector(".q", { timeout: 60000 });
  } catch (e) {}
  const questions = await page.$$eval(".q", (els) => els.length);
  check(name + ": quiz renders", questions === 13, questions);
  const correct = await page.$$eval(".q .choice.on", (els) => els.length);
  check(name + ": correct choices marked", correct >= 13, correct);
  const statusText = (await page.textContent("#status")) || "";
  check(name + ": quiz reports its route", /loaded/.test(statusText), statusText);

  check(name + ": no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await browser.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall browser checks passed");
process.exit(failures ? 1 : 0);

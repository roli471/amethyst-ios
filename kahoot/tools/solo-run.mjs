import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const uuid = "67abf811-dfac-44f2-b6ca-9be06af78007";
const bundle = readFileSync("web/amethyst-kahoot.js", "utf8");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 430, height: 900 } });

const ws = [];
page.on("websocket", (w) => {
  ws.push(w.url());
  w.on("framereceived", (f) => {
    const d = typeof f.payload === "string" ? f.payload : "<bin>";
    console.log("RX", d.slice(0, 400));
  });
});

await page.addInitScript({ content: bundle });
await page.goto(`https://kahoot.it/solo?quizId=${uuid}`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(2800);

async function clickText(src) {
  return page.evaluate((source) => {
    const rx = new RegExp(source, "i");
    const leaves = Array.from(document.querySelectorAll("body *")).filter(
      (e) => e.children.length === 0 && rx.test((e.textContent || "").trim())
    );
    if (!leaves.length) return false;
    const leaf = leaves[0];
    let node = leaf;
    for (let i = 0; i < 8 && node; i++) {
      if (node.tagName === "BUTTON" || node.tagName === "A" || node.getAttribute("role") === "button") {
        node.click();
        return true;
      }
      node = node.parentElement;
    }
    leaf.click();
    return true;
  }, src);
}

/* cookie wall first so it never intercepts the mode buttons */
for (const label of ["Accept all cookies", "Accept all"]) {
  const ok = await clickText("^" + label + "$");
  if (ok) { console.log("cookies:", label); break; }
}
await page.waitForTimeout(700);

console.log("classic:", await clickText("^Classic$"));
await page.waitForTimeout(4000);
console.log("text1:", (await page.evaluate(() => document.body.innerText.slice(0, 260))).replace(/\n+/g, " | "));

console.log("go:", await clickText("^OK, go!$"));
await page.waitForTimeout(4000);
console.log("text2:", (await page.evaluate(() => document.body.innerText.slice(0, 260))).replace(/\n+/g, " | "));

for (let step = 0; step < 10; step++) {
  const info = await page.evaluate(() => {
    const api = window.__amethystKahoot;
    return {
      text: document.body.innerText.slice(0, 180).replace(/\n+/g, " | "),
      q: api ? api.state.lastQuestion : null,
      a: api ? api.current().answer : null,
      src: api ? api.state.answerSource : null,
      frames: api ? api.state.frames : null,
      quiz: api && api.state.quiz ? api.state.quiz.count : null,
      tiles: Array.from(document.querySelectorAll("[data-functional-selector^=answer-]")).map((e) => ({
        s: e.getAttribute("data-functional-selector"),
        t: (e.textContent || "").trim().slice(0, 22),
        m: e.getAttribute("data-amethyst-correct") === "1"
      }))
    };
  });
  console.log(step, JSON.stringify(info));
  await clickText("^(Start|Continue|Next|Skip|Play|Let.s go!?|Go)$");
  await page.waitForTimeout(2200);
}
await page.screenshot({ path: process.env.TEMP + "/solo5.png" });
console.log("ws:", ws);
await browser.close();

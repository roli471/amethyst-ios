/* Resize/drag smoke test for the panel in WebKit. */
import http from "node:http";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webkit } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = readFileSync(join(root, "ios", "AntonCheat", "AntonCheat.js"), "utf8");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end("<!doctype html><html><head><meta name=viewport content='width=device-width,initial-scale=1'></head><body><h1>fixture</h1></body></html>");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await webkit.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript({ content: bundle });
await page.goto(url, { waitUntil: "load" });
await page.evaluate(() => window.__amethyst.open());
await page.waitForTimeout(700);

const before = await page.evaluate(() => {
  const shell = document.getElementById("anton-cheat-host").shadowRoot.querySelector(".shell");
  const grip = document.getElementById("anton-cheat-host").shadowRoot.querySelector(".resize-grip");
  const r = shell.getBoundingClientRect();
  const g = grip.getBoundingClientRect();
  return { shell: r.toJSON(), grip: g.toJSON(), width: window.__amethyst.state.settings.width, height: window.__amethyst.state.settings.panelH };
});

// drag the grip up-left by 90px
const g = before.grip;
await page.evaluate(({ gx, gy }) => {
  const grip = document.getElementById("anton-cheat-host").shadowRoot.querySelector(".resize-grip");
  const opts = { bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch", isPrimary: true, clientX: gx, clientY: gy };
  grip.dispatchEvent(new PointerEvent("pointerdown", opts));
  window.dispatchEvent(new PointerEvent("pointermove", { ...opts, clientX: gx - 40, clientY: gy - 90 }));
  window.dispatchEvent(new PointerEvent("pointerup", { ...opts, clientX: gx - 40, clientY: gy - 90 }));
}, { gx: g.x + g.width / 2, gy: g.y + g.height / 2 });
await page.waitForTimeout(400);

const after = await page.evaluate(() => {
  const shell = document.getElementById("anton-cheat-host").shadowRoot.querySelector(".shell");
  return { shell: shell.getBoundingClientRect().toJSON(), settings: { w: window.__amethyst.state.settings.width, h: window.__amethyst.state.settings.panelH } };
});

console.log(JSON.stringify({ errors, before, after }, null, 2));
await browser.close();
server.close();

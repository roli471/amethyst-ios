/* WebKit smoke test: emulate the iOS wrapper's document-start user script,
 * boot a fixture that looks like the ANTON app shell, and report whether the
 * panel mounts, paints, and opens. */
import http from "node:http";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webkit } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = process.argv[2] || join(root, "ios", "AntonCheat", "AntonCheat.js");
const bundle = readFileSync(bundlePath, "utf8");

const fixture = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>
  html,body{margin:0;height:100%;background:#f7f4ee;color:#1d1826;font:16px -apple-system,system-ui,sans-serif}
  main{max-width:720px;margin:0 auto;padding:40px 20px}
  button{height:46px;width:100%;margin:8px 0;border-radius:11px;border:1px solid #ddd;background:#fff;font:15px inherit}
</style></head>
<body><main>
  <h1>anton fixture</h1>
  <div id="exercise"><p>Ich (( ++habe )) heute keine Zeit.</p>
  <button class="option">habe</button><button class="option">hat</button>
  <button id="check">Prüfen</button></div>
</main>
<script>
  var slide = { atom: { b: "Ich (( ++habe )) heute keine Zeit." }, trainer: "gap", div: document.getElementById("exercise") };
  window.app = { currentPage: { levelPlayer: {
    lessonPageUid: "fixture", currentSlideIndex: 0, currentSlide: slide, slides: [slide],
    progressBar: { green: 0, getStats: function () { return { totalGreen: 0, totalRed: 0, totalProgressElements: 4 }; }, showGreen: function () { this.green++; } },
    playNextSlide: function () { this.currentSlideIndex++; }
  } } };
  window.log = { log: function () {} };
</script></body></html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(fixture);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await webkit.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

await page.addInitScript({ content: bundle });
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(1400);

const report = await page.evaluate(() => {
  const host = document.getElementById("anton-cheat-host");
  const root = host && host.shadowRoot && host.shadowRoot.querySelector(".amethyst-root");
  const orb = root && root.querySelector(".orb");
  const shell = root && root.querySelector(".shell");
  const cs = (el) => el ? getComputedStyle(el) : null;
  const orbStyle = cs(orb);
  const shellStyle = cs(shell);
  const css = host && host.shadowRoot && host.shadowRoot.querySelector("style")
    ? host.shadowRoot.querySelector("style").textContent
    : "";
  return {
    bundle: (window.__amethyst && window.__amethyst.version) || null,
    cssHostRules: (css.match(/:host/g) || []).length,
    cssIdRules: (css.match(/#anton-cheat-host/g) || []).length,
    flag: !!window.__antonCheatLoaded,
    api: !!(window.__amethyst && window.__amethyst.ui),
    host: !!host,
    root: !!root,
    shadowChars: host && host.shadowRoot ? host.shadowRoot.innerHTML.length : 0,
    orb: orb ? { display: orbStyle.display, opacity: orbStyle.opacity, visibility: orbStyle.visibility, rect: orb.getBoundingClientRect().toJSON() } : null,
    shell: shell ? { display: shellStyle.display, opacity: shellStyle.opacity, visibility: shellStyle.visibility, rect: shell.getBoundingClientRect().toJSON() } : null,
    openClass: root ? root.className : null,
    hostHidden: host ? host.getAttribute("data-hidden") : null,
    rootClass: document.documentElement.className
  };
});

await page.evaluate(() => window.__amethyst && window.__amethyst.open());
await page.waitForTimeout(500);
const afterOpen = await page.evaluate(() => {
  const host = document.getElementById("anton-cheat-host");
  const root = host.shadowRoot.querySelector(".amethyst-root");
  const shell = root.querySelector(".shell");
  const cs = getComputedStyle(shell);
  return { rootClass: root.className, display: cs.display, opacity: cs.opacity, rect: shell.getBoundingClientRect().toJSON() };
});

console.log(JSON.stringify({ errors, report, afterOpen }, null, 2));
await page.screenshot({ path: join(root, "dist", "webkit-smoke.png") });
await browser.close();
server.close();

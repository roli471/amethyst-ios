/* Chromium extension smoke test: load extension/ unpacked, serve a local
 * ANTON-shaped fixture at https://anton.app/, and verify the panel mounts. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ext = process.argv[2] || join(root, "extension");

const fixture = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>anton</title>
<style>html,body{margin:0;height:100%;background:#f7f4ee;font:16px system-ui,sans-serif}main{padding:40px}</style>
</head><body><main><h1>anton fixture</h1><p>Ich (( ++habe )) heute keine Zeit.</p>
<button class="option">habe</button><button class="option">hat</button><button>Prüfen</button></main>
<script>
  var slide = { atom: { b: "Ich (( ++habe )) heute keine Zeit." }, trainer: "gap" };
  window.app = { currentPage: { levelPlayer: {
    lessonPageUid: "fixture", currentSlideIndex: 0, currentSlide: slide, slides: [slide],
    progressBar: { green: 0, getStats: function () { return { totalGreen: 0, totalRed: 0, totalProgressElements: 4 }; }, showGreen: function () { this.green++; } },
    playNextSlide: function () {}
  } } };
</script></body></html>`;

const profile = mkdtempSync(join(tmpdir(), "amethyst-ext-"));
const context = await chromium.launchPersistentContext(profile, {
  headless: false,
  args: [
    `--disable-extensions-except=${ext}`,
    `--load-extension=${ext}`,
    "--no-first-run",
    "--no-default-browser-check"
  ]
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

await page.route("https://anton.app/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fixture }));
await page.goto("https://anton.app/", { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(2500);

const report = await page.evaluate(() => {
  const host = document.getElementById("anton-cheat-host");
  const root = host && host.shadowRoot && host.shadowRoot.querySelector(".amethyst-root");
  const orb = root && root.querySelector(".orb");
  const shell = root && root.querySelector(".shell");
  const style = (el) => el ? { display: getComputedStyle(el).display, opacity: getComputedStyle(el).opacity, rect: el.getBoundingClientRect().toJSON() } : null;
  return {
    flag: !!window.__antonCheatLoaded,
    api: !!window.__amethyst,
    host: !!host,
    root: !!root,
    orb: style(orb),
    shell: style(shell)
  };
});

await page.evaluate(() => window.__amethyst && window.__amethyst.open());
await page.waitForTimeout(500);
const opened = await page.evaluate(() => {
  const shell = document.getElementById("anton-cheat-host").shadowRoot.querySelector(".shell");
  return { display: getComputedStyle(shell).display, opacity: getComputedStyle(shell).opacity, rect: shell.getBoundingClientRect().toJSON() };
});

const workers = context.serviceWorkers().map((w) => w.url());
console.log(JSON.stringify({ errors, workers, report, opened }, null, 2));
await page.screenshot({ path: join(root, "dist", "extension-smoke.png") });
await context.close();

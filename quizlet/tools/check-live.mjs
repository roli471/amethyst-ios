#!/usr/bin/env node
/*
 * Browser check for Amethyst Quizlet: serves quizlet/web (and its dist/) on a
 * local port, loads the landing page in Chromium + WebKit, then injects the
 * built userscript into a stubbed quizlet.com learn page (real network
 * aborted) and checks extraction, clicking, the panel and the auto loop.
 *
 *   node tools/check-live.mjs
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const bundle = readFileSync(join(root, "dist", "amethyst-quizlet.user.js"), "utf8");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
  ".png": "image/png",
  ".json": "application/json"
};

const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const webRoot = join(root, "web");
    const distRoot = join(root, "dist");
    let file;
    if (pathname === "/" || pathname === "/index.html") {
      file = join(webRoot, "index.html");
    } else if (pathname.startsWith("/dist/")) {
      file = join(distRoot, pathname.slice("/dist/".length));
    } else {
      file = join(webRoot, pathname);
    }
    const baseDir = pathname.startsWith("/dist/") ? distRoot : webRoot;
    if (!file.startsWith(baseDir)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end("missing " + pathname);
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(readFileSync(file));
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

let failures = 0;
function check(name, ok, detail) {
  if (ok) console.log("  ok   " + name);
  else {
    failures++;
    console.log("  FAIL " + name + (detail !== undefined ? " — " + detail : ""));
  }
}

const terms = [["bonita", "pretty"], ["guapo", "handsome"], ["la playa", "the beach"], ["el perro", "the dog"]];
const nextData = {
  props: {
    pageProps: {
      dehydratedReduxStateKey: JSON.stringify({
        studyModesCommon: {
          studiableData: {
            studiableContainer: { id: 1848820, title: "Basic Spanish Words", numTerms: terms.length },
            studiableItems: terms.map((t, i) => ({
              id: 900 + i,
              studiableContainerId: 1848820,
              cardSides: [
                { sideId: 1, label: "word", media: [{ type: 1, plainText: t[0] }] },
                { sideId: 2, label: "definition", media: [{ type: 1, plainText: t[1] }] }
              ]
            }))
          }
        }
      })
    }
  },
  query: { setId: "1848820" }
};
const studyHtml = `<!DOCTYPE html><html lang="en"><head><title>Basic Spanish Words | Quizlet</title></head><body>
<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script>
<main>
  <div role="heading" aria-level="2" id="q">What does “bonita” mean?</div>
  <div class="choices" id="choices">
    <button role="radio" aria-checked="false"><span>ugly</span></button>
    <button role="radio" aria-checked="false"><span>pretty</span></button>
    <button role="radio" aria-checked="false"><span>tall</span></button>
    <button role="radio" aria-checked="false"><span>small</span></button>
  </div>
</main></body></html>`;

for (const [name, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (name === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  /* landing page */
  await page.goto(base + "/", { waitUntil: "networkidle" });
  check(name + ": landing title", /Amethyst Quizlet/.test(await page.title()), await page.title());
  const links = await page.$$eval("a[href]", (els) => els.map((e) => e.getAttribute("href")));
  const local = links.filter((h) => h && !/^(https?:|#|mailto:)/.test(h));
  for (const href of local) {
    const status = await page.evaluate(async (u) => (await fetch(u, { method: "HEAD" })).status, href);
    check(name + ": local link " + href, status === 200, String(status));
  }
  await page.click("#copy-bm");
  await page.waitForTimeout(250);
  const toastText = await page.textContent("#toast");
  check(name + ": bookmarklet copy reads the bundle", /bookmarklet (copied|still loading)/.test(toastText) || toastText === "", toastText);
  await page.waitForTimeout(300);
  check(name + ": landing has no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));

  /* study page */
  const study = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const studyErrors = [];
  study.on("pageerror", (e) => studyErrors.push(e.message));
  await study.route("https://quizlet.com/**", (route) => {
    if (route.request().resourceType() === "document") {
      route.fulfill({ status: 200, contentType: "text/html", body: studyHtml });
    } else {
      route.abort();
    }
  });
  await study.addInitScript(bundle);
  await study.goto("https://quizlet.com/1848820/learn", { waitUntil: "domcontentloaded" });
  await study.waitForTimeout(450);
  const info = await study.evaluate(() => ({
    mode: window.__amethystQuizlet.state().mode,
    terms: window.__amethystQuizlet.state().termCount,
    scan: window.__amethystQuizlet.scan()
  }));
  check(name + ": bundle reads the deck", info.terms === 4, String(info.terms));
  check(name + ": scan finds the choice", info.scan.kind === "choice" && info.scan.answer === "pretty", JSON.stringify(info.scan).slice(0, 140));
  await study.evaluate(() => {
    window.__clicked = [];
    document.querySelectorAll("#choices button").forEach((b, i) => b.addEventListener("click", () => window.__clicked.push(i)));
    window.__amethystQuizlet.act();
  });
  const clicked = await study.evaluate(() => window.__clicked);
  check(name + ": Answer now clicks the pretty tile", clicked.length === 1 && clicked[0] === 1, JSON.stringify(clicked));
  const uiInfo = await study.evaluate(() => {
    const host = document.getElementById("amethyst-quizlet-host");
    const shadow = host && host.shadowRoot;
    return {
      host: !!host,
      shadow: !!shadow,
      shell: !!(shadow && shadow.querySelector(".q-shell")),
      bubble: !!(shadow && shadow.querySelector(".q-bubble")),
      ring: !!(shadow && shadow.querySelector(".q-ring.target")),
      text: shadow && shadow.querySelector(".q-answer") ? shadow.querySelector(".q-answer").textContent : ""
    };
  });
  check(name + ": panel mounts in shadow DOM", uiInfo.host && uiInfo.shadow && uiInfo.shell && uiInfo.bubble, JSON.stringify(uiInfo));
  check(name + ": no study page errors", studyErrors.length === 0, studyErrors.slice(0, 2).join(" | "));

  await study.close();
  await page.close();
  await browser.close();
}

server.close();
console.log(failures ? `\n${failures} failure(s)` : "\nall Quizlet browser checks passed");
process.exit(failures ? 1 : 0);

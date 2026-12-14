#!/usr/bin/env node
/*
 * Stitches src/*.js into the injector that ships to the iOS wrapper, the
 * GitHub Pages build and the browser extension. One file, one IIFE.
 *
 *   node tools/build.mjs          build everything
 *   node tools/build.mjs --check  build + parse each module
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const src = join(root, "src");

const files = readdirSync(src)
  .filter((f) => /^\d{2}-.*\.js$/.test(f))
  .sort();

if (!files.length) {
  console.error("no source modules in src/");
  process.exit(1);
}

const modules = files.map((f) => {
  const body = readFileSync(join(src, f), "utf8");
  return { name: f, body: body.trimEnd() };
});

const banner = `/* AMETHYST — built from src/ (${files.length} modules).
 * Injector for anton.app. Local only: no proxy, no certificate, no server.
 * Regenerate with: node tools/build.mjs
 */`;

const bundle = [
  banner,
  "(function () {",
  '"use strict";',
  "",
  ...modules.map((m) => `// ---- ${m.name} ----\n${m.body}\n`),
  "})();",
  ""
].join("\n");

/* syntax check with Node's parser via vm.Script */
try {
  new vm.Script(bundle, { filename: "amethyst.bundle.js" });
} catch (err) {
  console.error("bundle does not parse:");
  console.error(err && err.stack ? err.stack.split("\n").slice(0, 8).join("\n") : err);
  process.exit(1);
}

const targets = [
  join(root, "ios", "AntonCheat", "AntonCheat.js"),
  join(root, "web", "amethyst.js"),
  join(root, "extension", "amethyst.js")
];

for (const target of targets) {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bundle, "utf8");
  const kb = (Buffer.byteLength(bundle) / 1024).toFixed(1);
  console.log(`wrote ${target.replace(root + "\\", "").replace(root + "/", "")} — ${kb} KB`);
}

/* userscript: metadata block + the same bundle */
mkdirSync(join(root, "dist"), { recursive: true });
const userscript = `// ==UserScript==
// @name         Amethyst for ANTON
// @namespace    llc.olltaterfx.amethyst
// @version      3.2.5
// @description  On-device answer key, autopilot and score lab for anton.app
// @match        https://anton.app/*
// @match        https://*.anton.app/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

${bundle}`;
writeFileSync(join(root, "dist", "amethyst.user.js"), userscript, "utf8");
console.log("wrote dist\\amethyst.user.js");

/* Shortcuts probe: tiny script that proves the action runs on the live tab and
   reports whether page-world globals are reachable. Paste into
   "Run JavaScript on Webpage" before the full injector. */
const probe = `/* AMETHYST probe — Run JavaScript on Webpage, then add "Show Result". */
(function () {
  var out = "href=" + location.href +
    " | ready=" + document.readyState +
    " | app=" + (typeof window.app) +
    " | log=" + (typeof window.log) +
    " | host=" + !!document.getElementById("anton-cheat-host");
  try {
    var old = document.getElementById("amethyst-probe");
    if (old) old.remove();
    var box = document.createElement("div");
    box.id = "amethyst-probe";
    box.textContent = "AMETHYST PROBE OK · " + out;
    box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;" +
      "background:#120811;color:#ffd166;border:1px solid #ffd166;border-radius:10px;" +
      "padding:10px 12px;font:600 12px/1.45 -apple-system,system-ui,sans-serif;word-break:break-all";
    (document.body || document.documentElement).appendChild(box);
  } catch (e) {}
  try { if (typeof completion === "function") completion(out); } catch (e2) {}
})();
`;
writeFileSync(join(root, "dist", "shortcut-probe.js"), probe, "utf8");
console.log("wrote dist\\shortcut-probe.js — " + (probe.length / 1024).toFixed(1) + " KB");

/* bookmarklet: the whole bundle, URI-encoded */
const bookmarklet = "javascript:" + encodeURIComponent(
  "/* amethyst v3 */" + bundle
);
writeFileSync(join(root, "dist", "bookmarklet.txt"), bookmarklet, "utf8");
console.log(`wrote dist\\bookmarklet.txt — ${(bookmarklet.length / 1024).toFixed(1)} KB`);

console.log(`\nmodules: ${files.join("  ")}`);


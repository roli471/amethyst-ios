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
// @version      3.0.1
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

/* bookmarklet: the whole bundle, URI-encoded */
const bookmarklet = "javascript:" + encodeURIComponent(
  "/* amethyst v3 */" + bundle
);
writeFileSync(join(root, "dist", "bookmarklet.txt"), bookmarklet, "utf8");
console.log(`wrote dist\\bookmarklet.txt — ${(bookmarklet.length / 1024).toFixed(1)} KB`);

console.log(`\nmodules: ${files.join("  ")}`);


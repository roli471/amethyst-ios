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
import { deflateRawSync } from "node:zlib";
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
  const body = readFileSync(join(src, f), "utf8").replace(/\r\n/g, "\n");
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
const headerSrc = readFileSync(join(src, "00-header.js"), "utf8");
const versionMatch = /var VERSION = "([^"]+)"/.exec(headerSrc);
const version = versionMatch ? versionMatch[1] : "0.0.0";
mkdirSync(join(root, "dist"), { recursive: true });
const userscript = `// ==UserScript==
// @name         Amethyst for ANTON
// @namespace    llc.olltaterfx.amethyst
// @version      ${version}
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

/* Userscripts app on iOS takes a folder of .user.js files. Ship the same file
   inside a store-only zip so the folder can be filled from Files in one move. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zipOne(name, text) {
  const data = Buffer.from(text, "utf8");
  const deflated = deflateRawSync(data, { level: 9 });
  const nameBuf = Buffer.from(name, "utf8");
  const crc = crc32(data);
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(0, 10);
  local.writeUInt16LE(0x21, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(deflated.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);
  nameBuf.copy(local, 30);

  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(0, 12);
  central.writeUInt16LE(0x21, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(deflated.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(0, 42);
  nameBuf.copy(central, 46);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(local.length + deflated.length, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([local, deflated, central, end]);
}

const userscriptsZip = zipOne("amethyst.user.js", userscript);
writeFileSync(join(root, "dist", "amethyst-userscripts.zip"), userscriptsZip);
console.log(`wrote dist\\amethyst-userscripts.zip — ${(userscriptsZip.length / 1024).toFixed(1)} KB`);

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


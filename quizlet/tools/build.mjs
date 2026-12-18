#!/usr/bin/env node
/*
 * Stitches src/*.js into one injector for Quizlet: web build, extension content
 * script, userscript, bookmarklet, the iOS Userscripts folder zip, the
 * unpacked-extension zip and the copy the iOS wrapper bundles.
 *
 *   node tools/build.mjs          build everything
 *   node tools/build.mjs --check  build + parse the bundle
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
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

const version = (readFileSync(join(src, "00-header.js"), "utf8").match(/VERSION = "([^"]+)"/) || [])[1] || "0.0.0";

const banner = `/* AMETHYST QUIZLET — built from src/ (${files.length} modules).
 * Injector for quizlet.com. Local only: no proxy, no certificate, no server.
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

try {
  new vm.Script(bundle, { filename: "amethyst-quizlet.bundle.js" });
} catch (err) {
  console.error("bundle does not parse:");
  console.error(err && err.stack ? err.stack.split("\n").slice(0, 8).join("\n") : err);
  process.exit(1);
}

const writes = [];
function emit(relative, data) {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  writes.push([relative, Buffer.isBuffer(data) ? data.length : Buffer.byteLength(data, "utf8")]);
}

for (const target of ["web/amethyst-quizlet.js", "extension/amethyst-quizlet.js"]) {
  emit(target, bundle);
}

const userscript = `// ==UserScript==
// @name         Amethyst Quizlet
// @namespace    llc.olltaterfx.amethyst.quizlet
// @version      ${version}
// @description  On-device answer key, auto-answer and match solver for quizlet.com
// @match        https://quizlet.com/*
// @match        https://*.quizlet.com/*
// @match        https://quizlet.live/*
// @match        https://*.quizlet.live/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

${bundle}`;
emit("dist/amethyst-quizlet.user.js", userscript);

const probe = `/* AMETHYST QUIZLET probe — paste into Shortcuts "Run JavaScript on Webpage". */
(function () {
  var api = window.__amethystQuizlet;
  var out = "href=" + location.href +
    " | ready=" + document.readyState +
    " | host=" + !!document.getElementById("amethyst-quizlet-host") +
    " | injector=" + (api ? "v" + api.version : "missing");
  if (api) {
    try {
      var st = api.state();
      out += " | mode=" + st.mode +
        " | terms=" + st.termCount +
        " (+" + st.manualCount + " manual)" +
        " | source=" + st.source +
        " | set=" + (st.setId || "-") +
        " | scan=" + (st.scan ? st.scan.kind : "-");
    } catch (e) {}
  }
  try {
    var box = document.createElement("div");
    box.textContent = "AMETHYST QUIZLET PROBE · " + out;
    box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;" +
      "background:#0b0d28;color:#9fb0ff;border:1px solid #8ea0ff;border-radius:10px;" +
      "padding:10px 12px;font:600 12px/1.45 -apple-system,system-ui,sans-serif;word-break:break-all";
    (document.body || document.documentElement).appendChild(box);
  } catch (e) {}
  try { if (typeof completion === "function") completion(out); } catch (e2) {}
})();
`;
emit("dist/quizlet-probe.js", probe);

const bookmarklet = "javascript:" + encodeURIComponent("/* amethyst quizlet " + version + " */" + bundle);
emit("dist/quizlet-bookmarklet.txt", bookmarklet);

/* ---- zip writer: store metadata, deflate the payloads ---- */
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

function zipFiles(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const deflated = deflateRawSync(data, { level: 9 });
    const nameBuf = Buffer.from(entry.name, "utf8");
    const crc = crc32(data);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); /* UTF-8 names */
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
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(deflated.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    locals.push(local, deflated);
    centrals.push(central);
    offset += local.length + deflated.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const userscriptsZip = zipFiles([{ name: "amethyst-quizlet.user.js", data: userscript }]);
emit("dist/amethyst-quizlet-userscripts.zip", userscriptsZip);

/* the unpacked extension, zipped exactly as the folder sits */
const extensionEntries = [
  { name: "manifest.json", data: readFileSync(join(root, "extension", "manifest.json")) },
  { name: "amethyst-quizlet.js", data: bundle }
];
const iconDir = join(root, "extension", "icons");
if (existsSync(iconDir)) {
  for (const icon of readdirSync(iconDir).filter((f) => f.endsWith(".png")).sort()) {
    extensionEntries.push({ name: "icons/" + icon, data: readFileSync(join(iconDir, icon)) });
  }
}
const extensionZip = zipFiles(extensionEntries);
emit("dist/amethyst-quizlet-extension.zip", extensionZip);

/* the static site downloads from its own dist/ folder */
for (const name of [
  "amethyst-quizlet.user.js",
  "amethyst-quizlet-userscripts.zip",
  "amethyst-quizlet-extension.zip",
  "quizlet-bookmarklet.txt",
  "quizlet-probe.js"
]) {
  const target = join(root, "dist", name);
  emit("web/dist/" + name, readFileSync(target));
}

/* the iOS wrapper bundles the same injector next to AntonCheat.js and AmethystKahoot.js */
const iosDir = resolve(root, "..", "ios", "AntonCheat");
if (existsSync(iosDir)) {
  emit("../ios/AntonCheat/AmethystQuizlet.js", bundle);
}

for (const [name, size] of writes) {
  console.log(`wrote ${name} — ${(size / 1024).toFixed(1)} KB`);
}
console.log(`\nmodules: ${files.join("  ")} · version ${version}`);

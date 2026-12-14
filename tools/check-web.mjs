/* Static checks for the web build: inline scripts parse, local links resolve,
 * and the injector bundle referenced by the pages exists. */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "web");
let failures = 0;

function fail(message) {
  failures++;
  console.log("  FAIL " + message);
}

const pages = readdirSync(web).filter((f) => f.endsWith(".html"));
for (const page of pages) {
  const html = readFileSync(join(web, page), "utf8");
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, code] of scripts) {
    try {
      new vm.Script(code, { filename: page });
    } catch (err) {
      fail(`${page}: inline script does not parse — ${err.message}`);
    }
  }
  const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const link of links) {
    if (/^(https?:|data:|javascript:|#)/.test(link)) continue;
    const clean = link.split("?")[0].split("#")[0];
    // Pages stages web/ → site root and dist/ → site root/dist, so a dist/ link
    // resolves against the repo root, not against web/.
    const target = clean.startsWith("dist/") ? join(root, clean) : join(web, clean);
    if (!existsSync(target)) fail(`${page}: missing local asset ${link}`);
  }
  console.log(`  ok   ${page} — ${scripts.length} inline script(s), ${links.length} link(s)`);
}

for (const required of [
  "web/amethyst.js",
  "web/style.css",
  "extension/manifest.json",
  "extension/amethyst.js",
  "extension/INSTALL.txt",
  "extension/icons/icon16.png",
  "extension/icons/icon32.png",
  "extension/icons/icon48.png",
  "extension/icons/icon128.png",
  "dist/amethyst.user.js",
  "dist/bookmarklet.txt",
  "dist/shortcut-probe.js",
  "dist/amethyst-userscripts.zip",
  "ios/AntonCheat/AntonCheat.js"
]) {
  if (!existsSync(join(root, required))) fail("missing build output: " + required);
  else console.log("  ok   " + required);
}

/* the manifest must point at files that exist in the loaded folder */
const manifest = JSON.parse(readFileSync(join(root, "extension/manifest.json"), "utf8"));
if (manifest.manifest_version !== 3) fail("extension manifest is not MV3");
for (const file of [
  ...Object.values(manifest.icons || {}),
  ...(manifest.content_scripts || []).flatMap((cs) => cs.js || [])
]) {
  if (!existsSync(join(root, "extension", file))) fail("manifest references missing file: " + file);
}

console.log(failures ? `\n${failures} failure(s)` : "\nweb build clean");
process.exit(failures ? 1 : 0);

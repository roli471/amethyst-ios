/* Static checks for the web build: inline scripts parse, local links resolve,
 * and the injector bundles referenced by the pages exist. */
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

const sites = [
  { name: "", webDir: join(root, "web"), stageDir: "" },
  { name: "kahoot", webDir: join(root, "kahoot", "web"), stageDir: "kahoot" },
  { name: "quizlet", webDir: join(root, "quizlet", "web"), stageDir: "quizlet" }
];

for (const site of sites) {
  if (!existsSync(site.webDir)) continue;
  const pages = readdirSync(site.webDir).filter((f) => f.endsWith(".html"));
  for (const page of pages) {
    const label = (site.stageDir ? site.stageDir + "/" : "") + page;
    const html = readFileSync(join(site.webDir, page), "utf8");
    const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
    for (const [, code] of scripts) {
      try {
        new vm.Script(code, { filename: label });
      } catch (err) {
        fail(`${label}: inline script does not parse — ${err.message}`);
      }
    }
    const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    for (const link of links) {
      if (/^(https?:|data:|javascript:|#)/.test(link)) continue;
      const clean = link.split("?")[0].split("#")[0];
      let target;
      if (!site.stageDir && clean.startsWith("kahoot/")) {
        target = join(root, "kahoot", "web", clean.slice("kahoot/".length));
      } else if (!site.stageDir && clean.startsWith("quizlet/")) {
        target = join(root, "quizlet", "web", clean.slice("quizlet/".length));
      } else {
        // Pages stages dist/ → site root/dist, so a dist/ link in a page resolves
        // against that site's repo directory, not against its web/ folder.
        target = clean.startsWith("dist/")
          ? join(site.webDir, "..", clean)
          : join(site.webDir, clean);
      }
      if (!existsSync(target)) fail(`${label}: missing local asset ${link}`);
    }
    console.log(`  ok   ${label} — ${scripts.length} inline script(s), ${links.length} link(s)`);
  }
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
  "ios/AntonCheat/AntonCheat.js",
  "kahoot/web/amethyst-kahoot.js",
  "kahoot/extension/manifest.json",
  "kahoot/extension/amethyst-kahoot.js",
  "kahoot/dist/amethyst-kahoot.user.js",
  "kahoot/dist/amethyst-kahoot-userscripts.zip",
  "kahoot/dist/amethyst-kahoot-extension.zip",
  "kahoot/dist/kahoot-bookmarklet.txt",
  "kahoot/dist/kahoot-probe.js",
  "ios/AntonCheat/AmethystKahoot.js",
  "quizlet/web/amethyst-quizlet.js",
  "quizlet/extension/manifest.json",
  "quizlet/extension/amethyst-quizlet.js",
  "quizlet/dist/amethyst-quizlet.user.js",
  "quizlet/dist/amethyst-quizlet-userscripts.zip",
  "quizlet/dist/amethyst-quizlet-extension.zip",
  "quizlet/dist/quizlet-bookmarklet.txt",
  "quizlet/dist/quizlet-probe.js",
  "ios/AntonCheat/AmethystQuizlet.js"
]) {
  if (!existsSync(join(root, required))) fail("missing build output: " + required);
  else console.log("  ok   " + required);
}

/* each manifest must point at files that exist in its loaded folder */
const manifests = [
  ["extension", join(root, "extension")],
  ["kahoot/extension", join(root, "kahoot", "extension")],
  ["quizlet/extension", join(root, "quizlet", "extension")]
];
for (const [label, dir] of manifests) {
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  if (manifest.manifest_version !== 3) fail(label + " manifest is not MV3");
  for (const file of [
    ...Object.values(manifest.icons || {}),
    ...(manifest.content_scripts || []).flatMap((cs) => cs.js || [])
  ]) {
    if (!existsSync(join(dir, file))) fail(label + " manifest references missing file: " + file);
  }
}

console.log(failures ? `\n${failures} failure(s)` : "\nweb build clean");
process.exit(failures ? 1 : 0);

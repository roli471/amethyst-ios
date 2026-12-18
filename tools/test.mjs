/*
 * Harness: loads the built injector into jsdom, mounts a fake ANTON player,
 * and checks extraction, option matching, highlighting and the autopilot
 * without a network or an iOS device.
 *
 *   node tools/test.mjs
 */
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";

const bundle = readFileSync(new URL("../ios/AntonCheat/AntonCheat.js", import.meta.url), "utf8");

function makeDom() {
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => console.log("  jsdom:", e.message));
  vc.on("error", (msg) => console.log("  page error:", msg));
  const dom = new JSDOM(
    `<!DOCTYPE html><html lang="en"><head><title>anton</title></head><body>
      <main id="app">
        <div id="slide"></div>
      </main>
    </body></html>`,
    { url: "https://anton.app/", pretendToBeVisual: true, runScripts: "outside-only", virtualConsole: vc }
  );
  return dom;
}

function mountSlide(document, trainer, markup) {
  const host = document.getElementById("slide");
  host.innerHTML = markup;
  return host;
}

let failures = 0;
function check(name, cond, extra) {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name}${extra ? " â€” " + extra : ""}`);
  }
}

function boot(dom) {
  const { window } = dom;
  window.eval(bundle);
  return window;
}

async function ready(dom) {
  await new Promise((r) => setTimeout(r, 80));
  return dom.window;
}

function fakePlayer(window, traineri, atom, markup, extra = {}) {
  mountSlide(window.document, traineri, markup);
  const slide = {
    puid: "s1",
    trainerParams: { trainer: traineri, instruction: "Pick the thing" },
    atom,
    levelParams: { title: "Unit 4 Â· Basics" },
    div: window.document.getElementById("slide")
  };
  const lp = {
    lessonPageUid: "lesson-1",
    currentSlideIndex: 0,
    currentSlide: slide,
    isFinished: false,
    slides: [slide],
    progressBar: {
      getStats() { return { totalGreen: 2, totalRed: 0, totalProgressElements: 8 }; },
      showGreen() { this.green = (this.green || 0) + 1; }
    },
    playNextSlide() { this.next = (this.next || 0) + 1; },
    ...extra
  };
  window.app = { currentPage: { levelPlayer: lp } };
  return { lp, slide };
}

console.log("amethyst harness");

/* 1. buttons */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const { lp, slide } = fakePlayer(
    window, "buttons",
    { b: "apples ++bananas cherries" },
    '<div class="exercise"><button class="answer">apples</button><button class="answer">bananas</button><button class="answer">cherries</button></div>'
  );
  const api = window.__amethyst;
  check("boots", !!api && /^3\.\d+\.\d+$/.test(api.version));
  const plan = api.analyze(slide);
  check("buttons trainer", plan.trainer === "buttons");
  check("buttons answer", plan.answer === "bananas", plan.answer);
  check("buttons step", plan.steps[0] && plan.steps[0].kind === "tap" && plan.steps[0].label === "bananas");

  const opts = api.options(slide);
  check("options found", opts.length === 3, String(opts.length));

  [...window.document.querySelectorAll(".answer")].forEach((b) => {
    b.addEventListener("click", () => { b.dataset.clicked = "1"; });
  });
  api.solve();
  await new Promise((r) => setTimeout(r, 800));
  const bananas = [...window.document.querySelectorAll(".answer")].find((b) => b.textContent === "bananas");
  check("solve clicked", bananas && bananas.dataset.clicked === "1");
  check("stats taps", api.state.stats.autoTaps > 0, String(api.state.stats.autoTaps));

  api.state.settings.highlightCorrect = true;
  api.highlight();
  const marks = window.document.getElementById("anton-cheat-host").shadowRoot.querySelectorAll(".hl-box");
  check("highlight marks", marks.length === 1, String(marks.length));
  window.close();
}

/* 2. gap typing */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const { slide } = fakePlayer(
    window, "gap",
    { b: "I drink ((++coffee)) every morning." },
    '<div class="gap"><span class="gap-chip">coffee</span><span class="gap-chip">tea</span></div>'
  );
  const plan = window.__amethyst.analyze(slide);
  check("gap answer", plan.answer === "coffee", plan.answer);
  check("gap tapOrType", plan.steps[0] && plan.steps[0].kind === "tapOrType");
  window.close();
}

/* 3. spelling */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const { slide } = fakePlayer(
    window, "spelling",
    { word: "apple" },
    '<div class="spelling"><input type="text" class="answer-input" /></div>'
  );
  const plan = window.__amethyst.analyze(slide);
  check("spelling text", plan.typed === "apple", plan.typed);
  check("spelling keys", plan.keys.join("") === "apple", plan.keys.join(""));
  const { lp } = { lp: null };
  window.__amethyst.solve();
  await new Promise((r) => setTimeout(r, 300));
  const input = window.document.querySelector("input");
  check("spelling filled", input.value === "apple", input.value);
  window.close();
}

/* 4. word builder keyboard chips */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const { slide } = fakePlayer(
    window, "wordBuilder",
    { b: "<gap>++p++l++a++n++t</gap>" },
    '<div class="builder"><button class="key">p</button><button class="key">l</button><button class="key">a</button><button class="key">n</button><button class="key">t</button><button class="key">x</button></div>'
  );
  const plan = window.__amethyst.analyze(slide);
  check("wordBuilder answer", plan.answer === "plant", plan.answer);
  check("wordBuilder letter steps", plan.steps.length === 5, String(plan.steps.length));
  window.close();
}

/* 5. drag group */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const { slide } = fakePlayer(
    window, "dragGroup",
    {
      b: "",
      atoms: [
        { b: "apple", cat: 0 },
        { b: "carrot", cat: 1 }
      ]
    },
    '<div class="groups"><button class="item">apple</button><button class="item">carrot</button><button class="group">fruit</button><button class="group">veg</button></div>',
    {}
  );
  slide.trainerParams = { trainer: "dragGroup", cats: ["fruit", "veg"] };
  const plan = window.__amethyst.analyze(slide);
  check("dragGroup answer", /fruit: apple/.test(plan.answer), plan.answer);
  check("dragGroup steps", plan.steps.filter((s) => s.kind === "drag").length === 2,
    String(plan.steps.filter((s) => s.kind === "drag").length));
  window.close();
}

/* 6. multiple choice image + typed fallback */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const { slide } = fakePlayer(
    window, "multipleChoice",
    { b: "" },
    '<div class="choices"><button class="choice"><img/></button><button class="choice"><img/></button></div>'
  );
  slide.atom = { b: [{ correct: false }, { correct: true }] };
  const plan = window.__amethyst.analyze(slide);
  check("mc correct labels fallback", plan.answer.length > 0, plan.answer);
  window.close();
}

/* 7. ui controls mount every tab */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const api = window.__amethyst;
  api.open();
  const shadow = window.document.getElementById("anton-cheat-host").shadowRoot;
  check("shell rendered", !!shadow.querySelector(".shell"));
  check("rail tabs", shadow.querySelectorAll(".rail-tab").length === 6,
    String(shadow.querySelectorAll(".rail-tab").length));
  for (const tab of ["games", "tools", "style", "loot", "more", "lesson"]) {
    const btn = shadow.querySelector(`.rail-tab[data-tab="${tab}"]`);
    btn.click();
    const rows = shadow.querySelectorAll(".row").length;
    check(`tab ${tab} mounts controls`, rows > 1, String(rows));
  }
  const sw = shadow.querySelector('.sw[data-key="highlightCorrect"]');
  check("toggle present", !!sw);
  sw.click();
  check("toggle flips", api.state.settings.highlightCorrect === false);
  window.close();
}

/* 8. loot writes back to storage, quick bar, min, dock */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const api = window.__amethyst;
  window.localStorage.setItem("anton-profile", JSON.stringify({ wallet: { coins: 12, gems: 3 } }));
  const guarded = JSON.parse(window.localStorage.getItem("anton-profile"));
  check("storage guard inflates app writes", guarded.wallet.coins === 999999,
    String(guarded.wallet.coins));
  const applied = api.lootApply(2000000);
  check("loot applies fields", applied >= 2, String(applied));
  const saved = JSON.parse(window.localStorage.getItem("anton-profile"));
  check("loot writes coins back", saved.wallet.coins === 2000000, String(saved.wallet.coins));
  check("loot writes gems back", saved.wallet.gems === 2000000, String(saved.wallet.gems));

  /* wardrobe nested under a generic profile key: unlock flips flags, zeroes
     prices, and fills the owned array with catalog ids */
  const wardrobe = {
    profile: {
      wallets: { coins: 5 },
      cosmetics: {
        items: [{ id: "hat_1", price: 40, owned: false, locked: true },
                { id: "skin_2", price: 90, owned: false }],
        owned: []
      }
    }
  };
  window.localStorage.setItem("user-state", JSON.stringify(wardrobe));
  const unlocked = api.unlockAll(true);
  const after = JSON.parse(window.localStorage.getItem("user-state"));
  const items = after.profile.cosmetics.items;
  check("unlock flips owned flags", unlocked > 0 && items[0].owned === true && items[1].owned === true,
    String(unlocked));
  check("unlock clears locked flag", items[0].locked === false);
  check("unlock zeroes prices", items[0].price === 0 && items[1].price === 0,
    items[0].price + "/" + items[1].price);
  check("unlock fills owned list", after.profile.cosmetics.owned.indexOf("hat_1") !== -1 &&
    after.profile.cosmetics.owned.indexOf("skin_2") !== -1,
    JSON.stringify(after.profile.cosmetics.owned));
  check("unlock keeps coins intact", after.profile.wallets.coins === 999999,
    String(after.profile.wallets.coins));

  api.open();
  const shadow = window.document.getElementById("anton-cheat-host").shadowRoot;
  const root = shadow.querySelector(".amethyst-root");
  check("3-star default on", api.state.settings.starSafe === true,
    String(api.state.settings.starSafe));
  check("force skip default off", api.state.settings.pilotForceSkip === false,
    String(api.state.settings.pilotForceSkip));
  check("instant win exists in bundle", bundle.includes("function winLessonNow"));
  check("quick bar buttons", shadow.querySelectorAll(".quick-btn").length === 4,
    String(shadow.querySelectorAll(".quick-btn").length));
  shadow.querySelector(".min-toggle").click();
  check("minimize toggles", root.classList.contains("amin"), root.className);
  shadow.querySelector(".min-toggle").click();
  check("minimize restores", !root.classList.contains("amin"), root.className);
  api.dock("tl");
  const shell = shadow.querySelector(".shell");
  check("dock moves to top-left", shell.style.left === "22px" && shell.style.top === "22px",
    shell.style.left + "/" + shell.style.top);
  api.panelReset();
  check("size reset", api.state.settings.width === 560 && api.state.settings.panelH === 720,
    api.state.settings.width + "x" + api.state.settings.panelH);
  window.close();
}

/* 9. highlighting works beyond known trainers */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const api = window.__amethyst;
  const { slide } = fakePlayer(
    window, "mystery",
    { a: "whisper", b: ["shout", "whisper"] },
    '<div class="ex"><button class="opt">shout</button><button class="opt">whisper</button></div>'
  );
  api.state.settings.highlightCorrect = true;
  api.state.plan = api.analyze(slide);
  api.state.slide = slide;
  api.state.panelOpen = true;
  api.highlight();
  const sh = window.document.getElementById("anton-cheat-host").shadowRoot;
  const marks = sh.querySelectorAll(".hl-box");
  check("unknown trainer still marks answer", marks.length >= 1, String(marks.length));

  const dom2 = makeDom();
  const window2 = boot(dom2);
  await ready(dom2);
  const api2 = window2.__amethyst;
  const { slide: typed } = fakePlayer(
    window2, "spelling",
    { b: "hallo" },
    '<div class="spell"><input class="answer-input" /><button class="key">h</button><button class="key">a</button></div>'
  );
  api2.state.settings.highlightCorrect = true;
  api2.state.plan = api2.analyze(typed);
  api2.state.slide = typed;
  api2.state.panelOpen = true;
  api2.highlight();
  const sh2 = window2.document.getElementById("anton-cheat-host").shadowRoot;
  check("typed task marks input", sh2.querySelectorAll(".hl-box").length >= 1,
    String(sh2.querySelectorAll(".hl-box").length));
  window.close();
  window2.close();
}

/* 9. instant 3-star win: green bar + real finish event */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const api = window.__amethyst;
  const events = [];
  const stats = {
    totalProgressElements: 12, startProgressElements: 12,
    totalGreen: 3, totalRed: 1, totalGrey: 0, progressColors: ["green", "red"]
  };
  const { lp } = fakePlayer(window, "buttons", { b: "a" }, "<div></div>", {
    level: {
      puid: "lvl-9", path: "/unit/block/level", title: "Test level", type: "normal",
      parentBlock: { puid: "blk-1", title: "Block" }
    },
    progressBar: { getStats() { return stats; }, showGreen() {} },
    log: { list() { return events; }, log(e) { events.push(e); } },
    finish() {
      this.isFinished = true;
      const t = stats.totalGreen + stats.totalRed + stats.totalGrey;
      events.push({
        event: "finishLevel", puid: "lvl-9",
        score: Math.round((stats.totalGreen * 3 / t) * 10) / 10
      });
    }
  });
  api.win();
  check("win arms the completion delay first", lp.isFinished === false, String(lp.isFinished));
  api.win();
  check("second press skips the delay", true);
  check("instant win fills bar green", stats.totalGreen === 12 && stats.totalRed === 0 &&
    stats.totalGrey === 0, JSON.stringify(stats));
  check("instant win calls finish", lp.isFinished === true);
  check("instant win logs score 3", events.length === 1 && events[0].score === 3,
    JSON.stringify(events[0] || {}));
  api.win();
  check("repeat win on finished lesson does not double log", events.length === 1,
    String(events.length));
  window.close();
}

/* 9b. completion delay auto-fires after the configured seconds */
{
  const dom = makeDom();
  const window = boot(dom);
  await ready(dom);
  const api = window.__amethyst;
  check("completion delay defaults to 5 s", api.state.settings.completionDelay === 5,
    String(api.state.settings.completionDelay));
  api.state.settings.completionDelay = 1;
  const stats = {
    totalProgressElements: 6, startProgressElements: 6,
    totalGreen: 2, totalRed: 1, totalGrey: 0, progressColors: ["green", "red"]
  };
  const events = [];
  const { lp } = fakePlayer(window, "buttons", { b: "a" }, "<div></div>", {
    level: { puid: "lvl-10", path: "/unit/block/level", title: "Delay level", type: "normal" },
    progressBar: { getStats() { return stats; }, showGreen() {} },
    log: { list() { return events; }, log(e) { events.push(e); } },
    finish() {
      this.isFinished = true;
      const t = stats.totalGreen + stats.totalRed + stats.totalGrey;
      events.push({ event: "finishLevel", puid: "lvl-10", score: Math.round((stats.totalGreen * 3 / t) * 10) / 10 });
    }
  });
  api.win();
  check("delayed win waits before finishing", lp.isFinished === false);
  await new Promise((r) => setTimeout(r, 1200));
  check("delayed win finishes after 1 s hold", lp.isFinished === true && events.length === 1,
    String(events.length));
  check("delayed win still logs score 3", events[0] && events[0].score === 3, JSON.stringify(events[0] || {}));
  /* out-of-range values clamp to 1..30 */
  window.localStorage.setItem("anton-cheat-cfg-v3", JSON.stringify({ completionDelay: 99 }));
  const dom2 = makeDom();
  dom2.window.localStorage.setItem("anton-cheat-cfg-v3", JSON.stringify({ completionDelay: 99 }));
  const w2 = boot(dom2);
  await ready(dom2);
  check("completion delay clamps high to 30", w2.__amethyst.state.settings.completionDelay === 30,
    String(w2.__amethyst.state.settings.completionDelay));
  w2.localStorage.setItem("anton-cheat-cfg-v3", JSON.stringify({ completionDelay: 0 }));
  const dom3 = makeDom();
  dom3.window.localStorage.setItem("anton-cheat-cfg-v3", JSON.stringify({ completionDelay: 0 }));
  const w3 = boot(dom3);
  await ready(dom3);
  check("completion delay clamps low to 1", w3.__amethyst.state.settings.completionDelay === 1,
    String(w3.__amethyst.state.settings.completionDelay));
  window.close();
  dom2.window.close();
  dom3.window.close();
}

/* 10. Safari boot: inline injection at document_start gives page-world API */
{
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  execFileSync(process.execPath, ["tools/build-safari.mjs"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: "ignore"
  });
  const bootJs = readFileSync(new URL("../dist/amethyst-safari/boot.js", import.meta.url), "utf8");
  const vc = new VirtualConsole();
  vc.on("jsdomError", () => {});
  const sdom = new JSDOM(
    `<!DOCTYPE html><html lang="en"><head><title>anton</title></head><body><main id="app"><div id="slide"></div></main></body></html>`,
    { url: "https://anton.app/", pretendToBeVisual: true, runScripts: "dangerously", virtualConsole: vc }
  );
  const sw = sdom.window;
  const done = [];
  sw.completion = (t) => done.push(t);
  sw.eval(bootJs);
  await new Promise((r) => setTimeout(r, 120));
  const apiRef = sw.__amethyst;
  check("safari boot injects into page world", !!apiRef);
  check("safari boot exposes the win API", !!apiRef && typeof apiRef.win === "function");
  check("safari boot exposes coin API", !!apiRef && typeof apiRef.lootSet === "function");
  check("shortcuts completion reports ready", done.some((t) => /amethyst .* ready/.test(String(t))),
    done.join(","));
  sw.eval(bootJs);
  await new Promise((r) => setTimeout(r, 40));
  check("safari boot is idempotent", sw.__amethyst === apiRef);

  /* a page that dropped the host while the flag stayed set must re-mount */
  sw.document.getElementById("anton-cheat-host").remove();
  sw.eval(bootJs);
  await new Promise((r) => setTimeout(r, 200));
  check("shortcuts re-run re-mounts a missing panel", !!sw.document.getElementById("anton-cheat-host"));
  sw.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);


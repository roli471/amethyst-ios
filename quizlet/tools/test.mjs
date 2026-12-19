/*
 * Harness: loads the built injector into jsdom with Quizlet-shaped markup
 * (set lists, flashcards, learn/test prompts, dropdowns, match boards),
 * drives the API and the auto loop, and checks extraction, matching,
 * clicking, typing, match pairing, cache, network capture and the panel.
 *
 *   node tools/test.mjs
 */
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";

const bundle = readFileSync(new URL("../dist/amethyst-quizlet.user.js", import.meta.url), "utf8");

let failures = 0;
function check(name, ok, detail) {
  if (ok) {
    console.log("  ok   " + name);
  } else {
    failures++;
    console.log("  FAIL " + name + (detail !== undefined && detail !== "" ? " — " + detail : ""));
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeDom(html, url, opts = {}) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => {
    if (!/Could not parse CSS|Not implemented/.test(e.message)) console.log("  jsdom:", e.message);
  });
  const dom = new JSDOM(html, {
    url: url || "https://quizlet.com/",
    pretendToBeVisual: true,
    runScripts: "outside-only",
    virtualConsole: vc
  });
  const w = dom.window;
  w.Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, top: 0, left: 0, right: 40, bottom: 24, width: 40, height: 24 };
  };
  if (opts.fetch) w.fetch = opts.fetch;
  if (opts.storage) {
    for (const [k, v] of Object.entries(opts.storage)) w.localStorage.setItem(k, v);
  }
  return dom;
}

async function boot(html, url, opts = {}) {
  const dom = makeDom(html, url, opts);
  const w = dom.window;
  w.eval(bundle);
  await sleep(70);
  return { dom, w, api: w.__amethystQuizlet };
}

function nextData(terms, setTitle, setId, extraRedux) {
  const items = terms.map((t, i) => ({
    id: 900 + i,
    studiableContainerType: 1,
    studiableContainerId: Number(setId || 1848820),
    cardSides: [
      { sideId: 1, label: "word", media: [{ type: 1, plainText: t[0] }] },
      { sideId: 2, label: "definition", media: [{ type: 1, plainText: t[1] }] }
    ]
  }));
  const redux = Object.assign({
    studyModesCommon: {
      studiableData: {
        studiableContainer: { id: Number(setId || 1848820), title: setTitle || "Basic Spanish Words", numTerms: terms.length },
        studiableItems: items
      }
    }
  }, extraRedux || {});
  const next = {
    props: {
      pageProps: {
        dehydratedReduxStateKey: JSON.stringify(redux)
      }
    },
    query: { setId: String(setId || 1848820) }
  };
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(next)}</script>`;
}

const SET_TERMS = [
  ["bonita", "pretty"],
  ["guapo", "handsome"],
  ["la playa", "the beach"],
  ["el perro", "the dog"]
];

const setDomRows = `
  <section data-testid="terms-list">
    <div aria-label="Term">
      <div data-testid="set-page-term-card-side"><span class="TermText">bonita</span></div>
      <div data-testid="set-page-term-card-side"><span class="FormattedText">pretty</span></div>
    </div>
    <div aria-label="Term">
      <div data-testid="set-page-term-card-side"><span class="TermText">guapo</span></div>
      <div data-testid="set-page-term-card-side"><span class="FormattedText">handsome</span></div>
    </div>
    <div aria-label="Term">
      <div data-testid="set-page-term-card-side"><span class="TermText">la playa</span></div>
      <div data-testid="set-page-term-card-side"><span class="FormattedText">the beach</span></div>
    </div>
  </section>`;

/* 1. set page: DOM term rows load; lookup and panel work */
{
  const html = `<!DOCTYPE html><html><head><title>Basic Spanish Words Flashcards | Quizlet</title></head><body>
    <main>${setDomRows}</main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/basic-spanish-words-flash-cards/");
  check("API exposed", !!api && api.version === "0.3.0");
  check("set mode detected", api.state().mode === "set", api.state().mode);
  check("set id read from the URL", api.state().setId === "1848820", api.state().setId);
  check("DOM term rows loaded", api.state().termCount === 3, String(api.state().termCount));
  check("title cleaned", api.state().title === "Basic Spanish Words", api.state().title);
  const hit = api.lookup("bonita");
  check("lookup resolves the definition", hit.length === 1 && hit[0].answer === "pretty", JSON.stringify(hit));
  check("reverse lookup resolves the word", (api.lookup("the beach")[0] || {}).answer === "la playa", JSON.stringify(api.lookup("the beach")));
  const t = api.terms(5);
  check("terms API lists rows", t.length === 3 && t[0].word === "bonita" && t[0].def === "pretty", JSON.stringify(t[0]));
  check("host mounts with shadow DOM", !!w.document.getElementById("amethyst-quizlet-host").shadowRoot);
  check("panel opens automatically", api.state().panelOpen === true);
  w.close();
}

/* 2. __NEXT_DATA__ deck beats DOM rows; flashcard prompt resolves the definition */
{
  const html = `<!DOCTYPE html><html><head><title>Basic Spanish Words Flashcards | Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main>
      <div data-testid="Card-front" data-face="front" aria-hidden="false"><div data-testid="Term"><span>bonita</span></div></div>
      <div data-testid="Card-back" data-face="back" aria-hidden="true"><div data-testid="Definition"><span>pretty</span></div></div>
      <button aria-label="Press this to study the next card" title="Press this to study the next card"></button>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/flashcards/");
  check("Next data deck loaded", api.state().termCount === 4, String(api.state().termCount));
  check("flashcards mode detected", api.state().mode === "flashcards", api.state().mode);
  const scan = api.scan();
  check("flashcard prompt found", scan.promptText === "bonita", scan.promptText);
  check("flashcard answer is the definition", scan.answer === "pretty", scan.answer);
  check("flashcard notes flip/next", /flip|next/i.test(scan.note), scan.note);
  let flips = 0;
  w.document.querySelector('[data-testid="Card-front"]').addEventListener("click", () => { flips++; });
  api.act();
  check("act flips the front card", flips === 1, String(flips));
  w.close();
}

/* 3. learn: definition question, options, click the right tile, manual action */
{
  const html = `<!DOCTYPE html><html><head><title>Basic Spanish Words | Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main>
      <div role="heading" aria-level="2">What does “bonita” mean?</div>
      <div class="choices">
        <button role="radio" aria-checked="false"><span>ugly</span></button>
        <button role="radio" aria-checked="false"><span>pretty</span></button>
        <button role="radio" aria-checked="false"><span>tall</span></button>
        <button role="radio" aria-checked="false"><span>small</span></button>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  check("learn mode detected", api.state().mode === "learn", api.state().mode);
  const scan = api.scan();
  check("learn choice detected", scan.kind === "choice", scan.kind);
  check("learn prompt text", scan.promptText === "What does “bonita” mean?", scan.promptText);
  check("learn answer is pretty", scan.answer === "pretty", scan.answer);
  check("learn option is pretty", scan.optionText === "pretty", scan.optionText);
  check("learn lists four options", scan.options.length === 4, String(scan.options.length));
  check("no input on a choice scan", scan.hasInput === false);
  const shadow = w.document.getElementById("amethyst-quizlet-host").shadowRoot;
  const ringPrompt = shadow.querySelector(".q-ring");
  const ringTarget = shadow.querySelector(".q-ring.target");
  check("highlight ring on prompt", ringPrompt.hidden === false);
  check("highlight ring on the right option", ringTarget.hidden === false);
  const buttons = [...w.document.querySelectorAll(".choices button")];
  const clicks = [0, 0, 0, 0];
  buttons.forEach((b, i) => b.addEventListener("click", () => { clicks[i]++; }));
  api.act();
  check("clicked only the pretty tile", clicks[1] === 1 && clicks[0] + clicks[2] + clicks[3] === 0, clicks.join(","));
  check("acted prompt is skipped for a moment", api.scan().kind === "none", api.scan().kind);
  check("action count recorded", api.state().log.some((l) => /pretty/.test(l.text)), JSON.stringify(api.state().log.slice(0, 2)));
  api.set({ highlight: false });
  check("highlight switch hides the rings", ringPrompt.hidden === true && ringTarget.hidden === true);
  w.close();
}

/* 4. reverse learn prompt + fuzzy option text + quotes */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <h2>Which Spanish word means “pretty”?</h2>
      <div>
        <button>A. guapo</button>
        <button>B. bonita</button>
        <button>C. la playa</button>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  api.importManual("bonita | pretty\nguapo | handsome\nla playa | the beach");
  const scan = api.scan();
  check("inline prompt matched the definition", scan.answer === "bonita", scan.answer);
  check("inline prompt chose the prefixed option", scan.optionText === "B. bonita", scan.optionText);
  check("fuzzy match noted", /fuzzy/.test(scan.note), scan.note);
  w.close();
}

/* 5. type-answer: fill the field, click check answer */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <h2>Type the Spanish word for “pretty”</h2>
      <input type="text" aria-label="Type your answer" autocomplete="off">
      <button>Check answer</button>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/write");
  api.importManual("bonita | pretty\nguapo | handsome");
  const scan = api.scan();
  check("write mode detected", scan.mode === "write", scan.mode);
  check("typed prompt is type kind", scan.kind === "type", scan.kind);
  check("typed answer resolves", scan.answer === "bonita", scan.answer);
  check("typed scan marks the input", scan.hasInput === true);
  let checks = 0;
  const input = w.document.querySelector("input");
  input.addEventListener("input", () => {});
  w.document.querySelector("button").addEventListener("click", () => { checks++; });
  api.act();
  check("answer field filled", input.value === "bonita", input.value);
  await sleep(80);
  check("check answer clicked once", checks === 1, String(checks));
  w.close();
}

/* 6. auto loop: clicks the correct choice without a manual call */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <div role="heading">What does “guapo” mean?</div>
      <div>
        <button>ugly</button>
        <button>handsome</button>
        <button>lazy</button>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  api.importManual("bonita | pretty\nguapo | handsome");
  let taps = 0;
  w.document.querySelectorAll("button")[1].addEventListener("click", () => { taps++; });
  api.set({ auto: true, interval: 250, delayNormal: 1 });
  await sleep(1700);
  check("auto clicked the right answer", taps === 1, String(taps));
  const count = api.state().log.filter((l) => /handsome/.test(l.text)).length;
  check("auto action logged once", count === 1, String(count));
  w.close();
}

/* 7. test matching dropdowns: rows resolve and the select gets the value */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <div>
        <span>bonita</span>
        <select aria-label="Select a definition">
          <option value="">Select a definition</option>
          <option value="a1">ugly</option>
          <option value="a2">pretty</option>
          <option value="a3">tall</option>
        </select>
      </div>
      <div>
        <span>guapo</span>
        <select aria-label="Select a definition">
          <option value="">Select a definition</option>
          <option value="b1">handsome</option>
          <option value="b2">short</option>
        </select>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/test");
  api.importManual("bonita | pretty\nguapo | handsome");
  const scan = api.scan();
  check("test mode detected", scan.mode === "test", scan.mode);
  check("select kind detected", scan.kind === "select", scan.kind);
  check("select answer pretty", scan.answer === "pretty", scan.answer);
  check("two dropdown prompts queued", scan.selects && scan.selects.length === 2, String(scan.selects && scan.selects.length));
  api.act();
  const selects = w.document.querySelectorAll("select");
  check("first select set to pretty", selects[0].value === "a2", selects[0].value);
  check("second select untouched", selects[1].value === "", selects[1].value);
  const scan2 = api.scan();
  check("next scan moves to the second row", scan2.answer === "handsome", scan2.answer);
  api.act();
  check("second select set to handsome", selects[1].value === "b1", selects[1].value);
  const scan3 = api.scan();
  check("no selects left pending", scan3.kind !== "select", scan3.kind);
  w.close();
}

/* 8. match board: tiles click in pairs, removed pairs count up */
{
  const pairMap = {
    bonita: "pretty", pretty: "bonita",
    guapo: "handsome", handsome: "guapo",
    "la playa": "the beach", "the beach": "la playa"
  };
  const html = `<!DOCTYPE html><html><head><title>Match: Basic Spanish Words | Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main id="board"></main></body></html>`;
  const dom = makeDom(html, "https://quizlet.com/1848820/match");
  const w = dom.window;
  const board = w.document.getElementById("board");
  const tileTexts = ["bonita", "handsome", "pretty", "guapo", "the beach", "la playa"];
  let selected = null;
  for (const text of tileTexts) {
    const b = w.document.createElement("button");
    b.textContent = text;
    b.addEventListener("click", () => {
      if (!b.isConnected) return;
      if (!selected) { selected = b; return; }
      if (selected === b) return;
      const a = selected;
      selected = null;
      const aText = a.textContent.toLowerCase();
      const bText = b.textContent.toLowerCase();
      if (pairMap[aText] === bText) {
        setTimeout(() => {
          if (a.isConnected) a.remove();
          if (b.isConnected) b.remove();
        }, 150);
      }
    });
    board.appendChild(b);
  }
  w.eval(bundle);
  await sleep(70);
  const api = w.__amethystQuizlet;
  check("match mode detected", api.state().mode === "match", api.state().mode);
  check("match deck loaded", api.state().termCount === 4, String(api.state().termCount));
  const scan0 = api.scan();
  check("match scan sees six tiles", scan0.tileCount === 6, String(scan0.tileCount));
  api.act();
  await sleep(2200);
  check("all three pairs cleared", w.document.querySelectorAll("#board button").length === 0, String(w.document.querySelectorAll("#board button").length));
  check("solved pair counter is three", api.state().pairs === 3, String(api.state().pairs));
  check("match burst landed a log", api.state().log.some((l) => /pair cleared/.test(l.text)), JSON.stringify(api.state().log.slice(0, 3)));
  w.close();
}

/* 9. cache fallback: terms survive when the deck is not in the page */
{
  const cache = { "1848820": { title: "Basic Spanish Words", terms: [["bonita", "pretty"], ["guapo", "handsome"]], source: "network", at: 10 } };
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <h2>What does “bonita” mean?</h2>
      <button>pretty</button><button>ugly</button>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn", {
    storage: { "amethyst-quizlet-cache-v1": JSON.stringify(cache) }
  });
  check("cache entry loaded as terms", api.state().termCount === 2 && api.state().source === "cache", api.state().source + "/" + api.state().termCount);
  check("cached terms answer the prompt", api.scan().answer === "pretty", api.scan().answer);
  w.close();
}

/* 10. network capture: a fetch JSON payload containing cardSides feeds the index */
{
  const payload = {
    responses: [{
      models: {
        studiableItems: [{
          id: 77,
          studiableContainerId: 1848820,
          cardSides: [
            { sideId: 1, label: "word", media: [{ type: 1, plainText: "la playa" }] },
            { sideId: 2, label: "definition", media: [{ type: 1, plainText: "the beach" }] }
          ]
        }],
        set: { id: 1848820, title: "Basic Spanish Words", numTerms: 1, wordLang: "es", defLang: "es" }
      }
    }]
  };
  const fakeFetch = () => Promise.resolve({
    headers: { get: (name) => (/content-type/i.test(name) ? "application/json" : null) },
    clone: () => ({ text: () => Promise.resolve(JSON.stringify(payload)) })
  });
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body><main></main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn", { fetch: fakeFetch });
  await w.fetch("https://quizlet.com/webapi/3.4/studiable-item-documents");
  await sleep(240);
  check("network payload terms indexed", api.state().termCount === 1, String(api.state().termCount));
  check("network payload resolved a reverse lookup", (api.lookup("the beach")[0] || {}).answer === "la playa", JSON.stringify(api.lookup("the beach")));
  check("network payload set title kept", api.state().title === "Basic Spanish Words", api.state().title);
  w.close();
}

/* 11. manual terms import/clear and persistence */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body><main></main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  check("empty set reports no terms", api.state().termCount === 0);
  const n = api.importManual("el perro - the dog\nla casa\t the house\n# comment\nflor | flower");
  check("manual import parsed three lines", n === 3, String(n));
  check("manual lookup works", (api.lookup("the house")[0] || {}).answer === "la casa", JSON.stringify(api.lookup("the house")));
  const stored = JSON.parse(w.localStorage.getItem("amethyst-quizlet-manual-v1"));
  check("manual terms persisted", Array.isArray(stored) && stored.length === 3, JSON.stringify(stored));
  api.clearManual();
  check("manual terms cleared", api.state().termCount === 0 && api.manualCount() === 0);
  w.close();
}

/* 12. SPA navigation: set change clears the old deck; a mode change keeps it */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main></main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/flashcards");
  check("deck loaded before navigation", api.state().termCount === 4, String(api.state().termCount));
  w.history.pushState({}, "", "/1848820/learn");
  await sleep(260);
  check("mode change picked up", api.state().mode === "learn", api.state().mode);
  check("same set keeps its deck", api.state().termCount === 4, String(api.state().termCount));
  w.history.pushState({}, "", "/9999999/other-set-flashcards/");
  await sleep(320);
  check("different set drops the old deck", api.state().termCount === 0, String(api.state().termCount));
  check("different set id adopted", api.state().setId === "9999999", api.state().setId);
  w.close();
}

/* 13. UI actions: bubble toggles panel, tabs switch, settings toggles persist */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body><main></main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  const shadow = w.document.getElementById("amethyst-quizlet-host").shadowRoot;
  const bubble = shadow.querySelector(".q-bubble");
  const shell = shadow.querySelector(".q-shell");
  check("shell visible after auto-open", shell.hidden === false);
  bubble.click();
  await sleep(20);
  check("bubble click closes the panel", shell.hidden === true, String(shell.hidden));
  bubble.click();
  await sleep(20);
  check("bubble click opens the panel", shell.hidden === false, String(shell.hidden));
  shadow.querySelector('[data-act="tab"][data-tab="config"]').click();
  check("config tab shows its pane", shadow.querySelector('[data-pane="config"]').hidden === false &&
    shadow.querySelector('[data-pane="answer"]').hidden === true);
  const autoBtn = shadow.querySelector('[data-act="toggle"][data-key="auto"]');
  autoBtn.click();
  check("config auto toggle updates settings", api.settings().auto === true, JSON.stringify(api.settings()));
  check("auto pill reflects on", shadow.querySelector(".q-pill").classList.contains("on") === true);
  check("settings persisted", JSON.parse(w.localStorage.getItem("amethyst-quizlet-cfg-v1")).auto === true);
  shadow.querySelector('[data-act="tab"][data-tab="terms"]').click();
  check("terms tab lists the rows", shadow.querySelectorAll(".q-term").length >= 1);
  w.close();
}

/* 14. lookup tolerates punctuation, casing and zero-width noise */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body><main></main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  api.importManual("la playa | the beach\n¿Cómo estás? | how are you");
  check("case-insensitive lookup", (api.lookup("  LA   PLAYA  ")[0] || {}).answer === "the beach");
  check("trailing punctuation lookup", (api.lookup("la playa.")[0] || {}).answer === "the beach");
  check("zero-width and inverted question mark lookup", (api.lookup("\u200b¿Cómo estás?\u200b")[0] || {}).answer === "how are you");
  check("unknown text has no candidates", api.lookup("zzz not a term").length === 0);
  w.close();
}

/* 14. Blast route: typing input resolves the prompt and submits with Enter */
{
  const html = `<!DOCTYPE html><html><head><title>Basic Spanish Words | Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main>
      <div data-testid="smallPrompt">bonita</div>
      <div data-testid="prompt-container"><div data-testid="prompt-content"><div data-testid="prompt-text">bonita</div></div></div>
      <div class="i1fepcnz"><input class="p27r46w" type="text" placeholder="Type the answer" /></div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/blast/1848820");
  check("blast mode detected", api.state().mode === "blast", api.state().mode);
  const scan = api.scan();
  check("blast typing scan is type kind", scan.kind === "type", scan.kind);
  check("blast prompt read from the prompt text", scan.promptText === "bonita", scan.promptText);
  check("blast answer resolved", scan.answer === "pretty", scan.answer);
  check("blast marks the input", scan.hasInput === true);
  let enters = 0;
  const input = w.document.querySelector("input.p27r46w");
  input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") enters++; });
  api.act();
  check("blast act filled the input", input.value === "pretty", input.value);
  await sleep(80);
  check("blast act pressed Enter once", enters === 1, String(enters));
  w.close();
}

/* 15. Blocks route: shared game option buttons, answer click, Next advance */
{
  const html = `<!DOCTYPE html><html><head><title>Basic Spanish Words | Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main>
      <div data-testid="prompt-container"><div data-testid="prompt-content"><div data-testid="prompt-text">la playa</div></div></div>
      <div class="abf7yh6">
        <button class="o1j29zlh"><span class="o46rte9"><span class="oyl74zj">the dog</span></span></button>
        <button class="o1j29zlh"><span class="o46rte9"><span class="oyl74zj">the beach</span></span></button>
        <button class="o1j29zlh"><span class="o46rte9"><span class="oyl74zj">pretty</span></span></button>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/blocks/1848820");
  check("blocks mode detected", api.state().mode === "blocks", api.state().mode);
  const scan = api.scan();
  check("blocks scan is choice kind", scan.kind === "choice", scan.kind);
  check("blocks prompt resolved", scan.promptText === "la playa", scan.promptText);
  check("blocks answer is the definition", scan.answer === "the beach", scan.answer);
  check("blocks picks the matching option", scan.optionText === "the beach", scan.optionText);
  const buttons = [...w.document.querySelectorAll("button.o1j29zlh")];
  const clicks = [0, 0, 0];
  buttons.forEach((b, i) => b.addEventListener("click", () => { clicks[i]++; }));
  api.act();
  check("blocks clicked only the right option", clicks[1] === 1 && clicks[0] + clicks[2] === 0, clicks.join(","));
  w.close();
}

/* 16. Charms route: answered question reveals Next, auto advance clicks it */
{
  const html = `<!DOCTYPE html><html><head><title>Basic Spanish Words | Quizlet</title></head><body>
    ${nextData(SET_TERMS, "Basic Spanish Words", 1848820)}
    <main>
      <div data-testid="prompt-container"><div data-testid="prompt-content"><div data-testid="prompt-text">el perro</div></div></div>
      <div class="abf7yh6">
        <button class="o1j29zlh" disabled><span class="o46rte9"><span class="oyl74zj">the dog</span></span></button>
        <button class="o1j29zlh" disabled><span class="o46rte9"><span class="oyl74zj">the beach</span></span></button>
      </div>
      <button id="nextq"><span>Next</span></button>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/charms/1848820");
  check("charms mode detected", api.state().mode === "charms", api.state().mode);
  const scan = api.scan();
  check("charms answered scan is none", scan.kind === "none", scan.kind);
  check("charms finds the Next button", scan.advance === "Next", scan.advance);
  check("charms still resolves the answer", scan.answer === "the dog", scan.answer);
  let nexts = 0;
  w.document.getElementById("nextq").addEventListener("click", () => { nexts++; });
  api.act();
  check("charms act clicked Next", nexts === 1, String(nexts));
  w.close();
}

/* 17. alternate game routes: /<setId>/blast and /<setId>/charms */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main><div data-testid="prompt-text">bonita</div></main></body></html>`;
  const a = await boot(html, "https://quizlet.com/1848820/blast");
  check("set-scoped blast route detected", a.api.state().mode === "blast", a.api.state().mode);
  a.w.close();
  const b = await boot(html, "https://quizlet.com/1848820/charms");
  check("set-scoped charms route detected", b.api.state().mode === "charms", b.api.state().mode);
  b.w.close();
}

/* 18. completion delay: auto waits the configured seconds before answering */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <div role="heading">What does “guapo” mean?</div>
      <div>
        <button>ugly</button>
        <button>handsome</button>
        <button>lazy</button>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/learn");
  api.importManual("bonita | pretty\nguapo | handsome");
  check("normal delay defaults to 3 s", api.settings().delayNormal === 3, String(api.settings().delayNormal));
  check("live delay defaults to 3 s", api.settings().delayLive === 3, String(api.settings().delayLive));
  let taps = 0;
  w.document.querySelectorAll("button")[1].addEventListener("click", () => { taps++; });
  api.set({ auto: true, interval: 250 });
  await sleep(800);
  check("auto holds during the 3 s delay", taps === 0, String(taps));
  api.set({ delayNormal: 1 });
  await sleep(1500);
  check("auto answers once the delay elapses", taps === 1, String(taps));
  const clamped = api.set({ delayNormal: 99, delayLive: 0 });
  check("normal delay clamps to 30", clamped.delayNormal === 30, String(clamped.delayNormal));
  check("live delay clamps to 1", clamped.delayLive === 1, String(clamped.delayLive));
  w.close();
}

/* 19. live mode uses the live delay, not the normal one */
{
  const html = `<!DOCTYPE html><html><head><title>Quizlet</title></head><body>
    <main>
      <div role="heading">What does “guapo” mean?</div>
      <div>
        <button>ugly</button>
        <button>handsome</button>
        <button>lazy</button>
      </div>
    </main></body></html>`;
  const { w, api } = await boot(html, "https://quizlet.com/1848820/live");
  api.importManual("bonita | pretty\nguapo | handsome");
  check("live mode detected", api.state().mode === "live", api.state().mode);
  let taps = 0;
  w.document.querySelectorAll("button")[1].addEventListener("click", () => { taps++; });
  api.set({ auto: true, interval: 250, delayLive: 1, delayNormal: 30 });
  await sleep(1600);
  check("live delay drives the wait, not normal", taps === 1, String(taps));
  w.close();
}

/* 20. match board auto-solve waits the completion delay too */
{
  const { w, api } = await boot(`<!DOCTYPE html><html><head><title>Quizlet</title></head><body><main id="board"></main></body></html>`,
    "https://quizlet.com/1848820/match");
  check("match mode detected with delay", api.state().mode === "match", api.state().mode);
  api.importManual("bonita | pretty\nguapo | handsome");
  const board = w.document.getElementById("board");
  let clicks = 0;
  function addTile(text, pair) {
    const b = w.document.createElement("button");
    b.textContent = text;
    b.setAttribute("data-pair", pair);
    b.addEventListener("click", () => { clicks++; });
    board.appendChild(b);
  }
  addTile("bonita", "a"); addTile("pretty", "a");
  addTile("guapo", "b"); addTile("handsome", "b");
  api.set({ matchAuto: true, delayNormal: 1 });
  await sleep(350);
  check("match holds before the delay elapses", clicks === 0, String(clicks));
  await sleep(1200);
  check("match starts clicking after the delay", clicks > 0, String(clicks));
  w.close();
}

console.log(failures ? `\n${failures} failure(s)` : "\nall Quizlet checks passed");
process.exit(failures ? 1 : 0);

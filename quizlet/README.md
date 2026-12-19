# Amethyst Quizlet

An on-device answer key for [quizlet.com](https://quizlet.com) and `quizlet.live`.
It reads the set from the page (`__NEXT_DATA__` dehydrated Redux, the rendered terms
list, flashcard faces), captures the page's own JSON responses (`fetch`/XHR) and keeps
a local cache of opened sets. The scanner resolves the prompt on screen against the
term index and shows the other side: a big answer, nearby options, or the target
control.

No server, no proxy, no certificate, no modified client. One injector, four shapes.

Study games are covered too: **Blast** (`/blast/<setId>`), **Blocks**
(`/blocks/<setId>`) and **Charms** (`/charms/<setId>`), plus the set-scoped
`/<setId>/blast|blocks|charms` routes. Auto mode waits a configurable
**completion delay** (1–30 s) before answering — separate settings for
**normal** modes and **live** (the Config tab sliders, default 3 s each).
Manual Answer now and match bursts skip the wait.



## Build

```bash
cd quizlet
node tools/build.mjs          # bundle + userscript + zips + iOS copy
node tools/build.mjs --check  # build and parse the bundle
node tools/test.mjs           # jsdom harness
node tools/check-live.mjs     # Playwright Chromium + WebKit check
```

No npm install needed for the build (`node:zlib` supplies deflate); the jsdom
harness and browser check use the root devDependencies (`npm install` once in
the repo root).

Outputs:

| Path | What it is |
| --- | --- |
| `web/amethyst-quizlet.js` | page build for the static site |
| `extension/` | Chrome / Edge unpacked extension |
| `dist/amethyst-quizlet.user.js` | userscript |
| `dist/amethyst-quizlet-userscripts.zip` | iOS Userscripts app folder |
| `dist/amethyst-quizlet-extension.zip` | unpacked-extension zip |
| `dist/quizlet-bookmarklet.txt` | bookmarklet |
| `dist/quizlet-probe.js` | Shortcuts probe |
| `../ios/AntonCheat/AmethystQuizlet.js` | copy bundled by the iOS wrapper |
| `web/dist/` | same dist files for the Quizlet landing page |

## What it does

### Set sources (richest first)

1. **`__NEXT_DATA__`** — the dehydrated Redux state contains
   `studyModesCommon.studiableData.studiableItems[].cardSides[]`. Each card side has
   `label` (`word` / `definition`) and `media[].plainText`. The set title comes from
   `studiableContainer.title`, the set id from the URL or `studiableContainerId`.
2. **DOM rows** — on set pages, `[data-testid="terms-list"] [aria-label="Term"]`
   rows hold two `[data-testid="set-page-term-card-side"]` sides (word, definition).
   On flashcards, `[data-testid="Card-front"]` / `[data-testid="Card-back"]` pairs
   are read.
3. **Network capture** — `fetch` and `XMLHttpRequest` responses with a JSON content
   type are peeked when they mention `cardSides`, `studiableItems` or
   `studiableContainer`; harvested terms are indexed and cached. The live host
   (`quizlet.live`) uses the captured set when the URL carries no set id.
4. **Local cache** — up to 24 sets, 1.8 MB budget, newest kept; cleared from Config.
5. **Manual terms** — Config/Terms tab paste: `word | definition`, `word - definition`
   or tab-separated, one per line, stored in `localStorage`.

Terms are deduplicated and normalised (zero-width characters removed, quotes and
dashes unified, whitespace collapsed); case is folded for comparison while
diacritics stay in the stored text.

### Scanning

Visible text blocks are collected from `document.body` (skipping navigation, forms
controls, scripts and the injector host). Each block is matched against the index:

- exact key hit (word or definition, normalised) ranks 100;
- an inline mention inside a sentence (2+ chars, boundary-checked, longest keys
  first) ranks lower;
- headings, `role="heading"`, and `data-testid` values naming question/prompt/term/
  definition/card/word/answer get a boost.

The best block with an answer target wins. Targets:

- **Choice** — the nearest option set is found by climbing up to 8 ancestors until
  at least two option-like controls are visible, else the whole document. Options
  are scored against the answer: exact 100, trailing-punctuation-stripped 95,
  answer-prefix stripped ("A. ", "1) ", "a)") 92, mention inside an option 70, or
  option mentioned inside the answer 42. Score ≥ 40 passes.
- **Typed** — a visible input / textarea / contenteditable in the prompt's subtree
  (else the only visible input on the page). Search boxes and non-text inputs are
  ignored. Filled through the native `value` setter (React sees it), `input` and
  `change` events fired; then Check/Answer/Submit button is clicked, or Enter is
  dispatched. Contenteditable uses `execCommand("insertText")` with a textContent
  fallback.
- **Dropdown (Test matching)** — each visible `<select>` climbs ancestors to match
  the row label text; the right option is chosen by comparing option text with the
  known answer, `value` is set natively and `input`/`change` fired. The matched row
  is marked solved so the next scan moves to the next dropdown.
- **Match** — tiles are found inside `main` from buttons/role buttons/options/tab
  stops or leaf nodes made clickable by a pointer/button/tile ancestor. Each tile's
  text maps to candidate terms and the answer key on the other side.

### Actions

- **Answer now** acts on the current scan: clicks the choice, fills + submits a typed
  answer, selects a dropdown option, or starts a 45-second match burst.
- **Auto-answer** re-scans every `interval` ms (default 600, 250–2000) and solves
  whenever a target is ready. **Auto-advance** clicks the Next/Continue/See results
  button when a scan finds no answer to act on.
- **Flashcards** — `Flip / Next` flips the card face or clicks Next on the back.
- **Match solver** — clicks a first tile, records the pair, waits ≥ 850 ms: if both
  tiles disappeared the pair cleared and the counter increments; if both are still
  visible the pair is marked failed and the solver tries a different combo; if they
  stay live past 2.4 s the record is dropped. `Auto-solve match boards` keeps it
  running; `Solve match` runs a burst. Counters reset from the Match tab.

### Panel

Shadow-DOM floating gem bubble (draggable; remembered) and a draggable shell with
tabs **Answer**, **Match**, **Terms**, **Config**. Settings persist in
`localStorage` under `amethyst-quizlet-cfg-v1`. Recent activity logs every action
with a timestamp. The panel opens on load (`openOnLoad`) unless turned off; the
bubble click toggles it.

## Bookmarklet

Paste `dist/quizlet-bookmarklet.txt` into a bookmark's address on the Quizlet tab.
Firing it on a set page reads the full deck immediately; after that, Quizlet's SPA
navigation inside the tab keeps the injector alive and URL changes reload terms.
Firing it after client-side navigation re-runs the bundle on the same page (the
module guard replaces the old host and rebuilds the index).

## iOS

`ios/Quizlet/QuizletAppDelegate.swift` boots the shared `MainViewController` with
`AMETHYST_SITES=quizlet` so the Quizlet IPA opens `quizlet.com` only. The unified
`AntonCheat` target bundles `AntonCheat.js`, `AmethystKahoot.js` and
`AmethystQuizlet.js`; single-tap the title bar and pick **Open quizlet**, or five-tap
to toggle the panel. Hosts guarded: `quizlet.com` and `quizlet.live`.

## Notes and failure modes

- A signed-out `/learn` or `/test` link redirects to sign-up before Quizlet renders a
  mode; nothing to answer there.
- The `__NEXT_DATA__` harvest recurses up to 80 000 nodes and 80 large JSON strings;
  oversized payloads are skipped rather than parsed blindly.
- If the set changes in URL, old terms are dropped and the new set is loaded; a mode
  change within the same set keeps the loaded deck.
- A different set id cannot inherit the previous set's terms; manual terms stay.
- `quizlet.live` gameplay is not statically inspected here — the injector captures
  the live JSON responses and standard DOM prompts; a lobby with no question tiles
  shows no answer target.
- The injector never touches third-party captcha widgets.

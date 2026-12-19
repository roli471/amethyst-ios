# Amethyst

An unsigned iOS wrapper, a browser extension, a userscript and a static web
player for [ANTON](https://anton.app), [kahoot.it](https://kahoot.it) and
[quizlet.com](https://quizlet.com). One self-contained injector per site:
**Anton** reads the live level player and drives the lesson, **Kahoot** reads the
player's own socket frames and resolves the right tile, **Quizlet** reads the set
and answers Learn, Test, Write, Spell, Match, Flashcards, Blast, Blocks and
Charms.

Everything is local: **no proxy, no certificate, no server, no modified app.**
The optional ghost link is the only network feature and it is off by default.

**Version:** 3.5.0 · **Injector:** Anton 3.2.6 (~268 KB) · Kahoot 0.6.0 · Quizlet 0.3.0

**Web:** https://roli471.github.io/amethyst-ios/ · **IPA:** [latest release](https://github.com/roli471/amethyst-ios/releases/latest/download/Amethyst.ipa)

---

## Download

| Artifact | What it is |
| --- | --- |
| `Amethyst.ipa` | iOS wrapper with all three injectors — ANTON, Kahoot and Quizlet |
| `Anton.ipa` | ANTON-only iOS wrapper |
| `Kahoot.ipa` | Kahoot-only iOS wrapper |
| `Quizlet.ipa` | Quizlet-only iOS wrapper |
| `anton-bookmarklet.txt` | ANTON bookmarklet (the whole injector inline) |
| `kahoot-bookmarklet.txt` | Kahoot bookmarklet |
| `quizlet-bookmarklet.txt` | Quizlet bookmarklet |
| `amethyst.user.js` | ANTON userscript |
| `amethyst-kahoot.user.js` | Kahoot userscript |
| `amethyst-quizlet.user.js` | Quizlet userscript |
| `amethyst-extension.zip` | ANTON Chrome/Edge extension |
| `amethyst-kahoot-extension.zip` | Kahoot Chrome/Edge extension |
| `amethyst-quizlet-extension.zip` | Quizlet Chrome/Edge extension |
| `AmethystSafari-mac.app.zip` / `AmethystSafari-ios.ipa` | Safari extension build for macOS / iOS |
| `amethyst-userscripts.zip`, `amethyst-kahoot-userscripts.zip`, `amethyst-quizlet-userscripts.zip` | Userscripts-app folders |

Bundle ids: `llc.olltaterfx.amethyst`, `llc.olltaterfx.anton`,
`llc.olltaterfx.kahoot`, `llc.olltaterfx.quizlet`.

---

## Kahoot

The unified `Amethyst.ipa` also opens **kahoot.it**. The wrapper bundles
host-guarded injectors; single-tap the title bar and pick **Open kahoot**.
There is also a **Kahoot-only IPA** — `Kahoot.ipa` — that boots straight to
kahoot.it with only the Kahoot injector.

The Kahoot panel reads the player's own socket frames and resolves the right
tile on live, self-paced and hidden-flag games. It highlights the tile and, with
auto-answer on, publishes the answer on the player's own CometD socket
(`/service/controller`, `gameBlockAnswer`) with a DOM tap mirror as fallback.
Its Quiz tab browses any public quiz on create.kahoot.it.

- Web: https://roli471.github.io/amethyst-ios/kahoot/
- Download: `Kahoot.ipa` or `Amethyst.ipa`
- Source: `kahoot/` — `cd kahoot && npm install && node tools/build.mjs && node tools/test.mjs`
- Downloads: `amethyst-kahoot.user.js`, `amethyst-kahoot-userscripts.zip`,
  `amethyst-kahoot-extension.zip`, `kahoot-bookmarklet.txt`, `kahoot-probe.js`.

## Quizlet

The unified `Amethyst.ipa` also opens **quizlet.com**. It bundles all three
host-guarded injectors; single-tap the title bar and pick **Open quizlet** (or
switch between ANTON, Kahoot and Quizlet). There is also a **Quizlet-only IPA** —
`Quizlet.ipa` — that boots straight to quizlet.com with only the Quizlet
injector.

Amethyst Quizlet reads the set from Quizlet's Next.js state (`__NEXT_DATA__`
dehydrated Redux), the rendered terms list / flashcard faces, live JSON
responses captured from the page's own `fetch`/XHR, or its local cache. It
matches the prompt on screen against the term index and answers Learn, Test
(choice + matching dropdowns), Write and Spell, offers Flip/Next on Flashcards,
pairs tiles on Match boards with failed-combo tracking, and handles the study
games **Blast**, **Blocks** (Bausteine) and **Charms** (Juwelen) on
`/blast/<setId>`, `/blocks/<setId>`, `/charms/<setId>` and `/<setId>/blast`
style routes. The panel has Answer, Match, Terms (filter + manual import) and
Config tabs, auto-answer, auto-advance, auto-solve match and highlighting.

- Completion delay: two independent 1–30 s sliders in the Config tab —
  **Completion delay · normal** and **Completion delay · live** (default 3 s).
  Auto-answer waits the delay after a prompt or board appears; manual Answer now
  and manual match solve skip it.
- Web: https://roli471.github.io/amethyst-ios/quizlet/
- Download: `Quizlet.ipa` or `Amethyst.ipa`
- Source: `quizlet/` — `node tools/build.mjs && node tools/test.mjs`
- Downloads: `amethyst-quizlet.user.js`, `amethyst-quizlet-userscripts.zip`,
  `amethyst-quizlet-extension.zip`, `quizlet-bookmarklet.txt`,
  `quizlet-probe.js`.

## What's new in v3.5.0

- **Project is now Amethyst** at https://github.com/roli471/amethyst-ios and
  https://roli471.github.io/amethyst-ios/ — every artifact drops the old
  "cheat" label.
- **Four IPAs:** `Amethyst.ipa` (ANTON + Kahoot + Quizlet) plus single-site
  `Anton.ipa`, `Kahoot.ipa` and `Quizlet.ipa`.
- **New bundle ids:** `llc.olltaterfx.amethyst`, `llc.olltaterfx.anton`,
  `llc.olltaterfx.kahoot`, `llc.olltaterfx.quizlet`.
- **ANTON injector 3.2.6:** same features as 3.2.5; internals renamed
  (`amethyst-host`, `amethyst-*` storage keys) and remote URL points at the new
  Pages site. Settings stored under the old keys start fresh once.
- **Bookmarklet names:** `anton-bookmarklet.txt`, `kahoot-bookmarklet.txt`,
  `quizlet-bookmarklet.txt`.
- **English-first wrapper, Quizlet games and completion delay** carry over from
  3.4.1 unchanged.
- **Versions:** iOS 3.5.0 (build 24), Anton 3.2.6, Kahoot 0.6.0, Quizlet 0.3.0.

## What's new in v3.4.1

- **English everywhere (iOS wrapper):** a document-start script pins
  `navigator.language` / `navigator.languages` to `en-US`, writes
  `localStorage.deviceGuiLanguage = "en_us"`, sets `<html lang="en">` and adds
  `Accept-Language: en-US,en;q=0.9` to `fetch` and XHR. The wrapper sends the
  same header on page loads and new-window requests; bundles carry
  `CFBundleDevelopmentRegion: en`.
- **Settings / navigation fixed:** `NSURLErrorCancelled` (-999) and WebKit's
  `frameLoadInterruptedByPolicyChange` (102) are normal SPA/redirect
  cancellations and no longer pop the "Could not load the page" alert.
- **Quizlet games (injector 0.3.0):** Blast, Blocks (Bausteine) and Charms
  (Juwelen) are answered. Prompts come from `data-testid="prompt-text"` /
  `"smallPrompt"`, choices from `button.o1j29zlh`, typed answers from
  `input.iyv7i48` + Enter; answered questions auto-click Next.
- **Quizlet completion delay (1–30 s):** the two Config sliders described
  above; the auto line shows the countdown ("answering in Ns").
- **ANTON injector:** unchanged from 3.3.7 (3.2.5). All completion-delay code
  lives in the Quizlet injector only.

## What's new in v3.4.0

- English-first wrapper, cancelled-navigation fix, Quizlet Blast/Blocks/Charms
  selectors and the 1–30 s completion delay (normal + live).

## What's new in v3.3.7

- **Quizlet support:** on-device injector for quizlet.com / quizlet.live as
  userscript, extension, bookmarklet, probe and the `Quizlet` iOS target —
  `__NEXT_DATA__`, DOM terms, captured JSON and cache; Learn/Test/Write/Spell,
  Flashcards, Match drop-downs and tile pairing; draggable gem bubble + shell,
  Answer / Match / Terms / Config tabs; SPA-aware; guarded to quizlet hosts.
- **Three IPAs at the time:** combined (ANTON + Kahoot + Quizlet), Kahoot-only,
  Quizlet-only.

---

## Install

### iPhone / iPad without an IPA (easiest)

The **Userscripts** app (free, App Store) runs the injector on every page — no
IPA, no Shortcuts tap, no Mac.

1. App Store → **Userscripts** (by Justin Wasack).
2. Open it → **Set Userscripts Directory** → On My iPhone → new folder **Userscripts**.
3. Download `amethyst-userscripts.zip` (or a single `.user.js`), open it in
   Files, unzip if needed, move the `.js` into that folder.
4. Settings → Apps → Safari → Extensions → **Userscripts** on → All Websites → Allow.
5. Open the site. The gem appears by itself.

Step-by-step guide: <https://roli471.github.io/amethyst-ios/apple.html>

### iOS wrapper (full feature set)

The IPAs are unsigned. Sideload with AltStore, Sideloadly or TrollStore. ANTON
still needs an account for lessons; log in inside the wrapper.

```
Releases → Amethyst.ipa   (ANTON + Kahoot + Quizlet)
           Anton.ipa      (ANTON only)
           Kahoot.ipa     (Kahoot only)
           Quizlet.ipa    (Quizlet only)
```

Direct: <https://github.com/roli471/amethyst-ios/releases/latest/download/Amethyst.ipa>

The injector runs at `documentStart` and re-runs after navigation. It is
idempotent.

### Safari extension (macOS + iOS/iPadOS)

The Safari build is the same injector, loaded by Safari. Safari content
scripts are isolated from the page, so the extension's `boot.js` injects the
injector into the page world at `document_start` — the panel then has the same
`window.app` / `window.log` / level-player access as the iOS wrapper.

- macOS: `AmethystSafari-mac.app.zip` → Applications → open once →
  Safari → Settings → Developer → **Allow unsigned extensions** →
  Settings → Extensions → Amethyst.
- iOS/iPadOS: `AmethystSafari-ios.ipa` → sideload → open once →
  Settings → Safari → Extensions → Amethyst → allow on the sites.
- Raw bundle (convert yourself): `amethyst-safari.zip`.

Toolbar button: Panel, Win 3★, Coins, Solve, Reload app. Details in
`safari/INSTALL.txt`.

### Chrome / Edge extension

Requires Chrome/Edge 111+ (the content script runs in the MAIN world).

1. Download `amethyst-extension.zip` (or the Kahoot / Quizlet zip) from the
   latest release, or use the repo's `extension/` folder.
2. `chrome://extensions` → developer mode → **Load unpacked**.
3. Pick the folder that **contains `manifest.json`** (the inner folder, not the zip).
4. Open the site and wait a second for the gem orb.

The extension is not in the Chrome Web Store, so store links say "app is not
available" — only the unpacked load works. Details in `extension/INSTALL.txt`.

### Userscript (Safari, Firefox, Kiwi, desktop)

Install `dist/amethyst.user.js` (or the Kahoot / Quizlet userscript) in
Userscripts (iOS), Stay, Tampermonkey or Violentmonkey.

### Browser / GitHub Pages

The static site deploys from `web/` through `.github/workflows/pages.yml`.
Open the Pages URL on any device:

- `index.html` — landing
- `browser.html` — no-extension browser version (bookmarklet, Shortcuts, console)
- `play.html` — ANTON frame + injection paths + bookmarklet
- `remote.html` — ghost-link receiver
- `demo.html` — fake lesson, real panel
- `kahoot/` — Kahoot page + demo + quiz browser
- `quizlet/` — Quizlet page + demo

A page cannot inject into another origin. The player is a launcher; injection
happens through the wrapper, extension or userscript on the device.

---

## Panel

Five rails plus a lesson page. Every control is stored in `localStorage`.

### Lesson

- Live trainer, slide number, instruction and answer.
- Solve / Copy / Type / Check / Next / Finish.
- Pilot strip with live step counter.
- Extracted step plan (tap, type, drag, continue, dots).
- Progress bar and session stats.
- Autopilot, highlight, answer-view controls.

### Games

- Detected game, highscore type, tries, last submitted value.
- Multiplier, floor, exact value, forced exact, zero-display, infinite tries.
- Time scale, sound toggle, auto retry, floating HUD.
- Recent score log (inject + submit).

### Tools

- Every action in one grid.
- Slow complete (realistic slide pace or direct).
- Slide inspector: writes trainer params, atoms, DOM options to the panel and
  copies the full JSON.

### Style

- Six themes: void, carbon, abyss, sakura, terminal, chalk.
- Eight accents, opacity, width, radius, font size, density.
- Animations, blur, shadow, scanlines, rainbow edge.
- Bubble style/opacity/size/label.
- Page dim, warm tint, contrast, progress glow, accent selection, cursor trail,
  confetti.

### Loot

- Scan `localStorage` and `window.app` for numeric coin-like fields.
- Rewrite them to a chosen value.
- Flip cosmetic `owned` / `unlocked` / `locked` flags.
- Everything is local page state.

### More

- Stream proof, stealth on capture, hide in background, panic gesture,
  hide native bar, wake lock, screenshot alert, silent answer.
- Ghost link: room, broker, copy remote link, reconnect.
- Native bridge state and diagnostics.
- Config/history copy, local data wipe.
- Gesture reference.

---

## Stream proof

The wrapper observes `UIScreen.capturedDidChangeNotification` and forwards
`{type:'capture',captured:bool}` to the page. The panel sets
`html.amethyst-captured` and removes every layer before the next frame.

- Apple Classroom student view reports as a captured screen on the device, so
  the panel disappears while a session is live and returns when it ends.
- QuickTime, AirPlay and ReplayKit use the same signal.
- `isCaptured` plus `mirroredScreen` are both checked.
- On background the page hides and a native material scrim covers the app
  switcher snapshot.
- Triple-tap anywhere or double-tap the bubble restores a ghosted panel.
- Browser heuristics use `enumerateDevices` labels; they are best-effort only.

There is no public API that names "Classroom" specifically. The capture flag is
the documented signal, and it is the one wired here. If a school uses a
different screen-viewing topology that never sets `isCaptured`, no client-side
app can detect it.

---

## Auto mode

One state machine, three modes:

1. `autoPilot` — answer, check, advance, next slide.
2. `autoSolve` — same, but always tries the app solution button at the end.
3. `autoTap` / `autoAdvance` — split halves.

Each slide is analyzed once (`analyzeSlide`) into a step list. Steps are
executed with retries (`pilotMaxTries`), matched against visible options by
exact text, prefix, containment, then fuzzy score. If no option matches a
`tapOrType` step, the injector types the label or presses the on-screen key
chips. The state machine only advances when `currentSlide` changes, so a slow
DOM never causes double taps.

Fallbacks: `solutionButton` (default on), `pilotForceSkip` (off), marathon mode
for the finish screen.

---

## Highlight

The overlay is a fixed layer inside the shadow root. It re-measures every
150–450 ms and on scroll.

- Multiple choice and buttons: rings every correct option in order.
- Gaps and word builder: rings chip targets, then falls back to marking key
  chips when typing is required.
- Typed screens: rings the input field and each keyboard key in the order they
  should be pressed.
- Picture tasks: rings the correct image index.
- Drag tasks: rings both ends of each pair.
- `hideWrong` fades every non-answer option.
- `answerBeacon` adds floating labels above the first three targets.

---

## Ghost link (remote)

1. Device running ANTON: **More → Ghost link → Room** set to a private key,
   toggle **Ghost link** on.
2. Other phone: open the Pages `remote.html`, enter the same room.
3. The device publishes each slide to `amethyst/<room>/feed`; the remote listens
   and publishes commands to `amethyst/<room>/remote`.

Defaults to `wss://broker.emqx.io:8084/mqtt`. Any MQTT-over-WebSocket broker
works. Rooms are unauthenticated topics — pick something unguessable. The same
data is mirrored through `BroadcastChannel` for same-browser demos.

Commands: solve, check, type, next, highlight, ghost, slow.

---

## Build

```bash
npm install
node tools/build.mjs          # stitch src/ → iOS, web, extension, userscript, bookmarklet
node tools/build-safari.mjs   # safari/ + web bundle → dist/amethyst-safari + zip
node tools/test.mjs           # jsdom harness: extraction, options, solve, UI, safari boot
node tools/check-web.mjs      # static site + build output checks
```

Sub-injectors:

```bash
cd kahoot  && node tools/build.mjs && node tools/test.mjs
cd quizlet && node tools/build.mjs && node tools/test.mjs
```

On macOS the CI converts the Safari bundle with
`xcrun safari-web-extension-converter` into an unsigned macOS `.app` and an
unsigned iOS `.ipa` (`.github/workflows/safari.yml`).

`src/` is the source of truth:

| Module | Role |
| --- | --- |
| `00-header.js` | version, defaults, state, themes, icons |
| `10-utils.js` | storage, DOM, text, similarity, colour, toast, confetti |
| `20-analysis.js` | answer-key extraction and step planning per trainer |
| `30-pilot.js` | player handles, option matching, actions, autopilot, slow fill, highlight |
| `40-live.js` | tick loop, hero rendering, progress, stats, beacons |
| `50-games.js` | game detection, score injection, zero-display, loot |
| `60-stream.js` | native bridge, capture visibility, ghost link MQTT |
| `70-css.js` | shadow-root stylesheet |
| `80-ui.js` | shell, rail, controls, all six tabs |
| `90-effects.js` | page CSS, tint, cursor trail, progress glow |
| `95-boot.js` | init, intervals, native handshake, debug API |

The build refuses to emit a bundle that does not parse. The harness asserts
trainer extraction (buttons, gap, spelling, word builder, drag group, image
choice), option discovery, solve clicks, highlight marks and every tab mount.

iOS sources live in `ios/`:

| Path | Role |
| --- | --- |
| `ios/Amethyst/` | shared `MainViewController.swift`, `AppDelegate.swift`, icons, injector copies |
| `ios/Amethyst/Anton.js` | built ANTON injector copy |
| `ios/Amethyst/AmethystKahoot.js` | built Kahoot injector copy |
| `ios/Amethyst/AmethystQuizlet.js` | built Quizlet injector copy |
| `ios/Anton/AntonAppDelegate.swift` | entry point for the ANTON-only IPA |
| `ios/Kahoot/KahootAppDelegate.swift` | entry point for the Kahoot-only IPA |
| `ios/Quizlet/QuizletAppDelegate.swift` | entry point for the Quizlet-only IPA |
| `ios/project.yml` | XcodeGen spec — targets Amethyst, Anton, Kahoot, Quizlet |

---

## Trainer coverage

Buttons, multiple choice, gap, gapMulti, table, list, lsg, wordBuilder,
wordSlice, findSequence, selectFrom100, findAny, imageButtons, imageGrid,
picturePicker, soundButtons, spelling/type/writing variants, mathFillStripe,
dragMatch/listMatch/memory, dragGroup, dragSort, dragOrder, dragSpell,
lineCombine/gravity, findOnImage/findZone/followPath/mirror/path trainers,
content/read/listen.

Extraction rules:

- `++token` marks a correct token.
- `<gap>…</gap>` and `(( … ))` mark typed gaps.
- `correct: true` flags inside option arrays are honored.
- Drag solutions read `atom.solutions` + `atom.elements`.
- Dot tasks read `atom.blue` / `atom.count`.

Unknown trainers fall back to correct-flag scanning, then visible option order,
then the solution button.

---

## Notes

- Client-side only; nothing leaves the page except the optional ghost link.
- The panel is local to the page and survives SPA navigation.
- Settings, stats, history, game log and position live in `localStorage`.
- Stream proof and the native bar require the iOS wrapper; browser heuristics
  are weaker by design.
- `demo.html` is a fake player built to exercise the panel without an account.

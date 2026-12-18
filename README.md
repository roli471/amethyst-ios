# Amethyst for ANTON

An unsigned iOS wrapper, a browser extension, a userscript and a static web
player for [ANTON](https://anton.app). One self-contained injector reads the live
level player, shows the answer for the current slide, rings the correct targets,
types what needs typing, and can run a lesson end to end.

Everything is local: **no proxy, no certificate, no server, no modified ANTON
build.** The optional ghost link is the only network feature and it is off by
default.

**Version:** 3.4.0 · **Codename:** amethyst · **Injector:** ~268 KB (+ Kahoot 0.6.0 · Quizlet 0.2.0)

**Web:** https://ropro15.github.io/anton-cheat/ · **IPA:** [latest release](https://github.com/Ropro15/anton-cheat/releases/latest/download/AntonCheat-ios.ipa)

---

## Kahoot

The same IPA also opens **kahoot.it**. The wrapper bundles two host-guarded
injectors; single-tap the title bar and pick **Open kahoot**. There is also a
**Kahoot-only IPA** — `Kahoot-ios.ipa` — that boots straight to kahoot.it with
only the Kahoot injector.

The Kahoot panel reads the player's own socket frames and resolves the right
tile on live, self-paced and hidden-flag games. It highlights the tile and, with
auto-answer on, publishes the answer on the player's own CometD socket
(`/service/controller`, `gameBlockAnswer`) with a DOM tap mirror as fallback.
Its Quiz tab browses any public quiz on create.kahoot.it.

- Web: https://ropro15.github.io/anton-cheat/kahoot/
- Download: `Kahoot-ios.ipa` or `AntonCheat-ios.ipa`
- Source: `kahoot/` — `cd kahoot && npm install && node tools/build.mjs && node tools/test.mjs`
- Downloads: `amethyst-kahoot.user.js`, `amethyst-kahoot-userscripts.zip`,
  `amethyst-kahoot-extension.zip`, `kahoot-bookmarklet.txt`, `kahoot-probe.js`.

## Quizlet

The unified IPA also opens **quizlet.com**. It bundles all three host-guarded
injectors; single-tap the title bar and pick **Open quizlet** (or switch
between ANTON, Kahoot and Quizlet). There is also a **Quizlet-only IPA** —
`Quizlet-ios.ipa` — that boots straight to quizlet.com with only the Quizlet
injector.

Amethyst Quizlet reads the set from Quizlet's Next.js state (`__NEXT_DATA__`
dehydrated Redux), the rendered terms list / flashcard faces, live JSON
responses captured from the page's own `fetch`/XHR, or its local cache. It
matches the prompt on screen against the term index and answers Learn, Test
(choice + matching dropdowns), Write and Spell, offers Flip/Next on Flashcards,
and pairs tiles on Match boards with failed-combo tracking. The panel has
Answer, Match, Terms (filter + manual import) and Config tabs, auto-answer,
auto-advance, auto-solve match and highlighting.

- Web: https://ropro15.github.io/anton-cheat/quizlet/
- Download: `Quizlet-ios.ipa` or `AntonCheat-ios.ipa`
- Source: `quizlet/` — `node tools/build.mjs && node tools/test.mjs`
- Downloads: `amethyst-quizlet.user.js`, `amethyst-quizlet-userscripts.zip`,
  `amethyst-quizlet-extension.zip`, `quizlet-bookmarklet.txt`,
  `quizlet-probe.js`.

## What's new in v3.4.0

- **English everywhere:** the iOS wrapper injects a document-start script that pins
  `navigator.language` / `navigator.languages` to `en-US`, writes
  `localStorage.deviceGuiLanguage = "en_us"`, sets `<html lang="en">` and adds
  `Accept-Language: en-US,en;q=0.9` to `fetch` and XHR. The wrapper also sends
  that header on page loads and opens new-window requests, and the bundle is
  built with `CFBundleDevelopmentRegion: en`.
- **Settings / navigation fixed:** `NSURLErrorCancelled` (-999) and WebKit's
  `frameLoadInterruptedByPolicyChange` (102) are normal SPA/redirect
  cancellations. They no longer pop the "Could not load the page" alert.
- **Quizlet games (injector 0.2.0):** Blast, Blocks (Bausteine) and Charms
  (Juwelen) are answered on `/blast/<setId>`, `/blocks/<setId>`,
  `/charms/<setId>` and the `/<setId>/blast` style routes. Prompts come from
  `data-testid="prompt-text"` / `"smallPrompt"`, choices from
  `button.o1j29zlh`, typed answers from `input.iyv7i48` + Enter; answered
  questions auto-click Next. The panel shows the game mode, Answer now and the
  auto loop work on game pages.
- **Completion delay (1–30 s):** a new Lesson/Tools field that holds the final
  slide's check/continue in live and normal modes, Win 3★ (press again to
  skip the hold), the slow-complete finish, the Marathon next-lesson hop and
  game retry / auto-inject after a round ends. Countdown toast is optional.
- **Auto inject score:** games can wait out the completion delay and submit
  the score over the real one when the round ends.
- **Versions:** injector 3.4.0, iOS 3.4.0 (build 22), Quizlet 0.2.0.

## What's new in v3.3.7

- **Quizlet support (injector 0.1.0):** a new on-device injector for
  quizlet.com / quizlet.live, shipped as userscript, extension, bookmarklet,
  probe and the `Quizlet` iOS target.
- **Set loading, four sources:** `__NEXT_DATA__` (`studiableItems[].cardSides`),
  DOM terms rows / flashcard faces, captured `fetch`/XHR JSON responses and a
  size-capped `localStorage` cache (24 sets, 1.8 MB).
- **Prompt matching:** exact lookup first, then boundary-checked mentions inside
  sentences (longest keys first); options scored exact (100), trailing
  punctuation stripped (95), answer prefix stripped like "A. " (92), mention in
  option (70), option in answer (42); ≥ 40 passes.
- **Modes answered:** Learn/Test multiple-choice tiles clicked through the
  page's own listener; typed answers set via the native value setter + `input`
  /`change` and submitted with Check/Answer/Enter; matching dropdowns resolved
  by row text and real option value; Flashcards flip and advance; Match pairs
  first tile with its complement, confirms clearance or marks the combo failed.
- **Panel:** shadow-DOM draggable gem bubble + shell, Answer / Match / Terms /
  Config tabs, copy answer, rescan, auto-answer with interval slider,
  auto-advance, auto-solve match, highlighting, manual term import,
  `localStorage` settings and a recent activity log.
- **SPA-aware:** URL changes drop a previous set's terms and reload; mode
  changes inside the same set keep the deck; injector hosts are guarded to
  quizlet.com / quizlet.live.
- **Tests:** jsdom suite (14 groups) covers set rows, `__NEXT_DATA__` deck,
  flashcards, Learn choice, fuzzy/prefix options, typed input, auto loop,
  dropdowns, match pairing, cache fallback, network capture, manual terms,
  SPA navigation and panel actions.
- **Three IPAs:** `AntonCheat-ios.ipa` (ANTON + Kahoot + Quizlet),
  `Kahoot-ios.ipa`, `Quizlet-ios.ipa`, all rebuilt at 3.3.7 (build 21).

## What's new in v3.3.6

- **Kahoot every question type (injector 0.6.0):** the live key now resolves
  and shows an answer for every scored block type, not just tiles:
  - **Jumble** keeps the deck's order, learns the order from a reveal
    (`correctChoices` is an ordering of tiles) and publishes
    `{type:"jumble", choice:[orderedIndexes]}`.
  - **Slider** reads `choiceRange` (`start`, `end`, `step`, `correct`,
    `unit`) from the wire or the deck and publishes
    `{type:"slider", choice:number}`; the panel shows the target with unit.
  - **Type answer / open ended** accepts every answer variant in the deck
    and publishes `{type:"open_ended", text}`.
  - **Pin it** converts `choiceShapes` (rect, ellipse, polygon in image
    pixels) into a 0�100 target, draws a marker on the board and publishes
    `{type:"pin_it", pin:{x,y}, choice:[x,y]}`.
  - **Drop pin, poll, survey, word cloud, brainstorm, scale, NPS, feedback,
    slides** are recognised as no-right-answer blocks: shown with a type badge
    and a plain note, never highlighted, never auto-answered.
  - DOM fallbacks when the socket is unavailable: text input + submit, slider
    marker + submit, jumble `ArrowUp` swaps + submit, pin viewBox pan + submit.
- **Quiz tab and deck search cover every type:** `parseQuiz` keeps every
  block (non-scored included) with its type, slider range, accepted answers,
  pin shapes and scale range; the panel lists each with a type badge.
- **Deck auto-detect by title:** the podium frame's `quizTitle` (and any
  title a frame carries) triggers a title search when the question-text index
  misses; the matched deck is cached and shown in the live panel with its
  title, UUID and lookup status.
- **Tests:** the jsdom suite parses a 15-type deck, replays recorded jumble
  frames, checks the slider/open_ended/pin_it/drop_pin/poll payloads, exercises
  all four DOM fallbacks and the title-based deck detection; the Playwright
  Chromium + WebKit checks add slider + poll typed payloads.
- **Still two IPAs:** `AntonCheat-ios.ipa` (ANTON + Kahoot) and
  `Kahoot-ios.ipa` (Kahoot only), rebuilt at 3.3.6 (build 20).

## What's new in v3.3.5

- **Kahoot live highlight fixed (injector 0.5.0):** a live round sends the
  answer flags on the lobby frame and repeats the choices without flags on
  `GET_READY` / `START_QUESTION`; the flag-less repeat used to wipe the answer
  and the highlight right after it appeared. Repeat frames now keep the known
  flags and a derived answer is never overwritten.
- **Kahoot live auto-answer fixed:** the panel publishes the player's own
  `gameBlockAnswer` packet (server id 45) over the page's CometD socket —
  single choice and multi-select — using the captured `clientId`, game PIN and
  `questionIndex`. Nothing is sent on the `GET_READY` preview; one packet per
  question after `START_QUESTION`.
- **Reveal learning:** `REVEAL_ANSWER`'s `correctChoices` teaches a local
  answer table, so a replay highlights and answers from what was already seen.
- **Tests from a real live game:** recorded live frames (PIN 916240) now replay
  in the jsdom suite: lobby → `GET_READY` → `START_QUESTION` → reveal → podium,
  plus a multi-select reveal and replay.
- **Still two IPAs:** `AntonCheat-ios.ipa` (ANTON + Kahoot) and
  `Kahoot-ios.ipa` (Kahoot only), rebuilt at 3.3.5.

## What's new in v3.3.4

- **Kahoot-only IPA:** `Kahoot-ios.ipa` (bundle `llc.olltaterfx.kahootcheat`,
  display name "Kahoot") boots straight to kahoot.it with only the Kahoot
  injector. The unified IPA still carries both sites and the title-bar switch.
- **Kahoot live key 0.4.0:** title-only and choice-only frames are both kept;
  a host that hides answers now still shows the question and a host that hides
  the question still lights the tiles.
- **Deck fallback:** self-paced solo links (`?quizId=…`) fetch their own public
  deck and resolve every question by title; live games sniff the deck id from
  frames and session storage when the launch payload carries it.
- **No false taps:** surveys, polls, word clouds and open-ended blocks are shown
  but never highlighted or tapped, and the REST quiz file is no longer parsed
  as a live game frame (it used to flash a confidence poll with every choice
  correct).
- **Panel diagnostic:** the live tab prints the frame id, question type and
  choice count on the wire, so a host that hides questions is one glance away.

## What's new in v3.2.5

- **iPhone/iPad, no IPA:** the Apple guide now leads with the free
  **Userscripts** app — download `amethyst-userscripts.zip`, drop the `.js` in
  its folder, enable the Safari extension, done. Loads on every page.
- **Shortcuts fix:** the injector calls `completion("amethyst 3.2.5 ready")`, so
  "Run JavaScript on Webpage" reports a result instead of silence. Boot errors
  paint a yellow bar with the message.
- **Re-mount:** running the shortcut again after the flag was set now rebuilds
  the panel if the host is gone.
- **Probe:** `dist/shortcut-probe.js` (1 KB) proves the shortcut reaches the tab
  and reports `app=object`; the copy button is on the Apple guide.

## What's new in v3.2.4

- **Apple tutorial:** `web/apple.html` — a step-by-step iPhone/iPad guide for
  the Shortcuts method (copy injector → Run JavaScript on Webpage → Share
  Sheet → Always Allow) and the bookmark method, plus a troubleshooting table.
- **Browser version, no extension:** `web/browser.html` on the Pages site — drag
  the bookmarklet into the bar, open anton.app, click once. The whole injector
  travels inline (no fetch, so ANTON's CSP cannot block it). Also ships a Safari
  Shortcuts recipe for iPhone/iPad, an Android bookmark path, a console paste
  and a "test it on this page" button.
- **Safari extension:** `safari/` is a complete web-extension source — manifest,
  toolbar popup, isolated-world bridge and a generated `boot.js` that injects
  the injector into the page world at document start. Safari content scripts
  normally cannot see `window.app`, `window.log` or the level player; this
  boots them in the page, so the panel has the exact same API access as the
  iOS wrapper. Works in Safari on macOS and in Safari on iOS/iPadOS.
- **Build pipeline:** `node tools/build-safari.mjs` builds
  `dist/amethyst-safari/` and a forward-slash `amethyst-safari.zip`.
  `.github/workflows/safari.yml` converts it with
  `safari-web-extension-converter` and produces an unsigned macOS `.app.zip`
  and an unsigned iOS `.ipa`. The release workflow ships all three.
- **Toolbar popup:** Panel, Win 3★, Coins, Solve and Reload app shortcuts that
  relay into the page through a small bridge, no background worker needed.

## What's new in v3.2.3

- **Win works from the finish page too:** if you are sitting on an old failed
  finish screen (no active level player), Win rewrites that level's
  `finishLevel` event to `score: 3`, clears `isSkipped`/mistakes, writes it to
  the level log and reloads — the 1/2-star fail becomes a 3-star crown.

## What's new in v3.2.2

- **Win 3★ is now instant:** one press fills the whole progress bar green and
  calls the player's own `finish()`. ANTON computes the score from the bar
  (`round(green * 3 / total, 1)`), so a full green bar logs `score: 3` — the
  finish page animates 3 stars, the crown lands, and `totalStars` /
  `totalCrowns` both count it. No slide loop, no skipping, no answers typed.
- **Repairing an already-failed lesson:** if you are sitting on a finish page
  from an old 0/1/2-star run, Win rewrites that level's last `finishLevel`
  event to score 3 (keeping its level path, block and duration) and reloads,
  so the crown and stars replace the fail.
- **Skipped/fake results cleared:** a leftover `skipFakeResult` from the skip
  popup is nulled before finishing so it can never pin the score below 3.

## What's new in v3.2.1

- **Coins actually stick:** the wallet patch now rewrites storage on the way
  in (`Storage.prototype.setItem`), handles string bodies in fetch and XHR
  (ANTON's API sends JSON strings, which the old object-only patch ignored),
  resolves coin keys nested under generic names, covers scalar keys like
  `user.coins`, and treats `content.anton.app` and `apis.anton.app` traffic as
  wallet traffic. Persist runs on every page, not only inside games.
- **Cosmetics actually unlock:** the wardrobe walker now runs on every storage
  key, follows generic `profile`/`user` wrappers, flips `owned`/`unlocked`/
  `locked`, zeroes price fields, stamps acquisition times and fills owned-id
  arrays with catalog ids. It no longer requires “cosmetic” in the storage key.
- **Reload app button:** wallet values already loaded in memory are stale until
  the app reads storage again — one tap writes the patched values and reloads.
- **Lessons actually win now:** the old Finish button called `lp.finish()` and
  the slow-complete run called `showGreen()` + `playNextSlide()`. Both jump the
  lesson to the end without green checks, which ANTON scores as a failed
  attempt — the level completes, no stars drop. Both paths are gone.
- **3-star mode is the default:** every slide is answered for real, checked, and
  verified against the progress bar. A red dot triggers Retry and the slide is
  re-answered instead of continuing. No solution button, no force skip.
- **Win button drives the real loop:** it turns on auto mode + 3-star, clears
  the pilot clock and lets the solver finish the lesson the same way a person
  would.
- **Auto-advance honours 3-star:** with only automatic advance enabled it still
  fills the answers first, so a check never fires on an empty slide.
- **Slow complete is star-safe:** it now paces the real solver (`slowSeconds`
  controls dwell) instead of faking the progress bar. The old skip run stays
  behind `starSafe` off.

## What's new in v3.2.0

- **Buttons and tabs finally readable:** the shadow-DOM `button` reset carried
  type specificity and beat every class rule — buttons had no background, no
  padding, no border, and inherited the page's ink. The reset is wrapped in
  `:where()` now, the root sets its own `--fg`, and theme tokens, tabs, chips,
  segmented controls and fields all got a contrast pass with hover/active/focus
  states.
- **Fixed coins and unlock:** loot writes the parent JSON back to localStorage
  and sessionStorage instead of re-writing the original string, re-applies
  while the app runs, and patches fetch/XHR wallet and inventory responses in
  flight. Unlock flips owned/unlocked flags and zeroes prices, persisted.
- **Solver rebuilt:** auto-solve now actually executes the extracted steps,
  verifies green, retries stuck steps, and escalates to the app's solution
  button when the DOM won't move. Manual Solve reports what happened.
- **Highlights on every task:** markers are step-driven (tap, tapOrType,
  tapIndex, type, dot, drag, continue), with an answer-word fallback for unknown
  trainers and an input ring for typed tasks. Auto-refreshes per live tick.
- **Drag and resize fixed:** the phone `!important` shell rule that killed
  dragging is gone, resize works on every viewport, clamping runs on open,
  resize, drag and window resize. Size presets, corner docks, crash-proof
  reset and a double-tap grip reset.
- **New toys:** collapsible shell, quick action bar (Solve / Auto / speed /
  Ghost), hotkeys (alt+shift+s/g/m/p), aurora and ember themes, solid mode at
  100 opacity, WebKit ghosting fixed, z-index layering fixed.

## What's new in v3

| Area | v3 |
| --- | --- |
| Panel | Rebuilt from scratch: sidebar rail, glass shell, custom switches, segmented controls, six themes, eight accents, gem bubble, drag + resize-safe layout, search that filters every control. |
| Auto mode | Fixed. A real state machine now reads each slide, executes the extracted steps, retries dead clicks, presses check, advances, and falls back to the app's own solution. |
| Auto solve | New separate mode: same chain, always ends with the solution button if the DOM is unreadable. |
| Highlight | Rebuilt overlay: every tap target, drag pair, picture index and on-screen key chip is ringed. Numbered order, pulse, distractor fade. Works on multiple-choice, gaps, word builder, typing and drag tasks. |
| Browser | Static player at `web/`, Chrome/Edge extension, userscript and bookmarklet — no PC required after setup. |
| Ghost link | Device → phone remote over MQTT-over-WebSocket, zero dependencies. Remote shows the answer huge and can solve, check, type, advance, toggle highlight or ghost. |
| Stream proof | UIKit `isCaptured` + mirrored-screen detection, background scrim, app-switcher privacy, capture heuristics for the browser. Triple-tap restores. |
| Visuals | Page dim, warm tint, contrast pass, progress glow, accent selection, cursor trail, shard confetti, game HUD. |
| Loot lab | Local coin/gem/credit rewrite and cosmetic unlock scanning. |
| Games | Multiplier, floor, exact value, zero-display, infinite tries, time scale, sound toggle, retry, score log. |

---

## Install

### iPhone / iPad without an IPA (easiest)

The **Userscripts** app (free, App Store) runs the injector on every anton.app
page — no extension IPA, no Shortcuts tap, no Mac.

1. App Store → **Userscripts** (by Justin Wasack).
2. Open it → **Set Userscripts Directory** → On My iPhone → new folder **Userscripts**.
3. Download `amethyst-userscripts.zip` (or `amethyst.user.js`), open it in Files,
   unzip if needed, move `amethyst.user.js` into that folder.
4. Settings → Apps → Safari → Extensions → **Userscripts** on → All Websites → Allow.
5. Open anton.app. The gem appears by itself.

Step-by-step with screenshots: <https://ropro15.github.io/anton-cheat/apple.html>

### iOS wrapper (full feature set)

The IPA is unsigned. Sideload with AltStore, Sideloadly or TrollStore. ANTON
still needs an account for lessons; log in inside the wrapper.

```
Releases → AntonCheat-ios.ipa
```

Direct: <https://github.com/Ropro15/anton-cheat/releases/latest/download/AntonCheat-ios.ipa>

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
  Settings → Safari → Extensions → Amethyst → allow on anton.app.
- Raw bundle (convert yourself): `amethyst-safari.zip`.

Toolbar button: Panel, Win 3★, Coins, Solve, Reload app. Details in
`safari/INSTALL.txt`.

### Chrome / Edge extension

Requires Chrome/Edge 111+ (the content script runs in the MAIN world).

1. Download `amethyst-extension.zip` from the latest release, or use the repo's
   `extension/` folder.
2. `chrome://extensions` → developer mode → **Load unpacked**.
3. Pick the folder that **contains `manifest.json`** (the inner folder, not the zip).
4. Open `anton.app` and wait a second for the gem orb.

The extension is not in the Chrome Web Store, so store links say "app is not
available" — only the unpacked load works. Details in
`extension/INSTALL.txt`.

### Userscript (Safari, Firefox, Kiwi, desktop)

Install `dist/amethyst.user.js` in Userscripts (iOS), Stay, Tampermonkey or
Violentmonkey. Matches `https://anton.app/*`.

### Browser / GitHub Pages

The static site deploys from `web/` through `.github/workflows/pages.yml`.
Open the Pages URL on any device:

- `index.html` — landing
- `browser.html` — no-extension browser version (bookmarklet, Shortcuts, console)
- `play.html` — ANTON frame + injection paths + bookmarklet
- `remote.html` — ghost-link receiver
- `demo.html` — fake lesson, real panel

A page cannot inject into `anton.app` across origins. The player is a launcher;
injection happens through the wrapper, extension or userscript on the device.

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

There is no public API that names “Classroom” specifically. The capture flag is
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


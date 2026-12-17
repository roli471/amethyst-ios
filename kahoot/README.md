# Amethyst Kahoot

A local panel for [kahoot.it](https://kahoot.it): it reads the player's own
WebSocket frames (they carry the question, the choices and the correct flag),
shows the right tile, rings it and can tap it. A second tab browses any public
quiz on `create.kahoot.it` by UUID, share link or title.

No server, no proxy, no certificate, no modified client. One injector, four
shapes.

## Build

```bash
cd kahoot
npm install
node tools/build.mjs          # bundle + userscript + zips + iOS copy
node tools/build.mjs --check  # build and parse the bundle
node tools/test.mjs           # jsdom harness
```

Outputs:

| Path | What it is |
| --- | --- |
| `web/amethyst-kahoot.js` | page build for the static site |
| `extension/` | Chrome / Edge unpacked extension |
| `dist/amethyst-kahoot.user.js` | userscript |
| `dist/amethyst-kahoot-userscripts.zip` | iOS Userscripts app folder |
| `dist/amethyst-kahoot-extension.zip` | unpacked extension, zipped |
| `dist/kahoot-bookmarklet.txt` | bookmarklet |
| `dist/kahoot-probe.js` | Shortcuts probe |
| `web/dist/*` | the same downloads served by the site |
| `../ios/AntonCheat/AmethystKahoot.js` | copy bundled into the IPA |

## Install

- **iPhone / iPad app:** `Kahoot-ios.ipa` (Kahoot only) or
  `AntonCheat-ios.ipa` (ANTON + Kahoot) from the latest release, installed with
  AltStore, Sideloadly or TrollStore. The wrapper opens kahoot.it directly and
  injects the same bundle before the app's scripts.
- **iPhone / iPad:** install the free **Userscripts** app, point it at
  On My iPhone → Userscripts, unzip `amethyst-kahoot-userscripts.zip` and move
  the `.js` into that folder. Settings → Apps → Safari → Extensions →
  Userscripts → on → All Websites → Allow.
- **Desktop:** download `amethyst-kahoot-extension.zip`, unzip, open
  `chrome://extensions`, enable developer mode, **Load unpacked**, pick the
  folder with `manifest.json`.
- **Bookmarklet:** copy `kahoot-bookmarklet.txt`, replace a bookmark's address
  with it, and tap it on the PIN / nickname screen before you join — the socket
  hook has to be in place when the game connects.
- **Shortcuts:** paste `dist/amethyst-kahoot.user.js` into **Run JavaScript on
  Webpage**, set Receive to **Web Pages** only, run from Share on the tab.

## How the live key works

The player opens a CometD connection to `kahoot.it/cometd/<pin>/<session>`.
The Bayeux frame holds `{type, id, content}` where **`content` is a JSON
string** — the question object is double-encoded inside it. That object carries
`title` (the question text, often HTML) and, when the host shows answers on
player devices, `choices[]` with `correct: true` on the right one. The injector
wraps `WebSocket` before the app's bundle runs, parses the inner string, matches
the correct answer to its `answer-<index>` tile and rings it.

- Three frame shapes are accepted: title + choices, title only, and choices
  only. A host that hides the question still ships the tiles; a host that hides
  the tiles still ships the title. Neither is treated as "no question".
- When a frame has no flags, the panel reads the visible tiles from the page
  and resolves them against, in order: an answer learned in a previous reveal,
  the loaded deck, and — for self-paced solo links (`?quizId=<uuid>`) — the
  public deck fetched same-origin from `/rest/kahoots/<uuid>`. A live game's id
  is sniffed from frames and session storage when the launch payload carries it;
  when it does not, the panel searches the public decks by the question text and
  loads the first deck that contains that exact question.
- A question with a deck question at the same `gameBlockIndex` is only answered
  from the deck when the deck's choices actually overlap the tiles, so slides
  and shuffled decks cannot shift the answer onto the wrong tile.
- Every block type is classified (`normType`): choice (quiz, true/false,
  multi-select), order (jumble), number (slider), text (open ended), pin
  (pin it / drop pin) and non-scored (poll, survey, word cloud, brainstorm,
  scale, NPS, feedback, content). Non-scored blocks are shown with their type
  and a note, never highlighted, never auto-answered.
- Typed answers resolve from the wire or the deck and publish their own
  payloads on CometD: jumble `{type:"jumble", choice:[orderedIndexes]}`,
  slider `{type:"slider", choice:number}`, open ended
  `{type:"open_ended", text}`, pin it `{type:"pin_it", pin:{x,y},
  choice:[x,y]}`, drop pin `{type:"drop_pin", pin:{x,y}}`. Slider targets
  come from `choiceRange`; pin targets are the centroid of `choiceShapes`
  (rect, ellipse, polygon) scaled by the cropped image size; jumble order
  comes from the deck or a reveal's `correctChoices` ordering.
- DOM fallbacks when the socket is unavailable: text input (React-tracked
  value) + `text-answer-submit`, slider `data-is-correct` marker +
  `slider-submit`, jumble `ArrowUp` swaps + `jumble-submit-button`, pin
  SVG viewBox pan + `pin-board-answer-submit`.
- Deck auto-detect: a frame's `quizTitle` (podium) or the current question
  text triggers a public-deck search; the matched deck is cached, shown in the
  live panel with title, UUID and status, and used for later questions.
- Tapping goes through React's own `onClick` prop (`__reactProps$*`), because
  the player drops synthetic clicks on production: every handler checks
  `e.isTrusted`, so `el.click()` selects nothing.
- Every frame for a question is re-applied, not just the first: `GET_READY`
  arrives before the tiles exist and `START_QUESTION` repeats the data once
  they do. A repeat frame never drops a flag that is already known: the live
  wire flags the answer on the lobby frame (`firstGameBlockData.choices`) and
  then repeats the choices without flags on `GET_READY` / `START_QUESTION`.
- Auto-answer publishes the player's own answer packet on CometD:
  `[{channel:"/service/controller", data:{gameid, type:"message", host, id:45,
  content:"{\"type\",\"choice\",\"questionIndex\"}"}, clientId}]` on the open
  socket (or a POST to `/cometd` when the socket is on long-polling). The
  client id comes from the handshake reply or the page's own outgoing sends;
  the PIN from `data.gameid`; `questionIndex` from `GET_READY`; message ids
  advance past incoming ids. Nothing is sent during the preview or before the
  lobby frame; one packet per question. A DOM tap through React's `onClick`
  prop is the fallback when no socket is reachable.
- Both transports are hooked: the socket and, on networks that block it, the
  CometD long-polling requests. Blob and ArrayBuffer frames decode too. The
  same payload seen through several paths is applied once.
- The redux fallback reads `features.gameSession.gameBlockState.question`
  straight from the page store. It covers bookmarklets injected after the
  socket already exists, and it knows when the player already answered.
- Choices are matched by their original `answer-N` index first, then by text
  with the shape glyph stripped — the player shuffles the display order.
- Reveal frames teach a local answer table: `correctChoices` indexes for
  single and multi-select, the tile ordering for jumble, `text` for open
  ended, `pin` for pin blocks. A replay of the same deck highlights and
  answers from it even though every live question frame after the lobby is
  flag-less. Polls, surveys and other non-scored blocks are never learned.
- Multi-select questions publish the array of correct wire indexes as
  `multiple_select_quiz` (or tap every correct tile and press Submit as the
  DOM fallback).

## Files

```
src/00-header.js   version, state, storage helpers
src/10-live.js     socket hook, frame walker, tile matching, auto tap
src/20-quiz.js     create.kahoot.it REST client and parser
src/30-ui.js       shadow-DOM panel, drag, tabs, settings
src/40-boot.js     boot, completion report, error bar, public API
tools/build.mjs    bundle + userscript + zips + iOS copy
tools/test.mjs     jsdom harness (frame parsing, tapping, quiz API)
tools/make-icons.mjs
extension/         manifest + generated content script + icons
web/               index, demo, quiz, styles
```

## Notes

- `web/demo.html` runs the real injector against a fake player: press
  **Simulate question**, then **Auto tap answer**.
- The quiz API is public and CORS allows the Kahoot origins; the site fetches it
  directly from the browser. From github.io (or any non-Kahoot origin) the
  injector falls back to a reader that returns the same JSON with CORS enabled.
- Frames that arrive without a `correct` flag fall back to the loaded quiz deck
  when the question text matches.
- The floating bubble starts at the left edge and can be dragged; the spot is
  remembered. A tap opens the panel.
- Open the bookmarklet on the PIN / nickname screen, before joining, so the
  socket hook is installed when the game connects.

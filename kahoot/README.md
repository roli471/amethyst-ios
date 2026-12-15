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
`title` (the question text, often HTML) and `choices[]`; the choice the player
scores as right is flagged `correct: true`. The injector wraps `WebSocket`
before the app's bundle runs, parses the inner string, matches the correct
answer to its `answer-<index>` tile and rings it.

- Tapping goes through React's own `onClick` prop (`__reactProps$*`), because
  the player drops synthetic clicks on production: every handler checks
  `e.isTrusted`, so `el.click()` selects nothing.
- Both transports are hooked: the socket and, on networks that block it, the
  CometD long-polling requests. Blob and ArrayBuffer frames decode too.
- Every frame for a question is re-applied, not just the first: `GET_READY`
  arrives before the tiles exist and `START_QUESTION` repeats the data once
  they do. A reduced repeat frame keeps the richer choice list.
- The redux fallback reads `features.gameSession.gameBlockState.question`
  straight from the page store. It covers bookmarklets injected after the
  socket already exists, and it knows when the player already answered.
- Choices are matched by their original `answer-N` index first, then by text
  with the shape glyph stripped — the player shuffles the display order.
- Reveal frames (`correctChoices` indexes) are understood too, and a correct
  answer seen once is kept locally so a replay of the same deck resolves even
  if a later frame drops the flag.
- Multi-select questions tap every correct tile, then press Submit.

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

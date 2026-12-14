**Amethyst v3.2.5** — Shortcuts fixes: the injector reports ready, retries its own mount, and ships a probe. Plus the Apple tutorial, the no-extension browser version and the Safari extension.

### Fixes in 3.2.5
- iPhone/iPad without an IPA: the **Userscripts** app route is now the
  recommended install on the Apple guide — one free App Store app plus
  `amethyst-userscripts.zip` (folder-ready `.user.js`). It injects at document
  start and reloads on every anton.app page, no Share Sheet.
- Shortcuts "Run JavaScript on Webpage": the injector now calls
  `completion("amethyst 3.2.5 ready")`, so "Show Result" prints a result
  instead of staying silent. Boot errors paint a yellow bar on the page with
  the message.
- Re-running the shortcut after the panel flag was set now re-mounts the panel
  if the host is gone, instead of returning early.
- Pages evaluated before DOMContentLoaded now boot on a 900 ms fallback, not
  only on the DOMContentLoaded event.
- New `shortcut-probe.js` (1 KB) in `dist/`: paste it first to prove the
  shortcut reaches the tab and reports `app=object`.

### New in 3.2.4
- Apple tutorial: `apple.html` walks iPhone/iPad users through the Shortcuts
  "Run JavaScript on Webpage" method and the bookmark method step by step,
  with a copy button, a which-one table and a common-problems table.
- Browser version, no extension: the Pages site has `browser.html` — a
  draggable bookmarklet with the whole injector inline, a Safari Shortcuts
  recipe for iPhone/iPad, an Android bookmark path and a console paste.
  Nothing fetches; ANTON allows inline scripts (`script-src 'unsafe-inline'`).
- Safari extension: `amethyst-safari.zip` is the raw extension,
  `AmethystSafari-mac.app.zip` is an unsigned macOS app and
  `AmethystSafari-ios.ipa` is an unsigned iOS/iPadOS app. Enable it in
  Safari > Settings > Extensions, allow it on anton.app.
- Page-world injection: Safari content scripts are isolated, so boot.js
  appends the injector as an inline script at document start. The panel gets
  `window.app`, `window.log` and the level player exactly like the iOS
  wrapper. CSP on anton.app allows inline scripts.
- Toolbar popup: Panel, Win 3★, Coins, Solve, Reload app — relayed into the
  page through a small bridge.

### Fixes in 3.2.3
- Win 3★ works from the finish page too: when no level player is active but a
  `finishLevel` event is on screen, Win rewrites it to score 3, clears
  `isSkipped` and mistakes, logs it and reloads. The star/crown counters read
  the last event per puid, so the fail turns into a 3-star crown.

### Fixes in 3.2.2
- Win 3★ is instant: fills the progress bar green in place and calls the
  player's own `finish()`. ANTON scores `round(green * 3 / total, 1)` from that
  bar, so the logged `finishLevel` event carries `score: 3`: 3 stars animate,
  the crown is awarded, and `totalStars` / `totalCrowns` both count it. No slide
  loop, no skipping, no answers tapped.
- A leftover `skipFakeResult` from the skip popup is cleared first so it can
  never pin the score below 3.

### Fixes in 3.2.1
- Coins stick: storage writes are rewritten on the way in
  (`Storage.prototype.setItem`), fetch/XHR string bodies are parsed and patched
  (ANTON returns JSON strings, the old object-only patch ignored them), coin
  keys nested under generic names and scalar keys like `user.coins` are
  covered, and the persist tick runs on every page instead of games only.
- Cosmetics unlock: the wardrobe walker runs on every storage key, follows
  generic `profile`/`user` wrappers, flips owned/unlocked and locked flags,
  zeroes prices, stamps purchase times and fills owned-id arrays with catalog
  ids.
- Reload app button in Loot lab: values already loaded in memory stay stale
  until the app reads storage again; one tap writes and reloads.
- The old fake Finish shortcut and fake-bar slow run are gone; 3-star auto mode
  answers, checks, verifies green and retries on red.
- Check handling improved: when a slide has no check control, the pilot advances
  instead of pressing blind.

### Web
- Browser site: https://ropro15.github.io/anton-cheat/
- Browser version (no extension): https://ropro15.github.io/anton-cheat/browser.html — bookmarklet, Shortcuts, console paste.
- Apple tutorial: https://ropro15.github.io/anton-cheat/apple.html — Shortcuts and bookmark walkthrough, plus the 1 KB probe.
- Chrome / Edge extension: download `amethyst-extension.zip`, unzip, load the folder unpacked.
- Safari: `AmethystSafari-mac.app.zip` (unsigned app) or `AmethystSafari-ios.ipa`; enable in Safari > Settings > Extensions. Raw bundle: `amethyst-safari.zip`.
- Userscript: `amethyst.user.js` (Userscripts, Stay, Tampermonkey, Violentmonkey).
- Bookmarklet: `bookmarklet.txt` (desktop only).
- Remote: https://ropro15.github.io/anton-cheat/remote.html

### iOS
- `AntonCheat-ios.ipa` is unsigned. Sideload with AltStore, Sideloadly or TrollStore.
- Five quick taps on the title bar toggles the AMETHYST panel; a single tap opens navigation.
- Stream proof hides the panel and native chrome on UIKit capture (Classroom, QuickTime, AirPlay, ReplayKit) and covers the app-switcher snapshot.

### Safari
- macOS: unzip `AmethystSafari-mac.app.zip`, move the app to Applications, open once.
  Safari > Settings > Advanced > "Show features for web developers",
  then Settings > Developer > "Allow unsigned extensions",
  then Settings > Extensions > Amethyst.
- iOS/iPadOS: sideload `AmethystSafari-ios.ipa`, open once,
  Settings > Safari > Extensions > Amethyst, allow on anton.app.
- If macOS quarantines the app:
  `xattr -dr com.apple.quarantine /Applications/AmethystSafari.app`.

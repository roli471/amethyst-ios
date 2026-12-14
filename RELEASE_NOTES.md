**Amethyst v3.2.1** — lessons win for real, coins and cosmetics stick.

### Fixes in 3.2.1
- Coins stick: storage writes are rewritten on the way in
  (`Storage.prototype.setItem`), fetch/XHR string bodies are parsed and patched
  (ANTON returns JSON strings, the old object-only patch ignored them), coin
  keys nested under generic names and scalar keys like `user.coins` are
  covered, and the persist tick runs on every page instead of games only.
- Cosmetics unlock: the wardrobe walker runs on every storage key, follows
  generic `profile`/`user` wrappers, flips owned/unlocked and locked flags,
  zeroes prices, stamps purchase times and fills owned-id arrays with catalog
  ids. It no longer requires "cosmetic" in the storage key.
- Reload app button in Loot lab: values already loaded in memory stay stale
  until the app reads storage again; one tap writes and reloads.
- The Finish button used to call `lp.finish()` and slow-complete used to call
  `showGreen()` + `playNextSlide()`. Both end the lesson with no green checks,
  which ANTON scores as a failed attempt: the level completes, zero stars. Both
  shortcuts are removed.
- 3-star mode is on by default: answers are tapped, checked, and verified
  against the progress bar. A red result presses Retry and re-answers the slide
  instead of moving on. No solution button, no force skip.
- The Win button now drives the real solver loop with 3-star rules instead of
  calling the finish handle.
- Auto-advance alone still fills the answers first, so a check never fires on
  an empty slide.
- Slow complete paces the real solver; the old fake-bar skip run only runs when
  3-star mode is manually turned off.
- Check handling improved: when a slide has no check control (content or
  already graded), the pilot advances instead of pressing blind.

### New in 3.2.0
- Readable panel: `:where()` reset, explicit `--fg`, brighter tokens,
  hover / active / focus states.
- Persistent coins and unlock: parent JSON written back to localStorage and
  sessionStorage, re-applied on a timer, wallet and inventory traffic patched
  in flight.
- Solver rebuilt: executes the step plan, verifies green, retries stuck steps,
  escalates when allowed.
- Highlighting on every task: tap, tapOrType, tapIndex, type, dot, drag,
  continue, answer-word fallback, input ring.
- Drag and resize fixed on desktop and phone, size presets, corner docks,
  double-tap grip reset.
- Collapsible shell, quick action bar, alt+shift+s/g/m/p hotkeys, aurora and
  ember themes, solid mode, WebKit ghosting fixed.

### Web
- Browser site: https://ropro15.github.io/anton-cheat/
- Chrome / Edge extension: download `amethyst-extension.zip`, unzip, load the folder unpacked.
- Userscript: `amethyst.user.js` (Userscripts, Stay, Tampermonkey, Violentmonkey).
- Bookmarklet: `bookmarklet.txt` (desktop only).
- Remote: https://ropro15.github.io/anton-cheat/remote.html

### iOS
- `AntonCheat-ios.ipa` is unsigned. Sideload with AltStore, Sideloadly or TrollStore.
- Five quick taps on the title bar toggles the AMETHYST panel; a single tap opens navigation.
- Stream proof hides the panel and native chrome on UIKit capture (Classroom, QuickTime, AirPlay, ReplayKit) and covers the app-switcher snapshot.

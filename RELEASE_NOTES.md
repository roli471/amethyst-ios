**Amethyst v3.2.0** — readable panel, real solver, working loot.

### New in 3.2.0
- Contrast pass everywhere: the shadow-DOM button reset was beating every class
  rule, so buttons and tabs had no background or padding and inherited the page
  ink. Fixed with `:where()`, explicit `--fg`, brighter tokens, and hover /
  active / focus states.
- Coins and unlock persist: loot rewrites the parent JSON back to localStorage
  and sessionStorage, re-applies on a timer, and patches wallet and inventory
  traffic in flight. Unlock flips owned and unlocked flags and zeroes cosmetic
  prices.
- Auto-solve actually runs the step plan, verifies green, retries stuck steps
  and falls back to the app solution. Manual Solve reports the outcome.
- Highlighting works on every task: tap, tapOrType, tapIndex, type, dot, drag,
  continue, plus an answer-word fallback and an input ring for typed tasks.
- Drag and resize fixed on desktop and phone: the `!important` shell rule is
  gone, clamping runs on open / resize / drag / window resize, size presets,
  corner docks, double-tap grip reset.
- Panel toys: collapsible shell, quick action bar, alt+shift+s/g/m/p hotkeys,
  aurora and ember themes, solid mode at 100 opacity, and the WebKit
  stale-composite ghosting is fixed.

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

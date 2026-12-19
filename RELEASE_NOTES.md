# Amethyst v3.5.0 — release notes

Rebrand and new home. The project now lives at
https://github.com/roli471/amethyst-ios and https://roli471.github.io/amethyst-ios/.
Every artifact drops the old label: the IPAs are `Amethyst.ipa` (ANTON + Kahoot +
Quizlet), `Anton.ipa` (ANTON only), `Kahoot.ipa` (Kahoot only) and `Quizlet.ipa`
(Quizlet only). Bookmarklets are `anton-bookmarklet.txt`, `kahoot-bookmarklet.txt`
and `quizlet-bookmarklet.txt`.

## What's new in 3.5.0

- **Four IPAs**: `Amethyst.ipa` opens all three sites (ANTON + Kahoot + Quizlet);
  `Anton.ipa`, `Kahoot.ipa` and `Quizlet.ipa` boot straight into a single site.
- **New bundle ids**: `llc.olltaterfx.amethyst`, `llc.olltaterfx.anton`,
  `llc.olltaterfx.kahoot`, `llc.olltaterfx.quizlet`.
- **English-first wrapper**: unchanged from 3.4.1 — navigator.language/languages
  pinned to en-US, deviceGuiLanguage=en_us, Accept-Language header,
  CFBundleDevelopmentRegion en, and cancelled navigation (-999 / WebKit 102) no
  longer pops an alert.
- **Quizlet 0.3.0**: Blast, Blocks (Bausteine) and Charms (Juwelen) support plus
  the two 1–30 s completion-delay sliders (normal and live).
- **ANTON injector 3.2.6**: same features as 3.2.5, renamed internals
  (`amethyst-host`, `amethyst-*` storage keys) and the new remote URL. Settings
  saved under the old keys start fresh once.
- **Kahoot 0.6.0** and **Quizlet 0.3.0** injectors are unchanged in behavior.

## Download

- iOS: `Amethyst.ipa`, `Anton.ipa`, `Kahoot.ipa`, `Quizlet.ipa` — all unsigned.
  Sideload with AltStore, Sideloadly or TrollStore.
- Userscripts: `amethyst.user.js`, `amethyst-kahoot.user.js`,
  `amethyst-quizlet.user.js` (folder zips: `amethyst-userscripts.zip`,
  `amethyst-kahoot-userscripts.zip`, `amethyst-quizlet-userscripts.zip`).
- Bookmarklets: `anton-bookmarklet.txt`, `kahoot-bookmarklet.txt`,
  `quizlet-bookmarklet.txt`.
- Extensions: `amethyst-extension.zip`, `amethyst-kahoot-extension.zip`,
  `amethyst-quizlet-extension.zip`; Safari: `AmethystSafari-mac.app.zip`,
  `AmethystSafari-ios.ipa`, `amethyst-safari.zip`.

## Web

- Main site: https://roli471.github.io/amethyst-ios/
- Kahoot site: https://roli471.github.io/amethyst-ios/kahoot/
- Quizlet site: https://roli471.github.io/amethyst-ios/quizlet/
- Browser version: https://roli471.github.io/amethyst-ios/browser.html
- Apple tutorial: https://roli471.github.io/amethyst-ios/apple.html
- Remote: https://roli471.github.io/amethyst-ios/remote.html

# Anton Cheat

An unsigned iOS wrapper for [ANTON](https://anton.app) that keeps the real app
and adds a floating cheat panel on top of it.

Everything is client-side. ANTON ships every exercise with its answer key in the
lesson JSON (`++` marks the correct token), and the level player keeps the live
slide objects in `app.currentPage.levelPlayer`. The injector reads those live
objects, paints the current answer, taps correct buttons, and can finish a level
instantly with a full-green progress bar.

## What it does

- **ANSWER PANEL** — current trainer type, instruction, and the correct answer
  for the slide that is on screen right now: buttons, multiple choice, gaps,
  matching, sorting, spelling, picture pickers, lists, sequences, and more.
- **AUTO TAP** — on choice trainers it presses the correct `.button` elements
  for you. Multiple correct answers are all pressed. Drag-and-drop trainers stay
  manual; the panel still tells you the answer.
- **WIN LEVEL** — marks every progress element green and calls the level
  player's finish path, so the level completes with a perfect score.
- **AUTO WIN** — optional; finishes each level as soon as it opens.
- Panel is draggable, collapsible, remembers position and toggles.

## Build

The IPA is built by GitHub Actions, unsigned:

- push to `main` -> `ios` workflow -> artifact `AntonCheat-ios`
- push a `v*` tag -> `release` workflow -> IPA attached to the release

Local project generation:

```bash
cd ios
xcodegen generate
xcodebuild -project AntonCheat.xcodeproj -scheme AntonCheat \
  -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO archive
```

Sideload the unsigned IPA with AltStore, Sideloadly, or TrollStore.

## Notes

- ANTON requires an account for lessons; log in inside the wrapper.
- The panel is injected into the main frame only and survives page navigation.
- There is no server, no proxy, and no certificate to install. Strictly on-device.

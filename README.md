# Anton Cheat

An unsigned iOS wrapper for [ANTON](https://anton.app) that keeps the real app
and injects a floating control panel on top of it. Everything runs on-device:
no proxy, no certificate, no server, no modified ANTON build.

ANTON ships every exercise with its answer key inside the lesson JSON (`++`
marks a correct token, gaps use `<gap>` or `((...))`), and the live level player
keeps the current slide on `app.currentPage.levelPlayer`. The injector reads
those live objects, shows the answer for the slide on screen, can press the
correct choices, finish a level, and hook the shared game score log.

**Version:** 2.0.1 (build 4) · **Display name:** anton

## Install

The IPA is unsigned. Sideload with AltStore, Sideloadly, or TrollStore. ANTON
still requires an account for lessons; log in inside the wrapper.

## Panel

Five tabs, 100+ controls, all stored locally.

| Tab | What is there |
| --- | --- |
| **LESSON** | Live trainer, instruction, answer, auto tap, auto advance, auto solve, win level, slow complete, copy/speak answer, answers sheet, history, tap delay, retries, advance delay, hide wrong, highlight correct, answer glow, large answer, privacy blur |
| **GAMES** | Score multiplier, exact score, score floor, zero score, inject score, game HUD, infinite tries, auto retry, game speed, game sound, pause, resume, retry scene, score log, catalogue |
| **TOOLS** | Bulk finish and slow finish, all answers, copy all, history, URL/level copy, state dump, debug log, confetti/beep/haptic tests, reload injector |
| **STYLE** | Six themes, eight accents, opacity, width, radius, font size, bubble size, blur, shadows, dim, warm, contrast, reduce transparency, compact panel, rainbow border, animations, clock, version, footer, stats |
| **MORE** | Stream proof, hide in background, panic gesture, hide native bar, keep awake, screenshot alert, stream minimal, ghost now / 5s, haptics, UI sounds, update link, reset everything |

The panel is draggable, collapsible, remembers position, and re-injects after
navigation.

## Lessons

- Answer extraction covers buttons, multiple choice, gaps, gap multi, tables,
  lists, drag match, drag sort, drag order, drag group, word builder, word
  slice, line combine, find sequence, select from 100, find any, image buttons,
  spelling, picture pickers, and other trainer types.
- **Auto Tap** presses the exact correct option (all correct options when there
  are several) with configurable delay and retries.
- **Auto Advance** presses the slide's own `checkButton` / `continueButton`,
  with DOM fallbacks.
- **Auto Solve** combines both, and falls back to a trainer's solve button for
  drag-style tasks (grants grey progress, not green).
- **Win Level** initialises a clean progress bar, turns every element green,
  and calls the level player's own `finish()` path.
- **Slow Complete** has two modes: fill the progress bar one step at a time, or
  realistically step through the slides with `playNextSlide()` at a
  configurable number of seconds per task. Default is realistic, 1.0s.
- Drag-and-drop trainers remain manual; the panel shows the order or pairs.

## Games

Game hooks sit on the surface every ANTON game shares: the global
`window.log.log` call for `finishGame*` score events, plus the pixi object
(`pixiApp`, `sceneManager`, `topBar`, `ticker`, `gameTimeScale`). This covers
pixi arcade games and DOM-based games such as Echo Master.

- **Score Multiplier** scales the submitted score. Points and float multiply,
  percentage is capped at 100, time/ascending divides (lower is better).
- **Exact Score** overrides the submitted value; **Score Floor** sets a minimum.
- **Zero Score** (or the `ZERO` footer button) forces every score display to 0:
  the top bar, the result popup, your highscore row and the highscore table.
  It is display-only and local to the device; the score actually submitted and
  the server copy stay unchanged. Toggle it off to see live values again.
- **Inject Score Now** submits through the game's own path (pixi highscore or
  the global log).
- **Infinite Tries** pushes tries to 99 in the top bar and pixi app.
- **Auto Retry**, **pause**, **resume**, **retry scene**, **game speed**
  (0.25x–3x), **game sound**, and a live score log.
- 32 game pages are covered by the shared score path. Super Anton has
  high scores disabled by ANTON itself.

## Stream proof

`streamProof` is on by default. The native layer watches
`UIScreen.capturedDidChangeNotification` and `UIScreen.main.isCaptured`; the JS
layer also watches capture, screenshot, and background events through the
native bridge. While the screen is being captured:

- the cheat panel is hidden,
- the native **anton** toolbar and status bar are hidden,
- the web content stays full-screen and usable.

Because the panel hides during capture, you cannot see the controls in a
recording either. Use a second device or stop the recording to operate it.
**Ghost Now** hides everything until a triple-tap; the floating bubble also
hides on long-press. Triple-tap anywhere to restore.

Stream proof relies on iOS reporting capture state. Test it on the target
device with the recording method you plan to use, since some capture paths
(and some sideloading setups) report differently.

## Gestures

- Drag the header to move the panel.
- Tap `-` to collapse; tap the bubble to reopen.
- Long-press the bubble to vanish.
- Triple-tap anywhere to restore after Ghost.
- Double-tap the small orb to hide.

## Build

The IPA is built by GitHub Actions, unsigned:

- push to `main` → `ios` workflow → artifact `AntonCheat-ios`
- push a `v*` tag → `release` workflow → IPA attached to the release and copied
  to `dist/AntonCheat-ios.ipa`

Local project generation:

```bash
cd ios
xcodegen generate
xcodebuild -project AntonCheat.xcodeproj -scheme AntonCheat \
  -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO archive
```

## Notes

- Client-side only. No server, proxy, or certificate.
- The injector runs at `documentStart` and re-runs after `didFinish`; it is
  idempotent.
- Settings, stats, history, and the game log live in `localStorage`.
- Stream proof and native toolbar behavior require the iOS wrapper; the JS
  panel also runs in a plain browser harness for development.

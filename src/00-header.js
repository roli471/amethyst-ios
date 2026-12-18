/*
 * AMETHYST for ANTON — on-device injector
 *
 * Reads the live level player (window.app.currentPage.levelPlayer), extracts
 * the answer key out of the slide data, and drives the app's own DOM controls.
 * Everything is local: no proxy, no certificate, no server, no modified ANTON.
 *
 * Source is split under src/ and stitched into one file by tools/build.mjs.
 */

var VERSION = "3.4.0";
var BUILD_TAG = "amethyst.3.4.0";

if (window.__antonCheatLoaded) {
  /* a previous run may have set the flag without mounting (Safari shortcuts
     evaluate in a page that later reloaded). Rebuild only when the host is gone. */
  if (document.getElementById("anton-cheat-host")) return;
}
window.__antonCheatLoaded = true;
window.__antonCheatVersion = VERSION;
var HOST_ID = "anton-cheat-host";
var CFG_KEY = "anton-cheat-cfg-v3";
var STATS_KEY = "anton-cheat-stats-v1";
var HIST_KEY = "anton-cheat-history-v1";
var GAMELOG_KEY = "anton-cheat-gamelog-v1";
var POS_KEY = "anton-cheat-pos-v1";
var MIN_KEY = "anton-cheat-min-v1";
var OPEN_KEY = "anton-cheat-open-v3";
var SEEN_KEY = "anton-cheat-seen-v3";
var TAB_KEY = "anton-cheat-tab-v2";
var GHOST_ROOM_KEY = "anton-cheat-ghost-room";

var host, root, els = {};

var THEMES = {
  void: {
    bg: "#0d0a16", bg2: "#08060f", card: "rgba(255,255,255,.06)",
    fg: "#f8f4ff", sub: "#b6accd", line: "rgba(255,255,255,.13)",
    line2: "rgba(255,255,255,.22)",
    accent2: "#5eead4", answer: "#f2ecff"
  },
  carbon: {
    bg: "#101012", bg2: "#0a0a0c", card: "rgba(255,255,255,.062)",
    fg: "#f6f6f6", sub: "#b4b4b4", line: "rgba(255,255,255,.14)",
    line2: "rgba(255,255,255,.23)",
    accent2: "#ffb26b", answer: "#fbfbfb"
  },
  abyss: {
    bg: "#081420", bg2: "#050d16", card: "rgba(255,255,255,.058)",
    fg: "#eef8ff", sub: "#a2c0d8", line: "rgba(150,210,255,.17)",
    line2: "rgba(150,210,255,.28)",
    accent2: "#b18cff", answer: "#eef8ff"
  },
  sakura: {
    bg: "#1a0d16", bg2: "#120811", card: "rgba(255,255,255,.06)",
    fg: "#fff2fa", sub: "#d6aec6", line: "rgba(255,170,220,.2)",
    line2: "rgba(255,170,220,.32)",
    accent2: "#ffd166", answer: "#fff2fa"
  },
  terminal: {
    bg: "#08140d", bg2: "#050c08", card: "rgba(255,255,255,.055)",
    fg: "#ecfff4", sub: "#94c4a8", line: "rgba(160,255,200,.16)",
    line2: "rgba(160,255,200,.28)",
    accent2: "#9ef0b7", answer: "#ecfff4"
  },
  aurora: {
    bg: "#07131a", bg2: "#040c12", card: "rgba(255,255,255,.06)",
    fg: "#ecfaff", sub: "#9cc2d6", line: "rgba(130,230,255,.18)",
    line2: "rgba(130,230,255,.3)",
    accent2: "#7ef0d0", answer: "#ecfaff"
  },
  ember: {
    bg: "#180c0a", bg2: "#100706", card: "rgba(255,255,255,.062)",
    fg: "#fff2ec", sub: "#d0a79b", line: "rgba(255,170,130,.18)",
    line2: "rgba(255,170,130,.3)",
    accent2: "#ffb26b", answer: "#fff2ec"
  },
  chalk: {
    bg: "#f6f3ec", bg2: "#ece8df", card: "rgba(20,16,28,.055)",
    fg: "#191521", sub: "#5f596e", line: "rgba(20,16,28,.16)",
    line2: "rgba(20,16,28,.26)",
    accent2: "#7a5cff", answer: "#191521"
  }
};

var ACCENTS = [
  "#b18cff", "#8ef0c0", "#66d9ff", "#ffd166",
  "#ff8fab", "#ff9f6b", "#a3e635", "#f472b6",
  "#c4b5fd", "#fb7185"
];

var DEFAULTS = {
  /* autopilot */
  autoPilot: false,
  autoTap: false,
  autoAdvance: false,
  autoSolve: false,
  pilotSpeed: 320,
  pilotHuman: true,
  pilotMarathon: false,
  autoNextLesson: false,
  pilotFallback: true,
  pilotMaxTries: 5,
  pilotForceSkip: false,
  solverWatchdog: true,
  starSafe: true,
  tapDelay: 250,
  tapRetries: 3,
  advanceDelay: 600,
  solutionButton: true,

  /* assist */
  highlightCorrect: true,
  hlNumbers: true,
  hlPulse: true,
  hlKeyboard: true,
  hideWrong: false,
  answerBeacon: false,
  autoScroll: true,
  pulseAnswer: true,
  tapCopy: true,
  hapticAnswer: false,
  toastSlide: false,

  /* answer view */
  showInstr: true,
  showNote: true,
  showTrainer: true,
  showProgress: true,
  showLevelTitle: true,
  showStats: true,
  largeAnswer: false,
  answerGlow: true,
  answerMono: false,
  privacyBlur: false,

  /* pacing */
  slowRealistic: true,
  slowSeconds: 1,
  completionDelay: 5,
  completionCountdown: true,

  /* games */
  scoreMultiplier: 1,
  scoreFloor: 0,
  zeroScores: false,
  exactScore: "",
  useExactScore: false,
  infiniteTries: false,
  autoRetry: false,
  gameSpeed: 1,
  soundOn: true,
  gameHud: true,
  autoInjectScore: false,

  /* panel */
  theme: "void",
  accent: "#b18cff",
  opacity: 100,
  width: 560,
  panelH: 720,
  sizeCustom: false,
  radius: 14,
  fontSize: 14,
  density: "comfy",
  bubbleStyle: "dot",
  bubbleLabel: "",
  bubbleOpacity: 45,
  bubbleSize: 34,
  animations: true,
  shadow: true,
  blur: true,
  scanlines: false,
  railLabels: true,
  compact: false,
  lockPosition: false,
  rainbow: false,
  quickBar: true,
  tabHotkeys: true,

  /* view effects */
  dim: 0,
  warm: false,
  contrast: false,
  reduceTransparency: false,
  showClock: true,
  showVersion: true,
  showFooter: true,

  /* page fx */
  pageFx: false,
  cursorTrail: false,
  progressGlow: false,
  winShards: true,
  accentPage: false,

  /* stream proof */
  streamProof: true,
  stealthOnCapture: true,
  hideOnBackground: true,
  panicGesture: true,
  hideNativeBar: false,
  wakeLock: false,
  screenshotAlert: true,
  streamMinimal: false,
  whisperOnCapture: false,

  /* ghost link */
  ghostLink: false,
  ghostRoom: "",
  ghostBroker: "wss://broker.emqx.io:8084/mqtt",
  remoteUrl: "https://ropro15.github.io/anton-cheat/remote.html",

  /* native */
  haptics: true,
  sounds: false,
  confetti: true,

  /* loot */
  lootDisplay: false,
  lootPersist: true,
  coinValue: 999999,
  unlockCosmetics: false,
  patchResponses: false,

  /* misc */
  debug: false
};

var state = {
  lp: null,
  slide: null,
  key: "",
  info: null,
  mode: "none",
  game: null,
  tab: "lesson",
  query: "",
  panelOpen: false,
  panelMin: false,
  hidden: false,
  firstRun: false,
  captured: false,
  classroom: false,
  backgroundHidden: false,
  nativeConnected: false,
  nativeCapture: false,
  settings: {},
  stats: null,
  history: [],
  gameLog: [],
  debugLog: [],
  decor: [],
  marks: [],
  hlSig: "",
  beaconNode: null,
  answerRevealUntil: 0,
  slow: { running: false, timer: null, lp: null, mode: "", index: 0, n: 0, need: 0 },
  winPending: null,
  gamePausedByUs: false,
  bypassScore: false,
  lastProgress: "",
  sessionStart: Date.now(),
  lessonRefs: null,
  gameRefs: null,
  nativeRefs: null,
  ghostRefs: null,
  pilot: {
    active: false, busy: false, key: "", plan: null, index: 0,
    tries: 0, advances: 0, checkDone: false, phase: "idle",
    nextAt: 0, lastAction: 0, lastNudge: 0, taps: 0, greenSeen: 0
  },
  ghost: {
    client: null, status: "off", room: "", timer: null, ping: null,
    retries: 0, lastSentAt: 0, lastKey: ""
  },
  loot: {
    targets: [], stores: [], orig: [], storageOrig: {}, sig: "", unlockCount: 0,
    scannedAt: 0, patchInstalled: false
  }
};

var ICONS = {
  logo: '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 3.2 27 11l-4.1 15.4H9.1L5 11 16 3.2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.2 11.2h21.6M16 3.5 11.4 26.2M16 3.5l4.6 22.7M9.2 26l6.8-14.8L22.8 26" stroke="currentColor" stroke-width="1" opacity=".55"/></svg>',
  lesson: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 6.5 12 3l8 3.5-8 3.5-8-3.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.5 8.6v5.1c0 1.2 2.5 3 5.5 3s5.5-1.8 5.5-3V8.6M20 7.4v6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  games: '<svg viewBox="0 0 24 24" fill="none"><path d="M7.5 8.5h9a4 4 0 0 1 3.9 4.9l-.6 3a3 3 0 0 1-5.1 1.5l-1.2-1.3h-3l-1.2 1.3a3 3 0 0 1-5.1-1.5l-.6-3a4 4 0 0 1 3.9-4.9Z" stroke="currentColor" stroke-width="1.6"/><path d="M8 11v3M6.5 12.5h3M15.5 12h.01M17.5 14h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  tools: '<svg viewBox="0 0 24 24" fill="none"><path d="M14.5 6.5a4 4 0 0 1 5.2-3.2l-2.4 2.4 2 2 2.4-2.4a4 4 0 0 1-4.9 5.2L7.7 19.6a2.1 2.1 0 1 1-3-3l9.1-9.1a4 4 0 0 1 .7-1Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  style: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3a9 9 0 1 0 0 18h1.2a2.2 2.2 0 0 0 0-4.4h-.6a1.7 1.7 0 0 1 0-3.4H16a5 5 0 0 0 5-5.1C21 4.9 16.9 3 12 3Z" stroke="currentColor" stroke-width="1.6"/><circle cx="7.6" cy="10.2" r="1" fill="currentColor"/><circle cx="9.4" cy="6.6" r="1" fill="currentColor"/><circle cx="13.8" cy="6.4" r="1" fill="currentColor"/></svg>',
  loot: '<svg viewBox="0 0 24 24" fill="none"><path d="m12 3 7 4.4-2.6 11.4H7.6L5 7.4 12 3Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.2 7.6h13.6M12 3.4 9 18.5M12 3.4l3 15.1M8.8 12.2l6.4-4.4" stroke="currentColor" stroke-width="1" opacity=".6"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="16" cy="7" r="2.2" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="17" r="2.2" stroke="currentColor" stroke-width="1.6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3.1" stroke="currentColor" stroke-width="1.6"/><path d="M19.2 13.5a7.6 7.6 0 0 0 0-3l1.7-1.3-1.8-3.1-2 .9a7.5 7.5 0 0 0-2.6-1.5L14.2 3h-4.4l-.3 2.5A7.5 7.5 0 0 0 6.9 7l-2-.9-1.8 3.1 1.7 1.3a7.6 7.6 0 0 0 0 3L3.1 14.8l1.8 3.1 2-.9a7.5 7.5 0 0 0 2.6 1.5l.3 2.5h4.4l.3-2.5a7.5 7.5 0 0 0 2.6-1.5l2 .9 1.8-3.1-1.7-1.3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  resize: '<svg viewBox="0 0 24 24" fill="none"><path d="M14 20h6v-6M20 14l-6 6M10 4H4v6M4 10l6-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none"><rect x="8" y="8" width="11" height="11" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" stroke="currentColor" stroke-width="1.6"/></svg>',
  speak: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 10v4h3l4.2 3.4V6.6L7 10H4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.5 7.5 0 0 1 0 10.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  win: '<svg viewBox="0 0 24 24" fill="none"><path d="M7 4h10v4.5a5 5 0 0 1-10 0V4Z" stroke="currentColor" stroke-width="1.6"/><path d="M7 5.5H4.8a.8.8 0 0 0-.8.9c.2 2 1.6 3.4 3.6 3.6M17 5.5h2.2a.8.8 0 0 1 .8.9c-.2 2-1.6 3.4-3.6 3.6M12 13.5V17M8.5 20h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  slow: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="13" r="8" stroke="currentColor" stroke-width="1.6"/><path d="M12 13V9M9.5 2.5h5M12 5v2.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  zero: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.2" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 5.5 18.5 18.5" stroke="currentColor" stroke-width="1.6"/></svg>',
  hide: '<svg viewBox="0 0 24 24" fill="none"><path d="M3.5 12s3-5 8.5-5 8.5 5 8.5 5-3 5-8.5 5-8.5-5-8.5-5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 4l16 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2.5 5.5 13H11l-1 8.5 8.5-11H13l1-8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none"><path d="m5 12.5 4.5 4.5L19 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none"><path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.2-1.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
};



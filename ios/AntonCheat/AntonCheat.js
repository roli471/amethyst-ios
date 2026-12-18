/* AMETHYST — built from src/ (11 modules).
 * Injector for anton.app. Local only: no proxy, no certificate, no server.
 * Regenerate with: node tools/build.mjs
 */
(function () {
"use strict";

// ---- 00-header.js ----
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

// ---- 10-utils.js ----
/* ---------- storage ---------- */

function storeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function storeSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) {}
}
function storeRemove(key) {
  try { localStorage.removeItem(key); } catch (e) {}
}
function loadJson(key, fallback) {
  try {
    var raw = storeGet(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function loadSettings() {
  var stored = loadJson(CFG_KEY, {});
  var out = clone(DEFAULTS);
  if (stored && typeof stored === "object") {
    for (var k in DEFAULTS) {
      if (!Object.prototype.hasOwnProperty.call(stored, k)) continue;
      if (typeof stored[k] === typeof DEFAULTS[k]) out[k] = stored[k];
    }
  }
  out.completionDelay = clampCompletionDelay(out.completionDelay);
  out.hidden = false;
  state.settings = out;
  state.hidden = false;
}

/* 1–30 s hold before a lesson finish, next-lesson hop or game retry fires.
   Shared by live/autopilot, the one-tap win, slow complete and games. */
function clampCompletionDelay(value) {
  var n = Math.round(Number(value));
  if (!isFinite(n)) n = Number(DEFAULTS.completionDelay) || 5;
  return Math.max(1, Math.min(30, n));
}

function completionDelayMs() {
  var raw = state.settings && state.settings.completionDelay != null
    ? state.settings.completionDelay
    : DEFAULTS.completionDelay;
  return clampCompletionDelay(raw) * 1000;
}

var saveTimer = null;
function saveSettings() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    saveTimer = null;
    try { storeSet(CFG_KEY, JSON.stringify(state.settings)); } catch (e) {}
  }, 180);
}

function loadStats() {
  var s = loadJson(STATS_KEY, null);
  state.stats = {
    slides: 0, autoTaps: 0, wins: 0, slowWins: 0, gameScores: 0,
    sessions: 0, pilotRuns: 0
  };
  if (s && typeof s === "object") {
    for (var k in state.stats) {
      if (typeof s[k] === "number" && isFinite(s[k])) state.stats[k] = s[k];
    }
  }
  state.stats.sessions++;
  saveStats();
}
var statsTimer = null;
function saveStats() {
  if (statsTimer) clearTimeout(statsTimer);
  statsTimer = setTimeout(function () {
    statsTimer = null;
    try { storeSet(STATS_KEY, JSON.stringify(state.stats)); } catch (e) {}
  }, 250);
}

function loadHistory() {
  var h = loadJson(HIST_KEY, []);
  state.history = Array.isArray(h) ? h.slice(0, 40) : [];
}
function pushHistory(info) {
  if (!info) return;
  state.history.unshift({
    t: Date.now(),
    trainer: info.trainer || "slide",
    answer: String(info.answer || "").slice(0, 500)
  });
  if (state.history.length > 40) state.history.length = 40;
  try { storeSet(HIST_KEY, JSON.stringify(state.history)); } catch (e) {}
}

function loadGameLog() {
  var g = loadJson(GAMELOG_KEY, []);
  state.gameLog = Array.isArray(g) ? g.slice(0, 30) : [];
}
function pushGameLog(entry) {
  state.gameLog.unshift(entry);
  if (state.gameLog.length > 30) state.gameLog.length = 30;
  try { storeSet(GAMELOG_KEY, JSON.stringify(state.gameLog)); } catch (e) {}
}

/* ---------- dom ---------- */

function h(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
}
function byRole(role) {
  return root ? root.querySelector('[data-role="' + role + '"]') : null;
}
function on(target, name, fn, capture) {
  if (target) target.addEventListener(name, fn, !!capture);
}
function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function icon(name, cls) {
  var svg = ICONS[name] || "";
  return '<span class="ic ' + (cls || "") + '">' + svg + "</span>";
}
function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, Math.max(0, ms)); });
}

function plain(value) {
  if (value == null) return "";
  var s = String(value)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
  var tmp = document.createElement("div");
  tmp.innerHTML = s;
  return (tmp.textContent || "").replace(/\s+/g, " ").trim();
}

function stripSsml(value) {
  return plain(String(value || "")
    .replace(/<voice[^>]*>/gi, "")
    .replace(/<\/voice>/gi, "")
    .replace(/<break[^>]*\/?>/gi, " ")
    .replace(/^ssml:\s*/i, ""));
}

function unique(list) {
  var seen = {};
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var v = list[i];
    if (!v) continue;
    var k = String(v).toLowerCase();
    if (seen[k]) continue;
    seen[k] = true;
    out.push(v);
  }
  return out;
}

function plusTokens(text) {
  var out = [];
  var parts = String(text == null ? "" : text).split(/\s+/);
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.indexOf("++") === 0) {
      var t = plain(p.slice(2));
      if (t) out.push(t);
    }
  }
  return out;
}

function plusSegments(text) {
  var list = plusTokens(text);
  if (list.length) return list;
  var out = [];
  var re = /\+\+([^\s<]+)/g;
  var s = String(text == null ? "" : text);
  var m;
  while ((m = re.exec(s))) {
    var t = plain(m[1]);
    if (t) out.push(t);
  }
  return out;
}

function allTokens(text) {
  var parts = String(text == null ? "" : text).split(/\s+/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (!p) continue;
    out.push(plain(p.replace(/^(\+\+|--)/, "")));
  }
  return out.filter(Boolean);
}

function gapAnswers(text) {
  var s = String(text == null ? "" : text);
  var out = [];
  var i = 0;
  while (i < s.length) {
    var tagAt = s.indexOf("<gap>", i);
    var parenAt = s.indexOf("((", i);
    if (tagAt === -1 && parenAt === -1) break;
    var start, close;
    if (tagAt !== -1 && (parenAt === -1 || tagAt < parenAt)) {
      start = tagAt + 5;
      close = s.indexOf("</gap>", start);
      if (close === -1) break;
    } else {
      start = parenAt + 2;
      var j = start;
      while (j < s.length && !(s.charAt(j) === ")" && s.charAt(j + 1) === ")")) j++;
      if (j >= s.length) break;
      close = j;
    }
    var inner = s.slice(start, close);
    var plus = plusSegments(inner);
    if (plus.length) out.push(unique(plus).join(" / "));
    else {
      var clean = plain(inner.replace(/^--/g, ""));
      if (clean) out.push(clean);
    }
    i = close + 1;
  }
  return out;
}

function scriptValue(obj, name) {
  if (!obj) return null;
  try { return obj[name]; } catch (e) { return null; }
}

function allAtomTexts(collection) {
  if (!collection) return [];
  var out = [];
  if (Array.isArray(collection)) {
    for (var i = 0; i < collection.length; i++) {
      var a = collection[i];
      if (a && typeof a.b === "string") out.push(a.b);
    }
    return out;
  }
  if (typeof collection.b === "string") return [collection.b];
  var keys = Object.keys(collection);
  for (var k = 0; k < keys.length; k++) {
    var v = collection[keys[k]];
    if (v && typeof v.b === "string") out.push(v.b);
  }
  return out;
}

/* ---------- text matching ---------- */

function normLabel(text) {
  var s = plain(text).toLowerCase();
  try { s = s.normalize("NFKD"); } catch (e) {}
  return s
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\u4e00-\u9fff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  var la = a.length, lb = b.length;
  if (!la) return lb;
  if (!lb) return la;
  if (la > 60 || lb > 60) return Math.abs(la - lb);
  var prev = [];
  var cur = [];
  var i, j;
  for (j = 0; j <= lb; j++) prev[j] = j;
  for (i = 1; i <= la; i++) {
    cur[0] = i;
    for (j = 1; j <= lb; j++) {
      var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    var tmp = prev; prev = cur; cur = tmp;
  }
  return prev[lb];
}

function similarity(a, b) {
  a = normLabel(a);
  b = normLabel(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.indexOf(b) !== -1 || b.indexOf(a) !== -1) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length) * 0.9 + 0.1;
  }
  var at = a.split(" ");
  var bt = b.split(" ");
  var hits = 0;
  for (var i = 0; i < at.length; i++) {
    if (bt.indexOf(at[i]) !== -1) hits++;
  }
  var jaccard = hits / Math.max(1, at.length + bt.length - hits);
  var lev = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  return Math.max(jaccard, lev);
}

/* ---------- colour ---------- */

function hexRgb(hex) {
  var m = /^#?([a-f0-9]{6})$/i.exec(String(hex || ""));
  if (!m) return { r: 142, g: 240, b: 192 };
  var n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgba(hex, a) {
  var c = hexRgb(hex);
  return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
}

/* ---------- misc ---------- */

function safeJson(value) {
  var seen = [];
  function walk(v, depth) {
    if (depth > 5) return "[depth]";
    if (v == null) return v;
    var t = typeof v;
    if (t === "string" || t === "number" || t === "boolean") return v;
    if (t === "function") return "[function]";
    if (t !== "object") return String(v);
    if (v.nodeType) return "[node]";
    for (var s = 0; s < seen.length; s++) if (seen[s] === v) return "[circular]";
    seen.push(v);
    var out;
    if (Array.isArray(v)) {
      out = [];
      for (var i = 0; i < v.length && i < 60; i++) out.push(walk(v[i], depth + 1));
    } else {
      out = {};
      var keys = Object.keys(v);
      for (var k = 0; k < keys.length && k < 80; k++) {
        var key = keys[k];
        if (key === "div" || key === "page" || key === "levelPlayer" || key === "pixiApp") continue;
        try { out[key] = walk(v[key], depth + 1); } catch (e) { out[key] = "[throw]"; }
      }
    }
    seen.pop();
    return out;
  }
  try { return JSON.stringify(walk(value, 0), null, 2); } catch (e) { return "{}"; }
}

function copyText(text) {
  var called = false;
  function done(ok) {
    if (called) return;
    called = true;
    toast(ok ? "copied" : "copy failed");
  }
  function fallback() {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      done(ok);
    } catch (e) { done(false); }
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
  } else {
    fallback();
  }
}

function speak(text, options) {
  try {
    if (!window.speechSynthesis) { toast("speech unavailable"); return; }
    var text2 = String(text || "");
    if (!text2) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text2);
    u.lang = (document.documentElement.lang || navigator.language || "en").slice(0, 2);
    u.rate = (options && options.rate) || 0.95;
    u.pitch = (options && options.pitch) || 1.02;
    u.volume = options && typeof options.volume === "number" ? options.volume : 1;
    window.speechSynthesis.speak(u);
    if (!options || !options.silent) toast(options && options.whisper ? "whisper" : "speaking");
  } catch (e) { toast("speech failed"); }
}

function dlog(name, data) {
  var entry = { t: Date.now(), name: name, data: data == null ? "" : data };
  state.debugLog.unshift(entry);
  if (state.debugLog.length > 240) state.debugLog.length = 240;
  if (state.settings && state.settings.debug) {
    try { console.log("[amethyst]", name, data); } catch (e) {}
  }
}

function openExternal(url) {
  try { window.open(url, "_blank"); } catch (e) { location.href = url; }
}

/* ---------- feedback ---------- */

var toastTimer = null;
function toast(text) {
  if (!els.toast) return;
  els.toast.textContent = String(text == null ? "" : text);
  els.toast.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toastTimer = null;
    if (els.toast) els.toast.classList.remove("show");
  }, 1900);
}

var audioCtx = null;
function beep(freq, dur, type) {
  if (!state.settings.sounds) return;
  try {
    if (!audioCtx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq || 660;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    var now = audioCtx.currentTime;
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.09));
    osc.start(now);
    osc.stop(now + (dur || 0.1));
  } catch (e) {}
}

function confettiBurst(strength) {
  if (!state.settings.confetti || !els.confetti) return;
  var canvas = els.confetti;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;
  var dpr = window.devicePixelRatio || 1;
  var w = window.innerWidth;
  var h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  var accent = state.settings.accent || "#b18cff";
  var colors = [accent, "#ffd166", "#ff8fab", "#66d9ff", "#c084fc", "#5eead4"];
  var count = strength === "small" ? 34 : 96;
  var parts = [];
  for (var i = 0; i < count; i++) {
    parts.push({
      x: w * (0.16 + Math.random() * 0.68),
      y: h * 0.26 + Math.random() * 48,
      vx: (Math.random() - 0.5) * 7.5,
      vy: -3 - Math.random() * 5.5,
      g: 0.13 + Math.random() * 0.1,
      s: 3 + Math.random() * 5,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.28,
      c: colors[(Math.random() * colors.length) | 0],
      shard: state.settings.winShards && Math.random() > 0.55
    });
  }
  var start = Date.now();
  var last = start;
  function frame() {
    var now = Date.now();
    var dt = Math.min(2, (now - last) / 16.67);
    last = now;
    ctx.clearRect(0, 0, w, h);
    for (var j = 0; j < parts.length; j++) {
      var p = parts[j];
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.shard) {
        ctx.beginPath();
        ctx.moveTo(0, -p.s * 0.6);
        ctx.lineTo(p.s * 0.55, p.s * 0.5);
        ctx.lineTo(-p.s * 0.5, p.s * 0.35);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      }
      ctx.restore();
    }
    if (now - start < 1750) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, w, h);
  }
  requestAnimationFrame(frame);
}

// ---- 20-analysis.js ----
/* ---------- answer extraction ---------- */

function currentAtom(slide) {
  var single = scriptValue(slide, "atom");
  if (single) return single;
  var atoms = scriptValue(slide, "atoms");
  if (!atoms) return null;
  if (!Array.isArray(atoms)) return atoms;
  var idx = scriptValue(slide, "currentIndex");
  if (typeof idx === "number" && idx >= 0 && idx < atoms.length) return atoms[idx];
  return atoms[0];
}

function atomCollection(slide) {
  var single = scriptValue(slide, "atom");
  if (single) return single;
  return scriptValue(slide, "atoms") || null;
}

function labelOf(obj) {
  if (obj == null) return "";
  if (typeof obj === "string") return plain(obj);
  if (typeof obj === "number") return String(obj);
  return plain(
    obj.text || obj.b || obj.a || obj.label || obj.word ||
    obj.sound || obj.value || obj.title || ""
  );
}

function correctLabelsIn(root) {
  var out = [];
  var seen = {};
  function add(label) {
    label = plain(label);
    if (!label) return;
    var k = label.toLowerCase();
    if (seen[k]) return;
    seen[k] = true;
    out.push(label);
  }
  function walk(node, depth) {
    if (!node || depth > 6) return;
    if (typeof node === "string" || typeof node === "number") return;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length && i < 120; i++) walk(node[i], depth + 1);
      return;
    }
    if (typeof node !== "object" || node.nodeType) return;
    if (node.correct === true || node.isCorrect === true) add(labelOf(node));
    var keys = Object.keys(node);
    for (var k = 0; k < keys.length && k < 90; k++) {
      var key = keys[k];
      if (key === "div" || key === "page" || key === "levelPlayer" || key === "pixiApp") continue;
      try { walk(node[key], depth + 1); } catch (e) {}
    }
  }
  walk(root, 0);
  return out;
}

function fromString(value) {
  if (value == null) return "";
  if (Array.isArray(value)) {
    var picked = [];
    for (var ai = 0; ai < value.length; ai++) {
      var item = value[ai];
      if (item && item.correct === true) picked.push(labelOf(item));
      else if (typeof item === "string" && item.indexOf("++") === 0) picked.push(plain(item.slice(2)));
    }
    if (picked.length) return unique(picked).join("\n");
    return value.map(function (x) {
      return typeof x === "object" ? labelOf(x) : plain(x);
    }).filter(Boolean).join("\n");
  }
  var plus = plusTokens(value);
  if (plus.length) return unique(plus).join("\n");
  var all = allTokens(value);
  return all.length ? all.join(" / ") : "";
}

function joinNumbered(list) {
  return list.map(function (v, i) { return (i + 1) + ". " + v; }).join("\n");
}

function splitAlternatives(text) {
  var s = String(text || "").trim();
  if (!s) return [];
  if (s.indexOf(" / ") !== -1) {
    return s.split(/\s+\/\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  if (s.indexOf("|") !== -1) {
    return s.split(/\s*\|\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  return [s];
}

function numberingPlan(list) {
  var seen = {};
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var v = list[i];
    if (!v) continue;
    var k = String(v).toLowerCase();
    if (seen[k]) continue;
    seen[k] = true;
    out.push(v);
  }
  return out;
}

function wordBuilderPieces(raw) {
  var s = String(raw == null ? "" : raw);
  var chunks = s.split(/<\/?gap>/i).join(" ").split(/\s+/);
  var out = [];
  for (var c = 0; c < chunks.length; c++) {
    var part = chunks[c];
    if (!part || part.indexOf("<") !== -1) continue;
    if (part.indexOf("++") !== -1) {
      part = part.replace(/^\+\+/, "");
      var bits = part.split("++");
      for (var b = 0; b < bits.length; b++) {
        var clean = plain(bits[b]);
        if (clean) out.push(clean);
      }
    } else {
      var whole = plain(part);
      if (whole) out.push(whole);
    }
  }
  return out;
}

/* Builds a structured plan: answer for humans, steps for the autopilot. */
function analyzeSlide(slide) {
  var tr = scriptValue(slide, "trainerParams") || {};
  var level = scriptValue(slide, "levelParams") || {};
  var trainer = tr.trainer || "";
  var atom = currentAtom(slide);
  if (typeof atom === "string") atom = { b: atom };
  if (!atom) atom = {};
  var collection = atomCollection(slide);

  var answerLines = [];
  var note = "";
  var steps = [];
  var keys = [];
  var manual = false;
  var content = false;
  var tappable = false;
  var typed = "";

  function addTap(label) {
    label = plain(label);
    if (!label) return;
    steps.push({ kind: "tap", label: label });
    tappable = true;
  }
  function addTapOrType(label) {
    label = plain(label);
    if (!label) return;
    steps.push({ kind: "tapOrType", label: label });
    tappable = true;
  }
  function addIndex(index) {
    steps.push({ kind: "tapIndex", index: index });
    tappable = true;
  }
  function addType(text) {
    text = String(text || "").trim();
    if (!text) return;
    steps.push({ kind: "type", text: text });
    typed = text;
    for (var i = 0; i < text.length; i++) keys.push(text.charAt(i));
  }
  function addDrag(from, to) {
    if (!from || !to) return;
    steps.push({ kind: "drag", from: from, to: to });
  }
  function addContinue() {
    steps.push({ kind: "continue" });
  }

  function labelListFrom(value) {
    var out = [];
    if (!Array.isArray(value)) {
      var one = labelOf(value);
      if (one) out.push(one);
      return out;
    }
    for (var i = 0; i < value.length; i++) {
      var label = labelOf(value[i]);
      if (label) out.push(label);
    }
    return out;
  }

  switch (trainer) {
    case "buttons":
    case "buttonsAnimation":
    case "multipleChoice":
    case "multipleChoiceText": {
      var raw = atom.b != null ? atom.b : atom.a;
      var plus = plusSegments(raw);
      if (!plus.length) plus = correctLabelsIn(raw);
      if (!plus.length && Array.isArray(raw)) plus = labelListFrom(raw);
      for (var bi = 0; bi < plus.length; bi++) addTap(plus[bi]);
      answerLines = plus.length ? plus : [fromString(raw)];
      if (!plus.length) note = "no ++ marker found; showing every option";
      if (trainer === "multipleChoice" || trainer === "multipleChoiceText") note = note || "tap the correct choice";
      break;
    }

    case "gap":
    case "gapMulti":
    case "table":
    case "list":
    case "lsg": {
      var atomTexts = [];
      if (trainer === "gap") atomTexts = [atom.b];
      else if (trainer === "gapMulti") atomTexts = allAtomTexts(collection);
      else if (trainer === "table") {
        atomTexts = allAtomTexts(collection).filter(function (x) {
          return x.indexOf("((") !== -1 || x.indexOf("<gap") !== -1;
        });
      } else atomTexts = allAtomTexts(collection);
      for (var gi = 0; gi < atomTexts.length; gi++) {
        var gap = gapAnswers(atomTexts[gi]);
        for (var gj = 0; gj < gap.length; gj++) {
          var alts = splitAlternatives(gap[gj]);
          if (!alts.length) continue;
          answerLines.push(alts.join(" / "));
          addTapOrType(alts[0]);
        }
      }
      if (!answerLines.length) answerLines = [plain(atom.a || atom.b)];
      note = "tap the gap chips in order; typing falls back automatically";
      break;
    }

    case "wordBuilder": {
      var chunks = wordBuilderPieces(atom.b);
      if (!chunks.length) chunks = wordBuilderPieces(atom.a);
      if (!chunks.length && typeof atom.b === "string") chunks = [plain(atom.b)];
      var builtWord = "";
      for (var wi = 0; wi < chunks.length; wi++) {
        var word = chunks[wi];
        if (!word) continue;
        builtWord += word;
        var letters = word.replace(/\s+/g, "").split("");
        for (var li = 0; li < letters.length; li++) addTapOrType(letters[li]);
      }
      answerLines = [builtWord];
      note = "tap the letter chips in order";
      break;
    }

    case "wordSlice": {
      var slices = plusSegments(atom.b);
      if (!slices.length) slices = plusSegments(atom.a);
      slices = slices.map(function (s) { return plain(s); }).filter(Boolean);
      for (var wsi = 0; wsi < slices.length; wsi++) addTap(slices[wsi]);
      answerLines = [slices.join("") || plain(atom.b)];
      note = "tap the slices in order";
      break;
    }

    case "findSequence": {
      var seq = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : []);
      var seqLabels = [];
      for (var si = 0; si < seq.length; si++) {
        var seqLabel = labelOf(seq[si] && (seq[si].sound || seq[si].a || seq[si].text || seq[si]));
        if (seqLabel) seqLabels.push(seqLabel);
      }
      if (!seqLabels.length) seqLabels = labelListFrom(collection);
      for (var ssi = 0; ssi < seqLabels.length; ssi++) addTap(seqLabels[ssi]);
      answerLines = [seqLabels.length ? "Order: " + seqLabels.join(" -> ") : "see sequence"];
      note = "tap the objects in this order";
      break;
    }

    case "selectFrom100": {
      var nums = atom.b;
      var numList = Array.isArray(nums) ? nums.map(String) : splitAlternatives(plain(nums));
      for (var ni = 0; ni < numList.length; ni++) addTap(numList[ni]);
      answerLines = [numList.join(", ")];
      note = "tap all of these numbers";
      break;
    }

    case "findAny": {
      var hits = correctLabelsIn(atom);
      for (var fi = 0; fi < hits.length; fi++) addTap(hits[fi]);
      answerLines = [hits.length ? hits.join("\n") : "see the highlighted items"];
      note = "tap the matching items";
      manual = !hits.length;
      break;
    }

    case "imageButtons":
    case "imageGrid":
    case "picturePicker": {
      var images = atom.b;
      var picked = [];
      if (Array.isArray(images)) {
        for (var im = 0; im < images.length; im++) {
          if (images[im] && (images[im].correct === true || images[im].isCorrect === true)) {
            addIndex(im);
            picked.push("picture " + (im + 1) + " of " + images.length);
          }
        }
      }
      if (!picked.length) {
        var labels2 = correctLabelsIn(images);
        for (var ip = 0; ip < labels2.length; ip++) addTap(labels2[ip]);
        picked = labels2;
      }
      answerLines = [picked.join(", ") || "see the highlighted picture"];
      note = "tap the highlighted picture";
      manual = !picked.length;
      break;
    }

    case "soundButtons": {
      var sounds = atom.b;
      var soundHits = [];
      if (Array.isArray(sounds)) {
        for (var sb = 0; sb < sounds.length; sb++) {
          if (sounds[sb] && sounds[sb].correct === true) {
            soundHits.push(stripSsml(sounds[sb].sound || sounds[sb].text || ("option " + (sb + 1))));
          }
        }
      }
      if (!soundHits.length) soundHits = correctLabelsIn(sounds);
      for (var sh = 0; sh < soundHits.length; sh++) addTap(soundHits[sh]);
      answerLines = soundHits.length ? soundHits : ["see the highlighted option"];
      note = "tap the matching sound";
      manual = !soundHits.length;
      break;
    }

    case "spelling":
    case "type":
    case "typeText":
    case "writing":
    case "write":
    case "typing":
    case "typeIn":
    case "keyboard":
    case "essay":
    case "input": {
      var typedAnswer = atom.word || atom.b || atom.a || tr.word || tr.answer || "";
      if (Array.isArray(typedAnswer)) typedAnswer = typedAnswer.filter(function (x) { return x && x.correct; }).map(labelOf)[0] || labelOf(typedAnswer[0]);
      typedAnswer = plain(typedAnswer).replace(/^\+\+/, "");
      addType(typedAnswer);
      answerLines = [typedAnswer];
      note = "types into the field, then falls back to the on-screen keyboard";
      break;
    }

    case "mathFillStripe": {
      var count = Number(atom.blue || atom.a || atom.count || 0);
      if (!isFinite(count)) count = 0;
      steps.push({ kind: "dot", count: count });
      answerLines = [count + " dot" + (count === 1 ? "" : "s")];
      note = "fills the stripe";
      tappable = true;
      break;
    }

    case "dragMatch":
    case "listMatch":
    case "listMatchVertical":
    case "memory": {
      var pairs = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : []);
      var pairLines = [];
      for (var pi = 0; pi < pairs.length; pi++) {
        var pair = pairs[pi] || {};
        var left = labelOf(pair.a || pair.textA || pair);
        var rightSrc = pair.b || pair.textB;
        var right = rightSrc && rightSrc.lsg ? "" : labelOf(rightSrc);
        if (left || right) pairLines.push((left || "?") + " <-> " + (right || "picture"));
        if (left && right) addDrag(left, right);
      }
      answerLines = pairLines.length ? pairLines : ["drag the matching pairs"];
      note = "drags each pair; solution button is the fallback";
      manual = !pairLines.length;
      break;
    }

    case "dragGroup": {
      var cats = tr.cats || [];
      var items = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : (Array.isArray(atom.items) ? atom.items : []));
      var groups = {};
      for (var dgi = 0; dgi < items.length; dgi++) {
        var item = items[dgi] || {};
        var ci = item.cat;
        var catName = plain(cats[ci] != null ? cats[ci] : ("group " + (Number(ci) + 1)));
        if (!groups[catName]) groups[catName] = [];
        groups[catName].push(labelOf(item.b || item));
        if (catName) addDrag(labelOf(item.b || item), catName);
      }
      answerLines = Object.keys(groups).map(function (k) {
        return k + ": " + groups[k].join(", ");
      });
      note = "drags each item into its group";
      manual = !answerLines.length;
      break;
    }

    case "dragSort": {
      var sortOrder = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : []);
      var sortLabels = sortOrder.map(labelOf).filter(Boolean);
      answerLines = [sortLabels.length ? joinNumbered(sortLabels) : "drag into order"];
      note = "drag into this order";
      manual = true;
      break;
    }

    case "dragOrder": {
      var sol = atom.solutions;
      var elements = atom.elements || [];
      var solLines = [];
      if (Array.isArray(sol)) {
        for (var so = 0; so < sol.length; so++) {
          var order = sol[so];
          if (!Array.isArray(order)) continue;
          solLines.push(order.map(function (ix) { return labelOf(elements[ix]); }).join(" "));
        }
      }
      answerLines = solLines.length ? solLines : ["drag the tokens into order"];
      note = "drag the tokens into this order";
      manual = true;
      break;
    }

    case "dragSpell": {
      var letters2 = plusSegments(atom.b || atom.a);
      if (!letters2.length) letters2 = allTokens(atom.b || atom.a);
      for (var dsi = 0; dsi < letters2.length; dsi++) addTapOrType(letters2[dsi]);
      answerLines = [letters2.join("")];
      note = "spell it with the letter chips";
      break;
    }

    case "lineCombine":
    case "gravity": {
      var combos = plusSegments(atom.b);
      for (var co = 0; co < combos.length; co++) addTap(combos[co]);
      answerLines = [combos.join(" ") || fromString(atom.b)];
      note = "tap in order";
      break;
    }

    case "findOnImage":
    case "findZone":
    case "followPath":
    case "shapeMirror":
    case "squareMirror":
    case "switchPath":
    case "dragAndValidate": {
      var manualAnswer = correctLabelsIn(atom);
      var mlines = appropAnswer(atom, tr);
      answerLines = [mlines || "see the highlighted zone"];
      note = manualAnswer.length ? "use the solution button for this one" : "use the highlight / solution button";
      manual = true;
      break;
    }

    case "content":
    case "read":
    case "listen":
    case "video":
    case "watch":
    case "info": {
      content = true;
      addContinue();
      answerLines = ["No answer needed - read/listen"];
      note = "tap continue";
      break;
    }

    default: {
      var dflt = plusSegments(atom.b);
      if (!dflt.length) dflt = correctLabelsIn(atom);
      for (var di = 0; di < dflt.length; di++) addTap(dflt[di]);
      answerLines = [dflt.length ? dflt.join("\n") : fromString(atom.b) || plain(atom.a)];
      note = dflt.length ? "tap the highlighted options" : "manual task";
      manual = !dflt.length && !content;
      break;
    }
  }

  answerLines = answerLines.map(function (x) { return plain(x); }).filter(Boolean);
  var answer = answerLines.join("\n") || "?";
  var tapLabels = numberingPlan(steps.filter(function (s) {
    return s.kind === "tap" || s.kind === "tapOrType";
  }).map(function (s) { return s.label; }));

  var instruction = "";
  var instr = tr.instruction || level.instruction;
  if (instr) instruction = plain(instr.text || instr.title || instr);
  if (!instruction) instruction = plain(tr.question || tr.prompt || tr.task || "");

  return {
    trainer: trainer || "slide",
    instruction: instruction,
    answer: answer,
    note: note,
    steps: steps,
    keys: keys,
    tapLabels: tapLabels,
    typed: typed,
    tappable: tappable,
    manual: manual,
    content: content,
    levelTitle: plain(level.title || level.name || "") || ""
  };
}

function appropAnswer(atom, tr) {
  var direct = plain(atom.a || atom.answer || tr.answer || "");
  return direct;
}

function describeSlide(slide) { return analyzeSlide(slide); }

// ---- 30-pilot.js ----
/* ---------- player helpers ---------- */

function currentPlayer() {
  var app = window.app;
  var page = app && app.currentPage;
  var lp = page && page.levelPlayer;
  if (!lp) return null;
  return lp;
}

function currentPage() {
  return (window.app && window.app.currentPage) || null;
}

function slideKey(lp, slide) {
  return [
    scriptValue(lp, "lessonPageUid") || "",
    scriptValue(slide, "puid") || scriptValue(slide, "id") || scriptValue(slide, "pageType") || "",
    scriptValue(lp, "currentSlideIndex") || "",
    typeof scriptValue(slide, "currentIndex") === "number" ? scriptValue(slide, "currentIndex") : "",
    (scriptValue(slide, "trainerParams") || {}).trainer || "",
    scriptValue(slide, "slideIndex") || ""
  ].join("|");
}

function slideScope(slide) {
  var node = slide && (slide.div || slide.element || slide.node || slide.root);
  if (node && node.nodeType === 1) return node;
  return document.body;
}

function refElement(ref) {
  if (!ref) return null;
  if (ref.nodeType === 1) return ref;
  var keys = ["div", "el", "element", "node", "root", "container"];
  for (var i = 0; i < keys.length; i++) {
    var v = ref[keys[i]];
    if (v && v.nodeType === 1) return v;
  }
  return null;
}

function visible(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.disabled) return false;
  var style = window.getComputedStyle(el);
  if (!style) return false;
  if (style.display === "none" || style.visibility === "hidden") return false;
  var opacity = style.opacity;
  if (opacity !== "" && Number(opacity) < 0.08) return false;
  var layout = document.documentElement.getBoundingClientRect().width > 0;
  if (layout) {
    var rect = el.getBoundingClientRect();
    if (rect.width < 3 || rect.height < 3) return false;
  }
  return true;
}

/* ---------- option discovery ---------- */

var OPTION_SELECTOR = [
  "button", '[role="button"]', '[role="option"]',
  '[class*="answer"]', '[class*="option"]', '[class*="choice"]',
  '[class*="button"]', '[class*="tile"]', '[class*="card"]',
  '[class*="gap"]', '[class*="chip"]', '[class*="token"]',
  '[class*="item"]', '[class*="key"]', '[data-answer]'
].join(",");

function optionText(el) {
  return plain(el.innerText || el.textContent || el.getAttribute("aria-label") || "");
}

function optionElements(slide) {
  var scope = slideScope(slide);
  var found;
  try {
    found = Array.prototype.slice.call(scope.querySelectorAll(OPTION_SELECTOR));
  } catch (e) { found = []; }
  if (scope !== document.body) {
    try {
      found = found.concat(Array.prototype.slice.call(
        document.querySelectorAll("button, [role=button]")
      ).filter(function (el) {
        return !scope.contains(el) && visible(el) && el.getBoundingClientRect().top > 400;
      }));
    } catch (e2) {}
  }
  var seen = [];
  var list = [];
  for (var i = 0; i < found.length && list.length < 90; i++) {
    var el = found[i];
    if (!el || seen.indexOf(el) !== -1) continue;
    seen.push(el);
    if (host && host.contains && host.contains(el)) continue;
    if (!visible(el)) continue;
    var text = optionText(el).slice(0, 180);
    var hasImg = false;
    try {
      hasImg = !!el.querySelector("img, svg image") ||
        /url\(/.test(window.getComputedStyle(el).backgroundImage || "");
    } catch (e3) {}
    if (!text && !hasImg) continue;
    var rect = el.getBoundingClientRect();
    var key = normLabel(text) + "@" + Math.round(rect.left) + "," +
      Math.round(rect.top) + "," + Math.round(rect.width) + "," + Math.round(rect.height);
    if (list.some(function (o) { return o.key === key; })) continue;
    list.push({
      el: el, text: text, norm: normLabel(text),
      hasImg: hasImg, key: key, rect: rect
    });
  }
  return list;
}

function imageOptions(options) {
  return options.filter(function (o) { return o.hasImg; });
}

function dotElements(slide) {
  var scope = slideScope(slide);
  var found;
  try {
    found = Array.prototype.slice.call(scope.querySelectorAll(
      '[class*="dot"], [class*="stripe"], [class*="cell"], [class*="box"]'
    ));
  } catch (e) { found = []; }
  var out = [];
  var seen = [];
  for (var i = 0; i < found.length && out.length < 60; i++) {
    var el = found[i];
    if (!el || seen.indexOf(el) !== -1 || !visible(el)) continue;
    seen.push(el);
    var rect = el.getBoundingClientRect();
    if (rect.width > 120 || rect.height > 120) continue;
    if (el.querySelector("button, [role=button]") && optionText(el)) continue;
    out.push(el);
  }
  return out;
}

function pickOption(options, label, used) {
  var norm = normLabel(label);
  if (!norm) return null;
  var pool = options.filter(function (o) { return !used || used.indexOf(o.el) === -1; });
  if (!pool.length) pool = options;
  var exact = pool.filter(function (o) { return o.norm === norm; })[0];
  if (exact) return exact;
  var starts = pool.filter(function (o) {
    return o.norm.indexOf(norm) === 0 || norm.indexOf(o.norm) === 0;
  })[0];
  if (starts) return starts;
  var contains = pool.filter(function (o) {
    return o.norm && (o.norm.indexOf(norm) !== -1 || norm.indexOf(o.norm) !== -1);
  })[0];
  if (contains) return contains;
  var best = null;
  var bestScore = 0.58;
  for (var i = 0; i < pool.length; i++) {
    var score = similarity(pool[i].text, label);
    if (score > bestScore) { bestScore = score; best = pool[i]; }
  }
  return best;
}

/* ---------- actions ---------- */

function clickElement(el, options) {
  if (!el) return false;
  try {
    if (state.settings.autoScroll && typeof el.scrollIntoView === "function") {
      var rect = el.getBoundingClientRect();
      if (rect.top < 70 || rect.bottom > window.innerHeight - 70) {
        try { el.scrollIntoView({ block: "center", inline: "center" }); } catch (e) {}
      }
    }
  } catch (e) {}
  try {
    el.click();
    nativeHaptic("light");
    return true;
  } catch (e2) { return false; }
}

function setNativeValue(el, text) {
  try {
    if (!el) return false;
    el.focus();
    if (el.isContentEditable) {
      el.textContent = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    var proto = el.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, text);
    else el.value = text;
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  } catch (e) { return false; }
}

function findInput(slide) {
  var scope = slideScope(slide);
  var selectors = [
    "input[type=text]", "input[type=search]", "input:not([type])",
    "textarea", '[contenteditable="true"]'
  ];
  for (var s = 0; s < selectors.length; s++) {
    var list;
    try {
      list = Array.prototype.slice.call(scope.querySelectorAll(selectors[s]));
    } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (visible(el) && el.getAttribute("aria-hidden") !== "true") return el;
    }
  }
  return null;
}

function keyboardKeys(slide) {
  var options = optionElements(slide);
  var map = {};
  var order = [];
  for (var i = 0; i < options.length; i++) {
    var text = options[i].text;
    var key = text.length === 1 ? text.toLowerCase() : "";
    if (!key && /^space(bar)?$/i.test(text)) key = " ";
    if (!key) continue;
    if (!map[key]) { map[key] = options[i].el; order.push(key); }
  }
  map.__order = order;
  return map;
}

async function typeText(slide, text, options) {
  var input = findInput(slide);
  if (input && setNativeValue(input, text)) {
    dlog("type", "input");
    return true;
  }
  var keys = keyboardKeys(slide);
  var press = String(text);
  var pressed = 0;
  for (var i = 0; i < press.length; i++) {
    var ch = press.charAt(i).toLowerCase();
    var el = keys[ch] || (ch === " " ? keys[" "] : null);
    if (!el) continue;
    clickElement(el);
    pressed++;
    if (options && options.fast === false) await sleep(35);
    else await sleep(18);
  }
  if (pressed) {
    dlog("type", "keyboard " + pressed);
    return true;
  }
  return false;
}

async function dragBetween(fromEl, toEl) {
  if (!fromEl || !toEl) return false;
  try {
    var a = fromEl.getBoundingClientRect();
    var b = toEl.getBoundingClientRect();
    var ax = a.left + a.width / 2;
    var ay = a.top + a.height / 2;
    var bx = b.left + b.width / 2;
    var by = b.top + b.height / 2;
    function pointer(target, type, x, y, buttons) {
      var ev;
      try {
        ev = new PointerEvent(type, {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 1, pointerType: "touch", isPrimary: true,
          clientX: x, clientY: y, buttons: buttons
        });
      } catch (e) {
        ev = new MouseEvent(type.replace("pointer", "mouse"), {
          bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: buttons
        });
      }
      target.dispatchEvent(ev);
    }
    pointer(fromEl, "pointerdown", ax, ay, 1);
    try { fromEl.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: ax, clientY: ay, buttons: 1 })); } catch (e) {}
    await sleep(30);
    var steps = 6;
    for (var i = 1; i <= steps; i++) {
      var x = ax + (bx - ax) * (i / steps);
      var y = ay + (by - ay) * (i / steps);
      pointer(document, "pointermove", x, y, 1);
      try { document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: y, buttons: 1 })); } catch (e) {}
      await sleep(22);
    }
    pointer(toEl, "pointerup", bx, by, 0);
    try {
      toEl.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: bx, clientY: by }));
    } catch (e) {}
    try {
      if (window.DataTransfer) {
        var dt = new DataTransfer();
        fromEl.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
        toEl.dispatchEvent(new DragEvent("dragover", { bubbles: true, dataTransfer: dt }));
        toEl.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
      }
    } catch (e) {}
    return true;
  } catch (e) { return false; }
}

/* Returns true when the step was executed (or attempted successfully). */
async function runStep(step, ctx) {
  var slide = ctx && ctx.slide ? ctx.slide : state.slide;
  if (!slide || !step) return false;
  var options = optionElements(slide);
  var used = (ctx && ctx.used) || [];

  if (step.kind === "tap" || step.kind === "tapOrType") {
    var hit = pickOption(options, step.label, used);
    if (hit) {
      used.push(hit.el);
      clickElement(hit.el);
      state.stats.autoTaps++;
      ctx.taps = (ctx.taps || 0) + 1;
      return true;
    }
    if (step.kind === "tapOrType") {
      return await typeText(slide, step.label, { fast: false });
    }
    return false;
  }

  if (step.kind === "tapIndex") {
    var imgs = imageOptions(options);
    var target = imgs[step.index];
    if (!target) return false;
    used.push(target.el);
    clickElement(target.el);
    state.stats.autoTaps++;
    return true;
  }

  if (step.kind === "dot") {
    var dots = dotElements(slide);
    var n = Math.min(step.count || 0, 50);
    for (var d = 0; d < n; d++) {
      if (!dots[d]) break;
      clickElement(dots[d]);
      await sleep(28);
    }
    return n > 0;
  }

  if (step.kind === "type") {
    return await typeText(slide, step.text, { fast: false });
  }

  if (step.kind === "drag") {
    var from = pickOption(options, step.from, used);
    var to = pickOption(options, step.to, []);
    if (!from || !to || from.el === to.el) return false;
    await dragBetween(from.el, to.el);
    state.stats.autoTaps++;
    ctx.taps = (ctx.taps || 0) + 1;
    return true;
  }

  if (step.kind === "continue") {
    return clickContinue(slide);
  }

  return false;
}

function buttonTextCandidates(slide) {
  var roots = [];
  try { roots.push(slideScope(slide)); } catch (e) {}
  roots.push(document.body);
  var seen = [];
  var out = [];
  for (var r = 0; r < roots.length && out.length < 60; r++) {
    var scope = roots[r];
    if (!scope || seen.indexOf(scope) !== -1) continue;
    seen.push(scope);
    var list;
    try {
      list = Array.prototype.slice.call(scope.querySelectorAll(
        'button, [role="button"], [class*="button"], [class*="btn"]'
      ));
    } catch (e) { list = []; }
    for (var i = 0; i < list.length && out.length < 60; i++) {
      var el = list[i];
      if (!visible(el)) continue;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      var text = optionText(el);
      if (!text) text = el.getAttribute("aria-label") || el.getAttribute("title") || "";
      if (!text) continue;
      out.push({ el: el, text: text, norm: normLabel(text) });
    }
    if (out.length) break;
  }
  return out;
}

function handleFor(slide, names) {
  for (var i = 0; i < names.length; i++) {
    var ref = scriptValue(slide, names[i]);
    var el = refElement(ref);
    if (el && visible(el)) return el;
  }
  return null;
}

function clickTextButton(slide, patterns, extraSelectors) {
  var handle = null;
  if (patterns === "check") {
    handle = handleFor(slide, ["checkButton", "validateButton", "submitButton"]);
  } else if (patterns === "continue") {
    handle = handleFor(slide, ["continueButton", "nextButton"]);
  } else if (patterns === "solve") {
    handle = handleFor(slide, ["solveButton", "hintButton", "helpButton"]);
  }
  if (handle) {
    if (handle.disabled || handle.getAttribute("aria-disabled") === "true") return false;
    clickElement(handle);
    return true;
  }

  var candidates = buttonTextCandidates(slide);
  if (extraSelectors) {
    var scope = slideScope(slide);
    try {
      var extra = scope.querySelectorAll(extraSelectors);
      for (var ei = 0; ei < extra.length; ei++) {
        if (visible(extra[ei])) candidates.push({ el: extra[ei], text: optionText(extra[ei]) });
      }
    } catch (e) {}
  }
  var re = patterns === "check"
    ? /(^|\s)(check|validate|verify|submit|done|ok|okay|fertig|prüfen)(\s|$)/i
    : patterns === "continue"
      ? /(continue|weiter|siguiente|continuar|suivant|devam|next|finish)/i
      : patterns === "retry"
        ? /(try again|retry|again|nochmal|erneut|reintentar|réessayer|réessaie|tekrar)/i
        : /(solution|solve|show (the )?answer|reveal|answer|resolver|hint|help|tipp|hilfe)/i;
  for (var i = 0; i < candidates.length; i++) {
    if (re.test(candidates[i].text)) {
      clickElement(candidates[i].el);
      return true;
    }
  }
  return false;
}

function clickCheck(slide) {
  return clickTextButton(slide, "check", '[class*="check"], [class*="validate"], [class*="submit"]');
}
function clickContinue(slide) {
  return clickTextButton(slide, "continue", '[class*="continue"], [class*="next"]');
}
function clickSolve(slide, force) {
  if (!force && !state.settings.solutionButton) return false;
  return clickTextButton(slide, "solve",
    '[class*="solution"], [class*="solve"], [class*="hint"], [data-action*="solution"]');
}
function clickRetry(slide) {
  return clickTextButton(slide, "retry",
    '[class*="retry"], [class*="again"], [class*="repeat"]');
}

function clickNavNext() {
  var candidates = buttonTextCandidates(state.slide);
  var re = /(next level|next lesson|continue|next|home|back to|finish|done|weiter|siguiente|suivant)/i;
  for (var i = 0; i < candidates.length; i++) {
    if (candidates[i].el.closest && candidates[i].el.closest('[data-role]')) continue;
    if (re.test(candidates[i].text)) {
      clickElement(candidates[i].el);
      return true;
    }
  }
  return false;
}

/* ---------- autopilot ---------- */

function pilotArmed() {
  var s = state.settings;
  return !!(s.autoPilot || s.autoTap || s.autoAdvance || s.autoSolve);
}

function pilotDelay(base) {
  var s = state.settings;
  var speed = Math.max(60, Number(s.pilotSpeed) || 320);
  var jitter = s.pilotHuman ? (0.55 + Math.random() * 0.9) : 1;
  return Math.round((base == null ? speed : base) * jitter);
}

function pilotReset(slide, lp) {
  var p = state.pilot;
  p.key = slideKey(lp, slide);
  p.plan = analyzeSlide(slide);
  p.index = 0;
  p.tries = 0;
  p.advances = 0;
  p.checkDone = false;
  p.checked = false;
  p.checkedAt = 0;
  p.retriedThis = false;
  p.solutionTried = false;
  p.reSelect = 0;
  p.greenAtCheck = 0;
  p.redAtCheck = 0;
  p.phase = "run";
  p.used = [];
  p.nextAt = Date.now() + Math.max(120, Number(state.settings.tapDelay) || 0);
  p.greenSeen = progressGreen(lp);
  p.stuckAt = Date.now();
  p.nudges = 0;
  p.lastCheckedAt = 0;
  p.finalHoldKey = "";
  p.finishingToast = 0;
  state.info = p.plan;
  state.plan = p.plan;
  state.stats.pilotRuns++;
  state.stats.slides++;
  saveStats();
  if (p.plan.tappable || p.plan.typed) {
    pushHistory(p.plan);
    if (state.settings.toastSlide) toast("slide " + (scriptValue(lp, "currentSlideIndex") + 1) + " · " + p.plan.trainer);
  }
  if (state.settings.hapticAnswer) nativeHaptic("light");
  if (state.captured && state.settings.whisperOnCapture) {
    speak(p.plan.answer, { whisper: true, volume: 0.35, rate: 1.0, silent: true });
  }
  ghostPublish(p.plan, lp, false);
  refreshHighlight();
}

function progressGreen(lp) {
  try {
    var bar = scriptValue(lp, "progressBar");
    if (!bar || typeof bar.getStats !== "function") return 0;
    var stats = bar.getStats();
    return stats && typeof stats.totalGreen === "number" ? stats.totalGreen : 0;
  } catch (e) { return 0; }
}

function progressRed(lp) {
  try {
    var bar = scriptValue(lp, "progressBar");
    if (!bar || typeof bar.getStats !== "function") return 0;
    var stats = bar.getStats();
    return stats && typeof stats.totalRed === "number" ? stats.totalRed : 0;
  } catch (e) { return 0; }
}

/* how many taps the plan expects before check */
function expectedTapCount(plan) {
  var n = 0;
  var steps = plan && plan.steps ? plan.steps : [];
  for (var i = 0; i < steps.length; i++) {
    var k = steps[i].kind;
    if (k === "tap" || k === "tapOrType" || k === "tapIndex") n++;
    else if (k === "dot") n += Math.min(steps[i].count || 0, 50);
  }
  return n;
}

/* visible selection indicators inside the slide, nav buttons excluded */
function selectedCount(slide) {
  var scope;
  try { scope = slideScope(slide); } catch (e) { return -1; }
  var sel = '[class*="selected"], [class*="chosen"], [aria-pressed="true"], [aria-checked="true"], [class*="checked"]';
  var nodes;
  try { nodes = Array.prototype.slice.call(scope.querySelectorAll(sel)); } catch (e) { return -1; }
  var n = 0;
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (!visible(el)) continue;
    var txt = normLabel(optionText(el));
    if (/(check|continue|next|weiter|solution|solve|retry)/.test(txt)) continue;
    n++;
  }
  return n;
}

/* typed steps: the visible input must hold the expected text */
function typedStateOk(plan, slide) {
  var steps = plan && plan.steps ? plan.steps : [];
  for (var i = 0; i < steps.length; i++) {
    if (steps[i].kind !== "type") continue;
    var input = findInput(slide);
    if (!input) return false;
    var want = normLabel(steps[i].text);
    var got = normLabel(input.value != null ? input.value : input.textContent);
    if (want && got && got !== want && got.length < want.length) return false;
  }
  return true;
}

/* true when the slide looks ready to check (or nothing readable to verify) */
function planApplied(plan, slide) {
  if (!plan || !plan.steps || !plan.steps.length) return true;
  var expected = expectedTapCount(plan);
  if (expected > 0) {
    var seen = selectedCount(slide);
    if (seen >= 0 && seen < expected) return false;
  }
  return typedStateOk(plan, slide);
}

/* ---------- completion delay ---------- */

/* True only when the level player exposes a slide list and we are on its
   last slide. Unknown slide counts never hold, so nothing can stall. */
function onFinalSlide(lp, slide) {
  try {
    var slides = scriptValue(lp, "slides");
    if (!Array.isArray(slides) || slides.length < 2) return false;
    var idx = Number(scriptValue(lp, "currentSlideIndex"));
    if (!isFinite(idx)) return false;
    return idx >= slides.length - 1;
  } catch (e) {
    return false;
  }
}

/* Hold the last check/continue once for completionDelay so the finish is not
   instant. Returns true while the hold is armed or counting down. */
function pilotFinalHold(lp, slide, now) {
  if (!onFinalSlide(lp, slide)) return false;
  var p = state.pilot;
  if (p.finalHoldKey === p.key) return false;
  p.finalHoldKey = p.key;
  p.phase = "finishing";
  p.nextAt = now + completionDelayMs();
  if (state.settings.completionCountdown) {
    toast("final slide · finishing in " + clampCompletionDelay(state.settings.completionDelay) + "s");
  }
  return true;
}

async function pilotAct(lp, slide) {
  var s = state.settings;
  var p = state.pilot;
  var plan = p.plan || analyzeSlide(slide);
  var doSteps = !!(s.autoPilot || s.autoSolve || s.autoTap || s.starSafe);
  var doAdvance = !!(s.autoPilot || s.autoSolve || s.autoAdvance);
  var speed = Math.max(60, Number(s.pilotSpeed) || 320);
  var now = Date.now();

  var green = progressGreen(lp);
  if (green > p.greenSeen) {
    p.greenSeen = green;
    p.stuckAt = now;
    p.nudges = 0;
  }

  if (plan.content) {
    if (doAdvance && pilotFinalHold(lp, slide, now)) return;
    if (doAdvance) {
      var moved = clickContinue(slide) || clickCheck(slide);
      p.checked = false;
      p.phase = "advance";
      p.nextAt = now + (moved ? 380 : 620);
    }
    return;
  }

  if (doSteps && p.index < plan.steps.length) {
    var step = plan.steps[p.index];
    p.phase = "step";
    var ok = await runStep(step, { slide: slide, used: p.used, taps: p.taps });
    if (ok) {
      p.index++;
      p.tries = 0;
      p.lastAction = now;
      p.phase = "step";
    } else {
      p.tries++;
      if (p.tries > Math.max(1, Number(s.pilotMaxTries) || 3)) {
        p.index++;
        p.tries = 0;
      }
    }
    p.nextAt = Date.now() + pilotDelay(speed);
    if (p.index >= plan.steps.length) {
      p.checkDone = false;
      p.phase = "check";
      p.nextAt = Date.now() + Math.max(180, pilotDelay(320));
    }
    return;
  }

  if (!doAdvance) {
    p.phase = "hold";
    p.nextAt = now + 700;
    return;
  }

  p.phase = "advance";
  var starSafe = !!s.starSafe;

  /* nothing readable left and no green: re-run the plan before any cheat */
  var stuckFor = now - (p.stuckAt || now);
  if (!p.checked && starSafe && plan.steps.length && !planApplied(plan, slide) &&
      (p.reSelect || 0) < 2 && stuckFor > Math.max(1200, speed * 3)) {
    p.reSelect = (p.reSelect || 0) + 1;
    p.index = 0;
    p.tries = 0;
    p.used = [];
    p.stuckAt = now;
    p.phase = "reselect";
    p.nextAt = now + Math.max(160, pilotDelay(280));
    return;
  }

  if (!p.checked) {
    if (pilotFinalHold(lp, slide, now)) return;
    var checked = clickCheck(slide);
    if (!checked) {
      /* no check control: content slide or already graded, move on */
      var contNow = clickContinue(slide);
      p.checkDone = true;
      p.phase = "advance";
      p.nextAt = now + (contNow ? 380 : 620);
      return;
    }
    p.checked = true;
    p.checkedAt = now;
    p.redAtCheck = progressRed(lp);
    p.greenAtCheck = progressGreen(lp);
    p.phase = "check";
    p.nextAt = now + Math.max(260, pilotDelay(420));
    return;
  }

  /* checked: read the result before touching continue */
  var redNow = progressRed(lp);
  var greenNow = progressGreen(lp);
  var wentGreen = greenNow > p.greenAtCheck;
  var wentRed = redNow > p.redAtCheck;

  if (wentRed && !p.retriedThis && (starSafe || s.pilotFallback)) {
    p.retriedThis = true;
    if (clickRetry(slide)) {
      dlog("pilot", "retry after red");
      p.checked = false;
      p.checkDone = false;
      p.index = 0;
      p.tries = 0;
      p.used = [];
      p.phase = "retry";
      p.nextAt = now + Math.max(280, pilotDelay(520));
      return;
    }
  }

  if (!wentGreen && !wentRed && now - (p.checkedAt || now) < Math.max(1500, speed * 4)) {
    p.phase = "waiting";
    p.nextAt = now + Math.max(180, pilotDelay(300));
    return;
  }

  if (!wentGreen && starSafe && !p.solutionTried && plan.steps.length && p.reSelect < 2) {
    p.solutionTried = true;
    p.checked = false;
    p.index = 0;
    p.tries = 0;
    p.used = [];
    p.phase = "resolve";
    p.nextAt = now + Math.max(200, pilotDelay(380));
    return;
  }

  var cont = clickContinue(slide);
  p.checked = false;
  p.checkDone = true;
  p.retriedThis = false;
  p.solutionTried = false;
  p.reSelect = 0;
  p.phase = "continue";
  p.advances++;
  p.nextAt = now + (cont ? Math.max(300, pilotDelay(s.slowRealistic ? 700 : 520))
    : Math.max(320, pilotDelay(480)));

  if (!cont && p.advances >= 2 && !starSafe) {
    p.advances = 0;
    if (clickSolve(slide)) {
      dlog("pilot", "solution fallback");
      p.checked = false;
      p.stuckAt = now;
    } else if (s.pilotForceSkip && typeof lp.playNextSlide === "function") {
      try { lp.playNextSlide(); dlog("pilot", "force skip"); } catch (e) {}
    }
  }
}

async function pilotTick() {
  var p = state.pilot;
  if (p.busy) return;
  if (!pilotArmed()) {
    p.active = false;
    p.phase = "idle";
    return;
  }
  var lp = currentPlayer();
  if (!lp) {
    p.active = false;
    p.phase = "no player";
    return;
  }
  var finished = !!scriptValue(lp, "isFinished");
  if (finished) {
    p.active = true;
    if (p.phase !== "done") {
      p.phase = "done";
      p.finishedAt = Date.now();
      state.stats.wins++;
      state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
      saveStats();
      if (state.settings.confetti) confettiBurst("full");
      nativeHaptic("success");
      beep(880, 0.14);
      toast("lesson finished");
      if (state.settings.whisperOnCapture && state.captured) {
        speak("lesson done", { whisper: true, silent: true, volume: 0.3 });
      }
    }
    if (!p.finishedAt) p.finishedAt = Date.now();
    if ((state.settings.pilotMarathon || state.settings.autoNextLesson) &&
        Date.now() - p.finishedAt >= completionDelayMs() &&
        Date.now() - (p.lastNudge || 0) > 1400) {
      p.lastNudge = Date.now();
      clickNavNext();
    }
    return;
  }
  p.finishedAt = 0;
  var slide = scriptValue(lp, "currentSlide");
  if (!slide) {
    p.active = false;
    p.phase = "no slide";
    return;
  }
  p.active = true;
  var key = slideKey(lp, slide);
  if (key !== p.key) {
    pilotReset(slide, lp);
    paintHero(lp, slide);
    return;
  }
  if (Date.now() < p.nextAt) return;
  p.busy = true;
  try {
    await pilotAct(lp, slide);
  } catch (e) {
    dlog("pilot error", String(e));
    p.phase = "error";
    p.nextAt = Date.now() + 900;
  } finally {
    p.busy = false;
  }
}

async function solveSlideAsync(lp, slide) {
  var plan = analyzeSlide(slide);
  state.info = plan;
  state.plan = plan;
  paintHero(lp, slide);
  refreshHighlight();

  var starSafe = !!state.settings.starSafe;
  var ctx = { slide: slide, used: [], taps: 0 };
  var ran = 0;
  var content = !!plan.content;

  async function runPlan() {
    ctx = { slide: slide, used: [], taps: 0 };
    ran = 0;
    for (var i = 0; i < plan.steps.length && i < 32; i++) {
      var ok = await runStep(plan.steps[i], ctx);
      if (ok) ran++;
      await sleep(pilotDelay(120));
    }
    await sleep(140);
  }

  var green0 = progressGreen(lp);
  var red0 = progressRed(lp);
  var wentGreen = false;
  var wentRed = false;

  if (!content) {
    await runPlan();
    var checked = clickCheck(slide);
    await sleep(checked ? 520 : 240);
    wentGreen = progressGreen(lp) > green0;
    wentRed = progressRed(lp) > red0;

    /* wrong: retry the same slide instead of letting it count as a fail */
    if (wentRed && (starSafe || state.settings.pilotFallback)) {
      if (clickRetry(slide)) {
        await sleep(520);
        red0 = progressRed(lp);
        green0 = progressGreen(lp);
        await runPlan();
        var rechecked = clickCheck(slide);
        await sleep(rechecked ? 520 : 240);
        wentGreen = progressGreen(lp) > green0;
        wentRed = progressRed(lp) > red0;
      }
    }
  } else {
    clickContinue(slide);
    await sleep(220);
    wentGreen = true;
  }

  var solved = false;
  if (content) {
    solved = true;
  } else {
    var cont = clickContinue(slide);
    if (cont && !wentRed) {
      solved = true;
    } else if (wentRed && starSafe) {
      solved = false;
    } else if (!starSafe && (state.settings.solverWatchdog || plan.manual || !ran)) {
      if (clickSolve(slide, true)) {
        await sleep(520);
        clickCheck(slide);
        await sleep(320);
        solved = !!clickContinue(slide);
      }
    }
  }

  if (solved) {
    beep(720, 0.08);
    toast(wentGreen ? "solved · green" : "solved this one");
  } else if (wentRed && starSafe) {
    toast("wrong · retry the slide for stars");
  } else if (ran) {
    toast("answer set · press check");
  } else if (starSafe) {
    toast("nothing readable · no stars lost, slide held");
  } else {
    toast("no steps found · solution pressed");
  }
  nativeHaptic("light");
  return solved;
}

function solveNow() {
  var lp = currentPlayer();
  if (!lp) { toast("open a lesson first"); return; }
  var slide = scriptValue(lp, "currentSlide");
  if (!slide) { toast("no slide"); return; }
  if (state.solveBusy) { toast("already solving this one"); return; }
  state.solveBusy = true;
  (async function () {
    try {
      await solveSlideAsync(lp, slide);
      paintProgress(lp);
      positionMarks();
    } catch (e) {
      dlog("solve error", String(e));
      toast("solve hit a snag");
    } finally {
      state.solveBusy = false;
    }
  })();
}

async function typeAnswerNow() {
  var lp = currentPlayer();
  var slide = lp && scriptValue(lp, "currentSlide");
  if (!slide) { toast("no slide"); return; }
  var plan = analyzeSlide(slide);
  var step = plan.steps.filter(function (s) { return s.kind === "type"; })[0];
  var text = step ? step.text : plan.typed;
  if (!text) { toast("nothing to type"); return; }
  var ok = await typeText(slide, text, { fast: false });
  toast(ok ? "typed" : "type failed");
}

/* ---------- instant 3-star win ----------
   ANTON computes the finish score from progressBar stats:
     score = round(totalGreen * 3 / (totalGreen + totalRed + totalGrey), 1)
   and the finish page reads the logged finishLevel event. Filling the bar
   with green progress and calling the player's own finish() logs score 3,
   which is what the star animation, the crown, totalStars and totalCrowns
   all read. No slide loop, no skipping. */

function lessonBarInfo(lp) {
  var bar = scriptValue(lp, "progressBar");
  var stats = null;
  if (bar && typeof bar.getStats === "function") {
    try { stats = bar.getStats(); } catch (e) {}
  }
  var total = stats
    ? Math.max(Number(stats.totalProgressElements) || 0, Number(stats.startProgressElements) || 0)
    : 0;
  if (!total) {
    var slides = scriptValue(lp, "slides");
    if (Array.isArray(slides)) {
      for (var i = 0; i < slides.length && i < 200; i++) {
        var n = Number(scriptValue(slides[i], "totalProgressElements"));
        if (isFinite(n) && n > 0) total += n;
      }
    }
  }
  if (!total) total = 1;
  return { bar: bar, stats: stats, total: total };
}

function fillBarAllGreen(lp) {
  var info = lessonBarInfo(lp);
  var stats = info.stats;
  if (stats) {
    stats.totalProgressElements = info.total;
    stats.startProgressElements = info.total;
    stats.totalGreen = info.total;
    stats.totalRed = 0;
    stats.totalGrey = 0;
    var colors = [];
    for (var i = 0; i < info.total && i < 2000; i++) colors.push("green");
    stats.progressColors = colors;
  }
  return info;
}

/* Build a finishLevel event matching the shape the app logs, so the star and
   crown counters (last event per puid with score 3) pick it up. */
function finishEventTemplate(lp, info, last) {
  var level = scriptValue(lp, "level") || {};
  var block = scriptValue(level, "parentBlock") || {};
  return {
    event: "finishLevel",
    puid: scriptValue(level, "puid") || scriptValue(lp, "lessonPageUid") || "",
    level: (last && last.level) || scriptValue(level, "path") || "",
    levelTitle: (last && last.levelTitle) || scriptValue(level, "title") || "",
    blockPuid: (last && last.blockPuid) || scriptValue(block, "puid"),
    blockTitle: (last && last.blockTitle) || scriptValue(block, "title"),
    corrects: info.total,
    mistakes: 0,
    resolved: 0,
    total: info.total,
    progressColors: info.total + "g",
    duration: (last && last.duration) || 1,
    atoms: scriptValue(lp, "totalAtoms"),
    score: 3,
    round: scriptValue(lp, "round"),
    type: (last && last.type) || scriptValue(level, "type") || "normal"
  };
}

function completeLessonLog(lp, info) {
  var lg = scriptValue(lp, "log") || window.log;
  if (!lg || typeof lg.log !== "function") return "error";
  var level = scriptValue(lp, "level") || {};
  var puid = String(scriptValue(level, "puid") || "");
  var list = [];
  try { if (typeof lg.list === "function") list = lg.list("finishLevel") || []; } catch (e) {}
  var last = null;
  for (var i = list.length - 1; i >= 0; i--) {
    if (String(list[i] && list[i].puid) === puid) { last = list[i]; break; }
  }
  if (last && +last.score === 3) return "exists";
  try {
    lg.log(finishEventTemplate(lp, info, last));
    return "logged";
  } catch (e2) { dlog("finish log error", String(e2)); return "error"; }
}

function finishPageEvent() {
  var page = currentPage();
  if (!page) return null;
  var ev = scriptValue(page, "finishLevelEvent");
  if (!ev || typeof ev !== "object") return null;
  return ev;
}

/* Finish page has no levelPlayer, but it holds the logged finishLevel event.
   Rewrite it to score 3 so the star/crown counters pick it up on reload. */
function repairFinishEvent(ev) {
  var page = currentPage();
  var params = (page && scriptValue(page, "params")) || {};
  var puid = String(params.puid || scriptValue(ev, "puid") || "");
  var lg = window.log;
  var list = [];
  try { if (lg && typeof lg.list === "function") list = lg.list("finishLevel") || []; } catch (e) {}
  var last = null;
  for (var i = list.length - 1; i >= 0; i--) {
    if (String(list[i] && list[i].puid) === puid) { last = list[i]; break; }
  }
  if (last && +last.score === 3) { toast("already 3 stars + crown"); return; }

  var fresh = {};
  for (var k in ev) {
    if (Object.prototype.hasOwnProperty.call(ev, k)) fresh[k] = ev[k];
  }
  fresh.puid = puid || fresh.puid;
  fresh.corrects = Number(fresh.total) || Number(fresh.corrects) || 0;
  fresh.mistakes = 0;
  fresh.resolved = 0;
  fresh.score = 3;
  fresh.isSkipped = false;

  var wrote = false;
  if (lg && typeof lg.log === "function") {
    try { lg.log(fresh); wrote = true; } catch (e2) { dlog("repair log error", String(e2)); }
  }
  try { ev.score = 3; ev.isSkipped = false; ev.mistakes = 0; } catch (e3) {}
  if (!wrote) { toast("could not reach the level log"); return; }
  toast("3 stars + crown written · reloading");
  state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
  saveStats();
  confettiBurst("full");
  nativeHaptic("success");
  setTimeout(function () {
    try { window.location.reload(); } catch (e4) {}
  }, 900);
}

function winLessonNow(force) {
  var immediate = force === true;
  var lp = currentPlayer();
  if (!lp) {
    var ev = finishPageEvent();
    if (ev) { repairFinishEvent(ev); return; }
    toast("open a lesson first");
    return;
  }
  if (!scriptValue(lp, "isFinished")) {
    /* Second press inside the hold skips the wait; a fresh press arms it. */
    if (state.winPending) {
      clearTimeout(state.winPending.timer);
      state.winPending = null;
      immediate = true;
    } else if (!immediate) {
      var wait = completionDelayMs();
      toast("finishing in " + Math.round(wait / 1000) + "s · tap again to skip");
      state.winPending = {
        at: Date.now() + wait,
        timer: setTimeout(function () {
          state.winPending = null;
          winLessonNow(true);
        }, wait)
      };
      return;
    }
  } else if (state.winPending) {
    clearTimeout(state.winPending.timer);
    state.winPending = null;
  }
  var info = fillBarAllGreen(lp);

  /* already finished (old finish page still open): supersede its event */
  if (scriptValue(lp, "isFinished")) {
    var healed = completeLessonLog(lp, info);
    if (healed === "exists") { toast("already 3 stars + crown"); return; }
    toast(healed === "logged" ? "3 stars + crown saved · reloading" : "could not write stars");
    if (healed === "logged") {
      state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
      saveStats();
      confettiBurst("full");
      nativeHaptic("success");
      setTimeout(function () {
        try { window.location.reload(); } catch (e) {}
      }, 900);
    }
    return;
  }

  /* stop the pilot from touching this slide while the finish page loads */
  var p = state.pilot;
  p.active = false;
  p.phase = "done";
  p.nextAt = Date.now() + 60000;
  /* hold marathon off the finish page long enough for the stars to land */
  p.lastNudge = Date.now() + 120000;

  state.stats.wins = (state.stats.wins || 0) + 1;
  state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
  saveStats();

  var finished = false;
  /* a previous skip popup may have pinned a fake score; clear it so the
     finish event scores from the green bar we just filled */
  try { lp.skipFakeResult = null; } catch (e0) {}
  if (typeof lp.finish === "function") {
    try { lp.finish(); finished = true; }
    catch (e) { dlog("finish error", String(e)); }
  }
  if (!finished) {
    /* no finish handle: log the event ourselves and open the finish page */
    completeLessonLog(lp, info);
    try { lp.isFinished = true; } catch (e2) {}
    if (typeof lp.onFinish === "function") {
      setTimeout(function () { try { lp.onFinish(); } catch (e3) {} }, 400);
    }
  }
  toast("3 stars + crown · " + info.total + "/" + info.total + " green");
  confettiBurst("full");
  nativeHaptic("success");
  beep(880, 0.14);
}

function forceCheckNow() {
  var lp = currentPlayer();
  var slide = lp && scriptValue(lp, "currentSlide");
  if (!slide) { toast("no slide"); return; }
  var ok = clickCheck(slide);
  toast(ok ? "check pressed" : "no check button");
}

function skipSlideNow() {
  var lp = currentPlayer();
  if (!lp) { toast("no lesson"); return; }
  if (typeof lp.playNextSlide === "function") {
    try { lp.playNextSlide(); toast("next slide"); return; } catch (e) {}
  }
  var slide = scriptValue(lp, "currentSlide");
  if (slide && clickContinue(slide)) toast("continue pressed");
  else toast("no next control");
}

/* ---------- slow complete ---------- */

function paintSlow() {
  if (state.lessonRefs) paintLessonLive();
}

function startSlow() {
  var lp = currentPlayer();
  if (!lp) { toast("open a lesson first"); return; }
  if (state.slow.running) { stopSlow(); return; }

  /* 3-star mode: drive the real solver at a slow pace instead of skipping
     slides, so every answer is correct and the lesson actually wins */
  if (state.settings.starSafe) {
    var s = state.settings;
    state.slow = {
      running: true, timer: null, lp: lp, mode: "star",
      index: 0, n: Number(scriptValue(lp, "currentSlideIndex")) || 0,
      need: 0, dwell: 0,
      saved: { autoPilot: s.autoPilot, pilotSpeed: s.pilotSpeed }
    };
    s.autoPilot = true;
    s.pilotSpeed = Math.max(600, Math.min(4000, (Number(s.slowSeconds) || 3) * 900));
    onSettingChange("autoPilot");
    saveSettings();
    state.slow.timer = setInterval(paintSlow, 1000);
    toast("3-star run · answers solved, no skips");
    paintSlow();
    return;
  }

  var slides = scriptValue(lp, "slides");
  var total = Array.isArray(slides) ? slides.length : 12;
  var index = Number(scriptValue(lp, "currentSlideIndex")) || 0;
  state.slow = {
    running: true,
    timer: null,
    lp: lp,
    mode: "direct",
    index: 0,
    n: index,
    need: Math.max(1, total - index),
    dwell: 0
  };
  toast("skip run · slides advance without stars");
  state.slow.timer = setInterval(slowStep, 1000);
  paintSlow();
}

function endSlow(message) {
  var slow = state.slow;
  if (slow.timer) clearInterval(slow.timer);
  slow.running = false;
  slow.timer = null;
  if (slow.saved) {
    state.settings.autoPilot = slow.saved.autoPilot;
    state.settings.pilotSpeed = slow.saved.pilotSpeed;
    slow.saved = null;
    onSettingChange("autoPilot");
    saveSettings();
    syncControls();
  }
  if (message) toast(message);
  paintSlow();
}

function stopSlow() {
  endSlow("slow complete stopped");
}

function slowStep() {
  var slow = state.slow;
  if (!slow.running) return;
  var lp = slow.lp || currentPlayer();
  if (!lp) { endSlow(null); return; }
  if (scriptValue(lp, "isFinished")) {
    if (!slow.finishedAt) {
      slow.finishedAt = Date.now();
      if (state.settings.completionCountdown) {
        toast("lesson done · finishing in " + clampCompletionDelay(state.settings.completionDelay) + "s");
      }
    }
    if (Date.now() - slow.finishedAt < completionDelayMs()) { paintSlow(); return; }
    state.stats.wins++;
    state.stats.slowWins++;
    saveStats();
    endSlow("lesson finished");
    return;
  }
  slow.finishedAt = 0;
  slow.dwell++;
  var seconds = Math.max(1, Number(state.settings.slowSeconds) || 1);
  if (slow.dwell < seconds) { paintSlow(); return; }
  slow.dwell = 0;
  slow.n++;
  var bar = scriptValue(lp, "progressBar");
  try {
    if (bar && typeof bar.showGreen === "function") bar.showGreen();
  } catch (e) {}
  try {
    if (typeof lp.playNextSlide === "function") lp.playNextSlide();
    else {
      var slide = scriptValue(lp, "currentSlide");
      if (slide) clickContinue(slide);
    }
  } catch (e2) {}
  if (slow.n >= slow.need) {
    state.stats.wins++;
    state.stats.slowWins++;
    saveStats();
    endSlow(null);
  }
  paintSlow();
}

/* ---------- highlight overlay ---------- */

function clearMarks() {
  for (var i = 0; i < state.marks.length; i++) {
    if (state.marks[i].node && state.marks[i].node.parentNode) {
      state.marks[i].node.parentNode.removeChild(state.marks[i].node);
    }
  }
  state.marks = [];
  for (var d = 0; d < state.decor.length; d++) {
    var dec = state.decor[d];
    try {
      dec.el.style.opacity = dec.opacity;
      dec.el.style.filter = dec.filter;
      dec.el.style.boxShadow = dec.shadow;
    } catch (e) {}
  }
  state.decor = [];
}

function addMark(el, number, kind) {
  if (!els.hl || !el) return;
  var rect = el.getBoundingClientRect();
  var layout = document.documentElement.getBoundingClientRect().width > 0;
  if (layout && (rect.width < 2 || rect.height < 2)) return;
  var node = document.createElement("div");
  node.className = "hl-box" + (kind === "key" ? " key" : "") +
    (state.settings.hlPulse ? " pulse" : "");
  var num = number ? '<span class="hl-num">' + number + "</span>" : "";
  node.innerHTML = num + '<span class="hl-ring"></span>';
  node.style.left = rect.left + "px";
  node.style.top = rect.top + "px";
  node.style.width = rect.width + "px";
  node.style.height = rect.height + "px";
  els.hl.appendChild(node);
  state.marks.push({ el: el, node: node });
}

function markKeyboard() {
  var plan = state.plan;
  if (!plan || !plan.keys || !plan.keys.length) return;
  var input = findInput(state.slide);
  if (input) addMark(input, 0, "key");
  var options = optionElements(state.slide);
  var pressed = {};
  var order = {};
  var counter = 0;
  for (var k = 0; k < plan.keys.length && counter < 26; k++) {
    var ch = String(plan.keys[k]).toLowerCase();
    if (ch === " " || pressed[ch]) continue;
    var hit = null;
    for (var o = 0; o < options.length; o++) {
      var t = options[o].text;
      if (t.length === 1 && t.toLowerCase() === ch) { hit = options[o]; break; }
    }
    if (!hit) continue;
    pressed[ch] = true;
    counter++;
    order[ch] = counter;
    addMark(hit.el, order[ch], "key");
  }
}

function markForStep(step, slide, ctx) {
  var plan = state.plan || state.info || {};
  var options = ctx.options;
  var settings = state.settings;
  var n = ctx.number;

  if (step.kind === "tap" || step.kind === "tapOrType") {
    var hit = pickOption(options, step.label, ctx.used);
    if (!hit) return;
    ctx.used.push(hit.el);
    ctx.correct.push(hit.el);
    ctx.number++;
    addMark(hit.el, settings.hlNumbers ? ctx.number : 0, "answer");
    return;
  }

  if (step.kind === "tapIndex") {
    var pool = imageOptions(options);
    if (!pool.length) pool = options;
    var pick = pool[step.index];
    if (!pick) return;
    ctx.used.push(pick.el);
    ctx.correct.push(pick.el);
    ctx.number++;
    addMark(pick.el, settings.hlNumbers ? ctx.number : 0, "answer");
    return;
  }

  if (step.kind === "type") {
    var input = findInput(slide);
    if (input && !ctx.inputMarked) {
      ctx.inputMarked = true;
      ctx.number++;
      addMark(input, settings.hlNumbers ? ctx.number : 0, "answer");
    }
    return;
  }

  if (step.kind === "dot") {
    var dots = dotElements(slide);
    var count = Math.min(step.count || 0, 50);
    for (var d = 0; d < count; d++) {
      if (!dots[d] || ctx.used.indexOf(dots[d]) !== -1) continue;
      ctx.used.push(dots[d]);
      ctx.correct.push(dots[d]);
      ctx.number++;
      addMark(dots[d], settings.hlNumbers ? ctx.number : 0, "answer");
    }
    return;
  }

  if (step.kind === "drag") {
    var from = pickOption(options, step.from, ctx.used);
    var to = pickOption(options, step.to, []);
    ctx.number++;
    if (from) {
      ctx.used.push(from.el);
      ctx.correct.push(from.el);
      addMark(from.el, settings.hlNumbers ? ctx.number : 0, "answer");
    }
    if (to && (!from || to.el !== from.el) && ctx.used.indexOf(to.el) === -1) {
      ctx.correct.push(to.el);
      addMark(to.el, 0, "answer");
    }
    return;
  }

  if (step.kind === "continue") {
    var btn = (buttonTextCandidates(slide) || []).filter(function (c) {
      return /(continue|next|weiter|weiter|siguiente|suivant|finish|done)/i.test(c.text);
    })[0];
    if (btn) {
      ctx.correct.push(btn.el);
      addMark(btn.el, 0, "key");
    }
  }
}

function markAnswerFallback(slide, plan, ctx) {
  if (ctx.number > 0 || !plan || !plan.answer) return;
  var words = String(plan.answer)
    .split(/[\n,;]+|\s{2,}/)
    .map(function (w) { return normLabel(w); })
    .filter(function (w) { return w.length > 0 && w.length < 60; });
  var matched = 0;
  for (var i = 0; i < ctx.options.length && matched < 12; i++) {
    var opt = ctx.options[i];
    if (!opt.norm || ctx.used.indexOf(opt.el) !== -1) continue;
    for (var w = 0; w < words.length; w++) {
      if (opt.norm === words[w] || (words[w].length > 2 && opt.norm.indexOf(words[w]) !== -1) ||
          (opt.norm.length > 1 && words[w].indexOf(opt.norm) !== -1)) {
        ctx.used.push(opt.el);
        ctx.correct.push(opt.el);
        ctx.number++;
        matched++;
        addMark(opt.el, state.settings.hlNumbers ? ctx.number : 0, "answer");
        break;
      }
    }
  }
  if (!matched) {
    var input = findInput(slide);
    if (input && plan.typed) {
      ctx.number++;
      addMark(input, 0, "answer");
    }
  }
}

function highlightSig(slide, plan) {
  var key = state.lp ? slideKey(state.lp, slide) : "";
  var opts = "";
  try {
    opts = optionElements(slide).map(function (o) { return o.key; }).join(";").slice(0, 300);
  } catch (e) {}
  var kinds = plan && plan.steps ? plan.steps.map(function (s) { return s.kind + ":" + (s.label || s.text || s.count || s.index || ""); }).join(",") : "";
  return [key, plan && plan.trainer, plan && plan.answer, kinds, opts,
    state.settings.highlightCorrect ? 1 : 0, state.settings.hlKeyboard ? 1 : 0,
    state.settings.hideWrong ? 1 : 0, state.settings.hlNumbers ? 1 : 0].join("|");
}

function refreshHighlight() {
  clearMarks();
  var plan = state.plan || state.info;
  var slide = state.slide;
  if (!slide || !plan) return;
  if (!state.settings.highlightCorrect && !state.settings.hlKeyboard) return;
  state.hlSig = highlightSig(slide, plan);

  var options = optionElements(slide);
  var ctx = {
    options: options, used: [], correct: [], number: 0, inputMarked: false
  };

  if (state.settings.highlightCorrect) {
    for (var i = 0; i < plan.steps.length && i < 40; i++) {
      markForStep(plan.steps[i], slide, ctx);
    }
    markAnswerFallback(slide, plan, ctx);
  }

  if (state.settings.hlKeyboard) markKeyboard();

  if (state.settings.hideWrong && ctx.correct.length) {
    for (var o = 0; o < options.length; o++) {
      var opt = options[o];
      if (ctx.correct.indexOf(opt.el) !== -1) continue;
      state.decor.push({
        el: opt.el,
        opacity: opt.el.style.opacity,
        filter: opt.el.style.filter,
        shadow: opt.el.style.boxShadow
      });
      opt.el.style.opacity = "0.28";
      opt.el.style.filter = "saturate(.3)";
    }
  }
}

function maybeRefreshHighlight() {
  var slide = state.slide;
  var plan = state.plan || state.info;
  if (!slide || !plan || !root || !root.classList.contains("open")) return;
  if (!state.settings.highlightCorrect && !state.settings.hlKeyboard) return;
  var sig = highlightSig(slide, plan);
  if (sig !== state.hlSig) refreshHighlight();
}

function positionMarks() {
  if (!state.marks.length) return;
  for (var i = 0; i < state.marks.length; i++) {
    var m = state.marks[i];
    if (!m.el || !m.el.isConnected) { refreshHighlight(); return; }
    var rect = m.el.getBoundingClientRect();
    m.node.style.left = rect.left + "px";
    m.node.style.top = rect.top + "px";
    m.node.style.width = rect.width + "px";
    m.node.style.height = rect.height + "px";
  }
}

// ---- 40-live.js ----
/* ---------- live state ---------- */

function readPrompt() {
  var slide = state.slide;
  if (!slide) return "";
  var plan = state.info || analyzeSlide(slide);
  if (plan && plan.instruction) return plan.instruction;
  var node = slideScope(slide);
  var candidates = node.querySelectorAll(
    '[class*="title"], [class*="question"], [class*="prompt"], [class*="instruction"], h1, h2'
  );
  for (var i = 0; i < candidates.length && i < 12; i++) {
    var text = plain(candidates[i].textContent);
    if (text && text.length > 3 && text.length < 240) return text;
  }
  return plan && plan.trainer !== "slide" ? plan.trainer : "";
}

function dotCounts() {
  var out = { green: 0, red: 0, total: 0 };
  var scope = state.slide ? slideScope(state.slide) : document.body;
  var nodes;
  try {
    nodes = scope.querySelectorAll(
      '[class*="dot"], [class*="indicator"], [class*="step"], [class*="stripe"]'
    );
  } catch (e) { nodes = []; }
  for (var i = 0; i < nodes.length && i < 200; i++) {
    var cls = String(nodes[i].className || "");
    if (!/dot|indicator|step|stripe/i.test(cls)) continue;
    if (/container|wrapper|row|list/i.test(cls)) continue;
    var style = window.getComputedStyle(nodes[i]);
    var bg = (style.backgroundColor || "") + " " + (style.borderColor || "");
    var isGreen = /green|success|correct/i.test(cls) ||
      /91,\s*2\d\d|16\d,\s*2\d\d|4,\s*18\d|34,\s*197|52,\s*211|0,\s*2\d\d/.test(bg);
    var isRed = /red|error|wrong/i.test(cls) ||
      /2\d\d,\s*(5\d|6\d|7\d),\s*(5\d|6\d|7\d)/.test(bg);
    if (isGreen) out.green++;
    if (isRed) out.red++;
    if (isGreen || isRed) out.total++;
  }
  return out;
}

function progressStats(lp) {
  try {
    var bar = scriptValue(lp, "progressBar");
    if (!bar || typeof bar.getStats !== "function") return null;
    var stats = bar.getStats();
    if (!stats || typeof stats !== "object") return null;
    var total = stats.totalProgressElements || stats.total || 0;
    var green = stats.totalGreen || 0;
    var red = stats.totalRed || 0;
    var percent = total ? Math.round(green / total * 100) : 0;
    return { green: green, red: red, total: total, percent: percent };
  } catch (e) { return null; }
}

function lessonMeta(lp, slide) {
  var level = scriptValue(slide, "levelParams") || {};
  var index = Number(scriptValue(lp, "currentSlideIndex")) || 0;
  var slides = scriptValue(lp, "slides");
  var total = Array.isArray(slides) ? slides.length : 0;
  return {
    title: plain(level.title || level.name || "") || (state.info && state.info.levelTitle) || "",
    index: index + 1,
    total: total,
    part: scriptValue(lp, "currentLessonPart") || scriptValue(lp, "lessonPart") || ""
  };
}

function paintHero(lp, slide) {
  var refs = state.lessonRefs;
  if (!refs || !refs.hero) return;
  var plan = state.info;
  var meta = lessonMeta(lp, slide);
  var trainer = plan ? plan.trainer : "-";
  var title = meta.title || "Lesson";
  refs.hero.innerHTML = "";
  var top = h("div", "hero-top");
  var pill = h("span", "pill");
  pill.innerHTML = '<span class="pulse-dot"></span>' + esc(trainer);
  top.appendChild(pill);
  if (meta.total) {
    var pageno = h("span", "hero-page", "slide " + meta.index + " / " + meta.total);
    top.appendChild(pageno);
  }
  refs.hero.appendChild(top);
  var h1 = h("div", "hero-title", title);
  refs.hero.appendChild(h1);
  if (plan && plan.instruction) {
    refs.hero.appendChild(h("div", "hero-sub", plan.instruction));
  } else {
    var prompt = readPrompt();
    if (prompt) refs.hero.appendChild(h("div", "hero-sub", prompt));
  }
  var answer = h("div", "hero-answer");
  var answerLabel = h("span", "hero-answer-label", "ANSWER");
  var answerText = h("div", "hero-answer-text");
  answerText.textContent = plan ? plan.answer : "Open a lesson to see the answer.";
  if (state.settings.privacyBlur) answerText.classList.add("blurred");
  answerText.setAttribute("spellcheck", "false");
  on(answerText, "click", function () {
    if (!state.settings.privacyBlur) return;
    state.answerRevealUntil = Date.now() + 6000;
    answerText.classList.remove("blurred");
    setTimeout(function () {
      if (state.settings.privacyBlur && Date.now() >= state.answerRevealUntil && answerText.isConnected) {
        answerText.classList.add("blurred");
      }
    }, 6100);
  });
  var copy = h("button", "icon-btn hero-copy");
  copy.innerHTML = icon("copy");
  copy.title = "copy answer";
  on(copy, "click", function () {
    var text = state.info ? state.info.answer : "";
    if (text) copyText(text);
  });
  var speakBtn = h("button", "icon-btn hero-speak");
  speakBtn.innerHTML = icon("speak");
  speakBtn.title = "speak answer";
  on(speakBtn, "click", function () {
    var text = state.info ? state.info.answer : "";
    if (text) speak(text);
  });
  if (!(state.settings.showInstr && plan && plan.instruction)) {
    var sub = refs.hero.querySelector(".hero-sub");
    if (sub) sub.remove();
  }
  answer.appendChild(answerLabel);
  answer.appendChild(answerText);
  answer.appendChild(copy);
  answer.appendChild(speakBtn);
  refs.hero.appendChild(answer);
  if (state.settings.showNote && plan && plan.note) {
    refs.hero.appendChild(h("div", "hero-note", plan.note));
  }
  refs.hero.classList.toggle("large", !!state.settings.largeAnswer);
  refs.hero.classList.toggle("mono", !!state.settings.answerMono);
  refs.hero.classList.toggle("glow", !!state.settings.answerGlow);
  if (refs.answer) {
    refs.answer.textContent = plan ? plan.answer : "open a lesson to see the answer";
  }
  if (refs.lessonTitle) {
    refs.lessonTitle.textContent = meta.title || "Lesson";
  }
  if (refs.lessonSub) {
    refs.lessonSub.textContent = meta.total
      ? "Slide " + meta.index + " of " + meta.total + " · " + (plan ? plan.trainer : "")
      : "Waiting for the level player";
  }
}

function paintMainAnswer() {
  var node = byRole("answer-text");
  if (!node) return;
  var plan = state.info;
  node.textContent = plan ? plan.answer : "open a lesson to see the answer";
  node.classList.toggle("large", !!state.settings.largeAnswer);
  node.classList.toggle("mono", !!state.settings.answerMono);
}

function paintSlideMeta(lp, slide) {
  var plan = state.info;
  var refs = state.lessonRefs;
  if (!plan) {
    if (refs && refs.meta) refs.meta.textContent = "no lesson open";
    return;
  }
  var meta = lessonMeta(lp, slide);
  if (refs && refs.meta) {
    refs.meta.textContent = (plan.trainer || "slide") + (meta.total ? " · " + meta.index + "/" + meta.total : "");
  }
  if (refs && refs.stepPlan) {
    var list = plan.steps || [];
    var lines = [];
    for (var i = 0; i < list.length && i < 8; i++) {
      var s = list[i];
      if (s.kind === "tap" || s.kind === "tapOrType") lines.push((i + 1) + ". tap " + s.label);
      else if (s.kind === "type") lines.push((i + 1) + ". type " + s.text);
      else if (s.kind === "drag") lines.push((i + 1) + ". drag " + s.from + " → " + s.to);
      else if (s.kind === "continue") lines.push((i + 1) + ". continue");
      else if (s.kind === "tapIndex") lines.push((i + 1) + ". picture " + (s.index + 1));
      else if (s.kind === "dot") lines.push((i + 1) + ". fill " + s.count + " dots");
    }
    refs.stepPlan.textContent = lines.length ? lines.join("\n") : "manual — use highlight or solution";
  }
}

function paintProgress(lp) {
  var refs = state.lessonRefs;
  var stats = progressStats(lp);
  var dots = dotCounts();
  var green = stats ? stats.green : dots.green;
  var red = stats ? stats.red : dots.red;
  var total = stats ? stats.total : dots.total;
  var percent = total ? Math.round(green / total * 100) : 0;
  var text = green + " green / " + red + " red / " + (total || "?") + " total";
  if (state.lastProgress !== text) state.lastProgress = text;
  if (refs && refs.progressText) refs.progressText.textContent = text;
  if (refs && refs.progressFill) refs.progressFill.style.width = percent + "%";
  if (refs && refs.progressPercent) refs.progressPercent.textContent = percent + "%";
  var footChip = byRole("progress-chip");
  if (footChip) footChip.textContent = percent + "%";
  if (state.settings.progressGlow && lp) {
    var bar = scriptValue(lp, "progressBar");
    var el = refElement(bar);
    if (el && !el.classList.contains("amethyst-glow")) el.classList.add("amethyst-glow");
  }
}

function paintStats(lp) {
  if (!state.stats) return;
  var refs = state.lessonRefs;
  var line = state.stats.slides + " slides · " + state.stats.autoTaps + " taps · " +
    state.stats.wins + " wins · " + state.stats.gameScores + " scores";
  if (refs && refs.statLine) refs.statLine.textContent = line;
  if (byRole("stat-line")) byRole("stat-line").textContent = line;
  var pilot = byRole("pilot-state");
  if (pilot) {
    var p = state.pilot;
    var label = "hold";
    if (pilotArmed()) {
      if (p.busy) label = "acting";
      else if (p.phase === "step") label = "step " + Math.min(p.index + 1, (p.plan && p.plan.steps.length) || 1) +
        "/" + ((p.plan && p.plan.steps.length) || 1);
      else if (p.phase === "advance") label = "advance";
      else if (p.phase === "done") label = "lesson done";
      else label = "watching";
    }
    pilot.textContent = label;
  }
  if (els.pilotChip) {
    els.pilotChip.innerHTML = "<b>" + esc(pilotArmed() ? "auto" : "hold") + "</b>";
    els.pilotChip.classList.toggle("warn", !pilotArmed());
  }
  paintStatusChip();
}

function paintStatusChip() {
  if (!root) return;
  var node;
  var list = root.querySelectorAll('[data-role="status-text"]');
  if (!list.length) return;
  node = list[0];
  var text;
  if (pilotArmed()) text = state.pilot.phase === "done" ? "finish" : "auto";
  else if (state.slide) text = "live";
  else text = "waiting";
  node.textContent = text;
  var chip = node.parentNode;
  if (chip && chip.classList) {
    chip.classList.toggle("warn", text === "waiting");
  }
}

function syncShellModes() {
  if (!root) return;
  var s = state.settings;
  root.classList.toggle("is-compact", !!s.compact);

  root.classList.toggle("no-anim", !s.animations);
  root.classList.toggle("no-blur", !s.blur);
  root.classList.toggle("solid", (Number(s.opacity) || 100) >= 100);
  root.classList.toggle("no-shadow", !s.shadow);
  root.classList.toggle("rainbow", !!s.rainbow);
  root.classList.toggle("scanlines", !!s.scanlines);
  root.classList.toggle("rail-labels", !!s.railLabels);
  root.classList.toggle("rail-labels-off", !s.railLabels);
  root.classList.toggle("density-compact", s.density === "compact");
  if (els.foot) els.foot.style.display = s.showFooter ? "" : "none";
  if (els.clockChip) els.clockChip.style.display = s.showClock ? "" : "none";
  var railVer = els.rail ? els.rail.querySelector(".rail-foot") : null;
  if (railVer) railVer.style.display = s.showVersion ? "" : "none";
  var panelW = Math.max(340, Math.min(1100, Number(s.width) || 560));
  var panelH = Math.max(380, Math.min(1200, Number(s.panelH) || 720));
  if (s.compact) panelH = Math.round(panelH * 0.72);
  root.style.setProperty("--accent", s.accent);
  root.style.setProperty("--accent-soft", rgba(s.accent, 0.2));
  root.style.setProperty("--accent-line", rgba(s.accent, 0.5));
  root.style.setProperty("--radius", (Number(s.radius) || 14) + "px");
  root.style.setProperty("--fs", (Number(s.fontSize) || 14) + "px");
  root.style.setProperty("--panel-w", panelW + "px");
  root.style.setProperty("--panel-h", panelH + "px");
  if (els.shell && window.innerWidth <= 760 && s.sizeCustom) {
    els.shell.style.width = Math.min(panelW, window.innerWidth - 16) + "px";
    els.shell.style.height = Math.min(panelH, window.innerHeight - 16) + "px";
  }
  root.style.setProperty("--panel-a", String((Number(s.opacity) || 100) / 100));
  var theme = THEMES[s.theme] || THEMES.void;
  for (var k in theme) root.style.setProperty("--" + k.replace(/[A-Z]/g, function (m) { return "-" + m.toLowerCase(); }), theme[k]);
  var alpha = Math.max(0.65, Math.min(1, (Number(s.opacity) || 100) / 100));
  root.style.setProperty("--bg-a", rgba(theme.bg, alpha));
  root.style.setProperty("--bg2-a", rgba(theme.bg2, alpha));
  applyDim();
  document.documentElement.classList.toggle("amethyst-page-accent", !!s.accentPage);
}

function applyDim() {
  if (!els.dim) return;
  var amount = Number(state.settings.dim) || 0;
  els.dim.style.opacity = String(amount / 100);
  els.dim.style.display = amount > 0 && !state.hidden ? "block" : "none";
}
function syncBubble() {
  if (!els.orb) return;
  var s = state.settings;
  els.orb.classList.toggle("hidden-bubble", !!s.streamMinimal);
  els.orb.style.setProperty("--bubble-a", String((Number(s.bubbleOpacity) || 45) / 100));
  els.orb.style.setProperty("--bubble-size", (Number(s.bubbleSize) || 34) + "px");
  els.orb.classList.toggle("bubble-label", s.bubbleStyle === "label");
  els.orb.title = state.captured ? "" : "amethyst";
  if (s.bubbleStyle === "label") {
    var txt = els.orb.querySelector(".bubble-text");
    if (txt) txt.textContent = s.bubbleLabel || "§";
  }
}

function updateLive(lp, slide) {
  state.lp = lp;
  state.slide = slide;
  var plan = state.info || analyzeSlide(slide);
  state.info = plan;
  state.plan = plan;

  var meta = lessonMeta(lp, slide);
  if (state.settings.showLevelTitle) {
    if (byRole("hero-title") && byRole("hero-title").textContent !== (meta.title || "Lesson")) {
      paintHero(lp, slide);
    }
  }
  paintSlideMeta(lp, slide);
  paintProgress(lp);
  paintStats(lp);
  maybeRefreshHighlight();
  updateBeacons();
  positionMarks();
}

function onSlide(lp, slide, key) {
  state.lp = lp;
  state.slide = slide;
  state.key = key;
  var plan = analyzeSlide(slide);
  state.info = plan;
  state.plan = plan;
  pushHistory(plan);
  paintHero(lp, slide);
  paintMainAnswer();
  paintSlideMeta(lp, slide);
  refreshHighlight();
  updateBeacons();
  ghostPublish(plan, lp, false);
  if (state.settings.hapticAnswer) nativeHaptic("light");
  if (state.settings.toastSlide) toast("slide · " + plan.trainer);
  if (state.captured && state.settings.whisperOnCapture) {
    speak(plan.answer, { whisper: true, silent: true, volume: 0.4 });
  }
}

/* ---------- beacons ---------- */

function clearBeacons() {
  if (!els.beacon) return;
  while (els.beacon.firstChild) els.beacon.removeChild(els.beacon.firstChild);
}

function makeBeacon(rect, label) {
  if (!els.beacon) return;
  var node = h("div", "beacon");
  node.innerHTML = '<span class="beacon-dot"></span>' +
    (label ? '<span class="beacon-label">' + esc(label) + "</span>" : "");
  node.style.left = rect.left + "px";
  node.style.top = (rect.top - 10) + "px";
  els.beacon.appendChild(node);
}

function updateBeacons() {
  if (state.settings.answerBeacon) {
    clearBeacons();
    var plan = state.plan;
    var slide = state.slide;
    if (!plan || !slide) return;
    var used = [];
    var count = 0;
    var options = optionElements(slide);
    for (var i = 0; i < plan.steps.length && count < 3; i++) {
      var step = plan.steps[i];
      if (step.kind === "tap" || step.kind === "tapOrType") {
        var hit = pickOption(options, step.label, used);
        if (hit) { makeBeacon(hit.rect, step.label); used.push(hit.el); count++; }
      }
    }
  } else if (els.beacon && els.beacon.firstChild) {
    clearBeacons();
  }
}

/* ---------- tick ---------- */

function tick() {
  var lp = currentPlayer();
  state.lp = lp;
  if (lp) {
    var slide = scriptValue(lp, "currentSlide");
    if (slide) {
      state.slide = slide;
      var key = slideKey(lp, slide);
      if (key !== state.key) {
        onSlide(lp, slide, key);
      } else {
        updateLive(lp, slide);
      }
    }
  } else if (state.key) {
    state.key = "";
    state.slide = null;
    state.info = null;
    state.plan = null;
    clearMarks();
    updateBeacons();
    paintMainAnswer();
    paintHero(null, null);
  }
  if (state.decorClock && Date.now() - state.decorClock > 9000) {
    state.decorClock = 0;
  }
  maybeAutoBeep();
  pilotTick();
  publishFrame();
  if (state.settings.showClock) paintClock();
}

var lastBeepKey = "";
function maybeAutoBeep() {
  if (!state.captured && !state.settings.sounds) return;
  if (!state.settings.sounds) return;
  var lp = state.lp;
  if (!lp) return;
  var slide = state.slide;
  if (!slide) return;
  var key = state.key;
  if (key === lastBeepKey) return;
  lastBeepKey = key;
  beep(680, 0.05, "sine");
}

function paintClock() {
  var node = byRole("clock");
  if (!node) return;
  var d = new Date();
  node.textContent = String(d.getHours()).padStart(2, "0") + ":" +
    String(d.getMinutes()).padStart(2, "0");
}

// ---- 50-games.js ----
/* ---------- games ---------- */

function detectGame() {
  var app = window.app;
  var page = app && app.currentPage;
  if (!page) {
    if (state.game) state.game = null;
    return null;
  }
  var px = scriptValue(page, "pixiApp");
  var gd = scriptValue(page, "gameDescription") ||
    (page.params && page.params.gameDescription) ||
    scriptValue(px, "gameDescription") || null;
  if (!px && !gd) {
    var nodes = document.querySelectorAll('[class*="game-"], [data-game]');
    if (nodes.length) {
      var name = nodes[0].getAttribute("data-game") || nodes[0].className;
      gd = { id: String(name).replace(/.*game-?/i, "").slice(0, 40), title: "game" };
    }
  }
  if (!px && !gd) {
    if (state.game) state.game = null;
    return null;
  }
  gd = gd || {};
  var pixi = px && (px.sceneManager || px.highscore || px.ticker) ? px : null;
  var id = gd.id || "";
  var game = {
    pixi: pixi,
    title: gd.title || id || "game",
    id: id,
    type: gd.highscoreType || "points",
    ascending: !!gd.highscoreAscending,
    tries: gd.numberOfTries || (pixi && pixi.numberOfTries) || 3,
    difficulty: (gd.difficulty && gd.difficulty.value) || (pixi && pixi.difficulty) || null,
    disabled: !!gd.highscoreDisabled,
    lastValue: null,
    lastAdditional: null
  };
  var first = !state.game || state.game.id !== game.id || state.game.pixi !== game.pixi;
  if (first) {
    if (state.game) {
      game.lastValue = state.game.lastValue;
      game.lastAdditional = state.game.lastAdditional;
    }
    state.game = game;
    dlog("game", game.title);
  } else {
    var cur = state.game;
    cur.pixi = game.pixi;
    cur.title = game.title;
    cur.type = game.type;
    cur.ascending = game.ascending;
    cur.tries = game.tries;
    cur.difficulty = game.difficulty;
    cur.disabled = game.disabled;
  }
  patchGlobalLog();
  patchZero(state.game);
  if (state.game.pixi) applyGameSettings(state.game);
  state.game.lastSeen = Date.now();
  return state.game;
}

function modifyScore(value, game) {
  var s = Number(value);
  if (!isFinite(s)) return value;
  var cfg = state.settings;
  if (cfg.zeroScores) return 0;
  if (cfg.useExactScore && String(cfg.exactScore).trim() !== "") {
    var exact = Number(cfg.exactScore);
    if (isFinite(exact)) return exact;
  }
  var mult = Number(cfg.scoreMultiplier) || 1;
  var out;
  if (game.type === "percentage") out = Math.min(100, s * mult);
  else if (game.type === "time" || game.ascending) out = s / mult;
  else out = s * mult;
  var floor = Number(cfg.scoreFloor);
  if (isFinite(floor) && floor > 0) out = Math.max(out, floor);
  if (game.type === "percentage") out = Math.min(100, out);
  if (game.type === "time" || game.type === "float") return Math.round(out * 100) / 100;
  return Math.round(out);
}

function patchGlobalLog() {
  var lg = window.log;
  if (!lg || typeof lg.log !== "function" || lg.__amethystPatched) return;
  var original = lg.log;
  lg.log = function (event) {
    try {
      if (event && typeof event === "object" && !state.bypassScore &&
          typeof event.score === "number" &&
          /^finishGame/.test(String(event.event || ""))) {
        var game = state.game || {};
        var before = event.score;
        var after = modifyScore(event.score, {
          type: game.type || "points",
          ascending: !!game.ascending
        });
        event.score = after;
        if (game) game.lastValue = after;
        if (state.stats) {
          state.stats.gameScores++;
          saveStats();
        }
        pushGameLog({
          t: Date.now(), game: game.title || "game",
          value: after, source: before === after ? "submit" : "submit x"
        });
        dlog("score", before + " -> " + after);
      }
    } catch (e) { dlog("score error", String(e)); }
    return original.call(lg, event);
  };
  lg.__amethystPatched = true;
}

function patchZero(game) {
  var lg = window.log;
  if (lg && typeof lg.findLast === "function" && !lg.__amethystZeroFind) {
    var origFind = lg.findLast;
    lg.findLast = function () {
      var ev = origFind.apply(this, arguments);
      if (!state.settings.zeroScores || !ev || typeof ev !== "object" ||
          !/^finishGame/.test(String(ev.event || ""))) {
        return ev;
      }
      var copy = {};
      for (var k in ev) {
        if (Object.prototype.hasOwnProperty.call(ev, k)) copy[k] = ev[k];
      }
      copy.score = 0;
      return copy;
    };
    lg.__amethystZeroFind = true;
  }
  patchZeroXHR();
  if (!game) return;
  var bars = [];
  if (game.pixi && game.pixi.topBar) bars.push(game.pixi.topBar);
  var page = window.app && window.app.currentPage;
  if (page && page.topbar) bars.push(page.topbar);
  if (page && page.topBar) bars.push(page.topBar);
  for (var i = 0; i < bars.length; i++) patchZeroBar(bars[i]);
}

function patchZeroBar(tb) {
  if (!tb || typeof tb.setScore !== "function" || tb.__amethystZeroSet) return;
  var orig = tb.setScore;
  tb.setScore = function (score) {
    return orig.call(this, state.settings.zeroScores ? "0" : score);
  };
  tb.__amethystZeroSet = true;
  if (state.settings.zeroScores) {
    try { orig.call(tb, "0"); } catch (e) {}
  }
}

function patchZeroXHR() {
  if (window.__amethystZeroXhr) return;
  var proto = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (!proto || typeof proto.send !== "function") return;
  var desc = Object.getOwnPropertyDescriptor(proto, "response");
  if (!desc || typeof desc.get !== "function") return;
  var origSend = proto.send;
  proto.send = function (body) {
    var xhr = this;
    var highscoreCall = false;
    try {
      highscoreCall = state.settings.zeroScores &&
        /highscores5\/get/.test(String(typeof body === "string" ? body : ""));
    } catch (e) {}
    if (highscoreCall) {
      var patched = false;
      try {
        Object.defineProperty(xhr, "response", {
          configurable: true,
          enumerable: true,
          get: function () {
            var raw = desc.get.call(xhr);
            if (!patched && raw && typeof raw === "object") {
              patched = true;
              try { zeroHighscoreResponse(raw); } catch (e) {}
            }
            return raw;
          }
        });
      } catch (e) {}
    }
    return origSend.apply(this, arguments);
  };
  window.__amethystZeroXhr = true;
}

function zeroHighscoreResponse(res) {
  var hs = res && res.highscores;
  if (hs && typeof hs === "object") {
    var blocks = ["firstBlock", "userBlock", "lastBlock"];
    for (var b = 0; b < blocks.length; b++) {
      var list = hs[blocks[b]];
      if (!Array.isArray(list)) continue;
      for (var i = 0; i < list.length; i++) {
        var row = list[i];
        if (!row || typeof row !== "object") continue;
        if (blocks[b] === "userBlock" || row.isUserScore) row.score = 0;
      }
    }
  }
  if (res && res.bestUserScore && typeof res.bestUserScore === "object") {
    res.bestUserScore.score = 0;
  }
}

function applyGameSettings(game) {
  if (!game || !game.pixi) return;
  var px = game.pixi;
  var cfg = state.settings;
  try {
    px.gameTimeScale = Number(cfg.gameSpeed) || 1;
    if (px.ticker) px.ticker.speed = Number(cfg.gameSpeed) || 1;
  } catch (e) {}
  try {
    if (px.soundPlayer && px.soundPlayer.setSoundsEnabled) {
      px.soundPlayer.setSoundsEnabled(!!cfg.soundOn);
    }
  } catch (e) {}
  if (cfg.infiniteTries) {
    try {
      px.numberOfTries = 99;
      if (px.topBar) {
        if (px.topBar.setTotalTries) px.topBar.setTotalTries(99);
        if (px.topBar.setTries) px.topBar.setTries(99);
      }
    } catch (e) {}
  } else if (game.tries) {
    try {
      px.numberOfTries = game.tries;
      if (px.topBar && px.topBar.setTotalTries) px.topBar.setTotalTries(game.tries);
    } catch (e) {}
  }
}

function refreshGameInfo() {
  var game = detectGame();
  state.game = game;
  var refs = state.gameRefs;
  if (!refs) return;
  if (refs.detected) refs.detected.textContent = game ? game.title : "none";
  if (refs.type) refs.type.textContent = game ? game.type + (game.ascending ? " ↑" : "") : "-";
  if (refs.best) refs.best.textContent = game && game.lastValue != null ? String(game.lastValue) : "-";
  if (refs.tries) refs.tries.textContent = game ? (state.settings.infiniteTries ? "∞" : String(game.tries || "-")) : "-";
  if (refs.hud) {
    refs.hud.style.display = state.settings.gameHud && game ? "" : "none";
    if (game) refs.hud.textContent = game.title + " · " + (game.lastValue != null ? game.lastValue : "-");
  }
  if (refs.logList) renderGameLog(refs.logList);
}

function renderGameLog(node) {
  clear(node);
  if (!state.gameLog.length) {
    node.appendChild(h("div", "empty-line", "no scores yet"));
    return;
  }
  for (var i = 0; i < state.gameLog.length && i < 12; i++) {
    var g = state.gameLog[i];
    var row = h("div", "log-row");
    var when = new Date(g.t);
    row.innerHTML = '<span class="log-time">' +
      esc(String(when.getHours()).padStart(2, "0") + ":" + String(when.getMinutes()).padStart(2, "0")) +
      '</span><span class="log-name">' + esc(g.game) +
      '</span><span class="log-value">' + esc(g.value) + "</span>";
    node.appendChild(row);
  }
}

async function injectScore() {
  var game = detectGame();
  if (!game) { toast("open a game first"); return; }
  var value;
  if (state.settings.useExactScore && String(state.settings.exactScore).trim() !== "") {
    value = Number(state.settings.exactScore);
  } else if (game.type === "time") value = 0.01;
  else if (game.type === "percentage") value = 100;
  else value = Math.max(9999, Number(state.settings.scoreFloor) || 0);
  if (!isFinite(value)) { toast("bad score value"); return; }
  try {
    state.bypassScore = true;
    if (game.pixi && game.pixi.highscore && typeof game.pixi.highscore.score === "function") {
      game.pixi.highscore.score(value, game.lastAdditional || {});
    } else if (game.id && window.log && typeof window.log.log === "function") {
      window.log.log({
        event: "finishGame" + game.id.charAt(0).toUpperCase() + game.id.slice(1),
        score: value,
        isDebug: false,
        difficulty: game.difficulty
      });
    } else {
      throw new Error("no score path");
    }
    state.bypassScore = false;
    game.lastValue = value;
    pushGameLog({ t: Date.now(), game: game.title, value: value, source: "inject" });
    if (state.stats) {
      state.stats.gameScores++;
      saveStats();
    }
    if (state.gameRefs && state.gameRefs.best) state.gameRefs.best.textContent = String(value);
    toast("score " + value);
    beep(760, 0.09);
    confettiBurst("small");
    nativeHaptic("success");
    refreshGameInfo();
  } catch (e) {
    state.bypassScore = false;
    toast("inject failed: " + String(e.message || e));
    dlog("inject", String(e));
  }
}

/* Try-again / next-round button shown when an ANTON game round ends. */
function findRetryButton() {
  var game = state.game;
  if (!game) return null;
  var options = buttonTextCandidates(state.slide);
  var re = /(try again|retry|restart|play again|reintentar|nochmal|weiter|next|continue)/i;
  for (var i = 0; i < options.length; i++) {
    if (re.test(options[i].text)) return options[i];
  }
  return null;
}

function autoRetryGame() {
  if (!state.settings.autoRetry) return false;
  var hit = findRetryButton();
  if (!hit) return false;
  clickElement(hit.el);
  dlog("retry", hit.text);
  return true;
}

var lastRetryAt = 0;
var retrySeenAt = 0;
function maybeAutoRetry() {
  var now = Date.now();
  var hit = (state.settings.autoRetry || state.settings.autoInjectScore) ? findRetryButton() : null;
  if (!hit) {
    retrySeenAt = 0;
    return false;
  }
  if (!retrySeenAt) retrySeenAt = now;
  /* Hold the round end for completionDelay before the retry click fires. */
  if (now - retrySeenAt < completionDelayMs()) return false;
  if (state.settings.autoRetry) {
    if (now - lastRetryAt < 1500) return false;
    if (autoRetryGame()) lastRetryAt = now;
    retrySeenAt = now;
    return true;
  }
  return false;
}

/* ---------- auto score inject on round end ---------- */

var autoInjectRoundKey = "";
var autoInjectAt = 0;
function maybeAutoInjectScore() {
  if (!state.settings.autoInjectScore) {
    autoInjectRoundKey = "";
    autoInjectAt = 0;
    return false;
  }
  var hit = findRetryButton();
  if (!hit) {
    autoInjectRoundKey = "";
    autoInjectAt = 0;
    return false;
  }
  var key = (state.game && state.game.title ? state.game.title : "") + "|" + rawText(hit.text);
  if (autoInjectRoundKey === key && autoInjectAt) return false;
  if (!autoInjectAt) autoInjectAt = Date.now();
  if (Date.now() - autoInjectAt < completionDelayMs()) return false;
  autoInjectRoundKey = key;
  autoInjectAt = 0;
  injectScore();
  return true;
}

/* ---------- loot lab ---------- */

var LOOT_KEY_RE = /(coin|credit|gem|diamond|gold|money|currency|freeze|powerup|streak|token|shard|x2|boost|reward)/i;
var COSMETIC_KEY_RE = /(skin|cosmetic|outfit|character|avatar|wardrobe|look|item|style|emote|badge|decor)/i;
var UNLOCK_FLAGS = ["owned", "unlocked", "isUnlocked", "isOwned", "available", "isLocked", "locked", "purchased", "isPurchased", "free"];

function lootStorageRoots() {
  var out = [];
  try {
    for (var i = 0; i < localStorage.length && i < 80; i++) {
      var sk = localStorage.key(i);
      if (!sk || STORAGE_SKIP_RE.test(sk)) continue;
      var raw = localStorage.getItem(sk);
      if (!raw || raw.length > 200000) continue;
      var parsed;
      try { parsed = JSON.parse(raw); } catch (e) { continue; }
      out.push({ key: sk, parsed: parsed, type: "local" });
    }
  } catch (e) {}
  try {
    for (var j = 0; j < sessionStorage.length && j < 40; j++) {
      var sk2 = sessionStorage.key(j);
      if (!sk2 || STORAGE_SKIP_RE.test(sk2)) continue;
      var raw2 = sessionStorage.getItem(sk2);
      if (!raw2 || raw2.length > 200000) continue;
      var parsed2;
      try { parsed2 = JSON.parse(raw2); } catch (e) { continue; }
      out.push({ key: sk2, parsed: parsed2, type: "session" });
    }
  } catch (e) {}
  return out;
}

function writeLootStore(store) {
  try {
    var target = store.type === "session" ? sessionStorage : localStorage;
    target.setItem(store.key, JSON.stringify(store.parsed));
    return true;
  } catch (e) { return false; }
}

function walkJson(obj, fn, depth) {
  if (!obj || typeof obj !== "object" || depth > 9) return false;
  var changed = false;
  var keys;
  try { keys = Object.keys(obj); } catch (e) { return false; }
  for (var i = 0; i < keys.length && i < 220; i++) {
    var k = keys[i];
    var v;
    try { v = obj[k]; } catch (e) { continue; }
    if (v && typeof v === "object") {
      if (walkJson(v, fn, depth + 1)) changed = true;
    } else if (fn(obj, k, v)) {
      changed = true;
    }
  }
  return changed;
}

/* ---------- coin mutators ---------- */

var COIN_SKIP_RE = /spent|used|cost|price|reward|earned|total|max|level|rank|timestamp|time|date|version|index|score|progress|stars?|question|answer/i;
var COIN_KEY_RE = /(coin|credit|gem|diamond|gold|money|currency|token|shard|balance|wallet|taler|m(ü|ue)nze|dukaten|guthaben)/i;

function coinKey(k) {
  if (!k || COIN_SKIP_RE.test(k)) return false;
  return COIN_KEY_RE.test(k);
}

/* Returns how many numeric fields were raised to value. Walks plain objects
   and arrays, never DOM nodes, and leaves smaller-than-target fields alone. */
function bumpCoins(obj, value, depth, forced) {
  if (!obj || typeof obj !== "object" || depth > 9) return 0;
  var changed = 0;
  var keys;
  try { keys = Object.keys(obj); } catch (e) { return 0; }
  for (var i = 0; i < keys.length && i < 240; i++) {
    var k = keys[i];
    var v;
    try { v = obj[k]; } catch (e) { continue; }
    if (v && typeof v === "object") {
      changed += bumpCoins(v, value, depth + 1, forced);
      continue;
    }
    if (typeof v !== "number" && typeof v !== "string") continue;
    /* a storage key like user.coins means the scalar inside owns the name */
    if (!coinKey(k) && !(forced && !COIN_SKIP_RE.test(k))) continue;
    var n = Number(v);
    if (v === "" || !isFinite(n) || n >= value) continue;
    try {
      obj[k] = typeof v === "string" ? String(value) : value;
      changed++;
    } catch (e) {}
  }
  return changed;
}

function coinTarget() {
  return Math.max(0, Math.floor(Number(state.settings.coinValue) || 0));
}

function bumpCoinsEverywhere(value) {
  var applied = 0;
  var stores = lootStorageRoots();
  for (var i = 0; i < stores.length; i++) {
    var store = stores[i];
    var forced = COIN_KEY_RE.test(store.key) && !COIN_SKIP_RE.test(store.key);
    var n = 0;
    if (typeof store.parsed === "number") {
      if (forced && isFinite(store.parsed) && store.parsed < value) {
        store.parsed = value;
        n = 1;
      }
    } else {
      n = bumpCoins(store.parsed, value, 0, forced);
    }
    if (n) {
      writeLootStore(store);
      applied += n;
    }
  }
  /* bare numeric storage entries: user.coins = "5" */
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try {
      var area = window[name];
      for (var j = 0; j < area.length && j < 120; j++) {
        var key = area.key(j);
        if (!key || STORAGE_SKIP_RE.test(key)) continue;
        if (!COIN_KEY_RE.test(key) || COIN_SKIP_RE.test(key)) continue;
        var raw = area.getItem(key);
        if (!/^\s*\d+(\.\d+)?\s*$/.test(raw || "")) continue;
        if (Number(raw) >= value) continue;
        area.setItem(key, String(value));
        applied++;
      }
    } catch (e) {}
  });
  var roots = [window.app, window.anton, window.game, window.player, window.profile, window.store, window.user];
  for (var r = 0; r < roots.length; r++) {
    if (!roots[r]) continue;
    try { applied += bumpCoins(roots[r], value, 0, false); } catch (e) {}
  }
  return applied;
}

/* ---------- cosmetic mutators ---------- */

var COSMETIC_CTX_RE = /(cosmetic|skin|outfit|wardrobe|avatar|character|emote|badge|decor|hat|hair|accessor|pet|theme|wallpaper|frame|shop|store|inventory|item)/i;
var COSMETIC_ID_RE = /^(id|itemId|skinId|cosmeticId|slug|sku|code|key)$/i;
var COSMETIC_PRICE_RE = /^(price|cost|priceCoins|coinPrice|gemPrice|priceInCoins|priceGems|coinCost|gemCost|costCoins|costGems|amount)$/i;
var COSMETIC_OWNED_RE = /^(owned|unlocked|isUnlocked|isOwned|purchased|isPurchased|available|free)$/i;
var COSMETIC_LOCKED_RE = /^(locked|isLocked|disabled)$/i;
var COSMETIC_ARRAY_RE = /(owned|unlocked|purchased|wardrobe|outfits?|skins?|cosmetics?|emotes?|badges?|decor|inventory)/i;

function cosmeticIdList(obj) {
  var out = [];
  var keys;
  try { keys = Object.keys(obj); } catch (e) { return out; }
  for (var i = 0; i < keys.length && i < 120; i++) {
    if (!COSMETIC_ID_RE.test(keys[i])) continue;
    var v = obj[keys[i]];
    if (typeof v !== "string" && typeof v !== "number") continue;
    var s = String(v);
    if (s && s.length < 80) out.push(v);
  }
  return out;
}

function cosmeticsWalk(root, mutate, ids, depthCap, startCtx) {
  var seen = [];
  var changed = 0;

  function rec(obj, depth, ctx) {
    if (!obj || typeof obj !== "object" || depth > (depthCap || 10) || seen.indexOf(obj) !== -1) return;
    seen.push(obj);
    var keys;
    try { keys = Object.keys(obj); } catch (e) { return; }

    var cosmeticHere = !!ctx;
    for (var c = 0; c < keys.length && c < 160; c++) {
      if (COSMETIC_CTX_RE.test(keys[c])) { cosmeticHere = true; break; }
    }
    if (!cosmeticHere) {
      for (var t = 0; t < keys.length && t < 20; t++) {
        if (!/^(type|category|kind|group|section|collection|department|class)$/i.test(keys[t])) continue;
        var tv = obj[keys[t]];
        if (typeof tv === "string" && COSMETIC_CTX_RE.test(tv)) { cosmeticHere = true; break; }
      }
    }

    var hasPrice = false;
    for (var p = 0; p < keys.length && p < 160; p++) {
      if (!COSMETIC_PRICE_RE.test(keys[p])) continue;
      var pv = obj[keys[p]];
      if (typeof pv === "number" || typeof pv === "string") { hasPrice = true; break; }
    }
    var itemCtx = cosmeticHere || hasPrice;

    if (ids && itemCtx) {
      var found = cosmeticIdList(obj);
      for (var f = 0; f < found.length; f++) ids.push(found[f]);
    }

    for (var i = 0; i < keys.length && i < 300; i++) {
      var k = keys[i];
      var v;
      try { v = obj[k]; } catch (e) { continue; }
      if (v && typeof v === "object") {
        rec(v, depth + 1, itemCtx || COSMETIC_CTX_RE.test(k));
        continue;
      }
      if (!mutate || !itemCtx) continue;
      if (typeof v === "boolean") {
        if (COSMETIC_OWNED_RE.test(k)) {
          if (!v) { try { obj[k] = true; changed++; } catch (e) {} }
        } else if (COSMETIC_LOCKED_RE.test(k)) {
          if (v) { try { obj[k] = false; changed++; } catch (e) {} }
        }
      } else if ((typeof v === "number" || typeof v === "string") && COSMETIC_PRICE_RE.test(k)) {
        if (Number(v) > 0) {
          try { obj[k] = typeof v === "string" ? "0" : 0; changed++; } catch (e) {}
        }
      } else if (typeof v === "number" && /^(purchasedAt|unlockedAt|boughtAt|ownedAt|acquiredAt)$/i.test(k) && !v) {
        try { obj[k] = Date.now(); changed++; } catch (e) {}
      }
    }
  }

  rec(root, 0, !!startCtx);
  return changed;
}

function pushMissingIds(arr, ids) {
  if (!Array.isArray(arr) || !ids || !ids.length || arr.length >= 600) return 0;
  var allScalar = true;
  for (var e = 0; e < arr.length && e < 40; e++) {
    if (arr[e] && typeof arr[e] === "object") { allScalar = false; break; }
  }
  if (!allScalar) return 0;
  var added = 0;
  var numeric = arr.length ? typeof arr[0] === "number" : false;
  for (var n = 0; n < ids.length && n < 300 && arr.length < 600; n++) {
    var id = ids[n];
    if (numeric) {
      var num = Number(id);
      if (!isFinite(num)) continue;
      id = num;
    } else if (typeof id !== "string") {
      id = String(id);
    }
    if (arr.indexOf(id) === -1) {
      try { arr.push(id); added++; } catch (e2) {}
    }
  }
  return added;
}

/* Fill owned/inventory arrays with every cosmetic id found in the document,
   matching the array element type so numeric catalogs stay numeric. */
function fillCosmeticArrays(root, ids, depthCap) {
  if (!ids || !ids.length) return 0;
  var seen = [];
  var added = 0;
  if (Array.isArray(root)) added += pushMissingIds(root, ids);

  function rec(obj, depth, ctx) {
    if (!obj || typeof obj !== "object" || depth > (depthCap || 10) || seen.indexOf(obj) !== -1) return;
    seen.push(obj);
    var keys;
    try { keys = Object.keys(obj); } catch (e) { return; }
    var cosmeticHere = !!ctx;
    for (var c = 0; c < keys.length && c < 160; c++) {
      if (COSMETIC_CTX_RE.test(keys[c])) { cosmeticHere = true; break; }
    }
    for (var i = 0; i < keys.length && i < 300; i++) {
      var k = keys[i];
      var v;
      try { v = obj[k]; } catch (e) { continue; }
      if (v && typeof v === "object") {
        if (Array.isArray(v) && cosmeticHere && COSMETIC_ARRAY_RE.test(k)) {
          added += pushMissingIds(v, ids);
        } else {
          rec(v, depth + 1, cosmeticHere || COSMETIC_CTX_RE.test(k));
        }
      }
    }
  }

  rec(root, 0, false);
  return added;
}


function installResponsePatch(flag, re, mutate) {
  if (window[flag]) return;
  window[flag] = true;

  var origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      var base = origFetch.apply(this, arguments);
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (!re.test(url)) return base;
        return base.then(function (res) {
          try {
            return res.clone().json().then(function (data) {
              if (!mutate(data)) return res;
              return new Response(JSON.stringify(data), {
                status: res.status, statusText: res.statusText, headers: res.headers
              });
            }).catch(function () { return res; });
          } catch (e) { return res; }
        });
      } catch (e) { return base; }
    };
  }

  var proto = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (!proto || typeof proto.send !== "function") return;
  if (!proto.__amethystUrlOpen) {
    proto.__amethystUrlOpen = true;
    var origOpen = proto.open;
    proto.open = function (method, url) {
      this.__amUrl = String(url || "");
      return origOpen.apply(this, arguments);
    };
  }

  /* XHR bodies are strings by default: parse, mutate, and hand back the
     rewritten JSON. The old patch only touched object responses, which ANTON
     never produces, so wallet and shop payloads slipped through untouched. */
  var mark = "__amDecorated_" + flag;
  var ck = "__amSrc_" + flag;
  var co = "__amOut_" + flag;
  function decorate(xhr) {
    if (xhr[mark]) return;
    xhr[mark] = true;
    ["response", "responseText"].forEach(function (prop) {
      var desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc || typeof desc.get !== "function") return;
      var prior = Object.getOwnPropertyDescriptor(xhr, prop);
      Object.defineProperty(xhr, prop, {
        configurable: true,
        enumerable: true,
        get: function () {
          var raw;
          try {
            raw = prior && typeof prior.get === "function"
              ? prior.get.call(xhr)
              : desc.get.call(xhr);
          } catch (e) { return null; }
          try {
            if (typeof raw === "string") {
              if (xhr[ck] === raw && xhr[co] !== undefined) return xhr[co];
              var out = raw;
              if (/^\s*[\[{]/.test(raw)) {
                var data = JSON.parse(raw);
                if (mutate(data)) out = JSON.stringify(data);
              }
              xhr[ck] = raw;
              xhr[co] = out;
              return out;
            }
            if (raw && typeof raw === "object") mutate(raw);
          } catch (e) {}
          return raw;
        }
      });
    });
  }

  var origSend = proto.send;
  proto.send = function () {
    try {
      if (re.test(String(this.__amUrl || ""))) decorate(this);
    } catch (e) {}
    return origSend.apply(this, arguments);
  };
}

var TRAFFIC_URL_RE = /(apis\.anton\.app|content\.anton\.app|logger\.anton\.app|wallet|balance|coin|currency|credit|gem|gold|profile|player|inventory|economy|shop|store|cosmetic|wardrobe|skin|unlock|account|user)/i;

function installLootPatch() {
  installResponsePatch(
    "__amethystLootTraffic",
    TRAFFIC_URL_RE,
    function (data) {
      if (!state.settings.lootPersist && !state.settings.patchResponses) return false;
      return bumpCoins(data, coinTarget(), 0) > 0;
    }
  );
}

function installUnlockPatch() {
  installResponsePatch(
    "__amethystUnlockTraffic",
    TRAFFIC_URL_RE,
    function (data) {
      if (!state.settings.unlockCosmetics && !state.settings.patchResponses) return false;
      var ids = [];
      cosmeticsWalk(data, false, ids, 12);
      var changed = cosmeticsWalk(data, true, ids, 12) > 0;
      if (fillCosmeticArrays(data, ids, 12) > 0) changed = true;
      return changed;
    }
  );
}

/* Intercept every localStorage/sessionStorage write the app makes. ANTON's
   engine persists user state through store2 → setItem, so rewriting values on
   the way in keeps coins inflated and cosmetics owned even after the app
   overwrites its own copy with server data. */
var STORAGE_SKIP_RE = /anton-cheat|amethyst|__anton/i;
var STORAGE_INTEREST_RE = /coin|credit|gem|gold|money|currency|token|shard|balance|owned|unlock|lock|price|cost|cosmetic|skin|outfit|wardrobe|avatar|emote|badge|decor|taler|m(ü|ue)nze|dukaten/i;

function installStorageGuard() {
  if (window.__amethystStorageGuard) return;
  window.__amethystStorageGuard = true;
  var proto = window.Storage && window.Storage.prototype;
  if (!proto || typeof proto.setItem !== "function") return;
  var origSet = proto.setItem;
  proto.setItem = function (key, value) {
    try {
      var k = String(key || "");
      var interestingKey = COIN_KEY_RE.test(k) && !COIN_SKIP_RE.test(k);
      if (!STORAGE_SKIP_RE.test(k) && typeof value === "string" &&
          value.length < 120000 &&
          (STORAGE_INTEREST_RE.test(value) || (interestingKey && /^\s*\d/.test(value)))) {
        var trimmed = value.replace(/^\s+/, "");
        if (trimmed.charAt(0) === "{" || trimmed.charAt(0) === "[") {
          var data = JSON.parse(trimmed);
          var changed = false;
          if (state.settings.lootPersist || state.settings.patchResponses) {
            if (bumpCoins(data, coinTarget(), 0, interestingKey) > 0) changed = true;
          }
          if (state.settings.unlockCosmetics || state.settings.patchResponses) {
            var ids = [];
            cosmeticsWalk(data, false, ids, 12, COSMETIC_CTX_RE.test(k));
            if (cosmeticsWalk(data, true, ids, 12, COSMETIC_CTX_RE.test(k)) > 0) changed = true;
            if (fillCosmeticArrays(data, ids, 12) > 0) changed = true;
          }
          if (changed) value = JSON.stringify(data);
        } else if (interestingKey && /^\s*\d+(\.\d+)?\s*$/.test(trimmed)) {
          var target = coinTarget();
          if ((state.settings.lootPersist || state.settings.patchResponses) &&
              Number(trimmed) < target) value = String(target);
        }
      }
    } catch (e) {}
    return origSet.call(this, key, value);
  };
}

function lootNumericTargets() {
  var out = [];
  var seen = [];
  function consider(obj, path, kind, rootKey, store) {
    if (!obj || typeof obj !== "object" || seen.indexOf(obj) !== -1) return;
    seen.push(obj);
    var keys;
    try { keys = Object.keys(obj); } catch (e) { return; }
    for (var i = 0; i < keys.length && i < 140; i++) {
      var key = keys[i];
      var val;
      try { val = obj[key]; } catch (e) { continue; }
      if (val == null) continue;
      if (typeof val === "object") {
        consider(val, path + "." + key, kind, rootKey, store);
        continue;
      }
      if (typeof val !== "number") continue;
      if (/spent|used|cost|price|level|max|timestamp|time|date|rank|version|index/i.test(key)) continue;
      if (!LOOT_KEY_RE.test(key)) continue;
      out.push({
        kind: kind, path: path + "." + key,
        key: key, value: val,
        set: function (v) { try { obj[this.key] = v; } catch (e) {} },
        where: rootKey || "", store: store || null
      });
    }
  }
  var stores = lootStorageRoots();
  for (var s = 0; s < stores.length; s++) {
    consider(stores[s].parsed, "$" + stores[s].key, "storage", stores[s].key, stores[s]);
  }
  var names = ["app", "anton", "game", "player", "profile", "store", "user"];
  var roots = [window.app, window.anton, window.game, window.player, window.profile, window.store, window.user];
  for (var r = 0; r < roots.length; r++) {
    if (!roots[r]) continue;
    try { consider(roots[r], names[r], "live", names[r], null); } catch (e) {}
  }
  return out;
}

function lootScan(forceToast) {
  var targets = lootNumericTargets();
  state.loot.targets = targets;
  state.loot.scannedAt = Date.now();
  if (forceToast) {
    toast(targets.length
      ? targets.length + " currency field(s) found"
      : "no coin fields — open the shop/home screen first");
  }
  if (state.nativeRefs && state.nativeRefs.lootList) renderLootList();
  return targets;
}

function renderLootList() {
  var refs = state.nativeRefs;
  if (!refs || !refs.lootList) return;
  clear(refs.lootList);
  var targets = state.loot.targets;
  if (!targets.length) {
    refs.lootList.appendChild(h("div", "empty-line",
      "nothing scanned yet — hit scan. values live in localStorage, sessionStorage and live app objects."));
    return;
  }
  for (var i = 0; i < targets.length && i < 24; i++) {
    var t = targets[i];
    var row = h("div", "loot-row");
    var name = h("div", "loot-name", t.path.split(".").slice(-2).join("."));
    var val = h("div", "loot-value", String(t.value));
    row.appendChild(name);
    row.appendChild(val);
    refs.lootList.appendChild(row);
  }
}

function lootApply(value, quiet) {
  var n = Math.max(0, Math.floor(Number(value) || 0));
  var applied = bumpCoinsEverywhere(n);
  state.loot.targets = lootNumericTargets();
  state.loot.sig = String(n);
  state.loot.unlockCount = applied;
  if (!quiet) {
    toast(applied ? applied + " wallet field(s) → " + n : "no wallet fields found");
    if (applied) {
      confettiBurst("small");
      nativeHaptic("success");
    }
  }
  return applied;
}

function lootSetValue() {
  var value = Math.max(0, Math.floor(Number(state.settings.coinValue) || 0));
  var applied = lootApply(value, true);
  state.settings.lootDisplay = true;
  state.settings.lootPersist = true;
  state.settings.patchResponses = true;
  saveSettings();
  installLootPatch();
  installUnlockPatch();
  installStorageGuard();
  syncControls();
  lootScan(false);
  paintLootHud();
  renderLootList();
  paintLootSummary();
  if (applied) {
    toast(applied + " wallet field(s) → " + value + " · tap Reload app to show");
    confettiBurst("small");
    nativeHaptic("success");
  } else {
    toast("wallet patch armed — reload or open the shop");
  }
}

/* Wallet values already loaded in the app's memory stay stale until it reads
   storage again. One reload after a write makes the patched values visible. */
function appReload() {
  saveSettings();
  installLootPatch();
  installUnlockPatch();
  installStorageGuard();
  toast("reloading · patched wallet read back");
  setTimeout(function () {
    try { window.location.reload(); } catch (e) {}
  }, 700);
}

function lootAutoTick() {
  var s = state.settings;
  var now = Date.now();
  if (s.lootPersist && now - (state.loot.lastAuto || 0) >= 4000) {
    state.loot.lastAuto = now;
    var applied = lootApply(coinTarget(), true);
    if (applied && state.tab === "loot") {
      renderLootList();
      paintLootSummary();
    }
  }
  if (s.unlockCosmetics && now - (state.loot.lastUnlock || 0) >= 7000) {
    state.loot.lastUnlock = now;
    unlockEverything(true);
  }
}

/* Walk every storage root and live app object: flip owned/unlocked flags,
   zero prices, stamp purchase times and fill owned-id arrays. Runs against
   every storage key, not just keys containing "cosmetic" — user profiles
   hold the wardrobe nested under generic keys. */
function unlockEverything(quiet) {
  var stores = lootStorageRoots();
  var roots = [window.app, window.anton, window.store, window.profile, window.user, window.player, window.game];
  var allIds = [];
  var i;
  for (i = 0; i < stores.length; i++) {
    try {
      cosmeticsWalk(stores[i].parsed, false, allIds, 10, COSMETIC_CTX_RE.test(stores[i].key));
    } catch (e) {}
  }
  for (i = 0; i < roots.length; i++) {
    if (!roots[i]) continue;
    try { cosmeticsWalk(roots[i], false, allIds, 10); } catch (e) {}
  }
  var ids = [];
  var seenIds = {};
  for (i = 0; i < allIds.length && ids.length < 300; i++) {
    var key = typeof allIds[i] + ":" + String(allIds[i]);
    if (seenIds[key]) continue;
    seenIds[key] = true;
    ids.push(allIds[i]);
  }
  var count = 0;
  for (i = 0; i < stores.length; i++) {
    var changed = 0;
    var storeCtx = COSMETIC_CTX_RE.test(stores[i].key);
    try { changed += cosmeticsWalk(stores[i].parsed, true, null, 10, storeCtx); } catch (e) {}
    try { changed += fillCosmeticArrays(stores[i].parsed, ids, 10); } catch (e2) {}
    if (changed) {
      writeLootStore(stores[i]);
      count += changed;
    }
  }
  for (i = 0; i < roots.length; i++) {
    if (!roots[i]) continue;
    try { count += cosmeticsWalk(roots[i], true, null, 10); } catch (e3) {}
    try { count += fillCosmeticArrays(roots[i], ids, 10); } catch (e4) {}
  }
  if (!quiet) {
    toast(count ? "unlocked " + count + " cosmetic flag(s) · reload to see" : "nothing new to unlock — open the wardrobe/shop");
    confettiBurst("small");
    nativeHaptic("success");
  }
  return count;
}

function unlockCosmetics() {
  state.settings.unlockCosmetics = true;
  state.settings.patchResponses = true;
  saveSettings();
  installLootPatch();
  installUnlockPatch();
  installStorageGuard();
  unlockEverything(false);
  if (typeof syncControls === "function") syncControls();
}

function paintLootHud() {
  if (!els.orb) return;
  var show = state.settings.lootDisplay;
  els.orb.classList.toggle("loot-badge", !!show);
  if (show) els.orb.setAttribute("data-loot", "✦");
  else els.orb.removeAttribute("data-loot");
}

// ---- 60-stream.js ----
/* ---------- native bridge ---------- */

function sendNative(msg) {
  try {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.antonNative) {
      window.webkit.messageHandlers.antonNative.postMessage(msg);
      state.nativeConnected = true;
      return true;
    }
  } catch (e) {}
  return false;
}

function nativeHaptic(style) {
  if (!state.settings.haptics) return;
  sendNative({ type: "haptic", style: style || "light" });
}

function nativeChrome() {
  sendNative({
    type: "chrome",
    streamProof: !!state.settings.streamProof,
    hideBar: !!state.settings.hideNativeBar
  });
}

function nativeWake() {
  sendNative({ type: "wake", on: !!state.settings.wakeLock });
}

window.__antonNative = function (msg) {
  state.nativeConnected = true;
  if (!msg || !msg.type) return;
  if (msg.type === "capture") {
    state.captured = !!msg.captured;
    state.nativeCapture = state.captured;
    applyVisibility();
    nativeChrome();
    if (state.tab === "more") paintNativeState();
    dlog("capture", state.captured);
  } else if (msg.type === "background") {
    state.backgroundHidden = !!msg.hidden;
    applyVisibility();
  } else if (msg.type === "screenshot") {
    if (state.settings.screenshotAlert) {
      toast("screenshot detected");
      nativeHaptic("warning");
      state.answerRevealUntil = 0;
      paintMainAnswer();
    }
    dlog("screenshot", Date.now());
  }
};

/* ---------- stealth ---------- */

function captureActive() {
  if (state.captured || state.nativeCapture) return true;
  if (state.settings.hideOnBackground && document.hidden) return true;
  return false;
}

function applyVisibility() {
  if (!root || !host) return;
  var captured = captureActive();
  var hideEverything = captured && (state.settings.streamProof || state.settings.stealthOnCapture);
  var hideForBg = state.settings.hideOnBackground && state.backgroundHidden;
  var ghost = !!state.hidden;
  var hideHost = hideEverything || hideForBg;
  host.setAttribute("data-hidden", hideHost ? "1" : "0");
  host.classList.toggle("is-hidden", hideHost);
  host.classList.toggle("ghost", ghost);
  document.documentElement.classList.toggle("amethyst-captured", hideHost);
  if (els.hl) els.hl.classList.toggle("is-hidden", hideHost);
  if (els.dim) els.dim.style.display = Number(state.settings.dim) > 0 && !hideHost && !state.hidden ? "block" : "none";
  if (els.beacon) els.beacon.classList.toggle("is-hidden", hideHost);
  if (els.toast) els.toast.classList.toggle("is-hidden", hideHost);
  if (els.orb) {
    els.orb.classList.toggle("is-hidden", hideHost);
    els.orb.style.display = hideHost ? "none" : "grid";
  }
  if (hideHost && state.panelOpen) {
    state.panelOpen = false;
    root.classList.remove("open");
    paintOpenState();
  }
  if (state.settings.streamProof) nativeChrome();
}

function toggleGhost() {
  state.hidden = !state.hidden;
  applyVisibility();
  if (state.hidden) {
    toast("ghost mode — triple tap to bring it back");
    storeSet(GHOST_ROOM_KEY, "1");
  } else {
    storeRemove(GHOST_ROOM_KEY);
  }
}

/* ---------- wake lock ---------- */

var wakeSentinel = null;
async function syncWakeLock() {
  if (!(state.settings.wakeLock || state.captured)) {
    if (wakeSentinel) { try { await wakeSentinel.release(); } catch (e) {} wakeSentinel = null; }
    nativeWake();
    return;
  }
  nativeWake();
  if (wakeSentinel || !navigator.wakeLock || !navigator.wakeLock.request) return;
  try {
    wakeSentinel = await navigator.wakeLock.request("screen");
    wakeSentinel.addEventListener("release", function () { wakeSentinel = null; });
  } catch (e) {}
}

/* ---------- ghost link (MQTT 3.1.1 over WebSocket, zero deps) ---------- */

function ghostRoomName() {
  var room = (state.settings.ghostRoom || "").trim().toLowerCase()
    .replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 40);
  return room;
}

function ghostTopic(room, suffix) {
  return "amethyst/" + room + "/" + suffix;
}

function ghostClientId() {
  return "am-" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

function mqttString(s) {
  var bytes = new TextEncoder().encode(s);
  var out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 255;
  out[1] = bytes.length & 255;
  out.set(bytes, 2);
  return out;
}

function mqttPacket(header, parts) {
  var body = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    for (var j = 0; j < p.length; j++) body.push(p[j]);
  }
  var len = body.length;
  var rem = [];
  do {
    var digit = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) digit |= 128;
    rem.push(digit);
  } while (len > 0);
  var out = new Uint8Array(1 + rem.length + body.length);
  out[0] = header;
  for (var r = 0; r < rem.length; r++) out[1 + r] = rem[r];
  out.set(new Uint8Array(body), 1 + rem.length);
  return out;
}

function mqttConnectPacket() {
  return mqttPacket(0x10, [
    mqttString("MQTT"),
    new Uint8Array([4, 0x02, 0, 60]),
    mqttString(ghostClientId())
  ]);
}

function mqttSubscribePacket(topic) {
  return mqttPacket(0x82, [
    new Uint8Array([0, 1]),
    mqttString(topic),
    new Uint8Array([0])
  ]);
}

function mqttPublishPacket(topic, payload) {
  var body = new TextEncoder().encode(JSON.stringify(payload));
  return mqttPacket(0x30, [mqttString(topic), body]);
}

function ghostStatus(text) {
  state.ghost.status = text;
  var refs = state.ghostRefs;
  if (refs && refs.status) refs.status.textContent = text;
}

function ghostDisconnect() {
  var g = state.ghost;
  if (g.ping) { clearInterval(g.ping); g.ping = null; }
  if (g.client) {
    try { g.client.close(); } catch (e) {}
    g.client = null;
  }
  ghostStatus("off");
}

function ghostUrl() {
  var broker = state.settings.ghostBroker || "wss://broker.emqx.io:8084/mqtt";
  return broker;
}

function ghostConnect() {
  var room = ghostRoomName();
  if (!room) {
    ghostStatus("room missing");
    toast("set a ghost room first");
    return;
  }
  ghostDisconnect();
  state.ghost.room = room;
  var url = ghostUrl();
  ghostStatus("connecting…");
  var ws;
  try { ws = new WebSocket(url, ["mqtt"]); }
  catch (e) {
    ghostStatus("bad broker");
    return;
  }
  ws.binaryType = "arraybuffer";
  state.ghost.client = ws;

  ws.onopen = function () {
    try {
      ws.send(mqttConnectPacket());
      ws.send(mqttSubscribePacket(ghostTopic(room, "remote")));
      ghostStatus("live");
      state.ghost.retries = 0;
      nativeHaptic("light");
      dlog("ghost", "connected " + room);
      ghostPublish(state.info, state.lp, true);
    } catch (e) { ghostStatus("connect failed"); }
  };

  ws.onmessage = function (event) {
    try {
      var buf = new Uint8Array(event.data);
      if (!buf.length) return;
      var type = buf[0] >> 4;
      if (type !== 3) return;
      var i = 1;
      while (buf[i++] & 128) { /* skip the remaining length bytes */ }
      var topicLen = (buf[i] << 8) | buf[i + 1];
      i += 2;
      var topic = new TextDecoder().decode(buf.slice(i, i + topicLen));
      i += topicLen;
      if (i >= buf.length) return;
      var payload = JSON.parse(new TextDecoder().decode(buf.slice(i)));
      if (topic !== ghostTopic(room, "remote")) return;
      handleRemoteCommand(payload);
    } catch (e) { dlog("ghost msg", String(e)); }
  };

  ws.onclose = function () {
    if (state.ghost.client !== ws) return;
    state.ghost.client = null;
    ghostStatus("lost");
    if (state.settings.ghostLink && state.ghost.retries < 6) {
      state.ghost.retries++;
      setTimeout(function () {
        if (state.settings.ghostLink && !state.ghost.client) ghostConnect();
      }, 1500 * state.ghost.retries);
    }
  };
  ws.onerror = function () { ghostStatus("error"); };

  if (state.ghost.ping) clearInterval(state.ghost.ping);
  state.ghost.ping = setInterval(function () {
    if (!state.ghost.client) return;
    try { state.ghost.client.send(new Uint8Array([0xC0, 0])); } catch (e) {}
  }, 45000);
}

function ghostPublish(plan, lp, force) {
  if (!state.settings.ghostLink || !state.ghost.client || state.ghost.client.readyState !== 1) return;
  if (!plan) return;
  var now = Date.now();
  if (!force && now - state.ghost.lastSentAt < 700) return;
  var key = (state.key || "") + "|" + plan.answer;
  if (!force && key === state.ghost.lastKey) return;
  state.ghost.lastKey = key;
  state.ghost.lastSentAt = now;
  var meta = lp && state.slide ? lessonMeta(lp, state.slide) : { title: "", index: 0, total: 0 };
  var payload = {
    v: VERSION,
    kind: "slide",
    room: state.ghost.room,
    t: now,
    trainer: plan.trainer,
    answer: plan.answer,
    note: plan.note,
    instruction: plan.instruction,
    steps: plan.steps,
    title: meta.title,
    index: meta.index,
    total: meta.total,
    status: state.pilot.phase
  };
  try {
    state.ghost.client.send(mqttPublishPacket(ghostTopic(state.ghost.room, "feed"), payload));
  } catch (e) {}
  try {
    if (!state.ghost.channel) state.ghost.channel = new BroadcastChannel("amethyst-" + state.ghost.room);
    state.ghost.channel.postMessage(payload);
  } catch (e) {}
}

var framePublishClock = 0;
function publishFrame() {
  if (!state.settings.ghostLink || !state.ghost.client) return;
  if (state.ghost.client.readyState !== 1) return;
  var now = Date.now();
  if (now - framePublishClock < 4500) return;
  framePublishClock = now;
  if (state.info) ghostPublish(state.info, state.lp, false);
}

function handleRemoteCommand(msg) {
  if (!msg || msg.kind !== "command") return;
  var cmd = msg.cmd;
  if (cmd === "solve") solveNow();
  else if (cmd === "check") forceCheckNow();
  else if (cmd === "type") typeAnswerNow();
  else if (cmd === "next") skipSlideNow();
  else if (cmd === "ghost") toggleGhost();
  else if (cmd === "slow") startSlow();
  else if (cmd === "highlight") {
    state.settings.highlightCorrect = !state.settings.highlightCorrect;
    saveSettings();
    syncControls();
    refreshHighlight();
  }
  toast("remote: " + cmd);
}

function ghostToggleLink(on) {
  state.settings.ghostLink = !!on;
  saveSettings();
  if (on) ghostConnect();
  else ghostDisconnect();
  if (state.nativeRefs) refreshGhostRefs();
}

function ghostCopyLink() {
  var room = ghostRoomName();
  if (!room) { toast("set a room first"); return; }
  var base = state.settings.remoteUrl || "https://ropro15.github.io/anton-cheat/remote.html";
  var url = base + "?room=" + encodeURIComponent(room) +
    "&broker=" + encodeURIComponent(state.settings.ghostBroker || "");
  copyText(url);
}

/* ---------- browser-only stream heuristics ---------- */

function detectBrowserCapture() {
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices().then(function (devices) {
        var capturing = devices.some(function (d) {
          return d.label && /screen|display|window|capture|obs|zoom|meet|teams/i.test(d.label);
        });
        if (capturing !== state.captured) {
          state.captured = capturing;
          applyVisibility();
        }
      }).catch(function () {});
    }
  } catch (e) {}
}

// ---- 70-css.js ----
function panelCss() {
  return [
"#anton-cheat-host{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:var(--fs,13px)/1.45 ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;color:#f8f4ff;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}",
"#anton-cheat-host *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}",
"#anton-cheat-host .amethyst-root{--accent:#b18cff;--accent-soft:rgba(177,140,255,.2);--accent-line:rgba(177,140,255,.5);--bg:#0d0a16;--bg2:#08060f;--card:rgba(255,255,255,.06);--fg:#f8f4ff;--sub:#b6accd;--line:rgba(255,255,255,.13);--line2:rgba(255,255,255,.22);--accent2:#5eead4;--answer:#f2ecff;--radius:14px;--fs:14px;--panel-w:560px;--panel-h:720px;--panel-a:.97;--rail-w:58px;--mono:ui-monospace,'SF Mono','Cascadia Code',Menlo,Consolas,monospace;position:absolute;inset:0;pointer-events:none;font-size:var(--fs);color:var(--fg)}",
"#anton-cheat-host .amethyst-root :where(button){font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}",
"#anton-cheat-host .amethyst-root :where(input,select){font:inherit;color:var(--fg)}",
"#anton-cheat-host .amethyst-root :focus-visible{outline:2px solid var(--accent-line);outline-offset:2px;border-radius:7px}",
"#anton-cheat-host .shell{position:fixed;z-index:3000;right:22px;bottom:22px;width:min(var(--panel-w,520px),calc(100vw - 44px));height:min(var(--panel-h,680px),calc(100vh - 44px));max-height:calc(100vh - 16px);display:flex;flex-direction:column;pointer-events:auto;background-color:var(--bg-a,var(--bg));background-image:linear-gradient(180deg,rgba(255,255,255,.05),transparent 30%),linear-gradient(180deg,var(--bg-a,var(--bg)),var(--bg2-a,var(--bg2)));border:1px solid var(--line2);border-radius:calc(var(--radius) + 4px);box-shadow:0 32px 80px -18px rgba(0,0,0,.75),0 1px 0 rgba(255,255,255,.12) inset,0 0 0 1px rgba(0,0,0,.35);overflow:hidden;transform:translateY(14px) translateZ(0) scale(.985);opacity:0;visibility:hidden;transition:transform .28s cubic-bezier(.22,1.2,.36,1),opacity .2s ease,visibility .2s;isolation:isolate;pointer-events:none}",
"#anton-cheat-host .amethyst-root.open .shell{transform:translateZ(0);opacity:1;visibility:visible;pointer-events:auto}",
"#anton-cheat-host .no-blur .shell{backdrop-filter:none;-webkit-backdrop-filter:none;background:linear-gradient(180deg,var(--bg-a,var(--bg)),var(--bg2-a,var(--bg2)))}",
"#anton-cheat-host .no-blur .orb{backdrop-filter:none;-webkit-backdrop-filter:none}",
"#anton-cheat-host .amethyst-root.solid .shell{backdrop-filter:none;-webkit-backdrop-filter:none}",
"#anton-cheat-host .no-shadow .shell{box-shadow:none}",
"#anton-cheat-host .no-anim *{transition:none!important;animation:none!important}",
"#anton-cheat-host .shell::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(460px 170px at 82% -8%,var(--accent-soft),transparent 70%);opacity:.85}",
"#anton-cheat-host .rainbow .shell{animation:am-rainbow 7s linear infinite}",
"@keyframes am-rainbow{0%,100%{box-shadow:0 32px 80px -18px rgba(0,0,0,.75),0 0 0 1px rgba(177,140,255,.35)}25%{box-shadow:0 32px 80px -18px rgba(0,0,0,.75),0 0 0 1px rgba(94,234,212,.4)}50%{box-shadow:0 32px 80px -18px rgba(0,0,0,.75),0 0 0 1px rgba(255,209,102,.4)}75%{box-shadow:0 32px 80px -18px rgba(0,0,0,.75),0 0 0 1px rgba(255,143,171,.4)}}",
"#anton-cheat-host .scanlines .shell::after{content:'';position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:repeating-linear-gradient(180deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px);mix-blend-mode:overlay;opacity:.6}",
"#anton-cheat-host .shell.dragging{transition:none;cursor:grabbing}",
"#anton-cheat-host .resize-grip{width:26px;height:26px;border-radius:7px;display:grid;place-items:center;color:var(--sub);border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 6%,transparent);opacity:.85;cursor:nwse-resize;touch-action:none;flex:0 0 auto;transition:opacity .15s,background .15s,color .15s,border-color .15s}",
"#anton-cheat-host .resize-grip:hover,#anton-cheat-host .resize-grip:active{opacity:1;background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent)}",
"#anton-cheat-host .resize-grip .ic,#anton-cheat-host .resize-grip svg{width:14px;height:14px;pointer-events:none}",
"#anton-cheat-host .shell.resizing{transition:none}",
"#anton-cheat-host .shell-head{position:relative;display:flex;align-items:center;gap:9px;padding:11px 12px 9px 14px;border-bottom:1px solid var(--line);flex:0 0 auto;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}",
"#anton-cheat-host .brand{display:flex;align-items:center;gap:8px;min-width:0;cursor:grab;user-select:none}",
"#anton-cheat-host .brand .mark{width:26px;height:26px;color:var(--accent);display:grid;place-items:center;border-radius:8px;background:linear-gradient(160deg,var(--accent-soft),transparent 68%);border:1px solid var(--accent-line);box-shadow:0 0 18px -6px var(--accent)}",
"#anton-cheat-host .brand .mark svg{width:17px;height:17px}",
"#anton-cheat-host .brand .name{font-size:11px;font-weight:680;letter-spacing:.22em;color:var(--fg)}",
"#anton-cheat-host .brand .name em{font-style:normal;color:var(--accent)}",
"#anton-cheat-host .brand .tag{display:block;font-size:8.5px;letter-spacing:.16em;color:var(--sub);font-weight:560;text-transform:uppercase;margin-top:1px}",
"#anton-cheat-host .head-spacer{flex:1}",
"#anton-cheat-host .status-chip{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px 0 7px;border-radius:999px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 6%,transparent);font-size:10px;color:var(--sub);letter-spacing:.04em;white-space:nowrap}",
"#anton-cheat-host .status-chip b{color:var(--fg);font-weight:600}",
"#anton-cheat-host .status-chip .dot{width:5px;height:5px;border-radius:50%;background:var(--accent2);box-shadow:0 0 8px var(--accent2)}",
"#anton-cheat-host .status-chip.warn .dot{background:#ffd166;box-shadow:0 0 8px #ffd166}",
"#anton-cheat-host .icon-btn{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:var(--sub);border:1px solid transparent;transition:background .16s,border-color .16s,color .16s;flex:0 0 auto}",
"#anton-cheat-host .icon-btn:hover{background:color-mix(in srgb,var(--fg) 9%,transparent);border-color:var(--line2);color:var(--fg)}",
"#anton-cheat-host .icon-btn:active{transform:scale(.94)}",
"#anton-cheat-host .icon-btn .ic{width:15px;height:15px;display:grid;place-items:center;transition:transform .2s}",
"#anton-cheat-host .icon-btn .ic svg{width:15px;height:15px}",
"#anton-cheat-host .icon-btn.accent{color:var(--accent)}",
"#anton-cheat-host .amethyst-root.amin .min-toggle .ic{transform:rotate(180deg)}",
"#anton-cheat-host .amethyst-root.amin .shell{height:auto!important;min-height:0}",
"#anton-cheat-host .amethyst-root.amin .shell-body,#anton-cheat-host .amethyst-root.amin .shell-foot{display:none!important}",
"#anton-cheat-host .amethyst-root.amin .shell-head{border-bottom:0}",
"#anton-cheat-host .shell-body{display:flex;flex:1;min-height:0}",
"#anton-cheat-host .rail{width:var(--rail-w);flex:0 0 var(--rail-w);display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 7px;border-right:1px solid var(--line);background:linear-gradient(180deg,color-mix(in srgb,var(--fg) 4%,transparent),transparent)}",
"#anton-cheat-host .rail-tab{position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 0 6px;border-radius:10px;color:color-mix(in srgb,var(--fg) 72%,transparent);transition:color .16s,background .16s}",
"#anton-cheat-host .rail-tab .ic{width:19px;height:19px;display:grid;place-items:center}",
"#anton-cheat-host .rail-tab .ic svg{width:19px;height:19px}",
"#anton-cheat-host .rail-tab span.lbl{font-size:8.5px;letter-spacing:.12em;text-transform:uppercase;font-weight:640}",
"#anton-cheat-host .rail-tab:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 8%,transparent)}",
"#anton-cheat-host .rail-tab.active{color:var(--accent);background:linear-gradient(90deg,var(--accent-soft),transparent 90%);font-weight:600}",
"#anton-cheat-host .rail-tab.active::before{content:'';position:absolute;left:-7px;top:9px;bottom:9px;width:2px;border-radius:2px;background:var(--accent);box-shadow:0 0 10px var(--accent)}",
"#anton-cheat-host .rail-tab.active .ic{filter:drop-shadow(0 0 6px var(--accent-soft))}",
"#anton-cheat-host .rail-foot{margin-top:auto;display:flex;flex-direction:column;align-items:center;gap:5px;padding-top:10px}",
"#anton-cheat-host .rail-foot .mini{font-size:8px;color:var(--sub);opacity:.7;letter-spacing:.08em}",
"#anton-cheat-host .content{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}",
"#anton-cheat-host .content-head{padding:12px 15px 9px;flex:0 0 auto}",
"#anton-cheat-host .content-title{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:650;letter-spacing:-.01em;color:var(--fg)}",
"#anton-cheat-host .content-title small{font-size:9px;font-weight:560;letter-spacing:.14em;text-transform:uppercase;color:var(--sub);background:color-mix(in srgb,var(--fg) 7%,transparent);border:1px solid var(--line2);padding:2px 6px;border-radius:5px}",
"#anton-cheat-host .search{position:relative;margin-top:9px}",
"#anton-cheat-host .search input{width:100%;height:30px;border-radius:8px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 6%,transparent);padding:0 28px 0 28px;font-size:11.5px;outline:none;transition:border-color .16s,box-shadow .16s}",
"#anton-cheat-host .search input::placeholder{color:var(--sub);opacity:.85}",
"#anton-cheat-host .search input:focus{border-color:var(--accent-line);box-shadow:0 0 0 3px var(--accent-soft)}",
"#anton-cheat-host .search .s-ico{position:absolute;left:9px;top:8px;color:var(--sub);display:grid;place-items:center}",
"#anton-cheat-host .search .s-ico svg{width:13px;height:13px}",
"#anton-cheat-host .quick-row{display:flex;align-items:center;gap:5px;margin-top:8px;flex-wrap:wrap}",
"#anton-cheat-host .no-quick .quick-row{display:none}",
"#anton-cheat-host .quick-btn{height:26px;padding:0 9px;border-radius:7px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 7%,transparent);color:color-mix(in srgb,var(--fg) 86%,transparent);font-size:10px;font-weight:560;letter-spacing:.02em;display:inline-flex;align-items:center;gap:5px;transition:all .16s;white-space:nowrap}",
"#anton-cheat-host .quick-btn .ic svg{width:12px;height:12px}",
"#anton-cheat-host .quick-btn:hover{border-color:var(--accent-line);color:var(--fg);background:var(--accent-soft)}",
"#anton-cheat-host .quick-btn.on{border-color:var(--accent-line);background:color-mix(in srgb,var(--accent) 28%,transparent);color:var(--fg);font-weight:650}",
"#anton-cheat-host .quick-btn.primary{border-color:var(--accent-line);background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 38%,transparent),color-mix(in srgb,var(--accent) 20%,transparent));color:#fff;font-weight:650;box-shadow:0 5px 16px -9px var(--accent)}",
"#anton-cheat-host .quick-btn.speed{font-family:var(--mono);font-size:9.5px}",
"#anton-cheat-host .content-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:2px 15px 18px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fg) 22%,transparent) transparent}",
"#anton-cheat-host .content-body::-webkit-scrollbar{width:6px}",
"#anton-cheat-host .content-body::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg) 20%,transparent);border-radius:6px}",
"#anton-cheat-host .content-body::-webkit-scrollbar-track{background:transparent}",
"#anton-cheat-host .shell-foot{flex:0 0 auto;display:flex;align-items:center;gap:7px;padding:7px 12px;border-top:1px solid var(--line);background:color-mix(in srgb,var(--fg) 3%,transparent)}",
"#anton-cheat-host .foot-chip{display:inline-flex;align-items:center;gap:5px;height:23px;padding:0 8px;border-radius:7px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 5%,transparent);font-size:9.5px;color:var(--sub);letter-spacing:.03em;white-space:nowrap}",
"#anton-cheat-host .foot-chip b{color:var(--fg);font-weight:620}",
"#anton-cheat-host .foot-chip.warn b{color:#ffd166}",
"#anton-cheat-host .foot-spacer{flex:1}",
"#anton-cheat-host .mini-btn{height:23px;padding:0 8px;border-radius:7px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 5%,transparent);font-size:9.5px;color:var(--sub);letter-spacing:.03em;display:inline-flex;align-items:center;gap:4px;transition:all .16s}",
"#anton-cheat-host .mini-btn:hover{color:var(--fg);border-color:var(--accent-line);background:var(--accent-soft)}",
"#anton-cheat-host .rail-labels-off .rail-tab span.lbl{display:none}",
"#anton-cheat-host .section{margin:13px 0 4px;display:flex;align-items:center;gap:7px;font-size:8.5px;letter-spacing:.17em;text-transform:uppercase;color:var(--sub);font-weight:650}",
"#anton-cheat-host .section::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,var(--line2),transparent)}",
"#anton-cheat-host .row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid color-mix(in srgb,var(--fg) 7%,transparent);min-height:42px}",
"#anton-cheat-host .row:last-child{border-bottom:0}",
"#anton-cheat-host .row .rmain{flex:1;min-width:0}",
"#anton-cheat-host .row .rlabel{font-size:11.5px;font-weight:540;color:var(--fg);line-height:1.3}",
"#anton-cheat-host .row .rdesc{font-size:9.5px;color:var(--sub);line-height:1.35;margin-top:2px;opacity:.9}",
"#anton-cheat-host .row .rvalue{font-family:var(--mono);font-size:10.5px;color:var(--accent);white-space:nowrap}",
"#anton-cheat-host .row.tight{padding:5px 0;min-height:32px}",
"#anton-cheat-host .row.disabled{opacity:.4;pointer-events:none}",
"#anton-cheat-host .sw{position:relative;width:38px;height:21px;border-radius:999px;background:color-mix(in srgb,var(--fg) 15%,transparent);border:1px solid var(--line2);flex:0 0 auto;transition:background .2s,border-color .2s,box-shadow .2s}",
"#anton-cheat-host .sw::after{content:'';position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.45);transition:transform .22s cubic-bezier(.3,1.4,.4,1),background .2s}",
"#anton-cheat-host .sw.on{background:color-mix(in srgb,var(--accent) 46%,transparent);border-color:var(--accent-line);box-shadow:0 0 14px -4px var(--accent)}",
"#anton-cheat-host .sw.on::after{transform:translateX(17px);background:var(--accent)}",
"#anton-cheat-host .seg{display:inline-flex;padding:2px;border-radius:8px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 5%,transparent);gap:1px;flex:0 0 auto}",
"#anton-cheat-host .seg button{height:22px;padding:0 8px;border-radius:6px;font-size:9.5px;color:color-mix(in srgb,var(--fg) 74%,transparent);letter-spacing:.03em;transition:all .15s}",
"#anton-cheat-host .seg button:hover{color:var(--fg)}",
"#anton-cheat-host .seg button.on{background:color-mix(in srgb,var(--accent) 32%,transparent);color:var(--fg);border:1px solid var(--accent-line);font-weight:650}",
"#anton-cheat-host .field{height:28px;border-radius:7px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 8%,transparent);padding:0 8px;font-family:var(--mono);font-size:10.5px;width:92px;text-align:right;outline:none;transition:border-color .16s,box-shadow .16s;flex:0 0 auto}",
"#anton-cheat-host .field:focus{border-color:var(--accent-line);box-shadow:0 0 0 3px var(--accent-soft)}",
"#anton-cheat-host .field.wide{width:170px;text-align:left}",
"#anton-cheat-host .field.room{width:150px;text-align:left;text-transform:lowercase}",
"#anton-cheat-host .select{height:27px;border-radius:7px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 8%,transparent);color:var(--fg);padding:0 6px;font-size:10.5px;outline:none;flex:0 0 auto}",
"#anton-cheat-host .select option{background:#1a1426;color:#f8f4ff}",
"#anton-cheat-host .btn{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 8%,transparent);color:var(--fg);font-size:11px;font-weight:540;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:all .16s;letter-spacing:.01em}",
"#anton-cheat-host .btn .ic{display:grid;place-items:center}",
"#anton-cheat-host .btn .ic svg{width:14px;height:14px}",
"#anton-cheat-host .btn:hover{border-color:var(--accent-line);background:var(--accent-soft);color:var(--fg)}",
"#anton-cheat-host .btn:active{transform:scale(.975)}",
"#anton-cheat-host .btn.primary{background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 42%,transparent),color-mix(in srgb,var(--accent) 22%,transparent));border-color:var(--accent-line);color:#fff;box-shadow:0 6px 20px -10px var(--accent),0 1px 0 rgba(255,255,255,.2) inset;font-weight:600}",
"#anton-cheat-host .btn.primary:hover{filter:brightness(1.12)}",
"#anton-cheat-host .btn.warn{color:#ffb4a0;border-color:rgba(255,150,130,.4);background:rgba(255,150,130,.09)}",
"#anton-cheat-host .btn.danger{color:#ff9b95;border-color:rgba(255,120,110,.4);background:rgba(255,120,110,.09)}",
"#anton-cheat-host .btn.block{width:100%}",
"#anton-cheat-host .btn.sm{height:26px;padding:0 9px;font-size:10px}",
"#anton-cheat-host .btn[disabled]{opacity:.35;pointer-events:none}",
"#anton-cheat-host .hero{position:relative;padding:12px 12px 11px;border-radius:calc(var(--radius) - 2px);border:1px solid var(--accent-line);background:linear-gradient(160deg,var(--accent-soft),color-mix(in srgb,var(--fg) 4%,transparent) 55%),color-mix(in srgb,var(--fg) 3%,transparent);overflow:hidden;margin:4px 0 3px}",
"#anton-cheat-host .hero::before{content:'';position:absolute;left:0;top:14px;bottom:14px;width:2px;border-radius:2px;background:var(--accent);box-shadow:0 0 16px var(--accent);opacity:.85}",
"#anton-cheat-host .hero-top{display:flex;align-items:center;gap:6px;padding-left:6px}",
"#anton-cheat-host .pill{display:inline-flex;align-items:center;gap:5px;height:19px;padding:0 7px;border-radius:6px;background:color-mix(in srgb,var(--fg) 8%,transparent);border:1px solid var(--line2);font-size:8.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--sub);font-weight:620}",
"#anton-cheat-host .pulse-dot{width:4px;height:4px;border-radius:50%;background:var(--accent2);box-shadow:0 0 7px var(--accent2);animation:am-pulse 1.7s ease-in-out infinite}",
"@keyframes am-pulse{0%,100%{opacity:1}50%{opacity:.35}}",
"#anton-cheat-host .hero-page{margin-left:auto;font-family:var(--mono);font-size:9px;color:var(--sub);letter-spacing:.05em}",
"#anton-cheat-host .hero-title{font-size:13.5px;font-weight:650;letter-spacing:-.01em;margin-top:7px;padding-left:6px;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
"#anton-cheat-host .hero-sub{font-size:10px;color:var(--sub);margin-top:2px;padding-left:6px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
"#anton-cheat-host .hero-answer{margin-top:10px;padding:9px 8px 8px 10px;border-radius:9px;background:color-mix(in srgb,var(--fg) 6%,transparent);border:1px solid var(--line2);position:relative}",
"#anton-cheat-host .hero-answer-label{position:absolute;top:-6px;left:8px;font-size:7.5px;letter-spacing:.18em;font-weight:700;color:var(--accent);background:var(--bg);padding:0 4px;border-radius:3px}",
"#anton-cheat-host .hero-answer-text{font-size:13px;line-height:1.5;color:var(--answer);white-space:pre-wrap;word-break:break-word;padding-right:52px;max-height:20vh;overflow:auto;scrollbar-width:none}",
"#anton-cheat-host .hero-answer-text::-webkit-scrollbar{display:none}",
"#anton-cheat-host .hero.large .hero-answer-text{font-size:16px}",
"#anton-cheat-host .hero.mono .hero-answer-text{font-family:var(--mono);letter-spacing:.01em;font-size:12px}",
"#anton-cheat-host .hero.glow .hero-answer-text{text-shadow:0 0 22px var(--accent-soft)}",
"#anton-cheat-host .hero-answer-text.blurred{filter:blur(7px);cursor:pointer}",
"#anton-cheat-host .hero-copy,#anton-cheat-host .hero-speak{position:absolute;bottom:5px;width:26px;height:26px;border-radius:6px;background:color-mix(in srgb,var(--fg) 7%,transparent);border:1px solid var(--line2);color:var(--sub)}",
"#anton-cheat-host .hero-copy{right:6px}",
"#anton-cheat-host .hero-speak{right:35px}",
"#anton-cheat-host .hero-copy .ic svg,#anton-cheat-host .hero-speak .ic svg{width:12px;height:12px}",
"#anton-cheat-host .hero-note{margin-top:6px;font-size:9px;color:var(--sub);opacity:.85;padding-left:6px}",
"#anton-cheat-host .action-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0 3px}",
"#anton-cheat-host .action-grid .btn{height:34px;padding:0 6px;font-size:10.5px}",
"#anton-cheat-host .action-grid .btn.span2{grid-column:span 2}",
"#anton-cheat-host .pilot-strip{display:flex;align-items:center;gap:7px;margin:9px 0 3px;padding:8px 9px;border-radius:9px;border:1px solid var(--line2);background:color-mix(in srgb,var(--fg) 5%,transparent)}",
"#anton-cheat-host .pilot-strip .ps-label{flex:1;font-size:10px;color:var(--sub)}",
"#anton-cheat-host .pilot-strip .ps-label b{color:var(--fg);font-weight:600}",
"#anton-cheat-host .pilot-dot{width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 9px var(--accent)}",
"#anton-cheat-host .pilot-strip.idle .pilot-dot{background:var(--sub);box-shadow:none;opacity:.5}",
"#anton-cheat-host .meta-line{font-family:var(--mono);font-size:9px;color:var(--sub);margin-top:7px;letter-spacing:.02em}",
"#anton-cheat-host .steps{font-family:var(--mono);font-size:9.5px;color:var(--sub);line-height:1.55;white-space:pre-wrap;margin:5px 0 2px;padding:7px 9px;border-radius:7px;background:color-mix(in srgb,var(--fg) 5%,transparent);border:1px solid var(--line);max-height:96px;overflow:auto}",
"#anton-cheat-host .progress-wrap{margin-top:8px}",
"#anton-cheat-host .progress-top{display:flex;align-items:center;justify-content:space-between;font-family:var(--mono);font-size:9px;color:var(--sub);margin-bottom:4px}",
"#anton-cheat-host .progress-top b{color:var(--accent);font-weight:600}",
"#anton-cheat-host .progress-track{height:4px;border-radius:4px;background:color-mix(in srgb,var(--fg) 10%,transparent);overflow:hidden}",
"#anton-cheat-host .progress-fill{height:100%;width:0%;border-radius:4px;background:linear-gradient(90deg,var(--accent2),var(--accent));box-shadow:0 0 10px var(--accent-soft);transition:width .35s ease}",
"#anton-cheat-host .stat-line{font-family:var(--mono);font-size:9px;color:var(--sub);margin-top:6px;opacity:.9}",
"#anton-cheat-host .empty-line{font-size:10.5px;color:var(--sub);opacity:.75;padding:14px 2px;text-align:center;line-height:1.5}",
"#anton-cheat-host .empty{padding:26px 14px;text-align:center;color:var(--sub)}",
"#anton-cheat-host .empty .big{font-size:12px;color:var(--fg);font-weight:600;margin-bottom:4px}",
"#anton-cheat-host .empty .small{font-size:10px;opacity:.8;line-height:1.5}",
"#anton-cheat-host .game-hud{position:fixed;top:14px;left:14px;padding:5px 9px;border-radius:7px;border:1px solid var(--line2);background:color-mix(in srgb,var(--bg) 88%,transparent);font-family:var(--mono);font-size:10px;color:var(--fg);z-index:5;pointer-events:none;letter-spacing:.02em;backdrop-filter:blur(8px)}",
"#anton-cheat-host .log-row{display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid color-mix(in srgb,var(--fg) 7%,transparent);font-size:10px}",
"#anton-cheat-host .log-time{font-family:var(--mono);font-size:9px;color:var(--sub);opacity:.7;width:34px}",
"#anton-cheat-host .log-name{flex:1;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
"#anton-cheat-host .log-value{font-family:var(--mono);color:var(--accent);font-weight:600}",
"#anton-cheat-host .hist-row{display:flex;gap:8px;align-items:center;padding:6px 7px;border-radius:7px;border:1px solid transparent;font-size:10px;cursor:pointer;transition:background .15s,border-color .15s}",
"#anton-cheat-host .hist-row:hover{background:color-mix(in srgb,var(--fg) 6%,transparent);border-color:var(--line)}",
"#anton-cheat-host .hist-trainer{font-family:var(--mono);font-size:8.5px;color:var(--accent);text-transform:uppercase;letter-spacing:.04em;flex:0 0 auto;max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
"#anton-cheat-host .hist-answer{flex:1;min-width:0;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10px;opacity:.92}",
"#anton-cheat-host .loot-row{display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid color-mix(in srgb,var(--fg) 6%,transparent);font-size:9.5px}",
"#anton-cheat-host .loot-name{flex:1;font-family:var(--mono);color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:rtl;text-align:left}",
"#anton-cheat-host .loot-value{font-family:var(--mono);color:var(--accent);font-weight:600}",
"#anton-cheat-host .theme-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0 2px}",
"#anton-cheat-host .theme-card{position:relative;height:44px;border-radius:8px;border:1px solid var(--line2);overflow:hidden;background:var(--tc-bg);transition:border-color .16s,transform .16s}",
"#anton-cheat-host .theme-card:hover{transform:translateY(-1px)}",
"#anton-cheat-host .theme-card.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent-line)}",
"#anton-cheat-host .theme-card .swatch{position:absolute;left:6px;top:6px;width:14px;height:14px;border-radius:4px;background:var(--tc-acc)}",
"#anton-cheat-host .theme-card .tc-name{position:absolute;left:6px;bottom:5px;font-size:8px;letter-spacing:.08em;text-transform:uppercase;color:var(--tc-fg);font-weight:600}",
"#anton-cheat-host .theme-card .bar{position:absolute;right:6px;top:6px;bottom:6px;width:2px;border-radius:2px;background:var(--tc-acc);opacity:.6}",
"#anton-cheat-host .accent-row{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 2px}",
"#anton-cheat-host .accent-sw{width:22px;height:22px;border-radius:50%;border:1px solid rgba(128,128,128,.4);position:relative;transition:transform .15s}",
"#anton-cheat-host .accent-sw:hover{transform:scale(1.12)}",
"#anton-cheat-host .accent-sw.on::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:1.5px solid var(--accent)}",
"#anton-cheat-host .chip-row{display:flex;gap:5px;flex-wrap:wrap;margin:6px 0 2px}",
"#anton-cheat-host .chip{height:23px;padding:0 8px;border-radius:6px;border:1px solid var(--line2);font-size:9.5px;color:var(--sub);background:color-mix(in srgb,var(--fg) 5%,transparent);display:inline-flex;align-items:center;gap:4px}",
"#anton-cheat-host .chip:hover{border-color:var(--accent-line);color:var(--fg)}",
"#anton-cheat-host .chip.on{border-color:var(--accent-line);color:var(--fg);background:var(--accent-soft)}",
"#anton-cheat-host .chip b{color:var(--accent);font-weight:600}",
"#anton-cheat-host .orb{position:fixed;z-index:3300;width:var(--bubble-size,34px);height:var(--bubble-size,34px);border-radius:50%;pointer-events:auto;right:14px;bottom:96px;display:grid;place-items:center;z-index:2147483300;border:1px solid rgba(255,255,255,.2);background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.18),transparent 46%),rgba(16,12,24,.78);box-shadow:0 6px 22px -8px rgba(0,0,0,.8),0 0 0 1px rgba(0,0,0,.35);backdrop-filter:blur(10px) saturate(1.2);-webkit-backdrop-filter:blur(10px);opacity:var(--bubble-a,.45);transition:opacity .2s,transform .2s;cursor:pointer;touch-action:none;overflow:visible}",
"#anton-cheat-host .orb::before{content:'';width:calc(var(--bubble-size,34px) * .34);height:calc(var(--bubble-size,34px) * .34);background:linear-gradient(145deg,var(--accent2),var(--accent));transform:rotate(45deg) scaleY(.82);border-radius:2px;box-shadow:0 0 12px var(--accent-soft);opacity:.95;transition:transform .2s}",
"#anton-cheat-host .orb:hover{opacity:1;transform:scale(1.06)}",
"#anton-cheat-host .orb:active{transform:scale(.94)}",
"#anton-cheat-host .orb.bubble-label{width:auto;min-width:var(--bubble-size,34px);border-radius:999px;padding:0 9px}",
"#anton-cheat-host .orb.bubble-label::before{display:none}",
"#anton-cheat-host .orb .bubble-text{display:none;font-size:10px;font-weight:600;letter-spacing:.12em;color:var(--fg)}",
"#anton-cheat-host .orb.bubble-label .bubble-text{display:block}",
"#anton-cheat-host .orb.loot-badge::after{content:attr(data-loot);position:absolute;top:-3px;right:-3px;width:12px;height:12px;border-radius:50%;background:var(--accent2);color:#08060c;font-size:8px;display:grid;place-items:center;font-weight:800;box-shadow:0 0 8px var(--accent2)}",
"#anton-cheat-host .orbit-ring{position:absolute;inset:-3px;border-radius:50%;border:1px solid var(--accent-line);opacity:0;transition:opacity .2s}",
"#anton-cheat-host .orb:hover .orbit-ring{opacity:.8;animation:am-orbit-spin 6s linear infinite}",
"@keyframes am-orbit-spin{to{transform:rotate(360deg)}}",
"#anton-cheat-host .orb.hidden-bubble{opacity:.1!important}",
"#anton-cheat-host .hl-layer{position:fixed;inset:0;pointer-events:none;z-index:1;overflow:hidden}",
"#anton-cheat-host .hl-box{position:fixed;border-radius:9px;border:1.5px solid var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);box-shadow:0 0 0 1px rgba(0,0,0,.4),0 0 22px -4px var(--accent);pointer-events:none;transition:left .18s ease,top .18s ease,width .18s ease,height .18s ease;animation:am-mark-in .24s cubic-bezier(.2,1.3,.4,1)}",
"#anton-cheat-host .hl-box.key{border-color:var(--accent2);background:color-mix(in srgb,var(--accent2) 12%,transparent);box-shadow:0 0 0 1px rgba(0,0,0,.4),0 0 20px -4px var(--accent2)}",
"#anton-cheat-host .hl-box .hl-ring{position:absolute;inset:-1px;border-radius:inherit;border:1px solid currentColor;opacity:0}",
"#anton-cheat-host .hl-box.pulse .hl-ring{animation:am-ring 2.1s ease-out infinite;color:var(--accent)}",
"#anton-cheat-host .hl-box.key.pulse .hl-ring{color:var(--accent2)}",
"@keyframes am-ring{0%{opacity:.7;transform:scale(1)}100%{opacity:0;transform:scale(1.12)}}",
"@keyframes am-mark-in{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}",
"#anton-cheat-host .hl-num{position:absolute;top:-7px;left:-7px;min-width:15px;height:15px;padding:0 3px;border-radius:5px;background:var(--accent);color:#0a0810;font:700 8.5px/15px var(--mono);text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.5)}",
"#anton-cheat-host .hl-box.key .hl-num{background:var(--accent2)}",
"#anton-cheat-host .beacon-layer{position:fixed;inset:0;pointer-events:none;z-index:2}",
"#anton-cheat-host .beacon{position:fixed;transform:translate(-50%,-100%);display:flex;align-items:center;gap:5px;padding:4px 7px;border-radius:6px;background:color-mix(in srgb,var(--bg) 90%,transparent);border:1px solid var(--accent-line);color:var(--fg);font-size:9px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.5);animation:am-beacon-bob 2.6s ease-in-out infinite}",
"#anton-cheat-host .beacon-dot{width:4px;height:4px;border-radius:50%;background:var(--accent);box-shadow:0 0 8px var(--accent)}",
"#anton-cheat-host .beacon-label{max-width:150px;overflow:hidden;text-overflow:ellipsis}",
"@keyframes am-beacon-bob{0%,100%{margin-top:0}50%{margin-top:-4px}}",
"#anton-cheat-host .toast{position:fixed;z-index:3400;left:50%;bottom:96px;transform:translate(-50%,8px);padding:8px 13px;border-radius:9px;border:1px solid var(--line2);background:color-mix(in srgb,var(--bg) 94%,#000);color:var(--fg);font-size:11px;opacity:0;pointer-events:none;transition:opacity .2s,transform .25s cubic-bezier(.2,1.2,.4,1);box-shadow:0 12px 32px -12px rgba(0,0,0,.9);max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
"#anton-cheat-host .toast.show{opacity:1;transform:translate(-50%,0)}",
"#anton-cheat-host .confetti{position:fixed;inset:0;pointer-events:none;z-index:3350}",
"#anton-cheat-host .dim{position:fixed;inset:0;pointer-events:none;z-index:2400;background:#050409;display:none}",
"#anton-cheat-host.is-hidden{display:none!important}",
"#anton-cheat-host .amethyst-root.reduced-transparency .shell{backdrop-filter:none;-webkit-backdrop-filter:none;background:var(--bg)}",
"#anton-cheat-host .density-compact .row{padding:5px 0;min-height:34px}",
"#anton-cheat-host .density-compact .row .rdesc{display:none}",
"#anton-cheat-host .is-hidden{display:none!important}",
"#anton-cheat-host .ghost .shell{visibility:hidden!important;opacity:0!important;pointer-events:none!important}",
"#anton-cheat-host .ghost .orb{opacity:.07!important;transform:scale(.7)}",
"#anton-cheat-host .ghost .orb::before{opacity:.3}",
"#anton-cheat-host .ghost .orb:hover{opacity:.18!important}",
"@media (max-width:760px){#anton-cheat-host .shell{left:8px;right:8px;top:auto;bottom:8px;width:auto;height:min(var(--panel-h,720px),calc(100dvh - 16px));max-height:calc(100dvh - 16px);border-radius:16px}#anton-cheat-host .shell-body{flex-direction:column}#anton-cheat-host .rail{width:100%;flex:0 0 auto;flex-direction:row;border-right:0;border-bottom:1px solid var(--line);padding:4px 6px;gap:1px;overflow-x:auto;scrollbar-width:none}#anton-cheat-host .rail::-webkit-scrollbar{display:none}#anton-cheat-host .rail-tab{flex:1 1 0;min-width:0;padding:7px 2px 6px}#anton-cheat-host .rail-tab .lbl{font-size:8.5px;letter-spacing:.02em}#anton-cheat-host .rail-tab .ic,#anton-cheat-host .rail-tab svg{width:17px;height:17px}#anton-cheat-host .rail-tab.active::before{left:8px;right:8px;top:auto;bottom:-4px;width:auto;height:2px}#anton-cheat-host .rail-foot{display:none}#anton-cheat-host .content-body{padding:2px 12px 16px}#anton-cheat-host .action-grid{grid-template-columns:repeat(2,1fr)}#anton-cheat-host .toast{bottom:calc(18px + min(var(--panel-h,720px),calc(100dvh - 16px)))}#anton-cheat-host .game-hud{top:8px;left:8px}#anton-cheat-host .hero-answer-text{max-height:16vh}#anton-cheat-host .quick-row{gap:4px}#anton-cheat-host .quick-btn{height:25px;padding:0 8px;font-size:9.5px}}",
"@media (max-width:420px){#anton-cheat-host .quick-btn{padding:0 7px}#anton-cheat-host .quick-btn span.q-full{display:none}}",
"@media (prefers-reduced-motion:reduce){#anton-cheat-host *{animation-duration:.001s!important;transition-duration:.001s!important}}",
"html.amethyst-page-accent ::selection{background:var(--accent-soft);color:var(--fg)}",
"html.amethyst-captured #anton-cheat-host .shell,html.amethyst-captured #anton-cheat-host .orb,html.amethyst-captured #anton-cheat-host .toast,html.amethyst-captured #anton-cheat-host .hl-box,html.amethyst-captured #anton-cheat-host .beacon{display:none!important}"
  ].join("\n").split("#anton-cheat-host").join(":host");
}

// ---- 80-ui.js ----
/* ---------- shell ---------- */

var TAB_META = {
  lesson: { title: "Lesson", sub: "live answer key", icon: "lesson" },
  games: { title: "Games", sub: "scores & hooks", icon: "games" },
  tools: { title: "Tools", sub: "autopilot & dom", icon: "tools" },
  style: { title: "Style", sub: "panel & page", icon: "style" },
  loot: { title: "Loot", sub: "coins & unlocks", icon: "loot" },
  more: { title: "More", sub: "network & system", icon: "more" }
};

function buildUi() {
  if (document.getElementById(HOST_ID)) {
    host = document.getElementById(HOST_ID);
    root = host.shadowRoot && host.shadowRoot.querySelector(".amethyst-root");
    return !!root;
  }
  host = document.createElement("div");
  host.id = HOST_ID;
  var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : null;
  if (!shadow) return false;
  var style = document.createElement("style");
  style.textContent = panelCss();
  shadow.appendChild(style);

  root = h("div", "amethyst-root");
  shadow.appendChild(root);

  var shell = h("div", "shell");
  root.appendChild(shell);

  var head = h("div", "shell-head");
  var brand = h("div", "brand");
  var mark = h("div", "mark");
  mark.innerHTML = ICONS.logo;
  var brandText = h("div", "brand-txt");
  var name = h("div", "name");
  name.innerHTML = "AMETHYST<em> //</em>";
  var tag = h("div", "tag", "anton");
  brandText.appendChild(name);
  brandText.appendChild(tag);
  brand.appendChild(mark);
  brand.appendChild(brandText);
  head.appendChild(brand);

  var spacer = h("div", "head-spacer");
  head.appendChild(spacer);

  var status = h("span", "status-chip");
  status.innerHTML = '<span class="dot"></span><b data-role="status-text">waiting</b>';
  head.appendChild(status);

  var minBtn = h("button", "icon-btn min-toggle");
  minBtn.innerHTML = icon("chevron");
  minBtn.title = "collapse / expand";
  head.appendChild(minBtn);

  var ghostBtn = h("button", "icon-btn");
  ghostBtn.innerHTML = icon("hide");
  ghostBtn.title = "ghost mode (double-tap bubble)";
  head.appendChild(ghostBtn);

  var closeBtn = h("button", "icon-btn");
  closeBtn.innerHTML = '<span class="ic"><svg viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>';
  closeBtn.title = "close";
  head.appendChild(closeBtn);
  shell.appendChild(head);

  var body = h("div", "shell-body");
  var rail = h("nav", "rail");
  var order = ["lesson", "games", "tools", "style", "loot", "more"];
  for (var i = 0; i < order.length; i++) {
    var id = order[i];
    var meta = TAB_META[id];
    var tab = h("button", "rail-tab" + (id === state.tab ? " active" : ""));
    tab.setAttribute("data-tab", id);
    tab.innerHTML = icon(meta.icon) + '<span class="lbl">' + meta.title + "</span>";
    rail.appendChild(tab);
  }
  var railFoot = h("div", "rail-foot");
  railFoot.innerHTML = '<span class="mini">v' + VERSION + "</span>";
  rail.appendChild(railFoot);
  body.appendChild(rail);

  var content = h("section", "content");
  var contentHead = h("div", "content-head");
  var contentTitle = h("div", "content-title");
  var tspan = h("span", "ct-text", "Lesson");
  contentTitle.appendChild(tspan);
  var csub = h("small", "ct-sub", "live");
  contentTitle.appendChild(csub);
  contentHead.appendChild(contentTitle);
  var search = h("div", "search");
  search.innerHTML = '<span class="s-ico"><svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.2" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>';
  var searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.placeholder = "search controls";
  searchInput.setAttribute("spellcheck", "false");
  search.appendChild(searchInput);
  contentHead.appendChild(search);

  var quick = h("div", "quick-row");
  quick.setAttribute("data-role", "quick-row");
  contentHead.appendChild(quick);
  content.appendChild(contentHead);

  var scroll = h("div", "content-body");
  content.appendChild(scroll);
  body.appendChild(content);
  shell.appendChild(body);

  var foot = h("div", "shell-foot");
  var progressChip = h("span", "foot-chip");
  progressChip.setAttribute("data-role", "progress-chip");
  progressChip.innerHTML = "0%";
  foot.appendChild(progressChip);
  var pilotChip = h("span", "foot-chip warn");
  pilotChip.setAttribute("data-role", "pilot-chip");
  pilotChip.innerHTML = "<b>hold</b>";
  foot.appendChild(pilotChip);
  var clockChip = h("span", "foot-chip");
  clockChip.setAttribute("data-role", "clock");
  clockChip.textContent = "--:--";
  foot.appendChild(clockChip);
  var footSpacer = h("div", "foot-spacer");
  foot.appendChild(footSpacer);
  var grip = h("div", "resize-grip");
  grip.innerHTML = icon("resize");
  grip.title = "drag to resize panel";
  foot.appendChild(grip);
  var panicBtn = h("button", "mini-btn", "ghost");
  panicBtn.title = "hide panel, triple-tap to restore";
  foot.appendChild(panicBtn);
  var hideBtn = h("button", "mini-btn", "hide");
  foot.appendChild(hideBtn);
  shell.appendChild(foot);

  var orb = h("div", "orb");
  orb.innerHTML = '<span class="orbit-ring"></span><span class="bubble-text">§</span>';
  orb.setAttribute("data-role", "orb");
  orb.setAttribute("aria-label", "amethyst panel");
  root.appendChild(orb);

  var hl = h("div", "hl-layer");
  hl.setAttribute("data-role", "hl");
  root.appendChild(hl);

  var beacon = h("div", "beacon-layer");
  beacon.setAttribute("data-role", "beacon");
  root.appendChild(beacon);

  var confetti = document.createElement("canvas");
  confetti.className = "confetti";
  root.appendChild(confetti);

  var hud = h("div", "game-hud");
  hud.style.display = "none";
  root.appendChild(hud);

  var toastNode = h("div", "toast");
  root.appendChild(toastNode);

  var dim = h("div", "dim");
  root.appendChild(dim);

  document.documentElement.appendChild(host);

  els = {
    shell: shell, head: head, brand: brand, status: status,
    minBtn: minBtn, ghostBtn: ghostBtn, closeBtn: closeBtn, rail: rail,
    contentTitle: tspan, contentSub: csub, search: searchInput,
    quick: quick, scroll: scroll, foot: foot, progressChip: progressChip,
    pilotChip: pilotChip, clockChip: clockChip, grip: grip,
    panicBtn: panicBtn, hideBtn: hideBtn,
    orb: orb, hl: hl, beacon: beacon, confetti: confetti,
    hud: hud, toast: toastNode, dim: dim
  };

  var savedPos = loadJson(POS_KEY, null);
  if (savedPos && typeof savedPos.left === "number") {
    shell.style.left = savedPos.left + "px";
    shell.style.top = savedPos.top + "px";
    shell.style.right = "auto";
    shell.style.bottom = "auto";
  }

  /* rail */
  on(rail, "click", function (e) {
    var btn = e.target.closest(".rail-tab");
    if (!btn) return;
    setTab(btn.getAttribute("data-tab"));
  });

  /* window controls */
  on(closeBtn, "click", function () { closePanel(); });
  on(minBtn, "click", function () { toggleMin(); });
  on(ghostBtn, "click", function () { toggleGhost(); });
  on(panicBtn, "click", function () { toggleGhost(); });
  on(hideBtn, "click", function () { closePanel(); });

  /* quick actions */
  buildQuickBar();

  /* search */
  on(searchInput, "input", function () {
    state.query = searchInput.value.trim().toLowerCase();
    applySearch();
  });

  /* drag the whole head (buttons excluded) */
  makeDraggable(shell, head, POS_KEY, true);
  setupResize(shell, grip);

  state.panelMin = storeGet(MIN_KEY) === "1";
  paintMin();

  /* bubble */
  setupOrb();

  on(window, "resize", function () {
    clampShell();
    positionMarks();
  });
  on(window, "scroll", function () { positionMarks(); }, true);

  if (storeGet(OPEN_KEY) === "1") {
    setTimeout(function () { openPanel(); }, 700);
  }
  if (storeGet(GHOST_ROOM_KEY) === "1") {
    state.hidden = true;
  }
  return true;
}

function clampShell() {
  if (!els.shell || !root) return;
  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var rect = els.shell.getBoundingClientRect();
  var style = els.shell.style;

  var w = Math.min(Number(state.settings.width) || rect.width || 560, Math.max(320, vw - 16));
  var h = Math.min(Number(state.settings.panelH) || rect.height || 720, Math.max(300, vh - 16));
  state.settings.width = Math.round(w);
  state.settings.panelH = Math.round(h);
  root.style.setProperty("--panel-w", Math.round(w) + "px");
  root.style.setProperty("--panel-h", Math.round(h) + "px");

  if (style.width) {
    var iw = parseFloat(style.width);
    if (!isFinite(iw) || iw > vw - 8) style.width = Math.max(320, vw - 8) + "px";
  }
  if (style.height) {
    var ih = parseFloat(style.height);
    if (!isFinite(ih) || ih > vh - 8) style.height = Math.max(300, vh - 8) + "px";
  }

  if (style.left) {
    var sl = parseFloat(style.left);
    var st = parseFloat(style.top);
    if (!isFinite(sl)) sl = 4;
    if (!isFinite(st)) st = 4;
    var maxLeft = Math.max(4, vw - Math.min(w, vw - 8) - 4);
    var maxTop = Math.max(4, vh - 48);
    style.left = Math.min(Math.max(4, sl), maxLeft) + "px";
    style.top = Math.min(Math.max(4, st), maxTop) + "px";
  }
}

function makeDraggable(shell, handle, key, save) {
  var drag = null;

  function down(e) {
    if (e.button != null && e.button !== 0) return;
    if (state.settings.lockPosition) return;
    if (e.target && e.target.closest &&
        e.target.closest("button,input,select,textarea,a,.resize-grip")) return;
    var rect = shell.getBoundingClientRect();
    if (window.innerWidth <= 760 && !shell.style.width) {
      shell.style.width = rect.width + "px";
      shell.style.height = rect.height + "px";
    }
    drag = {
      dx: e.clientX - rect.left, dy: e.clientY - rect.top,
      moved: false, left: rect.left, top: rect.top
    };
    shell.classList.add("dragging");
    if (handle.setPointerCapture) {
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
  }

  function move(e) {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.dx - drag.left) > 2 ||
        Math.abs(e.clientY - drag.dy - drag.top) > 2) drag.moved = true;
    var w = shell.offsetWidth;
    var h = shell.offsetHeight;
    var maxLeft = Math.max(2, window.innerWidth - w - 2);
    var maxTop = Math.max(2, window.innerHeight - Math.min(h, 48) - 2);
    var left = Math.min(Math.max(2, e.clientX - drag.dx), maxLeft);
    var top = Math.min(Math.max(2, e.clientY - drag.dy), maxTop);
    drag.left = left;
    drag.top = top;
    shell.style.left = left + "px";
    shell.style.top = top + "px";
    shell.style.right = "auto";
    shell.style.bottom = "auto";
  }

  function up() {
    if (!drag) return;
    shell.classList.remove("dragging");
    if (drag.moved && save) {
      try {
        storeSet(key, JSON.stringify({
          left: Math.round(drag.left), top: Math.round(drag.top)
        }));
      } catch (e) {}
    }
    drag = null;
  }

  on(handle, "pointerdown", down);
  on(window, "pointermove", move);
  on(window, "pointerup", up);
  on(window, "pointercancel", up);
}

function setupResize(shell, grip) {
  var drag = null;

  function applySize(w, h) {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var rect = shell.getBoundingClientRect();
    var left = shell.style.left ? parseFloat(shell.style.left) : rect.left;
    var top = shell.style.top ? parseFloat(shell.style.top) : rect.top;
    var maxW = Math.max(340, vw - Math.max(0, left) - 10);
    var maxH = Math.max(340, vh - Math.max(0, top) - 10);
    w = Math.round(Math.min(maxW, Math.max(340, w)));
    h = Math.round(Math.min(maxH, Math.max(340, h)));

    root.style.setProperty("--panel-w", w + "px");
    root.style.setProperty("--panel-h", h + "px");
    state.settings.width = w;
    state.settings.panelH = h;

    if (vw <= 760) {
      state.settings.sizeCustom = true;
      shell.style.width = w + "px";
      shell.style.height = h + "px";
      if (shell.style.left) {
        var nl = Math.min(parseFloat(shell.style.left), Math.max(2, vw - w - 2));
        var nt = Math.min(parseFloat(shell.style.top) || 0, Math.max(2, vh - 48));
        shell.style.left = Math.max(2, nl) + "px";
        shell.style.top = Math.max(2, nt) + "px";
      }
    }
    clampShell();
  }

  function down(e) {
    if (e.button != null && e.button !== 0) return;
    var rect = shell.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height };
    shell.classList.add("resizing");
    if (grip.setPointerCapture) {
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function move(e) {
    if (!drag) return;
    applySize(drag.w + (e.clientX - drag.x), drag.h + (e.clientY - drag.y));
  }

  function up() {
    if (!drag) return;
    shell.classList.remove("resizing");
    drag = null;
    saveSettings();
    if (state.tab === "style") syncControls();
  }

  on(grip, "pointerdown", down);
  on(window, "pointermove", move);
  on(window, "pointerup", up);
  on(window, "pointercancel", up);
  on(grip, "dblclick", function () { resetPanelSize(); });
}

function applyPanelSize(w, h, fs) {
  var maxW = Math.max(340, window.innerWidth - 16);
  var maxH = Math.max(340, window.innerHeight - 16);
  state.settings.width = Math.max(340, Math.min(maxW, w));
  state.settings.panelH = Math.max(340, Math.min(maxH, h));
  if (fs) state.settings.fontSize = Math.max(11, Math.min(18, fs));
  state.settings.sizeCustom = window.innerWidth <= 760;
  if (els.shell && window.innerWidth <= 760) {
    els.shell.style.width = state.settings.width + "px";
    els.shell.style.height = state.settings.panelH + "px";
  }
  syncShellModes();
  clampShell();
  if (state.tab === "style" || state.tab === "tools") syncControls();
  saveSettings();
  toast("panel " + state.settings.width + "×" + state.settings.panelH);
}

function resetPanelSize() {
  state.settings.width = 560;
  state.settings.panelH = 720;
  state.settings.fontSize = 14;
  state.settings.sizeCustom = false;
  if (els.shell) {
    els.shell.style.width = "";
    els.shell.style.height = "";
  }
  syncShellModes();
  clampShell();
  saveSettings();
  if (state.tab === "style") syncControls();
  toast("panel size reset");
}

function resetPanelPosition() {
  if (els.shell) {
    els.shell.style.left = "";
    els.shell.style.top = "";
    els.shell.style.right = "";
    els.shell.style.bottom = "";
  }
  storeRemove(POS_KEY);
  clampShell();
  toast("docked bottom-right");
}

function dockPanel(pos) {
  var style = els.shell && els.shell.style;
  if (!style) return;
  style.left = "";
  style.right = "";
  style.top = "";
  style.bottom = "";
  if (pos === "bl") {
    style.left = "22px";
    style.bottom = "22px";
  } else if (pos === "tr") {
    style.right = "22px";
    style.top = "22px";
  } else if (pos === "tl") {
    style.left = "22px";
    style.top = "22px";
  } else {
    style.right = "22px";
    style.bottom = "22px";
  }
  storeRemove(POS_KEY);
  clampShell();
  toast("docked " + (pos || "br"));
}

function buildQuickBar() {
  if (!els.quick) return;
  clear(els.quick);

  var solveBtn = h("button", "quick-btn primary");
  solveBtn.innerHTML = icon("bolt") + "<span>Solve</span>";
  solveBtn.title = "solve this slide now";
  on(solveBtn, "click", function () { solveNow(); });

  var autoBtn = h("button", "quick-btn");
  autoBtn.setAttribute("data-q", "auto");
  autoBtn.innerHTML = '<span>Auto</span>';
  autoBtn.title = "toggle full auto-solve";
  on(autoBtn, "click", function () {
    state.settings.autoSolve = !state.settings.autoSolve;
    onSettingChange("autoSolve");
    saveSettings();
    syncControls();
    toast(state.settings.autoSolve ? "auto-solve on" : "auto-solve off");
    nativeHaptic("light");
  });

  var speedBtn = h("button", "quick-btn speed");
  speedBtn.setAttribute("data-q", "speed");
  speedBtn.title = "cycle pilot speed";
  on(speedBtn, "click", function () {
    var speeds = [120, 200, 320, 480, 650];
    var idx = speeds.indexOf(Number(state.settings.pilotSpeed));
    state.settings.pilotSpeed = speeds[(idx + 1) % speeds.length];
    onSettingChange("pilotSpeed");
    saveSettings();
    paintQuickBar();
    toast("pilot " + state.settings.pilotSpeed + "ms");
  });

  var ghostBtn = h("button", "quick-btn");
  ghostBtn.setAttribute("data-q", "ghost");
  ghostBtn.innerHTML = icon("hide") + '<span class="q-full">Ghost</span>';
  ghostBtn.title = "toggle ghost mode";
  on(ghostBtn, "click", function () { toggleGhost(); });

  if (state.settings.tabHotkeys) {
    solveBtn.title = "solve this slide (alt+shift+s)";
    ghostBtn.title = "toggle ghost mode (alt+shift+g)";
  }

  els.quick.appendChild(solveBtn);
  els.quick.appendChild(autoBtn);
  els.quick.appendChild(speedBtn);
  els.quick.appendChild(ghostBtn);
  paintQuickBar();
}

function paintQuickBar() {
  if (!els.quick) return;
  var autoBtn = els.quick.querySelector('[data-q="auto"]');
  if (autoBtn) {
    autoBtn.classList.toggle("on", !!state.settings.autoSolve);
    autoBtn.innerHTML = "<span>" + (state.settings.autoSolve ? "Auto on" : "Auto") + "</span>";
  }
  var speedBtn = els.quick.querySelector('[data-q="speed"]');
  if (speedBtn) speedBtn.textContent = state.settings.pilotSpeed + "ms";
  var ghostBtn = els.quick.querySelector('[data-q="ghost"]');
  if (ghostBtn) ghostBtn.classList.toggle("on", !!state.hidden);
  if (root) root.classList.toggle("no-quick", !state.settings.quickBar);
}

function toggleMin() {
  state.panelMin = !state.panelMin;
  storeSet(MIN_KEY, state.panelMin ? "1" : "0");
  paintMin();
  nativeHaptic("light");
}

function paintMin() {
  if (root) root.classList.toggle("amin", !!state.panelMin);
  if (els.minBtn) {
    els.minBtn.title = state.panelMin ? "expand" : "collapse";
    els.minBtn.setAttribute("aria-expanded", state.panelMin ? "false" : "true");
    var ic = els.minBtn.querySelector(".ic");
    if (ic) ic.style.transform = state.panelMin ? "rotate(180deg)" : "";
  }
}

function setupOrb() {
  var orb = els.orb;
  var drag = null;
  var moved = false;
  var pressTimer = null;
  var taps = [];

  on(orb, "pointerdown", function (e) {
    if (e.button != null && e.button !== 0) return;
    var rect = orb.getBoundingClientRect();
    drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, moved: false };
    moved = false;
    orb.style.right = "auto";
    orb.style.bottom = "auto";
    orb.style.left = rect.left + "px";
    orb.style.top = rect.top + "px";
    if (orb.setPointerCapture) {
      try { orb.setPointerCapture(e.pointerId); } catch (err) {}
    }
    pressTimer = setTimeout(function () {
      pressTimer = null;
      toggleGhost();
    }, 720);
    e.preventDefault();
  });

  on(orb, "pointermove", function (e) {
    if (!drag) return;
    var x = e.clientX - drag.dx;
    var y = e.clientY - drag.dy;
    var w = orb.offsetWidth;
    var h = orb.offsetHeight;
    x = Math.min(Math.max(2, x), window.innerWidth - w - 2);
    y = Math.min(Math.max(2, y), window.innerHeight - h - 2);
    if (Math.abs(x - (orb.offsetLeft || x)) > 5 || Math.abs(y - (orb.offsetTop || y)) > 5) moved = true;
    drag.moved = moved;
    orb.style.left = x + "px";
    orb.style.top = y + "px";
  });

  on(orb, "pointerup", function () {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    if (!drag) return;
    var wasDrag = drag.moved;
    drag = null;
    if (!wasDrag) {
      var now = Date.now();
      taps.push(now);
      taps = taps.filter(function (t) { return now - t < 700; });
      if (taps.length >= 3) {
        taps = [];
        state.hidden = false;
        state.panelOpen = false;
        applyVisibility();
        openPanel();
        toast("panel restored");
        return;
      }
      setTimeout(function () {
        if (taps.length === 1) openPanel();
        else if (taps.length === 2) {
          taps = [];
          toggleGhost();
        }
      }, 280);
    } else {
      try { storeSet(POS_KEY + "-bubble", JSON.stringify({ left: orb.offsetLeft, top: orb.offsetTop })); } catch (e) {}
    }
  });

  on(orb, "pointercancel", function () {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    drag = null;
  });

  var saved = loadJson(POS_KEY + "-bubble", null);
  if (saved && typeof saved.left === "number") {
    orb.style.left = saved.left + "px";
    orb.style.top = saved.top + "px";
    orb.style.right = "auto";
    orb.style.bottom = "auto";
  }
}

function setupGlobalGestures() {
  var taps = [];
  on(window, "pointerdown", function () {
    if (!state.hidden) return;
    var now = Date.now();
    taps.push(now);
    taps = taps.filter(function (t) { return now - t < 700; });
    if (taps.length >= 3) {
      taps = [];
      state.hidden = false;
      applyVisibility();
      openPanel();
      toast("panel restored");
    }
  }, true);

  on(window, "resize", function () {
    clampShell();
    positionMarks();
  });
  on(document, "scroll", positionMarks, true);
  on(document, "keydown", function (e) {
    if (e.key === "Escape" && state.panelOpen) closePanel();
    if (e.altKey && (e.key === "a" || e.key === "A") && e.shiftKey) {
      e.preventDefault();
      togglePanel();
    }
    if (!state.settings.tabHotkeys) return;
    if (!e.altKey || !e.shiftKey) return;
    var k = String(e.key || "").toLowerCase();
    var map = { s: solveNow, g: toggleGhost, m: toggleMin, p: openPanel };
    if (map[k]) {
      e.preventDefault();
      map[k]();
    }
  });

  on(document, "visibilitychange", function () {
    if (state.settings.hideOnBackground) applyVisibility();
  });

  on(window, "resize", function () {
    detectBrowserCapture();
    syncWakeLock();
  });
}

/* ---------- panel state ---------- */

function openPanel() {
  if (!root || captureActive()) return;
  state.panelOpen = true;
  root.classList.add("open");
  clampShell();
  paintOpenState();
  ensureTab(state.tab);
  paintLessonLive();
  if (state.settings.showVersion) paintFootVersion();
  refreshHighlight();
  storeSet(OPEN_KEY, "1");
  nativeHaptic("light");
  if (state.settings.wakeLock) syncWakeLock();
}

function closePanel() {
  state.panelOpen = false;
  if (root) root.classList.remove("open");
  paintOpenState();
  applyDim();
  storeRemove(OPEN_KEY);
}

function togglePanel() {
  if (state.panelOpen) closePanel();
  else openPanel();
}

function paintOpenState() {
  if (!root) return;
  root.classList.toggle("open", !!state.panelOpen);
  if (els.ghostBtn) els.ghostBtn.classList.toggle("accent", !!state.hidden);
  paintQuickBar();
}

function setTab(id) {
  if (!TAB_META[id]) return;
  state.tab = id;
  storeSet(TAB_KEY, id);
  if (els.rail) {
    var tabs = els.rail.querySelectorAll(".rail-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-tab") === id);
    }
  }
  var meta = TAB_META[id];
  if (els.contentTitle) els.contentTitle.textContent = meta.title;
  if (els.contentSub) els.contentSub.textContent = meta.sub;
  if (els.search) els.search.value = state.query;
  ensureTab(id);
  applySearch();
}

function ensureTab(id) {
  if (!els.scroll) return;
  if (id === "lesson") renderLesson();
  else if (id === "games") renderGames();
  else if (id === "tools") renderTools();
  else if (id === "style") renderStyle();
  else if (id === "loot") renderLoot();
  else renderMore();
}

function applySearch() {
  var q = state.query;
  if (!els.scroll) return;
  var rows = els.scroll.querySelectorAll(".row");
  for (var i = 0; i < rows.length; i++) {
    var hay = (rows[i].getAttribute("data-search") || "").toLowerCase();
    rows[i].style.display = !q || hay.indexOf(q) !== -1 ? "" : "none";
  }
  var grid = els.scroll.querySelectorAll(".action-grid, .chip-row, .accent-row, .theme-grid");
  for (var g = 0; g < grid.length; g++) {
    grid[g].style.opacity = q ? "0.35" : "";
  }
  var shown = 0;
  for (var r = 0; r < rows.length; r++) {
    if (rows[r].style.display !== "none") shown++;
  }
  var existing = els.scroll.querySelector(".no-results");
  if (q && !shown) {
    if (!existing) {
      var empty = h("div", "empty no-results");
      empty.innerHTML = '<div class="big">nothing matches</div><div class="small">try toggle, score, ghost, theme.</div>';
      els.scroll.appendChild(empty);
    }
  } else if (existing) {
    existing.remove();
  }
}

function paintFootVersion() {
  if (els.status && !state.settings.showVersion) {
    els.status.textContent = "";
  }
}

/* ---------- controls ---------- */

function sec(parent, text) {
  var node = h("div", "section", text);
  parent.appendChild(node);
  return node;
}

function row(parent, label, desc, cls) {
  var node = h("div", "row" + (cls ? " " + cls : ""));
  node.setAttribute("data-search", (label || "") + " " + (desc || ""));
  var main = h("div", "rmain");
  if (label) main.appendChild(h("div", "rlabel", label));
  if (desc) main.appendChild(h("div", "rdesc", desc));
  node.appendChild(main);
  parent.appendChild(node);
  return node;
}

function addToggle(parent, key, label, desc) {
  var node = row(parent, label, desc);
  var sw = h("button", "sw");
  sw.setAttribute("data-key", key);
  sw.setAttribute("role", "switch");
  on(sw, "click", function () {
    state.settings[key] = !state.settings[key];
    onSettingChange(key);
    syncControls();
    nativeHaptic("light");
  });
  node.appendChild(sw);
  return node;
}

function addField(parent, key, label, desc, opts) {
  opts = opts || {};
  var node = row(parent, label, desc);
  var input = document.createElement("input");
  input.className = "field" + (opts.wide ? " wide" : "") + (opts.room ? " room" : "");
  input.type = opts.type || "text";
  input.setAttribute("data-key", key);
  input.setAttribute("spellcheck", "false");
  if (opts.placeholder) input.placeholder = opts.placeholder;
  if (opts.type === "range") input.className = "field";
  input.addEventListener("change", function () {
    var v = input.value;
    if (opts.number) v = Number(v) || 0;
    if (opts.min != null && typeof v === "number" && v < opts.min) v = opts.min;
    if (opts.max != null && typeof v === "number" && v > opts.max) v = opts.max;
    state.settings[key] = v;
    onSettingChange(key);
    saveSettings();
    syncControls();
  });
  node.appendChild(input);
  return node;
}

function addSelect(parent, key, label, desc, options) {
  var node = row(parent, label, desc);
  var sel = document.createElement("select");
  sel.className = "select";
  sel.setAttribute("data-key", key);
  for (var i = 0; i < options.length; i++) {
    var opt = document.createElement("option");
    opt.value = String(options[i].value);
    opt.textContent = options[i].label;
    sel.appendChild(opt);
  }
  sel.addEventListener("change", function () {
    var raw = sel.value;
    var found = null;
    for (var o = 0; o < options.length; o++) {
      if (String(options[o].value) === raw) { found = options[o].value; break; }
    }
    state.settings[key] = found == null ? raw : found;
    onSettingChange(key);
    saveSettings();
    syncControls();
  });
  node.appendChild(sel);
  return node;
}

function addSeg(parent, key, label, desc, options) {
  var node = row(parent, label, desc);
  var seg = h("div", "seg");
  seg.setAttribute("data-seg", key);
  for (var i = 0; i < options.length; i++) {
    (function (opt) {
      var btn = h("button", "", opt.label);
      btn.setAttribute("data-value", String(opt.value));
      on(btn, "click", function () {
        state.settings[key] = opt.value;
        onSettingChange(key);
        saveSettings();
        syncControls();
      });
      seg.appendChild(btn);
    })(options[i]);
  }
  node.appendChild(seg);
  return node;
}

function addButton(parent, label, desc, fn, cls, icName) {
  var node = row(parent, label, desc);
  var btn = h("button", "btn sm" + (cls ? " " + cls : ""));
  if (icName) btn.innerHTML = icon(icName);
  btn.appendChild(document.createTextNode(label));
  btn.textContent = "";
  if (icName) btn.innerHTML = icon(icName) + "<span>" + esc(label) + "</span>";
  else btn.textContent = label;
  btn.addEventListener("click", fn);
  node.appendChild(btn);
  return node;
}

function syncControls() {
  if (!els.scroll) return;
  var switches = els.scroll.querySelectorAll(".sw[data-key]");
  for (var i = 0; i < switches.length; i++) {
    switches[i].classList.toggle("on", !!state.settings[switches[i].getAttribute("data-key")]);
  }
  var fields = els.scroll.querySelectorAll(".field[data-key], .select[data-key]");
  for (var f = 0; f < fields.length; f++) {
    var key = fields[f].getAttribute("data-key");
    if (document.activeElement === fields[f]) continue;
    var v = state.settings[key];
    if (v == null) continue;
    fields[f].value = String(v);
  }
  var segs = els.scroll.querySelectorAll(".seg[data-seg]");
  for (var s = 0; s < segs.length; s++) {
    var segKey = segs[s].getAttribute("data-seg");
    var btns = segs[s].querySelectorAll("button");
    for (var b = 0; b < btns.length; b++) {
      btns[b].classList.toggle("on", String(state.settings[segKey]) === btns[b].getAttribute("data-value"));
    }
  }
  var themes = els.scroll.querySelectorAll(".theme-card");
  for (var t = 0; t < themes.length; t++) {
    themes[t].classList.toggle("on", themes[t].getAttribute("data-theme") === state.settings.theme);
  }
  var accents = els.scroll.querySelectorAll(".accent-sw");
  for (var a = 0; a < accents.length; a++) {
    accents[a].classList.toggle("on", accents[a].getAttribute("data-accent") === state.settings.accent);
  }
  paintQuickBar();
}

function onSettingChange(key) {
  var s = state.settings;
  switch (key) {
    case "streamProof":
    case "hideNativeBar":
    case "stealthOnCapture":
      applyVisibility();
      nativeChrome();
      break;
    case "hideOnBackground":
      applyVisibility();
      break;
    case "wakeLock":
      syncWakeLock();
      break;
    case "highlightCorrect":
    case "hideWrong":
    case "hlNumbers":
    case "hlPulse":
    case "hlKeyboard":
      refreshHighlight();
      break;
    case "answerBeacon":
      updateBeacons();
      break;
    case "privacyBlur":
      paintMainAnswer();
      if (state.lessonRefs) paintHero(state.lp, state.slide);
      break;
    case "ghostLink":
      ghostToggleLink(s.ghostLink);
      refreshGhostRefs();
      break;
    case "ghostRoom":
    case "ghostBroker":
      if (s.ghostLink) ghostConnect();
      refreshGhostRefs();
      break;
    case "streamMinimal":
    case "bubbleStyle":
    case "bubbleOpacity":
    case "bubbleSize":
    case "bubbleLabel":
      syncBubble();
      break;
    case "theme":
    case "accent":
    case "opacity":
    case "width":
    case "panelH":
    case "radius":
    case "fontSize":
    case "animations":
    case "blur":
    case "shadow":
    case "scanlines":
    case "rainbow":
    case "railLabels":
    case "compact":
    case "density":
      syncShellModes();
      syncBubble();
      break;
    case "dim":
    case "warm":
    case "contrast":
    case "reduceTransparency":
      applyDim();
      installPageCss();
      break;
    case "zeroScores":
      patchZero(state.game);
      refreshGameInfo();
      break;
    case "gameSpeed":
    case "infiniteTries":
    case "soundOn":
      applyGameSettings(state.game);
      break;
    case "lootDisplay":
      paintLootHud();
      break;
    case "lootPersist":
    case "patchResponses":
      if (s.lootPersist || s.patchResponses) {
        installLootPatch();
        installUnlockPatch();
        installStorageGuard();
        if (s.lootPersist) lootApply(coinTarget(), true);
      }
      break;
    case "unlockCosmetics":
      if (s.unlockCosmetics) {
        installUnlockPatch();
        installStorageGuard();
        unlockEverything(false);
      }
      break;
    case "largeAnswer":
    case "answerMono":
    case "answerGlow":
      paintMainAnswer();
      if (state.lessonRefs) paintHero(state.lp, state.slide);
      break;
    case "showStats":
      paintLessonLive();
      break;
    case "pageFx":
    case "cursorTrail":
    case "progressGlow":
    case "accentPage":
      syncShellModes();
      installPageFx();
      break;
    case "autoSolve":
    case "pilotSpeed":
    case "quickBar":
    case "tabHotkeys":
      paintQuickBar();
      break;
    case "completionDelay":
      state.settings.completionDelay = clampCompletionDelay(state.settings.completionDelay);
      break;
    default:
      break;
  }
  saveSettings();
}

/* ---------- lesson tab ---------- */

function renderLesson() {
  var scroll = els.scroll;
  clear(scroll);
  state.lessonRefs = {};

  var hero = h("div", "hero");
  state.lessonRefs.hero = hero;
  scroll.appendChild(hero);

  var actions = h("div", "action-grid");
  var solveBtn = h("button", "btn primary span2");
  solveBtn.innerHTML = icon("bolt") + "<span>Solve slide</span>";
  on(solveBtn, "click", solveNow);
  actions.appendChild(solveBtn);

  var copyBtn = h("button", "btn");
  copyBtn.innerHTML = icon("copy") + "<span>Copy</span>";
  on(copyBtn, "click", function () {
    if (state.info && state.info.answer) copyText(state.info.answer);
    else toast("no answer yet");
  });
  actions.appendChild(copyBtn);

  var typeBtn = h("button", "btn");
  typeBtn.innerHTML = icon("speak") + "<span>Type</span>";
  on(typeBtn, "click", typeAnswerNow);
  actions.appendChild(typeBtn);

  var checkBtn = h("button", "btn");
  checkBtn.innerHTML = icon("check") + "<span>Check</span>";
  on(checkBtn, "click", forceCheckNow);
  actions.appendChild(checkBtn);

  var nextBtn = h("button", "btn");
  nextBtn.innerHTML = icon("bolt") + "<span>Next</span>";
  on(nextBtn, "click", skipSlideNow);
  actions.appendChild(nextBtn);

  var winBtn = h("button", "btn");
  winBtn.innerHTML = icon("win") + "<span>Win 3★</span>";
  winBtn.title = "Fill the bar green and finish: 3 stars + crown, no slide loop.";
  on(winBtn, "click", winLessonNow);
  actions.appendChild(winBtn);
  scroll.appendChild(actions);

  var pilotStrip = h("div", "pilot-strip idle");
  pilotStrip.innerHTML = '<span class="pilot-dot"></span><span class="ps-label">pilot <b data-role="pilot-state">hold</b></span>' +
    '<button class="mini-btn" data-role="slow-btn">slow</button>';
  scroll.appendChild(pilotStrip);
  state.lessonRefs.pilotStrip = pilotStrip;
  state.lessonRefs.pilotLabel = pilotStrip.querySelector('[data-role="pilot-state"]');
  state.lessonRefs.slowBtn = pilotStrip.querySelector('[data-role="slow-btn"]');
  on(state.lessonRefs.slowBtn, "click", startSlow);

  var meta = h("div", "meta-line");
  meta.setAttribute("data-role", "lesson-meta");
  scroll.appendChild(meta);
  state.lessonRefs.meta = meta;

  var steps = h("div", "steps");
  state.lessonRefs.stepPlan = steps;
  scroll.appendChild(steps);

  var progressWrap = h("div", "progress-wrap");
  progressWrap.innerHTML = '<div class="progress-top"><span data-role="progress-text">no progress bar</span><b data-role="progress-percent">0%</b></div><div class="progress-track"><div class="progress-fill" data-role="progress-fill"></div></div>';
  scroll.appendChild(progressWrap);
  state.lessonRefs.progressText = progressWrap.querySelector('[data-role="progress-text"]');
  state.lessonRefs.progressPercent = progressWrap.querySelector('[data-role="progress-percent"]');
  state.lessonRefs.progressFill = progressWrap.querySelector('[data-role="progress-fill"]');

  var statLine = h("div", "stat-line");
  statLine.setAttribute("data-role", "stat-line");
  scroll.appendChild(statLine);
  state.lessonRefs.statLine = statLine;

  sec(scroll, "Autopilot");
  addToggle(scroll, "autoPilot", "Auto mode", "Drives every slide: taps, types, checks, advances.");
  addToggle(scroll, "autoSolve", "Full auto-solve", "Same chain, but always presses solution when the DOM stalls.");
  addToggle(scroll, "autoAdvance", "Auto advance", "After the answer is in, hit check and continue.");
  addToggle(scroll, "autoTap", "Auto tap only", "Click highlighted answers without advancing.");
  addSelect(scroll, "pilotSpeed", "Pilot speed", "Delay between actions. Fast skips the jitter.", [
    { value: 700, label: "chill" },
    { value: 320, label: "normal" },
    { value: 140, label: "fast" },
    { value: 60, label: "instant" }
  ]);
  addToggle(scroll, "pilotHuman", "Human jitter", "Random delay per action so the pacing is not metronomic.");
  addField(scroll, "completionDelay", "Completion delay (s)", "1–30 s hold before a lesson finishes or moves on, live and normal modes.", { type: "number", number: true, min: 1, max: 30 });
  addToggle(scroll, "completionCountdown", "Delay countdown toast", "Show the remaining hold when the final slide is done.");
  addToggle(scroll, "pilotMarathon", "Marathon", "When a lesson ends, hunt the next level button.");
  addToggle(scroll, "autoNextLesson", "Next lesson", "Press the next-level/continue button on the finish screen.");

  sec(scroll, "Highlight");
  addToggle(scroll, "highlightCorrect", "Highlight answers", "Rings every correct option, including multiple-choice and typed screens.");
  addToggle(scroll, "hlNumbers", "Number badges", "Shows the tap order on each ring.");
  addToggle(scroll, "hlPulse", "Pulse rings", "Animated halo on each ring.");
  addToggle(scroll, "hlKeyboard", "Keyboard keys", "Marks on-screen key chips in the typed order.");
  addToggle(scroll, "hideWrong", "Fade distractors", "Dims everything that is not in the answer sequence.");
  addToggle(scroll, "answerBeacon", "Answer beacons", "Floating labels above the first three targets.");
  addToggle(scroll, "solutionButton", "Solution fallback", "Press the app's own solution button if the DOM stalls.");

  sec(scroll, "Answer view");
  addToggle(scroll, "showInstr", "Instruction", "Show the task text above the answer.");
  addToggle(scroll, "showNote", "Trainer note", "Show extraction hints under the answer.");
  addToggle(scroll, "largeAnswer", "Large answer", "Bigger answer text.");
  addToggle(scroll, "answerGlow", "Answer glow", "Soft accent glow on the answer.");
  addToggle(scroll, "answerMono", "Monospace", "Fixed-width answer text.");
  addToggle(scroll, "privacyBlur", "Privacy blur", "Blur the answer until tapped.");

  sec(scroll, "Actions");
  addButton(scroll, "Inspect slide", "Dump trainer params, atoms and DOM sample.", inspectSlide, "", "tools");
  addButton(scroll, "Re-extract", "Re-run the analyzer on the current slide.", function () {
    var lp = currentPlayer();
    var slide = lp && scriptValue(lp, "currentSlide");
    if (!slide) { toast("no slide"); return; }
    state.info = analyzeSlide(slide);
    state.plan = state.info;
    paintHero(lp, slide);
    paintMainAnswer();
    paintSlideMeta(lp, slide);
    refreshHighlight();
    toast("re-extracted");
  }, "", "bolt");
  addButton(scroll, "Reset stats", "Clear slides, taps and wins.", function () {
    state.stats = { slides: 0, autoTaps: 0, wins: 0, slowWins: 0, gameScores: 0, sessions: 1, pilotRuns: 0 };
    saveStats();
    paintStats(state.lp);
    toast("stats reset");
  }, "", "zero");

  paintHero(state.lp, state.slide);
  syncControls();
}

function paintLessonLive() {
  var refs = state.lessonRefs;
  if (!refs) return;
  paintProgress(state.lp);
  paintStats(state.lp);
  var plan = state.info;
  if (refs.meta) {
    var meta = state.lp && state.slide ? lessonMeta(state.lp, state.slide) : null;
    refs.meta.textContent = plan
      ? (plan.trainer || "slide") + (meta && meta.total ? " · " + meta.index + "/" + meta.total : "")
      : "no lesson open";
  }
  if (refs.pilotStrip) {
    var active = pilotArmed();
    refs.pilotStrip.classList.toggle("idle", !active);
    var label = refs.pilotLabel || refs.pilotStrip.querySelector('[data-role="pilot-state"]');
    if (label) {
      var p = state.pilot;
      var text = "hold";
      if (active) {
        if (p.busy) text = "acting";
        else if (p.phase === "step") text = "step " + Math.min(p.index + 1, (p.plan && p.plan.steps.length) || 1) + "/" + ((p.plan && p.plan.steps.length) || 1);
        else if (p.phase === "advance") text = "advance";
        else if (p.phase === "finishing") text = "finishing";
        else if (p.phase === "done") text = "done";
        else text = "watching";
      }
      label.textContent = text;
    }
    if (refs.slowBtn) refs.slowBtn.textContent = state.slow.running ? "stop" : "slow";
  }
  if (refs.stepPlan && plan) {
    var lines = [];
    var list = plan.steps || [];
    for (var i = 0; i < list.length && i < 8; i++) {
      var s = list[i];
      if (s.kind === "tap" || s.kind === "tapOrType") lines.push((i + 1) + ". tap " + s.label);
      else if (s.kind === "type") lines.push((i + 1) + ". type " + s.text);
      else if (s.kind === "drag") lines.push((i + 1) + ". drag " + s.from + " → " + s.to);
      else if (s.kind === "continue") lines.push((i + 1) + ". continue");
      else if (s.kind === "tapIndex") lines.push((i + 1) + ". picture " + (s.index + 1));
      else if (s.kind === "dot") lines.push((i + 1) + ". fill " + s.count + " dots");
    }
    refs.stepPlan.textContent = lines.length ? lines.join("\n") : "manual — use highlight or solution";
  }
  if (refs.slowBtn && state.slow.running) refs.slowBtn.textContent = "stop";
}

/* ---------- games tab ---------- */

function renderGames() {
  var scroll = els.scroll;
  clear(scroll);
  state.gameRefs = {};
  var g = state.game;

  var card = h("div", "hero");
  card.innerHTML = '<div class="hero-top"><span class="pill"><span class="pulse-dot"></span><span data-role="g-type">' +
    esc(g ? g.type : "no game") + '</span></span><span class="hero-page" data-role="g-tries">' +
    esc(g ? String(g.tries) : "-") + ' tries</span></div><div class="hero-title" data-role="g-title">' +
    esc(g ? g.title : "Open a game") + '</div><div class="hero-sub">live score hooks · pixiApp.highscore + window.log</div>' +
    '<div class="hero-answer"><span class="hero-answer-label">LAST SCORE</span><div class="hero-answer-text" data-role="g-best" style="font-size:22px;padding-right:0">' +
    esc(g && g.lastValue != null ? String(g.lastValue) : "—") + "</div></div>";
  scroll.appendChild(card);
  state.gameRefs.detected = card.querySelector('[data-role="g-title"]');
  state.gameRefs.type = card.querySelector('[data-role="g-type"]');
  state.gameRefs.best = card.querySelector('[data-role="g-best"]');
  state.gameRefs.tries = card.querySelector('[data-role="g-tries"]');

  var actions = h("div", "action-grid");
  var inject = h("button", "btn primary");
  inject.innerHTML = icon("bolt") + "<span>Inject score</span>";
  on(inject, "click", injectScore);
  actions.appendChild(inject);
  var zero = h("button", "btn");
  zero.innerHTML = icon("zero") + "<span>Zero view</span>";
  on(zero, "click", function () {
    state.settings.zeroScores = !state.settings.zeroScores;
    onSettingChange("zeroScores");
    syncControls();
    toast(state.settings.zeroScores ? "scores show 0" : "scores live");
  });
  actions.appendChild(zero);
  var refresh = h("button", "btn");
  refresh.innerHTML = icon("check") + "<span>Refresh</span>";
  on(refresh, "click", function () {
    detectGame();
    refreshGameInfo();
    renderGames();
    toast("game state refreshed");
  });
  actions.appendChild(refresh);
  scroll.appendChild(actions);

  sec(scroll, "Score");
  addField(scroll, "scoreMultiplier", "Multiplier", "Multiplies submitted score. Time games divide.", { type: "number", number: true });
  addField(scroll, "scoreFloor", "Floor", "Never submit below this value. Zero means off.", { type: "number", number: true });
  addField(scroll, "exactScore", "Exact score", "Overrides multiplier and floor when enabled.", { type: "number", number: true });
  addToggle(scroll, "useExactScore", "Force exact", "Every submitted score becomes the exact value.");
  addToggle(scroll, "zeroScores", "Display 0", "Top bar and highscore lists show zero. Does not change the real value.");
  addToggle(scroll, "infiniteTries", "Infinite tries", "Sets numberOfTries to 99 on pixiApp.");

  sec(scroll, "Game settings");
  addSelect(scroll, "gameSpeed", "Time scale", "pixiApp gameTimeScale + ticker speed.", [
    { value: 0.5, label: "0.5×" },
    { value: 1, label: "1×" },
    { value: 1.5, label: "1.5×" },
    { value: 2, label: "2×" }
  ]);
  addToggle(scroll, "soundOn", "Game sounds", "setSoundsEnabled on pixiApp.");
  addToggle(scroll, "autoRetry", "Auto retry", "Press try-again controls when the round ends, after the completion delay.");
  addToggle(scroll, "autoInjectScore", "Auto inject score", "Wait the completion delay, then submit the score over the real one when the round ends.");
  addToggle(scroll, "gameHud", "Floating HUD", "Small game/score chip on screen.");

  sec(scroll, "Recent scores");
  var logList = h("div", "log-list");
  scroll.appendChild(logList);
  state.gameRefs.logList = logList;
  renderGameLog(logList);

  addButton(scroll, "Clear game log", "Drop every stored score entry.", function () {
    state.gameLog = [];
    storeSet(GAMELOG_KEY, "[]");
    renderGameLog(logList);
    refreshGameInfo();
    toast("game log cleared");
  }, "", "zero");

  refreshGameInfo();
  syncControls();
  if (els.hud) {
    state.gameRefs.hud = els.hud;
    els.hud.style.display = state.settings.gameHud && state.game ? "" : "none";
    if (state.game) els.hud.textContent = state.game.title + " · " + (state.game.lastValue != null ? state.game.lastValue : "—");
  }
}

/* ---------- tools tab ---------- */

function renderTools() {
  var scroll = els.scroll;
  clear(scroll);

  sec(scroll, "Auto");
  addToggle(scroll, "starSafe", "3-star mode", "Never skip, never press solution, retry wrong slides. Keeps the lesson a win.");
  addToggle(scroll, "autoPilot", "Auto mode", "Runs the whole slide: answer, check, verify green, continue, next.");
  addToggle(scroll, "autoSolve", "Full auto-solve", "Answers every slide and advances only on a correct check.");
  addToggle(scroll, "autoAdvance", "Auto advance", "Check and continue only.");
  addToggle(scroll, "autoTap", "Auto tap", "Tap answers only, never advance.");
  addSelect(scroll, "pilotSpeed", "Pilot speed", "Base delay between actions.", [
    { value: 700, label: "chill" },
    { value: 320, label: "normal" },
    { value: 140, label: "fast" },
    { value: 60, label: "instant" }
  ]);
  addToggle(scroll, "pilotHuman", "Human jitter", "Randomize each delay.");
  addToggle(scroll, "pilotFallback", "Solution fallback", "Press the app's solution when the DOM is unreadable. Counts as wrong in 3-star mode.");
  addToggle(scroll, "solverWatchdog", "Stall watchdog", "When nothing goes green for a while, press solution instead of waiting.");
  addField(scroll, "pilotMaxTries", "Max tries", "Retries per step before moving on.", { type: "number", number: true });
  addField(scroll, "completionDelay", "Completion delay (s)", "1–30 s hold before a lesson finishes or moves on, live and normal modes.", { type: "number", number: true, min: 1, max: 30 });
  addToggle(scroll, "completionCountdown", "Delay countdown toast", "Show the remaining hold when the final slide is done.");
  addToggle(scroll, "pilotForceSkip", "Force skip", "Call playNextSlide when a slide won't advance. Breaks stars.");
  addToggle(scroll, "pilotMarathon", "Marathon", "Hunt the next level on the finish screen.");

  sec(scroll, "Actions");
  var grid = h("div", "action-grid");
  function gbtn(label, icName, fn, cls) {
    var b = h("button", "btn" + (cls ? " " + cls : ""));
    b.innerHTML = icon(icName) + "<span>" + label + "</span>";
    on(b, "click", fn);
    grid.appendChild(b);
  }
  gbtn("Solve", "bolt", solveNow, "primary span2");
  gbtn("Type", "speak", typeAnswerNow);
  gbtn("Check", "check", forceCheckNow);
  gbtn("Next", "bolt", skipSlideNow);
  gbtn("Slow", "slow", startSlow);
  gbtn("Copy", "copy", function () {
    if (state.info && state.info.answer) copyText(state.info.answer);
    else toast("no answer yet");
  });
  gbtn("Speak", "speak", function () {
    if (state.info && state.info.answer) speak(state.info.answer);
    else toast("no answer yet");
  });
  gbtn("Inspect", "tools", inspectSlide);
  gbtn("Re-extract", "bolt", function () {
    var lp = currentPlayer();
    var slide = lp && scriptValue(lp, "currentSlide");
    if (!slide) { toast("no slide"); return; }
    state.info = analyzeSlide(slide);
    state.plan = state.info;
    paintHero(lp, slide);
    paintMainAnswer();
    refreshHighlight();
    toast("re-extracted");
  });
  scroll.appendChild(grid);

  sec(scroll, "Highlight");
  addToggle(scroll, "highlightCorrect", "Highlight answers", "Ring the correct targets.");
  addToggle(scroll, "hlNumbers", "Number badges", "Tap order on rings.");
  addToggle(scroll, "hlPulse", "Pulse rings", "Animated halo.");
  addToggle(scroll, "hlKeyboard", "Keyboard keys", "Mark on-screen key chips in typed order.");
  addToggle(scroll, "hideWrong", "Fade distractors", "Dim everything not in the answer.");
  addToggle(scroll, "answerBeacon", "Answer beacons", "Floating labels above targets.");
  addToggle(scroll, "autoScroll", "Auto scroll", "Scroll targets into view before tapping.");

  sec(scroll, "Slow complete");
  addToggle(scroll, "slowRealistic", "Realistic pace", "Space actions out like a human instead of sprinting.");
  addField(scroll, "slowSeconds", "Seconds per task", "Pace for the 3-star run; skip run uses it as slide dwell.", { type: "number", number: true });
  var slowRow = addButton(scroll, "Start slow complete", "3-star mode solves slowly and keeps every star. Skipping is opt-in.", function () {
    startSlow();
    paintLessonLive();
  }, "", "slow");
  var slowState = h("span", "rvalue", state.slow.running ? "running" : "idle");
  slowRow.appendChild(slowState);

  sec(scroll, "DOM / data");
  var out = h("div", "steps");
  out.style.maxHeight = "220px";
  out.textContent = "inspect slide writes the live structure here.";
  scroll.appendChild(out);
  state.toolRefs = state.toolRefs || {};
  state.toolRefs.out = out;

  addButton(scroll, "Dump slide", "Write trainerParams, atoms and the DOM sample.", function () {
    inspectSlide();
  }, "", "tools");
  addButton(scroll, "Copy DOM sample", "Copy the first 40 option labels on the screen.", function () {
    var opts = optionElements(state.slide);
    var lines = opts.map(function (o, i) {
      return (i + 1) + ". [" + (o.hasImg ? "img " : "") + "text] " + o.text;
    });
    copyText(lines.join("\n") || "no options");
  }, "", "copy");
  addButton(scroll, "Where is the player?", "Log current page/levelPlayer handles to the console.", function () {
    var page = currentPage();
    var lp = currentPlayer();
    dlog("handles", {
      page: !!page, levelPlayer: !!lp,
      keys: page ? Object.keys(page).slice(0, 40) : [],
      lpKeys: lp ? Object.keys(lp).slice(0, 40) : []
    });
    toast(lp ? "levelPlayer found" : "no levelPlayer");
  }, "", "link");

  sec(scroll, "Pilot status");
  var status = h("div", "steps");
  status.textContent =
    "auto: " + (pilotArmed() ? "armed" : "off") +
    "\nslide: " + (state.slide ? "attached" : "none") +
    "\nstep: " + (state.pilot.phase || "idle") +
    "\nmode: " + (state.info ? state.info.trainer : "none") +
    "\nnative: " + (state.nativeConnected ? "connected" : "browser");
  scroll.appendChild(status);

  syncControls();
}

function inspectSlide() {
  var slide = state.slide;
  if (!slide) { toast("open a lesson first"); return; }
  var plan = analyzeSlide(slide);
  var sample = optionElements(slide).slice(0, 40).map(function (o) {
    return { text: o.text, img: o.hasImg, key: o.key };
  });
  var payload = {
    trainer: plan.trainer,
    instruction: plan.instruction,
    answer: plan.answer,
    note: plan.note,
    steps: plan.steps,
    atom: safeJson(scriptValue(slide, "atom")),
    atoms: safeJson(scriptValue(slide, "atoms")),
    trainerParams: safeJson(scriptValue(slide, "trainerParams")),
    levelParams: safeJson(scriptValue(slide, "levelParams")),
    options: sample
  };
  var text = JSON.stringify(payload, null, 2);
  if (state.tab === "tools" && state.toolRefs && state.toolRefs.out) {
    state.toolRefs.out.textContent = text.slice(0, 14000);
  }
  copyText(text);
  dlog("inspect", text.slice(0, 3000));
  toast("slide copied");
}

/* ---------- style tab ---------- */

function renderStyle() {
  var scroll = els.scroll;
  clear(scroll);

  sec(scroll, "Theme");
  var grid = h("div", "theme-grid");
  Object.keys(THEMES).forEach(function (name) {
    var t = THEMES[name];
    var card = h("button", "theme-card");
    card.setAttribute("data-theme", name);
    card.style.setProperty("--tc-bg", t.bg);
    card.style.setProperty("--tc-acc", name === "chalk" ? "#7a5cff" : (argsAccent(name)));
    card.style.setProperty("--tc-fg", t.fg);
    card.innerHTML = '<span class="swatch"></span><span class="bar"></span><span class="tc-name">' + name + "</span>";
    on(card, "click", function () {
      state.settings.theme = name;
      onSettingChange("theme");
      saveSettings();
      syncControls();
    });
    grid.appendChild(card);
  });
  scroll.appendChild(grid);

  var accents = h("div", "accent-row");
  ACCENTS.forEach(function (color) {
    var sw = h("button", "accent-sw");
    sw.setAttribute("data-accent", color);
    sw.style.background = color;
    sw.title = color;
    on(sw, "click", function () {
      state.settings.accent = color;
      onSettingChange("accent");
      saveSettings();
      syncControls();
    });
    accents.appendChild(sw);
  });
  scroll.appendChild(accents);

  var chips = h("div", "chip-row");
  ACCENTS.forEach(function (color) {
    var chip = h("button", "chip");
        chip.innerHTML = "<b>&#9679;</b>" + color;
    chip.style.color = color;
    on(chip, "click", function () { copyText(color); });
    chips.appendChild(chip);
  });
  scroll.appendChild(chips);

  sec(scroll, "Panel");
  addField(scroll, "opacity", "Opacity %", "65–100. Lower drops the shell toward glass; 100 is solid.", { type: "number", number: true });
  addField(scroll, "width", "Width px", "Panel width. On phones it becomes an explicit size.", { type: "number", number: true });
  addField(scroll, "panelH", "Height px", "Panel height. Clamps to the screen on phones.", { type: "number", number: true });
  addField(scroll, "radius", "Corner radius", "How round the shell is.", { type: "number", number: true });
  addField(scroll, "fontSize", "Font size px", "Base scale for every label.", { type: "number", number: true });
  var presets = row(scroll, "Size presets", "Tap a chip, drag the grip in the footer, or double-tap it to reset.");
  var presetRow = h("div", "chip-row");
  [
    ["small", 440, 560, 13],
    ["medium", 560, 720, 14],
    ["large", 680, 820, 15],
    ["max", Math.max(560, window.innerWidth - 24), Math.max(640, window.innerHeight - 24), 15]
  ].forEach(function (preset) {
    var chip = h("button", "chip", preset[0]);
    on(chip, "click", function () { applyPanelSize(preset[1], preset[2], preset[3]); });
    presetRow.appendChild(chip);
  });
  presets.appendChild(presetRow);
  addButton(scroll, "Reset size", "Back to 560 × 720 at 14px.", resetPanelSize, "", "resize");
  addButton(scroll, "Reset position", "Dock the panel bottom-right again.", resetPanelPosition, "", "resize");
  var docks = row(scroll, "Dock corners", "Snap the shell to a corner without dragging.");
  var dockRow = h("div", "chip-row");
  [["br", "bottom right"], ["bl", "bottom left"], ["tr", "top right"], ["tl", "top left"]].forEach(function (d) {
    var chip = h("button", "chip", d[1]);
    on(chip, "click", function () { dockPanel(d[0]); });
    dockRow.appendChild(chip);
  });
  docks.appendChild(dockRow);
  addSeg(scroll, "density", "Density", "Comfy gives each row breathing room.", [
    { value: "comfy", label: "comfy" },
    { value: "compact", label: "compact" }
  ]);
  addToggle(scroll, "quickBar", "Quick bar", "Solve / auto / speed / ghost strip under the search.");
  addToggle(scroll, "tabHotkeys", "Hotkeys", "alt+shift+s solve · +g ghost · +m minimize · +p panel.");
  addToggle(scroll, "compact", "Compact panel", "Tighter shell height, more rows per screen; cards get denser.");
  addToggle(scroll, "railLabels", "Rail labels", "Show icon labels in the sidebar.");
  addToggle(scroll, "animations", "Animations", "Slide, pulse and ring motion.");
  addToggle(scroll, "blur", "Backdrop blur", "Glass effect behind the shell.");
  addToggle(scroll, "shadow", "Deep shadow", "Drop shadow around the panel.");
  addToggle(scroll, "scanlines", "Scanlines", "Subtle CRT overlay.");
  addToggle(scroll, "rainbow", "Rainbow edge", "Accent border cycles hue.");
  addToggle(scroll, "lockPosition", "Lock position", "Stop the header and brand from dragging the panel.");
  addToggle(scroll, "showClock", "Clock", "HH:MM in the footer.");
  addToggle(scroll, "showFooter", "Footer", "Footer chip strip.");
  addToggle(scroll, "showVersion", "Version", "Version rail text.");

  sec(scroll, "Bubble");
  addSeg(scroll, "bubbleStyle", "Bubble look", "Dot is a tiny gem. Label can carry text.", [
    { value: "dot", label: "gem" },
    { value: "label", label: "label" }
  ]);
  addField(scroll, "bubbleLabel", "Bubble label", "Text shown in label mode. Defaults to §.", { wide: true });
  addField(scroll, "bubbleOpacity", "Bubble opacity %", "20–100. Low reads as a dead pixel.", { type: "number", number: true });
  addField(scroll, "bubbleSize", "Bubble size px", "24–80.", { type: "number", number: true });
  addToggle(scroll, "streamMinimal", "Whisper bubble", "Drop to 10% opacity while a capture is likely.");

  sec(scroll, "Page visuals");
  addField(scroll, "dim", "Dim amount %", "Overlay darkness on the lesson page.", { type: "number", number: true });
  addToggle(scroll, "progressGlow", "Progress glow", "Adds a glow class to the app's progress bar.");
  addToggle(scroll, "accentPage", "Accent selection", "Page ::selection uses the accent colour.");
  addToggle(scroll, "winShards", "Shard confetti", "Wins burst into shards instead of squares.");
  addToggle(scroll, "confetti", "Confetti", "Celebrate completed slides and scores.");
  addToggle(scroll, "sounds", "Sounds", "Soft beeps on actions and wins.");
  addToggle(scroll, "haptics", "Haptics", "Native bridge taps, when the wrapper is present.");
  addToggle(scroll, "warm", "Warm tint", "Amber overlay on the lesson.");
  addToggle(scroll, "contrast", "Contrast boost", "Slightly punchier page render.");

  syncControls();
  syncShellModes();
}

function argsAccent(name) {
  var map = {
    void: "#b18cff", carbon: "#ffb26b", abyss: "#66d9ff",
    sakura: "#ff8fab", terminal: "#9ef0b7", aurora: "#7ef0d0",
    ember: "#ff9f6b", chalk: "#7a5cff"
  };
  return map[name] || "#b18cff";
}

/* ---------- loot tab ---------- */

function renderLoot() {
  var scroll = els.scroll;
  clear(scroll);
  state.nativeRefs = state.nativeRefs || {};

  var card = h("div", "hero");
  card.innerHTML = '<div class="hero-top"><span class="pill"><span class="pulse-dot"></span>loot lab</span>' +
    '<span class="hero-page" data-role="loot-count">' + (state.loot.targets.length || 0) + " targets</span></div>" +
    '<div class="hero-title">Coins, boosts, cosmetics</div>' +
    '<div class="hero-sub">Scans localStorage and live app objects for numeric coin-like fields, then rewrites them. Cosmetic unlock flips owned/unlocked flags.</div>' +
    '<div class="hero-answer"><span class="hero-answer-label">FOUND</span><div class="hero-answer-text" data-role="loot-summary" style="font-size:12px">hit scan to map the economy</div></div>';
  scroll.appendChild(card);
  state.nativeRefs.lootCount = card.querySelector('[data-role="loot-count"]');
  state.nativeRefs.lootSummary = card.querySelector('[data-role="loot-summary"]');

  var grid = h("div", "action-grid");
  var scan = h("button", "btn primary span2");
  scan.innerHTML = icon("bolt") + "<span>Scan economy</span>";
  on(scan, "click", function () { lootScan(true); renderLootList(); paintLootSummary(); });
  grid.appendChild(scan);
  var apply = h("button", "btn");
  apply.innerHTML = icon("check") + "<span>Set coins</span>";
  on(apply, "click", lootSetValue);
  grid.appendChild(apply);
  var unlock = h("button", "btn");
  unlock.innerHTML = icon("loot") + "<span>Unlock cosmetics</span>";
  on(unlock, "click", unlockCosmetics);
  grid.appendChild(unlock);
  var reload = h("button", "btn");
  reload.innerHTML = icon("bolt") + "<span>Reload app</span>";
  on(reload, "click", appReload);
  grid.appendChild(reload);
  scroll.appendChild(grid);

  addField(scroll, "coinValue", "Coin value", "Written into every scanned numeric field, re-applied every few seconds.", { type: "number", number: true });
  addToggle(scroll, "lootPersist", "Persist coins", "Re-applies the coin value while the app runs and saves it back to storage.");
  addToggle(scroll, "patchResponses", "Patch wallet traffic", "Rewrite wallet/shop responses in flight: coins never drop, prices zero.");
  addToggle(scroll, "lootDisplay", "Loot badge", "Little gem badge on the bubble while the cheat is active.");

  sec(scroll, "Targets");
  var list = h("div", "loot-list");
  list.style.maxHeight = "180px";
  list.style.overflow = "auto";
  scroll.appendChild(list);
  state.nativeRefs.lootList = list;
  renderLootList();

  sec(scroll, "How it works");
  var note = h("div", "steps");
  note.textContent =
    "1. scan walks localStorage, sessionStorage, then live app objects.\n" +
    "2. coin-like keys: coin, gem, credit, gold, token, boost, streak.\n" +
    "3. set coins writes numbers in place, saves JSON back, and guards every storage write the app makes.\n" +
    "4. persist keeps re-applying every few seconds on every page while the app runs.\n" +
    "5. traffic patch rewrites JSON-string fetch/XHR responses from apis.anton.app: coins never drop.\n" +
    "6. unlock walks every storage key: owned/unlocked flags on, locked off, prices zero, owned lists filled.\n" +
    "7. reload app makes the app read the patched storage back into memory.\n" +
    "7. nothing is sent anywhere; all of it is local page state.";
  scroll.appendChild(note);

  paintLootSummary();
  syncControls();
}

function paintLootSummary() {
  if (!state.nativeRefs) return;
  if (state.nativeRefs.lootCount) {
    state.nativeRefs.lootCount.textContent = state.loot.targets.length + " targets";
  }
  if (state.nativeRefs.lootSummary) {
    if (!state.loot.targets.length) {
      state.nativeRefs.lootSummary.textContent = "hit scan to map the economy";
    } else {
      var sample = state.loot.targets.slice(0, 4).map(function (t) {
        return t.key + "=" + t.value;
      }).join("  ");
      state.nativeRefs.lootSummary.textContent = sample;
    }
  }
}

/* ---------- more tab ---------- */

function renderMore() {
  var scroll = els.scroll;
  clear(scroll);

  sec(scroll, "Stream proof");
  addToggle(scroll, "streamProof", "Stream proof", "Hide the panel, marks and bubble while the screen is captured.");
  addToggle(scroll, "stealthOnCapture", "Stealth capture", "Also blank the panel on capture heuristics.");
  addToggle(scroll, "hideOnBackground", "Hide in background", "Invisible whenever the app loses focus.");
  addToggle(scroll, "panicGesture", "Panic gesture", "Triple tap anywhere restores a hidden panel.");
  addToggle(scroll, "hideNativeBar", "Hide native bar", "Ask the wrapper toolbar to stay off.");
  addToggle(scroll, "wakeLock", "Wake lock", "Keep the screen awake while the panel is open.");
  addToggle(scroll, "screenshotAlert", "Screenshot alert", "Toast and haptic when iOS reports a screenshot.");
  addToggle(scroll, "whisperOnCapture", "Silent answer", "Whisper the answer softly through speech while captured.");
  var proofRow = addButton(scroll, "Simulate capture", "Test the stream-proof switch right now.", function () {
    state.captured = !state.captured;
    applyVisibility();
    toast(state.captured ? "capture ON — panel hidden" : "capture OFF — panel back");
    paintNativeState();
  }, "", "hide");
  var proofState = h("span", "rvalue", "off");
  proofRow.appendChild(proofState);
  state.moreRefs = state.moreRefs || {};
  state.moreRefs.proofState = proofState;

  sec(scroll, "Ghost link");
  addToggle(scroll, "ghostLink", "Ghost link", "Publish every slide to a phone over MQTT.");
  addField(scroll, "ghostRoom", "Room", "Lowercase room key. Share it with the remote.", { room: true });
  addField(scroll, "ghostBroker", "Broker", "Any MQTT-over-WebSocket endpoint.", { wide: true });
  var ghostGrid = h("div", "action-grid");
  var copyLink = h("button", "btn primary span2");
  copyLink.innerHTML = icon("link") + "<span>Copy remote link</span>";
  on(copyLink, "click", ghostCopyLink);
  ghostGrid.appendChild(copyLink);
  var openRemote = h("button", "btn");
  openRemote.innerHTML = icon("link") + "<span>Open</span>";
  on(openRemote, "click", function () {
    var room = ghostRoomName();
    if (!room) { toast("set a room first"); return; }
    var base = state.settings.remoteUrl || "https://ropro15.github.io/anton-cheat/remote.html";
    openExternal(base + "?room=" + encodeURIComponent(room) + "&broker=" + encodeURIComponent(state.settings.ghostBroker || ""));
  });
  ghostGrid.appendChild(openRemote);
  var reconnect = h("button", "btn");
  reconnect.innerHTML = icon("bolt") + "<span>Reconnect</span>";
  on(reconnect, "click", function () { ghostConnect(); refreshGhostRefs(); });
  ghostGrid.appendChild(reconnect);
  scroll.appendChild(ghostGrid);
  var ghostStatus = h("div", "foot-chip");
  ghostStatus.innerHTML = 'status <b data-role="ghost-status">' + esc(state.ghost.status) + "</b>";
  scroll.appendChild(ghostStatus);
  state.ghostRefs = state.ghostRefs || {};
  state.ghostRefs.status = ghostStatus.querySelector('[data-role="ghost-status"]');

  sec(scroll, "Native bridge");
  var nativeList = h("div", "steps");
  nativeList.textContent = "detecting…";
  scroll.appendChild(nativeList);
  state.moreRefs.nativeList = nativeList;
  addButton(scroll, "Ping native", "Send a test chrome message to the wrapper.", function () {
    var ok = nativeChrome();
    toast(ok ? "native answered" : "browser mode");
    paintNativeState();
  }, "", "link");
  addButton(scroll, "Refresh native state", "Re-read capture, connection and bar flags.", function () {
    paintNativeState();
    toast("native state refreshed");
  }, "", "check");

  sec(scroll, "Diagnostics");
  addToggle(scroll, "debug", "Console debug", "Mirror [amethyst] logs into the page console.");
  var diag = h("div", "steps");
  diag.style.maxHeight = "160px";
  diag.textContent = "diagnostics run locally.";
  scroll.appendChild(diag);
  state.moreRefs.diag = diag;
  addButton(scroll, "Run diagnostics", "Collect handles, DOM counts, capture and settings.", function () {
    var page = currentPage();
    var lp = currentPlayer();
    var info = {
      version: VERSION,
      native: state.nativeConnected,
      nativeCapture: state.nativeCapture,
      captured: state.captured,
      panelOpen: state.panelOpen,
      hidden: state.hidden,
      page: !!page,
      levelPlayer: !!lp,
      slide: !!state.slide,
      trainer: state.info ? state.info.trainer : null,
      options: state.slide ? optionElements(state.slide).length : 0,
      marks: state.marks.length,
      ghost: state.ghost.status,
      room: state.ghost.room,
      settings: Object.keys(state.settings).length
    };
    var text = JSON.stringify(info, null, 2);
    diag.textContent = text;
    dlog("diagnostics", info);
    toast("diagnostics ready");
  }, "", "tools");

  sec(scroll, "Session data");
  addButton(scroll, "Copy config", "Every setting as JSON.", function () {
    copyText(JSON.stringify(state.settings, null, 2));
  }, "", "copy");
  addButton(scroll, "Copy history", "Last 40 extracted answers.", function () {
    copyText(JSON.stringify(state.history, null, 2));
  }, "", "copy");
  addButton(scroll, "Clear local data", "Settings, stats, history, logs, position.", function () {
    [CFG_KEY, STATS_KEY, HIST_KEY, GAMELOG_KEY, POS_KEY, OPEN_KEY, SEEN_KEY, TAB_KEY, GHOST_ROOM_KEY,
      POS_KEY + "-bubble"].forEach(storeRemove);
    toast("local data cleared — reload to defaults");
  }, "danger", "zero");

  sec(scroll, "Gestures & keys");
  var keys = h("div", "steps");
  keys.textContent =
    "drag bubble      move it anywhere\n" +
    "tap bubble       open / close panel\n" +
    "double-tap       ghost mode\n" +
    "triple-tap       restore a hidden panel\n" +
    "long-press       ghost mode\n" +
    "alt+shift+a      toggle panel\n" +
    "esc              close panel\n" +
    "drag brand       move the shell (desktop)";
  scroll.appendChild(keys);

  sec(scroll, "About");
  var about = h("div", "steps");
  about.textContent =
    "AMETHYST " + VERSION + " · " + BUILD_TAG + "\n" +
    "injector at documentStart, idempotent, no proxy, no certificate.\n" +
    "answers pulled from live level player; DOM driving as fallback.\n" +
    "panel is local only; ghost link is optional and off by default.";
  scroll.appendChild(about);

  paintNativeState();
  refreshGhostRefs();
  syncControls();
}

function paintNativeState() {
  if (!state.moreRefs) return;
  var lines = [];
  lines.push("wrapper: " + (state.nativeConnected ? "connected" : "browser / no bridge"));
  lines.push("screen captured: " + (state.captured ? "yes" : "no"));
  lines.push("capture source: " + (state.nativeCapture ? "UIKit" : (state.captured ? "heuristic" : "none")));
  lines.push("stream proof: " + (state.settings.streamProof ? "armed" : "off"));
  lines.push("native bar: " + (state.settings.hideNativeBar ? "hidden by request" : "auto"));
  lines.push("panel hidden: " + (state.hidden ? "ghost" : "no"));
  if (state.moreRefs.nativeList) state.moreRefs.nativeList.textContent = lines.join("\n");
  if (state.moreRefs.proofState) state.moreRefs.proofState.textContent = state.captured ? "captured" : "clear";
}

function refreshGhostRefs() {
  if (state.ghostRefs && state.ghostRefs.status) {
    state.ghostRefs.status.textContent = state.ghost.status;
  }
  if (state.ghost.status === "live") {
    var refs = state.nativeRefs;
    if (refs && refs.lootCount) {} // not a ghost surface
  }
}

// ---- 90-effects.js ----
/* ---------- page-side css & effects ---------- */

var PAGE_STYLE_ID = "amethyst-page-style";

function installPageCss() {
  var s = state.settings;
  var css = [
    "html.amethyst-contrast img,html.amethyst-contrast canvas{filter:contrast(1.06) saturate(1.05)}",
    "html.amethyst-fx button:focus-visible,html.amethyst-fx [role='button']:focus-visible{outline:2px solid var(--amethyst-accent,rgba(177,140,255,.8));outline-offset:2px;border-radius:8px}",
    "html.amethyst-fx input:focus-visible,html.amethyst-fx textarea:focus-visible{outline:2px solid var(--amethyst-accent,rgba(177,140,255,.8));outline-offset:1px}",
    ".amethyst-glow{box-shadow:0 0 18px -4px var(--amethyst-accent,rgba(177,140,255,.7))!important;transition:box-shadow .4s ease}",
    "html.amethyst-page-accent ::selection{background:var(--amethyst-accent,rgba(177,140,255,.32));color:inherit}"
  ].join("\n");
  var style = document.getElementById(PAGE_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = PAGE_STYLE_ID;
    (document.head || document.documentElement).appendChild(style);
  }
  if (style.textContent !== css) style.textContent = css;
  var rootEl = document.documentElement;
  rootEl.classList.toggle("amethyst-contrast", !!s.contrast);
  rootEl.classList.toggle("amethyst-fx", !!s.pageFx);
  rootEl.classList.toggle("amethyst-page-accent", !!s.accentPage);
  rootEl.style.setProperty("--amethyst-accent", rgba(s.accent, 0.75));
  if (!els.tint) {
    els.tint = h("div", "tint");
    els.tint.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147482850;background:rgba(255,168,92,.055);mix-blend-mode:soft-light;display:none";
    root.appendChild(els.tint);
  }
  els.tint.style.display = s.warm && !state.hidden ? "block" : "none";
  if (root) root.classList.toggle("reduced-transparency", !!s.reduceTransparency);
}

function installPageFx() {
  var s = state.settings;
  if (s.cursorTrail) startCursorTrail();
  else stopCursorTrail();
  installPageCss();
  updatePageGlow();
}

function updatePageGlow() {
  var bar = state.lp ? refElement(scriptValue(state.lp, "progressBar")) : null;
  if (!bar) return;
  if (state.settings.progressGlow) {
    bar.classList.add("amethyst-glow");
    bar.style.setProperty("--amethyst-accent", rgba(state.settings.accent, 0.65));
  } else {
    bar.classList.remove("amethyst-glow");
  }
}

var trailCanvas = null;
var trailCtx = null;
var trailPoints = [];
var trailRaf = 0;

function startCursorTrail() {
  if (trailCanvas) return;
  trailCanvas = h("canvas", "trail");
  trailCanvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147482800";
  root.appendChild(trailCanvas);
  trailCtx = trailCanvas.getContext("2d");
  function resize() {
    if (!trailCanvas) return;
    var dpr = window.devicePixelRatio || 1;
    trailCanvas.width = window.innerWidth * dpr;
    trailCanvas.height = window.innerHeight * dpr;
    trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);
  on(window, "pointermove", function (e) {
    var color = state.settings.accent || "#b18cff";
    trailPoints.push({ x: e.clientX, y: e.clientY, life: 1, color: color });
    if (trailPoints.length > 36) trailPoints.shift();
  }, true);
  function frame() {
    if (!trailCanvas) return;
    trailCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (var i = 0; i < trailPoints.length; i++) {
      var p = trailPoints[i];
      p.life -= 0.035;
      if (p.life <= 0) continue;
      trailCtx.globalAlpha = p.life * 0.55;
      trailCtx.fillStyle = p.color;
      trailCtx.beginPath();
      trailCtx.arc(p.x, p.y, 3.2 * p.life + 0.6, 0, Math.PI * 2);
      trailCtx.fill();
    }
    trailCtx.globalAlpha = 1;
    trailPoints = trailPoints.filter(function (p) { return p.life > 0; });
    trailRaf = requestAnimationFrame(frame);
  }
  trailRaf = requestAnimationFrame(frame);
}

function stopCursorTrail() {
  if (trailRaf) cancelAnimationFrame(trailRaf);
  trailRaf = 0;
  if (trailCanvas && trailCanvas.parentNode) trailCanvas.parentNode.removeChild(trailCanvas);
  trailCanvas = null;
  trailCtx = null;
  trailPoints = [];
}

// ---- 95-boot.js ----
/* ---------- boot ---------- */

var gameTickClock = 0;

function gameTick() {
  var now = Date.now();
  if (now - gameTickClock < 1200) return;
  gameTickClock = now;
  /* wallet/wardrobe persistence must run on every page, not only in games */
  lootAutoTick();
  var g = detectGame();
  if (!g) {
    if (els.hud) els.hud.style.display = "none";
    return;
  }
  maybeAutoRetry();
  maybeAutoInjectScore();
  if (els.hud) {
    els.hud.style.display = state.settings.gameHud ? "" : "none";
    els.hud.textContent = g.title + " · " + (g.lastValue != null ? g.lastValue : "—");
  }
  if (state.tab === "games" && state.gameRefs) refreshGameInfo();
}

function bootSync() {
  if (!root) return;
  syncShellModes();
  syncBubble();
  applyVisibility();
  installPageCss();
  installPageFx();
  paintLootHud();
  syncControls();
  paintClock();
  paintMainAnswer();
  if (state.settings.patchResponses || state.settings.lootPersist || state.settings.unlockCosmetics) {
    installLootPatch();
    installUnlockPatch();
    installStorageGuard();
  }
  if (state.settings.showVersion) {
    var meta = root.querySelector(".rail-foot .mini");
    if (meta) meta.textContent = "v" + VERSION;
  }
}

function init() {
  if (!window.__antonCheatLoaded) return;
  loadSettings();
  loadStats();
  loadHistory();
  loadGameLog();
  var savedTab = storeGet(TAB_KEY);
  state.tab = TAB_META[savedTab] ? savedTab : "lesson";
  state.query = "";

  if (!buildUi()) return;
  els = els || {};
  applySavedOpen();
  setupGlobalGestures();
  bootSync();

  setInterval(function () {
    try { tick(); } catch (e) { dlog("tick error", String(e)); }
    try { gameTick(); } catch (e2) { dlog("game tick", String(e2)); }
  }, 450);

  setTimeout(function () {
    try { tick(); } catch (e) {}
    try { gameTick(); } catch (e2) {}
    nativeChrome();
    nativeWake();
    dlog("boot", VERSION);
    var seen = storeGet(SEEN_KEY);
    if (!seen) {
      storeSet(SEEN_KEY, "1");
      openPanel();
      toast("tap the gem, double-tap for ghost");
    }
  }, 1100);

  setTimeout(function () {
    patchGlobalLog();
    detectBrowserCapture();
  }, 2600);
}

function applySavedOpen() {
  if (storeGet(OPEN_KEY) === "1" && !captureActive()) {
    setTimeout(function () {
      openPanel();
    }, 650);
  }
  if (storeGet(GHOST_ROOM_KEY) === "1") {
    state.hidden = true;
    applyVisibility();
  }
}

/* idempotent entry */
window.__amethystBooted = true;
window.__amethyst = {
  version: VERSION,
  build: BUILD_TAG,
  state: state,
  analyze: analyzeSlide,
  describe: describeSlide,
  options: optionElements,
  player: currentPlayer,
  open: openPanel,
  close: closePanel,
  toggle: togglePanel,
  solve: solveNow,
  win: winLessonNow,
  highlight: refreshHighlight,
  ghostConnect: ghostConnect,
  openExternal: openExternal,
  copy: copyText,
  init: init,
  lootScan: lootScan,
  lootApply: lootApply,
  lootSet: lootSetValue,
  unlock: unlockCosmetics,
  unlockAll: unlockEverything,
  bumpCoins: bumpCoins,
  storageGuard: installStorageGuard,
  reloadApp: appReload,
  panelSize: applyPanelSize,
  panelReset: resetPanelSize,
  dock: dockPanel,
  min: toggleMin,
  ui: function () { return { host: !!host, root: !!root, els: Object.keys(els) }; }
};
var bootStarted = false;

/* Shortcuts' Run JavaScript on Webpage hands us completion(); calling it ends
   the action cleanly and reports what happened in "Show Result". Browsers and
   the extension do not define it, so the call is optional. */
function finishShortcut(text) {
  try {
    if (typeof completion === "function") completion(text);
  } catch (e) {}
}

function bootError(err) {
  var msg = err && err.message ? err.message : String(err);
  dlog("boot error", msg);
  try {
    var box = document.getElementById("anton-cheat-boot-error");
    if (!box) {
      box = document.createElement("div");
      box.id = "anton-cheat-boot-error";
      box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;" +
        "background:#2a0d16;color:#ffd166;border:1px solid #ffd166;border-radius:10px;" +
        "padding:10px 12px;font:600 12px/1.45 -apple-system,system-ui,sans-serif;word-break:break-word";
      (document.body || document.documentElement).appendChild(box);
    }
    box.textContent = "AMETHYST boot error: " + msg;
  } catch (e2) {}
  finishShortcut("amethyst error: " + msg);
}

function bootStart() {
  if (bootStarted) return;
  bootStarted = true;
  try {
    init();
    finishShortcut("amethyst " + VERSION + " ready");
  } catch (e) {
    bootError(e);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootStart, { once: true });
  /* Shortcuts usually evaluates after load; this covers contexts that stay
     "loading" because the parser is paused around the injection. */
  setTimeout(bootStart, 900);
} else {
  bootStart();
}

})();

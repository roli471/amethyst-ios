/*
 * AMETHYST QUIZLET — on-device answer key for Quizlet study modes
 *
 * Reads the current set from Next.js state, DOM, live network responses or
 * the local cache; matches the on-screen prompt against the term index and
 * highlights the right option. Learn / Test / Write / Match / Flashcards
 * and the Live lobby are handled without a server, a proxy or a certificate.
 *
 * Source is split under src/ and stitched by tools/build.mjs.
 */

var VERSION = "0.3.0";
var BUILD_TAG = "amethyst-quizlet.0.3.0";

if (window.__amethystQuizletLoaded) {
  if (document.getElementById("amethyst-quizlet-host")) return;
}
window.__amethystQuizletLoaded = true;

var HOST_ID = "amethyst-quizlet-host";
var CFG_KEY = "amethyst-quizlet-cfg-v1";
var CACHE_KEY = "amethyst-quizlet-cache-v1";
var MANUAL_KEY = "amethyst-quizlet-manual-v1";
var POS_KEY = "amethyst-quizlet-pos-v1";
var BUBBLE_KEY = "amethyst-quizlet-bubble-v1";
var TAB_KEY = "amethyst-quizlet-tab-v1";
var OPEN_KEY = "amethyst-quizlet-open-v1";

var MAX_TERMS = 4000;
var MAX_STORED_SETS = 24;
var MAX_INLINE_KEYS = 4000;
var CACHE_BUDGET = 1800000;

var DEFAULT_SETTINGS = {
  auto: false,
  autoAdvance: true,
  matchAuto: false,
  highlight: true,
  bubble: true,
  openOnLoad: true,
  interval: 600,
  delayNormal: 3,
  delayLive: 3
};

var TAB_NAMES = ["answer", "match", "terms", "config"];

function nowMs() {
  return Date.now();
}

function dlog() {
  try {
    if (window.__amethystQuizletDebug) {
      console.log.apply(console, ["[amethyst-quizlet]"].concat(Array.prototype.slice.call(arguments)));
    }
  } catch (e) {}
}

function storeGet(key) {
  try {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function storeSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

function storeDel(key) {
  try {
    localStorage.removeItem(key);
  } catch (e) {}
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/* Game completion delay: 1–30 whole seconds. Auto mode waits this long after a
   prompt/board appears before it answers or advances. Separate values for
   Quizlet Live and the normal modes. */
function clampDelay(value) {
  var n = Math.round(Number(value));
  if (!isFinite(n)) n = 3;
  return clamp(n, 1, 30);
}

function delaySecondsForMode(mode) {
  var m = mode || state.mode || "";
  return clampDelay(m === "live" ? settings.delayLive : settings.delayNormal);
}

function delayMsForMode(mode) {
  return delaySecondsForMode(mode) * 1000;
}

function resetDelayGate() {
  state.delay.key = "";
  state.delay.since = 0;
  state.delay.until = 0;
  state.delay.matchStarted = false;
}

function rawText(value) {
  return String(value == null ? "" : value);
}

/* Normalise text for key comparisons: strip zero-width/bidi noise, unify
   quotes and dashes, collapse whitespace, casefold. Diacritics stay — several
   Quizlet sets use them as part of the answer. */
function norm(value) {
  return rawText(value)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "")
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ")
    .replace(/[\u2018\u2019\u201b\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201f\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function stripEndPunct(value) {
  return rawText(value).replace(/[.!?;:,]+$/g, "").trim();
}

function cleanSpaces(value) {
  return rawText(value).replace(/\s+/g, " ").trim();
}

function isAsciiWordChar(ch) {
  return !!ch && /[a-z0-9]/.test(ch);
}

function uniqueStrings(list, max) {
  var seen = Object.create(null);
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var s = rawText(list[i]).trim();
    if (!s || seen[s]) continue;
    seen[s] = 1;
    out.push(s);
    if (max && out.length >= max) break;
  }
  return out;
}

function mergeSettings(raw) {
  var out = {};
  for (var k in DEFAULT_SETTINGS) out[k] = DEFAULT_SETTINGS[k];
  if (raw && typeof raw === "object") {
    for (var key in out) {
      if (!(key in raw)) continue;
      if (typeof out[key] === "boolean") {
        if (typeof raw[key] === "boolean") out[key] = raw[key];
      } else if (typeof out[key] === "number") {
        var n = Number(raw[key]);
        if (isFinite(n)) out[key] = n;
      }
    }
  }
  out.interval = clamp(Math.round(out.interval || 600), 150, 5000);
  out.delayNormal = clampDelay(out.delayNormal);
  out.delayLive = clampDelay(out.delayLive);
  return out;
}

var settings = mergeSettings(storeGet(CFG_KEY));

function saveSettings() {
  settings.interval = clamp(Math.round(settings.interval || 600), 150, 5000);
  settings.delayNormal = clampDelay(settings.delayNormal);
  settings.delayLive = clampDelay(settings.delayLive);
  storeSet(CFG_KEY, settings);
}

function resetSettings() {
  settings = mergeSettings(null);
  saveSettings();
}

function makeSetId(value) {
  var s = rawText(value).trim();
  return /^\d{3,}$/.test(s) ? s : "";
}

/* Everything the injector knows right now. Replaced field by field on URL
   changes; nothing here stores DOM references past a scan. */
var state = {
  href: location.href,
  mode: "page",
  setId: "",
  title: "",
  terms: [],
  termsSetId: "",
  _termsSig: "",
  _nextCacheEl: null,
  _nextCacheText: "",
  _nextCache: null,
  answered: Object.create(null),
  manual: [],
  manualCount: 0,
  index: { lookup: Object.create(null), loose: Object.create(null), keys: [], count: 0 },
  indexVersion: 0,
  indexDirty: true,
  source: "none",
  termsVersion: 0,
  cache: null,
  scan: null,
  scanAt: 0,
  lastScanAt: 0,
  lastPaintSig: "",
  lastTermsLoadAt: 0,
  loadRetryAt: 0,
  networkDirty: false,
  fetches: 0,
  ui: null,
  panelOpen: false,
  panelPos: null,
  bubblePos: null,
  tab: "answer",
  auto: { lastRun: 0, count: 0, lastKey: "" },
  delay: { key: "", since: 0, until: 0, matchStarted: false },
  advance: { lastAt: 0, sig: "" },
  match: {
    burstUntil: 0,
    pending: null,
    lastPair: null,
    lastClickAt: 0,
    failed: Object.create(null),
    nextTileId: 1,
    solvedPairs: 0,
    attempts: 0,
    logAt: 0
  },
  log: [],
  firstTermPreview: 0
};

function lookupText(text) {
  var n = norm(text);
  if (!n) return [];
  var hit = state.index.lookup[n];
  if (hit) return hit;
  var stripped = stripEndPunct(n);
  if (stripped && stripped !== n) {
    var loose = state.index.loose[stripped];
    if (loose) return loose;
  }
  return [];
}

function addLog(text, ok, detail) {
  var stamp = "";
  try {
    stamp = new Date().toLocaleTimeString([], { hour12: false });
  } catch (e) {
    stamp = String(Math.floor(nowMs() % 86400000));
  }
  state.log.unshift({ at: stamp, text: rawText(text), ok: ok !== false, detail: detail ? rawText(detail) : "" });
  if (state.log.length > 40) state.log.length = 40;
}

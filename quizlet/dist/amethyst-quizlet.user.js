// ==UserScript==
// @name         Amethyst Quizlet
// @namespace    llc.olltaterfx.amethyst.quizlet
// @version      0.3.0
// @description  On-device answer key, auto-answer and match solver for quizlet.com
// @match        https://quizlet.com/*
// @match        https://*.quizlet.com/*
// @match        https://quizlet.live/*
// @match        https://*.quizlet.live/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

/* AMETHYST QUIZLET — built from src/ (6 modules).
 * Injector for quizlet.com. Local only: no proxy, no certificate, no server.
 * Regenerate with: node tools/build.mjs
 */
(function () {
"use strict";

// ---- 00-header.js ----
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

// ---- 10-set.js ----
/* ---------- sets: Next.js state, DOM, network capture, cache ---------- */

var networkSets = Object.create(null);
var lastNetworkSetId = "";

function extractSetId(href) {
  var path = rawText(href || location.href);
  try {
    path = new URL(path, location.href).pathname;
  } catch (e) {
    path = path.replace(/^https?:\/\/[^/]+/i, "");
  }
  var m = path.match(/\/(\d{3,})(?:\/|$)/);
  return m ? m[1] : "";
}

function setIdFromLocation() {
  var fromPath = extractSetId(location.href);
  if (fromPath) return fromPath;
  try {
    var q = new URL(location.href).searchParams.get("setId");
    var sid = makeSetId(q);
    if (sid) return sid;
  } catch (e) {}
  return "";
}

function modeFromLocation() {
  var host = "";
  var path = "";
  try {
    host = location.hostname;
    path = location.pathname;
  } catch (e) {}
  if (/(^|\.)quizlet\.live$/.test(host) || /\/live(\/|$)/i.test(path)) return "live";
  if (/\/learn(\/|$)/i.test(path)) return "learn";
  if (/\/test(\/|$)/i.test(path)) return "test";
  if (/\/match(\/|$)/i.test(path)) return "match";
  if (/\/write(\/|$)/i.test(path)) return "write";
  if (/\/spell(\/|$)/i.test(path)) return "spell";
  if (/\/flash-?cards(\/|$)/i.test(path)) return "flashcards";
  if (/\/gravity(\/|$)/i.test(path)) return "gravity";
  if (/\/blast(\/|$)/i.test(path) || /\/\d{3,}\/blast(\/|$)/i.test(path)) return "blast";
  if (/\/blocks(\/|$)/i.test(path) || /\/\d{3,}\/blocks(\/|$)/i.test(path)) return "blocks";
  if (/\/charms(\/|$)/i.test(path) || /\/\d{3,}\/charms(\/|$)/i.test(path)) return "charms";
  if (/^\/(?:[a-z]{2}\/)?\d{3,}(?:\/|$)/i.test(path)) return "set";
  return "page";
}

function cleanTerms(list) {
  var out = [];
  var seen = Object.create(null);
  if (!list || !list.length) return out;
  for (var i = 0; i < list.length && out.length < MAX_TERMS; i++) {
    var t = list[i];
    if (!t) continue;
    var word = cleanSpaces(t.word);
    var def = cleanSpaces(t.def);
    if (!word || !def) continue;
    var key = norm(word) + "\u0001" + norm(def);
    if (!key) continue;
    if (seen[key]) continue;
    seen[key] = 1;
    out.push({
      id: t.id != null ? t.id : "t" + out.length,
      word: word,
      def: def
    });
  }
  return out;
}

/* ---------- generic JSON harvest ---------- */

function newHarvest() {
  return {
    terms: [],
    seen: Object.create(null),
    setId: "",
    itemSetId: "",
    containerTitle: "",
    nodes: 0,
    parsedStrings: 0,
    visited: typeof WeakSet !== "undefined" ? new WeakSet() : null
  };
}

function harvestSideText(side) {
  if (!side) return "";
  var media = side.media;
  if (!media || !media.length) {
    if (typeof side.text === "string") return cleanSpaces(side.text);
    return "";
  }
  var parts = [];
  for (var i = 0; i < media.length && i < 12; i++) {
    var m = media[i];
    if (!m) continue;
    if (typeof m.plainText === "string" && m.plainText) parts.push(m.plainText);
    else if (typeof m.text === "string" && m.text) parts.push(m.text);
  }
  return cleanSpaces(parts.join(" "));
}

function harvestAddTerm(ctx, id, word, def) {
  word = cleanSpaces(word);
  def = cleanSpaces(def);
  if (!word || !def || word.length > 1200 || def.length > 6000) return;
  if (ctx.terms.length >= MAX_TERMS) return;
  var key = norm(word) + "\u0001" + norm(def);
  if (ctx.seen[key]) return;
  ctx.seen[key] = 1;
  ctx.terms.push({ id: id != null ? id : "h" + ctx.terms.length, word: word, def: def });
}

function harvestCardSides(ctx, obj) {
  var sides = obj.cardSides;
  var word = "";
  var def = "";
  var plain = [];
  for (var i = 0; i < sides.length; i++) {
    var side = sides[i];
    if (!side) continue;
    var text = harvestSideText(side);
    if (!text) continue;
    plain.push(text);
    var label = rawText(side.label).toLowerCase();
    var isWord = label === "word" || label === "term" || side.sideId === 1;
    var isDef = label === "definition" || side.sideId === 2;
    if (!word && isWord) word = text;
    else if (!def && isDef) def = text;
  }
  if (!word && plain.length) word = plain[0];
  if (!def && plain.length > 1) def = plain[1];
  if (obj.studiableContainerId != null && !ctx.itemSetId) {
    ctx.itemSetId = makeSetId(obj.studiableContainerId);
  }
  harvestAddTerm(ctx, obj.id, word, def);
}

function walkHarvest(root, ctx) {
  if (root == null) return;
  if (ctx.nodes > 80000) return;

  if (typeof root === "string") {
    if (root.length < 120 || root.length > 8000000) return;
    var first = root.charAt(0);
    if (first !== "{" && first !== "[") {
      var ws = root.trim().charAt(0);
      if (ws !== "{" && ws !== "[") return;
    }
    if (root.indexOf("cardSides") === -1 && root.indexOf("studiableItems") === -1 && root.indexOf("studiableContainer") === -1) return;
    if (ctx.parsedStrings >= 80) return;
    ctx.parsedStrings++;
    var parsed = null;
    try {
      parsed = JSON.parse(root);
    } catch (e) {
      return;
    }
    walkHarvest(parsed, ctx);
    return;
  }

  if (typeof root !== "object") return;
  if (ctx.visited) {
    if (ctx.visited.has(root)) return;
    ctx.visited.add(root);
  }
  ctx.nodes++;

  if (Array.isArray(root)) {
    for (var i = 0; i < root.length; i++) walkHarvest(root[i], ctx);
    return;
  }

  var obj = root;

  /* Quizlet set container records carry id + title + numTerms */
  if (typeof obj.title === "string" && obj.id != null &&
      ("numTerms" in obj || "wordLang" in obj || "defLang" in obj || "purchasableType" in obj)) {
    var cid = makeSetId(obj.id);
    if (cid) ctx.setId = cid;
    if (obj.title) ctx.containerTitle = cleanSpaces(obj.title);
  }

  /* redux studiableData wrapper */
  if (obj.studiableContainer && typeof obj.studiableContainer === "object") {
    var container = obj.studiableContainer;
    if (typeof container.title === "string" && container.title) ctx.containerTitle = cleanSpaces(container.title);
    var scId = makeSetId(container.id);
    if (scId) ctx.setId = scId;
  }

  if (Array.isArray(obj.cardSides)) {
    harvestCardSides(ctx, obj);
  } else if (typeof obj.word === "string" && typeof obj.definition === "string" && obj.word && obj.definition) {
    harvestAddTerm(ctx, obj.id, obj.word, obj.definition);
  }

  for (var key in obj) {
    if (key === "cardSides") continue;
    var v = obj[key];
    if (v == null) continue;
    if (typeof v === "string") {
      if (v.length >= 120) walkHarvest(v, ctx);
    } else if (typeof v === "object") {
      walkHarvest(v, ctx);
    }
  }
}

function harvestFromJson(json) {
  var ctx = newHarvest();
  try {
    walkHarvest(json, ctx);
  } catch (e) {
    dlog("harvest error", e);
  }
  return {
    terms: ctx.terms,
    setId: ctx.setId || ctx.itemSetId || "",
    title: cleanSpaces(ctx.containerTitle)
  };
}

function harvestNextData() {
  var el = document.getElementById("__NEXT_DATA__");
  if (!el) return null;
  var text = el.textContent || "";
  if (!text) return null;
  if (state._nextCacheEl === el && state._nextCacheText === text) return state._nextCache;
  var json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return null;
  }
  var h = harvestFromJson(json);
  if (!h.setId && json && json.query && json.query.setId) h.setId = makeSetId(json.query.setId);
  if (!h.title && json && json.props && json.props.pageProps) {
    var pp = json.props.pageProps;
    if (pp.setPage && pp.setPage.set && typeof pp.setPage.set.title === "string") {
      h.title = cleanSpaces(pp.setPage.set.title);
    }
  }
  state._nextCacheEl = el;
  state._nextCacheText = text;
  state._nextCache = h;
  return h;
}

/* ---------- DOM harvest (set list + flashcards) ---------- */

function textOfNode(el) {
  if (!el) return "";
  var out = "";
  try {
    out = el.textContent || "";
  } catch (e) {}
  return cleanSpaces(out);
}

function domTerms() {
  var out = [];
  var seen = Object.create(null);

  function push(word, def, id) {
    word = cleanSpaces(word);
    def = cleanSpaces(def);
    if (!word || !def || word.length > 1200 || def.length > 6000) return;
    var key = norm(word) + "\u0001" + norm(def);
    if (seen[key] || out.length >= MAX_TERMS) return;
    seen[key] = 1;
    out.push({ id: id != null ? id : "d" + out.length, word: word, def: def });
  }

  try {
    /* set page: rows of word/definition sides */
    var rows = document.querySelectorAll('[data-testid="terms-list"] [aria-label="Term"]');
    for (var i = 0; i < rows.length; i++) {
      var sides = rows[i].querySelectorAll('[data-testid="set-page-term-card-side"]');
      if (sides.length >= 2) push(textOfNode(sides[0]), textOfNode(sides[1]), "d" + i);
    }

    /* flashcards: front + back faces are both server-rendered */
    if (out.length < 2) {
      var fronts = document.querySelectorAll('[data-testid="Card-front"]');
      var backs = document.querySelectorAll('[data-testid="Card-back"]');
      if (fronts.length && backs.length) {
        var count = Math.min(fronts.length, backs.length);
        for (var j = 0; j < count; j++) push(textOfNode(fronts[j]), textOfNode(backs[j]), "d" + j);
      }
    }

    /* older card markup: Term and Definition testids in one card */
    if (!out.length) {
      var terms = document.querySelectorAll('[data-testid="Term"]');
      for (var k = 0; k < terms.length && k < 60; k++) {
        var scope = terms[k].closest('[data-testid="Card"], [data-testid="Card-front"], li, [role="listitem"]');
        var defEl = scope && scope.querySelector('[data-testid="Definition"]');
        if (scope && defEl) push(textOfNode(terms[k]), textOfNode(scope.querySelector('[data-testid="Card-back"]') || defEl), "d" + k);
      }
    }
  } catch (e) {
    dlog("domTerms error", e);
  }
  return out;
}

function titleFromDocument() {
  var t = rawText(document.title);
  if (!t) return "";
  t = t.replace(/\s*\|\s*Quizlet.*$/i, "").trim();
  t = t.replace(/^(Flashcards|Learn|Test|Match|Write|Spell|Blocks|Blast|Live)\s*[:\-–—]\s*/i, "");
  t = t.replace(/^(Flashcards|Learn|Test|Match|Write|Spell)\s+/i, "");
  t = t.replace(/\s+(Flashcards|Learn|Test|Match|Write|Spell)\s*$/i, "");
  return cleanSpaces(t);
}

/* ---------- local cache ---------- */

function sanitizeCacheEntry(setId, entry) {
  if (!entry || !Array.isArray(entry.terms)) return null;
  var terms = [];
  for (var i = 0; i < entry.terms.length && terms.length < 3000; i++) {
    var pair = entry.terms[i];
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
    var word = cleanSpaces(pair[0]);
    var def = cleanSpaces(pair[1]);
    if (!word || !def) continue;
    terms.push({ id: setId + ":" + terms.length, word: word, def: def });
  }
  if (!terms.length) return null;
  return {
    title: cleanSpaces(entry.title || ""),
    terms: terms,
    source: rawText(entry.source || "cache"),
    at: Number(entry.at) || 0
  };
}

function readCacheStore() {
  var raw = storeGet(CACHE_KEY);
  var out = Object.create(null);
  if (!raw || typeof raw !== "object") return out;
  for (var key in raw) {
    if (!/^\d{3,}$/.test(key)) continue;
    var entry = sanitizeCacheEntry(key, raw[key]);
    if (entry) out[key] = entry;
  }
  return out;
}

function pruneCache(cache) {
  var ids = Object.keys(cache);
  ids.sort(function (a, b) {
    return (cache[a].at || 0) - (cache[b].at || 0);
  });
  while (ids.length > MAX_STORED_SETS) {
    delete cache[ids.shift()];
  }
  var json = "";
  try {
    json = JSON.stringify(cache);
  } catch (e) {
    return cache;
  }
  var guard = 0;
  while (json.length > CACHE_BUDGET && ids.length > 1 && guard++ < 64) {
    delete cache[ids.shift()];
    try {
      json = JSON.stringify(cache);
    } catch (e) {
      break;
    }
  }
  return cache;
}

function cachePut(setId, title, terms, source) {
  setId = makeSetId(setId);
  if (!setId || !terms || !terms.length) return;
  if (!state.cache) state.cache = readCacheStore();
  var pairs = [];
  for (var i = 0; i < terms.length && pairs.length < 3000; i++) {
    pairs.push([terms[i].word, terms[i].def]);
  }
  state.cache[setId] = {
    title: cleanSpaces(title || ""),
    terms: pairs,
    source: source || "cache",
    at: Date.now()
  };
  pruneCache(state.cache);
  if (!storeSet(CACHE_KEY, state.cache)) {
    pruneCache(state.cache);
    storeSet(CACHE_KEY, state.cache);
  }
}

function cacheTermsEntry(setId, entry) {
  var list = [];
  if (!entry || !entry.terms) return list;
  for (var i = 0; i < entry.terms.length; i++) {
    list.push(entry.terms[i]);
  }
  return list;
}

function latestCacheEntry(cache) {
  var bestId = "";
  var bestAt = -1;
  for (var id in cache) {
    if ((cache[id].at || 0) > bestAt) {
      bestAt = cache[id].at || 0;
      bestId = id;
    }
  }
  return bestId ? { setId: bestId, entry: cache[bestId] } : null;
}

/* ---------- network capture ---------- */

function noteNetworkPayload(payload, url) {
  if (payload == null) return;
  if (typeof payload === "string") {
    if (payload.length < 40 || payload.length > 8000000) return;
    if (payload.indexOf("cardSides") === -1 && payload.indexOf("studiableItems") === -1 && payload.indexOf("studiableContainer") === -1) return;
    try {
      payload = JSON.parse(payload);
    } catch (e) {
      return;
    }
  }
  if (typeof payload !== "object") return;
  var h = harvestFromJson(payload);
  if (!h.terms.length) return;
  state.fetches++;
  var sid = h.setId || "";
  if (!sid) return;
  var prev = networkSets[sid];
  networkSets[sid] = {
    setId: sid,
    title: h.title || (prev && prev.title) || "",
    terms: h.terms,
    at: Date.now()
  };
  lastNetworkSetId = sid;
  cachePut(sid, networkSets[sid].title, h.terms, "network");
  var current = setIdFromLocation();
  var live = modeFromLocation() === "live";
  if (sid === current || live) state.networkDirty = true;
  if (!prev) addLog("captured set " + sid + " (" + h.terms.length + " terms)", true);
}

function peekFetchResponse(res, url) {
  if (!res || typeof res.clone !== "function") return;
  var ct = "";
  try {
    ct = (res.headers && res.headers.get && res.headers.get("content-type")) || "";
  } catch (e) {}
  if (ct && ct.toLowerCase().indexOf("json") === -1) return;
  var copy = null;
  try {
    copy = res.clone();
  } catch (e) {
    return;
  }
  copy.text().then(function (text) {
    try {
      noteNetworkPayload(text, url);
    } catch (e) {}
  }, function () {});
}

function hookNetwork() {
  if (window.__amethystQuizletNetHooked) return;
  window.__amethystQuizletNetHooked = true;
  try {
    if (typeof window.fetch === "function") {
      var origFetch = window.fetch;
      window.fetch = function () {
        var args = arguments;
        var url = "";
        try {
          if (typeof args[0] === "string") url = args[0];
          else if (args[0] && args[0].url) url = args[0].url;
        } catch (e) {}
        var p = origFetch.apply(this, args);
        try {
          if (p && typeof p.then === "function") {
            p.then(function (res) {
              try {
                peekFetchResponse(res, url);
              } catch (e) {}
            }, function () {});
          }
        } catch (e) {}
        return p;
      };
    }
  } catch (e) {}

  try {
    if (typeof XMLHttpRequest !== "undefined") {
      var proto = XMLHttpRequest.prototype;
      var origOpen = proto.open;
      var origSend = proto.send;
      proto.open = function (method, url) {
        try {
          this.__amethystUrl = rawText(url);
        } catch (e) {}
        return origOpen.apply(this, arguments);
      };
      proto.send = function () {
        var xhr = this;
        try {
          xhr.addEventListener("load", function () {
            try {
              if (xhr.status < 200 || xhr.status >= 300) return;
              var ct = "";
              try {
                ct = xhr.getResponseHeader("content-type") || "";
              } catch (e) {}
              if (ct && ct.toLowerCase().indexOf("json") === -1) return;
              var body = null;
              if (xhr.responseType === "json") body = xhr.response;
              else if (!xhr.responseType || xhr.responseType === "text") body = xhr.responseText;
              if (body != null) noteNetworkPayload(body, xhr.__amethystUrl || "");
            } catch (e) {}
          });
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
    }
  } catch (e) {}
}

/* ---------- index ---------- */

function addIndexSide(map, key, term, side, answer) {
  if (!key) return;
  var arr = map[key];
  if (!arr) {
    arr = [];
    map[key] = arr;
  }
  for (var i = 0; i < arr.length; i++) {
    if (arr[i].term.id === term.id && arr[i].side === side) return;
  }
  if (arr.length < 8) arr.push({ term: term, side: side, answer: answer });
}

function rebuildIndex() {
  var lookup = Object.create(null);
  var loose = Object.create(null);
  var seen = Object.create(null);
  var count = 0;
  var manualCount = 0;

  function addTerm(t, manual) {
    if (!t) return;
    var word = cleanSpaces(t.word);
    var def = cleanSpaces(t.def);
    if (!word || !def) return;
    var wKey = norm(word);
    var dKey = norm(def);
    if (!wKey || !dKey) return;
    var id = wKey + "\u0001" + dKey;
    if (seen[id]) return;
    seen[id] = 1;
    count++;
    if (manual) manualCount++;
    var entry = { id: t.id != null ? t.id : "x" + count, word: word, def: def, manual: !!manual };
    addIndexSide(lookup, wKey, entry, "word", def);
    addIndexSide(lookup, dKey, entry, "def", word);
    state.indexDirty = false;
    var ws = stripEndPunct(wKey);
    if (ws) addIndexSide(loose, ws, entry, "word", def);
    var ds = stripEndPunct(dKey);
    if (ds) addIndexSide(loose, ds, entry, "def", word);
  }

  for (var i = 0; i < state.terms.length; i++) addTerm(state.terms[i], false);
  for (var j = 0; j < state.manual.length; j++) addTerm(state.manual[j], true);

  var keys = Object.keys(lookup);
  keys.sort(function (a, b) {
    return b.length - a.length;
  });
  if (keys.length > MAX_INLINE_KEYS) keys = keys.slice(0, MAX_INLINE_KEYS);

  state.index = { lookup: lookup, loose: loose, keys: keys, count: count };
  state.manualCount = manualCount;
  state.indexVersion++;
  state.indexDirty = false;
}

/* All terms a piece of text could be prompting. Exact key matches first;
   then mentions inside a sentence (boundary-checked, longest keys first). */
function candidatesForText(text) {
  var n = norm(text);
  var out = [];
  if (!n) return out;
  var exact = lookupText(n);
  if (exact.length) {
    for (var i = 0; i < exact.length; i++) {
      out.push({ term: exact[i].term, side: exact[i].side, answer: exact[i].answer, exact: true });
    }
    return out;
  }
  if (n.length < 3 || n.length > 700) return out;
  var keys = state.index.keys;
  var found = 0;
  for (var k = 0; k < keys.length && found < 6; k++) {
    var key = keys[k];
    if (key.length < 2 || key.length > n.length) continue;
    if (key.indexOf(" ") === -1 && key.length < 3) continue;
    var from = 0;
    while (found < 6) {
      var pos = n.indexOf(key, from);
      if (pos < 0) break;
      from = pos + 1;
      var before = pos > 0 ? n.charAt(pos - 1) : "";
      var after = pos + key.length < n.length ? n.charAt(pos + key.length) : "";
      var firstKey = key.charAt(0);
      var lastKey = key.charAt(key.length - 1);
      if (isAsciiWordChar(firstKey) && isAsciiWordChar(before)) continue;
      if (isAsciiWordChar(lastKey) && isAsciiWordChar(after)) continue;
      var list = state.index.lookup[key];
      if (list) {
        for (var c = 0; c < list.length && found < 6; c++) {
          out.push({ term: list[c].term, side: list[c].side, answer: list[c].answer, exact: false, key: key });
          found++;
        }
      }
      break;
    }
  }
  return out;
}

/* ---------- manual terms ---------- */

function parseManualText(text) {
  var out = [];
  var lines = rawText(text).split(/\r?\n/);
  for (var i = 0; i < lines.length && out.length < 2000; i++) {
    var line = lines[i].replace(/\u00a0/g, " ");
    if (!line.trim()) continue;
    if (/^(word|term|question)\s*[\t|]\s*(definition|def|answer)\s*$/i.test(line.trim())) continue;
    var word = "";
    var def = "";
    var tab = line.indexOf("\t");
    if (tab > 0) {
      word = line.slice(0, tab);
      def = line.slice(tab + 1);
    } else if (line.indexOf(" | ") > 0) {
      var p = line.split(" | ");
      word = p.shift();
      def = p.join(" | ");
    } else if (line.indexOf(" - ") > 0) {
      var dash = line.indexOf(" - ");
      word = line.slice(0, dash);
      def = line.slice(dash + 3);
    } else if (line.indexOf(" – ") > 0) {
      var ndash = line.indexOf(" – ");
      word = line.slice(0, ndash);
      def = line.slice(ndash + 3);
    } else if (line.indexOf(" — ") > 0) {
      var mdash = line.indexOf(" — ");
      word = line.slice(0, mdash);
      def = line.slice(mdash + 3);
    } else {
      continue;
    }
    word = cleanSpaces(word);
    def = cleanSpaces(def);
    if (word && def) out.push({ id: "m" + out.length, word: word, def: def });
  }
  return out;
}

function loadManualTerms() {
  var raw = storeGet(MANUAL_KEY);
  var list = [];
  if (Array.isArray(raw)) {
    for (var i = 0; i < raw.length && list.length < 2000; i++) {
      var pair = raw[i];
      if (!Array.isArray(pair)) continue;
      var word = cleanSpaces(pair[0]);
      var def = cleanSpaces(pair[1]);
      if (word && def) list.push({ id: "m" + list.length, word: word, def: def });
    }
  }
  state.manual = list;
  return list;
}

function saveManualTerms(list) {
  var pairs = [];
  for (var i = 0; i < list.length; i++) pairs.push([list[i].word, list[i].def]);
  storeSet(MANUAL_KEY, pairs);
}

function importManualTerms(text) {
  var parsed = parseManualText(text);
  if (!parsed.length) {
    addLog("paste ignored — no word/definition lines found", false);
    return 0;
  }
  state.manual = parsed;
  saveManualTerms(parsed);
  rebuildIndex();
  state.termsVersion++;
  state.lastPaintSig = "";
  addLog("imported " + parsed.length + " manual term" + (parsed.length === 1 ? "" : "s"), true);
  refreshNow();
  return parsed.length;
}

function clearManualTerms() {
  state.manual = [];
  storeSet(MANUAL_KEY, []);
  rebuildIndex();
  state.termsVersion++;
  state.lastPaintSig = "";
  addLog("manual terms cleared", true);
  refreshNow();
}

/* ---------- selecting the terms for the page ---------- */

function loadSetNow(reason) {
  var mode = modeFromLocation();
  state.mode = mode;
  var urlId = setIdFromLocation();
  if (!state.cache) state.cache = readCacheStore();

  var candidates = [];

  function addCandidate(source, terms, setId, title) {
    var cleaned = cleanTerms(terms);
    if (!cleaned.length) return;
    if (source === "dom") {
      if (mode !== "set" && mode !== "flashcards") return;
      if (mode === "set" && cleaned.length < 2) return;
    }
    if (mode === "flashcards" && source === "next" && cleaned.length < 2) {
      /* only one card rendered; the redux deck is complete, so keep it */
    }
    candidates.push({ source: source, terms: cleaned, setId: setId || "", title: title || "" });
  }

  var next = harvestNextData();
  if (next && next.terms.length) {
    if (!urlId || !next.setId || next.setId === urlId) {
      addCandidate("next", next.terms, urlId || next.setId, next.title);
    }
  }

  if (urlId && networkSets[urlId]) {
    var net = networkSets[urlId];
    addCandidate("network", net.terms, urlId, net.title);
  }

  if (mode === "set" || mode === "flashcards") {
    addCandidate("dom", domTerms(), urlId, "");
  }

  if (urlId && state.cache && state.cache[urlId]) {
    var cached = state.cache[urlId];
    addCandidate("cache", cacheTermsEntry(urlId, cached), urlId, cached.title);
  }

  if (mode === "live" && !urlId) {
    if (lastNetworkSetId && networkSets[lastNetworkSetId]) {
      var liveNet = networkSets[lastNetworkSetId];
      addCandidate("network", liveNet.terms, liveNet.setId, liveNet.title);
    }
  }

  var chosen = null;
  for (var i = 0; i < candidates.length; i++) {
    var c = candidates[i];
    if (!chosen || c.terms.length > chosen.terms.length) chosen = c;
  }

  /* a set id is now known: never keep showing a different set's terms */
  if (urlId && state.terms.length && state.termsSetId && state.termsSetId !== urlId) {
    state.terms = [];
    state.indexDirty = true;
    state.termsVersion++;
    state.lastPaintSig = "";
  }

  if (chosen) {
    var chosenId = urlId || chosen.setId || "";
    var title = chosen.title || (state.termsSetId === chosenId ? state.title : "") || titleFromDocument();
    var sig = chosen.terms.length + "|" + chosen.terms[0].word + "|" + chosen.terms[chosen.terms.length - 1].word + "|" + chosenId + "|" + title;
    if (sig !== state._termsSig) {
      state._termsSig = sig;
      state.terms = chosen.terms;
      state.termsSetId = chosenId;
      state.setId = chosenId;
      state.title = title;
      state.source = chosen.source;
      rebuildIndex();
      state.termsVersion++;
      state.lastPaintSig = "";
      if (chosen.source === "next" || chosen.source === "network" || chosen.source === "dom") {
        cachePut(chosenId, title, chosen.terms, chosen.source);
      }
      addLog("set loaded: " + chosen.terms.length + " terms · " + chosen.source, true);
    }
    state.loadRetryAt = 0;
    state.lastTermsLoadAt = nowMs();
    state.networkDirty = false;
    if (state.indexDirty) rebuildIndex();
    return true;
  }

  if (urlId && (state.setId !== urlId || (chosenId && state.setId !== chosenId))) {
    state.setId = urlId;
    state.title = "";
  }
  if (mode === "page") return false;
  state.lastTermsLoadAt = nowMs();
  state.loadRetryAt = nowMs() + 700;
  if (state.indexDirty) rebuildIndex();
  if (reason !== "retry") dlog("no terms yet", reason || "");
  return false;
}

function ensureTermsLoaded(now) {
  if (state.networkDirty) {
    var had = state.terms.length || state.manual.length;
    loadSetNow("network");
    if (had || state.networkDirty) return;
  }
  if (state.terms.length || state.manual.length) {
    return;
  }
  if (now - state.lastTermsLoadAt < 900) return;
  loadSetNow("retry");
}

function clearSetCache() {
  state.cache = Object.create(null);
  state._termsSig = "";
  storeDel(CACHE_KEY);
  addLog("set cache cleared", true);
  refreshNow();
}

hookNetwork();

// ---- 20-scan.js ----
/* ---------- scanning: prompt, options, inputs, selects, match tiles ---------- */

var PROMPT_SKIP_ANCESTOR = "nav, header, footer, aside, [role='navigation'], [role='banner'], [role='contentinfo'], [role='search'], [role='menu'], [role='menubar'], [role='toolbar']";
var CONTROL_SEL = "button, a, input, select, textarea, option, [role='button'], [role='radio'], [role='option'], [role='checkbox'], [role='menuitem'], [role='tab'], [role='switch'], [role='slider'], [role='spinbutton'], [contenteditable='true'], [contenteditable='']";
var OPTION_SEL = "button, [role='button'], [role='radio'], [role='option'], [role='checkbox'], label, [data-testid*='answer'], [data-testid*='choice'], [data-testid*='option']";
var ADVANCE_RE = /^(next|next question|next term|next card|next problem|continue|keep going|got it!?|i got it!?|study again|try again|see results|view results|finish|done|play again)$/i;

var IS_BLOCK_TAG = {
  DIV: 1, P: 1, SECTION: 1, ARTICLE: 1, MAIN: 1, HEADER: 1, FOOTER: 1, NAV: 1, ASIDE: 1,
  UL: 1, OL: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, BLOCKQUOTE: 1,
  TD: 1, TH: 1, TR: 1, TABLE: 1, BR: 1, HR: 1, DT: 1, DD: 1, FIGCAPTION: 1, FIGURE: 1,
  FORM: 1, FIELDSET: 1, LEGEND: 1, PRE: 1
};

function insideHost(el) {
  if (!el) return true;
  if (el.id === HOST_ID) return true;
  try {
    if (el.closest && el.closest("#" + HOST_ID)) return true;
  } catch (e) {}
  return false;
}

function nodeVisible(el, cache) {
  if (!el || el.nodeType !== 1) return false;
  if (cache && cache.has(el)) return cache.get(el);
  var vis = true;
  if (insideHost(el)) vis = false;
  if (vis && (el.hidden || el.getAttribute("aria-hidden") === "true")) vis = false;
  if (vis) {
    var tag = rawText(el.tagName).toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "HEAD" || tag === "META" || tag === "LINK" || tag === "TITLE") vis = false;
  }
  if (vis) {
    var st = null;
    try {
      st = window.getComputedStyle ? window.getComputedStyle(el) : null;
    } catch (e) {}
    if (st && (st.display === "none" || st.visibility === "hidden" || st.visibility === "collapse" || st.opacity === "0")) vis = false;
  }
  if (vis && el.parentElement) vis = nodeVisible(el.parentElement, cache);
  if (cache) cache.set(el, vis);
  return vis;
}

function isElVisible(el) {
  return nodeVisible(el, new WeakMap());
}

/* Visible text of a subtree, respecting aria-hidden/hidden/display on
   descendants. skipControls drops form controls, buttons and links so a
   row label does not swallow the option text. */
function visibleText(root, skipControls) {
  if (!root) return "";
  var parts = [];
  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      parts.push(node.nodeValue || "");
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.id === HOST_ID) return;
    var tag = rawText(node.tagName).toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") return;
    if (node.hidden || node.getAttribute("aria-hidden") === "true") return;
    if (skipControls && (tag === "SELECT" || tag === "OPTION" || tag === "BUTTON" || tag === "INPUT" || tag === "TEXTAREA" || tag === "A")) return;
    var block = !!IS_BLOCK_TAG[tag];
    if (block) parts.push(" ");
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
    if (block) parts.push(" ");
  }
  try {
    walk(root);
  } catch (e) {}
  return cleanSpaces(parts.join(""));
}

function isForcePromptEl(el) {
  var tag = rawText(el.tagName).toUpperCase();
  if (/^H[1-6]$/.test(tag)) return true;
  if (el.getAttribute && el.getAttribute("role") === "heading") return true;
  var tid = (el.getAttribute && el.getAttribute("data-testid")) || "";
  if (tid && /question|prompt|term|definition|card|word|answer|sentence|phrase|concept/i.test(tid)) return true;
  return false;
}

function collectBlocks(visCache) {
  var out = [];
  var body = document.body;
  if (!body) return out;
  var count = 0;
  var seenNorm = Object.create(null);

  function consider(el) {
    if (out.length >= 360) return;
    if (el.id === HOST_ID) return;
    if (!nodeVisible(el, visCache)) return;
    if (el.closest && (el.closest(CONTROL_SEL) || el.closest(PROMPT_SKIP_ANCESTOR))) return;
    var txt = visibleText(el, true);
    if (!txt || txt.length > 700) return;
    var n = norm(txt);
    if (!n) return;
    var depth = 0;
    var p = el;
    while (p && p !== body) {
      depth++;
      p = p.parentElement;
    }
    out.push({ el: el, text: txt, norm: n, depth: depth, force: isForcePromptEl(el) });
  }

  function walk(node, depth) {
    if (!node || out.length >= 360 || count > 30000 || depth > 70) return;
    if (node.nodeType !== 1) return;
    count++;
    if (node.id === HOST_ID) return;
    var tag = rawText(node.tagName).toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") return;
    if (node.matches && node.matches(CONTROL_SEL)) return;
    if (node.matches && node.matches(PROMPT_SKIP_ANCESTOR)) return;
    if (!nodeVisible(node, visCache)) return;
    var directText = false;
    var childEl = false;
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        if (c.nodeValue && /\S/.test(c.nodeValue)) directText = true;
      } else if (c.nodeType === 1) {
        childEl = true;
      }
    }
    if (directText || (childEl && isForcePromptEl(node))) consider(node);
    for (var ch = node.firstChild; ch; ch = ch.nextSibling) {
      if (ch.nodeType === 1) walk(ch, depth + 1);
    }
  }

  try {
    walk(body, 0);
  } catch (e) {
    dlog("collectBlocks error", e);
  }
  /* exact-duplicate blocks from nested wrappers: keep the deepest element,
     it gives the tightest highlight ring */
  var deduped = [];
  for (var i = 0; i < out.length; i++) {
    var b = out[i];
    if (seenNorm[b.norm] === undefined) {
      seenNorm[b.norm] = deduped.length;
      deduped.push(b);
    } else {
      var prev = deduped[seenNorm[b.norm]];
      if (b.depth > prev.depth) deduped[seenNorm[b.norm]] = b;
    }
  }
  return deduped;
}

function exactCandidates(text) {
  var n = norm(text);
  if (!n) return [];
  var hit = lookupText(n);
  var out = [];
  for (var i = 0; i < hit.length; i++) {
    out.push({ term: hit[i].term, side: hit[i].side, answer: hit[i].answer, exact: true });
  }
  return out;
}

function hasBoundary(text, pos, len) {
  var before = pos > 0 ? text.charAt(pos - 1) : "";
  var after = pos + len < text.length ? text.charAt(pos + len) : "";
  var first = text.charAt(pos);
  var last = text.charAt(pos + len - 1);
  if (isAsciiWordChar(first) && isAsciiWordChar(before)) return false;
  if (isAsciiWordChar(last) && isAsciiWordChar(after)) return false;
  return true;
}

function matchScore(optNorm, ansNorm) {
  if (!optNorm || !ansNorm) return 0;
  if (optNorm === ansNorm) return 100;
  var a = stripEndPunct(ansNorm);
  var b = stripEndPunct(optNorm);
  if (a && b === a) return 95;
  var pref = optNorm.replace(/^(?:\(?[a-d]\)?|[1-9]|[ivx]{1,4})\s*[).:\-]?\s+/, "");
  if (pref && pref !== optNorm) {
    if (pref === ansNorm || stripEndPunct(pref) === a) return 92;
  }
  if (a.length >= 2) {
    var pos = optNorm.indexOf(a);
    if (pos !== -1 && hasBoundary(optNorm, pos, a.length)) return 70;
  }
  if (ansNorm.length >= 2) {
    var pos2 = ansNorm.indexOf(optNorm);
    if (pos2 !== -1 && hasBoundary(ansNorm, pos2, optNorm.length)) return 42;
  }
  return 0;
}

function optionElementsIn(root) {
  var scope = root || document;
  if (!scope || !scope.querySelectorAll) return [];
  var raw = [];
  var cache = new WeakMap();
  var nodes;
  try {
    nodes = scope.querySelectorAll(OPTION_SEL);
  } catch (e) {
    return [];
  }
  for (var i = 0; i < nodes.length && raw.length < 90; i++) {
    var el = nodes[i];
    if (el.id === HOST_ID) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    if (el.getAttribute("aria-hidden") === "true") continue;
    if (!nodeVisible(el, cache)) continue;
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) continue;
    var txt = visibleText(el, false);
    if (!txt || txt.length > 280) continue;
    var n = norm(txt);
    if (!n) continue;
    raw.push({ el: el, text: txt, norm: n });
  }
  /* drop wrappers whose text is only a nested option's text */
  var out = [];
  for (var a = 0; a < raw.length; a++) {
    var outer = raw[a];
    var nested = false;
    for (var b = 0; b < raw.length; b++) {
      if (a === b) continue;
      var inner = raw[b];
      if (outer.el !== inner.el && outer.el.contains(inner.el) && outer.norm === inner.norm) {
        nested = true;
        break;
      }
    }
    if (!nested) out.push(outer);
  }
  return out;
}

function findOptionScope(promptEl) {
  var el = promptEl;
  for (var depth = 0; depth < 8 && el && el !== document.body; depth++) {
    var opts = optionElementsIn(el);
    if (opts.length >= 2) return { root: el, options: opts };
    el = el.parentElement;
  }
  return { root: document, options: optionElementsIn(document) };
}

function pickOption(options, answerRaw) {
  var ans = norm(answerRaw);
  var best = null;
  for (var i = 0; i < options.length; i++) {
    var score = matchScore(options[i].norm, ans);
    if (!score) continue;
    if (!best || score > best.score || (score === best.score && options[i].text.length < best.option.text.length)) {
      best = { option: options[i], score: score };
    }
  }
  return best;
}

function looksLikeSearchInput(el) {
  var type = rawText(el.getAttribute("type")).toLowerCase();
  if (type === "search") return true;
  var hint = [
    rawText(el.getAttribute("aria-label")),
    rawText(el.getAttribute("title")),
    rawText(el.getAttribute("placeholder")),
    rawText(el.getAttribute("name")),
    rawText(el.getAttribute("id"))
  ].join(" ");
  return /(^|[^a-z])(search|filter|find)([^a-z]|$)/i.test(hint);
}

function isUsableInput(el, cache) {
  if (!el || el.nodeType !== 1) return false;
  if (insideHost(el)) return false;
  if (el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true") return false;
  if (!nodeVisible(el, cache)) return false;
  if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) return false;
  var tag = rawText(el.tagName).toUpperCase();
  if (tag === "INPUT") {
    var type = rawText(el.getAttribute("type") || "text").toLowerCase();
    if (type === "hidden" || type === "checkbox" || type === "radio" || type === "submit" || type === "button" || type === "file" || type === "range" || type === "color" || type === "image" || type === "number" || type === "date") return false;
    if (looksLikeSearchInput(el)) return false;
    return true;
  }
  if (tag === "TEXTAREA") {
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) return false;
    return true;
  }
  var ce = el.getAttribute("contenteditable");
  if (ce === "true" || ce === "") return true;
  return false;
}

function visibleInputsIn(root, visCache) {
  var scope = root || document;
  if (!scope || !scope.querySelectorAll) return [];
  var nodes = scope.querySelectorAll("input, textarea, [contenteditable='true'], [contenteditable='']");
  var out = [];
  for (var i = 0; i < nodes.length && out.length < 25; i++) {
    if (isUsableInput(nodes[i], visCache)) out.push(nodes[i]);
  }
  return out;
}

function findInputForPrompt(promptEl, visCache) {
  var el = promptEl;
  for (var depth = 0; depth < 6 && el && el !== document.body; depth++) {
    var list = visibleInputsIn(el, visCache);
    if (list.length) return list[0];
    el = el.parentElement;
  }
  var all = visibleInputsIn(document, visCache);
  return all.length === 1 ? all[0] : null;
}

/* ----- matching dropdowns (Test matching questions) ----- */

function realSelectOptions(select) {
  var rawOpts = [];
  var opts = select.options;
  if (!opts) return rawOpts;
  for (var i = 0; i < opts.length && i < 60; i++) {
    var o = opts[i];
    if (!o || o.disabled || o.hidden) continue;
    var text = cleanSpaces(o.textContent || o.text || "");
    if (!text) continue;
    if (rawText(o.value) === "") continue;
    if (/^(select|choose|pick)( an?| the)?( option| answer| term| definition)?\.{0,3}$/i.test(text)) continue;
    rawOpts.push({ el: o, text: text, norm: norm(text), value: o.value });
  }
  return rawOpts;
}

function selectRowInfo(select) {
  var el = select.parentElement;
  for (var depth = 0; depth < 5 && el && el !== document.body; depth++) {
    var txt = visibleText(el, true);
    if (txt && txt.length <= 600) {
      var cands = candidatesForText(txt);
      if (cands.length) {
        var resolved = [];
        var rawOpts = realSelectOptions(select);
        for (var c = 0; c < cands.length; c++) {
          var expected = cands[c].answer;
          var pick = pickOption(rawOpts, expected);
          if (pick && pick.score >= 70) {
            resolved.push({ candidate: cands[c], option: pick.option, score: pick.score });
          }
        }
        if (resolved.length) {
          resolved.sort(function (a, b) {
            return b.score - a.score;
          });
          return { rowEl: el, text: txt, candidates: cands, resolved: resolved, options: rawOpts };
        }
      }
    }
    el = el.parentElement;
  }
  return null;
}

function scanSelects(visCache) {
  var out = [];
  var nodes;
  try {
    nodes = document.querySelectorAll("select");
  } catch (e) {
    return out;
  }
  for (var i = 0; i < nodes.length && out.length < 40; i++) {
    var sel = nodes[i];
    if (!nodeVisible(sel, visCache)) continue;
    if (sel.disabled || sel.getAttribute("aria-disabled") === "true") continue;
    if (sel.closest && sel.closest(PROMPT_SKIP_ANCESTOR)) continue;
    var rawOpts = realSelectOptions(sel);
    if (rawOpts.length < 1) continue;
    var info = selectRowInfo(sel);
    if (!info) continue;
    var hit = info.resolved[0];
    var expectedNorm = norm(hit.candidate.answer);
    var sig = norm(info.text) + "|" + expectedNorm;
    var solved = sel.getAttribute("data-amethyst-solved") === sig;
    var current = rawText(sel.value);
    var already = current === rawText(hit.option.value);
    out.push({
      el: sel,
      rowEl: info.rowEl,
      rowText: info.text,
      candidate: hit.candidate,
      answer: hit.candidate.answer,
      option: hit.option,
      sig: sig,
      solved: solved || already,
      score: hit.score,
      options: info.options.map(function (o) { return o.text; })
    });
  }
  return out;
}

/* ----- Match mode tiles ----- */

var MATCH_INTERACTIVE_SEL = "button, [role='button'], [role='radio'], [role='option'], [tabindex]";

function tileCandidates(text) {
  var hit = lookupText(text);
  var out = [];
  for (var i = 0; i < hit.length; i++) {
    var answerKey = norm(hit[i].answer);
    var dup = false;
    for (var j = 0; j < out.length; j++) {
      if (out[j].termId === hit[i].term.id && out[j].answerKey === answerKey) {
        dup = true;
        break;
      }
    }
    if (dup) continue;
    out.push({ termId: hit[i].term.id, side: hit[i].side, answerKey: answerKey, answer: hit[i].answer, term: hit[i].term });
  }
  return out;
}

function scanMatchTiles() {
  var tiles = [];
  var main = document.querySelector("main, [role='main']") || document.body;
  if (!main) return tiles;
  var visCache = new WeakMap();
  var seen = [];

  function addTile(el, text, normText, cands) {
    if (tiles.length >= 80) return;
    for (var i = 0; i < seen.length; i++) {
      if (seen[i] === el) return;
    }
    seen.push(el);
    var tile = {
      el: el,
      clickEl: el,
      text: text,
      norm: normText,
      candidates: cands,
      id: 0
    };
    tiles.push(tile);
  }

  function inspect(el) {
    if (!el || el.id === HOST_ID) return;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") return;
    if (!nodeVisible(el, visCache)) return;
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) return;
    var txt = visibleText(el, false);
    if (!txt || txt.length > 180) return;
    var n = norm(txt);
    if (!n) return;
    var cands = tileCandidates(txt);
    if (!cands.length) return;
    addTile(el, txt, n, cands);
  }

  var nodes = main.querySelectorAll(MATCH_INTERACTIVE_SEL);
  for (var i = 0; i < nodes.length && tiles.length < 80; i++) {
    var el = nodes[i];
    if (el.parentElement && el.parentElement.closest && el.parentElement.closest(MATCH_INTERACTIVE_SEL)) continue;
    inspect(el);
  }

  /* tiles without button/tabindex semantics: clickable text leaves */
  if (tiles.length < 2) {
    var leaves = main.querySelectorAll("div, span, p, li, strong, b");
    var scanned = 0;
    for (var j = 0; j < leaves.length && leaves.length && scanned < 4000 && tiles.length < 80; j++) {
      var leaf = leaves[j];
      scanned++;
      if (leaf.id === HOST_ID || leaf.children.length > 1) continue;
      var own = cleanSpaces(leaf.textContent || "");
      if (!own || own.length > 160) continue;
      var ln = norm(own);
      if (!ln) continue;
      if (!tileCandidates(own).length) continue;
      if (!nodeVisible(leaf, visCache)) continue;
      /* need a clickable signal within four ancestors */
      var clickable = false;
      var p = leaf;
      for (var d = 0; d < 5 && p && p !== document.body; d++) {
        var role = p.getAttribute && p.getAttribute("role");
        var tab = p.getAttribute && p.getAttribute("tabindex");
        if (p.tagName === "BUTTON" || role === "button" || (tab !== null && tab !== undefined) || (p.className && /tile|card|match/i.test(rawText(p.className)))) {
          clickable = true;
          break;
        }
        try {
          if (window.getComputedStyle && window.getComputedStyle(p).cursor === "pointer") {
            clickable = true;
            break;
          }
        } catch (e) {}
        p = p.parentElement;
      }
      if (!clickable) continue;
      if (leaf.closest && leaf.closest(PROMPT_SKIP_ANCESTOR)) continue;
      inspect(leaf);
    }
  }

  for (var k = 0; k < tiles.length; k++) {
    if (!tiles[k].el.__amethystTileId) {
      tiles[k].el.__amethystTileId = state.match.nextTileId++;
    }
    tiles[k].id = tiles[k].el.__amethystTileId;
  }
  return tiles;
}

function findAdvanceButton(visCache) {
  var main = document.querySelector("main, [role='main']") || document.body;
  if (!main) return null;
  var nodes;
  try {
    nodes = main.querySelectorAll("button, a, [role='button'], [data-testid*='next']");
  } catch (e) {
    return null;
  }
  var cache = visCache || new WeakMap();
  for (var i = 0; i < nodes.length && i < 240; i++) {
    var el = nodes[i];
    if (el.id === HOST_ID) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    if (el.getAttribute("aria-disabled") === "true") continue;
    if (!nodeVisible(el, cache)) continue;
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) continue;
    var label = cleanSpaces(visibleText(el, false));
    var hint = cleanSpaces([el.getAttribute("aria-label"), el.getAttribute("title")].join(" "));
    if (!label && !hint && !/\bnext\b/i.test(rawText(el.getAttribute("data-testid")))) continue;
    var matched = false;
    if (label && ADVANCE_RE.test(label)) matched = true;
    if (!matched && /\b(next card|next question|next term|next problem|see results|view results|study again|got it)\b/i.test(hint + " " + label)) matched = true;
    if (matched) return { el: el, label: label || hint };
  }
  return null;
}

/* ----- Quizlet study games: Blast / Blocks / Charms ----- */

var GAME_MODES = { blast: 1, blocks: 1, charms: 1 };
var GAME_OPTION_SEL = "button.o1j29zlh";
var GAME_INPUT_SEL = "input.iyv7i48, input.p27r46w";
var GAME_PROMPT_SEL = '[data-testid="prompt-text"], [data-testid="smallPrompt"], [data-testid="prompt-content"]';
var GAME_SECONDARY_SEL = '[data-testid="prompt-container"], [data-testid="prompt-wrapper"], .pppggju';

function gamePromptText(visCache) {
  var best = "";
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_PROMPT_SEL);
  } catch (e) {
    return "";
  }
  for (var i = 0; i < nodes.length && i < 16; i++) {
    var el = nodes[i];
    if (!nodeVisible(el, visCache)) continue;
    var txt = cleanSpaces(visibleText(el, true));
    if (!txt || txt.length > 400) continue;
    if (txt.length > best.length) best = txt;
  }
  if (best) return best;
  try {
    nodes = document.querySelectorAll(GAME_SECONDARY_SEL);
  } catch (e2) {
    return "";
  }
  for (var j = 0; j < nodes.length && j < 8; j++) {
    var box = nodes[j];
    if (!nodeVisible(box, visCache)) continue;
    var t = cleanSpaces(visibleText(box, true));
    if (t && t.length > best.length && t.length <= 400) best = t;
  }
  return best;
}

function gameOptionButtons(visCache) {
  var out = [];
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_OPTION_SEL);
  } catch (e) {
    return out;
  }
  for (var i = 0; i < nodes.length && out.length < 12; i++) {
    var el = nodes[i];
    if (!nodeVisible(el, visCache)) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    var txt = cleanSpaces(visibleText(el, false));
    if (!txt || txt.length > 320) continue;
    var n = norm(txt);
    if (!n) continue;
    out.push({ el: el, text: txt, norm: n });
  }
  return out;
}

function gameInputField(visCache) {
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_INPUT_SEL);
  } catch (e) {
    nodes = [];
  }
  for (var i = 0; i < nodes.length && i < 8; i++) {
    var el = nodes[i];
    if (!nodeVisible(el, visCache)) continue;
    if (el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true") continue;
    return el;
  }
  var loose = visibleInputsIn(document, visCache);
  return loose.length === 1 ? loose[0] : null;
}

var GAME_MODE_DONE_NOTE = "answer resolved · waiting for next";

function gameAllOptionButtons(visCache) {
  var count = 0;
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_OPTION_SEL);
  } catch (e) {
    return 0;
  }
  for (var i = 0; i < nodes.length && i < 24; i++) {
    if (nodeVisible(nodes[i], visCache)) count++;
  }
  return count;
}

function gameScan(scan, visCache) {
  var promptText = gamePromptText(visCache);
  var options = gameOptionButtons(visCache);
  var optionCount = gameAllOptionButtons(visCache);
  var input = gameInputField(visCache);
  var cands = promptText ? candidatesForText(promptText) : [];
  var best = cands[0] || null;
  var answer = best ? cleanSpaces(best.answer) : "";
  var adv = findAdvanceButton(visCache);

  scan.options = options.map(function (o) { return o.text; });
  scan.promptText = promptText;
  scan.answer = answer;
  scan.note = "";

  if (best) {
    scan.prompt = {
      el: null,
      text: promptText,
      norm: norm(promptText),
      term: { id: best.term.id, word: best.term.word, def: best.term.def },
      side: best.side,
      answer: answer,
      key: "game|" + scan.mode + "|" + norm(promptText)
    };
  }

  var pickedMatch = answer && options.length ? pickOption(options, answer) : null;
  var picked = pickedMatch ? pickedMatch.option : null;

  if (picked) {
    scan.kind = "choice";
    scan.option = picked.el;
    scan.optionText = picked.text;
    scan.note = scan.mode + " · click “" + picked.text + "”";
  } else if (answer && input && !options.length) {
    scan.kind = "type";
    scan.input = input;
    scan.note = scan.mode + " · type “" + answer + "” + Enter";
  } else if (optionCount > 0 && !options.length && adv) {
    /* every option is disabled (correct / incorrect / revealed): the question is answered */
    scan.kind = "none";
    scan.note = GAME_MODE_DONE_NOTE;
  } else if (promptText && best) {
    /* Blast classic meteors live in canvas, so there is no DOM option to click */
    scan.kind = "prompt";
    scan.note = options.length
      ? scan.mode + " · answer in set, no matching option on screen"
      : scan.mode + " · answer ready — click the meteor or type it";
  } else if (promptText && !best) {
    scan.kind = "prompt";
    scan.note = options.length
      ? scan.mode + " · prompt not found in this set"
      : scan.mode + " · " + state.index.count + " terms loaded, prompt not matched";
  } else {
    scan.kind = "none";
    scan.note = input ? scan.mode + " · input ready" : scan.mode + " · waiting for a question";
  }

  if (adv) {
    scan.advance = adv;
    if (scan.kind === "none" && scan.note !== GAME_MODE_DONE_NOTE) {
      scan.note = scan.mode + " · " + (adv.label || "next");
    }
  }
  scan.sig = scanSig(scan);
  return scan;
}

/* ----- the scan ----- */

function blankScan(mode) {
  return {
    at: Date.now(),
    url: (function () { try { return location.href; } catch (e) { return ""; } })(),
    mode: mode || state.mode,
    kind: "none",
    setId: state.setId || "",
    title: state.title || "",
    termCount: state.index.count || 0,
    prompt: null,
    promptText: "",
    answer: "",
    option: null,
    optionText: "",
    options: [],
    input: null,
    select: null,
    tiles: [],
    advance: null,
    note: "",
    sig: ""
  };
}

function scanSig(scan) {
  return [
    scan.mode, scan.kind, scan.promptText, scan.answer, scan.optionText,
    scan.tiles.length, scan.tiles.map(function (t) { return t.id; }).join(","),
    scan.options.join("~"), scan.advance ? scan.advance.label : "",
    scan.termCount, state.title || "", state.source || "", state.manualCount || 0
  ].join("|");
}

function matchGameScan(scan) {
  var tiles = scanMatchTiles();
  var now = Date.now();
  scan.kind = "match";
  scan.tiles = tiles;
  scan.promptText = "";
  scan.answer = "";
  var fails = 0;
  for (var k in state.match.failed) fails++;
  scan.pairs = state.match.solvedPairs;
  scan.fails = fails;
  scan.tileCount = tiles.length;
  var lastPair = state.match.lastPair;
  var note = tiles.length + " tile" + (tiles.length === 1 ? "" : "s") + " · " + state.match.solvedPairs + " pair" + (state.match.solvedPairs === 1 ? "" : "s");
  if (lastPair && lastPair.checked && lastPair.wrong) note += " · last pair rejected, retrying";
  else if (!tiles.length && state.match.solvedPairs) note += " · board clear";
  if (state.match.burstUntil > now) note += " · burst";
  scan.note = note;
  scan.sig = scanSig(scan);
  return scan;
}

function computeScan() {
  var mode = modeFromLocation();
  state.mode = mode;
  var scan = blankScan(mode);
  var t0 = Date.now();
  var visCache = new WeakMap();

  if (mode === "match") {
    matchGameScan(scan);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  if (GAME_MODES[mode]) {
    gameScan(scan, visCache);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  if (mode === "set" || mode === "page") {
    scan.kind = mode === "set" ? "set" : "none";
    scan.note = state.terms.length ? state.terms.length + " terms loaded" : "waiting for terms";
    if (mode === "set" && state.terms.length) {
      scan.promptText = state.terms[0].word;
      scan.answer = state.terms[0].def;
    }
    scan.sig = scanSig(scan);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  var now = Date.now();
  var blocks = collectBlocks(visCache);
  var ranked = [];
  var inlineBudget = 28;

  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i];
    var exact = exactCandidates(block.text);
    var cands = exact;
    var isExact = exact.length > 0;
    if (!isExact) {
      var looksSentence = block.norm.length >= 6 && (block.norm.indexOf(" ") !== -1 || block.force);
      if (!looksSentence || inlineBudget <= 0) continue;
      inlineBudget--;
      cands = candidatesForText(block.text).filter(function (c) { return !c.exact; });
    }
    if (!cands.length) continue;
    var base = (isExact ? 100 : 10) + (block.force ? 14 : 0) + (/^H[1-6]$/.test(rawText(block.el.tagName).toUpperCase()) ? 6 : 0);
    if (block.norm.length > 420) base -= 10;
    ranked.push({ block: block, cands: cands, exact: isExact, base: base, order: i });
  }

  ranked.sort(function (a, b) {
    if (b.base !== a.base) return b.base - a.base;
    if (a.block.norm.length !== b.block.norm.length) return a.block.norm.length - b.block.norm.length;
    return a.order - b.order;
  });

  var unansweredFallback = null;
  var evaluated = 0;
  for (var r = 0; r < ranked.length && evaluated < 28; r++) {
    var entry = ranked[r];
    var b = entry.block;
    for (var c = 0; c < entry.cands.length && evaluated < 40; c++) {
      var cand = entry.cands[c];
      var expected = cand.answer;
      var expectedNorm = norm(expected);
      if (!expectedNorm) continue;
      var akey = b.norm + "|" + cand.term.id + "|" + cand.side + "|" + expectedNorm;
      if (state.answered && state.answered[akey] && now - state.answered[akey] < 2400) continue;

      evaluated++;
      var scope = findOptionScope(b.el);
      var picked = pickOption(scope.options, expected);
      var input = null;
      if (!picked) input = findInputForPrompt(b.el, visCache);
      if (!picked && !input) {
        /* also look page-wide for a lone typed input */
        if (scope.root) {
          var globalInputs = visibleInputsIn(document, visCache);
          if (globalInputs.length === 1) input = globalInputs[0];
        }
      }

      var hit = null;
      if (picked && picked.score >= 40) {
        hit = {
          kind: "choice",
          option: picked.option,
          optionScore: picked.score,
          input: null
        };
      } else if (input) {
        hit = { kind: "type", option: null, input: input };
      }

      if (!hit) {
        if (!unansweredFallback) unansweredFallback = { block: b, cand: cand, key: akey };
        continue;
      }

      scan.kind = hit.kind;
      scan.prompt = {
        el: b.el,
        text: b.text,
        norm: b.norm,
        term: { id: cand.term.id, word: cand.term.word, def: cand.term.def },
        side: cand.side,
        answer: expected,
        key: akey
      };
      scan.promptText = b.text;
      scan.answer = expected;
      scan.option = hit.option ? hit.option.el : null;
      scan.optionText = hit.option ? hit.option.text : "";
      scan.options = scope.options.map(function (o) { return o.text; });
      scan.input = hit.input || null;
      if (!scan.options.length && hit.input) scan.options = [];
      scan.note = hit.kind === "type" ? "typed answer ready" : "option ready" + (hit.optionScore >= 95 ? "" : " (fuzzy)");
      if (mode === "flashcards") scan.note = "flashcard — flip or next";
      scan.sig = scanSig(scan);
      scan.at = Date.now();
      scan.scanMs = scan.at - t0;
      return scan;
    }
  }

  /* matching dropdowns */
  var selects = scanSelects(visCache);
  var pending = [];
  for (var s = 0; s < selects.length; s++) {
    if (!selects[s].solved) pending.push(selects[s]);
  }
  if (pending.length) {
    var target = pending[0];
    scan.kind = "select";
    scan.select = target.el;
    scan.selectTarget = { el: target.el, option: target.option, value: target.option.value };
    scan.prompt = {
      el: target.rowEl,
      text: target.rowText,
      norm: norm(target.rowText),
      term: { id: target.candidate.term.id, word: target.candidate.term.word, def: target.candidate.term.def },
      side: target.candidate.side,
      answer: target.answer,
      key: target.sig
    };
    scan.promptText = target.rowText;
    scan.answer = target.answer;
    scan.optionText = target.option.text;
    scan.options = target.options;
    scan.selects = pending.map(function (s2) {
      return { el: s2.el, rowText: s2.rowText, answer: s2.answer, optionText: s2.option.text, value: s2.option.value };
    });
    scan.note = pending.length + " dropdown" + (pending.length === 1 ? "" : "s") + " ready";
    scan.sig = scanSig(scan);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  if (unansweredFallback) {
    var fb = unansweredFallback;
    scan.kind = "prompt";
    scan.prompt = {
      el: fb.block.el,
      text: fb.block.text,
      norm: fb.block.norm,
      term: { id: fb.cand.term.id, word: fb.cand.term.word, def: fb.cand.term.def },
      side: fb.cand.side,
      answer: fb.cand.answer,
      key: fb.key
    };
    scan.promptText = fb.block.text;
    scan.answer = fb.cand.answer;
    scan.note = mode === "flashcards" ? "flashcard — answer known, flip or next" : "prompt found — no answer target visible";
  }

  var advance = findAdvanceButton(visCache);
  if (advance) {
    scan.advance = { el: advance.el, label: advance.label };
  }
  scan.sig = scanSig(scan);
  scan.at = Date.now();
  scan.scanMs = scan.at - t0;
  return scan;
}

function publicScan(scan) {
  if (!scan) return null;
  return {
    at: scan.at,
    url: scan.url,
    mode: scan.mode,
    kind: scan.kind,
    setId: scan.setId,
    title: scan.title,
    termCount: scan.termCount,
    promptText: scan.promptText || "",
    answer: scan.answer || "",
    optionText: scan.optionText || "",
    options: (scan.options || []).slice(0, 12),
    hasInput: !!scan.input,
    hasSelect: !!scan.select,
    selects: (scan.selects || []).map(function (s) { return { rowText: s.rowText, answer: s.answer, optionText: s.optionText }; }),
    tiles: (scan.tiles || []).map(function (t) { return t.text; }),
    tileCount: scan.tileCount || (scan.tiles ? scan.tiles.length : 0),
    pairs: scan.pairs || 0,
    fails: scan.fails || 0,
    advance: scan.advance ? (scan.advance.label || "next") : "",
    note: scan.note || "",
    scanMs: scan.scanMs || 0,
    sig: scan.sig || ""
  };
}

// ---- 30-actions.js ----
/* ---------- actions: click, type, select, match, advance ---------- */

function mainScope() {
  return document.querySelector("main, [role='main']") || document.body;
}

function markAnsweredKey(key) {
  if (!key) return;
  if (!state.answered) state.answered = Object.create(null);
  state.answered[key] = Date.now();
}

function clip(value, max) {
  var s = cleanSpaces(value);
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}

function clickEl(el) {
  if (!el || !el.isConnected) return false;
  try {
    if (el.scrollIntoView) el.scrollIntoView({ block: "center", inline: "nearest" });
  } catch (e) {}
  try {
    el.click();
    return true;
  } catch (e) {}
  try {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    return true;
  } catch (e2) {}
  return false;
}

function setInputValue(el, value) {
  var tag = rawText(el.tagName).toUpperCase();
  try {
    el.focus();
  } catch (e) {}
  if (tag === "INPUT" || tag === "TEXTAREA") {
    var proto = tag === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, "value");
    try {
      if (desc && desc.set) desc.set.call(el, value);
      else el.value = value;
    } catch (e) {
      el.value = value;
    }
    try {
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) {}
    return rawText(el.value) === value;
  }
  /* contenteditable writers (Slate / Lexical / execCommand) */
  try {
    if (el.ownerDocument && el.ownerDocument.createRange && window.getSelection) {
      var range = el.ownerDocument.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    var used = false;
    if (el.isContentEditable && typeof document.execCommand === "function") {
      try {
        used = document.execCommand("insertText", false, value);
      } catch (e) {}
    }
    if (!used && cleanSpaces(el.textContent) !== cleanSpaces(value)) el.textContent = value;
    try {
      var ev = null;
      if (typeof InputEvent === "function") {
        ev = new InputEvent("input", { bubbles: true, cancelable: false, inputType: "insertText", data: value });
      } else {
        ev = new Event("input", { bubbles: true });
      }
      el.dispatchEvent(ev);
    } catch (e) {}
    return cleanSpaces(el.textContent) === cleanSpaces(value) || used;
  } catch (e) {
    return false;
  }
}

function findSubmitButton(input) {
  var el = input;
  for (var depth = 0; depth < 6 && el && el !== document.body; depth++) {
    var buttons = el.querySelectorAll ? el.querySelectorAll("button, [role='button'], input[type='submit']") : [];
    for (var i = 0; i < buttons.length && i < 20; i++) {
      var btn = buttons[i];
      if (btn.disabled || btn.getAttribute("aria-disabled") === "true") continue;
      if (!isElVisible(btn)) continue;
      if (btn.closest && btn.closest(PROMPT_SKIP_ANCESTOR)) continue;
      var label = cleanSpaces(visibleText(btn, false) || btn.getAttribute("aria-label") || btn.getAttribute("title") || btn.value || "");
      if (/^(answer|check|check answer|check again|submit|submit answer|submit quiz|done|enter|go|verify|grade|grade answer)$/i.test(label)) {
        return btn;
      }
    }
    el = el.parentElement;
  }
  return null;
}

function sendEnter(el) {
  try {
    el.focus();
  } catch (e) {}
  var names = ["keydown", "keypress", "keyup"];
  for (var i = 0; i < names.length; i++) {
    try {
      var ev = new KeyboardEvent(names[i], { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
    } catch (e) {}
  }
}

function solveTyped(scan, input, answer) {
  if (!input || !input.isConnected) return false;
  var key = scan.prompt ? scan.prompt.key : "";
  var filled = setInputValue(input, answer);
  if (!filled && cleanSpaces(input.value) !== cleanSpaces(answer) && cleanSpaces(input.textContent) !== cleanSpaces(answer)) {
    addLog("could not fill the answer field", false);
    return false;
  }
  if (key) markAnsweredKey(key);
  state.auto.count++;
  var typedLog = "typed “" + clip(answer, 44) + "” for “" + clip(scan.promptText, 36) + "”";
  addLog(typedLog, true);
  setTimeout(function () {
    try {
      var btn = findSubmitButton(input);
      if (btn) {
        clickEl(btn);
      } else {
        sendEnter(input);
      }
    } catch (e) {}
  }, 35);
  return true;
}

function setSelectValue(sel, value) {
  try {
    sel.focus();
  } catch (e) {}
  try {
    var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    if (desc && desc.set) desc.set.call(sel, value);
    else sel.value = value;
  } catch (e) {
    try {
      sel.value = value;
    } catch (e2) {}
  }
  try {
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  } catch (e) {}
  return rawText(sel.value) === rawText(value);
}

function solveScan(scan) {
  if (!scan) return false;
  if (scan.kind === "choice" && scan.option) {
    var key = scan.prompt ? scan.prompt.key : "";
    if (key) markAnsweredKey(key);
    var ok = clickEl(scan.option);
    if (ok) {
      state.auto.count++;
      addLog("clicked “" + clip(scan.optionText, 42) + "” · " + clip(scan.answer, 40), true);
      state.lastPaintSig = "";
    }
    return ok;
  }
  if (scan.kind === "type" && scan.input) {
    return solveTyped(scan, scan.input, scan.answer);
  }
  if (scan.kind === "select" && scan.select && scan.selectTarget) {
    var done = setSelectValue(scan.select, scan.selectTarget.value);
    try {
      scan.select.setAttribute("data-amethyst-solved", scan.prompt ? scan.prompt.key : scan.sig);
    } catch (e) {}
    if (done) {
      state.auto.count++;
      addLog("picked “" + clip(scan.selectTarget.option.text, 42) + "” from the dropdown", true);
      state.lastPaintSig = "";
    }
    return done;
  }
  return false;
}

function isAdvanceOnCooldown() {
  return Date.now() - state.advance.lastAt < 900;
}

function clickAdvance(adv, scan) {
  if (!adv || !adv.el) return false;
  state.advance.lastAt = Date.now();
  state.advance.sig = scan && scan.prompt ? scan.prompt.key : "";
  var ok = clickEl(adv.el);
  addLog("advanced · " + clip(adv.label || "next", 32), ok);
  state.lastPaintSig = "";
  return ok;
}

/* ----- flashcards ----- */

function findFlipTarget() {
  var main = mainScope();
  if (!main) return null;
  var faces = main.querySelectorAll('[data-testid="Card-front"], [data-testid="Card-back"]');
  for (var i = 0; i < faces.length && i < 8; i++) {
    if (isElVisible(faces[i])) return faces[i];
  }
  var buttons = main.querySelectorAll("button, [role='button']");
  for (var j = 0; j < buttons.length && j < 80; j++) {
    var btn = buttons[j];
    if (btn.disabled || !isElVisible(btn)) continue;
    var hint = cleanSpaces([btn.getAttribute("aria-label"), btn.getAttribute("title"), visibleText(btn, false)].join(" "));
    if (/\b(flip|show answer|show definition|reveal|turn over|see answer)\b/i.test(hint)) return btn;
  }
  return null;
}

function flashcardAction(scan) {
  var main = mainScope();
  if (!main) return false;
  var front = main.querySelector('[data-testid="Card-front"]');
  var back = main.querySelector('[data-testid="Card-back"]');
  var frontVisible = front && isElVisible(front);
  var backVisible = back && isElVisible(back);
  if (frontVisible && !backVisible) {
    var flipped = clickEl(front);
    if (flipped) {
      addLog("flipped the card", true);
      state.lastPaintSig = "";
    }
    return flipped;
  }
  if (backVisible) {
    var adv = findAdvanceButton();
    if (adv) {
      var ok = clickAdvance(adv, scan);
      if (ok) addLog("next flashcard", true);
      return ok;
    }
  }
  var target = findFlipTarget();
  if (target) {
    var clicked = clickEl(target);
    if (clicked) {
      addLog("flipped the card", true);
      state.lastPaintSig = "";
    }
    return clicked;
  }
  addLog("no flashcard control found", false);
  return false;
}

/* ----- action: answer whatever is on screen right now ----- */

function actionNow() {
  state.auto.lastRun = Date.now();
  var scan = recomputeScan();
  if (scan.mode === "match") {
    state.match.burstUntil = Date.now() + 45000;
    state.match.lastClickAt = 0;
    addLog("match burst — solving", true);
    tickMatch();
    return true;
  }
  if (scan.mode === "flashcards") {
    return flashcardAction(scan);
  }
  if (scan.mode === "set" || scan.mode === "page") {
    addLog("open a study mode first", false);
    return false;
  }
  if (solveScan(scan)) {
    refreshNow();
    return true;
  }
  if (scan.kind === "none") {
    var adv = scan.advance && scan.advance.el ? scan.advance : findAdvanceButton();
    if (adv && !isAdvanceOnCooldown()) {
      var ok = clickAdvance(adv, scan);
      refreshNow();
      return ok;
    }
  }
  addLog(scan.kind === "prompt" ? "no answer target visible for this prompt" : "nothing to answer here", false);
  refreshNow();
  return false;
}

/* ----- auto loop ----- */

function autoStep(preScan) {
  var now = Date.now();
  state.auto.lastRun = now;
  var scan = preScan || recomputeScan();
  if (scan.mode === "match" || scan.mode === "flashcards" || scan.mode === "set" || scan.mode === "page") return false;

  if (solveScan(scan)) {
    state.scan = scan;
    return true;
  }

  if (settings.autoAdvance && scan.kind === "none" && scan.advance && scan.advance.el && !isAdvanceOnCooldown()) {
    return clickAdvance(scan.advance, scan);
  }
  return false;
}

/* ----- match mode ----- */

function pairId(a, b) {
  return a < b ? a + "-" + b : b + "-" + a;
}

function tileStillLive(el, expectedNorm) {
  if (!el || !el.isConnected) return false;
  if (!isElVisible(el)) return false;
  var txt = visibleText(el, false);
  if (!txt) return false;
  return norm(txt) === expectedNorm;
}

function matchTileById(tiles, id) {
  for (var i = 0; i < tiles.length; i++) if (tiles[i].id === id) return tiles[i];
  return null;
}

function tileAliveOrNot(el, expectedNorm) {
  return tileStillLive(el, expectedNorm);
}

function findMatchPartner(tile, tiles, failed, skipEl) {
  if (!tileStillLive(tile.el, tile.norm)) return null;
  for (var c = 0; c < tile.candidates.length; c++) {
    var cand = tile.candidates[c];
    for (var i = 0; i < tiles.length; i++) {
      var other = tiles[i];
      if (other.el === tile.el) continue;
      if (skipEl && other.el === skipEl) continue;
      if (other.norm !== cand.answerKey) continue;
      if (!tileStillLive(other.el, other.norm)) continue;
      if (failed[pairId(tile.id, other.id)]) continue;
      return { partner: other, cand: cand };
    }
  }
  return null;
}

function resetMatchRuntimeState() {
  state.match.pending = null;
  state.match.lastPair = null;
  state.match.burstUntil = 0;
}

function tickMatch() {
  var now = Date.now();
  var m = state.match;
  var autoOn = !!settings.matchAuto;
  if (!autoOn && now < m.burstUntil) autoOn = true;
  if (!autoOn && !m.pending && !m.lastPair) return false;
  if (now - m.lastClickAt < 140) return false;

  var tiles = scanMatchTiles();

  /* 1. settle the pair we just clicked */
  var lp = m.lastPair;
  if (lp && !lp.checked) {
    var aLive = tileStillLive(lp.aEl, lp.aNorm);
    var bLive = tileStillLive(lp.bEl, lp.bNorm);
    if (!aLive && !bLive) {
      m.solvedPairs++;
      m.lastPair = null;
      addLog("pair cleared · " + m.solvedPairs + " total", true);
      state.lastPaintSig = "";
      tiles = scanMatchTiles();
    } else if (now - lp.at < 850) {
      return true;
    } else if (now - lp.at < 2400 && aLive && bLive) {
      m.failed[pairId(lp.aId, lp.bId)] = true;
      m.lastPair = null;
      addLog("pair rejected — trying another", false);
      state.lastPaintSig = "";
    } else if (now - lp.at >= 2400) {
      m.lastPair = null;
    } else {
      return true;
    }
  } else if (lp && lp.checked) {
    m.lastPair = null;
  }

  /* 2. a pending first tile is selected — click its complement */
  var pending = m.pending;
  if (pending) {
    var pTile = matchTileById(tiles, pending.id);
    if (!pTile || pTile.el !== pending.el || !tileStillLive(pending.el, pending.norm)) {
      m.pending = null;
      pending = null;
    }
  }
  if (pending) {
    var found = findMatchPartner(pTile, tiles, m.failed, null);
    if (!found) {
      m.pending = null;
      pending = null;
    } else {
      var b = found.partner;
      m.pending = null;
      m.lastClickAt = Date.now();
      m.attempts++;
      var bNorm = b.norm;
      var clickedB = clickEl(b.clickEl || b.el);
      m.lastPair = {
        aEl: pTile.el,
        bEl: b.el,
        aId: pTile.id,
        bId: b.id,
        aNorm: pTile.norm,
        bNorm: bNorm,
        at: Date.now(),
        checked: false,
        wrong: false
      };
      addLog("matched “" + clip(pTile.text, 26) + "” → “" + clip(b.text, 26) + "”", clickedB);
      state.lastPaintSig = "";
      return true;
    }
  }

  /* 3. pick a fresh first tile with a viable partner */
  for (var i = 0; i < tiles.length; i++) {
    var tile = tiles[i];
    var partner = findMatchPartner(tile, tiles, m.failed, null);
    if (!partner) continue;
    m.pending = {
      id: tile.id,
      el: tile.el,
      norm: tile.norm,
      candidates: tile.candidates,
      at: Date.now()
    };
    m.lastClickAt = Date.now();
    m.attempts++;
    var clicked = clickEl(tile.clickEl || tile.el);
    addLog("selected “" + clip(tile.text, 30) + "”", clicked);
    state.lastPaintSig = "";
    return true;
  }

  return false;
}

function matchReset() {
  state.match.failed = Object.create(null);
  state.match.solvedPairs = 0;
  state.match.attempts = 0;
  state.match.pending = null;
  state.match.lastPair = null;
  state.match.lastClickAt = 0;
  state.lastPaintSig = "";
  addLog("match counters reset", true);
}

// ---- 40-ui.js ----
/* ---------- panel: host, bubble, tabs, terms, config ---------- */

var supportsShadow = false;
try {
  supportsShadow = !!HTMLElement.prototype.attachShadow;
} catch (e) {}

var ui = null;

function mk(tag, cls, text) {
  var el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function uiCss() {
  return [
    ":host{all:initial}",
    "*{box-sizing:border-box}",
    "[hidden]{display:none!important}",
    ".q-wrap{position:fixed;inset:0;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#eef0ff;font-size:13px;line-height:1.4;-webkit-font-smoothing:antialiased}",
    ".q-ring{position:fixed;pointer-events:none;border:2px solid #9aa8ff;border-radius:8px;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 0 18px rgba(123,140,255,.65);z-index:1;transition:left .08s linear,top .08s linear,width .08s linear,height .08s linear}",
    ".q-ring.target{border-color:#b18cff;box-shadow:0 0 0 1px rgba(255,255,255,.14),0 0 20px rgba(177,140,255,.75)}",
    ".q-bubble{position:fixed;left:0;top:0;width:48px;height:48px;border-radius:50%;border:1px solid #8ea0ff;background:radial-gradient(circle at 30% 25%,#7b8cff,#4255ff 55%,#2a2f8f);color:#fff;display:flex;align-items:center;justify-content:center;pointer-events:auto;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;box-shadow:0 8px 26px rgba(20,25,90,.55),inset 0 0 0 2px rgba(255,255,255,.08);z-index:2}",
    ".q-bubble .q-gem{font-size:21px;line-height:1;text-shadow:0 0 10px rgba(255,255,255,.5)}",
    ".q-bubble.hot{border-color:#b18cff;box-shadow:0 0 0 4px rgba(177,140,255,.22),0 8px 26px rgba(20,25,90,.6)}",
    ".q-bubble.open{background:radial-gradient(circle at 30% 25%,#b18cff,#6b4bff 55%,#2a2f8f)}",
    ".q-bubble.drag{cursor:grabbing}",
    ".q-shell{position:fixed;left:0;top:0;width:min(360px,calc(100vw - 16px));height:min(560px,calc(100vh - 24px));display:flex;flex-direction:column;pointer-events:auto;background:#0d1030;border:1px solid #2b3366;border-radius:16px;overflow:hidden;box-shadow:0 22px 70px rgba(0,0,0,.6);z-index:3}",
    ".q-head{display:flex;align-items:center;gap:8px;padding:10px 10px 9px;background:linear-gradient(180deg,#1a1f56,#11153c);border-bottom:1px solid #2b3366;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}",
    ".q-head .q-gem{width:26px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:rgba(122,139,255,.18);border:1px solid rgba(142,160,255,.4);color:#cfd6ff;font-size:15px}",
    ".q-headtext{flex:1;min-width:0}",
    ".q-brand{font-weight:700;font-size:12.5px;letter-spacing:.04em;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".q-brand i{font-style:normal;color:#8ea0ff}",
    ".q-sub{font-size:11px;color:#9aa4d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}",
    ".q-pill{appearance:none;border:1px solid #3a448c;background:#151b4a;color:#9aa4d8;border-radius:999px;padding:4px 9px;font:700 10.5px/1.2 inherit;letter-spacing:.06em;cursor:pointer;white-space:nowrap}",
    ".q-pill.on{background:rgba(177,140,255,.2);border-color:#b18cff;color:#efe6ff}",
    ".q-x{appearance:none;width:26px;height:26px;border-radius:8px;border:1px solid transparent;background:transparent;color:#9aa4d8;font-size:16px;line-height:1;cursor:pointer}",
    ".q-x:hover{background:rgba(255,255,255,.07);color:#fff}",
    ".q-tabs{display:flex;gap:4px;padding:8px 10px 0;border-bottom:1px solid #232a58;background:#0f1236;overflow-x:auto}",
    ".q-tab{appearance:none;border:0;border-bottom:2px solid transparent;background:transparent;color:#909bd4;font:600 12px/1.2 inherit;padding:6px 8px 8px;cursor:pointer;white-space:nowrap}",
    ".q-tab.active{color:#fff;border-bottom-color:#7b8cff}",
    ".q-body{flex:1;overflow-y:auto;padding:12px;scrollbar-width:thin}",
    ".q-label{font-size:10px;font-weight:700;letter-spacing:.12em;color:#7d88c7;text-transform:uppercase;margin-bottom:3px}",
    ".q-prompt{font-size:14px;color:#dfe4ff;word-break:break-word;margin-bottom:10px}",
    ".q-answer{font-size:19px;font-weight:700;color:#fff;word-break:break-word;line-height:1.3;padding:10px 12px;border-radius:11px;background:linear-gradient(180deg,#242c74,#1b2160);border:1px solid #3a48a8;box-shadow:inset 0 0 0 1px rgba(255,255,255,.03);margin-bottom:8px}",
    ".q-answer.empty{color:#7d88c7;font-weight:600;font-size:14px;background:#13183f;border-color:#262e63;box-shadow:none}",
    ".q-answer.typed{border-color:#b18cff}",
    ".q-options{font-size:12px;color:#a7b0e4;word-break:break-word;margin:2px 0 8px}",
    ".q-options b{color:#dfe4ff;font-weight:600}",
    ".q-note{font-size:11.5px;color:#8c97d2;margin:2px 0 10px;word-break:break-word}",
    ".q-row{display:flex;gap:8px;align-items:center;margin:5px 0}",
    ".q-row.wrap{flex-wrap:wrap}",
    ".q-btn{appearance:none;border:1px solid #3a448c;background:#1b2258;color:#e7ebff;border-radius:9px;padding:7px 11px;font:600 12.5px/1.2 inherit;cursor:pointer}",
    ".q-btn:hover{background:#242e72}",
    ".q-btn.primary{background:linear-gradient(180deg,#6b7cff,#4455ff);border-color:#8ea0ff;color:#fff}",
    ".q-btn.primary:hover{background:linear-gradient(180deg,#7d8cff,#5666ff)}",
    ".q-btn.danger{border-color:#7a3050;color:#ffc9d9;background:#3a1528}",
    ".q-btn[disabled]{opacity:.45;cursor:default}",
    ".q-sep{height:1px;background:#232a58;margin:12px 0}",
    ".q-toggle{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;appearance:none;border:1px solid #262e63;background:#12173f;color:#dfe4ff;border-radius:9px;padding:8px 10px;margin:5px 0;font:600 12.5px/1.25 inherit;text-align:left;cursor:pointer}",
    ".q-toggle .sw{width:30px;height:17px;border-radius:999px;background:#2a3166;position:relative;flex:none;transition:background .12s}",
    ".q-toggle .sw:after{content:'';position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#8c97d2;transition:left .12s,background .12s}",
    ".q-toggle.on{border-color:#3f4aa0}",
    ".q-toggle.on .sw{background:#5c6dff}",
    ".q-toggle.on .sw:after{left:15px;background:#fff}",
    ".q-range{display:flex;align-items:center;gap:8px;margin:8px 0 4px;font-size:12px;color:#a7b0e4}",
    ".q-range input{flex:1;accent-color:#7b8cff}",
    ".q-terms{border:1px solid #232a58;border-radius:10px;background:#0f1338;overflow:hidden;margin:8px 0}",
    ".q-term{display:flex;gap:8px;padding:7px 9px;border-bottom:1px solid #1e2452;font-size:12px;cursor:pointer}",
    ".q-term:last-child{border-bottom:0}",
    ".q-term:hover{background:#171d4c}",
    ".q-term .w{color:#fff;font-weight:600;flex:1;min-width:0;word-break:break-word}",
    ".q-term .d{color:#9fa9e2;flex:1;min-width:0;word-break:break-word;text-align:right}",
    ".q-term.manual .w:after{content:' · edited';color:#b18cff;font-weight:500;font-size:10px}",
    ".q-input,.q-area{width:100%;appearance:none;border:1px solid #2c356e;background:#0c1033;color:#eef0ff;border-radius:9px;padding:8px 10px;font:500 12.5px/1.35 inherit;outline:none}",
    ".q-input:focus,.q-area:focus{border-color:#7b8cff}",
    ".q-area{min-height:74px;resize:vertical;margin-top:6px}",
    ".q-list{margin:8px 0;border:1px solid #232a58;border-radius:10px;background:#0f1338;overflow:hidden}",
    ".q-item{padding:7px 9px;border-bottom:1px solid #1e2452;font-size:11.5px;color:#a7b0e4}",
    ".q-item:last-child{border-bottom:0}",
    ".q-item b{color:#dfe4ff;font-weight:600}",
    ".q-item.bad b{color:#ffc9d9}",
    ".q-item.ok b{color:#cfd6ff}",
    ".q-chips{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}",
    ".q-chip{border:1px solid #2c356e;background:#13183f;border-radius:7px;padding:3px 7px;font-size:11.5px;color:#cfd6ff;max-width:100%;word-break:break-word}",
    ".q-muted{color:#8c97d2;font-size:11.5px}",
    ".q-big{font-size:24px;font-weight:700;color:#fff;line-height:1.1;margin-bottom:6px}",
    ".q-stat{display:flex;gap:8px;align-items:baseline;margin:2px 0 8px}",
    ".q-stat .n{font-size:22px;font-weight:700;color:#fff}",
    ".q-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}"
  ].join("");
}

function buildUi() {
  if (state.ui && state.ui.host && state.ui.host.isConnected) return state.ui;
  var stale = document.getElementById(HOST_ID);
  if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
  var host = document.createElement("div");
  host.id = HOST_ID;
  host.setAttribute("data-amethyst", "quizlet");
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  var root = host;
  if (supportsShadow) {
    try {
      root = host.attachShadow({ mode: "open" });
    } catch (e) {
      root = host;
    }
  }
  (document.documentElement || document.body).appendChild(host);
  var style = document.createElement("style");
  style.textContent = uiCss();
  root.appendChild(style);

  var wrap = mk("div", "q-wrap");
  root.appendChild(wrap);
  var ringPrompt = mk("div", "q-ring");
  ringPrompt.hidden = true;
  var ringTarget = mk("div", "q-ring target");
  ringTarget.hidden = true;
  wrap.appendChild(ringPrompt);
  wrap.appendChild(ringTarget);

  /* bubble */
  var bubble = mk("div", "q-bubble");
  /* the bubble is toggled by its own click handler; a drag suppresses it */
  bubble.setAttribute("data-act", "bubble");
  bubble.setAttribute("tabindex", "0");
  bubble.setAttribute("role", "button");
  bubble.setAttribute("aria-label", "Amethyst Quizlet");
  bubble.setAttribute("title", "Amethyst Quizlet");
  var gem = mk("span", "q-gem", "✦");
  bubble.appendChild(gem);

  /* shell */
  var shell = mk("div", "q-shell");
  shell.hidden = true;
  var head = mk("div", "q-head");
  head.appendChild(mk("div", "q-gem", "✦"));
  var headText = mk("div", "q-headtext");
  var brand = mk("div", "q-brand");
  brand.innerHTML = "";
  brand.appendChild(document.createTextNode("AMETHYST "));
  var brandI = mk("i", "", "// QUIZLET");
  brand.appendChild(brandI);
  var sub = mk("div", "q-sub", "loading");
  headText.appendChild(brand);
  headText.appendChild(sub);
  head.appendChild(headText);
  var autoPill = mk("button", "q-pill", "AUTO");
  autoPill.setAttribute("data-act", "toggle");
  autoPill.setAttribute("data-key", "auto");
  autoPill.setAttribute("title", "Toggle auto-answer");
  head.appendChild(autoPill);
  var closeBtn = mk("button", "q-x", "×");
  closeBtn.setAttribute("data-act", "close");
  closeBtn.setAttribute("aria-label", "Close");
  head.appendChild(closeBtn);

  var tabs = mk("div", "q-tabs");
  var tabDefs = [
    ["answer", "Answer"],
    ["match", "Match"],
    ["terms", "Terms"],
    ["config", "Config"]
  ];
  var tabButtons = {};
  for (var i = 0; i < tabDefs.length; i++) {
    var tb = mk("button", "q-tab");
    tb.setAttribute("data-act", "tab");
    tb.setAttribute("data-tab", tabDefs[i][0]);
    tb.textContent = tabDefs[i][1];
    tabs.appendChild(tb);
    tabButtons[tabDefs[i][0]] = tb;
  }

  var body = mk("div", "q-body");

  /* ----- answer panel ----- */
  var paneAnswer = mk("div");
  paneAnswer.setAttribute("data-pane", "answer");
  paneAnswer.appendChild(mk("div", "q-label", "PROMPT"));
  var promptEl = mk("div", "q-prompt");
  promptEl.setAttribute("data-part", "prompt");
  paneAnswer.appendChild(promptEl);
  paneAnswer.appendChild(mk("div", "q-label", "ANSWER"));
  var answerEl = mk("div", "q-answer empty");
  answerEl.setAttribute("data-part", "answer");
  paneAnswer.appendChild(answerEl);
  var optionsEl = mk("div", "q-options");
  optionsEl.setAttribute("data-part", "options");
  paneAnswer.appendChild(optionsEl);
  var noteEl = mk("div", "q-note");
  noteEl.setAttribute("data-part", "note");
  paneAnswer.appendChild(noteEl);
  var ansRow = mk("div", "q-row");
  var answerBtn = mk("button", "q-btn primary", "Answer now");
  answerBtn.setAttribute("data-act", "answer");
  answerBtn.setAttribute("data-part", "answer-btn");
  var scanBtn = mk("button", "q-btn", "Rescan");
  scanBtn.setAttribute("data-act", "scan");
  var copyBtn = mk("button", "q-btn", "Copy answer");
  copyBtn.setAttribute("data-act", "copy");
  ansRow.appendChild(answerBtn);
  ansRow.appendChild(scanBtn);
  ansRow.appendChild(copyBtn);
  paneAnswer.appendChild(ansRow);
  var autoLine = mk("div", "q-note");
  autoLine.setAttribute("data-part", "auto-line");
  paneAnswer.appendChild(autoLine);
  var handle = mk("div", "q-handle");
  handle.setAttribute("data-part", "handle");
  handle.className = "q-muted q-mono";
  paneAnswer.appendChild(handle);
  body.appendChild(paneAnswer);

  /* ----- match panel ----- */
  var paneMatch = mk("div");
  paneMatch.setAttribute("data-pane", "match");
  paneMatch.hidden = true;
  var matchStat = mk("div", "q-stat");
  var matchNum = mk("span", "n", "0");
  matchNum.setAttribute("data-part", "match-pairs");
  var matchCaption = mk("span", "q-muted", "pairs cleared");
  matchStat.appendChild(matchNum);
  matchStat.appendChild(matchCaption);
  paneMatch.appendChild(matchStat);
  var matchNote = mk("div", "q-note");
  matchNote.setAttribute("data-part", "match-note");
  paneMatch.appendChild(matchNote);
  var matchRow = mk("div", "q-row wrap");
  var matchSolveBtn = mk("button", "q-btn primary", "Solve match");
  matchSolveBtn.setAttribute("data-act", "match-solve");
  var matchResetBtn = mk("button", "q-btn", "Reset counters");
  matchResetBtn.setAttribute("data-act", "match-reset");
  matchRow.appendChild(matchSolveBtn);
  matchRow.appendChild(matchResetBtn);
  paneMatch.appendChild(matchRow);
  var matchToggle = mk("button", "q-toggle");
  matchToggle.setAttribute("data-act", "toggle");
  matchToggle.setAttribute("data-key", "matchAuto");
  var matchToggleLabel = mk("span", "", "Auto-solve match boards");
  var matchSw = mk("span", "sw");
  matchToggle.appendChild(matchToggleLabel);
  matchToggle.appendChild(matchSw);
  paneMatch.appendChild(matchToggle);
  var tileLabel = mk("div", "q-label", "VISIBLE TILES");
  tileLabel.style.marginTop = "10px";
  paneMatch.appendChild(tileLabel);
  var tileChips = mk("div", "q-chips");
  tileChips.setAttribute("data-part", "tiles");
  paneMatch.appendChild(tileChips);
  body.appendChild(paneMatch);

  /* ----- terms panel ----- */
  var paneTerms = mk("div");
  paneTerms.setAttribute("data-pane", "terms");
  paneTerms.hidden = true;
  var termsHead = mk("div", "q-note");
  termsHead.setAttribute("data-part", "terms-head");
  paneTerms.appendChild(termsHead);
  var filt = mk("input", "q-input");
  filt.setAttribute("data-part", "filter");
  filt.setAttribute("type", "search");
  filt.setAttribute("placeholder", "Filter terms");
  filt.setAttribute("autocomplete", "off");
  filt.setAttribute("spellcheck", "false");
  paneTerms.appendChild(filt);
  var termsBox = mk("div", "q-terms");
  termsBox.setAttribute("data-part", "terms-box");
  paneTerms.appendChild(termsBox);
  var importLabel = mk("div", "q-label", "MANUAL TERMS");
  importLabel.style.marginTop = "10px";
  paneTerms.appendChild(importLabel);
  var importArea = mk("textarea", "q-area");
  importArea.setAttribute("data-part", "import");
  importArea.setAttribute("placeholder", "word | definition  (one per line, or tab-separated)");
  paneTerms.appendChild(importArea);
  var importRow = mk("div", "q-row wrap");
  var importBtn = mk("button", "q-btn primary", "Import");
  importBtn.setAttribute("data-act", "import");
  var clearManualBtn = mk("button", "q-btn", "Clear manual");
  clearManualBtn.setAttribute("data-act", "clear-manual");
  var refreshTermsBtn = mk("button", "q-btn", "Reload set");
  refreshTermsBtn.setAttribute("data-act", "reload-terms");
  importRow.appendChild(importBtn);
  importRow.appendChild(clearManualBtn);
  importRow.appendChild(refreshTermsBtn);
  paneTerms.appendChild(importRow);
  body.appendChild(paneTerms);

  /* ----- config panel ----- */
  var paneConfig = mk("div");
  paneConfig.setAttribute("data-pane", "config");
  paneConfig.hidden = true;
  var toggleDefs = [
    ["auto", "Auto-answer"],
    ["autoAdvance", "Click Next after answering"],
    ["matchAuto", "Auto-solve match boards"],
    ["highlight", "Highlight prompt & target"],
    ["bubble", "Show floating bubble"],
    ["openOnLoad", "Open panel on load"]
  ];
  var toggleEls = {};
  for (var j = 0; j < toggleDefs.length; j++) {
    var key = toggleDefs[j][0];
    var tbtn = mk("button", "q-toggle");
    tbtn.setAttribute("data-act", "toggle");
    tbtn.setAttribute("data-key", key);
    tbtn.appendChild(mk("span", "", toggleDefs[j][1]));
    tbtn.appendChild(mk("span", "sw"));
    paneConfig.appendChild(tbtn);
    toggleEls[key] = tbtn;
  }
  var rangeRow = mk("div", "q-range");
  rangeRow.appendChild(mk("span", "", "Scan interval"));
  var intervalInput = mk("input");
  intervalInput.setAttribute("type", "range");
  intervalInput.setAttribute("min", "250");
  intervalInput.setAttribute("max", "2000");
  intervalInput.setAttribute("step", "50");
  intervalInput.setAttribute("data-part", "interval");
  var intervalOut = mk("span", "", "600ms");
  intervalOut.setAttribute("data-part", "interval-out");
  rangeRow.appendChild(intervalInput);
  rangeRow.appendChild(intervalOut);
  paneConfig.appendChild(rangeRow);

  function delayRow(label, part, minOutPart) {
    var row = mk("div", "q-range");
    row.appendChild(mk("span", "", label));
    var input = mk("input");
    input.setAttribute("type", "range");
    input.setAttribute("min", "1");
    input.setAttribute("max", "30");
    input.setAttribute("step", "1");
    input.setAttribute("data-part", part);
    var out = mk("span", "", "3s");
    out.setAttribute("data-part", minOutPart);
    row.appendChild(input);
    row.appendChild(out);
    paneConfig.appendChild(row);
    return { input: input, out: out };
  }
  var delayNormalRow = delayRow("Completion delay · normal", "delay-normal", "delay-normal-out");
  var delayNormalInput = delayNormalRow.input;
  var delayNormalOut = delayNormalRow.out;
  var delayLiveRow = delayRow("Completion delay · live", "delay-live", "delay-live-out");
  var delayLiveInput = delayLiveRow.input;
  var delayLiveOut = delayLiveRow.out;
  var cfgRow = mk("div", "q-row wrap");
  var refreshBtn = mk("button", "q-btn", "Reload terms");
  refreshBtn.setAttribute("data-act", "reload-terms");
  var clearCacheBtn = mk("button", "q-btn", "Clear set cache");
  clearCacheBtn.setAttribute("data-act", "clear-cache");
  var resetBtn = mk("button", "q-btn", "Reset settings");
  resetBtn.setAttribute("data-act", "reset-settings");
  cfgRow.appendChild(refreshBtn);
  cfgRow.appendChild(clearCacheBtn);
  cfgRow.appendChild(resetBtn);
  paneConfig.appendChild(cfgRow);
  var logLabel = mk("div", "q-label", "RECENT");
  logLabel.style.marginTop = "8px";
  paneConfig.appendChild(logLabel);
  var logBox = mk("div", "q-list");
  logBox.setAttribute("data-part", "log");
  paneConfig.appendChild(logBox);
  var cfgFoot = mk("div", "q-muted q-mono");
  cfgFoot.setAttribute("data-part", "cfg-foot");
  cfgFoot.style.marginTop = "8px";
  paneConfig.appendChild(cfgFoot);
  body.appendChild(paneConfig);

  shell.appendChild(head);
  shell.appendChild(tabs);
  shell.appendChild(body);
  wrap.appendChild(bubble);
  wrap.appendChild(shell);

  state.ui = {
    host: host,
    root: root,
    wrap: wrap,
    ringPrompt: ringPrompt,
    ringTarget: ringTarget,
    bubble: bubble,
    shell: shell,
    head: head,
    sub: sub,
    autoPill: autoPill,
    tabButtons: tabButtons,
    body: body,
    panes: { answer: paneAnswer, match: paneMatch, terms: paneTerms, config: paneConfig },
    prompt: promptEl,
    answer: answerEl,
    options: optionsEl,
    note: noteEl,
    answerBtn: answerBtn,
    autoLine: autoLine,
    handle: handle,
    matchNum: matchNum,
    matchNote: matchNote,
    matchToggle: matchToggle,
    tileChips: tileChips,
    termsHead: termsHead,
    filter: filt,
    termsBox: termsBox,
    importArea: importArea,
    toggleEls: toggleEls,
    intervalInput: intervalInput,
    intervalOut: intervalOut,
    delayNormalInput: delayNormalInput,
    delayNormalOut: delayNormalOut,
    delayLiveInput: delayLiveInput,
    delayLiveOut: delayLiveOut,
    logBox: logBox,
    cfgFoot: cfgFoot
  };

  bindUiEvents(state.ui);
  applyBubblePos();
  applyPanelPos();
  paint(true);
  return state.ui;
}

function bindUiEvents(u) {
  var root = u.root;
  root.addEventListener("click", function (ev) {
    var t = ev.target;
    var btn = t && t.closest ? t.closest("[data-act]") : null;
    if (!btn) return;
    handleUiAction(btn.getAttribute("data-act"), btn);
  });
  u.filter.addEventListener("input", function () {
    paintTerms(true);
  });
  u.intervalInput.addEventListener("input", function () {
    var n = Number(u.intervalInput.value);
    if (!isFinite(n)) return;
    settings.interval = clamp(Math.round(n / 50) * 50, 250, 2000);
    saveSettings();
    paint(true);
  });
  function bindDelayInput(input, key) {
    if (!input) return;
    input.addEventListener("input", function () {
      var n = Number(input.value);
      if (!isFinite(n)) return;
      settings[key] = clampDelay(n);
      resetDelayGate();
      saveSettings();
      paint(true);
    });
  }
  bindDelayInput(u.delayNormalInput, "delayNormal");
  bindDelayInput(u.delayLiveInput, "delayLive");
  u.termsBox.addEventListener("click", function (ev) {
    var row = ev.target && ev.target.closest ? ev.target.closest(".q-term") : null;
    if (!row) return;
    var idx = Number(row.getAttribute("data-idx"));
    if (!isFinite(idx)) return;
    copyText(row.getAttribute("data-def") || "");
    addLog("copied definition", true);
    paint(true);
  });

  makeDraggable(u.bubble, u.bubble, {
    isBubble: true,
    getFrac: function () { return state.bubblePos || { x: 0.02, y: 0.84 }; },
    setFrac: function (p) {
      state.bubblePos = p;
      storeSet(BUBBLE_KEY, p);
    }
  });
  makeDraggable(u.head, u.shell, {
    isBubble: false,
    getFrac: function () { return state.panelPos || defaultPanelPos(); },
    setFrac: function (p) {
      state.panelPos = p;
      storeSet(POS_KEY, p);
    }
  });
}

function handleUiAction(act, btn) {
  if (act === "bubble") {
    if (Date.now() < (state._suppressBubbleUntil || 0)) return;
    togglePanel();
    return;
  }
  if (act === "close") {
    closePanel();
    return;
  }
  if (act === "tab") {
    var tab = btn.getAttribute("data-tab");
    if (TAB_NAMES.indexOf(tab) !== -1) state.tab = tab;
    paint(true);
    return;
  }
  if (act === "toggle") {
    var key = btn.getAttribute("data-key");
    if (Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) {
      settings[key] = !settings[key];
      if (key === "bubble") applyBubbleVisibility();
      saveSettings();
    }
    paint(true);
    return;
  }
  if (act === "answer") {
    actionNow();
    paint(true);
    return;
  }
  if (act === "scan") {
    forceRefresh();
    return;
  }
  if (act === "copy") {
    var scan = state.scan;
    var text = scan && scan.answer ? scan.answer : "";
    if (text) {
      copyText(text);
      addLog("copied answer", true);
    } else {
      addLog("no answer to copy", false);
    }
    paint(true);
    return;
  }
  if (act === "match-solve") {
    actionNow();
    paint(true);
    return;
  }
  if (act === "match-reset") {
    matchReset();
    paint(true);
    if (state.panelOpen) openPanel();
    return;
  }
  if (act === "import") {
    if (ui && ui.importArea) {
      importManualTerms(ui.importArea.value);
      ui.importArea.value = "";
    }
    paint(true);
    return;
  }
  if (act === "clear-manual") {
    clearManualTerms();
    paint(true);
    return;
  }
  if (act === "reload-terms") {
    reloadTermsNow(true);
    paint(true);
    return;
  }
  if (act === "clear-cache") {
    clearSetCache();
    paint(true);
    return;
  }
  if (act === "reset-settings") {
    resetSettings();
    resetDelayGate();
    applyBubbleVisibility();
    paint(true);
    return;
  }
}

function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(null, function () { legacyCopy(text); });
      return;
    }
  } catch (e) {}
  legacyCopy(text);
}

function legacyCopy(text) {
  try {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  } catch (e) {}
}

/* ---------- dragging & placement ---------- */

function defaultPanelPos() {
  var w = window.innerWidth || 1024;
  var h = window.innerHeight || 768;
  var pw = Math.min(360, w - 16);
  var ph = Math.min(560, h - 24);
  return {
    x: clamp((w - pw - 12) / w, 0, 1),
    y: clamp((h - ph - 12) / h, 0, 1)
  };
}

function applyBubblePos() {
  if (!ui) return;
  var p = state.bubblePos || { x: 0.02, y: 0.84 };
  var w = window.innerWidth || 1024;
  var h = window.innerHeight || 768;
  ui.bubble.style.left = Math.round(clamp(p.x * w, 4, Math.max(4, w - 52))) + "px";
  ui.bubble.style.top = Math.round(clamp(p.y * h, 4, Math.max(4, h - 52))) + "px";
}

function applyPanelPos() {
  if (!ui) return;
  var p = state.panelPos || defaultPanelPos();
  var w = window.innerWidth || 1024;
  var h = window.innerHeight || 768;
  var pw = Math.min(360, w - 16);
  var ph = Math.min(560, h - 24);
  ui.shell.style.left = Math.round(clamp(p.x * w, 0, Math.max(0, w - pw))) + "px";
  ui.shell.style.top = Math.round(clamp(p.y * h, 0, Math.max(0, h - ph))) + "px";
}

function applyBubbleVisibility() {
  if (!ui) return;
  ui.bubble.hidden = !settings.bubble;
}

function placeRing(ring, el) {
  if (!ring) return;
  var rect = null;
  try {
    rect = el && el.isConnected && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  } catch (e) {}
  if (!el || !rect || rect.width < 2 || rect.height < 2) {
    ring.hidden = true;
    return;
  }
  ring.hidden = false;
  ring.style.left = Math.round(rect.left - 4) + "px";
  ring.style.top = Math.round(rect.top - 4) + "px";
  ring.style.width = Math.round(rect.width + 8) + "px";
  ring.style.height = Math.round(rect.height + 8) + "px";
}

function updateRings() {
  if (!ui) return;
  var scan = state.scan;
  var kind = scan ? scan.kind : "none";
  var on = !!settings.highlight && !!scan;
  var promptEl = on && scan.prompt ? scan.prompt.el : null;
  var targetEl = null;
  if (on && (kind === "choice" || kind === "type" || kind === "select")) targetEl = kind === "choice" ? scan.option : kind === "type" ? scan.input : scan.select;
  if (promptEl && targetEl === promptEl) targetEl = null;
  placeRing(ui.ringPrompt, promptEl);
  placeRing(ui.ringTarget, targetEl);
}

function makeDraggable(handle, target, opts) {
  var drag = null;
  handle.addEventListener("pointerdown", function (ev) {
    if (opts.isBubble === false && ev.target && ev.target.closest && ev.target.closest("[data-act]")) return;
    if (ev.button !== undefined && ev.button !== 0) return;
    var rect = target.getBoundingClientRect ? target.getBoundingClientRect() : { left: 0, top: 0 };
    var left = parseFloat(target.style.left);
    var top = parseFloat(target.style.top);
    if (!isFinite(left)) left = rect.left || 0;
    if (!isFinite(top)) top = rect.top || 0;
    drag = {
      id: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      left: left,
      top: top,
      moved: false
    };
    try {
      if (handle.setPointerCapture && ev.pointerId !== undefined) handle.setPointerCapture(ev.pointerId);
    } catch (e) {}
    if (ev.preventDefault) ev.preventDefault();
  });
  handle.addEventListener("pointermove", function (ev) {
    if (!drag || (drag.id !== undefined && ev.pointerId !== undefined && drag.id !== ev.pointerId)) return;
    var dx = ev.clientX - drag.startX;
    var dy = ev.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    drag.moved = true;
    if (opts.isBubble) handle.classList.add("drag");
    var w = window.innerWidth || 1024;
    var h = window.innerHeight || 768;
    var maxL = opts.isBubble ? w - 52 : w - Math.min(360, w - 16);
    var maxT = opts.isBubble ? h - 52 : h - 48;
    target.style.left = Math.round(clamp(drag.left + dx, 0, Math.max(0, maxL))) + "px";
    target.style.top = Math.round(clamp(drag.top + dy, 0, Math.max(0, maxT))) + "px";
  });
  function finish(ev) {
    if (!drag) return;
    if (drag.id !== undefined && ev.pointerId !== undefined && drag.id !== ev.pointerId) return;
    if (opts.isBubble) handle.classList.remove("drag");
    var wasMoved = drag.moved;
    drag = null;
    var w = window.innerWidth || 1024;
    var h = window.innerHeight || 768;
    var left = parseFloat(target.style.left);
    var top = parseFloat(target.style.top);
    if (!isFinite(left)) left = 0;
    if (!isFinite(top)) top = 0;
    if (wasMoved) {
      opts.setFrac({ x: clamp(left / w, 0, 1), y: clamp(top / h, 0, 1) });
      if (opts.isBubble) state._suppressBubbleUntil = Date.now() + 300;
    }
  }
  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
}

/* ---------- open / close ---------- */

function openPanel() {
  var u = ensureUi();
  if (!u) return;
  state.panelOpen = true;
  u.shell.hidden = false;
  u.bubble.classList.add("open");
  applyBubblePos();
  applyPanelPos();
  paint(true);
}

function closePanel() {
  if (!ui) return;
  state.panelOpen = false;
  ui.shell.hidden = true;
  ui.bubble.classList.remove("open");
  paint(true);
}

function togglePanel() {
  if (state.panelOpen) closePanel();
  else openPanel();
}

function ensureUi() {
  try {
    if (!ui || !ui.host || !ui.host.isConnected) ui = buildUi();
  } catch (e) {
    dlog("buildUi failed", e);
    return null;
  }
  return ui;
}

/* ---------- paint ---------- */

function modeLabel(mode) {
  var m = {
    learn: "Learn", test: "Test", write: "Write", match: "Match", flashcards: "Flashcards",
    spell: "Spell", live: "Live", set: "Set", page: "Page", gravity: "Gravity",
    blast: "Blast", blocks: "Blocks", charms: "Charms"
  };
  return m[mode] || "Page";
}

function buildDiffSig() {
  var scan = state.scan;
  return [
    scan ? scan.sig : "",
    scan && scan.advance ? scan.advance.label : "",
    state.scan && state.scan.mode,
    state.panelOpen, state.tab, settings.auto, settings.autoAdvance, settings.matchAuto,
    settings.highlight, settings.bubble, settings.openOnLoad, settings.interval,
    settings.delayNormal, settings.delayLive,
    delayRemainingSec(),
    state.title, state.source, state.termsVersion, state.indexVersion,
    state.auto.count, state.match.solvedPairs, state.log.length, state.manualCount,
    state.mode
  ].join("|");
}

function paint(force) {
  if (!ui) return;
  var sig = buildDiffSig();
  if (!force && sig === state.lastPaintSig) return;
  state.lastPaintSig = sig;

  var scan = state.scan;
  var u = ui;
  var mode = state.mode || (scan && scan.mode) || modeFromLocation();
  var kind = scan ? scan.kind : "none";

  u.sub.textContent = (state.title || "Quizlet") + " · " + modeLabel(mode) +
    (state.index.count ? " · " + state.index.count + " terms" : "");
  u.autoPill.classList.toggle("on", !!settings.auto);
  u.autoPill.textContent = settings.auto ? "AUTO ON" : "AUTO";
  u.bubble.classList.toggle("hot", !!(scan && (kind === "choice" || kind === "type" || kind === "select" || kind === "match")));
  applyBubbleVisibility();

  var activeTab = state.tab || "answer";
  for (var i = 0; i < TAB_NAMES.length; i++) {
    var name = TAB_NAMES[i];
    var tb = u.tabButtons[name];
    if (!tb) continue;
    tb.classList.toggle("active", name === activeTab);
    tb.setAttribute("data-active", name === activeTab ? "true" : "false");
    u.panes[name].hidden = name !== activeTab;
  }
  u.tabButtons.match.textContent = "Match" + (state.match.solvedPairs ? " (" + state.match.solvedPairs + ")" : "");
  u.tabButtons.terms.textContent = "Terms" + (state.index.count ? " (" + state.index.count + ")" : "");

  paintAnswer(scan, mode, kind);
  paintMatch(scan);
  paintTerms(false);
  paintConfig();
}

function paintAnswer(scan, mode, kind) {
  var u = ui;
  var hasPrompt = scan && scan.promptText && (scan.prompt || scan.kind === "match");
  var promptTxt = hasPrompt ? scan.promptText : (mode === "set" && state.terms.length ? "Set loaded — pick a study mode on Quizlet" : "—");
  u.prompt.textContent = clip(promptTxt, 260);

  var hasAnswer = !!(scan && scan.answer && (kind === "choice" || kind === "type" || kind === "select" || kind === "prompt"));
  if (kind === "match") {
    u.answer.textContent = scan.note || "match board";
    u.answer.className = "q-answer" + (scan.tiles && scan.tiles.length ? "" : " empty");
  } else if (hasAnswer) {
    u.answer.textContent = scan.answer;
    u.answer.className = "q-answer" + (kind === "type" ? " typed" : "");
  } else if (mode === "set" || mode === "page") {
    u.answer.textContent = state.terms.length ? state.terms.length + " terms ready — open Learn, Test, Match or Flashcards" : "waiting for a set…";
    u.answer.className = "q-answer empty";
  } else {
    u.answer.textContent = scan && scan.note ? scan.note : "nothing on the plate";
    u.answer.className = "q-answer empty";
  }

  if (kind === "match") {
    u.options.textContent = "";
  } else if (scan && scan.options && scan.options.length && hasAnswer) {
    var shown = scan.options.slice(0, 6).map(function (o) { return clip(o, 34); });
    u.options.innerHTML = "";
    var b = mk("b", "", "OPTIONS ");
    u.options.appendChild(b);
    u.options.appendChild(document.createTextNode(shown.join(" · ") + (scan.options.length > 6 ? " …" : "")));
  } else if (kind === "select" && scan.selects) {
    u.options.textContent = scan.selects.length + " dropdown prompt" + (scan.selects.length === 1 ? "" : "s") + " matched";
  } else {
    u.options.textContent = "";
  }

  var note = scan && scan.note ? scan.note : "";
  if (mode === "match" && scan) note = scan.note || "";
  u.note.textContent = note;

  u.answerBtn.disabled = !(mode && mode !== "match" && mode !== "set" && mode !== "page" && mode !== "flashcards");
  if (mode === "match") u.answerBtn.disabled = false;
  if (mode === "flashcards") u.answerBtn.disabled = false;
  u.answerBtn.textContent = mode === "match" ? "Solve match" : (mode === "flashcards" ? "Flip / Next" : "Answer now");

  var autoText = settings.auto
    ? "auto: on · every " + settings.interval + "ms · delay " + delaySecondsForMode(mode) + "s" + (mode === "live" ? " live" : "")
    : "auto: off";
  if (settings.auto) {
    var leftSec = delayRemainingSec();
    if (leftSec > 0) autoText += " · answering in " + leftSec + "s";
  }
  if (state.auto.count) autoText += " · " + state.auto.count + " action" + (state.auto.count === 1 ? "" : "s");
  u.autoLine.textContent = autoText;

  u.handle.textContent = [
    state.source && state.source !== "none" ? "source " + state.source : "",
    state.setId ? "set " + state.setId : "",
    scan && scan.scanMs ? scan.scanMs + "ms" : "",
    "v" + VERSION
  ].filter(Boolean).join(" · ");
}

function paintMatch(scan) {
  var u = ui;
  u.matchNum.textContent = String(state.match.solvedPairs);
  var isMatch = (state.mode || "") === "match";
  var note = isMatch && scan && scan.note ? scan.note : "Open a Match game on Quizlet to use live pairing.";
  if (isMatch) {
    if (!state.terms.length) note += " · no terms loaded yet";
    else if (state.match.failed && Object.keys(state.match.failed).length) note += " · " + Object.keys(state.match.failed).length + " failed combo" + (Object.keys(state.match.failed).length === 1 ? "" : "s") + " skipped";
  }
  u.matchNote.textContent = note;
  u.matchToggle.classList.toggle("on", !!settings.matchAuto);
  updateRings();
  u.matchToggle.setAttribute("aria-pressed", settings.matchAuto ? "true" : "false");
  u.tileChips.textContent = "";
  var tiles = scan && scan.tiles ? scan.tiles : [];
  if (!tiles.length) {
    u.tileChips.appendChild(mk("span", "q-muted", isMatch ? "no unpaired tiles visible" : "—"));
    return;
  }
  for (var i = 0; i < tiles.length && i < 24; i++) {
    u.tileChips.appendChild(mk("span", "q-chip", clip(tiles[i].text, 30)));
  }
  if (tiles.length > 24) u.tileChips.appendChild(mk("span", "q-muted", "+" + (tiles.length - 24)));
}

function paintTerms(force) {
  if (!ui) return;
  var u = ui;
  var q = rawText(u.filter.value).toLowerCase().trim();
  var key = state.termsVersion + "|" + state.indexVersion + "|" + state.manualCount + "|" + state.title + "|" + state.source + "|" + q;
  if (!force && key === state._lastTermsPaint) return;
  state._lastTermsPaint = key;

  u.termsHead.textContent = state.index.count + " term" + (state.index.count === 1 ? "" : "s") +
    (state.manualCount ? " (" + state.manualCount + " manual)" : "") +
    (state.source && state.source !== "none" ? " · " + state.source : "") +
    (state.title ? " · " + state.title : "");

  var box = u.termsBox;
  box.textContent = "";
  var rows = [];
  var all = state.terms.concat(state.manual);
  for (var i = 0; i < all.length && rows.length < 120; i++) {
    var t = all[i];
    if (q && (t.word + " " + t.def).toLowerCase().indexOf(q) === -1) continue;
    rows.push({ t: t, manual: i >= state.terms.length });
  }
  if (!rows.length) {
    box.appendChild(mk("div", "q-term", state.index.count ? "no terms match “" + clip(q, 30) + "”" : "no terms loaded yet — open a set or import below"));
    return;
  }
  var frag = document.createDocumentFragment();
  for (var r = 0; r < rows.length; r++) {
    var row = mk("div", "q-term" + (rows[r].manual ? " manual" : ""));
    row.setAttribute("data-idx", String(r));
    row.setAttribute("data-def", rows[r].t.def);
    row.appendChild(mk("span", "w", rows[r].t.word));
    row.appendChild(mk("span", "d", rows[r].t.def));
    frag.appendChild(row);
  }
  box.appendChild(frag);
}

function paintConfig() {
  var u = ui;
  for (var key in u.toggleEls) {
    var on = !!settings[key];
    u.toggleEls[key].classList.toggle("on", on);
    u.toggleEls[key].setAttribute("aria-pressed", on ? "true" : "false");
  }
  u.intervalInput.value = String(settings.interval);
  u.intervalOut.textContent = settings.interval + "ms";
  if (u.delayNormalInput) {
    u.delayNormalInput.value = String(settings.delayNormal);
    u.delayNormalOut.textContent = settings.delayNormal + "s";
  }
  if (u.delayLiveInput) {
    u.delayLiveInput.value = String(settings.delayLive);
    u.delayLiveOut.textContent = settings.delayLive + "s";
  }
  u.cfgFoot.textContent = "amethyst-quizlet " + VERSION + " · " + BUILD_TAG;

  var sig = state.log.length + "|" + (state.log[0] ? state.log[0].text + state.log[0].at : "");
  if (sig !== state._lastLogSig) {
    state._lastLogSig = sig;
    u.logBox.textContent = "";
    if (!state.log.length) {
      u.logBox.appendChild(mk("div", "q-item", "no activity yet"));
    } else {
      for (var i = 0; i < state.log.length && i < 12; i++) {
        var entry = state.log[i];
        var item = mk("div", "q-item " + (entry.ok ? "ok" : "bad"));
        item.appendChild(mk("b", "", entry.at + "  "));
        item.appendChild(document.createTextNode(entry.text + (entry.detail ? " — " + entry.detail : "")));
        u.logBox.appendChild(item);
      }
    }
  }
}

// ---- 50-boot.js ----
/* ---------- boot & tick ---------- */

var booted = false;
var tickTimer = null;
var lastUrl = "";
var lastRepaintScanAt = 0;

function recomputeScan() {
  var scan = computeScan();
  state.scan = scan;
  state.scanAt = scan.at;
  state.lastScanAt = scan.at;
  state.lastRepaintScanAt = Date.now();
  return scan;
}

function paintBubbleOnly() {
  if (!ui) return;
  var scan = state.scan;
  var kind = scan ? scan.kind : "none";
  ui.bubble.classList.toggle("hot", !!(scan && (kind === "choice" || kind === "type" || kind === "select" || kind === "match")));
  ui.bubble.hidden = !settings.bubble;
}

function handleUrlChange() {
  var href = location.href;
  if (href === lastUrl) return false;
  var prev = lastUrl;
  lastUrl = href;
  var prevSet = state.setId;
  state.href = href;
  state.mode = modeFromLocation();
  state.lastPaintSig = "";
  state.lastScanAt = 0;
  state.lastTermsLoadAt = 0;
  state.scan = null;
  state.answered = Object.create(null);
  state.auto.lastKey = "";
  resetMatchRuntimeState();
  resetDelayGate();
  var urlId = setIdFromLocation();
  if (prevSet && urlId !== prevSet) {
    state.terms = [];
    state.termsSetId = "";
    state._termsSig = "";
    state.indexDirty = true;
    state.title = "";
    state.source = "none";
  }
  if (!urlId && (state.mode === "page" || state.mode === "set")) {
    if (state.source !== "manual") {
      state.terms = [];
      state.termsSetId = "";
      state._termsSig = "";
      state.title = "";
      state.source = "none";
      state.indexDirty = true;
    }
  }
  if (prev) dlog("url change", prev, "→", href);
  loadSetNow("url");
  if (state.panelOpen) paint(true);
  return true;
}

/* Stable id for the question / advance currently on screen. A new key starts
   the completion-delay countdown again. */
function delayKeyForScan(scan) {
  if (!scan) return "";
  var mode = scan.mode || state.mode || "";
  if (scan.kind === "none" && scan.advance && scan.advance.el) {
    return mode + "|advance|" + (scan.advance.label || "") + "|" + (scan.note || "");
  }
  var promptKey = scan.prompt && scan.prompt.key ? scan.prompt.key : "";
  return mode + "|" + (scan.kind || "") + "|" + promptKey + "|" + (scan.promptText || "") + "|" + (scan.answer || "");
}

function delayRemainingSec() {
  if (!settings.auto) return 0;
  var left = state.delay.until - Date.now();
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/* Auto-answer waits out the mode's completion delay. Manual Answer now and a
   manual match burst skip the gate. */
function tickAutoWithDelay(now, mode) {
  var scan = (state.scan && state.scanAt && now - state.scanAt < 200) ? state.scan : recomputeScan();
  var key = delayKeyForScan(scan);
  if (key !== state.delay.key) {
    state.delay.key = key;
    state.delay.since = now;
    state.delay.until = now + delayMsForMode(mode);
  }
  if (now >= state.delay.until && now - state.auto.lastRun >= settings.interval) {
    autoStep(scan);
  }
}

function tickMatchWithDelay(now, mode) {
  var m = state.match;
  var burst = now < m.burstUntil;
  if (!burst && !settings.matchAuto && !m.pending && !m.lastPair) return;
  var dkey = "match|" + (location.pathname || "");
  if (state.delay.key !== dkey) {
    state.delay.key = dkey;
    state.delay.since = now;
    state.delay.until = now + delayMsForMode(mode);
    state.delay.matchStarted = false;
  }
  if (burst) {
    state.delay.matchStarted = true;
    tickMatch();
    return;
  }
  if (!state.delay.matchStarted) {
    var tiles = [];
    try { tiles = scanMatchTiles(); } catch (e) { tiles = []; }
    if (!tiles.length) {
      state.delay.since = now;
      state.delay.until = now + delayMsForMode(mode);
      return;
    }
    if (now < state.delay.until) return;
    state.delay.matchStarted = true;
    tickMatch();
    return;
  }
  var left = [];
  try { left = scanMatchTiles(); } catch (e2) { left = []; }
  if (!left.length && !m.pending && !m.lastPair) {
    /* board cleared: the next board gets a fresh completion delay */
    state.delay.matchStarted = false;
    state.delay.since = now;
    state.delay.until = now + delayMsForMode(mode);
    return;
  }
  tickMatch();
}

function tick() {
  try {
    var now = Date.now();
    ensureUi();
    if (lastUrl && location.href !== lastUrl) handleUrlChange();
    else if (!lastUrl) lastUrl = location.href;

    ensureTermsLoaded(now);

    if (state.indexDirty) {
      rebuildIndex();
      state.termsVersion++;
      if (state.panelOpen) paint(true);
    }

    var mode = state.mode;
    if (mode === "match") {
      tickMatchWithDelay(now, mode);
    } else if (settings.auto && mode !== "page" && mode !== "set" && mode !== "flashcards") {
      tickAutoWithDelay(now, mode);
    }

    var gap = 1500;
    if (mode === "match") gap = (settings.matchAuto || state.match.burstUntil > now) ? 120 : 400;
    else if (state.panelOpen) gap = 450;
    else if (settings.auto) gap = settings.interval;
    else gap = 1200;

    if (now - state.lastScanAt >= gap) {
      recomputeScan();
      if (state.panelOpen) paint(false);
      else paintBubbleOnly();
    }
    updateRings();
  } catch (e) {
    dlog("tick error", e);
  }
}

function refreshNow() {
  state.lastPaintSig = "";
  state.lastScanAt = 0;
  tick();
  if (state.panelOpen) paint(true);
}

function forceRefresh() {
  state._termsSig = "";
  state.lastTermsLoadAt = 0;
  loadSetNow("manual");
  refreshNow();
}

function reloadTermsNow(fromButton) {
  state._termsSig = "";
  state.lastTermsLoadAt = 0;
  state.loadRetryAt = 0;
  var ok = loadSetNow("reload");
  if (!ok) addLog("no set terms found on this page", false);
  refreshNow();
  return ok;
}

/* ---------- public API (tests, bookmarklet debugging) ---------- */

function publicApi() {
  return {
    version: VERSION,
    build: BUILD_TAG,
    scan: function () {
      var s = recomputeScan();
      if (state.panelOpen) paint(false);
      return publicScan(s);
    },
    act: function () {
      return actionNow();
    },
    solveMatchNow: function () {
      state.match.burstUntil = Date.now() + 45000;
      state.match.lastClickAt = 0;
      return tickMatch();
    },
    matchTick: function () {
      return tickMatch();
    },
    advance: function () {
      var s = state.scan || recomputeScan();
      var adv = findAdvanceButton();
      return adv ? clickAdvance(adv, s) : false;
    },
    flip: function () {
      var s = state.scan || recomputeScan();
      return flashcardAction(s);
    },
    toggle: togglePanel,
    open: openPanel,
    close: closePanel,
    reload: function () {
      return reloadTermsNow(false);
    },
    settings: function () {
      var out = {};
      for (var k in settings) out[k] = settings[k];
      return out;
    },
    set: function (patch) {
      if (!patch || typeof patch !== "object") return publicApi().settings();
      for (var k in DEFAULT_SETTINGS) {
        if (!Object.prototype.hasOwnProperty.call(patch, k)) continue;
        if (typeof DEFAULT_SETTINGS[k] === "boolean") settings[k] = !!patch[k];
        else if (k === "interval") {
          var n = Number(patch[k]);
          if (isFinite(n)) settings.interval = clamp(Math.round(n), 250, 2000);
        } else if (k === "delayNormal" || k === "delayLive") {
          var d = Number(patch[k]);
          if (isFinite(d)) settings[k] = clampDelay(d);
        }
      }
      resetDelayGate();
      saveSettings();
      applyBubbleVisibility();
      state.lastPaintSig = "";
      if (state.panelOpen) paint(true);
      return publicApi().settings();
    },
    resetSettings: function () {
      resetSettings();
      resetDelayGate();
      applyBubbleVisibility();
      state.lastPaintSig = "";
      if (state.panelOpen) paint(true);
      return publicApi().settings();
    },
    state: function () {
      return {
        version: VERSION,
        mode: state.mode,
        setId: state.setId,
        termsSetId: state.termsSetId,
        title: state.title,
        source: state.source,
        termCount: state.index.count,
        manualCount: state.manualCount,
        scan: publicScan(state.scan),
        pairs: state.match.solvedPairs,
        matchBurst: state.match.burstUntil > Date.now(),
        failedPairs: Object.keys(state.match.failed).length,
        panelOpen: state.panelOpen,
        tab: state.tab,
        settings: publicApi().settings(),
        log: state.log.slice(0, 12)
      };
    },
    terms: function (limit) {
      var n = clamp(Number(limit) || 80, 1, 4000);
      var all = state.terms.concat(state.manual);
      var out = [];
      for (var i = 0; i < all.length && i < n; i++) out.push({ word: all[i].word, def: all[i].def });
      return out;
    },
    lookup: function (text) {
      return lookupText(text).map(function (c) {
        return { word: c.term.word, def: c.term.def, side: c.side, answer: c.answer };
      });
    },
    importManual: importManualTerms,
    clearManual: clearManualTerms,
    manualCount: function () { return state.manualCount; },
    clearCache: clearSetCache,
    ui: function () {
      return {
        host: !!(ui && ui.host && ui.host.isConnected),
        root: !!(ui && ui.root),
        shadow: !!(ui && ui.root && ui.root !== ui.host),
        bubble: !!(ui && ui.bubble),
        shell: !!(ui && ui.shell),
        shellHidden: !!(ui && ui.shell.hidden),
        logText: ui && ui.logBox ? ui.logBox.textContent : ""
      };
    },
    logs: function () {
      return state.log.slice(0);
    }
  };
}

function bootStart() {
  if (booted) return;
  booted = true;
  try {
    state.cache = readCacheStore();
    loadManualTerms();
    ensureUi();
    if (settings.openOnLoad) openPanel();
    else {
      ui.shell.hidden = true;
      state.panelOpen = false;
      paintBubbleOnly();
    }
    lastUrl = location.href;
    state.mode = modeFromLocation();
    loadSetNow("boot");
    addLog("injector ready · " + VERSION, true);
    window.addEventListener("resize", function () {
      applyBubblePos();
      applyPanelPos();
      updateRings();
    });
    window.addEventListener("scroll", function () {
      updateRings();
    }, true);
    tickTimer = setInterval(tick, 120);
    tick();
  } catch (e) {
    dlog("boot error", e);
    try {
      addLog("boot error: " + (e && e.message ? e.message : String(e)), false);
    } catch (e2) {}
  }
}

window.__amethystQuizlet = publicApi();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootStart, { once: true });
  setTimeout(bootStart, 900);
} else {
  bootStart();
}

})();

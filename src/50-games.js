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


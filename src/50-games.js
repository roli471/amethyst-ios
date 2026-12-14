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

function autoRetryGame() {
  if (!state.settings.autoRetry) return false;
  var game = state.game;
  if (!game) return false;
  var options = buttonTextCandidates(state.slide);
  var re = /(try again|retry|restart|play again|reintentar)/i;
  for (var i = 0; i < options.length; i++) {
    if (re.test(options[i].text)) {
      clickElement(options[i].el);
      dlog("retry", options[i].text);
      return true;
    }
  }
  return false;
}

var lastRetryAt = 0;
function maybeAutoRetry() {
  if (!state.settings.autoRetry) return;
  var now = Date.now();
  if (now - lastRetryAt < 7000) return;
  if (autoRetryGame()) lastRetryAt = now;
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
      var raw = localStorage.getItem(sk);
      if (!raw || raw.length > 80000) continue;
      var parsed;
      try { parsed = JSON.parse(raw); } catch (e) { continue; }
      out.push({ key: sk, parsed: parsed, type: "local" });
    }
  } catch (e) {}
  try {
    for (var j = 0; j < sessionStorage.length && j < 40; j++) {
      var sk2 = sessionStorage.key(j);
      var raw2 = sessionStorage.getItem(sk2);
      if (!raw2 || raw2.length > 80000) continue;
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
  var origSend = proto.send;
  proto.send = function () {
    var xhr = this;
    try {
      if (re.test(String(xhr.__amUrl || ""))) {
        var desc = Object.getOwnPropertyDescriptor(proto, "response");
        if (desc && typeof desc.get === "function") {
          Object.defineProperty(xhr, "response", {
            configurable: true,
            enumerable: true,
            get: function () {
              var raw = desc.get.call(xhr);
              if (raw && typeof raw === "object") {
                try { mutate(raw); } catch (e) {}
              }
              return raw;
            }
          });
        }
      }
    } catch (e) {}
    return origSend.apply(this, arguments);
  };
}

function installLootPatch() {
  installResponsePatch(
    "__amethystLootTraffic",
    /(wallet|balance|coin|currency|credit|gem|gold|profile|player|inventory|economy|shop|store)/i,
    function (data) {
      var value = Math.max(0, Math.floor(Number(state.settings.coinValue) || 0));
      return walkJson(data, function (obj, k, v) {
        if (typeof v !== "number") return false;
        if (!/^(coins?|credits?|gems?|gold|money|currency|balance|wallet|tokens?|diamonds?)$/i.test(k)) return false;
        if (v >= value) return false;
        obj[k] = value;
        return true;
      });
    }
  );
}

function installUnlockPatch() {
  installResponsePatch(
    "__amethystUnlockTraffic",
    /(cosmetic|inventory|shop|store|wardrobe|skin|item|unlock|profile)/i,
    function (data) {
      return walkJson(data, function (obj, k, v) {
        if (typeof v === "boolean") {
          if (/^(owned|unlocked|isUnlocked|isOwned|purchased|isPurchased|available|free)$/i.test(k)) {
            if (!v) { obj[k] = true; return true; }
          } else if (/^(locked|isLocked)$/i.test(k)) {
            if (v) { obj[k] = false; return true; }
          }
        } else if (typeof v === "number" && /^(price|cost|priceCoins|coinPrice|gemPrice)$/i.test(k) && v > 0) {
          obj[k] = 0;
          return true;
        }
        return false;
      });
    }
  );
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
  var targets = lootNumericTargets();
  state.loot.targets = targets;
  var stores = [];
  var applied = 0;
  for (var i = 0; i < targets.length; i++) {
    try {
      targets[i].set(value);
      applied++;
      var store = targets[i].store;
      if (store && stores.indexOf(store) === -1) stores.push(store);
    } catch (e) {}
  }
  for (var s = 0; s < stores.length; s++) writeLootStore(stores[s]);
  state.loot.sig = String(value);
  state.loot.unlockCount = applied;
  if (!quiet) {
    toast(applied ? applied + " wallet field(s) → " + value : "no wallet fields found");
    if (applied) {
      confettiBurst("small");
      nativeHaptic("success");
    }
  }
  return applied;
}

function lootSetValue() {
  var value = Math.max(0, Math.floor(Number(state.settings.coinValue) || 0));
  var applied = lootApply(value, false);
  if (!applied) {
    lootScan(true);
    return;
  }
  state.settings.lootDisplay = true;
  state.settings.lootPersist = true;
  state.settings.patchResponses = true;
  saveSettings();
  installLootPatch();
  installUnlockPatch();
  syncControls();
  lootScan(false);
  paintLootHud();
  renderLootList();
  paintLootSummary();
}

function lootAutoTick() {
  if (!state.settings.lootPersist) return;
  var now = Date.now();
  if (now - (state.loot.lastAuto || 0) < 4000) return;
  state.loot.lastAuto = now;
  var applied = lootApply(Math.max(0, Math.floor(Number(state.settings.coinValue) || 0)), true);
  if (applied && state.tab === "loot") {
    renderLootList();
    paintLootSummary();
  }
}

function unlockCosmetics() {
  var count = 0;
  var seen = [];
  var stores = [];
  function consider(obj, depth, store) {
    if (!obj || typeof obj !== "object" || depth > 8 || seen.indexOf(obj) !== -1) return;
    seen.push(obj);
    var keys;
    try { keys = Object.keys(obj); } catch (e) { return; }
    var cosmeticish = false;
    for (var i = 0; i < keys.length && i < 100; i++) {
      if (COSMETIC_KEY_RE.test(keys[i])) { cosmeticish = true; break; }
    }
    for (var j = 0; j < keys.length && j < 100; j++) {
      var key = keys[j];
      var val;
      try { val = obj[key]; } catch (e) { continue; }
      if (val && typeof val === "object") {
        consider(val, depth + 1, store);
        continue;
      }
      if (typeof val === "boolean") {
        if (UNLOCK_FLAGS.indexOf(key) === -1) continue;
        if (!cosmeticish && !/unlock|owned|lock/i.test(key)) continue;
        var want = /lock/i.test(key) && !/unlock|isLocked/i.test(key) ? false : true;
        if (val !== want) {
          try { obj[key] = want; count++; } catch (e) {}
        }
      } else if (typeof val === "number" && cosmeticish &&
                 /^(price|cost|priceCoins|coinPrice|gemPrice)$/i.test(key) && val > 0) {
        try { obj[key] = 0; count++; } catch (e) {}
      }
    }
  }
  var roots = lootStorageRoots();
  for (var i = 0; i < roots.length; i++) {
    if (!COSMETIC_KEY_RE.test(roots[i].key)) continue;
    consider(roots[i].parsed, 0, roots[i]);
    stores.push(roots[i]);
  }
  var apps = [window.app, window.anton, window.store, window.profile];
  for (var a = 0; a < apps.length; a++) {
    if (apps[a]) { try { consider(apps[a], 0, null); } catch (e) {} }
  }
  for (var s = 0; s < stores.length; s++) writeLootStore(stores[s]);
  installUnlockPatch();
  toast(count ? "unlocked " + count + " cosmetic flag(s)" : "no cosmetic flags found — open the wardrobe/shop");
  confettiBurst("small");
  nativeHaptic("success");
}

function paintLootHud() {
  if (!els.orb) return;
  var show = state.settings.lootDisplay;
  els.orb.classList.toggle("loot-badge", !!show);
  if (show) els.orb.setAttribute("data-loot", "✦");
  else els.orb.removeAttribute("data-loot");
}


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

function lootNumericTargets() {
  var out = [];
  var seen = [];
  function consider(obj, path, kind, rootKey) {
    if (!obj || typeof obj !== "object" || seen.indexOf(obj) !== -1) return;
    seen.push(obj);
    var keys;
    try { keys = Object.keys(obj); } catch (e) { return; }
    for (var i = 0; i < keys.length && i < 120; i++) {
      var key = keys[i];
      var val;
      try { val = obj[key]; } catch (e) { continue; }
      if (val == null) continue;
      if (typeof val === "object") {
        consider(val, path + "." + key, kind, rootKey);
        continue;
      }
      if (typeof val !== "number") continue;
      if (!LOOT_KEY_RE.test(key)) continue;
      out.push({
        kind: kind, path: path + "." + key,
        key: key, value: val, set: function (v) { obj[this.key] = v; },
        where: rootKey || ""
      });
    }
  }
  try {
    for (var i = 0; i < localStorage.length && i < 60; i++) {
      var sk = localStorage.key(i);
      var raw = localStorage.getItem(sk);
      if (!raw || raw.length > 60000) continue;
      var parsed;
      try { parsed = JSON.parse(raw); } catch (e) { continue; }
      consider(parsed, "$" + sk, "storage", sk);
    }
  } catch (e) {}
  try { consider(window.app, "app", "live", "app"); } catch (e) {}
  try { if (window.anton) consider(window.anton, "anton", "live", "anton"); } catch (e) {}
  return out;
}

function lootScan(forceToast) {
  var targets = lootNumericTargets();
  state.loot.targets = targets;
  if (forceToast) toast(targets.length + " coin field(s) found");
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
      "nothing scanned yet — hit scan. values live in localStorage and app objects."));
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

function lootSetValue() {
  if (!state.loot.targets.length) lootScan();
  var value = Number(state.settings.coinValue) || 0;
  var applied = 0;
  for (var i = 0; i < state.loot.targets.length; i++) {
    try {
      var t = state.loot.targets[i];
      t.set(value);
      applied++;
      if (t.kind === "storage") {
        try {
          var raw = localStorage.getItem(t.where);
          if (raw) localStorage.setItem(t.where, raw);
        } catch (e) {}
      }
    } catch (e) {}
  }
  state.loot.sig = String(value);
  state.loot.unlockCount = applied;
  toast(applied ? applied + " field(s) set to " + value : "nothing to set");
  if (applied) {
    confettiBurst("small");
    nativeHaptic("success");
    state.settings.lootDisplay = true;
    saveSettings();
    syncControls();
  }
  lootScan(false);
  paintLootHud();
}

function unlockCosmetics() {
  var count = 0;
  var seen = [];
  function consider(obj, depth) {
    if (!obj || typeof obj !== "object" || depth > 6 || seen.indexOf(obj) !== -1) return;
    seen.push(obj);
    var keys;
    try { keys = Object.keys(obj); } catch (e) { return; }
    var cosmeticish = false;
    for (var i = 0; i < keys.length && i < 90; i++) {
      if (COSMETIC_KEY_RE.test(keys[i])) { cosmeticish = true; break; }
    }
    for (var j = 0; j < keys.length && j < 90; j++) {
      var key = keys[j];
      var val;
      try { val = obj[key]; } catch (e) { continue; }
      if (val && typeof val === "object") {
        consider(val, depth + 1);
        continue;
      }
      if (UNLOCK_FLAGS.indexOf(key) === -1 || typeof val !== "boolean") continue;
      if (!cosmeticish && !/unlock|owned|lock/i.test(key)) continue;
      try {
        if (/lock/i.test(key) && !/unlock|isLocked/i.test(key)) obj[key] = false;
        else obj[key] = true;
        count++;
      } catch (e) {}
    }
  }
  try {
    for (var i = 0; i < localStorage.length && i < 60; i++) {
      var sk = localStorage.key(i);
      if (!sk || !COSMETIC_KEY_RE.test(sk)) continue;
      var parsed;
      try { parsed = JSON.parse(localStorage.getItem(sk)); } catch (e) { continue; }
      consider(parsed, 0);
    }
  } catch (e) {}
  consider(window.app, 0);
  toast(count ? "unlocked " + count + " flag(s)" : "no cosmetic arrays found");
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


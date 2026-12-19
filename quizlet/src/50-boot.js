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

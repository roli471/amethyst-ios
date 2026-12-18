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
      tickMatch();
    } else if (settings.auto && mode !== "page" && mode !== "set" && mode !== "flashcards") {
      if (now - state.auto.lastRun >= settings.interval) {
        autoStep();
      }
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
        }
      }
      saveSettings();
      applyBubbleVisibility();
      state.lastPaintSig = "";
      if (state.panelOpen) paint(true);
      return publicApi().settings();
    },
    resetSettings: function () {
      resetSettings();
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

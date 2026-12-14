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
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}


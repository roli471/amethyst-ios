/* ---------- boot ---------- */

var bootStarted = false;

function finishShortcut(text) {
  try {
    if (typeof completion === "function") completion(text);
  } catch (e) {}
}

function bootError(err) {
  var message = err && err.message ? err.message : String(err);
  dlog("boot error", message);
  try {
    var box = document.getElementById("amethyst-kahoot-error");
    if (!box) {
      box = document.createElement("div");
      box.id = "amethyst-kahoot-error";
      box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;" +
        "background:#2a0d16;color:#ffd166;border:1px solid #ffd166;border-radius:10px;" +
        "padding:10px 12px;font:600 12px/1.45 -apple-system,system-ui,sans-serif;word-break:break-word";
      (document.body || document.documentElement).appendChild(box);
    }
    box.textContent = "AMETHYST KAHOOT boot error: " + message;
  } catch (e2) {}
  finishShortcut("amethyst-kahoot error: " + message);
}

function init() {
  loadSettings();
  var savedTab = storeGet("amethyst-kahoot-tab-v1");
  if (savedTab === "quiz" || savedTab === "set" || savedTab === "live") state.tab = savedTab;
  if (!buildUi()) return;
  restorePosition();
  restoreBubble();
  paintTabs();
  paintLive();
  paintQuiz();
  paintSettings();
  applyVisibility();

  if (storeGet(OPEN_KEY) !== "0" && !storeGet(SEEN_KEY)) {
    storeSet(SEEN_KEY, "1");
    openPanel();
  }

  if (isPlayerHost()) startLive();

  setInterval(function () {
    try {
      if (state.panelOpen && state.tab === "live") paintLive();
    } catch (e) {}
  }, 900);
}

function bootStart() {
  if (bootStarted) return;
  bootStarted = true;
  try {
    init();
    finishShortcut("amethyst-kahoot " + VERSION + " ready");
  } catch (e) {
    bootError(e);
  }
}

window.__amethystKahootBooted = true;
window.__amethystKahoot = {
  version: VERSION,
  build: BUILD_TAG,
  state: state,
  init: init,
  open: openPanel,
  close: closePanel,
  toggle: togglePanel,
  ingest: ingestFrame,
  current: function () {
    var ans = currentAnswer();
    return {
      question: state.lastQuestion,
      type: normType(state.lastType || ""),
      answer: ans ? ans.label : "",
      kind: ans ? ans.kind : "",
      typed: ans,
      choices: state.lastChoices,
      deck: state.detectedDeck || null
    };
  },
  deck: function () { return state.detectedDeck || null; },
  click: clickChoice,
  tap: tapCorrect,
  sync: syncStore,
  find: findChoiceElement,
  quiz: {
    load: loadQuiz,
    search: searchQuizzes,
    uuid: uuidFromInput,
    current: function () { return state.quiz; }
  },
  ui: function () { return { host: !!host, root: !!root, bubble: !!ui.bubble, shell: !!ui.shell }; }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootStart, { once: true });
  setTimeout(bootStart, 900);
} else {
  bootStart();
}

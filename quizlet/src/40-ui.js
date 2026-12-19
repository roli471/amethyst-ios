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

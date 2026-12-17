/* ---------- panel ---------- */

function panelCss() {
  return [
    ":host{all:initial}",
    "*{box-sizing:border-box}",
    ".k-root{position:fixed;inset:0;pointer-events:none;z-index:2147483646;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}",
    ".k-shell{position:fixed;pointer-events:auto;width:min(94vw,var(--kw,340px));height:min(86vh,var(--kh,430px));right:16px;bottom:16px;display:flex;flex-direction:column;background:#0c0912;color:#f2eef8;border:1px solid #2a2140;border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.55);overflow:hidden}",
    ".k-shell[hidden]{display:none}",
    ".k-head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:linear-gradient(180deg,#1a1230,#120c1f);border-bottom:1px solid #2a2140;cursor:grab;user-select:none;touch-action:none}",
    ".k-gem{width:22px;height:22px;display:grid;place-items:center;border-radius:7px;background:rgba(177,140,255,.16);border:1px solid rgba(177,140,255,.4);color:#b18cff;font-size:13px}",
    ".k-name{font-size:12px;font-weight:700;letter-spacing:.08em}",
    ".k-sub{font-size:9px;color:#8d84a3;letter-spacing:.06em}",
    ".k-dot{width:7px;height:7px;border-radius:50%;background:#5a5470;margin-left:auto}",
    ".k-dot.on{background:#5eead4;box-shadow:0 0 8px rgba(94,234,212,.7)}",
    ".k-icon{width:24px;height:24px;border:0;border-radius:7px;background:rgba(255,255,255,.05);color:#cfc6e4;font-size:13px;cursor:pointer;line-height:1}",
    ".k-icon:hover{background:rgba(255,255,255,.12)}",
    ".k-tabs{display:flex;gap:4px;padding:8px 10px 0}",
    ".k-tab{flex:1;padding:7px 0;border:1px solid transparent;border-radius:9px 9px 0 0;background:transparent;color:#8d84a3;font-size:11px;font-weight:600;letter-spacing:.05em;cursor:pointer}",
    ".k-tab.on{color:#f2eef8;background:rgba(177,140,255,.12);border-color:#2a2140;border-bottom-color:transparent}",
    ".k-body{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px}",
    ".k-sec{display:none;flex-direction:column;gap:8px}",
    ".k-sec.on{display:flex}",
    ".k-card{padding:10px;border:1px solid #241b38;border-radius:11px;background:rgba(255,255,255,.03)}",
    ".k-label{font-size:9px;letter-spacing:.12em;color:#8d84a3;text-transform:uppercase;margin-bottom:4px}",
    ".k-value{font-size:13px;line-height:1.4;word-break:break-word}",
    ".k-answer{font-size:19px;font-weight:800;line-height:1.25;color:#5eead4;word-break:break-word}",
    ".k-muted{font-size:11px;color:#8d84a3;line-height:1.5}",
    ".k-row{display:flex;gap:6px;align-items:center}",
    ".k-btn{flex:1;padding:9px 10px;border:1px solid #2a2140;border-radius:9px;background:rgba(255,255,255,.05);color:#f2eef8;font-size:11px;font-weight:700;letter-spacing:.04em;cursor:pointer}",
    ".k-btn:hover{background:rgba(255,255,255,.12)}",
    ".k-btn.primary{background:linear-gradient(180deg,#7b5cd6,#5b3fb0);border-color:#8d6be6}",
    ".k-btn.primary:hover{filter:brightness(1.1)}",
    ".k-btn[disabled]{opacity:.45;cursor:default}",
    ".k-input{flex:1;min-width:0;padding:9px 10px;border:1px solid #2a2140;border-radius:9px;background:#08060d;color:#f2eef8;font-size:12px}",
    ".k-input:focus{outline:none;border-color:#7b5cd6}",
    ".k-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #241b38;border-radius:10px;background:rgba(255,255,255,.03);font-size:12px}",
    ".k-switch{appearance:none;width:34px;height:20px;border-radius:20px;background:#2a2140;position:relative;cursor:pointer;transition:.15s;flex:none}",
    ".k-switch:checked{background:#7b5cd6}",
    ".k-switch::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#f2eef8;transition:.15s}",
    ".k-switch:checked::after{left:16px}",
    ".k-log{display:flex;flex-direction:column;gap:5px}",
    ".k-log-item{display:flex;gap:6px;font-size:11px;line-height:1.35;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.03)}",
    ".k-log-item b{color:#5eead4;font-weight:700}",
    ".k-log-item span{color:#cfc6e4}",
    ".k-result{padding:9px 10px;border:1px solid #241b38;border-radius:9px;background:rgba(255,255,255,.03);cursor:pointer}",
    ".k-result:hover{border-color:#7b5cd6}",
    ".k-result b{display:block;font-size:12px;margin-bottom:2px}",
    ".k-result span{font-size:10px;color:#8d84a3}",
    ".k-q{padding:8px 9px;border-radius:8px;background:rgba(255,255,255,.03);font-size:11px;line-height:1.4}",
    ".k-q b{display:block;color:#cfc6e4;font-weight:600;margin-bottom:2px}",
    ".k-q em{color:#5eead4;font-style:normal;font-weight:700}",
    ".k-badge{display:inline-block;padding:2px 7px;border-radius:999px;background:rgba(177,140,255,.16);border:1px solid rgba(177,140,255,.35);color:#d7c8ff;font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-left:6px;vertical-align:middle}",
    ".k-note{font-size:11px;color:#f0c674;line-height:1.45;margin-top:4px}",
    ".k-deck{font-size:10px;color:#8d84a3;line-height:1.5;margin-top:4px;word-break:break-all}",
    ".k-bubble{position:fixed;left:var(--bx,10px);top:var(--by,44%);width:46px;height:46px;border-radius:50%;pointer-events:auto;touch-action:none;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#a98bff,#5b3fb0 70%);color:#fff;font-size:18px;border:1px solid rgba(255,255,255,.25);box-shadow:0 10px 30px rgba(91,63,176,.5);cursor:grab;user-select:none}",
    ".k-bubble[hidden]{display:none}",
    ".k-bubble.on{box-shadow:0 0 0 3px rgba(94,234,212,.4),0 10px 30px rgba(91,63,176,.5)}",
    ".k-foot{padding:6px 10px 8px;font-size:9px;color:#5a5470;text-align:center;letter-spacing:.06em}"
  ].join("");
}

function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function buildUi() {
  if (document.getElementById(HOST_ID)) {
    host = document.getElementById(HOST_ID);
    root = host.shadowRoot && host.shadowRoot.querySelector(".k-root");
    return !!root;
  }
  host = document.createElement("div");
  host.id = HOST_ID;
  var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : null;
  if (!shadow) return false;

  var style = document.createElement("style");
  style.textContent = panelCss();
  shadow.appendChild(style);

  root = el("div", "k-root");

  var shell = el("div", "k-shell");
  shell.hidden = true;
  shell.style.setProperty("--kw", state.settings.panelW + "px");
  shell.style.setProperty("--kh", state.settings.panelH + "px");
  ui.shell = shell;

  var head = el("div", "k-head");
  head.appendChild(el("div", "k-gem", "✦"));
  var nameBox = el("div");
  nameBox.appendChild(el("div", "k-name", "AMETHYST"));
  nameBox.appendChild(el("div", "k-sub", "KAHOOT · v" + VERSION));
  head.appendChild(nameBox);
  ui.dot = el("div", "k-dot");
  head.appendChild(ui.dot);
  ui.minBtn = el("button", "k-icon", "–");
  ui.minBtn.title = "minimize";
  head.appendChild(ui.minBtn);
  ui.closeBtn = el("button", "k-icon", "×");
  ui.closeBtn.title = "close";
  head.appendChild(ui.closeBtn);
  shell.appendChild(head);

  var tabs = el("div", "k-tabs");
  var tabDefs = [["live", "Live"], ["quiz", "Quiz"], ["set", "Set"]];
  ui.tabs = {};
  for (var t = 0; t < tabDefs.length; t++) {
    var button = el("button", "k-tab", tabDefs[t][1]);
    button.dataset.tab = tabDefs[t][0];
    tabs.appendChild(button);
    ui.tabs[tabDefs[t][0]] = button;
  }
  shell.appendChild(tabs);

  var body = el("div", "k-body");

  /* live */
  var live = el("div", "k-sec");
  live.dataset.sec = "live";
  var liveCard = el("div", "k-card");
  liveCard.appendChild(el("div", "k-label", "socket"));
  ui.socket = el("div", "k-value", "waiting for the game");
  liveCard.appendChild(ui.socket);
  ui.frames = el("div", "k-muted", "0 frames");
  liveCard.appendChild(ui.frames);
  live.appendChild(liveCard);

  var qCard = el("div", "k-card");
  var qLabel = el("div", "k-label", "question");
  ui.typeBadge = el("span", "k-badge", "");
  qLabel.appendChild(ui.typeBadge);
  qCard.appendChild(qLabel);
  ui.question = el("div", "k-value", "join a game to start");
  qCard.appendChild(ui.question);
  qCard.appendChild(el("div", "k-label", "answer"));
  ui.answer = el("div", "k-answer", "—");
  qCard.appendChild(ui.answer);
  ui.note = el("div", "k-note", "");
  qCard.appendChild(ui.note);
  ui.frameInfo = el("div", "k-muted", "");
  qCard.appendChild(ui.frameInfo);
  ui.deckInfo = el("div", "k-deck", "");
  qCard.appendChild(ui.deckInfo);
  live.appendChild(qCard);

  ui.answerBtn = el("button", "k-btn primary", "Tap the answer");
  live.appendChild(ui.answerBtn);

  var autoRow = el("div", "k-row");
  var autoLabel = el("label", "k-toggle");
  autoLabel.style.flex = "1";
  autoLabel.appendChild(el("span", null, "Auto answer"));
  ui.auto = document.createElement("input");
  ui.auto.type = "checkbox";
  ui.auto.className = "k-switch";
  autoLabel.appendChild(ui.auto);
  autoRow.appendChild(autoLabel);
  live.appendChild(autoRow);

  var delayRow = el("div", "k-row");
  delayRow.appendChild(el("div", "k-muted", "delay"));
  ui.delay = document.createElement("select");
  ui.delay.className = "k-input";
  var delays = [0, 250, 400, 750, 1200, 2000];
  for (var d = 0; d < delays.length; d++) {
    var option = document.createElement("option");
    option.value = String(delays[d]);
    option.textContent = delays[d] === 0 ? "instant" : delays[d] + " ms";
    ui.delay.appendChild(option);
  }
  delayRow.appendChild(ui.delay);
  live.appendChild(delayRow);

  ui.log = el("div", "k-log");
  live.appendChild(ui.log);
  body.appendChild(live);

  /* quiz */
  var quiz = el("div", "k-sec");
  quiz.dataset.sec = "quiz";
  var searchRow = el("div", "k-row");
  ui.query = document.createElement("input");
  ui.query.className = "k-input";
  ui.query.placeholder = "quiz link, uuid or title";
  searchRow.appendChild(ui.query);
  ui.loadBtn = el("button", "k-btn", "Load");
  searchRow.appendChild(ui.loadBtn);
  quiz.appendChild(searchRow);

  var searchBtn = el("button", "k-btn", "Search public quizzes");
  quiz.appendChild(searchBtn);
  ui.searchBtn = searchBtn;

  ui.quizError = el("div", "k-muted");
  quiz.appendChild(ui.quizError);
  ui.quizList = el("div", "k-log");
  quiz.appendChild(ui.quizList);
  ui.quizKey = el("div", "k-log");
  quiz.appendChild(ui.quizKey);
  body.appendChild(quiz);

  /* settings */
  var settings = el("div", "k-sec");
  settings.dataset.sec = "set";
  var hlLabel = el("label", "k-toggle");
  hlLabel.appendChild(el("span", null, "Highlight answer"));
  ui.highlight = document.createElement("input");
  ui.highlight.type = "checkbox";
  ui.highlight.className = "k-switch";
  hlLabel.appendChild(ui.highlight);
  settings.appendChild(hlLabel);

  var deckLabel = el("label", "k-toggle");
  deckLabel.appendChild(el("span", null, "Read the quiz deck (answers)"));
  ui.deck = document.createElement("input");
  ui.deck.type = "checkbox";
  ui.deck.className = "k-switch";
  deckLabel.appendChild(ui.deck);
  settings.appendChild(deckLabel);

  var bubbleLabel = el("label", "k-toggle");
  bubbleLabel.appendChild(el("span", null, "Show bubble"));
  ui.bubbleToggle = document.createElement("input");
  ui.bubbleToggle.type = "checkbox";
  ui.bubbleToggle.className = "k-switch";
  bubbleLabel.appendChild(ui.bubbleToggle);
  settings.appendChild(bubbleLabel);

  var sizeRow = el("div", "k-row");
  ui.smallBtn = el("button", "k-btn", "Small");
  ui.normalBtn = el("button", "k-btn", "Normal");
  ui.bigBtn = el("button", "k-btn", "Big");
  sizeRow.appendChild(ui.smallBtn);
  sizeRow.appendChild(ui.normalBtn);
  sizeRow.appendChild(ui.bigBtn);
  settings.appendChild(sizeRow);

  ui.resetBtn = el("button", "k-btn", "Reset panel position");
  settings.appendChild(ui.resetBtn);
  settings.appendChild(el("div", "k-muted", "Frames come from the player socket. No server, no proxy, nothing leaves the tab."));
  body.appendChild(settings);

  shell.appendChild(body);
  shell.appendChild(el("div", "k-foot", "amethyst · local only"));
  root.appendChild(shell);

  ui.bubble = el("div", "k-bubble", "✦");
  ui.bubble.title = "AMETHYST";
  root.appendChild(ui.bubble);

  shadow.appendChild(root);
  document.documentElement.appendChild(host);

  wireUi();
  return true;
}

function wireUi() {
  ui.closeBtn.addEventListener("click", closePanel);
  ui.minBtn.addEventListener("click", closePanel);

  Object.keys(ui.tabs).forEach(function (key) {
    ui.tabs[key].addEventListener("click", function () {
      state.tab = key;
      storeSet("amethyst-kahoot-tab-v1", key);
      paintTabs();
      if (key === "live") paintLive();
      if (key === "quiz") paintQuiz();
      if (key === "set") paintSettings();
    });
  });

  ui.auto.addEventListener("change", function () {
    state.settings.auto = ui.auto.checked;
    saveSettings();
  });
  ui.delay.addEventListener("change", function () {
    state.settings.delay = Number(ui.delay.value) || 0;
    saveSettings();
  });
  ui.answerBtn.addEventListener("click", function () {
    var correct = currentCorrect();
    if (correct.length) tapCorrect();
  });
  ui.highlight.addEventListener("change", function () {
    state.settings.highlight = ui.highlight.checked;
    saveSettings();
    if (state.settings.highlight) highlightAnswer();
  });
  ui.deck.addEventListener("change", function () {
    state.settings.autoDeck = ui.deck.checked;
    saveSettings();
    if (state.settings.autoDeck) ensureDeckForQuestion();
  });
  ui.bubbleToggle.addEventListener("change", function () {
    state.settings.bubble = ui.bubbleToggle.checked;
    saveSettings();
    applyVisibility();
  });

  ui.loadBtn.addEventListener("click", function () {
    var uuid = uuidFromInput(ui.query.value);
    if (!uuid) {
      state.quizError = "paste a quiz link or uuid";
      paintQuiz();
      return;
    }
    loadQuiz(uuid);
  });
  ui.query.addEventListener("keydown", function (event) {
    if (event.key === "Enter") ui.loadBtn.click();
  });
  ui.searchBtn.addEventListener("click", function () {
    var query = ui.query.value.trim();
    if (!query) return;
    searchQuizzes(query);
  });

  ui.smallBtn.addEventListener("click", function () { resizePanel(300, 380); });
  ui.normalBtn.addEventListener("click", function () { resizePanel(340, 430); });
  ui.bigBtn.addEventListener("click", function () { resizePanel(420, 560); });
  ui.resetBtn.addEventListener("click", function () {
    ui.shell.style.right = "16px";
    ui.shell.style.bottom = "16px";
    ui.shell.style.left = "auto";
    ui.shell.style.top = "auto";
    storeSet(POS_KEY, "");
  });

  dragPanel();
  dragBubble();
}

/* The bubble sits at the left edge by default — the bottom-right corner is
   where Kahoot keeps next/continue. Dragging moves it somewhere harmless and
   the spot is remembered; a tap without movement toggles the panel. */
function dragBubble() {
  var dragging = false;
  var moved = false;
  var startX = 0;
  var startY = 0;
  var originLeft = 0;
  var originTop = 0;

  ui.bubble.addEventListener("pointerdown", function (event) {
    var rect = ui.bubble.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    originLeft = rect.left;
    originTop = rect.top;
    ui.bubble.style.cursor = "grabbing";
    event.preventDefault();
    try {
      ui.bubble.setPointerCapture(event.pointerId);
    } catch (e) {}
  });

  /* Move and release are bound to the window: pointer capture sends the
     events to the bubble, but on iOS Safari the capture is unreliable and a
     drag that leaves the 46px circle would freeze mid-air. */
  window.addEventListener("pointermove", function (event) {
    if (!dragging) return;
    var dx = event.clientX - startX;
    var dy = event.clientY - startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    ui.bubble.style.left = clamp(originLeft + dx, 4, window.innerWidth - 52) + "px";
    ui.bubble.style.top = clamp(originTop + dy, 4, window.innerHeight - 52) + "px";
  }, true);

  window.addEventListener("pointerup", function () {
    if (!dragging) return;
    dragging = false;
    ui.bubble.style.cursor = "grab";
    if (moved) {
      var rect = ui.bubble.getBoundingClientRect();
      storeSet(BUBBLE_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      return;
    }
    togglePanel();
  }, true);

  window.addEventListener("pointercancel", function () {
    dragging = false;
    ui.bubble.style.cursor = "grab";
  }, true);
}

function restoreBubble() {
  var raw = storeGet(BUBBLE_KEY);
  if (!raw) return;
  try {
    var pos = JSON.parse(raw);
    if (typeof pos.left === "number" && typeof pos.top === "number") {
      ui.bubble.style.left = clamp(pos.left, 4, window.innerWidth - 52) + "px";
      ui.bubble.style.top = clamp(pos.top, 4, window.innerHeight - 52) + "px";
    }
  } catch (e) {}
}

function dragPanel() {
  var dragging = false;
  var startX = 0;
  var startY = 0;
  var originLeft = 0;
  var originTop = 0;
  var head = ui.shell.querySelector(".k-head");

  head.addEventListener("pointerdown", function (event) {
    if (event.target.closest(".k-icon")) return;
    var rect = ui.shell.getBoundingClientRect();
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    originLeft = rect.left;
    originTop = rect.top;
    ui.shell.style.left = rect.left + "px";
    ui.shell.style.top = rect.top + "px";
    ui.shell.style.right = "auto";
    ui.shell.style.bottom = "auto";
    event.preventDefault();
  });

  /* Bound to the window, not the head: the pointer leaves a 340px bar on the
     first fast swipe and the drag used to die there. */
  window.addEventListener("pointermove", function (event) {
    if (!dragging) return;
    var left = clamp(originLeft + event.clientX - startX, 4, window.innerWidth - 80);
    var top = clamp(originTop + event.clientY - startY, 4, window.innerHeight - 60);
    ui.shell.style.left = left + "px";
    ui.shell.style.top = top + "px";
  }, true);

  window.addEventListener("pointerup", function () {
    if (!dragging) return;
    dragging = false;
    var rect = ui.shell.getBoundingClientRect();
    storeSet(POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
  }, true);

  window.addEventListener("pointercancel", function () {
    dragging = false;
  }, true);
}

function resizePanel(width, height) {
  state.settings.panelW = width;
  state.settings.panelH = height;
  ui.shell.style.setProperty("--kw", width + "px");
  ui.shell.style.setProperty("--kh", height + "px");
  saveSettings();
}

function paintTabs() {
  if (!ui.tabs) return;
  Object.keys(ui.tabs).forEach(function (key) {
    ui.tabs[key].classList.toggle("on", key === state.tab);
  });
  var sections = root.querySelectorAll(".k-sec");
  for (var i = 0; i < sections.length; i++) {
    sections[i].classList.toggle("on", sections[i].dataset.sec === state.tab);
  }
}

function paintLive() {
  if (!ui.socket) return;
  ui.socket.textContent = state.sockets
    ? (state.lastAction || "connected")
    : (state.frames ? "frames arriving" : "waiting for the game");
  ui.dot.classList.toggle("on", !!state.socketUrl || state.frames > 0 || state.storeFound);
  ui.frames.textContent = state.frames + " frames · " + state.history.length + " questions" +
    (state.answerSource && state.answerSource !== "socket" ? " · " + state.answerSource : "") +
    (state.socketAnswers ? " · " + state.socketAnswers + " sent" : "");
  ui.question.textContent = state.lastQuestion || "join a game to start";
  var type = normType(state.lastType || "");
  if (ui.typeBadge) ui.typeBadge.textContent = state.lastType ? typeLabel(type) : "";

  var ans = currentAnswer();
  var label = ans && ans.label ? ans.label : "";
  if (!label) {
    var correct = currentCorrect();
    if (correct.length) label = correct.map(function (c) { return c.answer; }).join(" / ");
  }
  ui.answer.textContent = label || "—";

  var note = "";
  if (state.lastQuestion && isNonScoredType(type)) {
    if (type === "content") note = "slide · nothing to answer, wait for the host";
    else if (type === "scale" || type === "nps") {
      var rng = (state.lastMeta && state.lastMeta.range) || null;
      note = "opinion scale" + (rng ? " " + rng.start + "–" + rng.end : "") + " · no right answer, any pick scores 0";
    } else note = "no right answer · " + typeLabel(type) + " block, never auto-answered";
  } else if (state.lastQuestion && !label && type && type !== "content") {
    note = "looking up the answer…";
  }
  if (ui.note) {
    ui.note.textContent = note;
    ui.note.style.display = note ? "" : "none";
  }

  var canTap = !!label && !state.answered && !isNonScoredType(type);
  ui.answerBtn.disabled = !canTap;
  ui.answerBtn.textContent = state.answered
    ? "answered · " + state.answered
    : (isNonScoredType(type) && state.lastQuestion ? "no right answer"
      : (ans && (ans.kind === "choices") && ans.indexes && ans.indexes.length > 1
        ? "Tap " + ans.indexes.length + " answers"
        : "Tap the answer"));
  ui.auto.checked = state.settings.auto;
  ui.delay.value = String(state.settings.delay);

  var info = "";
  if (state.lastFrame) {
    var frame = state.lastFrame;
    info = "frame id " + (state.lastActionId || "?") +
      (frame.type ? " · " + frame.type : "") +
      (frame.count != null ? " · " + frame.count + " choices on the wire" : "");
    if (!state.lastChoices.length && frame.keys && frame.keys.length) {
      info += " · " + frame.keys.join(",");
    }
    if (!state.lastChoices.length && !frame.question) {
      info += " · host hides the question (colors only)";
    }
  }
  if (state.quiz) {
    var deckName = String(state.quiz.title || "deck");
    if (deckName.length > 42) deckName = deckName.slice(0, 40) + "…";
    info += (info ? " · " : "") + "deck: " + deckName +
      " (" + state.quiz.count + ")";
  } else if (state.lastQuestion) {
    var liveBlock = poolBlockByQuestion(state.lastQuestion);
    if (liveBlock && liveBlock.deckTitle) {
      var liveName = liveBlock.deckTitle;
      if (liveName.length > 42) liveName = liveName.slice(0, 40) + "…";
      info += (info ? " · " : "") + "deck: " + liveName;
    }
  }
  if (state.tappedVia) info += (info ? " · " : "") + "via " + state.tappedVia;
  if (state.lastType) info += (info ? " · " : "") + state.lastType;
  ui.frameInfo.textContent = info;

  if (ui.deckInfo) {
    var det = state.detectedDeck;
    var lines = [];
    if (det && (det.title || det.uuid)) {
      lines.push("detected deck: " + (det.title || "(untitled)") +
        (det.uuid ? " · " + det.uuid : "") + (det.source ? " · " + det.source : ""));
    } else if (state.quizTitle) {
      lines.push("deck title: " + state.quizTitle);
    }
    if (state.deckStatus && state.deckStatus !== "found") {
      lines.push("deck lookup: " + state.deckStatus + (state.quizTitle ? " (" + state.quizTitle + ")" : ""));
    }
    ui.deckInfo.textContent = lines.join(" · ");
  }

  ui.log.innerHTML = "";
  for (var i = state.history.length - 1; i >= 0; i--) {
    var item = el("div", "k-log-item");
    item.appendChild(el("b", null, state.history[i].answer || "—"));
    item.appendChild(el("span", null, (state.history[i].type ? "[" + state.history[i].type + "] " : "") + state.history[i].question));
    ui.log.appendChild(item);
  }
}

function paintQuiz(cards) {
  if (!ui.quizList) return;
  ui.quizError.textContent = state.quizError ||
    (state.quizBusy ? "loading…" : (state.quizMirror ? "answers via " + state.quizMirror + " proxy" : ""));
  ui.quizList.innerHTML = "";
  ui.quizKey.innerHTML = "";

  if (cards && cards.length) {
    for (var i = 0; i < cards.length; i++) {
      (function (card) {
        var row = el("div", "k-result");
        row.appendChild(el("b", null, card.title || "untitled"));
        row.appendChild(el("span", null, (card.numberOfQuestions || "?") + " questions · " + (card.uuid || "")));
        row.addEventListener("click", function () {
          ui.query.value = card.uuid || "";
          loadQuiz(card.uuid);
        });
        ui.quizList.appendChild(row);
      })(cards[i]);
    }
  }

  if (!state.quiz) return;
  var head = el("div", "k-card");
  head.appendChild(el("div", "k-label", "quiz"));
  head.appendChild(el("div", "k-value", state.quiz.title));
  head.appendChild(el("div", "k-muted", state.quiz.count + " questions · " + state.quiz.uuid));
  ui.quizKey.appendChild(head);
  for (var q = 0; q < state.quiz.questions.length; q++) {
    var item = state.quiz.questions[q];
    var box = el("div", "k-q");
    var head = el("b", null, item.index + ". " + item.question);
    if (item.type) head.appendChild(el("span", "k-badge", typeLabel(item.type)));
    box.appendChild(head);
    var shown = item.answer;
    if (!shown && isNonScoredType(item.type)) {
      shown = item.type === "scale" || item.type === "nps" ? "opinion scale · no right answer"
        : item.type === "content" ? "slide" : "no right answer (" + typeLabel(item.type) + ")";
    }
    box.appendChild(el("em", null, shown || "—"));
    ui.quizKey.appendChild(box);
  }
}

function paintSettings() {
  if (!ui.highlight) return;
  ui.highlight.checked = state.settings.highlight;
  ui.bubbleToggle.checked = state.settings.bubble;
  if (ui.deck) ui.deck.checked = state.settings.autoDeck;
}

function applyVisibility() {
  if (!ui.shell) return;
  ui.shell.hidden = !state.panelOpen;
  ui.bubble.hidden = !state.settings.bubble || state.panelOpen;
}

function openPanel() {
  state.panelOpen = true;
  storeSet(OPEN_KEY, "1");
  applyVisibility();
  paintLive();
  paintQuiz();
  paintSettings();
  paintTabs();
}

function closePanel() {
  state.panelOpen = false;
  storeSet(OPEN_KEY, "0");
  applyVisibility();
}

function togglePanel() {
  if (state.panelOpen) closePanel();
  else openPanel();
}

function restorePosition() {
  var raw = storeGet(POS_KEY);
  if (!raw) return;
  try {
    var pos = JSON.parse(raw);
    if (typeof pos.left === "number" && typeof pos.top === "number") {
      ui.shell.style.left = clamp(pos.left, 0, window.innerWidth - 80) + "px";
      ui.shell.style.top = clamp(pos.top, 0, window.innerHeight - 60) + "px";
      ui.shell.style.right = "auto";
      ui.shell.style.bottom = "auto";
    }
  } catch (e) {}
}

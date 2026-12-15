/* ---------- learned answers ----------
   The live frames carry the correct flag on the choices. When a game replays
   the same deck (a teacher restarting, a practice round) the earlier reveal is
   already known; keep a small question → answer table so even a frame without
   the flag resolves. Persisted, capped, never sent anywhere. */
function learnLoad() {
  var raw = storeGet(LEARN_KEY);
  if (!raw) return;
  try {
    var saved = JSON.parse(raw);
    if (saved && typeof saved === "object") state.learned = saved;
  } catch (e) {}
}

function learnSave() {
  try {
    var keys = Object.keys(state.learned);
    if (keys.length > 240) {
      for (var i = 0; i < keys.length - 240; i++) delete state.learned[keys[i]];
    }
    storeSet(LEARN_KEY, JSON.stringify(state.learned));
  } catch (e) {}
}

function learnAnswer(question, answerText) {
  var key = norm(question);
  if (!key || !answerText) return;
  if (state.learned[key] === answerText) return;
  state.learned[key] = answerText;
  learnSave();
}

function learnedAnswer(question) {
  var key = norm(question);
  if (!key) return "";
  var direct = state.learned[key];
  if (direct) return direct;
  var keys = Object.keys(state.learned);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i] && key.indexOf(keys[i]) !== -1) return state.learned[keys[i]];
  }
  return "";
}

/* ---------- live game: socket frames, choices, tapping ---------- */

var MAX_DEPTH = 10;
var MAX_STRING = 400000;
var MAX_SEEN = 120;
var seenSignatures = [];
var reduxStore = null;
var reduxMisses = 0;
var lastStoreTry = 0;

/* Kahoot ships the question as HTML (`<p>`, `<strong>`, entities) because the
   tiles render it with dangerouslySetInnerHTML. Compare on plain text. */
var htmlDecoder = null;
function htmlToText(value) {
  var raw = String(value == null ? "" : value);
  if (!/[<&]/.test(raw)) return raw;
  try {
    if (!htmlDecoder) htmlDecoder = document.createElement("div");
    htmlDecoder.innerHTML = raw;
    return htmlDecoder.textContent || htmlDecoder.innerText || "";
  } catch (e) {
    return raw.replace(/<[^>]*>/g, " ");
  }
}

function textOf(node) {
  if (!node) return "";
  var value = node.title != null ? node.title
    : node.question != null ? node.question
    : node.questionText != null ? node.questionText
    : node.gameBlockTitle != null ? node.gameBlockTitle
    : "";
  return htmlToText(value);
}

function isCorrectChoice(raw) {
  return raw.correct === true || raw.isCorrect === true ||
    raw.is_correct === true || raw.correctAnswer === true ||
    raw.correct === 1 || raw.correct === "true" || raw.isCorrect === 1;
}

/* Reveal frames name the right answers instead of flagging the choices:
   `correctChoices` holds indexes (the original deck order). */
function correctIndexes(node) {
  var raw = node.correctChoices != null ? node.correctChoices
    : node.correctAnswers != null ? node.correctAnswers
    : node.correctChoicesIndexes != null ? node.correctChoicesIndexes
    : null;
  if (raw == null) {
    if (typeof node.correctAnswer === "number") raw = [node.correctAnswer];
    else if (typeof node.correctChoiceIndex === "number") raw = [node.correctChoiceIndex];
    else return null;
  }
  if (!Array.isArray(raw)) raw = [raw];
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var item = raw[i];
    if (typeof item === "number") out.push(item);
    else if (item && typeof item === "object") {
      if (typeof item.index === "number") out.push(item.index);
      else if (typeof item.choice === "number") out.push(item.choice);
    }
  }
  return out.length ? out : null;
}

function choiceFrom(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  var answer = raw.answer != null ? raw.answer
    : raw.text != null ? raw.text
    : raw.title != null ? raw.title
    : raw.label != null ? raw.label
    : "";
  var plain = htmlToText(answer).trim();
  var hasImage = !!(raw.image || raw.imageMetadata || raw.imageId);
  if (!plain && !hasImage) return null;
  return {
    answer: plain,
    html: String(answer == null ? "" : answer),
    correct: isCorrectChoice(raw),
    index: index,
    hasImage: hasImage
  };
}

function choiceList(raw) {
  if (!raw || typeof raw !== "object") return [];
  var list = Array.isArray(raw.choices) ? raw.choices
    : Array.isArray(raw.answers) ? raw.answers
    : Array.isArray(raw.answerChoices) ? raw.answerChoices
    : null;
  if (!list || !list.length) return [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var item = choiceFrom(list[i], i);
    if (item) out.push(item);
  }
  return out;
}

/* Frames carry the question in several shapes across player versions, so walk
   the object and collect anything that looks like { title, choices[] }.
   The player's CometD payload is double-encoded: the Bayeux envelope holds
   `{type, id, content}` where `content` is a JSON *string*. Recursion parses
   those strings too — that was the bug that hid every live question. */
function collectQuestions(node, out, depth) {
  if (node == null || depth > MAX_DEPTH) return out;
  if (typeof node === "string") {
    var text = node.trim();
    if (!text || text.length > MAX_STRING) return out;
    if (text.charAt(0) !== "{" && text.charAt(0) !== "[") return out;
    try {
      collectQuestions(JSON.parse(text), out, depth + 1);
    } catch (e) {}
    return out;
  }
  if (typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) collectQuestions(node[i], out, depth + 1);
    return out;
  }

  var choices = choiceList(node);
  var question = textOf(node);
  if (choices.length && question) {
    var marked = choices;
    var indexes = correctIndexes(node);
    if (indexes) {
      marked = [];
      for (var c = 0; c < choices.length; c++) {
        marked.push({
          answer: choices[c].answer,
          html: choices[c].html,
          index: choices[c].index,
          hasImage: choices[c].hasImage,
          correct: choices[c].correct || indexes.indexOf(c) !== -1
        });
      }
    }
    out.push({
      question: question,
      choices: marked,
      type: node.type || node.gameBlockType || "",
      index: typeof node.gameBlockIndex === "number" ? node.gameBlockIndex : null
    });
  }

  for (var key in node) {
    if (key === "choices" || key === "answers" || key === "answerChoices") continue;
    if (key === "channel") continue;
    collectQuestions(node[key], out, depth + 1);
  }
  return out;
}

function parseFrame(text) {
  if (text == null) return [];
  if (typeof text === "object") return [text];
  var body = String(text).trim();
  if (!body) return [];
  if (body.charAt(0) !== "[" && body.charAt(0) !== "{") return [];
  try {
    return [JSON.parse(body)];
  } catch (e) {
    return [];
  }
}

var ACTION_NAMES = {
  1: "GET_READY",
  2: "START_QUESTION",
  8: "REVEAL_ANSWER",
  9: "START_QUIZ",
  14: "USERNAME_ACCEPTED"
};

function noteAction(serverId) {
  if (typeof serverId === "number" && serverId > 0) {
    state.lastActionId = serverId;
    state.lastAction = ACTION_NAMES[serverId] || ("id " + serverId);
    state.lastPacketAt = Date.now();
  }
}

function ingestFrame(text) {
  var packets = parseFrame(text);
  if (!packets.length) return [];
  var found = [];
  for (var i = 0; i < packets.length; i++) {
    var packet = packets[i];
    var frames = Array.isArray(packet) ? packet : [packet];
    for (var f = 0; f < frames.length; f++) {
      var frame = frames[f];
      if (!frame || typeof frame !== "object") continue;
      if (frame.data && typeof frame.data === "object") {
        noteAction(frame.data.id);
        /* the payload rides in data.content as a JSON string */
        collectQuestions(frame.data.content, found, 0);
        collectQuestions(frame.data, found, 0);
      }
      collectQuestions(frame, found, 0);
    }
  }
  state.frames++;
  state.lastPacketAt = Date.now();
  if (!found.length) {
    if (state.frames % 10 === 1) dlog("frame without a question", state.lastAction);
    paintLive();
    return [];
  }
  for (var q = 0; q < found.length; q++) {
    applyQuestion(found[q], "socket");
  }
  paintLive();
  return found;
}

/* ---------- redux fallback ----------
   The page is a react-redux app and the current game block lives in
   `state.features.gameSession.gameBlockState.question.choices`, flags included.
   Reading it directly is the safety net for bookmarklets injected after the
   socket was already created and for hosts where the transport hook misses. */
function isGameStore(store) {
  try {
    var snap = store.getState();
    return !!(snap && snap.features && snap.features.gameSession);
  } catch (e) {
    return false;
  }
}

function scanFiber(fiber, depth, budget) {
  if (!fiber || depth > 80 || budget.n > 12000) return null;
  budget.n++;
  try {
    var props = fiber.memoizedProps;
    if (props && props.value && props.value.store && isGameStore(props.value.store)) {
      return props.value.store;
    }
    if (fiber.stateNode && fiber.stateNode.store && isGameStore(fiber.stateNode.store)) {
      return fiber.stateNode.store;
    }
  } catch (e) {}
  var child = fiber.child;
  while (child) {
    var found = scanFiber(child, depth + 1, budget);
    if (found) return found;
    child = child.sibling;
  }
  return null;
}

function findReduxStore() {
  var roots = [];
  var nodes = [document.getElementById("root"), document.body, document.documentElement];
  for (var n = 0; n < nodes.length; n++) {
    var node = nodes[n];
    if (!node) continue;
    try {
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        if (keys[k].indexOf("__reactContainer$") === 0) roots.push(node[keys[k]]);
      }
    } catch (e) {}
  }
  try {
    var shell = document.getElementById("root");
    if (shell && shell._reactRootContainer && shell._reactRootContainer._internalRoot) {
      roots.push(shell._reactRootContainer._internalRoot.current);
    }
  } catch (e) {}
  for (var r = 0; r < roots.length; r++) {
    var store = scanFiber(roots[r], 0, { n: 0 });
    if (store) return store;
  }
  return null;
}

function gameStore() {
  if (reduxStore) {
    if (isGameStore(reduxStore)) return reduxStore;
    reduxStore = null;
  }
  if (reduxMisses > 120) return null;
  /* a 12k-fiber walk every 150ms is rude: after the first few misses retry
     once a second, which still catches a slow React mount */
  if (reduxMisses > 6 && Date.now() - lastStoreTry < 900) return null;
  lastStoreTry = Date.now();
  reduxStore = findReduxStore();
  if (!reduxStore) {
    reduxMisses++;
    return null;
  }
  state.storeFound = true;
  dlog("redux store found");
  return reduxStore;
}

function storeQuestion() {
  var store = gameStore();
  if (!store) return null;
  var gs;
  try {
    gs = store.getState().features.gameSession;
  } catch (e) {
    return null;
  }
  if (!gs || !gs.gameBlockState) return null;
  var gb = gs.gameBlockState;
  var question = gb.question || {};
  if (!Array.isArray(question.choices) || !question.choices.length) return null;
  var choices = [];
  for (var i = 0; i < question.choices.length; i++) {
    var item = choiceFrom(question.choices[i], i);
    if (item) choices.push(item);
  }
  if (!choices.length) return null;
  return {
    question: htmlToText(gb.gameBlockTitle || question.title || question.question || ""),
    choices: choices,
    type: gb.gameBlockType || "",
    index: typeof gs.gameBlockIndex === "number" ? gs.gameBlockIndex : null,
    count: Number(gb.currentQuestionAnswerCount) || 0,
    allowed: Number(gb.numberOfAnswersAllowed) || 1
  };
}

function syncStore() {
  var q = storeQuestion();
  if (!q) return false;
  if (!q.question && !q.choices.length) return false;
  var already = sameQuestion(q.question, q.index) &&
    state.lastChoices.some(function (c) { return c.correct; });
  if (already) {
    /* the player answered on its own — stop the auto tap before it fires */
    if (q.allowed > 0 && q.count >= q.allowed && !state.answered) {
      state.answered = "player";
      state.answeredAt = Date.now();
      paintLive();
    }
    return false;
  }
  /* the store is polled four times a second; re-applying an unchanged
     question would log and repaint every tick. Only act when the store has
     something new (flags arrived, question changed). */
  if (sameQuestion(q.question, q.index) &&
    questionSignature(q.question, q.choices) === state.questionSignature) {
    return false;
  }
  applyQuestion(q, "store");
  return true;
}

/* ---------- apply ---------- */

function questionSignature(question, choices) {
  var answers = choices
    .filter(function (c) { return c.correct; })
    .map(function (c) { return norm(c.answer); })
    .sort()
    .join("~");
  return norm(question) + "|" + answers;
}

function remember(signature) {
  if (seenSignatures.indexOf(signature) !== -1) return false;
  seenSignatures.push(signature);
  if (seenSignatures.length > MAX_SEEN) seenSignatures.shift();
  return true;
}

function sameQuestion(question, index) {
  if (!state.lastQuestion) return false;
  if (norm(question) !== norm(state.lastQuestion)) return false;
  if (index == null || state.lastIndex == null) return true;
  return String(index) === String(state.lastIndex);
}

function applyQuestion(question, source) {
  if (!question || !question.choices || !question.choices.length) return false;
  if (!question.question) question.question = "question " + (question.index != null ? question.index + 1 : "");

  var fresh = !sameQuestion(question.question, question.index);

  /* A repeat frame sometimes drops the distractors (`GET_READY` carries the
     full set, the later `START_QUESTION` may repeat only the right one). Keep
     the richest list: losing a distractor loses its `answer-N` index and the
     tile match goes to the wrong tile. */
  if (!fresh && state.lastChoices.length && question.choices.length < state.lastChoices.length) {
    var merged = state.lastChoices.slice();
    for (var m = 0; m < question.choices.length; m++) {
      var incoming = question.choices[m];
      var hit = -1;
      for (var e = 0; e < merged.length; e++) {
        if (norm(merged[e].answer) === norm(incoming.answer)) {
          hit = e;
          break;
        }
      }
      if (hit === -1) merged.push(incoming);
      else {
        if (incoming.correct) merged[hit].correct = true;
        if (incoming.index != null && merged[hit].index == null) merged[hit].index = incoming.index;
      }
    }
    question.choices = merged;
  }

  var correct = question.choices.filter(function (c) { return c.correct; });
  var derived = "";

  if (!correct.length) {
    var known = learnedAnswer(question.question);
    if (known) {
      for (var k = 0; k < question.choices.length; k++) {
        if (known.split(" / ").indexOf(question.choices[k].answer) !== -1) {
          question.choices[k].correct = true;
        }
      }
      correct = question.choices.filter(function (c) { return c.correct; });
      if (correct.length) derived = "learned";
    }
  }

  if (!correct.length) {
    var deck = answerFromQuiz(question.question);
    if (deck) {
      for (var d = 0; d < question.choices.length; d++) {
        if (deck.split(" / ").indexOf(question.choices[d].answer) !== -1) {
          question.choices[d].correct = true;
        }
      }
      correct = question.choices.filter(function (c) { return c.correct; });
      if (correct.length) derived = "quiz";
    }
  }

  if (fresh) {
    clearMarks();
    state.answered = "";
    state.answeredAt = 0;
    state.answeredTries = 0;
    state.highlighted = "";
    state.markedEls = [];
    state.questionAt = Date.now();
    state.questionKey = norm(question.question);
    state.lastIndex = question.index;
    var signature = questionSignature(question.question, question.choices);
    state.questionSignature = signature;
    if (remember(signature) && correct.length) {
      state.history.push({
        question: question.question,
        answer: correct.length === 1 ? correct[0].answer : correct.map(function (c) { return c.answer; }).join(" / "),
        at: Date.now()
      });
      if (state.history.length > 40) state.history.shift();
    }
  } else if (!state.lastChoices.length) {
    state.questionAt = Date.now();
  }

  state.lastQuestion = question.question;
  state.lastChoices = question.choices;
  state.lastType = question.type || "";
  if (question.index != null) state.lastIndex = question.index;
  state.answerSource = derived || source || "";
  state.tappedVia = "";

  if (correct.length === 1) learnAnswer(question.question, correct[0].answer);

  dlog("question", state.lastQuestion, state.answerSource, correct.map(function (c) { return c.answer; }));
  paintLive();
  highlightAnswer();
  return true;
}

/* ---------- tiles ---------- */

function currentCorrect() {
  return state.lastChoices.filter(function (c) { return c.correct; });
}

function visible(el) {
  if (!el || !el.getBoundingClientRect) return false;
  var rect = el.getBoundingClientRect();
  if (rect.width < 6 || rect.height < 6) return false;
  var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
  if (style && (style.visibility === "hidden" || style.display === "none")) return false;
  if (style && style.opacity !== "" && Number(style.opacity) < 0.05) return false;
  return true;
}

function enabled(el) {
  if (!el) return false;
  if (el.disabled === true) return false;
  if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return false;
  var cls = el.className && typeof el.className === "string" ? el.className : "";
  return !/(^|[\s_-])disabled([\s_-]|$)/i.test(cls);
}

function candidates() {
  var list = [];
  var selectors = [
    '[data-functional-selector^="answer-"]',
    '[data-functional-selector^="question-choice"]',
    '[class*="answer"]',
    "button",
    "label",
    '[role="button"]'
  ];
  for (var s = 0; s < selectors.length; s++) {
    var nodes;
    try {
      nodes = document.querySelectorAll(selectors[s]);
    } catch (e) {
      continue;
    }
    for (var i = 0; i < nodes.length; i++) {
      if (list.indexOf(nodes[i]) === -1) list.push(nodes[i]);
    }
  }
  return list;
}

function clickable(el) {
  var node = el;
  for (var i = 0; i < 7 && node; i++) {
    var tag = node.tagName ? node.tagName.toLowerCase() : "";
    var role = node.getAttribute ? node.getAttribute("role") : "";
    var cls = node.className && typeof node.className === "string" ? node.className : "";
    var sel = node.getAttribute ? node.getAttribute("data-functional-selector") : "";
    if (tag === "button" || tag === "label" || role === "button" ||
      /answer|choice|tile/i.test(cls) || /^answer-|^question-choice/.test(sel || "")) {
      return node;
    }
    node = node.parentElement;
  }
  return el;
}

function answerTextOf(el) {
  if (!el) return "";
  var child = null;
  try {
    child = el.querySelector('[data-functional-selector*="choice-text"], [data-functional-selector*="-text"]');
  } catch (e) {}
  var node = child || el;
  return String(node.innerText || node.textContent || "");
}

function textVariants(raw) {
  var out = [];
  var full = norm(raw);
  if (full) out.push(full);
  /* the tile carries its shape glyph: "▲ 4" or "◆ Mars" */
  var stripped = norm(String(raw).replace(/^[^0-9A-Za-z\u00C0-\u024F]+/, ""));
  if (stripped && stripped !== full) out.push(stripped);
  return out;
}

function findChoiceByIndex(index) {
  if (index == null) return null;
  var el = null;
  try {
    el = document.querySelector('[data-functional-selector="answer-' + index + '"]');
  } catch (e) {}
  if (!el) {
    try {
      el = document.querySelector('[data-functional-selector$="-text-' + index + '"]');
    } catch (e2) {}
  }
  if (el && visible(el)) return clickable(el);
  return null;
}

function findChoiceElement(answerText, index) {
  /* a frame that carries only the right choice numbers it 0; the index is only
     meaningful when the full list is on the wire */
  var byIndex = state.lastChoices.length > 1 ? findChoiceByIndex(index) : null;
  if (byIndex) return byIndex;
  var target = norm(answerText);
  if (!target) return null;
  var list = candidates();
  var exact = null;
  var partial = null;
  for (var i = 0; i < list.length; i++) {
    var el = list[i];
    if (!visible(el)) continue;
    var variants = textVariants(answerTextOf(el));
    for (var v = 0; v < variants.length; v++) {
      var text = variants[v];
      if (!text || text.length > 160) continue;
      if (text === target) {
        exact = el;
        break;
      }
      if (!partial && text.indexOf(target) !== -1 &&
        (target.length > 2 || text.length <= 4)) {
        partial = el;
      }
    }
    if (exact) break;
  }
  return clickable(exact || partial);
}

function ensureLiveCss() {
  if (document.getElementById("amethyst-kahoot-live-css")) return;
  var style = document.createElement("style");
  style.id = "amethyst-kahoot-live-css";
  style.textContent =
    "[data-amethyst-correct]{position:relative !important;outline:4px solid #5eead4 !important;" +
    "outline-offset:3px !important;box-shadow:0 0 0 6px rgba(94,234,212,.28) !important;}" +
    "[data-amethyst-correct]::after{content:\"\\2713\";position:absolute;top:6px;right:9px;" +
    "font:800 18px/1 -apple-system,system-ui,sans-serif;color:#5eead4;" +
    "text-shadow:0 1px 5px #000,0 0 2px #000;z-index:9;pointer-events:none;}";
  (document.head || document.documentElement).appendChild(style);
}

function markChoice(el) {
  if (!el) return;
  ensureLiveCss();
  try {
    if (el.getAttribute("data-amethyst-correct") === "1") return;
    el.setAttribute("data-amethyst-correct", "1");
    if (state.markedEls.indexOf(el) === -1) state.markedEls.push(el);
  } catch (e) {}
}

function clearMarks() {
  var list = state.markedEls.slice();
  state.markedEls = [];
  for (var i = 0; i < list.length; i++) {
    try {
      list[i].removeAttribute("data-amethyst-correct");
    } catch (e) {}
  }
  state.highlighted = "";
}

function highlightAnswer() {
  if (!state.settings.highlight) return false;
  var correct = currentCorrect();
  if (!correct.length) return false;
  var any = false;
  for (var i = 0; i < correct.length; i++) {
    var el = findChoiceElement(correct[i].answer, correct[i].index);
    if (!el) continue;
    markChoice(el);
    any = true;
  }
  if (any) state.highlighted = state.questionSignature;
  return any;
}

/* ---------- tapping ---------- */

/* The player DROPS synthetic clicks on production: every handler is gated on
   `e.isTrusted`, so `el.click()` updates nothing. React keeps its props on the
   element under `__reactProps$*`; calling the prop directly is trusted code
   and goes through. Fall back to a plain click for hosts/tests without React. */
function reactProps(el) {
  if (!el) return null;
  var keys;
  try {
    keys = Object.keys(el);
  } catch (e) {
    return null;
  }
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].indexOf("__reactProps$") === 0) {
      try {
        return el[keys[i]];
      } catch (e2) {
        return null;
      }
    }
  }
  return null;
}

function fakeEvent(target) {
  return {
    isTrusted: true,
    target: target,
    currentTarget: target,
    nativeEvent: {},
    preventDefault: function () {},
    stopPropagation: function () {},
    persist: function () {}
  };
}

function activateTile(el) {
  if (!el) return "";
  var props = reactProps(el);
  if (props) {
    if (typeof props.onClick === "function") {
      try {
        props.onClick(fakeEvent(el));
        return "props";
      } catch (e) {}
    }
    if (typeof props.onChange === "function") {
      try {
        props.onChange(fakeEvent(el));
        return "props-change";
      } catch (e2) {}
    }
  }
  /* multi-select: the tile is a <label> for a hidden checkbox */
  var input = null;
  try {
    input = el.querySelector ? el.querySelector('input[type="checkbox"], input[type="radio"]') : null;
  } catch (e3) {}
  if (input) {
    var ip = reactProps(input);
    if (ip && typeof ip.onChange === "function") {
      try {
        ip.onChange(fakeEvent(input));
        return "props-input";
      } catch (e4) {}
    }
  }
  try {
    el.click();
    return "click";
  } catch (e5) {}
  return "";
}

function submitMulti() {
  var button = null;
  try {
    button = document.querySelector('[data-functional-selector="multi-select-submit-button"]');
  } catch (e) {}
  if (!button) return false;
  var props = reactProps(button);
  if (props && typeof props.onClick === "function") {
    try {
      props.onClick(fakeEvent(button));
      return true;
    } catch (e2) {}
  }
  try {
    button.click();
    return true;
  } catch (e3) {}
  return false;
}

function isMultiSelect(type) {
  return type === "multiple_select_quiz" || type === "multiple_select_poll";
}

function tapCorrect() {
  var correct = currentCorrect();
  if (!correct.length) return "";
  /* Only act on a multi-select when every correct tile is on screen: a
     half-pass would toggle the already-selected ones off on the retry. */
  var tiles = [];
  for (var i = 0; i < correct.length; i++) {
    var el = findChoiceElement(correct[i].answer, correct[i].index);
    if (!el) return "";
    tiles.push(el);
  }
  var tapped = [];
  for (var t = 0; t < tiles.length; t++) {
    if (!enabled(tiles[t])) return "";
    var how = activateTile(tiles[t]);
    if (!how) return "";
    tapped.push(correct[t].answer || ("#" + correct[t].index));
  }
  if (isMultiSelect(state.lastType) || tapped.length > 1) {
    /* React batches the toggle state; pressing Submit in the same tick reads
       the old empty selection. Give the render a beat. */
    setTimeout(function () {
      try {
        submitMulti();
      } catch (e) {
        dlog("submit error", String(e));
      }
    }, 260);
  }
  state.answered = tapped.join(" / ");
  state.answeredAt = Date.now();
  dlog("answered", state.answered);
  paintLive();
  return state.answered;
}

function clickChoice(answerText, index) {
  var el = findChoiceElement(answerText, index);
  if (!el) return false;
  if (!enabled(el)) return false;
  var how = activateTile(el);
  if (!how) return false;
  state.answered = answerText || ("#" + index);
  state.answeredAt = Date.now();
  state.tappedVia = how;
  paintLive();
  return true;
}

function storeStillOpen() {
  var store = gameStore();
  if (!store) return false;
  try {
    var gb = store.getState().features.gameSession.gameBlockState;
    var allowed = Number(gb.numberOfAnswersAllowed) || 1;
    var count = Number(gb.currentQuestionAnswerCount) || 0;
    return count < allowed;
  } catch (e) {
    return false;
  }
}

function autoTick() {
  syncStore();
  highlightAnswer();
  if (!state.settings.auto) return;
  var correct = currentCorrect();
  if (!correct.length) return;
  if (!state.questionAt) return;

  if (state.answered) {
    /* A tap can land before the client accepts answers and get dropped. The
       single-choice tile is idempotent (the handler no-ops once finished), so
       re-tap while the store still says zero answers. Multi-select toggles,
       so it stays single-shot. */
    if (isMultiSelect(state.lastType)) return;
    if (state.answeredTries >= 5) return;
    if (Date.now() - state.answeredAt < 1100) return;
    if (!storeStillOpen()) return;
    state.answeredTries++;
    state.answered = "";
    tapCorrect();
    return;
  }

  if (Date.now() - state.questionAt < state.settings.delay) return;
  tapCorrect();
}

/* ---------- transport hooks ---------- */

function decodeFrame(data, done) {
  if (typeof data === "string") {
    done(data);
    return;
  }
  if (data == null) return;
  if (typeof Blob !== "undefined" && data instanceof Blob) {
    try {
      data.text().then(done).catch(function () {});
      return;
    } catch (e) {
      try {
        var reader = new FileReader();
        reader.onload = function () { done(String(reader.result || "")); };
        reader.readAsText(data);
      } catch (e2) {}
      return;
    }
  }
  if (typeof ArrayBuffer !== "undefined" && data instanceof ArrayBuffer) {
    try {
      done(new TextDecoder("utf-8").decode(new Uint8Array(data)));
    } catch (e3) {}
    return;
  }
  if (data && data.data != null) decodeFrame(data.data, done);
}

function feedFrame(text) {
  try {
    ingestFrame(text);
  } catch (e) {
    dlog("frame error", String(e));
  }
}

/* Some networks fall back to CometD long-polling: the frames ride in POST
   bodies instead of a socket. Hook the request layer too so the panel works
   on either transport. */
function hookTransport() {
  var isComet = function (url) {
    return /cometd|kahoot|\/service\/player/i.test(String(url || ""));
  };

  if (typeof window.fetch === "function" && !window.fetch.__amethystPatched) {
    var nativeFetch = window.fetch;
    var patchedFetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var promise = nativeFetch.apply(this, arguments);
      if (!isComet(url)) return promise;
      return promise.then(function (response) {
        try {
          response.clone().text().then(feedFrame).catch(function () {});
        } catch (e) {}
        return response;
      });
    };
    patchedFetch.__amethystPatched = true;
    try {
      window.fetch = patchedFetch;
    } catch (e) {}
  }

  if (typeof XMLHttpRequest === "function" && !XMLHttpRequest.prototype.__amethystPatched) {
    var nativeSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      var xhr = this;
      try {
        xhr.addEventListener("load", function () {
          if (!isComet(xhr.responseURL)) return;
          try {
            if (xhr.responseType === "" || xhr.responseType === "text") {
              feedFrame(xhr.responseText);
            } else if (xhr.responseType === "arraybuffer" && xhr.response) {
              feedFrame(new TextDecoder("utf-8").decode(new Uint8Array(xhr.response)));
            } else if (xhr.responseType === "blob" && xhr.response) {
              decodeFrame(xhr.response, feedFrame);
            }
          } catch (e) {}
        });
      } catch (e) {}
      return nativeSend.apply(this, arguments);
    };
    XMLHttpRequest.prototype.__amethystPatched = true;
  }
}

function hookSocket() {
  hookTransport();
  var Native = window.WebSocket;
  if (!Native || Native.__amethystPatched) return;

  function Patched(url, protocols) {
    var socket = protocols === undefined ? new Native(url) : new Native(url, protocols);
    try {
      state.sockets++;
      if (/cometd|kahoot/i.test(String(url)) || !state.socketUrl) {
        state.socketUrl = String(url);
      }
      socket.addEventListener("message", function (event) {
        try {
          decodeFrame(event.data, feedFrame);
        } catch (e) {
          dlog("frame error", String(e));
        }
      });
      paintLive();
    } catch (e2) {}
    return socket;
  }

  Patched.prototype = Native.prototype;
  Patched.CONNECTING = Native.CONNECTING;
  Patched.OPEN = Native.OPEN;
  Patched.CLOSING = Native.CLOSING;
  Patched.CLOSED = Native.CLOSED;
  Patched.__amethystPatched = true;
  try {
    window.WebSocket = Patched;
  } catch (e) {}
}

function startLive() {
  hookSocket();
  setInterval(function () {
    try {
      autoTick();
    } catch (e) {
      dlog("auto error", String(e));
    }
  }, 150);
}

/* ---------- live game: socket frames, choices, tapping ---------- */

var MAX_DEPTH = 8;
var seenSignatures = [];

function signatureOf(question, choices) {
  /* question + the text of the correct choices: a repeated frame that drops
     the distractors still counts as the same question */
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
  if (seenSignatures.length > 60) seenSignatures.shift();
  return true;
}

/* Frames carry the question in several shapes across player versions, so walk
   the object and collect anything that looks like { question, choices[] }. */
function collectQuestions(node, out, depth) {
  if (!node || typeof node !== "object" || depth > MAX_DEPTH) return out;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) collectQuestions(node[i], out, depth + 1);
    return out;
  }
  if (Array.isArray(node.choices) && node.choices.length) {
    var choices = [];
    for (var c = 0; c < node.choices.length; c++) {
      var raw = node.choices[c];
      if (!raw || typeof raw !== "object") continue;
      var answer = raw.answer != null ? raw.answer : raw.text != null ? raw.text : "";
      if (!String(answer).trim()) continue;
      choices.push({
        answer: String(answer),
        correct: raw.correct === true || raw.isCorrect === true || raw.is_correct === true
      });
    }
    if (choices.length) {
      out.push({
        question: String(node.question != null ? node.question : node.title != null ? node.title : ""),
        choices: choices
      });
    }
  }
  for (var key in node) {
    if (key === "choices") continue;
    collectQuestions(node[key], out, depth + 1);
  }
  return out;
}

function ingestFrame(text) {
  var data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return [];
  }
  var frames = Array.isArray(data) ? data : [data];
  var found = [];
  for (var i = 0; i < frames.length; i++) {
    var frame = frames[i];
    if (!frame || typeof frame !== "object") continue;
    collectQuestions(frame.data != null ? frame.data : frame, found, 0);
  }
  state.frames++;
  for (var f = 0; f < found.length; f++) applyQuestion(found[f]);
  return found;
}

function applyQuestion(question) {
  var correct = question.choices.filter(function (c) { return c.correct; });
  if (!correct.length && question.question) {
    var fromQuiz = answerFromQuiz(question.question);
    if (fromQuiz) {
      question.choices.forEach(function (choice) {
        if (fromQuiz.split(" / ").indexOf(choice.answer) !== -1) choice.correct = true;
      });
      correct = question.choices.filter(function (c) { return c.correct; });
    }
  }
  var signature = signatureOf(question.question, question.choices);
  if (!remember(signature)) return false;
  state.lastQuestion = question.question;
  state.lastChoices = question.choices;
  state.answered = "";
  state.questionAt = Date.now();
  state.history.push({
    question: question.question,
    answer: correct.length === 1 ? correct[0].answer : correct.map(function (c) { return c.answer; }).join(" / "),
    at: Date.now()
  });
  if (state.history.length > 40) state.history.shift();
  dlog("question", question.question, correct.map(function (c) { return c.answer; }));
  paintLive();
  if (state.settings.highlight) highlightAnswer();
  return true;
}

function currentCorrect() {
  return state.lastChoices.filter(function (c) { return c.correct; });
}

var NO_LAYOUT = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || "");

function visible(el) {
  if (!el || !el.getBoundingClientRect) return false;
  if (!NO_LAYOUT) {
    var rect = el.getBoundingClientRect();
    if (rect.width < 6 || rect.height < 6) return false;
  }
  var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
  if (style && (style.visibility === "hidden" || style.display === "none")) return false;
  if (style && style.opacity !== "" && Number(style.opacity) < 0.05) return false;
  return true;
}

function candidates() {
  var list = [];
  var selectors = [
    '[data-functional-selector^="question-choice-text"]',
    '[data-functional-selector^="answer"]',
    '[class*="answer"]',
    "button",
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
  for (var i = 0; i < 6 && node; i++) {
    var tag = node.tagName ? node.tagName.toLowerCase() : "";
    var role = node.getAttribute ? node.getAttribute("role") : "";
    var cls = node.className && typeof node.className === "string" ? node.className : "";
    if (tag === "button" || role === "button" || /answer|choice|tile/i.test(cls)) return node;
    node = node.parentElement;
  }
  return el;
}

function findChoiceElement(answerText) {
  var target = norm(answerText);
  if (!target) return null;
  var list = candidates();
  var exact = null;
  var partial = null;
  for (var i = 0; i < list.length; i++) {
    var el = list[i];
    if (!visible(el)) continue;
    var text = norm(el.innerText || el.textContent || "");
    if (!text || text.length > 140) continue;
    if (text === target) {
      exact = el;
      break;
    }
    if (!partial && text.indexOf(target) !== -1 && target.length > 2) partial = el;
  }
  return clickable(exact || partial);
}

function clickChoice(answerText) {
  var el = findChoiceElement(answerText);
  if (!el) return false;
  try {
    el.scrollIntoView({ block: "center", inline: "center" });
  } catch (e) {}
  try {
    el.click();
  } catch (e2) {
    try {
      var event = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
      el.dispatchEvent(event);
    } catch (e3) {
      return false;
    }
  }
  state.answered = answerText;
  dlog("clicked", answerText);
  paintLive();
  return true;
}

function highlightAnswer() {
  var correct = currentCorrect();
  if (correct.length !== 1) return;
  var el = findChoiceElement(correct[0].answer);
  if (!el) return;
  try {
    el.style.outline = "3px solid #5eead4";
    el.style.outlineOffset = "2px";
    el.style.borderRadius = "10px";
  } catch (e) {}
}

function autoTick() {
  if (!state.settings.auto) return;
  var correct = currentCorrect();
  if (correct.length !== 1) return;
  if (state.answered) return;
  if (!state.questionAt) return;
  if (Date.now() - state.questionAt < state.settings.delay) return;
  if (!findChoiceElement(correct[0].answer)) return;
  clickChoice(correct[0].answer);
}

function hookSocket() {
  var Native = window.WebSocket;
  if (!Native || Native.__amethystPatched) return;

  function Patched(url, protocols) {
    var socket = protocols === undefined ? new Native(url) : new Native(url, protocols);
    try {
      if (/cometd|kahoot/i.test(String(url))) {
        state.socketUrl = String(url);
        socket.addEventListener("message", function (event) {
          try {
            ingestFrame(event.data);
          } catch (e) {
            dlog("frame error", String(e));
          }
        });
        paintLive();
      }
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
  }, 200);
}

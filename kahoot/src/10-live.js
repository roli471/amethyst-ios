/* ---------- learned answers ----------
   Frames carry the correct flag while a question is live. When a game
   replays the same deck (a teacher restarting, a practice round) the earlier
   reveal is already known; keep a small question → answer table so even a
   frame without the flag resolves. Persisted, capped, never sent anywhere. */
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

var MAX_DEPTH = 8;
var seenSignatures = [];
var MAX_SEEN = 80;

/* The player ships a fresh bundle every few weeks and the question object
   drifts: sometimes `question`, sometimes `title`, sometimes `questionText`.
   The choices always carry `answer`, and while a question is live they carry
   `correct` — the reveal screen reads that same flag to score the player. */
function textOf(node) {
  if (!node) return "";
  var value = node.question != null ? node.question
    : node.questionText != null ? node.questionText
    : node.title != null ? node.title
    : node.gameBlockTitle != null ? node.gameBlockTitle
    : "";
  return String(value == null ? "" : value);
}

function isCorrectChoice(raw) {
  return raw.correct === true || raw.isCorrect === true ||
    raw.is_correct === true || raw.correctAnswer === true ||
    raw.correct === 1 || raw.correct === "true";
}

function signatureOf(question, choices) {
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

function choiceList(raw) {
  if (!raw || typeof raw !== "object") return [];
  var list = Array.isArray(raw.choices) ? raw.choices
    : Array.isArray(raw.answers) ? raw.answers
    : Array.isArray(raw.answerChoices) ? raw.answerChoices
    : null;
  if (!list || !list.length) return [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var item = list[i];
    if (!item || typeof item !== "object") continue;
    var answer = item.answer != null ? item.answer
      : item.text != null ? item.text
      : item.title != null ? item.title
      : "";
    answer = String(answer == null ? "" : answer).trim();
    if (!answer) continue;
    out.push({ answer: answer, correct: isCorrectChoice(item) });
  }
  return out;
}

/* Reveal frames name the right answers instead of flagging the choices:
   `correctChoices` holds indexes (or the choice objects themselves). */
function correctIndexes(node) {
  var raw = node.correctChoices != null ? node.correctChoices
    : node.correctAnswers != null ? node.correctAnswers
    : null;
  if (raw == null) return null;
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

/* Frames carry the question in several shapes across player versions, so walk
   the object and collect anything that looks like { title, choices[] }. */
function collectQuestions(node, out, depth) {
  if (!node || typeof node !== "object" || depth > MAX_DEPTH) return out;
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
          correct: choices[c].correct || indexes.indexOf(c) !== -1
        });
      }
    }
    out.push({ question: question, choices: marked });
  }

  for (var key in node) {
    if (key === "choices" || key === "answers" || key === "answerChoices") continue;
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
      /* CometD wraps the payload: {channel, data:{content:{...}}} */
      collectQuestions(frame.data != null ? frame.data : frame, found, 0);
      collectQuestions(frame, found, 0);
    }
  }
  state.frames++;
  for (var q = 0; q < found.length; q++) applyQuestion(found[q]);
  if (found.length) paintLive();
  return found;
}

/* Every frame for the same question is applied — a GET_READY frame arrives
   before the tiles exist, then START_QUESTION repeats the data once they do.
   History and the "answered" marker only reset when the question changes. */
function applyQuestion(question) {
  var correct = question.choices.filter(function (c) { return c.correct; });
  var source = correct.length ? "socket" : "";

  if (!correct.length && question.question) {
    var known = learnedAnswer(question.question);
    if (known) {
      question.choices.forEach(function (choice) {
        if (known.split(" / ").indexOf(choice.answer) !== -1) choice.correct = true;
      });
      correct = question.choices.filter(function (c) { return c.correct; });
      if (correct.length) source = "learned";
    }
  }

  if (!correct.length && question.question) {
    var fromQuiz = answerFromQuiz(question.question);
    if (fromQuiz) {
      question.choices.forEach(function (choice) {
        if (fromQuiz.split(" / ").indexOf(choice.answer) !== -1) choice.correct = true;
      });
      correct = question.choices.filter(function (c) { return c.correct; });
      if (correct.length) source = "quiz";
    }
  }

  if (correct.length === 1) learnAnswer(question.question, correct[0].answer);
  state.answerSource = source;

  var signature = signatureOf(question.question, question.choices);
  var fresh = remember(signature);
  var previous = norm(state.lastQuestion);

  if (fresh || previous !== norm(question.question)) {
    if (state.markedEl) {
      try {
        state.markedEl.style.outline = "";
        state.markedEl.removeAttribute("data-amethyst-correct");
      } catch (e) {}
    }
    state.answered = "";
    state.highlighted = "";
    state.markedEl = null;
  }

  state.lastQuestion = question.question;
  state.lastChoices = question.choices;
  state.questionAt = Date.now();
  state.questionSignature = signature;

  if (fresh) {
    state.history.push({
      question: question.question,
      answer: correct.length === 1 ? correct[0].answer : correct.map(function (c) { return c.answer; }).join(" / "),
      at: Date.now()
    });
    if (state.history.length > 40) state.history.shift();
  }

  dlog("question", question.question, correct.map(function (c) { return c.answer; }));
  paintLive();
  highlightAnswer();
  return true;
}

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
    '[data-functional-selector^="question-choice"]',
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
  /* the tile button carries its shape glyph: "▲ 4" */
  var stripped = norm(String(raw).replace(/^[^0-9A-Za-z\u00C0-\u024F]+/, ""));
  if (stripped && stripped !== full) out.push(stripped);
  return out;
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

function markChoice(el) {
  if (!el) return;
  try {
    el.style.outline = "3px solid #5eead4";
    el.style.outlineOffset = "2px";
    el.style.borderRadius = "10px";
    el.setAttribute("data-amethyst-correct", "1");
  } catch (e) {}
}

function highlightAnswer() {
  if (!state.settings.highlight) return false;
  var correct = currentCorrect();
  if (correct.length !== 1) return false;
  var marked = state.markedEl;
  if (marked && marked.isConnected !== false &&
    marked.getAttribute && marked.getAttribute("data-amethyst-correct") === "1") {
    return true;
  }
  var el = findChoiceElement(correct[0].answer);
  if (!el) return false;
  markChoice(el);
  state.markedEl = el;
  state.highlighted = state.questionSignature;
  return true;
}

function clickChoice(answerText) {
  var el = findChoiceElement(answerText);
  if (!el) return false;
  if (!enabled(el)) return false;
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

function autoTick() {
  highlightAnswer();
  if (!state.settings.auto) return;
  var correct = currentCorrect();
  if (correct.length !== 1) return;
  if (state.answered) return;
  if (!state.questionAt) return;
  if (Date.now() - state.questionAt < state.settings.delay) return;
  clickChoice(correct[0].answer);
}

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
    } catch (e) {}
    return;
  }
  if (data && data.data != null) decodeFrame(data.data, done);
}

/* Some networks fall back to CometD long-polling: the frames ride in POST
   bodies instead of a socket. Hook the request layer too so the panel works
   on either transport. */
function hookTransport() {
  var isComet = function (url) {
    return /cometd|\/service\/player/i.test(String(url || ""));
  };

  if (typeof window.fetch === "function" && !window.fetch.__amethystPatched) {
    var nativeFetch = window.fetch;
    var patchedFetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var promise = nativeFetch.apply(this, arguments);
      if (!isComet(url)) return promise;
      return promise.then(function (response) {
        try {
          response.clone().text().then(function (text) {
            try {
              ingestFrame(text);
            } catch (e) {}
          }).catch(function () {});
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
              ingestFrame(xhr.responseText);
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
      if (/cometd|kahoot/i.test(String(url))) {
        state.socketUrl = String(url);
      }
      socket.addEventListener("message", function (event) {
        try {
          decodeFrame(event.data, function (text) {
            try {
              ingestFrame(text);
            } catch (e) {
              dlog("frame error", String(e));
            }
          });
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
  }, 200);
}

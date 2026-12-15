/* AMETHYST KAHOOT — built from src/ (5 modules).
 * Injector for kahoot.it. Local only: no proxy, no certificate, no server.
 * Regenerate with: node tools/build.mjs
 */
(function () {
"use strict";

// ---- 00-header.js ----
/*
 * AMETHYST KAHOOT — live answer key and quiz browser
 *
 * Hooks the player's WebSocket at document start, reads the question frames
 * (they carry the choices and the correct flag), matches the correct choice
 * against the on-screen tiles and can tap it. The quiz tab reads the public
 * create.kahoot.it REST API for any quiz UUID or link.
 *
 * Source is split under src/ and stitched by tools/build.mjs.
 */

var VERSION = "0.2.0";
var BUILD_TAG = "amethyst-kahoot.0.2.0";

if (window.__amethystKahootLoaded) {
  if (document.getElementById("amethyst-kahoot-host")) return;
}
window.__amethystKahootLoaded = true;
window.__amethystKahootVersion = VERSION;

var HOST_ID = "amethyst-kahoot-host";
var CFG_KEY = "amethyst-kahoot-cfg-v1";
var POS_KEY = "amethyst-kahoot-pos-v1";
var BUBBLE_KEY = "amethyst-kahoot-bubble-v1";
var OPEN_KEY = "amethyst-kahoot-open-v1";
var SEEN_KEY = "amethyst-kahoot-seen-v1";
var LEARN_KEY = "amethyst-kahoot-answers-v1";
var QUIZ_API = "https://create.kahoot.it/rest/kahoots";

var state = {
  settings: {
    auto: true,
    delay: 400,
    highlight: true,
    bubble: true,
    panelW: 340,
    panelH: 430
  },
  tab: "live",
  hidden: false,
  panelOpen: false,
  /* live */
  socketUrl: "",
  frames: 0,
  lastQuestion: "",
  lastChoices: [],
  answered: "",
  highlighted: "",
  markedEl: null,
  questionSignature: "",
  questionAt: 0,
  answerSource: "",
  history: [],
  /* quiz */
  quiz: null,
  quizError: "",
  quizBusy: false,
  quizMirror: "",
  query: "",
  /* learned answers from earlier reveals, keyed by normalized question */
  learned: {}
};

var host = null;
var root = null;
var els = {};
var ui = {};

function storeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function storeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {}
}

function dlog() {
  try {
    var args = Array.prototype.slice.call(arguments);
    args.unshift("[amethyst-kahoot]");
    console.log.apply(console, args);
  } catch (e) {}
}

function norm(text) {
  return String(text == null ? "" : text)
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function escapeHtml(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadSettings() {
  var raw = storeGet(CFG_KEY);
  if (!raw) return;
  try {
    var saved = JSON.parse(raw);
    for (var key in state.settings) {
      if (saved[key] != null && typeof saved[key] === typeof state.settings[key]) {
        state.settings[key] = saved[key];
      }
    }
  } catch (e) {}
}

function saveSettings() {
  storeSet(CFG_KEY, JSON.stringify(state.settings));
}

function isPlayerHost() {
  return /(^|\.)kahoot\.it$/.test(location.hostname);
}

/* The player app can open its CometD socket before DOMContentLoaded, and the
   first question frame would be lost while the panel was still booting. The
   functions below hoist, so the hook goes in at parse time; the panel fill-in
   is guarded and happens on the next paint. */
if (isPlayerHost()) {
  try {
    learnLoad();
    hookSocket();
  } catch (e) {}
}

// ---- 10-live.js ----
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

// ---- 20-quiz.js ----
/* ---------- quiz browser: public create.kahoot.it API ---------- */

/* The API only echoes CORS headers for the Kahoot origins, so a plain fetch
   from the GitHub Pages build is blocked. On kahoot.it the direct call works;
   anywhere else the request goes through a reader that returns the same JSON
   with CORS enabled. */
var READER_PROXY = "https://r.jina.ai/";
var MIRROR_PROXY = "https://api.allorigins.win/raw?url=";

function parseBody(text) {
  var trimmed = String(text == null ? "" : text).trim();
  if (!trimmed) throw new Error("empty response");
  try {
    return JSON.parse(trimmed);
  } catch (e) {}
  /* the reader wraps the body in a small text envelope */
  var marker = trimmed.indexOf("Markdown Content:");
  if (marker !== -1) {
    return JSON.parse(trimmed.slice(marker + "Markdown Content:".length).trim());
  }
  throw new Error("unexpected response");
}

function fetchJson(url) {
  return fetch(url, {
    method: "GET",
    credentials: "omit",
    headers: { accept: "application/json, text/plain, */*" }
  }).then(function (res) {
    if (!res.ok) {
      var err = new Error("HTTP " + res.status);
      err.status = res.status;
      throw err;
    }
    return res.text().then(parseBody);
  });
}

function apiGet(path) {
  var url = QUIZ_API + path;
  return fetchJson(url).catch(function (err) {
    if (err && err.status && err.status < 500) throw err;
    return fetchJson(READER_PROXY + url)
      .then(function (data) {
        state.quizMirror = "reader";
        return data;
      })
      .catch(function () {
        return fetchJson(MIRROR_PROXY + encodeURIComponent(url)).then(function (data) {
          state.quizMirror = "mirror";
          return data;
        });
      });
  });
}

function parseQuiz(raw) {
  if (!raw || typeof raw !== "object") throw new Error("empty quiz");
  var questions = Array.isArray(raw.questions) ? raw.questions : [];
  var parsed = [];
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i] || {};
    var choices = Array.isArray(q.choices) ? q.choices : [];
    var list = [];
    for (var c = 0; c < choices.length; c++) {
      var choice = choices[c] || {};
      var answer = choice.answer != null ? choice.answer : choice.text;
      if (answer == null || !String(answer).trim()) continue;
      list.push({ answer: String(answer), correct: choice.correct === true });
    }
    if (!list.length) continue;
    parsed.push({
      index: parsed.length + 1,
      question: String(q.question != null ? q.question : ""),
      type: String(q.type || q.questionType || "quiz"),
      time: Number(q.time || 0),
      choices: list,
      answer: list.filter(function (x) { return x.correct; }).map(function (x) { return x.answer; }).join(" / ")
    });
  }
  return {
    uuid: String(raw.uuid || ""),
    title: String(raw.title || "untitled quiz"),
    description: String(raw.description || ""),
    author: String((raw.creator && (raw.creator.username || raw.creator.name)) || ""),
    count: parsed.length,
    questions: parsed
  };
}

function uuidFromInput(text) {
  var value = String(text || "").trim();
  if (!value) return "";
  var direct = value.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (direct) return direct[0];
  var id = value.match(/[?&](?:quizId|kahootId|id)=([0-9a-f-]{16,})/i);
  if (id) return id[1];
  return "";
}

function loadQuiz(uuid) {
  state.quizBusy = true;
  state.quizError = "";
  state.quizMirror = "";
  paintQuiz();
  return apiGet("/" + encodeURIComponent(uuid))
    .then(function (raw) {
      state.quiz = parseQuiz(raw);
      state.quizBusy = false;
      paintQuiz();
      return state.quiz;
    })
    .catch(function (err) {
      state.quizBusy = false;
      state.quizError = String(err && err.message ? err.message : err);
      state.quiz = null;
      paintQuiz();
      return null;
    });
}

function searchQuizzes(query) {
  state.quizBusy = true;
  state.quizError = "";
  state.quizMirror = "";
  paintQuiz();
  return apiGet("?query=" + encodeURIComponent(query) + "&limit=20")
    .then(function (raw) {
      var entities = Array.isArray(raw && raw.entities) ? raw.entities : [];
      var cards = entities.map(function (entry) { return entry && entry.card; }).filter(Boolean);
      state.quizBusy = false;
      state.quizError = cards.length ? "" : "no results";
      paintQuiz(cards);
      return cards;
    })
    .catch(function (err) {
      state.quizBusy = false;
      state.quizError = String(err && err.message ? err.message : err);
      paintQuiz();
      return [];
    });
}

/* When the quiz tab knows the deck, the live tab can answer even if the socket
   frame arrives without the correct flag. */
function answerFromQuiz(questionText) {
  if (!state.quiz) return "";
  var target = norm(questionText);
  if (!target) return "";
  for (var i = 0; i < state.quiz.questions.length; i++) {
    var q = state.quiz.questions[i];
    if (norm(q.question) === target) return q.answer;
  }
  for (var j = 0; j < state.quiz.questions.length; j++) {
    var other = state.quiz.questions[j];
    if (target && norm(other.question).indexOf(target) !== -1) return other.answer;
  }
  return "";
}

// ---- 30-ui.js ----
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
  qCard.appendChild(el("div", "k-label", "question"));
  ui.question = el("div", "k-value", "join a game to start");
  qCard.appendChild(ui.question);
  qCard.appendChild(el("div", "k-label", "answer"));
  ui.answer = el("div", "k-answer", "—");
  qCard.appendChild(ui.answer);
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
    if (correct.length === 1) clickChoice(correct[0].answer);
  });
  ui.highlight.addEventListener("change", function () {
    state.settings.highlight = ui.highlight.checked;
    saveSettings();
    if (state.settings.highlight) highlightAnswer();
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
  ui.socket.textContent = state.socketUrl
    ? "connected"
    : (state.frames ? "frames arriving" : "waiting for the game");
  ui.dot.classList.toggle("on", !!state.socketUrl || state.frames > 0);
  ui.frames.textContent = state.frames + " frames · " + state.history.length + " questions" +
    (state.answerSource && state.answerSource !== "socket" ? " · " + state.answerSource : "");
  ui.question.textContent = state.lastQuestion || "join a game to start";
  var correct = currentCorrect();
  ui.answer.textContent = correct.length
    ? correct.map(function (c) { return c.answer; }).join(" / ")
    : "—";
  ui.answerBtn.disabled = correct.length !== 1 || !!state.answered;
  ui.answerBtn.textContent = state.answered ? "answered · " + state.answered : "Tap the answer";
  ui.auto.checked = state.settings.auto;
  ui.delay.value = String(state.settings.delay);

  ui.log.innerHTML = "";
  for (var i = state.history.length - 1; i >= 0; i--) {
    var item = el("div", "k-log-item");
    item.appendChild(el("b", null, state.history[i].answer || "—"));
    item.appendChild(el("span", null, state.history[i].question));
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
    box.appendChild(el("b", null, item.index + ". " + item.question));
    box.appendChild(el("em", null, item.answer || "—"));
    ui.quizKey.appendChild(box);
  }
}

function paintSettings() {
  if (!ui.highlight) return;
  ui.highlight.checked = state.settings.highlight;
  ui.bubbleToggle.checked = state.settings.bubble;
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

// ---- 40-boot.js ----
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
    return {
      question: state.lastQuestion,
      answer: currentCorrect().map(function (c) { return c.answer; }).join(" / "),
      choices: state.lastChoices
    };
  },
  click: clickChoice,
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

})();

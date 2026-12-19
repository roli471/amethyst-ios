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
 * Hooks the player's WebSocket at document start and reads the CometD frames:
 * the payload is double-encoded (`data.content` is a JSON string) and carries
 * the question title plus `choices[]` with the `correct` flag. The right tile
 * is highlighted and can be tapped through React's own handler, because the
 * player drops synthetic clicks (`e.isTrusted`). A redux fallback reads the
 * live game block straight from `features.gameSession` when a bookmarklet is
 * injected after the socket exists. The quiz tab reads the public
 * create.kahoot.it REST API for any quiz UUID or link.
 *
 * Source is split under src/ and stitched by tools/build.mjs.
 */

var VERSION = "0.6.0";
var BUILD_TAG = "amethyst-kahoot.0.6.0";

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
    autoDeck: true,
    autoSocket: true,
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
  sockets: 0,
  ws: null,
  clientId: "",
  gameId: "",
  msgId: 0,
  socketAnswers: 0,
  socketAnswerAt: 0,
  accepting: null,
  acceptingAt: 0,
  revealAt: 0,
  frames: 0,
  lastAction: "",
  lastActionId: 0,
  lastPacketAt: 0,
  lastQuestion: "",
  lastChoices: [],
  lastType: "",
  lastAnswer: null,
  lastMeta: null,
  questionIndex: null,
  lastIndex: null,
  deckPool: [],
  answered: "",
  answeredAt: 0,
  answeredTries: 0,
  tappedVia: "",
  highlighted: "",
  markedEls: [],
  markedOverlays: [],
  questionSignature: "",
  questionKey: "",
  questionAt: 0,
  answerSource: "",
  storeFound: false,
  deckUuid: "",
  quizTitle: "",
  detectedDeck: null,
  deckStatus: "",
  lastFrame: null,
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
  var cur = state.learned[key];
  if (cur === answerText) return;
  if (cur && typeof cur === "object" && cur.answer === answerText) return;
  state.learned[key] = answerText;
  learnSave();
}

function learnTyped(question, entry) {
  var key = norm(question);
  if (!key || !entry || typeof entry !== "object") return;
  state.learned[key] = entry;
  learnSave();
}

/* legacy entries are plain "answer / answer" strings; typed entries carry a
   kind (order, number, text, pin, choice, choices) */
function learnedEntry(question) {
  var key = norm(question);
  if (!key) return null;
  var direct = state.learned[key];
  if (direct) {
    if (typeof direct === "string") return { kind: "text", answer: direct };
    if (typeof direct === "object" && direct.kind) return direct;
  }
  var keys = Object.keys(state.learned);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i] && key.indexOf(keys[i]) !== -1) {
      var hit = state.learned[keys[i]];
      if (typeof hit === "string") return { kind: "text", answer: hit };
      if (hit && typeof hit === "object" && hit.kind) return hit;
    }
  }
  return null;
}

function learnedAnswer(question) {
  var entry = learnedEntry(question);
  if (!entry) return "";
  if (entry.kind === "choice" || entry.kind === "choices" || entry.kind === "text") {
    return entry.answer || entry.label || "";
  }
  return entry.label || entry.answer || "";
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
  /* some player builds send the choice as a bare string */
  if (typeof raw === "string") {
    var bare = htmlToText(raw).trim();
    if (!bare) return null;
    return { answer: bare, html: raw, correct: false, index: index, hasImage: false };
  }
  if (!raw || typeof raw !== "object") return null;
  var answer = raw.answer != null ? raw.answer
    : raw.text != null ? raw.text
    : raw.title != null ? raw.title
    : raw.label != null ? raw.label
    : raw.choice != null ? raw.choice
    : raw.answerText != null ? raw.answerText
    : "";
  /* `answer` can itself be an object: {answer:{text:"..."}} */
  if (answer && typeof answer === "object") {
    answer = answer.text != null ? answer.text
      : answer.title != null ? answer.title
      : answer.label != null ? answer.label
      : answer.answer != null ? answer.answer
      : "";
  }
  var plain = htmlToText(answer).trim();
  var image = raw.image || raw.imageUrl || raw.media || raw.imageMetadata || raw.imageId;
  var hasImage = !!image;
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

/* typed metadata carried by a frame: slider ranges, pin shapes, scale labels */
function metaFromNode(node) {
  if (!node || typeof node !== "object") return {};
  var meta = {};
  var start = node.minRange != null ? Number(node.minRange)
    : (node.choiceRange && node.choiceRange.start != null ? Number(node.choiceRange.start) : NaN);
  var end = node.maxRange != null ? Number(node.maxRange)
    : (node.choiceRange && node.choiceRange.end != null ? Number(node.choiceRange.end) : NaN);
  if (isFinite(start) && isFinite(end)) {
    var cr = node.choiceRange || {};
    var step = node.step != null ? Number(node.step) : (cr.step != null ? Number(cr.step) : 1);
    if (!isFinite(step) || step <= 0) step = 1;
    var correct = cr.correct != null ? Number(cr.correct)
      : (node.correctAnswer != null ? Number(node.correctAnswer)
        : (node.correct != null && typeof node.correct === "number" ? node.correct : NaN));
    meta.slider = {
      start: start,
      end: end,
      step: step,
      unit: String(node.unit != null ? node.unit : (cr.unit != null ? cr.unit : ""))
    };
    if (isFinite(correct)) meta.slider.correct = correct;
    var tol = cr.tolerance != null ? Number(cr.tolerance)
      : (node.tolerance != null ? Number(node.tolerance) : NaN);
    if (isFinite(tol)) meta.slider.tolerance = tol;
  }
  if (Array.isArray(node.choiceShapes)) {
    meta.shapes = shapeList(node.choiceShapes);
  }
  if (node.imageMetadata) {
    var size = imageSizeOf(node);
    if (size.width > 0) meta.imageWidth = size.width;
    if (size.height > 0) meta.imageHeight = size.height;
  }
  if (node.image && typeof node.image === "string") meta.image = node.image;
  if (node.scaleRange || node.scaleType || node.startLabelText || node.endLabelText) {
    var sr = node.scaleRange || {};
    meta.range = {
      start: Number(sr.start != null ? sr.start : 1),
      end: Number(sr.end != null ? sr.end : 5),
      startLabel: node.startLabelText || sr.startLabelText || "",
      endLabel: node.endLabelText || sr.endLabelText || "",
      labelType: sr.labelType || "",
      scaleType: sr.type || node.scaleType || ""
    };
  }
  if (typeof node.description === "string" && node.description) {
    meta.description = htmlToText(node.description).trim();
  }
  return meta;
}

function mergeMeta(prev, incoming) {
  var out = {};
  var k;
  prev = prev || {};
  incoming = incoming || {};
  for (k in prev) if (Object.prototype.hasOwnProperty.call(prev, k)) out[k] = prev[k];
  for (k in incoming) {
    if (!Object.prototype.hasOwnProperty.call(incoming, k)) continue;
    var v = incoming[k];
    if (v == null) continue;
    if (k === "slider" && v && typeof v === "object") {
      var old = out.slider || {};
      var merged = {};
      var sk;
      for (sk in old) if (Object.prototype.hasOwnProperty.call(old, sk)) merged[sk] = old[sk];
      for (sk in v) if (Object.prototype.hasOwnProperty.call(v, sk) && v[sk] !== undefined) merged[sk] = v[sk];
      out.slider = merged;
    } else if (k === "shapes" && Array.isArray(v)) {
      if (v.length) out.shapes = v;
    } else if (v !== "" || out[k] === undefined) {
      out[k] = v;
    }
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
  if (typeof node !== "object" || node === null) return out;
  if (isQuizFile(node)) return out;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) collectQuestions(node[i], out, depth + 1);
    return out;
  }

  var choices = choiceList(node);
  var question = textOf(node);
  /* A live frame can name the question before the choice list is attached
     (host hides the question but shows the tiles), can carry the tiles with no
     title, or can carry only the title. Keep all three: a choice-only frame
     still has the correct flags and is enough to light and tap the tile.
     A preview blob (`nextGameBlockData`) has image preloads and no title — it
     is not the current block. */
  var usable = false;
  for (var u = 0; u < choices.length; u++) {
    if (norm(choices[u].answer)) { usable = true; break; }
  }
  var rawType = node.type || node.gameBlockType || "";
  if (question || usable) {
    var marked = choices;
    var indexes = correctIndexes(node);
    if (indexes && choices.length) {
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
    var meta = metaFromNode(node);
    if (rawType) meta.type = normType(rawType);
    out.push({
      question: question,
      choices: marked,
      type: rawType,
      index: typeof node.gameBlockIndex === "number" ? node.gameBlockIndex : null,
      questionIndex: typeof node.questionIndex === "number" ? node.questionIndex : null,
      meta: meta
    });
  }

  for (var key in node) {
    if (key === "choices" || key === "answers" || key === "answerChoices") continue;
    if (key === "channel" || key === "nextGameBlockData") continue;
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
  7: "TIME_UP",
  8: "REVEAL_ANSWER",
  9: "START_QUIZ",
  10: "RESET_CONTROLLER",
  12: "FEEDBACK",
  13: "REVEAL_RANKING",
  14: "USERNAME_ACCEPTED"
};

function noteAction(serverId) {
  if (typeof serverId === "number" && serverId > 0) {
    state.lastActionId = serverId;
    state.lastAction = ACTION_NAMES[serverId] || ("id " + serverId);
    state.lastPacketAt = Date.now();
    /* 1 = GET_READY (title preview, tiles not accepting yet), 2 = START_QUESTION
       (the clock runs, answers accepted), 7/8/13 = block is over */
    if (serverId === 1) {
      if (state.accepting !== false) state.acceptingAt = Date.now();
      state.accepting = false;
    } else if (serverId === 2) {
      if (state.accepting !== true) state.acceptingAt = Date.now();
      state.accepting = true;
    } else if (serverId === 7 || serverId === 8 || serverId === 13) {
      state.accepting = false;
      state.acceptingAt = Date.now();
      if (serverId === 8) state.revealAt = Date.now();
    }
  }
}

/* The reveal frame names the right answer: `correctChoices` holds wire
   indexes for choice types, an ordering of tile indexes for jumble, and
   `text`/`pin` carry the accepted answer for open-ended and pin blocks. Bank
   it so a restart of the same deck answers straight from the socket. */
function noteReveal(data) {
  if (!data || data.id !== 8) return;
  var content = data.content;
  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch (e) {
      return;
    }
  }
  if (!content || typeof content !== "object") return;
  if (!state.lastQuestion) return;
  var type = normType(content.type || state.lastType || "");
  if (isNonScoredType(type)) return;

  if (isOrderType(type)) {
    var order = correctIndexes(content);
    if (!order || order.length < 2 || order.length !== state.lastChoices.length) return;
    var values = [];
    for (var o = 0; o < order.length; o++) {
      var tile = state.lastChoices[order[o]];
      values.push(tile && tile.answer ? tile.answer : "");
    }
    if (values.join("")) {
      learnTyped(state.lastQuestion, { kind: "order", order: order, values: values, label: values.join(" \u2192 ") });
      dlog("learned order from reveal", values.join(" \u2192 "));
    }
    return;
  }

  if (isTextType(type)) {
    var accepted = typeof content.text === "string" && content.text ? content.text : "";
    if (accepted) {
      learnTyped(state.lastQuestion, { kind: "text", accepted: [accepted], answer: accepted, label: accepted });
      dlog("learned text from reveal", accepted);
    }
    return;
  }

  if (isPinType(type)) {
    var pin = content.pin && typeof content.pin === "object" ? content.pin : null;
    if (pin && isFinite(Number(pin.x)) && isFinite(Number(pin.y))) {
      var p = { x: Number(pin.x), y: Number(pin.y) };
      learnTyped(state.lastQuestion, { kind: "pin", pin: p, label: p.x + "%, " + p.y + "%" });
    }
    return;
  }

  if (!isChoiceType(type)) return;
  var idx = correctIndexes(content);
  if (!idx || !idx.length || !state.lastChoices.length) return;
  var names = [];
  for (var i = 0; i < idx.length; i++) {
    var choice = state.lastChoices[idx[i]];
    if (choice && choice.answer) names.push(choice.answer);
  }
  if (names.length) {
    learnAnswer(state.lastQuestion, names.join(" / "));
    dlog("learned from reveal", names.join(" / "));
  }
}

/* the REST deck http://kahoot.it/rest/kahoots/<uuid> is also JSON and looks
   like a question to the generic walker; it is a quiz file, not a game frame,
   and ingesting it would flash the whole deck (including all-correct polls) */
function isQuizFile(node) {
  return !!(node && typeof node === "object" && node.uuid && Array.isArray(node.questions) &&
    (node.quizType || node.title));
}

/* a live game normally names the deck once; if the id is in a frame (a quiz
   link, a challenge launch, a recovery payload) the answer key can be fetched
   from the public REST route and every question resolved by title */
var UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function sniffQuizId(text) {
  if (!text || typeof text !== "string") return;
  var m = text.match(/"(?:quizId|kahootId|quizUuid|kahootUuid)"\s*:\s*"([^"]{16,64})"/i);
  if (!m) return;
  if (!UUID_RE.test(m[1])) return;
  if (/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(m[1])) return;
  if (m[1] === state.deckUuid) return;
  state.deckUuid = m[1];
  deckTried = "";
  noteDetectedDeck(m[1], state.quizTitle || "", "frame");
}

/* the podium frame names the deck (`quizTitle`); a deck search by title can
   identify the quiz when the question-text index misses */
function sniffQuizTitle(text) {
  if (!text || typeof text !== "string") return;
  var m = text.match(/"quizTitle"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (!m || !m[1]) return;
  var title = m[1];
  try {
    title = JSON.parse('"' + m[1] + '"');
  } catch (e) {}
  title = htmlToText(title).trim();
  if (!title || title === state.quizTitle) return;
  state.quizTitle = title;
  if (state.detectedDeck && !state.detectedDeck.title) {
    state.detectedDeck.title = title;
    paintLive();
  }
}

function ingestFrame(text) {
  if (typeof text === "string") {
    sniffQuizId(text);
    sniffQuizTitle(text);
  }
  var packets = parseFrame(text);
  if (!packets.length) return [];
  var found = [];
  var rich = null;
  for (var i = 0; i < packets.length; i++) {
    var packet = packets[i];
    var frames = Array.isArray(packet) ? packet : [packet];
    for (var f = 0; f < frames.length; f++) {
      var frame = frames[f];
      if (!frame || typeof frame !== "object") continue;
      /* the handshake reply names this client; the player channel frames name
         the PIN (`gameid`) — both are needed to publish an answer back */
      if (frame.clientId) state.clientId = String(frame.clientId);
      /* incoming acks/publishes advance the message counter so our own
         published ids never collide with one the client already used */
      if (frame.id != null) {
        var seenId = parseInt(String(frame.id), 10);
        if (isFinite(seenId) && seenId > state.msgId) state.msgId = seenId;
      }
      if (frame.data && typeof frame.data === "object") {
        if (frame.data.gameid) state.gameId = String(frame.data.gameid);
        noteAction(frame.data.id);
        if (!rich) rich = surveyFrame(frame.data);
        noteReveal(frame.data);
        /* the payload rides in data.content as a JSON string */
        collectQuestions(frame.data.content, found, 0);
        collectQuestions(frame.data, found, 0);
      }
      collectQuestions(frame, found, 0);
    }
  }
  state.frames++;
  state.lastPacketAt = Date.now();
  if (rich) {
    state.lastFrame = rich;
    if (rich.quizTitle && rich.quizTitle !== state.quizTitle) {
      state.quizTitle = rich.quizTitle;
      if (state.detectedDeck && !state.detectedDeck.title) state.detectedDeck.title = rich.quizTitle;
    }
  }
  if (!found.length) {
    var newBlock = rich && rich.index != null &&
      (state.lastIndex == null || String(rich.index) !== String(state.lastIndex));
    if (rich && rich.index != null && (newBlock || !state.lastQuestion)) {
      /* the host hides the question from the player: all the socket has is
         the game-block index — still show that a question is running */
      applyQuestion({
        question: rich.question || domQuestionText() || ("question " + (rich.index + 1)),
        choices: [],
        type: rich.type,
        index: rich.index
      }, "socket");
      return [];
    }
    if (state.frames % 10 === 1) dlog("frame without a question", state.lastAction);
    paintLive();
    return [];
  }
  /* the same payload is reachable three ways (data.content as a string, the
     parsed content, the whole envelope): apply each block once so a flag
     derived on the first pass is not mistaken for a socket flag on the second */
  var appliedKeys = {};
  for (var a = 0; a < found.length; a++) {
    var fq = found[a];
    /* key before applyQuestion: it fills question.choices in place, which
       would make the copies from the same frame look different */
    var fqKey = norm(fq.question) + "|" + fq.index + "|" + fq.type + "|" + fq.choices.length;
    if (appliedKeys[fqKey]) continue;
    appliedKeys[fqKey] = true;
    applyQuestion(fq, "socket");
  }
  paintLive();
  return found;
}

/* what the socket itself knows about the frame, before any choice hunting */
function surveyFrame(data) {
  var content = data.content;
  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch (e) {
      return null;
    }
  }
  if (!content || typeof content !== "object") return { question: "", type: "", index: null };
  var title = textOf(content) || (typeof content.gameBlockTitle === "string" ? htmlToText(content.gameBlockTitle) : "");
  return {
    question: title,
    type: content.type || content.gameBlockType || "",
    index: typeof content.gameBlockIndex === "number" ? content.gameBlockIndex : null,
    count: Array.isArray(content.choices) ? content.choices.length : 0,
    quizTitle: typeof content.quizTitle === "string" ? htmlToText(content.quizTitle).trim() : "",
    keys: Object.keys(content).slice(0, 24)
  };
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
  var type = normType(gb.gameBlockType || "");
  var choices = [];
  if (Array.isArray(question.choices)) {
    for (var i = 0; i < question.choices.length; i++) {
      var item = choiceFrom(question.choices[i], i);
      if (item) choices.push(item);
    }
  }
  var title = htmlToText(gb.gameBlockTitle || question.title || question.question || "");
  if (!title && !choices.length) return null;
  if (!choices.length && isChoiceType(type)) return null;
  var meta = {};
  if (gb.slider && typeof gb.slider === "object") {
    meta.slider = {
      start: Number(gb.slider.start),
      end: Number(gb.slider.end),
      step: Number(gb.slider.step) || 1,
      unit: gb.slider.unit != null ? String(gb.slider.unit) : ""
    };
  }
  if (gb.scale && typeof gb.scale === "object") {
    meta.range = {
      start: Number(gb.scale.start != null ? gb.scale.start : 1),
      end: Number(gb.scale.end != null ? gb.scale.end : 5),
      startLabel: gb.scale.startLabelText || "",
      endLabel: gb.scale.endLabelText || "",
      labelType: gb.scale.labelType || "",
      scaleType: gb.scale.type || ""
    };
  }
  var shapes = gb.choiceShapes || question.choiceShapes;
  if (Array.isArray(shapes)) meta.shapes = shapeList(shapes);
  if (question.imageMetadata) {
    var size = imageSizeOf(question);
    if (size.width > 0) meta.imageWidth = size.width;
    if (size.height > 0) meta.imageHeight = size.height;
  }
  if (typeof question.image === "string") meta.image = question.image;
  if (typeof gb.gameBlockDescription === "string" && gb.gameBlockDescription) {
    meta.description = htmlToText(gb.gameBlockDescription).trim();
  }
  if (type) meta.type = type;
  return {
    question: title,
    choices: choices,
    type: gb.gameBlockType || "",
    index: typeof gs.questionNumber === "number" ? gs.questionNumber
      : (typeof gs.gameBlockIndex === "number" ? gs.gameBlockIndex : null),
    count: Number(gb.currentQuestionAnswerCount) || 0,
    allowed: Number(gb.numberOfAnswersAllowed) || 1,
    meta: meta
  };
}

function syncStore() {
  var q = storeQuestion();
  if (!q) return false;
  if (!q.question && !q.choices.length) return false;
  var already = sameQuestion(q.question, q.index) && !!currentAnswer();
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

/* ---------- dom rescue ----------
   Hosts can hide the question and the choices from the player ("show
   questions & answers on players' devices" off). The page still draws colored
   tiles; a few builds still put the answer text in the DOM. When the socket
   only carries the title (or nothing at all), read what the page shows. */
function harvestChoicesFromDom(questionText) {
  var nodes = [];
  var selectors = [
    '[data-functional-selector^="answer-"]',
    '[data-functional-selector^="question-choice-text-"]'
  ];
  for (var s = 0; s < selectors.length; s++) {
    try {
      var found = document.querySelectorAll(selectors[s]);
      for (var i = 0; i < found.length; i++) {
        if (nodes.indexOf(found[i]) === -1) nodes.push(found[i]);
      }
    } catch (e) {}
  }
  if (!nodes.length) return [];
  var out = [];
  for (var n = 0; n < nodes.length; n++) {
    var el = nodes[n];
    var sel = "";
    try {
      sel = el.getAttribute("data-functional-selector") || "";
    } catch (e2) {}
    /* a wrapper (`answer-container`, `answer-list`) is not a tile */
    if (/container|wrapper|list|grid|board/i.test(sel)) continue;
    if (el.querySelector && el.querySelector('[data-functional-selector^="answer-"]')) continue;
    var index = selectorAnswerIndex(el);
    var text = answerTextOf(el);
    var plain = htmlToText(text).trim();
    if (!plain) {
      var spans = el.querySelectorAll ? el.querySelectorAll('[data-functional-selector^="question-choice-text-"]') : [];
      if (spans.length) plain = htmlToText(spans[0].textContent).trim();
    }
    if (!plain) continue;
    var already = false;
    for (var o = 0; o < out.length; o++) {
      if (norm(out[o].answer) === norm(plain)) { already = true; break; }
    }
    if (already) continue;
    out.push({ answer: plain, html: plain, correct: false, index: index, hasImage: false });
  }
  return out;
}

function domQuestionText() {
  var selectors = [
    '[data-functional-selector="question-title"]',
    '[data-functional-selector="question-block-title"]',
    '[data-functional-selector="restricted-game-block-question-title"]',
    '[data-functional-selector^="block-title"]',
    '[data-functional-selector^="question-type-heading"]',
    '[data-functional-selector*="question-title"]',
    '[data-functional-selector*="block-title"]'
  ];
  for (var s = 0; s < selectors.length; s++) {
    try {
      var el = document.querySelector(selectors[s]);
      if (el) {
        var text = htmlToText(el.textContent).trim();
        if (text) return text;
      }
    } catch (e) {}
  }
  /* last resort: the player renders the question as the page's main heading */
  var heads = [];
  try {
    heads = document.querySelectorAll('h1, h2, [role="heading"][aria-level="1"], [role="heading"][aria-level="2"]');
  } catch (e2) {}
  for (var h = 0; h < heads.length; h++) {
    var head = heads[h];
    if (!visible(head)) continue;
    if (head.closest && head.closest("[data-amethyst-host]")) continue;
    var t = htmlToText(head.textContent).trim();
    if (t && t.length >= 3 && t.length < 400) return t;
  }
  return "";
}

/* self-paced games put the deck id in the URL: /solo?quizId=<uuid> */
function quizUuidFromLocation() {
  try {
    var href = String(location.href || "");
    var param = href.match(/[?&](?:quizId|quiz_id)=([0-9a-f-]{20,})/i);
    if (param) return param[1];
    var path = href.match(/\/solo\/([0-9a-f-]{20,})/i);
    if (path) return path[1];
  } catch (e) {}
  return "";
}

/* the player stashes launch params in sessionStorage; a challenge/solo launch
   leaves the quiz id there even after the URL is rewritten */
var storageTried = false;

function sniffStorageQuizId() {
  if (storageTried) return state.deckUuid;
  storageTried = true;
  var stores = [];
  try {
    stores.push(window.sessionStorage, window.localStorage);
  } catch (e) {}
  for (var s = 0; s < stores.length; s++) {
    var store = stores[s];
    if (!store) continue;
    try {
      for (var i = 0; i < store.length; i++) {
        var key = store.key(i);
        var value = store.getItem(key) || "";
        if (!/quiz|kahoot|challenge|game/i.test(key)) continue;
        var m = value.match(UUID_RE);
        if (m) {
          state.deckUuid = m[0];
          return state.deckUuid;
        }
      }
    } catch (e2) {}
  }
  return state.deckUuid;
}

var deckTried = "";
var deckBusy = false;

function noteDetectedDeck(uuid, title, source) {
  var id = uuid || "";
  var name = title || "";
  if (!id && !name) return;
  var prev = state.detectedDeck || {};
  if (prev.uuid === id && prev.title === name && prev.source === source && prev.status === "found") return;
  state.detectedDeck = {
    uuid: id || prev.uuid || "",
    title: name || prev.title || "",
    source: source || prev.source || "",
    status: "found",
    at: Date.now()
  };
  if (id) state.deckUuid = id;
  if (name) state.quizTitle = name;
  paintLive();
}

function setDeckStatus(status) {
  state.deckStatus = status || "";
  paintLive();
}

function loadDeckForSolo(uuid) {
  /* on kahoot.it the player already reads /rest/kahoots/<uuid> same-origin */
  return fetchJson("/rest/kahoots/" + encodeURIComponent(uuid) + "?checkValid=true").then(function (raw) {
    state.quiz = parseQuiz(raw);
    if (!state.quiz.uuid) state.quiz.uuid = uuid;
    seedPoolFromQuiz(state.quiz);
    noteDetectedDeck(state.quiz.uuid, state.quiz.title, "solo");
    paintQuiz();
    return state.quiz;
  });
}

function ensureDeckForQuestion() {
  if (state.quiz || deckBusy) return;
  var uuid = quizUuidFromLocation() || state.deckUuid || sniffStorageQuizId();
  if (!uuid || uuid === deckTried) return;
  deckTried = uuid;
  deckBusy = true;
  setDeckStatus("loading");
  var done = function () {
    deckBusy = false;
    resolveCurrentFromTables();
    paintLive();
  };
  try {
    var job = null;
    try {
      job = loadDeckForSolo(uuid);
    } catch (e) {
      job = null;
    }
    if (job && typeof job.catch === "function") {
      job = job.catch(function () {
        return loadQuiz(uuid);
      });
    } else {
      job = loadQuiz(uuid);
    }
    if (job && typeof job.then === "function") job.then(done, done);
    else done();
  } catch (e2) {
    deckBusy = false;
  }
}

/* the deck loaded for this game, matched by question text */
function deckQuestionByTitle(question) {
  if (!state.quiz) return null;
  var target = norm(htmlToText(question));
  if (!target) return null;
  for (var i = 0; i < state.quiz.questions.length; i++) {
    if (norm(state.quiz.questions[i].question) === target) return state.quiz.questions[i];
  }
  return null;
}

/* A live game's question frame carries the title and the tiles but NOT which
   tile is right (the `correct` flag only rides the lobby preview and the reveal
   frame). Two things answer a live question then:
   - learned: a reveal frame from an earlier round of the same deck names the
     right index (`correctChoices: [n]`) and is banked by noteReveal()
   - the public deck search: Kahoot's /rest/kahoots?query= index matches
     question TEXT, so searching the question returns the deck that contains
     it. Every probed deck is harvested into a pool, so later questions of the
     same game usually resolve from cache with no extra request. */
var deckSearchTried = {};
var deckSearchBusy = false;
var deckSearchQueued = "";
var deckProbed = {};
var deckPool = {};
var deckKnown = {};

function deckBase() {
  return isPlayerHost() ? "/rest/kahoots" : QUIZ_API;
}

function blockHasAnswer(block) {
  if (!block) return false;
  if (block.answer) return true;
  if (block.kind) return true;
  if (Array.isArray(block.choices)) {
    for (var i = 0; i < block.choices.length; i++) {
      if (block.choices[i] && block.choices[i].correct) return true;
    }
  }
  return false;
}

function poolAdd(block) {
  if (!block || !block.normQ) return;
  var list = deckPool[block.normQ] || (deckPool[block.normQ] = []);
  for (var i = 0; i < list.length; i++) {
    if (list[i].uuid === block.uuid) return;
  }
  list.push(block);
}

/* split a raw /rest/kahoots/<uuid> file into searchable blocks, keeping the
   original choice order (the order the wire would send) and every typed
   answer (jumble order, slider target, accepted text, pin shapes) */
function harvestRawDeck(uuid, raw) {
  if (!raw || typeof raw !== "object") return null;
  var key = uuid || raw.uuid || "";
  if (key && deckKnown[key]) return deckKnown[key];
  var parsed = parseQuiz(raw);
  if (key && !parsed.uuid) parsed.uuid = key;
  var deckTitle = parsed.title;
  var blocks = [];
  for (var i = 0; i < parsed.questions.length; i++) {
    var q = parsed.questions[i];
    q.uuid = key;
    q.deckTitle = deckTitle;
    q.normQ = norm(q.question);
    blocks.push(q);
    poolAdd(q);
  }
  var deck = { uuid: key, title: deckTitle, parsed: parsed, blocks: blocks };
  if (key) deckKnown[key] = deck;
  return deck;
}

/* a deck parsed by the quiz tab (or by the solo loader) feeds the same pool */
function seedPoolFromQuiz(quiz) {
  if (!quiz || !Array.isArray(quiz.questions)) return;
  var uuid = quiz.uuid || ("quiz-" + norm(quiz.title || "deck"));
  for (var i = 0; i < quiz.questions.length; i++) {
    var q = quiz.questions[i] || {};
    var normQ = norm(q.question || "");
    if (!normQ) continue;
    if (!q.uuid) q.uuid = uuid;
    if (!q.deckTitle) q.deckTitle = quiz.title || "";
    if (!q.normQ) q.normQ = normQ;
    poolAdd(q);
  }
}

function poolBlockByQuestion(question) {
  var target = norm(htmlToText(question));
  var list = deckPool[target];
  if (!list || !list.length) return null;
  /* if the wire already delivered the tile texts, prefer the block whose
     choice list matches them; otherwise take the first candidate */
  var wire = [];
  for (var w = 0; w < state.lastChoices.length; w++) {
    if (state.lastChoices[w] && state.lastChoices[w].answer) wire.push(norm(state.lastChoices[w].answer));
  }
  if (wire.length) {
    for (var i = 0; i < list.length; i++) {
      var opts = list[i].choices || [];
      if (opts.length !== wire.length) continue;
      var same = true;
      for (var c = 0; c < opts.length; c++) {
        if (norm(opts[c].answer) !== wire[c]) { same = false; break; }
      }
      if (same) return list[i];
    }
    for (var j = 0; j < list.length; j++) {
      var jopts = list[j].choices || [];
      var overlap = 0;
      for (var x = 0; x < jopts.length; x++) {
        if (wire.indexOf(norm(jopts[x].answer)) !== -1) overlap++;
      }
      if (overlap >= Math.min(2, wire.length)) return list[j];
    }
  }
  for (var k = 0; k < list.length; k++) {
    if (blockHasAnswer(list[k])) return list[k];
  }
  return list[0];
}

function poolAnswer(question) {
  var block = poolBlockByQuestion(question);
  return block ? block.answer : "";
}

function probeDeck(uuid, target) {
  if (!uuid) return Promise.resolve(false);
  if (deckKnown[uuid]) {
    var known = deckKnown[uuid];
    if (target && poolHasExact(known, target)) return Promise.resolve(true);
    if (!target) return Promise.resolve(true);
    return Promise.resolve(false);
  }
  if (deckProbed[uuid]) return deckProbed[uuid];
  var url = deckBase() + "/" + encodeURIComponent(uuid);
  var job = fetchJson(url).then(function (raw) {
    var deck = harvestRawDeck(uuid, raw);
    return !!(target && deck && poolHasExact(deck, target));
  }).catch(function () {
    deckProbed[uuid] = null;
    return false;
  });
  deckProbed[uuid] = job;
  return job;
}

function poolHasExact(deck, target) {
  if (!deck || !deck.blocks) return false;
  for (var i = 0; i < deck.blocks.length; i++) {
    if (deck.blocks[i].normQ === target && blockHasAnswer(deck.blocks[i])) return true;
  }
  return false;
}

function probeDeckList(uuids, at, target) {
  if (at >= uuids.length) return Promise.resolve("");
  return probeDeck(uuids[at], target).then(function (hit) {
    if (hit) return uuids[at];
    return probeDeckList(uuids, at + 1, target);
  });
}

function deckNotFound(hit, matchedUuid) {
  deckSearchBusy = false;
  var queued = deckSearchQueued;
  deckSearchQueued = "";
  if (hit) {
    var block = poolBlockByQuestion(state.lastQuestion);
    var foundDeck = (matchedUuid && deckKnown[matchedUuid]) || (block && deckKnown[block.uuid]);
    if (foundDeck) {
      if (!state.quiz && foundDeck.parsed) {
        state.quiz = foundDeck.parsed;
        paintQuiz();
      }
      noteDetectedDeck(foundDeck.uuid, foundDeck.title, "search");
    }
    state.deckStatus = "found";
    dlog("deck found by search", foundDeck ? foundDeck.title : (block ? block.deckTitle : ""));
    resolveCurrentFromTables();
    paintLive();
    if (queued && queued !== state.lastQuestion) {
      try { searchDeckForQuestion(queued); } catch (e) {}
    }
    return;
  }
  if (queued && queued !== state.lastQuestion) {
    try { searchDeckForQuestion(queued); } catch (e) {}
    return;
  }
  setDeckStatus(state.detectedDeck ? "partial" : "none");
  if (state.quizTitle && !state.quiz) {
    try { searchDeckByTitle(); } catch (e) {}
  }
}

/* the podium frame names the deck (`quizTitle`); when the question-text index
   misses, search the title and accept the candidate that matches it or that
   contains the current question */
var deckTitleTried = "";

function searchDeckByTitle() {
  var title = state.quizTitle;
  if (!title || state.quiz || deckSearchBusy) return;
  var target = norm(title);
  if (!target || deckTitleTried === target) return;
  if (state.detectedDeck && state.detectedDeck.uuid) return;
  deckTitleTried = target;
  deckSearchBusy = true;
  setDeckStatus("searching");
  var finish = function (foundDeck) {
    deckSearchBusy = false;
    if (foundDeck) {
      if (!state.quiz && foundDeck.parsed) {
        state.quiz = foundDeck.parsed;
        paintQuiz();
      }
      noteDetectedDeck(foundDeck.uuid, foundDeck.title, "title");
      state.deckStatus = "found";
      resolveCurrentFromTables();
    } else {
      setDeckStatus(state.detectedDeck ? "partial" : "none");
    }
    paintLive();
  };
  try {
    fetchJson(deckBase() + "?query=" + encodeURIComponent(title) + "&limit=10").then(function (res) {
      var entities = res && Array.isArray(res.entities) ? res.entities : (Array.isArray(res) ? res : []);
      var uuids = [];
      for (var i = 0; i < entities.length && uuids.length < 10; i++) {
        var card = entities[i] && entities[i].card ? entities[i].card : entities[i];
        if (card && card.uuid && uuids.indexOf(card.uuid) === -1) uuids.push(card.uuid);
      }
      var step = function (at) {
        if (at >= uuids.length) return Promise.resolve(null);
        var uuid = uuids[at];
        if (deckKnown[uuid]) {
          var known = deckKnown[uuid];
          if (norm(known.title) === target) return Promise.resolve(known);
          return step(at + 1);
        }
        return fetchJson(deckBase() + "/" + encodeURIComponent(uuid)).then(function (raw) {
          var deck = harvestRawDeck(uuid, raw);
          if (!deck) return step(at + 1);
          var sameTitle = norm(deck.title) === target;
          var hasQuestion = !!(state.lastQuestion && poolHasExact(deck, norm(state.lastQuestion)));
          if (sameTitle || hasQuestion) return deck;
          return step(at + 1);
        }).catch(function () {
          return step(at + 1);
        });
      };
      return step(0);
    }).then(function (deck) {
      finish(deck || null);
    }, function () {
      finish(null);
    });
  } catch (e) {
    finish(null);
  }
}

/* shorter query for question titles the search index does not match verbatim */
function searchKeywords(title) {
  var words = htmlToText(title).replace(/[?!.:;,()"'\u2019\u201C\u201D]/g, " ").split(/\s+/);
  var keep = [];
  var stop = /^(the|a|an|of|to|in|on|for|is|are|was|were|what|which|who|whom|whose|how|why|when|where|does|do|did|this|that|these|those|and|or|with|from|by|at|as|be|it|its|you|your|can|could|would|should|if|than|then|there|their|they|them)$/i;
  for (var i = 0; i < words.length && keep.length < 9; i++) {
    var w = words[i].trim();
    if (!w || w.length < 2) continue;
    if (stop.test(w) && keep.length) continue;
    keep.push(w);
  }
  return keep.join(" ");
}

function searchDeckForQuestion(question) {
  var title = htmlToText(question).trim();
  /* a placeholder from a frame that hid even the title is not searchable */
  if (!title || /^question \d*$/i.test(title) || title.length < 3) return;
  var target = norm(title);
  if (state.quiz && state.quiz.questions) {
    for (var qi = 0; qi < state.quiz.questions.length; qi++) {
      if (norm(state.quiz.questions[qi].question) === target && blockHasAnswer(state.quiz.questions[qi])) return;
    }
  }
  var pooledBlock = poolBlockByQuestion(title);
  if (pooledBlock && blockHasAnswer(pooledBlock)) return;
  if (deckSearchBusy) {
    deckSearchQueued = title;
    return;
  }
  var now = Date.now();
  if (deckSearchTried[target] && now - deckSearchTried[target] < 60000) return;
  deckSearchTried[target] = now;
  deckSearchBusy = true;
  setDeckStatus("searching");
  var queries = [title];
  var words = searchKeywords(title);
  if (words && norm(words) !== target) queries.push(words);
  if (state.quizTitle && norm(state.quizTitle) !== target && norm(state.quizTitle) !== norm(words)) {
    queries.push(state.quizTitle);
  }

  var runQuery = function (qi) {
    if (qi >= queries.length) return Promise.resolve("");
    try {
      var url = deckBase() + "?query=" + encodeURIComponent(queries[qi]) + "&limit=8";
      return fetchJson(url).then(function (res) {
        var entities = res && Array.isArray(res.entities) ? res.entities
          : (Array.isArray(res) ? res : []);
        var uuids = [];
        for (var i = 0; i < entities.length && uuids.length < 8; i++) {
          var card = entities[i] && entities[i].card ? entities[i].card : entities[i];
          if (card && card.uuid && uuids.indexOf(card.uuid) === -1) uuids.push(card.uuid);
        }
        if (!uuids.length) return runQuery(qi + 1);
        return probeDeckList(uuids, 0, target).then(function (hitUuid) {
          if (hitUuid) return hitUuid;
          return runQuery(qi + 1);
        });
      }).catch(function () {
        return runQuery(qi + 1);
      });
    } catch (e) {
      /* fetch missing or blocked: fail quiet, the next frame retries */
      return Promise.resolve("");
    }
  };

  var start = null;
  try {
    start = runQuery(0);
  } catch (e2) {
    start = Promise.resolve("");
  }
  Promise.resolve(start).then(function (hitUuid) {
    deckNotFound(!!hitUuid, hitUuid);
  }, function () {
    deckNotFound(false, "");
  });
}

/* every candidate deck for this question from the pool; the text-indexed one
   first, then index-aligned beds in already probed decks */
function poolBlockByIndex() {
  if (state.lastIndex == null) return null;
  var wire = [];
  for (var w = 0; w < state.lastChoices.length; w++) {
    if (state.lastChoices[w] && state.lastChoices[w].answer) wire.push(norm(state.lastChoices[w].answer));
  }
  if (wire.length < 2) return null;
  for (var uuid in deckKnown) {
    var deck = deckKnown[uuid];
    if (!deck || !deck.blocks) continue;
    var block = deck.blocks[state.lastIndex];
    if (!block || !blockHasAnswer(block) || (block.choices || []).length !== wire.length) continue;
    var hits = 0;
    for (var c = 0; c < block.choices.length; c++) {
      if (wire.indexOf(norm(block.choices[c].answer)) !== -1) hits++;
    }
    if (hits >= wire.length - 1) return block;
  }
  return null;
}

/* a self-paced game numbers its blocks; the deck file may include slides, so
   an index guess is only trusted when the deck's choices overlap the tiles */
function deckBlockByIndex() {
  if (!state.quiz || state.lastIndex == null) return null;
  var q = state.quiz.questions[state.lastIndex];
  if (!q && state.quiz.questions.length) q = state.quiz.questions[state.lastIndex - 1];
  if (!q || !blockHasAnswer(q)) return null;
  if (isChoiceType(q.type) && q.choices && q.choices.length && state.lastChoices.length) {
    var hits = 0;
    for (var i = 0; i < state.lastChoices.length; i++) {
      for (var c = 0; c < q.choices.length; c++) {
        if (norm(q.choices[c].answer) === norm(state.lastChoices[i].answer)) {
          hits++;
          break;
        }
      }
    }
    if (hits < Math.min(2, state.lastChoices.length)) return null;
  }
  return q;
}

function deckAnswerByIndex() {
  var q = deckBlockByIndex();
  return q && q.answer ? q.answer : "";
}

function fillChoicesFromBlock(block) {
  if (!block || !block.choices || !block.choices.length) return false;
  var filled = [];
  for (var f = 0; f < block.choices.length; f++) {
    var right = false;
    if (block.kind === "choice" || block.kind === "choices") {
      right = (block.correctIndexes || []).indexOf(f) !== -1;
    } else {
      right = block.choices[f].correct === true;
    }
    filled.push({
      answer: block.choices[f].answer,
      html: block.choices[f].answer,
      correct: right,
      index: f,
      hasImage: false
    });
  }
  if (block.kind === "order") {
    for (var o = 0; o < filled.length; o++) filled[o].correct = false;
  }
  var hasRight = filled.some(function (c) { return c.correct; });
  if (!hasRight && block.kind !== "order") return false;
  state.lastChoices = filled;
  if (block.kind === "order") {
    state.lastAnswer = { kind: "order", order: block.order.slice(), label: block.answer, values: block.order.map(function (i) { return block.choices[i].answer; }) };
  } else {
    state.lastAnswer = null;
  }
  state.answerSource = "quiz";
  dlog("blind deck fill", state.lastQuestion, block.answer);
  paintLive();
  highlightAnswer();
  return true;
}

/* turn a resolved deck/learned block into the live typed answer */
function typedFromBlock(block) {
  if (!block || typeof block !== "object") return null;
  var type = normType(state.lastType || block.type || "");
  if (isNonScoredType(type)) return null;
  if (isOrderType(type)) {
    if (!block.choices || block.choices.length < 2) return null;
    var order = [];
    if (Array.isArray(block.order) && block.order.length === block.choices.length) {
      order = block.order.slice();
    } else {
      for (var i = 0; i < block.choices.length; i++) order.push(i);
    }
    var values = [];
    for (var v = 0; v < order.length; v++) {
      var ch = block.choices[order[v]];
      values.push(ch ? ch.answer : "");
    }
    if (values.join("").length === 0) return null;
    return { kind: "order", order: order, values: values, label: values.join(" \u2192 ") };
  }
  if (isNumberType(type)) {
    var slider = block.slider || (block.choiceRange ? block : null);
    if (slider && slider.correct != null && isFinite(Number(slider.correct))) {
      var step = Number(slider.step) || 1;
      var unit = String(slider.unit || "");
      var value = Number(slider.correct);
      return { kind: "number", value: value, step: step, unit: unit, label: formatNumber(value, step) + (unit ? " " + unit : "") };
    }
    return null;
  }
  if (isTextType(type)) {
    var accepted = Array.isArray(block.accepted) ? block.accepted.slice() : [];
    if (!accepted.length && block.answer) accepted.push(block.answer);
    if (!accepted.length) return null;
    return { kind: "text", accepted: accepted, text: accepted[0], label: accepted[0] };
  }
  if (isPinType(type)) {
    var pin = block.pin || null;
    if (!pin && block.shapes && block.shapes.length) {
      pin = pinTargetFromShapes(block.shapes, block.imageWidth, block.imageHeight);
    }
    if (!pin || !isFinite(Number(pin.x)) || !isFinite(Number(pin.y))) return null;
    var p = { x: Number(pin.x), y: Number(pin.y) };
    return { kind: "pin", pin: p, label: p.x + "%, " + p.y + "%" };
  }
  if (isChoiceType(type)) {
    var right = [];
    if (Array.isArray(block.correctIndexes) && block.correctIndexes.length) {
      right = block.correctIndexes.slice();
    } else if (Array.isArray(block.choices)) {
      for (var c = 0; c < block.choices.length; c++) if (block.choices[c].correct) right.push(c);
    }
    if (!right.length) return null;
    var names = [];
    if (block.choices && block.choices.length) {
      for (var r = 0; r < right.length; r++) {
        var cc = block.choices[right[r]];
        if (cc && cc.answer) names.push(cc.answer);
      }
    }
    if (!names.length && block.answer) names = String(block.answer).split(" / ");
    if (!names.length) return null;
    return {
      kind: isMultiSelect(type) ? "choices" : "choice",
      indexes: right,
      values: names,
      label: names.join(" / ")
    };
  }
  return null;
}

function answerFromDeckBlock(block) {
  var type = normType(state.lastType || "");
  if (isChoiceType(type) && block && state.lastChoices.length) {
    /* match by answer text: deck choice order and the live wire order can
       differ when the host shuffles answers */
    var wantNames = [];
    if (Array.isArray(block.choices) && Array.isArray(block.correctIndexes) && block.correctIndexes.length) {
      for (var wn = 0; wn < block.correctIndexes.length; wn++) {
        var dch = block.choices[block.correctIndexes[wn]];
        if (dch && dch.answer) wantNames.push(dch.answer);
      }
    } else if (block.answer) {
      wantNames = String(block.answer).split(" / ");
    }
    if (wantNames.length) {
      var idxs = [], vals = [];
      for (var w = 0; w < wantNames.length; w++) {
        var found = -1;
        for (var l = 0; l < state.lastChoices.length; l++) {
          if (norm(state.lastChoices[l].answer) === norm(wantNames[w])) { found = l; break; }
        }
        if (found === -1) { idxs = []; break; }
        idxs.push(found);
        vals.push(state.lastChoices[found].answer);
      }
      if (idxs.length === wantNames.length) {
        return {
          kind: isMultiSelect(type) ? "choices" : "choice",
          indexes: idxs,
          values: vals,
          label: vals.join(" / ")
        };
      }
    }
  }
  if (isOrderType(type) && block && block.choices && block.choices.length) {
    /* deck choice order is the correct order; place each deck choice into
       the live (shuffled) tile list by text */
    var order = [];
    for (var i = 0; i < block.choices.length; i++) {
      var want = norm(block.choices[i].answer);
      var at = -1;
      for (var j = 0; j < state.lastChoices.length; j++) {
        if (norm(state.lastChoices[j].answer) === want) { at = j; break; }
      }
      if (at === -1) return null;
      order.push(at);
    }
    if (order.length !== state.lastChoices.length) return null;
    var values = [];
    for (var v = 0; v < order.length; v++) {
      var tile = state.lastChoices[order[v]];
      values.push(tile && tile.answer ? tile.answer : "");
    }
    return { kind: "order", order: order, values: values, label: values.join(" \u2192 ") };
  }
  return typedFromBlock(block);
}

function sameAnswer(a, b) {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  return a.label === b.label && JSON.stringify(a.order || a.indexes || a.pin || null) ===
    JSON.stringify(b.order || b.indexes || b.pin || null);
}

function markChoiceFlags(answer) {
  if (!answer || !state.lastChoices.length) return;
  var idxs = Array.isArray(answer.indexes) ? answer.indexes : [];
  var vals = Array.isArray(answer.values) ? answer.values : [];
  for (var i = 0; i < state.lastChoices.length; i++) {
    var c = state.lastChoices[i];
    var hit = false;
    if (vals.length) {
      hit = vals.indexOf(c.answer) !== -1;
    } else {
      var wire = typeof c.index === "number" ? c.index : i;
      hit = idxs.indexOf(wire) !== -1;
    }
    if (hit) c.correct = true;
  }
}

function applyResolvedAnswer(ans, source, silent) {
  if (!ans) return false;
  if (sameAnswer(state.lastAnswer, ans) && state.answerSource === source) return false;
  state.lastAnswer = ans;
  state.answerSource = source;
  if (ans.kind === "choice" || ans.kind === "choices") markChoiceFlags(ans);
  dlog("resolved from", source, ans.label);
  if (!silent) {
    paintLive();
    highlightAnswer();
  }
  return true;
}

/* fill the current question from the deck / learned table without waiting for
   another frame (the deck arrives asynchronously) */
function resolveCurrentFromTables(silent) {
  if (!state.lastQuestion) return false;
  var type = normType(state.lastType || "");
  if (isNonScoredType(type)) return false;
  var answered = state.lastAnswer && !sameAnswer(state.lastAnswer, null) ? true : false;
  if (isChoiceType(type) && state.lastChoices.some(function (c) { return c.correct; })) answered = true;
  if (answered) return false;

  if (isChoiceType(type) && !state.lastChoices.length) {
    /* title-only frame: the pool block (or the loaded deck) has the choices */
    var blind = poolBlockByQuestion(state.lastQuestion) || poolBlockByIndex();
    if (blind && fillChoicesFromBlock(blind)) return true;
    if (state.quiz) {
      var block = deckQuestionByTitle(state.lastQuestion) || deckBlockByIndex();
      if (block && block.choices && fillChoicesFromBlock(block)) return true;
    }
  }

  /* typed answers from the wire metadata (slider range / pin shapes) */
  if (type === "slider" || type === "pin_it") {
    var wireAns = typedFromBlock(state.lastMeta || {});
    if (wireAns) return applyResolvedAnswer(wireAns, "socket", silent);
  }

  var quizBlock = questionFromQuiz(state.lastQuestion);
  if (quizBlock) {
    var qa = answerFromDeckBlock(quizBlock);
    if (qa) return applyResolvedAnswer(qa, "quiz", silent);
  }

  var pooled = poolBlockByQuestion(state.lastQuestion);
  if (pooled) {
    var pa = answerFromDeckBlock(pooled);
    if (pa) return applyResolvedAnswer(pa, "quiz", silent);
  }

  var byIndex = poolBlockByIndex();
  if (byIndex) {
    var ba = answerFromDeckBlock(byIndex);
    if (ba) return applyResolvedAnswer(ba, "quiz-index", silent);
  }

  var idxBlock = deckBlockByIndex();
  if (idxBlock) {
    var da = answerFromDeckBlock(idxBlock);
    if (da) return applyResolvedAnswer(da, "quiz-index", silent);
  }

  var known = learnedEntry(state.lastQuestion);
  if (known) {
    var la = null;
    if (isOrderType(type)) {
      if (known.kind === "order" && Array.isArray(known.order) && known.order.length === state.lastChoices.length) {
        la = { kind: "order", order: known.order.slice(), values: known.values || [], label: known.label || "" };
      } else if (Array.isArray(known.values) && state.lastChoices.length) {
        var ord = [];
        var ok = true;
        for (var lv = 0; lv < known.values.length; lv++) {
          var at = -1;
          for (var lj = 0; lj < state.lastChoices.length; lj++) {
            if (norm(state.lastChoices[lj].answer) === norm(known.values[lv])) { at = lj; break; }
          }
          if (at === -1) { ok = false; break; }
          ord.push(at);
        }
        if (ok && ord.length === state.lastChoices.length) {
          la = { kind: "order", order: ord, values: known.values.slice(), label: known.values.join(" \u2192 ") };
        }
      }
    } else if (isNumberType(type)) {
      if (known.kind === "number" && isFinite(Number(known.value))) {
        la = { kind: "number", value: Number(known.value), step: known.step || 1, unit: known.unit || "", label: known.label || String(known.value) };
      }
    } else if (isTextType(type)) {
      if (known.kind === "text" && (known.answer || (known.accepted && known.accepted.length))) {
        var acc = Array.isArray(known.accepted) && known.accepted.length ? known.accepted.slice() : [known.answer];
        la = { kind: "text", accepted: acc, text: acc[0], label: acc[0] };
      }
    } else if (isPinType(type)) {
      if (known.kind === "pin" && known.pin && isFinite(Number(known.pin.x)) && isFinite(Number(known.pin.y))) {
        var kp = { x: Number(known.pin.x), y: Number(known.pin.y) };
        la = { kind: "pin", pin: kp, label: kp.x + "%, " + kp.y + "%" };
      }
    } else if (isChoiceType(type) && state.lastChoices.length) {
      var text = known.kind === "choice" || known.kind === "choices" || known.kind === "text"
        ? (known.answer || known.label || "") : "";
      if (text) {
        var parts = String(text).split(" / ");
        var marked = 0;
        for (var i = 0; i < state.lastChoices.length; i++) {
          if (parts.indexOf(state.lastChoices[i].answer) !== -1) {
            state.lastChoices[i].correct = true;
            marked++;
          }
        }
        if (marked) {
          var corr = currentCorrect();
          la = {
            kind: isMultiSelect(type) ? "choices" : "choice",
            indexes: answerValues(corr),
            values: corr.map(function (c) { return c.answer; }),
            label: corr.map(function (c) { return c.answer; }).join(" / ")
          };
        }
      }
    }
    if (la) return applyResolvedAnswer(la, "learned", silent);
  }

  /* no deck loaded yet: a self-paced game carries its quizId in the URL, and
     a live game can be resolved by searching the public deck for the title */
  if (!hiddenTitleSafe() && type !== "content") {
    ensureDeckForQuestion();
    searchDeckForQuestion(state.lastQuestion);
  }
  return false;
}

function hiddenTitleSafe() {
  return !!state.hiddenTitle;
}

/* ---------- apply ---------- */

function questionSignature(question, choices) {
  var answers = choices
    .filter(function (c) { return c.correct; })
    .map(function (c) { return norm(c.answer); })
    .sort()
    .join("~");
  var typed = state.lastAnswer && state.lastAnswer.label
    ? "|" + state.lastAnswer.kind + ":" + state.lastAnswer.label
    : "";
  return norm(question) + "|" + answers + typed;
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

function answerFromCorrect(type, correct) {
  if (!correct || !correct.length) return null;
  return {
    kind: isMultiSelect(type) ? "choices" : "choice",
    indexes: answerValues(correct),
    values: correct.map(function (c) { return c.answer; }),
    label: correct.map(function (c) { return c.answer; }).join(" / ")
  };
}

function applyQuestion(question, source) {
  if (!question) return false;
  if (!question.choices) question.choices = [];
  var rawType = question.type || "";
  var type = normType(rawType);
  if (!question.question && !question.choices.length && !type) return false;
  if (!question.question && !rawType) return false;
  var hiddenTitle = !question.question;
  if (hiddenTitle) question.question = "question " + (question.index != null ? question.index + 1 : "");
  /* a placeholder is not a title: if the page already shows the real one take
     it, otherwise leave the placeholder for domSnapshot to upgrade later */
  if (hiddenTitle) {
    var seenTitle = domQuestionText();
    if (seenTitle) {
      question.question = seenTitle;
      hiddenTitle = false;
    }
  }

  var fresh = !sameQuestion(question.question, question.index);
  var carried = false;

  /* A repeat frame for the same block (GET_READY -> START_QUESTION) repeats
     the choices without the flags an earlier frame or a derivation already
     found: the lobby frame carries `correct`, START_QUESTION does not, and a
     deck lookup may fill them in between. Keep the richer list and every
     known flag — losing them kills the highlight and the tap on the very next
     frame. */
  if (!fresh && state.lastChoices.length) {
    if (!question.choices.length) {
      question.choices = state.lastChoices.slice();
    } else {
      for (var qc = 0; qc < question.choices.length; qc++) {
        var inc = question.choices[qc];
        for (var pc = 0; pc < state.lastChoices.length; pc++) {
          var prev = state.lastChoices[pc];
          if (norm(prev.answer) === norm(inc.answer)) {
            if (prev.correct) {
              if (!inc.correct) carried = true;
              inc.correct = true;
            }
            /* a reduced frame renumbers its one or two choices from 0: the
               earlier full list knows the real answer-<n> index */
            if (prev.index != null) inc.index = prev.index;
            break;
          }
        }
      }
      if (question.choices.length < state.lastChoices.length) {
        for (var px = 0; px < state.lastChoices.length; px++) {
          var old = state.lastChoices[px];
          var exists = false;
          for (var nx = 0; nx < question.choices.length; nx++) {
            if (norm(question.choices[nx].answer) === norm(old.answer)) { exists = true; break; }
          }
          if (!exists) question.choices.push(old);
        }
      }
    }
  }

  /* surveys, polls, slides and opinion blocks have no right tile: never ring
     or tap them, even when the wire flags every choice correct */
  if (isNonScoredType(type)) {
    for (var z = 0; z < question.choices.length; z++) question.choices[z].correct = false;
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
    state.socketSent = "";
    state.socketSentAt = 0;
    state.socketAnswers = 0;
    state.socketAnswerAt = 0;
    state.lastAnswer = null;
    state.lastMeta = null;
    /* the id 1 / id 2 gate for this very frame was just recorded by noteAction;
       only drop a stale gate from an earlier block */
    if (Date.now() - (state.acceptingAt || 0) > 500) {
      state.accepting = null;
      state.acceptingAt = 0;
    }
    state.tappedVia = "";
  } else if (!state.lastChoices.length) {
    state.questionAt = Date.now();
  }

  var incomingMeta = question.meta || {};
  if (rawType) incomingMeta.type = type;
  var meta = fresh ? mergeMeta({}, incomingMeta) : mergeMeta(state.lastMeta || {}, incomingMeta);
  state.lastMeta = meta;
  state.lastQuestion = question.question;
  state.lastChoices = question.choices;
  state.lastType = rawType;
  state.hiddenTitle = hiddenTitle;
  if (question.index != null) state.lastIndex = question.index;
  if (question.questionIndex != null) state.questionIndex = question.questionIndex;

  var correct = question.choices.filter(function (c) { return c.correct; });
  var answer = null;
  var derived = "";

  if (!isNonScoredType(type) && isChoiceType(type) && correct.length) {
    answer = answerFromCorrect(type, correct);
    derived = source === "store" ? "store" : "socket";
  }

  if (!answer && (type === "slider" || type === "pin_it")) {
    var wireAns = typedFromBlock(meta);
    if (wireAns) {
      answer = wireAns;
      derived = source === "store" ? "store" : "socket";
    }
  }

  if (!answer && !question.choices.length && fresh && isChoiceType(type) && !isNonScoredType(type)) {
    /* host has "show questions on player" off: colors only, no data. The
       tiles still carry the text, so read them off the page. */
    var harvest = harvestChoicesFromDom(question.question);
    if (harvest.length) {
      question.choices = harvest;
      state.lastChoices = harvest;
      correct = harvest.filter(function (c) { return c.correct; });
      if (correct.length) {
        answer = answerFromCorrect(type, correct);
        derived = "dom";
      }
    }
  }

  if (!answer && !isNonScoredType(type)) {
    if (resolveCurrentFromTables(true)) {
      answer = state.lastAnswer;
      derived = state.answerSource || "quiz";
    }
  }

  if (!answer && !isNonScoredType(type) && isChoiceType(type)) {
    correct = question.choices.filter(function (c) { return c.correct; });
    if (correct.length) {
      answer = answerFromCorrect(type, correct);
      derived = state.answerSource || "quiz";
    }
  }

  if (answer && (answer.kind === "choice" || answer.kind === "choices") && isChoiceType(type)) {
    markChoiceFlags(answer);
    correct = question.choices.filter(function (c) { return c.correct; });
  }

  /* the answer came from a derivation the previous frame already reported:
     keep naming that route instead of relabelling it `socket` */
  if (carried && !derived) derived = state.answerSource;
  state.lastAnswer = answer || null;
  state.answerSource = derived || "";
  if (!answer && !derived) state.answerSource = source || "";

  state.questionSignature = questionSignature(question.question, question.choices);

  if (answer && !isNonScoredType(type)) {
    if (remember(state.questionSignature)) {
      state.history.push({
        question: question.question,
        answer: answer.label,
        type: typeLabel(type),
        at: Date.now()
      });
      if (state.history.length > 40) state.history.shift();
    }
    if ((answer.kind === "choice" || answer.kind === "choices") && correct.length === 1) {
      learnAnswer(question.question, correct[0].answer);
    } else if (answer.kind === "order") {
      learnTyped(question.question, {
        kind: "order",
        order: answer.order.slice(),
        values: answer.values.slice(),
        label: answer.label
      });
    }
  }

  /* no deck loaded yet: a self-paced game carries its quizId in the URL, and
     a live game can be resolved by searching the public deck for the title */
  if (!answer && !isNonScoredType(type) && !hiddenTitle) {
    ensureDeckForQuestion();
    searchDeckForQuestion(question.question);
  }

  dlog("question", state.lastQuestion, state.answerSource, answer ? answer.label : "(no answer)");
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
    '[data-functional-selector*="answer-card"]',
    '[data-functional-selector*="answer-option"]',
    '[data-functional-selector="answer-button"]',
    '[class*="answer"]',
    '[class*="choice"]',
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
      /answer|choice|tile/i.test(cls) ||
      (/^answer-|^question-choice/.test(sel || "") && !/^question-choice-text-/.test(sel || ""))) {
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
  if (!child) {
    /* image answers: the alt text (or aria-label) is the answer text */
    try {
      var img = el.querySelector("img[alt]");
      if (img && img.getAttribute("alt")) return img.getAttribute("alt");
    } catch (e1) {}
  }
  var node = child || el;
  var out = String(node.innerText || node.textContent || "");
  if (!norm(out)) {
    try {
      var aria = el.getAttribute ? el.getAttribute("aria-label") : "";
      if (aria) out = aria;
    } catch (e2) {}
  }
  return out;
}

/* every distinct clickable tile on screen, in DOM order */
function tileCandidates() {
  var list = candidates();
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var tile = clickable(list[i]);
    if (!tile || out.indexOf(tile) !== -1) continue;
    if (!visible(tile)) continue;
    out.push(tile);
  }
  return out;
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

function selectorAnswerIndex(el) {
  if (!el || !el.getAttribute) return null;
  var sel = el.getAttribute("data-functional-selector") || "";
  var m = /^answer-(\d+)$/i.exec(sel) || /^question-choice-text-(\d+)$/i.exec(sel) ||
    /-text-(\d+)$/i.exec(sel);
  if (m) return Number(m[1]);
  /* any `...-N` suffix on an answer selector */
  m = /(?:answer|choice)[a-z-]*-(\d+)$/i.exec(sel);
  if (m) return Number(m[1]);
  return null;
}

function findChoiceByIndex(index) {
  if (index == null) return null;
  var tries = [
    '[data-functional-selector="answer-' + index + '"]',
    '[data-functional-selector="question-choice-text-' + index + '"]',
    '[data-functional-selector$="-text-' + index + '"]'
  ];
  for (var t = 0; t < tries.length; t++) {
    var el = null;
    try {
      el = document.querySelector(tries[t]);
    } catch (e) {}
    if (el && visible(el)) return clickable(el);
  }
  /* the selector name itself carries the tile's index on newer builds */
  var all = candidates();
  for (var i = 0; i < all.length; i++) {
    if (!visible(all[i])) continue;
    if (selectorAnswerIndex(all[i]) === index) return clickable(all[i]);
  }
  /* last resort: the tiles are drawn in wire order — if the count matches and
     the selector numbering is absent, use position */
  if (state.lastChoices.length > 1) {
    var tiles = tileCandidates();
    if (tiles.length === state.lastChoices.length && tiles[index]) return tiles[index];
  }
  return null;
}

function findChoiceElement(answerText, index) {
  /* a frame that carries only the right choice numbers it 0; the index is only
     meaningful when the full list is on the wire */
  var byIndex = state.lastChoices.length > 1 ? findChoiceByIndex(index) : null;
  if (byIndex) {
    /* the payload order and the tile order can drift (shuffled answers, a
       deck resolved by text). Trust the index only when the tile it names
       actually says the answer; a tile that only draws a shape glyph carries
       no text to compare, so the index is all there is. */
    var target0 = norm(answerText);
    if (!target0) return byIndex;
    var raw0 = answerTextOf(byIndex);
    var letters = norm(raw0).replace(/[^0-9a-z\u00C0-\u024F]/g, "");
    if (!letters) return byIndex;
    var variants0 = textVariants(raw0);
    for (var v0 = 0; v0 < variants0.length; v0++) {
      if (variants0[v0] && (variants0[v0] === target0 || variants0[v0].indexOf(target0) !== -1 ||
        (variants0[v0].length >= 3 && target0.indexOf(variants0[v0]) !== -1))) {
        return byIndex;
      }
    }
  }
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
      if (!text || text.length > 200) continue;
      if (text === target) {
        exact = el;
        break;
      }
      if (!partial && text.length >= 2 &&
        (text.indexOf(target) !== -1 || target.indexOf(text) !== -1) &&
        (target.length > 2 || text.length <= 4)) {
        partial = el;
      }
    }
    if (exact) break;
  }
  if (!exact && !partial && list.length && state.lastChoices.length > 1) {
    /* the tile text was not readable (icon answer, hidden label): if the
       visible tiles line up with the wire list, the index names the tile */
    var tiles = tileCandidates();
    var numbered = 0;
    for (var n = 0; n < tiles.length; n++) if (selectorAnswerIndex(tiles[n]) != null) numbered++;
    if (!numbered && tiles.length === state.lastChoices.length && index != null) {
      var picked = tiles[index];
      if (picked) return picked;
    }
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
    "text-shadow:0 1px 5px #000,0 0 2px #000;z-index:9;pointer-events:none;}" +
    "[data-amethyst-order]{position:relative !important;outline:4px solid #5eead4 !important;" +
    "outline-offset:3px !important;box-shadow:0 0 0 6px rgba(94,234,212,.28) !important;}" +
    "[data-amethyst-order]::after{content:attr(data-amethyst-order);position:absolute;top:4px;right:6px;" +
    "min-width:22px;height:22px;border-radius:11px;background:#0f766e;color:#fff;" +
    "font:800 14px/22px -apple-system,system-ui,sans-serif;text-align:center;z-index:9;pointer-events:none;}" +
    ".amethyst-kahoot-pin{position:fixed !important;width:26px !important;height:26px !important;" +
    "margin:-13px 0 0 -13px !important;border-radius:50% !important;border:4px solid #5eead4 !important;" +
    "box-shadow:0 0 0 6px rgba(94,234,212,.3),0 2px 10px rgba(0,0,0,.6) !important;z-index:2147483000 !important;" +
    "pointer-events:none !important;box-sizing:border-box !important;}" +
    ".amethyst-kahoot-pin::after{content:\"\";position:absolute;left:50%;top:50%;width:6px;height:6px;" +
    "margin:-3px 0 0 -3px;border-radius:50%;background:#5eead4;}";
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

function markOrder(el, position) {
  if (!el) return;
  ensureLiveCss();
  try {
    el.setAttribute("data-amethyst-order", String(position));
    if (state.markedEls.indexOf(el) === -1) state.markedEls.push(el);
  } catch (e) {}
}

function clearMarks() {
  var list = state.markedEls.slice();
  state.markedEls = [];
  for (var i = 0; i < list.length; i++) {
    try {
      list[i].removeAttribute("data-amethyst-correct");
      list[i].removeAttribute("data-amethyst-order");
    } catch (e) {}
  }
  var overlays = (state.markedOverlays || []).slice();
  state.markedOverlays = [];
  for (var o = 0; o < overlays.length; o++) {
    try {
      if (overlays[o] && overlays[o].parentNode) overlays[o].parentNode.removeChild(overlays[o]);
    } catch (e2) {}
  }
  state.highlighted = "";
}

function highlightOrder(ans) {
  var any = false;
  for (var i = 0; i < ans.order.length; i++) {
    var idx = ans.order[i];
    var choice = state.lastChoices[idx];
    if (!choice) continue;
    var el = findChoiceElement(choice.answer, choice.index != null ? choice.index : idx);
    if (!el) el = findChoiceByIndex(idx);
    if (!el) continue;
    markOrder(el, i + 1);
    any = true;
  }
  if (any) state.highlighted = state.questionSignature;
  return any;
}

function highlightPin(ans) {
  var svg = null;
  try {
    svg = document.querySelector('[data-functional-selector="pin-input-svg"]');
  } catch (e) {}
  if (!svg || !svg.getBoundingClientRect) return false;
  var rect = svg.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return false;
  /* the svg keeps its aspect ratio inside the box (xMidYMid meet), so map
     the pin percentage through the letterboxed image rect */
  var boxLeft = rect.left, boxTop = rect.top, boxW = rect.width, boxH = rect.height;
  try {
    var vb = String(svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      var scale = Math.min(rect.width / vb[2], rect.height / vb[3]);
      var drawW = vb[2] * scale, drawH = vb[3] * scale;
      boxLeft = rect.left + (rect.width - drawW) / 2;
      boxTop = rect.top + (rect.height - drawH) / 2;
      boxW = drawW;
      boxH = drawH;
    }
  } catch (e2) {}
  ensureLiveCss();
  var dot = document.createElement("div");
  dot.className = "amethyst-kahoot-pin";
  dot.setAttribute("data-amethyst-pin", "1");
  dot.style.left = (boxLeft + boxW * ans.pin.x / 100) + "px";
  dot.style.top = (boxTop + boxH * ans.pin.y / 100) + "px";
  (document.body || document.documentElement).appendChild(dot);
  if (!state.markedOverlays) state.markedOverlays = [];
  state.markedOverlays.push(dot);
  state.highlighted = state.questionSignature;
  return true;
}

function highlightAnswer() {
  if (!state.settings.highlight) return false;
  if (state.lastAnswer) {
    if (state.lastAnswer.kind === "order") return highlightOrder(state.lastAnswer);
    if (state.lastAnswer.kind === "pin") return highlightPin(state.lastAnswer);
  }
  var correct = currentCorrect();
  if (!correct.length) return false;
  var any = false;
  for (var i = 0; i < correct.length; i++) {
    var el = findChoiceElement(correct[i].answer, correct[i].index);
    if (!el && correct[i].index != null) el = findChoiceByIndex(correct[i].index);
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
function reactPropsAt(el) {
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

/* the click handler may sit on the tile or on a wrapper a level above it */
function reactProps(el) {
  var node = el;
  for (var i = 0; i < 5 && node; i++) {
    var props = reactPropsAt(node);
    if (props && (typeof props.onClick === "function" || typeof props.onChange === "function")) {
      return props;
    }
    node = node.parentElement;
  }
  return reactPropsAt(el);
}

function fakeEvent(target) {
  return {
    isTrusted: true,
    target: target,
    currentTarget: target,
    nativeEvent: { isTrusted: true },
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
    try {
      input.click();
    } catch (e5) {}
  }
  /* a real click event reaches React's delegated listener on the root */
  try {
    var ev = null;
    if (typeof MouseEvent === "function") {
      ev = new MouseEvent("click", { bubbles: true, cancelable: true, view: window, button: 0 });
    }
    if (ev && el.dispatchEvent) {
      el.dispatchEvent(ev);
      return "event";
    }
  } catch (e6) {}
  try {
    el.click();
    return "click";
  } catch (e7) {}
  return "";
}

/* ---------- socket answer ----------
   The player's own answer is not a DOM click: it is a CometD publish on
   `/service/controller`, server id 45 (`gameBlockAnswer`), carrying
   `{type, choice, questionIndex}` where `choice` is the index in the frame's
   `choices[]` array (or an array of indexes for multi-select). Posting it on
   the page's socket answers even when React drops a synthetic click. */
function socketReady() {
  var ws = state.ws;
  if (!ws || !state.gameId || !state.clientId) return false;
  if (typeof ws.send !== "function") return false;
  try {
    if (ws.readyState !== undefined && ws.readyState !== 1) return false;
  } catch (e) {}
  return true;
}

function sendAnswerPacket(packet) {
  var body = JSON.stringify(packet);
  /* the socket is the normal transport; CometD long-polling takes the same
     Bayeux message array as a POST to the cometd endpoint */
  try {
    if (state.ws && typeof state.ws.send === "function" &&
      (state.ws.readyState === undefined || state.ws.readyState === 1)) {
      state.ws.send(body);
      return "socket";
    }
  } catch (e) {}
  var path = "/cometd";
  try {
    if (state.socketUrl) path = new URL(state.socketUrl, location.href).pathname || path;
  } catch (e1) {}
  try {
    if (typeof XMLHttpRequest === "function") {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", path, true);
      xhr.withCredentials = true;
      try { xhr.setRequestHeader("content-type", "application/json;charset=UTF-8"); } catch (e2) {}
      xhr.send(body);
      return "xhr";
    }
  } catch (e3) {}
  try {
    if (typeof fetch === "function") {
      fetch(path, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json;charset=UTF-8" },
        body: body
      }).catch(function () {});
      return "fetch";
    }
  } catch (e4) {}
  return "";
}

function sendSocketContent(content) {
  if (!state.gameId || !state.clientId || !content) return false;
  state.msgId++;
  var host = "kahoot.it";
  try {
    host = location.host || host;
  } catch (e) {}
  var packet = [{
    id: String(state.msgId),
    channel: "/service/controller",
    data: {
      gameid: state.gameId,
      type: "message",
      host: host,
      id: 45,
      content: JSON.stringify(content)
    },
    clientId: state.clientId,
    ext: {}
  }];
  var via = sendAnswerPacket(packet);
  if (!via) {
    state.msgId--;
    dlog("socket answer failed: no open transport");
    return false;
  }
  state.socketAnswers++;
  state.socketAnswerAt = Date.now();
  dlog("socket answer", via, JSON.stringify(content));
  return true;
}

function sendSocketAnswer(choice, type) {
  var qIndex = state.questionIndex != null ? state.questionIndex : state.lastIndex;
  if (qIndex == null) {
    dlog("socket answer skipped: no questionIndex yet");
    return false;
  }
  return sendSocketContent({
    type: type || state.lastType || "quiz",
    choice: choice,
    questionIndex: qIndex
  });
}

/* the payload the player submits for this block type, keyed on the typed
   answer rather than on a choice index */
function buildSocketContent(ans, type) {
  if (!ans) return null;
  var qIndex = state.questionIndex != null ? state.questionIndex : state.lastIndex;
  if (qIndex == null) return null;
  var t = normType(type || state.lastType || "");
  if (ans.kind === "choice") {
    if (!ans.indexes || ans.indexes.length === 0) return null;
    return { type: type || state.lastType || "quiz", choice: ans.indexes[0], questionIndex: qIndex };
  }
  if (ans.kind === "choices") {
    if (!ans.indexes || !ans.indexes.length) return null;
    return { type: type || state.lastType || "multiple_select_quiz", choice: ans.indexes.slice(), questionIndex: qIndex };
  }
  if (ans.kind === "order") {
    if (!ans.order || ans.order.length < 2) return null;
    return { type: "jumble", choice: ans.order.slice(), questionIndex: qIndex };
  }
  if (ans.kind === "number") {
    var value = Number(ans.value);
    if (!isFinite(value)) return null;
    return { type: "slider", choice: value, questionIndex: qIndex };
  }
  if (ans.kind === "text") {
    var text = String(ans.text != null ? ans.text : ((ans.accepted && ans.accepted[0]) || ""));
    if (!text) return null;
    return { type: t || "open_ended", text: text, questionIndex: qIndex };
  }
  if (ans.kind === "pin") {
    if (!ans.pin || !isFinite(Number(ans.pin.x)) || !isFinite(Number(ans.pin.y))) return null;
    var pin = { x: Number(ans.pin.x), y: Number(ans.pin.y) };
    if (t === "drop_pin") return { type: "drop_pin", pin: pin, questionIndex: qIndex };
    return { type: "pin_it", pin: pin, choice: [pin.x, pin.y], questionIndex: qIndex };
  }
  return null;
}

function currentAnswer() {
  if (state.lastAnswer) return state.lastAnswer;
  var correct = currentCorrect();
  if (!correct.length) return null;
  return answerFromCorrect(state.lastType || "", correct);
}

function answerValues(correct) {
  var out = [];
  for (var i = 0; i < correct.length; i++) {
    var idx = typeof correct[i].index === "number"
      ? correct[i].index
      : state.lastChoices.indexOf(correct[i]);
    out.push(idx);
  }
  return out;
}

function clickSelector(names) {
  if (!names || !names.length) return false;
  for (var i = 0; i < names.length; i++) {
    var el = null;
    try {
      el = document.querySelector('[data-functional-selector="' + names[i] + '"]');
    } catch (e) {}
    if (!el) continue;
    if (!enabled(el)) return false;
    var props = reactProps(el);
    if (props && typeof props.onClick === "function") {
      try {
        props.onClick(fakeEvent(el));
        return true;
      } catch (e2) {}
    }
    try {
      el.click();
      return true;
    } catch (e3) {}
    return false;
  }
  return false;
}

function submitMulti() {
  return clickSelector(["multi-select-submit-button", "multi-select-submit"]);
}

/* React tracks the input value on the DOM node; going through the prototype
   setter makes the dispatched input event look like a real keystroke */
function setNativeValue(el, value) {
  if (!el) return false;
  try {
    var proto = null;
    if (typeof HTMLTextAreaElement !== "undefined" && el instanceof HTMLTextAreaElement) {
      proto = HTMLTextAreaElement.prototype;
    } else if (typeof HTMLInputElement !== "undefined" && el instanceof HTMLInputElement) {
      proto = HTMLInputElement.prototype;
    }
    var desc = proto ? Object.getOwnPropertyDescriptor(proto, "value") : null;
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
  } catch (e) {
    try {
      el.value = value;
    } catch (e2) {
      return false;
    }
  }
  try {
    if (typeof Event === "function") {
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  } catch (e3) {}
  return true;
}

function fillTextAnswer(ans) {
  var input = null;
  try {
    input = document.querySelector('[data-functional-selector="text-answer-input"]');
    if (!input) input = document.querySelector("textarea");
  } catch (e) {}
  if (!input || !enabled(input)) return "";
  var text = String(ans.text != null ? ans.text : ((ans.accepted && ans.accepted[0]) || ""));
  if (!text) return "";
  if (!setNativeValue(input, text)) return "";
  try {
    var props = reactProps(input);
    if (props && typeof props.onChange === "function") {
      var ev = fakeEvent(input);
      ev.target = { value: text };
      props.onChange(ev);
    }
  } catch (e2) {}
  var submit = function (tries) {
    if (clickSelector(["text-answer-submit"])) return;
    if (tries > 0) setTimeout(function () { submit(tries - 1); }, 140);
  };
  setTimeout(function () { submit(2); }, 120);
  return "dom-text";
}

function fillSliderAnswer(ans) {
  var marker = null;
  try {
    marker = document.querySelector('[data-is-correct="true"]');
  } catch (e) {}
  if (!marker) return "";
  var attempt = function (tries) {
    var m = null;
    try {
      m = document.querySelector('[data-is-correct="true"]');
    } catch (e) {}
    if (!m) return;
    if (m.getAttribute("data-is-selected") === "true") {
      clickSelector(["slider-submit"]);
      return;
    }
    var node = m, props = null;
    for (var i = 0; i < 5 && node; i++) {
      var p = reactPropsAt(node);
      if (p && typeof p.onMouseUp === "function") {
        props = p;
        break;
      }
      node = node.parentElement;
    }
    if (props) {
      try {
        if (typeof props.onMouseDown === "function") props.onMouseDown(fakeEvent(node));
        props.onMouseUp(fakeEvent(node));
      } catch (e2) {}
    }
    if (tries > 0) {
      setTimeout(function () {
        var now = null;
        try {
          now = document.querySelector('[data-is-correct="true"]');
        } catch (e3) {}
        if (now && now.getAttribute("data-is-selected") === "true") {
          clickSelector(["slider-submit"]);
        } else {
          attempt(tries - 1);
        }
      }, 470);
    } else {
      setTimeout(function () {
        var now = null;
        try {
          now = document.querySelector('[data-is-correct="true"]');
        } catch (e4) {}
        if (now && now.getAttribute("data-is-selected") === "true") clickSelector(["slider-submit"]);
      }, 140);
    }
  };
  attempt(2);
  return "dom-slider";
}

function fillPinAnswer(ans) {
  var svg = null;
  try {
    svg = document.querySelector('[data-functional-selector="pin-input-svg"]');
  } catch (e) {}
  if (!svg || !svg.getAttribute || !svg.setAttribute) return "";
  var vb = String(svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  var w = vb.length === 4 && vb[2] > 0 ? vb[2] : 0;
  var h = vb.length === 4 && vb[3] > 0 ? vb[3] : 0;
  if (!w || !h) {
    var meta = state.lastMeta || {};
    w = meta.imageWidth || 100;
    h = meta.imageHeight || 100;
  }
  var x = (ans.pin.x / 100) * w - w / 2;
  var y = (ans.pin.y / 100) * h - h / 2;
  try {
    svg.setAttribute("viewBox", x + " " + y + " " + w + " " + h);
  } catch (e2) {
    return "";
  }
  var submit = function (tries) {
    if (clickSelector(["pin-board-answer-submit", "pin-answer-submit"])) return;
    if (tries > 0) setTimeout(function () { submit(tries - 1); }, 160);
  };
  setTimeout(function () { submit(3); }, 180);
  return "dom-pin";
}

function jumbleCards() {
  var out = [];
  var limit = Math.max(state.lastChoices.length + 4, 8);
  for (var i = 0; i < limit; i++) {
    var el = null;
    try {
      el = document.querySelector('[data-functional-selector="draggable-jumble-card-' + i + '"]');
    } catch (e) {}
    if (!el) break;
    out.push(el);
  }
  return out;
}

function jumbleCardText(el) {
  var text = "";
  try {
    text = answerTextOf(el) || el.textContent || "";
  } catch (e) {}
  return norm(text);
}

/* the board reorders cards with ArrowUp/ArrowDown on the focused card; bubble
   each card to its target slot one swap at a time, then submit */
function fillJumbleAnswer(ans) {
  var desired = [];
  for (var d = 0; d < ans.order.length; d++) {
    var tile = state.lastChoices[ans.order[d]];
    if (!tile) return "";
    desired.push(norm(tile.answer));
  }
  var steps = 0;
  var finish = function () {
    setTimeout(function () { clickSelector(["jumble-submit-button"]); }, 140);
  };
  var step = function () {
    if (steps > 80) return;
    var cards = jumbleCards();
    if (cards.length !== desired.length) return;
    var pos = -1;
    for (var i = 0; i < desired.length; i++) {
      if (jumbleCardText(cards[i]) !== desired[i]) {
        pos = i;
        break;
      }
    }
    if (pos === -1) {
      finish();
      return;
    }
    var at = -1;
    for (var j = pos + 1; j < cards.length; j++) {
      if (jumbleCardText(cards[j]) === desired[pos]) {
        at = j;
        break;
      }
    }
    if (at === -1) return;
    var card = cards[at];
    var props = reactPropsAt(card);
    if (!props || typeof props.onKeyDown !== "function") {
      var inner = card.querySelector ? card.querySelector('[data-functional-selector^="draggable-jumble-card-"]') : null;
      props = inner ? reactPropsAt(inner) : null;
    }
    if (!props || typeof props.onKeyDown !== "function") return;
    var ev = fakeEvent(card);
    ev.key = "ArrowUp";
    ev.code = "ArrowUp";
    ev.keyCode = 38;
    ev.which = 38;
    try {
      props.onKeyDown(ev);
    } catch (e) {}
    steps++;
    setTimeout(step, 45);
  };
  step();
  return "dom-jumble";
}

function tapCorrect() {
  var ans = currentAnswer();
  if (!ans) return "";
  var type = state.lastType || "";
  if (isNonScoredType(type)) return "";
  var label = ans.label || "";

  /* 1 � the socket publish: the real answer path of the player */
  var viaSocket = false;
  if (state.settings.autoSocket !== false) {
    var content = buildSocketContent(ans, type);
    if (content) viaSocket = sendSocketContent(content);
  }

  /* 2 � only when the socket publish did not happen: drive the board through
     React's own handlers. When the socket packet was sent, a DOM click would
     make the app publish a second answer for the same block. */
  var tapped = 0;
  var how = "";
  if (!viaSocket) {
    if (ans.kind === "choice" || ans.kind === "choices") {
      var multi = ans.kind === "choices";
      var idxs = ans.indexes || [];
      var vals = ans.values || [];
      var tiles = [];
      for (var i = 0; i < idxs.length; i++) {
        var el = findChoiceElement(vals[i], idxs[i]);
        if (!el) el = findChoiceByIndex(idxs[i]);
        if (el) tiles.push(el);
      }
      var allReady = tiles.length === idxs.length && idxs.length > 0;
      if (allReady) {
        for (var r = 0; r < tiles.length; r++) {
          if (!enabled(tiles[r])) {
            allReady = false;
            break;
          }
        }
      }
      if (allReady) {
        for (var t = 0; t < tiles.length; t++) {
          var h = activateTile(tiles[t]);
          if (h) {
            tapped++;
            how = h;
          }
        }
        if (tapped === tiles.length && (multi || idxs.length > 1)) {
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
      }
      if (tapped !== idxs.length) tapped = 0;
    } else if (ans.kind === "text") {
      how = fillTextAnswer(ans);
      tapped = how ? 1 : 0;
    } else if (ans.kind === "number") {
      how = fillSliderAnswer(ans);
      tapped = how ? 1 : 0;
    } else if (ans.kind === "pin") {
      how = fillPinAnswer(ans);
      tapped = how ? 1 : 0;
    } else if (ans.kind === "order") {
      how = fillJumbleAnswer(ans);
      tapped = how ? 1 : 0;
    }
  }

  if (!viaSocket && !tapped) return "";
  state.answered = label;
  state.answeredAt = Date.now();
  state.tappedVia = viaSocket ? "socket" : how;
  dlog("answered", state.answered, state.tappedVia);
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

/* ---------- dom snapshot ----------
   Self-paced games run the deck on the client: after the lobby there are no
   question frames, only the rendered board. A host with \"show questions\"
   off is the same problem from the other side. Poll the board: if a title and
   visible tiles are there and the socket has not already resolved this
   question, take the screen as the frame and let the loaded deck answer it. */
function domSnapshot() {
  if (!state.settings.highlight && !state.settings.auto) return false;
  var title = domQuestionText();
  if (!title) return false;
  var tiles = harvestChoicesFromDom(title);
  if (!tiles.length) return false;

  var same = state.lastQuestion && norm(state.lastQuestion) === norm(title);
  if (!same && state.lastQuestion && !state.hiddenTitle &&
    !/^question \d*$/i.test(state.lastQuestion)) {
    /* the socket already named this block's question; a stale or transitional
       DOM heading does not get to overwrite it */
    return false;
  }
  if (same && currentAnswer()) return false;
  if (same && state.lastChoices.length >= tiles.length) return false;

  if (same) {
    return applyQuestion({
      question: state.lastQuestion,
      choices: tiles,
      type: state.lastType || "quiz",
      index: state.lastIndex
    }, "dom");
  }
  return applyQuestion({
    question: title,
    choices: tiles,
    type: state.lastType || "quiz",
    index: state.lastIndex
  }, "dom");
}

function autoTick() {
  /* a loaded deck or a learned answer can resolve the question asynchronously */
  var resolved = !!currentAnswer();
  if (!resolved) {
    ensureDeckForQuestion();
    domSnapshot();
    resolveCurrentFromTables();
    if (state.lastQuestion && !state.hiddenTitle) searchDeckForQuestion(state.lastQuestion);
  }
  /* a frame that hid even the title: the page still draws it — take the title
     from the DOM and let the resolution tables run again */
  if (!resolved && state.hiddenTitle) {
    var shown = domQuestionText();
    if (shown && !/^question \d*$/i.test(shown)) {
      state.hiddenTitle = false;
      state.lastQuestion = shown;
      if (!state.lastChoices.length) state.lastChoices = harvestChoicesFromDom(shown);
      searchDeckForQuestion(shown);
      resolveCurrentFromTables();
      paintLive();
    }
  }
  syncStore();
  highlightAnswer();
  if (state.settings.autoDeck && state.lastQuestion && !state.lastChoices.length) {
    ensureDeckForQuestion();
  }
  if (!state.settings.auto) return;
  if (isNonScoredType(state.lastType)) return;
  var ans = currentAnswer();
  if (!ans) return;
  if (!state.questionAt) return;
  /* the countdown is not running yet (GET_READY preview), the lobby frame
     before it, or the block is over (TIME_UP / REVEAL): answers sent now are
     dropped on the floor */
  if (state.accepting === false) return;
  if (state.accepting == null && state.lastActionId === 9 && state.gameId) return;
  if (state.revealAt && Date.now() - state.revealAt < 800) return;

  if (state.answered) {
    /* A tap can land before the client accepts answers and get dropped. The
       single-choice tile is idempotent (the handler no-ops once finished), so
       re-tap while the store still says zero answers. Multi-select toggles,
       so it stays single-shot. */
    if (isMultiSelect(state.lastType)) return;
    if (ans.kind === "order" || ans.kind === "pin") return;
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
        state.ws = socket;
      }
      socket.addEventListener("message", function (event) {
        try {
          decodeFrame(event.data, feedFrame);
        } catch (e) {
          dlog("frame error", String(e));
        }
      });
      /* Late injection (bookmarklet, userscript manager): the handshake is long
         gone, but the page's next connect/publish still names its clientId. */
      try {
        var nativeSend = socket.send;
        socket.send = function (data) {
          sniffOutgoing(data);
          return nativeSend.call(socket, data);
        };
      } catch (eSend) {}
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

/* the page's own CometD sends carry the clientId the handshake handed it when
   the injector arrived too late to see the handshake reply */
function sniffOutgoing(data) {
  var text = typeof data === "string" ? data : "";
  if (!text) return;
  try {
    var packets = JSON.parse(text);
    var list = Array.isArray(packets) ? packets : [packets];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (!p || typeof p !== "object") continue;
      if (p.clientId && !state.clientId) state.clientId = String(p.clientId);
      if (p.data && typeof p.data === "object" && p.data.gameid && !state.gameId) {
        state.gameId = String(p.data.gameid);
      }
    }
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

/* ---------- question types ----------
   Kahoot block types are a fixed vocabulary; normalise the aliases that show
   up across REST decks, redux state and socket frames into one spelling. */
function normType(type) {
  var t = String(type == null ? "" : type).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (t === "truefalse" || t === "true_false") return "true_false";
  if (t === "multiple_select") return "multiple_select_quiz";
  if (t === "wordcloud") return "word_cloud";
  if (t === "content_block" || t === "contentblock" || t === "slide" || t === "info") return "content";
  if (t === "openended" || t === "open_end") return "open_ended";
  if (t === "pin" || t === "pin_it_question") return "pin_it";
  if (t === "droppin") return "drop_pin";
  return t;
}

/* opinion / non-scored blocks: no right tile, never highlighted or auto-tapped.
   open_ended is scored on Kahoot when the deck carries accepted answers, so it
   is handled as a typed answer instead of an opinion block. */
function isNonScoredType(type) {
  return /^(survey|poll|word_cloud|brainstorming|scale|nps|feedback|multiple_select_poll|content|drop_pin)$/.test(
    normType(type)
  );
}

function isChoiceType(type) {
  var t = normType(type);
  return t === "" || t === "quiz" || t === "true_false" || t === "multiple_select_quiz" ||
    t === "multiple_select_poll" || t === "survey" || t === "poll";
}

function isMultiSelect(type) {
  var t = normType(type);
  return t === "multiple_select_quiz" || t === "multiple_select_poll";
}

function isOrderType(type) {
  return normType(type) === "jumble";
}

function isNumberType(type) {
  return normType(type) === "slider";
}

function isTextType(type) {
  return /^(open_ended|word_cloud|brainstorming|feedback)$/.test(normType(type));
}

function isPinType(type) {
  var t = normType(type);
  return t === "pin_it" || t === "drop_pin";
}

function typeLabel(type) {
  var t = normType(type);
  var names = {
    quiz: "quiz",
    true_false: "true / false",
    multiple_select_quiz: "multi select",
    multiple_select_poll: "multi poll",
    jumble: "jumble",
    slider: "slider",
    open_ended: "type answer",
    word_cloud: "word cloud",
    brainstorming: "brainstorm",
    survey: "survey",
    poll: "poll",
    scale: "scale",
    nps: "nps",
    feedback: "feedback",
    content: "slide",
    pin_it: "pin it",
    drop_pin: "drop pin"
  };
  return names[t] || t || "quiz";
}

/* ---------- pin-it shapes ----------
   Shapes live in image pixels; the player scales them by the cropped image
   size (imageMetadata.crop.target when present, else width/height). */
function shapeList(raw) {
  if (!Array.isArray(raw)) return [];
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var s = raw[i];
    if (!s || typeof s !== "object") continue;
    var type = String(s.type || "").toLowerCase();
    if (type === "polygon" && Array.isArray(s.points)) {
      var pts = [];
      for (var p = 0; p < s.points.length; p++) {
        var pt = s.points[p];
        if (!pt) continue;
        var px = Number(pt.x), py = Number(pt.y);
        if (isFinite(px) && isFinite(py)) pts.push({ x: px, y: py });
      }
      if (pts.length >= 3) out.push({ type: "polygon", points: pts });
    } else if (type === "rect") {
      var rx = Number(s.x), ry = Number(s.y), rw = Number(s.width), rh = Number(s.height);
      if (isFinite(rx) && isFinite(ry) && isFinite(rw) && isFinite(rh) && rw > 0 && rh > 0) {
        out.push({ type: "rect", x: rx, y: ry, width: rw, height: rh });
      }
    } else if (type === "ellipse") {
      var ex = Number(s.x), ey = Number(s.y);
      var erx = Number(s.radiusX != null ? s.radiusX : s.rx);
      var ery = Number(s.radiusY != null ? s.radiusY : s.ry);
      if (isFinite(ex) && isFinite(ey) && isFinite(erx) && isFinite(ery) && erx > 0 && ery > 0) {
        out.push({ type: "ellipse", x: ex, y: ey, radiusX: erx, radiusY: ery });
      }
    }
  }
  return out;
}

function imageSizeOf(q) {
  var meta = q && q.imageMetadata;
  if (!meta) return { width: 0, height: 0 };
  if (meta.crop && meta.crop.target) {
    return {
      width: Number(meta.crop.target.x) || Number(meta.width) || 0,
      height: Number(meta.crop.target.y) || Number(meta.height) || 0
    };
  }
  return { width: Number(meta.width) || 0, height: Number(meta.height) || 0 };
}

function shapeCenter(shape) {
  if (!shape) return null;
  if (shape.type === "rect") return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
  if (shape.type === "ellipse") return { x: shape.x, y: shape.y };
  if (shape.type === "polygon" && shape.points.length) {
    var pts = shape.points;
    var area = 0, cx = 0, cy = 0;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var f = pts[j].x * pts[i].y - pts[i].x * pts[j].y;
      area += f;
      cx += (pts[j].x + pts[i].x) * f;
      cy += (pts[j].y + pts[i].y) * f;
    }
    if (Math.abs(area) > 1e-6) {
      return { x: cx / (3 * area), y: cy / (3 * area) };
    }
    var sx = 0, sy = 0;
    for (var k = 0; k < pts.length; k++) { sx += pts[k].x; sy += pts[k].y; }
    return { x: sx / pts.length, y: sy / pts.length };
  }
  return null;
}

function pinTargetFromShapes(shapes, width, height) {
  if (!shapes || !shapes.length) return null;
  var c = shapeCenter(shapes[0]);
  if (!c) return null;
  var w = width > 0 ? width : 100;
  var h = height > 0 ? height : 100;
  var round2 = function (v) { return Math.round(v * 100) / 100; };
  return {
    x: round2(Math.max(0, Math.min(100, (c.x / w) * 100))),
    y: round2(Math.max(0, Math.min(100, (c.y / h) * 100)))
  };
}

function formatNumber(value, step) {
  var n = Number(value);
  if (!isFinite(n)) return String(value == null ? "" : value);
  var decimals = 0;
  if (typeof step === "number" && isFinite(step) && step > 0 && step < 1) {
    decimals = Math.min(4, Math.max(1, String(step).split(".")[1].length));
  }
  return String(Number(n.toFixed(decimals)));
}

/* one deck question (REST shape or already-normalised) -> canonical block */
function parseQuizQuestion(q, raw, index) {
  if (!q || typeof q !== "object") return null;
  var type = normType(q.type || q.gameBlockType || q.questionType || "quiz");
  var question = htmlToText(q.question != null ? q.question : (q.title || "")).trim();
  if (!question) return null;

  var rawChoices = Array.isArray(q.choices) ? q.choices : [];
  var choices = [];
  for (var c = 0; c < rawChoices.length; c++) {
    var ch = rawChoices[c] || {};
    var answer = ch.answer != null ? ch.answer : ch.text;
    if (answer == null || !String(answer).trim()) continue;
    choices.push({ answer: htmlToText(String(answer)).trim(), correct: ch.correct === true });
  }

  var block = {
    index: index + 1,
    question: question,
    type: type,
    rawType: String(q.type || q.gameBlockType || "quiz"),
    choices: choices,
    answer: "",
    kind: "",
    correctIndexes: [],
    accepted: [],
    order: [],
    slider: null,
    range: null,
    scale: null,
    shapes: [],
    imageWidth: 0,
    imageHeight: 0,
    image: typeof q.image === "string" ? q.image : "",
    description: htmlToText(q.description || "").trim()
  };

  if (isOrderType(type)) {
    if (choices.length >= 2) {
      var order = [];
      for (var j = 0; j < choices.length; j++) order.push(j);
      block.kind = "order";
      block.order = order;
      block.correctIndexes = order.slice();
      block.answer = order.map(function (i) { return choices[i].answer; }).join(" \u2192 ");
    }
  } else if (isNumberType(type)) {
    var cr = q.choiceRange || q.slider || {};
    var start = cr.start != null ? Number(cr.start) : Number(q.minRange);
    var end = cr.end != null ? Number(cr.end) : Number(q.maxRange);
    var step = cr.step != null ? Number(cr.step) : Number(q.step);
    var correct = cr.correct != null ? Number(cr.correct) : Number(q.correct);
    if (!isFinite(step) || step <= 0) step = 1;
    if (isFinite(start) && isFinite(end) && isFinite(correct)) {
      block.slider = {
        start: start,
        end: end,
        step: step,
        correct: correct,
        tolerance: cr.tolerance != null ? Number(cr.tolerance) : (q.tolerance != null ? Number(q.tolerance) : 0),
        unit: String(cr.unit != null ? cr.unit : (q.unit != null ? q.unit : ""))
      };
      block.kind = "number";
      block.answer = formatNumber(correct, step) + (block.slider.unit ? " " + block.slider.unit : "");
    }
  } else if (isTextType(type)) {
    var accepted = [];
    for (var a = 0; a < choices.length; a++) {
      if (choices[a].correct) accepted.push(choices[a].answer);
    }
    if (!accepted.length) {
      for (var b = 0; b < choices.length; b++) accepted.push(choices[b].answer);
    }
    if (accepted.length) {
      block.kind = "text";
      block.accepted = accepted;
      block.answer = accepted[0];
    }
  } else if (isPinType(type)) {
    block.shapes = shapeList(q.choiceShapes || q.shapes);
    var size = imageSizeOf(q);
    block.imageWidth = size.width;
    block.imageHeight = size.height;
    var target = pinTargetFromShapes(block.shapes, size.width, size.height);
    if (target) {
      block.kind = "pin";
      block.pin = target;
      block.answer = target.x + "%, " + target.y + "%";
    }
  } else if (isChoiceType(type)) {
    var right = [];
    for (var r = 0; r < choices.length; r++) {
      if (choices[r].correct) right.push(r);
    }
    /* a single-answer quiz with every choice flagged is a poll in disguise */
    if (!isNonScoredType(type) && right.length && right.length < choices.length) {
      block.correctIndexes = right;
      block.kind = isMultiSelect(type) ? "choices" : "choice";
      block.answer = right.map(function (i) { return choices[i].answer; }).join(" / ");
    }
  } else if (type === "scale" || type === "nps") {
    var sr = q.scaleRange || q.scale || {};
    block.range = {
      start: sr.start != null ? Number(sr.start) : 1,
      end: sr.end != null ? Number(sr.end) : 5,
      startLabel: q.startLabelText || sr.startLabelText || "",
      endLabel: q.endLabelText || sr.endLabelText || "",
      labelType: sr.labelType || "",
      scaleType: sr.type || q.scaleType || ""
    };
  }
  return block;
}

function parseQuiz(raw) {
  if (!raw || typeof raw !== "object") throw new Error("empty quiz");
  var questions = Array.isArray(raw.questions) ? raw.questions : [];
  var parsed = [];
  for (var i = 0; i < questions.length; i++) {
    var block = parseQuizQuestion(questions[i] || {}, raw, i);
    if (!block) continue;
    parsed.push(block);
  }
  var answerCount = 0;
  for (var j = 0; j < parsed.length; j++) if (parsed[j].answer) answerCount++;
  return {
    uuid: raw.uuid || "",
    title: htmlToText(raw.title || "").trim(),
    quizType: raw.quizType || "",
    count: parsed.length,
    total: questions.length,
    answerCount: answerCount,
    questions: parsed
  };
}

function loadQuiz(uuid) {
  state.quizBusy = true;
  state.quizError = "";
  state.quizMirror = "";
  paintQuiz();
  return apiGet("/" + encodeURIComponent(uuid))
    .then(function (raw) {
      state.quiz = parseQuiz(raw);
      if (!state.quiz.uuid) state.quiz.uuid = uuid;
      seedPoolFromQuiz(state.quiz);
      noteDetectedDeck(state.quiz.uuid, state.quiz.title, "manual");
      state.quizBusy = false;
      paintQuiz();
      resolveCurrentFromTables();
      paintLive();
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

function questionFromQuiz(questionText) {
  if (!state.quiz || !Array.isArray(state.quiz.questions)) return null;
  var target = norm(htmlToText(questionText));
  if (!target) return null;
  for (var i = 0; i < state.quiz.questions.length; i++) {
    var q = state.quiz.questions[i];
    if (norm(q.question) === target) return q;
  }
  for (var j = 0; j < state.quiz.questions.length; j++) {
    var other = state.quiz.questions[j];
    if (target && norm(other.question).indexOf(target) !== -1) return other;
  }
  return null;
}

/* When the quiz tab knows the deck, the live tab can answer even if the socket
   frame arrives without the correct flag. */
function answerFromQuiz(questionText) {
  var q = questionFromQuiz(questionText);
  return q && q.answer ? q.answer : "";
}

function uuidFromInput(value) {
  var text = String(value == null ? "" : value).trim();
  if (!text) return "";
  var direct = text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (direct) return direct[0];
  var id = text.match(/[?&](?:quizId|kahootId|id)=([0-9a-f-]{16,})/i);
  if (id) return id[1];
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

})();

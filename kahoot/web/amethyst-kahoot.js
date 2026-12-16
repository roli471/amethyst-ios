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

var VERSION = "0.5.0";
var BUILD_TAG = "amethyst-kahoot.0.5.0";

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
  questionIndex: null,
  lastIndex: null,
  deckPool: [],
  answered: "",
  answeredAt: 0,
  answeredTries: 0,
  tappedVia: "",
  highlighted: "",
  markedEls: [],
  questionSignature: "",
  questionKey: "",
  questionAt: 0,
  answerSource: "",
  storeFound: false,
  deckUuid: "",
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
    out.push({
      question: question,
      choices: marked,
      type: node.type || node.gameBlockType || "",
      index: typeof node.gameBlockIndex === "number" ? node.gameBlockIndex : null,
      questionIndex: typeof node.questionIndex === "number" ? node.questionIndex : null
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

/* The reveal frame names the right choice by its wire index
   (`correctChoices: [1]`). Bank it so a restart of the same deck answers
   straight from the socket without a deck lookup. */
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
  /* jumble's correctChoices is an ordering of tiles, not "these are right";
     poll/survey has no right answer */
  if (/jumble|poll|survey|open_ended|word_cloud/i.test(String(content.type || state.lastType || ""))) return;
  var idx = correctIndexes(content);
  if (!idx || !idx.length || !state.lastChoices.length || !state.lastQuestion) return;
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
}

function ingestFrame(text) {
  sniffQuizId(typeof text === "string" ? text : "");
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
  if (rich) state.lastFrame = rich;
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
    index: typeof gs.questionNumber === "number" ? gs.questionNumber
      : (typeof gs.gameBlockIndex === "number" ? gs.gameBlockIndex : null),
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

function loadDeckForSolo(uuid) {
  /* on kahoot.it the player already reads /rest/kahoots/<uuid> same-origin */
  return fetchJson("/rest/kahoots/" + encodeURIComponent(uuid) + "?checkValid=true").then(function (raw) {
    state.quiz = parseQuiz(raw);
    if (!state.quiz.uuid) state.quiz.uuid = uuid;
    seedPoolFromQuiz(state.quiz);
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

function poolAdd(block) {
  if (!block || !block.normQ || !block.answer) return;
  var list = deckPool[block.normQ] || (deckPool[block.normQ] = []);
  for (var i = 0; i < list.length; i++) {
    if (list[i].uuid === block.uuid) return;
  }
  list.push(block);
}

/* split a raw /rest/kahoots/<uuid> file into searchable blocks, keeping the
   original choice order (the order the wire would send) */
function harvestRawDeck(uuid, raw) {
  if (!raw || typeof raw !== "object") return null;
  var key = uuid || raw.uuid || "";
  if (key && deckKnown[key]) return deckKnown[key];
  var questions = Array.isArray(raw.questions) ? raw.questions : [];
  var blocks = [];
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i] || {};
    var question = htmlToText(q.question != null ? q.question : (q.title || "")).trim();
    var normQ = norm(question);
    if (!normQ) continue;
    var rawChoices = Array.isArray(q.choices) ? q.choices : [];
    var choices = [];
    for (var c = 0; c < rawChoices.length; c++) {
      var ch = rawChoices[c] || {};
      var ans = htmlToText(ch.answer != null ? ch.answer : (ch.text != null ? ch.text : "")).trim();
      if (!ans) continue;
      choices.push({ answer: ans, correct: ch.correct === true });
    }
    var right = [];
    for (var j = 0; j < choices.length; j++) if (choices[j].correct) right.push(choices[j].answer);
    var block = {
      uuid: key,
      deckTitle: htmlToText(raw.title || "").trim(),
      question: question,
      normQ: normQ,
      choices: choices,
      answer: right.join(" / "),
      type: String(q.type || "quiz")
    };
    blocks.push(block);
    poolAdd(block);
  }
  var parsed = { uuid: key, title: htmlToText(raw.title || "").trim(), count: blocks.length, questions: [] };
  for (var b = 0; b < blocks.length; b++) {
    parsed.questions.push({
      question: blocks[b].question,
      choices: blocks[b].choices,
      answer: blocks[b].answer,
      type: blocks[b].type
    });
  }
  var deck = { uuid: key, title: parsed.title, parsed: parsed, blocks: blocks };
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
    if (!normQ || !q.answer) continue;
    var choices = [];
    for (var c = 0; c < (q.choices || []).length; c++) {
      var ch = q.choices[c] || {};
      choices.push({ answer: ch.answer || "", correct: ch.correct === true });
    }
    poolAdd({
      uuid: uuid,
      deckTitle: quiz.title || "",
      question: q.question || "",
      normQ: normQ,
      choices: choices,
      answer: q.answer,
      type: String(q.type || "quiz")
    });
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
      var opts = list[i].choices;
      if (opts.length !== wire.length) continue;
      var same = true;
      for (var c = 0; c < opts.length; c++) {
        if (norm(opts[c].answer) !== wire[c]) { same = false; break; }
      }
      if (same) return list[i];
    }
    for (var j = 0; j < list.length; j++) {
      var overlap = 0;
      for (var x = 0; x < list[j].choices.length; x++) {
        if (wire.indexOf(norm(list[j].choices[x].answer)) !== -1) overlap++;
      }
      if (overlap >= Math.min(2, wire.length)) return list[j];
    }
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
    if (deck.blocks[i].normQ === target && deck.blocks[i].answer) return true;
  }
  return false;
}

function probeDeckList(uuids, at, target) {
  if (at >= uuids.length) return Promise.resolve(false);
  return probeDeck(uuids[at], target).then(function (hit) {
    if (hit) return true;
    return probeDeckList(uuids, at + 1, target);
  });
}

function deckNotFound(hit) {
  deckSearchBusy = false;
  var queued = deckSearchQueued;
  deckSearchQueued = "";
  if (hit) {
    var block = poolBlockByQuestion(state.lastQuestion);
    var foundDeck = block && deckKnown[block.uuid];
    if (foundDeck && foundDeck.parsed) {
      if (!state.quiz) {
        state.quiz = foundDeck.parsed;
        paintQuiz();
      }
      if (!state.deckUuid) state.deckUuid = foundDeck.uuid;
    }
    dlog("deck found by search", block ? block.deckTitle : "");
    resolveCurrentFromTables();
    paintLive();
  }
  if (queued && queued !== state.lastQuestion) {
    try { searchDeckForQuestion(queued); } catch (e) {}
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
      if (norm(state.quiz.questions[qi].question) === target && state.quiz.questions[qi].answer) return;
    }
  }
  if (poolBlockByQuestion(title)) return;
  if (deckSearchBusy) {
    deckSearchQueued = title;
    return;
  }
  var now = Date.now();
  if (deckSearchTried[target] && now - deckSearchTried[target] < 60000) return;
  deckSearchTried[target] = now;
  deckSearchBusy = true;
  var queries = [title];
  var words = searchKeywords(title);
  if (words && norm(words) !== target) queries.push(words);

  var runQuery = function (qi) {
    if (qi >= queries.length) return Promise.resolve(false);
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
        return probeDeckList(uuids, 0, target).then(function (hit) {
          if (hit) return true;
          return runQuery(qi + 1);
        });
      }).catch(function () {
        return runQuery(qi + 1);
      });
    } catch (e) {
      /* fetch missing or blocked: fail quiet, the next frame retries */
      return Promise.resolve(false);
    }
  };

  var start = null;
  try {
    start = runQuery(0);
  } catch (e2) {
    start = Promise.resolve(false);
  }
  Promise.resolve(start).then(function (hit) {
    deckNotFound(hit);
  }, function () {
    deckNotFound(false);
  });
}

/* every candidate deck for this question from the pool; the text-indexed one
   first, then index-aligned beds in already probed decks */
function poolBlockByIndex() {
  if (state.lastIndex == null || !state.lastChoices.length) return null;
  var wire = [];
  for (var w = 0; w < state.lastChoices.length; w++) {
    if (state.lastChoices[w] && state.lastChoices[w].answer) wire.push(norm(state.lastChoices[w].answer));
  }
  if (wire.length < 2) return null;
  for (var uuid in deckKnown) {
    var deck = deckKnown[uuid];
    if (!deck || !deck.blocks) continue;
    var block = deck.blocks[state.lastIndex];
    if (!block || !block.answer || block.choices.length !== wire.length) continue;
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
function deckAnswerByIndex() {
  if (!state.quiz || state.lastIndex == null || !state.lastChoices.length) return "";
  var q = state.quiz.questions[state.lastIndex];
  if (!q && state.quiz.questions.length) q = state.quiz.questions[state.lastIndex - 1];
  if (!q || !q.answer) return "";
  var hits = 0;
  for (var i = 0; i < state.lastChoices.length; i++) {
    for (var c = 0; c < q.choices.length; c++) {
      if (norm(q.choices[c].answer) === norm(state.lastChoices[i].answer)) {
        hits++;
        break;
      }
    }
  }
  return hits >= Math.min(2, state.lastChoices.length) ? q.answer : "";
}

function fillChoicesFromBlock(block) {
  if (!block || !block.choices || !block.choices.length) return false;
  var filled = [];
  for (var f = 0; f < block.choices.length; f++) {
    filled.push({
      answer: block.choices[f].answer,
      html: block.choices[f].answer,
      correct: block.choices[f].correct === true,
      index: f,
      hasImage: false
    });
  }
  if (!filled.some(function (c) { return c.correct; })) return false;
  state.lastChoices = filled;
  state.answerSource = "quiz";
  dlog("blind deck fill", state.lastQuestion, block.answer);
  paintLive();
  highlightAnswer();
  return true;
}

/* fill the current question from the deck / learned table without waiting for
   another frame (the deck arrives asynchronously) */
function resolveCurrentFromTables() {
  if (!state.lastQuestion) return false;
  if (isNonScoredType(state.lastType)) return false;
  if (!state.lastChoices.length) {
    /* title-only frame: the pool block (or the loaded deck) has the choices */
    var blind = poolBlockByQuestion(state.lastQuestion) || poolBlockByIndex();
    if (blind && fillChoicesFromBlock(blind)) return true;
    if (state.quiz) {
      var block = deckQuestionByTitle(state.lastQuestion) ||
        (state.lastIndex != null ? state.quiz.questions[state.lastIndex] : null) ||
        (state.lastIndex != null ? state.quiz.questions[state.lastIndex - 1] : null);
      if (block && block.choices && fillChoicesFromBlock(block)) return true;
    }
  }
  if (state.lastChoices.some(function (c) { return c.correct; })) return false;

  var answerText = poolAnswer(state.lastQuestion);
  var source = "quiz";
  if (!answerText) answerText = answerFromQuiz(state.lastQuestion);
  if (!answerText) {
    var byIndex = poolBlockByIndex();
    if (byIndex && byIndex.answer) answerText = byIndex.answer;
    if (answerText) source = "quiz-index";
  }
  if (!answerText) {
    answerText = deckAnswerByIndex();
    if (answerText) source = "quiz-index";
  }
  if (!answerText) {
    answerText = learnedAnswer(state.lastQuestion);
    source = "learned";
  }
  if (!answerText) return false;
  var parts = answerText.split(" / ");
  var marked = 0;
  for (var i = 0; i < state.lastChoices.length; i++) {
    if (parts.indexOf(state.lastChoices[i].answer) !== -1) {
      state.lastChoices[i].correct = true;
      marked++;
    }
  }
  if (!marked) return false;
  state.answerSource = source;
  dlog("resolved from", source, answerText);
  paintLive();
  highlightAnswer();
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
  if (!question) return false;
  if (!question.choices) question.choices = [];
  if (!question.question && !question.choices.length) return false;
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

  /* surveys and polls have no right tile: every choice is flagged correct on
     the wire; never ring or tap them */
  if (isNonScoredType(question.type)) {
    for (var z = 0; z < question.choices.length; z++) question.choices[z].correct = false;
  }

  var correct = question.choices.filter(function (c) { return c.correct; });
  var derived = "";

  if (!correct.length && !question.choices.length && fresh) {
    /* host has "show questions on player" off: colors only, no data. The
       tiles still carry the text, so read them off the page. */
    var harvest = harvestChoicesFromDom(question.question);
    if (harvest.length) {
      question.choices = harvest;
      correct = harvest.filter(function (c) { return c.correct; });
      if (correct.length) derived = "dom";
    }
  }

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

  /* the pooled public deck for this question text */
  if (!correct.length && question.choices.length) {
    var pooled = poolAnswer(question.question);
    if (pooled) {
      for (var pd = 0; pd < question.choices.length; pd++) {
        if (pooled.split(" / ").indexOf(question.choices[pd].answer) !== -1) {
          question.choices[pd].correct = true;
        }
      }
      correct = question.choices.filter(function (c) { return c.correct; });
      if (correct.length) derived = "quiz";
    }
  }

  /* no deck loaded yet: a self-paced game carries its quizId in the URL, and
     a live game can be resolved by searching the public deck for the title */
  if (!correct.length && !isNonScoredType(question.type) && !hiddenTitle) {
    ensureDeckForQuestion();
    searchDeckForQuestion(question.question);
  }
  /* the answer came from a derivation the previous frame already reported:
     keep naming that route instead of relabelling it `socket` */
  if (carried && !derived) derived = state.answerSource;

  if (fresh || state.questionSignature !== questionSignature(question.question, question.choices)) {
    state.questionSignature = questionSignature(question.question, question.choices);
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
  if (question.questionIndex != null) state.questionIndex = question.questionIndex;

  state.lastQuestion = question.question;
  state.lastChoices = question.choices;
  state.lastType = question.type || "";
  state.hiddenTitle = hiddenTitle;
  if (question.index != null) state.lastIndex = question.index;
  state.answerSource = derived || source || "";

  if (correct.length === 1) learnAnswer(question.question, correct[0].answer);

  if (correct.length) {
    var signature = questionSignature(question.question, question.choices);
    if (remember(signature)) {
      state.history.push({
        question: question.question,
        answer: correct.length === 1 ? correct[0].answer : correct.map(function (c) { return c.answer; }).join(" / "),
        at: Date.now()
      });
      if (state.history.length > 40) state.history.shift();
    }
  }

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

function sendSocketAnswer(choice, type) {
  if (!state.gameId || !state.clientId) return false;
  var qIndex = state.questionIndex != null ? state.questionIndex : state.lastIndex;
  if (qIndex == null) {
    dlog("socket answer skipped: no questionIndex yet");
    return false;
  }
  var content = {
    type: type || state.lastType || "quiz",
    choice: choice,
    questionIndex: qIndex
  };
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

function submitMulti() {
  var button = null;
  try {
    button = document.querySelector('[data-functional-selector="multi-select-submit-button"]');
    if (!button) button = document.querySelector('[data-functional-selector="multi-select-submit"]');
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

/* the socket answer by index only exists for these; jumble/pin/slider/open
   ended carry different payloads and are left to the player */
function isChoiceAnswerType(type) {
  var t = String(type || "").toLowerCase();
  if (!t) return true;
  return /^(quiz|true_false|truefalse|multiple_select_quiz)$/.test(t);
}

function tapCorrect() {
  var correct = currentCorrect();
  if (!correct.length) return "";
  var type = state.lastType || "";
  if (!isChoiceAnswerType(type)) return "";
  var multi = isMultiSelect(type);
  var values = answerValues(correct);
  var label = correct.map(function (c) { return c.answer; }).join(" / ") || ("#" + values.join(","));

  /* 1 — the socket publish: the real answer path of the player */
  var viaSocket = false;
  if (state.settings.autoSocket !== false) {
    viaSocket = multi
      ? sendSocketAnswer(values, type || "multiple_select_quiz")
      : sendSocketAnswer(values[0], type || "quiz");
  }

  /* 2 — only when the socket publish did not happen: drive the tiles through
     React's own handler. When the socket packet was sent, a DOM click would
     make the app publish a second answer for the same block. */
  var tapped = 0;
  var how = "";
  if (!viaSocket) {
    var tiles = [];
    for (var i = 0; i < correct.length; i++) {
      var el = findChoiceElement(correct[i].answer, correct[i].index);
      if (!el && correct[i].index != null) el = findChoiceByIndex(correct[i].index);
      if (el) tiles.push(el);
    }
    var allReady = tiles.length === correct.length;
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
      if (tapped === tiles.length && (multi || correct.length > 1)) {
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
  }

  if (!viaSocket && tapped !== correct.length) return "";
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
  if (same && state.lastChoices.some(function (c) { return c.correct; })) return false;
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
  var resolved = state.lastChoices.some(function (c) { return c.correct; });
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
  var correct = currentCorrect();
  if (!correct.length) return;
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

/* polls, surveys and open-ended blocks have no single right tile — tapping
   all of them (a confidence poll flags every choice correct) is wrong */
function isNonScoredType(type) {
  return /^(survey|word_cloud|open_ended|brainstorming|scale|nps|feedback|multiple_select_poll|content)$/.test(
    String(type || "").toLowerCase()
  );
}

function parseQuiz(raw) {
  if (!raw || typeof raw !== "object") throw new Error("empty quiz");
  var questions = Array.isArray(raw.questions) ? raw.questions : [];
  var parsed = [];
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i] || {};
    var type = String(q.type || q.questionType || "quiz");
    if (isNonScoredType(type)) continue;
    var choices = Array.isArray(q.choices) ? q.choices : [];
    var list = [];
    for (var c = 0; c < choices.length; c++) {
      var choice = choices[c] || {};
      var answer = choice.answer != null ? choice.answer : choice.text;
      if (answer == null || !String(answer).trim()) continue;
      list.push({ answer: htmlToText(String(answer)).trim(), correct: choice.correct === true });
    }
    if (!list.length) continue;
    var correct = list.filter(function (x) { return x.correct; });
    /* a deck question with every choice correct is a poll in disguise */
    if (!correct.length || correct.length === list.length) continue;
    parsed.push({
      index: parsed.length + 1,
      question: htmlToText(String(q.question != null ? q.question : "")).trim(),
      type: type,
      time: Number(q.time || 0),
      choices: list,
      answer: correct.map(function (x) { return x.answer; }).join(" / ")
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
      seedPoolFromQuiz(state.quiz);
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
  var target = norm(htmlToText(questionText));
  if (!target) return "";
  for (var i = 0; i < state.quiz.questions.length; i++) {
    var q = state.quiz.questions[i];
    if (!q.answer) continue;
    if (norm(q.question) === target) return q.answer;
  }
  for (var j = 0; j < state.quiz.questions.length; j++) {
    var other = state.quiz.questions[j];
    if (!other.answer) continue;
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
  ui.frameInfo = el("div", "k-muted", "");
  qCard.appendChild(ui.frameInfo);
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
  var correct = currentCorrect();
  ui.answer.textContent = correct.length
    ? correct.map(function (c) { return c.answer; }).join(" / ")
    : "—";
  ui.answerBtn.disabled = !correct.length || !!state.answered;
  ui.answerBtn.textContent = state.answered
    ? "answered · " + state.answered
    : (correct.length > 1 ? "Tap " + correct.length + " answers" : "Tap the answer");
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
    return {
      question: state.lastQuestion,
      answer: currentCorrect().map(function (c) { return c.answer; }).join(" / "),
      choices: state.lastChoices
    };
  },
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

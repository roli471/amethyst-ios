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

var VERSION = "0.4.0";
var BUILD_TAG = "amethyst-kahoot.0.4.0";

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
  frames: 0,
  lastAction: "",
  lastActionId: 0,
  lastPacketAt: 0,
  lastQuestion: "",
  lastChoices: [],
  lastType: "",
  lastIndex: null,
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
     still has the correct flags and is enough to light and tap the tile. */
  if (question || choices.length) {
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
      if (frame.data && typeof frame.data === "object") {
        noteAction(frame.data.id);
        if (!rich) rich = surveyFrame(frame.data);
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
  for (var q = 0; q < found.length; q++) {
    applyQuestion(found[q], "socket");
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
    var index = null;
    var m = sel.match(/answer-(\d+)$/);
    if (m) index = Number(m[1]);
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
    '[data-functional-selector="restricted-game-block-question-title"]',
    '[data-functional-selector^="block-title"]',
    '[data-functional-selector^="question-type-heading"]'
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

/* A live game whose host hides the answers still ships the question title.
   The public deck search is open, so search it by the question text and load
   the first deck that contains that exact question. One search per title. */
var deckSearchTried = {};
var deckSearchBusy = false;

function deckBase() {
  return isPlayerHost() ? "/rest/kahoots" : QUIZ_API;
}

function probeDeckList(uuids, at, target) {
  if (at >= uuids.length) return null;
  var url = deckBase() + "/" + encodeURIComponent(uuids[at]);
  return fetchJson(url).then(function (raw) {
    var deck = parseQuiz(raw);
    for (var i = 0; i < deck.questions.length; i++) {
      if (norm(deck.questions[i].question) === target) {
        if (!deck.uuid) deck.uuid = uuids[at];
        return deck;
      }
    }
    return probeDeckList(uuids, at + 1, target);
  }).catch(function () {
    return probeDeckList(uuids, at + 1, target);
  });
}

function searchDeckForQuestion(question) {
  if (state.quiz || deckSearchBusy) return;
  var title = htmlToText(question).trim();
  /* a placeholder from a frame that hid even the title is not searchable */
  if (!title || /^question \d*$/i.test(title) || title.length < 3) return;
  var target = norm(title);
  if (deckSearchTried[target]) return;
  deckSearchTried[target] = true;
  deckSearchBusy = true;
  var url = deckBase() + "?query=" + encodeURIComponent(htmlToText(question)) + "&limit=6";
  var done = function (deck) {
    deckSearchBusy = false;
    if (!deck) return;
    state.quiz = deck;
    state.deckUuid = deck.uuid || state.deckUuid;
    deckTried = deck.uuid || deckTried;
    dlog("deck found by search", deck.title, deck.count);
    resolveCurrentFromTables();
    paintLive();
  };
  try {
    fetchJson(url).then(function (res) {
      var entities = res && Array.isArray(res.entities) ? res.entities
        : Array.isArray(res) ? res : [];
      var uuids = [];
      for (var i = 0; i < entities.length && uuids.length < 6; i++) {
        var card = entities[i] && entities[i].card ? entities[i].card : entities[i];
        if (card && card.uuid) uuids.push(card.uuid);
      }
      if (!uuids.length) return done(null);
      return probeDeckList(uuids, 0, target).then(done, function () { done(null); });
    }, function () { done(null); });
  } catch (e) {
    deckSearchBusy = false;
  }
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

/* fill the current question from the deck / learned table without waiting for
   another frame (the deck arrives asynchronously) */
function resolveCurrentFromTables() {
  if (!state.lastQuestion) return false;
  if (state.lastChoices.some(function (c) { return c.correct; })) return false;
  if (isNonScoredType(state.lastType)) return false;

  /* Host hides the answers: the frame has the title and the block index, but
     no choices at all. The deck still has both, so take the choice list from
     the deck (order matches the tiles while shuffle is off) and mark it. */
  if (!state.lastChoices.length && state.quiz) {
    var block = deckQuestionByTitle(state.lastQuestion) ||
      (state.lastIndex != null ? state.quiz.questions[state.lastIndex] : null) ||
      (state.lastIndex != null ? state.quiz.questions[state.lastIndex - 1] : null);
    if (block && block.choices && block.choices.length) {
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
      if (filled.some(function (c) { return c.correct; })) {
        state.lastChoices = filled;
        state.answerSource = "quiz";
        dlog("blind deck fill", state.lastQuestion, block.answer);
        paintLive();
        highlightAnswer();
        return true;
      }
    }
  }

  var deck = answerFromQuiz(state.lastQuestion);
  var source = "quiz";
  var answerText = deck;
  if (!answerText) {
    answerText = deckAnswerByIndex();
    source = "quiz-index";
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

  /* no deck loaded yet: a self-paced game carries its quizId in the URL, and
     a live game can be resolved by searching the public deck for the title */
  if (!correct.length && !isNonScoredType(question.type)) {
    ensureDeckForQuestion();
    searchDeckForQuestion(question.question);
  }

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
      if (variants0[v0] && (variants0[v0] === target0 || variants0[v0].indexOf(target0) !== -1)) {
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
    type: "quiz",
    index: null
  }, "dom");
}

function autoTick() {
  /* a loaded deck or a learned answer can resolve the question asynchronously */
  if (!state.lastChoices.some(function (c) { return c.correct; })) {
    ensureDeckForQuestion();
    domSnapshot();
    resolveCurrentFromTables();
    if (state.lastQuestion && !state.quiz) searchDeckForQuestion(state.lastQuestion);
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
    (state.answerSource && state.answerSource !== "socket" ? " · " + state.answerSource : "");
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
  }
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

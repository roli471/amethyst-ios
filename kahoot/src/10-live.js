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

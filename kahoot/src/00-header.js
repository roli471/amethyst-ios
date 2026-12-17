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

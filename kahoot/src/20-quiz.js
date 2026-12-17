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

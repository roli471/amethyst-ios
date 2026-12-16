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

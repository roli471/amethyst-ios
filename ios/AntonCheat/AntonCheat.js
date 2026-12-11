/*
 * Anton Cheat — on-device injector for anton.app
 *
 * The ANTON app ships every exercise with its answer key (the `++` prefix marks
 * the correct token). The live level player keeps the current slide on
 * window.app.currentPage.levelPlayer. This script reads those objects, paints
 * the current answer in a floating panel, can tap correct buttons, and can
 * finish a level with a full-green progress bar.
 *
 * No network calls. No storage. Strictly local to the page.
 */
(function () {
  "use strict";

  if (window.__antonCheatLoaded) return;
  window.__antonCheatLoaded = true;
  window.__antonCheatVersion = "1.0.0";

  var POLL_MS = 350;
  var ANSWER_KEY = "anton-cheat-panel-v1";
  var AUTO_KEY = "anton-cheat-auto-v1";
  var POS_KEY = "anton-cheat-pos-v1";
  var COLLAPSE_KEY = "anton-cheat-min-v1";

  var host, root, els = {};
  var state = {
    lp: null,
    slide: null,
    key: "",
    autoTapDone: {},
    autoWinDone: {},
    auto: false,
    collapsed: false,
    winPressedFor: null
  };

  // ---------- utils ----------

  function storeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function plain(value) {
    if (value == null) return "";
    var s = String(value)
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ");
    var tmp = document.createElement("div");
    tmp.innerHTML = s;
    // <mat> and <gap> wrappers are semantic; keep their text only.
    var text = tmp.textContent || "";
    return text.replace(/\s+/g, " ").trim();
  }

  function stripSsml(value) {
    return plain(String(value || "")
      .replace(/<voice[^>]*>/gi, "")
      .replace(/<\/voice>/gi, "")
      .replace(/<break[^>]*\/?>/gi, " ")
      .replace(/^ssml:\s*/i, ""));
  }

  function plusTokens(text) {
    var out = [];
    var parts = String(text == null ? "" : text).split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.indexOf("++") === 0) {
        var t = plain(p.slice(2));
        if (t) out.push(t);
      }
    }
    return out;
  }

  function minusTokens(text) {
    var out = [];
    var parts = String(text == null ? "" : text).split(/\s+/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.indexOf("--") === 0) out.push(plain(p.slice(2)));
    }
    return out;
  }

  function allTokens(text) {
    var parts = String(text == null ? "" : text).split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p) continue;
      out.push(plain(p.replace(/^(\+\+|--)/, "")));
    }
    return out.filter(Boolean);
  }

  function gapContents(text) {
    var s = String(text == null ? "" : text);
    var out = [];
    var i = 0;
    while (i < s.length) {
      var start = s.indexOf("((", i);
      if (start === -1) break;
      var j = start + 2;
      while (j < s.length && !(s.charAt(j) === ")" && s.charAt(j + 1) === ")")) j++;
      out.push(s.slice(start + 2, j));
      i = j + 2;
    }
    return out;
  }

  function gapAnswers(text) {
    var contents = gapContents(text);
    var answers = [];
    for (var i = 0; i < contents.length; i++) {
      var c = contents[i];
      var plus = plusTokens(c);
      if (plus.length) {
        answers.push(plus.join(" / "));
      } else {
        var clean = plain(c.replace(/--/g, ""));
        if (clean) answers.push(clean);
      }
    }
    return answers;
  }

  function tagContents(text, tag) {
    var s = String(text == null ? "" : text);
    var out = [];
    var open = "<" + tag + ">";
    var close = "</" + tag + ">";
    var i = 0;
    while (i < s.length) {
      var a = s.indexOf(open, i);
      if (a === -1) break;
      a += open.length;
      var b = s.indexOf(close, a);
      if (b === -1) b = s.length;
      out.push(s.slice(a, b));
      i = b + close.length;
    }
    return out;
  }

  function unique(list) {
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v) continue;
      var k = v.toLowerCase();
      if (seen[k]) continue;
      seen[k] = true;
      out.push(v);
    }
    return out;
  }

  function joinNumbered(list) {
    return list.map(function (v, i) { return (i + 1) + ". " + v; }).join("\n");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function scriptValue(obj, name) {
    if (!obj) return null;
    try { return obj[name]; } catch (e) { return null; }
  }

  // ---------- answer extraction ----------

  function currentAtom(slide) {
    var single = scriptValue(slide, "atom");
    if (single) return single;
    var atoms = scriptValue(slide, "atoms");
    if (!atoms) return null;
    if (!Array.isArray(atoms)) return atoms;
    var idx = scriptValue(slide, "currentIndex");
    if (typeof idx === "number" && idx >= 0 && idx < atoms.length) return atoms[idx];
    return atoms[0];
  }

  function atomCollection(slide) {
    var single = scriptValue(slide, "atom");
    if (single) return single;
    return scriptValue(slide, "atoms") || null;
  }

  function describeSlide(slide) {
    var tr = scriptValue(slide, "trainerParams") || {};
    var level = scriptValue(slide, "levelParams") || {};
    var trainer = tr.trainer || "";
    var atom = currentAtom(slide);
    if (typeof atom === "string") atom = { b: atom };
    var collection = atomCollection(slide);
    var answer = "";
    var note = "";
    var tappable = false;

    function fromString(s) {
      if (s == null) return "";
      if (Array.isArray(s)) {
        var picked = [];
        for (var ai = 0; ai < s.length; ai++) {
          var item = String(s[ai] == null ? "" : s[ai]).trim();
          if (item.indexOf("++") === 0) picked.push(plain(item.slice(2)));
        }
        if (picked.length) return unique(picked).join("\n");
        return s.map(plain).filter(Boolean).join("\n");
      }
      var plus = plusTokens(s);
      if (plus.length) return unique(plus).join("\n");
      var all = allTokens(s);
      return all.length ? all.join(" / ") : "";
    }

    switch (trainer) {
      case "buttons":
      case "buttonsAnimation":
        answer = fromString(atom && (atom.b || atom.a));
        if (!answer) answer = plain(atom && atom.a);
        if (!plusTokens(atom && atom.b).length) note = "tap every option";
        tappable = true;
        break;

      case "multipleChoice":
      case "multipleChoiceText":
        answer = fromString(atom && atom.b);
        if (!answer) answer = plain(atom && atom.a);
        tappable = true;
        break;

      case "gap":
      case "gapMulti":
      case "table":
      case "list":
      case "lsg": {
        var texts = [];
        var atomList = [];
        if (trainer === "gap" || trainer === "gapMulti") atomList = [atom && atom.b];
        else if (Array.isArray(atom)) atomList = atom.map(function (a) { return a && a.b; });
        else if (atom && atom.b != null) atomList = [atom.b];
        else if (atom && typeof atom === "object") {
          atomList = Object.keys(atom).map(function (k) { return atom[k] && atom[k].b; });
        }
        for (var i = 0; i < atomList.length; i++) {
          var gapText = "";
          if (trainer === "gapMulti") {
            var inner = tagContents(atomList[i], "gap");
            var innerAnswers = [];
            for (var g = 0; g < inner.length; g++) {
              var pa = plusTokens(inner[g]);
              if (pa.length) innerAnswers.push(pa.join(" / "));
              else innerAnswers.push(plain(inner[g]));
            }
            gapText = innerAnswers.join("; ");
          } else {
            gapText = gapAnswers(atomList[i]).join(" | ");
          }
          if (gapText) texts.push(gapText);
        }
        answer = texts.join("\n");
        if (!answer) answer = plain(atom && atom.a);
        break;
      }

      case "findSequence": {
        var seq = Array.isArray(collection) ? collection : [];
        var labels = [];
        for (var s = 0; s < seq.length; s++) {
          var label = plain(seq[s] && (seq[s].sound || seq[s].a));
          labels.push(label || ("step " + (s + 1)));
        }
        answer = "Order: " + labels.join(" \u2192 ");
        note = "tap the objects in that order";
        break;
      }

      case "selectFrom100": {
        var nums = atom && atom.b;
        answer = Array.isArray(nums) ? nums.join(", ") : plain(nums);
        note = "tap all of the above";
        break;
      }

      case "findAny":
        answer = "Select " + (atom && atom.correct) + " item(s)";
        note = "tap the matching items";
        break;

      case "imageButtons": {
        var images = atom && atom.b;
        var hits = [];
        if (Array.isArray(images)) {
          for (var im = 0; im < images.length; im++) {
            if (images[im] && images[im].correct) hits.push("picture " + (im + 1) + " of " + images.length);
          }
        }
        answer = hits.join(", ") || "see the highlighted picture";
        note = "manual: tap the picture";
        break;
      }

      case "soundButtons": {
        var sounds = atom && atom.b;
        var soundHits = [];
        if (Array.isArray(sounds)) {
          for (var sb = 0; sb < sounds.length; sb++) {
            if (sounds[sb] && sounds[sb].correct) {
              soundHits.push(stripSsml(sounds[sb].sound || sounds[sb].text || ("option " + (sb + 1))));
            }
          }
        }
        answer = soundHits.join("\n");
        tappable = soundHits.length > 0;
        break;
      }

      case "findOnImage":
        answer = "See the highlighted zone";
        note = "manual: tap the zone";
        break;

      case "dragMatch":
      case "listMatch":
      case "listMatchVertical":
      case "memory": {
        var pairs = Array.isArray(collection) ? collection : [];
        var lines = [];
        for (var p = 0; p < pairs.length; p++) {
          var left = plain(pairs[p] && (pairs[p].a || pairs[p].textA));
          var rightSrc = pairs[p] && (pairs[p].b || pairs[p].textB);
          var right = typeof rightSrc === "string" ? plain(rightSrc) : (rightSrc && rightSrc.lsg ? "picture" : plain(rightSrc));
          if (left || right) lines.push((left || "?") + " \u2194 " + (right || "?"));
        }
        answer = lines.join("\n");
        note = "drag the matching pairs";
        break;
      }

      case "dragSort": {
        var order = Array.isArray(collection) ? collection : [];
        answer = joinNumbered(order.map(function (a) { return plain(a && (a.text || a.a || a.b)); }));
        note = "drag into this order";
        break;
      }

      case "dragOrder": {
        var sol = atom && atom.solutions;
        var elements = (atom && atom.elements) || [];
        var solLines = [];
        if (Array.isArray(sol)) {
          for (var so = 0; so < sol.length; so++) {
            var order2 = sol[so];
            if (!Array.isArray(order2)) continue;
            solLines.push(order2.map(function (ix) { return plain(elements[ix]); }).join(" "));
          }
        }
        answer = solLines.join("\n");
        note = "drag the tokens into this order";
        break;
      }

      case "dragGroup": {
        var cats = tr.cats || [];
        var atoms = Array.isArray(collection) ? collection : [];
        var groups = {};
        for (var dg = 0; dg < atoms.length; dg++) {
          var ci = atoms[dg] && atoms[dg].cat;
          var catName = plain(cats[ci] != null ? cats[ci] : ("group " + (ci + 1)));
          if (!groups[catName]) groups[catName] = [];
          groups[catName].push(plain(atoms[dg].b));
        }
        answer = Object.keys(groups).map(function (k) { return k + ": " + groups[k].join(", "); }).join("\n");
        note = "drag each item into its group";
        break;
      }

      case "dragSpell":
        answer = plain(atom && atom.word);
        note = "drag the letters in order";
        break;

      case "wordSlice": {
        var slices = plusTokens(atom && atom.b);
        answer = slices.join("");
        note = "tap the slices in order";
        break;
      }

      case "wordBuilder": {
        var parts = tagContents(atom && atom.b, "gap");
        answer = parts.map(function (x) { return plusTokens(x).join("") || plain(x); }).join(" ");
        break;
      }

      case "sentenceSlice":
      case "syllabifier": {
        answer = fromString(atom && (atom.b || atom.a));
        break;
      }

      case "lineCombineLeft":
      case "lineCombineRight": {
        var combo = plusTokens(atom && atom.b);
        answer = combo.join("  +  ");
        tappable = true;
        break;
      }

      case "gravity": {
        var g = plusTokens(atom && atom.b);
        answer = (plain(atom && atom.a) + ": " + g.join(" / ")).trim();
        tappable = true;
        break;
      }

      case "followPath":
        answer = "Trace the highlighted path";
        note = "manual: follow the guide";
        break;

      case "mathFillStripe":
        answer = "Fill " + plain(atom && (atom.blue != null ? atom.blue : atom.a)) + " dot(s)";
        note = "tap the dots";
        break;

      case "dragAndValidate":
        answer = plain(tr.instruction && tr.instruction.text);
        note = "manual: drag the items to satisfy the task";
        break;

      case "shapeMirror":
        answer = "Mirror the marked points: " + ((atom && atom.b) || []).join(" ");
        break;

      case "squareMirror":
        answer = "Highlight squares: " + ((atom && atom.b) || []).join(", ");
        break;

      case "findWordsInText":
      case "findZone":
        answer = plain(tr.instruction && tr.instruction.text);
        note = "manual: tap the matching items";
        break;

      case "flashRead":
      case "content":
      case "contentCard":
      case "contentPlayer":
      case "speak":
      case "speakBeta1":
      case "digitalClock":
      case "aiFeedback":
        answer = "No answer needed — read/listen";
        note = "tap continue";
        break;

      default: {
        var fallback = [];
        if (atom) {
          if (atom.b != null) fallback.push(fromString(atom.b) || plain(atom.b));
          if (atom.a != null) fallback.push(plain(atom.a));
          if (atom.word != null) fallback.push(plain(atom.word));
        }
        answer = unique(fallback.filter(Boolean)).join("\n");
        if (!answer) answer = "Manual exercise — see the instructions";
        note = trainer ? ("trainer: " + trainer) : "";
        break;
      }
    }

    var instruction = plain(
      (tr.instruction && tr.instruction.text) ||
      (atom && atom.instruction && atom.instruction.text) ||
      (level.instruction && level.instruction.text) || ""
    );

    return {
      trainer: trainer,
      instruction: instruction,
      answer: answer || "—",
      note: note,
      tappable: tappable
    };
  }

  // ---------- live player ----------

  function currentPlayer() {
    var app = window.app;
    if (!app) return null;
    var page = app.currentPage;
    if (!page) return null;
    var lp = page.levelPlayer;
    if (!lp) return null;
    return lp;
  }

  function slideKey(lp, slide) {
    var puid = scriptValue(lp, "level") && lp.level.puid ? lp.level.puid : "level";
    var index = scriptValue(lp, "currentSlideIndex");
    var atomIndex = scriptValue(slide, "currentIndex");
    var trainer = slide && slide.trainerParams ? slide.trainerParams.trainer : "";
    return puid + "|" + index + "|" + (typeof atomIndex === "number" ? atomIndex : "") + "|" + trainer;
  }

  // ---------- panel ----------

  function buildPanel() {
    host = document.createElement("div");
    host.id = "anton-cheat-host";
    host.style.all = "initial";
    host.style.position = "fixed";
    host.style.zIndex = "2147483647";
    host.style.left = "0";
    host.style.top = "0";
    host.style.width = "100%";
    host.style.height = "100%";
    host.style.pointerEvents = "none";

    root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

    var css = document.createElement("style");
    css.textContent = [
      ":host { all: initial; }",
      "* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }",
      ".wrap { position: fixed; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); width: min(390px, calc(100vw - 20px));",
      "  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; color: #f2f2f2; pointer-events: auto; }",
      ".panel { background: rgba(20, 20, 22, 0.97); border: 1px solid rgba(255,255,255,0.14); border-radius: 14px;",
      "  box-shadow: 0 12px 40px rgba(0,0,0,0.5); overflow: hidden; backdrop-filter: blur(14px); }",
      ".hdr { display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: rgba(255,255,255,0.06);",
      "  cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }",
      ".hdr:active { cursor: grabbing; }",
      ".brand { font-weight: 800; letter-spacing: .08em; font-size: 11px; color: #8ef0c0; }",
      ".dot { width: 7px; height: 7px; border-radius: 50%; background: #666; flex: 0 0 auto; }",
      ".dot.live { background: #45e08a; box-shadow: 0 0 8px #45e08a; }",
      ".spacer { flex: 1 1 auto; }",
      ".iconbtn { appearance: none; border: 0; background: rgba(255,255,255,0.1); color: #fff; width: 26px; height: 26px;",
      "  border-radius: 8px; font-size: 16px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }",
      ".body { padding: 10px; display: flex; flex-direction: column; gap: 8px; max-height: 46vh; overflow: auto; }",
      ".meta { display: flex; align-items: center; gap: 8px; font-size: 10px; letter-spacing: .06em; text-transform: uppercase; color: #9a9aa0; }",
      ".badge { background: rgba(142,240,192,0.14); color: #8ef0c0; padding: 2px 7px; border-radius: 999px; font-weight: 700; }",
      ".instr { color: #c9c9cf; font-size: 12px; line-height: 1.35; max-height: 4.2em; overflow: auto; }",
      ".answer { white-space: pre-wrap; word-break: break-word; font-size: 17px; font-weight: 700; line-height: 1.35;",
      "  background: rgba(142,240,192,0.09); border: 1px solid rgba(142,240,192,0.22); border-radius: 10px; padding: 9px 10px; color: #d9ffe9; }",
      ".note { color: #8d8d95; font-size: 11px; line-height: 1.3; }",
      ".row { display: flex; gap: 8px; }",
      ".btn { appearance: none; border: 0; border-radius: 10px; padding: 10px 12px; font-size: 12px; font-weight: 800;",
      "  letter-spacing: .04em; flex: 1 1 0; color: #101014; background: #8ef0c0; touch-action: manipulation; }",
      ".btn.alt { background: #2b2b31; color: #e6e6ea; border: 1px solid rgba(255,255,255,0.12); }",
      ".btn.on { background: #ffd166; }",
      ".btn:active { transform: translateY(1px); }",
      ".bubble { position: fixed; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); width: 52px; height: 52px;",
      "  border-radius: 50%; background: #8ef0c0; color: #101014; display: flex; align-items: center; justify-content: center;",
      "  font-weight: 900; font-size: 13px; letter-spacing: .02em; box-shadow: 0 8px 24px rgba(0,0,0,0.45); border: 2px solid rgba(0,0,0,0.25); pointer-events: auto; }",
      ".hidden { display: none !important; }"
    ].join("\n");
    root.appendChild(css);

    var wrap = document.createElement("div");
    wrap.className = "wrap";
    wrap.style.transform = "translate(0, 0)";
    root.appendChild(wrap);

    var panel = document.createElement("div");
    panel.className = "panel";
    wrap.appendChild(panel);

    var hdr = document.createElement("div");
    hdr.className = "hdr";
    hdr.innerHTML =
      '<span class="brand">ANTON CHEAT</span>' +
      '<span class="dot" data-role="dot"></span>' +
      '<span class="spacer"></span>' +
      '<button class="iconbtn" data-role="min" aria-label="Collapse">&#8211;</button>';
    panel.appendChild(hdr);

    var body = document.createElement("div");
    body.className = "body";
    body.innerHTML =
      '<div class="meta"><span class="badge" data-role="trainer">WAITING</span>' +
      '<span data-role="index"></span><span class="spacer"></span><span data-role="live"></span></div>' +
      '<div class="instr" data-role="instr"></div>' +
      '<div class="answer" data-role="answer">Open a lesson...</div>' +
      '<div class="note" data-role="note"></div>' +
      '<div class="row">' +
      '<button class="btn" data-role="win">WIN LEVEL</button>' +
      '<button class="btn alt" data-role="auto">AUTO: OFF</button>' +
      '</div>';
    panel.appendChild(body);

    var bubble = document.createElement("button");
    bubble.className = "bubble hidden";
    bubble.type = "button";
    bubble.textContent = "AC";
    bubble.setAttribute("data-role", "bubble");
    root.appendChild(bubble);

    els.wrap = wrap;
    els.panel = panel;
    els.hdr = hdr;
    els.dot = root.querySelector('[data-role="dot"]');
    els.trainer = root.querySelector('[data-role="trainer"]');
    els.index = root.querySelector('[data-role="index"]');
    els.live = root.querySelector('[data-role="live"]');
    els.instr = root.querySelector('[data-role="instr"]');
    els.answer = root.querySelector('[data-role="answer"]');
    els.note = root.querySelector('[data-role="note"]');
    els.win = root.querySelector('[data-role="win"]');
    els.auto = root.querySelector('[data-role="auto"]');
    els.min = root.querySelector('[data-role="min"]');
    els.bubble = bubble;

    state.auto = storeGet(AUTO_KEY) === "1";
    state.collapsed = storeGet(COLLAPSE_KEY) === "1";

    // The app binds page swipes to body touchstart/mousedown. Stop those at the
    // host so a drag on the panel never turns a page, while click and pointer
    // events still reach the panel's own controls.
    var shield = function (e) { e.stopPropagation(); };
    ["touchstart", "mousedown"].forEach(function (name) {
      host.addEventListener(name, shield, true);
    });

    els.min.addEventListener("click", function (e) {
      e.preventDefault();
      setCollapsed(true);
    });
    els.bubble.addEventListener("click", function (e) {
      e.preventDefault();
      setCollapsed(false);
    });
    els.auto.addEventListener("click", function (e) {
      e.preventDefault();
      state.auto = !state.auto;
      storeSet(AUTO_KEY, state.auto ? "1" : "0");
      paintAuto();
    });
    els.win.addEventListener("click", function (e) {
      e.preventDefault();
      var lp = currentPlayer();
      if (lp) winLevel(lp);
    });

    // Drag by the header. Position is stored as an offset from the default
    // bottom-right anchor so rotation does not lose the panel.
    var drag = null;
    hdr.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button")) return;
      var rect = wrap.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
      wrap.style.left = rect.left + "px";
      wrap.style.top = rect.top + "px";
      wrap.style.right = "auto";
      wrap.style.bottom = "auto";
      try { hdr.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    hdr.addEventListener("pointermove", function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      var maxLeft = Math.max(0, window.innerWidth - wrap.offsetWidth - 6);
      var maxTop = Math.max(0, window.innerHeight - wrap.offsetHeight - 6);
      var left = Math.min(maxLeft, Math.max(6, drag.left + dx));
      var top = Math.min(maxTop, Math.max(6, drag.top + dy));
      wrap.style.left = left + "px";
      wrap.style.top = top + "px";
      e.preventDefault();
    });
    var endDrag = function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      drag = null;
      var rect = wrap.getBoundingClientRect();
      storeSet(POS_KEY, JSON.stringify({
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: false
      }));
      e.preventDefault();
    };
    hdr.addEventListener("pointerup", endDrag);
    hdr.addEventListener("pointercancel", endDrag);

    var saved = null;
    try { saved = JSON.parse(storeGet(POS_KEY) || "null"); } catch (err) {}
    if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
      wrap.style.left = saved.left + "px";
      wrap.style.top = saved.top + "px";
      wrap.style.right = "auto";
      wrap.style.bottom = "auto";
    }

    setCollapsed(state.collapsed);
    paintAuto();

    var reanchor = function () {
      if (!host.isConnected) {
        (document.documentElement || document.body).appendChild(host);
      }
    };
    reanchor();
    setInterval(reanchor, 1500);
  }

  function setCollapsed(collapsed) {
    state.collapsed = !!collapsed;
    storeSet(COLLAPSE_KEY, state.collapsed ? "1" : "0");
    if (!els.panel) return;
    els.panel.classList.toggle("hidden", state.collapsed);
    els.bubble.classList.toggle("hidden", !state.collapsed);
  }

  function paintAuto() {
    if (!els.auto) return;
    els.auto.textContent = "AUTO: " + (state.auto ? "ON" : "OFF");
    els.auto.classList.toggle("on", state.auto);
  }

  function setAnswerView(info, lp, slide) {
    if (!els.answer) return;
    var index = scriptValue(lp, "currentSlideIndex");
    var total = scriptValue(lp, "slides") ? lp.slides.length : 0;
    els.trainer.textContent = info.trainer || "SLIDE";
    els.index.textContent = (typeof index === "number" && total) ? ("slide " + (index + 1) + " / " + total) : "";
    els.live.textContent = "";
    els.instr.textContent = info.instruction || "";
    els.answer.textContent = info.answer || "—";
    state.noteText = info.note || "";
    els.note.textContent = state.noteText;
    els.dot.classList.add("live");
  }

  // ---------- actions ----------

  function normLabel(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[\u2018\u2019]/g, "'")
      .trim();
  }

  function squeeze(value) {
    return normLabel(value).replace(/\s+/g, "");
  }

  function labelsOf(info) {
    return String(info.answer || "")
      .split("\n")
      .map(normLabel)
      .filter(function (v) { return v && v !== "—"; });
  }

  function visibleButtons(slide) {
    var div = scriptValue(slide, "div");
    if (!div || !div.querySelectorAll) return [];
    var list = [];
    var nodes = div.querySelectorAll(".button");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.offsetParent === null) continue;
      if (el.style && el.style.pointerEvents === "none") continue;
      list.push(el);
    }
    return list;
  }

  function tapElement(el) {
    try {
      if (typeof el.triggerTap === "function") {
        el.triggerTap();
        return true;
      }
    } catch (e) {}
    try {
      var rect = el.getBoundingClientRect();
      var x = rect.left + rect.width / 2;
      var y = rect.top + rect.height / 2;
      var opts = { bubbles: true, cancelable: true, clientX: x, clientY: y };
      el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
      el.dispatchEvent(new MouseEvent("click", opts));
      return true;
    } catch (e) {
      return false;
    }
  }

  function autoTap(lp, slide, info) {
    if (!state.auto || !info.tappable) return;
    var key = slideKey(lp, slide);
    if (state.autoTapDone[key]) return;
    var wanted = labelsOf(info);
    if (!wanted.length) return;

    var buttons = visibleButtons(slide);
    if (!buttons.length) return;

    var exact = [];
    var loose = [];
    for (var i = 0; i < buttons.length; i++) {
      var el = buttons[i];
      var label = normLabel(el.textContent);
      var labelSqueezed = squeeze(el.textContent);
      var isExact = false;
      var isLoose = false;
      for (var w = 0; w < wanted.length; w++) {
        var want = wanted[w];
        if (label === want) isExact = true;
        else if (labelSqueezed && labelSqueezed === squeeze(want)) isExact = true;
        else if (label.length >= 2 && want.length >= 2 &&
                 (label.indexOf(want) !== -1 || want.indexOf(label) !== -1)) isLoose = true;
      }
      if (isExact) exact.push(el);
      else if (isLoose) loose.push(el);
    }
    var targets = exact.length ? exact : loose;
    for (var t = 0; t < targets.length; t++) tapElement(targets[t]);
    if (targets.length) state.autoTapDone[key] = true;
  }

  function winLevel(lp) {
    try {
      if (scriptValue(lp, "isFinished")) return;
      var bar = scriptValue(lp, "progressBar");
      if (!bar || !bar.getStats) {
        if (typeof lp.finish === "function") lp.finish();
        return;
      }
      var stats = bar.getStats();
      if (!stats) return;
      var total = stats && stats.totalProgressElements ? stats.totalProgressElements : 1;
      if (typeof bar.disableSounds === "function") bar.disableSounds();
      if (typeof bar.init === "function") bar.init(total);
      for (var i = 0; i < total; i++) {
        if (typeof bar.showGreen === "function") bar.showGreen();
      }
      if (typeof lp.finish === "function") lp.finish();
    } catch (e) {
      console.warn("[anton-cheat] win failed", e);
    }
  }

  function tick() {
    var lp = currentPlayer();
    if (!lp) {
      if (els.dot) els.dot.classList.remove("live");
      if (els.answer) els.answer.textContent = "Open a lesson...";
      if (els.trainer) els.trainer.textContent = "WAITING";
      state.lp = null;
      state.slide = null;
      state.key = "";
      return;
    }

    var slide = scriptValue(lp, "currentSlide");
    if (!slide) return;
    var key = slideKey(lp, slide);
    if (key !== state.key) {
      state.key = key;
      state.lp = lp;
      state.slide = slide;
      var info = describeSlide(slide);
      setAnswerView(info, lp, slide);
      scheduleAuto(lp, slide, info);
    }
  }

  function scheduleAuto(lp, slide, info) {
    if (!state.auto || !info.tappable) return;
    [250, 900, 2000, 3500].forEach(function (delay) {
      setTimeout(function () {
        if (!state.auto) return;
        if (currentPlayer() !== lp) return;
        if (scriptValue(lp, "currentSlide") !== slide) return;
        autoTap(lp, slide, info);
      }, delay);
    });
  }

  function init() {
    if (document.getElementById("anton-cheat-host")) return;
    buildPanel();
    setInterval(tick, POLL_MS);
    setTimeout(tick, 400);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

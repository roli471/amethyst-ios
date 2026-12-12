/*
 * anton - on-device injector for anton.app
 *
 * Correct tokens carry a ++ prefix, gaps carry <gap> or ((...)), and the live
 * player keeps the current slide on window.app.currentPage.levelPlayer. Games
 * submit scores through pixiApp.highscore.score() and the shared
 * window.log.log() finishGame event, which are both hooked.
 *
 * Everything here is local to the page. No proxy, no certificate, no server.
 */
(function () {
  "use strict";

  if (window.__antonCheatLoaded) return;
  window.__antonCheatLoaded = true;
  window.__antonCheatVersion = "2.0.1";

  var VERSION = "2.0.1";
  var HOST_ID = "anton-cheat-host";
  var CFG_KEY = "anton-cheat-cfg-v2";
  var STATS_KEY = "anton-cheat-stats-v1";
  var HIST_KEY = "anton-cheat-history-v1";
  var GAMELOG_KEY = "anton-cheat-gamelog-v1";
  var POS_KEY = "anton-cheat-pos-v1";
  var COLLAPSE_KEY = "anton-cheat-min-v1";
  var TAB_KEY = "anton-cheat-tab-v1";

  var host, root, els = {};

  var THEMES = {
    midnight: { bg: "rgba(13,15,22,0.97)", card: "rgba(255,255,255,0.055)", fg: "#f2f5fb", sub: "#98a1b2", border: "rgba(255,255,255,0.13)", accent2: "#7aa2ff" },
    aurora: { bg: "rgba(8,22,20,0.97)", card: "rgba(255,255,255,0.06)", fg: "#effff9", sub: "#8fb9ab", border: "rgba(142,240,192,0.2)", accent2: "#66d9ff" },
    candy: { bg: "rgba(30,12,28,0.97)", card: "rgba(255,255,255,0.07)", fg: "#fff0fa", sub: "#c79ab8", border: "rgba(255,150,220,0.22)", accent2: "#ffb06b" },
    sunset: { bg: "rgba(28,16,10,0.97)", card: "rgba(255,255,255,0.065)", fg: "#fff4ea", sub: "#c9a68f", border: "rgba(255,176,107,0.22)", accent2: "#ff6b9d" },
    ocean: { bg: "rgba(7,18,30,0.97)", card: "rgba(255,255,255,0.06)", fg: "#ecf8ff", sub: "#8fb3c9", border: "rgba(107,203,255,0.22)", accent2: "#8ef0c0" },
    mono: { bg: "rgba(18,18,18,0.98)", card: "rgba(255,255,255,0.07)", fg: "#f5f5f5", sub: "#a0a0a0", border: "rgba(255,255,255,0.16)", accent2: "#e6e6e6" }
  };

  var ACCENTS = ["#8ef0c0", "#66d9ff", "#ffd166", "#ff8fab", "#c084fc", "#ff9f6b", "#a3e635", "#f472b6"];

  var DEFAULTS = {
    autoTap: false,
    autoAdvance: false,
    autoSolve: false,
    solutionButton: true,
    tapDelay: 250,
    tapRetries: 3,
    advanceDelay: 700,
    slowSeconds: 1,
    slowRealistic: true,
    largeAnswer: false,
    answerGlow: true,
    privacyBlur: false,
    hideWrong: false,
    highlightCorrect: true,
    autoScroll: true,
    showInstr: true,
    showNote: true,
    showTrainer: true,
    showProgress: true,
    showLevelTitle: true,
    tapCopy: true,
    hapticAnswer: false,
    toastSlide: false,
    scoreMultiplier: 1,
    scoreFloor: 0,
    zeroScores: false,
    exactScore: "",
    useExactScore: false,
    infiniteTries: false,
    autoRetry: false,
    gameSpeed: 1,
    soundOn: true,
    hudScore: "",
    debug: false,
    batterySaver: false,
    theme: "midnight",
    accent: "#8ef0c0",
    opacity: 96,
    width: 390,
    radius: 16,
    fontSize: 13,
    bubbleSize: 52,
    blur: true,
    animations: true,
    rainbow: false,
    compact: false,
    lockPosition: false,
    showClock: true,
    showVersion: true,
    showFooter: true,
    showStats: true,
    pulseAnswer: true,
    gameHud: true,
    bubbleLabel: "a",
    shadow: true,
    dim: 0,
    warm: false,
    contrast: false,
    reduceTransparency: false,
    answerMono: false,
    streamProof: true,
    ghost: false,
    hideOnBackground: true,
    panicGesture: true,
    hideNativeBar: false,
    wakeLock: false,
    haptics: true,
    sounds: false,
    confetti: true,
    screenshotAlert: true,
    streamMinimal: false
  };

  var state = {
    lp: null,
    slide: null,
    key: "",
    info: null,
    mode: "none",
    game: null,
    tab: "lesson",
    query: "",
    collapsed: false,
    captured: false,
    backgroundHidden: false,
    nativeConnected: false,
    nativeCapture: false,
    settings: {},
    stats: null,
    history: [],
    gameLog: [],
    debugLog: [],
    tapDone: [],
    tapTimers: [],
    advanceTimer: null,
    decorate: [],
    slow: { running: false, timer: null, lp: null, mode: "", index: 0, n: 0, need: 0 },
    gamePausedByUs: false,
    bypassScore: false,
    answerRevealUntil: 0,
    confettiUntil: 0,
    lastProgress: "",
    sessionStart: Date.now()
  };

  // ---------- storage ----------

  function storeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function loadJson(key, fallback) {
    try {
      var raw = storeGet(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function loadSettings() {
    var stored = loadJson(CFG_KEY, {});
    var out = clone(DEFAULTS);
    if (stored && typeof stored === "object") {
      for (var k in DEFAULTS) {
        if (Object.prototype.hasOwnProperty.call(stored, k) && typeof stored[k] === typeof DEFAULTS[k]) {
          out[k] = stored[k];
        }
      }
    }
    out.ghost = false;
    state.settings = out;
  }

  var saveTimer = null;
  function saveSettings() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      try { storeSet(CFG_KEY, JSON.stringify(state.settings)); } catch (e) {}
    }, 180);
  }

  function loadStats() {
    var s = loadJson(STATS_KEY, null);
    state.stats = {
      slides: 0, autoTaps: 0, wins: 0, slowWins: 0, gameScores: 0, sessions: 0
    };
    if (s && typeof s === "object") {
      for (var k in state.stats) {
        if (typeof s[k] === "number" && isFinite(s[k])) state.stats[k] = s[k];
      }
    }
    state.stats.sessions++;
    saveStats();
  }
  var statsTimer = null;
  function saveStats() {
    if (statsTimer) clearTimeout(statsTimer);
    statsTimer = setTimeout(function () {
      statsTimer = null;
      try { storeSet(STATS_KEY, JSON.stringify(state.stats)); } catch (e) {}
    }, 250);
  }

  function loadHistory() {
    var h = loadJson(HIST_KEY, []);
    state.history = Array.isArray(h) ? h.slice(0, 40) : [];
  }
  function pushHistory(info) {
    if (!info) return;
    state.history.unshift({
      t: Date.now(),
      trainer: info.trainer || "slide",
      answer: String(info.answer || "").slice(0, 500)
    });
    if (state.history.length > 40) state.history.length = 40;
    try { storeSet(HIST_KEY, JSON.stringify(state.history)); } catch (e) {}
  }

  function loadGameLog() {
    var g = loadJson(GAMELOG_KEY, []);
    state.gameLog = Array.isArray(g) ? g.slice(0, 30) : [];
  }
  function pushGameLog(entry) {
    state.gameLog.unshift(entry);
    if (state.gameLog.length > 30) state.gameLog.length = 30;
    try { storeSet(GAMELOG_KEY, JSON.stringify(state.gameLog)); } catch (e) {}
  }

  // ---------- dom helpers ----------

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }
  function byRole(role) {
    return root ? root.querySelector('[data-role="' + role + '"]') : null;
  }
  function on(target, name, fn, capture) {
    if (target) target.addEventListener(name, fn, !!capture);
  }

  function plain(value) {
    if (value == null) return "";
    var s = String(value)
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ");
    var tmp = document.createElement("div");
    tmp.innerHTML = s;
    return (tmp.textContent || "").replace(/\s+/g, " ").trim();
  }

  function stripSsml(value) {
    return plain(String(value || "")
      .replace(/<voice[^>]*>/gi, "")
      .replace(/<\/voice>/gi, "")
      .replace(/<break[^>]*\/?>/gi, " ")
      .replace(/^ssml:\s*/i, ""));
  }

  function unique(list) {
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v) continue;
      var k = String(v).toLowerCase();
      if (seen[k]) continue;
      seen[k] = true;
      out.push(v);
    }
    return out;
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

  function gapAnswers(text) {
    var s = String(text == null ? "" : text);
    var out = [];
    var i = 0;
    while (i < s.length) {
      var tagAt = s.indexOf("<gap>", i);
      var parenAt = s.indexOf("((", i);
      if (tagAt === -1 && parenAt === -1) break;
      var start, close;
      if (tagAt !== -1 && (parenAt === -1 || tagAt < parenAt)) {
        start = tagAt + 5;
        close = s.indexOf("</gap>", start);
        if (close === -1) break;
      } else {
        start = parenAt + 2;
        var j = start;
        while (j < s.length && !(s.charAt(j) === ")" && s.charAt(j + 1) === ")")) j++;
        if (j >= s.length) break;
        close = j;
      }
      var inner = s.slice(start, close);
      var plus = plusTokens(inner);
      if (plus.length) out.push(unique(plus).join(" / "));
      else {
        var clean = plain(inner.replace(/^--/g, ""));
        if (clean) out.push(clean);
      }
      i = close + 1;
    }
    return out;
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

  function scriptValue(obj, name) {
    if (!obj) return null;
    try { return obj[name]; } catch (e) { return null; }
  }

  function allAtomTexts(collection) {
    if (!collection) return [];
    var out = [];
    if (Array.isArray(collection)) {
      for (var i = 0; i < collection.length; i++) {
        var a = collection[i];
        if (a && typeof a.b === "string") out.push(a.b);
      }
      return out;
    }
    if (typeof collection.b === "string") return [collection.b];
    var keys = Object.keys(collection);
    for (var k = 0; k < keys.length; k++) {
      var v = collection[keys[k]];
      if (v && typeof v.b === "string") out.push(v.b);
    }
    return out;
  }

  function hexRgb(hex) {
    var m = /^#?([a-f0-9]{6})$/i.exec(String(hex || ""));
    if (!m) return { r: 142, g: 240, b: 192 };
    var n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgba(hex, a) {
    var c = hexRgb(hex);
    return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
  }

  function safeJson(value) {
    var seen = [];
    function walk(v, depth) {
      if (depth > 5) return "[depth]";
      if (v == null) return v;
      var t = typeof v;
      if (t === "string" || t === "number" || t === "boolean") return v;
      if (t === "function") return "[function]";
      if (t !== "object") return String(v);
      if (v.nodeType) return "[node]";
      for (var s = 0; s < seen.length; s++) if (seen[s] === v) return "[circular]";
      seen.push(v);
      var out;
      if (Array.isArray(v)) {
        out = [];
        for (var i = 0; i < v.length && i < 60; i++) out.push(walk(v[i], depth + 1));
      } else {
        out = {};
        var keys = Object.keys(v);
        for (var k = 0; k < keys.length && k < 80; k++) {
          var key = keys[k];
          if (key === "div" || key === "page" || key === "levelPlayer" || key === "pixiApp") continue;
          try { out[key] = walk(v[key], depth + 1); } catch (e) { out[key] = "[throw]"; }
        }
      }
      seen.pop();
      return out;
    }
    try { return JSON.stringify(walk(value, 0), null, 2); } catch (e) { return "{}"; }
  }

  function copyText(text) {
    var called = false;
    function done(ok) {
      if (called) return;
      called = true;
      toast(ok ? "copied" : "copy failed");
    }
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        ta.remove();
        done(ok);
      } catch (e) { done(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  function speak(text) {
    try {
      if (!window.speechSynthesis) { toast("speech unavailable"); return; }
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text || ""));
      u.lang = (document.documentElement.lang || navigator.language || "en").slice(0, 2);
      u.rate = 0.95;
      u.pitch = 1.05;
      window.speechSynthesis.speak(u);
      toast("speaking");
    } catch (e) { toast("speech failed"); }
  }

  function dlog(name, data) {
    var entry = { t: Date.now(), name: name, data: data == null ? "" : data };
    state.debugLog.unshift(entry);
    if (state.debugLog.length > 200) state.debugLog.length = 200;
    if (state.settings && state.settings.debug) {
      try { console.log("[anton]", name, data); } catch (e) {}
    }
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

  function labelOf(obj) {
    if (obj == null) return "";
    if (typeof obj === "string") return plain(obj);
    return plain(obj.text || obj.b || obj.a || obj.label || obj.word || obj.sound || obj.value || "");
  }

  function correctLabelsIn(root) {
    var out = [];
    var seen = {};
    function add(label) {
      label = plain(label);
      if (!label) return;
      var k = label.toLowerCase();
      if (seen[k]) return;
      seen[k] = true;
      out.push(label);
    }
    function walk(node, depth) {
      if (!node || depth > 6) return;
      if (typeof node === "string" || typeof node === "number") return;
      if (Array.isArray(node)) {
        for (var i = 0; i < node.length && i < 100; i++) walk(node[i], depth + 1);
        return;
      }
      if (typeof node !== "object" || node.nodeType) return;
      if (node.correct === true) add(labelOf(node));
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length && k < 80; k++) {
        var key = keys[k];
        if (key === "div" || key === "page" || key === "levelPlayer" || key === "pixiApp" || key === "correct") continue;
        try { walk(node[key], depth + 1); } catch (e) {}
      }
    }
    walk(root, 0);
    return out;
  }

  function fromString(s) {
    if (s == null) return "";
    if (Array.isArray(s)) {
      var picked = [];
      for (var ai = 0; ai < s.length; ai++) {
        var item = String(s[ai] == null ? "" : s[ai]).trim();
        if (item.indexOf("++") === 0) picked.push(plain(item.slice(2)));
      }
      if (picked.length) return unique(picked).join("\n");
      return s.map(function (x) { return plainSafe(x); }).filter(Boolean).join("\n");
    }
    var plus = plusTokens(s);
    if (plus.length) return unique(plus).join("\n");
    var all = allTokens(s);
    return all.length ? all.join(" / ") : "";
  }

  function plainSafe(x) {
    if (x == null) return "";
    if (typeof x === "object") return labelOf(x);
    return plain(x);
  }

  function joinNumbered(list) {
    return list.map(function (v, i) { return (i + 1) + ". " + v; }).join("\n");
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
    var tapLabels = [];

    switch (trainer) {
      case "buttons":
      case "buttonsAnimation": {
        var btnRaw = atom && (atom.b != null ? atom.b : atom.a);
        answer = fromString(btnRaw);
        if (!answer) answer = plain(btnRaw);
        tapLabels = plusTokens(atom && atom.b);
        if (!tapLabels.length) tapLabels = correctLabelsIn(btnRaw);
        if (!tapLabels.length && Array.isArray(btnRaw)) {
          tapLabels = btnRaw.map(function (x) { return labelOf(x); }).filter(Boolean);
        }
        if (!plusTokens(atom && atom.b).length) note = "tap every option";
        tappable = true;
        break;
      }
      case "multipleChoice":
      case "multipleChoiceText": {
        answer = fromString(atom && atom.b);
        if (!answer) answer = plain(atom && (atom.b || atom.a));
        tapLabels = plusTokens(atom && atom.b);
        if (!tapLabels.length) tapLabels = correctLabelsIn(atom && atom.b);
        tappable = true;
        break;
      }
      case "gap":
      case "gapMulti":
      case "table":
      case "list":
      case "lsg": {
        var texts = [];
        var atomList = [];
        if (trainer === "gap") atomList = [atom && atom.b];
        else if (trainer === "gapMulti") atomList = allAtomTexts(collection);
        else if (trainer === "table") {
          atomList = allAtomTexts(collection).filter(function (x) { return x.indexOf("((") !== -1 || x.indexOf("<gap") !== -1; });
        } else atomList = allAtomTexts(collection);
        for (var gi = 0; gi < atomList.length; gi++) {
          var gapText = gapAnswers(atomList[gi]).join(" | ");
          if (gapText) texts.push(gapText);
        }
        answer = texts.join("\n");
        if (!answer) answer = plain(atom && atom.a);
        note = "gap buttons carry the values";
        break;
      }
      case "findSequence": {
        var seq = Array.isArray(collection) ? collection : [];
        var labels = [];
        for (var si = 0; si < seq.length; si++) {
          var label = labelOf(seq[si] && (seq[si].sound || seq[si].a || seq[si].text || seq[si]));
          labels.push(label || ("step " + (si + 1)));
        }
        answer = "Order: " + labels.join(" -> ");
        note = "tap the objects in that order";
        break;
      }
      case "selectFrom100": {
        var nums = atom && atom.b;
        answer = Array.isArray(nums) ? nums.join(", ") : plain(nums);
        tapLabels = Array.isArray(nums) ? nums.map(String) : [];
        note = "tap all of the above";
        tappable = true;
        break;
      }
      case "findAny": {
        answer = "Select " + (atom && atom.correct) + " item(s)";
        tapLabels = correctLabelsIn(atom);
        note = "tap the matching items";
        tappable = tapLabels.length > 0;
        break;
      }
      case "imageButtons": {
        var images = atom && atom.b;
        var hits = [];
        if (Array.isArray(images)) {
          for (var im = 0; im < images.length; im++) {
            if (images[im] && images[im].correct) hits.push("picture " + (im + 1) + " of " + images.length);
          }
        }
        answer = hits.join(", ") || correctLabelsIn(images).join(", ") || "see the highlighted picture";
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
        if (!soundHits.length) soundHits = correctLabelsIn(sounds);
        answer = soundHits.join("\n");
        tapLabels = soundHits.slice();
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
        for (var pi = 0; pi < pairs.length; pi++) {
          var left = labelOf(pairs[pi] && (pairs[pi].a || pairs[pi].textA || pairs[pi]));
          var rightSrc = pairs[pi] && (pairs[pi].b || pairs[pi].textB);
          var right = rightSrc && rightSrc.lsg ? "picture" : labelOf(rightSrc);
          if (left || right) lines.push((left || "?") + " <-> " + (right || "?"));
        }
        answer = lines.join("\n");
        note = "drag the matching pairs";
        break;
      }
      case "dragSort": {
        var order = Array.isArray(collection) ? collection : [];
        answer = joinNumbered(order.map(function (a) { return labelOf(a); }));
        note = "drag into this order";
        break;
      }
      case "dragOrder": {
        var sol = atom && atom.solutions;
        var elements = (atom && atom.elements) || [];
        var solLines = [];
        if (Array.isArray(sol)) {
          for (var so = 0; so < sol.length; so++) {
            var ord = sol[so];
            if (!Array.isArray(ord)) continue;
            solLines.push(ord.map(function (ix) { return plain(elements[ix]); }).join(" "));
          }
        }
        answer = solLines.join("\n");
        note = "drag the tokens into this order";
        break;
      }
      case "dragGroup": {
        var cats = tr.cats || [];
        var dgAtoms = Array.isArray(collection) ? collection : [];
        var groups = {};
        for (var dg = 0; dg < dgAtoms.length; dg++) {
          var ci = dgAtoms[dg] && dgAtoms[dg].cat;
          var catName = labelOf(cats[ci] != null ? cats[ci] : ("group " + (ci + 1)));
          if (!groups[catName]) groups[catName] = [];
          groups[catName].push(labelOf(dgAtoms[dg].b));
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
        tapLabels = slices.slice();
        note = "tap the slices in order";
        tappable = slices.length > 0;
        break;
      }
      case "wordBuilder": {
        var parts = tagContents(atom && atom.b, "gap");
        answer = parts.map(function (x) { return plusTokens(x).join("") || plain(x); }).join(" ");
        note = "build the word";
        break;
      }
      case "sentenceSlice":
      case "syllabifier":
        answer = fromString(atom && (atom.b || atom.a));
        break;
      case "lineCombineLeft":
      case "lineCombineRight": {
        var combo = plusTokens(atom && atom.b);
        answer = combo.join("  +  ");
        tapLabels = combo.slice();
        tappable = combo.length > 0;
        break;
      }
      case "gravity": {
        var g = plusTokens(atom && atom.b);
        answer = (plain(atom && atom.a) + ": " + g.join(" / ")).trim();
        tapLabels = g.slice();
        tappable = g.length > 0;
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
      case "switchPath":
        answer = "Choose the open path";
        note = "tap a path";
        break;
      case "flashRead":
      case "content":
      case "contentCard":
      case "contentPlayer":
      case "speak":
      case "speakBeta1":
      case "digitalClock":
      case "aiFeedback":
        answer = "No answer needed - read/listen";
        note = "tap continue";
        break;
      default: {
        var fallback = [];
        if (atom) {
          if (atom.b != null) fallback.push(fromString(atom.b) || plainSafe(atom.b));
          if (atom.a != null) fallback.push(plainSafe(atom.a));
          if (atom.word != null) fallback.push(plainSafe(atom.word));
        }
        tapLabels = correctLabelsIn(atom);
        answer = unique(fallback.filter(Boolean)).join("\n");
        if (!answer) answer = "Manual exercise - see the instructions";
        if (tapLabels.length) {
          answer = tapLabels.join("\n");
          note = "tap the correct option";
          tappable = true;
        }
        if (trainer) note = note || ("trainer: " + trainer);
        break;
      }
    }

    var instruction = plain(
      (tr.instruction && tr.instruction.text) ||
      (atom && atom.instruction && atom.instruction.text) ||
      (level.instruction && level.instruction.text) || ""
    );

    return {
      trainer: trainer || "slide",
      instruction: instruction,
      answer: answer || "?",
      note: note || "",
      tappable: tappable,
      tapLabels: unique(tapLabels)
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

  // ---------- native bridge ----------

  function sendNative(msg) {
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.antonNative) {
        window.webkit.messageHandlers.antonNative.postMessage(msg);
        state.nativeConnected = true;
      }
    } catch (e) {}
  }

  function nativeHaptic(style) {
    if (!state.settings.haptics) return;
    sendNative({ type: "haptic", style: style || "light" });
  }

  function nativeChrome() {
    sendNative({
      type: "chrome",
      streamProof: !!state.settings.streamProof,
      hideBar: !!state.settings.hideNativeBar
    });
  }

  function nativeWake() {
    sendNative({ type: "wake", on: !!state.settings.wakeLock });
  }

  window.__antonNative = function (msg) {
    state.nativeConnected = true;
    if (!msg || !msg.type) return;
    if (msg.type === "capture") {
      state.captured = !!msg.captured;
      state.nativeCapture = state.captured;
      applyVisibility();
      if (state.tab === "more" && state.nativeRefs) refreshNativeRefs();
      dlog("capture", state.captured);
    } else if (msg.type === "background") {
      state.backgroundHidden = !!msg.hidden && !!state.settings.hideOnBackground;
      applyVisibility();
    } else if (msg.type === "screenshot") {
      if (state.settings.screenshotAlert) {
        toast("screenshot detected");
        nativeHaptic("warning");
        if (state.settings.privacyBlur) {
          state.answerRevealUntil = 0;
          paintAnswerStyle();
        }
      }
      dlog("screenshot", Date.now());
    }
  };

  // ---------- toast, sound, confetti ----------

  var toastTimer = null;
  function toast(text) {
    if (!els.toast) return;
    els.toast.textContent = String(text == null ? "" : text);
    els.toast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastTimer = null;
      if (els.toast) els.toast.classList.remove("show");
    }, 1900);
  }

  var audioCtx = null;
  function beep(freq, dur, type) {
    if (!state.settings.sounds) return;
    try {
      if (!audioCtx) {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = new Ctor();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq || 660;
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      var now = audioCtx.currentTime;
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.09));
      osc.start(now);
      osc.stop(now + (dur || 0.1));
    } catch (e) {}
  }

  function confettiBurst() {
    if (!state.settings.confetti || !els.confetti) return;
    var canvas = els.confetti;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var dpr = window.devicePixelRatio || 1;
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colors = [state.settings.accent || "#8ef0c0", "#ffd166", "#ff8fab", "#66d9ff", "#c084fc"];
    var parts = [];
    for (var i = 0; i < 90; i++) {
      parts.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * 0.28 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 7,
        vy: -3 - Math.random() * 5,
        g: 0.13 + Math.random() * 0.1,
        s: 3 + Math.random() * 5,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        c: colors[(Math.random() * colors.length) | 0]
      });
    }
    var start = Date.now();
    var last = start;
    function frame() {
      var now = Date.now();
      var dt = Math.min(2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
        ctx.restore();
      }
      if (now - start < 1700) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(frame);
  }

  // ---------- sheet ----------

  function openSheet(title, content, actions) {
    if (!els.sheet) return;
    els.sheetTitle.textContent = title || "";
    clear(els.sheetBody);
    if (typeof content === "string") {
      var pre = h("pre", "code");
      pre.textContent = content;
      els.sheetBody.appendChild(pre);
    } else if (content) {
      els.sheetBody.appendChild(content);
    }
    clear(els.sheetFoot);
    if (actions && actions.length) {
      for (var i = 0; i < actions.length; i++) {
        (function (a) {
          var b = h("button", "btn " + (a.alt ? "alt" : ""), a.label);
          b.type = "button";
          b.addEventListener("click", function (e) {
            e.preventDefault();
            if (a.fn) a.fn();
          });
          els.sheetFoot.appendChild(b);
        })(actions[i]);
      }
    }
    els.sheet.classList.remove("hidden");
  }

  function closeSheet() {
    if (els.sheet) els.sheet.classList.add("hidden");
  }

  // ---------- panel ----------

  function cssText() {
    return [
      ":host { all: initial; }",
      ":host(.ghosted) .wrap, :host(.ghosted) .bubble, :host(.ghosted) .sheet-wrap { display: none !important; }",
      "* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }",
      ".veil, .warm { position: fixed; inset: 0; pointer-events: none; z-index: 0; }",
      ".veil { background: #000; opacity: var(--dim, 0); }",
      ".warm { background: #ff9a3c; opacity: 0; mix-blend-mode: multiply; }",
      ".warm.on { opacity: .11; }",
      ".wrap { position: fixed; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom, 0px));",
      "  width: var(--panel-w, 390px); max-width: calc(100vw - 12px); font-size: var(--fs, 13px);",
      "  color: var(--fg, #f2f5fb); opacity: var(--opacity, .96); z-index: 2;",
      "  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; pointer-events: auto; }",
      ".panel { position: relative; background: var(--panel-bg, rgba(13,15,22,.97));",
      "  border: 1px solid var(--border, rgba(255,255,255,.13)); border-radius: var(--radius, 16px);",
      "  box-shadow: var(--shadow, 0 18px 60px rgba(0,0,0,.55)); overflow: hidden;",
      "  -webkit-backdrop-filter: blur(var(--blur, 18px)); backdrop-filter: blur(var(--blur, 18px)); }",
      ".panel.noblur { -webkit-backdrop-filter: none; backdrop-filter: none; }",
      ".panel.noshadow { box-shadow: none; }",
      ".panel.rainbow::before { content: ''; position: absolute; inset: -1px; border-radius: inherit; padding: 1px;",
      "  background: conic-gradient(from 210deg, #ff5f6d, #ffc371, #8ef0c0, #6bcbff, #c084fc, #ff5f6d);",
      "  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);",
      "  -webkit-mask-composite: xor; mask-composite: exclude; pointer-events: none; opacity: .9; }",
      ".hdr { display: flex; align-items: center; gap: 7px; padding: 9px 10px 8px; cursor: grab;",
      "  touch-action: none; user-select: none; -webkit-user-select: none;",
      "  background: linear-gradient(180deg, rgba(255,255,255,.055), rgba(255,255,255,0));",
      "  border-bottom: 1px solid var(--border, rgba(255,255,255,.1)); }",
      ".hdr:active { cursor: grabbing; }",
      ".orb { width: 8px; height: 8px; border-radius: 50%; background: var(--accent, #8ef0c0);",
      "  box-shadow: 0 0 12px var(--accent, #8ef0c0); flex: 0 0 auto; }",
      ".brand { font-size: 13px; font-weight: 900; letter-spacing: .16em; text-transform: lowercase; color: var(--fg); }",
      ".ver { font-size: 8px; font-weight: 700; letter-spacing: .06em; color: var(--accent, #8ef0c0);",
      "  background: var(--accent-soft, rgba(142,240,192,.12)); border: 1px solid var(--accent-line, rgba(142,240,192,.25));",
      "  padding: 2px 5px; border-radius: 999px; }",
      ".spacer { flex: 1 1 auto; }",
      ".clock { font-size: 9px; color: var(--sub, #98a1b2); font-variant-numeric: tabular-nums; letter-spacing: .04em; }",
      ".dot { width: 7px; height: 7px; border-radius: 50%; background: #666; flex: 0 0 auto; }",
      ".dot.live { background: #45e08a; box-shadow: 0 0 9px #45e08a; }",
      ".iconbtn { appearance: none; border: 0; background: var(--card, rgba(255,255,255,.06)); color: var(--fg);",
      "  width: 26px; height: 26px; border-radius: 8px; font-size: 15px; line-height: 1; display: inline-flex;",
      "  align-items: center; justify-content: center; padding: 0; }",
      ".hero { padding: 9px 10px 8px; display: flex; flex-direction: column; gap: 6px; }",
      ".status { display: flex; align-items: center; gap: 6px; min-height: 16px; }",
      ".badge { background: var(--accent-soft, rgba(142,240,192,.12)); color: var(--accent, #8ef0c0);",
      "  padding: 2px 6px; border-radius: 999px; font-size: 8px; font-weight: 800; letter-spacing: .08em;",
      "  text-transform: uppercase; white-space: nowrap; max-width: 42%; overflow: hidden; text-overflow: ellipsis; }",
      ".idx, .lvl, .prog { font-size: 9px; color: var(--sub, #98a1b2); letter-spacing: .03em; white-space: nowrap;",
      "  overflow: hidden; text-overflow: ellipsis; }",
      ".lvl { max-width: 34%; }",
      ".instr { color: var(--sub, #98a1b2); font-size: .9em; line-height: 1.32; max-height: 3.2em; overflow: auto; }",
      ".answer { position: relative; white-space: pre-wrap; word-break: break-word; font-size: 1.42em;",
      "  font-weight: 800; line-height: 1.3; background: var(--accent-soft, rgba(142,240,192,.1));",
      "  border: 1px solid var(--accent-line, rgba(142,240,192,.28)); border-radius: 11px;",
      "  padding: 9px 10px; color: var(--answer, #e7fff3); max-height: 9.2em; overflow: auto;",
      "  transition: filter .18s ease, box-shadow .18s ease; }",
      ".answer.large { font-size: 1.72em; }",
      ".answer.glow { box-shadow: 0 0 0 1px var(--accent-line, rgba(142,240,192,.28)),",
      "  0 0 22px var(--accent-soft, rgba(142,240,192,.14)); }",
      ".answer.blurred { filter: blur(9px); user-select: none; -webkit-user-select: none; }",
      ".answer.pop { animation: ansPop .26s ease; }",
      "@keyframes ansPop { 0% { transform: scale(.985); filter: brightness(1.35); } 100% { transform: scale(1); filter: brightness(1); } }",
      ".answer.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 1.2em; }",
      ".note { color: var(--sub, #98a1b2); font-size: .82em; line-height: 1.3; }",
      ".tabs { display: flex; gap: 2px; padding: 0 6px; border-bottom: 1px solid var(--border, rgba(255,255,255,.1)); }",
      ".tab { appearance: none; border: 0; background: transparent; color: var(--sub, #98a1b2);",
      "  font-size: 8px; font-weight: 800; letter-spacing: .08em; padding: 8px 3px 7px; flex: 1 1 0;",
      "  border-bottom: 2px solid transparent; text-transform: uppercase; }",
      ".tab.active { color: var(--fg); border-bottom-color: var(--accent, #8ef0c0); }",
      ".body { max-height: min(44vh, 430px); overflow: auto; overscroll-behavior: contain; padding: 8px 9px 10px;",
      "  display: flex; flex-direction: column; gap: 7px; }",
      ".searchrow { display: flex; gap: 6px; }",
      ".search { width: 100%; appearance: none; border: 1px solid var(--border, rgba(255,255,255,.12));",
      "  background: var(--card, rgba(255,255,255,.05)); color: var(--fg); border-radius: 8px;",
      "  padding: 7px 9px; font-size: 11px; outline: none; }",
      ".search::placeholder { color: var(--sub, #98a1b2); }",
      "details.group { border: 1px solid var(--border, rgba(255,255,255,.09)); border-radius: 10px;",
      "  background: var(--card, rgba(255,255,255,.035)); overflow: hidden; flex: 0 0 auto; }",
      "details.group > summary { list-style: none; cursor: pointer; padding: 8px 9px; font-size: 9px;",
      "  font-weight: 900; letter-spacing: .1em; text-transform: uppercase; color: var(--accent, #8ef0c0);",
      "  display: flex; align-items: center; justify-content: space-between; }",
      "details.group > summary::-webkit-details-marker { display: none; }",
      "details.group > summary::after { content: '+'; font-size: 13px; color: var(--sub); }",
      "details.group[open] > summary::after { content: '-'; }",
      ".item { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-top: 1px solid var(--border, rgba(255,255,255,.07)); flex: 0 0 auto; }",
      ".item.hide { display: none; }",
      ".txt { min-width: 0; flex: 1 1 auto; }",
      ".lbl { font-size: .92em; font-weight: 700; line-height: 1.2; }",
      ".desc { font-size: .74em; color: var(--sub, #98a1b2); line-height: 1.25; margin-top: 1px; }",
      ".ctl { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }",
      ".switch { position: relative; width: 38px; height: 22px; display: inline-block; flex: 0 0 auto; }",
      ".switch input { position: absolute; opacity: 0; width: 0; height: 0; }",
      ".switch span { position: absolute; inset: 0; border-radius: 999px; background: rgba(255,255,255,.14);",
      "  border: 1px solid var(--border, rgba(255,255,255,.16)); transition: background .16s ease; }",
      ".switch span::after { content: ''; position: absolute; width: 16px; height: 16px; border-radius: 50%;",
      "  background: #e9edf5; top: 2px; left: 2px; transition: transform .16s ease; }",
      ".switch input:checked + span { background: var(--accent, #8ef0c0); }",
      ".switch input:checked + span::after { transform: translateX(16px); background: #10141a; }",
      "select { appearance: none; background: var(--card, rgba(255,255,255,.07)); color: var(--fg);",
      "  border: 1px solid var(--border, rgba(255,255,255,.14)); border-radius: 7px; padding: 5px 22px 5px 7px;",
      "  font-size: 10px; max-width: 118px; }",
      "input[type=number], input[type=text] { appearance: none; background: var(--card, rgba(255,255,255,.07));",
      "  color: var(--fg); border: 1px solid var(--border, rgba(255,255,255,.14)); border-radius: 7px;",
      "  padding: 5px 7px; font-size: 10px; width: 82px; outline: none; }",
      "input[type=range] { width: 100%; accent-color: var(--accent, #8ef0c0); height: 18px; }",
      ".item.range { display: block; }",
      ".rangeTop { display: flex; align-items: center; gap: 8px; }",
      ".val { margin-left: auto; font-size: 9px; font-weight: 800; color: var(--accent, #8ef0c0);",
      "  background: var(--accent-soft, rgba(142,240,192,.1)); padding: 2px 6px; border-radius: 999px; }",
      ".btn { appearance: none; border: 0; border-radius: 9px; padding: 9px 10px; font-size: 10px;",
      "  font-weight: 900; letter-spacing: .05em; background: var(--accent, #8ef0c0); color: #07110c;",
      "  touch-action: manipulation; flex: 1 1 0; min-width: 0; }",
      ".btn.alt { background: var(--card, rgba(255,255,255,.07)); color: var(--fg);",
      "  border: 1px solid var(--border, rgba(255,255,255,.14)); }",
      ".btn.warn { background: #ff6b6b; color: #210606; }",
      ".btn.on { background: #ffd166; color: #1c1503; }",
      ".btn:active { transform: translateY(1px) scale(.995); }",
      ".btnrow { display: flex; gap: 6px; padding: 7px 9px; border-top: 1px solid var(--border, rgba(255,255,255,.07)); }",
      ".foot { display: flex; gap: 6px; padding: 8px; border-top: 1px solid var(--border, rgba(255,255,255,.12));",
      "  background: rgba(0,0,0,.12); }",
      ".foot .btn { padding: 10px 8px; }",
      ".info { display: flex; gap: 8px; padding: 6px 9px; border-top: 1px solid var(--border, rgba(255,255,255,.07)); font-size: 10px; flex: 0 0 auto; }",
      ".info .k { color: var(--sub, #98a1b2); flex: 0 0 auto; }",
      ".info .v { margin-left: auto; text-align: right; color: var(--fg); word-break: break-all; }",
      ".log { max-height: 96px; overflow: auto; padding: 6px 9px; display: flex; flex-direction: column; gap: 3px;",
      "  border-top: 1px solid var(--border, rgba(255,255,255,.07)); font-family: ui-monospace, monospace; font-size: 8px; }",
      ".log .row { color: var(--sub, #98a1b2); }",
      ".log .row b { color: var(--accent, #8ef0c0); font-weight: 700; }",
      ".bubble { position: fixed; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px));",
      "  width: var(--bubble, 52px); height: var(--bubble, 52px); border-radius: 50%; border: 1px solid rgba(0,0,0,.2);",
      "  background: radial-gradient(circle at 32% 28%, #ffffff, var(--accent, #8ef0c0) 42%, var(--accent2, #66d9ff));",
      "  color: #07110c; display: flex; align-items: center; justify-content: center; font-weight: 900;",
      "  font-size: calc(var(--bubble, 52px) * .34); letter-spacing: .02em; z-index: 2;",
      "  box-shadow: 0 10px 30px rgba(0,0,0,.5), 0 0 0 5px rgba(255,255,255,.05);",
      "  animation: pulse 2.8s ease-in-out infinite; pointer-events: auto; }",
      "@keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.035); } }",
      ".toast { position: fixed; left: 50%; top: calc(10px + env(safe-area-inset-top, 0px)); transform: translate(-50%, -12px);",
      "  background: rgba(10,12,16,.96); color: #fff; border: 1px solid var(--accent-line, rgba(142,240,192,.3));",
      "  padding: 7px 11px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .03em;",
      "  opacity: 0; pointer-events: none; transition: opacity .16s ease, transform .16s ease; z-index: 6; max-width: 80vw; }",
      ".toast.show { opacity: 1; transform: translate(-50%, 0); }",
      ".sheet-wrap { position: fixed; inset: 0; background: rgba(0,0,0,.58); z-index: 5; display: flex;",
      "  align-items: flex-end; padding: 10px; pointer-events: auto; }",
      ".sheet { width: 100%; max-height: 82vh; background: var(--panel-bg, rgba(13,15,22,.98));",
      "  border: 1px solid var(--border, rgba(255,255,255,.14)); border-radius: var(--radius, 16px);",
      "  display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 70px rgba(0,0,0,.6); }",
      ".sheet-hdr { display: flex; align-items: center; gap: 8px; padding: 10px 12px;",
      "  border-bottom: 1px solid var(--border, rgba(255,255,255,.1)); }",
      ".sheet-title { font-size: 12px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }",
      ".sheet-body { padding: 10px 12px; overflow: auto; font-size: 11px; line-height: 1.4; }",
      ".sheet-body pre.code { white-space: pre-wrap; word-break: break-word; font-size: 9px;",
      "  font-family: ui-monospace, monospace; color: var(--fg); margin: 0; }",
      ".sheet-body .row { display: flex; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--border, rgba(255,255,255,.07)); }",
      ".sheet-body .row .n { color: var(--accent); font-weight: 800; min-width: 22px; }",
      ".sheet-body .row .t { color: var(--sub); font-size: 9px; }",
      ".sheet-body .row .a { font-weight: 700; white-space: pre-wrap; word-break: break-word; }",
      ".sheet-foot { display: flex; gap: 6px; padding: 9px 12px; border-top: 1px solid var(--border, rgba(255,255,255,.1)); }",
      ".confetti { position: fixed; inset: 0; pointer-events: none; z-index: 7; }",
      ".hidden { display: none !important; }",
      ".gone { display: none !important; }",
      ".noanim * { transition: none !important; animation: none !important; }",
      ".compact .instr, .compact .note { display: none; }",
      ".compact .body { max-height: min(56vh, 520px); }",
      ".compact .answer { max-height: 6.4em; }",
      ".minimal .ver, .minimal .clock, .minimal .note, .minimal .prog { display: none !important; }",
      ".contrast { --border: rgba(255,255,255,.32) !important; }",
      ".solid .panel { background: #12151d; -webkit-backdrop-filter: none; backdrop-filter: none; }",
      ".ansmono .answer { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }",
      ".hiddenp { display: none !important; }"
    ].join("\n");
  }

  function buildPanel() {
    host = document.createElement("div");
    host.id = HOST_ID;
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
    css.textContent = cssText();
    root.appendChild(css);

    var veil = h("div", "veil");
    var warm = h("div", "warm");
    root.appendChild(veil);
    root.appendChild(warm);

    var wrap = h("div", "wrap");
    root.appendChild(wrap);

    var panel = h("div", "panel");
    wrap.appendChild(panel);

    var hdr = h("div", "hdr");
    hdr.innerHTML =
      '<span class="orb" data-role="orb"></span>' +
      '<span class="brand">anton</span>' +
      '<span class="ver" data-role="ver">v' + VERSION + '</span>' +
      '<span class="spacer"></span>' +
      '<span class="clock" data-role="clock"></span>' +
      '<span class="dot" data-role="dot"></span>' +
      '<button class="iconbtn" data-role="min" aria-label="Collapse">-</button>';
    panel.appendChild(hdr);

    var hero = h("div", "hero");
    hero.innerHTML =
      '<div class="status">' +
      '<span class="badge" data-role="trainer">WAITING</span>' +
      '<span class="idx" data-role="index"></span>' +
      '<span class="lvl" data-role="level"></span>' +
      '<span class="spacer"></span>' +
      '<span class="prog" data-role="prog"></span>' +
      '</div>' +
      '<div class="instr" data-role="instr"></div>' +
      '<div class="answer" data-role="answer">Open a lesson...</div>' +
      '<div class="note" data-role="note"></div>';
    panel.appendChild(hero);

    var tabs = h("div", "tabs");
    var tabDefs = [
      ["lesson", "LESSON"], ["games", "GAMES"], ["tools", "TOOLS"], ["style", "STYLE"], ["more", "MORE"]
    ];
    for (var ti = 0; ti < tabDefs.length; ti++) {
      (function (id, label) {
        var b = h("button", "tab", label);
        b.type = "button";
        b.setAttribute("data-tab", id);
        b.addEventListener("click", function (e) {
          e.preventDefault();
          state.tab = id;
          storeSet(TAB_KEY, id);
          renderTab();
        });
        tabs.appendChild(b);
      })(tabDefs[ti][0], tabDefs[ti][1]);
    }
    panel.appendChild(tabs);

    var body = h("div", "body");
    panel.appendChild(body);

    var foot = h("div", "foot");
    foot.innerHTML =
      '<button class="btn" data-role="win">WIN</button>' +
      '<button class="btn alt" data-role="slow">SLOW</button>' +
      '<button class="btn alt" data-role="auto">AUTO</button>' +
      '<button class="btn alt" data-role="zero">ZERO</button>';
    panel.appendChild(foot);

    var bubble = h("button", "bubble hidden", state.settings.bubbleLabel || "a");
    bubble.type = "button";
    bubble.setAttribute("data-role", "bubble");
    root.appendChild(bubble);

    var toastEl = h("div", "toast");
    root.appendChild(toastEl);

    var sheet = h("div", "sheet-wrap hidden");
    sheet.innerHTML =
      '<div class="sheet">' +
      '<div class="sheet-hdr"><span class="sheet-title" data-role="sheetTitle"></span><span class="spacer"></span>' +
      '<button class="iconbtn" data-role="sheetClose">x</button></div>' +
      '<div class="sheet-body" data-role="sheetBody"></div>' +
      '<div class="sheet-foot" data-role="sheetFoot"></div>' +
      '</div>';
    root.appendChild(sheet);

    var confetti = h("canvas", "confetti");
    root.appendChild(confetti);

    els.wrap = wrap;
    els.panel = panel;
    els.hdr = hdr;
    els.body = body;
    els.bubble = bubble;
    els.toast = toastEl;
    els.sheet = sheet;
    els.sheetTitle = sheet.querySelector('[data-role="sheetTitle"]');
    els.sheetBody = sheet.querySelector('[data-role="sheetBody"]');
    els.sheetFoot = sheet.querySelector('[data-role="sheetFoot"]');
    els.confetti = confetti;
    els.veil = veil;
    els.warm = warm;
    els.orb = byRole("orb");
    els.ver = byRole("ver");
    els.clock = byRole("clock");
    els.dot = byRole("dot");
    els.trainer = byRole("trainer");
    els.index = byRole("index");
    els.level = byRole("level");
    els.prog = byRole("prog");
    els.instr = byRole("instr");
    els.answer = byRole("answer");
    els.note = byRole("note");
    els.win = byRole("win");
    els.slow = byRole("slow");
    els.auto = byRole("auto");
    els.zero = byRole("zero");

    // The app's own page swipe listens on body. Stop touch/mouse starts inside
    // the panel so dragging never flips a page, while the controls still fire.
    var shield = function (e) { e.stopPropagation(); };
    ["touchstart", "touchend", "mousedown"].forEach(function (name) {
      host.addEventListener(name, shield, false);
    });

    on(byRole("min"), "click", function (e) {
      e.preventDefault();
      setCollapsed(true);
    });
    var bubbleHold = null;
    var bubbleHeld = false;
    on(bubble, "pointerdown", function (e) {
      bubbleHeld = false;
      if (!state.settings.panicGesture) return;
      bubbleHold = setTimeout(function () {
        bubbleHold = null;
        bubbleHeld = true;
        state.settings.ghost = true;
        applyVisibility();
        toast("hidden - triple-tap to restore");
        nativeHaptic("warning");
      }, 800);
    });
    on(bubble, "pointerup", function () {
      if (bubbleHold) clearTimeout(bubbleHold);
      bubbleHold = null;
    });
    on(bubble, "pointercancel", function () {
      if (bubbleHold) clearTimeout(bubbleHold);
      bubbleHold = null;
    });
    on(bubble, "click", function (e) {
      e.preventDefault();
      if (bubbleHeld) {
        bubbleHeld = false;
        return;
      }
      setCollapsed(false);
    });
    on(byRole("sheetClose"), "click", function (e) {
      e.preventDefault();
      closeSheet();
    });
    on(sheet, "click", function (e) {
      if (e.target === sheet) closeSheet();
    });
    on(els.orb, "dblclick", function (e) {
      e.preventDefault();
      if (state.settings.panicGesture) {
        state.settings.ghost = true;
        applyVisibility();
        toast("triple-tap anywhere to restore");
      }
    });

    on(els.answer, "click", function (e) {
      if (state.settings.privacyBlur && Date.now() > state.answerRevealUntil) {
        state.answerRevealUntil = Date.now() + 6000;
        paintAnswerStyle();
        return;
      }
      if (state.settings.tapCopy && state.info && state.info.answer) {
        copyText(state.info.answer);
      }
    });

    on(els.win, "click", function (e) {
      e.preventDefault();
      doWin();
    });
    on(els.slow, "click", function (e) {
      e.preventDefault();
      toggleSlow();
    });
    on(els.auto, "click", function (e) {
      e.preventDefault();
      state.settings.autoTap = !state.settings.autoTap;
      if (!state.settings.autoTap) {
        state.settings.autoSolve = false;
        clearAutoTimers();
      }
      saveSettings();
      dlog("autoTap", state.settings.autoTap);
      paintFooter();
      syncControls();
      if (state.settings.autoTap && state.lp && state.slide && state.info) {
        scheduleAuto(state.lp, state.slide, state.info);
      }
    });
    on(els.zero, "click", function (e) {
      e.preventDefault();
      toggleZeroScores();
    });

    var drag = null;
    on(hdr, "pointerdown", function (e) {
      if (e.target.closest("button") || e.target.closest("input") || e.target.closest("select")) return;
      if (state.settings.lockPosition) return;
      var rect = wrap.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
      wrap.style.left = rect.left + "px";
      wrap.style.top = rect.top + "px";
      wrap.style.right = "auto";
      wrap.style.bottom = "auto";
      try { hdr.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    on(hdr, "pointermove", function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      var maxLeft = Math.max(0, window.innerWidth - wrap.offsetWidth - 6);
      var maxTop = Math.max(0, window.innerHeight - wrap.offsetHeight - 6);
      wrap.style.left = Math.min(maxLeft, Math.max(6, drag.left + dx)) + "px";
      wrap.style.top = Math.min(maxTop, Math.max(6, drag.top + dy)) + "px";
      e.preventDefault();
    });
    var endDrag = function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      drag = null;
      var rect = wrap.getBoundingClientRect();
      storeSet(POS_KEY, JSON.stringify({
        left: Math.round(rect.left), top: Math.round(rect.top), right: false
      }));
      e.preventDefault();
    };
    on(hdr, "pointerup", endDrag);
    on(hdr, "pointercancel", endDrag);

    var saved = loadJson(POS_KEY, null);
    if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
      wrap.style.left = saved.left + "px";
      wrap.style.top = saved.top + "px";
      wrap.style.right = "auto";
      wrap.style.bottom = "auto";
    }

    var reanchor = function () {
      if (!host.isConnected) (document.documentElement || document.body).appendChild(host);
    };
    reanchor();
    setInterval(reanchor, 1500);

    state.collapsed = storeGet(COLLAPSE_KEY) === "1";
    state.tab = storeGet(TAB_KEY) || "lesson";
    if (!/^(lesson|games|tools|style|more)$/.test(state.tab)) state.tab = "lesson";
  }

  // ---------- settings application ----------

  function applySettings() {
    var s = state.settings;
    var theme = THEMES[s.theme] || THEMES.midnight;
    var accent = s.accent || "#8ef0c0";
    host.style.setProperty("--panel-bg", s.reduceTransparency ? "#12151d" : theme.bg);
    host.style.setProperty("--card", theme.card);
    host.style.setProperty("--fg", theme.fg);
    host.style.setProperty("--sub", theme.sub);
    host.style.setProperty("--border", theme.border);
    host.style.setProperty("--accent", accent);
    host.style.setProperty("--accent2", theme.accent2 || "#66d9ff");
    host.style.setProperty("--accent-soft", rgba(accent, 0.12));
    host.style.setProperty("--accent-line", rgba(accent, 0.3));
    host.style.setProperty("--answer", theme.fg);
    host.style.setProperty("--opacity", String(Math.max(0.55, Math.min(1, s.opacity / 100))));
    host.style.setProperty("--panel-w", s.width + "px");
    host.style.setProperty("--radius", s.radius + "px");
    host.style.setProperty("--fs", s.fontSize + "px");
    host.style.setProperty("--bubble", s.bubbleSize + "px");
    host.style.setProperty("--dim", String(Math.max(0, Math.min(0.7, s.dim / 100))));
    host.style.setProperty("--blur", s.blur ? "18px" : "0px");
    host.style.setProperty("--shadow", s.shadow ? "0 18px 60px rgba(0,0,0,.55)" : "none");

    els.panel.classList.toggle("rainbow", !!s.rainbow);
    els.panel.classList.toggle("noblur", !s.blur || !!s.reduceTransparency);
    els.panel.classList.toggle("noshadow", !s.shadow);
    els.wrap.classList.toggle("noanim", !s.animations);
    els.wrap.classList.toggle("compact", !!s.compact);
    els.wrap.classList.toggle("minimal", !!s.streamMinimal);
    els.wrap.classList.toggle("contrast", !!s.contrast);
    els.wrap.classList.toggle("solid", !!s.reduceTransparency);
    els.wrap.classList.toggle("ansmono", !!s.answerMono);
    els.warm.classList.toggle("on", !!s.warm);
    els.bubble.textContent = s.bubbleLabel || "a";
    els.bubble.style.width = s.bubbleSize + "px";
    els.bubble.style.height = s.bubbleSize + "px";

    els.instr.style.display = s.showInstr ? "" : "none";
    els.note.style.display = s.showNote ? "" : "none";
    els.index.style.display = s.showProgress ? "" : "none";
    els.prog.style.display = s.showProgress ? "" : "none";
    els.level.style.display = s.showLevelTitle ? "" : "none";
    els.trainer.style.display = s.showTrainer ? "" : "none";
    els.clock.style.display = s.showClock ? "" : "none";
    els.ver.style.display = s.showVersion ? "" : "none";
    var foot = els.panel.querySelector(".foot");
    if (foot) foot.style.display = s.showFooter ? "" : "none";

    paintAnswerStyle();
    paintFooter();
    applyVisibility();
    clampPanel();
    nativeChrome();
    nativeWake();
    if (state.game) applyGameSettings(state.game);
    dlog("apply");
  }

  function paintAnswerStyle() {
    if (!els.answer) return;
    var s = state.settings;
    var blob = els.answer;
    blob.classList.toggle("large", !!s.largeAnswer);
    blob.classList.toggle("glow", !!s.answerGlow);
    blob.classList.toggle("mono", !!s.answerMono);
    var blur = !!s.privacyBlur && Date.now() > state.answerRevealUntil;
    blob.classList.toggle("blurred", blur);
  }

  function paintFooter() {
    if (!els.auto) return;
    els.auto.classList.toggle("on", !!state.settings.autoTap);
    els.auto.textContent = state.settings.autoTap ? "AUTO ON" : "AUTO";
    els.slow.textContent = state.slow.running ? "STOP" : "SLOW";
    els.slow.classList.toggle("on", !!state.slow.running);
    if (els.zero) {
      els.zero.textContent = state.settings.zeroScores ? "ZERO ON" : "ZERO";
      els.zero.classList.toggle("on", !!state.settings.zeroScores);
    }
  }

  function setCollapsed(v) {
    state.collapsed = !!v;
    storeSet(COLLAPSE_KEY, state.collapsed ? "1" : "0");
    applyVisibility();
  }

  function applyVisibility() {
    if (!els.wrap || !els.bubble) return;
    var s = state.settings;
    var gone = !!s.ghost || (!!s.streamProof && (state.captured || state.nativeCapture)) || !!state.backgroundHidden;
    host.classList.toggle("ghosted", gone);
    els.wrap.classList.toggle("gone", gone || state.collapsed);
    els.bubble.classList.toggle("gone", gone || !state.collapsed);
    if (!gone && !state.collapsed) els.bubble.classList.add("hidden");
    if (gone || state.collapsed) els.bubble.classList.remove("hidden");
  }

  function syncControls() {
    if (!root) return;
    var nodes = root.querySelectorAll("[data-key]");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var key = n.getAttribute("data-key");
      if (!key || !(key in state.settings)) continue;
      var v = state.settings[key];
      if (n.type === "checkbox") n.checked = !!v;
      else n.value = v;
      var out = root.querySelector('[data-val-for="' + key + '"]');
      if (out) out.textContent = n.getAttribute("data-format") === "pct" ? (v + "%") : String(v);
    }
  }

  function setSetting(key, value) {
    state.settings[key] = value;
    saveSettings();
    applySettings();
    syncControls();
    dlog("set", key + "=" + String(value));
  }

  function clampPanel() {
    if (!els.wrap) return;
    var rect = els.wrap.getBoundingClientRect();
    if (rect.width > window.innerWidth - 8) {
      els.wrap.style.maxWidth = (window.innerWidth - 8) + "px";
    }
    if (els.wrap.style.left && els.wrap.style.left !== "auto") {
      var maxLeft = Math.max(0, window.innerWidth - els.wrap.offsetWidth - 4);
      var maxTop = Math.max(0, window.innerHeight - els.wrap.offsetHeight - 4);
      var left = Math.min(maxLeft, Math.max(4, parseFloat(els.wrap.style.left) || 0));
      var top = Math.min(maxTop, Math.max(4, parseFloat(els.wrap.style.top) || 0));
      els.wrap.style.left = left + "px";
      els.wrap.style.top = top + "px";
    }
  }

  // ---------- control factory ----------

  function addGroup(parent, title) {
    var d = document.createElement("details");
    d.className = "group";
    d.open = true;
    var sum = document.createElement("summary");
    sum.textContent = title;
    d.appendChild(sum);
    parent.appendChild(d);
    return d;
  }

  function searchText(label, desc) {
    return String((label || "") + " " + (desc || "")).toLowerCase();
  }

  function addToggle(parent, key, label, desc, onChange) {
    var row = h("div", "item");
    row.setAttribute("data-search", searchText(label, desc));
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    if (desc) txt.appendChild(h("div", "desc", desc));
    var ctl = h("div", "ctl");
    var lab = h("label", "switch");
    var input = document.createElement("input");
    input.type = "checkbox";
    input.checked = !!state.settings[key];
    input.setAttribute("data-key", key);
    lab.appendChild(input);
    lab.appendChild(h("span"));
    ctl.appendChild(lab);
    row.appendChild(txt);
    row.appendChild(ctl);
    input.addEventListener("change", function () {
      state.settings[key] = input.checked;
      saveSettings();
      applySettings();
      if (key === "autoTap" || key === "autoAdvance" || key === "autoSolve") {
        clearAutoTimers();
        var armed = state.settings.autoTap || state.settings.autoAdvance || state.settings.autoSolve;
        if (armed && state.lp && state.slide && state.info) {
          scheduleAuto(state.lp, state.slide, state.info);
        }
      }
      if (onChange) onChange(input.checked);
      dlog("toggle", key + "=" + input.checked);
    });
    parent.appendChild(row);
    return input;
  }

  function addSelect(parent, key, label, desc, options, onChange) {
    var row = h("div", "item");
    row.setAttribute("data-search", searchText(label, desc));
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    if (desc) txt.appendChild(h("div", "desc", desc));
    var ctl = h("div", "ctl");
    var sel = document.createElement("select");
    sel.setAttribute("data-key", key);
    for (var i = 0; i < options.length; i++) {
      var opt = document.createElement("option");
      opt.value = String(options[i].value);
      opt.textContent = options[i].label;
      if (String(state.settings[key]) === String(options[i].value)) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", function () {
      var raw = sel.value;
      var val = raw;
      if (typeof DEFAULTS[key] === "number") val = Number(raw);
      state.settings[key] = val;
      saveSettings();
      applySettings();
      if (onChange) onChange(val);
      dlog("select", key + "=" + val);
    });
    ctl.appendChild(sel);
    row.appendChild(txt);
    row.appendChild(ctl);
    parent.appendChild(row);
    return sel;
  }

  function addRange(parent, key, label, desc, min, max, step, format) {
    var row = h("div", "item range");
    row.setAttribute("data-search", searchText(label, desc));
    var top = h("div", "rangeTop");
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    var val = h("span", "val", format ? format(state.settings[key]) : String(state.settings[key]));
    val.setAttribute("data-val-for", key);
    top.appendChild(txt);
    top.appendChild(val);
    row.appendChild(top);
    if (desc) row.appendChild(h("div", "desc", desc));
    var input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(state.settings[key]);
    input.setAttribute("data-key", key);
    input.addEventListener("input", function () {
      var n = Number(input.value);
      if (isNaN(n)) return;
      state.settings[key] = n;
      val.textContent = format ? format(n) : String(n);
      saveSettings();
      applySettings();
    });
    row.appendChild(input);
    parent.appendChild(row);
    return input;
  }

  function addButton(parent, label, desc, fn, tone) {
    var row = h("div", "item");
    row.setAttribute("data-search", searchText(label, desc));
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    if (desc) txt.appendChild(h("div", "desc", desc));
    var ctl = h("div", "ctl");
    var b = h("button", "btn " + (tone || ""), "RUN");
    b.type = "button";
    b.addEventListener("click", function (e) {
      e.preventDefault();
      try { fn(); } catch (err) { toast("action failed"); dlog("error", String(err && err.message || err)); }
    });
    ctl.appendChild(b);
    row.appendChild(txt);
    row.appendChild(ctl);
    parent.appendChild(row);
    return b;
  }

  function addInfo(parent, label, value) {
    var row = h("div", "info");
    row.setAttribute("data-search", String(label).toLowerCase());
    row.appendChild(h("span", "k", label));
    var v = h("span", "v", value == null ? "" : String(value));
    row.appendChild(v);
    parent.appendChild(row);
    return v;
  }

  function addNumber(parent, key, label, desc, placeholder, onChange) {
    var row = h("div", "item");
    row.setAttribute("data-search", searchText(label, desc));
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    if (desc) txt.appendChild(h("div", "desc", desc));
    var ctl = h("div", "ctl");
    var input = document.createElement("input");
    input.type = "number";
    input.setAttribute("inputmode", "decimal");
    input.placeholder = placeholder || "";
    input.value = state.settings[key] == null ? "" : state.settings[key];
    input.setAttribute("data-key", key);
    input.addEventListener("change", function () {
      state.settings[key] = input.value;
      saveSettings();
      applySettings();
      if (onChange) onChange(input.value);
    });
    ctl.appendChild(input);
    row.appendChild(txt);
    row.appendChild(ctl);
    parent.appendChild(row);
    return input;
  }

  function addText(parent, key, label, desc, placeholder, onChange) {
    var row = h("div", "item");
    row.setAttribute("data-search", searchText(label, desc));
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    if (desc) txt.appendChild(h("div", "desc", desc));
    var ctl = h("div", "ctl");
    var input = document.createElement("input");
    input.type = "text";
    input.placeholder = placeholder || "";
    input.value = state.settings[key] == null ? "" : state.settings[key];
    input.setAttribute("data-key", key);
    input.addEventListener("change", function () {
      state.settings[key] = input.value;
      saveSettings();
      applySettings();
      if (onChange) onChange(input.value);
    });
    ctl.appendChild(input);
    row.appendChild(txt);
    row.appendChild(ctl);
    parent.appendChild(row);
    return input;
  }

  function addStatic(parent, label, desc) {
    var row = h("div", "item");
    row.setAttribute("data-search", searchText(label, desc));
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", label));
    if (desc) txt.appendChild(h("div", "desc", desc));
    row.appendChild(txt);
    parent.appendChild(row);
    return row;
  }

  // ---------- tab rendering ----------

  function renderTab() {
    if (!els.body) return;
    clear(els.body);
    state.lessonRefs = null;
    state.gameRefs = null;
    state.nativeRefs = null;
    var tabs = root.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-tab") === state.tab);
    }
    var searchRow = h("div", "searchrow");
    var input = document.createElement("input");
    input.type = "search";
    input.className = "search";
    input.placeholder = "search 100+ controls...";
    input.value = state.query;
    input.addEventListener("input", function () {
      state.query = input.value;
      filterBody();
    });
    searchRow.appendChild(input);
    els.body.appendChild(searchRow);

    if (state.tab === "lesson") renderLesson();
    else if (state.tab === "games") renderGames();
    else if (state.tab === "tools") renderTools();
    else if (state.tab === "style") renderStyle();
    else renderMore();

    filterBody();
    dlog("tab", state.tab);
  }

  function filterBody() {
    if (!els.body) return;
    var q = String(state.query || "").toLowerCase().trim();
    var items = els.body.querySelectorAll(".item, .info");
    for (var i = 0; i < items.length; i++) {
      var hay = items[i].getAttribute("data-search") || "";
      items[i].classList.toggle("hide", !!q && hay.indexOf(q) === -1);
    }
    var groups = els.body.querySelectorAll("details.group");
    for (var g = 0; g < groups.length; g++) {
      var visible = groups[g].querySelector(".item:not(.hide), .info:not(.hide)");
      groups[g].style.display = visible ? "" : "none";
    }
  }

  function renderLesson() {
    var refs = state.lessonRefs = {};

    var solve = addGroup(els.body, "Solve");
    addToggle(solve, "autoTap", "Auto Tap", "Press the correct buttons when a slide appears.");
    addToggle(solve, "autoAdvance", "Auto Advance", "Press continue/next after the answer lands.");
    addToggle(solve, "autoSolve", "Auto Solve", "Auto tap + auto advance together.");
    addToggle(solve, "solutionButton", "Solution Fallback", "Use the app's own solve button on drag tasks.");
    addRange(solve, "tapDelay", "Tap Delay", "Wait before the first tap.", 0, 2000, 50, function (v) { return v + "ms"; });
    addRange(solve, "tapRetries", "Tap Retries", "Retry if the app has not moved on.", 0, 8, 1, function (v) { return v + "x"; });
    addRange(solve, "advanceDelay", "Advance Delay", "Wait before pressing continue.", 0, 3000, 50, function (v) { return v + "ms"; });
    addToggle(solve, "hideWrong", "Hide Wrong Buttons", "Fade every option that is not correct.");
    addToggle(solve, "highlightCorrect", "Highlight Correct", "Glow the correct buttons on the page.");

    var view = addGroup(els.body, "Answer View");
    addToggle(view, "showInstr", "Show Instruction", "The task text above the answer.");
    addToggle(view, "showNote", "Show Hint", "Small hint under the answer.");
    addToggle(view, "showTrainer", "Show Trainer", "Trainer id badge in the status row.");
    addToggle(view, "showProgress", "Show Progress", "Green/total on the status row.");
    addToggle(view, "showLevelTitle", "Show Level Title", "Level name next to the slide index.");
    addToggle(view, "largeAnswer", "Large Answer", "Bigger answer text.");
    addToggle(view, "answerGlow", "Answer Glow", "Soft glow around the answer card.");
    addToggle(view, "answerMono", "Monospace Answer", "Fixed-width answer, good for maths.");
    addToggle(view, "privacyBlur", "Privacy Blur", "Blur the answer until you tap it.");
    addToggle(view, "autoScroll", "Reset Answer Scroll", "Scroll the answer back to the top.");
    addToggle(view, "tapCopy", "Tap To Copy", "Tap the answer card to copy it.");
    addToggle(view, "pulseAnswer", "Answer Pulse", "Tiny scale/fade when a new answer lands.");
    addToggle(view, "showStats", "Show Session Stats", "Slides, taps and wins in the live card.");
    addToggle(view, "hapticAnswer", "Haptic On Slide", "A tap when a new answer lands.");
    addToggle(view, "toastSlide", "Slide Toast", "Small toast when the slide changes.");

    var pace = addGroup(els.body, "Pacing");
    addToggle(pace, "slowRealistic", "Realistic Mode", "Advance through the slides instead of one bar fill.");
    addRange(pace, "slowSeconds", "Seconds Per Task", "Time spent on each task in slow mode.", 0.1, 15, 0.1, function (v) { return Number(v).toFixed(1) + "s"; });
    addButton(pace, "Win Level", "Instant green bar + finish.", doWin, "");
    addButton(pace, "Slow Complete", "Finish at the configured pace.", toggleSlow, "alt");
    addButton(pace, "Copy Answer", "Copy the answer on screen.", copyCurrentAnswer, "alt");
    addButton(pace, "Speak Answer", "Read the answer with the system voice.", speakCurrentAnswer, "alt");
    addButton(pace, "All Answers", "Every slide's answer in one sheet.", showAnswersSheet, "alt");
    addButton(pace, "Copy All", "Copy every slide's answer.", copyAllAnswers, "alt");

    var live = addGroup(els.body, "Live");
    refs.mode = addInfo(live, "Mode", "waiting");
    refs.trainer = addInfo(live, "Trainer", "-");
    refs.slide = addInfo(live, "Slide", "-");
    refs.progress = addInfo(live, "Progress", "-");
    refs.eta = addInfo(live, "Slow ETA", "-");
    refs.next = addInfo(live, "Next", "-");
    refs.stats = addInfo(live, "Session", "-");
    refreshLesson();
  }

  function renderStyle() {
    var theme = addGroup(els.body, "Theme");
    addSelect(theme, "theme", "Theme", "Panel colour pack.", [
      { value: "midnight", label: "Midnight" },
      { value: "aurora", label: "Aurora" },
      { value: "candy", label: "Candy" },
      { value: "sunset", label: "Sunset" },
      { value: "ocean", label: "Ocean" },
      { value: "mono", label: "Mono" }
    ]);
    addSwatches(theme);
    addToggle(theme, "rainbow", "Rainbow Border", "A conic gradient around the panel.");

    var size = addGroup(els.body, "Panel");
    addRange(size, "width", "Width", "Panel width in pixels.", 300, 460, 2, function (v) { return v + "px"; });
    addRange(size, "opacity", "Opacity", "Whole-panel transparency.", 55, 100, 1, function (v) { return v + "%"; });
    addRange(size, "radius", "Corner Radius", "How round the panel is.", 8, 28, 1, function (v) { return v + "px"; });
    addRange(size, "fontSize", "Font Size", "Base text size.", 11, 17, 0.5, function (v) { return v + "px"; });
    addRange(size, "bubbleSize", "Bubble Size", "Floating 'a' button size.", 40, 72, 1, function (v) { return v + "px"; });
    addSelect(size, "bubbleLabel", "Bubble Label", "What the floating bubble says.", [
      { value: "a", label: "a" },
      { value: "A", label: "A" },
      { value: "AC", label: "AC" },
      { value: "*", label: "*" }
    ]);
    addToggle(size, "compact", "Compact Panel", "Hide instruction and hint, more list space.");
    addToggle(size, "showFooter", "Action Bar", "Show the WIN / SLOW / AUTO footer.");
    addToggle(size, "blur", "Glass Blur", "Backdrop blur behind the panel.");
    addToggle(size, "shadow", "Drop Shadow", "Shadow under the panel.");
    addToggle(size, "animations", "Animations", "Transitions and pulse effects.");
    addToggle(size, "lockPosition", "Lock Position", "Stop the header from dragging the panel.");

    var fx = addGroup(els.body, "Effects");
    addRange(fx, "dim", "Dim Page", "Darken the page behind the panel.", 0, 70, 1, function (v) { return v + "%"; });
    addToggle(fx, "warm", "Warm Tint", "Warm overlay for late sessions.");
    addToggle(fx, "contrast", "High Contrast", "Brighter borders and text.");
    addToggle(fx, "reduceTransparency", "Solid Panel", "No blur, opaque background.");
    addToggle(fx, "showClock", "Clock", "Current time in the header.");
    addToggle(fx, "showVersion", "Version Pill", "Version next to the anton wordmark.");
    addButton(fx, "Reset Position", "Dock the panel bottom-right.", resetPosition, "alt");
    addButton(fx, "Reset Style", "Restore all visual defaults.", resetStyle, "alt");
  }

  function addSwatches(parent) {
    var row = h("div", "item");
    row.setAttribute("data-search", "accent colour color");
    var txt = h("div", "txt");
    txt.appendChild(h("div", "lbl", "Accent"));
    txt.appendChild(h("div", "desc", "Buttons, badges and glow colour."));
    var ctl = h("div", "ctl");
    for (var i = 0; i < ACCENTS.length; i++) {
      (function (color) {
        var b = document.createElement("button");
        b.type = "button";
        b.style.width = "18px";
        b.style.height = "18px";
        b.style.borderRadius = "50%";
        b.style.border = state.settings.accent === color ? "2px solid #fff" : "1px solid rgba(255,255,255,.25)";
        b.style.background = color;
        b.style.padding = "0";
        b.addEventListener("click", function (e) {
          e.preventDefault();
          state.settings.accent = color;
          saveSettings();
          applySettings();
          var kids = ctl.querySelectorAll("button");
          for (var k = 0; k < kids.length; k++) {
            kids[k].style.border = kids[k] === b ? "2px solid #fff" : "1px solid rgba(255,255,255,.25)";
          }
        });
        ctl.appendChild(b);
      })(ACCENTS[i]);
    }
    row.appendChild(txt);
    row.appendChild(ctl);
    parent.appendChild(row);
  }

  function renderMore() {
    var stream = addGroup(els.body, "Stream Proof");
    addToggle(stream, "streamProof", "Stream Proof", "Hide panel and native bar while the screen is captured.");
    addToggle(stream, "hideOnBackground", "Hide In Background", "Hide when the app leaves the foreground.");
    addToggle(stream, "panicGesture", "Panic Gesture", "Long-press the bubble to vanish; triple-tap anywhere to restore.");
    addToggle(stream, "hideNativeBar", "Hide Native Bar", "Collapse the small bottom browser bar.");
    addToggle(stream, "wakeLock", "Keep Screen Awake", "Ask iOS to keep the display on.");
    addToggle(stream, "screenshotAlert", "Screenshot Alert", "Toast when iOS takes a screenshot.");
    addToggle(stream, "streamMinimal", "Stream Minimal", "Strip the clock, version and notes.");
    addButton(stream, "Ghost 5s", "Hide everything for five seconds, then restore.", function () {
      state.settings.ghost = true;
      applyVisibility();
      toast("hidden for 5s");
      setTimeout(function () {
        state.settings.ghost = false;
        applyVisibility();
        toast("back");
      }, 5000);
    }, "alt");
    addButton(stream, "Ghost Now", "Hide everything until triple-tap.", function () {
      state.settings.ghost = true;
      applyVisibility();
      toast("triple-tap anywhere to restore");
    }, "warn");

    var native = addGroup(els.body, "Native");
    addToggle(native, "haptics", "Haptics", "Native taps for wins and alerts.");
    addToggle(native, "sounds", "UI Sounds", "Short tones for wins and taps.");
    addToggle(native, "confetti", "Confetti", "Burst when a level is won.");
    state.nativeRefs = {
      bridge: addInfo(native, "Bridge", "checking"),
      capture: addInfo(native, "Capture", "unknown"),
      chrome: addInfo(native, "Bar", "visible")
    };
    refreshNativeRefs();

    var about = addGroup(els.body, "About");
    addInfo(about, "Version", VERSION);
    addInfo(about, "Build", "2.0.1");
    addInfo(about, "Repo", "Ropro15/anton-cheat");
    addStatic(about, "Gestures", "Drag header to move. Collapse with -. Long-press the bubble to vanish. Triple-tap anywhere to restore.");
    addButton(about, "Update", "Open the latest release page.", function () {
      openExternal("https://github.com/Ropro15/anton-cheat/releases/latest");
    }, "alt");
    addButton(about, "Reset Everything", "Wipe settings, history and stats, then reload.", resetEverything, "warn");
  }

  function refreshNativeRefs() {
    var r = state.nativeRefs;
    if (!r) return;
    if (r.bridge) r.bridge.textContent = state.nativeConnected ? "connected" : "web only";
    if (r.capture) r.capture.textContent = (state.captured || state.nativeCapture) ? "captured" : "clear";
    if (r.chrome) r.chrome.textContent = state.settings.hideNativeBar ? "hidden" : "visible";
  }

  function refreshLesson() {
    var r = state.lessonRefs;
    if (!r) return;
    var info = state.info;
    var lp = state.lp;
    if (r.mode) r.mode.textContent = state.slow.running ? "slow " + state.slow.mode : (state.mode || "waiting");
    if (r.trainer) r.trainer.textContent = info ? info.trainer : "-";
    if (r.slide) {
      var raw = lp ? scriptValue(lp, "currentSlideIndex") : null;
      var idx = typeof raw === "number" ? raw + 1 : 0;
      var total = lp && lp.slides ? lp.slides.length : 0;
      r.slide.textContent = idx ? idx + " / " + total : "-";
    }
    if (r.progress) {
      var bar = lp && lp.progressBar;
      var stats = bar && bar.getStats ? bar.getStats() : null;
      if (stats && typeof stats.totalGreen === "number") {
        r.progress.textContent = stats.totalGreen + " green / " + stats.totalRed + " red / " + stats.totalProgressElements + " total";
        state.lastProgress = r.progress.textContent;
      } else {
        r.progress.textContent = lp ? "no progress bar" : "-";
      }
    }
    if (r.eta) {
      if (state.slow.running) {
        var remain = Math.max(0, state.slow.need - state.slow.index);
        r.eta.textContent = remain + " task(s) left";
      } else {
        r.eta.textContent = "-";
      }
    }
    if (r.next) {
      if (!info) r.next.textContent = "open a lesson";
      else if (info.answer === "No answer needed - read/listen") r.next.textContent = "tap continue";
      else if (info.tappable) r.next.textContent = state.settings.autoTap ? "auto taps armed" : "tap the correct option";
      else r.next.textContent = "manual task";
    }
    if (r.stats) {
      r.stats.style.display = state.settings.showStats ? "" : "none";
      r.stats.textContent = state.stats ? state.stats.slides + " slides / " + state.stats.autoTaps + " taps / " + state.stats.wins + " wins" : "-";
    }
  }

  function renderGames() {
    var refs = state.gameRefs = {};

    var info = addGroup(els.body, "Current Game");
    refs.detected = addInfo(info, "Detected", state.game ? state.game.title : "none");
    refs.type = addInfo(info, "Score Type", state.game ? state.game.type : "-");
    refs.tries = addInfo(info, "Tries", state.game ? String(state.game.tries) : "-");
    refs.speed = addInfo(info, "Speed", state.game && state.game.pixi ? "x" + state.settings.gameSpeed : (state.game ? "DOM" : "-"));
    refs.best = addInfo(info, "Last Inject", "-");

    var score = addGroup(els.body, "Score");
    addSelect(score, "scoreMultiplier", "Score Multiplier", "Applied when the game submits its score.", [
      { value: 1, label: "x1" },
      { value: 1.5, label: "x1.5" },
      { value: 2, label: "x2" },
      { value: 3, label: "x3" },
      { value: 5, label: "x5" },
      { value: 10, label: "x10" }
    ]);
    addToggle(score, "useExactScore", "Exact Score", "Override the score with the value below.");
    addText(score, "exactScore", "Score Value", "Example: 9999 or 3.4 for time games.", "9999");
    addNumber(score, "scoreFloor", "Score Floor", "Never submit below this value.", "0");
    addToggle(score, "zeroScores", "Zero Score", "Show 0 for your game result, highscore row and top bar. Local only; the server keeps its copy.", function (on) {
      setZeroScores(on, true);
    });
    addButton(score, "Inject Score Now", "Submit the configured score through the game's own path.", injectScore, "");
    addButton(score, "Show Highscores", "Open the game's own leaderboard popup.", showHighscores, "alt");

    var play = addGroup(els.body, "Play");
    addToggle(play, "gameHud", "Game HUD", "Show the last submitted score in the answer card.");
    addToggle(play, "infiniteTries", "Infinite Tries", "Top bar shows 99 and retries cost nothing visible.");
    addToggle(play, "autoRetry", "Auto Retry", "Restart the scene after game over.");
    addRange(play, "gameSpeed", "Game Speed", "Slow-motion or turbo for every pixi scene.", 0.25, 3, 0.05, function (v) { return "x" + Number(v).toFixed(2); });
    addToggle(play, "soundOn", "Game Sound", "Mute or restore game audio.");
    addButton(play, "Pause", "Pause the current pixi scene.", pauseGame, "alt");
    addButton(play, "Resume", "Resume the current pixi scene.", resumeGame, "alt");
    addButton(play, "Retry Scene", "Call the game's own retry hook.", retryGame, "alt");

    var list = addGroup(els.body, "Catalogue");
    addStatic(list, "32 games", "Arcade, puzzle, hidden object, racer, snake, shooter and more.");
    addStatic(list, "Score types", "points, percentage, float and time (ascending = lower is better).");
    addStatic(list, "Coverage", "The global finishGame log covers pixi and DOM games; score and attempts share the same path.");

    var log = addGroup(els.body, "Log");
    if (!state.gameLog.length) {
      addStatic(log, "No scores yet", "Finish a game or inject one to populate the log.");
    } else {
      for (var i = 0; i < Math.min(12, state.gameLog.length); i++) {
        var e = state.gameLog[i];
        var when = new Date(e.t).toLocaleTimeString();
        addStatic(log, (e.game || "game") + "  " + (e.value == null ? "" : e.value), when + (e.source ? "  " + e.source : ""));
      }
    }
    refreshGameInfo();
  }

  function refreshGameInfo() {
    var r = state.gameRefs;
    if (!r) return;
    var g = state.game;
    if (r.detected) r.detected.textContent = g ? g.title : "none";
    if (r.type) r.type.textContent = g ? g.type + (g.ascending ? " (lower is better)" : "") : "-";
    if (r.tries) r.tries.textContent = g ? String(g.pixi ? g.pixi.numberOfTries : g.tries) : "-";
    if (r.speed) {
      if (!g || !g.pixi) {
        r.speed.textContent = g ? "DOM" : "-";
      } else {
        var scale = g.pixi.gameTimeScale || (g.pixi.ticker && g.pixi.ticker.speed) || 1;
        r.speed.textContent = "x" + Number(scale).toFixed(2);
      }
    }
  }

  function renderTools() {
    var bulk = addGroup(els.body, "Bulk");
    addToggle(bulk, "autoAdvance", "Auto Advance", "Also available on the lesson tab.");
    addToggle(bulk, "autoSolve", "Auto Solve", "Tap and advance every slide.");
    addButton(bulk, "Finish Level", "Instant win through the player finish path.", doWin, "");
    addButton(bulk, "Slow Finish", "Paced win with the configured delay.", toggleSlow, "alt");
    addButton(bulk, "Stop Slow", "Cancel a running slow finish.", stopSlow, "warn");

    var answers = addGroup(els.body, "Answers");
    addButton(answers, "All Answers", "List every slide in the current level.", showAnswersSheet, "alt");
    addButton(answers, "Copy All", "Copy the full answer list.", copyAllAnswers, "alt");
    addButton(answers, "History", "Recently seen answers.", showHistorySheet, "alt");
    addButton(answers, "Clear History", "Wipe the local answer history.", function () {
      state.history = [];
      try { storeSet(HIST_KEY, "[]"); } catch (e) {}
      toast("history cleared");
    }, "alt");

    var diag = addGroup(els.body, "Diagnostics");
    addToggle(diag, "debug", "Debug Mode", "Log events to the console and the debug sheet.");
    addButton(diag, "Copy URL", "Copy the current page URL.", function () {
      copyText(location.href);
    }, "alt");
    addButton(diag, "Copy Level", "Copy the current level title.", function () {
      copyText(levelTitle(currentPlayer()) || "no level");
    }, "alt");
    addButton(diag, "Test Confetti", "Fire the win confetti without a level.", function () {
      confettiBurst();
      toast("confetti");
    }, "alt");
    addButton(diag, "Test Beep", "Play the UI success tone.", function () {
      var keep = state.settings.sounds;
      state.settings.sounds = true;
      beep(880, 0.12, "triangle");
      state.settings.sounds = keep;
    }, "alt");
    addButton(diag, "Reset Stats", "Zero slides, taps and win counters.", function () {
      state.stats = { slides: 0, autoTaps: 0, wins: 0, slowWins: 0, gameScores: 0, sessions: 1 };
      saveStats();
      refreshLesson();
      toast("stats reset");
    }, "alt");
    addButton(diag, "Dump State", "Player, slide and settings snapshot.", showStateSheet, "alt");
    addButton(diag, "Debug Log", "Last 200 internal events.", showDebugSheet, "alt");
    addButton(diag, "Test Haptic", "Fire a native success haptic.", function () {
      sendNative({ type: "haptic", style: "success" });
      toast("haptic sent");
    }, "alt");
    addButton(diag, "Reload Injector", "Re-run the injector on the current page.", function () {
      window.__antonCheatLoaded = false;
      location.reload();
    }, "warn");

    var link = addGroup(els.body, "Source");
    addInfo(link, "Version", VERSION);
    addInfo(link, "Injector", "AntonCheat.js");
    addInfo(link, "Repo", "Ropro15/anton-cheat");
    addButton(link, "Open Releases", "Latest unsigned IPA.", function () {
      openExternal("https://github.com/Ropro15/anton-cheat/releases/latest");
    }, "alt");
  }

  function openExternal(url) {
    try { window.open(url, "_blank"); } catch (e) { location.href = url; }
  }

  function resetPosition() {
    var wrap = els.wrap;
    wrap.style.left = "auto";
    wrap.style.top = "auto";
    wrap.style.right = "10px";
    wrap.style.bottom = "calc(10px + env(safe-area-inset-bottom, 0px))";
    try { localStorage.removeItem(POS_KEY); } catch (e) {}
    toast("position reset");
  }

  function resetStyle() {
    var keys = ["theme", "accent", "opacity", "width", "radius", "fontSize", "bubbleSize", "bubbleLabel",
      "compact", "blur", "shadow", "animations", "dim", "warm", "contrast", "reduceTransparency",
      "rainbow", "showClock", "showVersion"];
    for (var i = 0; i < keys.length; i++) state.settings[keys[i]] = DEFAULTS[keys[i]];
    saveSettings();
    applySettings();
    renderTab();
    toast("style reset");
  }

  function resetEverything() {
    try {
      localStorage.removeItem(CFG_KEY);
      localStorage.removeItem(STATS_KEY);
      localStorage.removeItem(HIST_KEY);
      localStorage.removeItem(GAMELOG_KEY);
      localStorage.removeItem(POS_KEY);
      localStorage.removeItem(COLLAPSE_KEY);
      localStorage.removeItem(TAB_KEY);
    } catch (e) {}
    toast("reset, reloading");
    setTimeout(function () { location.reload(); }, 600);
  }

  // ---------- answer sheets ----------

  function collectLevelAnswers(lp) {
    var out = [];
    if (!lp || !Array.isArray(lp.slides)) return out;
    for (var i = 0; i < lp.slides.length; i++) {
      var slide = lp.slides[i];
      if (!slide) continue;
      var info = describeSlide(slide);
      out.push({
        i: i + 1,
        trainer: info.trainer,
        answer: info.answer,
        instruction: info.instruction
      });
    }
    return out;
  }

  function answersText(lp) {
    var list = collectLevelAnswers(lp);
    var lines = [];
    for (var i = 0; i < list.length; i++) {
      lines.push(list[i].i + ". [" + list[i].trainer + "] " + list[i].answer);
    }
    return lines.join("\n");
  }

  function showAnswersSheet() {
    var lp = currentPlayer();
    if (!lp) { toast("open a lesson first"); return; }
    var list = collectLevelAnswers(lp);
    if (!list.length) { toast("no slides yet"); return; }
    var box = document.createElement("div");
    for (var i = 0; i < list.length; i++) {
      var row = h("div", "row");
      row.appendChild(h("span", "n", String(list[i].i)));
      var body = h("div", "t");
      var t = h("div", "", list[i].trainer);
      var a = h("div", "a", list[i].answer);
      body.appendChild(t);
      body.appendChild(a);
      row.appendChild(body);
      box.appendChild(row);
    }
    openSheet("answers", box, [
      { label: "Copy All", fn: function () { copyText(answersText(lp)); } },
      { label: "Close", alt: true, fn: closeSheet }
    ]);
  }

  function copyAllAnswers() {
    var lp = currentPlayer();
    if (!lp) { toast("open a lesson first"); return; }
    copyText(answersText(lp));
  }

  function copyCurrentAnswer() {
    if (!state.info || !state.info.answer) { toast("no answer on screen"); return; }
    copyText(state.info.answer);
  }

  function speakCurrentAnswer() {
    if (!state.info || !state.info.answer) { toast("no answer on screen"); return; }
    speak(state.info.answer);
  }

  function showHistorySheet() {
    if (!state.history.length) { toast("history is empty"); return; }
    var box = document.createElement("div");
    for (var i = 0; i < state.history.length; i++) {
      var e = state.history[i];
      var row = h("div", "row");
      row.appendChild(h("span", "n", String(i + 1)));
      var body = h("div", "t");
      body.appendChild(h("div", "", e.trainer + "  " + new Date(e.t).toLocaleString()));
      body.appendChild(h("div", "a", e.answer));
      row.appendChild(body);
      box.appendChild(row);
    }
    openSheet("history", box, [{ label: "Close", fn: closeSheet }]);
  }

  function showStateSheet() {
    var lp = state.lp;
    var snapshot = {
      version: VERSION,
      url: location.href,
      native: { connected: state.nativeConnected, captured: state.captured || state.nativeCapture },
      mode: state.mode,
      trainer: state.info ? state.info.trainer : null,
      slide: lp ? { index: lp.currentSlideIndex, total: lp.slides ? lp.slides.length : 0 } : null,
      progress: lp && lp.progressBar && lp.progressBar.getStats ? lp.progressBar.getStats() : null,
      game: state.game ? { title: state.game.title, type: state.game.type, ascending: state.game.ascending, lastValue: state.game.lastValue } : null,
      stats: state.stats,
      settings: state.settings
    };
    openSheet("state", safeJson(snapshot), [{ label: "Copy", fn: function () { copyText(safeJson(snapshot)); } }, { label: "Close", alt: true, fn: closeSheet }]);
  }

  function showDebugSheet() {
    var lines = [];
    for (var i = 0; i < state.debugLog.length; i++) {
      var e = state.debugLog[i];
      lines.push(new Date(e.t).toLocaleTimeString() + "  " + e.name + "  " + String(e.data || ""));
    }
    openSheet("debug", lines.join("\n") || "no events yet", [
      { label: "Clear", fn: function () { state.debugLog = []; closeSheet(); } },
      { label: "Close", alt: true, fn: closeSheet }
    ]);
  }

  // ---------- win and slow finish ----------

  function doWin() {
    var lp = currentPlayer();
    if (!lp) { toast("open a lesson first"); return; }
    if (state.slow.running) stopSlow(true);
    var bar = lp.progressBar;
    var total = 0;
    try {
      var stats = bar && bar.getStats ? bar.getStats() : null;
      total = stats ? stats.totalProgressElements : 0;
    } catch (e) {}
    try { if (bar && bar.disableSounds) bar.disableSounds(); } catch (e) {}
    try { if (bar && bar.init && total > 0) bar.init(total); } catch (e) {}
    for (var i = 0; i < total; i++) {
      try { bar.showGreen(); } catch (e) { break; }
    }
    try {
      lp.finish();
    } catch (e) {
      toast("finish failed");
      dlog("error", "finish " + e.message);
      return;
    }
    state.stats.wins++;
    saveStats();
    toast("level won");
    confettiBurst();
    beep(880, 0.12, "triangle");
    nativeHaptic("success");
    setTimeout(refreshLesson, 650);
  }

  function startSlow(mode) {
    var lp = currentPlayer();
    if (!lp) { toast("open a lesson first"); return; }
    if (state.slow.running) stopSlow(true);
    var bar = lp.progressBar;
    var stats = {};
    try { stats = bar && bar.getStats ? bar.getStats() : {}; } catch (e) {}
    var slow = {
      running: true,
      timer: null,
      lp: lp,
      mode: mode,
      index: 0,
      n: lp.slides ? lp.slides.length : 0,
      need: Math.max(0, (stats.totalProgressElements || 0) - (stats.totalGreen || 0))
    };
    state.slow = slow;
    paintFooter();
    refreshLesson();
    toast(slow.mode === "realistic" ? "slow finish: one task at a time" : "slow finish: " + slow.need + " steps");
    slowStep();
  }

  function slowStep() {
    var slow = state.slow;
    if (!slow.running) return;
    var lp = slow.lp;
    if (currentPlayer() !== lp) { stopSlow(); return; }
    var delay = Math.max(100, Number(state.settings.slowSeconds) * 1000);
    try {
      if (slow.mode === "realistic") {
        var slides = lp.slides || [];
        if (slow.index >= Math.max(0, slides.length - 1)) { finishSlow(); return; }
        var count = lp.currentSlide && lp.currentSlide.totalProgressElements;
        count = typeof count === "number" && count > 0 ? count : 1;
        for (var c = 0; c < count; c++) {
          if (lp.progressBar && lp.progressBar.showGreen) lp.progressBar.showGreen();
        }
        slow.index++;
        lp.playNextSlide();
        refreshLesson();
        slow.timer = setTimeout(slowStep, delay);
      } else {
        if (slow.index >= slow.need) { finishSlow(); return; }
        if (lp.progressBar && lp.progressBar.showGreen) lp.progressBar.showGreen();
        slow.index++;
        refreshLesson();
        slow.timer = setTimeout(slowStep, delay);
      }
    } catch (e) {
      dlog("error", "slow " + e.message);
      stopSlow();
      toast("slow finish stopped");
    }
  }

  function finishSlow() {
    var slow = state.slow;
    if (!slow.running) return;
    if (slow.lp && slow.lp.progressBar && slow.lp.progressBar.showGreen) {
      try { slow.lp.progressBar.showGreen(); } catch (e) {}
    }
    try { slow.lp.finish(); } catch (e) {}
    state.stats.slowWins++;
    saveStats();
    slow.running = false;
    slow.timer = null;
    paintFooter();
    refreshLesson();
    toast("slow finish complete");
    confettiBurst();
    nativeHaptic("success");
  }

  function stopSlow(silent) {
    var slow = state.slow;
    if (slow.timer) clearTimeout(slow.timer);
    slow.running = false;
    slow.timer = null;
    paintFooter();
    refreshLesson();
    if (!silent) toast("slow finish stopped");
  }

  function toggleSlow() {
    if (state.slow.running) stopSlow();
    else startSlow(state.settings.slowRealistic ? "realistic" : "bar");
  }

  // ---------- games ----------

  function detectGame() {
    var app = window.app;
    var page = app && app.currentPage;
    if (!page) {
      if (state.game) state.game = null;
      return null;
    }
    var px = scriptValue(page, "pixiApp");
    var gd = scriptValue(page, "gameDescription") ||
      (page.params && page.params.gameDescription) ||
      scriptValue(px, "gameDescription") || null;
    if (!px && !gd) {
      if (state.game) state.game = null;
      return null;
    }
    gd = gd || {};
    var pixi = px && px.sceneManager ? px : null;
    var id = gd.id || "";
    var game = {
      pixi: pixi,
      title: gd.title || id || "game",
      id: id,
      type: gd.highscoreType || "points",
      ascending: !!gd.highscoreAscending,
      tries: gd.numberOfTries || (pixi && pixi.numberOfTries) || 3,
      difficulty: (gd.difficulty && gd.difficulty.value) || (pixi && pixi.difficulty) || null,
      disabled: !!gd.highscoreDisabled,
      lastValue: null,
      lastAdditional: null,
      scene: null
    };
    var first = !state.game || state.game.id !== game.id || state.game.pixi !== game.pixi;
    if (first) {
      if (state.game) {
        game.lastValue = state.game.lastValue;
        game.lastAdditional = state.game.lastAdditional;
      }
      state.game = game;
      dlog("game", game.title);
    } else {
      var cur = state.game;
      cur.pixi = game.pixi;
      cur.title = game.title;
      cur.type = game.type;
      cur.ascending = game.ascending;
      cur.tries = game.tries;
      cur.difficulty = game.difficulty;
      cur.disabled = game.disabled;
    }
    patchGlobalLog();
    patchZero(state.game);
    if (state.game.pixi) applyGameSettings(state.game);
    return state.game;
  }

  function patchGlobalLog() {
    var lg = window.log;
    if (!lg || typeof lg.log !== "function" || lg.__antonScorePatched) return;
    var original = lg.log;
    lg.log = function (event) {
      try {
        if (event && typeof event === "object" && !state.bypassScore &&
            typeof event.score === "number" &&
            /^finishGame/.test(String(event.event || ""))) {
          var game = state.game || {};
          var before = event.score;
          var after = modifyScore(event.score, {
            type: game.type || "points",
            ascending: !!game.ascending
          });
          event.score = after;
          if (game) game.lastValue = after;
          if (state.stats) {
            state.stats.gameScores++;
            saveStats();
          }
          pushGameLog({
            t: Date.now(),
            game: game.title || "game",
            value: after,
            source: before === after ? "submit" : "submit x"
          });
          dlog("score", before + " -> " + after);
        }
      } catch (e) {
        dlog("error", "score " + e.message);
      }
      return original.call(lg, event);
    };
    lg.__antonScorePatched = true;
    dlog("logPatched", true);
  }

  function patchZero(game) {
    var lg = window.log;
    if (lg && typeof lg.findLast === "function" && !lg.__antonZeroFindPatched) {
      var origFind = lg.findLast;
      lg.findLast = function (q) {
        var ev = origFind.apply(this, arguments);
        if (!state.settings.zeroScores || !ev || typeof ev !== "object" ||
            !/^finishGame/.test(String(ev.event || ""))) {
          return ev;
        }
        var copy = {};
        for (var k in ev) {
          if (Object.prototype.hasOwnProperty.call(ev, k)) copy[k] = ev[k];
        }
        copy.score = 0;
        return copy;
      };
      lg.__antonZeroFindPatched = true;
      dlog("zeroFindPatched", true);
    }
    patchZeroXHR();
    if (!game) return;
    var bars = [];
    if (game.pixi && game.pixi.topBar) bars.push(game.pixi.topBar);
    var page = window.app && window.app.currentPage;
    if (page && page.topbar) bars.push(page.topbar);
    if (page && page.topBar) bars.push(page.topBar);
    for (var i = 0; i < bars.length; i++) patchZeroBar(bars[i]);
  }

  function patchZeroBar(tb) {
    if (!tb || typeof tb.setScore !== "function" || tb.__antonZeroPatched) return;
    var orig = tb.setScore;
    tb.setScore = function (score) {
      return orig.call(this, state.settings.zeroScores ? "0" : score);
    };
    tb.__antonZeroPatched = true;
    if (state.settings.zeroScores) {
      try { orig.call(tb, "0"); } catch (e) {}
    }
    dlog("zeroBarPatched", true);
  }

  function patchZeroXHR() {
    if (window.__antonZeroXhrPatched) return;
    var proto = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
    if (!proto || typeof proto.send !== "function") return;
    var desc = Object.getOwnPropertyDescriptor(proto, "response");
    if (!desc || typeof desc.get !== "function") return;
    var origSend = proto.send;
    proto.send = function (body) {
      var xhr = this;
      var highscoreCall = false;
      try {
        highscoreCall = state.settings.zeroScores &&
          /highscores5\/get/.test(String(typeof body === "string" ? body : ""));
      } catch (e) {}
      if (highscoreCall) {
        var patched = false;
        Object.defineProperty(xhr, "response", {
          configurable: true,
          enumerable: true,
          get: function () {
            var raw = desc.get.call(xhr);
            if (!patched && raw && typeof raw === "object") {
              patched = true;
              try { zeroHighscoreResponse(raw); } catch (e) {}
            }
            return raw;
          }
        });
      }
      return origSend.apply(this, arguments);
    };
    window.__antonZeroXhrPatched = true;
    dlog("zeroXhrPatched", true);
  }

  function zeroHighscoreResponse(res) {
    var hs = res && res.highscores;
    if (hs && typeof hs === "object") {
      var blocks = ["firstBlock", "userBlock", "lastBlock"];
      for (var b = 0; b < blocks.length; b++) {
        var list = hs[blocks[b]];
        if (!Array.isArray(list)) continue;
        for (var i = 0; i < list.length; i++) {
          var row = list[i];
          if (!row || typeof row !== "object") continue;
          if (blocks[b] === "userBlock" || row.isUserScore) row.score = 0;
        }
      }
    }
    if (res && res.bestUserScore && typeof res.bestUserScore === "object") {
      res.bestUserScore.score = 0;
    }
  }

  function setZeroScores(on, fromUI) {
    state.settings.zeroScores = !!on;
    saveSettings();
    patchZero(state.game);
    if (state.settings.zeroScores && state.game) {
      try { if (state.game.pixi && state.game.pixi.topBar) state.game.pixi.topBar.setScore("0"); } catch (e) {}
      try {
        var page = window.app && window.app.currentPage;
        if (page && page.topbar && page.topbar.setScore) page.topbar.setScore("0");
      } catch (e) {}
    }
    applySettings();
    syncControls();
    paintFooter();
    if (fromUI) toast(state.settings.zeroScores ? "scores show 0" : "scores back to live");
    dlog("zero", state.settings.zeroScores);
  }

  function toggleZeroScores() {
    setZeroScores(!state.settings.zeroScores, true);
  }

  function modifyScore(value, game) {
    var s = Number(value);
    if (!isFinite(s)) return value;
    var s2 = state.settings;
    if (s2.useExactScore && String(s2.exactScore).trim() !== "") {
      var exact = Number(s2.exactScore);
      if (isFinite(exact)) return exact;
    }
    var mult = Number(s2.scoreMultiplier) || 1;
    var out;
    if (game.type === "percentage") out = Math.min(100, s * mult);
    else if (game.type === "time" || game.ascending) out = s / mult;
    else if (game.type === "float") out = s * mult;
    else out = s * mult;
    var floor = Number(s2.scoreFloor);
    if (isFinite(floor) && floor > 0) out = Math.max(out, floor);
    if (game.type === "percentage") out = Math.min(100, out);
    if (game.type === "time" || game.type === "float") return Math.round(out * 100) / 100;
    if (game.type === "percentage") return Math.round(out);
    return Math.round(out);
  }

  function applyGameSettings(game) {
    if (!game || !game.pixi) return;
    var px = game.pixi;
    var speed = Number(state.settings.gameSpeed) || 1;
    try {
      px.gameTimeScale = speed;
      if (px.ticker) px.ticker.speed = speed;
    } catch (e) {}
    try {
      if (px.soundPlayer && px.soundPlayer.setSoundsEnabled) {
        px.soundPlayer.setSoundsEnabled(!!state.settings.soundOn);
      }
    } catch (e) {}
    if (state.settings.infiniteTries) {
      try {
        px.numberOfTries = 99;
        if (px.topBar) {
          if (px.topBar.setTotalTries) px.topBar.setTotalTries(99);
          if (px.topBar.setTries) px.topBar.setTries(99);
        }
      } catch (e) {}
    } else if (game.tries) {
      try {
        px.numberOfTries = game.tries;
        if (px.topBar && px.topBar.setTotalTries) px.topBar.setTotalTries(game.tries);
        if (px.topBar && px.topBar.setTries) px.topBar.setTries(game.tries);
      } catch (e) {}
    }
    refreshGameInfo();
  }

  function injectScore() {
    var game = detectGame();
    if (!game) { toast("open a game first"); return; }
    var value;
    if (state.settings.useExactScore && String(state.settings.exactScore).trim() !== "") {
      value = Number(state.settings.exactScore);
    } else if (game.type === "time") {
      value = 0.01;
    } else if (game.type === "percentage") {
      value = 100;
    } else {
      value = 9999;
    }
    if (!isFinite(value)) { toast("bad score value"); return; }
    try {
      state.bypassScore = true;
      if (game.pixi) {
        game.pixi.highscore.score(value, game.lastAdditional || {});
      } else if (game.id && window.log && typeof window.log.log === "function") {
        window.log.log({
          event: "finishGame" + game.id.charAt(0).toUpperCase() + game.id.slice(1),
          score: value,
          isDebug: false,
          difficulty: game.difficulty
        });
      } else {
        throw new Error("no score path");
      }
      state.bypassScore = false;
      game.lastValue = value;
      pushGameLog({ t: Date.now(), game: game.title, value: value, source: "inject" });
      if (state.gameRefs && state.gameRefs.best) state.gameRefs.best.textContent = String(value);
      toast("score injected: " + value);
      confettiBurst();
      nativeHaptic("success");
    } catch (e) {
      state.bypassScore = false;
      toast("score injection failed");
      dlog("error", "inject " + e.message);
    }
  }

  function showHighscores() {
    var game = detectGame();
    if (!game) { toast("open a game first"); return; }
    if (!game.pixi) {
      toast("score is injected - open the game result");
      return;
    }
    try { game.pixi.highscore.show(true); } catch (e) { toast("leaderboard unavailable"); }
  }

  function pauseGame() {
    var game = detectGame();
    if (!game) { toast("open a game first"); return; }
    if (!game.pixi) { toast("pause is pixi-only"); return; }
    try { game.pixi.sceneManager.pause(); toast("paused"); } catch (e) { toast("pause failed"); }
  }

  function resumeGame() {
    var game = detectGame();
    if (!game) { toast("open a game first"); return; }
    if (!game.pixi) { toast("resume is pixi-only"); return; }
    try { game.pixi.sceneManager.resume(); toast("resumed"); } catch (e) { toast("resume failed"); }
  }

  function retryGame() {
    var game = detectGame();
    if (!game) { toast("open a game first"); return; }
    if (!game.pixi) { toast("retry is pixi-only"); return; }
    var scene = game.pixi.sceneManager.currentScene;
    if (scene && typeof scene.onRetrySelected === "function") {
      try { scene.onRetrySelected(); toast("retry"); } catch (e) { toast("retry failed"); }
    } else {
      toast("no retry hook on this scene");
    }
  }

  function maybeAutoRetry() {
    if (!state.settings.autoRetry || !state.game) return;
    if (!document.querySelector(".popup, .modal, [class*=Popup], [class*=popup]")) return;
    var buttons = document.querySelectorAll("button, .button, [role=button]");
    for (var i = 0; i < buttons.length && i < 120; i++) {
      var el = buttons[i];
      var txt = plain(el.textContent || "");
      if (!/^(retry|try again|again|nochmal|encore|reintentar|repetir|riprova)$/i.test(txt)) continue;
      if (!el.offsetParent) continue;
      var now = Date.now();
      if (el.__antonRetried && now - el.__antonRetried < 4000) continue;
      el.__antonRetried = now;
      try { el.click(); } catch (e) {}
      dlog("autoRetry", txt);
      return;
    }
  }

  // ---------- auto tap ----------

  function normLabel(text) {
    return plain(text).toLowerCase()
      .replace(/[\u2018\u2019\u201b]/g, "'")
      .replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\u4e00-\u9fff]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function scoreLabel(label) {
    label = normLabel(label);
    if (!label) return 0;
    if (/^\d+$/.test(label)) return 100 + label.length;
    return label.length;
  }

  function optionElements(slide) {
    var scope = slide && slide.div && slide.div.nodeType ? slide.div : document.body;
    var nodes = scope.querySelectorAll('button, [role="button"], .button, [class*="button"], [class*="Button"], [class*="choice"], [class*="Choice"], [class*="answer"], [class*="Answer"], [class*="option"], [class*="Option"], [data-answer]');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el || el.closest("#" + HOST_ID)) continue;
      if (el.offsetWidth < 2 || el.offsetHeight < 2) continue;
      if (el.disabled) continue;
      var txt = plain(el.textContent || el.getAttribute("aria-label") || "");
      if (!txt) continue;
      out.push({ el: el, text: txt, norm: normLabel(txt), score: scoreLabel(txt) });
    }
    return out;
  }

  function pickOption(options, label) {
    var target = normLabel(label);
    if (!target) return null;
    var best = null;
    var bestScore = -1;
    for (var i = 0; i < options.length; i++) {
      var o = options[i];
      var hit = o.norm === target;
      if (!hit && !/^\d+$/.test(target) && target.length >= 3) {
        hit = o.norm.indexOf(target) !== -1;
      }
      if (!hit) continue;
      if (o.score > bestScore) {
        bestScore = o.score;
        best = o;
      }
    }
    return best;
  }

  function clickElement(el) {
    try {
      el.click();
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearAutoTimers() {
    for (var i = 0; i < state.tapTimers.length; i++) clearTimeout(state.tapTimers[i]);
    state.tapTimers = [];
    if (state.advanceTimer) {
      clearTimeout(state.advanceTimer);
      state.advanceTimer = null;
    }
  }

  function scheduleAuto(lp, slide, info) {
    clearAutoTimers();
    if (!state.settings.autoTap && !state.settings.autoAdvance && !state.settings.autoSolve) return;
    if (!info || !lp) return;
    var key = state.key;
    var delay = Math.max(30, Number(state.settings.tapDelay) || 0);
    if (state.settings.autoTap || state.settings.autoSolve) {
      state.tapTimers.push(setTimeout(function () {
        if (state.key !== key || currentPlayer() !== lp) return;
        var hits = autoTap(lp, slide, info);
        if (!hits && Number(state.settings.tapRetries) > 0) {
          var tries = 0;
          var retry = function () {
            if (state.key !== key || currentPlayer() !== lp) return;
            tries++;
            var more = autoTap(lp, slide, info);
            if (!more && tries < Number(state.settings.tapRetries)) {
              state.tapTimers.push(setTimeout(retry, 650));
            }
          };
          state.tapTimers.push(setTimeout(retry, 650));
        }
      }, delay));
    }
    if (state.settings.autoAdvance || state.settings.autoSolve) {
      state.advanceTimer = setTimeout(function () {
        if (state.key !== key || currentPlayer() !== lp) return;
        autoAdvance(slide, info);
      }, delay + Math.max(0, Number(state.settings.advanceDelay) || 0));
    }
  }

  function autoTap(lp, slide, info) {
    if (!info || !info.tapLabels || !info.tapLabels.length) return 0;
    var options = optionElements(slide);
    if (!options.length) return 0;
    var hits = 0;
    var now = Date.now();
    for (var i = 0; i < info.tapLabels.length; i++) {
      var label = info.tapLabels[i];
      var pick = pickOption(options, label);
      if (!pick) continue;
      var mark = state.key + "|" + pick.norm;
      if (state.tapDone[mark] && now - state.tapDone[mark] < 7000) continue;
      state.tapDone[mark] = now;
      if (clickElement(pick.el)) {
        hits++;
        state.stats.autoTaps++;
        saveStats();
        dlog("tap", label);
      }
    }
    if (hits) {
      nativeHaptic("light");
      beep(520, 0.06, "sine");
    }
    return hits;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.offsetWidth < 2 || el.offsetHeight < 2) return false;
    var style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && parseFloat(style.opacity || "1") > 0.02;
  }

  function handleElement(handle) {
    if (!handle) return null;
    if (handle.nodeType === 1) return handle;
    var candidates = [handle.div, handle.el, handle.element, handle.node];
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i] && candidates[i].nodeType === 1) return candidates[i];
    }
    return null;
  }

  function clickHandle(handle) {
    var el = handleElement(handle);
    if (!el || !isVisible(el)) return false;
    return clickElement(el);
  }

  function solveButton(slide) {
    var direct = scriptValue(slide, "solveButton");
    var el = handleElement(direct);
    if (el && isVisible(el)) {
      clickElement(el);
      return true;
    }
    var scope = slide && slide.div && slide.div.nodeType ? slide.div : document.body;
    var nodes = scope.querySelectorAll('[class*="solve"], [class*="Solve"]');
    for (var i = 0; i < nodes.length; i++) {
      if (isVisible(nodes[i])) {
        clickElement(nodes[i]);
        return true;
      }
    }
    return false;
  }

  function clickCheck(slide) {
    if (clickHandle(scriptValue(slide, "checkButton"))) return true;
    if (clickHandle(scriptValue(slide, "validateButton"))) return true;
    var scope = slide && slide.div && slide.div.nodeType ? slide.div : document;
    var selectors = [".choicesSubmitButton", ".checkButton", '[class*="SubmitButton"]', '[class*="CheckButton"]'];
    for (var i = 0; i < selectors.length; i++) {
      var el = scope.querySelector(selectors[i]);
      if (isVisible(el)) {
        clickElement(el);
        return true;
      }
    }
    return false;
  }

  function clickContinue(slide) {
    if (clickHandle(scriptValue(slide, "continueButton"))) return true;
    var scope = slide && slide.div && slide.div.nodeType ? slide.div : document;
    var selectors = [".choicesContinueButton", ".continueButton", ".continue", '[class*="ContinueButton"]'];
    for (var i = 0; i < selectors.length; i++) {
      var el = scope.querySelector(selectors[i]);
      if (isVisible(el)) {
        clickElement(el);
        return true;
      }
    }
    return false;
  }

  function autoAdvance(slide, info) {
    if (!slide) return false;
    var acted = false;
    if (info && info.tapLabels && info.tapLabels.length) {
      acted = clickCheck(slide);
    } else if (state.settings.solutionButton) {
      var mark = state.key + "|solvebtn";
      if (!state.tapDone[mark]) {
        state.tapDone[mark] = Date.now();
        acted = solveButton(slide);
        dlog("solveButton", acted);
      }
    }
    var key = state.key;
    var delay = acted ? 650 : 0;
    if (delay) {
      state.tapTimers.push(setTimeout(function () {
        if (state.key !== key) return;
        if (clickContinue(slide)) dlog("continue", "after action");
      }, delay));
    } else {
      clickContinue(slide);
    }
    return true;
  }

  function clearDecorations() {
    for (var i = 0; i < state.decorate.length; i++) {
      var d = state.decorate[i];
      if (!d || !d.el) continue;
      d.el.style.outline = d.outline || "";
      d.el.style.outlineOffset = d.outlineOffset || "";
      d.el.style.boxShadow = d.boxShadow || "";
      d.el.style.opacity = d.opacity || "";
      d.el.style.filter = d.filter || "";
    }
    state.decorate = [];
  }

  function decorateSlide(slide, info) {
    clearDecorations();
    if (!info || !info.tapLabels || !info.tapLabels.length) return;
    if (!state.settings.highlightCorrect && !state.settings.hideWrong) return;
    var options = optionElements(slide);
    if (!options.length) return;
    var accent = state.settings.accent || "#8ef0c0";
    for (var i = 0; i < options.length; i++) {
      var o = options[i];
      var hit = null;
      for (var j = 0; j < info.tapLabels.length; j++) {
        hit = pickOption([o], info.tapLabels[j]);
        if (hit) break;
      }
      var record = {
        el: o.el,
        outline: o.el.style.outline,
        outlineOffset: o.el.style.outlineOffset,
        boxShadow: o.el.style.boxShadow,
        opacity: o.el.style.opacity,
        filter: o.el.style.filter
      };
      if (hit) {
        if (state.settings.highlightCorrect) {
          o.el.style.outline = "2px solid " + accent;
          o.el.style.outlineOffset = "2px";
          o.el.style.boxShadow = "0 0 18px " + rgba(accent, 0.45);
        }
      } else if (state.settings.hideWrong) {
        o.el.style.opacity = "0.28";
        o.el.style.filter = "grayscale(0.5)";
      } else {
        continue;
      }
      state.decorate.push(record);
    }
  }

  // ---------- live loop ----------

  function levelTitle(lp) {
    if (!lp || !lp.level) return "";
    var lvl = lp.level;
    var t = lvl.title || lvl.name || lvl.label || lvl.id || "";
    if (t && typeof t === "object") t = t.text || t.en || "";
    return plain(t);
  }

  function updateLive() {
    var lp = currentPlayer();
    var game = detectGame();
    if (!lp) {
      state.lp = null;
      state.slide = null;
      state.key = "";
      state.info = null;
      state.mode = game ? "game" : "menu";
      setTrainerBadge(game ? "GAME" : "WAITING");
      if (game && state.settings.gameHud) {
        setAnswer(game.lastValue == null ? "score: -" : "score: " + game.lastValue);
      } else {
        setAnswer(game ? "Game detected - open the games tab" : "Open a lesson or game");
      }
      if (els.instr) els.instr.textContent = game ? "Score hooks are armed for " + game.title : "";
      if (els.note) els.note.textContent = game ? "pause, speed, score and retries are live" : "";
      if (els.index) els.index.textContent = "";
      if (els.level) els.level.textContent = "";
      if (els.prog) els.prog.textContent = "";
      clearDecorations();
      refreshLesson();
      return;
    }
    state.lp = lp;
    var slide = scriptValue(lp, "currentSlide");
    var finished = false;
    try { finished = !!lp.isFinished; } catch (e) {}
    if (finished) {
      state.mode = "won";
      state.slide = slide;
      setTrainerBadge("WON");
      setAnswer("Level complete");
      if (els.note) els.note.textContent = "nice.";
      refreshLesson();
      return;
    }
    if (!slide) {
      state.mode = "waiting";
      setTrainerBadge("WAITING");
      setAnswer("Loading slide...");
      refreshLesson();
      return;
    }
    var key = slideKey(lp, slide);
    if (key !== state.key) {
      state.key = key;
      state.slide = slide;
      var info = describeSlide(slide);
      state.info = info;
      state.mode = "live";
      state.tapDone = {};
      state.answerRevealUntil = 0;
      clearDecorations();
      setTrainerBadge(info.trainer || "slide");
      setAnswer(info.answer);
      if (els.instr) {
        els.instr.textContent = state.settings.showInstr ? (info.instruction || "") : "";
        els.instr.style.display = state.settings.showInstr && info.instruction ? "" : "none";
      }
      if (els.note) {
        els.note.textContent = state.settings.showNote ? (info.note || "") : "";
        els.note.style.display = state.settings.showNote && info.note ? "" : "none";
      }
      if (els.index) els.index.textContent = (Number(scriptValue(lp, "currentSlideIndex")) + 1) + "/" + (lp.slides ? lp.slides.length : "?");
      if (els.level) els.level.textContent = state.settings.showLevelTitle ? levelTitle(lp) : "";
      state.stats.slides++;
      saveStats();
      pushHistory(info);
      if (state.settings.hapticAnswer) nativeHaptic("light");
      if (state.settings.toastSlide) toast(info.trainer);
      decorateSlide(slide, info);
      scheduleAuto(lp, slide, info);
      paintAnswerStyle();
      dlog("slide", key + " " + info.trainer);
    }
    if (els.prog) {
      var bar = lp.progressBar;
      var stats = bar && bar.getStats ? bar.getStats() : null;
      if (stats) els.prog.textContent = stats.totalGreen + "/" + stats.totalProgressElements;
      else els.prog.textContent = "";
    }
    refreshLesson();
  }

  function setTrainerBadge(text) {
    if (els.trainer) els.trainer.textContent = text || "";
  }

  function setAnswer(text) {
    if (!els.answer) return;
    var next = String(text == null ? "" : text);
    if (els.answer.textContent !== next) {
      els.answer.textContent = next;
      if (state.settings.autoScroll) els.answer.scrollTop = 0;
      paintAnswerStyle();
      if (state.settings.pulseAnswer) {
        els.answer.classList.remove("pop");
        void els.answer.offsetWidth;
        els.answer.classList.add("pop");
      }
    }
  }

  function refreshClock() {
    if (!els.clock || !state.settings.showClock) return;
    var d = new Date();
    var hh = d.getHours();
    var mm = d.getMinutes();
    els.clock.textContent = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
  }

  var retryCooldown = 0;
  function tick() {
    if (!document.getElementById(HOST_ID)) {
      if (root) (document.documentElement || document.body).appendChild(host);
    }
    try { updateLive(); } catch (e) { dlog("error", "live " + e.message); }
    try {
      var now = Date.now();
      if (now - retryCooldown > 1200) {
        retryCooldown = now;
        maybeAutoRetry();
      }
    } catch (e) {}
    refreshClock();
    if (state.game && state.game.pixi && state.settings.infiniteTries) {
      try {
        state.game.pixi.numberOfTries = 99;
        if (state.game.pixi.topBar && state.game.pixi.topBar.setTries) state.game.pixi.topBar.setTries(99);
      } catch (e) {}
    }
    if (state.game && state.game.pixi && state.settings.autoRetry) {
      try { state.game.pixi.gameTimeScale = Number(state.settings.gameSpeed) || 1; } catch (e) {}
    }
  }

  // ---------- visibility and panic ----------

  function onVisibility() {
    state.backgroundHidden = !!state.settings.hideOnBackground && document.hidden;
    applyVisibility();
  }

  var tapCount = 0;
  var tapLast = 0;
  function panicTap(e) {
    if (!state.settings.ghost) return;
    var now = Date.now();
    if (now - tapLast > 900) tapCount = 0;
    tapLast = now;
    tapCount++;
    if (tapCount >= 3) {
      tapCount = 0;
      state.settings.ghost = false;
      applyVisibility();
      toast("restored");
      nativeHaptic("success");
    }
  }

  function init() {
    if (document.getElementById(HOST_ID)) return;
    loadSettings();
    loadStats();
    loadHistory();
    loadGameLog();
    patchZero(null);
    buildPanel();
    applySettings();
    renderTab();
    on(document, "visibilitychange", onVisibility);
    on(window, "pointerdown", panicTap, true);
    on(window, "resize", clampPanel);
    setInterval(tick, 450);
    setTimeout(tick, 300);
    setTimeout(function () {
      nativeChrome();
      nativeWake();
      dlog("boot", VERSION);
    }, 1200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

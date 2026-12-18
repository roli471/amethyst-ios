/* ---------- storage ---------- */

function storeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function storeSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) {}
}
function storeRemove(key) {
  try { localStorage.removeItem(key); } catch (e) {}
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
      if (!Object.prototype.hasOwnProperty.call(stored, k)) continue;
      if (typeof stored[k] === typeof DEFAULTS[k]) out[k] = stored[k];
    }
  }
  out.completionDelay = clampCompletionDelay(out.completionDelay);
  out.hidden = false;
  state.settings = out;
  state.hidden = false;
}

/* 1–30 s hold before a lesson finish, next-lesson hop or game retry fires.
   Shared by live/autopilot, the one-tap win, slow complete and games. */
function clampCompletionDelay(value) {
  var n = Math.round(Number(value));
  if (!isFinite(n)) n = Number(DEFAULTS.completionDelay) || 5;
  return Math.max(1, Math.min(30, n));
}

function completionDelayMs() {
  var raw = state.settings && state.settings.completionDelay != null
    ? state.settings.completionDelay
    : DEFAULTS.completionDelay;
  return clampCompletionDelay(raw) * 1000;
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
    slides: 0, autoTaps: 0, wins: 0, slowWins: 0, gameScores: 0,
    sessions: 0, pilotRuns: 0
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

/* ---------- dom ---------- */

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
function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function icon(name, cls) {
  var svg = ICONS[name] || "";
  return '<span class="ic ' + (cls || "") + '">' + svg + "</span>";
}
function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, Math.max(0, ms)); });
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

function plusSegments(text) {
  var list = plusTokens(text);
  if (list.length) return list;
  var out = [];
  var re = /\+\+([^\s<]+)/g;
  var s = String(text == null ? "" : text);
  var m;
  while ((m = re.exec(s))) {
    var t = plain(m[1]);
    if (t) out.push(t);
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
    var plus = plusSegments(inner);
    if (plus.length) out.push(unique(plus).join(" / "));
    else {
      var clean = plain(inner.replace(/^--/g, ""));
      if (clean) out.push(clean);
    }
    i = close + 1;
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

/* ---------- text matching ---------- */

function normLabel(text) {
  var s = plain(text).toLowerCase();
  try { s = s.normalize("NFKD"); } catch (e) {}
  return s
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\u4e00-\u9fff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  var la = a.length, lb = b.length;
  if (!la) return lb;
  if (!lb) return la;
  if (la > 60 || lb > 60) return Math.abs(la - lb);
  var prev = [];
  var cur = [];
  var i, j;
  for (j = 0; j <= lb; j++) prev[j] = j;
  for (i = 1; i <= la; i++) {
    cur[0] = i;
    for (j = 1; j <= lb; j++) {
      var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    var tmp = prev; prev = cur; cur = tmp;
  }
  return prev[lb];
}

function similarity(a, b) {
  a = normLabel(a);
  b = normLabel(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.indexOf(b) !== -1 || b.indexOf(a) !== -1) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length) * 0.9 + 0.1;
  }
  var at = a.split(" ");
  var bt = b.split(" ");
  var hits = 0;
  for (var i = 0; i < at.length; i++) {
    if (bt.indexOf(at[i]) !== -1) hits++;
  }
  var jaccard = hits / Math.max(1, at.length + bt.length - hits);
  var lev = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  return Math.max(jaccard, lev);
}

/* ---------- colour ---------- */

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

/* ---------- misc ---------- */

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

function speak(text, options) {
  try {
    if (!window.speechSynthesis) { toast("speech unavailable"); return; }
    var text2 = String(text || "");
    if (!text2) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text2);
    u.lang = (document.documentElement.lang || navigator.language || "en").slice(0, 2);
    u.rate = (options && options.rate) || 0.95;
    u.pitch = (options && options.pitch) || 1.02;
    u.volume = options && typeof options.volume === "number" ? options.volume : 1;
    window.speechSynthesis.speak(u);
    if (!options || !options.silent) toast(options && options.whisper ? "whisper" : "speaking");
  } catch (e) { toast("speech failed"); }
}

function dlog(name, data) {
  var entry = { t: Date.now(), name: name, data: data == null ? "" : data };
  state.debugLog.unshift(entry);
  if (state.debugLog.length > 240) state.debugLog.length = 240;
  if (state.settings && state.settings.debug) {
    try { console.log("[amethyst]", name, data); } catch (e) {}
  }
}

function openExternal(url) {
  try { window.open(url, "_blank"); } catch (e) { location.href = url; }
}

/* ---------- feedback ---------- */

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

function confettiBurst(strength) {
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
  var accent = state.settings.accent || "#b18cff";
  var colors = [accent, "#ffd166", "#ff8fab", "#66d9ff", "#c084fc", "#5eead4"];
  var count = strength === "small" ? 34 : 96;
  var parts = [];
  for (var i = 0; i < count; i++) {
    parts.push({
      x: w * (0.16 + Math.random() * 0.68),
      y: h * 0.26 + Math.random() * 48,
      vx: (Math.random() - 0.5) * 7.5,
      vy: -3 - Math.random() * 5.5,
      g: 0.13 + Math.random() * 0.1,
      s: 3 + Math.random() * 5,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.28,
      c: colors[(Math.random() * colors.length) | 0],
      shard: state.settings.winShards && Math.random() > 0.55
    });
  }
  var start = Date.now();
  var last = start;
  function frame() {
    var now = Date.now();
    var dt = Math.min(2, (now - last) / 16.67);
    last = now;
    ctx.clearRect(0, 0, w, h);
    for (var j = 0; j < parts.length; j++) {
      var p = parts[j];
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.shard) {
        ctx.beginPath();
        ctx.moveTo(0, -p.s * 0.6);
        ctx.lineTo(p.s * 0.55, p.s * 0.5);
        ctx.lineTo(-p.s * 0.5, p.s * 0.35);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      }
      ctx.restore();
    }
    if (now - start < 1750) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, w, h);
  }
  requestAnimationFrame(frame);
}


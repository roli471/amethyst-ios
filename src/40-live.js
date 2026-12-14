/* ---------- live state ---------- */

function readPrompt() {
  var slide = state.slide;
  if (!slide) return "";
  var plan = state.info || analyzeSlide(slide);
  if (plan && plan.instruction) return plan.instruction;
  var node = slideScope(slide);
  var candidates = node.querySelectorAll(
    '[class*="title"], [class*="question"], [class*="prompt"], [class*="instruction"], h1, h2'
  );
  for (var i = 0; i < candidates.length && i < 12; i++) {
    var text = plain(candidates[i].textContent);
    if (text && text.length > 3 && text.length < 240) return text;
  }
  return plan && plan.trainer !== "slide" ? plan.trainer : "";
}

function dotCounts() {
  var out = { green: 0, red: 0, total: 0 };
  var scope = state.slide ? slideScope(state.slide) : document.body;
  var nodes;
  try {
    nodes = scope.querySelectorAll(
      '[class*="dot"], [class*="indicator"], [class*="step"], [class*="stripe"]'
    );
  } catch (e) { nodes = []; }
  for (var i = 0; i < nodes.length && i < 200; i++) {
    var cls = String(nodes[i].className || "");
    if (!/dot|indicator|step|stripe/i.test(cls)) continue;
    if (/container|wrapper|row|list/i.test(cls)) continue;
    var style = window.getComputedStyle(nodes[i]);
    var bg = (style.backgroundColor || "") + " " + (style.borderColor || "");
    var isGreen = /green|success|correct/i.test(cls) ||
      /91,\s*2\d\d|16\d,\s*2\d\d|4,\s*18\d|34,\s*197|52,\s*211|0,\s*2\d\d/.test(bg);
    var isRed = /red|error|wrong/i.test(cls) ||
      /2\d\d,\s*(5\d|6\d|7\d),\s*(5\d|6\d|7\d)/.test(bg);
    if (isGreen) out.green++;
    if (isRed) out.red++;
    if (isGreen || isRed) out.total++;
  }
  return out;
}

function progressStats(lp) {
  try {
    var bar = scriptValue(lp, "progressBar");
    if (!bar || typeof bar.getStats !== "function") return null;
    var stats = bar.getStats();
    if (!stats || typeof stats !== "object") return null;
    var total = stats.totalProgressElements || stats.total || 0;
    var green = stats.totalGreen || 0;
    var red = stats.totalRed || 0;
    var percent = total ? Math.round(green / total * 100) : 0;
    return { green: green, red: red, total: total, percent: percent };
  } catch (e) { return null; }
}

function lessonMeta(lp, slide) {
  var level = scriptValue(slide, "levelParams") || {};
  var index = Number(scriptValue(lp, "currentSlideIndex")) || 0;
  var slides = scriptValue(lp, "slides");
  var total = Array.isArray(slides) ? slides.length : 0;
  return {
    title: plain(level.title || level.name || "") || (state.info && state.info.levelTitle) || "",
    index: index + 1,
    total: total,
    part: scriptValue(lp, "currentLessonPart") || scriptValue(lp, "lessonPart") || ""
  };
}

function paintHero(lp, slide) {
  var refs = state.lessonRefs;
  if (!refs || !refs.hero) return;
  var plan = state.info;
  var meta = lessonMeta(lp, slide);
  var trainer = plan ? plan.trainer : "-";
  var title = meta.title || "Lesson";
  refs.hero.innerHTML = "";
  var top = h("div", "hero-top");
  var pill = h("span", "pill");
  pill.innerHTML = '<span class="pulse-dot"></span>' + esc(trainer);
  top.appendChild(pill);
  if (meta.total) {
    var pageno = h("span", "hero-page", "slide " + meta.index + " / " + meta.total);
    top.appendChild(pageno);
  }
  refs.hero.appendChild(top);
  var h1 = h("div", "hero-title", title);
  refs.hero.appendChild(h1);
  if (plan && plan.instruction) {
    refs.hero.appendChild(h("div", "hero-sub", plan.instruction));
  } else {
    var prompt = readPrompt();
    if (prompt) refs.hero.appendChild(h("div", "hero-sub", prompt));
  }
  var answer = h("div", "hero-answer");
  var answerLabel = h("span", "hero-answer-label", "ANSWER");
  var answerText = h("div", "hero-answer-text");
  answerText.textContent = plan ? plan.answer : "Open a lesson to see the answer.";
  if (state.settings.privacyBlur) answerText.classList.add("blurred");
  answerText.setAttribute("spellcheck", "false");
  on(answerText, "click", function () {
    if (!state.settings.privacyBlur) return;
    state.answerRevealUntil = Date.now() + 6000;
    answerText.classList.remove("blurred");
    setTimeout(function () {
      if (state.settings.privacyBlur && Date.now() >= state.answerRevealUntil && answerText.isConnected) {
        answerText.classList.add("blurred");
      }
    }, 6100);
  });
  var copy = h("button", "icon-btn hero-copy");
  copy.innerHTML = icon("copy");
  copy.title = "copy answer";
  on(copy, "click", function () {
    var text = state.info ? state.info.answer : "";
    if (text) copyText(text);
  });
  var speakBtn = h("button", "icon-btn hero-speak");
  speakBtn.innerHTML = icon("speak");
  speakBtn.title = "speak answer";
  on(speakBtn, "click", function () {
    var text = state.info ? state.info.answer : "";
    if (text) speak(text);
  });
  if (!(state.settings.showInstr && plan && plan.instruction)) {
    var sub = refs.hero.querySelector(".hero-sub");
    if (sub) sub.remove();
  }
  answer.appendChild(answerLabel);
  answer.appendChild(answerText);
  answer.appendChild(copy);
  answer.appendChild(speakBtn);
  refs.hero.appendChild(answer);
  if (state.settings.showNote && plan && plan.note) {
    refs.hero.appendChild(h("div", "hero-note", plan.note));
  }
  refs.hero.classList.toggle("large", !!state.settings.largeAnswer);
  refs.hero.classList.toggle("mono", !!state.settings.answerMono);
  refs.hero.classList.toggle("glow", !!state.settings.answerGlow);
  if (refs.answer) {
    refs.answer.textContent = plan ? plan.answer : "open a lesson to see the answer";
  }
  if (refs.lessonTitle) {
    refs.lessonTitle.textContent = meta.title || "Lesson";
  }
  if (refs.lessonSub) {
    refs.lessonSub.textContent = meta.total
      ? "Slide " + meta.index + " of " + meta.total + " · " + (plan ? plan.trainer : "")
      : "Waiting for the level player";
  }
}

function paintMainAnswer() {
  var node = byRole("answer-text");
  if (!node) return;
  var plan = state.info;
  node.textContent = plan ? plan.answer : "open a lesson to see the answer";
  node.classList.toggle("large", !!state.settings.largeAnswer);
  node.classList.toggle("mono", !!state.settings.answerMono);
}

function paintSlideMeta(lp, slide) {
  var plan = state.info;
  var refs = state.lessonRefs;
  if (!plan) {
    if (refs && refs.meta) refs.meta.textContent = "no lesson open";
    return;
  }
  var meta = lessonMeta(lp, slide);
  if (refs && refs.meta) {
    refs.meta.textContent = (plan.trainer || "slide") + (meta.total ? " · " + meta.index + "/" + meta.total : "");
  }
  if (refs && refs.stepPlan) {
    var list = plan.steps || [];
    var lines = [];
    for (var i = 0; i < list.length && i < 8; i++) {
      var s = list[i];
      if (s.kind === "tap" || s.kind === "tapOrType") lines.push((i + 1) + ". tap " + s.label);
      else if (s.kind === "type") lines.push((i + 1) + ". type " + s.text);
      else if (s.kind === "drag") lines.push((i + 1) + ". drag " + s.from + " → " + s.to);
      else if (s.kind === "continue") lines.push((i + 1) + ". continue");
      else if (s.kind === "tapIndex") lines.push((i + 1) + ". picture " + (s.index + 1));
      else if (s.kind === "dot") lines.push((i + 1) + ". fill " + s.count + " dots");
    }
    refs.stepPlan.textContent = lines.length ? lines.join("\n") : "manual — use highlight or solution";
  }
}

function paintProgress(lp) {
  var refs = state.lessonRefs;
  var stats = progressStats(lp);
  var dots = dotCounts();
  var green = stats ? stats.green : dots.green;
  var red = stats ? stats.red : dots.red;
  var total = stats ? stats.total : dots.total;
  var percent = total ? Math.round(green / total * 100) : 0;
  var text = green + " green / " + red + " red / " + (total || "?") + " total";
  if (state.lastProgress !== text) state.lastProgress = text;
  if (refs && refs.progressText) refs.progressText.textContent = text;
  if (refs && refs.progressFill) refs.progressFill.style.width = percent + "%";
  if (refs && refs.progressPercent) refs.progressPercent.textContent = percent + "%";
  var footChip = byRole("progress-chip");
  if (footChip) footChip.textContent = percent + "%";
  if (state.settings.progressGlow && lp) {
    var bar = scriptValue(lp, "progressBar");
    var el = refElement(bar);
    if (el && !el.classList.contains("amethyst-glow")) el.classList.add("amethyst-glow");
  }
}

function paintStats(lp) {
  if (!state.stats) return;
  var refs = state.lessonRefs;
  var line = state.stats.slides + " slides · " + state.stats.autoTaps + " taps · " +
    state.stats.wins + " wins · " + state.stats.gameScores + " scores";
  if (refs && refs.statLine) refs.statLine.textContent = line;
  if (byRole("stat-line")) byRole("stat-line").textContent = line;
  var pilot = byRole("pilot-state");
  if (pilot) {
    var p = state.pilot;
    var label = "hold";
    if (pilotArmed()) {
      if (p.busy) label = "acting";
      else if (p.phase === "step") label = "step " + Math.min(p.index + 1, (p.plan && p.plan.steps.length) || 1) +
        "/" + ((p.plan && p.plan.steps.length) || 1);
      else if (p.phase === "advance") label = "advance";
      else if (p.phase === "done") label = "lesson done";
      else label = "watching";
    }
    pilot.textContent = label;
  }
  if (els.pilotChip) {
    els.pilotChip.innerHTML = "<b>" + esc(pilotArmed() ? "auto" : "hold") + "</b>";
    els.pilotChip.classList.toggle("warn", !pilotArmed());
  }
  paintStatusChip();
}

function paintStatusChip() {
  if (!root) return;
  var node;
  var list = root.querySelectorAll('[data-role="status-text"]');
  if (!list.length) return;
  node = list[0];
  var text;
  if (pilotArmed()) text = state.pilot.phase === "done" ? "finish" : "auto";
  else if (state.slide) text = "live";
  else text = "waiting";
  node.textContent = text;
  var chip = node.parentNode;
  if (chip && chip.classList) {
    chip.classList.toggle("warn", text === "waiting");
  }
}

function syncShellModes() {
  if (!root) return;
  var s = state.settings;
  root.classList.toggle("is-compact", !!s.compact);

  root.classList.toggle("no-anim", !s.animations);
  root.classList.toggle("no-blur", !s.blur);
  root.classList.toggle("solid", (Number(s.opacity) || 100) >= 100);
  root.classList.toggle("no-shadow", !s.shadow);
  root.classList.toggle("rainbow", !!s.rainbow);
  root.classList.toggle("scanlines", !!s.scanlines);
  root.classList.toggle("rail-labels", !!s.railLabels);
  root.classList.toggle("rail-labels-off", !s.railLabels);
  root.classList.toggle("density-compact", s.density === "compact");
  if (els.foot) els.foot.style.display = s.showFooter ? "" : "none";
  if (els.clockChip) els.clockChip.style.display = s.showClock ? "" : "none";
  var railVer = els.rail ? els.rail.querySelector(".rail-foot") : null;
  if (railVer) railVer.style.display = s.showVersion ? "" : "none";
  var panelW = Math.max(340, Math.min(1100, Number(s.width) || 560));
  var panelH = Math.max(380, Math.min(1200, Number(s.panelH) || 720));
  if (s.compact) panelH = Math.round(panelH * 0.72);
  root.style.setProperty("--accent", s.accent);
  root.style.setProperty("--accent-soft", rgba(s.accent, 0.2));
  root.style.setProperty("--accent-line", rgba(s.accent, 0.5));
  root.style.setProperty("--radius", (Number(s.radius) || 14) + "px");
  root.style.setProperty("--fs", (Number(s.fontSize) || 14) + "px");
  root.style.setProperty("--panel-w", panelW + "px");
  root.style.setProperty("--panel-h", panelH + "px");
  if (els.shell && window.innerWidth <= 760 && s.sizeCustom) {
    els.shell.style.width = Math.min(panelW, window.innerWidth - 16) + "px";
    els.shell.style.height = Math.min(panelH, window.innerHeight - 16) + "px";
  }
  root.style.setProperty("--panel-a", String((Number(s.opacity) || 100) / 100));
  var theme = THEMES[s.theme] || THEMES.void;
  for (var k in theme) root.style.setProperty("--" + k.replace(/[A-Z]/g, function (m) { return "-" + m.toLowerCase(); }), theme[k]);
  var alpha = Math.max(0.65, Math.min(1, (Number(s.opacity) || 100) / 100));
  root.style.setProperty("--bg-a", rgba(theme.bg, alpha));
  root.style.setProperty("--bg2-a", rgba(theme.bg2, alpha));
  applyDim();
  document.documentElement.classList.toggle("amethyst-page-accent", !!s.accentPage);
}

function applyDim() {
  if (!els.dim) return;
  var amount = Number(state.settings.dim) || 0;
  els.dim.style.opacity = String(amount / 100);
  els.dim.style.display = amount > 0 && !state.hidden ? "block" : "none";
}
function syncBubble() {
  if (!els.orb) return;
  var s = state.settings;
  els.orb.classList.toggle("hidden-bubble", !!s.streamMinimal);
  els.orb.style.setProperty("--bubble-a", String((Number(s.bubbleOpacity) || 45) / 100));
  els.orb.style.setProperty("--bubble-size", (Number(s.bubbleSize) || 34) + "px");
  els.orb.classList.toggle("bubble-label", s.bubbleStyle === "label");
  els.orb.title = state.captured ? "" : "amethyst";
  if (s.bubbleStyle === "label") {
    var txt = els.orb.querySelector(".bubble-text");
    if (txt) txt.textContent = s.bubbleLabel || "§";
  }
}

function updateLive(lp, slide) {
  state.lp = lp;
  state.slide = slide;
  var plan = state.info || analyzeSlide(slide);
  state.info = plan;
  state.plan = plan;

  var meta = lessonMeta(lp, slide);
  if (state.settings.showLevelTitle) {
    if (byRole("hero-title") && byRole("hero-title").textContent !== (meta.title || "Lesson")) {
      paintHero(lp, slide);
    }
  }
  paintSlideMeta(lp, slide);
  paintProgress(lp);
  paintStats(lp);
  maybeRefreshHighlight();
  updateBeacons();
  positionMarks();
}

function onSlide(lp, slide, key) {
  state.lp = lp;
  state.slide = slide;
  state.key = key;
  var plan = analyzeSlide(slide);
  state.info = plan;
  state.plan = plan;
  pushHistory(plan);
  paintHero(lp, slide);
  paintMainAnswer();
  paintSlideMeta(lp, slide);
  refreshHighlight();
  updateBeacons();
  ghostPublish(plan, lp, false);
  if (state.settings.hapticAnswer) nativeHaptic("light");
  if (state.settings.toastSlide) toast("slide · " + plan.trainer);
  if (state.captured && state.settings.whisperOnCapture) {
    speak(plan.answer, { whisper: true, silent: true, volume: 0.4 });
  }
}

/* ---------- beacons ---------- */

function clearBeacons() {
  if (!els.beacon) return;
  while (els.beacon.firstChild) els.beacon.removeChild(els.beacon.firstChild);
}

function makeBeacon(rect, label) {
  if (!els.beacon) return;
  var node = h("div", "beacon");
  node.innerHTML = '<span class="beacon-dot"></span>' +
    (label ? '<span class="beacon-label">' + esc(label) + "</span>" : "");
  node.style.left = rect.left + "px";
  node.style.top = (rect.top - 10) + "px";
  els.beacon.appendChild(node);
}

function updateBeacons() {
  if (state.settings.answerBeacon) {
    clearBeacons();
    var plan = state.plan;
    var slide = state.slide;
    if (!plan || !slide) return;
    var used = [];
    var count = 0;
    var options = optionElements(slide);
    for (var i = 0; i < plan.steps.length && count < 3; i++) {
      var step = plan.steps[i];
      if (step.kind === "tap" || step.kind === "tapOrType") {
        var hit = pickOption(options, step.label, used);
        if (hit) { makeBeacon(hit.rect, step.label); used.push(hit.el); count++; }
      }
    }
  } else if (els.beacon && els.beacon.firstChild) {
    clearBeacons();
  }
}

/* ---------- tick ---------- */

function tick() {
  var lp = currentPlayer();
  state.lp = lp;
  if (lp) {
    var slide = scriptValue(lp, "currentSlide");
    if (slide) {
      state.slide = slide;
      var key = slideKey(lp, slide);
      if (key !== state.key) {
        onSlide(lp, slide, key);
      } else {
        updateLive(lp, slide);
      }
    }
  } else if (state.key) {
    state.key = "";
    state.slide = null;
    state.info = null;
    state.plan = null;
    clearMarks();
    updateBeacons();
    paintMainAnswer();
    paintHero(null, null);
  }
  if (state.decorClock && Date.now() - state.decorClock > 9000) {
    state.decorClock = 0;
  }
  maybeAutoBeep();
  pilotTick();
  publishFrame();
  if (state.settings.showClock) paintClock();
}

var lastBeepKey = "";
function maybeAutoBeep() {
  if (!state.captured && !state.settings.sounds) return;
  if (!state.settings.sounds) return;
  var lp = state.lp;
  if (!lp) return;
  var slide = state.slide;
  if (!slide) return;
  var key = state.key;
  if (key === lastBeepKey) return;
  lastBeepKey = key;
  beep(680, 0.05, "sine");
}

function paintClock() {
  var node = byRole("clock");
  if (!node) return;
  var d = new Date();
  node.textContent = String(d.getHours()).padStart(2, "0") + ":" +
    String(d.getMinutes()).padStart(2, "0");
}


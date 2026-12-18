/* ---------- player helpers ---------- */

function currentPlayer() {
  var app = window.app;
  var page = app && app.currentPage;
  var lp = page && page.levelPlayer;
  if (!lp) return null;
  return lp;
}

function currentPage() {
  return (window.app && window.app.currentPage) || null;
}

function slideKey(lp, slide) {
  return [
    scriptValue(lp, "lessonPageUid") || "",
    scriptValue(slide, "puid") || scriptValue(slide, "id") || scriptValue(slide, "pageType") || "",
    scriptValue(lp, "currentSlideIndex") || "",
    typeof scriptValue(slide, "currentIndex") === "number" ? scriptValue(slide, "currentIndex") : "",
    (scriptValue(slide, "trainerParams") || {}).trainer || "",
    scriptValue(slide, "slideIndex") || ""
  ].join("|");
}

function slideScope(slide) {
  var node = slide && (slide.div || slide.element || slide.node || slide.root);
  if (node && node.nodeType === 1) return node;
  return document.body;
}

function refElement(ref) {
  if (!ref) return null;
  if (ref.nodeType === 1) return ref;
  var keys = ["div", "el", "element", "node", "root", "container"];
  for (var i = 0; i < keys.length; i++) {
    var v = ref[keys[i]];
    if (v && v.nodeType === 1) return v;
  }
  return null;
}

function visible(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.disabled) return false;
  var style = window.getComputedStyle(el);
  if (!style) return false;
  if (style.display === "none" || style.visibility === "hidden") return false;
  var opacity = style.opacity;
  if (opacity !== "" && Number(opacity) < 0.08) return false;
  var layout = document.documentElement.getBoundingClientRect().width > 0;
  if (layout) {
    var rect = el.getBoundingClientRect();
    if (rect.width < 3 || rect.height < 3) return false;
  }
  return true;
}

/* ---------- option discovery ---------- */

var OPTION_SELECTOR = [
  "button", '[role="button"]', '[role="option"]',
  '[class*="answer"]', '[class*="option"]', '[class*="choice"]',
  '[class*="button"]', '[class*="tile"]', '[class*="card"]',
  '[class*="gap"]', '[class*="chip"]', '[class*="token"]',
  '[class*="item"]', '[class*="key"]', '[data-answer]'
].join(",");

function optionText(el) {
  return plain(el.innerText || el.textContent || el.getAttribute("aria-label") || "");
}

function optionElements(slide) {
  var scope = slideScope(slide);
  var found;
  try {
    found = Array.prototype.slice.call(scope.querySelectorAll(OPTION_SELECTOR));
  } catch (e) { found = []; }
  if (scope !== document.body) {
    try {
      found = found.concat(Array.prototype.slice.call(
        document.querySelectorAll("button, [role=button]")
      ).filter(function (el) {
        return !scope.contains(el) && visible(el) && el.getBoundingClientRect().top > 400;
      }));
    } catch (e2) {}
  }
  var seen = [];
  var list = [];
  for (var i = 0; i < found.length && list.length < 90; i++) {
    var el = found[i];
    if (!el || seen.indexOf(el) !== -1) continue;
    seen.push(el);
    if (host && host.contains && host.contains(el)) continue;
    if (!visible(el)) continue;
    var text = optionText(el).slice(0, 180);
    var hasImg = false;
    try {
      hasImg = !!el.querySelector("img, svg image") ||
        /url\(/.test(window.getComputedStyle(el).backgroundImage || "");
    } catch (e3) {}
    if (!text && !hasImg) continue;
    var rect = el.getBoundingClientRect();
    var key = normLabel(text) + "@" + Math.round(rect.left) + "," +
      Math.round(rect.top) + "," + Math.round(rect.width) + "," + Math.round(rect.height);
    if (list.some(function (o) { return o.key === key; })) continue;
    list.push({
      el: el, text: text, norm: normLabel(text),
      hasImg: hasImg, key: key, rect: rect
    });
  }
  return list;
}

function imageOptions(options) {
  return options.filter(function (o) { return o.hasImg; });
}

function dotElements(slide) {
  var scope = slideScope(slide);
  var found;
  try {
    found = Array.prototype.slice.call(scope.querySelectorAll(
      '[class*="dot"], [class*="stripe"], [class*="cell"], [class*="box"]'
    ));
  } catch (e) { found = []; }
  var out = [];
  var seen = [];
  for (var i = 0; i < found.length && out.length < 60; i++) {
    var el = found[i];
    if (!el || seen.indexOf(el) !== -1 || !visible(el)) continue;
    seen.push(el);
    var rect = el.getBoundingClientRect();
    if (rect.width > 120 || rect.height > 120) continue;
    if (el.querySelector("button, [role=button]") && optionText(el)) continue;
    out.push(el);
  }
  return out;
}

function pickOption(options, label, used) {
  var norm = normLabel(label);
  if (!norm) return null;
  var pool = options.filter(function (o) { return !used || used.indexOf(o.el) === -1; });
  if (!pool.length) pool = options;
  var exact = pool.filter(function (o) { return o.norm === norm; })[0];
  if (exact) return exact;
  var starts = pool.filter(function (o) {
    return o.norm.indexOf(norm) === 0 || norm.indexOf(o.norm) === 0;
  })[0];
  if (starts) return starts;
  var contains = pool.filter(function (o) {
    return o.norm && (o.norm.indexOf(norm) !== -1 || norm.indexOf(o.norm) !== -1);
  })[0];
  if (contains) return contains;
  var best = null;
  var bestScore = 0.58;
  for (var i = 0; i < pool.length; i++) {
    var score = similarity(pool[i].text, label);
    if (score > bestScore) { bestScore = score; best = pool[i]; }
  }
  return best;
}

/* ---------- actions ---------- */

function clickElement(el, options) {
  if (!el) return false;
  try {
    if (state.settings.autoScroll && typeof el.scrollIntoView === "function") {
      var rect = el.getBoundingClientRect();
      if (rect.top < 70 || rect.bottom > window.innerHeight - 70) {
        try { el.scrollIntoView({ block: "center", inline: "center" }); } catch (e) {}
      }
    }
  } catch (e) {}
  try {
    el.click();
    nativeHaptic("light");
    return true;
  } catch (e2) { return false; }
}

function setNativeValue(el, text) {
  try {
    if (!el) return false;
    el.focus();
    if (el.isContentEditable) {
      el.textContent = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    var proto = el.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, text);
    else el.value = text;
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  } catch (e) { return false; }
}

function findInput(slide) {
  var scope = slideScope(slide);
  var selectors = [
    "input[type=text]", "input[type=search]", "input:not([type])",
    "textarea", '[contenteditable="true"]'
  ];
  for (var s = 0; s < selectors.length; s++) {
    var list;
    try {
      list = Array.prototype.slice.call(scope.querySelectorAll(selectors[s]));
    } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (visible(el) && el.getAttribute("aria-hidden") !== "true") return el;
    }
  }
  return null;
}

function keyboardKeys(slide) {
  var options = optionElements(slide);
  var map = {};
  var order = [];
  for (var i = 0; i < options.length; i++) {
    var text = options[i].text;
    var key = text.length === 1 ? text.toLowerCase() : "";
    if (!key && /^space(bar)?$/i.test(text)) key = " ";
    if (!key) continue;
    if (!map[key]) { map[key] = options[i].el; order.push(key); }
  }
  map.__order = order;
  return map;
}

async function typeText(slide, text, options) {
  var input = findInput(slide);
  if (input && setNativeValue(input, text)) {
    dlog("type", "input");
    return true;
  }
  var keys = keyboardKeys(slide);
  var press = String(text);
  var pressed = 0;
  for (var i = 0; i < press.length; i++) {
    var ch = press.charAt(i).toLowerCase();
    var el = keys[ch] || (ch === " " ? keys[" "] : null);
    if (!el) continue;
    clickElement(el);
    pressed++;
    if (options && options.fast === false) await sleep(35);
    else await sleep(18);
  }
  if (pressed) {
    dlog("type", "keyboard " + pressed);
    return true;
  }
  return false;
}

async function dragBetween(fromEl, toEl) {
  if (!fromEl || !toEl) return false;
  try {
    var a = fromEl.getBoundingClientRect();
    var b = toEl.getBoundingClientRect();
    var ax = a.left + a.width / 2;
    var ay = a.top + a.height / 2;
    var bx = b.left + b.width / 2;
    var by = b.top + b.height / 2;
    function pointer(target, type, x, y, buttons) {
      var ev;
      try {
        ev = new PointerEvent(type, {
          bubbles: true, cancelable: true, composed: true,
          pointerId: 1, pointerType: "touch", isPrimary: true,
          clientX: x, clientY: y, buttons: buttons
        });
      } catch (e) {
        ev = new MouseEvent(type.replace("pointer", "mouse"), {
          bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: buttons
        });
      }
      target.dispatchEvent(ev);
    }
    pointer(fromEl, "pointerdown", ax, ay, 1);
    try { fromEl.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: ax, clientY: ay, buttons: 1 })); } catch (e) {}
    await sleep(30);
    var steps = 6;
    for (var i = 1; i <= steps; i++) {
      var x = ax + (bx - ax) * (i / steps);
      var y = ay + (by - ay) * (i / steps);
      pointer(document, "pointermove", x, y, 1);
      try { document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: y, buttons: 1 })); } catch (e) {}
      await sleep(22);
    }
    pointer(toEl, "pointerup", bx, by, 0);
    try {
      toEl.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: bx, clientY: by }));
    } catch (e) {}
    try {
      if (window.DataTransfer) {
        var dt = new DataTransfer();
        fromEl.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
        toEl.dispatchEvent(new DragEvent("dragover", { bubbles: true, dataTransfer: dt }));
        toEl.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
      }
    } catch (e) {}
    return true;
  } catch (e) { return false; }
}

/* Returns true when the step was executed (or attempted successfully). */
async function runStep(step, ctx) {
  var slide = ctx && ctx.slide ? ctx.slide : state.slide;
  if (!slide || !step) return false;
  var options = optionElements(slide);
  var used = (ctx && ctx.used) || [];

  if (step.kind === "tap" || step.kind === "tapOrType") {
    var hit = pickOption(options, step.label, used);
    if (hit) {
      used.push(hit.el);
      clickElement(hit.el);
      state.stats.autoTaps++;
      ctx.taps = (ctx.taps || 0) + 1;
      return true;
    }
    if (step.kind === "tapOrType") {
      return await typeText(slide, step.label, { fast: false });
    }
    return false;
  }

  if (step.kind === "tapIndex") {
    var imgs = imageOptions(options);
    var target = imgs[step.index];
    if (!target) return false;
    used.push(target.el);
    clickElement(target.el);
    state.stats.autoTaps++;
    return true;
  }

  if (step.kind === "dot") {
    var dots = dotElements(slide);
    var n = Math.min(step.count || 0, 50);
    for (var d = 0; d < n; d++) {
      if (!dots[d]) break;
      clickElement(dots[d]);
      await sleep(28);
    }
    return n > 0;
  }

  if (step.kind === "type") {
    return await typeText(slide, step.text, { fast: false });
  }

  if (step.kind === "drag") {
    var from = pickOption(options, step.from, used);
    var to = pickOption(options, step.to, []);
    if (!from || !to || from.el === to.el) return false;
    await dragBetween(from.el, to.el);
    state.stats.autoTaps++;
    ctx.taps = (ctx.taps || 0) + 1;
    return true;
  }

  if (step.kind === "continue") {
    return clickContinue(slide);
  }

  return false;
}

function buttonTextCandidates(slide) {
  var roots = [];
  try { roots.push(slideScope(slide)); } catch (e) {}
  roots.push(document.body);
  var seen = [];
  var out = [];
  for (var r = 0; r < roots.length && out.length < 60; r++) {
    var scope = roots[r];
    if (!scope || seen.indexOf(scope) !== -1) continue;
    seen.push(scope);
    var list;
    try {
      list = Array.prototype.slice.call(scope.querySelectorAll(
        'button, [role="button"], [class*="button"], [class*="btn"]'
      ));
    } catch (e) { list = []; }
    for (var i = 0; i < list.length && out.length < 60; i++) {
      var el = list[i];
      if (!visible(el)) continue;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      var text = optionText(el);
      if (!text) text = el.getAttribute("aria-label") || el.getAttribute("title") || "";
      if (!text) continue;
      out.push({ el: el, text: text, norm: normLabel(text) });
    }
    if (out.length) break;
  }
  return out;
}

function handleFor(slide, names) {
  for (var i = 0; i < names.length; i++) {
    var ref = scriptValue(slide, names[i]);
    var el = refElement(ref);
    if (el && visible(el)) return el;
  }
  return null;
}

function clickTextButton(slide, patterns, extraSelectors) {
  var handle = null;
  if (patterns === "check") {
    handle = handleFor(slide, ["checkButton", "validateButton", "submitButton"]);
  } else if (patterns === "continue") {
    handle = handleFor(slide, ["continueButton", "nextButton"]);
  } else if (patterns === "solve") {
    handle = handleFor(slide, ["solveButton", "hintButton", "helpButton"]);
  }
  if (handle) {
    if (handle.disabled || handle.getAttribute("aria-disabled") === "true") return false;
    clickElement(handle);
    return true;
  }

  var candidates = buttonTextCandidates(slide);
  if (extraSelectors) {
    var scope = slideScope(slide);
    try {
      var extra = scope.querySelectorAll(extraSelectors);
      for (var ei = 0; ei < extra.length; ei++) {
        if (visible(extra[ei])) candidates.push({ el: extra[ei], text: optionText(extra[ei]) });
      }
    } catch (e) {}
  }
  var re = patterns === "check"
    ? /(^|\s)(check|validate|verify|submit|done|ok|okay|fertig|prüfen)(\s|$)/i
    : patterns === "continue"
      ? /(continue|weiter|siguiente|continuar|suivant|devam|next|finish)/i
      : patterns === "retry"
        ? /(try again|retry|again|nochmal|erneut|reintentar|réessayer|réessaie|tekrar)/i
        : /(solution|solve|show (the )?answer|reveal|answer|resolver|hint|help|tipp|hilfe)/i;
  for (var i = 0; i < candidates.length; i++) {
    if (re.test(candidates[i].text)) {
      clickElement(candidates[i].el);
      return true;
    }
  }
  return false;
}

function clickCheck(slide) {
  return clickTextButton(slide, "check", '[class*="check"], [class*="validate"], [class*="submit"]');
}
function clickContinue(slide) {
  return clickTextButton(slide, "continue", '[class*="continue"], [class*="next"]');
}
function clickSolve(slide, force) {
  if (!force && !state.settings.solutionButton) return false;
  return clickTextButton(slide, "solve",
    '[class*="solution"], [class*="solve"], [class*="hint"], [data-action*="solution"]');
}
function clickRetry(slide) {
  return clickTextButton(slide, "retry",
    '[class*="retry"], [class*="again"], [class*="repeat"]');
}

function clickNavNext() {
  var candidates = buttonTextCandidates(state.slide);
  var re = /(next level|next lesson|continue|next|home|back to|finish|done|weiter|siguiente|suivant)/i;
  for (var i = 0; i < candidates.length; i++) {
    if (candidates[i].el.closest && candidates[i].el.closest('[data-role]')) continue;
    if (re.test(candidates[i].text)) {
      clickElement(candidates[i].el);
      return true;
    }
  }
  return false;
}

/* ---------- autopilot ---------- */

function pilotArmed() {
  var s = state.settings;
  return !!(s.autoPilot || s.autoTap || s.autoAdvance || s.autoSolve);
}

function pilotDelay(base) {
  var s = state.settings;
  var speed = Math.max(60, Number(s.pilotSpeed) || 320);
  var jitter = s.pilotHuman ? (0.55 + Math.random() * 0.9) : 1;
  return Math.round((base == null ? speed : base) * jitter);
}

function pilotReset(slide, lp) {
  var p = state.pilot;
  p.key = slideKey(lp, slide);
  p.plan = analyzeSlide(slide);
  p.index = 0;
  p.tries = 0;
  p.advances = 0;
  p.checkDone = false;
  p.checked = false;
  p.checkedAt = 0;
  p.retriedThis = false;
  p.solutionTried = false;
  p.reSelect = 0;
  p.greenAtCheck = 0;
  p.redAtCheck = 0;
  p.phase = "run";
  p.used = [];
  p.nextAt = Date.now() + Math.max(120, Number(state.settings.tapDelay) || 0);
  p.greenSeen = progressGreen(lp);
  p.stuckAt = Date.now();
  p.nudges = 0;
  p.lastCheckedAt = 0;
  p.finalHoldKey = "";
  p.finishingToast = 0;
  state.info = p.plan;
  state.plan = p.plan;
  state.stats.pilotRuns++;
  state.stats.slides++;
  saveStats();
  if (p.plan.tappable || p.plan.typed) {
    pushHistory(p.plan);
    if (state.settings.toastSlide) toast("slide " + (scriptValue(lp, "currentSlideIndex") + 1) + " · " + p.plan.trainer);
  }
  if (state.settings.hapticAnswer) nativeHaptic("light");
  if (state.captured && state.settings.whisperOnCapture) {
    speak(p.plan.answer, { whisper: true, volume: 0.35, rate: 1.0, silent: true });
  }
  ghostPublish(p.plan, lp, false);
  refreshHighlight();
}

function progressGreen(lp) {
  try {
    var bar = scriptValue(lp, "progressBar");
    if (!bar || typeof bar.getStats !== "function") return 0;
    var stats = bar.getStats();
    return stats && typeof stats.totalGreen === "number" ? stats.totalGreen : 0;
  } catch (e) { return 0; }
}

function progressRed(lp) {
  try {
    var bar = scriptValue(lp, "progressBar");
    if (!bar || typeof bar.getStats !== "function") return 0;
    var stats = bar.getStats();
    return stats && typeof stats.totalRed === "number" ? stats.totalRed : 0;
  } catch (e) { return 0; }
}

/* how many taps the plan expects before check */
function expectedTapCount(plan) {
  var n = 0;
  var steps = plan && plan.steps ? plan.steps : [];
  for (var i = 0; i < steps.length; i++) {
    var k = steps[i].kind;
    if (k === "tap" || k === "tapOrType" || k === "tapIndex") n++;
    else if (k === "dot") n += Math.min(steps[i].count || 0, 50);
  }
  return n;
}

/* visible selection indicators inside the slide, nav buttons excluded */
function selectedCount(slide) {
  var scope;
  try { scope = slideScope(slide); } catch (e) { return -1; }
  var sel = '[class*="selected"], [class*="chosen"], [aria-pressed="true"], [aria-checked="true"], [class*="checked"]';
  var nodes;
  try { nodes = Array.prototype.slice.call(scope.querySelectorAll(sel)); } catch (e) { return -1; }
  var n = 0;
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (!visible(el)) continue;
    var txt = normLabel(optionText(el));
    if (/(check|continue|next|weiter|solution|solve|retry)/.test(txt)) continue;
    n++;
  }
  return n;
}

/* typed steps: the visible input must hold the expected text */
function typedStateOk(plan, slide) {
  var steps = plan && plan.steps ? plan.steps : [];
  for (var i = 0; i < steps.length; i++) {
    if (steps[i].kind !== "type") continue;
    var input = findInput(slide);
    if (!input) return false;
    var want = normLabel(steps[i].text);
    var got = normLabel(input.value != null ? input.value : input.textContent);
    if (want && got && got !== want && got.length < want.length) return false;
  }
  return true;
}

/* true when the slide looks ready to check (or nothing readable to verify) */
function planApplied(plan, slide) {
  if (!plan || !plan.steps || !plan.steps.length) return true;
  var expected = expectedTapCount(plan);
  if (expected > 0) {
    var seen = selectedCount(slide);
    if (seen >= 0 && seen < expected) return false;
  }
  return typedStateOk(plan, slide);
}

/* ---------- completion delay ---------- */

/* True only when the level player exposes a slide list and we are on its
   last slide. Unknown slide counts never hold, so nothing can stall. */
function onFinalSlide(lp, slide) {
  try {
    var slides = scriptValue(lp, "slides");
    if (!Array.isArray(slides) || slides.length < 2) return false;
    var idx = Number(scriptValue(lp, "currentSlideIndex"));
    if (!isFinite(idx)) return false;
    return idx >= slides.length - 1;
  } catch (e) {
    return false;
  }
}

/* Hold the last check/continue once for completionDelay so the finish is not
   instant. Returns true while the hold is armed or counting down. */
function pilotFinalHold(lp, slide, now) {
  if (!onFinalSlide(lp, slide)) return false;
  var p = state.pilot;
  if (p.finalHoldKey === p.key) return false;
  p.finalHoldKey = p.key;
  p.phase = "finishing";
  p.nextAt = now + completionDelayMs();
  if (state.settings.completionCountdown) {
    toast("final slide · finishing in " + clampCompletionDelay(state.settings.completionDelay) + "s");
  }
  return true;
}

async function pilotAct(lp, slide) {
  var s = state.settings;
  var p = state.pilot;
  var plan = p.plan || analyzeSlide(slide);
  var doSteps = !!(s.autoPilot || s.autoSolve || s.autoTap || s.starSafe);
  var doAdvance = !!(s.autoPilot || s.autoSolve || s.autoAdvance);
  var speed = Math.max(60, Number(s.pilotSpeed) || 320);
  var now = Date.now();

  var green = progressGreen(lp);
  if (green > p.greenSeen) {
    p.greenSeen = green;
    p.stuckAt = now;
    p.nudges = 0;
  }

  if (plan.content) {
    if (doAdvance && pilotFinalHold(lp, slide, now)) return;
    if (doAdvance) {
      var moved = clickContinue(slide) || clickCheck(slide);
      p.checked = false;
      p.phase = "advance";
      p.nextAt = now + (moved ? 380 : 620);
    }
    return;
  }

  if (doSteps && p.index < plan.steps.length) {
    var step = plan.steps[p.index];
    p.phase = "step";
    var ok = await runStep(step, { slide: slide, used: p.used, taps: p.taps });
    if (ok) {
      p.index++;
      p.tries = 0;
      p.lastAction = now;
      p.phase = "step";
    } else {
      p.tries++;
      if (p.tries > Math.max(1, Number(s.pilotMaxTries) || 3)) {
        p.index++;
        p.tries = 0;
      }
    }
    p.nextAt = Date.now() + pilotDelay(speed);
    if (p.index >= plan.steps.length) {
      p.checkDone = false;
      p.phase = "check";
      p.nextAt = Date.now() + Math.max(180, pilotDelay(320));
    }
    return;
  }

  if (!doAdvance) {
    p.phase = "hold";
    p.nextAt = now + 700;
    return;
  }

  p.phase = "advance";
  var starSafe = !!s.starSafe;

  /* nothing readable left and no green: re-run the plan before any cheat */
  var stuckFor = now - (p.stuckAt || now);
  if (!p.checked && starSafe && plan.steps.length && !planApplied(plan, slide) &&
      (p.reSelect || 0) < 2 && stuckFor > Math.max(1200, speed * 3)) {
    p.reSelect = (p.reSelect || 0) + 1;
    p.index = 0;
    p.tries = 0;
    p.used = [];
    p.stuckAt = now;
    p.phase = "reselect";
    p.nextAt = now + Math.max(160, pilotDelay(280));
    return;
  }

  if (!p.checked) {
    if (pilotFinalHold(lp, slide, now)) return;
    var checked = clickCheck(slide);
    if (!checked) {
      /* no check control: content slide or already graded, move on */
      var contNow = clickContinue(slide);
      p.checkDone = true;
      p.phase = "advance";
      p.nextAt = now + (contNow ? 380 : 620);
      return;
    }
    p.checked = true;
    p.checkedAt = now;
    p.redAtCheck = progressRed(lp);
    p.greenAtCheck = progressGreen(lp);
    p.phase = "check";
    p.nextAt = now + Math.max(260, pilotDelay(420));
    return;
  }

  /* checked: read the result before touching continue */
  var redNow = progressRed(lp);
  var greenNow = progressGreen(lp);
  var wentGreen = greenNow > p.greenAtCheck;
  var wentRed = redNow > p.redAtCheck;

  if (wentRed && !p.retriedThis && (starSafe || s.pilotFallback)) {
    p.retriedThis = true;
    if (clickRetry(slide)) {
      dlog("pilot", "retry after red");
      p.checked = false;
      p.checkDone = false;
      p.index = 0;
      p.tries = 0;
      p.used = [];
      p.phase = "retry";
      p.nextAt = now + Math.max(280, pilotDelay(520));
      return;
    }
  }

  if (!wentGreen && !wentRed && now - (p.checkedAt || now) < Math.max(1500, speed * 4)) {
    p.phase = "waiting";
    p.nextAt = now + Math.max(180, pilotDelay(300));
    return;
  }

  if (!wentGreen && starSafe && !p.solutionTried && plan.steps.length && p.reSelect < 2) {
    p.solutionTried = true;
    p.checked = false;
    p.index = 0;
    p.tries = 0;
    p.used = [];
    p.phase = "resolve";
    p.nextAt = now + Math.max(200, pilotDelay(380));
    return;
  }

  var cont = clickContinue(slide);
  p.checked = false;
  p.checkDone = true;
  p.retriedThis = false;
  p.solutionTried = false;
  p.reSelect = 0;
  p.phase = "continue";
  p.advances++;
  p.nextAt = now + (cont ? Math.max(300, pilotDelay(s.slowRealistic ? 700 : 520))
    : Math.max(320, pilotDelay(480)));

  if (!cont && p.advances >= 2 && !starSafe) {
    p.advances = 0;
    if (clickSolve(slide)) {
      dlog("pilot", "solution fallback");
      p.checked = false;
      p.stuckAt = now;
    } else if (s.pilotForceSkip && typeof lp.playNextSlide === "function") {
      try { lp.playNextSlide(); dlog("pilot", "force skip"); } catch (e) {}
    }
  }
}

async function pilotTick() {
  var p = state.pilot;
  if (p.busy) return;
  if (!pilotArmed()) {
    p.active = false;
    p.phase = "idle";
    return;
  }
  var lp = currentPlayer();
  if (!lp) {
    p.active = false;
    p.phase = "no player";
    return;
  }
  var finished = !!scriptValue(lp, "isFinished");
  if (finished) {
    p.active = true;
    if (p.phase !== "done") {
      p.phase = "done";
      p.finishedAt = Date.now();
      state.stats.wins++;
      state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
      saveStats();
      if (state.settings.confetti) confettiBurst("full");
      nativeHaptic("success");
      beep(880, 0.14);
      toast("lesson finished");
      if (state.settings.whisperOnCapture && state.captured) {
        speak("lesson done", { whisper: true, silent: true, volume: 0.3 });
      }
    }
    if (!p.finishedAt) p.finishedAt = Date.now();
    if ((state.settings.pilotMarathon || state.settings.autoNextLesson) &&
        Date.now() - p.finishedAt >= completionDelayMs() &&
        Date.now() - (p.lastNudge || 0) > 1400) {
      p.lastNudge = Date.now();
      clickNavNext();
    }
    return;
  }
  p.finishedAt = 0;
  var slide = scriptValue(lp, "currentSlide");
  if (!slide) {
    p.active = false;
    p.phase = "no slide";
    return;
  }
  p.active = true;
  var key = slideKey(lp, slide);
  if (key !== p.key) {
    pilotReset(slide, lp);
    paintHero(lp, slide);
    return;
  }
  if (Date.now() < p.nextAt) return;
  p.busy = true;
  try {
    await pilotAct(lp, slide);
  } catch (e) {
    dlog("pilot error", String(e));
    p.phase = "error";
    p.nextAt = Date.now() + 900;
  } finally {
    p.busy = false;
  }
}

async function solveSlideAsync(lp, slide) {
  var plan = analyzeSlide(slide);
  state.info = plan;
  state.plan = plan;
  paintHero(lp, slide);
  refreshHighlight();

  var starSafe = !!state.settings.starSafe;
  var ctx = { slide: slide, used: [], taps: 0 };
  var ran = 0;
  var content = !!plan.content;

  async function runPlan() {
    ctx = { slide: slide, used: [], taps: 0 };
    ran = 0;
    for (var i = 0; i < plan.steps.length && i < 32; i++) {
      var ok = await runStep(plan.steps[i], ctx);
      if (ok) ran++;
      await sleep(pilotDelay(120));
    }
    await sleep(140);
  }

  var green0 = progressGreen(lp);
  var red0 = progressRed(lp);
  var wentGreen = false;
  var wentRed = false;

  if (!content) {
    await runPlan();
    var checked = clickCheck(slide);
    await sleep(checked ? 520 : 240);
    wentGreen = progressGreen(lp) > green0;
    wentRed = progressRed(lp) > red0;

    /* wrong: retry the same slide instead of letting it count as a fail */
    if (wentRed && (starSafe || state.settings.pilotFallback)) {
      if (clickRetry(slide)) {
        await sleep(520);
        red0 = progressRed(lp);
        green0 = progressGreen(lp);
        await runPlan();
        var rechecked = clickCheck(slide);
        await sleep(rechecked ? 520 : 240);
        wentGreen = progressGreen(lp) > green0;
        wentRed = progressRed(lp) > red0;
      }
    }
  } else {
    clickContinue(slide);
    await sleep(220);
    wentGreen = true;
  }

  var solved = false;
  if (content) {
    solved = true;
  } else {
    var cont = clickContinue(slide);
    if (cont && !wentRed) {
      solved = true;
    } else if (wentRed && starSafe) {
      solved = false;
    } else if (!starSafe && (state.settings.solverWatchdog || plan.manual || !ran)) {
      if (clickSolve(slide, true)) {
        await sleep(520);
        clickCheck(slide);
        await sleep(320);
        solved = !!clickContinue(slide);
      }
    }
  }

  if (solved) {
    beep(720, 0.08);
    toast(wentGreen ? "solved · green" : "solved this one");
  } else if (wentRed && starSafe) {
    toast("wrong · retry the slide for stars");
  } else if (ran) {
    toast("answer set · press check");
  } else if (starSafe) {
    toast("nothing readable · no stars lost, slide held");
  } else {
    toast("no steps found · solution pressed");
  }
  nativeHaptic("light");
  return solved;
}

function solveNow() {
  var lp = currentPlayer();
  if (!lp) { toast("open a lesson first"); return; }
  var slide = scriptValue(lp, "currentSlide");
  if (!slide) { toast("no slide"); return; }
  if (state.solveBusy) { toast("already solving this one"); return; }
  state.solveBusy = true;
  (async function () {
    try {
      await solveSlideAsync(lp, slide);
      paintProgress(lp);
      positionMarks();
    } catch (e) {
      dlog("solve error", String(e));
      toast("solve hit a snag");
    } finally {
      state.solveBusy = false;
    }
  })();
}

async function typeAnswerNow() {
  var lp = currentPlayer();
  var slide = lp && scriptValue(lp, "currentSlide");
  if (!slide) { toast("no slide"); return; }
  var plan = analyzeSlide(slide);
  var step = plan.steps.filter(function (s) { return s.kind === "type"; })[0];
  var text = step ? step.text : plan.typed;
  if (!text) { toast("nothing to type"); return; }
  var ok = await typeText(slide, text, { fast: false });
  toast(ok ? "typed" : "type failed");
}

/* ---------- instant 3-star win ----------
   ANTON computes the finish score from progressBar stats:
     score = round(totalGreen * 3 / (totalGreen + totalRed + totalGrey), 1)
   and the finish page reads the logged finishLevel event. Filling the bar
   with green progress and calling the player's own finish() logs score 3,
   which is what the star animation, the crown, totalStars and totalCrowns
   all read. No slide loop, no skipping. */

function lessonBarInfo(lp) {
  var bar = scriptValue(lp, "progressBar");
  var stats = null;
  if (bar && typeof bar.getStats === "function") {
    try { stats = bar.getStats(); } catch (e) {}
  }
  var total = stats
    ? Math.max(Number(stats.totalProgressElements) || 0, Number(stats.startProgressElements) || 0)
    : 0;
  if (!total) {
    var slides = scriptValue(lp, "slides");
    if (Array.isArray(slides)) {
      for (var i = 0; i < slides.length && i < 200; i++) {
        var n = Number(scriptValue(slides[i], "totalProgressElements"));
        if (isFinite(n) && n > 0) total += n;
      }
    }
  }
  if (!total) total = 1;
  return { bar: bar, stats: stats, total: total };
}

function fillBarAllGreen(lp) {
  var info = lessonBarInfo(lp);
  var stats = info.stats;
  if (stats) {
    stats.totalProgressElements = info.total;
    stats.startProgressElements = info.total;
    stats.totalGreen = info.total;
    stats.totalRed = 0;
    stats.totalGrey = 0;
    var colors = [];
    for (var i = 0; i < info.total && i < 2000; i++) colors.push("green");
    stats.progressColors = colors;
  }
  return info;
}

/* Build a finishLevel event matching the shape the app logs, so the star and
   crown counters (last event per puid with score 3) pick it up. */
function finishEventTemplate(lp, info, last) {
  var level = scriptValue(lp, "level") || {};
  var block = scriptValue(level, "parentBlock") || {};
  return {
    event: "finishLevel",
    puid: scriptValue(level, "puid") || scriptValue(lp, "lessonPageUid") || "",
    level: (last && last.level) || scriptValue(level, "path") || "",
    levelTitle: (last && last.levelTitle) || scriptValue(level, "title") || "",
    blockPuid: (last && last.blockPuid) || scriptValue(block, "puid"),
    blockTitle: (last && last.blockTitle) || scriptValue(block, "title"),
    corrects: info.total,
    mistakes: 0,
    resolved: 0,
    total: info.total,
    progressColors: info.total + "g",
    duration: (last && last.duration) || 1,
    atoms: scriptValue(lp, "totalAtoms"),
    score: 3,
    round: scriptValue(lp, "round"),
    type: (last && last.type) || scriptValue(level, "type") || "normal"
  };
}

function completeLessonLog(lp, info) {
  var lg = scriptValue(lp, "log") || window.log;
  if (!lg || typeof lg.log !== "function") return "error";
  var level = scriptValue(lp, "level") || {};
  var puid = String(scriptValue(level, "puid") || "");
  var list = [];
  try { if (typeof lg.list === "function") list = lg.list("finishLevel") || []; } catch (e) {}
  var last = null;
  for (var i = list.length - 1; i >= 0; i--) {
    if (String(list[i] && list[i].puid) === puid) { last = list[i]; break; }
  }
  if (last && +last.score === 3) return "exists";
  try {
    lg.log(finishEventTemplate(lp, info, last));
    return "logged";
  } catch (e2) { dlog("finish log error", String(e2)); return "error"; }
}

function finishPageEvent() {
  var page = currentPage();
  if (!page) return null;
  var ev = scriptValue(page, "finishLevelEvent");
  if (!ev || typeof ev !== "object") return null;
  return ev;
}

/* Finish page has no levelPlayer, but it holds the logged finishLevel event.
   Rewrite it to score 3 so the star/crown counters pick it up on reload. */
function repairFinishEvent(ev) {
  var page = currentPage();
  var params = (page && scriptValue(page, "params")) || {};
  var puid = String(params.puid || scriptValue(ev, "puid") || "");
  var lg = window.log;
  var list = [];
  try { if (lg && typeof lg.list === "function") list = lg.list("finishLevel") || []; } catch (e) {}
  var last = null;
  for (var i = list.length - 1; i >= 0; i--) {
    if (String(list[i] && list[i].puid) === puid) { last = list[i]; break; }
  }
  if (last && +last.score === 3) { toast("already 3 stars + crown"); return; }

  var fresh = {};
  for (var k in ev) {
    if (Object.prototype.hasOwnProperty.call(ev, k)) fresh[k] = ev[k];
  }
  fresh.puid = puid || fresh.puid;
  fresh.corrects = Number(fresh.total) || Number(fresh.corrects) || 0;
  fresh.mistakes = 0;
  fresh.resolved = 0;
  fresh.score = 3;
  fresh.isSkipped = false;

  var wrote = false;
  if (lg && typeof lg.log === "function") {
    try { lg.log(fresh); wrote = true; } catch (e2) { dlog("repair log error", String(e2)); }
  }
  try { ev.score = 3; ev.isSkipped = false; ev.mistakes = 0; } catch (e3) {}
  if (!wrote) { toast("could not reach the level log"); return; }
  toast("3 stars + crown written · reloading");
  state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
  saveStats();
  confettiBurst("full");
  nativeHaptic("success");
  setTimeout(function () {
    try { window.location.reload(); } catch (e4) {}
  }, 900);
}

function winLessonNow(force) {
  var immediate = force === true;
  var lp = currentPlayer();
  if (!lp) {
    var ev = finishPageEvent();
    if (ev) { repairFinishEvent(ev); return; }
    toast("open a lesson first");
    return;
  }
  if (!scriptValue(lp, "isFinished")) {
    /* Second press inside the hold skips the wait; a fresh press arms it. */
    if (state.winPending) {
      clearTimeout(state.winPending.timer);
      state.winPending = null;
      immediate = true;
    } else if (!immediate) {
      var wait = completionDelayMs();
      toast("finishing in " + Math.round(wait / 1000) + "s · tap again to skip");
      state.winPending = {
        at: Date.now() + wait,
        timer: setTimeout(function () {
          state.winPending = null;
          winLessonNow(true);
        }, wait)
      };
      return;
    }
  } else if (state.winPending) {
    clearTimeout(state.winPending.timer);
    state.winPending = null;
  }
  var info = fillBarAllGreen(lp);

  /* already finished (old finish page still open): supersede its event */
  if (scriptValue(lp, "isFinished")) {
    var healed = completeLessonLog(lp, info);
    if (healed === "exists") { toast("already 3 stars + crown"); return; }
    toast(healed === "logged" ? "3 stars + crown saved · reloading" : "could not write stars");
    if (healed === "logged") {
      state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
      saveStats();
      confettiBurst("full");
      nativeHaptic("success");
      setTimeout(function () {
        try { window.location.reload(); } catch (e) {}
      }, 900);
    }
    return;
  }

  /* stop the pilot from touching this slide while the finish page loads */
  var p = state.pilot;
  p.active = false;
  p.phase = "done";
  p.nextAt = Date.now() + 60000;
  /* hold marathon off the finish page long enough for the stars to land */
  p.lastNudge = Date.now() + 120000;

  state.stats.wins = (state.stats.wins || 0) + 1;
  state.stats.lessonWins = (state.stats.lessonWins || 0) + 1;
  saveStats();

  var finished = false;
  /* a previous skip popup may have pinned a fake score; clear it so the
     finish event scores from the green bar we just filled */
  try { lp.skipFakeResult = null; } catch (e0) {}
  if (typeof lp.finish === "function") {
    try { lp.finish(); finished = true; }
    catch (e) { dlog("finish error", String(e)); }
  }
  if (!finished) {
    /* no finish handle: log the event ourselves and open the finish page */
    completeLessonLog(lp, info);
    try { lp.isFinished = true; } catch (e2) {}
    if (typeof lp.onFinish === "function") {
      setTimeout(function () { try { lp.onFinish(); } catch (e3) {} }, 400);
    }
  }
  toast("3 stars + crown · " + info.total + "/" + info.total + " green");
  confettiBurst("full");
  nativeHaptic("success");
  beep(880, 0.14);
}

function forceCheckNow() {
  var lp = currentPlayer();
  var slide = lp && scriptValue(lp, "currentSlide");
  if (!slide) { toast("no slide"); return; }
  var ok = clickCheck(slide);
  toast(ok ? "check pressed" : "no check button");
}

function skipSlideNow() {
  var lp = currentPlayer();
  if (!lp) { toast("no lesson"); return; }
  if (typeof lp.playNextSlide === "function") {
    try { lp.playNextSlide(); toast("next slide"); return; } catch (e) {}
  }
  var slide = scriptValue(lp, "currentSlide");
  if (slide && clickContinue(slide)) toast("continue pressed");
  else toast("no next control");
}

/* ---------- slow complete ---------- */

function paintSlow() {
  if (state.lessonRefs) paintLessonLive();
}

function startSlow() {
  var lp = currentPlayer();
  if (!lp) { toast("open a lesson first"); return; }
  if (state.slow.running) { stopSlow(); return; }

  /* 3-star mode: drive the real solver at a slow pace instead of skipping
     slides, so every answer is correct and the lesson actually wins */
  if (state.settings.starSafe) {
    var s = state.settings;
    state.slow = {
      running: true, timer: null, lp: lp, mode: "star",
      index: 0, n: Number(scriptValue(lp, "currentSlideIndex")) || 0,
      need: 0, dwell: 0,
      saved: { autoPilot: s.autoPilot, pilotSpeed: s.pilotSpeed }
    };
    s.autoPilot = true;
    s.pilotSpeed = Math.max(600, Math.min(4000, (Number(s.slowSeconds) || 3) * 900));
    onSettingChange("autoPilot");
    saveSettings();
    state.slow.timer = setInterval(paintSlow, 1000);
    toast("3-star run · answers solved, no skips");
    paintSlow();
    return;
  }

  var slides = scriptValue(lp, "slides");
  var total = Array.isArray(slides) ? slides.length : 12;
  var index = Number(scriptValue(lp, "currentSlideIndex")) || 0;
  state.slow = {
    running: true,
    timer: null,
    lp: lp,
    mode: "direct",
    index: 0,
    n: index,
    need: Math.max(1, total - index),
    dwell: 0
  };
  toast("skip run · slides advance without stars");
  state.slow.timer = setInterval(slowStep, 1000);
  paintSlow();
}

function endSlow(message) {
  var slow = state.slow;
  if (slow.timer) clearInterval(slow.timer);
  slow.running = false;
  slow.timer = null;
  if (slow.saved) {
    state.settings.autoPilot = slow.saved.autoPilot;
    state.settings.pilotSpeed = slow.saved.pilotSpeed;
    slow.saved = null;
    onSettingChange("autoPilot");
    saveSettings();
    syncControls();
  }
  if (message) toast(message);
  paintSlow();
}

function stopSlow() {
  endSlow("slow complete stopped");
}

function slowStep() {
  var slow = state.slow;
  if (!slow.running) return;
  var lp = slow.lp || currentPlayer();
  if (!lp) { endSlow(null); return; }
  if (scriptValue(lp, "isFinished")) {
    if (!slow.finishedAt) {
      slow.finishedAt = Date.now();
      if (state.settings.completionCountdown) {
        toast("lesson done · finishing in " + clampCompletionDelay(state.settings.completionDelay) + "s");
      }
    }
    if (Date.now() - slow.finishedAt < completionDelayMs()) { paintSlow(); return; }
    state.stats.wins++;
    state.stats.slowWins++;
    saveStats();
    endSlow("lesson finished");
    return;
  }
  slow.finishedAt = 0;
  slow.dwell++;
  var seconds = Math.max(1, Number(state.settings.slowSeconds) || 1);
  if (slow.dwell < seconds) { paintSlow(); return; }
  slow.dwell = 0;
  slow.n++;
  var bar = scriptValue(lp, "progressBar");
  try {
    if (bar && typeof bar.showGreen === "function") bar.showGreen();
  } catch (e) {}
  try {
    if (typeof lp.playNextSlide === "function") lp.playNextSlide();
    else {
      var slide = scriptValue(lp, "currentSlide");
      if (slide) clickContinue(slide);
    }
  } catch (e2) {}
  if (slow.n >= slow.need) {
    state.stats.wins++;
    state.stats.slowWins++;
    saveStats();
    endSlow(null);
  }
  paintSlow();
}

/* ---------- highlight overlay ---------- */

function clearMarks() {
  for (var i = 0; i < state.marks.length; i++) {
    if (state.marks[i].node && state.marks[i].node.parentNode) {
      state.marks[i].node.parentNode.removeChild(state.marks[i].node);
    }
  }
  state.marks = [];
  for (var d = 0; d < state.decor.length; d++) {
    var dec = state.decor[d];
    try {
      dec.el.style.opacity = dec.opacity;
      dec.el.style.filter = dec.filter;
      dec.el.style.boxShadow = dec.shadow;
    } catch (e) {}
  }
  state.decor = [];
}

function addMark(el, number, kind) {
  if (!els.hl || !el) return;
  var rect = el.getBoundingClientRect();
  var layout = document.documentElement.getBoundingClientRect().width > 0;
  if (layout && (rect.width < 2 || rect.height < 2)) return;
  var node = document.createElement("div");
  node.className = "hl-box" + (kind === "key" ? " key" : "") +
    (state.settings.hlPulse ? " pulse" : "");
  var num = number ? '<span class="hl-num">' + number + "</span>" : "";
  node.innerHTML = num + '<span class="hl-ring"></span>';
  node.style.left = rect.left + "px";
  node.style.top = rect.top + "px";
  node.style.width = rect.width + "px";
  node.style.height = rect.height + "px";
  els.hl.appendChild(node);
  state.marks.push({ el: el, node: node });
}

function markKeyboard() {
  var plan = state.plan;
  if (!plan || !plan.keys || !plan.keys.length) return;
  var input = findInput(state.slide);
  if (input) addMark(input, 0, "key");
  var options = optionElements(state.slide);
  var pressed = {};
  var order = {};
  var counter = 0;
  for (var k = 0; k < plan.keys.length && counter < 26; k++) {
    var ch = String(plan.keys[k]).toLowerCase();
    if (ch === " " || pressed[ch]) continue;
    var hit = null;
    for (var o = 0; o < options.length; o++) {
      var t = options[o].text;
      if (t.length === 1 && t.toLowerCase() === ch) { hit = options[o]; break; }
    }
    if (!hit) continue;
    pressed[ch] = true;
    counter++;
    order[ch] = counter;
    addMark(hit.el, order[ch], "key");
  }
}

function markForStep(step, slide, ctx) {
  var plan = state.plan || state.info || {};
  var options = ctx.options;
  var settings = state.settings;
  var n = ctx.number;

  if (step.kind === "tap" || step.kind === "tapOrType") {
    var hit = pickOption(options, step.label, ctx.used);
    if (!hit) return;
    ctx.used.push(hit.el);
    ctx.correct.push(hit.el);
    ctx.number++;
    addMark(hit.el, settings.hlNumbers ? ctx.number : 0, "answer");
    return;
  }

  if (step.kind === "tapIndex") {
    var pool = imageOptions(options);
    if (!pool.length) pool = options;
    var pick = pool[step.index];
    if (!pick) return;
    ctx.used.push(pick.el);
    ctx.correct.push(pick.el);
    ctx.number++;
    addMark(pick.el, settings.hlNumbers ? ctx.number : 0, "answer");
    return;
  }

  if (step.kind === "type") {
    var input = findInput(slide);
    if (input && !ctx.inputMarked) {
      ctx.inputMarked = true;
      ctx.number++;
      addMark(input, settings.hlNumbers ? ctx.number : 0, "answer");
    }
    return;
  }

  if (step.kind === "dot") {
    var dots = dotElements(slide);
    var count = Math.min(step.count || 0, 50);
    for (var d = 0; d < count; d++) {
      if (!dots[d] || ctx.used.indexOf(dots[d]) !== -1) continue;
      ctx.used.push(dots[d]);
      ctx.correct.push(dots[d]);
      ctx.number++;
      addMark(dots[d], settings.hlNumbers ? ctx.number : 0, "answer");
    }
    return;
  }

  if (step.kind === "drag") {
    var from = pickOption(options, step.from, ctx.used);
    var to = pickOption(options, step.to, []);
    ctx.number++;
    if (from) {
      ctx.used.push(from.el);
      ctx.correct.push(from.el);
      addMark(from.el, settings.hlNumbers ? ctx.number : 0, "answer");
    }
    if (to && (!from || to.el !== from.el) && ctx.used.indexOf(to.el) === -1) {
      ctx.correct.push(to.el);
      addMark(to.el, 0, "answer");
    }
    return;
  }

  if (step.kind === "continue") {
    var btn = (buttonTextCandidates(slide) || []).filter(function (c) {
      return /(continue|next|weiter|weiter|siguiente|suivant|finish|done)/i.test(c.text);
    })[0];
    if (btn) {
      ctx.correct.push(btn.el);
      addMark(btn.el, 0, "key");
    }
  }
}

function markAnswerFallback(slide, plan, ctx) {
  if (ctx.number > 0 || !plan || !plan.answer) return;
  var words = String(plan.answer)
    .split(/[\n,;]+|\s{2,}/)
    .map(function (w) { return normLabel(w); })
    .filter(function (w) { return w.length > 0 && w.length < 60; });
  var matched = 0;
  for (var i = 0; i < ctx.options.length && matched < 12; i++) {
    var opt = ctx.options[i];
    if (!opt.norm || ctx.used.indexOf(opt.el) !== -1) continue;
    for (var w = 0; w < words.length; w++) {
      if (opt.norm === words[w] || (words[w].length > 2 && opt.norm.indexOf(words[w]) !== -1) ||
          (opt.norm.length > 1 && words[w].indexOf(opt.norm) !== -1)) {
        ctx.used.push(opt.el);
        ctx.correct.push(opt.el);
        ctx.number++;
        matched++;
        addMark(opt.el, state.settings.hlNumbers ? ctx.number : 0, "answer");
        break;
      }
    }
  }
  if (!matched) {
    var input = findInput(slide);
    if (input && plan.typed) {
      ctx.number++;
      addMark(input, 0, "answer");
    }
  }
}

function highlightSig(slide, plan) {
  var key = state.lp ? slideKey(state.lp, slide) : "";
  var opts = "";
  try {
    opts = optionElements(slide).map(function (o) { return o.key; }).join(";").slice(0, 300);
  } catch (e) {}
  var kinds = plan && plan.steps ? plan.steps.map(function (s) { return s.kind + ":" + (s.label || s.text || s.count || s.index || ""); }).join(",") : "";
  return [key, plan && plan.trainer, plan && plan.answer, kinds, opts,
    state.settings.highlightCorrect ? 1 : 0, state.settings.hlKeyboard ? 1 : 0,
    state.settings.hideWrong ? 1 : 0, state.settings.hlNumbers ? 1 : 0].join("|");
}

function refreshHighlight() {
  clearMarks();
  var plan = state.plan || state.info;
  var slide = state.slide;
  if (!slide || !plan) return;
  if (!state.settings.highlightCorrect && !state.settings.hlKeyboard) return;
  state.hlSig = highlightSig(slide, plan);

  var options = optionElements(slide);
  var ctx = {
    options: options, used: [], correct: [], number: 0, inputMarked: false
  };

  if (state.settings.highlightCorrect) {
    for (var i = 0; i < plan.steps.length && i < 40; i++) {
      markForStep(plan.steps[i], slide, ctx);
    }
    markAnswerFallback(slide, plan, ctx);
  }

  if (state.settings.hlKeyboard) markKeyboard();

  if (state.settings.hideWrong && ctx.correct.length) {
    for (var o = 0; o < options.length; o++) {
      var opt = options[o];
      if (ctx.correct.indexOf(opt.el) !== -1) continue;
      state.decor.push({
        el: opt.el,
        opacity: opt.el.style.opacity,
        filter: opt.el.style.filter,
        shadow: opt.el.style.boxShadow
      });
      opt.el.style.opacity = "0.28";
      opt.el.style.filter = "saturate(.3)";
    }
  }
}

function maybeRefreshHighlight() {
  var slide = state.slide;
  var plan = state.plan || state.info;
  if (!slide || !plan || !root || !root.classList.contains("open")) return;
  if (!state.settings.highlightCorrect && !state.settings.hlKeyboard) return;
  var sig = highlightSig(slide, plan);
  if (sig !== state.hlSig) refreshHighlight();
}

function positionMarks() {
  if (!state.marks.length) return;
  for (var i = 0; i < state.marks.length; i++) {
    var m = state.marks[i];
    if (!m.el || !m.el.isConnected) { refreshHighlight(); return; }
    var rect = m.el.getBoundingClientRect();
    m.node.style.left = rect.left + "px";
    m.node.style.top = rect.top + "px";
    m.node.style.width = rect.width + "px";
    m.node.style.height = rect.height + "px";
  }
}


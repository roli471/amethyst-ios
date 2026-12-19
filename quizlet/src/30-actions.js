/* ---------- actions: click, type, select, match, advance ---------- */

function mainScope() {
  return document.querySelector("main, [role='main']") || document.body;
}

function markAnsweredKey(key) {
  if (!key) return;
  if (!state.answered) state.answered = Object.create(null);
  state.answered[key] = Date.now();
}

function clip(value, max) {
  var s = cleanSpaces(value);
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}

function clickEl(el) {
  if (!el || !el.isConnected) return false;
  try {
    if (el.scrollIntoView) el.scrollIntoView({ block: "center", inline: "nearest" });
  } catch (e) {}
  try {
    el.click();
    return true;
  } catch (e) {}
  try {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    return true;
  } catch (e2) {}
  return false;
}

function setInputValue(el, value) {
  var tag = rawText(el.tagName).toUpperCase();
  try {
    el.focus();
  } catch (e) {}
  if (tag === "INPUT" || tag === "TEXTAREA") {
    var proto = tag === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, "value");
    try {
      if (desc && desc.set) desc.set.call(el, value);
      else el.value = value;
    } catch (e) {
      el.value = value;
    }
    try {
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) {}
    return rawText(el.value) === value;
  }
  /* contenteditable writers (Slate / Lexical / execCommand) */
  try {
    if (el.ownerDocument && el.ownerDocument.createRange && window.getSelection) {
      var range = el.ownerDocument.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    var used = false;
    if (el.isContentEditable && typeof document.execCommand === "function") {
      try {
        used = document.execCommand("insertText", false, value);
      } catch (e) {}
    }
    if (!used && cleanSpaces(el.textContent) !== cleanSpaces(value)) el.textContent = value;
    try {
      var ev = null;
      if (typeof InputEvent === "function") {
        ev = new InputEvent("input", { bubbles: true, cancelable: false, inputType: "insertText", data: value });
      } else {
        ev = new Event("input", { bubbles: true });
      }
      el.dispatchEvent(ev);
    } catch (e) {}
    return cleanSpaces(el.textContent) === cleanSpaces(value) || used;
  } catch (e) {
    return false;
  }
}

function findSubmitButton(input) {
  var el = input;
  for (var depth = 0; depth < 6 && el && el !== document.body; depth++) {
    var buttons = el.querySelectorAll ? el.querySelectorAll("button, [role='button'], input[type='submit']") : [];
    for (var i = 0; i < buttons.length && i < 20; i++) {
      var btn = buttons[i];
      if (btn.disabled || btn.getAttribute("aria-disabled") === "true") continue;
      if (!isElVisible(btn)) continue;
      if (btn.closest && btn.closest(PROMPT_SKIP_ANCESTOR)) continue;
      var label = cleanSpaces(visibleText(btn, false) || btn.getAttribute("aria-label") || btn.getAttribute("title") || btn.value || "");
      if (/^(answer|check|check answer|check again|submit|submit answer|submit quiz|done|enter|go|verify|grade|grade answer)$/i.test(label)) {
        return btn;
      }
    }
    el = el.parentElement;
  }
  return null;
}

function sendEnter(el) {
  try {
    el.focus();
  } catch (e) {}
  var names = ["keydown", "keypress", "keyup"];
  for (var i = 0; i < names.length; i++) {
    try {
      var ev = new KeyboardEvent(names[i], { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
    } catch (e) {}
  }
}

function solveTyped(scan, input, answer) {
  if (!input || !input.isConnected) return false;
  var key = scan.prompt ? scan.prompt.key : "";
  var filled = setInputValue(input, answer);
  if (!filled && cleanSpaces(input.value) !== cleanSpaces(answer) && cleanSpaces(input.textContent) !== cleanSpaces(answer)) {
    addLog("could not fill the answer field", false);
    return false;
  }
  if (key) markAnsweredKey(key);
  state.auto.count++;
  var typedLog = "typed “" + clip(answer, 44) + "” for “" + clip(scan.promptText, 36) + "”";
  addLog(typedLog, true);
  setTimeout(function () {
    try {
      var btn = findSubmitButton(input);
      if (btn) {
        clickEl(btn);
      } else {
        sendEnter(input);
      }
    } catch (e) {}
  }, 35);
  return true;
}

function setSelectValue(sel, value) {
  try {
    sel.focus();
  } catch (e) {}
  try {
    var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    if (desc && desc.set) desc.set.call(sel, value);
    else sel.value = value;
  } catch (e) {
    try {
      sel.value = value;
    } catch (e2) {}
  }
  try {
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  } catch (e) {}
  return rawText(sel.value) === rawText(value);
}

function solveScan(scan) {
  if (!scan) return false;
  if (scan.kind === "choice" && scan.option) {
    var key = scan.prompt ? scan.prompt.key : "";
    if (key) markAnsweredKey(key);
    var ok = clickEl(scan.option);
    if (ok) {
      state.auto.count++;
      addLog("clicked “" + clip(scan.optionText, 42) + "” · " + clip(scan.answer, 40), true);
      state.lastPaintSig = "";
    }
    return ok;
  }
  if (scan.kind === "type" && scan.input) {
    return solveTyped(scan, scan.input, scan.answer);
  }
  if (scan.kind === "select" && scan.select && scan.selectTarget) {
    var done = setSelectValue(scan.select, scan.selectTarget.value);
    try {
      scan.select.setAttribute("data-amethyst-solved", scan.prompt ? scan.prompt.key : scan.sig);
    } catch (e) {}
    if (done) {
      state.auto.count++;
      addLog("picked “" + clip(scan.selectTarget.option.text, 42) + "” from the dropdown", true);
      state.lastPaintSig = "";
    }
    return done;
  }
  return false;
}

function isAdvanceOnCooldown() {
  return Date.now() - state.advance.lastAt < 900;
}

function clickAdvance(adv, scan) {
  if (!adv || !adv.el) return false;
  state.advance.lastAt = Date.now();
  state.advance.sig = scan && scan.prompt ? scan.prompt.key : "";
  var ok = clickEl(adv.el);
  addLog("advanced · " + clip(adv.label || "next", 32), ok);
  state.lastPaintSig = "";
  return ok;
}

/* ----- flashcards ----- */

function findFlipTarget() {
  var main = mainScope();
  if (!main) return null;
  var faces = main.querySelectorAll('[data-testid="Card-front"], [data-testid="Card-back"]');
  for (var i = 0; i < faces.length && i < 8; i++) {
    if (isElVisible(faces[i])) return faces[i];
  }
  var buttons = main.querySelectorAll("button, [role='button']");
  for (var j = 0; j < buttons.length && j < 80; j++) {
    var btn = buttons[j];
    if (btn.disabled || !isElVisible(btn)) continue;
    var hint = cleanSpaces([btn.getAttribute("aria-label"), btn.getAttribute("title"), visibleText(btn, false)].join(" "));
    if (/\b(flip|show answer|show definition|reveal|turn over|see answer)\b/i.test(hint)) return btn;
  }
  return null;
}

function flashcardAction(scan) {
  var main = mainScope();
  if (!main) return false;
  var front = main.querySelector('[data-testid="Card-front"]');
  var back = main.querySelector('[data-testid="Card-back"]');
  var frontVisible = front && isElVisible(front);
  var backVisible = back && isElVisible(back);
  if (frontVisible && !backVisible) {
    var flipped = clickEl(front);
    if (flipped) {
      addLog("flipped the card", true);
      state.lastPaintSig = "";
    }
    return flipped;
  }
  if (backVisible) {
    var adv = findAdvanceButton();
    if (adv) {
      var ok = clickAdvance(adv, scan);
      if (ok) addLog("next flashcard", true);
      return ok;
    }
  }
  var target = findFlipTarget();
  if (target) {
    var clicked = clickEl(target);
    if (clicked) {
      addLog("flipped the card", true);
      state.lastPaintSig = "";
    }
    return clicked;
  }
  addLog("no flashcard control found", false);
  return false;
}

/* ----- action: answer whatever is on screen right now ----- */

function actionNow() {
  state.auto.lastRun = Date.now();
  var scan = recomputeScan();
  if (scan.mode === "match") {
    state.match.burstUntil = Date.now() + 45000;
    state.match.lastClickAt = 0;
    addLog("match burst — solving", true);
    tickMatch();
    return true;
  }
  if (scan.mode === "flashcards") {
    return flashcardAction(scan);
  }
  if (scan.mode === "set" || scan.mode === "page") {
    addLog("open a study mode first", false);
    return false;
  }
  if (solveScan(scan)) {
    refreshNow();
    return true;
  }
  if (scan.kind === "none") {
    var adv = scan.advance && scan.advance.el ? scan.advance : findAdvanceButton();
    if (adv && !isAdvanceOnCooldown()) {
      var ok = clickAdvance(adv, scan);
      refreshNow();
      return ok;
    }
  }
  addLog(scan.kind === "prompt" ? "no answer target visible for this prompt" : "nothing to answer here", false);
  refreshNow();
  return false;
}

/* ----- auto loop ----- */

function autoStep(preScan) {
  var now = Date.now();
  state.auto.lastRun = now;
  var scan = preScan || recomputeScan();
  if (scan.mode === "match" || scan.mode === "flashcards" || scan.mode === "set" || scan.mode === "page") return false;

  if (solveScan(scan)) {
    state.scan = scan;
    return true;
  }

  if (settings.autoAdvance && scan.kind === "none" && scan.advance && scan.advance.el && !isAdvanceOnCooldown()) {
    return clickAdvance(scan.advance, scan);
  }
  return false;
}

/* ----- match mode ----- */

function pairId(a, b) {
  return a < b ? a + "-" + b : b + "-" + a;
}

function tileStillLive(el, expectedNorm) {
  if (!el || !el.isConnected) return false;
  if (!isElVisible(el)) return false;
  var txt = visibleText(el, false);
  if (!txt) return false;
  return norm(txt) === expectedNorm;
}

function matchTileById(tiles, id) {
  for (var i = 0; i < tiles.length; i++) if (tiles[i].id === id) return tiles[i];
  return null;
}

function tileAliveOrNot(el, expectedNorm) {
  return tileStillLive(el, expectedNorm);
}

function findMatchPartner(tile, tiles, failed, skipEl) {
  if (!tileStillLive(tile.el, tile.norm)) return null;
  for (var c = 0; c < tile.candidates.length; c++) {
    var cand = tile.candidates[c];
    for (var i = 0; i < tiles.length; i++) {
      var other = tiles[i];
      if (other.el === tile.el) continue;
      if (skipEl && other.el === skipEl) continue;
      if (other.norm !== cand.answerKey) continue;
      if (!tileStillLive(other.el, other.norm)) continue;
      if (failed[pairId(tile.id, other.id)]) continue;
      return { partner: other, cand: cand };
    }
  }
  return null;
}

function resetMatchRuntimeState() {
  state.match.pending = null;
  state.match.lastPair = null;
  state.match.burstUntil = 0;
}

function tickMatch() {
  var now = Date.now();
  var m = state.match;
  var autoOn = !!settings.matchAuto;
  if (!autoOn && now < m.burstUntil) autoOn = true;
  if (!autoOn && !m.pending && !m.lastPair) return false;
  if (now - m.lastClickAt < 140) return false;

  var tiles = scanMatchTiles();

  /* 1. settle the pair we just clicked */
  var lp = m.lastPair;
  if (lp && !lp.checked) {
    var aLive = tileStillLive(lp.aEl, lp.aNorm);
    var bLive = tileStillLive(lp.bEl, lp.bNorm);
    if (!aLive && !bLive) {
      m.solvedPairs++;
      m.lastPair = null;
      addLog("pair cleared · " + m.solvedPairs + " total", true);
      state.lastPaintSig = "";
      tiles = scanMatchTiles();
    } else if (now - lp.at < 850) {
      return true;
    } else if (now - lp.at < 2400 && aLive && bLive) {
      m.failed[pairId(lp.aId, lp.bId)] = true;
      m.lastPair = null;
      addLog("pair rejected — trying another", false);
      state.lastPaintSig = "";
    } else if (now - lp.at >= 2400) {
      m.lastPair = null;
    } else {
      return true;
    }
  } else if (lp && lp.checked) {
    m.lastPair = null;
  }

  /* 2. a pending first tile is selected — click its complement */
  var pending = m.pending;
  if (pending) {
    var pTile = matchTileById(tiles, pending.id);
    if (!pTile || pTile.el !== pending.el || !tileStillLive(pending.el, pending.norm)) {
      m.pending = null;
      pending = null;
    }
  }
  if (pending) {
    var found = findMatchPartner(pTile, tiles, m.failed, null);
    if (!found) {
      m.pending = null;
      pending = null;
    } else {
      var b = found.partner;
      m.pending = null;
      m.lastClickAt = Date.now();
      m.attempts++;
      var bNorm = b.norm;
      var clickedB = clickEl(b.clickEl || b.el);
      m.lastPair = {
        aEl: pTile.el,
        bEl: b.el,
        aId: pTile.id,
        bId: b.id,
        aNorm: pTile.norm,
        bNorm: bNorm,
        at: Date.now(),
        checked: false,
        wrong: false
      };
      addLog("matched “" + clip(pTile.text, 26) + "” → “" + clip(b.text, 26) + "”", clickedB);
      state.lastPaintSig = "";
      return true;
    }
  }

  /* 3. pick a fresh first tile with a viable partner */
  for (var i = 0; i < tiles.length; i++) {
    var tile = tiles[i];
    var partner = findMatchPartner(tile, tiles, m.failed, null);
    if (!partner) continue;
    m.pending = {
      id: tile.id,
      el: tile.el,
      norm: tile.norm,
      candidates: tile.candidates,
      at: Date.now()
    };
    m.lastClickAt = Date.now();
    m.attempts++;
    var clicked = clickEl(tile.clickEl || tile.el);
    addLog("selected “" + clip(tile.text, 30) + "”", clicked);
    state.lastPaintSig = "";
    return true;
  }

  return false;
}

function matchReset() {
  state.match.failed = Object.create(null);
  state.match.solvedPairs = 0;
  state.match.attempts = 0;
  state.match.pending = null;
  state.match.lastPair = null;
  state.match.lastClickAt = 0;
  state.lastPaintSig = "";
  addLog("match counters reset", true);
}

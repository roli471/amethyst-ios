/* ---------- scanning: prompt, options, inputs, selects, match tiles ---------- */

var PROMPT_SKIP_ANCESTOR = "nav, header, footer, aside, [role='navigation'], [role='banner'], [role='contentinfo'], [role='search'], [role='menu'], [role='menubar'], [role='toolbar']";
var CONTROL_SEL = "button, a, input, select, textarea, option, [role='button'], [role='radio'], [role='option'], [role='checkbox'], [role='menuitem'], [role='tab'], [role='switch'], [role='slider'], [role='spinbutton'], [contenteditable='true'], [contenteditable='']";
var OPTION_SEL = "button, [role='button'], [role='radio'], [role='option'], [role='checkbox'], label, [data-testid*='answer'], [data-testid*='choice'], [data-testid*='option']";
var ADVANCE_RE = /^(next|next question|next term|next card|next problem|continue|keep going|got it!?|i got it!?|study again|try again|see results|view results|finish|done|play again)$/i;

var IS_BLOCK_TAG = {
  DIV: 1, P: 1, SECTION: 1, ARTICLE: 1, MAIN: 1, HEADER: 1, FOOTER: 1, NAV: 1, ASIDE: 1,
  UL: 1, OL: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, BLOCKQUOTE: 1,
  TD: 1, TH: 1, TR: 1, TABLE: 1, BR: 1, HR: 1, DT: 1, DD: 1, FIGCAPTION: 1, FIGURE: 1,
  FORM: 1, FIELDSET: 1, LEGEND: 1, PRE: 1
};

function insideHost(el) {
  if (!el) return true;
  if (el.id === HOST_ID) return true;
  try {
    if (el.closest && el.closest("#" + HOST_ID)) return true;
  } catch (e) {}
  return false;
}

function nodeVisible(el, cache) {
  if (!el || el.nodeType !== 1) return false;
  if (cache && cache.has(el)) return cache.get(el);
  var vis = true;
  if (insideHost(el)) vis = false;
  if (vis && (el.hidden || el.getAttribute("aria-hidden") === "true")) vis = false;
  if (vis) {
    var tag = rawText(el.tagName).toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "HEAD" || tag === "META" || tag === "LINK" || tag === "TITLE") vis = false;
  }
  if (vis) {
    var st = null;
    try {
      st = window.getComputedStyle ? window.getComputedStyle(el) : null;
    } catch (e) {}
    if (st && (st.display === "none" || st.visibility === "hidden" || st.visibility === "collapse" || st.opacity === "0")) vis = false;
  }
  if (vis && el.parentElement) vis = nodeVisible(el.parentElement, cache);
  if (cache) cache.set(el, vis);
  return vis;
}

function isElVisible(el) {
  return nodeVisible(el, new WeakMap());
}

/* Visible text of a subtree, respecting aria-hidden/hidden/display on
   descendants. skipControls drops form controls, buttons and links so a
   row label does not swallow the option text. */
function visibleText(root, skipControls) {
  if (!root) return "";
  var parts = [];
  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      parts.push(node.nodeValue || "");
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.id === HOST_ID) return;
    var tag = rawText(node.tagName).toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") return;
    if (node.hidden || node.getAttribute("aria-hidden") === "true") return;
    if (skipControls && (tag === "SELECT" || tag === "OPTION" || tag === "BUTTON" || tag === "INPUT" || tag === "TEXTAREA" || tag === "A")) return;
    var block = !!IS_BLOCK_TAG[tag];
    if (block) parts.push(" ");
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
    if (block) parts.push(" ");
  }
  try {
    walk(root);
  } catch (e) {}
  return cleanSpaces(parts.join(""));
}

function isForcePromptEl(el) {
  var tag = rawText(el.tagName).toUpperCase();
  if (/^H[1-6]$/.test(tag)) return true;
  if (el.getAttribute && el.getAttribute("role") === "heading") return true;
  var tid = (el.getAttribute && el.getAttribute("data-testid")) || "";
  if (tid && /question|prompt|term|definition|card|word|answer|sentence|phrase|concept/i.test(tid)) return true;
  return false;
}

function collectBlocks(visCache) {
  var out = [];
  var body = document.body;
  if (!body) return out;
  var count = 0;
  var seenNorm = Object.create(null);

  function consider(el) {
    if (out.length >= 360) return;
    if (el.id === HOST_ID) return;
    if (!nodeVisible(el, visCache)) return;
    if (el.closest && (el.closest(CONTROL_SEL) || el.closest(PROMPT_SKIP_ANCESTOR))) return;
    var txt = visibleText(el, true);
    if (!txt || txt.length > 700) return;
    var n = norm(txt);
    if (!n) return;
    var depth = 0;
    var p = el;
    while (p && p !== body) {
      depth++;
      p = p.parentElement;
    }
    out.push({ el: el, text: txt, norm: n, depth: depth, force: isForcePromptEl(el) });
  }

  function walk(node, depth) {
    if (!node || out.length >= 360 || count > 30000 || depth > 70) return;
    if (node.nodeType !== 1) return;
    count++;
    if (node.id === HOST_ID) return;
    var tag = rawText(node.tagName).toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") return;
    if (node.matches && node.matches(CONTROL_SEL)) return;
    if (node.matches && node.matches(PROMPT_SKIP_ANCESTOR)) return;
    if (!nodeVisible(node, visCache)) return;
    var directText = false;
    var childEl = false;
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        if (c.nodeValue && /\S/.test(c.nodeValue)) directText = true;
      } else if (c.nodeType === 1) {
        childEl = true;
      }
    }
    if (directText || (childEl && isForcePromptEl(node))) consider(node);
    for (var ch = node.firstChild; ch; ch = ch.nextSibling) {
      if (ch.nodeType === 1) walk(ch, depth + 1);
    }
  }

  try {
    walk(body, 0);
  } catch (e) {
    dlog("collectBlocks error", e);
  }
  /* exact-duplicate blocks from nested wrappers: keep the deepest element,
     it gives the tightest highlight ring */
  var deduped = [];
  for (var i = 0; i < out.length; i++) {
    var b = out[i];
    if (seenNorm[b.norm] === undefined) {
      seenNorm[b.norm] = deduped.length;
      deduped.push(b);
    } else {
      var prev = deduped[seenNorm[b.norm]];
      if (b.depth > prev.depth) deduped[seenNorm[b.norm]] = b;
    }
  }
  return deduped;
}

function exactCandidates(text) {
  var n = norm(text);
  if (!n) return [];
  var hit = lookupText(n);
  var out = [];
  for (var i = 0; i < hit.length; i++) {
    out.push({ term: hit[i].term, side: hit[i].side, answer: hit[i].answer, exact: true });
  }
  return out;
}

function hasBoundary(text, pos, len) {
  var before = pos > 0 ? text.charAt(pos - 1) : "";
  var after = pos + len < text.length ? text.charAt(pos + len) : "";
  var first = text.charAt(pos);
  var last = text.charAt(pos + len - 1);
  if (isAsciiWordChar(first) && isAsciiWordChar(before)) return false;
  if (isAsciiWordChar(last) && isAsciiWordChar(after)) return false;
  return true;
}

function matchScore(optNorm, ansNorm) {
  if (!optNorm || !ansNorm) return 0;
  if (optNorm === ansNorm) return 100;
  var a = stripEndPunct(ansNorm);
  var b = stripEndPunct(optNorm);
  if (a && b === a) return 95;
  var pref = optNorm.replace(/^(?:\(?[a-d]\)?|[1-9]|[ivx]{1,4})\s*[).:\-]?\s+/, "");
  if (pref && pref !== optNorm) {
    if (pref === ansNorm || stripEndPunct(pref) === a) return 92;
  }
  if (a.length >= 2) {
    var pos = optNorm.indexOf(a);
    if (pos !== -1 && hasBoundary(optNorm, pos, a.length)) return 70;
  }
  if (ansNorm.length >= 2) {
    var pos2 = ansNorm.indexOf(optNorm);
    if (pos2 !== -1 && hasBoundary(ansNorm, pos2, optNorm.length)) return 42;
  }
  return 0;
}

function optionElementsIn(root) {
  var scope = root || document;
  if (!scope || !scope.querySelectorAll) return [];
  var raw = [];
  var cache = new WeakMap();
  var nodes;
  try {
    nodes = scope.querySelectorAll(OPTION_SEL);
  } catch (e) {
    return [];
  }
  for (var i = 0; i < nodes.length && raw.length < 90; i++) {
    var el = nodes[i];
    if (el.id === HOST_ID) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    if (el.getAttribute("aria-hidden") === "true") continue;
    if (!nodeVisible(el, cache)) continue;
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) continue;
    var txt = visibleText(el, false);
    if (!txt || txt.length > 280) continue;
    var n = norm(txt);
    if (!n) continue;
    raw.push({ el: el, text: txt, norm: n });
  }
  /* drop wrappers whose text is only a nested option's text */
  var out = [];
  for (var a = 0; a < raw.length; a++) {
    var outer = raw[a];
    var nested = false;
    for (var b = 0; b < raw.length; b++) {
      if (a === b) continue;
      var inner = raw[b];
      if (outer.el !== inner.el && outer.el.contains(inner.el) && outer.norm === inner.norm) {
        nested = true;
        break;
      }
    }
    if (!nested) out.push(outer);
  }
  return out;
}

function findOptionScope(promptEl) {
  var el = promptEl;
  for (var depth = 0; depth < 8 && el && el !== document.body; depth++) {
    var opts = optionElementsIn(el);
    if (opts.length >= 2) return { root: el, options: opts };
    el = el.parentElement;
  }
  return { root: document, options: optionElementsIn(document) };
}

function pickOption(options, answerRaw) {
  var ans = norm(answerRaw);
  var best = null;
  for (var i = 0; i < options.length; i++) {
    var score = matchScore(options[i].norm, ans);
    if (!score) continue;
    if (!best || score > best.score || (score === best.score && options[i].text.length < best.option.text.length)) {
      best = { option: options[i], score: score };
    }
  }
  return best;
}

function looksLikeSearchInput(el) {
  var type = rawText(el.getAttribute("type")).toLowerCase();
  if (type === "search") return true;
  var hint = [
    rawText(el.getAttribute("aria-label")),
    rawText(el.getAttribute("title")),
    rawText(el.getAttribute("placeholder")),
    rawText(el.getAttribute("name")),
    rawText(el.getAttribute("id"))
  ].join(" ");
  return /(^|[^a-z])(search|filter|find)([^a-z]|$)/i.test(hint);
}

function isUsableInput(el, cache) {
  if (!el || el.nodeType !== 1) return false;
  if (insideHost(el)) return false;
  if (el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true") return false;
  if (!nodeVisible(el, cache)) return false;
  if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) return false;
  var tag = rawText(el.tagName).toUpperCase();
  if (tag === "INPUT") {
    var type = rawText(el.getAttribute("type") || "text").toLowerCase();
    if (type === "hidden" || type === "checkbox" || type === "radio" || type === "submit" || type === "button" || type === "file" || type === "range" || type === "color" || type === "image" || type === "number" || type === "date") return false;
    if (looksLikeSearchInput(el)) return false;
    return true;
  }
  if (tag === "TEXTAREA") {
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) return false;
    return true;
  }
  var ce = el.getAttribute("contenteditable");
  if (ce === "true" || ce === "") return true;
  return false;
}

function visibleInputsIn(root, visCache) {
  var scope = root || document;
  if (!scope || !scope.querySelectorAll) return [];
  var nodes = scope.querySelectorAll("input, textarea, [contenteditable='true'], [contenteditable='']");
  var out = [];
  for (var i = 0; i < nodes.length && out.length < 25; i++) {
    if (isUsableInput(nodes[i], visCache)) out.push(nodes[i]);
  }
  return out;
}

function findInputForPrompt(promptEl, visCache) {
  var el = promptEl;
  for (var depth = 0; depth < 6 && el && el !== document.body; depth++) {
    var list = visibleInputsIn(el, visCache);
    if (list.length) return list[0];
    el = el.parentElement;
  }
  var all = visibleInputsIn(document, visCache);
  return all.length === 1 ? all[0] : null;
}

/* ----- matching dropdowns (Test matching questions) ----- */

function realSelectOptions(select) {
  var rawOpts = [];
  var opts = select.options;
  if (!opts) return rawOpts;
  for (var i = 0; i < opts.length && i < 60; i++) {
    var o = opts[i];
    if (!o || o.disabled || o.hidden) continue;
    var text = cleanSpaces(o.textContent || o.text || "");
    if (!text) continue;
    if (rawText(o.value) === "") continue;
    if (/^(select|choose|pick)( an?| the)?( option| answer| term| definition)?\.{0,3}$/i.test(text)) continue;
    rawOpts.push({ el: o, text: text, norm: norm(text), value: o.value });
  }
  return rawOpts;
}

function selectRowInfo(select) {
  var el = select.parentElement;
  for (var depth = 0; depth < 5 && el && el !== document.body; depth++) {
    var txt = visibleText(el, true);
    if (txt && txt.length <= 600) {
      var cands = candidatesForText(txt);
      if (cands.length) {
        var resolved = [];
        var rawOpts = realSelectOptions(select);
        for (var c = 0; c < cands.length; c++) {
          var expected = cands[c].answer;
          var pick = pickOption(rawOpts, expected);
          if (pick && pick.score >= 70) {
            resolved.push({ candidate: cands[c], option: pick.option, score: pick.score });
          }
        }
        if (resolved.length) {
          resolved.sort(function (a, b) {
            return b.score - a.score;
          });
          return { rowEl: el, text: txt, candidates: cands, resolved: resolved, options: rawOpts };
        }
      }
    }
    el = el.parentElement;
  }
  return null;
}

function scanSelects(visCache) {
  var out = [];
  var nodes;
  try {
    nodes = document.querySelectorAll("select");
  } catch (e) {
    return out;
  }
  for (var i = 0; i < nodes.length && out.length < 40; i++) {
    var sel = nodes[i];
    if (!nodeVisible(sel, visCache)) continue;
    if (sel.disabled || sel.getAttribute("aria-disabled") === "true") continue;
    if (sel.closest && sel.closest(PROMPT_SKIP_ANCESTOR)) continue;
    var rawOpts = realSelectOptions(sel);
    if (rawOpts.length < 1) continue;
    var info = selectRowInfo(sel);
    if (!info) continue;
    var hit = info.resolved[0];
    var expectedNorm = norm(hit.candidate.answer);
    var sig = norm(info.text) + "|" + expectedNorm;
    var solved = sel.getAttribute("data-amethyst-solved") === sig;
    var current = rawText(sel.value);
    var already = current === rawText(hit.option.value);
    out.push({
      el: sel,
      rowEl: info.rowEl,
      rowText: info.text,
      candidate: hit.candidate,
      answer: hit.candidate.answer,
      option: hit.option,
      sig: sig,
      solved: solved || already,
      score: hit.score,
      options: info.options.map(function (o) { return o.text; })
    });
  }
  return out;
}

/* ----- Match mode tiles ----- */

var MATCH_INTERACTIVE_SEL = "button, [role='button'], [role='radio'], [role='option'], [tabindex]";

function tileCandidates(text) {
  var hit = lookupText(text);
  var out = [];
  for (var i = 0; i < hit.length; i++) {
    var answerKey = norm(hit[i].answer);
    var dup = false;
    for (var j = 0; j < out.length; j++) {
      if (out[j].termId === hit[i].term.id && out[j].answerKey === answerKey) {
        dup = true;
        break;
      }
    }
    if (dup) continue;
    out.push({ termId: hit[i].term.id, side: hit[i].side, answerKey: answerKey, answer: hit[i].answer, term: hit[i].term });
  }
  return out;
}

function scanMatchTiles() {
  var tiles = [];
  var main = document.querySelector("main, [role='main']") || document.body;
  if (!main) return tiles;
  var visCache = new WeakMap();
  var seen = [];

  function addTile(el, text, normText, cands) {
    if (tiles.length >= 80) return;
    for (var i = 0; i < seen.length; i++) {
      if (seen[i] === el) return;
    }
    seen.push(el);
    var tile = {
      el: el,
      clickEl: el,
      text: text,
      norm: normText,
      candidates: cands,
      id: 0
    };
    tiles.push(tile);
  }

  function inspect(el) {
    if (!el || el.id === HOST_ID) return;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") return;
    if (!nodeVisible(el, visCache)) return;
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) return;
    var txt = visibleText(el, false);
    if (!txt || txt.length > 180) return;
    var n = norm(txt);
    if (!n) return;
    var cands = tileCandidates(txt);
    if (!cands.length) return;
    addTile(el, txt, n, cands);
  }

  var nodes = main.querySelectorAll(MATCH_INTERACTIVE_SEL);
  for (var i = 0; i < nodes.length && tiles.length < 80; i++) {
    var el = nodes[i];
    if (el.parentElement && el.parentElement.closest && el.parentElement.closest(MATCH_INTERACTIVE_SEL)) continue;
    inspect(el);
  }

  /* tiles without button/tabindex semantics: clickable text leaves */
  if (tiles.length < 2) {
    var leaves = main.querySelectorAll("div, span, p, li, strong, b");
    var scanned = 0;
    for (var j = 0; j < leaves.length && leaves.length && scanned < 4000 && tiles.length < 80; j++) {
      var leaf = leaves[j];
      scanned++;
      if (leaf.id === HOST_ID || leaf.children.length > 1) continue;
      var own = cleanSpaces(leaf.textContent || "");
      if (!own || own.length > 160) continue;
      var ln = norm(own);
      if (!ln) continue;
      if (!tileCandidates(own).length) continue;
      if (!nodeVisible(leaf, visCache)) continue;
      /* need a clickable signal within four ancestors */
      var clickable = false;
      var p = leaf;
      for (var d = 0; d < 5 && p && p !== document.body; d++) {
        var role = p.getAttribute && p.getAttribute("role");
        var tab = p.getAttribute && p.getAttribute("tabindex");
        if (p.tagName === "BUTTON" || role === "button" || (tab !== null && tab !== undefined) || (p.className && /tile|card|match/i.test(rawText(p.className)))) {
          clickable = true;
          break;
        }
        try {
          if (window.getComputedStyle && window.getComputedStyle(p).cursor === "pointer") {
            clickable = true;
            break;
          }
        } catch (e) {}
        p = p.parentElement;
      }
      if (!clickable) continue;
      if (leaf.closest && leaf.closest(PROMPT_SKIP_ANCESTOR)) continue;
      inspect(leaf);
    }
  }

  for (var k = 0; k < tiles.length; k++) {
    if (!tiles[k].el.__amethystTileId) {
      tiles[k].el.__amethystTileId = state.match.nextTileId++;
    }
    tiles[k].id = tiles[k].el.__amethystTileId;
  }
  return tiles;
}

function findAdvanceButton(visCache) {
  var main = document.querySelector("main, [role='main']") || document.body;
  if (!main) return null;
  var nodes;
  try {
    nodes = main.querySelectorAll("button, a, [role='button'], [data-testid*='next']");
  } catch (e) {
    return null;
  }
  var cache = visCache || new WeakMap();
  for (var i = 0; i < nodes.length && i < 240; i++) {
    var el = nodes[i];
    if (el.id === HOST_ID) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    if (el.getAttribute("aria-disabled") === "true") continue;
    if (!nodeVisible(el, cache)) continue;
    if (el.closest && el.closest(PROMPT_SKIP_ANCESTOR)) continue;
    var label = cleanSpaces(visibleText(el, false));
    var hint = cleanSpaces([el.getAttribute("aria-label"), el.getAttribute("title")].join(" "));
    if (!label && !hint && !/\bnext\b/i.test(rawText(el.getAttribute("data-testid")))) continue;
    var matched = false;
    if (label && ADVANCE_RE.test(label)) matched = true;
    if (!matched && /\b(next card|next question|next term|next problem|see results|view results|study again|got it)\b/i.test(hint + " " + label)) matched = true;
    if (matched) return { el: el, label: label || hint };
  }
  return null;
}

/* ----- Quizlet study games: Blast / Blocks / Charms ----- */

var GAME_MODES = { blast: 1, blocks: 1, charms: 1 };
var GAME_OPTION_SEL = "button.o1j29zlh";
var GAME_INPUT_SEL = "input.iyv7i48, input.p27r46w";
var GAME_PROMPT_SEL = '[data-testid="prompt-text"], [data-testid="smallPrompt"], [data-testid="prompt-content"]';
var GAME_SECONDARY_SEL = '[data-testid="prompt-container"], [data-testid="prompt-wrapper"], .pppggju';

function gamePromptText(visCache) {
  var best = "";
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_PROMPT_SEL);
  } catch (e) {
    return "";
  }
  for (var i = 0; i < nodes.length && i < 16; i++) {
    var el = nodes[i];
    if (!nodeVisible(el, visCache)) continue;
    var txt = cleanSpaces(visibleText(el, true));
    if (!txt || txt.length > 400) continue;
    if (txt.length > best.length) best = txt;
  }
  if (best) return best;
  try {
    nodes = document.querySelectorAll(GAME_SECONDARY_SEL);
  } catch (e2) {
    return "";
  }
  for (var j = 0; j < nodes.length && j < 8; j++) {
    var box = nodes[j];
    if (!nodeVisible(box, visCache)) continue;
    var t = cleanSpaces(visibleText(box, true));
    if (t && t.length > best.length && t.length <= 400) best = t;
  }
  return best;
}

function gameOptionButtons(visCache) {
  var out = [];
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_OPTION_SEL);
  } catch (e) {
    return out;
  }
  for (var i = 0; i < nodes.length && out.length < 12; i++) {
    var el = nodes[i];
    if (!nodeVisible(el, visCache)) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    var txt = cleanSpaces(visibleText(el, false));
    if (!txt || txt.length > 320) continue;
    var n = norm(txt);
    if (!n) continue;
    out.push({ el: el, text: txt, norm: n });
  }
  return out;
}

function gameInputField(visCache) {
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_INPUT_SEL);
  } catch (e) {
    nodes = [];
  }
  for (var i = 0; i < nodes.length && i < 8; i++) {
    var el = nodes[i];
    if (!nodeVisible(el, visCache)) continue;
    if (el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true") continue;
    return el;
  }
  var loose = visibleInputsIn(document, visCache);
  return loose.length === 1 ? loose[0] : null;
}

var GAME_MODE_DONE_NOTE = "answer resolved · waiting for next";

function gameAllOptionButtons(visCache) {
  var count = 0;
  var nodes;
  try {
    nodes = document.querySelectorAll(GAME_OPTION_SEL);
  } catch (e) {
    return 0;
  }
  for (var i = 0; i < nodes.length && i < 24; i++) {
    if (nodeVisible(nodes[i], visCache)) count++;
  }
  return count;
}

function gameScan(scan, visCache) {
  var promptText = gamePromptText(visCache);
  var options = gameOptionButtons(visCache);
  var optionCount = gameAllOptionButtons(visCache);
  var input = gameInputField(visCache);
  var cands = promptText ? candidatesForText(promptText) : [];
  var best = cands[0] || null;
  var answer = best ? cleanSpaces(best.answer) : "";
  var adv = findAdvanceButton(visCache);

  scan.options = options.map(function (o) { return o.text; });
  scan.promptText = promptText;
  scan.answer = answer;
  scan.note = "";

  if (best) {
    scan.prompt = {
      el: null,
      text: promptText,
      norm: norm(promptText),
      term: { id: best.term.id, word: best.term.word, def: best.term.def },
      side: best.side,
      answer: answer,
      key: "game|" + scan.mode + "|" + norm(promptText)
    };
  }

  var pickedMatch = answer && options.length ? pickOption(options, answer) : null;
  var picked = pickedMatch ? pickedMatch.option : null;

  if (picked) {
    scan.kind = "choice";
    scan.option = picked.el;
    scan.optionText = picked.text;
    scan.note = scan.mode + " · click “" + picked.text + "”";
  } else if (answer && input && !options.length) {
    scan.kind = "type";
    scan.input = input;
    scan.note = scan.mode + " · type “" + answer + "” + Enter";
  } else if (optionCount > 0 && !options.length && adv) {
    /* every option is disabled (correct / incorrect / revealed): the question is answered */
    scan.kind = "none";
    scan.note = GAME_MODE_DONE_NOTE;
  } else if (promptText && best) {
    /* Blast classic meteors live in canvas, so there is no DOM option to click */
    scan.kind = "prompt";
    scan.note = options.length
      ? scan.mode + " · answer in set, no matching option on screen"
      : scan.mode + " · answer ready — click the meteor or type it";
  } else if (promptText && !best) {
    scan.kind = "prompt";
    scan.note = options.length
      ? scan.mode + " · prompt not found in this set"
      : scan.mode + " · " + state.index.count + " terms loaded, prompt not matched";
  } else {
    scan.kind = "none";
    scan.note = input ? scan.mode + " · input ready" : scan.mode + " · waiting for a question";
  }

  if (adv) {
    scan.advance = adv;
    if (scan.kind === "none" && scan.note !== GAME_MODE_DONE_NOTE) {
      scan.note = scan.mode + " · " + (adv.label || "next");
    }
  }
  scan.sig = scanSig(scan);
  return scan;
}

/* ----- the scan ----- */

function blankScan(mode) {
  return {
    at: Date.now(),
    url: (function () { try { return location.href; } catch (e) { return ""; } })(),
    mode: mode || state.mode,
    kind: "none",
    setId: state.setId || "",
    title: state.title || "",
    termCount: state.index.count || 0,
    prompt: null,
    promptText: "",
    answer: "",
    option: null,
    optionText: "",
    options: [],
    input: null,
    select: null,
    tiles: [],
    advance: null,
    note: "",
    sig: ""
  };
}

function scanSig(scan) {
  return [
    scan.mode, scan.kind, scan.promptText, scan.answer, scan.optionText,
    scan.tiles.length, scan.tiles.map(function (t) { return t.id; }).join(","),
    scan.options.join("~"), scan.advance ? scan.advance.label : "",
    scan.termCount, state.title || "", state.source || "", state.manualCount || 0
  ].join("|");
}

function matchGameScan(scan) {
  var tiles = scanMatchTiles();
  var now = Date.now();
  scan.kind = "match";
  scan.tiles = tiles;
  scan.promptText = "";
  scan.answer = "";
  var fails = 0;
  for (var k in state.match.failed) fails++;
  scan.pairs = state.match.solvedPairs;
  scan.fails = fails;
  scan.tileCount = tiles.length;
  var lastPair = state.match.lastPair;
  var note = tiles.length + " tile" + (tiles.length === 1 ? "" : "s") + " · " + state.match.solvedPairs + " pair" + (state.match.solvedPairs === 1 ? "" : "s");
  if (lastPair && lastPair.checked && lastPair.wrong) note += " · last pair rejected, retrying";
  else if (!tiles.length && state.match.solvedPairs) note += " · board clear";
  if (state.match.burstUntil > now) note += " · burst";
  scan.note = note;
  scan.sig = scanSig(scan);
  return scan;
}

function computeScan() {
  var mode = modeFromLocation();
  state.mode = mode;
  var scan = blankScan(mode);
  var t0 = Date.now();
  var visCache = new WeakMap();

  if (mode === "match") {
    matchGameScan(scan);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  if (GAME_MODES[mode]) {
    gameScan(scan, visCache);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  if (mode === "set" || mode === "page") {
    scan.kind = mode === "set" ? "set" : "none";
    scan.note = state.terms.length ? state.terms.length + " terms loaded" : "waiting for terms";
    if (mode === "set" && state.terms.length) {
      scan.promptText = state.terms[0].word;
      scan.answer = state.terms[0].def;
    }
    scan.sig = scanSig(scan);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  var now = Date.now();
  var blocks = collectBlocks(visCache);
  var ranked = [];
  var inlineBudget = 28;

  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i];
    var exact = exactCandidates(block.text);
    var cands = exact;
    var isExact = exact.length > 0;
    if (!isExact) {
      var looksSentence = block.norm.length >= 6 && (block.norm.indexOf(" ") !== -1 || block.force);
      if (!looksSentence || inlineBudget <= 0) continue;
      inlineBudget--;
      cands = candidatesForText(block.text).filter(function (c) { return !c.exact; });
    }
    if (!cands.length) continue;
    var base = (isExact ? 100 : 10) + (block.force ? 14 : 0) + (/^H[1-6]$/.test(rawText(block.el.tagName).toUpperCase()) ? 6 : 0);
    if (block.norm.length > 420) base -= 10;
    ranked.push({ block: block, cands: cands, exact: isExact, base: base, order: i });
  }

  ranked.sort(function (a, b) {
    if (b.base !== a.base) return b.base - a.base;
    if (a.block.norm.length !== b.block.norm.length) return a.block.norm.length - b.block.norm.length;
    return a.order - b.order;
  });

  var unansweredFallback = null;
  var evaluated = 0;
  for (var r = 0; r < ranked.length && evaluated < 28; r++) {
    var entry = ranked[r];
    var b = entry.block;
    for (var c = 0; c < entry.cands.length && evaluated < 40; c++) {
      var cand = entry.cands[c];
      var expected = cand.answer;
      var expectedNorm = norm(expected);
      if (!expectedNorm) continue;
      var akey = b.norm + "|" + cand.term.id + "|" + cand.side + "|" + expectedNorm;
      if (state.answered && state.answered[akey] && now - state.answered[akey] < 2400) continue;

      evaluated++;
      var scope = findOptionScope(b.el);
      var picked = pickOption(scope.options, expected);
      var input = null;
      if (!picked) input = findInputForPrompt(b.el, visCache);
      if (!picked && !input) {
        /* also look page-wide for a lone typed input */
        if (scope.root) {
          var globalInputs = visibleInputsIn(document, visCache);
          if (globalInputs.length === 1) input = globalInputs[0];
        }
      }

      var hit = null;
      if (picked && picked.score >= 40) {
        hit = {
          kind: "choice",
          option: picked.option,
          optionScore: picked.score,
          input: null
        };
      } else if (input) {
        hit = { kind: "type", option: null, input: input };
      }

      if (!hit) {
        if (!unansweredFallback) unansweredFallback = { block: b, cand: cand, key: akey };
        continue;
      }

      scan.kind = hit.kind;
      scan.prompt = {
        el: b.el,
        text: b.text,
        norm: b.norm,
        term: { id: cand.term.id, word: cand.term.word, def: cand.term.def },
        side: cand.side,
        answer: expected,
        key: akey
      };
      scan.promptText = b.text;
      scan.answer = expected;
      scan.option = hit.option ? hit.option.el : null;
      scan.optionText = hit.option ? hit.option.text : "";
      scan.options = scope.options.map(function (o) { return o.text; });
      scan.input = hit.input || null;
      if (!scan.options.length && hit.input) scan.options = [];
      scan.note = hit.kind === "type" ? "typed answer ready" : "option ready" + (hit.optionScore >= 95 ? "" : " (fuzzy)");
      if (mode === "flashcards") scan.note = "flashcard — flip or next";
      scan.sig = scanSig(scan);
      scan.at = Date.now();
      scan.scanMs = scan.at - t0;
      return scan;
    }
  }

  /* matching dropdowns */
  var selects = scanSelects(visCache);
  var pending = [];
  for (var s = 0; s < selects.length; s++) {
    if (!selects[s].solved) pending.push(selects[s]);
  }
  if (pending.length) {
    var target = pending[0];
    scan.kind = "select";
    scan.select = target.el;
    scan.selectTarget = { el: target.el, option: target.option, value: target.option.value };
    scan.prompt = {
      el: target.rowEl,
      text: target.rowText,
      norm: norm(target.rowText),
      term: { id: target.candidate.term.id, word: target.candidate.term.word, def: target.candidate.term.def },
      side: target.candidate.side,
      answer: target.answer,
      key: target.sig
    };
    scan.promptText = target.rowText;
    scan.answer = target.answer;
    scan.optionText = target.option.text;
    scan.options = target.options;
    scan.selects = pending.map(function (s2) {
      return { el: s2.el, rowText: s2.rowText, answer: s2.answer, optionText: s2.option.text, value: s2.option.value };
    });
    scan.note = pending.length + " dropdown" + (pending.length === 1 ? "" : "s") + " ready";
    scan.sig = scanSig(scan);
    scan.at = Date.now();
    scan.scanMs = scan.at - t0;
    return scan;
  }

  if (unansweredFallback) {
    var fb = unansweredFallback;
    scan.kind = "prompt";
    scan.prompt = {
      el: fb.block.el,
      text: fb.block.text,
      norm: fb.block.norm,
      term: { id: fb.cand.term.id, word: fb.cand.term.word, def: fb.cand.term.def },
      side: fb.cand.side,
      answer: fb.cand.answer,
      key: fb.key
    };
    scan.promptText = fb.block.text;
    scan.answer = fb.cand.answer;
    scan.note = mode === "flashcards" ? "flashcard — answer known, flip or next" : "prompt found — no answer target visible";
  }

  var advance = findAdvanceButton(visCache);
  if (advance) {
    scan.advance = { el: advance.el, label: advance.label };
  }
  scan.sig = scanSig(scan);
  scan.at = Date.now();
  scan.scanMs = scan.at - t0;
  return scan;
}

function publicScan(scan) {
  if (!scan) return null;
  return {
    at: scan.at,
    url: scan.url,
    mode: scan.mode,
    kind: scan.kind,
    setId: scan.setId,
    title: scan.title,
    termCount: scan.termCount,
    promptText: scan.promptText || "",
    answer: scan.answer || "",
    optionText: scan.optionText || "",
    options: (scan.options || []).slice(0, 12),
    hasInput: !!scan.input,
    hasSelect: !!scan.select,
    selects: (scan.selects || []).map(function (s) { return { rowText: s.rowText, answer: s.answer, optionText: s.optionText }; }),
    tiles: (scan.tiles || []).map(function (t) { return t.text; }),
    tileCount: scan.tileCount || (scan.tiles ? scan.tiles.length : 0),
    pairs: scan.pairs || 0,
    fails: scan.fails || 0,
    advance: scan.advance ? (scan.advance.label || "next") : "",
    note: scan.note || "",
    scanMs: scan.scanMs || 0,
    sig: scan.sig || ""
  };
}

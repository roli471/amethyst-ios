/* ---------- answer extraction ---------- */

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
  if (typeof obj === "number") return String(obj);
  return plain(
    obj.text || obj.b || obj.a || obj.label || obj.word ||
    obj.sound || obj.value || obj.title || ""
  );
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
      for (var i = 0; i < node.length && i < 120; i++) walk(node[i], depth + 1);
      return;
    }
    if (typeof node !== "object" || node.nodeType) return;
    if (node.correct === true || node.isCorrect === true) add(labelOf(node));
    var keys = Object.keys(node);
    for (var k = 0; k < keys.length && k < 90; k++) {
      var key = keys[k];
      if (key === "div" || key === "page" || key === "levelPlayer" || key === "pixiApp") continue;
      try { walk(node[key], depth + 1); } catch (e) {}
    }
  }
  walk(root, 0);
  return out;
}

function fromString(value) {
  if (value == null) return "";
  if (Array.isArray(value)) {
    var picked = [];
    for (var ai = 0; ai < value.length; ai++) {
      var item = value[ai];
      if (item && item.correct === true) picked.push(labelOf(item));
      else if (typeof item === "string" && item.indexOf("++") === 0) picked.push(plain(item.slice(2)));
    }
    if (picked.length) return unique(picked).join("\n");
    return value.map(function (x) {
      return typeof x === "object" ? labelOf(x) : plain(x);
    }).filter(Boolean).join("\n");
  }
  var plus = plusTokens(value);
  if (plus.length) return unique(plus).join("\n");
  var all = allTokens(value);
  return all.length ? all.join(" / ") : "";
}

function joinNumbered(list) {
  return list.map(function (v, i) { return (i + 1) + ". " + v; }).join("\n");
}

function splitAlternatives(text) {
  var s = String(text || "").trim();
  if (!s) return [];
  if (s.indexOf(" / ") !== -1) {
    return s.split(/\s+\/\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  if (s.indexOf("|") !== -1) {
    return s.split(/\s*\|\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  return [s];
}

function numberingPlan(list) {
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

function wordBuilderPieces(raw) {
  var s = String(raw == null ? "" : raw);
  var chunks = s.split(/<\/?gap>/i).join(" ").split(/\s+/);
  var out = [];
  for (var c = 0; c < chunks.length; c++) {
    var part = chunks[c];
    if (!part || part.indexOf("<") !== -1) continue;
    if (part.indexOf("++") !== -1) {
      part = part.replace(/^\+\+/, "");
      var bits = part.split("++");
      for (var b = 0; b < bits.length; b++) {
        var clean = plain(bits[b]);
        if (clean) out.push(clean);
      }
    } else {
      var whole = plain(part);
      if (whole) out.push(whole);
    }
  }
  return out;
}

/* Builds a structured plan: answer for humans, steps for the autopilot. */
function analyzeSlide(slide) {
  var tr = scriptValue(slide, "trainerParams") || {};
  var level = scriptValue(slide, "levelParams") || {};
  var trainer = tr.trainer || "";
  var atom = currentAtom(slide);
  if (typeof atom === "string") atom = { b: atom };
  if (!atom) atom = {};
  var collection = atomCollection(slide);

  var answerLines = [];
  var note = "";
  var steps = [];
  var keys = [];
  var manual = false;
  var content = false;
  var tappable = false;
  var typed = "";

  function addTap(label) {
    label = plain(label);
    if (!label) return;
    steps.push({ kind: "tap", label: label });
    tappable = true;
  }
  function addTapOrType(label) {
    label = plain(label);
    if (!label) return;
    steps.push({ kind: "tapOrType", label: label });
    tappable = true;
  }
  function addIndex(index) {
    steps.push({ kind: "tapIndex", index: index });
    tappable = true;
  }
  function addType(text) {
    text = String(text || "").trim();
    if (!text) return;
    steps.push({ kind: "type", text: text });
    typed = text;
    for (var i = 0; i < text.length; i++) keys.push(text.charAt(i));
  }
  function addDrag(from, to) {
    if (!from || !to) return;
    steps.push({ kind: "drag", from: from, to: to });
  }
  function addContinue() {
    steps.push({ kind: "continue" });
  }

  function labelListFrom(value) {
    var out = [];
    if (!Array.isArray(value)) {
      var one = labelOf(value);
      if (one) out.push(one);
      return out;
    }
    for (var i = 0; i < value.length; i++) {
      var label = labelOf(value[i]);
      if (label) out.push(label);
    }
    return out;
  }

  switch (trainer) {
    case "buttons":
    case "buttonsAnimation":
    case "multipleChoice":
    case "multipleChoiceText": {
      var raw = atom.b != null ? atom.b : atom.a;
      var plus = plusSegments(raw);
      if (!plus.length) plus = correctLabelsIn(raw);
      if (!plus.length && Array.isArray(raw)) plus = labelListFrom(raw);
      for (var bi = 0; bi < plus.length; bi++) addTap(plus[bi]);
      answerLines = plus.length ? plus : [fromString(raw)];
      if (!plus.length) note = "no ++ marker found; showing every option";
      if (trainer === "multipleChoice" || trainer === "multipleChoiceText") note = note || "tap the correct choice";
      break;
    }

    case "gap":
    case "gapMulti":
    case "table":
    case "list":
    case "lsg": {
      var atomTexts = [];
      if (trainer === "gap") atomTexts = [atom.b];
      else if (trainer === "gapMulti") atomTexts = allAtomTexts(collection);
      else if (trainer === "table") {
        atomTexts = allAtomTexts(collection).filter(function (x) {
          return x.indexOf("((") !== -1 || x.indexOf("<gap") !== -1;
        });
      } else atomTexts = allAtomTexts(collection);
      for (var gi = 0; gi < atomTexts.length; gi++) {
        var gap = gapAnswers(atomTexts[gi]);
        for (var gj = 0; gj < gap.length; gj++) {
          var alts = splitAlternatives(gap[gj]);
          if (!alts.length) continue;
          answerLines.push(alts.join(" / "));
          addTapOrType(alts[0]);
        }
      }
      if (!answerLines.length) answerLines = [plain(atom.a || atom.b)];
      note = "tap the gap chips in order; typing falls back automatically";
      break;
    }

    case "wordBuilder": {
      var chunks = wordBuilderPieces(atom.b);
      if (!chunks.length) chunks = wordBuilderPieces(atom.a);
      if (!chunks.length && typeof atom.b === "string") chunks = [plain(atom.b)];
      var builtWord = "";
      for (var wi = 0; wi < chunks.length; wi++) {
        var word = chunks[wi];
        if (!word) continue;
        builtWord += word;
        var letters = word.replace(/\s+/g, "").split("");
        for (var li = 0; li < letters.length; li++) addTapOrType(letters[li]);
      }
      answerLines = [builtWord];
      note = "tap the letter chips in order";
      break;
    }

    case "wordSlice": {
      var slices = plusSegments(atom.b);
      if (!slices.length) slices = plusSegments(atom.a);
      slices = slices.map(function (s) { return plain(s); }).filter(Boolean);
      for (var wsi = 0; wsi < slices.length; wsi++) addTap(slices[wsi]);
      answerLines = [slices.join("") || plain(atom.b)];
      note = "tap the slices in order";
      break;
    }

    case "findSequence": {
      var seq = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : []);
      var seqLabels = [];
      for (var si = 0; si < seq.length; si++) {
        var seqLabel = labelOf(seq[si] && (seq[si].sound || seq[si].a || seq[si].text || seq[si]));
        if (seqLabel) seqLabels.push(seqLabel);
      }
      if (!seqLabels.length) seqLabels = labelListFrom(collection);
      for (var ssi = 0; ssi < seqLabels.length; ssi++) addTap(seqLabels[ssi]);
      answerLines = [seqLabels.length ? "Order: " + seqLabels.join(" -> ") : "see sequence"];
      note = "tap the objects in this order";
      break;
    }

    case "selectFrom100": {
      var nums = atom.b;
      var numList = Array.isArray(nums) ? nums.map(String) : splitAlternatives(plain(nums));
      for (var ni = 0; ni < numList.length; ni++) addTap(numList[ni]);
      answerLines = [numList.join(", ")];
      note = "tap all of these numbers";
      break;
    }

    case "findAny": {
      var hits = correctLabelsIn(atom);
      for (var fi = 0; fi < hits.length; fi++) addTap(hits[fi]);
      answerLines = [hits.length ? hits.join("\n") : "see the highlighted items"];
      note = "tap the matching items";
      manual = !hits.length;
      break;
    }

    case "imageButtons":
    case "imageGrid":
    case "picturePicker": {
      var images = atom.b;
      var picked = [];
      if (Array.isArray(images)) {
        for (var im = 0; im < images.length; im++) {
          if (images[im] && (images[im].correct === true || images[im].isCorrect === true)) {
            addIndex(im);
            picked.push("picture " + (im + 1) + " of " + images.length);
          }
        }
      }
      if (!picked.length) {
        var labels2 = correctLabelsIn(images);
        for (var ip = 0; ip < labels2.length; ip++) addTap(labels2[ip]);
        picked = labels2;
      }
      answerLines = [picked.join(", ") || "see the highlighted picture"];
      note = "tap the highlighted picture";
      manual = !picked.length;
      break;
    }

    case "soundButtons": {
      var sounds = atom.b;
      var soundHits = [];
      if (Array.isArray(sounds)) {
        for (var sb = 0; sb < sounds.length; sb++) {
          if (sounds[sb] && sounds[sb].correct === true) {
            soundHits.push(stripSsml(sounds[sb].sound || sounds[sb].text || ("option " + (sb + 1))));
          }
        }
      }
      if (!soundHits.length) soundHits = correctLabelsIn(sounds);
      for (var sh = 0; sh < soundHits.length; sh++) addTap(soundHits[sh]);
      answerLines = soundHits.length ? soundHits : ["see the highlighted option"];
      note = "tap the matching sound";
      manual = !soundHits.length;
      break;
    }

    case "spelling":
    case "type":
    case "typeText":
    case "writing":
    case "write":
    case "typing":
    case "typeIn":
    case "keyboard":
    case "essay":
    case "input": {
      var typedAnswer = atom.word || atom.b || atom.a || tr.word || tr.answer || "";
      if (Array.isArray(typedAnswer)) typedAnswer = typedAnswer.filter(function (x) { return x && x.correct; }).map(labelOf)[0] || labelOf(typedAnswer[0]);
      typedAnswer = plain(typedAnswer).replace(/^\+\+/, "");
      addType(typedAnswer);
      answerLines = [typedAnswer];
      note = "types into the field, then falls back to the on-screen keyboard";
      break;
    }

    case "mathFillStripe": {
      var count = Number(atom.blue || atom.a || atom.count || 0);
      if (!isFinite(count)) count = 0;
      steps.push({ kind: "dot", count: count });
      answerLines = [count + " dot" + (count === 1 ? "" : "s")];
      note = "fills the stripe";
      tappable = true;
      break;
    }

    case "dragMatch":
    case "listMatch":
    case "listMatchVertical":
    case "memory": {
      var pairs = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : []);
      var pairLines = [];
      for (var pi = 0; pi < pairs.length; pi++) {
        var pair = pairs[pi] || {};
        var left = labelOf(pair.a || pair.textA || pair);
        var rightSrc = pair.b || pair.textB;
        var right = rightSrc && rightSrc.lsg ? "" : labelOf(rightSrc);
        if (left || right) pairLines.push((left || "?") + " <-> " + (right || "picture"));
        if (left && right) addDrag(left, right);
      }
      answerLines = pairLines.length ? pairLines : ["drag the matching pairs"];
      note = "drags each pair; solution button is the fallback";
      manual = !pairLines.length;
      break;
    }

    case "dragGroup": {
      var cats = tr.cats || [];
      var items = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : (Array.isArray(atom.items) ? atom.items : []));
      var groups = {};
      for (var dgi = 0; dgi < items.length; dgi++) {
        var item = items[dgi] || {};
        var ci = item.cat;
        var catName = plain(cats[ci] != null ? cats[ci] : ("group " + (Number(ci) + 1)));
        if (!groups[catName]) groups[catName] = [];
        groups[catName].push(labelOf(item.b || item));
        if (catName) addDrag(labelOf(item.b || item), catName);
      }
      answerLines = Object.keys(groups).map(function (k) {
        return k + ": " + groups[k].join(", ");
      });
      note = "drags each item into its group";
      manual = !answerLines.length;
      break;
    }

    case "dragSort": {
      var sortOrder = Array.isArray(collection) ? collection :
        (Array.isArray(atom.atoms) ? atom.atoms : []);
      var sortLabels = sortOrder.map(labelOf).filter(Boolean);
      answerLines = [sortLabels.length ? joinNumbered(sortLabels) : "drag into order"];
      note = "drag into this order";
      manual = true;
      break;
    }

    case "dragOrder": {
      var sol = atom.solutions;
      var elements = atom.elements || [];
      var solLines = [];
      if (Array.isArray(sol)) {
        for (var so = 0; so < sol.length; so++) {
          var order = sol[so];
          if (!Array.isArray(order)) continue;
          solLines.push(order.map(function (ix) { return labelOf(elements[ix]); }).join(" "));
        }
      }
      answerLines = solLines.length ? solLines : ["drag the tokens into order"];
      note = "drag the tokens into this order";
      manual = true;
      break;
    }

    case "dragSpell": {
      var letters2 = plusSegments(atom.b || atom.a);
      if (!letters2.length) letters2 = allTokens(atom.b || atom.a);
      for (var dsi = 0; dsi < letters2.length; dsi++) addTapOrType(letters2[dsi]);
      answerLines = [letters2.join("")];
      note = "spell it with the letter chips";
      break;
    }

    case "lineCombine":
    case "gravity": {
      var combos = plusSegments(atom.b);
      for (var co = 0; co < combos.length; co++) addTap(combos[co]);
      answerLines = [combos.join(" ") || fromString(atom.b)];
      note = "tap in order";
      break;
    }

    case "findOnImage":
    case "findZone":
    case "followPath":
    case "shapeMirror":
    case "squareMirror":
    case "switchPath":
    case "dragAndValidate": {
      var manualAnswer = correctLabelsIn(atom);
      var mlines = appropAnswer(atom, tr);
      answerLines = [mlines || "see the highlighted zone"];
      note = manualAnswer.length ? "use the solution button for this one" : "use the highlight / solution button";
      manual = true;
      break;
    }

    case "content":
    case "read":
    case "listen":
    case "video":
    case "watch":
    case "info": {
      content = true;
      addContinue();
      answerLines = ["No answer needed - read/listen"];
      note = "tap continue";
      break;
    }

    default: {
      var dflt = plusSegments(atom.b);
      if (!dflt.length) dflt = correctLabelsIn(atom);
      for (var di = 0; di < dflt.length; di++) addTap(dflt[di]);
      answerLines = [dflt.length ? dflt.join("\n") : fromString(atom.b) || plain(atom.a)];
      note = dflt.length ? "tap the highlighted options" : "manual task";
      manual = !dflt.length && !content;
      break;
    }
  }

  answerLines = answerLines.map(function (x) { return plain(x); }).filter(Boolean);
  var answer = answerLines.join("\n") || "?";
  var tapLabels = numberingPlan(steps.filter(function (s) {
    return s.kind === "tap" || s.kind === "tapOrType";
  }).map(function (s) { return s.label; }));

  var instruction = "";
  var instr = tr.instruction || level.instruction;
  if (instr) instruction = plain(instr.text || instr.title || instr);
  if (!instruction) instruction = plain(tr.question || tr.prompt || tr.task || "");

  return {
    trainer: trainer || "slide",
    instruction: instruction,
    answer: answer,
    note: note,
    steps: steps,
    keys: keys,
    tapLabels: tapLabels,
    typed: typed,
    tappable: tappable,
    manual: manual,
    content: content,
    levelTitle: plain(level.title || level.name || "") || ""
  };
}

function appropAnswer(atom, tr) {
  var direct = plain(atom.a || atom.answer || tr.answer || "");
  return direct;
}

function describeSlide(slide) { return analyzeSlide(slide); }

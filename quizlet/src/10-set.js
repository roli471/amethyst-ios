/* ---------- sets: Next.js state, DOM, network capture, cache ---------- */

var networkSets = Object.create(null);
var lastNetworkSetId = "";

function extractSetId(href) {
  var path = rawText(href || location.href);
  try {
    path = new URL(path, location.href).pathname;
  } catch (e) {
    path = path.replace(/^https?:\/\/[^/]+/i, "");
  }
  var m = path.match(/\/(\d{3,})(?:\/|$)/);
  return m ? m[1] : "";
}

function setIdFromLocation() {
  var fromPath = extractSetId(location.href);
  if (fromPath) return fromPath;
  try {
    var q = new URL(location.href).searchParams.get("setId");
    var sid = makeSetId(q);
    if (sid) return sid;
  } catch (e) {}
  return "";
}

function modeFromLocation() {
  var host = "";
  var path = "";
  try {
    host = location.hostname;
    path = location.pathname;
  } catch (e) {}
  if (/(^|\.)quizlet\.live$/.test(host) || /\/live(\/|$)/i.test(path)) return "live";
  if (/\/learn(\/|$)/i.test(path)) return "learn";
  if (/\/test(\/|$)/i.test(path)) return "test";
  if (/\/match(\/|$)/i.test(path)) return "match";
  if (/\/write(\/|$)/i.test(path)) return "write";
  if (/\/spell(\/|$)/i.test(path)) return "spell";
  if (/\/flash-?cards(\/|$)/i.test(path)) return "flashcards";
  if (/\/gravity(\/|$)/i.test(path)) return "gravity";
  if (/\/blast(\/|$)/i.test(path) || /\/\d{3,}\/blast(\/|$)/i.test(path)) return "blast";
  if (/\/blocks(\/|$)/i.test(path) || /\/\d{3,}\/blocks(\/|$)/i.test(path)) return "blocks";
  if (/\/charms(\/|$)/i.test(path) || /\/\d{3,}\/charms(\/|$)/i.test(path)) return "charms";
  if (/^\/(?:[a-z]{2}\/)?\d{3,}(?:\/|$)/i.test(path)) return "set";
  return "page";
}

function cleanTerms(list) {
  var out = [];
  var seen = Object.create(null);
  if (!list || !list.length) return out;
  for (var i = 0; i < list.length && out.length < MAX_TERMS; i++) {
    var t = list[i];
    if (!t) continue;
    var word = cleanSpaces(t.word);
    var def = cleanSpaces(t.def);
    if (!word || !def) continue;
    var key = norm(word) + "\u0001" + norm(def);
    if (!key) continue;
    if (seen[key]) continue;
    seen[key] = 1;
    out.push({
      id: t.id != null ? t.id : "t" + out.length,
      word: word,
      def: def
    });
  }
  return out;
}

/* ---------- generic JSON harvest ---------- */

function newHarvest() {
  return {
    terms: [],
    seen: Object.create(null),
    setId: "",
    itemSetId: "",
    containerTitle: "",
    nodes: 0,
    parsedStrings: 0,
    visited: typeof WeakSet !== "undefined" ? new WeakSet() : null
  };
}

function harvestSideText(side) {
  if (!side) return "";
  var media = side.media;
  if (!media || !media.length) {
    if (typeof side.text === "string") return cleanSpaces(side.text);
    return "";
  }
  var parts = [];
  for (var i = 0; i < media.length && i < 12; i++) {
    var m = media[i];
    if (!m) continue;
    if (typeof m.plainText === "string" && m.plainText) parts.push(m.plainText);
    else if (typeof m.text === "string" && m.text) parts.push(m.text);
  }
  return cleanSpaces(parts.join(" "));
}

function harvestAddTerm(ctx, id, word, def) {
  word = cleanSpaces(word);
  def = cleanSpaces(def);
  if (!word || !def || word.length > 1200 || def.length > 6000) return;
  if (ctx.terms.length >= MAX_TERMS) return;
  var key = norm(word) + "\u0001" + norm(def);
  if (ctx.seen[key]) return;
  ctx.seen[key] = 1;
  ctx.terms.push({ id: id != null ? id : "h" + ctx.terms.length, word: word, def: def });
}

function harvestCardSides(ctx, obj) {
  var sides = obj.cardSides;
  var word = "";
  var def = "";
  var plain = [];
  for (var i = 0; i < sides.length; i++) {
    var side = sides[i];
    if (!side) continue;
    var text = harvestSideText(side);
    if (!text) continue;
    plain.push(text);
    var label = rawText(side.label).toLowerCase();
    var isWord = label === "word" || label === "term" || side.sideId === 1;
    var isDef = label === "definition" || side.sideId === 2;
    if (!word && isWord) word = text;
    else if (!def && isDef) def = text;
  }
  if (!word && plain.length) word = plain[0];
  if (!def && plain.length > 1) def = plain[1];
  if (obj.studiableContainerId != null && !ctx.itemSetId) {
    ctx.itemSetId = makeSetId(obj.studiableContainerId);
  }
  harvestAddTerm(ctx, obj.id, word, def);
}

function walkHarvest(root, ctx) {
  if (root == null) return;
  if (ctx.nodes > 80000) return;

  if (typeof root === "string") {
    if (root.length < 120 || root.length > 8000000) return;
    var first = root.charAt(0);
    if (first !== "{" && first !== "[") {
      var ws = root.trim().charAt(0);
      if (ws !== "{" && ws !== "[") return;
    }
    if (root.indexOf("cardSides") === -1 && root.indexOf("studiableItems") === -1 && root.indexOf("studiableContainer") === -1) return;
    if (ctx.parsedStrings >= 80) return;
    ctx.parsedStrings++;
    var parsed = null;
    try {
      parsed = JSON.parse(root);
    } catch (e) {
      return;
    }
    walkHarvest(parsed, ctx);
    return;
  }

  if (typeof root !== "object") return;
  if (ctx.visited) {
    if (ctx.visited.has(root)) return;
    ctx.visited.add(root);
  }
  ctx.nodes++;

  if (Array.isArray(root)) {
    for (var i = 0; i < root.length; i++) walkHarvest(root[i], ctx);
    return;
  }

  var obj = root;

  /* Quizlet set container records carry id + title + numTerms */
  if (typeof obj.title === "string" && obj.id != null &&
      ("numTerms" in obj || "wordLang" in obj || "defLang" in obj || "purchasableType" in obj)) {
    var cid = makeSetId(obj.id);
    if (cid) ctx.setId = cid;
    if (obj.title) ctx.containerTitle = cleanSpaces(obj.title);
  }

  /* redux studiableData wrapper */
  if (obj.studiableContainer && typeof obj.studiableContainer === "object") {
    var container = obj.studiableContainer;
    if (typeof container.title === "string" && container.title) ctx.containerTitle = cleanSpaces(container.title);
    var scId = makeSetId(container.id);
    if (scId) ctx.setId = scId;
  }

  if (Array.isArray(obj.cardSides)) {
    harvestCardSides(ctx, obj);
  } else if (typeof obj.word === "string" && typeof obj.definition === "string" && obj.word && obj.definition) {
    harvestAddTerm(ctx, obj.id, obj.word, obj.definition);
  }

  for (var key in obj) {
    if (key === "cardSides") continue;
    var v = obj[key];
    if (v == null) continue;
    if (typeof v === "string") {
      if (v.length >= 120) walkHarvest(v, ctx);
    } else if (typeof v === "object") {
      walkHarvest(v, ctx);
    }
  }
}

function harvestFromJson(json) {
  var ctx = newHarvest();
  try {
    walkHarvest(json, ctx);
  } catch (e) {
    dlog("harvest error", e);
  }
  return {
    terms: ctx.terms,
    setId: ctx.setId || ctx.itemSetId || "",
    title: cleanSpaces(ctx.containerTitle)
  };
}

function harvestNextData() {
  var el = document.getElementById("__NEXT_DATA__");
  if (!el) return null;
  var text = el.textContent || "";
  if (!text) return null;
  if (state._nextCacheEl === el && state._nextCacheText === text) return state._nextCache;
  var json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return null;
  }
  var h = harvestFromJson(json);
  if (!h.setId && json && json.query && json.query.setId) h.setId = makeSetId(json.query.setId);
  if (!h.title && json && json.props && json.props.pageProps) {
    var pp = json.props.pageProps;
    if (pp.setPage && pp.setPage.set && typeof pp.setPage.set.title === "string") {
      h.title = cleanSpaces(pp.setPage.set.title);
    }
  }
  state._nextCacheEl = el;
  state._nextCacheText = text;
  state._nextCache = h;
  return h;
}

/* ---------- DOM harvest (set list + flashcards) ---------- */

function textOfNode(el) {
  if (!el) return "";
  var out = "";
  try {
    out = el.textContent || "";
  } catch (e) {}
  return cleanSpaces(out);
}

function domTerms() {
  var out = [];
  var seen = Object.create(null);

  function push(word, def, id) {
    word = cleanSpaces(word);
    def = cleanSpaces(def);
    if (!word || !def || word.length > 1200 || def.length > 6000) return;
    var key = norm(word) + "\u0001" + norm(def);
    if (seen[key] || out.length >= MAX_TERMS) return;
    seen[key] = 1;
    out.push({ id: id != null ? id : "d" + out.length, word: word, def: def });
  }

  try {
    /* set page: rows of word/definition sides */
    var rows = document.querySelectorAll('[data-testid="terms-list"] [aria-label="Term"]');
    for (var i = 0; i < rows.length; i++) {
      var sides = rows[i].querySelectorAll('[data-testid="set-page-term-card-side"]');
      if (sides.length >= 2) push(textOfNode(sides[0]), textOfNode(sides[1]), "d" + i);
    }

    /* flashcards: front + back faces are both server-rendered */
    if (out.length < 2) {
      var fronts = document.querySelectorAll('[data-testid="Card-front"]');
      var backs = document.querySelectorAll('[data-testid="Card-back"]');
      if (fronts.length && backs.length) {
        var count = Math.min(fronts.length, backs.length);
        for (var j = 0; j < count; j++) push(textOfNode(fronts[j]), textOfNode(backs[j]), "d" + j);
      }
    }

    /* older card markup: Term and Definition testids in one card */
    if (!out.length) {
      var terms = document.querySelectorAll('[data-testid="Term"]');
      for (var k = 0; k < terms.length && k < 60; k++) {
        var scope = terms[k].closest('[data-testid="Card"], [data-testid="Card-front"], li, [role="listitem"]');
        var defEl = scope && scope.querySelector('[data-testid="Definition"]');
        if (scope && defEl) push(textOfNode(terms[k]), textOfNode(scope.querySelector('[data-testid="Card-back"]') || defEl), "d" + k);
      }
    }
  } catch (e) {
    dlog("domTerms error", e);
  }
  return out;
}

function titleFromDocument() {
  var t = rawText(document.title);
  if (!t) return "";
  t = t.replace(/\s*\|\s*Quizlet.*$/i, "").trim();
  t = t.replace(/^(Flashcards|Learn|Test|Match|Write|Spell|Blocks|Blast|Live)\s*[:\-–—]\s*/i, "");
  t = t.replace(/^(Flashcards|Learn|Test|Match|Write|Spell)\s+/i, "");
  t = t.replace(/\s+(Flashcards|Learn|Test|Match|Write|Spell)\s*$/i, "");
  return cleanSpaces(t);
}

/* ---------- local cache ---------- */

function sanitizeCacheEntry(setId, entry) {
  if (!entry || !Array.isArray(entry.terms)) return null;
  var terms = [];
  for (var i = 0; i < entry.terms.length && terms.length < 3000; i++) {
    var pair = entry.terms[i];
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
    var word = cleanSpaces(pair[0]);
    var def = cleanSpaces(pair[1]);
    if (!word || !def) continue;
    terms.push({ id: setId + ":" + terms.length, word: word, def: def });
  }
  if (!terms.length) return null;
  return {
    title: cleanSpaces(entry.title || ""),
    terms: terms,
    source: rawText(entry.source || "cache"),
    at: Number(entry.at) || 0
  };
}

function readCacheStore() {
  var raw = storeGet(CACHE_KEY);
  var out = Object.create(null);
  if (!raw || typeof raw !== "object") return out;
  for (var key in raw) {
    if (!/^\d{3,}$/.test(key)) continue;
    var entry = sanitizeCacheEntry(key, raw[key]);
    if (entry) out[key] = entry;
  }
  return out;
}

function pruneCache(cache) {
  var ids = Object.keys(cache);
  ids.sort(function (a, b) {
    return (cache[a].at || 0) - (cache[b].at || 0);
  });
  while (ids.length > MAX_STORED_SETS) {
    delete cache[ids.shift()];
  }
  var json = "";
  try {
    json = JSON.stringify(cache);
  } catch (e) {
    return cache;
  }
  var guard = 0;
  while (json.length > CACHE_BUDGET && ids.length > 1 && guard++ < 64) {
    delete cache[ids.shift()];
    try {
      json = JSON.stringify(cache);
    } catch (e) {
      break;
    }
  }
  return cache;
}

function cachePut(setId, title, terms, source) {
  setId = makeSetId(setId);
  if (!setId || !terms || !terms.length) return;
  if (!state.cache) state.cache = readCacheStore();
  var pairs = [];
  for (var i = 0; i < terms.length && pairs.length < 3000; i++) {
    pairs.push([terms[i].word, terms[i].def]);
  }
  state.cache[setId] = {
    title: cleanSpaces(title || ""),
    terms: pairs,
    source: source || "cache",
    at: Date.now()
  };
  pruneCache(state.cache);
  if (!storeSet(CACHE_KEY, state.cache)) {
    pruneCache(state.cache);
    storeSet(CACHE_KEY, state.cache);
  }
}

function cacheTermsEntry(setId, entry) {
  var list = [];
  if (!entry || !entry.terms) return list;
  for (var i = 0; i < entry.terms.length; i++) {
    list.push(entry.terms[i]);
  }
  return list;
}

function latestCacheEntry(cache) {
  var bestId = "";
  var bestAt = -1;
  for (var id in cache) {
    if ((cache[id].at || 0) > bestAt) {
      bestAt = cache[id].at || 0;
      bestId = id;
    }
  }
  return bestId ? { setId: bestId, entry: cache[bestId] } : null;
}

/* ---------- network capture ---------- */

function noteNetworkPayload(payload, url) {
  if (payload == null) return;
  if (typeof payload === "string") {
    if (payload.length < 40 || payload.length > 8000000) return;
    if (payload.indexOf("cardSides") === -1 && payload.indexOf("studiableItems") === -1 && payload.indexOf("studiableContainer") === -1) return;
    try {
      payload = JSON.parse(payload);
    } catch (e) {
      return;
    }
  }
  if (typeof payload !== "object") return;
  var h = harvestFromJson(payload);
  if (!h.terms.length) return;
  state.fetches++;
  var sid = h.setId || "";
  if (!sid) return;
  var prev = networkSets[sid];
  networkSets[sid] = {
    setId: sid,
    title: h.title || (prev && prev.title) || "",
    terms: h.terms,
    at: Date.now()
  };
  lastNetworkSetId = sid;
  cachePut(sid, networkSets[sid].title, h.terms, "network");
  var current = setIdFromLocation();
  var live = modeFromLocation() === "live";
  if (sid === current || live) state.networkDirty = true;
  if (!prev) addLog("captured set " + sid + " (" + h.terms.length + " terms)", true);
}

function peekFetchResponse(res, url) {
  if (!res || typeof res.clone !== "function") return;
  var ct = "";
  try {
    ct = (res.headers && res.headers.get && res.headers.get("content-type")) || "";
  } catch (e) {}
  if (ct && ct.toLowerCase().indexOf("json") === -1) return;
  var copy = null;
  try {
    copy = res.clone();
  } catch (e) {
    return;
  }
  copy.text().then(function (text) {
    try {
      noteNetworkPayload(text, url);
    } catch (e) {}
  }, function () {});
}

function hookNetwork() {
  if (window.__amethystQuizletNetHooked) return;
  window.__amethystQuizletNetHooked = true;
  try {
    if (typeof window.fetch === "function") {
      var origFetch = window.fetch;
      window.fetch = function () {
        var args = arguments;
        var url = "";
        try {
          if (typeof args[0] === "string") url = args[0];
          else if (args[0] && args[0].url) url = args[0].url;
        } catch (e) {}
        var p = origFetch.apply(this, args);
        try {
          if (p && typeof p.then === "function") {
            p.then(function (res) {
              try {
                peekFetchResponse(res, url);
              } catch (e) {}
            }, function () {});
          }
        } catch (e) {}
        return p;
      };
    }
  } catch (e) {}

  try {
    if (typeof XMLHttpRequest !== "undefined") {
      var proto = XMLHttpRequest.prototype;
      var origOpen = proto.open;
      var origSend = proto.send;
      proto.open = function (method, url) {
        try {
          this.__amethystUrl = rawText(url);
        } catch (e) {}
        return origOpen.apply(this, arguments);
      };
      proto.send = function () {
        var xhr = this;
        try {
          xhr.addEventListener("load", function () {
            try {
              if (xhr.status < 200 || xhr.status >= 300) return;
              var ct = "";
              try {
                ct = xhr.getResponseHeader("content-type") || "";
              } catch (e) {}
              if (ct && ct.toLowerCase().indexOf("json") === -1) return;
              var body = null;
              if (xhr.responseType === "json") body = xhr.response;
              else if (!xhr.responseType || xhr.responseType === "text") body = xhr.responseText;
              if (body != null) noteNetworkPayload(body, xhr.__amethystUrl || "");
            } catch (e) {}
          });
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
    }
  } catch (e) {}
}

/* ---------- index ---------- */

function addIndexSide(map, key, term, side, answer) {
  if (!key) return;
  var arr = map[key];
  if (!arr) {
    arr = [];
    map[key] = arr;
  }
  for (var i = 0; i < arr.length; i++) {
    if (arr[i].term.id === term.id && arr[i].side === side) return;
  }
  if (arr.length < 8) arr.push({ term: term, side: side, answer: answer });
}

function rebuildIndex() {
  var lookup = Object.create(null);
  var loose = Object.create(null);
  var seen = Object.create(null);
  var count = 0;
  var manualCount = 0;

  function addTerm(t, manual) {
    if (!t) return;
    var word = cleanSpaces(t.word);
    var def = cleanSpaces(t.def);
    if (!word || !def) return;
    var wKey = norm(word);
    var dKey = norm(def);
    if (!wKey || !dKey) return;
    var id = wKey + "\u0001" + dKey;
    if (seen[id]) return;
    seen[id] = 1;
    count++;
    if (manual) manualCount++;
    var entry = { id: t.id != null ? t.id : "x" + count, word: word, def: def, manual: !!manual };
    addIndexSide(lookup, wKey, entry, "word", def);
    addIndexSide(lookup, dKey, entry, "def", word);
    state.indexDirty = false;
    var ws = stripEndPunct(wKey);
    if (ws) addIndexSide(loose, ws, entry, "word", def);
    var ds = stripEndPunct(dKey);
    if (ds) addIndexSide(loose, ds, entry, "def", word);
  }

  for (var i = 0; i < state.terms.length; i++) addTerm(state.terms[i], false);
  for (var j = 0; j < state.manual.length; j++) addTerm(state.manual[j], true);

  var keys = Object.keys(lookup);
  keys.sort(function (a, b) {
    return b.length - a.length;
  });
  if (keys.length > MAX_INLINE_KEYS) keys = keys.slice(0, MAX_INLINE_KEYS);

  state.index = { lookup: lookup, loose: loose, keys: keys, count: count };
  state.manualCount = manualCount;
  state.indexVersion++;
  state.indexDirty = false;
}

/* All terms a piece of text could be prompting. Exact key matches first;
   then mentions inside a sentence (boundary-checked, longest keys first). */
function candidatesForText(text) {
  var n = norm(text);
  var out = [];
  if (!n) return out;
  var exact = lookupText(n);
  if (exact.length) {
    for (var i = 0; i < exact.length; i++) {
      out.push({ term: exact[i].term, side: exact[i].side, answer: exact[i].answer, exact: true });
    }
    return out;
  }
  if (n.length < 3 || n.length > 700) return out;
  var keys = state.index.keys;
  var found = 0;
  for (var k = 0; k < keys.length && found < 6; k++) {
    var key = keys[k];
    if (key.length < 2 || key.length > n.length) continue;
    if (key.indexOf(" ") === -1 && key.length < 3) continue;
    var from = 0;
    while (found < 6) {
      var pos = n.indexOf(key, from);
      if (pos < 0) break;
      from = pos + 1;
      var before = pos > 0 ? n.charAt(pos - 1) : "";
      var after = pos + key.length < n.length ? n.charAt(pos + key.length) : "";
      var firstKey = key.charAt(0);
      var lastKey = key.charAt(key.length - 1);
      if (isAsciiWordChar(firstKey) && isAsciiWordChar(before)) continue;
      if (isAsciiWordChar(lastKey) && isAsciiWordChar(after)) continue;
      var list = state.index.lookup[key];
      if (list) {
        for (var c = 0; c < list.length && found < 6; c++) {
          out.push({ term: list[c].term, side: list[c].side, answer: list[c].answer, exact: false, key: key });
          found++;
        }
      }
      break;
    }
  }
  return out;
}

/* ---------- manual terms ---------- */

function parseManualText(text) {
  var out = [];
  var lines = rawText(text).split(/\r?\n/);
  for (var i = 0; i < lines.length && out.length < 2000; i++) {
    var line = lines[i].replace(/\u00a0/g, " ");
    if (!line.trim()) continue;
    if (/^(word|term|question)\s*[\t|]\s*(definition|def|answer)\s*$/i.test(line.trim())) continue;
    var word = "";
    var def = "";
    var tab = line.indexOf("\t");
    if (tab > 0) {
      word = line.slice(0, tab);
      def = line.slice(tab + 1);
    } else if (line.indexOf(" | ") > 0) {
      var p = line.split(" | ");
      word = p.shift();
      def = p.join(" | ");
    } else if (line.indexOf(" - ") > 0) {
      var dash = line.indexOf(" - ");
      word = line.slice(0, dash);
      def = line.slice(dash + 3);
    } else if (line.indexOf(" – ") > 0) {
      var ndash = line.indexOf(" – ");
      word = line.slice(0, ndash);
      def = line.slice(ndash + 3);
    } else if (line.indexOf(" — ") > 0) {
      var mdash = line.indexOf(" — ");
      word = line.slice(0, mdash);
      def = line.slice(mdash + 3);
    } else {
      continue;
    }
    word = cleanSpaces(word);
    def = cleanSpaces(def);
    if (word && def) out.push({ id: "m" + out.length, word: word, def: def });
  }
  return out;
}

function loadManualTerms() {
  var raw = storeGet(MANUAL_KEY);
  var list = [];
  if (Array.isArray(raw)) {
    for (var i = 0; i < raw.length && list.length < 2000; i++) {
      var pair = raw[i];
      if (!Array.isArray(pair)) continue;
      var word = cleanSpaces(pair[0]);
      var def = cleanSpaces(pair[1]);
      if (word && def) list.push({ id: "m" + list.length, word: word, def: def });
    }
  }
  state.manual = list;
  return list;
}

function saveManualTerms(list) {
  var pairs = [];
  for (var i = 0; i < list.length; i++) pairs.push([list[i].word, list[i].def]);
  storeSet(MANUAL_KEY, pairs);
}

function importManualTerms(text) {
  var parsed = parseManualText(text);
  if (!parsed.length) {
    addLog("paste ignored — no word/definition lines found", false);
    return 0;
  }
  state.manual = parsed;
  saveManualTerms(parsed);
  rebuildIndex();
  state.termsVersion++;
  state.lastPaintSig = "";
  addLog("imported " + parsed.length + " manual term" + (parsed.length === 1 ? "" : "s"), true);
  refreshNow();
  return parsed.length;
}

function clearManualTerms() {
  state.manual = [];
  storeSet(MANUAL_KEY, []);
  rebuildIndex();
  state.termsVersion++;
  state.lastPaintSig = "";
  addLog("manual terms cleared", true);
  refreshNow();
}

/* ---------- selecting the terms for the page ---------- */

function loadSetNow(reason) {
  var mode = modeFromLocation();
  state.mode = mode;
  var urlId = setIdFromLocation();
  if (!state.cache) state.cache = readCacheStore();

  var candidates = [];

  function addCandidate(source, terms, setId, title) {
    var cleaned = cleanTerms(terms);
    if (!cleaned.length) return;
    if (source === "dom") {
      if (mode !== "set" && mode !== "flashcards") return;
      if (mode === "set" && cleaned.length < 2) return;
    }
    if (mode === "flashcards" && source === "next" && cleaned.length < 2) {
      /* only one card rendered; the redux deck is complete, so keep it */
    }
    candidates.push({ source: source, terms: cleaned, setId: setId || "", title: title || "" });
  }

  var next = harvestNextData();
  if (next && next.terms.length) {
    if (!urlId || !next.setId || next.setId === urlId) {
      addCandidate("next", next.terms, urlId || next.setId, next.title);
    }
  }

  if (urlId && networkSets[urlId]) {
    var net = networkSets[urlId];
    addCandidate("network", net.terms, urlId, net.title);
  }

  if (mode === "set" || mode === "flashcards") {
    addCandidate("dom", domTerms(), urlId, "");
  }

  if (urlId && state.cache && state.cache[urlId]) {
    var cached = state.cache[urlId];
    addCandidate("cache", cacheTermsEntry(urlId, cached), urlId, cached.title);
  }

  if (mode === "live" && !urlId) {
    if (lastNetworkSetId && networkSets[lastNetworkSetId]) {
      var liveNet = networkSets[lastNetworkSetId];
      addCandidate("network", liveNet.terms, liveNet.setId, liveNet.title);
    }
  }

  var chosen = null;
  for (var i = 0; i < candidates.length; i++) {
    var c = candidates[i];
    if (!chosen || c.terms.length > chosen.terms.length) chosen = c;
  }

  /* a set id is now known: never keep showing a different set's terms */
  if (urlId && state.terms.length && state.termsSetId && state.termsSetId !== urlId) {
    state.terms = [];
    state.indexDirty = true;
    state.termsVersion++;
    state.lastPaintSig = "";
  }

  if (chosen) {
    var chosenId = urlId || chosen.setId || "";
    var title = chosen.title || (state.termsSetId === chosenId ? state.title : "") || titleFromDocument();
    var sig = chosen.terms.length + "|" + chosen.terms[0].word + "|" + chosen.terms[chosen.terms.length - 1].word + "|" + chosenId + "|" + title;
    if (sig !== state._termsSig) {
      state._termsSig = sig;
      state.terms = chosen.terms;
      state.termsSetId = chosenId;
      state.setId = chosenId;
      state.title = title;
      state.source = chosen.source;
      rebuildIndex();
      state.termsVersion++;
      state.lastPaintSig = "";
      if (chosen.source === "next" || chosen.source === "network" || chosen.source === "dom") {
        cachePut(chosenId, title, chosen.terms, chosen.source);
      }
      addLog("set loaded: " + chosen.terms.length + " terms · " + chosen.source, true);
    }
    state.loadRetryAt = 0;
    state.lastTermsLoadAt = nowMs();
    state.networkDirty = false;
    if (state.indexDirty) rebuildIndex();
    return true;
  }

  if (urlId && (state.setId !== urlId || (chosenId && state.setId !== chosenId))) {
    state.setId = urlId;
    state.title = "";
  }
  if (mode === "page") return false;
  state.lastTermsLoadAt = nowMs();
  state.loadRetryAt = nowMs() + 700;
  if (state.indexDirty) rebuildIndex();
  if (reason !== "retry") dlog("no terms yet", reason || "");
  return false;
}

function ensureTermsLoaded(now) {
  if (state.networkDirty) {
    var had = state.terms.length || state.manual.length;
    loadSetNow("network");
    if (had || state.networkDirty) return;
  }
  if (state.terms.length || state.manual.length) {
    return;
  }
  if (now - state.lastTermsLoadAt < 900) return;
  loadSetNow("retry");
}

function clearSetCache() {
  state.cache = Object.create(null);
  state._termsSig = "";
  storeDel(CACHE_KEY);
  addLog("set cache cleared", true);
  refreshNow();
}

hookNetwork();

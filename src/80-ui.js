/* ---------- shell ---------- */

var TAB_META = {
  lesson: { title: "Lesson", sub: "live answer key", icon: "lesson" },
  games: { title: "Games", sub: "scores & hooks", icon: "games" },
  tools: { title: "Tools", sub: "autopilot & dom", icon: "tools" },
  style: { title: "Style", sub: "panel & page", icon: "style" },
  loot: { title: "Loot", sub: "coins & unlocks", icon: "loot" },
  more: { title: "More", sub: "network & system", icon: "more" }
};

function buildUi() {
  if (document.getElementById(HOST_ID)) {
    host = document.getElementById(HOST_ID);
    root = host.shadowRoot && host.shadowRoot.querySelector(".amethyst-root");
    return !!root;
  }
  host = document.createElement("div");
  host.id = HOST_ID;
  var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : null;
  if (!shadow) return false;
  var style = document.createElement("style");
  style.textContent = panelCss();
  shadow.appendChild(style);

  root = h("div", "amethyst-root");
  shadow.appendChild(root);

  var shell = h("div", "shell");
  root.appendChild(shell);

  var head = h("div", "shell-head");
  var brand = h("div", "brand");
  var mark = h("div", "mark");
  mark.innerHTML = ICONS.logo;
  var brandText = h("div", "brand-txt");
  var name = h("div", "name");
  name.innerHTML = "AMETHYST<em> //</em>";
  var tag = h("div", "tag", "anton");
  brandText.appendChild(name);
  brandText.appendChild(tag);
  brand.appendChild(mark);
  brand.appendChild(brandText);
  head.appendChild(brand);

  var spacer = h("div", "head-spacer");
  head.appendChild(spacer);

  var status = h("span", "status-chip");
  status.innerHTML = '<span class="dot"></span><b data-role="status-text">waiting</b>';
  head.appendChild(status);

  var minBtn = h("button", "icon-btn min-toggle");
  minBtn.innerHTML = icon("chevron");
  minBtn.title = "collapse / expand";
  head.appendChild(minBtn);

  var ghostBtn = h("button", "icon-btn");
  ghostBtn.innerHTML = icon("hide");
  ghostBtn.title = "ghost mode (double-tap bubble)";
  head.appendChild(ghostBtn);

  var closeBtn = h("button", "icon-btn");
  closeBtn.innerHTML = '<span class="ic"><svg viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>';
  closeBtn.title = "close";
  head.appendChild(closeBtn);
  shell.appendChild(head);

  var body = h("div", "shell-body");
  var rail = h("nav", "rail");
  var order = ["lesson", "games", "tools", "style", "loot", "more"];
  for (var i = 0; i < order.length; i++) {
    var id = order[i];
    var meta = TAB_META[id];
    var tab = h("button", "rail-tab" + (id === state.tab ? " active" : ""));
    tab.setAttribute("data-tab", id);
    tab.innerHTML = icon(meta.icon) + '<span class="lbl">' + meta.title + "</span>";
    rail.appendChild(tab);
  }
  var railFoot = h("div", "rail-foot");
  railFoot.innerHTML = '<span class="mini">v' + VERSION + "</span>";
  rail.appendChild(railFoot);
  body.appendChild(rail);

  var content = h("section", "content");
  var contentHead = h("div", "content-head");
  var contentTitle = h("div", "content-title");
  var tspan = h("span", "ct-text", "Lesson");
  contentTitle.appendChild(tspan);
  var csub = h("small", "ct-sub", "live");
  contentTitle.appendChild(csub);
  contentHead.appendChild(contentTitle);
  var search = h("div", "search");
  search.innerHTML = '<span class="s-ico"><svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.2" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>';
  var searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.placeholder = "search controls";
  searchInput.setAttribute("spellcheck", "false");
  search.appendChild(searchInput);
  contentHead.appendChild(search);

  var quick = h("div", "quick-row");
  quick.setAttribute("data-role", "quick-row");
  contentHead.appendChild(quick);
  content.appendChild(contentHead);

  var scroll = h("div", "content-body");
  content.appendChild(scroll);
  body.appendChild(content);
  shell.appendChild(body);

  var foot = h("div", "shell-foot");
  var progressChip = h("span", "foot-chip");
  progressChip.setAttribute("data-role", "progress-chip");
  progressChip.innerHTML = "0%";
  foot.appendChild(progressChip);
  var pilotChip = h("span", "foot-chip warn");
  pilotChip.setAttribute("data-role", "pilot-chip");
  pilotChip.innerHTML = "<b>hold</b>";
  foot.appendChild(pilotChip);
  var clockChip = h("span", "foot-chip");
  clockChip.setAttribute("data-role", "clock");
  clockChip.textContent = "--:--";
  foot.appendChild(clockChip);
  var footSpacer = h("div", "foot-spacer");
  foot.appendChild(footSpacer);
  var grip = h("div", "resize-grip");
  grip.innerHTML = icon("resize");
  grip.title = "drag to resize panel";
  foot.appendChild(grip);
  var panicBtn = h("button", "mini-btn", "ghost");
  panicBtn.title = "hide panel, triple-tap to restore";
  foot.appendChild(panicBtn);
  var hideBtn = h("button", "mini-btn", "hide");
  foot.appendChild(hideBtn);
  shell.appendChild(foot);

  var orb = h("div", "orb");
  orb.innerHTML = '<span class="orbit-ring"></span><span class="bubble-text">§</span>';
  orb.setAttribute("data-role", "orb");
  orb.setAttribute("aria-label", "amethyst panel");
  root.appendChild(orb);

  var hl = h("div", "hl-layer");
  hl.setAttribute("data-role", "hl");
  root.appendChild(hl);

  var beacon = h("div", "beacon-layer");
  beacon.setAttribute("data-role", "beacon");
  root.appendChild(beacon);

  var confetti = document.createElement("canvas");
  confetti.className = "confetti";
  root.appendChild(confetti);

  var hud = h("div", "game-hud");
  hud.style.display = "none";
  root.appendChild(hud);

  var toastNode = h("div", "toast");
  root.appendChild(toastNode);

  var dim = h("div", "dim");
  root.appendChild(dim);

  document.documentElement.appendChild(host);

  els = {
    shell: shell, head: head, brand: brand, status: status,
    minBtn: minBtn, ghostBtn: ghostBtn, closeBtn: closeBtn, rail: rail,
    contentTitle: tspan, contentSub: csub, search: searchInput,
    quick: quick, scroll: scroll, foot: foot, progressChip: progressChip,
    pilotChip: pilotChip, clockChip: clockChip, grip: grip,
    panicBtn: panicBtn, hideBtn: hideBtn,
    orb: orb, hl: hl, beacon: beacon, confetti: confetti,
    hud: hud, toast: toastNode, dim: dim
  };

  var savedPos = loadJson(POS_KEY, null);
  if (savedPos && typeof savedPos.left === "number") {
    shell.style.left = savedPos.left + "px";
    shell.style.top = savedPos.top + "px";
    shell.style.right = "auto";
    shell.style.bottom = "auto";
  }

  /* rail */
  on(rail, "click", function (e) {
    var btn = e.target.closest(".rail-tab");
    if (!btn) return;
    setTab(btn.getAttribute("data-tab"));
  });

  /* window controls */
  on(closeBtn, "click", function () { closePanel(); });
  on(minBtn, "click", function () { toggleMin(); });
  on(ghostBtn, "click", function () { toggleGhost(); });
  on(panicBtn, "click", function () { toggleGhost(); });
  on(hideBtn, "click", function () { closePanel(); });

  /* quick actions */
  buildQuickBar();

  /* search */
  on(searchInput, "input", function () {
    state.query = searchInput.value.trim().toLowerCase();
    applySearch();
  });

  /* drag the whole head (buttons excluded) */
  makeDraggable(shell, head, POS_KEY, true);
  setupResize(shell, grip);

  state.panelMin = storeGet(MIN_KEY) === "1";
  paintMin();

  /* bubble */
  setupOrb();

  on(window, "resize", function () {
    clampShell();
    positionMarks();
  });
  on(window, "scroll", function () { positionMarks(); }, true);

  if (storeGet(OPEN_KEY) === "1") {
    setTimeout(function () { openPanel(); }, 700);
  }
  if (storeGet(GHOST_ROOM_KEY) === "1") {
    state.hidden = true;
  }
  return true;
}

function clampShell() {
  if (!els.shell || !root) return;
  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var rect = els.shell.getBoundingClientRect();
  var style = els.shell.style;

  var w = Math.min(Number(state.settings.width) || rect.width || 560, Math.max(320, vw - 16));
  var h = Math.min(Number(state.settings.panelH) || rect.height || 720, Math.max(300, vh - 16));
  state.settings.width = Math.round(w);
  state.settings.panelH = Math.round(h);
  root.style.setProperty("--panel-w", Math.round(w) + "px");
  root.style.setProperty("--panel-h", Math.round(h) + "px");

  if (style.width) {
    var iw = parseFloat(style.width);
    if (!isFinite(iw) || iw > vw - 8) style.width = Math.max(320, vw - 8) + "px";
  }
  if (style.height) {
    var ih = parseFloat(style.height);
    if (!isFinite(ih) || ih > vh - 8) style.height = Math.max(300, vh - 8) + "px";
  }

  if (style.left) {
    var sl = parseFloat(style.left);
    var st = parseFloat(style.top);
    if (!isFinite(sl)) sl = 4;
    if (!isFinite(st)) st = 4;
    var maxLeft = Math.max(4, vw - Math.min(w, vw - 8) - 4);
    var maxTop = Math.max(4, vh - 48);
    style.left = Math.min(Math.max(4, sl), maxLeft) + "px";
    style.top = Math.min(Math.max(4, st), maxTop) + "px";
  }
}

function makeDraggable(shell, handle, key, save) {
  var drag = null;

  function down(e) {
    if (e.button != null && e.button !== 0) return;
    if (state.settings.lockPosition) return;
    if (e.target && e.target.closest &&
        e.target.closest("button,input,select,textarea,a,.resize-grip")) return;
    var rect = shell.getBoundingClientRect();
    if (window.innerWidth <= 760 && !shell.style.width) {
      shell.style.width = rect.width + "px";
      shell.style.height = rect.height + "px";
    }
    drag = {
      dx: e.clientX - rect.left, dy: e.clientY - rect.top,
      moved: false, left: rect.left, top: rect.top
    };
    shell.classList.add("dragging");
    if (handle.setPointerCapture) {
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
  }

  function move(e) {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.dx - drag.left) > 2 ||
        Math.abs(e.clientY - drag.dy - drag.top) > 2) drag.moved = true;
    var w = shell.offsetWidth;
    var h = shell.offsetHeight;
    var maxLeft = Math.max(2, window.innerWidth - w - 2);
    var maxTop = Math.max(2, window.innerHeight - Math.min(h, 48) - 2);
    var left = Math.min(Math.max(2, e.clientX - drag.dx), maxLeft);
    var top = Math.min(Math.max(2, e.clientY - drag.dy), maxTop);
    drag.left = left;
    drag.top = top;
    shell.style.left = left + "px";
    shell.style.top = top + "px";
    shell.style.right = "auto";
    shell.style.bottom = "auto";
  }

  function up() {
    if (!drag) return;
    shell.classList.remove("dragging");
    if (drag.moved && save) {
      try {
        storeSet(key, JSON.stringify({
          left: Math.round(drag.left), top: Math.round(drag.top)
        }));
      } catch (e) {}
    }
    drag = null;
  }

  on(handle, "pointerdown", down);
  on(window, "pointermove", move);
  on(window, "pointerup", up);
  on(window, "pointercancel", up);
}

function setupResize(shell, grip) {
  var drag = null;

  function applySize(w, h) {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var rect = shell.getBoundingClientRect();
    var left = shell.style.left ? parseFloat(shell.style.left) : rect.left;
    var top = shell.style.top ? parseFloat(shell.style.top) : rect.top;
    var maxW = Math.max(340, vw - Math.max(0, left) - 10);
    var maxH = Math.max(340, vh - Math.max(0, top) - 10);
    w = Math.round(Math.min(maxW, Math.max(340, w)));
    h = Math.round(Math.min(maxH, Math.max(340, h)));

    root.style.setProperty("--panel-w", w + "px");
    root.style.setProperty("--panel-h", h + "px");
    state.settings.width = w;
    state.settings.panelH = h;

    if (vw <= 760) {
      state.settings.sizeCustom = true;
      shell.style.width = w + "px";
      shell.style.height = h + "px";
      if (shell.style.left) {
        var nl = Math.min(parseFloat(shell.style.left), Math.max(2, vw - w - 2));
        var nt = Math.min(parseFloat(shell.style.top) || 0, Math.max(2, vh - 48));
        shell.style.left = Math.max(2, nl) + "px";
        shell.style.top = Math.max(2, nt) + "px";
      }
    }
    clampShell();
  }

  function down(e) {
    if (e.button != null && e.button !== 0) return;
    var rect = shell.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height };
    shell.classList.add("resizing");
    if (grip.setPointerCapture) {
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function move(e) {
    if (!drag) return;
    applySize(drag.w + (e.clientX - drag.x), drag.h + (e.clientY - drag.y));
  }

  function up() {
    if (!drag) return;
    shell.classList.remove("resizing");
    drag = null;
    saveSettings();
    if (state.tab === "style") syncControls();
  }

  on(grip, "pointerdown", down);
  on(window, "pointermove", move);
  on(window, "pointerup", up);
  on(window, "pointercancel", up);
  on(grip, "dblclick", function () { resetPanelSize(); });
}

function applyPanelSize(w, h, fs) {
  var maxW = Math.max(340, window.innerWidth - 16);
  var maxH = Math.max(340, window.innerHeight - 16);
  state.settings.width = Math.max(340, Math.min(maxW, w));
  state.settings.panelH = Math.max(340, Math.min(maxH, h));
  if (fs) state.settings.fontSize = Math.max(11, Math.min(18, fs));
  state.settings.sizeCustom = window.innerWidth <= 760;
  if (els.shell && window.innerWidth <= 760) {
    els.shell.style.width = state.settings.width + "px";
    els.shell.style.height = state.settings.panelH + "px";
  }
  syncShellModes();
  clampShell();
  if (state.tab === "style" || state.tab === "tools") syncControls();
  saveSettings();
  toast("panel " + state.settings.width + "×" + state.settings.panelH);
}

function resetPanelSize() {
  state.settings.width = 560;
  state.settings.panelH = 720;
  state.settings.fontSize = 14;
  state.settings.sizeCustom = false;
  if (els.shell) {
    els.shell.style.width = "";
    els.shell.style.height = "";
  }
  syncShellModes();
  clampShell();
  saveSettings();
  if (state.tab === "style") syncControls();
  toast("panel size reset");
}

function resetPanelPosition() {
  if (els.shell) {
    els.shell.style.left = "";
    els.shell.style.top = "";
    els.shell.style.right = "";
    els.shell.style.bottom = "";
  }
  storeRemove(POS_KEY);
  clampShell();
  toast("docked bottom-right");
}

function dockPanel(pos) {
  var style = els.shell && els.shell.style;
  if (!style) return;
  style.left = "";
  style.right = "";
  style.top = "";
  style.bottom = "";
  if (pos === "bl") {
    style.left = "22px";
    style.bottom = "22px";
  } else if (pos === "tr") {
    style.right = "22px";
    style.top = "22px";
  } else if (pos === "tl") {
    style.left = "22px";
    style.top = "22px";
  } else {
    style.right = "22px";
    style.bottom = "22px";
  }
  storeRemove(POS_KEY);
  clampShell();
  toast("docked " + (pos || "br"));
}

function buildQuickBar() {
  if (!els.quick) return;
  clear(els.quick);

  var solveBtn = h("button", "quick-btn primary");
  solveBtn.innerHTML = icon("bolt") + "<span>Solve</span>";
  solveBtn.title = "solve this slide now";
  on(solveBtn, "click", function () { solveNow(); });

  var autoBtn = h("button", "quick-btn");
  autoBtn.setAttribute("data-q", "auto");
  autoBtn.innerHTML = '<span>Auto</span>';
  autoBtn.title = "toggle full auto-solve";
  on(autoBtn, "click", function () {
    state.settings.autoSolve = !state.settings.autoSolve;
    onSettingChange("autoSolve");
    saveSettings();
    syncControls();
    toast(state.settings.autoSolve ? "auto-solve on" : "auto-solve off");
    nativeHaptic("light");
  });

  var speedBtn = h("button", "quick-btn speed");
  speedBtn.setAttribute("data-q", "speed");
  speedBtn.title = "cycle pilot speed";
  on(speedBtn, "click", function () {
    var speeds = [120, 200, 320, 480, 650];
    var idx = speeds.indexOf(Number(state.settings.pilotSpeed));
    state.settings.pilotSpeed = speeds[(idx + 1) % speeds.length];
    onSettingChange("pilotSpeed");
    saveSettings();
    paintQuickBar();
    toast("pilot " + state.settings.pilotSpeed + "ms");
  });

  var ghostBtn = h("button", "quick-btn");
  ghostBtn.setAttribute("data-q", "ghost");
  ghostBtn.innerHTML = icon("hide") + '<span class="q-full">Ghost</span>';
  ghostBtn.title = "toggle ghost mode";
  on(ghostBtn, "click", function () { toggleGhost(); });

  if (state.settings.tabHotkeys) {
    solveBtn.title = "solve this slide (alt+shift+s)";
    ghostBtn.title = "toggle ghost mode (alt+shift+g)";
  }

  els.quick.appendChild(solveBtn);
  els.quick.appendChild(autoBtn);
  els.quick.appendChild(speedBtn);
  els.quick.appendChild(ghostBtn);
  paintQuickBar();
}

function paintQuickBar() {
  if (!els.quick) return;
  var autoBtn = els.quick.querySelector('[data-q="auto"]');
  if (autoBtn) {
    autoBtn.classList.toggle("on", !!state.settings.autoSolve);
    autoBtn.innerHTML = "<span>" + (state.settings.autoSolve ? "Auto on" : "Auto") + "</span>";
  }
  var speedBtn = els.quick.querySelector('[data-q="speed"]');
  if (speedBtn) speedBtn.textContent = state.settings.pilotSpeed + "ms";
  var ghostBtn = els.quick.querySelector('[data-q="ghost"]');
  if (ghostBtn) ghostBtn.classList.toggle("on", !!state.hidden);
  if (root) root.classList.toggle("no-quick", !state.settings.quickBar);
}

function toggleMin() {
  state.panelMin = !state.panelMin;
  storeSet(MIN_KEY, state.panelMin ? "1" : "0");
  paintMin();
  nativeHaptic("light");
}

function paintMin() {
  if (root) root.classList.toggle("amin", !!state.panelMin);
  if (els.minBtn) {
    els.minBtn.title = state.panelMin ? "expand" : "collapse";
    els.minBtn.setAttribute("aria-expanded", state.panelMin ? "false" : "true");
    var ic = els.minBtn.querySelector(".ic");
    if (ic) ic.style.transform = state.panelMin ? "rotate(180deg)" : "";
  }
}

function setupOrb() {
  var orb = els.orb;
  var drag = null;
  var moved = false;
  var pressTimer = null;
  var taps = [];

  on(orb, "pointerdown", function (e) {
    if (e.button != null && e.button !== 0) return;
    var rect = orb.getBoundingClientRect();
    drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, moved: false };
    moved = false;
    orb.style.right = "auto";
    orb.style.bottom = "auto";
    orb.style.left = rect.left + "px";
    orb.style.top = rect.top + "px";
    if (orb.setPointerCapture) {
      try { orb.setPointerCapture(e.pointerId); } catch (err) {}
    }
    pressTimer = setTimeout(function () {
      pressTimer = null;
      toggleGhost();
    }, 720);
    e.preventDefault();
  });

  on(orb, "pointermove", function (e) {
    if (!drag) return;
    var x = e.clientX - drag.dx;
    var y = e.clientY - drag.dy;
    var w = orb.offsetWidth;
    var h = orb.offsetHeight;
    x = Math.min(Math.max(2, x), window.innerWidth - w - 2);
    y = Math.min(Math.max(2, y), window.innerHeight - h - 2);
    if (Math.abs(x - (orb.offsetLeft || x)) > 5 || Math.abs(y - (orb.offsetTop || y)) > 5) moved = true;
    drag.moved = moved;
    orb.style.left = x + "px";
    orb.style.top = y + "px";
  });

  on(orb, "pointerup", function () {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    if (!drag) return;
    var wasDrag = drag.moved;
    drag = null;
    if (!wasDrag) {
      var now = Date.now();
      taps.push(now);
      taps = taps.filter(function (t) { return now - t < 700; });
      if (taps.length >= 3) {
        taps = [];
        state.hidden = false;
        state.panelOpen = false;
        applyVisibility();
        openPanel();
        toast("panel restored");
        return;
      }
      setTimeout(function () {
        if (taps.length === 1) openPanel();
        else if (taps.length === 2) {
          taps = [];
          toggleGhost();
        }
      }, 280);
    } else {
      try { storeSet(POS_KEY + "-bubble", JSON.stringify({ left: orb.offsetLeft, top: orb.offsetTop })); } catch (e) {}
    }
  });

  on(orb, "pointercancel", function () {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    drag = null;
  });

  var saved = loadJson(POS_KEY + "-bubble", null);
  if (saved && typeof saved.left === "number") {
    orb.style.left = saved.left + "px";
    orb.style.top = saved.top + "px";
    orb.style.right = "auto";
    orb.style.bottom = "auto";
  }
}

function setupGlobalGestures() {
  var taps = [];
  on(window, "pointerdown", function () {
    if (!state.hidden) return;
    var now = Date.now();
    taps.push(now);
    taps = taps.filter(function (t) { return now - t < 700; });
    if (taps.length >= 3) {
      taps = [];
      state.hidden = false;
      applyVisibility();
      openPanel();
      toast("panel restored");
    }
  }, true);

  on(window, "resize", function () {
    clampShell();
    positionMarks();
  });
  on(document, "scroll", positionMarks, true);
  on(document, "keydown", function (e) {
    if (e.key === "Escape" && state.panelOpen) closePanel();
    if (e.altKey && (e.key === "a" || e.key === "A") && e.shiftKey) {
      e.preventDefault();
      togglePanel();
    }
    if (!state.settings.tabHotkeys) return;
    if (!e.altKey || !e.shiftKey) return;
    var k = String(e.key || "").toLowerCase();
    var map = { s: solveNow, g: toggleGhost, m: toggleMin, p: openPanel };
    if (map[k]) {
      e.preventDefault();
      map[k]();
    }
  });

  on(document, "visibilitychange", function () {
    if (state.settings.hideOnBackground) applyVisibility();
  });

  on(window, "resize", function () {
    detectBrowserCapture();
    syncWakeLock();
  });
}

/* ---------- panel state ---------- */

function openPanel() {
  if (!root || captureActive()) return;
  state.panelOpen = true;
  root.classList.add("open");
  clampShell();
  paintOpenState();
  ensureTab(state.tab);
  paintLessonLive();
  if (state.settings.showVersion) paintFootVersion();
  refreshHighlight();
  storeSet(OPEN_KEY, "1");
  nativeHaptic("light");
  if (state.settings.wakeLock) syncWakeLock();
}

function closePanel() {
  state.panelOpen = false;
  if (root) root.classList.remove("open");
  paintOpenState();
  applyDim();
  storeRemove(OPEN_KEY);
}

function togglePanel() {
  if (state.panelOpen) closePanel();
  else openPanel();
}

function paintOpenState() {
  if (!root) return;
  root.classList.toggle("open", !!state.panelOpen);
  if (els.ghostBtn) els.ghostBtn.classList.toggle("accent", !!state.hidden);
  paintQuickBar();
}

function setTab(id) {
  if (!TAB_META[id]) return;
  state.tab = id;
  storeSet(TAB_KEY, id);
  if (els.rail) {
    var tabs = els.rail.querySelectorAll(".rail-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-tab") === id);
    }
  }
  var meta = TAB_META[id];
  if (els.contentTitle) els.contentTitle.textContent = meta.title;
  if (els.contentSub) els.contentSub.textContent = meta.sub;
  if (els.search) els.search.value = state.query;
  ensureTab(id);
  applySearch();
}

function ensureTab(id) {
  if (!els.scroll) return;
  if (id === "lesson") renderLesson();
  else if (id === "games") renderGames();
  else if (id === "tools") renderTools();
  else if (id === "style") renderStyle();
  else if (id === "loot") renderLoot();
  else renderMore();
}

function applySearch() {
  var q = state.query;
  if (!els.scroll) return;
  var rows = els.scroll.querySelectorAll(".row");
  for (var i = 0; i < rows.length; i++) {
    var hay = (rows[i].getAttribute("data-search") || "").toLowerCase();
    rows[i].style.display = !q || hay.indexOf(q) !== -1 ? "" : "none";
  }
  var grid = els.scroll.querySelectorAll(".action-grid, .chip-row, .accent-row, .theme-grid");
  for (var g = 0; g < grid.length; g++) {
    grid[g].style.opacity = q ? "0.35" : "";
  }
  var shown = 0;
  for (var r = 0; r < rows.length; r++) {
    if (rows[r].style.display !== "none") shown++;
  }
  var existing = els.scroll.querySelector(".no-results");
  if (q && !shown) {
    if (!existing) {
      var empty = h("div", "empty no-results");
      empty.innerHTML = '<div class="big">nothing matches</div><div class="small">try toggle, score, ghost, theme.</div>';
      els.scroll.appendChild(empty);
    }
  } else if (existing) {
    existing.remove();
  }
}

function paintFootVersion() {
  if (els.status && !state.settings.showVersion) {
    els.status.textContent = "";
  }
}

/* ---------- controls ---------- */

function sec(parent, text) {
  var node = h("div", "section", text);
  parent.appendChild(node);
  return node;
}

function row(parent, label, desc, cls) {
  var node = h("div", "row" + (cls ? " " + cls : ""));
  node.setAttribute("data-search", (label || "") + " " + (desc || ""));
  var main = h("div", "rmain");
  if (label) main.appendChild(h("div", "rlabel", label));
  if (desc) main.appendChild(h("div", "rdesc", desc));
  node.appendChild(main);
  parent.appendChild(node);
  return node;
}

function addToggle(parent, key, label, desc) {
  var node = row(parent, label, desc);
  var sw = h("button", "sw");
  sw.setAttribute("data-key", key);
  sw.setAttribute("role", "switch");
  on(sw, "click", function () {
    state.settings[key] = !state.settings[key];
    onSettingChange(key);
    syncControls();
    nativeHaptic("light");
  });
  node.appendChild(sw);
  return node;
}

function addField(parent, key, label, desc, opts) {
  opts = opts || {};
  var node = row(parent, label, desc);
  var input = document.createElement("input");
  input.className = "field" + (opts.wide ? " wide" : "") + (opts.room ? " room" : "");
  input.type = opts.type || "text";
  input.setAttribute("data-key", key);
  input.setAttribute("spellcheck", "false");
  if (opts.placeholder) input.placeholder = opts.placeholder;
  if (opts.type === "range") input.className = "field";
  input.addEventListener("change", function () {
    var v = input.value;
    if (opts.number) v = Number(v) || 0;
    if (opts.min != null && typeof v === "number" && v < opts.min) v = opts.min;
    if (opts.max != null && typeof v === "number" && v > opts.max) v = opts.max;
    state.settings[key] = v;
    onSettingChange(key);
    saveSettings();
    syncControls();
  });
  node.appendChild(input);
  return node;
}

function addSelect(parent, key, label, desc, options) {
  var node = row(parent, label, desc);
  var sel = document.createElement("select");
  sel.className = "select";
  sel.setAttribute("data-key", key);
  for (var i = 0; i < options.length; i++) {
    var opt = document.createElement("option");
    opt.value = String(options[i].value);
    opt.textContent = options[i].label;
    sel.appendChild(opt);
  }
  sel.addEventListener("change", function () {
    var raw = sel.value;
    var found = null;
    for (var o = 0; o < options.length; o++) {
      if (String(options[o].value) === raw) { found = options[o].value; break; }
    }
    state.settings[key] = found == null ? raw : found;
    onSettingChange(key);
    saveSettings();
    syncControls();
  });
  node.appendChild(sel);
  return node;
}

function addSeg(parent, key, label, desc, options) {
  var node = row(parent, label, desc);
  var seg = h("div", "seg");
  seg.setAttribute("data-seg", key);
  for (var i = 0; i < options.length; i++) {
    (function (opt) {
      var btn = h("button", "", opt.label);
      btn.setAttribute("data-value", String(opt.value));
      on(btn, "click", function () {
        state.settings[key] = opt.value;
        onSettingChange(key);
        saveSettings();
        syncControls();
      });
      seg.appendChild(btn);
    })(options[i]);
  }
  node.appendChild(seg);
  return node;
}

function addButton(parent, label, desc, fn, cls, icName) {
  var node = row(parent, label, desc);
  var btn = h("button", "btn sm" + (cls ? " " + cls : ""));
  if (icName) btn.innerHTML = icon(icName);
  btn.appendChild(document.createTextNode(label));
  btn.textContent = "";
  if (icName) btn.innerHTML = icon(icName) + "<span>" + esc(label) + "</span>";
  else btn.textContent = label;
  btn.addEventListener("click", fn);
  node.appendChild(btn);
  return node;
}

function syncControls() {
  if (!els.scroll) return;
  var switches = els.scroll.querySelectorAll(".sw[data-key]");
  for (var i = 0; i < switches.length; i++) {
    switches[i].classList.toggle("on", !!state.settings[switches[i].getAttribute("data-key")]);
  }
  var fields = els.scroll.querySelectorAll(".field[data-key], .select[data-key]");
  for (var f = 0; f < fields.length; f++) {
    var key = fields[f].getAttribute("data-key");
    if (document.activeElement === fields[f]) continue;
    var v = state.settings[key];
    if (v == null) continue;
    fields[f].value = String(v);
  }
  var segs = els.scroll.querySelectorAll(".seg[data-seg]");
  for (var s = 0; s < segs.length; s++) {
    var segKey = segs[s].getAttribute("data-seg");
    var btns = segs[s].querySelectorAll("button");
    for (var b = 0; b < btns.length; b++) {
      btns[b].classList.toggle("on", String(state.settings[segKey]) === btns[b].getAttribute("data-value"));
    }
  }
  var themes = els.scroll.querySelectorAll(".theme-card");
  for (var t = 0; t < themes.length; t++) {
    themes[t].classList.toggle("on", themes[t].getAttribute("data-theme") === state.settings.theme);
  }
  var accents = els.scroll.querySelectorAll(".accent-sw");
  for (var a = 0; a < accents.length; a++) {
    accents[a].classList.toggle("on", accents[a].getAttribute("data-accent") === state.settings.accent);
  }
  paintQuickBar();
}

function onSettingChange(key) {
  var s = state.settings;
  switch (key) {
    case "streamProof":
    case "hideNativeBar":
    case "stealthOnCapture":
      applyVisibility();
      nativeChrome();
      break;
    case "hideOnBackground":
      applyVisibility();
      break;
    case "wakeLock":
      syncWakeLock();
      break;
    case "highlightCorrect":
    case "hideWrong":
    case "hlNumbers":
    case "hlPulse":
    case "hlKeyboard":
      refreshHighlight();
      break;
    case "answerBeacon":
      updateBeacons();
      break;
    case "privacyBlur":
      paintMainAnswer();
      if (state.lessonRefs) paintHero(state.lp, state.slide);
      break;
    case "ghostLink":
      ghostToggleLink(s.ghostLink);
      refreshGhostRefs();
      break;
    case "ghostRoom":
    case "ghostBroker":
      if (s.ghostLink) ghostConnect();
      refreshGhostRefs();
      break;
    case "streamMinimal":
    case "bubbleStyle":
    case "bubbleOpacity":
    case "bubbleSize":
    case "bubbleLabel":
      syncBubble();
      break;
    case "theme":
    case "accent":
    case "opacity":
    case "width":
    case "panelH":
    case "radius":
    case "fontSize":
    case "animations":
    case "blur":
    case "shadow":
    case "scanlines":
    case "rainbow":
    case "railLabels":
    case "compact":
    case "density":
      syncShellModes();
      syncBubble();
      break;
    case "dim":
    case "warm":
    case "contrast":
    case "reduceTransparency":
      applyDim();
      installPageCss();
      break;
    case "zeroScores":
      patchZero(state.game);
      refreshGameInfo();
      break;
    case "gameSpeed":
    case "infiniteTries":
    case "soundOn":
      applyGameSettings(state.game);
      break;
    case "lootDisplay":
      paintLootHud();
      break;
    case "lootPersist":
    case "patchResponses":
      if (s.lootPersist || s.patchResponses) {
        installLootPatch();
        installUnlockPatch();
        installStorageGuard();
        if (s.lootPersist) lootApply(coinTarget(), true);
      }
      break;
    case "unlockCosmetics":
      if (s.unlockCosmetics) {
        installUnlockPatch();
        installStorageGuard();
        unlockEverything(false);
      }
      break;
    case "largeAnswer":
    case "answerMono":
    case "answerGlow":
      paintMainAnswer();
      if (state.lessonRefs) paintHero(state.lp, state.slide);
      break;
    case "showStats":
      paintLessonLive();
      break;
    case "pageFx":
    case "cursorTrail":
    case "progressGlow":
    case "accentPage":
      syncShellModes();
      installPageFx();
      break;
    case "autoSolve":
    case "pilotSpeed":
    case "quickBar":
    case "tabHotkeys":
      paintQuickBar();
      break;
    case "completionDelay":
      state.settings.completionDelay = clampCompletionDelay(state.settings.completionDelay);
      break;
    default:
      break;
  }
  saveSettings();
}

/* ---------- lesson tab ---------- */

function renderLesson() {
  var scroll = els.scroll;
  clear(scroll);
  state.lessonRefs = {};

  var hero = h("div", "hero");
  state.lessonRefs.hero = hero;
  scroll.appendChild(hero);

  var actions = h("div", "action-grid");
  var solveBtn = h("button", "btn primary span2");
  solveBtn.innerHTML = icon("bolt") + "<span>Solve slide</span>";
  on(solveBtn, "click", solveNow);
  actions.appendChild(solveBtn);

  var copyBtn = h("button", "btn");
  copyBtn.innerHTML = icon("copy") + "<span>Copy</span>";
  on(copyBtn, "click", function () {
    if (state.info && state.info.answer) copyText(state.info.answer);
    else toast("no answer yet");
  });
  actions.appendChild(copyBtn);

  var typeBtn = h("button", "btn");
  typeBtn.innerHTML = icon("speak") + "<span>Type</span>";
  on(typeBtn, "click", typeAnswerNow);
  actions.appendChild(typeBtn);

  var checkBtn = h("button", "btn");
  checkBtn.innerHTML = icon("check") + "<span>Check</span>";
  on(checkBtn, "click", forceCheckNow);
  actions.appendChild(checkBtn);

  var nextBtn = h("button", "btn");
  nextBtn.innerHTML = icon("bolt") + "<span>Next</span>";
  on(nextBtn, "click", skipSlideNow);
  actions.appendChild(nextBtn);

  var winBtn = h("button", "btn");
  winBtn.innerHTML = icon("win") + "<span>Win 3★</span>";
  winBtn.title = "Fill the bar green and finish: 3 stars + crown, no slide loop.";
  on(winBtn, "click", winLessonNow);
  actions.appendChild(winBtn);
  scroll.appendChild(actions);

  var pilotStrip = h("div", "pilot-strip idle");
  pilotStrip.innerHTML = '<span class="pilot-dot"></span><span class="ps-label">pilot <b data-role="pilot-state">hold</b></span>' +
    '<button class="mini-btn" data-role="slow-btn">slow</button>';
  scroll.appendChild(pilotStrip);
  state.lessonRefs.pilotStrip = pilotStrip;
  state.lessonRefs.pilotLabel = pilotStrip.querySelector('[data-role="pilot-state"]');
  state.lessonRefs.slowBtn = pilotStrip.querySelector('[data-role="slow-btn"]');
  on(state.lessonRefs.slowBtn, "click", startSlow);

  var meta = h("div", "meta-line");
  meta.setAttribute("data-role", "lesson-meta");
  scroll.appendChild(meta);
  state.lessonRefs.meta = meta;

  var steps = h("div", "steps");
  state.lessonRefs.stepPlan = steps;
  scroll.appendChild(steps);

  var progressWrap = h("div", "progress-wrap");
  progressWrap.innerHTML = '<div class="progress-top"><span data-role="progress-text">no progress bar</span><b data-role="progress-percent">0%</b></div><div class="progress-track"><div class="progress-fill" data-role="progress-fill"></div></div>';
  scroll.appendChild(progressWrap);
  state.lessonRefs.progressText = progressWrap.querySelector('[data-role="progress-text"]');
  state.lessonRefs.progressPercent = progressWrap.querySelector('[data-role="progress-percent"]');
  state.lessonRefs.progressFill = progressWrap.querySelector('[data-role="progress-fill"]');

  var statLine = h("div", "stat-line");
  statLine.setAttribute("data-role", "stat-line");
  scroll.appendChild(statLine);
  state.lessonRefs.statLine = statLine;

  sec(scroll, "Autopilot");
  addToggle(scroll, "autoPilot", "Auto mode", "Drives every slide: taps, types, checks, advances.");
  addToggle(scroll, "autoSolve", "Full auto-solve", "Same chain, but always presses solution when the DOM stalls.");
  addToggle(scroll, "autoAdvance", "Auto advance", "After the answer is in, hit check and continue.");
  addToggle(scroll, "autoTap", "Auto tap only", "Click highlighted answers without advancing.");
  addSelect(scroll, "pilotSpeed", "Pilot speed", "Delay between actions. Fast skips the jitter.", [
    { value: 700, label: "chill" },
    { value: 320, label: "normal" },
    { value: 140, label: "fast" },
    { value: 60, label: "instant" }
  ]);
  addToggle(scroll, "pilotHuman", "Human jitter", "Random delay per action so the pacing is not metronomic.");
  addField(scroll, "completionDelay", "Completion delay (s)", "1–30 s hold before a lesson finishes or moves on, live and normal modes.", { type: "number", number: true, min: 1, max: 30 });
  addToggle(scroll, "completionCountdown", "Delay countdown toast", "Show the remaining hold when the final slide is done.");
  addToggle(scroll, "pilotMarathon", "Marathon", "When a lesson ends, hunt the next level button.");
  addToggle(scroll, "autoNextLesson", "Next lesson", "Press the next-level/continue button on the finish screen.");

  sec(scroll, "Highlight");
  addToggle(scroll, "highlightCorrect", "Highlight answers", "Rings every correct option, including multiple-choice and typed screens.");
  addToggle(scroll, "hlNumbers", "Number badges", "Shows the tap order on each ring.");
  addToggle(scroll, "hlPulse", "Pulse rings", "Animated halo on each ring.");
  addToggle(scroll, "hlKeyboard", "Keyboard keys", "Marks on-screen key chips in the typed order.");
  addToggle(scroll, "hideWrong", "Fade distractors", "Dims everything that is not in the answer sequence.");
  addToggle(scroll, "answerBeacon", "Answer beacons", "Floating labels above the first three targets.");
  addToggle(scroll, "solutionButton", "Solution fallback", "Press the app's own solution button if the DOM stalls.");

  sec(scroll, "Answer view");
  addToggle(scroll, "showInstr", "Instruction", "Show the task text above the answer.");
  addToggle(scroll, "showNote", "Trainer note", "Show extraction hints under the answer.");
  addToggle(scroll, "largeAnswer", "Large answer", "Bigger answer text.");
  addToggle(scroll, "answerGlow", "Answer glow", "Soft accent glow on the answer.");
  addToggle(scroll, "answerMono", "Monospace", "Fixed-width answer text.");
  addToggle(scroll, "privacyBlur", "Privacy blur", "Blur the answer until tapped.");

  sec(scroll, "Actions");
  addButton(scroll, "Inspect slide", "Dump trainer params, atoms and DOM sample.", inspectSlide, "", "tools");
  addButton(scroll, "Re-extract", "Re-run the analyzer on the current slide.", function () {
    var lp = currentPlayer();
    var slide = lp && scriptValue(lp, "currentSlide");
    if (!slide) { toast("no slide"); return; }
    state.info = analyzeSlide(slide);
    state.plan = state.info;
    paintHero(lp, slide);
    paintMainAnswer();
    paintSlideMeta(lp, slide);
    refreshHighlight();
    toast("re-extracted");
  }, "", "bolt");
  addButton(scroll, "Reset stats", "Clear slides, taps and wins.", function () {
    state.stats = { slides: 0, autoTaps: 0, wins: 0, slowWins: 0, gameScores: 0, sessions: 1, pilotRuns: 0 };
    saveStats();
    paintStats(state.lp);
    toast("stats reset");
  }, "", "zero");

  paintHero(state.lp, state.slide);
  syncControls();
}

function paintLessonLive() {
  var refs = state.lessonRefs;
  if (!refs) return;
  paintProgress(state.lp);
  paintStats(state.lp);
  var plan = state.info;
  if (refs.meta) {
    var meta = state.lp && state.slide ? lessonMeta(state.lp, state.slide) : null;
    refs.meta.textContent = plan
      ? (plan.trainer || "slide") + (meta && meta.total ? " · " + meta.index + "/" + meta.total : "")
      : "no lesson open";
  }
  if (refs.pilotStrip) {
    var active = pilotArmed();
    refs.pilotStrip.classList.toggle("idle", !active);
    var label = refs.pilotLabel || refs.pilotStrip.querySelector('[data-role="pilot-state"]');
    if (label) {
      var p = state.pilot;
      var text = "hold";
      if (active) {
        if (p.busy) text = "acting";
        else if (p.phase === "step") text = "step " + Math.min(p.index + 1, (p.plan && p.plan.steps.length) || 1) + "/" + ((p.plan && p.plan.steps.length) || 1);
        else if (p.phase === "advance") text = "advance";
        else if (p.phase === "finishing") text = "finishing";
        else if (p.phase === "done") text = "done";
        else text = "watching";
      }
      label.textContent = text;
    }
    if (refs.slowBtn) refs.slowBtn.textContent = state.slow.running ? "stop" : "slow";
  }
  if (refs.stepPlan && plan) {
    var lines = [];
    var list = plan.steps || [];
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
  if (refs.slowBtn && state.slow.running) refs.slowBtn.textContent = "stop";
}

/* ---------- games tab ---------- */

function renderGames() {
  var scroll = els.scroll;
  clear(scroll);
  state.gameRefs = {};
  var g = state.game;

  var card = h("div", "hero");
  card.innerHTML = '<div class="hero-top"><span class="pill"><span class="pulse-dot"></span><span data-role="g-type">' +
    esc(g ? g.type : "no game") + '</span></span><span class="hero-page" data-role="g-tries">' +
    esc(g ? String(g.tries) : "-") + ' tries</span></div><div class="hero-title" data-role="g-title">' +
    esc(g ? g.title : "Open a game") + '</div><div class="hero-sub">live score hooks · pixiApp.highscore + window.log</div>' +
    '<div class="hero-answer"><span class="hero-answer-label">LAST SCORE</span><div class="hero-answer-text" data-role="g-best" style="font-size:22px;padding-right:0">' +
    esc(g && g.lastValue != null ? String(g.lastValue) : "—") + "</div></div>";
  scroll.appendChild(card);
  state.gameRefs.detected = card.querySelector('[data-role="g-title"]');
  state.gameRefs.type = card.querySelector('[data-role="g-type"]');
  state.gameRefs.best = card.querySelector('[data-role="g-best"]');
  state.gameRefs.tries = card.querySelector('[data-role="g-tries"]');

  var actions = h("div", "action-grid");
  var inject = h("button", "btn primary");
  inject.innerHTML = icon("bolt") + "<span>Inject score</span>";
  on(inject, "click", injectScore);
  actions.appendChild(inject);
  var zero = h("button", "btn");
  zero.innerHTML = icon("zero") + "<span>Zero view</span>";
  on(zero, "click", function () {
    state.settings.zeroScores = !state.settings.zeroScores;
    onSettingChange("zeroScores");
    syncControls();
    toast(state.settings.zeroScores ? "scores show 0" : "scores live");
  });
  actions.appendChild(zero);
  var refresh = h("button", "btn");
  refresh.innerHTML = icon("check") + "<span>Refresh</span>";
  on(refresh, "click", function () {
    detectGame();
    refreshGameInfo();
    renderGames();
    toast("game state refreshed");
  });
  actions.appendChild(refresh);
  scroll.appendChild(actions);

  sec(scroll, "Score");
  addField(scroll, "scoreMultiplier", "Multiplier", "Multiplies submitted score. Time games divide.", { type: "number", number: true });
  addField(scroll, "scoreFloor", "Floor", "Never submit below this value. Zero means off.", { type: "number", number: true });
  addField(scroll, "exactScore", "Exact score", "Overrides multiplier and floor when enabled.", { type: "number", number: true });
  addToggle(scroll, "useExactScore", "Force exact", "Every submitted score becomes the exact value.");
  addToggle(scroll, "zeroScores", "Display 0", "Top bar and highscore lists show zero. Does not change the real value.");
  addToggle(scroll, "infiniteTries", "Infinite tries", "Sets numberOfTries to 99 on pixiApp.");

  sec(scroll, "Game settings");
  addSelect(scroll, "gameSpeed", "Time scale", "pixiApp gameTimeScale + ticker speed.", [
    { value: 0.5, label: "0.5×" },
    { value: 1, label: "1×" },
    { value: 1.5, label: "1.5×" },
    { value: 2, label: "2×" }
  ]);
  addToggle(scroll, "soundOn", "Game sounds", "setSoundsEnabled on pixiApp.");
  addToggle(scroll, "autoRetry", "Auto retry", "Press try-again controls when the round ends, after the completion delay.");
  addToggle(scroll, "autoInjectScore", "Auto inject score", "Wait the completion delay, then submit the score over the real one when the round ends.");
  addToggle(scroll, "gameHud", "Floating HUD", "Small game/score chip on screen.");

  sec(scroll, "Recent scores");
  var logList = h("div", "log-list");
  scroll.appendChild(logList);
  state.gameRefs.logList = logList;
  renderGameLog(logList);

  addButton(scroll, "Clear game log", "Drop every stored score entry.", function () {
    state.gameLog = [];
    storeSet(GAMELOG_KEY, "[]");
    renderGameLog(logList);
    refreshGameInfo();
    toast("game log cleared");
  }, "", "zero");

  refreshGameInfo();
  syncControls();
  if (els.hud) {
    state.gameRefs.hud = els.hud;
    els.hud.style.display = state.settings.gameHud && state.game ? "" : "none";
    if (state.game) els.hud.textContent = state.game.title + " · " + (state.game.lastValue != null ? state.game.lastValue : "—");
  }
}

/* ---------- tools tab ---------- */

function renderTools() {
  var scroll = els.scroll;
  clear(scroll);

  sec(scroll, "Auto");
  addToggle(scroll, "starSafe", "3-star mode", "Never skip, never press solution, retry wrong slides. Keeps the lesson a win.");
  addToggle(scroll, "autoPilot", "Auto mode", "Runs the whole slide: answer, check, verify green, continue, next.");
  addToggle(scroll, "autoSolve", "Full auto-solve", "Answers every slide and advances only on a correct check.");
  addToggle(scroll, "autoAdvance", "Auto advance", "Check and continue only.");
  addToggle(scroll, "autoTap", "Auto tap", "Tap answers only, never advance.");
  addSelect(scroll, "pilotSpeed", "Pilot speed", "Base delay between actions.", [
    { value: 700, label: "chill" },
    { value: 320, label: "normal" },
    { value: 140, label: "fast" },
    { value: 60, label: "instant" }
  ]);
  addToggle(scroll, "pilotHuman", "Human jitter", "Randomize each delay.");
  addToggle(scroll, "pilotFallback", "Solution fallback", "Press the app's solution when the DOM is unreadable. Counts as wrong in 3-star mode.");
  addToggle(scroll, "solverWatchdog", "Stall watchdog", "When nothing goes green for a while, press solution instead of waiting.");
  addField(scroll, "pilotMaxTries", "Max tries", "Retries per step before moving on.", { type: "number", number: true });
  addField(scroll, "completionDelay", "Completion delay (s)", "1–30 s hold before a lesson finishes or moves on, live and normal modes.", { type: "number", number: true, min: 1, max: 30 });
  addToggle(scroll, "completionCountdown", "Delay countdown toast", "Show the remaining hold when the final slide is done.");
  addToggle(scroll, "pilotForceSkip", "Force skip", "Call playNextSlide when a slide won't advance. Breaks stars.");
  addToggle(scroll, "pilotMarathon", "Marathon", "Hunt the next level on the finish screen.");

  sec(scroll, "Actions");
  var grid = h("div", "action-grid");
  function gbtn(label, icName, fn, cls) {
    var b = h("button", "btn" + (cls ? " " + cls : ""));
    b.innerHTML = icon(icName) + "<span>" + label + "</span>";
    on(b, "click", fn);
    grid.appendChild(b);
  }
  gbtn("Solve", "bolt", solveNow, "primary span2");
  gbtn("Type", "speak", typeAnswerNow);
  gbtn("Check", "check", forceCheckNow);
  gbtn("Next", "bolt", skipSlideNow);
  gbtn("Slow", "slow", startSlow);
  gbtn("Copy", "copy", function () {
    if (state.info && state.info.answer) copyText(state.info.answer);
    else toast("no answer yet");
  });
  gbtn("Speak", "speak", function () {
    if (state.info && state.info.answer) speak(state.info.answer);
    else toast("no answer yet");
  });
  gbtn("Inspect", "tools", inspectSlide);
  gbtn("Re-extract", "bolt", function () {
    var lp = currentPlayer();
    var slide = lp && scriptValue(lp, "currentSlide");
    if (!slide) { toast("no slide"); return; }
    state.info = analyzeSlide(slide);
    state.plan = state.info;
    paintHero(lp, slide);
    paintMainAnswer();
    refreshHighlight();
    toast("re-extracted");
  });
  scroll.appendChild(grid);

  sec(scroll, "Highlight");
  addToggle(scroll, "highlightCorrect", "Highlight answers", "Ring the correct targets.");
  addToggle(scroll, "hlNumbers", "Number badges", "Tap order on rings.");
  addToggle(scroll, "hlPulse", "Pulse rings", "Animated halo.");
  addToggle(scroll, "hlKeyboard", "Keyboard keys", "Mark on-screen key chips in typed order.");
  addToggle(scroll, "hideWrong", "Fade distractors", "Dim everything not in the answer.");
  addToggle(scroll, "answerBeacon", "Answer beacons", "Floating labels above targets.");
  addToggle(scroll, "autoScroll", "Auto scroll", "Scroll targets into view before tapping.");

  sec(scroll, "Slow complete");
  addToggle(scroll, "slowRealistic", "Realistic pace", "Space actions out like a human instead of sprinting.");
  addField(scroll, "slowSeconds", "Seconds per task", "Pace for the 3-star run; skip run uses it as slide dwell.", { type: "number", number: true });
  var slowRow = addButton(scroll, "Start slow complete", "3-star mode solves slowly and keeps every star. Skipping is opt-in.", function () {
    startSlow();
    paintLessonLive();
  }, "", "slow");
  var slowState = h("span", "rvalue", state.slow.running ? "running" : "idle");
  slowRow.appendChild(slowState);

  sec(scroll, "DOM / data");
  var out = h("div", "steps");
  out.style.maxHeight = "220px";
  out.textContent = "inspect slide writes the live structure here.";
  scroll.appendChild(out);
  state.toolRefs = state.toolRefs || {};
  state.toolRefs.out = out;

  addButton(scroll, "Dump slide", "Write trainerParams, atoms and the DOM sample.", function () {
    inspectSlide();
  }, "", "tools");
  addButton(scroll, "Copy DOM sample", "Copy the first 40 option labels on the screen.", function () {
    var opts = optionElements(state.slide);
    var lines = opts.map(function (o, i) {
      return (i + 1) + ". [" + (o.hasImg ? "img " : "") + "text] " + o.text;
    });
    copyText(lines.join("\n") || "no options");
  }, "", "copy");
  addButton(scroll, "Where is the player?", "Log current page/levelPlayer handles to the console.", function () {
    var page = currentPage();
    var lp = currentPlayer();
    dlog("handles", {
      page: !!page, levelPlayer: !!lp,
      keys: page ? Object.keys(page).slice(0, 40) : [],
      lpKeys: lp ? Object.keys(lp).slice(0, 40) : []
    });
    toast(lp ? "levelPlayer found" : "no levelPlayer");
  }, "", "link");

  sec(scroll, "Pilot status");
  var status = h("div", "steps");
  status.textContent =
    "auto: " + (pilotArmed() ? "armed" : "off") +
    "\nslide: " + (state.slide ? "attached" : "none") +
    "\nstep: " + (state.pilot.phase || "idle") +
    "\nmode: " + (state.info ? state.info.trainer : "none") +
    "\nnative: " + (state.nativeConnected ? "connected" : "browser");
  scroll.appendChild(status);

  syncControls();
}

function inspectSlide() {
  var slide = state.slide;
  if (!slide) { toast("open a lesson first"); return; }
  var plan = analyzeSlide(slide);
  var sample = optionElements(slide).slice(0, 40).map(function (o) {
    return { text: o.text, img: o.hasImg, key: o.key };
  });
  var payload = {
    trainer: plan.trainer,
    instruction: plan.instruction,
    answer: plan.answer,
    note: plan.note,
    steps: plan.steps,
    atom: safeJson(scriptValue(slide, "atom")),
    atoms: safeJson(scriptValue(slide, "atoms")),
    trainerParams: safeJson(scriptValue(slide, "trainerParams")),
    levelParams: safeJson(scriptValue(slide, "levelParams")),
    options: sample
  };
  var text = JSON.stringify(payload, null, 2);
  if (state.tab === "tools" && state.toolRefs && state.toolRefs.out) {
    state.toolRefs.out.textContent = text.slice(0, 14000);
  }
  copyText(text);
  dlog("inspect", text.slice(0, 3000));
  toast("slide copied");
}

/* ---------- style tab ---------- */

function renderStyle() {
  var scroll = els.scroll;
  clear(scroll);

  sec(scroll, "Theme");
  var grid = h("div", "theme-grid");
  Object.keys(THEMES).forEach(function (name) {
    var t = THEMES[name];
    var card = h("button", "theme-card");
    card.setAttribute("data-theme", name);
    card.style.setProperty("--tc-bg", t.bg);
    card.style.setProperty("--tc-acc", name === "chalk" ? "#7a5cff" : (argsAccent(name)));
    card.style.setProperty("--tc-fg", t.fg);
    card.innerHTML = '<span class="swatch"></span><span class="bar"></span><span class="tc-name">' + name + "</span>";
    on(card, "click", function () {
      state.settings.theme = name;
      onSettingChange("theme");
      saveSettings();
      syncControls();
    });
    grid.appendChild(card);
  });
  scroll.appendChild(grid);

  var accents = h("div", "accent-row");
  ACCENTS.forEach(function (color) {
    var sw = h("button", "accent-sw");
    sw.setAttribute("data-accent", color);
    sw.style.background = color;
    sw.title = color;
    on(sw, "click", function () {
      state.settings.accent = color;
      onSettingChange("accent");
      saveSettings();
      syncControls();
    });
    accents.appendChild(sw);
  });
  scroll.appendChild(accents);

  var chips = h("div", "chip-row");
  ACCENTS.forEach(function (color) {
    var chip = h("button", "chip");
        chip.innerHTML = "<b>&#9679;</b>" + color;
    chip.style.color = color;
    on(chip, "click", function () { copyText(color); });
    chips.appendChild(chip);
  });
  scroll.appendChild(chips);

  sec(scroll, "Panel");
  addField(scroll, "opacity", "Opacity %", "65–100. Lower drops the shell toward glass; 100 is solid.", { type: "number", number: true });
  addField(scroll, "width", "Width px", "Panel width. On phones it becomes an explicit size.", { type: "number", number: true });
  addField(scroll, "panelH", "Height px", "Panel height. Clamps to the screen on phones.", { type: "number", number: true });
  addField(scroll, "radius", "Corner radius", "How round the shell is.", { type: "number", number: true });
  addField(scroll, "fontSize", "Font size px", "Base scale for every label.", { type: "number", number: true });
  var presets = row(scroll, "Size presets", "Tap a chip, drag the grip in the footer, or double-tap it to reset.");
  var presetRow = h("div", "chip-row");
  [
    ["small", 440, 560, 13],
    ["medium", 560, 720, 14],
    ["large", 680, 820, 15],
    ["max", Math.max(560, window.innerWidth - 24), Math.max(640, window.innerHeight - 24), 15]
  ].forEach(function (preset) {
    var chip = h("button", "chip", preset[0]);
    on(chip, "click", function () { applyPanelSize(preset[1], preset[2], preset[3]); });
    presetRow.appendChild(chip);
  });
  presets.appendChild(presetRow);
  addButton(scroll, "Reset size", "Back to 560 × 720 at 14px.", resetPanelSize, "", "resize");
  addButton(scroll, "Reset position", "Dock the panel bottom-right again.", resetPanelPosition, "", "resize");
  var docks = row(scroll, "Dock corners", "Snap the shell to a corner without dragging.");
  var dockRow = h("div", "chip-row");
  [["br", "bottom right"], ["bl", "bottom left"], ["tr", "top right"], ["tl", "top left"]].forEach(function (d) {
    var chip = h("button", "chip", d[1]);
    on(chip, "click", function () { dockPanel(d[0]); });
    dockRow.appendChild(chip);
  });
  docks.appendChild(dockRow);
  addSeg(scroll, "density", "Density", "Comfy gives each row breathing room.", [
    { value: "comfy", label: "comfy" },
    { value: "compact", label: "compact" }
  ]);
  addToggle(scroll, "quickBar", "Quick bar", "Solve / auto / speed / ghost strip under the search.");
  addToggle(scroll, "tabHotkeys", "Hotkeys", "alt+shift+s solve · +g ghost · +m minimize · +p panel.");
  addToggle(scroll, "compact", "Compact panel", "Tighter shell height, more rows per screen; cards get denser.");
  addToggle(scroll, "railLabels", "Rail labels", "Show icon labels in the sidebar.");
  addToggle(scroll, "animations", "Animations", "Slide, pulse and ring motion.");
  addToggle(scroll, "blur", "Backdrop blur", "Glass effect behind the shell.");
  addToggle(scroll, "shadow", "Deep shadow", "Drop shadow around the panel.");
  addToggle(scroll, "scanlines", "Scanlines", "Subtle CRT overlay.");
  addToggle(scroll, "rainbow", "Rainbow edge", "Accent border cycles hue.");
  addToggle(scroll, "lockPosition", "Lock position", "Stop the header and brand from dragging the panel.");
  addToggle(scroll, "showClock", "Clock", "HH:MM in the footer.");
  addToggle(scroll, "showFooter", "Footer", "Footer chip strip.");
  addToggle(scroll, "showVersion", "Version", "Version rail text.");

  sec(scroll, "Bubble");
  addSeg(scroll, "bubbleStyle", "Bubble look", "Dot is a tiny gem. Label can carry text.", [
    { value: "dot", label: "gem" },
    { value: "label", label: "label" }
  ]);
  addField(scroll, "bubbleLabel", "Bubble label", "Text shown in label mode. Defaults to §.", { wide: true });
  addField(scroll, "bubbleOpacity", "Bubble opacity %", "20–100. Low reads as a dead pixel.", { type: "number", number: true });
  addField(scroll, "bubbleSize", "Bubble size px", "24–80.", { type: "number", number: true });
  addToggle(scroll, "streamMinimal", "Whisper bubble", "Drop to 10% opacity while a capture is likely.");

  sec(scroll, "Page visuals");
  addField(scroll, "dim", "Dim amount %", "Overlay darkness on the lesson page.", { type: "number", number: true });
  addToggle(scroll, "progressGlow", "Progress glow", "Adds a glow class to the app's progress bar.");
  addToggle(scroll, "accentPage", "Accent selection", "Page ::selection uses the accent colour.");
  addToggle(scroll, "winShards", "Shard confetti", "Wins burst into shards instead of squares.");
  addToggle(scroll, "confetti", "Confetti", "Celebrate completed slides and scores.");
  addToggle(scroll, "sounds", "Sounds", "Soft beeps on actions and wins.");
  addToggle(scroll, "haptics", "Haptics", "Native bridge taps, when the wrapper is present.");
  addToggle(scroll, "warm", "Warm tint", "Amber overlay on the lesson.");
  addToggle(scroll, "contrast", "Contrast boost", "Slightly punchier page render.");

  syncControls();
  syncShellModes();
}

function argsAccent(name) {
  var map = {
    void: "#b18cff", carbon: "#ffb26b", abyss: "#66d9ff",
    sakura: "#ff8fab", terminal: "#9ef0b7", aurora: "#7ef0d0",
    ember: "#ff9f6b", chalk: "#7a5cff"
  };
  return map[name] || "#b18cff";
}

/* ---------- loot tab ---------- */

function renderLoot() {
  var scroll = els.scroll;
  clear(scroll);
  state.nativeRefs = state.nativeRefs || {};

  var card = h("div", "hero");
  card.innerHTML = '<div class="hero-top"><span class="pill"><span class="pulse-dot"></span>loot lab</span>' +
    '<span class="hero-page" data-role="loot-count">' + (state.loot.targets.length || 0) + " targets</span></div>" +
    '<div class="hero-title">Coins, boosts, cosmetics</div>' +
    '<div class="hero-sub">Scans localStorage and live app objects for numeric coin-like fields, then rewrites them. Cosmetic unlock flips owned/unlocked flags.</div>' +
    '<div class="hero-answer"><span class="hero-answer-label">FOUND</span><div class="hero-answer-text" data-role="loot-summary" style="font-size:12px">hit scan to map the economy</div></div>';
  scroll.appendChild(card);
  state.nativeRefs.lootCount = card.querySelector('[data-role="loot-count"]');
  state.nativeRefs.lootSummary = card.querySelector('[data-role="loot-summary"]');

  var grid = h("div", "action-grid");
  var scan = h("button", "btn primary span2");
  scan.innerHTML = icon("bolt") + "<span>Scan economy</span>";
  on(scan, "click", function () { lootScan(true); renderLootList(); paintLootSummary(); });
  grid.appendChild(scan);
  var apply = h("button", "btn");
  apply.innerHTML = icon("check") + "<span>Set coins</span>";
  on(apply, "click", lootSetValue);
  grid.appendChild(apply);
  var unlock = h("button", "btn");
  unlock.innerHTML = icon("loot") + "<span>Unlock cosmetics</span>";
  on(unlock, "click", unlockCosmetics);
  grid.appendChild(unlock);
  var reload = h("button", "btn");
  reload.innerHTML = icon("bolt") + "<span>Reload app</span>";
  on(reload, "click", appReload);
  grid.appendChild(reload);
  scroll.appendChild(grid);

  addField(scroll, "coinValue", "Coin value", "Written into every scanned numeric field, re-applied every few seconds.", { type: "number", number: true });
  addToggle(scroll, "lootPersist", "Persist coins", "Re-applies the coin value while the app runs and saves it back to storage.");
  addToggle(scroll, "patchResponses", "Patch wallet traffic", "Rewrite wallet/shop responses in flight: coins never drop, prices zero.");
  addToggle(scroll, "lootDisplay", "Loot badge", "Little gem badge on the bubble while the cheat is active.");

  sec(scroll, "Targets");
  var list = h("div", "loot-list");
  list.style.maxHeight = "180px";
  list.style.overflow = "auto";
  scroll.appendChild(list);
  state.nativeRefs.lootList = list;
  renderLootList();

  sec(scroll, "How it works");
  var note = h("div", "steps");
  note.textContent =
    "1. scan walks localStorage, sessionStorage, then live app objects.\n" +
    "2. coin-like keys: coin, gem, credit, gold, token, boost, streak.\n" +
    "3. set coins writes numbers in place, saves JSON back, and guards every storage write the app makes.\n" +
    "4. persist keeps re-applying every few seconds on every page while the app runs.\n" +
    "5. traffic patch rewrites JSON-string fetch/XHR responses from apis.anton.app: coins never drop.\n" +
    "6. unlock walks every storage key: owned/unlocked flags on, locked off, prices zero, owned lists filled.\n" +
    "7. reload app makes the app read the patched storage back into memory.\n" +
    "7. nothing is sent anywhere; all of it is local page state.";
  scroll.appendChild(note);

  paintLootSummary();
  syncControls();
}

function paintLootSummary() {
  if (!state.nativeRefs) return;
  if (state.nativeRefs.lootCount) {
    state.nativeRefs.lootCount.textContent = state.loot.targets.length + " targets";
  }
  if (state.nativeRefs.lootSummary) {
    if (!state.loot.targets.length) {
      state.nativeRefs.lootSummary.textContent = "hit scan to map the economy";
    } else {
      var sample = state.loot.targets.slice(0, 4).map(function (t) {
        return t.key + "=" + t.value;
      }).join("  ");
      state.nativeRefs.lootSummary.textContent = sample;
    }
  }
}

/* ---------- more tab ---------- */

function renderMore() {
  var scroll = els.scroll;
  clear(scroll);

  sec(scroll, "Stream proof");
  addToggle(scroll, "streamProof", "Stream proof", "Hide the panel, marks and bubble while the screen is captured.");
  addToggle(scroll, "stealthOnCapture", "Stealth capture", "Also blank the panel on capture heuristics.");
  addToggle(scroll, "hideOnBackground", "Hide in background", "Invisible whenever the app loses focus.");
  addToggle(scroll, "panicGesture", "Panic gesture", "Triple tap anywhere restores a hidden panel.");
  addToggle(scroll, "hideNativeBar", "Hide native bar", "Ask the wrapper toolbar to stay off.");
  addToggle(scroll, "wakeLock", "Wake lock", "Keep the screen awake while the panel is open.");
  addToggle(scroll, "screenshotAlert", "Screenshot alert", "Toast and haptic when iOS reports a screenshot.");
  addToggle(scroll, "whisperOnCapture", "Silent answer", "Whisper the answer softly through speech while captured.");
  var proofRow = addButton(scroll, "Simulate capture", "Test the stream-proof switch right now.", function () {
    state.captured = !state.captured;
    applyVisibility();
    toast(state.captured ? "capture ON — panel hidden" : "capture OFF — panel back");
    paintNativeState();
  }, "", "hide");
  var proofState = h("span", "rvalue", "off");
  proofRow.appendChild(proofState);
  state.moreRefs = state.moreRefs || {};
  state.moreRefs.proofState = proofState;

  sec(scroll, "Ghost link");
  addToggle(scroll, "ghostLink", "Ghost link", "Publish every slide to a phone over MQTT.");
  addField(scroll, "ghostRoom", "Room", "Lowercase room key. Share it with the remote.", { room: true });
  addField(scroll, "ghostBroker", "Broker", "Any MQTT-over-WebSocket endpoint.", { wide: true });
  var ghostGrid = h("div", "action-grid");
  var copyLink = h("button", "btn primary span2");
  copyLink.innerHTML = icon("link") + "<span>Copy remote link</span>";
  on(copyLink, "click", ghostCopyLink);
  ghostGrid.appendChild(copyLink);
  var openRemote = h("button", "btn");
  openRemote.innerHTML = icon("link") + "<span>Open</span>";
  on(openRemote, "click", function () {
    var room = ghostRoomName();
    if (!room) { toast("set a room first"); return; }
    var base = state.settings.remoteUrl || "https://ropro15.github.io/anton-cheat/remote.html";
    openExternal(base + "?room=" + encodeURIComponent(room) + "&broker=" + encodeURIComponent(state.settings.ghostBroker || ""));
  });
  ghostGrid.appendChild(openRemote);
  var reconnect = h("button", "btn");
  reconnect.innerHTML = icon("bolt") + "<span>Reconnect</span>";
  on(reconnect, "click", function () { ghostConnect(); refreshGhostRefs(); });
  ghostGrid.appendChild(reconnect);
  scroll.appendChild(ghostGrid);
  var ghostStatus = h("div", "foot-chip");
  ghostStatus.innerHTML = 'status <b data-role="ghost-status">' + esc(state.ghost.status) + "</b>";
  scroll.appendChild(ghostStatus);
  state.ghostRefs = state.ghostRefs || {};
  state.ghostRefs.status = ghostStatus.querySelector('[data-role="ghost-status"]');

  sec(scroll, "Native bridge");
  var nativeList = h("div", "steps");
  nativeList.textContent = "detecting…";
  scroll.appendChild(nativeList);
  state.moreRefs.nativeList = nativeList;
  addButton(scroll, "Ping native", "Send a test chrome message to the wrapper.", function () {
    var ok = nativeChrome();
    toast(ok ? "native answered" : "browser mode");
    paintNativeState();
  }, "", "link");
  addButton(scroll, "Refresh native state", "Re-read capture, connection and bar flags.", function () {
    paintNativeState();
    toast("native state refreshed");
  }, "", "check");

  sec(scroll, "Diagnostics");
  addToggle(scroll, "debug", "Console debug", "Mirror [amethyst] logs into the page console.");
  var diag = h("div", "steps");
  diag.style.maxHeight = "160px";
  diag.textContent = "diagnostics run locally.";
  scroll.appendChild(diag);
  state.moreRefs.diag = diag;
  addButton(scroll, "Run diagnostics", "Collect handles, DOM counts, capture and settings.", function () {
    var page = currentPage();
    var lp = currentPlayer();
    var info = {
      version: VERSION,
      native: state.nativeConnected,
      nativeCapture: state.nativeCapture,
      captured: state.captured,
      panelOpen: state.panelOpen,
      hidden: state.hidden,
      page: !!page,
      levelPlayer: !!lp,
      slide: !!state.slide,
      trainer: state.info ? state.info.trainer : null,
      options: state.slide ? optionElements(state.slide).length : 0,
      marks: state.marks.length,
      ghost: state.ghost.status,
      room: state.ghost.room,
      settings: Object.keys(state.settings).length
    };
    var text = JSON.stringify(info, null, 2);
    diag.textContent = text;
    dlog("diagnostics", info);
    toast("diagnostics ready");
  }, "", "tools");

  sec(scroll, "Session data");
  addButton(scroll, "Copy config", "Every setting as JSON.", function () {
    copyText(JSON.stringify(state.settings, null, 2));
  }, "", "copy");
  addButton(scroll, "Copy history", "Last 40 extracted answers.", function () {
    copyText(JSON.stringify(state.history, null, 2));
  }, "", "copy");
  addButton(scroll, "Clear local data", "Settings, stats, history, logs, position.", function () {
    [CFG_KEY, STATS_KEY, HIST_KEY, GAMELOG_KEY, POS_KEY, OPEN_KEY, SEEN_KEY, TAB_KEY, GHOST_ROOM_KEY,
      POS_KEY + "-bubble"].forEach(storeRemove);
    toast("local data cleared — reload to defaults");
  }, "danger", "zero");

  sec(scroll, "Gestures & keys");
  var keys = h("div", "steps");
  keys.textContent =
    "drag bubble      move it anywhere\n" +
    "tap bubble       open / close panel\n" +
    "double-tap       ghost mode\n" +
    "triple-tap       restore a hidden panel\n" +
    "long-press       ghost mode\n" +
    "alt+shift+a      toggle panel\n" +
    "esc              close panel\n" +
    "drag brand       move the shell (desktop)";
  scroll.appendChild(keys);

  sec(scroll, "About");
  var about = h("div", "steps");
  about.textContent =
    "AMETHYST " + VERSION + " · " + BUILD_TAG + "\n" +
    "injector at documentStart, idempotent, no proxy, no certificate.\n" +
    "answers pulled from live level player; DOM driving as fallback.\n" +
    "panel is local only; ghost link is optional and off by default.";
  scroll.appendChild(about);

  paintNativeState();
  refreshGhostRefs();
  syncControls();
}

function paintNativeState() {
  if (!state.moreRefs) return;
  var lines = [];
  lines.push("wrapper: " + (state.nativeConnected ? "connected" : "browser / no bridge"));
  lines.push("screen captured: " + (state.captured ? "yes" : "no"));
  lines.push("capture source: " + (state.nativeCapture ? "UIKit" : (state.captured ? "heuristic" : "none")));
  lines.push("stream proof: " + (state.settings.streamProof ? "armed" : "off"));
  lines.push("native bar: " + (state.settings.hideNativeBar ? "hidden by request" : "auto"));
  lines.push("panel hidden: " + (state.hidden ? "ghost" : "no"));
  if (state.moreRefs.nativeList) state.moreRefs.nativeList.textContent = lines.join("\n");
  if (state.moreRefs.proofState) state.moreRefs.proofState.textContent = state.captured ? "captured" : "clear";
}

function refreshGhostRefs() {
  if (state.ghostRefs && state.ghostRefs.status) {
    state.ghostRefs.status.textContent = state.ghost.status;
  }
  if (state.ghost.status === "live") {
    var refs = state.nativeRefs;
    if (refs && refs.lootCount) {} // not a ghost surface
  }
}


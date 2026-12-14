/* ---------- page-side css & effects ---------- */

var PAGE_STYLE_ID = "amethyst-page-style";

function installPageCss() {
  var s = state.settings;
  var css = [
    "html.amethyst-contrast img,html.amethyst-contrast canvas{filter:contrast(1.06) saturate(1.05)}",
    "html.amethyst-fx button:focus-visible,html.amethyst-fx [role='button']:focus-visible{outline:2px solid var(--amethyst-accent,rgba(177,140,255,.8));outline-offset:2px;border-radius:8px}",
    "html.amethyst-fx input:focus-visible,html.amethyst-fx textarea:focus-visible{outline:2px solid var(--amethyst-accent,rgba(177,140,255,.8));outline-offset:1px}",
    ".amethyst-glow{box-shadow:0 0 18px -4px var(--amethyst-accent,rgba(177,140,255,.7))!important;transition:box-shadow .4s ease}",
    "html.amethyst-page-accent ::selection{background:var(--amethyst-accent,rgba(177,140,255,.32));color:inherit}"
  ].join("\n");
  var style = document.getElementById(PAGE_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = PAGE_STYLE_ID;
    (document.head || document.documentElement).appendChild(style);
  }
  if (style.textContent !== css) style.textContent = css;
  var rootEl = document.documentElement;
  rootEl.classList.toggle("amethyst-contrast", !!s.contrast);
  rootEl.classList.toggle("amethyst-fx", !!s.pageFx);
  rootEl.classList.toggle("amethyst-page-accent", !!s.accentPage);
  rootEl.style.setProperty("--amethyst-accent", rgba(s.accent, 0.75));
  if (!els.tint) {
    els.tint = h("div", "tint");
    els.tint.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147482850;background:rgba(255,168,92,.055);mix-blend-mode:soft-light;display:none";
    root.appendChild(els.tint);
  }
  els.tint.style.display = s.warm && !state.hidden ? "block" : "none";
  if (root) root.classList.toggle("reduced-transparency", !!s.reduceTransparency);
}

function installPageFx() {
  var s = state.settings;
  if (s.cursorTrail) startCursorTrail();
  else stopCursorTrail();
  installPageCss();
  updatePageGlow();
}

function updatePageGlow() {
  var bar = state.lp ? refElement(scriptValue(state.lp, "progressBar")) : null;
  if (!bar) return;
  if (state.settings.progressGlow) {
    bar.classList.add("amethyst-glow");
    bar.style.setProperty("--amethyst-accent", rgba(state.settings.accent, 0.65));
  } else {
    bar.classList.remove("amethyst-glow");
  }
}

var trailCanvas = null;
var trailCtx = null;
var trailPoints = [];
var trailRaf = 0;

function startCursorTrail() {
  if (trailCanvas) return;
  trailCanvas = h("canvas", "trail");
  trailCanvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147482800";
  root.appendChild(trailCanvas);
  trailCtx = trailCanvas.getContext("2d");
  function resize() {
    if (!trailCanvas) return;
    var dpr = window.devicePixelRatio || 1;
    trailCanvas.width = window.innerWidth * dpr;
    trailCanvas.height = window.innerHeight * dpr;
    trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);
  on(window, "pointermove", function (e) {
    var color = state.settings.accent || "#b18cff";
    trailPoints.push({ x: e.clientX, y: e.clientY, life: 1, color: color });
    if (trailPoints.length > 36) trailPoints.shift();
  }, true);
  function frame() {
    if (!trailCanvas) return;
    trailCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (var i = 0; i < trailPoints.length; i++) {
      var p = trailPoints[i];
      p.life -= 0.035;
      if (p.life <= 0) continue;
      trailCtx.globalAlpha = p.life * 0.55;
      trailCtx.fillStyle = p.color;
      trailCtx.beginPath();
      trailCtx.arc(p.x, p.y, 3.2 * p.life + 0.6, 0, Math.PI * 2);
      trailCtx.fill();
    }
    trailCtx.globalAlpha = 1;
    trailPoints = trailPoints.filter(function (p) { return p.life > 0; });
    trailRaf = requestAnimationFrame(frame);
  }
  trailRaf = requestAnimationFrame(frame);
}

function stopCursorTrail() {
  if (trailRaf) cancelAnimationFrame(trailRaf);
  trailRaf = 0;
  if (trailCanvas && trailCanvas.parentNode) trailCanvas.parentNode.removeChild(trailCanvas);
  trailCanvas = null;
  trailCtx = null;
  trailPoints = [];
}


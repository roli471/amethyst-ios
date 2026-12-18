/* AMETHYST QUIZLET probe — paste into Shortcuts "Run JavaScript on Webpage". */
(function () {
  var api = window.__amethystQuizlet;
  var out = "href=" + location.href +
    " | ready=" + document.readyState +
    " | host=" + !!document.getElementById("amethyst-quizlet-host") +
    " | injector=" + (api ? "v" + api.version : "missing");
  if (api) {
    try {
      var st = api.state();
      out += " | mode=" + st.mode +
        " | terms=" + st.termCount +
        " (+" + st.manualCount + " manual)" +
        " | source=" + st.source +
        " | set=" + (st.setId || "-") +
        " | scan=" + (st.scan ? st.scan.kind : "-");
    } catch (e) {}
  }
  try {
    var box = document.createElement("div");
    box.textContent = "AMETHYST QUIZLET PROBE · " + out;
    box.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;" +
      "background:#0b0d28;color:#9fb0ff;border:1px solid #8ea0ff;border-radius:10px;" +
      "padding:10px 12px;font:600 12px/1.45 -apple-system,system-ui,sans-serif;word-break:break-all";
    (document.body || document.documentElement).appendChild(box);
  } catch (e) {}
  try { if (typeof completion === "function") completion(out); } catch (e2) {}
})();

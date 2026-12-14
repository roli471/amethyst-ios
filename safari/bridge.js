/* AMETHYST Safari bridge — content script, isolated world.
 *
 * Safari content scripts cannot see window.app, window.log or the level
 * player: those live in the page world. The panel itself runs there (boot.js
 * injects it at document start), so this bridge only relays toolbar-popup
 * commands into the page by appending a tiny inline script that calls the
 * public window.__amethyst API. Same entry points as the iOS wrapper:
 * toggle, win, coins, solve, reload.
 */
(function () {
  "use strict";
  if (window.__amethystSafariBridge) return;
  window.__amethystSafariBridge = true;

  var api = (typeof browser !== "undefined" && browser.runtime) ? browser : chrome;
  if (!api || !api.runtime || !api.runtime.onMessage) return;

  var ACTIONS = {
    toggle: "a.toggle()",
    win: "a.win()",
    coins: "a.lootSet()",
    solve: "a.solve()",
    reload: "a.reloadApp()"
  };

  function run(cmd) {
    var call = ACTIONS[cmd];
    if (!call) return false;
    var root = document.head || document.documentElement;
    if (!root) return false;
    try {
      var el = document.createElement("script");
      el.textContent = "(function(){var a=window.__amethyst;if(!a)return;try{" + call + "}catch(e){}})();";
      root.appendChild(el);
      el.remove();
      return true;
    } catch (e) {
      return false;
    }
  }

  api.runtime.onMessage.addListener(function (msg, sender, reply) {
    if (!msg || msg.kind !== "amethyst-cmd") return false;
    reply({ ok: run(String(msg.cmd || "")) });
    return true;
  });
})();

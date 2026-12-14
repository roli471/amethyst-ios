/* AMETHYST Safari popup — relays button presses to the page bridge. */
(function () {
  "use strict";

  var api = (typeof browser !== "undefined" && browser.runtime) ? browser : chrome;
  var status = document.getElementById("status");
  var ver = document.getElementById("ver");

  try {
    ver.textContent = api.runtime.getManifest().version;
  } catch (e) {
    ver.textContent = "?";
  }

  function say(text) {
    status.textContent = text;
  }

  function activeTab() {
    return api.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
      return tabs && tabs[0];
    });
  }

  function onAnton(tab) {
    return tab && /^https:\/\/([a-z0-9-]+\.)*anton\.app(\/|$)/i.test(tab.url || "");
  }

  /* Safari answers with a promise, Chrome MV3 with a promise too, older
     callback-style builds need the callback form. Try both, settle once. */
  function sendToTab(tabId, msg) {
    return new Promise(function (resolve) {
      var settled = false;
      function done(value) {
        if (settled) return;
        settled = true;
        resolve(value);
      }
      try {
        var maybe = api.tabs.sendMessage(tabId, msg);
        if (maybe && typeof maybe.then === "function") {
          maybe.then(done, function () { done(null); });
          return;
        }
      } catch (e) {}
      try {
        api.tabs.sendMessage(tabId, msg, done);
      } catch (e2) {
        done(null);
      }
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-cmd]"), function (btn) {
    btn.addEventListener("click", function () {
      var cmd = btn.getAttribute("data-cmd");
      activeTab().then(function (tab) {
        if (!onAnton(tab)) {
          say("Open anton.app in this tab first.");
          return;
        }
        return sendToTab(tab.id, { kind: "amethyst-cmd", cmd: cmd })
          .then(function (res) {
            if (res && res.ok) say("sent · " + cmd);
            else say("page not booted yet — reload anton.app.");
          });
      }).catch(function () {
        say("could not read the active tab.");
      });
    });
  });

  var open = document.querySelector("[data-open]");
  if (open) {
    open.addEventListener("click", function () {
      api.tabs.create({ url: "https://anton.app/" });
      window.close();
    });
  }
})();

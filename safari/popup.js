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

  Array.prototype.forEach.call(document.querySelectorAll("[data-cmd]"), function (btn) {
    btn.addEventListener("click", function () {
      var cmd = btn.getAttribute("data-cmd");
      activeTab().then(function (tab) {
        if (!onAnton(tab)) {
          say("Open anton.app in this tab first.");
          return;
        }
        return api.tabs.sendMessage(tab.id, { kind: "amethyst-cmd", cmd: cmd })
          .then(function (res) {
            if (res && res.ok) say("sent · " + cmd);
            else say("page not booted yet — reload anton.app.");
          })
          .catch(function () {
            say("bridge offline — reload anton.app.");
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

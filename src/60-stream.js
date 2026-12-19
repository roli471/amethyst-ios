/* ---------- native bridge ---------- */

function sendNative(msg) {
  try {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.antonNative) {
      window.webkit.messageHandlers.antonNative.postMessage(msg);
      state.nativeConnected = true;
      return true;
    }
  } catch (e) {}
  return false;
}

function nativeHaptic(style) {
  if (!state.settings.haptics) return;
  sendNative({ type: "haptic", style: style || "light" });
}

function nativeChrome() {
  sendNative({
    type: "chrome",
    streamProof: !!state.settings.streamProof,
    hideBar: !!state.settings.hideNativeBar
  });
}

function nativeWake() {
  sendNative({ type: "wake", on: !!state.settings.wakeLock });
}

window.__antonNative = function (msg) {
  state.nativeConnected = true;
  if (!msg || !msg.type) return;
  if (msg.type === "capture") {
    state.captured = !!msg.captured;
    state.nativeCapture = state.captured;
    applyVisibility();
    nativeChrome();
    if (state.tab === "more") paintNativeState();
    dlog("capture", state.captured);
  } else if (msg.type === "background") {
    state.backgroundHidden = !!msg.hidden;
    applyVisibility();
  } else if (msg.type === "screenshot") {
    if (state.settings.screenshotAlert) {
      toast("screenshot detected");
      nativeHaptic("warning");
      state.answerRevealUntil = 0;
      paintMainAnswer();
    }
    dlog("screenshot", Date.now());
  }
};

/* ---------- stealth ---------- */

function captureActive() {
  if (state.captured || state.nativeCapture) return true;
  if (state.settings.hideOnBackground && document.hidden) return true;
  return false;
}

function applyVisibility() {
  if (!root || !host) return;
  var captured = captureActive();
  var hideEverything = captured && (state.settings.streamProof || state.settings.stealthOnCapture);
  var hideForBg = state.settings.hideOnBackground && state.backgroundHidden;
  var ghost = !!state.hidden;
  var hideHost = hideEverything || hideForBg;
  host.setAttribute("data-hidden", hideHost ? "1" : "0");
  host.classList.toggle("is-hidden", hideHost);
  host.classList.toggle("ghost", ghost);
  document.documentElement.classList.toggle("amethyst-captured", hideHost);
  if (els.hl) els.hl.classList.toggle("is-hidden", hideHost);
  if (els.dim) els.dim.style.display = Number(state.settings.dim) > 0 && !hideHost && !state.hidden ? "block" : "none";
  if (els.beacon) els.beacon.classList.toggle("is-hidden", hideHost);
  if (els.toast) els.toast.classList.toggle("is-hidden", hideHost);
  if (els.orb) {
    els.orb.classList.toggle("is-hidden", hideHost);
    els.orb.style.display = hideHost ? "none" : "grid";
  }
  if (hideHost && state.panelOpen) {
    state.panelOpen = false;
    root.classList.remove("open");
    paintOpenState();
  }
  if (state.settings.streamProof) nativeChrome();
}

function toggleGhost() {
  state.hidden = !state.hidden;
  applyVisibility();
  if (state.hidden) {
    toast("ghost mode — triple tap to bring it back");
    storeSet(GHOST_ROOM_KEY, "1");
  } else {
    storeRemove(GHOST_ROOM_KEY);
  }
}

/* ---------- wake lock ---------- */

var wakeSentinel = null;
async function syncWakeLock() {
  if (!(state.settings.wakeLock || state.captured)) {
    if (wakeSentinel) { try { await wakeSentinel.release(); } catch (e) {} wakeSentinel = null; }
    nativeWake();
    return;
  }
  nativeWake();
  if (wakeSentinel || !navigator.wakeLock || !navigator.wakeLock.request) return;
  try {
    wakeSentinel = await navigator.wakeLock.request("screen");
    wakeSentinel.addEventListener("release", function () { wakeSentinel = null; });
  } catch (e) {}
}

/* ---------- ghost link (MQTT 3.1.1 over WebSocket, zero deps) ---------- */

function ghostRoomName() {
  var room = (state.settings.ghostRoom || "").trim().toLowerCase()
    .replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 40);
  return room;
}

function ghostTopic(room, suffix) {
  return "amethyst/" + room + "/" + suffix;
}

function ghostClientId() {
  return "am-" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

function mqttString(s) {
  var bytes = new TextEncoder().encode(s);
  var out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 255;
  out[1] = bytes.length & 255;
  out.set(bytes, 2);
  return out;
}

function mqttPacket(header, parts) {
  var body = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    for (var j = 0; j < p.length; j++) body.push(p[j]);
  }
  var len = body.length;
  var rem = [];
  do {
    var digit = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) digit |= 128;
    rem.push(digit);
  } while (len > 0);
  var out = new Uint8Array(1 + rem.length + body.length);
  out[0] = header;
  for (var r = 0; r < rem.length; r++) out[1 + r] = rem[r];
  out.set(new Uint8Array(body), 1 + rem.length);
  return out;
}

function mqttConnectPacket() {
  return mqttPacket(0x10, [
    mqttString("MQTT"),
    new Uint8Array([4, 0x02, 0, 60]),
    mqttString(ghostClientId())
  ]);
}

function mqttSubscribePacket(topic) {
  return mqttPacket(0x82, [
    new Uint8Array([0, 1]),
    mqttString(topic),
    new Uint8Array([0])
  ]);
}

function mqttPublishPacket(topic, payload) {
  var body = new TextEncoder().encode(JSON.stringify(payload));
  return mqttPacket(0x30, [mqttString(topic), body]);
}

function ghostStatus(text) {
  state.ghost.status = text;
  var refs = state.ghostRefs;
  if (refs && refs.status) refs.status.textContent = text;
}

function ghostDisconnect() {
  var g = state.ghost;
  if (g.ping) { clearInterval(g.ping); g.ping = null; }
  if (g.client) {
    try { g.client.close(); } catch (e) {}
    g.client = null;
  }
  ghostStatus("off");
}

function ghostUrl() {
  var broker = state.settings.ghostBroker || "wss://broker.emqx.io:8084/mqtt";
  return broker;
}

function ghostConnect() {
  var room = ghostRoomName();
  if (!room) {
    ghostStatus("room missing");
    toast("set a ghost room first");
    return;
  }
  ghostDisconnect();
  state.ghost.room = room;
  var url = ghostUrl();
  ghostStatus("connecting…");
  var ws;
  try { ws = new WebSocket(url, ["mqtt"]); }
  catch (e) {
    ghostStatus("bad broker");
    return;
  }
  ws.binaryType = "arraybuffer";
  state.ghost.client = ws;

  ws.onopen = function () {
    try {
      ws.send(mqttConnectPacket());
      ws.send(mqttSubscribePacket(ghostTopic(room, "remote")));
      ghostStatus("live");
      state.ghost.retries = 0;
      nativeHaptic("light");
      dlog("ghost", "connected " + room);
      ghostPublish(state.info, state.lp, true);
    } catch (e) { ghostStatus("connect failed"); }
  };

  ws.onmessage = function (event) {
    try {
      var buf = new Uint8Array(event.data);
      if (!buf.length) return;
      var type = buf[0] >> 4;
      if (type !== 3) return;
      var i = 1;
      while (buf[i++] & 128) { /* skip the remaining length bytes */ }
      var topicLen = (buf[i] << 8) | buf[i + 1];
      i += 2;
      var topic = new TextDecoder().decode(buf.slice(i, i + topicLen));
      i += topicLen;
      if (i >= buf.length) return;
      var payload = JSON.parse(new TextDecoder().decode(buf.slice(i)));
      if (topic !== ghostTopic(room, "remote")) return;
      handleRemoteCommand(payload);
    } catch (e) { dlog("ghost msg", String(e)); }
  };

  ws.onclose = function () {
    if (state.ghost.client !== ws) return;
    state.ghost.client = null;
    ghostStatus("lost");
    if (state.settings.ghostLink && state.ghost.retries < 6) {
      state.ghost.retries++;
      setTimeout(function () {
        if (state.settings.ghostLink && !state.ghost.client) ghostConnect();
      }, 1500 * state.ghost.retries);
    }
  };
  ws.onerror = function () { ghostStatus("error"); };

  if (state.ghost.ping) clearInterval(state.ghost.ping);
  state.ghost.ping = setInterval(function () {
    if (!state.ghost.client) return;
    try { state.ghost.client.send(new Uint8Array([0xC0, 0])); } catch (e) {}
  }, 45000);
}

function ghostPublish(plan, lp, force) {
  if (!state.settings.ghostLink || !state.ghost.client || state.ghost.client.readyState !== 1) return;
  if (!plan) return;
  var now = Date.now();
  if (!force && now - state.ghost.lastSentAt < 700) return;
  var key = (state.key || "") + "|" + plan.answer;
  if (!force && key === state.ghost.lastKey) return;
  state.ghost.lastKey = key;
  state.ghost.lastSentAt = now;
  var meta = lp && state.slide ? lessonMeta(lp, state.slide) : { title: "", index: 0, total: 0 };
  var payload = {
    v: VERSION,
    kind: "slide",
    room: state.ghost.room,
    t: now,
    trainer: plan.trainer,
    answer: plan.answer,
    note: plan.note,
    instruction: plan.instruction,
    steps: plan.steps,
    title: meta.title,
    index: meta.index,
    total: meta.total,
    status: state.pilot.phase
  };
  try {
    state.ghost.client.send(mqttPublishPacket(ghostTopic(state.ghost.room, "feed"), payload));
  } catch (e) {}
  try {
    if (!state.ghost.channel) state.ghost.channel = new BroadcastChannel("amethyst-" + state.ghost.room);
    state.ghost.channel.postMessage(payload);
  } catch (e) {}
}

var framePublishClock = 0;
function publishFrame() {
  if (!state.settings.ghostLink || !state.ghost.client) return;
  if (state.ghost.client.readyState !== 1) return;
  var now = Date.now();
  if (now - framePublishClock < 4500) return;
  framePublishClock = now;
  if (state.info) ghostPublish(state.info, state.lp, false);
}

function handleRemoteCommand(msg) {
  if (!msg || msg.kind !== "command") return;
  var cmd = msg.cmd;
  if (cmd === "solve") solveNow();
  else if (cmd === "check") forceCheckNow();
  else if (cmd === "type") typeAnswerNow();
  else if (cmd === "next") skipSlideNow();
  else if (cmd === "ghost") toggleGhost();
  else if (cmd === "slow") startSlow();
  else if (cmd === "highlight") {
    state.settings.highlightCorrect = !state.settings.highlightCorrect;
    saveSettings();
    syncControls();
    refreshHighlight();
  }
  toast("remote: " + cmd);
}

function ghostToggleLink(on) {
  state.settings.ghostLink = !!on;
  saveSettings();
  if (on) ghostConnect();
  else ghostDisconnect();
  if (state.nativeRefs) refreshGhostRefs();
}

function ghostCopyLink() {
  var room = ghostRoomName();
  if (!room) { toast("set a room first"); return; }
  var base = state.settings.remoteUrl || "https://roli471.github.io/amethyst-ios/remote.html";
  var url = base + "?room=" + encodeURIComponent(room) +
    "&broker=" + encodeURIComponent(state.settings.ghostBroker || "");
  copyText(url);
}

/* ---------- browser-only stream heuristics ---------- */

function detectBrowserCapture() {
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices().then(function (devices) {
        var capturing = devices.some(function (d) {
          return d.label && /screen|display|window|capture|obs|zoom|meet|teams/i.test(d.label);
        });
        if (capturing !== state.captured) {
          state.captured = capturing;
          applyVisibility();
        }
      }).catch(function () {});
    }
  } catch (e) {}
}


// Starts the Unity build without inline scripts (the app's Content-Security-Policy allows only
// same-origin script files). Phones render at most at twice the CSS resolution; the render
// resolution then follows the measured frame rate (dynamic resolution), and a build hidden by the
// app is parked (its main loop paused) until it is needed again.
(function () {
  "use strict";
  var boot = document.getElementById("gsg-boot");
  var d = boot.dataset;
  var canvas = document.getElementById("unity-canvas");
  var fill = document.getElementById("gsg-loading-fill");
  var overlay = document.getElementById("gsg-loading");
  var hint = document.getElementById("gsg-loading-hint");
  var debug = /[?&]debug=1(&|$)/.test(window.location.search);

  function fail(message) {
    overlay.classList.add("is-error");
    hint.textContent = "Unity konnte nicht starten: " + message + " – bitte die Seite neu laden.";
  }

  if (!window.WebGL2RenderingContext) {
    fail("Dieser Browser kann kein WebGL 2.");
    return;
  }

  // Render resolution steps (device pixels per CSS pixel), highest first; never above 2 or the screen.
  var cap = Math.min(window.devicePixelRatio || 1, 2);
  var levels = [cap];
  [1.75, 1.5, 1.25, 1].forEach(function (v) { if (v < cap - 0.05) levels.push(v); });
  var config = {
    dataUrl: d.data,
    frameworkUrl: d.framework,
    codeUrl: d.code,
    streamingAssetsUrl: "StreamingAssets",
    companyName: d.company,
    productName: d.product,
    productVersion: d.version,
    devicePixelRatio: cap,
    showBanner: function (message, type) { if (type === "error") fail(message); }
  };

  var script = document.createElement("script");
  script.src = d.loader;
  script.onerror = function () { fail("Ladeprogramm nicht erreichbar."); };
  script.onload = function () {
    window.createUnityInstance(canvas, config, function (progress) {
      fill.style.width = Math.round(progress * 100) + "%";
    }).then(function (instance) {
      window.gsgUnity = instance;
      overlay.classList.add("is-done");
      setTimeout(function () { overlay.hidden = true; }, 400);
      startResolution(instance);
    }).catch(function (message) { fail(String(message)); });
  };
  document.body.appendChild(script);

  // Parking: "idle" (match frame between rounds) or "visible" off (Roll It Up! board during a
  // minigame) means the app hides this build. Unity first handles the message (frame rate 4, sound
  // off), then its main loop pauses: no rendering, no scripts, no battery while hidden. A new
  // "setup" or "visible" on resumes it before Unity reads the message (this listener runs first).
  // Messages in between still reach Unity (SendMessage needs no running loop).
  var parked = false, parkTimer = 0;
  function park(on) {
    var module = window.gsgUnity && window.gsgUnity.Module;
    clearTimeout(parkTimer);
    if (on) {
      parkTimer = setTimeout(function () {
        if (parked || !module || typeof module.pauseMainLoop !== "function") return;
        module.pauseMainLoop();
        parked = true;
        if (debug) console.log("[GSG] Unity geparkt");
      }, 1500);
    } else if (parked && module && typeof module.resumeMainLoop === "function") {
      parked = false;
      module.resumeMainLoop();
      resetSamples(1000);
      if (debug) console.log("[GSG] Unity läuft wieder");
    }
  }
  window.addEventListener("message", function (event) {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    var data = event.data, payload = data && data.source === "gsg-app" && data.payload;
    if (!payload || typeof payload.type !== "string") return;
    if (payload.type === "idle" || (payload.type === "visible" && payload.on === false)) park(true);
    else if (payload.type === "setup" || (payload.type === "visible" && payload.on === true)) park(false);
  });

  // Dynamic resolution: the frame interval of the page (requestAnimationFrame) shows whether the
  // phone keeps up. Median over 2 s above 24 ms (below ~42 fps) → one step lower; three good windows
  // in a row (median below 18 ms) → one step higher, unless that step already failed twice.
  // Only while visible and running; hitches over 250 ms (scene loads, tab switches) are skipped.
  var level = 0, samples = [], windowStart = 0, last = 0, quietUntil = 0, good = 0, failures = {};
  function resetSamples(quiet) { samples = []; windowStart = 0; last = 0; good = 0; quietUntil = performance.now() + quiet; }
  function setLevel(instance, next) {
    level = next;
    config.devicePixelRatio = levels[level];
    if (instance.Module) instance.Module.devicePixelRatio = levels[level];
    window.gsgResolution = { ratio: levels[level], level: level, levels: levels.slice() };
    resetSamples(1000);
    if (debug) console.log("[GSG] Renderauflösung ×" + levels[level]);
  }
  function startResolution(instance) {
    window.gsgResolution = { ratio: levels[0], level: 0, levels: levels.slice() };
    resetSamples(3000);
    if (levels.length < 2) return;
    function frame(now) {
      requestAnimationFrame(frame);
      if (parked || document.visibilityState !== "visible" || now < quietUntil) { last = 0; return; }
      if (last) {
        var dt = now - last;
        if (dt > 250) { samples = []; windowStart = now; }
        else samples.push(dt);
      } else windowStart = now;
      last = now;
      if (now - windowStart < 2000 || samples.length < 20) return;
      var sorted = samples.slice().sort(function (a, b) { return a - b; });
      var median = sorted[sorted.length >> 1];
      samples = []; windowStart = now;
      if (median > 24 && level < levels.length - 1) {
        failures[level] = (failures[level] || 0) + 1;
        setLevel(instance, level + 1);
      } else if (median < 18 && level > 0) {
        good += 1;
        if (good >= 3 && (failures[level - 1] || 0) < 2) setLevel(instance, level - 1);
      } else good = 0;
    }
    requestAnimationFrame(frame);
  }

  // Keep the page from scrolling or zooming under the fingers.
  document.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
})();

// Starts the Unity build without inline scripts (the app's Content-Security-Policy allows only
// same-origin script files). Phones render at most at 1.5 times the CSS resolution; the render
// resolution then follows the measured frame rate (dynamic resolution), and a build hidden by the
// app is parked (its main loop paused) until it is needed again. A lost WebGL context is reported
// to the app (which falls back to its web view) and offers a reload instead of a black frame.
(function () {
  "use strict";
  var boot = document.getElementById("gsg-boot");
  var d = boot.dataset;
  var canvas = document.getElementById("unity-canvas");
  var fill = document.getElementById("gsg-loading-fill");
  var overlay = document.getElementById("gsg-loading");
  var hint = document.getElementById("gsg-loading-hint");
  var title = overlay.querySelector(".gsg-loading__title");
  var debug = /[?&]debug=1(&|$)/.test(window.location.search);
  var embedded = window.parent && window.parent !== window;

  // Error tafel with a gold reload button (≥ 44 px), so nobody has to find the browser's reload.
  function showError(heading, message) {
    overlay.hidden = false;
    overlay.classList.remove("is-done");
    overlay.classList.add("is-error");
    title.textContent = heading;
    hint.textContent = message;
    if (overlay.querySelector(".gsg-loading__retry")) return;
    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "gsg-loading__retry";
    retry.textContent = "Neu laden";
    retry.addEventListener("click", function () { window.location.reload(); });
    overlay.appendChild(retry);
  }
  function fail(message) {
    showError("Unity konnte nicht starten", message);
  }

  if (!window.WebGL2RenderingContext) {
    fail("Dieser Browser kann kein WebGL 2.");
    return;
  }

  // Render resolution steps (device pixels per CSS pixel), highest first; never above 1.5 (as in the web
  // worlds, sceneKit.ts) or the screen. Bloom, edge smoothing and light cost per pixel: at 2 a fast phone
  // still holds 60 frames per second, but draws 1.8 times the pixels all the time and gets hot.
  // The app's power saving stops at 1.25; Unity then draws 30 pictures a second (AppLink.FrameRate).
  var saving = /[?&]sparen=1(&|$)/.test(window.location.search);
  var cap = Math.min(window.devicePixelRatio || 1, saving ? 1.25 : 1.5);
  var levels = [cap];
  [1.25, 1].forEach(function (v) { if (v < cap - 0.05) levels.push(v); });
  // The last settled step of this device (shared with the app's origin): the next start begins
  // there instead of stuttering through every higher step again. Probing upwards stays possible.
  var STORE = "gsg-unity-resolution";
  var level = 0;
  try {
    var stored = parseFloat(window.localStorage.getItem(STORE));
    if (stored > 0) while (level < levels.length - 1 && levels[level] > stored + 0.01) level++;
  } catch (e) { /* storage blocked: start at the top */ }
  var config = {
    dataUrl: d.data,
    frameworkUrl: d.framework,
    codeUrl: d.code,
    streamingAssetsUrl: "StreamingAssets",
    companyName: d.company,
    productName: d.product,
    productVersion: d.version,
    devicePixelRatio: levels[level],
    showBanner: function (message, type) { if (type === "error") fail(message); }
  };

  // Frame pacing: Unity aims at 60 frames per second. On screens whose rate is no multiple of 60 (90 Hz
  // is common on Android, also 75 and 144 Hz) its main loop falls back to `setTimeout`, which drifts
  // against the screen: frames show for one refresh, then for two. Those ticks run with the screen
  // instead: every refresh up to about 100 Hz, every second one above. Longer waits (30 frames per
  // second while loading, 4 while idle) keep their timer.
  var TICK_MAX = 17, FRAME_MIN = 9.5;
  var timer = window.setTimeout, lastTick = 0;
  window.setTimeout = function (run, ms) {
    if (typeof run !== "function" || run.name !== "MainLoop_runner" || !(ms <= TICK_MAX) || document.visibilityState !== "visible") return timer.apply(window, arguments);
    window.gsgPaced = true;
    requestAnimationFrame(function tick(now) {
      if (now - lastTick < FRAME_MIN) { requestAnimationFrame(tick); return; }
      lastTick = now;
      run();
    });
    return 0;
  };
  // At 120 Hz the engine draws on every second animation frame. Counting its ticks per drawn frame tells a
  // deliberately low rate from a phone that cannot keep up; the ticks themselves run unchanged.
  var nativeFrame = window.requestAnimationFrame, refresh = 1000 / 60, ticks = 0;
  window.requestAnimationFrame = function (run) {
    if (typeof run === "function" && run.name === "MainLoop_runner") ticks++;
    return nativeFrame.call(window, run);
  };
  // Called by the engine before each frame it draws: the real frame intervals for the dynamic resolution.
  // Frames of a deliberately lower rate (loading, idle: several refreshes per frame) do not count.
  var drawTimes = [], lastDraw = 0;
  config.preMainLoop = function () {
    var now = performance.now(), perFrame = ticks;
    ticks = 0;
    if (perFrame > 1 && perFrame * refresh > 20) { drawTimes = []; lastDraw = 0; return; }
    if (lastDraw && now - lastDraw <= 250) drawTimes.push(now - lastDraw);
    lastDraw = now;
  };

  // Leaving the app: Unity pauses a local game (and lets go of every finger) when its window loses the focus.
  // But this frame never has the focus: Unity handles the touches itself, so the browser moves none. Without the
  // events below a race simply went on after a call or an app switch, and the music kept playing in the pocket.
  // Coming back, "focus" waits for two drawn frames: Unity must have seen the pause first.
  // The audio context sleeps while nobody can hear it (hidden page or parked build); that also spares the battery.
  var NativeAudio = window.AudioContext || window.webkitAudioContext, audio = [];
  if (NativeAudio) window.AudioContext = function (options) {
    var context = options === undefined ? new NativeAudio() : new NativeAudio(options);
    audio.push(context);
    return context;
  };
  function updateAudio() {
    var quiet = parked || document.visibilityState === "hidden";
    audio.forEach(function (context) {
      if (context.state === "closed") return;
      // Always ask, whatever the state says: a change asked for a moment ago may still be on its way.
      // Refused without a touch (iOS after a call): Unity's own touch listener resumes it then.
      var change = quiet ? context.suspend() : context.resume();
      if (change && change.catch) change.catch(function () { /* see above */ });
    });
  }
  document.addEventListener("visibilitychange", function () {
    updateAudio();
    if (document.visibilityState === "hidden") { window.dispatchEvent(new Event("blur")); return; }
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      if (document.visibilityState !== "hidden") window.dispatchEvent(new Event("focus"));
    }); });
  });

  var script = document.createElement("script");
  script.src = d.loader;
  script.onerror = function () { fail("Ladeprogramm nicht erreichbar."); };
  script.onload = function () {
    window.createUnityInstance(canvas, config, function (progress) {
      fill.style.width = Math.round(progress * 100) + "%";
    }).then(function (instance) {
      window.gsgUnity = instance;
      overlay.classList.add("is-done");
      setTimeout(function () { if (!overlay.classList.contains("is-error")) overlay.hidden = true; }, 400);
      startResolution(instance);
    }).catch(function (message) { fail(String(message)); });
  };
  document.body.appendChild(script);

  // Parking: "idle" (match frame between rounds) or "visible" off (Roll It Up! board during a
  // minigame) means the app hides this build. Unity first handles the message (frame rate 4, sound
  // off), then its main loop pauses: no rendering, no scripts, no battery while hidden. A new
  // "setup" or "visible" on resumes it before Unity reads the message (this listener runs first).
  // Messages in between still reach Unity (SendMessage needs no running loop). `window.gsgParked` shows the state.
  var parked = false, parkTimer = 0;
  function park(on) {
    var module = window.gsgUnity && window.gsgUnity.Module;
    clearTimeout(parkTimer);
    if (on) {
      parkTimer = setTimeout(function () {
        if (parked || !module || typeof module.pauseMainLoop !== "function") return;
        module.pauseMainLoop();
        parked = window.gsgParked = true;
        updateAudio();
        if (debug) console.log("[GSG] Unity geparkt");
      }, 1500);
    } else if (parked && module && typeof module.resumeMainLoop === "function") {
      parked = window.gsgParked = false;
      module.resumeMainLoop();
      updateAudio();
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

  // Dynamic resolution: the interval between the frames the engine draws shows whether the phone keeps
  // up. The page's own animation frames would hide it on 120 Hz screens, where every second one belongs
  // to nobody and stays short; they only serve as fallback and measure the refresh interval.
  // Median over 2 s above 24 ms (below ~42 fps) → one step lower, above 40 ms
  // (below 25 fps) two steps; three good windows in a row (median below 18 ms) → one step higher,
  // unless that step already failed twice. The settled step is remembered for the next start.
  // Power saving (iOS low power mode) caps the screen at 30 frames per second: no step is faster then.
  // If the lowest one still runs at a steady 30, one try goes back up to the highest; as long as that is
  // no slower than the lowest step, the sharper picture stays (`flat` = frame interval of the lowest step).
  // The median is blind to judder: a chip that needs 20 ms misses every fourth or fifth refresh, and the picture
  // stutters while the median still says 60. So the share of late frames (over 25 ms) counts as well: above 20 %
  // in two windows in a row → one step lower. If that does not bring it down clearly, the processor is the
  // brake: back to the sharper picture, and no further attempt for two minutes.
  // Only while visible and running; hitches over 250 ms (scene loads, tab switches) are skipped.
  var samples = [], windowStart = 0, last = 0, quietUntil = 0, good = 0, failures = {}, flat = 0, tried = false;
  var LATE = 25, rough = 0, trial = null, noTrialUntil = 0;
  function resetSamples(quiet) { samples = []; drawTimes = []; lastDraw = 0; windowStart = 0; last = 0; good = 0; rough = 0; quietUntil = performance.now() + quiet; }
  function setLevel(instance, next) {
    level = next;
    config.devicePixelRatio = levels[level];
    if (instance.Module) instance.Module.devicePixelRatio = levels[level];
    window.gsgResolution = { ratio: levels[level], level: level, levels: levels.slice() };
    try { window.localStorage.setItem(STORE, String(levels[level])); } catch (e) { /* not remembered */ }
    resetSamples(1000);
    if (debug) console.log("[GSG] Renderauflösung ×" + levels[level]);
  }
  function startResolution(instance) {
    window.gsgResolution = { ratio: levels[level], level: level, levels: levels.slice() };
    resetSamples(3000);
    if (levels.length < 2) return;
    function frame(now) {
      requestAnimationFrame(frame);
      if (parked || document.visibilityState !== "visible" || now < quietUntil) { last = 0; return; }
      if (last) {
        var dt = now - last;
        if (dt > 250) { samples = []; drawTimes = []; windowStart = now; }
        else samples.push(dt);
      } else windowStart = now;
      last = now;
      if (now - windowStart < 2000 || samples.length < 20 || (drawTimes.length && drawTimes.length < 20)) return;
      var byLength = function (a, b) { return a - b; };
      // The shortest interval seen is the screen's own: under load the page's frames get longer as well.
      refresh = Math.max(6, Math.min(refresh, samples.slice().sort(byLength)[Math.floor(samples.length / 10)]));
      var sorted = (drawTimes.length ? drawTimes : samples).slice().sort(byLength);
      var median = sorted[sorted.length >> 1];
      var steady = sorted.filter(function (v) { return Math.abs(v - 1000 / 30) < 3; }).length >= sorted.length * 0.8;
      var late = sorted.filter(function (v) { return v > LATE; }).length / sorted.length;
      samples = []; drawTimes = []; windowStart = now;
      if (flat && median < 24) { flat = 0; tried = false; failures = {}; } // power saving is off again
      var slow = flat ? flat * 1.15 : 24;
      var test = trial;
      trial = null;
      if (test && late > test.late * 0.7) {
        noTrialUntil = now + 120000;
        if (median <= slow) { failures[test.level] -= 1; setLevel(instance, test.level); return; }
      }
      rough = !flat && median <= slow && late > 0.2 && level < levels.length - 1 && now >= noTrialUntil ? rough + 1 : 0;
      if (median > slow && level === levels.length - 1 && steady && !tried) {
        tried = true;
        flat = median;
        setLevel(instance, 0);
      } else if (median > slow && level < levels.length - 1) {
        flat = 0;
        failures[level] = (failures[level] || 0) + 1;
        setLevel(instance, Math.min(levels.length - 1, level + (median > 40 ? 2 : 1)));
      } else if (rough >= 2) {
        failures[level] = (failures[level] || 0) + 1;
        var before = { level: level, late: late };
        setLevel(instance, level + 1);
        trial = before;
      } else if (median < 18 && late < 0.05 && level > 0) {
        good += 1;
        if (good >= 3 && (failures[level - 1] || 0) < 2) setLevel(instance, level - 1);
      } else good = 0;
    }
    requestAnimationFrame(frame);
  }

  // Lost WebGL context: phones drop it under memory pressure or after the browser was in the
  // background (iOS Safari in particular). Unity cannot restore it and would stay black for the
  // rest of the visit. The app's match frame hears it at once (web view for this match, fresh frame
  // for the next one); on its own (test area, Roll It Up! board) the tafel offers a reload.
  canvas.addEventListener("webglcontextlost", function () {
    if (debug) console.log("[GSG] WebGL-Kontext verloren");
    if (embedded) window.parent.postMessage({ source: "gsg-unity", payload: { type: "error", kind: "context", text: "WebGL-Kontext verloren" } }, window.location.origin);
    showError("Grafik unterbrochen", "Der Browser hat die 3D-Grafik zurückgesetzt.");
  });

  // Keep the page from scrolling or zooming under the fingers.
  document.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
})();

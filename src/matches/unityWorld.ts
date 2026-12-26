import { followCamera, takeCameraTurn, type ChaseLocal, type MatchIO, type MatchWorld, type MatchWorldFrame } from "./client";
import { isLandscapeUnityMatch, isUnityHost, UNITY_MATCH_SCENES, UNITY_SNAPSHOTS, unityInput, unityMatchSetup, unityRelay, unityStage } from "../unityMatch";
import { onFightControls } from "./fightControls";
import type { LavaHostGame } from "../../shared/matches/lavaHost";
import type { PartyUnityReport } from "../../shared/party";
import type { MatchState } from "../../shared/matches/types";
import type { MiniView } from "../../shared/minigameLooks";
import { unityOutOfReach } from "../components/useUnityLoading";
import { pacedFrames } from "../pacedFrames";

/** How long the stage waits for a Unity build that is still loading before the web view takes over (out of reach: at once). */
const READY_TIMEOUT = 25000;

export interface UnityWorldHooks {
  io: MatchIO;
  /** Milliseconds until the room's start signal. */
  startIn: () => number;
  sound: () => boolean;
  /** Unity's own HUD took over (true) – the app hides its controls, countdown and feedback. */
  onControls: (unity: boolean) => void;
  /** "Unity · Host rechnet": reports of this device's Unity simulation to the room. */
  report?: (report: PartyUnityReport) => void;
}

/**
 * Match world drawn by the persistent Unity frame (see `unityMatch.ts`). Once Unity is ready it gets
 * the setup and every new snapshot; when its scene is up ("playing") Unity's own HUD takes the touches
 * and sends input and taps back, which go to the room like the app's controls. Until then the app's
 * controls work (aim and camera turns are forwarded, the stick follows Unity's camera heading).
 *
 * Pilot "Unity · Host rechnet" (Floor is Lava): on the host's device the scene simulates for the room.
 * It gets everyone's inputs from the room ("inputs") and its snapshots ("hostsnap", "hostdone") go
 * to the room through `hooks.report`; if Unity fails there, the room computes with the web rules.
 */
export function createUnityWorld(view: MiniView, host: HTMLElement, read: () => MatchWorldFrame, onError: () => void, hooks: UnityWorldHooks): MatchWorld {
  const chase = view !== "top";
  const frames = pacedFrames();
  let started = false, disposed = false, camYaw: number | undefined, lastCur: MatchState | undefined, lastAim = "", sound: boolean | undefined, hostRole = false, reportSeq = 0;
  const since = performance.now();
  host.dataset.renderer = "unity";
  host.dataset.ready = "false";
  // Shown at once: while the build still loads, its own loading bar is visible under the countdown.
  unityStage.show(true);
  unityStage.landscape(isLandscapeUnityMatch(read().cur.id));
  const off = unityStage.listen(message => {
    if (!started) return;
    if (message.type === "cam" && typeof message.yaw === "number" && Number.isFinite(message.yaw)) { camYaw = message.yaw; host.dataset.yaw = camYaw.toFixed(3); }
    else if (message.type === "playing") { host.dataset.controls = "unity"; unityStage.interactive(true); hooks.onControls(true); }
    else if (message.type === "input") hooks.io.set(unityInput(message), true);
    else if (message.type === "press" && (message.kind === "a" || message.kind === "b")) hooks.io.press(message.kind);
    // A game command (e.g. Floor is Lava's dive = 1, Golden Kombat's faction picks 10 and 11); the rules check it like the app's own button.
    else if (message.type === "command" && Number.isInteger(message.value) && message.value! >= 0 && message.value! <= 12) hooks.io.command(message.value!);
    else if (message.type === "error") fail();
    else if (hostRole && (message.type === "hostsnap" || message.type === "hostdone") && message.snap) {
      hooks.report?.({ seq: ++reportSeq, snap: message.snap, done: message.type === "hostdone" });
      host.dataset.hostReports = String(reportSeq);
    }
  });
  // Relayed at once by the room: the host's scene gets each input, every other scene each snapshot (older ones are ignored there).
  const offRelay = unityRelay.listen(message => {
    if (!started) return;
    if (hostRole && message.kind === "input") unityStage.post({ type: "inputs", time: 0, players: [{ ...message.input, id: message.id, gone: false }] });
    else if (!hostRole && message.kind === "snap") unityStage.post(message.snap);
  });
  const fail = () => {
    if (disposed) return;
    // Without Unity on the host, the room computes with the web rules from now on.
    if (hostRole) hooks.report?.({ seq: ++reportSeq, fail: true });
    dispose(); onError();
  };
  const start = (f: MatchWorldFrame) => {
    hostRole = isUnityHost(f.cur, f.viewer);
    // A reloaded host continues the report numbers above the room's last accepted one.
    if (hostRole) reportSeq = (f.cur.game as LavaHostGame).seq;
    host.dataset.role = hostRole ? "host" : "view";
    sound = hooks.sound();
    unityStage.post(unityMatchSetup(f.cur, f.viewer, view, f.reduced, f.names, f.characters, hooks.startIn(), sound));
    host.dataset.ready = "true";
    started = true;
  };
  // Each new snapshot once: right after it arrives (`push`), otherwise on the next frame.
  const forward = (f: MatchWorldFrame) => {
    const snapshot = UNITY_SNAPSHOTS[UNITY_MATCH_SCENES[f.cur.id]];
    if (f.cur === lastCur || !snapshot) return;
    lastCur = f.cur;
    const snap = snapshot(f.cur);
    if (snap) unityStage.post(snap);
    if (hostRole) unityStage.post({ type: "inputs", time: f.cur.time, players: (f.cur.game as LavaHostGame).inputs ?? [] });
  };
  const tick = () => {
    if (disposed) return;
    const f = read();
    if (!started) {
      if (unityStage.ready) start(f);
      else if (unityOutOfReach() || performance.now() - since > READY_TIMEOUT) { fail(); return; }
    }
    if (started) {
      forward(f);
      if (hooks.sound() !== sound) { sound = hooks.sound(); unityStage.post({ type: "sound", on: sound }); }
      if (host.dataset.controls !== "unity") {
        const local = f.local as ChaseLocal;
        if (chase) {
          takeCameraTurn(local, delta => unityStage.post({ type: "turn", delta }));
          if (camYaw !== undefined) followCamera(local, f.input, camYaw);
        }
        // The app's aim (field direction) shows at once in Unity: laser and turret do not wait for the next snapshot.
        const aim = `${f.input.ax.toFixed(2)},${f.input.ay.toFixed(2)}`;
        if (aim !== lastAim) { lastAim = aim; unityStage.post({ type: "aim", x: f.input.ax, y: f.input.ay }); }
      }
    }
    frames.request(tick);
  };
  frames.request(tick);
  // The fight controls chosen in the menu ⋯ apply at once in Unity's HUD.
  const offControls = onFightControls(controls => { if (started && !disposed) unityStage.post({ type: "controls", ...controls }); });
  function dispose() {
    if (disposed) return;
    disposed = true;
    frames.cancel();
    off();
    offRelay();
    offControls();
    if (started) unityStage.post({ type: "idle" });
    unityStage.show(false);
    hooks.onControls(false);
    delete host.dataset.renderer;
    delete host.dataset.controls;
  }
  return { dispose, push: () => { if (!disposed && started) forward(read()); } };
}

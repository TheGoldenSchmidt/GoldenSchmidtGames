import * as T from "three";
import nail from "../../figures/combatPilot4.json";
import big from "../../figures/combatPilot9.json";
import mili from "../../figures/combatPilotMili.json";
import type { FatalityId } from "../../../shared/matches/goldenKombat";
import { createFatality, type PairSpec } from "../../three/fatality";
import { createFinish as drawFinish, planFinish, type FinishPlan, type FinishSpec } from "../../three/finishers";
import { createFireKiss } from "../../three/fireKiss";
import type { Effect } from "../../three/impactEffects";
import type { BurnSpec } from "../../three/miliScene";
import { pairFit } from "../../three/pairFit";
import type { FigureId } from "../../three/riggedFigure";
import type { Body } from "../../three/bodySolver";
import { CLIPS, wayOf } from "./kombatMotion";

/**
 * The fatalities: two clips on one clock and their effects (createFatality, createFireKiss, the big ones of finishers.ts).
 * They are built in a frame of their own: the winner at the origin looking along +Z, the loser `distance` away;
 * kombatWorld.ts turns the camera instead. Measuring two bodies takes a while, so kombatWorld.ts builds them before the
 * fight and keeps them hidden until then.
 */
export interface FinishActor { figure: FigureId; group: T.Object3D; height: number; /** Puts a clip at a phase. */ show(clip: string, phase: number): void; has(clip: string): boolean; solid(on: boolean): Body | undefined }
export interface Finish {
  id: FatalityId; distance: number; /** The clips start this long after the scene (ms). */ delay: number;
  /** Poses both and moves the effects; `ms` of the scene, `face` the winner's side, `from`: where the winner stands before the scene moves him (m along the frame), `camera` in the frame. */
  update(ms: number, face: 1 | -1, from: number, camera: T.Vector3): void;
  /** Shows the next moment that brings something new on screen, to be drawn once before the fight; false when all were. */
  warm(camera: T.Vector3): boolean;
  /** Back to the untouched figures, nothing shown. */ rest(): void; lights: T.PointLight[]; dispose(): void;
}

/** The big fatalities (finishers.ts) by the names of the rules. */
const BIG: Partial<Record<FatalityId, string>> = { galgen: "gallows", statue: "goldPour" };
/** The winner slides into place before the clips of the Garde start; the Schattenklan goes through its shadow. */
const SLIDE = 380, HEAP = 1.3, SETTLE = .8;
/** The clips end facing the camera of a winner who looks right; for the other side the figure turns on over this span (s). */
const TURN_ON = .55;
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

export function createFinish(id: FatalityId, parent: T.Object3D, winner: FinishActor, loser: FinishActor, calm: boolean): Finish | undefined {
  const large = big.scenes.find(s => s.id === BIG[id]) as unknown as FinishSpec | undefined, spec = (id === "nagel" ? nail.pairs[0] : id === "luftkuss" ? mili.pairs[0] : undefined) as unknown as (PairSpec & BurnSpec) | undefined, both = large ?? spec;
  if (!both || !winner.has(both.attacker) || !loser.has(both.victim)) return undefined;
  const strike = CLIPS.get(both.attacker), fall = CLIPS.get(both.victim), seconds = id === "luftkuss" ? 6.8 : strike!.ms / 1000, length = seconds + (id === "luftkuss" ? HEAP : large ? SETTLE : 0);
  const scene = new T.Group(); scene.name = `Fatality ${id}`; parent.add(scene);
  let sink = 1, fit: (t: number) => number = () => 0, effect: Effect | undefined, plan: FinishPlan | undefined;
  const pose = (t: number) => {
    const k = Math.min(1, Math.max(0, t / seconds)), a = strike ? wayOf(strike, k) : [0, 0], b = fall ? wayOf(fall, k) : [0, 0];
    winner.group.rotation.set(0, 0, 0); loser.group.rotation.set(0, Math.PI, 0);
    winner.group.position.set(0, a[1], a[0] + (plan ? plan.way(t, fit(t)) : fit(t))); loser.group.position.set(0, b[1] < 0 ? b[1] * sink : b[1], both.distance - b[0]);
    winner.show(both.attacker, Math.min(.9999, k)); loser.show(both.victim, Math.min(.9999, k)); plan?.place(t);
  };
  const sample = (t: number) => { pose(t); winner.group.updateMatrixWorld(true); loser.group.updateMatrixWorld(true); };
  /** The blows set the winner's distance for this pair of bodies. */
  const measure = () => {
    const a = both.contacts?.length ? winner.solid(true) : undefined, b = a && loser.solid(true);
    if (a && b) { let shift = 0; fit = () => shift; const found = pairFit(a, b, new T.Vector3(0, 0, 1), length, both.contacts, (t, by) => { shift = by; sample(t); a.read(); b.read(); }); fit = found.at; }
    winner.solid(false); loser.solid(false);
  };
  if (large) {
    measure(); const w = { id: winner.figure, group: winner.group }, l = { id: loser.figure, group: loser.group }, made = planFinish(large, w, l, sample, calm); plan = made; made.fit();
    effect = drawFinish(scene, large, w, l, made, sample, calm);
  } else if (id === "nagel") {
    // Depths are meant for one hip height.
    sample((spec!.holes.at(-1)! + 200) / 1000); const hips = loser.group.getObjectByName("Hips") ?? loser.group.getObjectByName("pelvis");
    if (hips) sink = (hips.getWorldPosition(new T.Vector3()).y - loser.group.position.y) / spec!.hipHeight;
    measure(); effect = createFatality(scene, winner.group, { group: loser.group, id: loser.figure }, spec!, sample, calm);
  } else effect = createFireKiss(scene, winner.group, loser.group, loser.height, spec!, length, sample, calm);
  if (!effect) { scene.removeFromParent(); return undefined; }
  const live = effect, lights: T.PointLight[] = []; scene.traverse(o => { if ((o as T.PointLight).isPointLight) lights.push(o as T.PointLight); }); lights.forEach(l => l.removeFromParent());
  const turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), delay = id === "nagel" || id === "statue" ? SLIDE : 0, from = (large ? large.blows.at(-1)! + 300 : id === "nagel" ? spec!.headCaught : spec!.collapse + 300) / 1000;
  // Where the winner's chest looks in the end, read from the shoulders.
  sample(length); const shoulder = (side: "L" | "R") => winner.group.getObjectByName(`UpperArm${side}`) ?? winner.group.getObjectByName(`upperarm_${side.toLowerCase()}`), left = shoulder("L"), right = shoulder("R");
  let end = 0; if (left && right) { const a = left.getWorldPosition(new T.Vector3()).sub(right.getWorldPosition(new T.Vector3())).cross(up); end = Math.atan2(a.x, a.z); }
  /** Everything of the scene at `t`; the winner turned by `yaw`. */
  const show = (t: number, yaw: number, camera: T.Vector3) => {
    scene.visible = true; sample(t); if (yaw && large) { winner.group.rotation.y = yaw; winner.group.updateMatrixWorld(true); }
    live.update(t, camera);
  };
  const waiting = large ? [...new Set([large.moments[id === "galgen" ? "stand" : "pour"] + 200, ...large.cuts.map(c => c.at + 60), large.blows.at(-1)! + 60, length * 1000])] : [];
  scene.visible = false;
  return {
    id, distance: both.distance, delay, lights,
    update(ms, face, away, camera) {
      const t = Math.min(length, Math.max(0, (ms - delay) / 1000)), yaw = face < 0 ? -2 * end * smooth((t - from) / TURN_ON) : 0;
      if (plan) plan.from = id === "galgen" ? away : 0;
      show(t, yaw, camera);
      if (yaw && !large) {
        winner.group.rotation.y = yaw; winner.group.updateMatrixWorld(true);
        // The trophy goes round with the hand that holds it.
        if (id === "nagel") { const { position, quaternion } = live.object, foot = winner.group.position; turn.setFromAxisAngle(up, yaw); position.sub(foot).applyQuaternion(turn).add(foot); quaternion.premultiply(turn); }
      }
      if (!large) winner.group.position.z += away; else if (ms < delay) winner.group.position.z = T.MathUtils.lerp(away, winner.group.position.z, smooth(ms / delay));
    },
    warm(camera) { const ms = waiting.shift(); if (ms !== undefined) show(ms / 1000, 0, camera); return ms !== undefined; },
    rest() { if (plan) plan.from = 0; live.update(0); scene.visible = false; },
    dispose() { live.dispose(); scene.removeFromParent(); lights.forEach(l => l.dispose()); }
  };
}

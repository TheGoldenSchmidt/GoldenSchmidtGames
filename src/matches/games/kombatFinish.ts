import * as T from "three";
import nail from "../../figures/combatPilot4.json";
import mili from "../../figures/combatPilotMili.json";
import { GK, type FatalityId } from "../../../shared/matches/goldenKombat";
import { createFatality, type PairSpec } from "../../three/fatality";
import { createFireKiss } from "../../three/fireKiss";
import { shadowMaw, statueFinish } from "../../three/finisherEffects";
import { FINISHERS, isStaged, stiffens, type StagedFatality } from "../../three/finishScene";
import { owner, type Effect } from "../../three/impactEffects";
import type { BurnSpec } from "../../three/miliScene";
import { pairFit } from "../../three/pairFit";
import type { FigureId } from "../../three/riggedFigure";
import type { Body } from "../../three/bodySolver";
import { CLIPS, wayOf } from "./kombatMotion";

/**
 * The fatalities two clips and their effects play (createFatality, createFireKiss). They are built in a frame of their
 * own: the winner at the origin looking along +Z, the loser `distance` away; kombatWorld.ts turns the camera instead.
 * Measuring two bodies takes a while, so kombatWorld.ts builds them before the fight and keeps them hidden until then.
 */
export interface FinishActor { figure: FigureId; group: T.Object3D; height: number; /** Puts a clip at a phase. */ show(clip: string, phase: number): void; has(clip: string): boolean; solid(on: boolean): Body | undefined }
export interface Finish { id: FatalityId; distance: number; /** The clips start this long after the scene (ms). */ delay: number; /** Poses both and moves the effects; `ms` of the scene, `face` the winner's side. */ update(ms: number, face: 1 | -1): void; /** Back to the untouched figures, nothing shown. */ rest(): void; lights: T.PointLight[]; dispose(): void }

const NAIL_DELAY = 380, HEAP = 1.3;
/** The clips end facing the camera of a winner who looks right; for the other side the figure turns on over this span (s). */
const TURN_ON = .55;
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

export function createFinish(id: FatalityId, parent: T.Object3D, winner: FinishActor, loser: FinishActor, calm: boolean): Finish | undefined {
  const spec = (id === "nagel" ? nail.pairs[0] : id === "luftkuss" ? mili.pairs[0] : undefined) as unknown as (PairSpec & BurnSpec) | undefined;
  if (!spec || !winner.has(spec.attacker) || !loser.has(spec.victim)) return undefined;
  const strike = CLIPS.get(spec.attacker), fall = CLIPS.get(spec.victim), seconds = id === "nagel" ? strike!.ms / 1000 : 6.8, length = seconds + (id === "nagel" ? 0 : HEAP);
  const scene = new T.Group(); scene.name = `Fatality ${id}`; parent.add(scene);
  let sink = 1, fit: (t: number) => number = () => 0, effect: Effect | undefined;
  const pose = (t: number) => {
    const k = Math.min(1, Math.max(0, t / seconds)), a = strike ? wayOf(strike, k) : [0, 0], b = fall ? wayOf(fall, k) : [0, 0];
    winner.group.rotation.set(0, 0, 0); loser.group.rotation.set(0, Math.PI, 0);
    winner.group.position.set(0, a[1], a[0] + fit(t)); loser.group.position.set(0, b[1] < 0 ? b[1] * sink : b[1], spec.distance - b[0]);
    winner.show(spec.attacker, Math.min(.9999, k)); loser.show(spec.victim, Math.min(.9999, k));
  };
  const sample = (t: number) => { pose(t); winner.group.updateMatrixWorld(true); loser.group.updateMatrixWorld(true); };
  if (id === "nagel") {
    // Depths are meant for one hip height; the blows set the winner's distance for this pair of bodies.
    sample((spec.holes.at(-1)! + 200) / 1000); const hips = loser.group.getObjectByName("Hips") ?? loser.group.getObjectByName("pelvis");
    if (hips) sink = (hips.getWorldPosition(new T.Vector3()).y - loser.group.position.y) / spec.hipHeight;
    const a = winner.solid(true), b = loser.solid(true);
    if (a && b) { let shift = 0; fit = () => shift; const found = pairFit(a, b, new T.Vector3(0, 0, 1), length, spec.contacts, (t, by) => { shift = by; sample(t); a.read(); b.read(); }); fit = found.at; }
    winner.solid(false); loser.solid(false);
    effect = createFatality(scene, winner.group, { group: loser.group, id: loser.figure }, spec, sample, calm);
  } else effect = createFireKiss(scene, winner.group, loser.group, loser.height, spec, length, sample, calm);
  if (!effect) { scene.removeFromParent(); return undefined; }
  const live = effect, lights: T.PointLight[] = []; scene.traverse(o => { if ((o as T.PointLight).isPointLight) lights.push(o as T.PointLight); }); lights.forEach(l => l.removeFromParent());
  const turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), delay = id === "nagel" ? NAIL_DELAY : 0, from = (id === "nagel" ? spec.headCaught : spec.collapse + 300) / 1000;
  // Where the winner's chest looks in the end, read from the shoulders.
  sample(length); const shoulder = (side: "L" | "R") => winner.group.getObjectByName(`UpperArm${side}`) ?? winner.group.getObjectByName(`upperarm_${side.toLowerCase()}`), left = shoulder("L"), right = shoulder("R");
  let end = 0; if (left && right) { const a = left.getWorldPosition(new T.Vector3()).sub(right.getWorldPosition(new T.Vector3())).cross(up); end = Math.atan2(a.x, a.z); }
  scene.visible = false;
  return {
    id, distance: spec.distance, delay, lights,
    update(ms, face) {
      const t = Math.min(length, Math.max(0, (ms - delay) / 1000)), yaw = face < 0 ? -2 * end * smooth((t - from) / TURN_ON) : 0; scene.visible = true; sample(t); live.update(t);
      if (!yaw) return;
      winner.group.rotation.y = yaw; winner.group.updateMatrixWorld(true);
      // The trophy goes round with the hand that holds it.
      if (id === "nagel") { const { position, quaternion } = live.object, foot = winner.group.position; turn.setFromAxisAngle(up, yaw); position.sub(foot).applyQuaternion(turn).add(foot); quaternion.premultiply(turn); }
    },
    rest() { live.update(0); scene.visible = false; },
    dispose() { live.dispose(); scene.removeFromParent(); lights.forEach(l => l.dispose()); }
  };
}

/**
 * Goldene Statue and Schattenschlund: both figures play on as in the fight (kombatWorld.ts), these are only the effects
 * around them, the same as in the pilot's preview. Laid out with the winner at the origin looking along +Z and the camera
 * on the -X side, set down at the loser's place, wherever the winner stands.
 */
export interface StagedFinish {
  place(loserX: number, face: 1 | -1): void;
  /** `t`: seconds of the scene, `camera` in the world; after both figures are posed. */
  update(t: number, camera: T.Vector3): void;
  /** Shows the next moment that brings something new on screen, to be drawn once before the fight; false when all were. */
  warm(camera: T.Vector3): boolean;
  rest(): void; dispose(): void;
}
export function createStagedFinish(id: FatalityId, parent: T.Object3D, winner: FinishActor, loser: FinishActor, calm: boolean): StagedFinish | undefined {
  if (!isStaged(id) || !winner.has(FINISHERS[id].clip)) return undefined;
  const { at, hit, end, clip, takes } = FINISHERS[id], own = owner(), frame = new T.Group(), eye = new T.Vector3(); frame.name = `Fatality ${id}`; parent.add(frame);
  const sample = (t: number) => {
    winner.group.position.set(0, 0, 0); winner.group.rotation.set(0, 0, 0); loser.group.position.set(0, 0, at); loser.group.rotation.set(0, Math.PI, 0);
    winner.show(clip, Math.min(.9999, t / takes)); loser.show("dizzy", stiffens(t)); winner.group.updateMatrixWorld(true); loser.group.updateMatrixWorld(true);
  };
  const make: Record<StagedFatality, typeof statueFinish> = { statue: statueFinish, schlund: shadowMaw };
  const parts = make[id]({ own, object: frame, calm, figure: winner.group, foe: loser.group, live: true, sample, scene: { cast: 0, hit, end, length: GK.fatalityMs / 1000, from: 0, to: at, foe: { at, way: () => [0, 0], clips: [] } } });
  // The gold on the loser hangs on the figure, not on the frame.
  const skins: T.Object3D[] = []; loser.group.traverse(o => { if (o.userData.gilding && o.visible) skins.push(o); });
  const show = (on: boolean) => { frame.visible = on; for (const s of skins) s.visible = on; };
  const update = (t: number, camera: T.Vector3) => { show(true); frame.worldToLocal(eye.copy(camera)); for (const part of parts) part(t, eye); frame.updateMatrixWorld(true); };
  const waiting = [.6, hit + .3, end - .1, end + .15]; show(false);
  return {
    update, rest() { show(false); },
    place(x, face) { frame.position.set(x - face * at, 0, 0); frame.rotation.y = face * Math.PI / 2; frame.scale.x = face; frame.updateMatrixWorld(true); },
    warm(camera) { const t = waiting.shift(); if (t !== undefined) update(t, camera); return t !== undefined; },
    dispose() { frame.removeFromParent(); own.dispose(); }
  };
}

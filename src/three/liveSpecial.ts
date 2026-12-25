import * as T from "three";
import { LIVE_SCENES, type LiveId, type SpecialRun } from "../matches/games/kombatSpecials";
import { owner } from "./impactEffects";
import { goldHammer, shadowMoon } from "./slamEffects";
import { chainHook, goldBind, goldDive, goldStatue, portKick, shadowGeyser } from "./specialEffects";
import { goldCoin, goldCrown, goldShield, shadowBlade, shadowSlide, shadowStep } from "./specialEffectsBase";
import { bits, flash, glow, GOLD, GOLD_LIGHT, VIOLET, VIOLET_LIGHT, type Fight, type Part, type Stage } from "./specialParts";

/**
 * The effects of the special attacks in a running fight: the same as in the pilot's preview, but tied to the figures and
 * shots of the game. kombatSpecials.ts reads from the rules where an attack stands; tails and chains follow the bones as
 * they really move. Every effect is built once per fighter before the fight and hidden until its attack comes.
 */
const MAKE: Readonly<Record<LiveId, (stage: Stage) => Part[]>> = { goldCoin, goldBind, goldStatue, goldShield, goldCrown, goldDive, goldHammer, shadowBlade, chainHook, shadowGeyser, shadowStep, shadowSlide, portKick, shadowMoon };

export interface LiveSpecial {
  /** After the figures are posed; `camera` in the world. */
  update(run: SpecialRun, camera: T.Vector3): void;
  /** Shows the next moment that brings something new on screen, to be drawn once before the fight; false when all were. */
  warm(x: number, camera: T.Vector3): boolean;
  rest(): void; dispose(): void;
}
/** `pose` puts the attacker into the clip of this attack at a moment (s); `guard`: the stance of the golden guardian. */
export function createLiveSpecial(id: LiveId, parent: T.Object3D, figure: T.Object3D, pose: (t: number) => void, guard: T.AnimationClip | undefined, calm: boolean): LiveSpecial {
  const plan = LIVE_SCENES[id], own = owner(), frame = new T.Group(), eye = new T.Vector3(); frame.name = `Spezial ${id}`; parent.add(frame);
  const fight: Fight = { on: false, far: plan.foe?.at ?? 1, mark: 1, caught: true, lift: 0, flown: 0, before: [], fresh: [] }, foe = plan.foe;
  // The chain ends where the hook really is; everything else stands at its place of the plan.
  const scene = foe ? { ...plan, foe: { ...foe, way: (): [number, number] => [id === "chainHook" ? fight.far - foe.at : 0, 0] } } : plan;
  const sample = (t: number) => { const [z, y] = plan.way?.(Math.max(0, t)) ?? [0, 0]; figure.position.set(0, y, z); figure.rotation.set(0, 0, 0); pose(Math.max(0, t)); figure.updateMatrixWorld(true); };
  const parts = MAKE[id]({ own, object: frame, scene, figure, guard, sample, calm, fight }); fight.on = true;
  const place = (x: number, y: number, face: number, scale: number, along: number, up: number) => { frame.position.set(x - face * scale * along, y - scale * up, 0); frame.rotation.y = face * Math.PI / 2; frame.scale.set(face * scale, scale, scale); frame.updateMatrixWorld(true); };
  const draw = (t: number, camera: T.Vector3) => { frame.visible = true; for (const f of fight.before) f(t); frame.worldToLocal(eye.copy(camera)); for (const part of parts) part(t, eye); frame.updateMatrixWorld(true); };
  const fresh = () => { for (const f of fight.fresh) f(); };
  const waiting = [...new Set([plan.cast * .6, plan.cast + .06, plan.hit + .06, plan.end + .05])].filter(t => t > 0 && t < plan.length).sort((a, b) => a - b);
  let key: number | undefined; frame.visible = false;
  return {
    update(run, camera) {
      if (run.key !== key) { key = run.key; fresh(); }
      fight.far = run.far; fight.mark = run.mark; fight.caught = run.caught; fight.lift = run.lift / run.scale; fight.flown = run.flown;
      place(run.x, run.y, run.face, run.scale, run.along, run.up); draw(run.t, camera);
    },
    warm(x, camera) { const t = waiting.shift(); if (t === undefined) { fresh(); return false; } fight.far = foe?.at ?? 1; fight.caught = true; place(x, 0, 1, 1, plan.foe && plan.foe.at > 9 ? plan.foe.at : 0, 0); draw(t, camera); return true; },
    rest() { frame.visible = false; key = undefined; },
    dispose() { frame.removeFromParent(); own.dispose(); }
  };
}

/** Where the body of an attack meets the opponent: light and splinters in the colour of the faction. */
export function createBurst(faction: "garde" | "schatten", parent: T.Object3D, calm: boolean) {
  const own = owner(), object = new T.Group(), at = new T.Vector3(0, 0, .35), dark = faction === "schatten"; object.name = `Einschlag ${faction}`; object.visible = false; parent.add(object);
  const stage = { own, object, calm }, parts = [flash(stage, 0, at, dark ? VIOLET : GOLD, 1.35, .18), bits(stage, { t: 0, at, count: 26, speed: 2.3, up: .5, life: .4, size: .027, along: new T.Vector3(1.3, .2, 0), look: glow(own, dark ? VIOLET_LIGHT : GOLD_LIGHT), long: 5, seed: 191 })];
  return {
    /** `t` seconds after the blow at (x, y); it flies on to `face`. */
    update(x: number, y: number, face: number, t: number) { object.visible = t < .7; object.position.set(x, y, 0); object.scale.x = face; object.updateMatrixWorld(true); for (const part of parts) part(t); },
    rest() { object.visible = false; },
    dispose() { object.removeFromParent(); own.dispose(); }
  };
}

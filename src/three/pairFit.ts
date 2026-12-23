import * as T from "three";
import type { Body, SolidName } from "./bodySolver";

/**
 * Distance of two fighters for a scene both act in (a fatality, a combo): the clips are drawn for one pair of bodies,
 * every other pair is taller, wider or shorter in the arm. The first figure stands so that its blows land where they
 * should, and never so close that heads and trunks overlap. All measured once on the bodies as they are; the solver
 * (bodySolver.ts) then only has arms and legs left to do.
 */
export interface PairContact {
  /** Time of the blow (ms) and the hands that deal it. */
  ms: number; hands: "L" | "R" | "both";
  /** Where it lands: the hands stop at the surface of this part, or stand over its middle. */
  part: "torso" | "head"; how: "touch" | "over";
  /** The hands stay on the target for a moment (a hammer blow) instead of passing through (a swing). */
  rest?: boolean;
}
/** A blow from above rests on its target this long before the hands let go again (s). */
const REST = .2, RISE = 1 / 30, LEAVE = .14;
/** For `solveTrack`: hands that strike from above come to lie on top of the head, however tall it stands and whatever crowns it. */
export function pairAim(a: Body, b: Body, contacts: readonly PairContact[]) {
  const over = contacts.filter(c => c.how === "over" && c.rest), place = new T.Vector3();
  return (t: number) => {
    for (const c of over) {
      const from = t - c.ms / 1000, weight = T.MathUtils.smoothstep(from, -RISE, 0) * (1 - T.MathUtils.smoothstep(from, REST, REST + LEAVE)); if (weight <= 0) continue;
      const arms = a.limbs.filter(l => l.kind === "arm" && (c.hands === "both" || l.side === c.hands)), top = Math.max(...b.core.filter(p => p.part === c.part).map(p => p.at.y));
      const low = Math.min(...arms.flatMap(l => l.probes.filter(p => p.s >= 2).map(p => p.at.y))), way = T.MathUtils.clamp(top - low, -.35, .35) * weight;
      for (const l of arms) a.reach(l, place.copy(l.pose[2]).setY(l.pose[2].y + way));
    }
  };
}

/** For `solveTrack`: a grip from `from` to `release` (s). Hands of `a` close on the upper arms of `b`, whose hands clutch the gripping forearms. */
export function gripAim(a: Body, b: Body, from: number, release: number) {
  const place = new T.Vector3(), way = new T.Vector3(), arm = (body: Body, side: string) => body.limbs.find(l => l.kind === "arm" && l.side === side);
  const hold = (body: Body, side: string, on: Body, at: number, weight: number) => {
    // Face to face, the left hand meets the right arm.
    const l = arm(body, side), o = arm(on, side === "L" ? "R" : "L"); if (!l || !o) return;
    place.lerpVectors(o.now[at], o.now[at + 1], .5).lerp(way.copy(l.pose[2]), 1 - weight); body.reach(l, place);
  };
  return (t: number) => {
    const weight = T.MathUtils.smoothstep(t, from - .07, from) * (1 - T.MathUtils.smoothstep(t, release - .02, release + .07)); if (weight <= 0) return;
    for (const side of ["L", "R"]) { hold(a, side, b, 0, weight); hold(b, side, a, 1, weight); }
  };
}

/** Frames per second at which the scene is measured. */
const FPS = 30;
/** A blow presses this far into the surface (m); the solver takes it back to the skin. */
const PRESS = .006;

/**
 * Shift of figure `a` along `axis` (from `a` to `b`) over the scene. `sample(t, shift)` poses both figures at `t`
 * seconds with `a` moved by `shift` and hands both bodies the pose.
 */
export function pairFit(a: Body, b: Body, axis: T.Vector3, length: number, contacts: readonly PairContact[], sample: (t: number, shift: number) => void) {
  const p = new T.Vector3(), n = Math.ceil(length * FPS), base = new Float32Array(n + 1);
  const keys = contacts.map(c => {
    const t = c.ms / 1000, probes = a.limbs.filter(l => l.kind === "arm" && (c.hands === "both" || l.side === c.hands)).flatMap(l => l.probes.filter(q => q.s >= 2)), solid = b.solids.get(c.part as SolidName);
    sample(t, 0); if (!solid || !probes.length) return { t, z: 0 };
    if (c.how === "over") { const middle = probes.reduce((sum, q) => sum + q.at.dot(axis), 0) / probes.length; return { t, z: solid.mid.dot(axis) - middle }; }
    const press = (z: number) => probes.reduce((most, q) => Math.max(most, solid.depth(p.copy(q.at).addScaledVector(axis, z))), -1);
    // From afar towards the target until the fist arrives, then to the millimetre.
    let far = -.5; while (far < .5 && press(far) < PRESS) far += .02;
    if (far >= .5) return { t, z: 0 };
    let near = far; far -= .02; for (let i = 0; i < 5; i++) { const mid = (far + near) / 2; if (press(mid) < PRESS) far = mid; else near = mid; }
    return { t, z: near };
  });
  const HOLD = .1, plan = (t: number) => {
    if (!keys.length) return 0;
    let i = 0; while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
    const from = keys[i], to = keys[i + 1]; if (t <= from.t || !to) return from.z;
    return T.MathUtils.lerp(from.z, to.z, T.MathUtils.smoothstep(t, from.t + HOLD, to.t - HOLD / 2));
  };
  const need = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) { base[i] = plan(i / FPS); sample(i / FPS, base[i]); need[i] = a.apart(b, axis); }
  // Widest need of the neighbours, then smoothed: the figure gives way before it is pushed and never jerks. Not across
  // the moment a fist arrives: who had to hold back before it lunges the rest of the way with the blow.
  const R = 3, hits = contacts.filter(c => c.how === "touch").map(c => Math.round(c.ms / 1000 * FPS)), part = need.map((_, i) => hits.filter(h => h <= i).length);
  const near = (i: number, k: number) => { const j = Math.min(n, Math.max(0, i + k)); return part[j] === part[i] ? j : i; };
  const wide = need.map((_, i) => { let most = 0; for (let k = -R; k <= R; k++) most = Math.max(most, need[near(i, k)]); return most; });
  const shift = base.map((z, i) => { let sum = 0, all = 0; for (let k = -R; k <= R; k++) { const w = R + 1 - Math.abs(k); sum += w * wide[near(i, k)]; all += w; } return z - sum / all; });
  return {
    keys, need,
    at(t: number) { const f = Math.min(n, Math.max(0, t * FPS)), i = Math.floor(f); return shift[i] + (shift[Math.min(n, i + 1)] - shift[i]) * (f - i); }
  };
}

import * as T from "three";
import { comet, crater, drops, randomFrom, type Drop, type Effect, type Fluid } from "./impactEffects";
import type { PairContact } from "./pairFit";
import type { FigureId } from "./riggedFigure";
import { severHead } from "./severedHead";

/**
 * Plays what two clips cannot: the ground that breaks under the blows, the head that leaves the loser and lands in the
 * winner's hand. The clips carry the bodies, the catalogue (src/figures/combatPilot4.json, `pairs`) the moments.
 * A function of the timeline position throughout.
 */
export interface PairSpec {
  id: string; name: string; attacker: string; victim: string; note?: string;
  /** Between the fighters' starting points (m); hip height of the loser the depths in its path are meant for. */
  distance: number; hipHeight: number;
  /** The winner's blows: his distance is set by them for every pair of bodies (pairFit.ts). */
  contacts: PairContact[];
  /** ms: the ground breaks (again), the head comes off, the head is caught; the catching hand. */
  holes: number[]; headOff: number; headCaught: number; hand: "L" | "R";
}
const BLOOD: Fluid = { color: 0xa30d14 };
/** Not everyone bleeds: molten gold in Krösus, oil in the robot, slime in the monster. */
const FLUIDS: Partial<Record<FigureId, Fluid>> = { lab_kroesus: { color: 0xff7a10, glow: 0xff4a00 }, rig_bolt: { color: 0x14161c }, rig_glubschi: { color: 0x59c83a, glow: 0x123d08 } };
export const fluidOf = (id: FigureId) => FLUIDS[id] ?? BLOOD;

export const place = (o: T.Object3D | undefined, out: T.Vector3) => o ? out.setFromMatrixPosition(o.matrixWorld) : out;
export const find = (o: T.Object3D, ...names: string[]) => names.map(n => o.getObjectByName(n)).find(Boolean);

/** `sample` poses both figures at a timeline position (s) and updates their world matrices. `towards`: where the trophy looks (the camera's side). */
export function createFatality(scene: T.Object3D, attacker: T.Object3D, victim: { group: T.Object3D; id: FigureId }, spec: PairSpec, sample: (t: number) => void, calm: boolean): Effect | undefined {
  const off = spec.headOff / 1000, caught = spec.headCaught / 1000, fluid = fluidOf(victim.id), effects: Effect[] = [];
  const hand = find(attacker, `Hand${spec.hand}`, `hand_${spec.hand.toLowerCase()}`), fingers = find(attacker, `Fingers${spec.hand}`, `middle_01_${spec.hand.toLowerCase()}`);
  const headName = "Head", neckName = victim.group.getObjectByName("Neck") ? "Neck" : "neck_01";
  sample(0);
  const head = severHead(victim.group, headName, neckName, fluid.color, fluid.glow ?? 0), bone = victim.group.getObjectByName(headName), neck = victim.group.getObjectByName(neckName);
  if (!head || !bone || !hand || !neck) return undefined;
  scene.add(head.group);

  // Flight: from the blow to the hand, with a turn or two on the way; upright and facing the audience (-X) at the end.
  sample(off);
  const start = head.middle.clone().applyMatrix4(bone.matrixWorld), scale = bone.matrixWorld.getMaxScaleOnAxis(), q0 = bone.getWorldQuaternion(new T.Quaternion());
  const stumpAt = place(neck, new T.Vector3()).clone();
  const q1 = new T.Quaternion().setFromEuler(new T.Euler(.06, -Math.PI / 2, 0, "YXZ")).multiply(head.upright);
  /** From the palm to the middle of the head: the cut of the neck rests in the hand. */
  const lift = head.middle.clone().sub(head.neck).multiplyScalar(scale).applyQuaternion(q1);
  const palm = (out: T.Vector3) => { place(hand, out); if (fingers) out.lerp(place(fingers, tmp), .75); return out; };
  const tmp = new T.Vector3(), held = new T.Vector3(), spinAxis = new T.Vector3(1, 0, 0);
  sample(caught);
  const end = palm(new T.Vector3()).clone().add(lift), span = caught - off, rise = (end.y - start.y) / span + 9.81 / 2 * span;
  const fly = (t: number, out: T.Vector3) => { const k = T.MathUtils.clamp(t - off, 0, span); return out.copy(start).lerp(end, k / span).setY(start.y + rise * k - 9.81 / 2 * k * k); };
  const roll = new T.Quaternion();
  const turn = (t: number, out: T.Quaternion) => { const u = T.MathUtils.clamp((t - off) / span, 0, 1); return out.slerpQuaternions(q0, q1, T.MathUtils.smoothstep(u, .1, 1)).premultiply(roll.setFromAxisAngle(spinAxis, (1 - (1 - u) ** 1.3) * -Math.PI * 4)); };

  // The ground gives way under the loser, wider the second time.
  sample(0);
  const under = victim.group.position.clone();
  spec.holes.forEach((ms, i) => effects.push(crater({ t: ms / 1000, x: 0, z: under.z, size: .30 + .10 * i, hole: true }, 11 + i, calm)));

  // Drops: a splash at the blow, a fountain from the neck that dies down, a trail behind the head, a drip from the trophy.
  const random = randomFrom(77), list: Drop[] = [], many = calm ? .35 : 1, around = (n: number) => (random() - .5) * n;
  for (let i = 0; i < 64 * many; i++) list.push({ t: off + random() * .03, from: stumpAt.clone().add(new T.Vector3(around(.08), .08 + around(.08), around(.08))), v: new T.Vector3(-1.2 * random() + around(1.6), 1.2 + 2.6 * random(), .8 + around(2.6)), size: .006 + .012 * random() });
  const beats = Math.round(170 * many), spot = new T.Vector3(), aim = new T.Vector3();
  for (let i = 0; i < beats; i++) {
    const u = i / beats, t = off + .03 + 1.25 * u + random() * .02, pulse = .55 + .45 * Math.max(0, Math.sin((t - off) * 15));
    sample(t); place(neck, spot); aim.setFromMatrixColumn(neck.matrixWorld, 1).normalize();
    // Out along the neck: the bone's axis towards the head's place, whichever way the rig names it.
    place(bone, tmp).sub(spot).normalize(); if (tmp.lengthSq() > .5) aim.copy(tmp);
    list.push({ t, from: spot.clone().addScaledVector(aim, .07), v: aim.clone().multiplyScalar((2.9 * (1 - u) ** .8 + .5) * pulse).add(new T.Vector3(around(.55), around(.4), around(.55))), size: .006 + .010 * random() });
  }
  for (let i = 0; i < 34 * many; i++) { const t = off + .02 + span * (i + random()) / (34 * many); fly(t, spot); list.push({ t, from: spot.clone(), v: new T.Vector3(around(.8), .4 + around(.8), around(.8)), size: .006 + .008 * random() }); }
  const drips = Math.round(16 * many), until = caught + .55;
  for (let i = 0; i < drips; i++) { const t = caught + .03 + (until - caught) * i / drips; sample(t); palm(spot); list.push({ t, from: spot.clone().add(new T.Vector3(around(.06), -.01, around(.06))), v: new T.Vector3(around(.3), 0, around(.3)), size: .006 + .006 * random() }); }
  // The first uppercut and the hammers already cost a little.
  for (const [ms, n] of [[267, 12], ...spec.holes.map(ms => [ms, 9])]) { sample(ms / 1000); place(bone, spot); for (let i = 0; i < n * many; i++) list.push({ t: ms / 1000, from: spot.clone(), v: new T.Vector3(around(2), 1 + 1.8 * random(), around(2)), size: .007 + .009 * random() }); }
  effects.push(drops(list, fluid));

  for (const e of effects) scene.add(e.object);
  return {
    object: head.group,
    /** Call after both figures stand in their pose for `t`. */
    update(t) {
      const parted = t >= off; head.set(parted);
      if (parted) {
        if (t < caught) { fly(t, head.group.position); turn(t, head.group.quaternion); }
        else { head.group.position.copy(palm(held)).add(lift); head.group.quaternion.copy(q1); }
        head.group.scale.setScalar(scale);
      }
      for (const e of effects) e.update(t);
    },
    dispose() { head.dispose(); for (const e of effects) e.dispose(); }
  };
}

/** Effects of a special attack that breaks the ground: fire behind the falling fists, a crater where they land (`contact`, s). */
export function createSlam(scene: T.Object3D, figure: T.Object3D, contact: number, sample: (t: number) => void, calm: boolean): Effect {
  const hands = [find(figure, "HandL", "hand_l"), find(figure, "HandR", "hand_r")], a = new T.Vector3(), b = new T.Vector3();
  const fists = (out: T.Vector3) => out.copy(place(hands[0], a)).add(place(hands[1], b)).multiplyScalar(.5);
  // The fists' way, sampled once.
  const from = contact - .11, steps = 40, way = Array.from({ length: steps + 1 }, (_, i) => { sample(from + (contact - from) * i / steps); return fists(new T.Vector3()).clone(); });
  const landing = way.at(-1)!, path = (t: number, out: T.Vector3) => { const f = T.MathUtils.clamp((t - from) / (contact - from), 0, 1) * steps, i = Math.min(steps - 1, Math.floor(f)); out.copy(way[i]).lerp(way[i + 1], f - i); };
  const effects = [crater({ t: contact, x: landing.x, z: landing.z, size: .46 }, 5, calm), ...(calm ? [] : [comet(path, from, contact, .15)])];
  const object = new T.Group(); for (const e of effects) object.add(e.object); scene.add(object);
  return { object, update(t) { for (const e of effects) e.update(t); }, dispose() { for (const e of effects) e.dispose(); object.removeFromParent(); } };
}

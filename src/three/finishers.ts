import * as T from "three";
import type { SolidName } from "./bodySolver";
import { PIECES, SOLIDS, dismember, type Dismembered, type Piece } from "./dismember";
import { find, fluidOf } from "./fatality";
import { gallowsScene } from "./gallowsFinish";
import { goldPourScene } from "./goldPourFinish";
import { CLUB, HAMMER, bone, palmOf, type WeaponSpec } from "./gore";
import { owner, randomFrom, type Effect, type Fluid } from "./impactEffects";
import type { PairContact } from "./pairFit";
import type { FigureId } from "./riggedFigure";
import { clamp, lerp, smooth, type Own, type Part, type Stage } from "./specialParts";

/**
 * Fatalities for two figures with props and bodies that come apart: the gallows of the Schattenklan and the molten gold
 * of the Goldene Garde. The clips carry the bodies, the catalogue (src/figures/combatPilot9.json, `scenes`) the moments;
 * here stands who hangs where, how far apart both stand and which scene is drawn. All of it follows the timeline.
 */
export interface FinishSpec {
  id: string; name: string; attacker: string; victim: string;
  /** Between the starting points (m). */
  distance: number; contacts: PairContact[];
  /** ms: moments of the scene, the winner's blows, what comes off when (`rest`: all that is left). */
  moments: Record<string, number>; blows: number[]; cuts: { at: number; parts: string[] }[];
  /** The body at the rope: [ms, degrees away from the winner, "out" at a turning point]. */
  swing?: (number | string)[][]; weapon: WeaponSpec;
}
export interface FinishBody { id: FigureId; group: T.Object3D }
/** Parts of the body that are off at `ms`. */
const offAt = (spec: FinishSpec, ms: number) => spec.cuts.filter(c => ms >= c.at).flatMap(c => piecesOf(spec, c.at));
function piecesOf(spec: FinishSpec, at: number): Piece[] {
  const own = spec.cuts.filter(c => c.at === at).flatMap(c => c.parts); if (!own.includes("rest")) return own as Piece[];
  const before = spec.cuts.filter(c => c.at < at).flatMap(c => c.parts); return PIECES.filter(p => !before.includes(p));
}
/** Solids that no limb has to avoid any more. */
export function goneSolids(spec: FinishSpec, t: number, gone: Set<SolidName>) { gone.clear(); for (const p of offAt(spec, t * 1000)) for (const s of SOLIDS[p]) if (s !== "torso" || t * 1000 >= spec.blows[spec.id === "gallows" ? 3 : 1]) gone.add(s); }

export interface Rope { hook: T.Vector3; /** Neck where the noose lies, now. */ neck: T.Vector3; /** Turn of the hanging body against the standing one, now. */ turn: T.Quaternion; angle(t: number): number; at(t: number, out: T.Vector3): T.Vector3; /** Between neck and hook with the body at rest (m). */ long: number }
export interface FinishPlan {
  /** Hangs the loser on the rope; call after both figures are posed. */
  place(t: number): void;
  /** Way of the winner (m) on top of his clip; `own` is what the bodies and the first punch ask for. */
  way(t: number, own: number): number;
  /** Measures `way`; call once with `place` at work. */
  fit(): void;
  goals: { t: number; goal: T.Vector3 }[]; rope?: Rope;
  /** In a fight the winner may start further off than the scene is laid out for (m, negative); he does until he goes down into his shadow. */
  from: number;
}

/** `sample` poses both figures at a time (s), with `place` and `way` once these are at work. */
export function planFinish(spec: FinishSpec, winner: FinishBody, loser: FinishBody, sample: (t: number) => void, calm: boolean): FinishPlan {
  const palmR = palmOf(winner.group, "R"), palmL = palmOf(winner.group, "L"), a = new T.Vector3(), b = new T.Vector3(), goals: FinishPlan["goals"] = [], sec = (k: string) => spec.moments[k] / 1000;
  const hips = bone(loser.group, "Hips", "pelvis"), chest = bone(loser.group, "UpperChest", "spine_03", "Chest"), neck = bone(loser.group, "Neck", "neck_01"), head = bone(loser.group, "Head");
  const grip = (both: boolean) => { palmR(a); return both ? a.lerp(palmL(b), .5) : a; }, held = (t: number) => spec.weapon.both.some(([on, off]) => t * 1000 >= on && t * 1000 < off);
  if (spec.id === "gallows") {
    const [noose, hoist] = [sec("noose"), sec("hoist")], base = loser.group.quaternion.clone(), neckBone = find(loser.group, "Neck", "neck_01")!, X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), q = new T.Quaternion();
    sample(noose); const stand = neck().lerp(head(), .42), local = neckBone.worldToLocal(stand.clone()), LIFT = .45, long = .52, hook = new T.Vector3(0, stand.y + LIFT + long, stand.z), swing = spec.swing!;
    const angle = (t: number) => {
      const ms = t * 1000; if (ms <= Number(swing[0][0])) return 0; let i = 0; while (i + 2 < swing.length && Number(swing[i + 1][0]) <= ms) i++;
      const from = swing[i], to = swing[i + 1], u = clamp((ms - Number(from[0])) / (Number(to[0]) - Number(from[0])), 0, 1), out = from[2] === "out", stop = to[2] === "out";
      const k = out && stop ? (1 - Math.cos(u * Math.PI)) / 2 : stop ? Math.sin(u * Math.PI / 2) : out ? 1 - Math.cos(u * Math.PI / 2) : u;
      return T.MathUtils.degToRad(lerp(Number(from[1]), Number(to[1]), k)) * (calm ? .5 : 1);
    };
    // The first blow leaves the resting body at full speed.
    const rope: Rope = { hook, neck: stand.clone(), turn: new T.Quaternion(), angle, long, at(t, out) { const w = angle(t); return out.set(0, hook.y - long * Math.cos(w), hook.z + long * Math.sin(w)); } };
    let shift = 0; const emerge = sec("emerge");
    const plan: FinishPlan = {
      goals, rope, from: 0,
      place(t) {
        const { group } = loser, lift = group.position.y; group.quaternion.copy(base); group.updateMatrixWorld(true);
        if (t < hoist) { rope.turn.identity(); rope.neck.copy(neckBone.localToWorld(a.copy(local))); return; }
        const w = angle(t), far = long + LIFT - lift, k = smooth(t, hoist, hoist + .16), turned = (calm ? .4 : 1) * .22 * Math.sin((t - hoist) * 1.7) * smooth(t, hoist, hoist + 1);
        rope.turn.setFromAxisAngle(X, -angle(t - .035) * 1.12).multiply(q.setFromAxisAngle(Y, turned)); group.quaternion.premultiply(rope.turn); group.updateMatrixWorld(true);
        neckBone.localToWorld(b.copy(local)); a.set(0, hook.y - far * Math.cos(w), hook.z + far * Math.sin(w)); group.position.addScaledVector(b.sub(a), -k); group.updateMatrixWorld(true);
        neckBone.localToWorld(rope.neck.copy(local));
      },
      way: (t, own) => t < emerge ? own + plan.from : shift,
      fit() {
        const parts = [.35, .15, .8, .45]; let sum = 0;
        spec.blows.forEach((ms, i) => { const t = ms / 1000; sample(t); const goal = hips().lerp(chest(), parts[i]); goals.push({ t, goal }); grip(held(t)); sum += goal.z - .10 - a.z - Math.sqrt(Math.max(.1, CLUB ** 2 - (goal.y - a.y) ** 2)); });
        shift = sum / spec.blows.length; for (const g of goals) g.goal.z -= .04;
      }
    };
    return plan;
  }
  let pour = 0, blow = 0, mode: "clips" | "bare" | "placed" = "clips";
  const [forge, tilt, toss, call] = ["forge", "tilt", "toss", "call"].map(sec), wrists = [bone(loser.group, "HandL", "hand_l"), bone(loser.group, "HandR", "hand_r"), bone(loser.group, "LowerArmL", "lowerarm_l"), bone(loser.group, "LowerArmR", "lowerarm_r")];
  return {
    goals, from: 0, place() { /* The loser stays where the clip puts him. */ },
    way(t, own) { if (mode !== "placed") return mode === "bare" ? 0 : own; const to = lerp(own, pour, smooth(t, forge + .1, tilt)); return lerp(to, blow, smooth(t, toss + .1, call + .3)); },
    fit() {
      // The lip of the crucible stands over the head; the hammer reaches the raised arms and the body.
      mode = "bare"; let sum = 0; for (const t of [sec("pour") + .15, sec("pour") + .5]) { sample(t); grip(true); sum += head().z - (a.z + .17); } pour = sum / 2;
      sum = 0; const [first, second] = spec.blows.map(ms => ms / 1000);
      sample(first); goals.push({ t: first, goal: wrists.reduce((s, w) => s.add(w()), new T.Vector3()).divideScalar(4) }); grip(true); sum += goals[0].goal.z - a.z - Math.sqrt(Math.max(.1, HAMMER ** 2 - (goals[0].goal.y - a.y) ** 2));
      sample(second); goals.push({ t: second, goal: hips().lerp(chest(), .75) }); grip(true); sum += goals[1].goal.z - a.z - Math.sqrt(Math.max(.1, HAMMER ** 2 - (goals[1].goal.y - a.y) ** 2)); blow = sum / 2; mode = "placed";
    }
  };
}

/** What both scenes get to work with. */
export interface Finish { spec: FinishSpec; own: Own; object: T.Group; stage: Stage; winner: FinishBody; loser: FinishBody; plan: FinishPlan; fluid: Fluid; calm: boolean; random: () => number; sec(moment: string): number; blows: number[]; /** Takes the loser apart at the moments of the scene. */ cut(skin?: (own: T.Material) => T.Material): Dismembered }

/** Draws the scene. Call `update` after both figures stand in their pose for `t`. */
export function createFinish(parent: T.Object3D, spec: FinishSpec, winner: FinishBody, loser: FinishBody, plan: FinishPlan, sample: (t: number) => void, calm: boolean): Effect {
  const own = owner(), object = new T.Group(), stage = { own, object, calm, sample, figure: winner.group, scene: undefined } as unknown as Stage; object.name = `Fatality ${spec.id}`; parent.add(object);
  const made: Finish = {
    spec, own, object, stage, winner, loser, plan, fluid: fluidOf(loser.id), calm, random: randomFrom(spec.id.length * 7919), sec: k => spec.moments[k] / 1000, blows: spec.blows.map(ms => ms / 1000),
    cut(skin) {
      const body = dismember(loser.group, [...new Set(spec.cuts.map(c => c.at))].map(at => ({ at: at / 1000, pieces: piecesOf(spec, at) })), sample, this.fluid, skin);
      for (const f of body.fragments) object.add(f.group); return own.keep(body);
    }
  };
  const parts: Part[] = spec.id === "gallows" ? gallowsScene(made) : goldPourScene(made);
  return { object, update(t, eye) { for (const p of parts) p(t, eye); }, dispose() { own.dispose(); object.removeFromParent(); } };
}

import * as T from "three";
import { SceneKit } from "./sceneKit";
import { characterKit, riggedFigure, type FigureId } from "./riggedFigure";
import { MILI_PACK, combatFile } from "./animationStyles";
import { solveTrack, type Body, type SolvedTrack } from "./bodySolver";
import { comboSpacing, type Hit, type Limb, type Spacing } from "./bodyContact";
import { createFatality, createSlam, type PairSpec } from "./fatality";
import { createFinish, goneSolids, planFinish, type FinishPlan, type FinishSpec } from "./finishers";
import { createFireKiss } from "./fireKiss";
import type { Effect } from "./impactEffects";
import { createMiliEffects, type MiliStep } from "./miliEffects";
import { framesOf, type SceneClip, type SpecialId, type SpecialScene } from "./specialScene";
import { miliScene, type BurnSpec, type GripSpec } from "./miliScene";
import { createSpecial } from "./specialEffects";
import { createUltiPreview } from "./ultiStage";
import { gripAim, pairAim, pairFit, type PairContact } from "./pairFit";

/**
 * Stage of the combat animation pilot (docs/minigames/kampfanimationen-pilot.md): the new clips
 * next to the existing ones, two combos with a reacting target. A developer preview inside the
 * figure gallery. The game packs are baked separately from the selected poses.
 */

/** Stages of the pilot: 1 the attacks of the first round, 2 movement, reactions and round end, 3 the moves that still borrow a clip, 4 a second go at three attacks, a special attack and a fatality, 5 the reworked set the games play, 6 the specials of Golden Kombat that borrow a clip, 7 the Sichelmond, 8 the specials for which the games still borrow a clip; "mili" what the opponents of The Hot Mili play, whose own clips lie on her own skeleton. */
export type PilotStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type PilotTier = PilotStage | "mili";
/** The pilot pack of a figure's skeleton and stage (next to the existing combat pack, outside the PWA cache). On Mili's stage her opponents have a pack of their own; she keeps hers on every stage. */
export const pilotFile = (id: FigureId, tier: PilotTier = 1) => id === "lab_mili" ? MILI_PACK : combatFile(id)?.replace("combat.", tier === "mili" ? "lab/mili-foe." : `lab/combat-pilot${tier === 1 ? "" : tier}.`);

/** A small, separately loaded pack contains only clips with an alternative. */
export const codexFile = (pilot: string) => pilot.replace(/\.(kit|max)\.glb$/, "-codex.$1.glb");
export function withVariants(base: T.AnimationClip[], variants: T.AnimationClip[]) {
  return base.map(c => variants.find(v => v.name === c.name) ?? c);
}

/** One figure on the stage. Its clip runs at `rate` seconds per second of the timeline; `loop` repeats it on its own length. */
export interface PilotFigure {
  id: FigureId; clip: T.AnimationClip; color: number;
  rate?: number; loop?: boolean;
  /** Position along the facing axis and direction: 1 faces +Z (to the right in the side view), -1 faces back. */
  z?: number; facing?: 1 | -1;
  /** Turns round to the other side between these times (s). */
  turn?: readonly [number, number];
  /** Way of the figure per frame of 1/30 s: along its facing and up (m), added to its place (jumps, sinking into the ground). */
  path?: readonly (readonly number[])[];
  /** Not to be seen between these times (s). */
  hidden?: readonly [number, number];
  /** Viewport: with `split`, pane 0 shows the old clip and pane 1 the new one. */
  pane?: 0 | 1;
}
export interface PilotScene {
  figures: PilotFigure[];
  /** Length of the timeline in seconds; free-running loops ignore it. */
  length: number; loops: boolean; split: boolean;
  /** What the camera frames along the facing axis: middle and width in metres. */
  center: number; width: number;
  /** Radius of the island (m) where things fly far; by default it is as wide as the picture. */
  island?: number;
  /** Course of the camera along the facing axis as [time (s), middle, width], eased in between; the floor stays as wide as `width`. `steady`: with reduced motion the camera stays on `center` and `width`. */
  view?: readonly (readonly [t: number, center: number, width: number])[]; steady?: boolean;
  /**
   * Combo target spacing: figure `target` stands on the fighting line of figure `attacker` (at 0)
   * so each hit just reaches it, and slides back after it (see comboSpacing); its `z` is the fallback.
   */
  spacing?: { attacker: number; target: number; hits: Hit[] };
  /** Height the camera keeps in view (m), or its course as [time (s), height]; default is a standing figure. */
  top?: number | [number, number][];
  /** Ground breaking, drops and the like: `pair` for a fatality of figures 0 and 1, `slam` for a blow into the ground at that time (s); `grip` for a throw: hands and arms hold each other; `special` for a special attack of figure `of` on figure `foe`, `guard` is the pose of the golden guardian, `clips` what the shadows of an ulti play; `mili` for the fire of The Hot Mili (figure 0, one attack or the steps of a combo; `foe` is whom it is meant for), `burn` for her fatality of figures 0 and 1. */
  effects?: { pair: PairSpec } | { slam: number } | { grip: GripSpec } | { special: { id: SpecialId; scene: SpecialScene; of: number; foe?: number; guard?: T.AnimationClip; clips?: T.AnimationClip[] } } | { mili: MiliStep[]; foe?: number; grip?: GripSpec } | { burn: BurnSpec } | { finish: FinishSpec };
}
export type { FinishSpec, GripSpec };
export type PilotCamera = "side" | "mirror" | "angle" | "front";
export interface PilotView { paused: boolean; speed: number; repeat: boolean; camera: PilotCamera; grid: boolean; effects: boolean; /** Bodies are solid: limbs stay out of the own and the other body (bodySolver.ts). */ solid: boolean }
export type PilotLayout = "single" | "rows" | "cols";

/**
 * A segment of a baked sequence: `clip` from its time `from`, starting at `start` of the sequence and blending in over `blend`.
 * `keys` lead through the clip instead: [time of the sequence (s), phase of the clip], as the games stretch it to a move.
 */
export interface Segment { clip: T.AnimationClip; start: number; from: number; loop?: boolean; blend: number; keys?: readonly (readonly [number, number])[] }

/**
 * Bakes clips played one after another (combo steps, target reactions) into one clip at `fps`,
 * crossfading each segment in over its `blend` like a mixer would. All clips must come from one pack.
 */
export function bakeSequence(name: string, segments: Segment[], length: number, fps = 60) {
  const n = Math.max(1, Math.round(length * fps)), times = Float32Array.from({ length: n + 1 }, (_, i) => i / n * length);
  const names = [...new Set(segments.flatMap(s => s.clip.tracks.map(t => t.name)))];
  const local = (s: Segment, t: number) => {
    if (s.keys) {
      const i = s.keys.findIndex(k => k[0] > t), [a, b] = i < 0 ? [s.keys.at(-1)!, s.keys.at(-1)!] : [s.keys[Math.max(0, i - 1)], s.keys[i]];
      return s.clip.duration * (a[1] + (b[1] - a[1]) * (b[0] > a[0] ? Math.max(0, (t - a[0]) / (b[0] - a[0])) : 0));
    }
    const at = s.from + t - s.start, d = s.clip.duration;
    return s.loop ? ((at % d) + d) % d : Math.min(d, Math.max(0, at));
  };
  const tracks = names.map(trackName => {
    const sources = segments.map(s => s.clip.tracks.find(t => t.name === trackName));
    const sample = sources.find(Boolean)!, size = sample.getValueSize(), quat = sample instanceof T.QuaternionKeyframeTrack;
    // `createInterpolant` is set per track type at runtime (not in the typings).
    const interpolants = sources.map(track => (track as unknown as { createInterpolant?: () => T.Interpolant } | undefined)?.createInterpolant?.());
    const values = new Float32Array((n + 1) * size), a = new Float32Array(size), b = new Float32Array(size);
    const read = (index: number, t: number, out: Float32Array) => {
      // A clip without this track (none in one pack) keeps the neighbour's value.
      const interpolant = interpolants[index] ?? interpolants.find(Boolean)!;
      out.set(interpolant.evaluate(local(segments[index], t)) as ArrayLike<number>);
    };
    times.forEach((t, frame) => {
      let i = 0;
      while (i + 1 < segments.length && segments[i + 1].start <= t) i++;
      read(i, t, b);
      const into = t - segments[i].start, blend = segments[i].blend;
      if (i > 0 && into < blend) {
        read(i - 1, t, a);
        const u = into / blend, w = u * u * (3 - 2 * u);
        if (quat) T.Quaternion.slerpFlat(values as unknown as number[], frame * size, a as unknown as number[], 0, b as unknown as number[], 0, w);
        else for (let k = 0; k < size; k++) values[frame * size + k] = a[k] + (b[k] - a[k]) * w;
      } else values.set(b, frame * size);
    });
    const Track = sample.constructor as new (name: string, times: Float32Array, values: Float32Array) => T.KeyframeTrack;
    return new Track(trackName, times, values);
  });
  return new T.AnimationClip(name, length, tracks);
}

/** What the combo timing needs of a catalogue entry (src/figures/combatPilot.json). */
interface Mark { ms: number }
export interface ComboStep { ms: number; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark }; limb?: Limb }
export interface ComboSpec {
  steps: string[]; reactions: string[]; blend: number;
  /** The target's clip before the first hit (default fightIdle). */
  idle?: string;
  /** The clip the target returns to between two reactions (default: it holds the end of the reaction). */
  between?: string;
  /** Clips the target plays after the last reaction, one after another; the last one repeats. */
  after?: string[];
  /** Seconds the attacker waits in its guard between two steps. */
  pause?: number;
}
/** How far the target slides back after each reaction (m): a light hit nudges it, the finisher drives it away. */
export const PUSH: Record<string, number> = { hitLight: .04, hit: .28, blockLowHit: .05, knockdown: .3, shieldBreak: .12 };
/** Crossfade of the target into a reaction, back to `between`, and through its `after` clips (s). */
const REACT_BLEND = .04, BETWEEN_BLEND = .2, AFTER_BLEND = .06;
/** The last `after` clip is shown at most this long before the sequence ends (s). */
const AFTER_SHOW = 1.2;

/**
 * Timeline of a combo: each step starts at the previous step's chain.out (plus `pause`) and enters
 * at its own chain.in; the target idles, reacts at each contact (returning to `between` in the
 * gaps), then plays its `after` clips or idles again; `hold` pauses at the end. `hits` (when every
 * step names its striking limb) feed the target spacing of the stage.
 */
export function comboSequence(combo: ComboSpec, entry: (id: string) => ComboStep, attacker: T.AnimationClip[], target: T.AnimationClip[] | undefined, hold: number) {
  const clipOf = (clips: T.AnimationClip[], id: string) => clips.find(c => c.name === id)!;
  const marks = (m?: Mark | Mark[]) => m === undefined ? [] : Array.isArray(m) ? m : [m];
  const reaction = (i: number) => combo.reactions[Math.min(i, combo.reactions.length - 1)];
  const contacts: { t: number; step: number; limb?: Limb }[] = [];
  let start = 0;
  const steps: Segment[] = combo.steps.map((id, i) => {
    const e = entry(id), from = i ? e.chain?.in.ms ?? 0 : 0;
    for (const c of marks(e.markers.contact)) contacts.push({ t: start + (c.ms - from) / 1000, step: i, limb: e.limb });
    const segment = { clip: clipOf(attacker, id), start, from: from / 1000, blend: i ? combo.blend : 0 };
    if (i < combo.steps.length - 1) start += ((e.chain?.out.ms ?? e.ms) - from) / 1000 + (combo.pause ?? 0);
    return segment;
  });
  const lastStep = steps.at(-1)!;
  let length = lastStep.start + lastStep.clip.duration - lastStep.from + hold;
  let reactions: Segment[] | undefined;
  if (target) {
    const idle = clipOf(target, combo.idle ?? "fightIdle");
    reactions = [{ clip: idle, start: 0, from: 0, loop: true, blend: 0 }];
    contacts.forEach((c, i) => {
      const clip = clipOf(target, reaction(i)), end = c.t + clip.duration, next = contacts[i + 1]?.t;
      reactions!.push({ clip, start: c.t, from: 0, blend: REACT_BLEND });
      if (combo.between && next !== undefined && end < next) reactions!.push({ clip: clipOf(target, combo.between), start: end, from: 0, loop: true, blend: BETWEEN_BLEND });
    });
    let at = contacts.length ? contacts.at(-1)!.t + clipOf(target, reaction(contacts.length - 1)).duration : 0;
    const after = combo.after ?? [];
    after.forEach((id, i) => {
      const clip = clipOf(target, id), last = i === after.length - 1;
      reactions!.push({ clip, start: at, from: 0, loop: last, blend: AFTER_BLEND });
      at += last ? Math.min(clip.duration, AFTER_SHOW) : clip.duration;
    });
    if (after.length) length = Math.max(length, at + hold * .5);
    else if (at < length) reactions.push({ clip: idle, start: at, from: 0, loop: true, blend: .15 });
  }
  // With a `between` clip the target recovers after each reaction and may step back in for the next hit.
  const recovered = (i: number) => combo.between && target && i < contacts.length - 1 ? { ready: contacts[i].t + clipOf(target, reaction(i)).duration } : {};
  const hits: Hit[] | undefined = contacts.every(c => c.limb) ? contacts.map((c, i) => ({ t: c.t, limb: c.limb!, push: PUSH[reaction(i)] ?? .04, ...recovered(i) })) : undefined;
  return { steps, reactions, length, contacts, hits };
}

/** Seconds the scene of a throw goes on after the victim's clip: it hits the floor and stays there. */
const LIE = .75;
/** Both stand on their feet this long after the grip (s). */
export const FEET = .1;
/** Thrower and thrown on one timeline: the victim stands in its guard until it is gripped, flies, and lands on its back. */
export function gripScene(spec: GripSpec, entry: (id: string) => { path?: number[][] }, a: { id: FigureId; color: number; clips: T.AnimationClip[] }, b: { id: FigureId; color: number; clips: T.AnimationClip[] }): PilotScene {
  const of = (set: T.AnimationClip[], id: string) => set.find(c => c.name === id)!, from = spec.from / 1000, thrown = of(b.clips, spec.victim), fall = of(b.clips, "knockdown"), length = from + thrown.duration + LIE;
  const clip = withFist(b.id, bakeSequence(spec.victim, [{ clip: of(b.clips, "fightIdle"), start: 0, from: 0, loop: true, blend: 0 }, { clip: thrown, start: from, from: 0, blend: .05 }, { clip: fall, start: from + thrown.duration, from: fall.duration * .48, blend: .1 }], length));
  const path = entry(spec.victim).path!, still = Array.from({ length: Math.round(from * 30) }, () => [0, 0]), far = Math.min(0, ...path.map(p => -p[0])) , near = Math.max(0, ...path.map(p => -p[0]));
  return {
    figures: [{ id: a.id, color: a.color, clip: withFist(a.id, of(a.clips, spec.attacker)) }, { id: b.id, color: b.color, clip, path: [...still, ...path], z: spec.distance, facing: -1 }],
    length, loops: false, split: false, center: spec.distance / 2 + (far + near) / 2, width: 2.1 + near - far, top: 2.3, effects: { grip: spec }
  };
}

/** A clip that stands still at time `t` of another one. */
function still(clip: T.AnimationClip, t: number) {
  return new T.AnimationClip(clip.name, 1, clip.tracks.map(track => {
    const at = (track as unknown as { createInterpolant(): T.Interpolant }).createInterpolant().evaluate(t) as ArrayLike<number>, value = Array.from(at);
    return new (track.constructor as new (name: string, times: number[], values: number[]) => T.KeyframeTrack)(track.name, [0, 1], [...value, ...value]);
  }));
}
/** Clips of an attack's scene as one; what the fight pack lacks comes with the figures (the slide of the jumping games). */
export function acting(name: string, steps: SceneClip[], clips: T.AnimationClip[], length: number) {
  return bakeSequence(name, steps.map(c => { const named = (x: T.AnimationClip) => x.name === c.id, clip = (clips.find(named) ?? characterKit().clips.find(named))!; return { clip: c.hold ? still(clip, clip.duration * .35) : clip, start: c.start, from: c.from ?? 0, loop: c.loop, blend: c.blend, keys: c.keys }; }), length);
}
/** The opponent turns round in this time (s). */
const TURN = .16;
interface Player { id: FigureId; color: number; clips: T.AnimationClip[] }
/** The opponent of a special attack: where the scene puts it, with its reactions. */
export function specialFoe(plan: SpecialScene, it: Player, pane: 0 | 1 = 0): PilotFigure[] {
  const foe = plan.foe; if (!foe) return [];
  return [{ id: it.id, color: it.color, z: foe.at, facing: -1, pane, hidden: foe.hidden, path: framesOf(t => { const [z, y] = foe.way(t); return [-z, y]; }, plan.length),
    turn: foe.turned === undefined ? undefined : [foe.turned, foe.turned + TURN], clip: acting("ziel", foe.clips, it.clips, plan.length) }];
}

/** One of The Hot Mili's attacks with its fire and, when there is one and it is wanted, the opponent it is meant for. `name` is the clip's name on the stage. */
export function miliStage(id: string, name: string, her: Player, foe: Player | undefined): PilotScene | undefined {
  const plan = miliScene(id), clip = her.clips.find(c => c.name === id), idle = her.clips.find(c => c.name === "fightIdle"); if (!plan || !clip || !idle) return undefined;
  const { length } = plan, act = plan.loop ? new T.AnimationClip(name, clip.duration, clip.tracks) : bakeSequence(name, [{ clip, start: 0, from: 0, blend: 0 }, ...(plan.stays ? [] : [{ clip: idle, start: clip.duration, from: 0, loop: true, blend: .22 }])], length);
  const others = foe ? specialFoe(plan, foe) : [];
  return { figures: [{ id: her.id, color: her.color, clip: act, loop: Boolean(plan.loop), path: plan.way && framesOf(plan.way, length), ...(plan.gone !== undefined && { turn: [plan.gone - .5 / 30, plan.gone - .499 / 30] as const, hidden: [plan.gone - 1 / 30, plan.gone + .5 / 30] as const }) }, ...others], length, loops: Boolean(plan.loop), split: false,
    center: (plan.from + plan.to) / 2, width: plan.to - plan.from, top: plan.top, ...(others.length ? { view: plan.pan, steady: true } : {}), effects: { mili: [{ id, scene: plan }], ...(others.length ? { foe: 1, grip: plan.grip } : {}) } };
}
/** Seconds the heap of bones stays in the picture. */
const HEAP = 1.3;
/** Her fatality: both clips on one timeline, far enough apart for the cloud. */
export function burnScene(spec: BurnSpec, her: Player, it: Player): PilotScene {
  const of = (p: Player, id: string) => { const clip = p.clips.find(c => c.name === id)!; return withFist(p.id, new T.AnimationClip(`neu:${id}`, clip.duration, clip.tracks)); }, strike = of(her, spec.attacker), length = strike.duration + HEAP, all = spec.distance / 2 + .15, wide = spec.distance + 1.75;
  return { figures: [{ id: her.id, color: her.color, clip: strike }, { id: it.id, color: it.color, clip: of(it, spec.victim), z: spec.distance, facing: -1 }], length, loops: false, split: false, center: spec.distance / 2 + .15, width: spec.distance + 1.75,
    // Close to her for the kiss, back for the blast, close to what is left of the other one.
    steady: true, view: [[0, all, wide], [spec.puff[1] / 1000 + .1, all, wide], [spec.kiss / 1000 - .35, .45, 2.1], [spec.kiss / 1000 + .1, .5, 2.2], [spec.ignite / 1000, all, wide], [spec.bones / 1000 - .3, all, wide], [spec.bones / 1000 + .5, all, wide - .7], [spec.collapse / 1000, all, wide - .7], [spec.collapse / 1000 + .8, all, wide - .6]],
    top: [[0, 2.3], [spec.puff[1] / 1000 + .1, 2.3], [spec.kiss / 1000 - .35, 1.85], [spec.kiss / 1000 + .1, 1.85], [spec.ignite / 1000, 2.4], [spec.bones / 1000, 2.4], [spec.collapse / 1000, 2.1], [spec.collapse / 1000 + .8, 1.95]], effects: { burn: spec } };
}

/** Course of the camera through the big fatalities: [frame, middle, width] and [frame, height]; both follow what happens where. */
const SHOTS: Record<string, { view: [number, number, number][]; top: [number, number][] }> = {
  gallows: { view: [[0, 1.55, 4.3], [40, 1.7, 4.2], [58, 1.7, 4.0], [76, 2.45, 2.9], [165, 2.45, 2.9], [175, 2.6, 3.9], [196, 2.6, 3.7], [212, 2.35, 3.0]], top: [[0, 2.75], [58, 2.75], [76, 2.6], [165, 2.6], [175, 2.75], [212, 2.6]] },
  goldPour: { view: [[0, .30, 2.4], [22, .30, 2.4], [40, .35, 1.9], [78, .35, 1.9], [98, .25, 2.4], [138, .35, 2.7], [146, .55, 3.5], [162, .45, 3.1], [173, .20, 2.2], [186, .15, 2.3], [204, .10, 2.7]], top: [[0, 1.9], [22, 1.9], [40, 2.15], [78, 2.15], [98, 2.1], [130, 2.55], [146, 2.45], [162, 1.9], [173, 1.75], [204, 2.05]] }
};
/** Seconds the winner stands in his pose at the end. */
const TROPHY = 1;
/** One of the big fatalities (finishers.ts): both clips on one timeline, with the props and the body that comes apart. */
export function finishScene(spec: FinishSpec, winner: Player & { path?: number[][] }, loser: Player & { path?: number[][] }): PilotScene {
  const of = (p: Player, id: string) => { const clip = p.clips.find(c => c.name === id)!; return withFist(p.id, new T.AnimationClip(`spiel:${id}`, clip.duration, clip.tracks)); }, clip = of(winner, spec.attacker), { view, top } = SHOTS[spec.id], all = view.reduce((a, b) => b[2] > a[2] ? b : a);
  return { figures: [{ id: winner.id, color: winner.color, clip, path: winner.path }, { id: loser.id, color: loser.color, clip: of(loser, spec.victim), path: loser.path, z: spec.distance, facing: -1 }], length: clip.duration + TROPHY, loops: false, split: false,
    center: all[1], width: all[2], island: 4.6, steady: true, view: view.map(([f, c, w]) => [f / 30, c, w] as const), top: top.map(([f, h]) => [f / 30, h] as [number, number]), effects: { finish: spec } };
}

/** The Sonnenschmied closes his right hand by a mesh morph; every pilot clip is a fighting clip. */
export function withFist(id: FigureId, clip: T.AnimationClip) {
  if (id !== "rig_sonnenschmied") return clip;
  return new T.AnimationClip(clip.name, clip.duration, [...clip.tracks, new T.NumberKeyframeTrack("CastGold.morphTargetInfluences", [0, clip.duration], [1, 1])]);
}

const FIGURE_HEIGHT = 1.65, GROUND = 2.8, FRAME_HEIGHT = 2.2, LOOK_Y = .98;
/** Camera directions from the framed point, unit length in XZ: the side view looks at the chest of a figure facing +Z. */
const DIRECTIONS: Record<PilotCamera, [number, number]> = { side: [-1, 0], mirror: [1, 0], angle: [-Math.cos(.62), Math.sin(.62)], front: [0, 1] };

export function createCombatPilotStage(host: HTMLElement, read: () => PilotView, events: { onTime: (t: number, ended: boolean) => void; onLayout: (layout: PilotLayout) => void; onError: () => void }) {
  const kit = new SceneKit(host, events.onError, { alpha: true });
  // Drawn without `kit.render()`, in two panes with different figures: each drawing needs its own shadows.
  kit.renderer.shadowMap.autoUpdate = true;
  kit.scene.background = null; kit.scene.fog = null;
  // A grass floor wide enough for kicks and two fighters, with a floor grid of 25 cm squares on demand.
  const floor = new T.Mesh(new T.CircleGeometry(GROUND, 48), new T.MeshStandardMaterial({ color: 0x63b54f, roughness: .9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; kit.scene.add(floor);
  const rim = new T.Mesh(new T.CylinderGeometry(GROUND, GROUND - .25, .3, 48, 1, true), new T.MeshStandardMaterial({ color: 0x9a7556, roughness: .95, flatShading: true }));
  rim.position.y = -.15; kit.scene.add(rim);
  const grid = new T.GridHelper(4, 16, 0x24412b, 0x3f6b3f);
  grid.position.y = .003; (grid.material as T.Material).transparent = true; (grid.material as T.Material).opacity = .7; kit.scene.add(grid);

  const figures = new Map<string, { figure: ReturnType<typeof riggedFigure>; clip?: T.AnimationClip; body?: Body }>();
  let scene: PilotScene | undefined, time = 0, last = performance.now(), frame = 0, sent = 0, ended = false, layout: PilotLayout = "single";
  let spacing: Spacing | undefined, effect: Effect | undefined, posed = 0, sink = 1;
  /** Way of the first figure of a pair, or of a combo's target (m), so that this pair of bodies fits; `raw`: the clips alone, while something is measured on them. */
  let fit: ((t: number) => number) | undefined, raw = false;
  /** Who hangs where in a big fatality: moves the loser after the clips, and the winner on top of `fit`. */
  let staging: FinishPlan | undefined;
  /** Two figures on one spot are solved together, over the whole scene; one alone solves its clip itself. */
  let solved: SolvedTrack | undefined;
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PATH_FPS = 30, at = (path: NonNullable<PilotFigure["path"]>, t: number, k: number) => {
    const f = Math.min(path.length - 1, Math.max(0, t * PATH_FPS)), i = Math.floor(f), a = path[i][k], b = path[Math.min(path.length - 1, i + 1)][k];
    return a + (b - a) * (f - i);
  };
  const keyOf = (f: PilotFigure) => `${f.pane ?? 0}/${f.id}/${f.color}`;

  /**
   * Samples every figure at the timeline position `t`; the combo target stands where the spacing puts it. Then arms and
   * legs leave the bodies they stand in, and cloth swings on while time runs forward.
   */
  function pose(t = time) {
    const passed = t - posed, dt = passed > 0 && passed < .1 ? passed : 0, shown = (scene?.figures ?? []).flatMap(f => figures.get(keyOf(f)) ?? []);
    posed = t;
    scene?.figures.forEach((f, i) => {
      const entry = figures.get(keyOf(f));
      if (!entry) return;
      const d = f.clip.duration, own = t * (f.rate ?? 1);
      const local = f.loop ? own % d : Math.min(own, d), group = entry.figure.group;
      if (f.path) {
        // The way goes on where the clip already holds its last pose.
        const way = f.loop ? local : t, up = at(f.path, way, 1);
        group.position.set(0, up < 0 ? up * sink : up, (f.z ?? 0) + (f.facing ?? 1) * at(f.path, way, 0) + (i === 0 ? staging ? staging.way(t, fit?.(t) ?? 0) : fit?.(t) ?? 0 : 0));
      }
      if (f.turn) group.rotation.y = (f.facing === -1 ? Math.PI : 0) + Math.PI * T.MathUtils.smoothstep(t, f.turn[0], f.turn[1]);
      entry.figure.pose(dt, Math.min(local, d - 1e-4) / d);
      if (spacing && i === scene!.spacing!.target) group.position.z = spacing.target(t) + (fit ? fit(t) : 0);
      if (spacing && i === scene!.spacing!.attacker) group.position.z = spacing.attacker(t);
    });
    staging?.place(t);
    const effects = scene?.effects;
    if (effects && "finish" in effects && read().effects && shown[1]?.body) goneSolids(effects.finish, t, shown[1].body.gone);
    if (effects && "pair" in effects && read().effects) { const gone = shown[1]?.body?.gone; if (t >= effects.pair.headOff / 1000) gone?.add("head"); else gone?.delete("head"); }
    if (!raw) { if (solved) solved.apply(t); else for (const e of shown) e.figure.free(); }
    for (const e of shown) e.figure.settle(dt);
  }
  /** Measures the combo target's spacing on the figures as shown; without it the target keeps its `z`. */
  function space(next: PilotScene) {
    spacing = undefined;
    const plan = next.spacing, attacker = plan && figures.get(keyOf(next.figures[plan.attacker])), target = plan && figures.get(keyOf(next.figures[plan.target]));
    if (!plan || !attacker || !target) return;
    target.figure.group.position.z = 0; attacker.figure.group.position.z = 0;
    raw = true; spacing = comboSpacing(plan.hits, t => pose(t), attacker.figure.group, target.figure.group, FIGURE_HEIGHT); raw = false;
    if (!spacing) target.figure.group.position.z = next.figures[plan.target].z ?? 0;
    // The blows set the distance; where trunks would still meet, the target gives way.
    if (attacker.body && target.body) { const away = fitted(target.body, attacker.body, new T.Vector3(0, 0, -1), next.length, []); fit = t => -away.at(t); together(next); }
  }
  /** Effects of a special attack or a fatality, measured on the figures as shown. */
  function dress(next: PilotScene) {
    const of = (i: number) => figures.get(keyOf(next.figures[i]))?.figure.group, sample = (t: number) => { pose(t); kit.scene.updateMatrixWorld(true); };
    if (!next.effects) return;
    if ("slam" in next.effects) { const own = of(next.figures.length - 1); if (own && read().effects) effect = createSlam(kit.scene, own, next.effects.slam, sample, calm); return; }
    if ("special" in next.effects) {
      const { id, scene: plan, of: i, foe, guard, clips = [] } = next.effects.special, own = of(i);
      if (id === "sunAnvil" || id === "thousandBlades" || id === "hellEmbrace") {
        const it = foe === undefined ? undefined : of(foe), body = (k: number, group: T.Object3D) => ({ figure: next.figures[k].id, group, height: FIGURE_HEIGHT });
        if (!own || !it || !plan.ulti || !read().effects) return;
        const made = createUltiPreview(kit.scene, plan.ulti, body(i, own), body(foe!, it), () => shade(next.figures[i], clips), calm), { dispose } = made;
        made.object.name = `Effekt ${id}`;
        effect = { ...made, dispose() { dispose(); shades.splice(0).forEach(d => d.dispose()); } };
        return;
      }
      if (own && read().effects) effect = createSpecial(kit.scene, id, plan, { figure: own, foe: foe === undefined ? undefined : of(foe), guard, double: () => twin(next.figures[i]) }, sample, calm);
      return;
    }
    if ("mili" in next.effects) { const own = of(0), { mili, foe, grip } = next.effects; if (grip) hold(next, grip); if (own && read().effects) effect = createMiliEffects(kit.scene, mili, own, foe === undefined ? undefined : of(foe), sample, calm); return; }
    if ("burn" in next.effects) { const [her, it] = [of(0), of(1)]; if (her && it && read().effects) effect = createFireKiss(kit.scene, her, it, FIGURE_HEIGHT, next.effects.burn, next.length, sample, calm); return; }
    if ("grip" in next.effects) { hold(next, next.effects.grip); return; }
    if ("finish" in next.effects) {
      const spec = next.effects.finish, [w, l] = [0, 1].map(i => ({ id: next.figures[i].id, group: of(i)! })), [a, b] = [0, 1].map(i => figures.get(keyOf(next.figures[i]))?.body); if (!w.group || !l.group) return;
      // First where the first punch lands, then the rope or the hammer, last both bodies over the whole scene.
      if (a && b && spec.contacts.length) fit = fitted(a, b, new T.Vector3(0, 0, 1), next.length, spec.contacts).at;
      raw = true; staging = planFinish(spec, w, l, sample, calm); staging.fit(); raw = false;
      together(next); if (read().effects) effect = createFinish(kit.scene, spec, w, l, staging, sample, calm);
      return;
    }
    const spec = next.effects.pair, attacker = of(0), victim = of(1);
    if (!attacker || !victim) return;
    // Depths in the loser's path are meant for one hip height; other legs sink as far in proportion.
    raw = true; sample((spec.holes.at(-1)! + 200) / 1000); raw = false;
    const hips = victim.getObjectByName("Hips") ?? victim.getObjectByName("pelvis");
    if (hips) sink = (hips.getWorldPosition(new T.Vector3()).y - victim.position.y) / spec.hipHeight;
    // The clips are drawn for one pair of bodies: this one stands where its own blows land and its trunks stay apart.
    const [a, b] = [0, 1].map(i => figures.get(keyOf(next.figures[i]))?.body);
    if (a && b) { fit = fitted(a, b, new T.Vector3(0, 0, 1), next.length, spec.contacts).at; together(next, pairAim(a, b, spec.contacts)); }
    if (read().effects) effect = createFatality(kit.scene, attacker, { group: victim, id: next.figures[1].id }, spec, sample, calm);
  }
  /** Figure 0 holds figure 1. */
  function hold(next: PilotScene, { from, release }: GripSpec) {
    const [a, b] = [0, 1].map(i => figures.get(keyOf(next.figures[i]))?.body); if (!a || !b) return;
    // Broad bodies stand further apart: as far as their trunks need while both are on their feet.
    const { need } = fitted(a, b, new T.Vector3(0, 0, 1), from / 1000 + FEET, []), away = Math.max(...need.slice(Math.floor(from / 1000 * 30)));
    fit = () => -away; together(next, gripAim(a, b, from / 1000, release / 1000));
  }
  /** The shadows of an ulti: further bodies of a figure that show any phase of any clip. */
  const shades: ReturnType<typeof riggedFigure>[] = [];
  function shade(f: PilotFigure, clips: T.AnimationClip[]) {
    const figure = riggedFigure(characterKit(), f.id, 0, f.color, FIGURE_HEIGHT), all = new Map(clips.map(c => [c.name, withFist(f.id, c)])); let shown = "";
    figure.group.userData.floor = 0; shades.push(figure);
    return { group: figure.group as T.Object3D, show(clip: string, phase: number) { if (shown !== clip) { shown = clip; figure.preview(all.get(clip) ?? all.get("fightIdle")!); } figure.pose(0, phase); } };
  }
  /** A second body of a figure that shows any moment of its clip. */
  function twin(f: PilotFigure) {
    const figure = riggedFigure(characterKit(), f.id, 0, f.color, FIGURE_HEIGHT), d = f.clip.duration;
    figure.group.userData.floor = 0; figure.preview(f.clip);
    return { group: figure.group as T.Object3D, pose: (t: number) => figure.pose(0, Math.min(Math.max(0, t), d - 1e-4) / d), dispose: () => figure.dispose() };
  }
  /** Solves the scene of two figures as one. */
  function together(next: PilotScene, aim?: (t: number) => void) {
    const bodies = next.figures.flatMap(f => figures.get(keyOf(f))?.body ?? []); if (bodies.length < 2) return;
    raw = true; solved = solveTrack(bodies, next.length, false, t => pose(t), aim); raw = false;
  }
  /** Way of `a` along `axis` over the scene (pairFit.ts), measured on the clips alone. */
  function fitted(a: Body, b: Body, axis: T.Vector3, length: number, contacts: readonly PairContact[]) {
    raw = true; let shift = 0; fit = () => shift * axis.z;
    const found = pairFit(a, b, axis, length, contacts, (t, by) => { shift = by; pose(t); a.read(); b.read(); });
    raw = false; fit = undefined; return found;
  }
  function report(force = false) {
    const now = performance.now();
    if (force || now - sent > 50) { sent = now; events.onTime(time, ended); }
  }

  function render(now: number) {
    const view = read(), dt = Math.min(.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (scene && !view.paused && !ended) {
      time += dt * view.speed;
      if (!scene.loops && time >= scene.length) {
        if (view.repeat) time = 0;
        else { time = scene.length; ended = true; report(true); }
      }
      report();
    }
    pose();
    if (effect) kit.scene.updateMatrixWorld(true);
    grid.visible = view.grid;
    const { width, height } = host.getBoundingClientRect();
    const split = Boolean(scene?.split), next: PilotLayout = !split ? "single" : width > height * 1.1 ? "cols" : "rows";
    if (next !== layout) { layout = next; events.onLayout(layout); host.dataset.layout = layout; }
    const panes = layout === "single" ? [{ x: 0, y: 0, w: width, h: height, pane: -1 }]
      : layout === "rows" ? [{ x: 0, y: 0, w: width, h: height / 2, pane: 0 }, { x: 0, y: height / 2, w: width, h: height / 2, pane: 1 }]
      : [{ x: 0, y: 0, w: width / 2, h: height, pane: 0 }, { x: width / 2, y: 0, w: width / 2, h: height, pane: 1 }];
    const renderer = kit.renderer, away = new Set(scene?.figures.filter(f => f.hidden && time >= f.hidden[0] && time < f.hidden[1]).map(keyOf));
    renderer.setScissorTest(layout !== "single");
    for (const p of panes) {
      if (!p.w || !p.h) continue;
      for (const [key, entry] of figures) entry.figure.group.visible = (p.pane < 0 || key.startsWith(`${p.pane}/`)) && !away.has(key);
      // In comparison only the new clip has its effects.
      if (effect && p.pane >= 0) effect.object.visible = p.pane === 1;
      // WebGL counts viewport rows from the bottom.
      const bottom = height - p.y - p.h;
      renderer.setViewport(p.x, bottom, p.w, p.h); renderer.setScissor(p.x, bottom, p.w, p.h);
      frameCamera(view.camera, p.w / p.h);
      if (effect && p.pane) effect.update(time, kit.camera.position);
      renderer.render(kit.scene, kit.camera);
    }
    renderer.setScissorTest(false);
    frame = requestAnimationFrame(render);
  }

  /** Value `k` of a course of the camera right now. */
  const along = (course: readonly (readonly number[])[], k: number) => course.reduce((v, stop, i) => i ? v + (stop[k] - course[i - 1][k]) * T.MathUtils.smoothstep(time, course[i - 1][0], stop[0]) : v, course[0][k]);
  const topAt = () => Array.isArray(scene?.top) ? along(scene.top, 1) : scene?.top;
  /** Frames the figure height and the action's width along the facing axis from the chosen side. */
  function frameCamera(camera: PilotCamera, aspect: number) {
    const tan = Math.tan(T.MathUtils.degToRad(kit.camera.fov / 2));
    const view = calm && scene?.steady ? undefined : scene?.view, width = spacing ? spacing.far + 1.3 : view ? along(view, 2) : scene?.width ?? 2, center = spacing ? spacing.far / 2 : view ? along(view, 1) : scene?.center ?? .25;
    const [dx, dz] = DIRECTIONS[camera];
    // Seen from the front the action is narrow, from the side it spans `width`.
    const across = Math.abs(dx) * width + Math.abs(dz) * 1.4;
    const top = topAt(), high = top ? top + .14 : FRAME_HEIGHT, look = top ? (top - .14) / 2 : LOOK_Y;
    const distance = Math.max(high / 2 / tan, across / 2 / (tan * aspect)) + .4;
    kit.camera.aspect = aspect; kit.camera.updateProjectionMatrix();
    kit.camera.position.set(dx * distance, look + .12, center + dz * distance);
    kit.camera.lookAt(0, look, center);
  }

  frame = requestAnimationFrame(render);
  return {
    /** Shows a scene from the start of its timeline; figures of the previous scene are reused where they stay. */
    show(next: PilotScene) {
      effect?.dispose(); effect = undefined;
      const wanted = new Set(next.figures.map(keyOf));
      for (const [key, entry] of figures) if (!wanted.has(key)) { kit.scene.remove(entry.figure.group); entry.figure.dispose(); figures.delete(key); }
      for (const f of next.figures) {
        let entry = figures.get(keyOf(f));
        if (!entry) {
          entry = { figure: riggedFigure(characterKit(), f.id, 0, f.color, FIGURE_HEIGHT) };
          entry.figure.group.traverse(o => { if ((o as T.Mesh).isMesh) o.castShadow = true; });
          entry.figure.group.userData.floor = 0;
          figures.set(keyOf(f), entry); kit.scene.add(entry.figure.group);
        }
        if (entry.clip !== f.clip) { entry.figure.preview(f.clip); entry.clip = f.clip; }
        entry.figure.group.position.set(0, 0, f.z ?? 0);
        entry.figure.group.rotation.y = f.facing === -1 ? Math.PI : 0;
      }
      for (const f of next.figures) { const entry = figures.get(keyOf(f))!; entry.body = entry.figure.setSolid(read().solid); }
      // The island lies under the middle of the action, and a wide one gets a wider island.
      for (const o of [floor, rim]) o.position.z = next.center;
      floor.scale.setScalar(Math.max(1, (next.island ?? next.width / 2 + .9) / GROUND)); rim.scale.set(floor.scale.x, 1, floor.scale.x);
      scene = next; time = 0; ended = false; sink = 1; fit = undefined; staging = undefined; solved = undefined;
      space(next);
      if (next.effects) {
        for (const entry of figures.values()) entry.figure.group.userData.measuring = true;
        dress(next);
        for (const entry of figures.values()) entry.figure.group.userData.measuring = false;
      }
      host.dataset.figures = next.figures.map(f => `${f.id}:${f.clip.name}`).join(" ");
      if (spacing) host.dataset.spacing = spacing.hits.map(h => (h.target - h.attacker).toFixed(3)).join(" "); else delete host.dataset.spacing;
      const live = effect as Effect | undefined;
      if (live) host.dataset.effect = live.object.name || "an"; else delete host.dataset.effect;
      pose(); report(true);
    },
    /** Jumps to `t` seconds of the timeline (scrubbing, single frames, restart). */
    seek(t: number) {
      if (!scene) return;
      time = Math.max(0, scene.loops ? t : Math.min(scene.length, t)); ended = false;
      pose(); report(true);
    },
    dispose() {
      cancelAnimationFrame(frame); effect?.dispose();
      for (const entry of figures.values()) entry.figure.dispose();
      figures.clear(); kit.dispose();
      for (const name of ["figures", "layout", "spacing", "effect"]) delete host.dataset[name];
    }
  };
}

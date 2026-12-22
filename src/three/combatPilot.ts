import * as T from "three";
import { SceneKit } from "./sceneKit";
import { characterKit, riggedFigure, type FigureId } from "./riggedFigure";
import { combatFile } from "./animationStyles";
import { comboSpacing, type Hit, type Limb, type Spacing } from "./bodyContact";
import { createFatality, createSlam, type PairSpec } from "./fatality";
import type { Effect } from "./impactEffects";

/**
 * Stage of the combat animation pilot (docs/minigames/kampfanimationen-pilot.md): the new clips
 * next to the existing ones, two combos with a reacting target. A developer preview inside the
 * figure gallery. The game packs are baked separately from the selected poses.
 */

/** Stages of the pilot: 1 the attacks of the first round, 2 movement, reactions and round end, 3 the moves that still borrow a clip, 4 a second go at three attacks, a special attack and a fatality. */
export type PilotTier = 1 | 2 | 3 | 4;
/** The pilot pack of a figure's skeleton and stage (next to the existing combat pack, outside the PWA cache). */
export const pilotFile = (id: FigureId, tier: PilotTier = 1) => combatFile(id)?.replace("combat.", `lab/combat-pilot${tier === 1 ? "" : tier}.`);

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
  /** Way of the figure per frame of 1/30 s: along its facing and up (m), added to its place (jumps, sinking into the ground). */
  path?: readonly (readonly number[])[];
  /** Viewport: with `split`, pane 0 shows the old clip and pane 1 the new one. */
  pane?: 0 | 1;
}
export interface PilotScene {
  figures: PilotFigure[];
  /** Length of the timeline in seconds; free-running loops ignore it. */
  length: number; loops: boolean; split: boolean;
  /** What the camera frames along the facing axis: middle and width in metres. */
  center: number; width: number;
  /**
   * Combo target spacing: figure `target` stands on the fighting line of figure `attacker` (at 0)
   * so each hit just reaches it, and slides back after it (see comboSpacing); its `z` is the fallback.
   */
  spacing?: { attacker: number; target: number; hits: Hit[] };
  /** Height the camera keeps in view (m), or its course as [time (s), height]; default is a standing figure. */
  top?: number | [number, number][];
  /** Ground breaking, drops and the like: `pair` for a fatality of figures 0 and 1, `slam` for a blow into the ground at that time (s). */
  effects?: { pair: PairSpec } | { slam: number };
}
export type PilotCamera = "side" | "mirror" | "angle" | "front";
export interface PilotView { paused: boolean; speed: number; repeat: boolean; camera: PilotCamera; grid: boolean; effects: boolean }
export type PilotLayout = "single" | "rows" | "cols";

/** A segment of a baked sequence: `clip` from its time `from`, starting at `start` of the sequence and blending in over `blend`. */
export interface Segment { clip: T.AnimationClip; start: number; from: number; loop?: boolean; blend: number }

/**
 * Bakes clips played one after another (combo steps, target reactions) into one clip at `fps`,
 * crossfading each segment in over its `blend` like a mixer would. All clips must come from one pack.
 */
export function bakeSequence(name: string, segments: Segment[], length: number, fps = 60) {
  const n = Math.max(1, Math.round(length * fps)), times = Float32Array.from({ length: n + 1 }, (_, i) => i / n * length);
  const names = [...new Set(segments.flatMap(s => s.clip.tracks.map(t => t.name)))];
  const local = (s: Segment, t: number) => {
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

/** The Sonnenschmied closes his right hand by a mesh morph; every pilot clip is a fighting clip. */
export function withFist(id: FigureId, clip: T.AnimationClip) {
  if (id !== "rig_sonnenschmied") return clip;
  return new T.AnimationClip(clip.name, clip.duration, [...clip.tracks, new T.NumberKeyframeTrack("CastGold.morphTargetInfluences", [0, clip.duration], [1, 1])]);
}

const FIGURE_HEIGHT = 1.65, FRAME_HEIGHT = 2.2, LOOK_Y = .98;
/** Camera directions from the framed point, unit length in XZ: the side view looks at the chest of a figure facing +Z. */
const DIRECTIONS: Record<PilotCamera, [number, number]> = { side: [-1, 0], mirror: [1, 0], angle: [-Math.cos(.62), Math.sin(.62)], front: [0, 1] };

export function createCombatPilotStage(host: HTMLElement, read: () => PilotView, events: { onTime: (t: number, ended: boolean) => void; onLayout: (layout: PilotLayout) => void; onError: () => void }) {
  const kit = new SceneKit(host, events.onError, { alpha: true });
  kit.scene.background = null; kit.scene.fog = null;
  // A grass floor wide enough for kicks and two fighters, with a floor grid of 25 cm squares on demand.
  const floor = new T.Mesh(new T.CircleGeometry(2.8, 48), new T.MeshStandardMaterial({ color: 0x63b54f, roughness: .9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; kit.scene.add(floor);
  const rim = new T.Mesh(new T.CylinderGeometry(2.8, 2.55, .3, 48, 1, true), new T.MeshStandardMaterial({ color: 0x9a7556, roughness: .95, flatShading: true }));
  rim.position.y = -.15; kit.scene.add(rim);
  const grid = new T.GridHelper(4, 16, 0x24412b, 0x3f6b3f);
  grid.position.y = .003; (grid.material as T.Material).transparent = true; (grid.material as T.Material).opacity = .7; kit.scene.add(grid);

  const figures = new Map<string, { figure: ReturnType<typeof riggedFigure>; clip?: T.AnimationClip }>();
  let scene: PilotScene | undefined, time = 0, last = performance.now(), frame = 0, sent = 0, ended = false, layout: PilotLayout = "single";
  let spacing: Spacing | undefined, effect: Effect | undefined, posed = 0, sink = 1;
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PATH_FPS = 30, at = (path: NonNullable<PilotFigure["path"]>, t: number, k: number) => {
    const f = Math.min(path.length - 1, Math.max(0, t * PATH_FPS)), i = Math.floor(f), a = path[i][k], b = path[Math.min(path.length - 1, i + 1)][k];
    return a + (b - a) * (f - i);
  };
  const keyOf = (f: PilotFigure) => `${f.pane ?? 0}/${f.id}/${f.color}`;

  /** Samples every figure at the timeline position `t`; the combo target stands where the spacing puts it. Cloth swings on while time runs forward. */
  function pose(t = time) {
    const passed = t - posed, dt = passed > 0 && passed < .1 ? passed : 0;
    posed = t;
    scene?.figures.forEach((f, i) => {
      const entry = figures.get(keyOf(f));
      if (!entry) return;
      const d = f.clip.duration, own = t * (f.rate ?? 1);
      const local = f.loop ? own % d : Math.min(own, d), group = entry.figure.group;
      if (f.path) {
        const up = at(f.path, local, 1);
        group.position.set(0, up < 0 ? up * sink : up, (f.z ?? 0) + (f.facing ?? 1) * at(f.path, local, 0));
      }
      entry.figure.update(dt, Math.min(local, d - 1e-4) / d);
      if (spacing && i === scene!.spacing!.target) entry.figure.group.position.z = spacing.target(t);
      if (spacing && i === scene!.spacing!.attacker) entry.figure.group.position.z = spacing.attacker(t);
    });
  }
  /** Measures the combo target's spacing on the figures as shown; without it the target keeps its `z`. */
  function space(next: PilotScene) {
    spacing = undefined;
    const plan = next.spacing, attacker = plan && figures.get(keyOf(next.figures[plan.attacker])), target = plan && figures.get(keyOf(next.figures[plan.target]));
    if (!plan || !attacker || !target) return;
    target.figure.group.position.z = 0; attacker.figure.group.position.z = 0;
    spacing = comboSpacing(plan.hits, t => pose(t), attacker.figure.group, target.figure.group, FIGURE_HEIGHT);
    if (!spacing) target.figure.group.position.z = next.figures[plan.target].z ?? 0;
  }
  /** Effects of a special attack or a fatality, measured on the figures as shown. */
  function dress(next: PilotScene) {
    sink = 1;
    const of = (i: number) => figures.get(keyOf(next.figures[i]))?.figure.group, sample = (t: number) => { pose(t); kit.scene.updateMatrixWorld(true); };
    if (!next.effects) return;
    if ("slam" in next.effects) { const own = of(next.figures.length - 1); if (own) effect = createSlam(kit.scene, own, next.effects.slam, sample, calm); return; }
    const spec = next.effects.pair, attacker = of(0), victim = of(1);
    if (!attacker || !victim) return;
    // Depths in the loser's path are meant for one hip height; other legs sink as far in proportion.
    sample((spec.holes.at(-1)! + 200) / 1000);
    const hips = victim.getObjectByName("Hips") ?? victim.getObjectByName("pelvis");
    if (hips) sink = (hips.getWorldPosition(new T.Vector3()).y - victim.position.y) / spec.hipHeight;
    effect = createFatality(kit.scene, attacker, { group: victim, id: next.figures[1].id }, spec, sample, calm);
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
    if (effect) { kit.scene.updateMatrixWorld(true); effect.update(time); }
    grid.visible = view.grid;
    const { width, height } = host.getBoundingClientRect();
    const split = Boolean(scene?.split), next: PilotLayout = !split ? "single" : width > height * 1.1 ? "cols" : "rows";
    if (next !== layout) { layout = next; events.onLayout(layout); host.dataset.layout = layout; }
    const panes = layout === "single" ? [{ x: 0, y: 0, w: width, h: height, pane: -1 }]
      : layout === "rows" ? [{ x: 0, y: 0, w: width, h: height / 2, pane: 0 }, { x: 0, y: height / 2, w: width, h: height / 2, pane: 1 }]
      : [{ x: 0, y: 0, w: width / 2, h: height, pane: 0 }, { x: width / 2, y: 0, w: width / 2, h: height, pane: 1 }];
    const renderer = kit.renderer;
    renderer.setScissorTest(layout !== "single");
    for (const p of panes) {
      if (!p.w || !p.h) continue;
      for (const [key, entry] of figures) entry.figure.group.visible = p.pane < 0 || key.startsWith(`${p.pane}/`);
      // WebGL counts viewport rows from the bottom.
      const bottom = height - p.y - p.h;
      renderer.setViewport(p.x, bottom, p.w, p.h); renderer.setScissor(p.x, bottom, p.w, p.h);
      frameCamera(view.camera, p.w / p.h);
      renderer.render(kit.scene, kit.camera);
    }
    renderer.setScissorTest(false);
    frame = requestAnimationFrame(render);
  }

  function topAt() {
    const top = scene?.top;
    if (!Array.isArray(top)) return top;
    let height = top[0][1];
    for (let i = 1; i < top.length; i++) height += (top[i][1] - top[i - 1][1]) * T.MathUtils.smoothstep(time, top[i - 1][0], top[i][0]);
    return height;
  }
  /** Frames the figure height and the action's width along the facing axis from the chosen side. */
  function frameCamera(camera: PilotCamera, aspect: number) {
    const tan = Math.tan(T.MathUtils.degToRad(kit.camera.fov / 2));
    const width = spacing ? spacing.far + 1.3 : scene?.width ?? 2, center = spacing ? spacing.far / 2 : scene?.center ?? .25;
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
      scene = next; time = 0; ended = false;
      space(next);
      if (read().effects) {
        for (const entry of figures.values()) entry.figure.group.userData.measuring = true;
        dress(next);
        for (const entry of figures.values()) entry.figure.group.userData.measuring = false;
      }
      host.dataset.figures = next.figures.map(f => `${f.id}:${f.clip.name}`).join(" ");
      if (spacing) host.dataset.spacing = spacing.hits.map(h => (h.target - h.attacker).toFixed(3)).join(" "); else delete host.dataset.spacing;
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
      for (const name of ["figures", "layout", "spacing"]) delete host.dataset[name];
    }
  };
}

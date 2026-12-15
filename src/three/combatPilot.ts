import * as T from "three";
import { SceneKit } from "./sceneKit";
import { characterKit, riggedFigure, type FigureId } from "./riggedFigure";
import { combatFile } from "./animationStyles";

/**
 * Stage of the combat animation pilot (docs/minigames/kampfanimationen-pilot.md): the new clips
 * next to the existing ones, two combos with a reacting target. A developer preview inside the
 * figure gallery; the clips are not used by any game.
 */

/** The pilot pack of a figure's skeleton (next to the existing combat pack, outside the PWA cache). */
export const pilotFile = (id: FigureId) => combatFile(id)?.replace("combat.", "lab/combat-pilot.");

/** One figure on the stage. Its clip runs at `rate` seconds per second of the timeline; `loop` repeats it on its own length. */
export interface PilotFigure {
  id: FigureId; clip: T.AnimationClip; color: number;
  rate?: number; loop?: boolean;
  /** Position along the facing axis and direction: 1 faces +Z (to the right in the side view), -1 faces back. */
  z?: number; facing?: 1 | -1;
  /** Viewport: with `split`, pane 0 shows the old clip and pane 1 the new one. */
  pane?: 0 | 1;
}
export interface PilotScene {
  figures: PilotFigure[];
  /** Length of the timeline in seconds; free-running loops ignore it. */
  length: number; loops: boolean; split: boolean;
  /** What the camera frames along the facing axis: middle and width in metres. */
  center: number; width: number;
}
export type PilotCamera = "side" | "mirror" | "angle" | "front";
export interface PilotView { paused: boolean; speed: number; repeat: boolean; camera: PilotCamera; grid: boolean }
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
  const keyOf = (f: PilotFigure) => `${f.pane ?? 0}/${f.id}/${f.color}`;

  /** Samples every figure at the timeline position `time`. */
  function pose() {
    for (const f of scene?.figures ?? []) {
      const entry = figures.get(keyOf(f));
      if (!entry) continue;
      const d = f.clip.duration, at = time * (f.rate ?? 1);
      const local = f.loop ? at % d : Math.min(at, d);
      entry.figure.update(0, Math.min(local, d - 1e-4) / d);
    }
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

  /** Frames the figure height and the action's width along the facing axis from the chosen side. */
  function frameCamera(camera: PilotCamera, aspect: number) {
    const tan = Math.tan(T.MathUtils.degToRad(kit.camera.fov / 2)), width = scene?.width ?? 2, center = scene?.center ?? .25;
    const [dx, dz] = DIRECTIONS[camera];
    // Seen from the front the action is narrow, from the side it spans `width`.
    const across = Math.abs(dx) * width + Math.abs(dz) * 1.4;
    const distance = Math.max(FRAME_HEIGHT / 2 / tan, across / 2 / (tan * aspect)) + .4;
    kit.camera.aspect = aspect; kit.camera.updateProjectionMatrix();
    kit.camera.position.set(dx * distance, LOOK_Y + .12, center + dz * distance);
    kit.camera.lookAt(0, LOOK_Y, center);
  }

  frame = requestAnimationFrame(render);
  return {
    /** Shows a scene from the start of its timeline; figures of the previous scene are reused where they stay. */
    show(next: PilotScene) {
      const wanted = new Set(next.figures.map(keyOf));
      for (const [key, entry] of figures) if (!wanted.has(key)) { kit.scene.remove(entry.figure.group); entry.figure.dispose(); figures.delete(key); }
      for (const f of next.figures) {
        let entry = figures.get(keyOf(f));
        if (!entry) {
          entry = { figure: riggedFigure(characterKit(), f.id, 0, f.color, FIGURE_HEIGHT) };
          entry.figure.group.traverse(o => { if ((o as T.Mesh).isMesh) o.castShadow = true; });
          figures.set(keyOf(f), entry); kit.scene.add(entry.figure.group);
        }
        if (entry.clip !== f.clip) { entry.figure.preview(f.clip); entry.clip = f.clip; }
        entry.figure.group.position.set(0, 0, f.z ?? 0);
        entry.figure.group.rotation.y = f.facing === -1 ? Math.PI : 0;
      }
      scene = next; time = 0; ended = false;
      host.dataset.figures = next.figures.map(f => `${f.id}:${f.clip.name}`).join(" ");
      pose(); report(true);
    },
    /** Jumps to `t` seconds of the timeline (scrubbing, single frames, restart). */
    seek(t: number) {
      if (!scene) return;
      time = Math.max(0, scene.loops ? t : Math.min(scene.length, t)); ended = false;
      pose(); report(true);
    },
    dispose() {
      cancelAnimationFrame(frame);
      for (const entry of figures.values()) entry.figure.dispose();
      figures.clear(); kit.dispose();
      for (const name of ["figures", "layout"]) delete host.dataset[name];
    }
  };
}

import * as T from "three";
import type { RiggedCharacterId } from "../../shared/characters";
import { SceneKit } from "./sceneKit";
import { OWN_SHOTS, RIGGED_SPECS, characterKit, riggedFigure, type ClipSet, type LoopState, type OneShot, type RiggedFigure } from "./riggedFigure";

/** What the gallery shows; read every frame. A new `shotSeq` starts `shot` once. */
export interface GalleryView {
  id: RiggedCharacterId; color: number; loop: LoopState;
  /** Animation style (see animationStyles.ts) and its loaded clips; no clips: the model's own. */
  style: string; clips?: ClipSet;
  shot?: OneShot; shotSeq: number;
  /** Turn of the figure in radians; eased towards unless `reduce` or `dragging`. */
  angle: number; dragging: boolean; reduce: boolean;
  paused: boolean; speed: number;
}
/** Draw load and skeleton of the shown figure; own models also name their bones (parent first). */
export interface FigureStats { triangles: number; bones: number; meshes: number; boneNames?: string[] }

/** Clip lengths of a figure in seconds, by clip name (after `loadCharacterKit()` with the figure); `set` for another style. */
export function clipDurations(id: RiggedCharacterId, set?: ClipSet): Record<string, number> {
  const spec = RIGGED_SPECS[id], clips = spec.kind === "own" ? set?.clips ?? characterKit().own[spec.file]?.clips ?? [] : characterKit().clips;
  return Object.fromEntries(clips.map(clip => [clip.name, clip.duration]));
}

/** Developer gallery: one rigged figure on a small floating island, transparent over the stage's CSS sky. */
export function createFigureGallery(host: HTMLElement, read: () => GalleryView, events: { onStats: (stats: FigureStats) => void; onShotEnd: (seq: number) => void; onError: () => void }) {
  const kit = new SceneKit(host, events.onError, { alpha: true }), turntable = new T.Group();
  kit.scene.background = null; kit.scene.fog = null; kit.scene.add(turntable);
  // Island pedestal: grass on a faceted rock that tapers downwards.
  const rock = new T.MeshStandardMaterial({ color: 0x9a7556, roughness: .95, flatShading: true });
  const grass = new T.Mesh(new T.CylinderGeometry(1.05, .98, .16, 32), new T.MeshStandardMaterial({ color: 0x63b54f, roughness: .9 }));
  grass.position.y = -.08; grass.receiveShadow = true; kit.scene.add(grass);
  const base = new T.Mesh(new T.ConeGeometry(.97, 1.1, 8, 2), rock);
  base.rotation.x = Math.PI; base.position.y = -.71; base.castShadow = true; kit.scene.add(base);

  let figure: RiggedFigure | undefined, shown = "", loop: LoopState | undefined, seq = 0, shotLeft = 0, turn = read().angle, last = performance.now(), frame = 0;
  // The camera rises with the hips (climbing gains 1 m), so the whole body stays in frame.
  let hips: T.Object3D | undefined, rest = 0, rise = 0;
  const hipHeight = () => hips!.getWorldPosition(new T.Vector3()).y;
  let durations: Record<string, number> = {}, mapped = false;
  const key = (view: GalleryView) => `${view.id}/${view.color}/${RIGGED_SPECS[view.id].kind === "own" ? view.style : ""}`;

  function build(view: GalleryView) {
    // A one-shot that was running ends with its figure.
    if (shotLeft > 0) events.onShotEnd(seq);
    if (figure) {
      turntable.remove(figure.group); figure.dispose();
      // Shared kit geometry is uploaded again on its next use.
      figure.group.traverse(o => (o as T.Mesh).geometry?.dispose());
    }
    const own = RIGGED_SPECS[view.id].kind === "own", set = own ? view.clips : undefined;
    figure = riggedFigure(characterKit(), view.id, 0, view.color, 1.65, set);
    turntable.add(figure.group);
    shown = key(view); loop = undefined; shotLeft = 0; seq = view.shotSeq;
    durations = clipDurations(view.id, set); mapped = own && !set?.byState;
    host.dataset.character = view.id; host.dataset.shot = ""; host.dataset.style = own ? view.style : "";
    const stats: FigureStats = { triangles: 0, bones: 0, meshes: 0 };
    figure.group.traverse(o => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      stats.meshes++; stats.triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    });
    // Skeleton: every joint below "root" (built figures carry it as plain nodes, humans as bones); own models: their bones.
    const root = figure.group.getObjectByName("root");
    if (root) root.traverse(o => { if (!(o as T.Mesh).isMesh) stats.bones++; });
    else { stats.boneNames = []; figure.group.traverse(o => { if ((o as T.Bone).isBone) { stats.bones++; stats.boneNames!.push(o.name); } }); }
    events.onStats(stats);
    figure.group.updateMatrixWorld(true);
    hips = figure.group.getObjectByName("pelvis") ?? figure.group.getObjectByName("Hips"); rest = hips ? hipHeight() : 0; rise = 0;
  }

  const render = (now: number) => {
    const view = read(), dt = Math.min(.1, Math.max(0, (now - last) / 1000)), step = view.paused ? 0 : dt * view.speed;
    last = now;
    if (key(view) !== shown) build(view);
    const fig = figure!;
    if (view.loop !== loop) { fig.setLoop(view.loop); loop = view.loop; host.dataset.loop = view.loop; }
    if (view.shotSeq !== seq) {
      seq = view.shotSeq;
      if (view.shot) { fig.play(view.shot); shotLeft = durations[(mapped ? OWN_SHOTS[view.shot] : view.shot) ?? ""] ?? 0; host.dataset.shot = view.shot; }
      if (!shotLeft) { host.dataset.shot = ""; events.onShotEnd(seq); }
    }
    if (shotLeft > 0 && (shotLeft -= step) <= 0) { host.dataset.shot = ""; events.onShotEnd(seq); }
    fig.update(step);
    turn = view.reduce || view.dragging ? view.angle : turn + (view.angle - turn) * (1 - Math.exp(-dt * 10));
    turntable.rotation.y = turn;
    // Fill the stage with the figure; narrow stages step back to keep the island's width.
    const target = hips ? Math.max(0, hipHeight() - rest) : 0;
    rise = view.reduce ? target : rise + (target - rise) * (1 - Math.exp(-dt * 4));
    const distance = Math.max(3.5, 2.75 / kit.camera.aspect);
    kit.camera.position.set(0, 1.1 + rise, distance); kit.camera.lookAt(0, .76 + rise, 0);
    kit.render();
    frame = requestAnimationFrame(render);
  };
  frame = requestAnimationFrame(render);
  return {
    dispose() {
      cancelAnimationFrame(frame); figure?.dispose(); kit.dispose();
      for (const name of ["character", "loop", "shot", "style"]) delete host.dataset[name];
    }
  };
}

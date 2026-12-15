import * as T from "three";
import { SceneKit } from "./sceneKit";
import { FIGURE_SPECS, ownShotClip, characterKit, looksOf, riggedFigure, type ClipSet, type FigureId, type LookChoice, type LookGroup, type LoopState, type OneShot } from "./riggedFigure";

/** What the gallery shows; read every frame. A new `shotSeq` starts `shot` once. */
export interface GalleryView {
  id: FigureId; color: number; loop: LoopState;
  /** Animation style (see animationStyles.ts) and its loaded clips; no clips: the model's own. */
  style: string; clips?: ClipSet;
  preview?: T.AnimationClip;
  shot?: OneShot; shotSeq: number;
  /** Chosen looks of a figure that brings some (`figureLooks`); changes show without restarting the animation. */
  look: LookChoice;
  /** Turn of the figure in radians; eased towards unless `reduce` or `dragging`. */
  angle: number; dragging: boolean; reduce: boolean;
  /** Magnification 1 … ZOOM_MAX: closer in, the camera aims from the middle of the body towards the face. */
  zoom: number;
  /** Zoomed in: the view moved up (+) or down in metres. */
  lift: number;
  paused: boolean; speed: number;
}
export const ZOOM_MAX = 6;
/** Height the camera looks at with the whole figure in view; it rises above the eye line by a fixed share of the distance. */
const BODY_Y = .76, ABOVE = .34;
/** Closest camera distance for a human head; bigger heads keep about twice their height. */
const NEAR = .58;

/** Draw load (what shows: meshes a look hides do not count) and skeleton of the shown figure; own models also name their bones (parent first). */
export interface FigureStats { triangles: number; bones: number; meshes: number; boneNames?: string[] }

/** Clip lengths of a figure in seconds, by clip name (after `loadCharacterKit()` with the figure); `set` for another style. */
export function clipDurations(id: FigureId, set?: ClipSet): Record<string, number> {
  const spec = FIGURE_SPECS[id], clips = spec.kind === "own" ? set?.clips ?? characterKit().own[spec.file]?.clips ?? [] : characterKit().clips;
  return Object.fromEntries(clips.map(clip => [clip.name, clip.duration]));
}

/** The looks a figure brings (Mili: clothes, colour, face, hairstyle, hair colour); none for most. After `loadCharacterKit()` with the figure. */
export function figureLooks(id: FigureId): LookGroup[] {
  const spec = FIGURE_SPECS[id], model = spec.kind === "own" ? characterKit().own[spec.file]?.scene : undefined;
  return model ? looksOf(model) : [];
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

  let preview: T.AnimationClip | undefined;
  let figure: ReturnType<typeof riggedFigure> | undefined, shown = "", loop: LoopState | undefined, seq = 0, shotLeft = 0, turn = read().angle, last = performance.now(), frame = 0;
  // The camera rises with the hips (climbing gains 1 m), so the whole body stays in frame.
  let hips: T.Object3D | undefined, rest = 0, rise = 0;
  // Zoom aims at the face and follows the head bone through every animation. That bone sits at the jaw
  // in Quaternius' rig and at the nose in Max's prototype rig (own models), a little below the middle of the
  // face in both; robot and monster carry their head as meshes on it, whose middle and height set aim and
  // closest distance.
  let headBone: T.Object3D | undefined, faceAbove = 0, near = NEAR, face = 1.45, zoom = read().zoom, lift = read().lift;
  const headY = () => headBone ? headBone.getWorldPosition(new T.Vector3()).y + faceAbove : face;
  const hipHeight = () => hips!.getWorldPosition(new T.Vector3()).y;
  let durations: Record<string, number> = {}, mapped = false, stats: FigureStats = { triangles: 0, bones: 0, meshes: 0 }, dressed = "";
  const key = (view: GalleryView) => `${view.id}/${view.color}/${view.preview ? "combat" : FIGURE_SPECS[view.id].kind === "own" ? view.style : ""}`;

  /** Shows the chosen looks (`data-look`: the option shown per group) and sends the draw load of what shows. */
  function dress(view: GalleryView) {
    figure!.setLook(view.look); dressed = JSON.stringify(view.look);
    host.dataset.look = figureLooks(view.id).map(group => `${group.id}=${(group.options.find(o => o.id === view.look[group.id]) ?? group.options[0]).id}`).join(" ");
    stats = { ...stats, triangles: 0, meshes: 0 };
    figure!.group.traverseVisible(o => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      stats.meshes++; stats.triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    });
    events.onStats(stats);
  }

  function build(view: GalleryView) {
    // A one-shot that was running ends with its figure.
    if (shotLeft > 0) events.onShotEnd(seq);
    if (figure) {
      turntable.remove(figure.group); figure.dispose();
      // Shared kit geometry is uploaded again on its next use.
      figure.group.traverse(o => (o as T.Mesh).geometry?.dispose());
    }
    const own = FIGURE_SPECS[view.id].kind === "own", set = own ? view.clips : undefined;
    figure = riggedFigure(characterKit(), view.id, 0, view.color, 1.65, set);
    turntable.add(figure.group);
    shown = key(view); preview = undefined; loop = undefined; shotLeft = 0; seq = view.shotSeq;
    durations = clipDurations(view.id, set); mapped = own && !set?.byState;
    host.dataset.character = view.id; host.dataset.shot = ""; host.dataset.style = own ? view.style : "";
    stats = { triangles: 0, bones: 0, meshes: 0 };
    // Skeleton: every joint below "root" (built figures carry it as plain nodes, humans as bones); own models: their bones.
    const root = figure.group.getObjectByName("root");
    if (root) root.traverse(o => { if (!(o as T.Mesh).isMesh) stats.bones++; });
    else { stats.boneNames = []; figure.group.traverse(o => { if ((o as T.Bone).isBone) { stats.bones++; stats.boneNames!.push(o.name); } }); }
    dress(view);
    figure.group.updateMatrixWorld(true);
    hips = figure.group.getObjectByName("pelvis") ?? figure.group.getObjectByName("Hips"); rest = hips ? hipHeight() : 0; rise = 0;
    const kind = FIGURE_SPECS[view.id].kind, built = kind === "robot" || kind === "monster";
    headBone = figure.group.getObjectByName("Head"); faceAbove = view.id === "rig_sonnenschmied" ? .135 : own ? .035 : .045; near = NEAR;
    if (headBone && built) {
      const box = new T.Box3();
      headBone.traverse(o => { if ((o as T.Mesh).isMesh && !o.userData.extra) box.expandByObject(o); });
      faceAbove = box.getCenter(new T.Vector3()).y - headBone.getWorldPosition(new T.Vector3()).y;
      near = Math.max(NEAR, 2 * (box.max.y - box.min.y));
    }
    face = headBone ? headY() : new T.Box3().setFromObject(figure.group).max.y - .2;
  }

  const render = (now: number) => {
    const view = read(), dt = Math.min(.1, Math.max(0, (now - last) / 1000)), step = view.paused ? 0 : dt * view.speed;
    last = now;
    if (key(view) !== shown) build(view);
    else if (JSON.stringify(view.look) !== dressed) dress(view);
    const fig = figure!;
    if (view.preview) {
      if (preview !== view.preview) {
        preview = view.preview; fig.preview(preview); host.dataset.loop = preview.name;
      }
    } else if (view.loop !== loop) { fig.setLoop(view.loop); loop = view.loop; host.dataset.loop = view.loop; }
    if (!view.preview && view.shotSeq !== seq) {
      seq = view.shotSeq;
      if (view.shot) { fig.play(view.shot); shotLeft = durations[(mapped ? ownShotClip(view.id, view.shot) : view.shot) ?? ""] ?? 0; host.dataset.shot = view.shot; }
      if (!shotLeft) { host.dataset.shot = ""; events.onShotEnd(seq); }
    }
    if (shotLeft > 0 && (shotLeft -= step) <= 0) { host.dataset.shot = ""; events.onShotEnd(seq); }
    fig.update(step);
    turn = view.reduce || view.dragging ? view.angle : turn + (view.angle - turn) * (1 - Math.exp(-dt * 10));
    turntable.rotation.y = turn;
    // Fill the stage with the figure; narrow stages step back to keep the island's width.
    const target = hips ? Math.max(0, hipHeight() - rest) : 0;
    rise = view.reduce ? target : rise + (target - rise) * (1 - Math.exp(-dt * 4));
    const follow = view.reduce || view.dragging ? 1 : 1 - Math.exp(-dt * 12);
    zoom += (view.zoom - zoom) * follow; lift += (view.lift - lift) * follow;
    host.dataset.zoom = view.zoom.toFixed(2);
    face += (headY() - face) * (view.reduce ? 1 : 1 - Math.exp(-dt * 8));
    // From the whole figure (zoom 1) to the face (ZOOM_MAX): the distance shrinks evenly per zoom step.
    const far = Math.max(3.5, 2.75 / kit.camera.aspect), distance = far * (Math.min(near, far) / far) ** (Math.log(zoom) / Math.log(ZOOM_MAX));
    const toFace = far > near ? (far - distance) / (far - near) : 0, wide = BODY_Y + rise;
    const lookY = Math.min(face + .3, Math.max(.1, wide + (face - wide) * toFace + lift));
    kit.camera.position.set(0, lookY + ABOVE * distance / far, distance); kit.camera.lookAt(0, lookY, 0);
    kit.render();
    frame = requestAnimationFrame(render);
  };
  frame = requestAnimationFrame(render);
  return {
    dispose() {
      cancelAnimationFrame(frame); figure?.dispose(); kit.dispose();
      for (const name of ["character", "loop", "shot", "style", "zoom", "look"]) delete host.dataset[name];
    }
  };
}

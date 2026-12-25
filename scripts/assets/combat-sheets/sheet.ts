/**
 * Page for scripts/assets/render-combat-sheets.mjs: renders contact sheets of combat clips on the
 * gallery figures (same loader, hip scaling and fist morph as the gallery). Not part of the app build.
 */
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { characterKit, loadCharacterKit, riggedFigure, type FigureId } from "../../../src/three/riggedFigure";
import { combatFile } from "../../../src/three/animationStyles";
import { codexFile, pilotFile, withFist, type PilotStage } from "../../../src/three/combatPilot";

type View = "side" | "mirror" | "angle" | "front";
/** One row of a sheet: a clip from the pilot pack of `tier` (0 = the existing pack) seen from `view`. */
type Row = { label: string; tier: 0 | PilotStage; clip: string; view: View; phase?: boolean; codex?: boolean };
type Sheet = { figure: FigureId; rows: Row[]; times: number[]; labels: string[]; duration: number; size: number; cols: number };

/** Camera directions in XZ as in the pilot stage: the side view sees a figure facing +Z from its left. */
const DIRECTIONS: Record<View, [number, number]> = { side: [-1, 0], mirror: [1, 0], angle: [-Math.cos(.62), Math.sin(.62)], front: [0, 1] };
const FIGURE_HEIGHT = 1.65, FOV = 30, LABEL = 18, HEADER = 22;

const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = T.SRGBColorSpace; renderer.shadowMap.enabled = true;
const scene = new T.Scene(); scene.background = new T.Color(0xd8e6ea);
scene.add(new T.HemisphereLight(0xf2fbff, 0x8a9a80, 1.7));
const sun = new T.DirectionalLight(0xfff4d5, 2); sun.position.set(-3, 6, 4); sun.castShadow = true; scene.add(sun);
// 10 cm grid to judge foot sliding and floor contact.
const grid = new T.GridHelper(6, 60, 0x557080, 0x9fb4bd); (grid.material as T.Material).depthWrite = false; scene.add(grid);
const floor = new T.Mesh(new T.PlaneGeometry(12, 12), new T.MeshStandardMaterial({ color: 0xe8eef0 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -.002; floor.receiveShadow = true; scene.add(floor);
const camera = new T.PerspectiveCamera(FOV, 1, .05, 50);

const packs = new Map<string, Promise<T.AnimationClip[]>>();
const clipsOf = (file: string) => {
  if (!packs.has(file)) packs.set(file, new GLTFLoader().loadAsync(`/models/${file}`).then(g => g.animations));
  return packs.get(file)!;
};
async function clipOf(figure: FigureId, row: Row) {
  const file = row.tier ? pilotFile(figure, row.tier) : combatFile(figure);
  if (!file) throw new Error(`${figure} hat kein Kampfpaket`);
  const clip = (await clipsOf(row.codex ? codexFile(file) : file)).find(c => c.name === row.clip);
  if (!clip) throw new Error(`${row.clip} fehlt in ${file}`);
  return row.tier ? withFist(figure, clip) : clip;
}

async function sheet(s: Sheet) {
  const fig = riggedFigure(characterKit(), s.figure, 0, 0x398fe2, FIGURE_HEIGHT);
  scene.add(fig.group);
  try {
    const clips = await Promise.all(s.rows.map(r => clipOf(s.figure, r)));
    // Time in a row: the clip time, or the same phase of the new clip for comparison rows.
    const at = (i: number, t: number) => Math.min(clips[i].duration - 1e-4, s.rows[i].phase ? t / s.duration * clips[i].duration : t);
    const pose = (i: number, t: number) => { fig.preview(clips[i]); fig.update(0, at(i, t) / clips[i].duration); fig.group.updateMatrixWorld(true); };
    // Frame every row on the bones over all of its frames, so falls and lunges stay in the picture.
    const frames = s.rows.map((row, i) => {
      const box = new T.Box3(), p = new T.Vector3();
      for (const t of s.times) { pose(i, t); fig.group.traverse(o => { if ((o as T.Bone).isBone) box.expandByPoint(o.getWorldPosition(p)); }); }
      const [dx, dz] = DIRECTIONS[row.view], across = Math.abs(dz) * (box.max.x - box.min.x) + Math.abs(dx) * (box.max.z - box.min.z);
      const height = Math.max(2.1, box.max.y + .35, across + .6), center = box.getCenter(new T.Vector3());
      return { dx, dz, center, height };
    });
    // A/B pairs share the exact same framing. Keep the existing game's camera independent.
    s.rows.forEach((row, i) => {
      if (!row.codex) return;
      const a = frames[i - 1], b = frames[i];
      a.height = b.height = Math.max(a.height, b.height) + Math.abs(a.center.z - b.center.z);
      a.center.lerp(b.center, .5);
      b.center.copy(a.center);
    });
    const rows = s.rows.length, cols = Math.min(s.cols, s.times.length), lines = Math.ceil(s.times.length / cols);
    const out = document.createElement("canvas");
    out.width = cols * s.size; out.height = rows * lines * (s.size + LABEL) + rows * HEADER;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, out.width, out.height);
    renderer.setSize(s.size, s.size, false); camera.aspect = 1; camera.updateProjectionMatrix();
    let y = 0;
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = "#1d2a33"; ctx.font = "bold 14px sans-serif"; ctx.fillText(s.rows[i].label, 6, y + 16); y += HEADER;
      const { dx, dz, center, height } = frames[i], dist = height / 2 / Math.tan(FOV / 2 * Math.PI / 180), look = new T.Vector3(center.x, height / 2 - .05, center.z);
      camera.position.set(look.x + dx * dist, look.y + .12, look.z + dz * dist); camera.lookAt(look);
      s.times.forEach((t, j) => {
        pose(i, t); renderer.render(scene, camera);
        const x = j % cols * s.size, top = y + Math.floor(j / cols) * (s.size + LABEL);
        ctx.drawImage(renderer.domElement, x, top);
        ctx.fillStyle = "#1d2a33"; ctx.font = "12px sans-serif"; const label = !s.rows[i].codex && s.rows[i + 1]?.codex ? s.labels[j].split(", ").slice(0, 2).join(", ") : s.labels[j];
        ctx.fillText(label, x + 4, top + s.size + 13, s.size - 8);
        ctx.strokeStyle = "#ffffff"; ctx.strokeRect(x + .5, top + .5, s.size - 1, s.size - 1);
      });
      y += lines * (s.size + LABEL);
    }
    return out.toDataURL("image/png");
  } finally { scene.remove(fig.group); fig.dispose(); }
}

Object.assign(window, { sheets: { ready: (ids: string[]) => loadCharacterKit(ids).then(() => true), sheet } });
document.body.dataset.ready = "true";

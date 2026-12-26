/**
 * Builds own rigged figures (own skeleton, own clips) from FBX sources in
 * src/3DModels into public/models/:
 *
 * - <file>.glb        skinned mesh, skeleton and the figure's clips; materials
 *                     only carry their names (fabric, hardware)
 * - tex/<file>.png    the colour palette the UVs point into
 *
 * and the same figure for the Unity project (unity/GoldenSchmidtUnity/Assets/GSG/Models/):
 * one material ("palette") so the comic outline can follow as a second material.
 *
 * Only what the game uses stays: position, normal, uv and skin attributes with
 * shared vertices; rotations of all bones plus the hip position, ~30 keys per
 * second. The figure faces +Z and stands on y = 0 (riggedFigure.ts scales it).
 * Run: node scripts/assets/build-own-figures.mjs [--inspect]
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { compactGlb } from "./compact-glb.mjs";
import * as T from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";

globalThis.self = globalThis; globalThis.window = globalThis;
// Embedded textures are not decoded here (the palette is copied as a file).
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
globalThis.ProgressEvent ??= class extends Event { constructor(type, init = {}) { super(type); Object.assign(this, init); } };
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const OUT = "public/models";
const UNITY = "unity/GoldenSchmidtUnity/Assets/GSG/Models";
/**
 * Source clip (name ending) → clip name in the game file. Materials by source
 * name → name in the game file (riggedFigure.ts sets their look).
 */
export const OWN_FIGURES = [
  {
    file: "max_hornhelm", source: "src/3DModels/Max Hornhelm/Max_Hornhelm.fbx", palette: "src/3DModels/Max Hornhelm/Max_Palette.png",
    clips: { Idle: "idle", Run: "run", Jump: "jump", Punch: "punch" },
    materials: { Max_Fabric_and_skin: "fabric", Max_Hardware: "hardware" },
    hips: "Hips",
    // Unity draws the figure up to six times and once more for the contour: triangles are left out there
    // while the surface moves by less than this (metres, figure 2 m tall; from .003 on the rim of the
    // helmet gets spots). The app keeps them all.
    unityError: .002,
    // Pieces of the jump (frames at 24 fps) for the games, whose physics lifts the figure:
    // push-off to the top, the top pose held in the air, touch-down to standing.
    pieces: { clip: "jump", fps: 24, jumpStart: [7, 16], air: [15, 17], land: [21, 27] },
    // Prototype skeleton for further humans (see upgradeRig): a floor bone, a third spine bone
    // carrying neck and shoulders, thumb and finger group per hand.
    rig: {
      root: "Root",
      upperChest: { name: "UpperChest", parent: "Chest", child: "Neck", adopt: ["Neck", "ShoulderL", "ShoulderR"], blend: [1.22, 1.38] },
      hands: { HandL: { arm: "LowerArmL", thumb: "ThumbL", fingers: "FingersL" }, HandR: { arm: "LowerArmR", thumb: "ThumbR", fingers: "FingersR" } }
    }
  }
];

const inspect = process.argv.includes("--inspect");

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Pieces of a mesh that share no vertex: arrays of vertex indices (indexed geometry). */
function islands(geometry) {
  const parent = Int32Array.from({ length: geometry.attributes.position.count }, (_, i) => i), index = geometry.index.array;
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) { const a = find(index[t]); parent[find(index[t + 1])] = a; parent[find(index[t + 2])] = a; }
  const pieces = new Map();
  for (let i = 0; i < parent.length; i++) { const r = find(i); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(i); }
  return [...pieces.values()];
}

/**
 * Prototype skeleton: adds the bones the source rig lacks without changing how its clips look.
 * New bones rest with the identity rotation, so clips without tracks for them move the mesh as before.
 * - `root`: floor bone carrying the hips (identity in the rig's space: the hips' positions stay valid)
 * - `upperChest`: third spine bone between `parent` and `child`, carrying `adopt` (neck, shoulders);
 *   the parent's skin weights above `blend` (world height in metres, smooth) move to it
 * - `hands`: thumb and finger group per hand. The source builds each fist from separate pieces:
 *   the smallest is the thumb, the one closest to the wrist the palm, the others the four fingers.
 *   Each piece follows its bone rigidly; the pivots sit where the pieces start (knuckles, thumb base).
 * Root becomes the first joint (the skin's skeleton root); all other joints keep their order.
 */
function upgradeRig(figure, root, mesh, geometry, bones) {
  const rig = figure.rig, old = mesh.skeleton, list = [...old.bones], inverses = old.boneInverses.map(m => m.clone());
  const at = name => { const b = bones.get(name); if (!b) throw new Error(`${figure.file}: Knochen fehlt: ${name}`); return b; };
  const world = o => o.getWorldPosition(new T.Vector3());
  root.updateMatrixWorld(true);
  // A new bone under `parent` at a world position, identity rotation; bound like its parent.
  const add = (name, parent, position, bindLike = parent) => {
    const bone = new T.Bone(); bone.name = name;
    bone.position.copy(parent.worldToLocal(position.clone())); parent.add(bone); bone.updateMatrixWorld(true);
    const inverse = bone.matrixWorld.clone().invert().multiply(bindLike.matrixWorld).multiply(inverses[list.indexOf(bindLike)]);
    bones.set(name, bone);
    return { bone, inverse };
  };
  const added = [];
  const position = geometry.attributes.position, joints = geometry.attributes.skinIndex, weights = geometry.attributes.skinWeight, v = new T.Vector3();
  const vertexWorld = i => v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);

  // Third spine bone: halfway between parent and child; children keep their world rest.
  const chest = at(rig.upperChest.parent), upper = add(rig.upperChest.name, chest, world(chest).lerp(world(at(rig.upperChest.child)), .5));
  for (const name of rig.upperChest.adopt) { const child = at(name); if (child.parent !== chest) throw new Error(`${figure.file}: ${name} hängt nicht an ${chest.name}`); child.userData.sourcePosition = child.position.toArray(); upper.bone.add(child); child.position.sub(upper.bone.position); }
  added.push(upper);
  const chestJoint = list.indexOf(chest), upperJoint = list.length + added.length - 1;
  for (let i = 0; i < joints.count; i++) {
    const slot = [0, 1, 2, 3].find(k => joints.getComponent(i, k) === chestJoint && weights.getComponent(i, k) > 0);
    if (slot === undefined) continue;
    const share = smoothstep(...rig.upperChest.blend, vertexWorld(i).y), w = weights.getComponent(i, slot);
    if (share <= 1e-3) continue;
    if (share >= .999) { joints.setComponent(i, slot, upperJoint); continue; }
    // Split: the free (or weakest other) slot takes the upper share; weights are renormalised on compaction.
    const free = [0, 1, 2, 3].filter(k => k !== slot).sort((a, b) => weights.getComponent(i, a) - weights.getComponent(i, b))[0];
    weights.setComponent(i, slot, w * (1 - share)); joints.setComponent(i, free, upperJoint); weights.setComponent(i, free, w * share);
  }

  // Hands: thumb and fingers from the fist's pieces.
  const pieces = islands(geometry);
  for (const [handName, names] of Object.entries(rig.hands)) {
    const hand = at(handName), joint = list.indexOf(hand), wrist = world(hand), axis = wrist.clone().sub(world(at(names.arm))).normalize();
    const pure = pieces.filter(p => p.every(i => [0, 1, 2, 3].some(k => joints.getComponent(i, k) === joint && weights.getComponent(i, k) > .999)));
    const along = i => vertexWorld(i).sub(wrist).dot(axis), centre = p => p.reduce((s, i) => s + along(i), 0) / p.length;
    if (pure.length !== 6) throw new Error(`${figure.file}: ${handName}: erwartet Handfläche, Daumen und vier Finger, gefunden ${pure.length} Teile`);
    const thumb = pure.reduce((a, b) => b.length < a.length ? b : a), rest = pure.filter(p => p !== thumb);
    const palm = rest.reduce((a, b) => centre(b) < centre(a) ? b : a), fingers = rest.filter(p => p !== palm).flat();
    // Pivot: where the pieces start along the arm, across their middle.
    const pivot = indices => {
      const start = Math.min(...indices.map(along)), mid = new T.Vector3();
      for (const i of indices) mid.add(vertexWorld(i)); mid.divideScalar(indices.length);
      return mid.addScaledVector(axis, start - mid.clone().sub(wrist).dot(axis));
    };
    for (const [name, indices] of [[names.thumb, thumb], [names.fingers, fingers]]) {
      const made = add(name, hand, pivot(indices));
      added.push(made);
      const index = list.length + added.length - 1;
      for (const i of indices) { joints.setXYZW(i, index, 0, 0, 0); weights.setXYZW(i, 1, 0, 0, 0); }
    }
  }

  // Floor bone under the hips: identity in the rig's space, first joint of the skin.
  const hips = at(figure.hips), rig0 = hips.parent, floor = new T.Bone(); floor.name = rig.root;
  rig0.add(floor); floor.add(hips); bones.set(rig.root, floor); root.updateMatrixWorld(true);
  const floorInverse = floor.matrixWorld.clone().invert().multiply(hips.matrixWorld).multiply(inverses[list.indexOf(hips)]);
  for (let i = 0; i < joints.count; i++) for (let k = 0; k < 4; k++) joints.setComponent(i, k, joints.getComponent(i, k) + 1);
  const skeleton = new T.Skeleton([floor, ...list, ...added.map(a => a.bone)], [floorInverse, ...inverses, ...added.map(a => a.inverse)]);
  mesh.bind(skeleton, mesh.bindMatrix);
}

/** Keys at most every `step` seconds (first and last stay). */
function thinTrack(t, step) {
  const stride = t.getValueSize(), times = [], values = []; let last = -1;
  for (let i = 0; i < t.times.length; i++) if (i === 0 || i === t.times.length - 1 || t.times[i] - last >= step - 1e-6) { times.push(t.times[i]); last = t.times[i]; for (let k = 0; k < stride; k++) values.push(t.values[i * stride + k]); }
  return new t.constructor(t.name, times, values);
}
/** Largest difference of a track's values from a constant. */
const spread = (t, rest) => { let d = 0; for (let i = 0; i < t.values.length; i++) d = Math.max(d, Math.abs(t.values[i] - rest[i % rest.length])); return d; };

async function build(figure) {
  const buffer = readFileSync(figure.source), root = new FBXLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), "");
  const bones = new Map(), meshes = [];
  root.traverse(o => { if (o.name) bones.set(o.name, o); if (o.isSkinnedMesh) meshes.push(o); });
  if (meshes.length !== 1) throw new Error(`${figure.file}: erwartet genau ein Mesh, gefunden ${meshes.length}`);
  const mesh = meshes[0];

  // Geometry: game attributes only, shared vertices, one group per material.
  let g = mesh.geometry;
  for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv", "skinIndex", "skinWeight"].includes(name)) g.deleteAttribute(name);
  const sourceMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const order = sourceMaterials.map((_, i) => i), triangles = g.attributes.position.count / 3;
  const byMaterial = order.map(m => { const list = []; for (const group of g.groups.filter(x => x.materialIndex === m)) for (let t = group.start / 3; t < (group.start + group.count) / 3; t++) list.push(t); return list; });
  const sorted = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const size = attr.itemSize, array = new attr.array.constructor(attr.count * size); let v = 0;
    for (const list of byMaterial) for (const t of list) for (let k = 0; k < 3; k++, v++) for (let c = 0; c < size; c++) array[v * size + c] = attr.array[(t * 3 + k) * size + c];
    sorted.setAttribute(name, new T.BufferAttribute(array, size, attr.normalized));
  }
  let start = 0;
  for (const [m, list] of byMaterial.entries()) { sorted.addGroup(start, list.length * 3, m); start += list.length * 3; }
  if (start / 3 !== triangles) throw new Error(`${figure.file}: Dreiecke ohne Material`);
  g = mergeVertices(sorted, 1e-5);
  if (figure.rig) upgradeRig(figure, root, mesh, g, bones);
  // Compact skinning data: bone numbers as bytes, weights as normalised 16-bit values.
  const joints = g.attributes.skinIndex, weights = g.attributes.skinWeight;
  g.setAttribute("skinIndex", new T.BufferAttribute(Uint8Array.from(joints.array), 4));
  const w = new Uint16Array(weights.count * 4);
  for (let v = 0; v < weights.count; v++) {
    const raw = [0, 1, 2, 3].map(k => weights.getComponent(v, k)), sum = raw.reduce((a, b) => a + b, 0) || 1;
    const q = raw.map(x => Math.round(x / sum * 65535)), top = q.indexOf(Math.max(...q));
    q[top] += 65535 - q.reduce((a, b) => a + b, 0); // the sum stays exactly 1
    w.set(q, v * 4);
  }
  g.setAttribute("skinWeight", new T.BufferAttribute(w, 4, true));
  mesh.geometry = g;
  mesh.material = sourceMaterials.map(m => {
    const name = figure.materials[m.name];
    if (!name) throw new Error(`${figure.file}: unbekanntes Material ${m.name}`);
    return new T.MeshStandardMaterial({ name });
  });
  mesh.castShadow = true;

  // Clips: renamed, rotations plus the hip position (other tracks must be constant).
  const clips = [];
  for (const [ending, name] of Object.entries(figure.clips)) {
    const clip = root.animations.find(c => c.name === ending || c.name.endsWith(`|${ending}`));
    if (!clip) throw new Error(`${figure.file}: Animation fehlt: ${ending}`);
    const tracks = [];
    for (const t of clip.tracks) {
      const [bone, prop] = t.name.split("."), node = bones.get(bone);
      if (!node) throw new Error(`${figure.file}: Spur ohne Knochen: ${t.name}`);
      if ((prop === "quaternion" && node.isBone) || (prop === "position" && bone === figure.hips)) { tracks.push(thinTrack(t, 1 / 30)); continue; }
      // Constant tracks must hold the rest (in the source hierarchy) and are dropped.
      const rest = prop === "position" ? node.userData.sourcePosition ?? node.position.toArray() : prop === "scale" ? node.scale.toArray() : prop === "quaternion" ? node.quaternion.toArray() : undefined;
      if (!rest || spread(t, rest) > 1e-3) throw new Error(`${figure.file}: bewegte Spur ${t.name} (${clip.name}) wird nicht übernommen`);
    }
    clips.push(new T.AnimationClip(name, clip.duration, tracks));
  }
  // Jump pieces without the hip rise above standing height: in the games the physics lifts
  // the whole figure, the clip's own rise would double the visible height.
  const { clip: whole, fps, ...pieces } = figure.pieces, source = clips.find(c => c.name === whole);
  const hipRest = clips.find(c => c.name === "idle").tracks.find(t => t.name === `${figure.hips}.position`).values.slice(0, 3);
  const up = hipRest.map(Math.abs).indexOf(Math.max(...hipRest.map(Math.abs)));
  for (const [name, [from, to]] of Object.entries(pieces)) {
    const piece = T.AnimationUtils.subclip(source, name, from, to, fps);
    for (const t of piece.tracks) if (t.name === `${figure.hips}.position`) for (let i = up; i < t.values.length; i += 3) t.values[i] = Math.min(t.values[i], hipRest[up]);
    clips.push(piece);
  }
  clips.forEach(c => c.optimize());

  // Facing +Z, feet on the ground (in the idle pose).
  const scene = new T.Group(); scene.name = figure.file; scene.add(root);
  root.updateMatrixWorld(true);
  const mixer = new T.AnimationMixer(root); mixer.clipAction(clips.find(c => c.name === "idle")).play(); mixer.update(0); root.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(mesh, true), size = box.getSize(new T.Vector3());
  // Front: the side the toes point to (relative to the hips) must be +Z.
  const hips = new T.Vector3(), toes = new T.Vector3(); bones.get(figure.hips).getWorldPosition(hips);
  for (const name of ["ToesL", "ToesR"]) { const p = new T.Vector3(); bones.get(name)?.getWorldPosition(p); toes.add(p.sub(hips)); }
  if (toes.z <= Math.abs(toes.x)) throw new Error(`${figure.file}: Figur schaut nicht nach +Z`);
  mixer.stopAllAction(); mixer.uncacheRoot(root);

  if (inspect) {
    console.log(figure.file, { box: [box.min.toArray().map(v => +v.toFixed(3)), box.max.toArray().map(v => +v.toFixed(3))], size: size.toArray().map(v => +v.toFixed(3)), toes: toes.toArray().map(v => +v.toFixed(3)) });
    console.log(" hierarchy:"); root.traverse(o => { if (!o.isBone) console.log("  ", o.type, o.name, o.rotation.toArray().slice(0, 3).map(v => +v.toFixed(3)), o.scale.toArray().map(v => +v.toFixed(3))); });
    for (const c of clips) {
      const hip = c.tracks.find(t => t.name === `${figure.hips}.position`);
      console.log(" clip", c.name, c.duration.toFixed(3), "tracks", c.tracks.length, "hip", hip ? Array.from({ length: hip.times.length }, (_, i) => `${hip.times[i].toFixed(2)}:${hip.values.slice(i * 3, i * 3 + 3).map(v => v.toFixed(3)).join("/")}`).join(" ") : "-");
    }
  }
  return { scene, clips, triangles, vertices: g.attributes.position.count };
}

/**
 * Leaves out triangles while the surface stays within `error` metres. The kept vertices are originals,
 * so normals, palette colour, bone numbers and weights stay as they are; unused ones are dropped.
 */
function lighter(geometry, error) {
  const count = geometry.attributes.position.count, position = Float32Array.from(geometry.attributes.position.array);
  const [index] = MeshoptSimplifier.simplify(Uint32Array.from(geometry.index.array), position, 3, 0, error, ["ErrorAbsolute"]);
  const place = new Int32Array(count).fill(-1), kept = [];
  for (const i of index) if (place[i] < 0) { place[i] = kept.length; kept.push(i); }
  const out = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const size = attr.itemSize, array = new attr.array.constructor(kept.length * size);
    kept.forEach((from, to) => { for (let c = 0; c < size; c++) array[to * size + c] = attr.array[from * size + c]; });
    out.setAttribute(name, new T.BufferAttribute(array, size, attr.normalized));
  }
  out.setIndex(new T.BufferAttribute(Uint16Array.from(index, i => place[i]), 1));
  return out;
}

await MeshoptSimplifier.ready;
mkdirSync(`${OUT}/tex`, { recursive: true });
mkdirSync(`${UNITY}/tex`, { recursive: true });
for (const figure of OWN_FIGURES) {
  const { scene, clips, triangles, vertices } = await build(figure);
  const exportGlb = () => new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false });
  const glb = await exportGlb();
  // Unity: fewer triangles, one primitive with one material; the toon look ignores roughness and metal. The UVs
  // count from the bottom of the palette (as the app loads it); glTFast expects glTF's top origin.
  let light = triangles;
  scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (figure.unityError) o.geometry = lighter(o.geometry, figure.unityError);
    light = o.geometry.index.count / 3;
    const uv = o.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    o.geometry.clearGroups(); o.material = new T.MeshStandardMaterial({ name: "palette" });
  });
  const unity = await exportGlb();
  if (!inspect) {
    writeFileSync(`${OUT}/${figure.file}.glb`, compactGlb(glb, { mesh: true })); copyFileSync(figure.palette, `${OUT}/tex/${figure.file}.png`);
    writeFileSync(`${UNITY}/${figure.file}.glb`, Buffer.from(unity)); copyFileSync(figure.palette, `${UNITY}/tex/${figure.file}.png`);
  }
  console.log(`${figure.file}.glb ${(glb.byteLength / 1024).toFixed(0)} KB (Unity ${(unity.byteLength / 1024).toFixed(0)} KB, ${light} Dreiecke), ${triangles} Dreiecke, ${vertices} Ecken, Clips: ${clips.map(c => `${c.name} ${c.duration.toFixed(2)} s`).join(", ")}`);
}

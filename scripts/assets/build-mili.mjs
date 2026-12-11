/**
 * "hot Mili (Claude)": Codex' Mili (public/models/lab/mili_codex.glb, delivered in src/3DModels/Mili Codex/:
 * body, face, eyes and teeth from MakeHuman, CC0; dress and jewellery) without his hair, reworked by Claude:
 *
 * - on the prototype skeleton of Wikinger Max (rest rotations identity, at Codex' joints, so the arms rest
 *   in his A-pose) plus BreastL/BreastR, which the app swings with a spring (riggedFigure.ts `breastSprings`);
 * - breasts a little smaller, a bigger, rounder bottom, a fuller upper lip, the smile of Codex' own
 *   presentation baked in (no morph targets);
 * - the neck seam closed: where head and body meet, both share their normals and the body's skin darkens
 *   towards the face's tone;
 * - the nose ring through her right nostril (as in the picture), nearer the tip than Codex' ring;
 * - standing: Codex' idle; the other clips are Claude's (max-animation-styles.mjs), keyed on a copy of the
 *   skeleton turned into the T-pose those poses assume and lowered to his stance (knees relaxed); the
 *   Quaternius style as a file of its own;
 * - hairstyles as files of their own, bound to the same bones (mili-hair.mjs).
 *
 * Writes public/models/lab/mili.glb (Codex' materials and textures embedded, glb-embed.mjs),
 * lab/mili.quaternius.glb and lab/mili.hair_<style>.glb. Admin-only design in the developer gallery,
 * not precached. Run: node scripts/assets/build-mili.mjs [--no-hair] [--scratch <dir>]
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { PNG } from "pngjs";
import { smoothstep } from "./sdf-model.mjs";
import { boneScene, claudeClips, quaterniusClips } from "./max-animation-styles.mjs";
import { readGlb, imageBytes, withoutImages, embed } from "./glb-embed.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const FILE = "mili", SOURCE = "public/models/lab/mili_codex.glb";
const OUT = process.argv.includes("--scratch") ? process.argv[process.argv.indexOf("--scratch") + 1] : "public/models";
const started = Date.now();

// ---------- source ----------
const sourceBytes = readFileSync(SOURCE), source = readGlb(sourceBytes);
const gltf = await new GLTFLoader().parseAsync(withoutImages(sourceBytes), "");
gltf.scene.updateMatrixWorld(true);
/** Codex' bones by name, at rest. */
const codex = {};
gltf.scene.traverse(o => { if (o.isBone) codex[o.name] = o; });
const at = name => codex[name].getWorldPosition(new T.Vector3()).toArray();
/** The smile Codex shows his Mili with (RIG.md), baked into the face. */
const SMILE = { Smile_L: .5, Smile_R: .66 };

/** The meshes Mili keeps (not Codex' hair): bind-pose arrays, Codex' bone names per influence. */
const pieces = [];
gltf.scene.traverse(o => {
  if (!o.isSkinnedMesh || /^Hair_/.test(o.name)) return;
  const g = o.geometry, n = g.attributes.position.count, position = new Float64Array(n * 3), normal = new Float64Array(n * 3);
  const p = new T.Vector3(), q = new T.Vector3(), normalMatrix = new T.Matrix3().getNormalMatrix(o.matrixWorld);
  const morphs = Object.entries(SMILE).flatMap(([key, w]) => o.morphTargetDictionary?.[key] === undefined ? [] : [[g.morphAttributes.position[o.morphTargetDictionary[key]], w]]);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(g.attributes.position, i);
    for (const [delta, w] of morphs) p.addScaledVector(q.fromBufferAttribute(delta, i), w);
    p.applyMatrix4(o.matrixWorld).toArray(position, 3 * i);
    q.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(normalMatrix).normalize().toArray(normal, 3 * i);
  }
  const names = o.skeleton.bones.map(b => b.name), weights = [];
  for (let i = 0; i < n; i++) {
    const w = new Map();
    for (let k = 0; k < 4; k++) { const v = g.attributes.skinWeight.getComponent(i, k); if (v > 0) { const b = names[g.attributes.skinIndex.getComponent(i, k)]; w.set(b, (w.get(b) ?? 0) + v); } }
    weights.push(w);
  }
  pieces.push({ name: o.name, material: o.material.name, position, normal, uv: Float32Array.from(g.attributes.uv.array), index: Array.from(g.index.array), weights });
});
const piece = name => { const found = pieces.find(p => p.name === name); if (!found) throw new Error(`Teil fehlt: ${name}`); return found; };
const SKIN = piece("Arcade_Mili_|_Costume_1"), DRESS = piece("Arcade_Mili_|_Costume_4"), HEAD = piece("Head_Skin");
const vec = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];
const sub = (a, b) => a.map((v, k) => v - b[k]), add = (a, b) => a.map((v, k) => v + b[k]), scale = (a, f) => a.map(v => v * f);
const len = a => Math.hypot(...a), unit = a => scale(a, 1 / (len(a) || 1));

/** Points near a place: a grid of 2 cm cells over the given points. */
function grid(points, cell = .02) {
  const cells = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  points.forEach((p, i) => { const k = key(...p.map(v => Math.floor(v / cell))); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
  return (p, radius) => {
    const out = [], r = Math.ceil(radius / cell), c = p.map(v => Math.floor(v / cell));
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) for (const i of cells.get(key(c[0] + a, c[1] + b, c[2] + d)) ?? []) {
      const d2 = (points[i][0] - p[0]) ** 2 + (points[i][1] - p[1]) ** 2 + (points[i][2] - p[2]) ** 2;
      if (d2 <= radius * radius) out.push([i, d2]);
    }
    return out;
  };
}

/** Area-weighted normals over positions merged by place (seams of the UV layout do not show as edges). */
function weldedNormals(position, index) {
  const n = position.length / 3, id = new Int32Array(n), keys = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(position[3 * i] * 2e4)},${Math.round(position[3 * i + 1] * 2e4)},${Math.round(position[3 * i + 2] * 2e4)}`; if (!keys.has(k)) keys.set(k, keys.size); id[i] = keys.get(k); }
  const acc = new Float64Array(keys.size * 3);
  for (let t = 0; t < index.length; t += 3) {
    const a = vec(position, index[t]), u = sub(vec(position, index[t + 1]), a), v = sub(vec(position, index[t + 2]), a);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [index[t], index[t + 1], index[t + 2]]) for (let k = 0; k < 3; k++) acc[3 * id[i] + k] += f[k];
  }
  const out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) out.set(unit([acc[3 * id[i]], acc[3 * id[i] + 1], acc[3 * id[i] + 2]]), 3 * i);
  return out;
}

// ---------- neck seam ----------
// Head and body meet in a ring (y 1.4925) whose points lie within 0.7 mm of each other; the neck is narrowest
// there (up to 8 mm against the rows above and below), and each side's normals turn away from the other, so a
// dark line ran round the neck. The head's ring is snapped onto the body's, both are pushed out to the straight
// line between the rows next to them (in the shape pass) and share the normals of the joined surface.
const RING = 1.4925, NECK_Z = -.004;
const count = p => p.position.length / 3;
const indicesOf = (p, test) => Array.from({ length: count(p) }, (_, i) => i).filter(i => test(vec(p.position, i)));
const aroundNeck = ([x, , z]) => Math.hypot(x, z - NECK_Z);
const angleAround = ([x, , z]) => Math.atan2(x, z - NECK_Z);
const onRing = q => Math.abs(q[1] - RING) < .0008 && aroundNeck(q) < .07;
const HEAD_RING = indicesOf(HEAD, onRing), BODY_RING = indicesOf(SKIN, onRing);
for (const i of HEAD_RING) {
  const q = vec(HEAD.position, i);
  let best = -1, gap = Infinity;
  for (const j of BODY_RING) { const d = len(sub(vec(SKIN.position, j), q)); if (d < gap) { gap = d; best = j; } }
  if (gap > .0015) throw new Error(`Halsnaht: Kopfpunkt ${i} ohne Gegenstück (${(gap * 1000).toFixed(1)} mm)`);
  HEAD.position.set(vec(SKIN.position, best), 3 * i);
}
/** How far each ring point goes out: to the line between the nearest rows above (head) and below (body) in its direction. */
const NECK_PUSH = new Map(BODY_RING.map(j => {
  const q = vec(SKIN.position, j), angle = angleAround(q);
  const row = (piece, side) => {
    const near = indicesOf(piece, p => { const dy = side * (p[1] - RING), da = Math.abs(((angleAround(p) - angle) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); return dy > .004 && dy < .03 && da < .3 && aroundNeck(p) < .075; })
      .map(i => vec(piece.position, i));
    const lowest = Math.min(...near.map(p => side * (p[1] - RING))), rowPoints = near.filter(p => side * (p[1] - RING) < lowest + .002);
    return { dy: lowest, r: rowPoints.reduce((s, p) => s + aroundNeck(p), 0) / rowPoints.length };
  };
  const up = row(HEAD, 1), down = row(SKIN, -1), straight = down.r + (up.r - down.r) * down.dy / (down.dy + up.dy);
  return [q.map(v => v.toFixed(5)).join(), Math.max(0, straight - aroundNeck(q))];
}));
/**
 * The neck below the jaw has islands of its own in Codex' face maps (u .32–.62, v .84–1), smeared along their
 * edges: dark and light streaks round the neck, and its lowest row (ring to the next row) maps onto a few
 * darker texels between them (sRGB 165, 108, 83), ending in a zigzag. All of it samples one clean spot of the
 * neck's skin instead (measured there: 175, 118, 89); the normal map is flat there (FLAT_NECK, at export).
 */
const NECK_ISLANDS = [.32, .62, .84, 1], NECK_UV = [.4185, .8843], NECK_FACE = [175, 118, 89];
{
  const [u0, u1, v0, v1] = NECK_ISLANDS, inside = i => HEAD.uv[2 * i] >= u0 && HEAD.uv[2 * i] <= u1 && HEAD.uv[2 * i + 1] >= v0 && HEAD.uv[2 * i + 1] <= v1;
  for (let t = 0; t < HEAD.index.length; t += 3) {
    const corners = Array.from(HEAD.index.slice(t, t + 3));
    if (corners.every(inside)) for (const i of corners) HEAD.uv.set(NECK_UV, 2 * i);
  }
}
function neck(q) {
  if (!onRing(q)) return [0, 0, 0];
  const push = NECK_PUSH.get(q.map(v => v.toFixed(5)).join()) ?? 0, r = aroundNeck(q);
  return [q[0] / r * push, 0, (q[2] - NECK_Z) / r * push];
}

// ---------- shape ----------
// Every change is a field over space, applied to all pieces alike: skin, dress and jewellery keep their distance.
const before = pieces.map(p => weldedNormals(p.position, p.index));

/** Breasts: the share of Codex' bust bones around a point (skin and dress), moved towards the bone by `BUST`. */
const BUST = .07;
const bustSources = [SKIN, DRESS].flatMap(p => Array.from({ length: p.position.length / 3 }, (_, i) => ({ p: vec(p.position, i), L: p.weights[i].get("BustL") ?? 0, R: p.weights[i].get("BustR") ?? 0 })));
const nearBust = grid(bustSources.map(s => s.p));
const bustCentre = { L: at("BustL"), R: at("BustR") };
function bustShare(p) {
  let L = 0, R = 0, sum = 0;
  for (const [i, d2] of nearBust(p, .025)) { const w = 1 / (d2 + 1e-6); L += bustSources[i].L * w; R += bustSources[i].R * w; sum += w; }
  return sum ? { L: L / sum, R: R / sum } : { L: 0, R: 0 };
}

/**
 * Bottom: bigger and rounder. Codex' dress spans both cheeks as one mass, deepest (z −.15) from y .80 to .92.
 * Everything behind the hips there grows away from an axis inside it (`centre`): `back` of its depth, `out`
 * of its width, most at the fullest part, fading out to the waist (y 1.02), into the fold above the thighs (.72)
 * and to the hips' sides; the lower half lifts a little.
 */
const BOTTOM = { centre: [0, .87, -.05], back: .22, out: .1, lift: .006 };
function bottom([x, y, z]) {
  const w = smoothstep(.72, .83, y) * (1 - smoothstep(.88, 1.02, y)) * smoothstep(-.03, -.1, z) * (1 - smoothstep(.12, .19, Math.abs(x)));
  if (w <= 0) return [0, 0, 0];
  return scale([x * BOTTOM.out, BOTTOM.lift * smoothstep(.87, .78, y), (z - BOTTOM.centre[2]) * BOTTOM.back], w);
}

/**
 * Upper lip: Codex' lip is thin and turned inwards. Fuller: its red part (from the line where the lips meet,
 * which rises to the corners with the smile, up to its border about 7 mm higher) stretched upwards by `lift`
 * (the skin below the nose gives way), and pushed forward most a little above the line; nothing at the
 * corners, the lower lip and the nose.
 */
const LIP = { forward: .0026, lift: .0012, seam: x => 1.5975 + .0092 * Math.min(1, Math.abs(x) / .022) ** 1.3 };
function upperLip([x, y, z]) {
  if (Math.abs(x) > .03 || z < .085 || y < 1.59 || y > 1.618) return [0, 0, 0];
  const above = y - LIP.seam(x), across = 1 - smoothstep(.012, .027, Math.abs(x));
  const f = smoothstep(-.0005, .0012, above) * (1 - smoothstep(.004, .0095, above)) * across;
  const up = smoothstep(0, .007, above) * (1 - smoothstep(.007, .014, above)) * across;
  return [0, up * LIP.lift - .25 * f * LIP.forward, f * LIP.forward];
}

for (const p of pieces) {
  const n = p.position.length / 3;
  if (p === HEAD) { for (let i = 0; i < n; i++) { const q = vec(p.position, i); p.position.set(add(add(q, upperLip(q)), neck(q)), 3 * i); } continue; }
  for (let i = 0; i < n; i++) {
    let q = vec(p.position, i);
    const seam = p === SKIN ? neck(q) : [0, 0, 0];
    if (Math.abs(q[1] - 1.3) < .2 && q[2] > -.02) {
      const share = bustShare(q);
      for (const S of ["L", "R"]) if (share[S] > 1e-3) q = add(bustCentre[S], scale(sub(q, bustCentre[S]), 1 - BUST * share[S]));
    }
    p.position.set(add(add(q, bottom(q)), seam), 3 * i);
  }
}
// Normals follow the change of the surface (Codex' own normals turned by it).
pieces.forEach((p, n) => {
  const after = weldedNormals(p.position, p.index), q = new T.Quaternion(), v = new T.Vector3();
  for (let i = 0; i < p.position.length / 3; i++) {
    q.setFromUnitVectors(new T.Vector3(...vec(before[n], i)), new T.Vector3(...vec(after, i)));
    v.set(...vec(p.normal, i)).applyQuaternion(q).normalize().toArray(p.normal, 3 * i);
  }
});

/**
 * Around the ring, head and body as one surface (the snapped points weld), its normals smoothed over about a
 * centimetre: the rows next to the ring meet it in long, thin triangles whose corners disagree, which showed as
 * streaks. Full on the ring (both copies of a point get the same), fading out 1–4 cm away.
 */
{
  const headCount = count(HEAD), all = Float64Array.from([...HEAD.position, ...SKIN.position]);
  const joined = weldedNormals(all, [...HEAD.index, ...SKIN.index.map(i => i + headCount)]);
  const points = Array.from({ length: all.length / 3 }, (_, i) => vec(all, i)), near = grid(points, .01), SIGMA = .006;
  const share = q => aroundNeck(q) < .08 ? smoothstep(RING - .03, RING - .012, q[1]) * (1 - smoothstep(RING + .025, RING + .04, q[1])) : 0;
  const smoothed = [];
  points.forEach((q, i) => {
    const w = share(q);
    if (w <= 0) return;
    let sum = [0, 0, 0];
    for (const [j, d2] of near(q, 2.5 * SIGMA)) sum = add(sum, scale(vec(joined, j), Math.exp(-d2 / (2 * SIGMA * SIGMA))));
    smoothed.push([i, w, unit(sum)]);
  });
  for (const [i, w, n] of smoothed) {
    const [piece, k] = i < headCount ? [HEAD, i] : [SKIN, i - headCount];
    piece.normal.set(unit(add(scale(vec(piece.normal, k), 1 - w), scale(n, w))), 3 * k);
  }
}
/**
 * The face map's neck (NECK_FACE) is darker than the body's skin cell (sRGB 204, 132, 97): the body's neck
 * shades towards it (vertex colours, linear), from the ring down over 5 cm.
 */
const NECK_TONE = (() => { const lin = c => ((c / 255 + .055) / 1.055) ** 2.4; return NECK_FACE.map((f, k) => lin(f) / lin([204, 132, 97][k])); })();
SKIN.color = new Float32Array(SKIN.position.length).fill(1);
for (let i = 0; i < count(SKIN); i++) {
  const q = vec(SKIN.position, i), t = smoothstep(RING - .05, RING, q[1]) * (1 - smoothstep(.07, .1, Math.abs(q[0])));
  if (t > 0) SKIN.color.set(NECK_TONE.map(c => 1 + (c - 1) * t), 3 * i);
}

// ---------- nose ring ----------
// Codex' ring sits in the crease of her left nostril. Mirrored to her right (as in the picture) and moved
// along the rim towards the tip, a little out of the skin.
const NOSE_RING = { move: [-.0008, .0002, .0025], at: [0, 0, 0] };
{
  const ring = piece("NosePiercing_L"), n = ring.position.length / 3;
  ring.name = "NoseRing";
  for (let i = 0; i < n; i++) {
    ring.position[3 * i] *= -1; ring.normal[3 * i] *= -1;
    ring.position.set(add(vec(ring.position, i), NOSE_RING.move), 3 * i);
    NOSE_RING.at = add(NOSE_RING.at, scale(vec(ring.position, i), 1 / n));
  }
  for (let t = 0; t < ring.index.length; t += 3) [ring.index[t + 1], ring.index[t + 2]] = [ring.index[t + 2], ring.index[t + 1]];
}

// ---------- skeleton: the prototype bones at Codex' joints ----------
const mean = (...ps) => ps.reduce((s, p) => add(s, scale(p, 1 / ps.length)), [0, 0, 0]);
const UPPER_CHEST = [0, 1.34, -.006];
const RIG = [
  ["Root", null, [0, 0, 0]], ["Hips", "Root", at("Hips")],
  ["UpperLegL", "Hips", at("UpperLegL")], ["LowerLegL", "UpperLegL", at("LowerLegL")], ["FootL", "LowerLegL", at("FootL")], ["ToesL", "FootL", at("ToesL")],
  ["Spine", "Hips", at("Spine")], ["Chest", "Spine", at("Chest")], ["UpperChest", "Chest", UPPER_CHEST],
  ["Neck", "UpperChest", at("Neck")], ["Head", "Neck", at("Head")],
  ["ShoulderL", "UpperChest", at("ShoulderL")], ["UpperArmL", "ShoulderL", at("UpperArmL")], ["LowerArmL", "UpperArmL", at("LowerArmL")], ["HandL", "LowerArmL", at("HandL")],
  ["ThumbL", "HandL", at("Thumb1L")], ["FingersL", "HandL", mean(at("Index1L"), at("Middle1L"), at("Ring1L"), at("Little1L"))],
  ["ShoulderR", "UpperChest", at("ShoulderR")], ["UpperArmR", "ShoulderR", at("UpperArmR")], ["LowerArmR", "UpperArmR", at("LowerArmR")], ["HandR", "LowerArmR", at("HandR")],
  ["ThumbR", "HandR", at("Thumb1R")], ["FingersR", "HandR", mean(at("Index1R"), at("Middle1R"), at("Ring1R"), at("Little1R"))],
  ["UpperLegR", "Hips", at("UpperLegR")], ["LowerLegR", "UpperLegR", at("LowerLegR")], ["FootR", "LowerLegR", at("FootR")], ["ToesR", "FootR", at("ToesR")],
  ["BreastL", "UpperChest", at("BustL")], ["BreastR", "UpperChest", at("BustR")]
];
/** Codex' bone → prototype bones with shares; his chest splits into Chest and UpperChest by height. */
function targetBones(name, y) {
  if (name === "Chest") { const s = smoothstep(1.28, 1.4, y); return [["Chest", 1 - s], ["UpperChest", s]]; }
  if (/^(Head|Jaw|Eye_[LR]|Hair(L|R|Back)|Hoop[LR])$/.test(name)) return [["Head", 1]];
  if (/^Bust[LR]$/.test(name)) return [[`Breast${name.at(-1)}`, 1]];
  if (/^(Index|Middle|Ring|Little)\d[LR]$/.test(name)) return [[`Fingers${name.at(-1)}`, 1]];
  if (/^Thumb\d[LR]$/.test(name)) return [[`Thumb${name.at(-1)}`, 1]];
  if (RIG.some(([bone]) => bone === name)) return [[name, 1]];
  throw new Error(`Unbekannter Knochen: ${name}`);
}

/** Bones of the rig (world positions; local rotations `rotations` or identity) under the root group. */
function skeleton(rotations = {}) {
  const root = new T.Group(); root.name = FILE;
  const holder = new T.Object3D(); holder.name = "Mili_Rig"; root.add(holder);
  const bones = [], byName = {}, world = {};
  for (const [name, parent, p] of RIG) {
    const b = new T.Bone(); b.name = name; world[name] = p;
    b.position.fromArray(sub(p, parent ? world[parent] : [0, 0, 0]));
    if (rotations[name]) b.quaternion.copy(rotations[name]);
    (parent ? byName[parent] : holder).add(b);
    bones.push(b); byName[name] = b;
  }
  root.updateMatrixWorld(true);
  return { root, bones, byName };
}
const { root, bones, byName } = skeleton();
const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));
// The breast bones swing with a spring in the app: its tip, the front of each breast in the bone's frame.
for (const S of ["L", "R"]) {
  let tip = null;
  for (const p of [SKIN, DRESS]) for (let i = 0; i < p.position.length / 3; i++) {
    if ((p.weights[i].get(`Bust${S}`) ?? 0) < .6) continue;
    const q = vec(p.position, i); if (!tip || q[2] > tip[2]) tip = q;
  }
  byName[`Breast${S}`].userData.spring = { tip: sub(tip, at(`Bust${S}`)).map(v => +v.toFixed(4)) };
}

// ---------- clips ----------
const FPS = 30;
const frames = duration => { const n = Math.round(duration * FPS); return Array.from({ length: n + 1 }, (_, i) => i / n * duration); };
const continuous = values => { for (let i = 4; i < values.length; i += 4) { const d = values[i] * values[i - 4] + values[i + 1] * values[i - 3] + values[i + 2] * values[i - 2] + values[i + 3] * values[i - 1]; if (d < 0) for (let k = 0; k < 4; k++) values[i + k] = -values[i + k]; } return values; };

/**
 * Codex' idle on the prototype bones: each bone turns in the world as his bone does against its rest
 * (both skeletons stand at the same joints); UpperChest goes with his chest, the finger group with his
 * middle finger, the thumb with its root. The breasts are left to the spring.
 */
function codexIdle() {
  const clip = gltf.animations.find(c => c.name === "Idle"), mixer = new T.AnimationMixer(gltf.scene);
  const rest = Object.values(codex).map(b => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const restWorld = Object.fromEntries(Object.entries(codex).map(([name, b]) => [name, b.getWorldQuaternion(new T.Quaternion())]));
  const SOURCE_OF = { UpperChest: "Chest", ThumbL: "Thumb1L", ThumbR: "Thumb1R", FingersL: "Middle1L", FingersR: "Middle1R" };
  const animated = bones.filter(b => b.name !== "Root" && !/^Breast/.test(b.name));
  mixer.clipAction(clip).play();
  const times = frames(clip.duration), tracks = Object.fromEntries(animated.map(b => [b.name, []])), hips = [];
  for (const t of times) {
    mixer.setTime(Math.min(t, clip.duration - 1e-4)); gltf.scene.updateMatrixWorld(true);
    const turn = { Root: new T.Quaternion() };
    for (const b of animated) { const from = SOURCE_OF[b.name] ?? b.name; turn[b.name] = codex[from].getWorldQuaternion(new T.Quaternion()).multiply(restWorld[from].clone().invert()); }
    for (const b of animated) tracks[b.name].push(...turn[b.parent.name].clone().invert().multiply(turn[b.name]).toArray());
    hips.push(...codex.Hips.getWorldPosition(new T.Vector3()).toArray());
  }
  mixer.stopAllAction();
  for (const [b, p, q, s] of rest) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); }
  gltf.scene.updateMatrixWorld(true);
  const out = animated.map(b => new T.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, continuous(tracks[b.name])));
  out.push(new T.VectorKeyframeTrack("Hips.position", times, hips));
  return new T.AnimationClip("idle", clip.duration, out).optimize();
}

/**
 * Claude's poses assume a T-pose rest. A copy of the skeleton whose arm bones are turned from Codex' A-pose
 * into it (world rest = turn⁻¹, local offsets unchanged): clips keyed on it give the same local rotations
 * on Mili's own bones, so they play on her directly.
 */
function tPose() {
  const turns = {}, where = name => RIG.find(r => r[0] === name)[2];
  for (const [S, sign] of [["L", 1], ["R", -1]]) {
    const side = new T.Vector3(sign, 0, 0), dir = (a, b) => new T.Vector3(...sub(where(b), where(a))).normalize();
    for (const [bone, next] of [["Shoulder", "UpperArm"], ["UpperArm", "LowerArm"], ["LowerArm", "Hand"], ["Hand", "Fingers"]])
      turns[`${bone}${S}`] = new T.Quaternion().setFromUnitVectors(side, dir(`${bone}${S}`, `${next}${S}`));
    turns[`Thumb${S}`] = turns[`Hand${S}`].clone(); turns[`Fingers${S}`] = turns[`Hand${S}`].clone();
  }
  const local = {};
  for (const [name, parent] of RIG) local[name] = (turns[parent] ?? new T.Quaternion()).clone().multiply((turns[name] ?? new T.Quaternion()).clone().invert());
  return skeleton(local).root;
}
const standing = codexIdle(), standHips = standing.tracks.find(t => t.name === "Hips.position").values[1];
const clips = [standing, ...claudeClips(tPose(), { standHips }).filter(c => c.name !== "idle")];

// ---------- meshes ----------
const MATERIAL_ORDER = ["Satin and skin", "Tangerine jersey", "Lacquer", "Jewelry", "Skin | warm rose", "Eyes", "Brow", "Lash", "Enamel", "Tongue", "Gold", "Sterling"];
/** Top four weights, quantized to 16 bits (summing to one). */
function packWeights(w, index, skinIndex, skinWeight) {
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, v]) => s + v, 0);
  const q = [0, 1, 2, 3].map(k => top[k] ? Math.round(top[k][1] / sum * 65535) : 0); q[0] += 65535 - q.reduce((a, b) => a + b, 0);
  for (let k = 0; k < 4; k++) { skinIndex.push(top[k] ? index[top[k][0]] : 0); skinWeight.push(q[k]); }
}
function geometryOf(list, weightsOf, index) {
  const position = [], normal = [], uv = [], color = [], skinIndex = [], skinWeight = [], indices = [];
  const colored = list.some(p => p.color), size = list.some(p => p.colorSize === 4) ? 4 : 3;
  for (const p of list) {
    const base = position.length / 3, n = p.position.length / 3;
    position.push(...p.position); normal.push(...p.normal); uv.push(...p.uv);
    if (colored) color.push(...(p.color ?? new Float32Array(n * size).fill(1)));
    for (let i = 0; i < n; i++) packWeights(weightsOf(p, i), index, skinIndex, skinWeight);
    for (const v of p.index) indices.push(base + v);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  if (colored) g.setAttribute("color", new T.Float32BufferAttribute(color, size));
  g.setAttribute("skinIndex", new T.BufferAttribute(Uint8Array.from(skinIndex), 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(Uint16Array.from(skinWeight), 4, true));
  g.setIndex(position.length / 3 > 65535 ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1));
  return g;
}
/** Codex' weights on the prototype bones. */
const mapped = (p, i) => {
  const w = new Map();
  for (const [name, v] of p.weights[i]) for (const [bone, share] of targetBones(name, p.position[3 * i + 1])) w.set(bone, (w.get(bone) ?? 0) + v * share);
  return w;
};
const model = new T.Group(); model.name = "Mili"; root.add(model);
const skin = new T.Skeleton(bones);
for (const material of MATERIAL_ORDER) {
  const list = pieces.filter(p => p.material === material);
  if (!list.length) throw new Error(`Material ohne Teile: ${material}`);
  const mesh = new T.SkinnedMesh(geometryOf(list, mapped, boneIndex), new T.MeshStandardMaterial({ name: material, vertexColors: list.some(p => p.color) }));
  mesh.name = (list.length === 1 ? list[0].name : material).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  model.add(mesh); mesh.bind(skin, new T.Matrix4());
}
root.updateMatrixWorld(true);

// ---------- export ----------
/** Codex' material definitions, textures named by image (glb-embed.mjs); `extra` adds to some. */
const imageName = index => source.json.images[source.json.textures[index].source].name;
const named = o => Array.isArray(o) ? o.map(named) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => k === "index" && typeof v === "number" ? ["image", imageName(v)] : [k, named(v)])) : o;
const materials = Object.fromEntries(source.json.materials.filter(m => MATERIAL_ORDER.includes(m.name)).map(m => [m.name, named(m)]));
const images = {};
JSON.stringify(materials, (k, v) => {
  if (k === "image") { const i = source.json.images.findIndex(im => im.name === v); images[v] = { mimeType: source.json.images[i].mimeType, bytes: imageBytes(source, i) }; }
  return v;
});
/**
 * Codex' normal map is baked wrongly on the neck's islands (NECK_ISLANDS): streaks of tilted normals along
 * their edges showed as dark and light stripes round the neck. Flat there.
 */
{
  const png = PNG.sync.read(Buffer.from(images.Face_Normal.bytes)), [u0, u1, v0, v1] = NECK_ISLANDS;
  for (let y = Math.floor(v0 * png.height); y < Math.min(png.height, Math.ceil(v1 * png.height)); y++)
    for (let x = Math.floor(u0 * png.width); x < Math.ceil(u1 * png.width); x++) png.data.set([128, 128, 255, 255], 4 * (y * png.width + x));
  images.Face_Normal.bytes = PNG.sync.write(png, { colorType: 2 });
}
const scene = new T.Scene(); scene.add(root);
const exported = Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false }));
const glb = embed(exported, { images, materials, sampler: source.json.samplers[0], extensionsUsed: ["KHR_materials_specular", "KHR_materials_sheen"] });
mkdirSync(`${OUT}/lab`, { recursive: true });
writeFileSync(`${OUT}/lab/${FILE}.glb`, glb);

// The gallery's second style: the shared kit's game clips on Mili's bones (they bind by name).
const kit = readFileSync("public/models/anims.glb"), anims = await new GLTFLoader().parseAsync(kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength), "");
const styleGlb = Buffer.from(await new GLTFExporter().parseAsync(boneScene(root), { binary: true, animations: quaterniusClips(root, anims.scene, anims.animations), onlyVisible: false }));
writeFileSync(`${OUT}/lab/${FILE}.quaternius.glb`, styleGlb);

// Hairstyles: skinned to the same bones by name, each in a file of its own.
const sizes = [];
if (!process.argv.includes("--no-hair")) {
  const { HAIRSTYLES, hairPieces } = await import("./mili-hair.mjs");
  for (const style of HAIRSTYLES) {
    const { root: hairRoot, bones: hairBones } = skeleton(), hairSkin = new T.Skeleton(hairBones);
    const hairIndex = Object.fromEntries(hairBones.map((b, i) => [b.name, i]));
    for (const p of hairPieces(style, { head: HEAD, skin: SKIN, dress: DRESS, weights: mapped })) {
      const mesh = new T.SkinnedMesh(geometryOf([p], (q, i) => q.weights[i], hairIndex), new T.MeshStandardMaterial({ name: p.material, vertexColors: Boolean(p.color) }));
      mesh.name = p.name; hairRoot.add(mesh); mesh.bind(hairSkin, new T.Matrix4());
    }
    hairRoot.updateMatrixWorld(true);
    const hairScene = new T.Scene(); hairScene.add(hairRoot);
    const hairGlb = embed(Buffer.from(await new GLTFExporter().parseAsync(hairScene, { binary: true, onlyVisible: false })), style.embed);
    writeFileSync(`${OUT}/lab/${FILE}.hair_${style.id}.glb`, hairGlb);
    sizes.push(`${style.id} ${(hairGlb.length / 1024).toFixed(0)} KB`);
  }
}

const triangles = model.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
console.log(`${FILE}.glb ${(glb.length / 1024).toFixed(0)} KB + Stil Quaternius ${(styleGlb.length / 1024).toFixed(0)} KB${sizes.length ? `, Frisuren ${sizes.join(", ")}` : ""}; ${triangles} Dreiecke, ${bones.length} Knochen, ${((Date.now() - started) / 1000).toFixed(1)} s`);
console.log("Clips", clips.map(c => `${c.name} ${c.duration.toFixed(2)}`).join(", "), "| Nasenring", NOSE_RING.at.map(v => v.toFixed(4)).join(" "), "| Federn", ["L", "R"].map(S => byName[`Breast${S}`].userData.spring.tip.join(" ")).join(" / "));

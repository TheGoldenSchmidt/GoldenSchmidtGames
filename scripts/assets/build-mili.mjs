/**
 * "The Hot Mili": the body, dress and jewellery of Codex' Mili (original v4 from src/3DModels/Mili Codex/; body, head
 * topology and teeth from MakeHuman, CC0), reworked by Claude:
 *
 * - on the prototype skeleton of Wikinger Max (rest rotations identity, at Codex' joints, so the arms rest
 *   in his A-pose) plus BreastL/BreastR, which the app swings with a spring (riggedFigure.ts `breastSprings`);
 *   skin and dress carry them alike, by place;
 * - rounder breasts that stand less forward, a bigger, rounder bottom;
 * - her face after a photo (shape mili-photo.mjs; pictures, lashes and the ring in her left nostril
 *   mili-photo-paint.mjs) and its brown bob with a fringe (mili-bob.mjs, modelled here). Measured from the photo,
 *   nothing of it is in the files;
 * - the neck seam closed: where head and body meet, both share their normals and the body's skin darkens
 *   towards the face's tone;
 * - standing: Codex' idle; the other clips are Claude's (max-animation-styles.mjs), keyed on a copy of the
 *   skeleton turned into the T-pose those poses assume and lowered to his stance (knees relaxed); the
 *   Quaternius style as a file of its own;
 * - the dress in seven colours (looks).
 *
 * Writes public/models/lab/mili.glb (materials and textures embedded, glb-embed.mjs) and lab/mili.quaternius.glb.
 * Admin-only design in the developer gallery, not precached.
 * Run: node scripts/assets/build-mili.mjs [--scratch <dir>]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { PNG } from "pngjs";
import { smoothstep } from "./sdf-model.mjs";
import { boneScene, claudeClips, quaterniusClips } from "./max-animation-styles.mjs";
import { readGlb, imageBytes, withoutImages, embed } from "./glb-embed.mjs";
import { finishPhoto, photoEyes, sculptPhoto, smallerLips } from "./mili-photo.mjs";
import { eyePicture, paintPhoto, photoLashes, photoRing } from "./mili-photo-paint.mjs";
import { bob, bobMap } from "./mili-bob.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const FILE = "mili";
const OUT = process.argv.includes("--scratch") ? process.argv[process.argv.indexOf("--scratch") + 1] : "public/models";
const started = Date.now();

// ---------- source ----------
/** Codex' v4 asset, unchanged (RIG.md). */
const sourceBytes = readFileSync("src/3DModels/Mili Codex/Game/Mili_Character_Mobile.glb"), source = readGlb(sourceBytes);
if (createHash("sha256").update(sourceBytes).digest("hex") !== "992fec0a8cd8cfe2c5eb0103f6b5b9962bef7f9598e0991f350d6000ea79be2a")
  throw new Error("Als Quelle die unveränderte Mili-v4-GLB verwenden (siehe RIG.md).");
const gltf = await new GLTFLoader().parseAsync(withoutImages(sourceBytes), "");
gltf.scene.updateMatrixWorld(true);
/** Codex' bones by name, at rest. */
const codex = {};
gltf.scene.traverse(o => { if (o.isBone) codex[o.name] = o; });
const at = name => codex[name].getWorldPosition(new T.Vector3()).toArray();

/** Codex' meshes she keeps (by material): bind-pose arrays, Codex' bone names per influence. */
const KEPT = ["Satin and skin", "Tangerine jersey", "Lacquer", "Jewelry", "Skin | warm rose", "Enamel"], pieces = [];
gltf.scene.traverse(o => {
  if (!o.isSkinnedMesh || !KEPT.includes(o.material.name)) return;
  const g = o.geometry, n = g.attributes.position.count, position = new Float64Array(n * 3), normal = new Float64Array(n * 3);
  const p = new T.Vector3(), q = new T.Vector3(), normalMatrix = new T.Matrix3().getNormalMatrix(o.matrixWorld);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(position, 3 * i);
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
const vec = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];
const count = p => p.position.length / 3;
const piece = name => { const found = pieces.find(p => p.name === name); if (!found) throw new Error(`Teil fehlt: ${name}`); return found; };
const SKIN = piece("Arcade_Mili_|_Costume_1"), DRESS = piece("Arcade_Mili_|_Costume_4"), HEAD = piece("Head_Skin");
/** Her head after a photo (mili-photo.mjs), from Codex' neutral head (`HEAD`, which gives it its neck), with eyes of its own. */
const photoName = name => `${name} (Foto)`, onHead = n => Array.from({ length: n }, () => new Map([["Head", 1]]));
pieces.push({ ...HEAD, position: HEAD.position.slice(), normal: HEAD.normal.slice(), uv: HEAD.uv.slice(), name: photoName(HEAD.name), material: photoName(HEAD.material) });
{ const eyes = photoEyes(); pieces.push({ ...eyes, name: photoName("Eyes"), material: photoName("Eyes"), weights: onHead(eyes.position.length / 3) }); }
const PHOTO_HEAD = piece(photoName("Head_Skin")), HEADS = [HEAD, PHOTO_HEAD];
// Both heads have the same points in the same order; below NECK_TOP the photo's keeps Codex' neck, which fits the body.
const NECK_TOP = 1.52, NECK_POINTS = Array.from({ length: count(HEAD) }, (_, i) => i).filter(i => HEAD.position[3 * i + 1] < NECK_TOP);
sculptPhoto(PHOTO_HEAD);
for (const i of NECK_POINTS) PHOTO_HEAD.position.set(vec(HEAD.position, i), 3 * i);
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

PHOTO_HEAD.normal = weldedNormals(PHOTO_HEAD.position, PHOTO_HEAD.index);

// ---------- neck seam ----------
// Head and body meet in a ring (y 1.4925) whose points lie within 0.7 mm of each other; the neck is narrowest
// there (up to 8 mm against the rows above and below), and each side's normals turn away from the other, so a
// dark line ran round the neck. The head's ring is snapped onto the body's, both are pushed out to the straight
// line between the rows next to them (in the shape pass) and share the normals of the joined surface.
const RING = 1.4925, NECK_Z = -.004;
const indicesOf = (p, test) => Array.from({ length: count(p) }, (_, i) => i).filter(i => test(vec(p.position, i)));
const aroundNeck = ([x, , z]) => Math.hypot(x, z - NECK_Z);
const angleAround = ([x, , z]) => Math.atan2(x, z - NECK_Z);
const onRing = q => Math.abs(q[1] - RING) < .0008 && aroundNeck(q) < .07;
const BODY_RING = indicesOf(SKIN, onRing);
for (const head of HEADS) for (const i of indicesOf(head, onRing)) {
  const q = vec(head.position, i);
  let best = -1, gap = Infinity;
  for (const j of BODY_RING) { const d = len(sub(vec(SKIN.position, j), q)); if (d < gap) { gap = d; best = j; } }
  if (gap > .0015) throw new Error(`Halsnaht: Kopfpunkt ${i} ohne Gegenstück (${(gap * 1000).toFixed(1)} mm)`);
  head.position.set(vec(SKIN.position, best), 3 * i);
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
/** The neck's skin in the face's colour (sRGB). */
const NECK_FACE = [175, 118, 89];
function neck(q) {
  if (!onRing(q)) return [0, 0, 0];
  const push = NECK_PUSH.get(q.map(v => v.toFixed(5)).join()) ?? 0, r = aroundNeck(q);
  return [q[0] / r * push, 0, (q[2] - NECK_Z) / r * push];
}

// ---------- shape ----------
// Each change is a field over space or follows the skin beneath: skin, dress and jewellery keep their distance.
const before = pieces.map(p => weldedNormals(p.position, p.index));
const SIDES = [["L", 1], ["R", -1]];
/** Share of arm bones in a vertex: the arms hang beside breasts and bottom and stay as they are. */
const armShareOf = weights => { let arm = 0, all = 0; for (const [bone, v] of weights) { all += v; if (/Arm|Hand|Thumb|Index|Middle|Ring|Little/.test(bone)) arm += v; } return all ? arm / all : 0; };
const armShare = (p, i) => armShareOf(p.weights[i]);
/** The front of one breast (side 1 her left, −1 her right): its most forward skin point. */
function apexOf(position, side) {
  let apex = null;
  for (let i = 0; i < position.length / 3; i++) {
    const q = vec(position, i);
    if (side * q[0] < .03 || side * q[0] > .17 || q[1] < 1.15 || q[1] > 1.42) continue;
    if (!apex || q[2] > apex[2]) apex = q;
  }
  return apex;
}

/**
 * Breasts: Codex' stand 11 cm out from the chest wall, with a flat front and a steep upper slope. Rounder and less
 * forward: the skin over each moves `s` of the way to a dome on the chest wall (an ellipsoid `forward` deep, fuller
 * below and outside than above and inside), most on the mound, nothing beyond it or on the arms. What lies on the skin
 * (dress, necklace) moves as the skin beneath it (`followSkin`). Then the whole mound draws in to `size`, skin and
 * cloth by the same smooth field (`smaller`), so that no layer passes another.
 */
const BREAST = { wall: .07, forward: .087, out: .085, in: .07, up: .11, down: .09, s: .9, size: .87 };
const codexApex = Object.fromEntries(SIDES.map(([S, side]) => [S, apexOf(SKIN.position, side)]));
function dome(q, side, apex) {
  const d = sub(q, [apex[0], apex[1] + .005, BREAST.wall]);
  if (d[2] <= 0) return [0, 0, 0];
  const e = Math.hypot(d[0] / (side * d[0] > 0 ? BREAST.out : BREAST.in), d[1] / (d[1] > 0 ? BREAST.up : BREAST.down), d[2] / BREAST.forward);
  const m = smoothstep(.15, .45, d[2] / len(d)) * (1 - smoothstep(1.35, 1.7, e));
  return scale(d, (1 / e - 1) * BREAST.s * m);
}
/** A point of the finished mound drawn towards the breast's middle on the chest wall, running out at its base and on the arm. */
function smaller(q, arm) {
  return SIDES.reduce((sum, [S, side]) => {
    const apex = codexApex[S], d = sub(q, [apex[0], apex[1] + .005, BREAST.wall]);
    const base = smoothstep(-.04, .06, d[2]);
    d[2] = Math.max(0, d[2]);
    const e = Math.hypot(d[0] / (side * d[0] > 0 ? BREAST.out : BREAST.in), d[1] / (d[1] > 0 ? BREAST.up : BREAST.down), d[2] / BREAST.forward);
    return add(sum, scale(d, (BREAST.size - 1) * base * (1 - smoothstep(1.1, 1.7, e)) * (1 - smoothstep(.1, .4, arm))));
  }, q);
}
const skinMove = new Float64Array(SKIN.position.length);
for (let i = 0; i < count(SKIN); i++) {
  if (armShare(SKIN, i) > .4) continue;
  const q = vec(SKIN.position, i);
  skinMove.set(SIDES.reduce((m, [S, side]) => add(m, dome(q, side, codexApex[S])), [0, 0, 0]), 3 * i);
}
/**
 * The move smoothed over the skin (each point half way to its neighbours' mean, a few times): the dome's edges
 * left creases between the breasts and above them.
 */
{
  const ids = new Int32Array(count(SKIN)), keys = new Map();
  for (let i = 0; i < count(SKIN); i++) { const k = vec(SKIN.position, i).map(v => Math.round(v * 2e4)).join(); if (!keys.has(k)) keys.set(k, keys.size); ids[i] = keys.get(k); }
  const near = Array.from({ length: keys.size }, () => new Set()), copies = Array.from({ length: keys.size }, () => []);
  for (let i = 0; i < count(SKIN); i++) copies[ids[i]].push(i);
  for (let t = 0; t < SKIN.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = ids[SKIN.index[t + k]], b = ids[SKIN.index[t + (k + 1) % 3]]; near[a].add(b); near[b].add(a); }
  let move = copies.map(c => vec(skinMove, c[0]));
  const free = copies.map(c => { const q = vec(SKIN.position, c[0]); return q[2] > 0 && q[1] > 1.1 && q[1] < 1.45 && c.every(i => armShare(SKIN, i) <= .4); });
  for (let r = 0; r < 6; r++) move = move.map((m, id) => free[id] ? scale(add(m, scale([...near[id]].reduce((s, j) => add(s, move[j]), [0, 0, 0]), 1 / near[id].size)), .5) : m);
  move.forEach((m, id) => { for (const i of copies[id]) skinMove.set(m, 3 * i); });
}
const nearSkin = grid(Array.from({ length: count(SKIN) }, (_, i) => vec(SKIN.position, i)));
/** The skin's move under a point: weighted by nearness within 3 cm, fading out from 2 cm. */
function followSkin(q) {
  if (q[1] < 1.05 || q[1] > 1.55 || q[2] < 0) return [0, 0, 0];
  let sum = [0, 0, 0], total = 0, nearest = Infinity;
  for (const [j, d2] of nearSkin(q, .03)) { const w = 1 / (d2 + 1e-6); sum = add(sum, scale(vec(skinMove, j), w)); total += w; nearest = Math.min(nearest, d2); }
  return total ? scale(sum, (1 - smoothstep(.02, .03, Math.sqrt(nearest))) / total) : [0, 0, 0];
}

/**
 * Bottom: bigger and rounder. Codex' dress spans both cheeks as one mass, flat at the back from y .80 to .93.
 * Each cheek grows from a point inside it (`at`, mirrored) like a ball: most at its back and fullest height
 * (about 4 cm there), fading round it to the waist, the fold above the thighs and the hips' sides; the upper
 * half grows upwards, the lower a little downwards (a round underside), the whole lifts a little. Both cheeks
 * together stay one mass under the dress.
 */
const BOTTOM = { at: [.074, .872, -.035], reach: .13, above: .16, below: .11, out: .08, up: .05, down: .02, back: .43, lift: .01, round: 1.4 };
function bottom([x, y, z]) {
  if (z > -.01) return [0, 0, 0];
  let out = [0, 0, 0];
  for (const [, side] of SIDES) {
    const c = [side * BOTTOM.at[0], BOTTOM.at[1], BOTTOM.at[2]];
    const q2 = ((x - c[0]) / BOTTOM.reach) ** 2 + ((y - c[1]) / (y > c[1] ? BOTTOM.above : BOTTOM.below)) ** 2;
    if (q2 >= 1) continue;
    const w = (1 - q2) ** BOTTOM.round * smoothstep(-.01, -.08, z);
    out = add(out, scale([(x - c[0]) * BOTTOM.out, (y - c[1]) * (y > c[1] ? BOTTOM.up : BOTTOM.down) + BOTTOM.lift, (z - c[2]) * BOTTOM.back], w));
  }
  return out;
}

for (const p of pieces) {
  const n = p.position.length / 3;
  if (HEADS.includes(p)) { for (let i = 0; i < n; i++) { const q = vec(p.position, i); p.position.set(add(q, neck(q)), 3 * i); } continue; }
  for (let i = 0; i < n; i++) {
    const q = vec(p.position, i);
    if (p === SKIN) { p.position.set(add(add(smaller(add(q, vec(skinMove, i)), armShare(p, i)), armShare(p, i) > .4 ? [0, 0, 0] : bottom(q)), neck(q)), 3 * i); continue; }
    const arm = armShare(p, i);
    p.position.set(add(smaller(add(q, followSkin(q)), arm), arm > .4 ? [0, 0, 0] : bottom(q)), 3 * i);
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
 * streaks. Full on the ring (both copies of a point get the same), fading out 1–4 cm away. The
 * photo's head takes them from Codex', whose neck it has.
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
  for (const i of NECK_POINTS) {
    const w = 1 - smoothstep(NECK_TOP - .015, NECK_TOP, HEAD.position[3 * i + 1]);
    PHOTO_HEAD.normal.set(unit(add(scale(vec(PHOTO_HEAD.normal, i), 1 - w), scale(vec(HEAD.normal, i), w))), 3 * i);
  }
}
Object.assign(PHOTO_HEAD, finishPhoto(PHOTO_HEAD, { weldedNormals, neckTop: NECK_TOP }));
const PHOTO_PICTURES = paintPhoto(PHOTO_HEAD, PNG.sync.read(imageBytes(source, source.json.images.findIndex(im => im.name === "Face_ORM"))));
for (const [name, part, material] of [["Lash", photoLashes(PHOTO_HEAD), photoName("Lash")], ["NoseRing", photoRing(), "Sterling"]])
  pieces.push({ ...part, name, material, weights: onHead(part.position.length / 3) });
smallerLips(PHOTO_HEAD, weldedNormals);
// Behind her parted lips only the upper front teeth show: cut from Codex', further up and a little back.
{
  const enamel = piece("Teeth_Upper"), front = [], TEETH = [0, .0066, -.0015];
  for (let t = 0; t < enamel.index.length; t += 3) { const tri = enamel.index.slice(t, t + 3); if (tri.every(i => { const [x, y, z] = vec(enamel.position, i); return Math.abs(x) < .026 && y > 1.5715 && y < 1.5815 && z > .07; })) front.push(...tri); }
  const teeth = partOf(enamel, front);
  for (let i = 0; i < count(teeth); i++) teeth.position.set(add(vec(teeth.position, i), TEETH), 3 * i);
  Object.assign(enamel, teeth, { name: "Enamel" });
  pieces.splice(pieces.indexOf(piece("Teeth_Lower")), 1);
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

// The skin up the slit has a lighter shade (u) than the thigh round it.
for (let i = 0; i < count(SKIN); i++) { const q = vec(SKIN.position, i); if (q[0] < -.1 && q[1] > .835 && q[1] < .9 && q[2] > .02 && SKIN.uv[2 * i] > .089 && SKIN.uv[2 * i] < .1) SKIN.uv[2 * i] = .088; }
// A stray point on the upper edge of the right thigh stands 6 cm above its neighbours on that edge: down between them.
{
  const key = i => vec(SKIN.position, i).map(v => Math.round(v * 2e4)).join(), copies = new Map(), edges = new Map(), next = new Map();
  for (let i = 0; i < count(SKIN); i++) copies.set(key(i), [...copies.get(key(i)) ?? [], i]);
  for (let t = 0; t < SKIN.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const ends = [key(SKIN.index[t + k]), key(SKIN.index[t + (k + 1) % 3])].sort(), e = ends.join("|");
    edges.set(e, { ends, uses: (edges.get(e)?.uses ?? 0) + 1 });
  }
  for (const { ends: [a, b], uses } of edges.values()) if (uses === 1) { next.set(a, [...next.get(a) ?? [], b]); next.set(b, [...next.get(b) ?? [], a]); }
  const at = k => vec(SKIN.position, copies.get(k)[0]);
  for (const [k, beside] of next) {
    const [x, y] = at(k), heights = beside.map(b => at(b)[1]);
    if (Math.abs(x) < .2 && y > .78 && y < .95 && heights.length === 2 && heights.every(h => y - h > .02)) for (const i of copies.get(k)) SKIN.position[3 * i + 1] = (heights[0] + heights[1]) / 2;
  }
}
/** The part of a piece that the given triangles use: its points renumbered, in their order. */
function partOf(p, index) {
  const old = [...new Set(index)].sort((a, b) => a - b), at = new Map(old.map((i, k) => [i, k]));
  const pick = (arr, size) => arr && arr.constructor.from(old.flatMap(i => Array.from(arr.subarray(size * i, size * (i + 1)))));
  return { position: pick(p.position, 3), normal: pick(p.normal, 3), uv: pick(p.uv, 2), color: pick(p.color, 3), index: index.map(i => at.get(i)), weights: old.map(i => new Map(p.weights[i])) };
}

// ---------- bob ----------
/**
 * The bob after the photo (mili-bob.mjs). Its colour runs from root to tip in the texture (v is the tone, u the grain
 * across the strands); the vertices keep the light and dark of the locks.
 */
const TONE_MARGIN = .04, toneV = t => (TONE_MARGIN + (1 - 2 * TONE_MARGIN) * Math.min(1, Math.max(0, t)));
const BOB = (({ pos, normal, uv, index, tones, values }) => ({ name: "Hair_Bob", material: "Bob", position: Float64Array.from(pos), normal: Float64Array.from(normal), index,
  uv: Float32Array.from({ length: uv.length }, (_, k) => k % 2 ? toneV(tones[(k - 1) / 2]) : uv[k]),
  color: Float32Array.from({ length: 3 * values.length }, (_, k) => values[Math.floor(k / 3)]), weights: [] }))(bob());
pieces.push(BOB);

// ---------- breast bones ----------
/**
 * Each breast swings as one with its bone (spring in the app): skin, dress and what lies on them by place. The
 * bone turns about the breast's base on the chest wall (`root`, a centimetre inside it), and the whole mound goes
 * with it, so the breast swings as a whole instead of bending; only round its base, where it meets the chest, the
 * share fades. (Codex' bust weights were strong on the dress but weak on the skin, so only the dress moved.) The
 * spring's tip is the front of the breast; the axis points forward, a little out and down.
 */
const FRAME = Object.fromEntries(SIDES.map(([S, side]) => {
  const apex = apexOf(SKIN.position, side), axis = unit([side * .22, -.06, 1]), depth = (apex[2] - BREAST.wall + .01) / axis[2];
  return [S, { apex, root: sub(apex, scale(axis, depth)), axis, up: unit(sub([0, 1, 0], scale(axis, axis[1]))) }];
}));
/**
 * Full on the mound, from 2.5 cm in front of the root (1.5 cm before the chest wall); round the axis full to
 * 6.3 cm, gone at 9.2 cm, further below (the breast hangs) than above; smooth in every direction.
 */
function breastShare(q, S) {
  const { root, axis, up } = FRAME[S], d = sub(q, root), h = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2];
  const across = sub(d, scale(axis, h)), lift = across[0] * up[0] + across[1] * up[1] + across[2] * up[2];
  const r = Math.hypot(len(sub(across, scale(up, lift))), lift / (lift < 0 ? 1.18 : .92)), R = .088;
  return smoothstep(.004, .025, h) * (1 - smoothstep(.72 * R, 1.05 * R, r));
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
  ["BreastL", "UpperChest", FRAME.L.root], ["BreastR", "UpperChest", FRAME.R.root],
  ["GluteL", "Hips", at("UpperLegL")], ["GluteR", "Hips", at("UpperLegR")]
];
/** Codex' bone → prototype bones with shares; his chest splits into Chest and UpperChest by height. */
function targetBones(name, y) {
  if (name === "Chest") { const s = smoothstep(1.28, 1.4, y); return [["Chest", 1 - s], ["UpperChest", s]]; }
  if (/^(Head|Jaw|Eye_[LR]|Hair(L|R|Back)|Hoop[LR])$/.test(name)) return [["Head", 1]];
  // His bust weights go to the chest; the breast bones get their own by place (`breastShare`).
  if (/^Bust[LR]$/.test(name)) return targetBones("Chest", y);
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
for (const [S] of SIDES) byName[`Breast${S}`].userData.spring = { tip: sub(FRAME[S].apex, FRAME[S].root).map(v => +v.toFixed(4)) };
// The glute bones turn two thirds as far as their thigh in the app (no clip keys them).
for (const [S] of SIDES) byName[`Glute${S}`].userData.follow = { bone: `UpperLeg${S}`, share: .65 };

// ---------- clips ----------
const FPS = 30;
const frames = duration => { const n = Math.round(duration * FPS); return Array.from({ length: n + 1 }, (_, i) => i / n * duration); };
const continuous = values => { for (let i = 4; i < values.length; i += 4) { const d = values[i] * values[i - 4] + values[i + 1] * values[i - 3] + values[i + 2] * values[i - 2] + values[i + 3] * values[i - 1]; if (d < 0) for (let k = 0; k < 4; k++) values[i + k] = -values[i + k]; } return values; };

/**
 * Codex' idle on the prototype bones: each bone turns in the world as his bone does against its rest
 * (both skeletons stand at the same joints); UpperChest goes with his chest, the finger group with his
 * middle finger, the thumb with its root. The breasts are left to the spring, the glutes to their thighs.
 */
function codexIdle() {
  const clip = gltf.animations.find(c => c.name === "Idle"), mixer = new T.AnimationMixer(gltf.scene);
  const rest = Object.values(codex).map(b => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const restWorld = Object.fromEntries(Object.entries(codex).map(([name, b]) => [name, b.getWorldQuaternion(new T.Quaternion())]));
  const SOURCE_OF = { UpperChest: "Chest", ThumbL: "Thumb1L", ThumbR: "Thumb1R", FingersL: "Middle1L", FingersR: "Middle1R" };
  const animated = bones.filter(b => b.name !== "Root" && !/^(Breast|Glute)/.test(b.name));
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
/** One mesh per material. */
const MATERIAL_ORDER = ["Satin and skin", "Tangerine jersey", "Lacquer", "Jewelry", "Enamel", "Sterling", "Bob", ...["Skin | warm rose", "Eyes", "Lash"].map(photoName)];
/** Top four weights, quantized to 16 bits (summing to one). */
function packWeights(w, index, skinIndex, skinWeight) {
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, v]) => s + v, 0);
  const q = [0, 1, 2, 3].map(k => top[k] ? Math.round(top[k][1] / sum * 65535) : 0); q[0] += 65535 - q.reduce((a, b) => a + b, 0);
  for (let k = 0; k < 4; k++) { skinIndex.push(top[k] ? index[top[k][0]] : 0); skinWeight.push(q[k]); }
}
function geometryOf(list, weightsOf, index) {
  const position = [], normal = [], uv = [], color = [], skinIndex = [], skinWeight = [], indices = [];
  const colored = list.some(p => p.color);
  for (const p of list) {
    const base = position.length / 3, n = p.position.length / 3;
    position.push(...p.position); normal.push(...p.normal); uv.push(...p.uv);
    if (colored) color.push(...(p.color ?? new Float32Array(3 * n).fill(1)));
    for (let i = 0; i < n; i++) packWeights(weightsOf(p, i), index, skinIndex, skinWeight);
    for (const v of p.index) indices.push(base + v);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  if (colored) g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setAttribute("skinIndex", new T.BufferAttribute(Uint8Array.from(skinIndex), 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(Uint16Array.from(skinWeight), 4, true));
  g.setIndex(position.length / 3 > 65535 ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1));
  return g;
}
/**
 * The dress on the breasts swings like the skin beneath it: its share comes from the nearest point of the skin, not
 * from its own place a few millimetres further out, where the share already fades at the breast's sides (there the
 * skin would push through the cloth). Below the breasts, where the skin ends (`SKIN_END`), its own
 * place counts, moved in to where the body would be.
 */
const BODY_POINTS = Array.from({ length: count(SKIN) }, (_, i) => vec(SKIN.position, i));
const SKIN_END = 1.212, bodyUnder = q => {
  if (q[1] < SKIN_END) return [q[0] * .97, q[1], q[2] - .004];
  let best = Infinity, near = q;
  for (const b of BODY_POINTS) { const d = (b[0] - q[0]) ** 2 + (b[1] - q[1]) ** 2 + (b[2] - q[2]) ** 2; if (d < best) { best = d; near = b; } }
  return near;
};
/** Codex' weights on the prototype bones, the breasts' by place (not on head and arms); the hair by height. */
const mapped = (p, i) => {
  // The bob ends above the shoulders: it turns with the head, its ends a little less.
  if (p === BOB) { const neck = .3 * smoothstep(1.58, 1.51, p.position[3 * i + 1]); return new Map([["Head", 1 - neck], ["Neck", neck]]); }
  const w = new Map();
  for (const [name, v] of p.weights[i]) for (const [bone, share] of targetBones(name, p.position[3 * i + 1])) w.set(bone, (w.get(bone) ?? 0) + v * share);
  if (HEADS.includes(p) || armShare(p, i) > .4) return w;
  const q = vec(p.position, i), at = p === DRESS && q[1] > 1.05 && q[1] < 1.55 && q[2] > -.02 ? bodyUnder(q) : q;
  for (const [S] of SIDES) {
    const b = breastShare(at, S);
    if (b <= 1e-3) continue;
    for (const [bone, v] of w) w.set(bone, v * (1 - b));
    w.set(`Breast${S}`, (w.get(`Breast${S}`) ?? 0) + b);
  }
  return w;
};
/**
 * Skin wholly under the dress, at least `MARGIN` from any skin that shows, is left out: its long flat triangles came
 * through the cloth here and there, at rest and in motion.
 */
{
  const MARGIN = .015, under = i => vec(SKIN.position, i)[1] > 1.02 && vec(SKIN.position, i)[2] > -.06 && armShare(SKIN, i) <= .05;
  const upper = []; // the dress above the hips; the rest is far from every ray
  for (let t = 0; t < DRESS.index.length; t += 3) if (DRESS.position[3 * DRESS.index[t] + 1] > .92) upper.push(...DRESS.index.slice(t, t + 3));
  const cloth = new T.Mesh(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(Float32Array.from(DRESS.position), 3)).setIndex(upper), new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const ray = new T.Raycaster(), open = [], inside = [], keep = [];
  for (let t = 0; t < SKIN.index.length; t += 3) {
    const tri = Array.from(SKIN.index.slice(t, t + 3)), [a, b, c] = tri.map(i => vec(SKIN.position, i));
    if (a[1] < 1 || a[1] > 1.5 || a[2] < -.08 || armShare(SKIN, tri[0]) > .6) { keep.push(...tri); continue; }
    const out = unit(tri.reduce((n, i) => add(n, vec(SKIN.normal, i)), [0, 0, 0]));
    const places = [a, b, c, scale(add(a, b), .5), scale(add(b, c), .5), scale(add(c, a), .5), scale(add(add(a, b), c), 1 / 3)];
    const bare = places.filter(q => { ray.set(new T.Vector3(...sub(q, scale(out, .008))), new T.Vector3(...out)); ray.far = .035; return !ray.intersectObject(cloth).length; });
    open.push(...bare);
    if (bare.length || !tri.every(under)) keep.push(...tri); else inside.push({ tri, places });
  }
  const shows = grid(open, MARGIN);
  for (const { tri, places } of inside) if (places.some(q => shows(q, MARGIN).length)) keep.push(...tri);
  Object.assign(SKIN, partOf(SKIN, keep));
}
const model = new T.Group(); model.name = "Mili"; root.add(model);
const skin = new T.Skeleton(bones);
for (const entry of MATERIAL_ORDER) {
  const list = pieces.filter(p => p.material === entry);
  if (!list.length) throw new Error(`Mesh ohne Teile: ${entry}`);
  const mesh = new T.SkinnedMesh(geometryOf(list, mapped, boneIndex), new T.MeshStandardMaterial({ name: entry, vertexColors: list.some(p => p.color) }));
  mesh.name = (list.length === 1 ? list[0].name : entry).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  model.add(mesh); mesh.bind(skin, new T.Matrix4());
}
root.updateMatrixWorld(true);

// ---------- export ----------
/** Codex' material definitions, textures named by image (glb-embed.mjs). */
const named = o => Array.isArray(o) ? o.map(named) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) =>
  k === "index" && typeof v === "number" ? ["image", source.json.images[source.json.textures[v].source].name] : [k, named(v)])) : o;
const materials = Object.fromEntries(source.json.materials.filter(m => MATERIAL_ORDER.includes(m.name)).map(m => [m.name, named(m)]));
// The face after the photo: pictures of its own (mili-photo-paint.mjs), a faint glow.
materials[photoName("Skin | warm rose")] = { name: photoName("Skin | warm rose"), doubleSided: true,
  pbrMetallicRoughness: { baseColorTexture: { image: photoName("Face") }, metallicFactor: 1, metallicRoughnessTexture: { image: photoName("Gloss") } },
  emissiveTexture: { image: photoName("Glow") }, emissiveFactor: [.16, .15, .15] };
materials[photoName("Eyes")] = { name: photoName("Eyes"), doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { image: photoName("Eyes") }, metallicFactor: 0, roughnessFactor: .16 },
  emissiveTexture: { image: photoName("Eyes") }, emissiveFactor: [.3, .28, .27] };
materials[photoName("Lash")] = { name: photoName("Lash"), doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [.0075, .005, .005, 1], metallicFactor: 0, roughnessFactor: .6 } };
const images = {};
for (const [name, png] of [["Face", PHOTO_PICTURES.face], ["Gloss", PHOTO_PICTURES.gloss], ["Glow", PHOTO_PICTURES.glow], ["Eyes", eyePicture()]]) images[photoName(name)] = { mimeType: "image/png", bytes: PNG.sync.write(png, { colorType: 2 }) };
JSON.stringify(materials, (k, v) => {
  if (k === "image" && !images[v]) {
    const i = source.json.images.findIndex(im => im.name === v);
    images[v] = { mimeType: source.json.images[i].mimeType, bytes: imageBytes(source, i) };
  }
  return v;
});
const toLinear = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
const toSrgb = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - .055));
const luminance = rgb => .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
// ---------- looks: the dress's colours ----------
/**
 * Codex' palette (8×8 cells of 64 px, each a gradient from dark to light) holds the dress in cells 1–3 of row 2; rows
 * 4–7 are free. Each other colour is a copy of those three cells there, every pixel as light against the dress's own
 * colour as before (Codex' gradients and darker cells), in the new hue. A look moves the dress's map onto a copy
 * (`maps`: offset in UV).
 */
const DRESS_COLORS = [["mandarine", "Mandarine", [212, 93, 28]], ["rot", "Rot", [170, 10, 28]], ["pink", "Pink", [228, 70, 146]],
  ["blau", "Blau", [32, 72, 198]], ["gruen", "Grün", [14, 134, 90]], ["schwarz", "Schwarz", [40, 38, 44]], ["weiss", "Weiß", [222, 218, 208]]];
const CELL = 64, palette = PNG.sync.read(Buffer.from(images.Arcade_Mili_Palette.bytes));
/** Where the k-th colour lies against the dress's cells: four rows of two places side by side. */
const shiftOf = k => k ? [3 * Math.floor((k - 1) / 4), 2 + (k - 1) % 4] : [0, 0];
{
  const own = luminance(DRESS_COLORS[0][2].map(toLinear));
  DRESS_COLORS.forEach(([, , color], k) => {
    if (!k) return;
    const target = color.map(toLinear), [across, down] = shiftOf(k);
    for (let c = 1; c <= 3; c++) for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const from = 4 * ((2 * CELL + y) * palette.width + c * CELL + x), to = 4 * (((2 + down) * CELL + y) * palette.width + (c + across) * CELL + x);
      const ratio = luminance([0, 1, 2].map(i => toLinear(palette.data[from + i]))) / own;
      for (let i = 0; i < 3; i++) palette.data[to + i] = toSrgb(target[i] * ratio);
      palette.data[to + 3] = 255;
    }
  });
  images.Arcade_Mili_Palette.bytes = PNG.sync.write(palette, { colorType: 2 });
}
const swatchAt = ([u, v]) => { const o = 4 * (Math.floor(v * palette.height) * palette.width + Math.floor(u * palette.width)); return `#${[0, 1, 2].map(i => palette.data[o + i].toString(16).padStart(2, "0")).join("")}`; };
/** The bob's brown as in the photo. */
{
  const brown = { root: [39, 26, 20], length: [87, 60, 47], shine: [162, 117, 90] };
  images.Bob = { mimeType: "image/png", bytes: PNG.sync.write(bobMap(brown, { margin: TONE_MARGIN, toLinear, toSrgb }), { colorType: 2 }) };
  materials.Bob = { name: "Bob", doubleSided: true, extensions: { KHR_materials_specular: { specularFactor: .6 } }, pbrMetallicRoughness: { roughnessFactor: .52, metallicFactor: 0,
    baseColorTexture: { image: "Bob" } } };
}
/** The looks in the root's extras (riggedFigure.ts `looksOf`): per group its options, the first shown on load. */
const DRESS_UV = [.205, .3], dressAt = k => shiftOf(k).map(v => v / 8);
root.userData.looks = [{ id: "farbe", name: "Farbe", options: DRESS_COLORS.map(([id, name], k) => ({ id, name, swatch: swatchAt([DRESS_UV[0] + dressAt(k)[0], DRESS_UV[1] + dressAt(k)[1]]), maps: { "Tangerine jersey": dressAt(k) } })) }];

const scene = new T.Scene(); scene.add(root);
const exported = Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false }));
const glb = embed(exported, { images, materials, sampler: source.json.samplers[0], extensionsUsed: ["KHR_materials_specular", "KHR_materials_sheen"],
  copyright: "The Hot Mili / GoldenSchmidtGames, after Codex' Mili. See src/3DModels/Mili Codex/CREDITS.md." });
mkdirSync(`${OUT}/lab`, { recursive: true });
writeFileSync(`${OUT}/lab/${FILE}.glb`, glb);

// The gallery's second style: the shared kit's game clips on Mili's bones (they bind by name).
const kit = readFileSync("public/models/anims.glb"), anims = await new GLTFLoader().parseAsync(kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength), "");
const styleGlb = Buffer.from(await new GLTFExporter().parseAsync(boneScene(root), { binary: true, animations: quaterniusClips(root, anims.scene, anims.animations), onlyVisible: false }));
writeFileSync(`${OUT}/lab/${FILE}.quaternius.glb`, styleGlb);

const triangles = model.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
console.log(`${FILE}.glb ${(glb.length / 1024).toFixed(0)} KB + Stil Quaternius ${(styleGlb.length / 1024).toFixed(0)} KB; ${triangles} Dreiecke, ${bones.length} Knochen, ${((Date.now() - started) / 1000).toFixed(1)} s`);
console.log("Clips", clips.map(c => `${c.name} ${c.duration.toFixed(2)}`).join(", "), "| Federn", ["L", "R"].map(S => byName[`Breast${S}`].userData.spring.tip.join(" ")).join(" / "));

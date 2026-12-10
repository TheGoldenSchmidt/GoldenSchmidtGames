/**
 * "hot Mili (Claude)": a design after a reference picture, built from Quaternius' female base
 * character (Universal Base Characters, CC0) on the prototype skeleton of Wikinger Max plus two
 * breast bones (BreastL, BreastR) that the app swings with a spring (riggedFigure.ts).
 *
 * - public/models/lab/mili.glb       skinned meshes by material (skin with the eyes, fabric, hair with the
 *                                    lashes, hardware: gold necklace and silver nose ring),
 *                                    skeleton, Claude's clips (idle, run, jump pieces, punch, taunt)
 * - public/models/tex/lab/mili.png   painted texture: the face at full resolution (left), the body
 *                                    and the colour cells (right)
 * - public/models/lab/mili.quaternius.glb  animation style for the gallery: the game clips of anims.glb
 *                                    transferred to Mili's skeleton (named by game state)
 *
 * Shape changes of the source: mili-body.mjs. Admin-only design in the developer gallery, not
 * precached. Run: node scripts/assets/build-mili.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { PNG } from "pngjs";
import { clamp, smoothstep, noise3, sweep, spline } from "./sdf-model.mjs";
import { readPng } from "./max-quaternius-head.mjs";
import { boneScene, claudeClips, quaterniusClips } from "./max-animation-styles.mjs";
import {
  loadFemale, relaxHands, taubin, softness, smoothNormals, breastFrame, breastWeight, reshape,
  SKIN_TEXTURE, EYE_TEXTURE, lipSeam, lineAt, bell, EYE, MOUTH
} from "./mili-body.mjs";
import { paintFace, paintTattoo, tattooCoords, scalp, TATTOOS, UPPER } from "./mili-paint.mjs";
import { DRESS, dressMesh, dressMask, boundaryEdges, skirtWeights } from "./mili-dress.mjs";
import { hairPaths, lockMesh } from "./mili-hair.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const FILE = "mili";
const OUT = process.argv.includes("--scratch") ? process.argv[process.argv.indexOf("--scratch") + 1] : "public/models";
const started = Date.now();

// ---------- colours (from the picture) ----------
const COLORS = {
  skin: "#c98a62", lips: "#c47a6e", lipUpper: "#b4645c", lipLine: "#8a4a46", lipShine: "#e0a093", brow: "#2a1711", liner: "#1b1210", lash: "#1a110f",
  shadow: "#8c5538", blush: "#d97a64", mole: "#4f2c20", nail: "#e9b39b", ink: "#2b2326", scalp: "#3b2416", mouth: "#4a1d1c",
  dress: "#e8611a", dressEdge: "#b9470f", hairRoot: "#2a1810", hairMid: "#5a3018", hairEnd: "#b77a48", hairTip: "#d6a46e", gold: "#d9a74a", silver: "#dcdde2"
};
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// ---------- source ----------
const female = await loadFemale();
const { body, eyes, bones: srcBones } = female;
const nBody = body.position.length / 3;

// Relaxed fingers baked into the bind pose, then the softer surface.
const relaxed = relaxHands(body, srcBones);
const smooth = taubin(relaxed, body.index, softness, { passes: 10 });
const srcNormal = smoothNormals(smooth, body.index);
const frame = breastFrame(smooth);

// Which vertices belong to the lower lip: at the seam, the side their triangles lie on.
const below = new Float64Array(nBody);
for (let t = 0; t < body.index.length; t += 3) {
  const tri = [body.index[t], body.index[t + 1], body.index[t + 2]], cy = tri.reduce((s, i) => s + smooth[3 * i + 1], 0) / 3;
  for (const i of tri) below[i] += cy - smooth[3 * i + 1];
}
const isLower = i => { const y = smooth[3 * i + 1], seam = lipSeam(Math.abs(smooth[3 * i])); return Math.abs(y - seam) < .0007 ? below[i] < 0 : y < seam; };

const at = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];
const bodyPos = new Float32Array(nBody * 3);
for (let i = 0; i < nBody; i++) bodyPos.set(reshape(at(smooth, i), at(srcNormal, i), frame, isLower(i)), 3 * i);
{
  // Smooth below the eyes: the source has a fold there that makes her look tired (the lid margins stay).
  const eye = reshape([EYE.x, EYE.y, EYE.z], [0, 0, 0], frame);
  const under = (x, y, z) => bell(Math.hypot((Math.abs(x) - eye[0]) / 1.6, y - (eye[1] - .02)), 0, .011) * smoothstep(eye[1] - .012, eye[1] - .018, y) * smoothstep(.03, .05, z);
  bodyPos.set(taubin(bodyPos, body.index, under, { passes: 16, lambda: .6, mu: 0 }));
}
const bodyNormal = smoothNormals(bodyPos, body.index);
// Smoother shading on the lips (the source's lips are fans of long thin triangles): each lip's
// normals averaged with their neighbours on the same lip.
{
  const inMouth = i => Math.abs(smooth[3 * i]) < .03 && smooth[3 * i + 1] > 1.572 && smooth[3 * i + 1] < 1.6 && smooth[3 * i + 2] > .068;
  const nbr = new Map(), link = (a, b) => { if (!nbr.has(a)) nbr.set(a, new Set()); nbr.get(a).add(b); };
  for (let t = 0; t < body.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = body.index[t + k], b = body.index[t + (k + 1) % 3];
    if (inMouth(a) && inMouth(b) && isLower(a) === isLower(b)) { link(a, b); link(b, a); }
  }
  for (let pass = 0; pass < 4; pass++) {
    const next = bodyNormal.slice();
    for (const [i, set] of nbr) {
      const n = [0, 0, 0];
      for (const j of [i, i, ...set]) for (let k = 0; k < 3; k++) n[k] += bodyNormal[3 * j + k];
      const l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) next[3 * i + k] = n[k] / l;
    }
    bodyNormal.set(next);
  }
  // The outer lip surfaces turned a little to the front: under light from above, the upper lip
  // (it faces down) fell dark and read as an open mouth.
  for (const i of nbr.keys()) {
    if (smooth[3 * i + 2] < .079) continue;
    const lo = isLower(i), w = lo ? .2 : .4, t = lo ? [0, .35, 1] : [0, -.2, 1];
    const n = [0, 1, 2].map(k => bodyNormal[3 * i + k] * (1 - w) + t[k] / Math.hypot(...t) * w), l = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) bodyNormal[3 * i + k] = n[k] / l;
  }
}
// Soft shading on the face: the normals of cheeks, under-eyes, jaw and forehead blended towards those of a
// heavily smoothed copy of the head, so the low-poly facets and the folds below the eyes cast no shadows.
// The lids, the nose and the lips keep their own normals.
{
  const soft = taubin(bodyPos, body.index, (x, y) => smoothstep(1.5, 1.54, y), { passes: 30, lambda: .6, mu: 0 });
  const proxy = smoothNormals(soft, body.index);
  for (let i = 0; i < nBody; i++) {
    const [x, y, z] = at(smooth, i), ax = Math.abs(x);
    const face = smoothstep(1.535, 1.555, y) * (1 - smoothstep(1.7, 1.725, y)) * smoothstep(0, .035, z) * (1 - smoothstep(.068, .08, ax));
    if (!face) continue;
    const eye = 1 - smoothstep(EYE.r, 1.2 * EYE.r, Math.hypot(ax - EYE.x, y - EYE.y, z - EYE.z));
    const nose = 1 - smoothstep(.012, .034, Math.hypot(x, y - 1.612, z - .1));
    const lips = 1 - smoothstep(1, 1.5, Math.hypot(ax / (MOUTH.half * 1.2), (y - 1.585) / .011));
    const w = .85 * face * (1 - Math.max(eye, nose, lips));
    if (w <= 0) continue;
    const n = [0, 1, 2].map(k => bodyNormal[3 * i + k] * (1 - w) + proxy[3 * i + k] * w), l = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) bodyNormal[3 * i + k] = n[k] / l;
  }
}
/** Lower outer point of the wing of her right nostril (Mili's place), where the ring goes through. */
const NOSE_WING = (() => {
  let best = -1, far = 0;
  for (let i = 0; i < nBody; i++) { const [x, y, z] = at(smooth, i); if (x < -.012 && x > -.02 && y > 1.606 && y < 1.612 && z > .09 && -x > far) { far = -x; best = i; } }
  return at(bodyPos, best);
})();
const nEyes = eyes.position.length / 3, eyePos = new Float32Array(nEyes * 3);
for (let i = 0; i < nEyes; i++) eyePos.set(reshape(at(eyes.position, i), [0, 0, 0], frame), 3 * i);
const eyeNormal = smoothNormals(eyePos, eyes.index);

// ---------- skeleton: the prototype bones at Mili's joints ----------
const J = name => reshape(female.joints[name], [0, 0, 0], frame);
const breastRoot = side => reshape([side * frame.centre[0], frame.centre[1], frame.centre[2]], [0, 0, 0], frame);
const RIG = [
  ["Root", null, [0, 0, 0]], ["Hips", "Root", J("pelvis")],
  ["UpperLegL", "Hips", J("thigh_l")], ["LowerLegL", "UpperLegL", J("calf_l")], ["FootL", "LowerLegL", J("foot_l")], ["ToesL", "FootL", J("ball_l")],
  ["Spine", "Hips", J("spine_01")], ["Chest", "Spine", J("spine_02")], ["UpperChest", "Chest", J("spine_03")],
  ["Neck", "UpperChest", J("neck_01")], ["Head", "Neck", J("Head")],
  ["ShoulderL", "UpperChest", J("clavicle_l")], ["UpperArmL", "ShoulderL", J("upperarm_l")], ["LowerArmL", "UpperArmL", J("lowerarm_l")], ["HandL", "LowerArmL", J("hand_l")],
  ["ThumbL", "HandL", J("thumb_01_l")], ["FingersL", "HandL", J("middle_01_l")],
  ["ShoulderR", "UpperChest", J("clavicle_r")], ["UpperArmR", "ShoulderR", J("upperarm_r")], ["LowerArmR", "UpperArmR", J("lowerarm_r")], ["HandR", "LowerArmR", J("hand_r")],
  ["ThumbR", "HandR", J("thumb_01_r")], ["FingersR", "HandR", J("middle_01_r")],
  ["UpperLegR", "Hips", J("thigh_r")], ["LowerLegR", "UpperLegR", J("calf_r")], ["FootR", "LowerLegR", J("foot_r")], ["ToesR", "FootR", J("ball_r")],
  ["BreastL", "UpperChest", breastRoot(1)], ["BreastR", "UpperChest", breastRoot(-1)]
];
const rig = new T.Object3D(); rig.name = "Mili_Rig";
const root = new T.Group(); root.name = FILE; root.add(rig);
const bones = [], byName = {}, world = {};
for (const [name, parent, p] of RIG) {
  const b = new T.Bone(); b.name = name; world[name] = p;
  const q = parent ? world[parent] : [0, 0, 0];
  b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  (parent ? byName[parent] : rig).add(b);
  bones.push(b); byName[name] = b;
}
// The breast bones swing with a spring in the app: its tip, along each breast in the bone's frame.
for (const [name, side] of [["BreastL", 1], ["BreastR", -1]]) {
  const apex = reshape([side * frame.apex[0], frame.apex[1], frame.apex[2]], [side * frame.axis[0], frame.axis[1], frame.axis[2]], frame), from = world[name];
  byName[name].userData.spring = { tip: apex.map((v, k) => +(v - from[k]).toFixed(4)) };
}
root.updateMatrixWorld(true);
const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));

// ---------- skin weights: source bones → prototype bones, plus the breasts ----------
const MAP = {
  root: "Root", pelvis: "Hips", spine_01: "Spine", spine_02: "Chest", spine_03: "UpperChest", neck_01: "Neck", Head: "Head",
  thigh: "UpperLeg", calf: "LowerLeg", foot: "Foot", ball: "Toes", ball_leaf: "Toes",
  clavicle: "Shoulder", upperarm: "UpperArm", lowerarm: "LowerArm", hand: "Hand"
};
function targetBone(src) {
  if (MAP[src]) return MAP[src];
  const m = /^(.*?)_(l|r)$/.exec(src);
  if (!m) throw new Error(`Unbekannter Knochen: ${src}`);
  const [, base, s] = m, S = s.toUpperCase();
  if (MAP[base]) return MAP[base] + S;
  if (/^thumb_/.test(base)) return `Thumb${S}`;
  if (/^(index|middle|ring|pinky)_/.test(base)) return `Fingers${S}`;
  throw new Error(`Unbekannter Knochen: ${src}`);
}
/** Weights of a source vertex by prototype bone; the breast share on top. */
function weightsOf(data, i, p) {
  const w = new Map();
  for (let k = 0; k < 4; k++) {
    const v = data.skinWeight[4 * i + k]; if (v <= 0) continue;
    const name = targetBone(data.boneNames[data.skinIndex[4 * i + k]]);
    w.set(name, (w.get(name) ?? 0) + v);
  }
  if (p) for (const [side, S] of [[1, "L"], [-1, "R"]]) {
    const b = breastWeight(p, frame, side);
    if (b <= 1e-3) continue;
    for (const [name, v] of w) w.set(name, v * (1 - b));
    w.set(`Breast${S}`, (w.get(`Breast${S}`) ?? 0) + b);
  }
  return w;
}

// ---------- dress ----------
const dress = dressMesh({ position: bodyPos, index: body.index });
/** Weights of the body around a point: its nearest vertices (inverse squared distance). */
const near = (() => {
  const CELL_M = .03, grid = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  for (let i = 0; i < nBody; i++) {
    const k = key(...[0, 1, 2].map(j => Math.floor(bodyPos[3 * i + j] / CELL_M)));
    if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  }
  return (p, count = 6) => {
    const c = p.map(v => Math.floor(v / CELL_M)), found = [];
    for (let r = 1; found.length < count && r < 5; r++) {
      found.length = 0;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) for (const i of grid.get(key(c[0] + a, c[1] + b, c[2] + d)) ?? []) found.push([i, (bodyPos[3 * i] - p[0]) ** 2 + (bodyPos[3 * i + 1] - p[1]) ** 2 + (bodyPos[3 * i + 2] - p[2]) ** 2]);
    }
    return found.sort((a, b) => a[1] - b[1]).slice(0, count);
  };
})();
const bodyWeights = Array.from({ length: nBody }, (_, i) => weightsOf(body, i, at(smooth, i)));
/** A point moved onto the body's surface (the tangent plane of its nearest vertices) plus `lift`. */
function onBody(p, lift) {
  const found = near(p, 3), q = [0, 0, 0], n = [0, 0, 0];
  for (const [i] of found) for (let k = 0; k < 3; k++) { q[k] += bodyPos[3 * i + k] / found.length; n[k] += bodyNormal[3 * i + k]; }
  const l = Math.hypot(...n), s = n.reduce((a, v, k) => a + (p[k] - q[k]) * v / l, 0);
  return { p: p.map((v, k) => v + (lift - s) * n[k] / l), n: n.map(v => v / l) };
}
// Nowhere inside the body: cloth points under its surface (plus the gap) move out along its
// normal; the cloth smoothed in between (cut edges stay).
function pushOut() {
  for (let i = 0; i < dress.position.length / 3; i++) {
    const p = at(dress.position, i); if (p[1] < .95) continue;
    for (const [j, d2] of near(p, 3)) {
      if (d2 > .03 ** 2) continue;
      const q = at(bodyPos, j), n = at(bodyNormal, j), s = (p[0] - q[0]) * n[0] + (p[1] - q[1]) * n[1] + (p[2] - q[2]) * n[2];
      if (s < DRESS.gap) for (let k = 0; k < 3; k++) { p[k] += n[k] * (DRESS.gap - s); dress.position[3 * i + k] = p[k]; }
    }
  }
}
{
  const nb = Array.from({ length: dress.position.length / 3 }, () => new Set()), edge = new Set(boundaryEdges(dress.index).flat());
  for (let t = 0; t < dress.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = dress.index[t + k], b = dress.index[t + (k + 1) % 3]; nb[a].add(b); nb[b].add(a); }
  for (let pass = 0; pass < 3; pass++) {
    pushOut();
    const next = [...dress.position];
    nb.forEach((set, i) => {
      if (edge.has(i) || !set.size || dress.position[3 * i + 1] < .97) return;
      for (let k = 0; k < 3; k++) { let s = 0; for (const j of set) s += dress.position[3 * j + k]; next[3 * i + k] += (s / set.size - dress.position[3 * i + k]) * .5; }
    });
    dress.position = next;
  }
  pushOut();
}
/** Cloth weights: the body's around it (no arms, neck or head), below the hips the skirt's. */
function clothWeights(p) {
  const w = new Map();
  for (const [i, d2] of near(p)) for (const [name, v] of bodyWeights[i]) {
    if (/^(Shoulder|UpperArm|LowerArm|Hand|Thumb|Fingers|Neck|Head)/.test(name)) continue;
    w.set(name, (w.get(name) ?? 0) + v / (d2 + 1e-5));
  }
  const sum = [...w.values()].reduce((a, b) => a + b, 0) || 1;
  for (const [name, v] of w) w.set(name, v / sum);
  // Over each thigh the skirt moves with the skin under it (else the thigh pokes through when it swings);
  // only the bridge between the legs, front and back, takes the even blend of the skirt.
  const skirt = smoothstep(.97, .9, p[1]) * (1 - smoothstep(.035, .075, Math.abs(p[0])));
  if (skirt > 0) {
    for (const [name, v] of w) w.set(name, v * (1 - skirt));
    for (const [name, v] of skirtWeights(p)) w.set(name, (w.get(name) ?? 0) + v * skirt);
  }
  return w;
}
/** Body triangles well inside the dress are never seen: left out. */
const hidden = Array.from({ length: body.index.length / 3 }, (_, n) => [0, 1, 2].every(k => {
  const i = body.index[3 * n + k], p = at(bodyPos, i), w = bodyWeights[i];
  const arm = ["ShoulderL", "ShoulderR", "UpperArmL", "UpperArmR"].reduce((s2, b) => s2 + (w.get(b) ?? 0), 0);
  return dressMask(p) > .025 && p[1] > DRESS.hem + .045 && arm < .25;
}));

// ---------- texture atlas ----------
// 2048 × 1024, painted triangle by triangle from each texel's place on the source body
// (mili-paint.mjs). Regions: left the source map's top-left quarter at full resolution for the
// head (face, scalp, ears); right the whole source map at half resolution for the body. Free
// space of the head region takes the two tattooed arm patches (unrolled, 16 px per cm), free
// space of the body region the colour cells and the eye. v = 1 is the top row (the app loads the
// texture with flipY).
const ATLAS_W = 2048, ATLAS_H = 1024, FACE = [0, 0, 1024, 1024], BODY = [1024, 0, 1024, 1024];
const CELL = 16, PALETTE = Object.keys(COLORS), TATTOO_PX = 16, TATTOO_S = [-2, 18], TATTOO_T = [-6, 6];
const atlasUV = (px, py) => [px / ATLAS_W, 1 - py / ATLAS_H];
const srcUV = i => [body.uv[2 * i], body.uv[2 * i + 1]];

// Head triangles: above the shoulders, all corners inside the source's top-left quarter.
const HEAD_FROM = 1.47;
const isHeadTri = t => [0, 1, 2].every(k => { const i = body.index[t + k]; return body.uv[2 * i] <= .5 && body.uv[2 * i + 1] <= .5 && smooth[3 * i + 1] >= HEAD_FROM; });
/** The tattoo patch a triangle belongs to (its centre lies on the drawing's arm area), or none. */
function tattooOf(t) {
  const c = [0, 1, 2].map(k => [0, 1, 2].reduce((s2, j) => s2 + smooth[3 * body.index[t + j] + k], 0) / 3);
  // All corners inside the patch (its edge triangles stay with the body).
  return TATTOOS.find(tat => Math.sign(c[0]) === tat.side && Math.abs(c[0]) < .66 && [0, 1, 2].every(k => {
    const { s: a, t: b } = tattooCoords(tat, at(smooth, body.index[t + k]));
    return a > TATTOO_S[0] + .3 && a < TATTOO_S[1] - .3 && Math.abs(b) < TATTOO_T[1] - .3;
  }));
}
const regionOf = Array.from({ length: body.index.length / 3 }, (_, n) => { const t = 3 * n; return hidden[n] ? null : isHeadTri(t) ? "face" : tattooOf(t)?.name ?? "body"; });

/** Atlas pixel of a source vertex in a region (patches: placed below, once free space is known). */
const patchAt = {};
function pixelOf(region, i) {
  if (region === "face") { const [u, v] = srcUV(i); return [FACE[0] + u * 2 * FACE[2], FACE[1] + v * 2 * FACE[3]]; }
  if (region === "body") { const [u, v] = srcUV(i); return [BODY[0] + u * BODY[2], BODY[1] + v * BODY[3]]; }
  const tat = TATTOOS.find(x => x.name === region), { s: a, t: b } = tattooCoords(tat, at(smooth, i)), [px, py] = patchAt[region];
  return [px + (b - TATTOO_T[0]) * TATTOO_PX, py + (TATTOO_S[1] - a) * TATTOO_PX];
}

// Free space: rasterize the head and the body triangles and look for empty rectangles.
function occupancy() {
  const occ = new Uint8Array(ATLAS_W * ATLAS_H);
  regionOf.forEach((r, n) => {
    if (r !== "face" && r !== "body") return;
    const q = [0, 1, 2].map(k => pixelOf(r, body.index[3 * n + k]));
    const x0 = Math.max(0, Math.floor(Math.min(...q.map(a => a[0])) - 4)), x1 = Math.min(ATLAS_W - 1, Math.ceil(Math.max(...q.map(a => a[0])) + 4));
    const y0 = Math.max(0, Math.floor(Math.min(...q.map(a => a[1])) - 4)), y1 = Math.min(ATLAS_H - 1, Math.ceil(Math.max(...q.map(a => a[1])) + 4));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) occ[y * ATLAS_W + x] = 1;
  });
  return occ;
}
const free = occupancy();
/** The first free rectangle (scanning rows) that misses the ones taken so far; it is taken then. */
function take(w, h) {
  for (let y = 0; y + h <= ATLAS_H; y += 8) for (let x = 0; x + w <= ATLAS_W; x += 8) {
    let ok = true;
    for (let j = 0; j < h && ok; j += 2) for (let i = 0; i < w; i += 2) if (free[(y + j) * ATLAS_W + x + i]) { ok = false; break; }
    if (!ok) continue;
    for (let j = 0; j < h; j++) free.fill(1, (y + j) * ATLAS_W + x, (y + j) * ATLAS_W + x + w);
    return [x, y, w, h];
  }
  throw new Error(`Kein Platz für ${w} × ${h} im Atlas`);
}
const PATCH_W = (TATTOO_T[1] - TATTOO_T[0]) * TATTOO_PX, PATCH_H = (TATTOO_S[1] - TATTOO_S[0]) * TATTOO_PX;
for (const tat of TATTOOS) { const r = take(PATCH_W + 8, PATCH_H + 8); patchAt[tat.name] = [r[0] + 4, r[1] + 4]; }
const PALETTE_BOX = take(PALETTE.length * CELL + 8, CELL + 8), EYE_BOX0 = take(176, 176);
/** Hair: three tone strips (darker, middle, lighter), 48 px across a lock, 256 px along it. */
const HAIR_TONES = 3, HAIR_W = 48, HAIR_H = 256, HAIR_BOX0 = take(HAIR_TONES * (HAIR_W + 8) + 8, HAIR_H + 16);
const HAIR_AT = [HAIR_BOX0[0] + 8, HAIR_BOX0[1] + 8];
const hairUV = (tone, u, v) => atlasUV(HAIR_AT[0] + tone * (HAIR_W + 8) + 1 + u * (HAIR_W - 2), HAIR_AT[1] + 1 + v * (HAIR_H - 2));
const PALETTE_AT = [PALETTE_BOX[0] + 4, PALETTE_BOX[1] + 4], EYE_BOX = [EYE_BOX0[0] + 8, EYE_BOX0[1] + 8, 160, 160];
const cellUV = name => atlasUV(PALETTE_AT[0] + PALETTE.indexOf(name) * CELL + CELL / 2, PALETTE_AT[1] + CELL / 2);
const eyeUV = (u, v) => atlasUV(EYE_BOX[0] + u * EYE_BOX[2], EYE_BOX[1] + v * EYE_BOX[3]);

// ---------- meshes ----------
const parts = { skin: [], fabric: [], hair: [], hardware: [] };
// Body: vertices are split where triangles of different regions meet (different texture places).
const skinTris = [];
{
  const vmap = new Map(), position = [], normal = [], uv = [], weights = [], index = [];
  regionOf.forEach((region, n) => {
    if (!region) return;
    const corners = [];
    for (let k = 0; k < 3; k++) {
      const i = body.index[3 * n + k], key = `${i}:${region}`;
      if (!vmap.has(key)) {
        vmap.set(key, position.length / 3);
        position.push(...at(bodyPos, i)); normal.push(...at(bodyNormal, i));
        uv.push(...atlasUV(...pixelOf(region, i)));
        weights.push(bodyWeights[i]);
      }
      index.push(vmap.get(key)); corners.push(i);
    }
    skinTris.push({ region, corners });
  });
  parts.skin.push({ name: "body", position, normal, uv, weights, index });
}
{
  const position = Array.from(eyePos), normal = Array.from(eyeNormal), uv = [], weights = [];
  for (let i = 0; i < nEyes; i++) { uv.push(...eyeUV(eyes.uv[2 * i], eyes.uv[2 * i + 1])); weights.push(new Map([["Head", 1]])); }
  // Matt like the skin: the glossy hardware material greys the whites under the app's lights.
  parts.skin.push({ name: "eyes", position, normal, uv, weights, index: eyes.index });
}

{
  // The dress: its surface, and along every cut edge a band turned in towards the body.
  const position = [...dress.position], index = [...dress.index], n0 = position.length / 3;
  const normal = Array.from(smoothNormals(Float32Array.from(position), index));
  const uv = [], weights = [];
  for (let i = 0; i < n0; i++) { uv.push(...cellUV("dress")); weights.push(clothWeights(at(position, i))); }
  const edgeOf = new Map();
  const inner = i => {
    if (!edgeOf.has(i)) {
      edgeOf.set(i, position.length / 3);
      position.push(...[0, 1, 2].map(k => position[3 * i + k] - normal[3 * i + k] * (DRESS.gap + .0015)));
      normal.push(normal[3 * i], normal[3 * i + 1], normal[3 * i + 2]); uv.push(...cellUV("dressEdge")); weights.push(weights[i]);
    }
    return edgeOf.get(i);
  };
  for (const [a, b] of boundaryEdges(dress.index)) { const a2 = inner(a), b2 = inner(b); index.push(b, a, a2, b, a2, b2); }
  parts.fabric.push({ name: "dress", position, normal, uv, weights, index });
}
{
  // Hair: locks from the centre part over the head and down in waves (mili-hair.mjs).
  const clear = (p, lift) => {
    const q = [...p];
    for (const [j, d2] of near(q, 3)) {
      if (d2 > .05 ** 2) continue;
      const b = at(bodyPos, j), n = at(bodyNormal, j), s = (q[0] - b[0]) * n[0] + (q[1] - b[1]) * n[1] + (q[2] - b[2]) * n[2];
      if (s < lift) for (let k = 0; k < 3; k++) q[k] += n[k] * (lift - s);
    }
    return q;
  };
  const position = [], normal = [], uv = [], weights = [], index = [];
  for (const lock of hairPaths({ surface: onBody, clear })) {
    const m = lockMesh(lock), base = position.length / 3;
    position.push(...m.position); normal.push(...m.normal);
    for (let i = 0; i < m.uv.length / 2; i++) {
      uv.push(...hairUV(lock.tone, m.uv[2 * i], m.uv[2 * i + 1]));
      const head = smoothstep(1.5, 1.6, m.position[3 * i + 1]);
      weights.push(new Map(head >= 1 ? [["Head", 1]] : [["Head", head], ["UpperChest", 1 - head]]));
    }
    for (const i of m.index) index.push(base + i);
  }
  // Under the locks a thin layer over the scalp (no skin between them), thicker inside the hairline.
  const capOf = new Map(), capVertex = i => {
    if (!capOf.has(i)) {
      capOf.set(i, position.length / 3);
      const lift = .0012 + .0045 * smoothstep(.003, .03, scalp(at(smooth, i)).above);
      position.push(...[0, 1, 2].map(k => bodyPos[3 * i + k] + bodyNormal[3 * i + k] * lift)); normal.push(...at(bodyNormal, i));
      // Strands from the part down the sides: u across (mirrored repeat over the depth), v down.
      const [x, y, z] = at(bodyPos, i), across = ((z + .2) * 9) % 2;
      uv.push(...hairUV(1, Math.abs(across - 1), .02 + .2 * clamp(Math.atan2(Math.abs(x), y - 1.665) / 1.9, 0, 1))); weights.push(new Map([["Head", 1]]));
    }
    return capOf.get(i);
  };
  for (let t = 0; t < body.index.length; t += 3) {
    const tri = [body.index[t], body.index[t + 1], body.index[t + 2]];
    if (!tri.every(i => smooth[3 * i + 1] > 1.5 && (({ above, ear }) => above > .002 && ear < .5)(scalp(at(smooth, i))))) continue;
    index.push(...tri.map(capVertex));
  }
  parts.hair.push({ name: "hair", position, normal, uv, weights, index });
}
/** A sweep lying on the body along control points (each sample moved onto the surface plus `lift`). */
function onBodySweep(points, lift, opts) {
  const path = spline(points, 6).map(p => onBody(p, lift));
  return sweep(path.map(s => s.p), { ...opts, up: i => path[i].n });
}
/** Weights of a piece on the neck: the neck's at the back and the sides, the chest's in front. */
const neckWeights = (p, chest) => { const k = chest(p); return new Map(k >= 1 ? [["UpperChest", 1]] : k <= 0 ? [["Neck", 1]] : [["Neck", 1 - k], ["UpperChest", k]]); };
const mirror = list => [...list, ...list.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])];
{
  // Halter band: from the top of the front panels up the sides of the neck and around its back.
  const half = [[.067, 1.455, .06], [.064, 1.485, .02], [.058, 1.508, -.025], [.038, 1.52, -.07], [0, 1.523, -.085]];
  const band = onBodySweep(mirror(half), .0028, { rw: .011, rh: .0016, sides: 8 });
  const n = band.position.length / 3;
  parts.fabric.push({
    name: "halter", position: band.position, normal: band.normal, index: band.index,
    uv: Array.from({ length: n }, () => cellUV("dress")).flat(),
    weights: Array.from({ length: n }, (_, i) => { const p = at(band.position, i), chest = smoothstep(1.5, 1.465, p[1]); return chest > 0 ? new Map([...neckWeights(p, () => 0)].map(([k, v]) => [k, v * (1 - chest)]).concat([...clothWeights(p)].map(([k, v]) => [k, v * chest]))) : neckWeights(p, () => 0); })
  });
}
{
  // Gold necklace: a fine chain around the neck, down to a small pendant above the V.
  const half = [[0, 1.492, -.07], [.045, 1.488, -.04], [.059, 1.47, 0], [.05, 1.443, .04], [.026, 1.417, .062], [0, 1.405, .068]];
  const chain = onBodySweep(mirror(half), .0018, { rw: .0009, sides: 5 });
  const tip = onBody([0, 1.4, .07], .0045), ball = new T.SphereGeometry(.0034, 10, 8);
  ball.translate(...tip.p);
  const position = [...chain.position, ...ball.attributes.position.array], normal = [...chain.normal, ...ball.attributes.normal.array];
  const index = [...chain.index, ...Array.from(ball.index.array, i => i + chain.position.length / 3)], n = position.length / 3;
  parts.hardware.push({
    name: "necklace", position, normal, index, uv: Array.from({ length: n }, () => cellUV("gold")).flat(),
    weights: Array.from({ length: n }, (_, i) => neckWeights(at(position, i), p => smoothstep(-.03, .02, p[2])))
  });
}
{
  // Nose ring: a 2.8 mm silver hoop through the wing of her right nostril, facing a little to her
  // right as in the picture.
  const wing = NOSE_WING, ring = new T.TorusGeometry(.0028, .00055, 8, 24);
  ring.lookAt(new T.Vector3(-.3, 0, .95));
  ring.translate(wing[0] - .0008, wing[1] - .0004, wing[2] - .0008);
  const position = Array.from(ring.attributes.position.array), n = position.length / 3;
  parts.hardware.push({
    name: "nosering", position, normal: Array.from(ring.attributes.normal.array), index: Array.from(ring.index.array),
    uv: Array.from({ length: n }, () => cellUV("silver")).flat(), weights: Array.from({ length: n }, () => new Map([["Head", 1]]))
  });
}
{
  // Lashes: tapered clumps along the upper lid margins, longer and swept outwards towards the
  // outer corners (the liner and the lower lash line are painted).
  const add = (a, b) => a.map((v, k) => v + b[k]), scale = (a, f) => a.map(v => v * f);
  const unit = a => scale(a, 1 / (Math.hypot(...a) || 1));
  const position = [], normal = [], index = [], N = 16;
  for (const side of [1, -1]) {
    const centre = reshape([side * EYE.x, EYE.y, EYE.z], [0, 0, 0], frame);
    for (let k = 0; k < N; k++) {
      const t = (k + .5) / N, ax = UPPER[0][0] + (UPPER.at(-1)[0] - UPPER[0][0]) * (.1 + .88 * t), y = lineAt(UPPER, ax) + .0003;
      const dx = ax - EYE.x, dy = y - EYE.y, z = EYE.z + Math.sqrt(Math.max(0, EYE.r ** 2 - dx * dx - dy * dy)) + .0008;
      const base = reshape([side * ax, y, z], [0, 0, 0], frame), radial = unit(add(base, scale(centre, -1)));
      const L = .0038 + .0058 * t ** 1.2;
      const d0 = unit(add(scale(radial, .6), [0, 0, .8])), d1 = unit(add(add(radial, [0, .55, 0]), [side * .5 * t, 0, .12]));
      const p1 = add(base, scale(d0, L * .5)), p2 = add(p1, scale(d1, L * .55));
      const tube = sweep(spline([base, p1, p2], 3), { rw: .00055 + .00015 * t, sides: 3, up: () => [0, 0, 1], taper: s2 => 1 - .9 * s2 });
      const offset = position.length / 3;
      position.push(...tube.position); normal.push(...tube.normal); index.push(...tube.index.map(i => i + offset));
    }
  }
  const n = position.length / 3;
  parts.hair.push({ name: "lashes", position, normal, index, uv: Array.from({ length: n }, () => cellUV("lash")).flat(), weights: Array.from({ length: n }, () => new Map([["Head", 1]])) });
}

function geometryOf(list) {
  const position = [], normal = [], uv = [], skinIndex = [], skinWeight = [], indices = [];
  for (const piece of list) {
    const base = position.length / 3;
    position.push(...piece.position); normal.push(...piece.normal); uv.push(...piece.uv);
    for (const w of piece.weights) {
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s2, [, v]) => s2 + v, 0);
      const q = [0, 1, 2, 3].map(k => top[k] ? Math.round(top[k][1] / sum * 65535) : 0); q[0] += 65535 - q.reduce((a, b) => a + b, 0);
      for (let k = 0; k < 4; k++) { skinIndex.push(top[k] ? boneIndex[top[k][0]] : 0); skinWeight.push(q[k]); }
    }
    for (const v of piece.index) indices.push(base + v);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(Uint16Array.from(uv, v => Math.round(clamp(v, 0, 1) * 65535)), 2, true));
  g.setAttribute("skinIndex", new T.BufferAttribute(Uint8Array.from(skinIndex), 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(Uint16Array.from(skinWeight), 4, true));
  g.setIndex(position.length / 3 > 65535 ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1));
  return g;
}

// ---------- painting ----------
const atlas = new Float32Array(ATLAS_W * ATLAS_H * 3), painted = new Uint8Array(ATLAS_W * ATLAS_H);
const put = (x, y, c) => { const o = 3 * (y * ATLAS_W + x); atlas[o] = c[0]; atlas[o + 1] = c[1]; atlas[o + 2] = c[2]; painted[y * ATLAS_W + x] = 1; };
const src = readPng(SKIN_TEXTURE);
/** Source colour averaged over a square of `n` source pixels around source UV (u, v). */
function sample(u, v, n) {
  const x0 = Math.floor(u * src.width - n / 2), y0 = Math.floor(v * src.height - n / 2), c = [0, 0, 0];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = clamp(x0 + i, 0, src.width - 1), y = clamp(y0 + j, 0, src.height - 1), o = (y * src.width + x) * 4; c[0] += src.data[o]; c[1] += src.data[o + 1]; c[2] += src.data[o + 2]; }
  return c.map(v2 => v2 / (n * n));
}
const lum = c => .3 * c[0] + .59 * c[1] + .11 * c[2];
const mixc = (a, b, t) => a.map((v, k) => v + (b[k] - v) * clamp(t, 0, 1));
const C = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, hex(v)]));
// Reference brightness of the source skin (a cheek).
const ref = lum(sample(.245, .217, 16));
/**
 * Source detail kept on Mili's skin: the brightness relative to the source skin, softened (the
 * source is muscular and freckled); none on the grey underwear (skin underneath).
 */
const skinLikeOf = c => smoothstep(.12, .25, (Math.max(...c) - Math.min(...c)) / (Math.max(...c) + 1));
// Mean brightness of the source skin (for the grey underwear, which gets no detail of its own).
const meanRatio = (() => {
  let s = 0, n = 0;
  for (let y = 4; y < 1020; y += 8) for (let x = 4; x < 1020; x += 8) { const c = sample(x / 1024, y / 1024, 2); if (skinLikeOf(c) > .99) { s += clamp(lum(c) / ref, .55, 1.35); n++; } }
  return s / n;
})();
function recolor(c, keep) {
  const skinLike = skinLikeOf(c), ratio = skinLike * clamp(lum(c) / ref, .55, 1.35) + (1 - skinLike) * meanRatio;
  const k = 1 + keep * (ratio - 1);
  return C.skin.map(v => clamp(v * k, 0, 255));
}
/** Rasterizes the skin triangles: base from the source map, then the paint at each texel's place. */
for (const { region, corners } of skinTris) {
  const q = corners.map(i => pixelOf(region, i)), uvs = corners.map(srcUV), ps = corners.map(i => at(smooth, i));
  const x0 = Math.max(0, Math.floor(Math.min(...q.map(a => a[0])) - 1)), x1 = Math.min(ATLAS_W - 1, Math.ceil(Math.max(...q.map(a => a[0])) + 1));
  const y0 = Math.max(0, Math.floor(Math.min(...q.map(a => a[1])) - 1)), y1 = Math.min(ATLAS_H - 1, Math.ceil(Math.max(...q.map(a => a[1])) + 1));
  const d = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]);
  if (Math.abs(d) < 1e-9) continue;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + .5, py = y + .5;
    const w0 = ((q[1][1] - q[2][1]) * (px - q[2][0]) + (q[2][0] - q[1][0]) * (py - q[2][1])) / d;
    const w1 = ((q[2][1] - q[0][1]) * (px - q[2][0]) + (q[0][0] - q[2][0]) * (py - q[2][1])) / d, w2 = 1 - w0 - w1;
    // A little past the edges (no seams under filtering); exact insides overwrite later rows anyway.
    if (w0 < -.08 || w1 < -.08 || w2 < -.08) continue;
    if (painted[y * ATLAS_W + x] && (w0 < 0 || w1 < 0 || w2 < 0)) continue;
    const u = w0 * uvs[0][0] + w1 * uvs[1][0] + w2 * uvs[2][0], v = w0 * uvs[0][1] + w1 * uvs[1][1] + w2 * uvs[2][1];
    const place = [0, 1, 2].map(k => w0 * ps[0][k] + w1 * ps[1][k] + w2 * ps[2][k]);
    let c;
    if (region === "face") c = paintFace(place, recolor(sample(u, v, 5), .1), C);
    else {
      c = recolor(sample(u, v, region === "body" ? 2 : 3), .3);
      for (const tat of TATTOOS) c = paintTattoo(tat, place, c, C);
      // The insides of the lips (their own island in the source map): lip colour, darker inwards.
      if (Math.abs(place[0]) < .028 && place[1] > 1.576 && place[1] < 1.592 && place[2] > .064)
        c = mixc(place[1] > lipSeam(Math.abs(place[0])) ? C.lipUpper : C.lips, C.lipLine, .3 * smoothstep(.082, .072, place[2]));
    }
    put(x, y, c);
  }
}
// Carry the colours a few texels past the painted areas (mipmaps), the rest stays skin.
for (let pass = 0; pass < 4; pass++) {
  const next = painted.slice();
  for (let y = 0; y < ATLAS_H; y++) for (let x = 0; x < ATLAS_W; x++) {
    const n = y * ATLAS_W + x; if (painted[n]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= ATLAS_W || yy >= ATLAS_H || !painted[yy * ATLAS_W + xx]) continue;
      const o = 3 * (yy * ATLAS_W + xx); atlas.copyWithin(3 * n, o, o + 3); next[n] = 1; break;
    }
  }
  painted.set(next);
}
for (let n = 0; n < ATLAS_W * ATLAS_H; n++) if (!painted[n]) atlas.set(C.skin, 3 * n);

// Hair tone strips: roots dark, caramel towards the ends (balayage), fine strands along.
for (let tone = 0; tone < HAIR_TONES; tone++) {
  const stops = [[0, C.hairRoot], [.22 - .06 * tone, C.hairMid], [.62 - .1 * tone, C.hairEnd], [1, C.hairTip]];
  for (let y = -8; y < HAIR_H + 8; y++) for (let x = -4; x < HAIR_W + 4; x++) {
    const v = clamp(y / (HAIR_H - 1), 0, 1), u = clamp(x / (HAIR_W - 1), 0, 1);
    let k = 1; while (k < stops.length - 1 && v > stops[k][0]) k++;
    const [v0, c0] = stops[k - 1], [v1, c1] = stops[k], f = smoothstep(v0, v1, v);
    const strand = .86 + .14 * noise3(u * 22 + tone * 5, v * 2.5, tone) + .08 * noise3(u * 60, v * 6, 9);
    put(HAIR_AT[0] + tone * (HAIR_W + 8) + x, HAIR_AT[1] + y, c0.map((c, j) => clamp((c + (c1[j] - c) * f) * strand * (tone === 0 ? .88 : tone === 2 ? 1.08 : 1), 0, 255)));
  }
}
// Colour cells and the eye (the source eye map).
PALETTE.forEach((name, i) => { for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) put(PALETTE_AT[0] + i * CELL + x, PALETTE_AT[1] + y, C[name]); });
{
  // The eye: the source's iris 42 % larger and warmed to amber (a darker rim, a golden ring round the
  // pupil), pupil and highlight as painted, and a clean warm white around it (the source's is grey).
  const eye = readPng(EYE_TEXTURE), IRIS = 1.42, WHITE = [246, 240, 233];
  for (let y = 0; y < EYE_BOX[3]; y++) for (let x = 0; x < EYE_BOX[2]; x++) {
    const u = .5 + (x / EYE_BOX[2] - .5) / IRIS, v = .5 + (y / EYE_BOX[3] - .5) / IRIS, r = Math.hypot(u - .5, v - .5);
    const sx = clamp(Math.floor(u * eye.width), 0, eye.width - 1), sy = clamp(Math.floor(v * eye.height), 0, eye.height - 1), o = (sy * eye.width + sx) * 4;
    const src = [eye.data[o], eye.data[o + 1], eye.data[o + 2]], l = clamp((lum(src) - 15) / 85, 0, 1);
    const white = WHITE.map(w => w * (1 - .14 * smoothstep(.18, .42, r)));
    let iris = mixc([92, 50, 18], [186, 122, 52], smoothstep(.1, .05, r)).map(c => c * (.72 + .5 * l));
    iris = mixc(iris, [38, 20, 9], .7 * smoothstep(.084, .1, r));
    if (r < .04 || Math.min(...src) > 200) iris = src;
    put(EYE_BOX[0] + x, EYE_BOX[1] + y, mixc(white, iris, 1 - smoothstep(.098, .106, r)));
  }
}

function atlasPng() {
  const png = new PNG({ width: ATLAS_W, height: ATLAS_H, colorType: 2, inputColorType: 2, inputHasAlpha: false });
  png.data = Buffer.alloc(ATLAS_W * ATLAS_H * 3);
  for (let i = 0; i < atlas.length; i++) png.data[i] = Math.round(clamp(atlas[i], 0, 255));
  return PNG.sync.write(png, { colorType: 2, inputColorType: 2, inputHasAlpha: false, filterType: -1, deflateLevel: 9 });
}

// ---------- export ----------
const model = new T.Group(); model.name = "Mili"; root.add(model);
const skeleton = new T.Skeleton(bones);
for (const [name, list] of Object.entries(parts)) {
  if (!list.length) continue;
  const mesh = new T.SkinnedMesh(geometryOf(list), new T.MeshStandardMaterial({ name }));
  mesh.name = name; model.add(mesh); mesh.bind(skeleton, new T.Matrix4());
}
root.updateMatrixWorld(true);
root.userData.paintedTexture = true;
// Her chest and hips are fuller than Max's: the arms swing a little further out, so the hands pass beside them.
const ARMS_OUT = { down: 7, forward: 12 };
function armsOut(list) {
  const turn = side => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), side * ARMS_OUT.forward * Math.PI / 180)
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), side * ARMS_OUT.down * Math.PI / 180));
  const by = { UpperArmL: turn(1), UpperArmR: turn(-1) }, q = new T.Quaternion();
  for (const clip of list) for (const track of clip.tracks) {
    const [bone, prop] = track.name.split(".");
    if (prop !== "quaternion" || !by[bone]) continue;
    // Rest rotations are identity, so the shoulder's frame is the character's: turn in it.
    for (let i = 0; i < track.values.length; i += 4) q.fromArray(track.values, i).premultiply(by[bone]).toArray(track.values, i);
  }
  return list;
}
const clips = armsOut(claudeClips(root));
const scene = new T.Scene(); scene.add(root);
const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false });
mkdirSync(`${OUT}/lab`, { recursive: true }); mkdirSync(`${OUT}/tex/lab`, { recursive: true });
writeFileSync(`${OUT}/lab/${FILE}.glb`, Buffer.from(glb));
const png = atlasPng();
writeFileSync(`${OUT}/tex/lab/${FILE}.png`, png);
// The gallery's second style: the shared kit's game clips on Mili's bones (they bind by name).
const kit = readFileSync("public/models/anims.glb"), anims = await new GLTFLoader().parseAsync(kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength), "");
const styleGlb = await new GLTFExporter().parseAsync(boneScene(root), { binary: true, animations: armsOut(quaterniusClips(root, anims.scene, anims.animations)), onlyVisible: false });
writeFileSync(`${OUT}/lab/${FILE}.quaternius.glb`, Buffer.from(styleGlb));
const triangles = model.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
console.log(`${FILE}.glb ${(glb.byteLength / 1024).toFixed(0)} KB + Textur ${(png.length / 1024).toFixed(0)} KB + Stil Quaternius ${(styleGlb.byteLength / 1024).toFixed(0)} KB, ${triangles} Dreiecke, ${bones.length} Knochen, ${((Date.now() - started) / 1000).toFixed(1)} s`);
console.log("Brust", JSON.stringify(frame), "Clips", clips.map(c => c.name).join(","), "Nasenflügel", NOSE_WING.map(v => v.toFixed(4)).join(" "));

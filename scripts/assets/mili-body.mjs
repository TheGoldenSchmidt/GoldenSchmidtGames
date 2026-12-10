/**
 * Body and head of the design "hot Mili (Claude)": Quaternius' female base character (Universal
 * Base Characters, CC0; public/models/body_f.glb), reshaped after a reference picture and set on
 * the prototype skeleton by build-mili.mjs.
 *
 * Changes to the source shape (one smooth displacement field, also applied to the joints):
 * - a softer surface on arms, legs and torso (the source is muscular), a slimmer waist,
 *   fuller breasts and a rounder bottom;
 * - the head a little larger, the face rounder and shorter: larger eyes with lifted outer corners,
 *   a smaller, slightly upturned nose, fuller closed lips with a smirk, full cheeks, a soft jaw;
 * - the fingers relaxed (curled a little in the bind pose, the prototype skeleton has one finger
 *   group per hand).
 *
 * Positions are in the source's coordinates (metres, +Y up, face towards +Z, T-pose).
 */
import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clamp, smoothstep } from "./sdf-model.mjs";

const SOURCE = "public/models/body_f.glb";
const TEXTURES = "src/3DModels/Universal Base Characters[Standard]/Base Characters/Textures";
/** Full-resolution colour map of the light female body and the brown eye. */
export const SKIN_TEXTURE = `${TEXTURES}/T_Superhero_Female_Light_BaseColor.png`;
export const EYE_TEXTURE = `${TEXTURES}/T_Eye_Brown.png`;

export const bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
const len = (...v) => Math.hypot(...v);
/** Piecewise linear y(x) through points sorted by x (clamped at the ends). */
export function lineAt(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let k = 1; k < points.length; k++) if (x <= points[k][0]) { const [x0, y0] = points[k - 1], [x1, y1] = points[k]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return points[points.length - 1][1];
}

// ---------- landmarks of the source face ----------
/** Eye centres (left eye, +X) and radius of the eyeball; the lid opening lies on its front. */
export const EYE = { x: .0346, y: 1.656, z: .0591, r: .0166 };
/**
 * The mouth: half width, height of the corners, front of the lips. The source mouth stands a few
 * millimetres open: its upper lip ends at `top`, the lower one starts at `bottom` (by distance
 * from the middle); Mili's lips meet in between (`lipSeam`).
 */
export const MOUTH = {
  half: .0255, corner: 1.5866, z: .095,
  top: [[0, 1.5846], [.018, 1.5845], [.0255, 1.5866]], bottom: [[0, 1.5806], [.018, 1.5816], [.0255, 1.5866]]
};
export const lipSeam = ax => (lineAt(MOUTH.top, ax) + lineAt(MOUTH.bottom, ax)) / 2;
export const NOSE = { tip: [0, 1.616, .112], base: [0, 1.6, .093] };
export const CHIN = { y: 1.54, z: .08 };
/** Pivot of the head enlargement (top of the neck) and the blend over the neck. */
const HEAD = { pivot: [0, 1.5, -.02], scale: 1.1, from: 1.455, to: 1.53 };

// ---------- loading ----------
/** Raw arrays of a skinned mesh (positions, normals, UVs, triangles, skin indices and weights by bone name). */
function meshData(mesh) {
  const g = mesh.geometry, a = g.attributes, n = a.position.count;
  const read = (attr, size) => { const out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = attr.getComponent(i, k); return out; };
  return {
    position: read(a.position, 3), normal: read(a.normal, 3), uv: read(a.uv, 2), index: Array.from(g.index.array),
    skinIndex: read(a.skinIndex, 4), skinWeight: read(a.skinWeight, 4), boneNames: mesh.skeleton.bones.map(b => b.name), mesh
  };
}

/** The female base character: body, eyes and the source skeleton (bones by name, rest world positions). */
export async function loadFemale() {
  const b = readFileSync(SOURCE);
  const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
  gltf.scene.updateMatrixWorld(true);
  const body = meshData(gltf.scene.getObjectByName("Superhero_Female")), eyes = meshData(gltf.scene.getObjectByName("Eyes"));
  const bones = {}; gltf.scene.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const joints = Object.fromEntries(Object.entries(bones).map(([name, bone]) => [name, bone.getWorldPosition(new T.Vector3()).toArray()]));
  return { gltf, body, eyes, bones, joints };
}

// ---------- relaxed fingers ----------
/**
 * Curls the source fingers into a relaxed hand: joints of each finger turn about the hand's
 * forward axis (tips down towards the palm), the thumb a little towards the index finger.
 * Returns the posed positions and normals of a mesh (bind pose with the curl baked in).
 */
export function relaxHands(data, bones) {
  const CURL = { index: [10, 16, 10], middle: [13, 20, 12], ring: [16, 24, 14], pinky: [20, 28, 16] };
  const SPREAD = { index: 3, middle: 0, ring: -3, pinky: -7 };
  const rest = new Map();
  for (const bone of Object.values(bones)) rest.set(bone, bone.quaternion.clone());
  const worldRest = bone => { const q = new T.Quaternion(); for (let o = bone; o; o = o.parent) q.premultiply(rest.get(o) ?? o.quaternion); return q; };
  // A rotation in world space (at rest) turned into the bone's parent frame.
  const turn = (bone, axis, deg) => {
    const parent = worldRest(bone.parent), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(...axis), deg * Math.PI / 180);
    bone.quaternion.copy(parent.clone().invert().multiply(q).multiply(parent).multiply(rest.get(bone)));
  };
  for (const [s, k] of [["l", 1], ["r", -1]]) {
    for (const [finger, angles] of Object.entries(CURL)) {
      angles.forEach((deg, i) => turn(bones[`${finger}_0${i + 1}_${s}`], [0, 0, 1], -k * deg));
      // Spread at the knuckle (about the up axis) on top of the curl: index forwards, pinky back.
      const knuckle = bones[`${finger}_01_${s}`], parent = worldRest(knuckle.parent);
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -k * SPREAD[finger] * Math.PI / 180);
      knuckle.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
    }
    // Thumb: towards the palm and the index finger.
    turn(bones[`thumb_02_${s}`], [0, 0, 1], -k * 8);
    turn(bones[`thumb_03_${s}`], [0, 0, 1], -k * 10);
  }
  const mesh = data.mesh;
  let top = mesh; while (top.parent) top = top.parent;
  top.updateMatrixWorld(true); mesh.skeleton.update();
  const n = data.position.length / 3, position = new Float32Array(n * 3), v = new T.Vector3();
  for (let i = 0; i < n; i++) { v.set(data.position[3 * i], data.position[3 * i + 1], data.position[3 * i + 2]); mesh.applyBoneTransform(i, v); position.set([v.x, v.y, v.z], 3 * i); }
  // Back to rest for whoever reads the skeleton next.
  for (const [bone, q] of rest) bone.quaternion.copy(q);
  top.updateMatrixWorld(true); mesh.skeleton.update();
  return position;
}

// ---------- mesh helpers ----------
/** Vertex ids welded by position (the source splits vertices at UV seams). */
export function weld(position) {
  const map = new Map(), id = new Int32Array(position.length / 3);
  for (let i = 0; i < id.length; i++) {
    const key = `${position[3 * i].toFixed(5)},${position[3 * i + 1].toFixed(5)},${position[3 * i + 2].toFixed(5)}`;
    if (!map.has(key)) map.set(key, map.size);
    id[i] = map.get(key);
  }
  return { id, count: map.size };
}

/** Smooth vertex normals across UV seams. */
export function smoothNormals(position, index, welded = weld(position)) {
  const acc = new Float64Array(welded.count * 3);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const ab = [0, 1, 2].map(k => position[3 * b + k] - position[3 * a + k]), ac = [0, 1, 2].map(k => position[3 * c + k] - position[3 * a + k]);
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) acc[3 * welded.id[v] + k] += n[k];
  }
  const normal = new Float32Array(position.length);
  for (let i = 0; i < position.length / 3; i++) {
    const w = welded.id[i], l = len(acc[3 * w], acc[3 * w + 1], acc[3 * w + 2]) || 1;
    for (let k = 0; k < 3; k++) normal[3 * i + k] = acc[3 * w + k] / l;
  }
  return normal;
}

/**
 * Taubin smoothing (shrink-free): `strength(x, y, z)` (0…1) per vertex says how much it moves.
 * Works on the welded vertices so seams stay closed.
 */
export function taubin(position, index, strength, { passes = 12, lambda = .5, mu = -.53 } = {}) {
  const welded = weld(position), n = welded.count, P = new Float64Array(n * 3), S = new Float32Array(n);
  for (let i = 0; i < position.length / 3; i++) { const w = welded.id[i]; for (let k = 0; k < 3; k++) P[3 * w + k] = position[3 * i + k]; }
  for (let w = 0; w < n; w++) S[w] = clamp(strength(P[3 * w], P[3 * w + 1], P[3 * w + 2]), 0, 1);
  const nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) { const a = welded.id[index[t + e]], b = welded.id[index[t + (e + 1) % 3]]; if (a !== b) { nb[a].add(b); nb[b].add(a); } }
  const lists = nb.map(s => [...s]), next = new Float64Array(n * 3);
  for (let pass = 0; pass < passes * 2; pass++) {
    const f = pass % 2 ? mu : lambda;
    for (let w = 0; w < n; w++) {
      const list = lists[w];
      if (!S[w] || !list.length) { for (let k = 0; k < 3; k++) next[3 * w + k] = P[3 * w + k]; continue; }
      for (let k = 0; k < 3; k++) {
        let m = 0; for (const o of list) m += P[3 * o + k];
        next[3 * w + k] = P[3 * w + k] + f * S[w] * (m / list.length - P[3 * w + k]);
      }
    }
    P.set(next);
  }
  const out = new Float32Array(position.length);
  for (let i = 0; i < position.length / 3; i++) { const w = welded.id[i]; for (let k = 0; k < 3; k++) out[3 * i + k] = P[3 * w + k]; }
  return out;
}

// ---------- shape changes ----------
/** How much a source vertex is smoothed: limbs and torso, not hands, feet, face or ears. */
export function softness(x, y, z) {
  const ax = Math.abs(x);
  const hands = smoothstep(.56, .6, ax) * smoothstep(1.25, 1.33, y);
  const feet = 1 - smoothstep(.1, .16, y);
  const head = smoothstep(1.47, 1.52, y) * (1 - smoothstep(.2, .3, ax));
  return (1 - hands) * (1 - feet) * (1 - head);
}

/**
 * Breast frame: the mound's centre on the chest (left breast; the right one mirrors x) and
 * its forward axis. Found from the source by build-mili.mjs (`breastFrame`).
 */
export function breastFrame(position) {
  // The most forward point of the left breast.
  let apex = null;
  for (let i = 0; i < position.length / 3; i++) {
    const x = position[3 * i], y = position[3 * i + 1], z = position[3 * i + 2];
    if (x < .03 || x > .17 || y < 1.22 || y > 1.42) continue;
    if (!apex || z > apex[2]) apex = [x, y, z];
  }
  return { apex, centre: [apex[0] - .008, apex[1] + .004, apex[2] - .062], axis: new T.Vector3(.22, -.06, 1).normalize().toArray() };
}

/** Distance from the breast axis and height above its base plane, for one side. */
function breastCoords(p, frame, side) {
  const c = [frame.centre[0] * side, frame.centre[1], frame.centre[2]], ax = [frame.axis[0] * side, frame.axis[1], frame.axis[2]];
  const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], h = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2];
  const r = len(d[0] - h * ax[0], d[1] - h * ax[1], d[2] - h * ax[2]);
  return { h, r, d, ax };
}

/** Weight of a point on one breast (1 at the apex, 0 on the chest around it); also skins the jiggle bone. */
export function breastWeight(p, frame, side) {
  const { h, r, d } = breastCoords(p, frame, side);
  // The lower pole reaches further down than the upper one, which slopes into the chest.
  const below = d[1] < 0 ? 1.18 : .92, R = .088 * below;
  return smoothstep(-.02, .03, h) * (1 - smoothstep(.45 * R, R, r));
}

/**
 * The body change (no head): fuller breasts (swelling along the normal, more on the lower and
 * outer pole, lifted a little), a slimmer waist, a rounder bottom and fuller hips and thighs.
 */
export function reshapeBody([x, y, z], [nx, ny, nz], frame) {
  let dx = 0, dy = 0, dz = 0;
  const ax = Math.abs(x), s = Math.sign(x) || 1;
  // Breasts.
  for (const side of [1, -1]) {
    const { h, r, d } = breastCoords([x, y, z], frame, side);
    if (h < -.06 || r > .14) continue;
    const lower = d[1] < 0 ? 1 : 0, R = .095 + .02 * lower;
    const swell = (1 - smoothstep(.2 * R, R, r)) * smoothstep(-.05, .01, h);
    const out = .028 * swell;
    dx += nx * out + side * .006 * swell; dy += ny * out + .006 * swell; dz += nz * out + .006 * swell;
  }
  // Waist: narrower and a little shallower between the ribs and the hips.
  const waist = bell(y, 1.15, .07) * (1 - smoothstep(.16, .22, ax));
  dx -= x * .07 * waist; dz -= (z + .01) * .04 * waist;
  // Bottom: rounder and a little higher; hips and outer thighs fuller.
  const bottom = bell(y, .9, .07) * smoothstep(-.02, -.08, z) * (1 - smoothstep(.17, .23, ax));
  dx += nx * .014 * bottom; dy += ny * .014 * bottom + .004 * bottom; dz += nz * .014 * bottom;
  const hips = bell(y, .86, .08) * smoothstep(.12, .2, ax) * (1 - smoothstep(.22, .26, ax));
  dx += nx * .008 * hips; dz += nz * .006 * hips;
  const thighs = bell(y, .68, .12) * (1 - smoothstep(.2, .25, ax)) * (y < .95 ? 1 : 0);
  dx += nx * .006 * thighs; dz += nz * .006 * thighs;
  return [x + dx, y + dy, z + dz];
}

/**
 * Face after the picture (before the head scale): a shorter, wider lower face, larger eyes
 * with lifted outer corners, a smaller upturned nose, fuller lips closed in a smirk, full
 * cheeks, a narrower round chin. `lower` marks vertices of the lower lip.
 */
export function reshapeFace([x, y, z], lower) {
  const ax = Math.abs(x), s = Math.sign(x) || 1, front = smoothstep(-.02, .04, z);
  let dx = 0, dy = 0, dz = 0;
  // Lower face 17 % shorter (towards the eye line), blended out over the neck.
  if (y < EYE.y) {
    const k = .17 * smoothstep(1.49, 1.545, y) * smoothstep(-.06, .02, z);
    dy += (EYE.y - y) * k;
  }
  // A round, soft face: wide, full cheekbones, full cheeks down to a slightly wider jaw, a small
  // round chin.
  const cheeks = bell(y, 1.628, .03) * front;
  dx += x * .085 * cheeks;
  const jaw = bell(y, 1.572, .022) * smoothstep(-.03, .03, z);
  dx += x * .01 * jaw;
  // Full lower cheeks: the face stays round down to the jaw.
  const full = bell(y, 1.597, .018) * smoothstep(.03, .055, ax) * (1 - smoothstep(.07, .085, ax)) * front;
  dx += s * .008 * full; dz += .0015 * full;
  const apple = bell(len(ax - .042, y - 1.622, 0), 0, .018) * smoothstep(.04, .07, z);
  dz += .006 * apple; dy += .002 * apple;
  const chin = bell(y, 1.548, .022) * front;
  dx -= x * .015 * chin; dz -= .002 * chin;
  // A rounder, shorter chin: its lowest part up, a little wider.
  const chinTip = bell(y, 1.535, .012) * bell(ax, 0, .022) * front;
  dy += .008 * chinTip; dx += x * .15 * chinTip;
  // Smooth under the eyes (the source has a fold below the lower lid).
  for (const side of [1, -1]) { const bag = bell(len(x - side * EYE.x, y - (EYE.y - .019)), 0, .009) * front; dz += .002 * bag; }
  // Eyes 46 % larger about their centres (lids follow the eyeball); the lids turned a little along
  // the eyeball (upper ones over the top of the iris, lower ones up), outer corners lifted.
  for (const side of [1, -1]) {
    const c = [side * EYE.x, EYE.y, EYE.z];
    let d = [x - c[0], y - c[1], z - c[2]];
    const r = len(...d);
    const lid = (1 - smoothstep(1.25 * EYE.r, 1.9 * EYE.r, r)) * (1 - smoothstep(.9 * EYE.r, 1.3 * EYE.r, Math.abs(d[0]))) * smoothstep(.0, .002, d[2]);
    if (lid > 0) {
      const phi = Math.atan2(d[1], d[2]), turn = (d[1] > 0 ? -.08 : .08) * lid * Math.min(1, Math.abs(phi) / .25), rr = Math.hypot(d[1], d[2]);
      d = [d[0], rr * Math.sin(phi + turn), rr * Math.cos(phi + turn)];
    }
    const f = .46 * (1 - smoothstep(1.15 * EYE.r, 2.0 * EYE.r, r)) * smoothstep(.0, .03, z);
    dx += c[0] + d[0] * (1 + f) - x; dy += c[1] + d[1] * (1 + f) - y; dz += c[2] + d[2] * (1 + f) - z;
    const outer = smoothstep(EYE.x, EYE.x + .016, x * side) * bell(y, EYE.y, .01) * (1 - smoothstep(1.4 * EYE.r, 2.4 * EYE.r, r));
    dy += .003 * outer;
    // The eyes a little further apart (the bridge of the nose stays as wide).
    dx += side * .0015 * (1 - smoothstep(1.4 * EYE.r, 2.6 * EYE.r, r)) * smoothstep(.0, .03, z);
  }
  // Nose smaller about its base (the wings narrower still), the tip a little up, the whole nose a
  // little higher (a shorter midface, as in the picture).
  const nose = bell(len(x, y - 1.615, z - .1), 0, .026) * smoothstep(.07, .09, z);
  dx += (x - NOSE.base[0]) * -.42 * nose; dy += (y - NOSE.base[1]) * -.24 * nose; dz += (z - NOSE.base[2]) * -.22 * nose;
  const bridge = bell(y, 1.64, .018) * (1 - smoothstep(.008, .016, ax)) * smoothstep(.07, .095, z);
  dx -= x * .25 * bridge;
  dy += .006 * bell(len(x, y - 1.607, z - .1), 0, .02) * smoothstep(.07, .09, z);
  const tip = bell(len(x, y - NOSE.tip[1], z - NOSE.tip[2]), 0, .009);
  dy += .0012 * tip;
  // Lips: fuller (the lower one taller than the upper one, both forward), closed, corners up in a
  // smirk (higher on her left).
  const seam = lipSeam(ax), mouth = bell(ax / (MOUTH.half * 1.25), 0, 1) * bell(y, seam, .012) * smoothstep(.07, .085, z);
  const taller = (lower ? .45 : .3) * mouth;
  dy += (y - seam) * taller; dz += .002 * mouth;
  // The lower lip a little ahead of the upper one (it catches the light, as in the picture).
  dz += (lower ? .0012 : -.0004) * mouth;
  dx -= x * .03 * bell(y, seam, .014) * smoothstep(.05, .075, z);
  // The lips meet in front: the underside of the upper lip and both lip edges come forward to the
  // seam (the source's open mouth rolls them far back, so the upper lip hung over a dark band).
  dz += .01 * bell(ax / (MOUTH.half * 1.1), 0, 1) * bell(y, seam + .0025, .005) * smoothstep(.077, .081, z) * (1 - smoothstep(.086, .096, z));
  // Closed: both lip edges onto the seam (pressed together by a fraction of a millimetre), the
  // inside of the mouth behind them flattened onto it.
  if (ax < MOUTH.half) {
    const top = lineAt(MOUTH.top, ax), bottom = lineAt(MOUTH.bottom, ax);
    if (z < .079 && y > bottom - .0015 && y < top + .0035) { dy += (seam - y) * (1 + taller); dz -= .002; }
    else if (lower) dy += ((seam - bottom) * (1 + taller) + .0002) * bell(Math.max(0, bottom - y), 0, .004);
    else dy -= ((top - seam) * (1 + taller) + .0002) * bell(Math.max(0, y - top), 0, .004);
  }
  for (const side of [1, -1]) {
    const corner = bell(len(x - side * MOUTH.half, y - MOUTH.corner), 0, .011) * smoothstep(.055, .075, z);
    dy += (side > 0 ? .00578 : .00442) * corner; dz -= .0017 * corner; dx += side * .0012 * corner;
  }
  return [x + dx, y + dy, z + dz];
}

/** Head enlargement about the top of the neck, blended over the neck. */
export function scaleHead([x, y, z]) {
  const k = 1 + (HEAD.scale - 1) * smoothstep(HEAD.from, HEAD.to, y), c = HEAD.pivot;
  return [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k, c[2] + (z - c[2]) * k];
}

/** The whole change of a source point (body, then face, then head scale). */
export function reshape(p, n, frame, lower = false) {
  let q = reshapeBody(p, n, frame);
  const head = smoothstep(1.47, 1.52, q[1]);
  if (head > 0) { const f = reshapeFace(q, lower); q = q.map((v, k) => v + (f[k] - v) * head); }
  return scaleHead(q);
}

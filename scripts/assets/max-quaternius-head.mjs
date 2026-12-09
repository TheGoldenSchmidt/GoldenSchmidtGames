/**
 * Head of Quaternius' male base character (Universal Base Characters, CC0) for the design
 * "Wikinger Max (Q-Kopf)": head and eyes of public/models/body_m.glb, reshaped after photos
 * and set on Max (Claude)'s body by build-max-claude.mjs --quaternius-kopf.
 *
 * Changes to the source: fuller lower face, broader nose tip, a smile (corners up, cheeks lifted,
 * lips parted over a row of teeth); on the skin texture a lighter complexion, short stubble with
 * moustache and straight dark brows (instead of the source's brow mesh), painted from each
 * texel's place on the head.
 *
 * Positions below are in the source's coordinates (metres, +Y up, face towards +Z).
 */
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clamp, smoothstep, noise3 } from "./sdf-model.mjs";

const SOURCE = "public/models/body_m.glb";
/** The full-resolution colour map of the light male body. */
export const Q_TEXTURE = "src/3DModels/Universal Base Characters[Standard]/Base Characters/Textures/T_Superhero_Male_Ligh.png";
/** Face, scalp and neck lie in the top-left quarter of that map (UV 0…0.5); ears and mouth inside elsewhere. */
const CROP = .5;
/**
 * Lowest part of the neck that is kept (it ends inside the hoodie collar) and its width limit (no
 * shoulders). Below the jaw only the front half stays: the rest would poke through the hood.
 */
const NECK_CUT = 1.512, NECK_HALF = .052, JAW = 1.585;
/** Lowest point of the chin (source coordinates): below it the neck is trimmed to what stays covered. */
export const CHIN = 1.578;

// Landmarks of the source face.
// Where the lips meet (upper and lower lip have their own vertices there): 1.622 in the middle,
// rising by 2 mm towards the corners.
const seamY = x => 1.622 + .0018 * smoothstep(0, .009, Math.abs(x));
const MOUTH_HALF = .0255;            // half the mouth width
const lipFront = x => .0912 - 24 * x * x;

const bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));

/**
 * Shape changes after the photos. `lower` marks vertices of the lower lip and below (they move
 * down to part the lips); the seam has separate vertices for both lips.
 */
function reshape([x, y, z], lower) {
  const ax = Math.abs(x), s = Math.sign(x) || 1, front = smoothstep(-.01, .05, z);
  let dx = 0, dy = 0, dz = 0;
  // Fuller lower face: wider jaw and cheeks, a little more forward at the cheeks.
  const full = bell(y, 1.612, .042) * front;
  dx += x * .075 * full;
  dz += .003 * bell(y, 1.64, .02) * bell(ax, .042, .018) * front;
  // Broader, rounder nose tip.
  const tip = bell(y, 1.652, .013) * bell(ax, 0, .022) * smoothstep(.088, .104, z);
  dx += x * .14 * tip;
  // Smile: corners up, out and a little back; cheeks above them lifted and rounder.
  for (const side of [1, -1]) {
    const corner = bell(Math.hypot(x - side * MOUTH_HALF, y - 1.6195), 0, .012) * smoothstep(.06, .075, z);
    dx += side * .0024 * corner; dy += .0058 * corner; dz -= .0018 * corner;
    const cheek = bell(Math.hypot(x - side * .036, y - 1.636), 0, .016) * front;
    dy += .002 * cheek; dz += .0018 * cheek;
  }
  // Relaxed, smiling eyes: upper lids a little lower (and forward, along the eyeball), lower lids up.
  const lid = bell(ax, .0338, .014) * smoothstep(.072, .08, z);
  dy -= .002 * lid * bell(y, 1.7075, .004); dz += .0009 * lid * bell(y, 1.7075, .004);
  dy += .0009 * lid * bell(y, 1.689, .0035);
  // Parted lips: the lower lip and the skin just below it go down evenly over most of the mouth's
  // width (closing only towards the corners), the upper lip a bit up.
  const across = 1 - smoothstep(.45 * MOUTH_HALF, .97 * MOUTH_HALF, ax), inMouth = smoothstep(.066, .076, z);
  if (lower) dy -= .0034 * across * smoothstep(1.594, 1.611, y) * inMouth;
  else dy += .0008 * across * (1 - smoothstep(seamY(x) + .002, seamY(x) + .007, y)) * inMouth;
  return [x + dx, y + dy, z + dz];
}

/** Position-welded vertex normals (the source has UV seams; welding keeps the shading smooth across them). */
function smoothNormals(position, index) {
  const key = i => `${position[3 * i].toFixed(5)},${position[3 * i + 1].toFixed(5)},${position[3 * i + 2].toFixed(5)}`;
  const acc = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const ab = [0, 1, 2].map(k => position[3 * b + k] - position[3 * a + k]), ac = [0, 1, 2].map(k => position[3 * c + k] - position[3 * a + k]);
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    for (const v of [a, b, c]) { const k = key(v), s = acc.get(k) ?? [0, 0, 0]; acc.set(k, [s[0] + n[0], s[1] + n[1], s[2] + n[2]]); }
  }
  const normal = new Float32Array(position.length);
  for (let i = 0; i < position.length / 3; i++) { const n = acc.get(key(i)), l = Math.hypot(...n) || 1; normal.set(n.map(v => v / l), 3 * i); }
  return normal;
}

/** Vertices and triangles of a source mesh, filtered by triangle; `uvOf(srcIndex, tri)` may split vertices by region. */
function extract(mesh, keepTriangle, region = () => 0) {
  const P = mesh.geometry.attributes.position, UV = mesh.geometry.attributes.uv, I = mesh.geometry.index;
  const map = new Map(), src = [], regions = [], index = [];
  for (let t = 0; t < I.count; t += 3) {
    const tri = [0, 1, 2].map(k => I.getX(t + k));
    if (!keepTriangle(tri.map(i => [P.getX(i), P.getY(i), P.getZ(i)]))) continue;
    const r = region(tri.map(i => [UV.getX(i), UV.getY(i)]));
    for (const i of tri) { const k = `${i}:${r}`; if (!map.has(k)) { map.set(k, src.length); src.push(i); regions.push(r); } index.push(map.get(k)); }
  }
  return { src, regions, index, P, UV };
}

/**
 * Loads and reshapes the head. It is scaled per axis by `scale` and placed so that the middle
 * between the fronts of its eyes lands on `eyeAt` (model coordinates). `faceUV(u, v)` maps a
 * source UV inside the crop to the atlas, `cellUV(name)` gives a palette cell.
 */
export async function quaterniusHead({ eyeAt, scale, faceUV, cellUV }) {
  const b = readFileSync(SOURCE);
  const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
  const body = gltf.scene.getObjectByName("SuperHero_Male"), eyes = gltf.scene.getObjectByName("Eyes");

  // Eyes: two balls; centre and radius per eye from their bounds.
  const E = eyes.geometry.attributes.position, eyeBox = { L: [[9, 9, 9], [-9, -9, -9]], R: [[9, 9, 9], [-9, -9, -9]] };
  for (let i = 0; i < E.count; i++) { const s = E.getX(i) > 0 ? "L" : "R", p = [E.getX(i), E.getY(i), E.getZ(i)]; for (let k = 0; k < 3; k++) { eyeBox[s][0][k] = Math.min(eyeBox[s][0][k], p[k]); eyeBox[s][1][k] = Math.max(eyeBox[s][1][k], p[k]); } }
  const eyeCentre = eyeBox.L[0].map((v, k) => (v + eyeBox.L[1][k]) / 2), eyeRadius = (eyeBox.L[1][1] - eyeBox.L[0][1]) / 2;
  const eyeFront = eyeBox.L[1][2];
  const anchor = [0, eyeCentre[1], eyeFront];
  const toModel = p => p.map((v, k) => eyeAt[k] + (v - anchor[k]) * scale[k]);

  // Head and neck; regions: 0 = face texture, 1 = mouth inside (dark), 2 = elsewhere (ears: skin colour).
  const inCrop = uv => uv.every(([u, v]) => u <= CROP && v <= CROP);
  const head = extract(body, ps => ps.every(([x, y, z]) => y >= NECK_CUT && Math.abs(x) <= NECK_HALF + Math.max(0, y - 1.56) * 3 && (y >= JAW || z >= -.004)),
    uvs => inCrop(uvs) ? 0 : uvs.every(([, v]) => v > .6) ? 1 : 2);
  const { P, UV } = head;
  // Which seam vertices belong to the lower lip: their triangles lie below them.
  const below = new Float64Array(P.count), count = new Uint16Array(P.count);
  const I = body.geometry.index;
  for (let t = 0; t < I.count; t += 3) {
    const tri = [0, 1, 2].map(k => I.getX(t + k)), cy = tri.reduce((s, i) => s + P.getY(i), 0) / 3;
    for (const i of tri) { below[i] += cy - P.getY(i); count[i]++; }
  }
  const isLower = i => { const x = P.getX(i), y = P.getY(i); return Math.abs(y - seamY(x)) < .0006 ? below[i] < 0 : y < seamY(x); };

  const position = [], source = [], uvs = [];
  head.src.forEach((i, n) => {
    const p = [P.getX(i), P.getY(i), P.getZ(i)];
    source.push(...p);
    position.push(...toModel(reshape(p, isLower(i))));
    const r = head.regions[n];
    uvs.push(...(r === 0 ? faceUV(UV.getX(i), UV.getY(i)) : cellUV(r === 1 ? "mouth" : "skin")));
  });
  const headPiece = { position: Float32Array.from(position), index: head.index, uvs, source: Float32Array.from(source) };
  headPiece.normal = smoothNormals(headPiece.position, headPiece.index);

  const eyesPiece = (() => {
    const all = extract(eyes, () => true), position = [], src = [];
    all.src.forEach(i => { const p = [E.getX(i), E.getY(i), E.getZ(i)]; src.push(...p); position.push(...toModel(p)); });
    return { position: Float32Array.from(position), index: all.index, source: Float32Array.from(src) };
  })();
  eyesPiece.normal = smoothNormals(eyesPiece.position, eyesPiece.index);

  // Upper teeth behind the parted lips, one short path each (incisors widest), along the lip line.
  const EDGES = [0, .0046, .0084, .0116, .0146, .0172], GAP = .00035;
  const teethPaths = [];
  for (const side of [1, -1]) for (let k = 0; k < EDGES.length - 1; k++) {
    const path = [];
    for (let i = 0; i <= 3; i++) { const x = side * (EDGES[k] + GAP + (EDGES[k + 1] - EDGES[k] - 2 * GAP) * i / 3); path.push(toModel([x, 1.6234 + .0016 * (x / MOUTH_HALF) ** 2, lipFront(x) - .0055])); }
    teethPaths.push(path);
  }

  return {
    head: headPiece, eyes: eyesPiece, teethPaths, toModel,
    eye: { centre: eyeCentre, radius: eyeRadius, front: eyeFront },
    /** Raw head data for painting the skin texture: source positions and source UVs of the face region. */
    paintData: { head, isLower }
  };
}

/** Reads a PNG as RGBA. */
export function readPng(path) {
  const png = PNG.sync.read(readFileSync(path));
  return { width: png.width, height: png.height, data: png.data };
}

/**
 * Paints the face crop into the atlas (`put(x, y, rgb)` in atlas pixels, box `[x, y, w, h]`):
 * the source colour map lightened towards `skin`, short stubble and a moustache after the photos.
 */
export function paintQuaterniusFace({ box, put, skin, stubble, brow, paintData }) {
  const src = readPng(Q_TEXTURE), [bx, by, bw, bh] = box, size = Math.round(src.width * CROP);
  const at = (u, v) => { // box filter of the source over one atlas pixel
    const x0 = Math.floor(u * size / bw), y0 = Math.floor(v * size / bh), n = Math.max(1, Math.round(size / bw));
    const c = [0, 0, 0]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = ((y0 + j) * src.width + x0 + i) * 4; c[0] += src.data[o]; c[1] += src.data[o + 1]; c[2] += src.data[o + 2]; }
    return c.map(v2 => v2 / (n * n));
  };
  // Complexion: the source's cheek tone scaled to the photos' lighter, rosier skin.
  const { head } = paintData, { P, UV } = head;
  let cheek = null, best = 9;
  for (const i of head.src) { const d = Math.hypot(P.getX(i) - .042, P.getY(i) - 1.652, P.getZ(i) - .085); if (d < best && UV.getX(i) <= CROP && UV.getY(i) <= CROP) { best = d; cheek = [UV.getX(i), UV.getY(i)]; } }
  const ref = [0, 0, 0]; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const c = at(cheek[0] / CROP * bw + i, cheek[1] / CROP * bh + j); for (let k = 0; k < 3; k++) ref[k] += c[k] / 81; }
  const gain = skin.map((v, k) => v / ref[k]);
  const img = new Float32Array(bw * bh * 3);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const c = at(i, j); for (let k = 0; k < 3; k++) img[3 * (j * bw + i) + k] = clamp(c[k] * gain[k], 0, 255); }

  // Each texel's place on the head (source positions), from the face triangles.
  const placeOf = new Float32Array(bw * bh * 3).fill(NaN);
  for (let t = 0; t < head.index.length; t += 3) {
    const vs = [0, 1, 2].map(k => head.index[t + k]);
    if (vs.some(v => head.regions[v] !== 0)) continue;
    const ids = vs.map(v => head.src[v]);
    const q = ids.map(i => [UV.getX(i) / CROP * bw, UV.getY(i) / CROP * bh]), p = ids.map(i => [P.getX(i), P.getY(i), P.getZ(i)]);
    const minX = Math.max(0, Math.floor(Math.min(...q.map(a => a[0])))), maxX = Math.min(bw - 1, Math.ceil(Math.max(...q.map(a => a[0]))));
    const minY = Math.max(0, Math.floor(Math.min(...q.map(a => a[1])))), maxY = Math.min(bh - 1, Math.ceil(Math.max(...q.map(a => a[1]))));
    const d = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]);
    if (Math.abs(d) < 1e-9) continue;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + .5, py = y + .5;
      const w0 = ((q[1][1] - q[2][1]) * (px - q[2][0]) + (q[2][0] - q[1][0]) * (py - q[2][1])) / d;
      const w1 = ((q[2][1] - q[0][1]) * (px - q[2][0]) + (q[0][0] - q[2][0]) * (py - q[2][1])) / d, w2 = 1 - w0 - w1;
      if (w0 < -.02 || w1 < -.02 || w2 < -.02) continue;
      const o = 3 * (y * bw + x);
      for (let k = 0; k < 3; k++) placeOf[o + k] = w0 * p[0][k] + w1 * p[1][k] + w2 * p[2][k];
    }
  }

  // Stubble: jaw, chin, cheeks below a soft line from the sideburns, moustache; not on the lips.
  const EDGE = [[0, 1.6375], [.012, 1.637], [.02, 1.633], [.028, 1.626], [.036, 1.632], [.046, 1.647], [.058, 1.666], [.068, 1.69], [.078, 1.716], [.09, 1.73]];
  const edgeAt = ax => { for (let k = 1; k < EDGE.length; k++) if (ax <= EDGE[k][0]) { const [x0, y0] = EDGE[k - 1], [x1, y1] = EDGE[k]; return y0 + (y1 - y0) * (ax - x0) / (x1 - x0); } return EDGE[EDGE.length - 1][1]; };
  const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    const o = 3 * (j * bw + i), x = placeOf[o], y = placeOf[o + 1], z = placeOf[o + 2];
    if (Number.isNaN(x)) continue;
    const ax = Math.abs(x), soft = .0035 + .006 * smoothstep(.03, .06, ax);
    let beard = 1 - smoothstep(edgeAt(ax) - soft, edgeAt(ax) + soft * .4, y);
    beard *= smoothstep(-.04, .0, z) * smoothstep(1.53, 1.56, y);
    // Lips stay clear: an oval around the mouth with a soft rim.
    const lipC = seamY(x) - .0016, lip = (x / (MOUTH_HALF + .0015)) ** 2 + ((y - lipC) / (y > lipC ? .0062 : .0078)) ** 2;
    beard *= smoothstep(.85, 1.35, lip);
    // Thinner on the upper cheeks, denser on chin and moustache.
    const dense = Math.max(bell(y, 1.6, .018) * bell(ax, 0, .03), bell(y, 1.632, .004) * bell(ax, 0, .022));
    const grain = .5 + .5 * noise3(x * 1600, y * 1600, z * 1600) * .6 + (hash(i, j) - .5) * .8;
    const a = clamp(beard * (.26 + .3 * dense) * (.4 + 1.2 * grain), 0, .85);
    for (let k = 0; k < 3; k++) img[o + k] += (stubble[k] - img[o + k]) * a;
  }
  // Brows: straight, dark, full at the inner end and slimmer outside, with a hairy edge.
  const BROW = [[.01, 1.7132], [.022, 1.7156], [.036, 1.7172], [.05, 1.7166], [.061, 1.714]];
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    const o = 3 * (j * bw + i), x = placeOf[o], y = placeOf[o + 1], z = placeOf[o + 2];
    if (Number.isNaN(x) || z < .04) continue;
    const ax = Math.abs(x);
    let best = Infinity, along = 0;
    for (let k = 0; k < BROW.length - 1; k++) {
      const [x0, y0] = BROW[k], [x1, y1] = BROW[k + 1], dx = x1 - x0, dy = y1 - y0, t = clamp(((ax - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1), d = Math.hypot(ax - x0 - t * dx, y - y0 - t * dy);
      if (d < best) { best = d; along = (k + t) / (BROW.length - 1); }
    }
    const thick = .0042 - .0017 * along, edge = best + .0005 * noise3(x * 2600, y * 900, 5);
    const a = (1 - smoothstep(thick - .0006, thick + .0004, edge)) * (.82 + .18 * hash(i + 7, j)) * (1 - smoothstep(.058, .066, ax));
    for (let k = 0; k < 3; k++) img[o + k] += (brow[k] - img[o + k]) * a;
  }
  // Carry the painted colours a few texels past the triangle edges (no light seams under mipmapping).
  const filled = Uint8Array.from({ length: bw * bh }, (_, n) => Number.isNaN(placeOf[3 * n]) ? 0 : 1);
  for (let pass = 0; pass < 3; pass++) {
    const next = filled.slice();
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const n = j * bw + i; if (filled[n]) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= bw || jj >= bh || !filled[jj * bw + ii]) continue; for (let k = 0; k < 3; k++) img[3 * n + k] = img[3 * (jj * bw + ii) + k]; next[n] = 1; break; }
    }
    filled.set(next);
  }
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const o = 3 * (j * bw + i); put(bx + i, by + j, [img[o], img[o + 1], img[o + 2]].map(v => Math.round(clamp(v, 0, 255)))); }
}

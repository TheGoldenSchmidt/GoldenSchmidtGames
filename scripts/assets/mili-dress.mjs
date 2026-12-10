/**
 * Dress of "hot Mili (Claude)" after the reference picture: a tight orange halter mini dress with
 * a deep V to below the bust, the shoulders and the back above the shoulder blades bare, a strap
 * band around the neck, and a slit on her right thigh.
 *
 * The dress is a loft over horizontal slices of Mili's body (bind pose, after the reshape): around
 * the torso it follows the body's outline as seen from the slice's centre (it lies on the breasts
 * and dips into the waist), below the hips the convex outline (the skirt spans the legs). The
 * cut-outs are one signed distance (`dressMask`) by which the loft's triangles are clipped, so the
 * edges are clean lines.
 */
import { clamp, smoothstep } from "./sdf-model.mjs";
import { lineAt } from "./mili-body.mjs";

/** Heights of the cut (metres, Mili's bind pose). */
export const DRESS = {
  hem: .785, top: 1.47, gap: .005, skirtGap: .006, convexBelow: .925, armX: .135,
  /** The V: half width by height from its tip below the bust up to the neck. */
  v: [[1.2, 0], [1.25, .011], [1.326, .026], [1.4, .043], [1.47, .056]],
  /** Outer edge of the front panels (narrowing into the halter band at the top). */
  outer: [[1.275, .3], [1.292, .16], [1.31, .147], [1.36, .121], [1.42, .094], [1.47, .078]],
  /** Top edge at the back (a little higher towards the sides below the arms). */
  back: 1.275,
  /** Half width of the blend between front panels and back edge around the sides (depth from the body's centre). */
  side: .035,
  /** Half width of the skirt's blend between the left and the right leg. */
  seam: .045,
  /** Slit on her right thigh: centre line (x), its top, half width at the hem. */
  slit: { x: -.098, top: .89, half: .02 }
};

const TAU = Math.PI * 2;

/** Points where the triangles of a mesh cross the plane at height `h` (x, z pairs). */
function sliceAt(position, index, h, keep) {
  const out = [];
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], y = v.map(i => position[3 * i + 1]);
    if (Math.min(...y) > h || Math.max(...y) < h) continue;
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3], ya = position[3 * a + 1], yb = position[3 * b + 1];
      if ((ya - h) * (yb - h) > 0 || ya === yb) continue;
      const s = (h - ya) / (yb - ya), x = position[3 * a] + (position[3 * b] - position[3 * a]) * s, z = position[3 * a + 2] + (position[3 * b + 2] - position[3 * a + 2]) * s;
      if (keep(x, z)) out.push([x, z]);
    }
  }
  return out;
}

/** Convex hull (monotone chain), counter-clockwise. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Distance from `c` along direction `d` to the edge of a convex polygon (c inside). */
function rayToPolygon(c, d, poly) {
  let best = 0;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length], ex = b[0] - a[0], ez = b[1] - a[1];
    const den = d[0] * ez - d[1] * ex; if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - c[0]) * ez - (a[1] - c[1]) * ex) / den, s = ((a[0] - c[0]) * d[1] - (a[1] - c[1]) * d[0]) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}

/**
 * Outline of a slice as radii by angle around its centre (angle 0 towards +Z, increasing towards
 * +X): the convex hull, or the farthest points per angle (concave parts followed).
 */
function outline(points, cols, convex) {
  const poly = hull(points);
  const c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]);
  const radii = new Float64Array(cols);
  if (convex) {
    for (let k = 0; k < cols; k++) { const a = k / cols * TAU; radii[k] = rayToPolygon(c, [Math.sin(a), Math.cos(a)], poly); }
  } else {
    radii.fill(-1);
    for (const [x, z] of points) {
      const a = (Math.atan2(x - c[0], z - c[1]) + TAU) % TAU, k = Math.round(a / TAU * cols) % cols, r = Math.hypot(x - c[0], z - c[1]);
      if (r > radii[k]) radii[k] = r;
    }
    for (let k = 0; k < cols; k++) if (radii[k] < 0) {
      let a = 1, b = 1; while (radii[(k - a + cols) % cols] < 0) a++; while (radii[(k + b) % cols] < 0) b++;
      radii[k] = (radii[(k - a + cols) % cols] * b + radii[(k + b) % cols] * a) / (a + b);
    }
    // A little smoother around (single far points make dents and bumps).
    const r0 = Float64Array.from(radii);
    for (let k = 0; k < cols; k++) radii[k] = Math.max(r0[k], (r0[(k - 1 + cols) % cols] + 2 * r0[k] + r0[(k + 1) % cols]) / 4);
  }
  return { c, radii };
}

/** Front of the body at a height: z of the slice centre (points in front of it count as front). */
let centres = null;
const centreZ = y => {
  if (!centres) return 0;
  const k = clamp((y - centres.from) / centres.step, 0, centres.z.length - 1.001), i = Math.floor(k);
  return centres.z[i] + (centres.z[i + 1] - centres.z[i]) * (k - i);
};

/**
 * Where the dress is, as a signed distance in metres (positive inside the cloth, negative outside):
 * the hem with the slit, the V, the front panels narrowing into the halter, the bare back.
 */
export function dressMask([x, y, z]) {
  const ax = Math.abs(x);
  let d = y - DRESS.hem;
  // Slit: a narrow wedge from the hem up her right thigh, on its front.
  if (x < 0 && z > 0 && y < DRESS.slit.top + .02) {
    const half = DRESS.slit.half * clamp((DRESS.slit.top - y) / (DRESS.slit.top - DRESS.hem), 0, 1);
    d = Math.min(d, Math.max(Math.abs(x - DRESS.slit.x) - half, y - DRESS.slit.top));
  }
  // Top edge: the front panels and the back edge, blended across the sides so they meet without a step.
  let front = 1;
  if (y > DRESS.v[0][0]) front = Math.min(front, ax - lineAt(DRESS.v, y));
  if (y > DRESS.outer[0][0]) front = Math.min(front, lineAt(DRESS.outer, y) - ax);
  const back = DRESS.back + .012 * Math.min(1, ax / .15) ** 2 - y, w = smoothstep(-DRESS.side, DRESS.side, z - centreZ(y));
  return Math.min(d, w * front + (1 - w) * back, DRESS.top - y);
}

/** Splits triangles along f = 0 and keeps the parts where f ≥ 0 (new vertices shared by edge). */
function clip(position, index, f) {
  const pos = [...position], val = [...f], out = [], cut = new Map();
  const mid = (a, b) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (!cut.has(key)) {
      const s = val[a] / (val[a] - val[b]), i = pos.length / 3;
      for (let k = 0; k < 3; k++) pos.push(pos[3 * a + k] + (pos[3 * b + k] - pos[3 * a + k]) * s);
      val.push(0); cut.set(key, i);
    }
    return cut.get(key);
  };
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], inside = v.map(i => val[i] >= 0), n = inside.filter(Boolean).length;
    if (n === 3) { out.push(...v); continue; }
    if (n === 0) continue;
    // Rotate so that the odd corner comes first.
    const odd = n === 1 ? inside.indexOf(true) : inside.indexOf(false), [a, b, c] = [v[odd], v[(odd + 1) % 3], v[(odd + 2) % 3]];
    const ab = mid(a, b), ac = mid(a, c);
    if (n === 1) out.push(a, ab, ac);
    else out.push(ab, b, c, ab, c, ac);
  }
  // Drop vertices no triangle uses.
  const used = new Int32Array(pos.length / 3).fill(-1), position2 = [], index2 = [];
  for (const i of out) { if (used[i] < 0) { used[i] = position2.length / 3; position2.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); } index2.push(used[i]); }
  return { position: position2, index: index2 };
}

/**
 * The dress surface: loft rows every `step` metres, `cols` around, clipped by the mask; plus a
 * narrow band turned in along every cut edge (the fabric's thickness).
 */
export function dressMesh(body, { step = .015, cols = 56 } = {}) {
  const rows = [], from = DRESS.hem - .012;
  for (let h = from; h <= DRESS.top + step; h += step) {
    const keep = (x, z) => !(h > 1.27 && Math.abs(x) > DRESS.armX);
    const points = [-.004, 0, .004].flatMap(dh => sliceAt(body.position, body.index, h + dh, keep));
    rows.push({ h, ...outline(points, cols, h < DRESS.convexBelow) });
  }
  // Smooth the radii and centres along the height (the slices are a little uneven).
  const sm = (get, i) => { let s = 0, w = 0; for (let j = -2; j <= 2; j++) { const r = rows[clamp(i + j, 0, rows.length - 1)], k = [1, 4, 6, 4, 1][j + 2]; s += get(r) * k; w += k; } return s / w; };
  const radii = rows.map((_, i) => Float64Array.from({ length: cols }, (_, k) => sm(r => r.radii[k], i)));
  const cx = rows.map((_, i) => sm(r => r.c[0], i)), cz = rows.map((_, i) => sm(r => r.c[1], i));
  centres = { from, step, z: cz };
  const position = [], index = [];
  rows.forEach((r, i) => {
    const gap = r.h < DRESS.convexBelow ? DRESS.skirtGap : DRESS.gap;
    for (let k = 0; k < cols; k++) { const a = k / cols * TAU; position.push(cx[i] + Math.sin(a) * (radii[i][k] + gap), r.h, cz[i] + Math.cos(a) * (radii[i][k] + gap)); }
  });
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < cols; k++) {
    const a = i * cols + k, b = i * cols + (k + 1) % cols, c = a + cols, d = b + cols;
    index.push(a, b, c, b, d, c);
  }
  const f = [];
  for (let i = 0; i < position.length / 3; i++) { const v = dressMask([position[3 * i], position[3 * i + 1], position[3 * i + 2]]); f.push(Math.abs(v) < 1e-4 ? 0 : v); }
  return clip(position, index, f);
}

/** Edges used by one triangle only, in triangle order (outer boundary of the cloth). */
export function boundaryEdges(index) {
  const count = new Map();
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = index[t + k], b = index[t + (k + 1) % 3], key = a < b ? `${a}:${b}` : `${b}:${a}`;
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  const out = [];
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = index[t + k], b = index[t + (k + 1) % 3], key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (count.get(key) === 1) out.push([a, b]);
  }
  return out;
}

/** The skirt's weights below the hips: from the hips over to the thighs, the two legs blended in the middle. */
export function skirtWeights([x, y]) {
  // Between the legs the skirt bridges both: an even blend across the centre (DRESS.seam), no hard split.
  const leg = smoothstep(.96, .84, y), side = smoothstep(-DRESS.seam, DRESS.seam, x);
  const w = new Map([["Hips", 1 - leg]]);
  if (leg > 0) { w.set("UpperLegL", leg * side); w.set("UpperLegR", leg * (1 - side)); }
  return w;
}

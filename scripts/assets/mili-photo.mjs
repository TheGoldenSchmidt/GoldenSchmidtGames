/**
 * Mili's face after a photo of her, for build-mili.mjs (the photo is not in the repository and
 * nothing of it is copied: proportions were measured, shape and colours are made here).
 *
 * Shape: the neutral v4 head made symmetric, then warped through pairs of points. Lengths in mm in the bind pose,
 * x to her left, y up from 1.60 m, z forward.
 */
import * as T from "three";

const { abs, exp, hypot, max, min, PI, sin, sqrt } = Math;
export const ease = (lo, hi, t) => T.MathUtils.smoothstep(t, lo, hi);
export const bell = d => exp(-d * d);
const lerp = T.MathUtils.lerp;
export const toMm = (position, i) => [1000 * position[3 * i], 1000 * position[3 * i + 1] - 1600, 1000 * position[3 * i + 2]];
export const toM = ([x, y, z]) => [x / 1000, 1.6 + y / 1000, z / 1000];
/** Smooth curve through points of rising x (monotone between them); mirrored for negative x with `even`. */
export function curve(points, even = false) {
  const n = points.length, slope = points.map((p, i) => {
    if (!i || i === n - 1) return even && !i ? 0 : i ? (p[1] - points[i - 1][1]) / (p[0] - points[i - 1][0]) : (points[1][1] - p[1]) / (points[1][0] - p[0]);
    return (points[i + 1][1] - points[i - 1][1]) / (points[i + 1][0] - points[i - 1][0]);
  });
  return x0 => {
    const x = even ? abs(x0) : x0, k = min(n - 2, max(0, points.findIndex((p, i) => i === n - 1 || x < points[i + 1][0])));
    const [a, b] = [points[k], points[k + 1]], h = b[0] - a[0], t = min(1, max(0, (x - a[0]) / h)), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * slope[k] + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * h * slope[k + 1];
  };
}

// ---------- measured features (her left half; mirrored) ----------
/**
 * Eye opening: inner and outer corner, how far the lids rise above and fall below the line between them. The eyeball
 * is a flat dome behind it (`at` its middle, `size` its half axes, turned outwards by `turn`).
 */
export const EYE = { inner: [17.6, 48.4], outer: [49.2, 49.7], up: 6.1, down: 2.8, iris: [34, 51.2], at: [34, 50, 73.4], size: [22.5, 16, 13.5], turn: .14 };
/** Front of her left eyeball at x, y (mirrored for the right one). */
export const eyeZ = (x, y) => {
  const dx = x - EYE.at[0], dy = y - EYE.at[1];
  return EYE.at[2] + EYE.size[2] * sqrt(max(0, 1 - (dx / EYE.size[0]) ** 2 - (dy / EYE.size[1]) ** 2)) - EYE.turn * dx;
};
const upperLid = curve([[0, 0], [.1, .42], [.24, .82], [.43, 1], [.64, .86], [.83, .47], [1, 0]]);
const lowerLid = curve([[0, 0], [.12, .3], [.32, .78], [.58, 1], [.8, .72], [1, 0]]);
/** Height of the lid's edge over x (her left eye), `upper` or lower. */
export const lidLine = (x, upper) => {
  const s = min(1, max(0, (x - EYE.inner[0]) / (EYE.outer[0] - EYE.inner[0])));
  return lerp(EYE.inner[1], EYE.outer[1], s) + (upper ? EYE.up * upperLid(s) : -EYE.down * lowerLid(s));
};
/** Lips over |x|: their outer borders and the edges where they part. */
export const MOUTH = { corner: 28,
  top: curve([[0, -3.9], [3.2, -2.9], [6.6, -2.1], [13, -4.7], [20, -9.4], [25, -14.6], [28, -18.6]], true),
  bottom: curve([[0, -37.2], [8, -36.6], [14, -34.2], [20, -29.4], [24.6, -23.6], [28, -18.6]], true),
  line: curve([[0, -18.4], [7, -18.7], [14, -19.7], [22, -19.6], [28, -18.6]], true),
  /** How far the upper lip lifts off the lower one, and the edges they show then. */
  part: curve([[0, 3.3], [5, 2.9], [10, 1.9], [15, .7], [20, 0]], true),
  above: curve([[0, -16.7], [6, -16.6], [11, -17.6], [16, -19.2], [22, -19.7], [28, -18.6]], true),
  below: curve([[0, -19.6], [7, -19.5], [14, -20], [20, -20.2], [28, -18.6]], true),
  /** The lower lip from its border (z) to its upper edge (z), and how full it is between them. */
  border: curve([[0, 99.6], [9, 98.9], [18, 94.6], [24, 91.2], [28, 89]], true), rim: curve([[0, 101.6], [9, 101], [18, 97], [24, 92.6], [28, 89.2]], true),
  full: curve([[0, 6.8], [9, 6.9], [16, 5.9], [22, 3.3], [28, 0]], true) };

// ---------- warp ----------
/** Solves the linear system with several right-hand sides in place (rows: coefficients, then the sides). */
function solve(rows, n) {
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (abs(rows[j][i]) > abs(rows[p][i])) p = j;
    [rows[i], rows[p]] = [rows[p], rows[i]];
    for (let j = i + 1; j < n; j++) {
      const f = rows[j][i] / rows[i][i];
      if (f) for (let k = i; k < rows[i].length; k++) rows[j][k] -= f * rows[i][k];
    }
  }
  for (let i = n - 1; i >= 0; i--) for (let k = n; k < rows[i].length; k++) {
    for (let j = i + 1; j < n; j++) rows[i][k] -= rows[i][j] * rows[j][k];
    rows[i][k] /= rows[i][i];
  }
  return rows;
}
/** The smoothest move of space that carries every point of `pairs` ([from, to]) to its place (biharmonic spline). */
function warp(pairs) {
  const n = pairs.length, size = n + 4;
  const rows = Array.from({ length: size }, (_, i) => {
    const row = new Float64Array(size + 3);
    if (i < n) {
      const [p, q] = pairs[i];
      pairs.forEach(([r], j) => { row[j] = hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]); });
      row[i] -= .4; // a little give: neighbouring points never fight each other
      row[n] = 1; row[n + 1] = p[0]; row[n + 2] = p[1]; row[n + 3] = p[2];
      for (let k = 0; k < 3; k++) row[size + k] = q[k] - p[k];
    } else pairs.forEach(([r], j) => { row[j] = i === n ? 1 : r[i - n - 1]; });
    return row;
  });
  const w = solve(rows, size);
  return p => {
    const out = p.slice();
    for (let j = 0; j < n; j++) { const r = pairs[j][0], d = hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]); for (let k = 0; k < 3; k++) out[k] += d * w[j][size + k]; }
    for (let k = 0; k < 3; k++) out[k] += w[n][size + k] + p[0] * w[n + 1][size + k] + p[1] * w[n + 2][size + k] + p[2] * w[n + 3][size + k];
    return out;
  };
}
/** Front of a mesh (points in mm) at x, y; undefined beside it. */
export function frontOf(points, index) {
  return (x, y) => {
    let best;
    for (let t = 0; t < index.length; t += 3) {
      const a = points[index[t]], b = points[index[t + 1]], c = points[index[t + 2]];
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (abs(d) < 1e-9) continue;
      const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
      if (best === undefined || z > best) best = z;
    }
    return best;
  };
}

// ---------- the v4 head: its texture islands ----------
/** Codex' face map mirrors at u .50095; below v .84 lies the skin, then the islands of mouth, neck and eye sockets. */
const MIRROR = 1.0019, isle = (u, v) => v < .84 ? "skin" : u < .29 ? "mouth" : u > .82 ? "lidL" : u > .64 ? "lidR" : "neck";
/** The mouth's slit in the face map: above it the upper lip, below it the lower one. */
const SLIT = .641;

/**
 * The sculpted head. `head`: the neutral v4 head (position, uv, index); its positions are replaced, its points keep
 * their order, so weights and neck stay valid.
 */
export function sculptPhoto(head) {
  const n = head.position.length / 3, uv = i => [head.uv[2 * i], head.uv[2 * i + 1]], kind = Array.from({ length: n }, (_, i) => isle(...uv(i)));
  let p = Array.from({ length: n }, (_, i) => toMm(head.position, i));
  const all = p.map((_, i) => i), skin = all.filter(i => kind[i] === "skin");

  // Symmetric: each skin point halfway to its mirrored partner (by the face map); the other islands go with the skin next to them.
  const partner = new Map(skin.map(i => {
    const [u, v] = uv(i);
    let best = -1, gap = .003;
    for (const j of skin) { const d = hypot(uv(j)[0] - (MIRROR - u), uv(j)[1] - v); if (d < gap) { gap = d; best = j; } }
    return [i, best];
  }));
  const evened = new Map(skin.filter(i => partner.get(i) >= 0).map(i => { const a = p[i], b = p[partner.get(i)]; return [i, [(a[0] - b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]]; }));
  p = p.map((q, i) => {
    if (evened.has(i)) return evened.get(i);
    const near = [...evened].map(([j, e]) => [hypot(q[0] - p[j][0], q[1] - p[j][1], q[2] - p[j][2]), j, e]).sort((a, b) => a[0] - b[0]).slice(0, 4);
    const total = near.reduce((s, [d]) => s + 1 / (d + .01), 0);
    return q.map((v, k) => v + near.reduce((s, [d, j, e]) => s + (e[k] - p[j][k]) / (d + .01), 0) / total);
  });

  // Pairs of points: the eyelids' edges onto the eyeballs …
  const keyOf = q => q.map(v => Math.round(v * 50)).join(), islands = new Map();
  for (const i of all) { const k = keyOf(p[i]); islands.set(k, (islands.get(k) ?? new Set()).add(kind[i])); }
  const between = (i, name) => kind[i] === "skin" && islands.get(keyOf(p[i])).has(name), pairs = [];
  for (const [side, name] of [[1, "lidL"], [-1, "lidR"]]) {
    const ring = all.filter(i => between(i, name)), xs = ring.map(i => side * p[i][0]), x0 = min(...xs), x1 = max(...xs);
    const corner = x => ring.find(i => side * p[i][0] === x), y0 = p[corner(x0)][1], y1 = p[corner(x1)][1];
    for (const i of ring) {
      const s = (side * p[i][0] - x0) / (x1 - x0), upper = p[i][1] > lerp(y0, y1, s);
      const x = lerp(EYE.inner[0], EYE.outer[0], s), y = lidLine(x, upper);
      pairs.push([p[i], [side * x, y, eyeZ(x, y) + .5]]);
    }
  }
  // … the edge of the lips (the mouth still closed) …
  const mouthEdge = all.filter(i => between(i, "mouth")), wide = max(...mouthEdge.map(i => abs(p[i][0])));
  for (const i of mouthEdge) { const x = p[i][0] * MOUTH.corner / wide; pairs.push([p[i], [x, MOUTH.line(x) + .25 * (p[i][1] + 22.6), lerp(p[i][2], 96.2 - .0165 * x * x, .7)]]); }
  // … and single features, as [x, y] on the neutral face → [x, y] here and how far forward.
  const surface = frontOf(p, head.index), anchor = (x, y, tx = x, ty = y, dz = 0) => {
    for (const side of x ? [1, -1] : [1]) { const z = surface(side * x, y); pairs.push([[side * x, y, z], [side * tx, ty, z + dz]]); }
  };
  // Forehead and brows stay (every hairstyle meets them), the hollow above the eyes fills up a little.
  for (const [x, y] of [[0, 150], [35, 145], [0, 115], [30, 112], [55, 105], [0, 85], [64, 78], [72, 60]]) anchor(x, y);
  anchor(22, 75, 22, 76, -1); anchor(36, 75, 36, 76, -1.6); anchor(50, 73, 50, 74, -1.4);
  anchor(22, 60, 21.5, 62, 3); anchor(36, 60, 36, 62.5, 3.4); anchor(50, 59, 51, 61.5, 3.2); anchor(22, 67, 22, 68, .6); anchor(37, 68, 37, 69, .6); anchor(52, 66, 53, 67, .4);
  // Nose: a little shorter and finer, its tip rounder and lifted.
  anchor(0, 58, 0, 57, -.8); anchor(0, 46, 0, 46, -.6); anchor(9, 44, 8, 44, 0); anchor(0, 32, 0, 32.5, -1); anchor(10, 30, 8.8, 30.5, 0);
  anchor(0, 17.1, 0, 18.4, -1.4); anchor(8, 17, 7.2, 18.2, -.6); anchor(18.2, 10.7, 16.6, 12.2, .4); anchor(17, 18, 15.4, 19, .2); anchor(0, 4.2, 0, 6.8, -.8); anchor(0, -1.6, 0, 1.8, -.2);
  // Lips: full, the upper one nearly like the lower, the bow's peaks wide.
  anchor(0, -10, 0, MOUTH.top(0), .6); anchor(6, -8.6, 6.8, MOUTH.top(6.8), .7); anchor(13, -9.8, 13, MOUTH.top(13), .8); anchor(20, -12.6, 20, MOUTH.top(20), .8); anchor(25, -17, 25.5, MOUTH.top(25.5), .6);
  anchor(0, -15, 0, -11.4, -.4); anchor(9, -15, 9.4, -11.6, .6);
  anchor(0, -30, 0, -26.6, 2.6); anchor(11, -30, 11, -26.4, 2.6);
  anchor(0, -41, 0, MOUTH.bottom(0), 0); anchor(9, -41, 8.6, MOUTH.bottom(8.6), 0); anchor(17.6, -38, 16.6, MOUTH.bottom(16.6), 0); anchor(24, -32, 23, MOUTH.bottom(23), .4);
  // Chin short and softly round, a smooth jaw, full cheeks.
  anchor(0, -45, 0, -39.6, .4); anchor(0, -54, 0, -46, 1.8); anchor(0, -65, 0, -53.5, .6); anchor(14, -54, 12.6, -46, 1.2); anchor(26, -56, 22.5, -47, -.2);
  anchor(50, 22, 50.5, 22, 2.8); anchor(38, 8, 38.5, 9, 1.8); anchor(58, 0, 57.5, 2, .8); anchor(46, -22, 45, -17.5, .4); anchor(44, -44, 39.5, -36.5, -1);
  for (const [x, y, z, dy] of [[0, -68, 76, 7], [22, -65, 58, 5.5], [42, -54, 38, 3], [0, -70, 50, 3.5]]) for (const side of x ? [1, -1] : [1]) {
    const at = [side * x, y, z], i = skin.reduce((b, j) => hypot(...p[j].map((v, k) => v - at[k])) < hypot(...p[b].map((v, k) => v - at[k])) ? j : b);
    pairs.push([p[i], [p[i][0], p[i][1] + dy, p[i][2]]]);
  }
  // Held: skull, ears and neck (the neck fits the body, the skull every hairstyle), the jaw's underside on the way there.
  for (const i of skin) if (i % 9 === 0 && (p[i][1] > 108 || p[i][2] < 18) && p[i][1] > -60) pairs.push([p[i], p[i]]);
  for (const i of all) if (i % 4 === 0 && p[i][1] < -84) pairs.push([p[i], p[i]]);
  const field = warp(pairs);
  let moved = p.map(field);

  // Where the lips meet and below the lower one the points smooth out (they were folded tightly there).
  const root = new Map(), rootOf = all.map(i => { const k = keyOf(p[i]); if (!root.has(k)) root.set(k, i); return root.get(k); }), next = all.map(() => new Set());
  for (let t = 0; t < head.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = rootOf[head.index[t + k]], b = rootOf[head.index[t + (k + 1) % 3]]; next[a].add(b); next[b].add(a); }
  const isUpper = i => uv(i)[1] < SLIT, front = frontOf(moved, head.index);
  const loose = all.map(i => {
    const [x, y, z] = moved[i];
    if (rootOf[i] !== i || abs(x) > 27 || y > -9 || y < -46 || z < 84 || kind[i] !== "skin") return 0;
    const folded = ease(.4, 2.5, (front(x, y) ?? z) - z) + (abs(y - MOUTH.line(x)) < 3 ? .7 : 0), under = bell((y - MOUTH.bottom(x) + 1.5) / 4);
    return min(.8, max(folded, .75 * under)) * (1 - ease(22, 27, abs(x)));
  });
  for (let round = 0; round < 6; round++) {
    const to = moved.map((q, i) => loose[i] ? q.map((v, k) => lerp(v, [...next[i]].reduce((s, j) => s + moved[j][k], 0) / next[i].size, loose[i] * .6)) : q);
    moved = moved.map((_, i) => to[rootOf[i]]);
  }

  // The lips part in the middle, the upper one lifts: upper and lower lip by the face map, the mouth's lining by the lip it hangs on.
  const edge = mouthEdge.map(i => [p[i], isUpper(i)]);
  const upperOf = i => kind[i] === "skin" ? isUpper(i) : edge.reduce((best, [q, up]) => { const d = hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]); return d < best[0] ? [d, up] : best; }, [Infinity, true])[1];
  moved = moved.map((q, i) => {
    if (kind[i] !== "skin" && kind[i] !== "mouth" || q[2] < 60 || abs(q[0]) > 34 || q[1] > 4 || q[1] < -40) return q;
    const near = 1 - ease(3, 13, abs(q[1] - MOUTH.line(q[0]))), inside = kind[i] === "mouth" ? ease(70, 92, q[2]) : 1;
    return [q[0], q[1] + MOUTH.part(q[0]) * (upperOf(i) ? .9 : -.1) * near * inside, q[2]];
  });
  moved.forEach((q, i) => head.position.set(toM(q), 3 * i));
}

/** The points and triangles of a piece under `keep` (its triangles), renumbered; every per-point list goes along. */
function pick(piece, keep) {
  const old = [...new Set(keep)].sort((a, b) => a - b), at = new Map(old.map((i, k) => [i, k]));
  const part = (arr, size) => arr.constructor.from(old.flatMap(i => Array.from(arr.subarray(size * i, size * (i + 1)))));
  return { ...piece, position: part(piece.position, 3), normal: part(piece.normal, 3), uv: part(piece.uv, 2), index: keep.map(i => at.get(i)), weights: old.map(i => new Map(piece.weights[i])) };
}
/** Halves every edge that `wanted` names (by its two places, so seams split alike); new points curve with the normals. */
function refine(piece, wanted) {
  const position = Array.from(piece.position), normal = Array.from(piece.normal), uv = Array.from(piece.uv), weights = piece.weights.slice(), index = [], middle = new Map();
  const at = (arr, i, size = 3) => arr.slice(size * i, size * (i + 1));
  const split = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (middle.has(key)) return middle.get(key);
    const pa = at(position, a), pb = at(position, b);
    let id = -1;
    if (wanted(toMm(pa, 0), toMm(pb, 0))) {
      const na = at(normal, a), nb = at(normal, b), m = pa.map((v, k) => (v + pb[k]) / 2), off = (q, n) => m.reduce((s, v, k) => s + (v - q[k]) * n[k], 0), da = off(pa, na), db = off(pb, nb);
      id = position.length / 3;
      position.push(...m.map((v, k) => v - .3 * (da * na[k] + db * nb[k])));
      const n = na.map((v, k) => v + nb[k]), l = hypot(...n) || 1;
      normal.push(...n.map(v => v / l)); uv.push(...at(uv, a, 2).map((v, k) => (v + uv[2 * b + k]) / 2));
      const w = new Map(); for (const i of [a, b]) for (const [bone, v] of weights[i]) w.set(bone, (w.get(bone) ?? 0) + v / 2);
      weights.push(w);
    }
    middle.set(key, id); return id;
  };
  for (let t = 0; t < piece.index.length; t += 3) {
    const v = piece.index.slice(t, t + 3), m = v.map((a, k) => split(a, v[(k + 1) % 3])), cut = m.filter(i => i >= 0).length;
    if (cut === 3) index.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
    else if (cut === 2) { const k = (m.indexOf(-1) + 1) % 3, [a, b, c] = [0, 1, 2].map(j => v[(k + j) % 3]), [ab, bc] = [m[k], m[(k + 1) % 3]]; index.push(ab, b, bc, a, ab, bc, a, bc, c); }
    else if (cut === 1) { const k = m.findIndex(i => i >= 0), [a, b, c] = [0, 1, 2].map(j => v[(k + j) % 3]); index.push(a, m[k], c, m[k], b, c); }
    else index.push(...v);
  }
  return { ...piece, position: Float64Array.from(position), normal: Float64Array.from(normal), uv: Float32Array.from(uv), index, weights };
}

/**
 * The head's last shape, once its neck fits the body (its points change their number and order): without the eye sockets
 * and the mouth's depth, finer round lips and lids, the lids' edges on the eyeballs, the lower lip full and round.
 * `weldedNormals`: normals across texture seams; the neck (below `neckTop`, m) keeps its own.
 */
export function finishPhoto(piece, { weldedNormals, neckTop }) {
  const isleOf = (p, i) => isle(p.uv[2 * i], p.uv[2 * i + 1]), keep = [];
  for (let t = 0; t < piece.index.length; t += 3) {
    const tri = piece.index.slice(t, t + 3), kinds = tri.map(i => isleOf(piece, i));
    if (kinds.every(k => k.startsWith("lid")) || kinds.every(k => k === "mouth") && tri.every(i => piece.position[3 * i + 2] < .074)) continue;
    keep.push(...tri);
  }
  let head = pick(piece, keep);
  const mouth = ([x, y, z]) => abs(x) < 29.5 && y > MOUTH.bottom(x) - 4 && y < MOUTH.top(x) + 2.5 && z > 97 - .011 * x * x, lids = ([x, y, z]) => { const a = abs(x); return a > 19.5 && a < 52 && z > 66 && y < lidLine(a, true) + 2.6 && y > lidLine(a, false) - 1.2; };
  const neck = ([, y, z]) => y < -52 && z < 46;
  head = refine(head, (a, b) => mouth(a) && mouth(b) || lids(a) && lids(b) || neck(a) && neck(b) && hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 7);
  const n = head.position.length / 3, kind = Array.from({ length: n }, (_, i) => isleOf(head, i));
  let p = Array.from({ length: n }, (_, i) => toMm(head.position, i));
  const keyOf = q => q.map(v => Math.round(v * 50)).join(), first = new Map(), root = p.map((q, i) => { const k = keyOf(q); if (!first.has(k)) first.set(k, i); return first.get(k); });
  const next = p.map(() => new Set()), open = new Map();
  for (let t = 0; t < head.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = root[head.index[t + k]], b = root[head.index[t + (k + 1) % 3]], key = a < b ? `${a},${b}` : `${b},${a}`;
    next[a].add(b); next[b].add(a); open.set(key, (open.get(key) ?? 0) + 1);
  }
  // The lids' edges (open now) follow their line on the eyeball.
  const rim = new Set([...open].filter(([, c]) => c === 1).flatMap(([k]) => k.split(",").map(Number)).filter(i => abs(p[i][0]) > 15 && abs(p[i][0]) < 56 && p[i][1] > 40 && p[i][1] < 62 && p[i][2] > 60));
  for (const i of rim) {
    const side = Math.sign(p[i][0]), x = min(EYE.outer[0], max(EYE.inner[0], abs(p[i][0]))), s = (x - EYE.inner[0]) / (EYE.outer[0] - EYE.inner[0]);
    const y = lidLine(x, p[i][1] > lerp(EYE.inner[1], EYE.outer[1], s)); p[i] = [side * x, y, eyeZ(x, y) + .35];
  }
  // The lower lip: full between its border and its edge; the skin below follows and runs out.
  const isLower = i => kind[i] === "skin" && head.uv[2 * i + 1] > SLIT, front = frontOf(p, head.index), held = new Set(rim);
  const lipZ = (x, y) => { const t = min(1, max(0, (y - MOUTH.bottom(x)) / (MOUTH.below(x) - MOUTH.bottom(x)))); return lerp(MOUTH.border(x), MOUTH.rim(x), t) + MOUTH.full(x) * (4 * t * (1 - t)) ** .75; };
  const was = p.map(q => q.slice());
  for (let i = 0; i < n; i++) {
    const [x, y, z] = was[i];
    if (root[i] !== i || !isLower(i) || abs(x) > 28 || y > MOUTH.below(x) + .2 || y < MOUTH.bottom(x) - 7 || z < (front(x, y) ?? z) - 1.5) continue;
    const below = MOUTH.bottom(x) - y, side = 1 - ease(25, 28, abs(x));
    if (below <= 0) { p[i][2] = lerp(z, lipZ(x, y), side); held.add(i); }
    else p[i][2] = z + (lipZ(x, MOUTH.bottom(x)) - (front(x, MOUTH.bottom(x)) ?? z)) * (1 - ease(0, 7, below)) * side;
  }
  // Folded parts between the lips and the skin round the borders settle.
  const loose = p.map(([x, y, z], i) => {
    if (root[i] !== i || held.has(i) || abs(x) > 29 || y > 2 || y < -48 || z < 80) return 0;
    const inner = (front(x, y) ?? z) - z > .6 ? .9 : 0, skin = kind[i] === "skin" ? .6 * bell((y - MOUTH.bottom(x) + 2.5) / 3.5) : 0;
    return max(inner, skin);
  });
  for (let round = 0; round < 8; round++) {
    const to = p.map((q, i) => loose[i] ? q.map((v, k) => lerp(v, [...next[i]].reduce((s, j) => s + p[j][k], 0) / next[i].size, loose[i] * .6)) : q);
    p = p.map((_, i) => to[root[i]]);
  }
  p = p.map((_, i) => p[root[i]]);
  p.forEach((q, i) => head.position.set(toM(q), 3 * i));
  const normals = weldedNormals(head.position, head.index);
  for (let i = 0; i < n; i++) {
    const t = ease(neckTop - .015, neckTop, head.position[3 * i + 1]), v = [0, 1, 2].map(k => lerp(head.normal[3 * i + k], normals[3 * i + k], t)), l = hypot(...v) || 1;
    head.normal.set(v.map(c => c / l), 3 * i);
  }
  return head;
}

/**
 * Her lips a little smaller than sculpted: once painted (the colours stay on their points), the mouth draws together by
 * `size` round its middle, evenly up to the lips' borders and running out in the skin round them.
 */
export function smallerLips(head, weldedNormals, size = .88) {
  const n = head.position.length / 3, before = weldedNormals(head.position, head.index), middle = [0, MOUTH.line(0), 97];
  for (let i = 0; i < n; i++) {
    const q = toMm(head.position, i), [x, y, z] = q, a = min(abs(x), MOUTH.corner), up = y > MOUTH.line(x);
    if (z < 70 || abs(x) > 50 || y > 8 || y < -62) continue;
    const beyond = hypot(max(0, abs(x) - MOUTH.corner) / 20, up ? max(0, y - MOUTH.top(a)) / 7 : max(0, MOUTH.bottom(a) - y) / 16);
    const share = (1 - ease(0, 1, beyond)) * ease(70, 84, z);
    head.position.set(toM(q.map((v, k) => v + (middle[k] - v) * (1 - size) * share)), 3 * i);
  }
  const after = weldedNormals(head.position, head.index), turn = new T.Quaternion(), v = new T.Vector3(), w = new T.Vector3();
  for (let i = 0; i < n; i++) {
    turn.setFromUnitVectors(v.fromArray(before, 3 * i), w.fromArray(after, 3 * i));
    v.fromArray(head.normal, 3 * i).applyQuaternion(turn).normalize().toArray(head.normal, 3 * i);
  }
}

/** Her eyeballs: one dome each in rings round the iris, textured flat from the front (the same picture for both). */
export function photoEyes({ rings = 7, around = 22 } = {}) {
  const position = [], normal = [], uv = [], index = [], [rx, ry, rz] = EYE.size;
  for (const side of [1, -1]) {
    const base = position.length / 3, put = (dx, dy) => {
      const x = EYE.iris[0] + dx, y = EYE.iris[1] + dy, g = new T.Vector3(side * ((x - EYE.at[0]) / rx ** 2 + EYE.turn / rz * .5), (y - EYE.at[1]) / ry ** 2, (eyeZ(x, y) + EYE.turn * (x - EYE.at[0]) - EYE.at[2]) / rz ** 2).normalize();
      position.push(...toM([side * x, y, eyeZ(x, y)])); normal.push(g.x, g.y, g.z); uv.push(.5 + side * dx / EYE_MAP.wide, .5 - dy / EYE_MAP.high);
    };
    put(0, 0);
    for (let r = 1; r <= rings; r++) for (let a = 0; a < around; a++) { const t = 2 * PI * a / around, f = r / rings; put(19 * f * Math.cos(t), 10.5 * f * sin(t)); }
    const at = (r, a) => base + (r ? 1 + (r - 1) * around + (a % around) : 0);
    for (let r = 0; r < rings; r++) for (let a = 0; a < around; a++) {
      const quad = r ? [[at(r, a), at(r + 1, a), at(r + 1, a + 1)], [at(r, a), at(r + 1, a + 1), at(r, a + 1)]] : [[at(0, 0), at(1, a), at(1, a + 1)]];
      for (const [i, j, k] of quad) index.push(...(side > 0 ? [i, j, k] : [i, k, j]));
    }
  }
  return { position: Float64Array.from(position), normal: Float64Array.from(normal), uv: Float32Array.from(uv), index };
}
/** What the eyes' picture covers (mm). */
export const EYE_MAP = { wide: 40, high: 22 };

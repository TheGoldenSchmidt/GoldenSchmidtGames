/**
 * Body, hands, dress and necklace of The Hot Mili, remade as smooth surfaces for build-mili.mjs. The measures come
 * from Codex' body and dress (shaped there before): each becomes a signed distance field, rounded so that no facet or
 * crumple is left, gets its details (collarbones, knees, folds …) and is meshed anew. Hands, nails, necklace and
 * tattoos are modelled here. Metres in the bind pose, x to her left, y up, z forward.
 */
import { clamp, ellipsoid, gradient, mix, project, roundCone, simplify, smax, smin, smoothstep, spline, surfaceNets, union } from "./sdf-model.mjs";
import { feet, shinShare } from "./mili-feet.mjs";

const { abs, cos, exp, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, f = 1) => [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const vec = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];

// ---------- surfaces: nearest place, distance field ----------
/** Nearest place on a triangle: its three shares. */
function onTriangle(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w]; }
  const s = 1 / (va + vb + vc); return [1 - (vb + vc) * s, vb * s, vc * s];
}
/** Joins pieces to one surface: `{ position, normal, index, weights }`. */
function joined(parts) {
  const out = { position: [], normal: [], index: [], weights: [] };
  for (const p of parts) { const base = out.position.length / 3; for (const v of p.position) out.position.push(v); for (const v of p.normal) out.normal.push(v); for (const i of p.index) out.index.push(base + i); if (p.weights) out.weights.push(...p.weights); }
  return out;
}
/** The connected parts of a piece (points merged by place), as lists of triangles, biggest first. */
function partsOf({ position, index }) {
  const ids = new Map(), root = [], find = a => { while (root[a] !== a) a = root[a] = root[root[a]]; return a; };
  const id = Array.from({ length: position.length / 3 }, (_, i) => { const k = vec(position, i).map(v => round(v * 5e3)).join(); if (!ids.has(k)) { ids.set(k, root.length); root.push(root.length); } return ids.get(k); });
  for (let t = 0; t < index.length; t += 3) { root[find(id[index[t]])] = find(id[index[t + 1]]); root[find(id[index[t + 1]])] = find(id[index[t + 2]]); }
  const parts = new Map();
  for (let t = 0; t < index.length; t += 3) { const r = find(id[index[t]]); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(index[t], index[t + 1], index[t + 2]); }
  return [...parts.values()].sort((a, b) => b.length - a.length);
}
/** Nearest place on a surface within `reach`: triangles in cells. */
function nearestOn({ position, index }, reach = .03, cell = .02) {
  const cells = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const tri = [0, 1, 2].map(k => vec(position, index[t + k])), lo = [0, 1, 2].map(k => floor(min(...tri.map(q => q[k])) / cell)), hi = [0, 1, 2].map(k => floor(max(...tri.map(q => q[k])) / cell));
    for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = `${a},${b},${c}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  }
  return p => {
    const c = p.map(v => floor(v / cell));
    let best = null;
    for (let r = 0; r <= Math.ceil(reach / cell); r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) {
        if (max(abs(a), abs(b), abs(d)) !== r) continue;
        for (const t of cells.get(`${c[0] + a},${c[1] + b},${c[2] + d}`) ?? []) {
          const tri = [index[t], index[t + 1], index[t + 2]], [A, B, C] = tri.map(i => vec(position, i)), w = onTriangle(p, A, B, C);
          const q = [0, 1, 2].map(k => A[k] * w[0] + B[k] * w[1] + C[k] * w[2]), gap = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
          if (!best || gap < best.gap) best = { gap, q, tri, w, t };
        }
      }
      if (best && best.gap <= r * cell) break;
    }
    return best;
  };
}
/**
 * The signed distance to an open or closed surface on a grid of `h`, rounded with Gaussians of the widths `soft` (one
 * field each): its facets, edges and crumples go, its form stays. Beyond an open edge the surface runs on straight.
 */
function roundedField({ position, normal, index }, [lo, hi], h, soft) {
  const widest = max(...soft), n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1), size = n[0] * n[1] * n[2], id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const band = max(5 * h, 1.7 * widest), dist = new Float32Array(size).fill(1e3), value = new Float32Array(size), known = new Uint8Array(size);
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]], [a, b, c] = tri.map(i => vec(position, i)), normals = tri.map(i => vec(normal, i)), flat = unit(cross(sub(b, a), sub(c, a))), mid = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3), wide = max(len(sub(a, mid)), len(sub(b, mid)), len(sub(c, mid)));
    const from = [0, 1, 2].map(k => max(0, Math.ceil((min(a[k], b[k], c[k]) - band - lo[k]) / h))), to = [0, 1, 2].map(k => min(n[k] - 1, floor((max(a[k], b[k], c[k]) + band - lo[k]) / h)));
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const o = id(i, j, k), x = lo[0] + i * h, y = lo[1] + j * h, z = lo[2] + k * h;
      if (abs((x - a[0]) * flat[0] + (y - a[1]) * flat[1] + (z - a[2]) * flat[2]) >= min(dist[o], band) || hypot(x - mid[0], y - mid[1], z - mid[2]) - wide >= min(dist[o], band)) continue;
      const p = [x, y, z], w = onTriangle(p, a, b, c);
      const d = [0, 1, 2].map(m => p[m] - a[m] * w[0] - b[m] * w[1] - c[m] * w[2]), gap = len(d);
      if (gap >= dist[o] || gap > band) continue;
      dist[o] = gap; known[o] = 1;
      value[o] = gap * (d[0] * (normals[0][0] * w[0] + normals[1][0] * w[1] + normals[2][0] * w[2]) + d[1] * (normals[0][1] * w[0] + normals[1][1] * w[1] + normals[2][1] * w[2]) + d[2] * (normals[0][2] * w[0] + normals[1][2] * w[1] + normals[2][2] * w[2]) < 0 ? -1 : 1);
    }
  }
  // Farther places take the side of their neighbours.
  const row = n[0], layer = n[0] * n[1], queue = new Int32Array(size); let tail = 0;
  for (let o = 0; o < size; o++) if (known[o]) queue[tail++] = o;
  const reachOut = (o, to) => { if (!known[to]) { known[to] = 1; value[to] = value[o] < 0 ? -band : band; queue[tail++] = to; } };
  for (let head = 0; head < tail; head++) {
    const o = queue[head], i = o % row, j = floor(o / row) % n[1], k = floor(o / layer);
    if (i + 1 < n[0]) reachOut(o, o + 1); if (i) reachOut(o, o - 1); if (j + 1 < n[1]) reachOut(o, o + row); if (j) reachOut(o, o - row); if (k + 1 < n[2]) reachOut(o, o + layer); if (k) reachOut(o, o - layer);
  }
  const blurred = rounds => {
    const reach = Math.ceil(2.6 * rounds / h), kernel = Float64Array.from({ length: 2 * reach + 1 }, (_, i) => exp(-(((i - reach) * h) ** 2) / (2 * rounds * rounds))), total = kernel.reduce((s, v) => s + v, 0);
    let from = value, to = new Float32Array(size);
    for (const [axis, stride] of [[0, 1], [1, row], [2, layer]]) {
      const last = n[axis] - 1;
      for (let o = 0; o < size; o++) {
        const at = axis === 0 ? o % row : axis === 1 ? floor(o / row) % n[1] : floor(o / layer); let s = 0;
        if (at >= reach && at + reach <= last) for (let m = 0, q = o - reach * stride; m <= 2 * reach; m++, q += stride) s += kernel[m] * from[q];
        else for (let m = -reach; m <= reach; m++) s += kernel[m + reach] * from[o + (clamp(at + m, 0, last) - at) * stride];
        to[o] = s / total;
      }
      if (from === value) { from = to; to = new Float32Array(size); } else [from, to] = [to, from];
    }
    return sampler(from);
  };
  const sampler = out => (x, y, z) => {
    const u = clamp((x - lo[0]) / h, 0, n[0] - 1.001), v = clamp((y - lo[1]) / h, 0, n[1] - 1.001), w = clamp((z - lo[2]) / h, 0, n[2] - 1.001), i = floor(u), j = floor(v), k = floor(w), a = u - i, b = v - j, c = w - k, o = id(i, j, k), X = 1, Y = n[0], Z = n[0] * n[1];
    return mix(mix(mix(out[o], out[o + X], a), mix(out[o + Y], out[o + X + Y], a), b), mix(mix(out[o + Z], out[o + X + Z], a), mix(out[o + Y + Z], out[o + X + Y + Z], a), b), c);
  };
  return soft.map(blurred);
}
/** The same field asked less often: far from the surface one value per block of `size`. */
function sparse(f, size) {
  const blocks = new Map(), far = size * .9;
  return (x, y, z) => {
    const i = floor(x / size), j = floor(y / size), k = floor(z / size), key = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512;
    let v = blocks.get(key);
    if (v === undefined) blocks.set(key, v = clamp(f((i + .5) * size, (j + .5) * size, (k + .5) * size), -1, 1));
    return abs(v) > far * 1.35 ? v : clamp(f(x, y, z), -1, 1);
  };
}

// ---------- meshes ----------
/** Keeps the side `g ≥ 0` of a mesh; triangles on the line are cut there, points close to it are moved onto it. */
function cut(mesh, g, snap = 0) {
  const position = Array.from(mesh.position), value = [], index = [], middle = new Map();
  for (let i = 0; i < position.length / 3; i++) {
    let v = g(vec(position, i), i);
    if (snap && v !== 0 && abs(v) < snap) { const p = vec(position, i), e = 4e-4, d = [0, 1, 2].map(k => { const q = p.slice(); q[k] += e; return (g(q, i) - v) / e; }), l = dot(d, d); if (l > .2) { const q = add(p, d, -v / l); if (len(sub(q, p)) < 2 * snap) { position.splice(3 * i, 3, ...q); v = 0; } } }
    value.push(v);
  }
  const between = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!middle.has(key)) { const t = value[a] / (value[a] - value[b]); middle.set(key, position.length / 3); position.push(...lerp3(vec(position, a), vec(position, b), t)); value.push(0); }
    return middle.get(key);
  };
  for (let t = 0; t < mesh.index.length; t += 3) {
    const v = [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]], out = v.filter(i => value[i] < 0).length;
    if (!out) { index.push(...v); continue; }
    if (v.every(i => value[i] <= 0)) continue;
    const ring = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (value[a] >= 0) ring.push(a); if (value[a] * value[b] < 0) ring.push(between(a, b)); }
    for (let k = 1; k + 1 < ring.length; k++) index.push(ring[0], ring[k], ring[k + 1]);
  }
  return compact({ position, index });
}
/** Only the used points, those at one place merged; triangles without area go. */
function compact({ position, index }) {
  const at = new Map(), old = [], id = i => { const k = vec(position, i).map(v => round(v * 1e6)).join(); if (!at.has(k)) { at.set(k, old.length); old.push(i); } return at.get(k); }, tris = [];
  for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [id(index[t]), id(index[t + 1]), id(index[t + 2])]; if (a !== b && b !== c && c !== a) tris.push(a, b, c); }
  return { position: old.flatMap(i => vec(position, i)), index: tris };
}
/** The part of a mesh that hangs together with the triangle nearest to `seed`. */
function around(mesh, seed) {
  let start = 0, best = Infinity;
  for (let t = 0; t < mesh.index.length; t += 3) { const d = len(sub(vec(mesh.position, mesh.index[t]), seed)); if (d < best) { best = d; start = t; } }
  const users = Array.from({ length: mesh.position.length / 3 }, () => []), seen = new Set([start]), open = [start];
  for (let t = 0; t < mesh.index.length; t += 3) for (let k = 0; k < 3; k++) users[mesh.index[t + k]].push(t);
  while (open.length) { const t = open.pop(); for (let k = 0; k < 3; k++) for (const u of users[mesh.index[t + k]]) if (!seen.has(u)) { seen.add(u); open.push(u); } }
  return compact({ position: mesh.position, index: [...seen].sort((a, b) => a - b).flatMap(t => [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]]) });
}
/** Neighbours of each point. */
const neighbours = ({ position, index }) => { const next = Array.from({ length: position.length / 3 }, () => new Set()); for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const a = index[t + k], b = index[t + (k + 1) % 3]; next[a].add(b); next[b].add(a); } return next; };
/** The open edges as directed chains (the surface lies on their left, seen from outside). */
function edges({ position, index }) {
  const used = new Set(), next = new Map(), loops = [];
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) used.add(`${index[t + k]},${index[t + (k + 1) % 3]}`);
  for (const key of used) { const [a, b] = key.split(",").map(Number); if (!used.has(`${b},${a}`)) next.set(a, b); }
  const seen = new Set();
  for (const s of next.keys()) { const loop = []; let a = s; while (a !== undefined && !seen.has(a)) { seen.add(a); loop.push(a); a = next.get(a); } if (loop.length > 3) loops.push(loop); }
  return loops;
}
/** Shares of bones spread over the mesh: each point goes part of the way to its neighbours' mean, `rounds` times. */
function smoothWeights(mesh, weights, rounds, held = () => false) {
  const next = neighbours(mesh);
  let now = weights;
  for (let r = 0; r < rounds; r++) now = now.map((w, i) => {
    if (held(i) || !next[i].size) return w;
    const out = new Map(); for (const [b, v] of w) out.set(b, .5 * v);
    for (const j of next[i]) for (const [b, v] of now[j]) out.set(b, (out.get(b) ?? 0) + .5 * v / next[i].size);
    return out;
  });
  return now;
}
/** Bone shares at a place of a surface. */
function weightsAt(surface, hit) {
  const out = new Map(); let sum = 0;
  hit.tri.forEach((i, k) => { for (const [b, v] of surface.weights[i]) { out.set(b, (out.get(b) ?? 0) + v * hit.w[k]); sum += v * hit.w[k]; } });
  for (const [b, v] of out) out.set(b, v / (sum || 1));
  return out;
}
/** Normals from the field `f`. */
const normalsOf = (mesh, f, e = .003) => { const n = []; for (let i = 0; i < mesh.position.length / 3; i++) n.push(...gradient(f, ...vec(mesh.position, i), e)); return n; };

// ---------- details on a surface ----------
/** A soft ridge (or groove, `rise` < 0) of radius `r` along places near the surface of `f`. */
function ridge(f, points, r, rise, k) {
  const path = spline(points, 4).map((p, i, all) => { const q = project(f, p), n = gradient(f, ...q, .004), t = i / (all.length - 1), high = rise * min(1, 4 * t + .25, 4 * (1 - t) + .25); return rise > 0 ? add(q, n, high - r) : add(q, n, r + high); });
  const parts = path.slice(1).flatMap((q, i) => len(sub(q, path[i])) > 1e-5 ? [roundCone(path[i], q, r, r)] : []);
  const lo = [0, 1, 2].map(a => min(...path.map(q => q[a])) - r - .03), hi = [0, 1, 2].map(a => max(...path.map(q => q[a])) + r + .03);
  return (x, y, z) => x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2] ? undefined : parts.reduce((d, part) => min(d, part(x, y, z)), 1);
}
/** `f` with ridges and grooves ({ path, r, rise, k }), each on both sides of the body when `both`. */
function detailed(f, list, both = false) {
  const made = list.map(({ path, r, rise, k = .008 }) => [ridge(f, path, r, rise), rise, k]);
  return (x0, y, z) => {
    const x = both ? abs(x0) : x0; let d = f(x0, y, z);
    if (abs(d) > .05) return d;
    for (const [shape, rise, k] of made) { const v = shape(x, y, z); if (v === undefined) continue; d = rise > 0 ? smin(d, v, k) : smax(d, -v, k); }
    return d;
  };
}

// ---------- hand ----------
/** Her left hand in its own frame (mm): towards the thumb, down to the fingers, out of its back. Knuckle, length, radii at the joints, spread and bend (degrees). */
const FINGERS = {
  Index: { at: [22.5, 74, 2.5], long: 71, r: [8.3, 7.5, 6.6, 4.9], spread: 4, bend: [9, 13, 8] },
  Middle: { at: [5, 77, 4], long: 79, r: [8.4, 7.6, 6.7, 5], spread: .5, bend: [12, 15, 9] },
  Ring: { at: [-11.8, 73, 2.6], long: 73, r: [8, 7.2, 6.3, 4.8], spread: -3, bend: [15, 18, 10] },
  Little: { at: [-26.6, 65.5, -.6], long: 57, r: [7.1, 6.3, 5.5, 4.2], spread: -8, bend: [17, 19, 10] }
};
const THUMB = { joints: [[17, 18, -7], [35, 45, -12.5], [43.5, 72, -15], [46.5, 95, -14.5]], r: [13, 9.8, 8.7, 6.2] };
/** Joints of a finger in the hand's frame. */
function fingerJoints({ at, long, spread, bend }) {
  const out = [at]; let turn = 0; const side = spread * PI / 180;
  [.47, .295, .235].forEach((share, k) => { turn += bend[k] * PI / 180; out.push(add(out[k], [sin(side) * cos(turn), cos(side) * cos(turn), -sin(turn)], share * long - (k === 2 ? 4 : 0))); });
  return out;
}
/** The hand's shape in mm, and its fingers' joints. */
function handShape() {
  const fingers = Object.fromEntries(Object.entries(FINGERS).map(([name, f]) => [name, { ...f, joints: fingerJoints(f) }]));
  const carpal = { Index: [11, 10, 1], Middle: [3.5, 9, 2.2], Ring: [-4.5, 9, 1.8], Little: [-11.5, 10, 0] };
  const bones = Object.entries(fingers).map(([name, { at, r }]) => roundCone(carpal[name], add(at, [0, -3, -1.6]), 12.6, r[0] + 2.1));
  const thenar = roundCone([17, 18, -7], [33, 43, -11.5], 13.5, 9.6), ball = ellipsoid([-17, 34, -7], [11.5, 28, 10.5]);
  const wrist = (x, y, z) => { const a = mix(24.6, 27, smoothstep(-22, -60, y)) - 1.5 * exp(-(((y + 3) / 14) ** 2)), b = mix(17.6, 20.5, smoothstep(-18, -60, y)), k0 = hypot(x / a, z / b), k1 = hypot(x / a / a, z / b / b); return smax(k1 < 1e-6 ? -b : k0 * (k0 - 1) / k1, y - 10, 22); };
  const hollow = ellipsoid([2, 47, -27], [17, 24, 13]);
  const palm = (x, y, z) => smax(smin(smin(union(7, ...bones)(x, y, z), smin(thenar(x, y, z), ball(x, y, z), 10), 9), wrist(x, y, z), 26), -hollow(x, y, z), 9);
  // Knuckles on the back, sinews running to them.
  const back = Object.entries(fingers).map(([name, { at, r }]) => [ellipsoid(add(at, [0, -1.5, r[0] - 3]), [5.6, 7.5, 3.3]), roundCone(add(carpal[name], [0, 22, 7.6]), add(at, [0, -8, r[0] - 2.4]), 1.6, 2)]);
  const digit = (joints, r) => {
    const parts = [0, 1, 2].map(k => roundCone(joints[k], joints[k + 1], r[k], r[k + 1]));
    const pad = ellipsoid(add(lerp3(joints[2], joints[3], .62), [0, 0, -1.6]), [r[3] + .9, 13, r[3] + .5]);
    return (x, y, z) => smin(min(...parts.map(f => f(x, y, z))), pad(x, y, z), 2.5);
  };
  const digits = Object.entries(fingers).map(([, { joints, r }]) => digit(joints, r)), thumb = digit(THUMB.joints, THUMB.r);
  const shape = (x, y, z) => {
    let base = palm(x, y, z);
    if (z > 0) for (const [knuckle, sinew] of back) base = smin(smin(base, knuckle(x, y, z), 6), sinew(x, y, z), 7);
    let d = smin(base, thumb(x, y, z), 13);
    for (const f of digits) d = min(d, smin(base, f(x, y, z), 7));
    return d;
  };
  return { shape, fingers };
}

// ---------- everything ----------
/**
 * `skin`, `dress`: Codex' pieces in their final form (welded normals, weights by his bone names); `head`: the head with
 * his neck; `at(name)`: his joints. Returns the new pieces, the field of the body with the neck, and the hand's joints.
 */
export function remakeBody({ skin, dress, head, at, ring }) {
  // ---------- body ----------
  // In front of the armpit the skin folds under itself; the folded triangles would count as its outside.
  const folded = tri => { const [q, n] = [skin.position, skin.normal].map(a => tri.map(i => vec(a, i)).reduce((s, v) => add(s, v, 1 / 3), [0, 0, 0])); return abs(q[0]) > .13 && abs(q[0]) < .162 && q[1] > 1.33 && q[1] < 1.385 && q[2] > .044 && Math.sign(q[0]) * n[0] + n[2] < .2; };
  const list = partsOf(skin), torso = { ...skin, index: list[0].filter((_, k, all) => { const t = k - k % 3; return !folded(all.slice(t, t + 3)); }) }, legs = list.slice(1, 3).map(index => ({ ...skin, index }));
  const neckOf = { ...head, index: head.index.filter((_, k, all) => { const t = k - k % 3; return [0, 1, 2].every(m => head.position[3 * all[t + m] + 1] < 1.575 && head.position[3 * all[t + m] + 2] < .052); }) };
  const [upperRaw, upperSoft] = roundedField(joined([torso, neckOf]), [[-.5, .88, -.17], [.5, 1.6, .2]], .004, [.0075, .017]);
  // Rounding draws a limb in by soft²/2r: out again.
  const even = (f, grow) => (x, y, z) => .5 * (f(x, y, z) + f(-x, y, z)) - grow;
  const near = even(upperRaw, .0007), wide = even(upperSoft, .0032);
  /** Shoulder and arm more strongly than the trunk: their facets are the longest. */
  const upperEven = (x, y, z) => { const t = max(smoothstep(.13, .19, abs(x)), exp(-((abs(x) - .15) ** 2 + (y - 1.362) ** 2 + (z - .052) ** 2) / .0012)); return t <= 0 ? near(x, y, z) : mix(near(x, y, z), wide(x, y, z), t); };
  const rightLeg = legs.find(l => vec(skin.position, l.index[0])[0] < 0);
  const [legRaw] = roundedField(rightLeg, [[-.235, .0, -.15], [.02, .93, .18]], .004, [.0085]), leg = (x, y, z) => legRaw(-abs(x), y, z) - .0006;

  // Collarbones with the hollow above them, the neck's muscles down to their inner ends, the elbow's tip.
  // The chest muscle runs into the arm in front of the armpit (Codex' skin has a slit there).
  // The armpit itself reaches a little higher than his, so that the dress's edge passes below it.
  const front = roundCone([.1, 1.378, .05], [.196, 1.35, .022], .025, .022), hollow = roundCone([.1745, 1.283, 0], [.181, 1.215, 0], .0135, .011), pit = (x, y, z) => max(hollow(x, y, 0), abs(z) - .075);
  // The breasts are full towards the middle and meet there: the crease between them stays sharp on the skin, the cloth spans it.
  const inner = ellipsoid([.0475, 1.297, .082], [.0475, .082, .057]), across = ellipsoid([0, 1.262, .076], [.06, .06, .047]);
  const full = (x, y, z) => { const d = upperEven(x, y, z), a = abs(x); return a > .12 || y < 1.19 || y > 1.41 || z < .02 ? d : smin(d, inner(a, y, z), .009); };
  const muscled = (x, y, z) => { const d = full(x, y, z), a = abs(x); return a < .06 || a > .25 || y < 1.23 || y > 1.45 ? d : smax(smin(d, front(a, y, z), .022), -pit(a, y, z), .016); };
  const upper = detailed(muscled, [
    { path: [[.016, 1.437, .06], [.05, 1.436, .055], [.09, 1.44, .035], [.125, 1.441, .014], [.15, 1.432, .0]], r: .0055, rise: .0032, k: .009 },
    { path: [[.04, 1.456, .045], [.07, 1.459, .03], [.1, 1.46, .01]], r: .011, rise: -.003, k: .011 },
    { path: [[.05, 1.545, -.012], [.038, 1.505, .02], [.022, 1.465, .045], [.012, 1.443, .055]], r: .007, rise: .0022, k: .01 },
    { path: [[.001, 1.46, .05], [.0, 1.444, .058], [.001, 1.432, .064]], r: .008, rise: -.0028, k: .009 },
    { path: [[.262, 1.19, -.05], [.268, 1.178, -.05], [.275, 1.165, -.048]], r: .009, rise: .0025, k: .012 }
  ], true);
  // Kneecap and the dips beside it; from the ankle down the flat foot (mili-feet.mjs).
  const knee = at("LowerLegL"), foot = at("FootL"), FEET = feet(foot);
  const lower = detailed(FEET.joined(leg), [
    { path: [[knee[0], knee[1] + .022, .09], [knee[0], knee[1] + .002, .09], [knee[0], knee[1] - .018, .09]], r: .017, rise: .0028, k: .012 },
    { path: [[knee[0] - .036, knee[1] + .012, .06], [knee[0] - .034, knee[1] - .012, .06]], r: .012, rise: -.0022, k: .012 },
    { path: [[knee[0] + .036, knee[1] + .012, .06], [knee[0] + .034, knee[1] - .012, .06]], r: .012, rise: -.0022, k: .012 }
  ], true);

  // ---------- hands ----------
  const W = at("HandL"), D = unit(sub(at("Middle1L"), W)), A0 = sub(at("Index1L"), at("Little1L")), A = unit(sub(A0, D.map(v => v * dot(A0, D)))), N = cross(D, A)[0] > 0 ? cross(D, A) : cross(A, D);
  const START = add(W, D, -.004), toHand = p => { const q = sub(p, START); return [1000 * dot(q, A), 1000 * dot(q, D), 1000 * dot(q, N)]; }, fromHand = ([a, d, n]) => add(add(add(START, A, a / 1000), D, d / 1000), N, n / 1000);
  const { shape, fingers } = handShape(), handField = (x, y, z) => { const [a, d, n] = toHand([abs(x), y, z]); return shape(a, d, n) / 1000; };
  /** The arm runs into the wrist: from 45 to 15 mm above it the hand's own form takes over. */
  const body = (x, y, z) => {
    const u = upper(x, y, z);
    if (y > 1.06 || abs(x) < .3) return u;
    const d = toHand([abs(x), y, z])[1], t = smoothstep(-70, -22, d);
    return t <= 0 ? u : t >= 1 ? handField(x, y, z) : mix(u, handField(x, y, z), t);
  };

  // ---------- dress ----------
  const main = { ...dress, index: partsOf(dress)[0] }, [dressRaw] = roundedField(main, [[-.25, .75, -.26], [.25, 1.51, .21]], .005, [.011]);
  // Its four edges, evened out: neckline, armholes, hem with the slit.
  const welded = compact(main), loops = edges(welded).filter(l => l.length > 30).map(l => l.map(i => vec(welded.position, i))).map(l => evenLoop(l, min(...l.map(q => q[1])) < 1 ? .85 : 1.6));
  if (loops.length !== 4) throw new Error(`Kleid: ${loops.length} statt 4 Kanten`);
  /** The cloth: Codex' form with soft folds, everywhere a little outside the skin (from under the breasts up). */
  const folds = foldsOf();
  const cloth = sparse((x, y, z) => {
    const d = dressRaw(x, y, z) - .0014 - folds(x, y, z), out = .06 * max(1 - smoothstep(1.185, 1.21, y), smoothstep(.166, .18, abs(x)));
    return out >= .06 ? d : smin(smin(d, upper(x, y, z) - .0028 + out, .006), abs(x) < .09 && y < 1.33 && z > .04 ? across(x, y, z) : 1, .01);
  }, .04);
  // The neckline ends a little higher, over the undersides of the breasts; all edges lie on the cloth.
  const onCloth = loops.map(l => evenLoop(l.map(([x, y, z]) => { const p = project(cloth, z > .05 && abs(x) < .075 && y > 1.2 ? [x, y + .017 * (1 - smoothstep(1.235, 1.33, y)), z] : [x, y, z], 0, 4); return len(sub(p, [x, y, z])) < .045 ? p : [x, y, z]; }), 1.5));
  const line = edgeDistance(onCloth, (p, e) => gradient(cloth, ...p, e));
  const SEAM = .0052, STEP = .0085;
  const net = around(cut(surfaceNets(cloth, [[-.24, .77, -.245], [.24, 1.5, .2]], STEP), p => line(p) - SEAM, .3 * STEP), [0, 1.08, .1]);
  const sheet = shortEdges(net, .5 * STEP);
  const dressMesh = compact(simplify(sheet, cloth, { maxError: .006, ratio: 4800 / (sheet.index.length / 3) }));
  dressMesh.normal = normalsOf(dressMesh, cloth, .004);
  const onDress = nearestOn(main, .05), fromDress = p => weightsAt(main, onDress(p));
  dressMesh.weights = smoothWeights(dressMesh, Array.from({ length: dressMesh.position.length / 3 }, (_, i) => fromDress(vec(dressMesh.position, i))), 5);
  // On the thighs the cloth goes with the skin under it, so that they do not cut through each other.
  const thighs = joined(legs), onLegs = nearestOn(thighs, .05), ofLeg = p => weightsAt(thighs, onLegs(p) ?? { tri: [], w: [] });
  dressMesh.weights = smoothWeights(dressMesh, dressMesh.weights.map((own, i) => {
    const p = vec(dressMesh.position, i), hit = p[1] < .95 && onLegs(p); if (!hit) return own;
    const t = (1 - smoothstep(.875, .95, p[1])) * (1 - smoothstep(.012, .03, hit.gap)), w = new Map([...own].map(([b, v]) => [b, v * (1 - t)]));
    for (const [b, v] of ofLeg(p)) w.set(b, (w.get(b) ?? 0) + v * t);
    return w;
  }), 3, i => dressMesh.position[3 * i + 1] > .97);

  // ---------- skin ----------
  /** How deep a place of the skin lies under the dress (from its nearest edge), negative where it shows. */
  const dressAt = nearestOn(dressMesh, .02);
  const cover = p => {
    const d = line(p); if (d !== undefined && d < .02) return d;
    if (p[1] < 1 && abs(p[0]) < .25) return p[1] > .84 ? 1 : d ?? (p[1] > .824 ? 1 : -1); // under the skirt
    const hit = dressAt(p); return hit && hit.gap < .016 && dot(sub(p, hit.q), vec(dressMesh.normal, hit.tri[0])) < 0 ? d ?? 1 : -1;
  };
  /** Skin at the dress's edges and under it stays below the cloth (not the arm beside the armhole). */
  const under = (p, deeper = 0) => { const d = line(p) ?? (deeper && cover(p) > 0 ? .034 : undefined); if (d === undefined || d < -.012) return p; const over = cloth(...p) + .0026 + deeper * smoothstep(0, .022, d); return over > 0 && (deeper > .01 || over < .012) ? add(p, gradient(cloth, ...p, .004), -over * smoothstep(-.012, 0, d)) : p; };
  const tucked = mesh => { for (let i = 0; i < mesh.position.length / 3; i++) mesh.position.splice(3 * i, 3, ...under(vec(mesh.position, i), .005)); return mesh; };
  const half = ([x]) => x;
  const toWrist = p => toHand(p)[1];
  const bodyFast = sparse(body, .024), lowerFast = sparse(lower, .024);
  const shown = (mesh, seeds) => { // what lies deep under the dress goes
    const deep = Array.from({ length: mesh.position.length / 3 }, (_, i) => { const p = vec(mesh.position, i), deep = p[1] > 1.2 ? .055 : .03; return cover(p) > deep && cover([-p[0], p[1], p[2]]) > deep; }), index = [];
    for (let t = 0; t < mesh.index.length; t += 3) if (![0, 1, 2].every(k => deep[mesh.index[t + k]])) index.push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]);
    return compact({ position: mesh.position, index });
  };
  const trunk = shown(cut(cut(cut(surfaceNets(bodyFast, [[-.012, .9, -.13], [.48, ring + .02, .17]], .004), half, .0012), p => ring + .005 - p[1], .001), p => p[0] < .19 ? p[1] - 1.222 : -12 - toWrist(p)));
  const handNet = cut(surfaceNets(sparse(body, .012), [[.4, .76, -.05], [.54, .975, .1]], .0019), p => toWrist(p) + 16, .3);
  const thigh = shown(cut(surfaceNets(lowerFast, [[.002, .15, -.14], [.23, .905, .17]], .004), p => p[1] - foot[1] - .03, .001));
  const footNet = cut(surfaceNets(lower, [[foot[0] - .05, foot[1] - .08, foot[2] - .06], [foot[0] + .056, foot[1] + .044, foot[2] + .184]], .002), p => foot[1] + .034 - p[1], .3 * .002);
  const bare = mesh => compact({ position: mesh.position, index: mesh.index.filter((_, k, all) => { const t = k - k % 3; return ![0, 1, 2].every(m => FEET.hidden(FEET.to(vec(mesh.position, all[t + m])))); }) });
  const less = (mesh, f, count, maxError, reach) => compact(simplify(mesh, f, { maxError, reach, ratio: count / (mesh.index.length / 3) }));
  // Breast and armpit move against their surroundings: enough points there for soft transitions.
  const inPit = (x, y, z) => hypot(x - .172, (y - 1.29) * .7, z * .55), bends = (x, y, z) => x < .165 && y > 1.19 && y < 1.4 && z > .03 && x > .022 || inPit(x, y, z) < .042 ? .0085 : x < .023 && y > 1.22 && y < 1.4 && z > .03 ? .006 : 1;
  const parts = [[tucked(less(trunk, body, 2950, .006, bends)), "trunk"], [less(handNet, body, 1400, .006), "hand"], [less(thigh, lower, 780, .006), "leg"], [bare(less(footNet, lower, 1050, .004)), "foot"]];
  const onTorso = nearestOn(torso, .05), out = { position: [], normal: [], index: [], weights: [], color: [], place: [] };
  const handWeights = q => { // by place in the hand (mm)
    const [a, d] = q, w = new Map(), put = (bone, v) => { if (v > 1e-4) w.set(bone, (w.get(bone) ?? 0) + v); };
    const wrist = smoothstep(-22, 8, d), [t0, t1] = THUMB.joints, along = dot(sub(q, t0), unit(sub(t1, t0))), off = len(sub(sub(q, t0), unit(sub(t1, t0)).map(v => v * along)));
    const thumb = max(smoothstep(4, 26, along) * (1 - smoothstep(12, 22, off)), a > 24 && d > 30 && d < 110 ? nearThumb(q) : 0);
    let finger = 0; for (const { at: m, joints } of Object.values(fingers)) { const dir = unit(sub(joints[1], m)), s = dot(sub(q, m), dir), o = len(sub(sub(q, m), dir.map(v => v * s))); if (o < 24 || s > 25) finger = max(finger, smoothstep(-8, 9, s)); }
    finger *= 1 - thumb;
    put("Thumb1L", thumb * wrist); put("Middle1L", finger); put("HandL", (1 - thumb - finger) * wrist); put("LowerArmL", 1 - wrist);
    return w;
  };
  const nearThumb = q => { const gap = joints => min(...joints.slice(1).map((j, k) => roundCone(joints[k], j, 1, 1)(...q))); return gap(THUMB.joints) < min(...Object.values(fingers).map(f => gap(f.joints))) ? 1 : 0; };
  /** Shin and foot share the ankle by height; well above it the leg keeps its own shares. */
  const ankle = (p, own) => {
    const up = p[1] - foot[1], s = shinShare(up), t = 1 - smoothstep(.07, .12, up), out = new Map([...own].map(([b, v]) => [b, up > .05 ? v * (1 - t) : v * (1 - s)]));
    out.set("LowerLegL", (out.get("LowerLegL") ?? 0) + (up > .05 ? t : s)); return out;
  };
  for (const [mesh, kind] of parts) {
    const f = kind === "leg" || kind === "foot" ? lower : body, n = mesh.position.length / 3, normal = normalsOf(mesh, f, kind === "hand" || kind === "foot" ? .0009 : .0035), base = out.position.length / 3;
    let weights = Array.from({ length: n }, (_, i) => {
      const p = vec(mesh.position, i), q = toHand(p);
      if (kind === "hand") return handWeights(q);
      if (kind === "foot") return ankle(p, FEET.weightsOf(FEET.to(p)));
      const w = weightsAt(kind === "leg" ? thighs : torso, (kind === "leg" ? onLegs : onTorso)(p) ?? { tri: [], w: [] });
      if (kind === "trunk" && p[1] < 1.06) { const t = smoothstep(-60, -30, q[1]); if (t > 0) { const h = handWeights(q); for (const [b, v] of w) w.set(b, v * (1 - t)); for (const [b, v] of h) w.set(b, (w.get(b) ?? 0) + v * t); } }
      return kind === "leg" && p[1] < foot[1] + .12 ? ankle(p, w) : w;
    });
    const still = i => kind === "leg" && mesh.position[3 * i + 1] < foot[1] + .07;
    if (kind !== "hand" && kind !== "foot") weights = smoothWeights(mesh, weights, 4, i => kind === "trunk" && mesh.position[3 * i + 1] < 1 || still(i));
    if (kind === "trunk") weights = smoothWeights(mesh, weights, 16, i => inPit(...vec(mesh.position, i)) > .06);
    else if (kind !== "foot") weights = smoothWeights(mesh, weights, 2, still);
    for (const side of [1, -1]) {
      const start = out.position.length / 3, hidden = [];
      for (let i = 0; i < n; i++) {
        const p = vec(mesh.position, i), m = vec(normal, i); let place = [side * p[0], p[1], p[2]];
        // The slit is on one side only: each thigh ends by its own edge, and well below the cloth.
        if (kind === "leg") { hidden[i] = cover(place); place = under(place, .016); }
        out.position.push(...place); out.normal.push(side * m[0], m[1], m[2]);
        out.weights.push(side > 0 ? weights[i] : new Map([...weights[i]].map(([b, v]) => [b.replace(/([LR])$/, s => s === "L" ? "R" : "L"), v])));
        out.color.push(...skinTone(p, m, kind === "foot" ? (x, y, z) => min(lower(x, y, z), FEET.slide(x, y, z)) : f, kind, kind === "foot" ? FEET.to(p) : toHand(p), kind === "foot" ? FEET.warm : fingers, { knee, foot, elbow: at("LowerArmL"), edge: abs(cloth(...place)) < .014 ? line(place) : undefined }));
      }
      for (let t = 0; t < mesh.index.length; t += 3) { const v = [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]]; if (kind !== "leg" || min(...v.map(i => hidden[i])) < .009 || max(...v.map(i => hidden[i])) < .02) out.index.push(...(side > 0 ? v : [v[0], v[2], v[1]]).map(i => start + i)); }
    }
  }
  // At neckline and armholes the cloth goes with the skin beside it: lifting an arm opens no gap and pushes nothing through.
  const onSkin = nearestOn(out, .02);
  dressMesh.weights = dressMesh.weights.map((own, i) => {
    const p = vec(dressMesh.position, i), d = p[1] > 1.2 ? line(p) : undefined, hit = d !== undefined && onSkin(p); if (!hit) return own;
    const t = (1 - smoothstep(.016, .034, d)) * (1 - smoothstep(.008, .016, hit.gap)), w = new Map([...own].map(([b, v]) => [b, v * (1 - t)]));
    for (const [b, v] of weightsAt(out, hit)) w.set(b, (w.get(b) ?? 0) + v * t);
    return w;
  });
  const trim = binding(dressMesh, cloth, SEAM);
  const nails = joinedMeshes(nailsOf(fingers, handField, fromHand, toHand), bothSides(FEET.nails)), sole = bothSides(FEET.sole), strap = bothSides(FEET.strap);
  const chain = necklace((x, y, z) => min(upper(x, y, z), cloth(x, y, z) + ((line([x, y, z]) ?? -1) < -.004 ? .05 : 0)));
  const ink = [...rose(body, at), ...sprig(body, at)];
  return { skin: out, dress: { ...dressMesh }, trim, nails, sole, strap, chain, ink, body, cloth, line, joints: { ToesL: FEET.toes, FingersL: mean(...Object.values(fingers).map(f => fromHand(f.at))), ThumbL: fromHand(THUMB.joints[0]) } };
}
/** A mesh for the left side, and its mirror image for the right. */
function bothSides({ position, normal, index, weights }) {
  const n = position.length / 3, flip = arr => arr.map((v, k) => k % 3 ? v : -v);
  return { position: [...position, ...flip(position)], normal: [...normal, ...flip(normal)], index: [...index, ...index.map((_, k) => n + index[k - k % 3 + [0, 2, 1][k % 3]])],
    weights: [...weights, ...weights.map(w => new Map([...w].map(([b, v]) => [b.replace(/L$/, "R"), v])))] };
}
const joinedMeshes = (a, b) => ({ position: [...a.position, ...b.position], normal: [...a.normal, ...b.normal], index: [...a.index, ...b.index.map(i => i + a.position.length / 3)], weights: [...a.weights, ...b.weights] });
const mean = (...ps) => ps.reduce((s, p) => add(s, p, 1 / ps.length), [0, 0, 0]);

// ---------- skin tone ----------
/** Light and colour of the skin at a place (linear factors): shaded where surfaces come close, warmer over joints. */
function skinTone(p, n, f, kind, q, fingers, { knee, foot, elbow, edge }) {
  let shade = 1;
  for (const [h, w] of kind === "hand" || kind === "foot" ? [[.004, .34], [.009, .3], [.016, .2]] : [[.008, .2], [.018, .22], [.036, .2]]) { const free = f(...add(p, n, h)) / h; shade -= w * clamp(1 - free, 0, 1); }
  // The armpit opens as soon as the arm lifts.
  if (kind === "trunk") shade = max(shade, .84 * exp(-((hypot(p[0] - .168, (p[1] - 1.3) * .7, p[2] * .5) / .05) ** 4)));
  // The dress shades the skin beside its edges.
  if (edge !== undefined && kind !== "hand") shade *= 1 - .22 * (edge > 0 ? 1 : 1 - smoothstep(0, .014, -edge));
  let warm = 0; const spot = (c, r) => exp(-((len(sub(p, c)) / r) ** 2));
  if (kind === "leg") warm = max(.5 * spot([knee[0], knee[1], .075], .042), .45 * spot([foot[0], foot[1] - .02, foot[2] - .02], .035));
  else if (kind === "trunk") warm = max(.55 * spot([elbow[0], elbow[1], elbow[2] - .045], .04), .3 * spot([.19, 1.42, .0], .05), .3 * spot([0, 1.43, .06], .04));
  else if (kind === "foot") for (const [j, r] of fingers) warm = max(warm, .45 * exp(-((len(sub(q, j)) / (1.5 * r)) ** 2)));
  else for (const { joints, r } of Object.values(fingers)) joints.forEach((j, k) => { const d = len(sub(q, add(j, [0, 0, r[k] * .8]))); warm = max(warm, [.42, .5, .4, .5][k] * exp(-((d / [8, 6.5, 5, 7][k]) ** 2))); });
  if (kind === "hand" && q[2] < 0) warm = max(warm, .35 * smoothstep(0, -9, q[2]) * smoothstep(5, 25, q[1]));
  const c = shade < 0 ? 0 : shade;
  return [c ** .82 * (1 - .05 * warm), c * (1 - .2 * warm), c ** 1.06 * (1 - .24 * warm)];
}

// ---------- dress: edges, seam, folds ----------
/**
 * Distance to the nearest edge line along the cloth, positive on the cloth's side; undefined farther than `reach`.
 * The lines run with the cloth on their left.
 */
function edgeDistance(loops, normalAt, reach = .034, cell = .034) {
  const cells = new Map(), all = loops.flatMap(l => { const n = l.length, tangent = l.map((_, i) => unit(sub(l[(i + 1) % n], l[(i + n - 1) % n]))); return l.map((a, i) => ({ a, b: l[(i + 1) % n], s: tangent[i], t: tangent[(i + 1) % n] })); });
  for (const e of all) { const k = e.a.map(v => floor(v / cell)).join(); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
  return p => {
    const c = p.map(v => floor(v / cell)); let best = Infinity, hit, at = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const e of cells.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) {
      const d = sub(e.b, e.a), t = clamp(dot(sub(p, e.a), d) / dot(d, d), 0, 1), gap = len(sub(p, add(e.a, d, t)));
      if (gap < best) { best = gap; hit = e; at = t; }
    }
    if (!hit || best > reach) return undefined;
    const along = unit(lerp3(hit.s, hit.t, at)), side = unit(cross(normalAt(p, .004), along)), d = sub(p, lerp3(hit.a, hit.b, at)), v = dot(d, side);
    return Math.sign(v) * hypot(v, dot(d, along));
  };
}
/** Merges the ends of open edges shorter than `least`. */
function shortEdges(mesh, least) {
  const position = Array.from(mesh.position), to = Array.from({ length: position.length / 3 }, (_, i) => i), find = i => { while (to[i] !== i) i = to[i]; return i; };
  for (const loop of edges(mesh)) for (let k = 0; k < loop.length; k++) {
    const a = find(loop[k]), b = find(loop[(k + 1) % loop.length]);
    if (a !== b && len(sub(vec(position, a), vec(position, b))) < least) { const m = lerp3(vec(position, a), vec(position, b), .5); position[3 * a] = m[0]; position[3 * a + 1] = m[1]; position[3 * a + 2] = m[2]; to[b] = a; }
  }
  return compact({ position, index: mesh.index.map(find) });
}
/** The bound edge: a flat band on the cloth, its rounded rim, and a little of the inside. */
function binding(mesh, f, wide) {
  const out = { position: [], normal: [], index: [], weights: [], row: [] };
  for (const loop of edges(mesh)) {
    const n = loop.length, rows = loop.map((i, k) => {
      const p = vec(mesh.position, i), m = vec(mesh.normal, i), along = unit(sub(vec(mesh.position, loop[(k + 1) % n]), vec(mesh.position, loop[(k + n - 1) % n]))), side = unit(cross(along, m));
      const flat = project(f, add(p, side, wide), 0, 3), nf = gradient(f, ...flat, .004);
      return [[p, m], [add(p, m, .0009), unit(add(m, side, -.5))], [add(flat, nf, .0009), unit(add(nf, side, .55))], [add(add(flat, side, -.0004), nf, -.0014), unit(add(nf.map(v => -v), side, .8))], [add(add(flat, side, -.007), nf, -.0016), nf.map(v => -v)]];
    });
    // Only the hem shows its inside.
    if (loop.every(i => mesh.position[3 * i + 1] > 1)) for (const row of rows) row.pop();
    const base = out.position.length / 3, m = rows[0].length;
    rows.forEach((row, k) => row.forEach(([p, nn], j) => { out.position.push(...p); out.normal.push(...nn); out.weights.push(mesh.weights[loop[k]]); out.row.push(j); }));
    for (let k = 0; k < n; k++) for (let j = 0; j + 1 < m; j++) { const a = base + k * m + j, b = base + (k + 1) % n * m + j; out.index.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  return out;
}
/**
 * Folds (metres outwards), as soft ridges over curves on the cloth: drawn from the sides of the breasts to the waist,
 * across the waist, from the hips to the slit and over the thighs. `[places, height, half width]`; the front ones on both sides,
 * a little apart.
 */
function foldsOf() {
  const list = [
    [[[.128, 1.255, .045], [.112, 1.2, .058], [.086, 1.145, .07], [.052, 1.1, .08]], .0032, .0145],
    [[[.07, 1.236, .095], [.06, 1.195, .086], [.044, 1.155, .083]], .0019, .013],
    [[[.13, 1.07, -.005], [.104, 1.052, .048], [.06, 1.044, .076], [.012, 1.052, .085]], .0032, .015],
    [[[.133, 1.075, -.012], [.108, 1.058, -.052], [.062, 1.046, -.08], [.015, 1.05, -.09]], .0028, .0155],
    [[[.2, .905, .035], [.172, .885, .075], [.122, .872, .1], [.062, .874, .11]], .0024, .018]
  ];
  const all = list.flatMap(([path, high, wide], k) => [1, -1].map(side => {
    const line = spline(path.map(([x, y, z], i) => [side * x, y + (side < 0 ? .011 * sin(2.1 * k + 1.3 * i) - .004 : 0), z]), 5), h = high * (side < 0 ? .8 + .35 * abs(sin(3 * k + 1)) : 1);
    const lo = [0, 1, 2].map(a => min(...line.map(q => q[a])) - .035), hi = [0, 1, 2].map(a => max(...line.map(q => q[a])) + .035);
    return { line, h, wide, lo, hi };
  }));
  return (x, y, z) => {
    let out = 0;
    for (const { line, h, wide, lo, hi } of all) {
      if (x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2]) continue;
      let best = Infinity, at = 0;
      for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), gap = hypot(x - a[0] - t * dx, (y - a[1] - t * dy) * 1.0, (z - a[2] - t * dz) * .35); if (gap < best) { best = gap; at = (i + t) / (line.length - 1); } }
      // A ridge with a shallow valley on either side, running out at its ends.
      const e = best / wide; out += h * (1.35 * exp(-e * e) - .5 * exp(-e * e / 5)) * sin(PI * clamp(at * .92 + .04, 0, 1)) ** .7;
    }
    return out;
  };
}

// ---------- nails ----------
/** Almond nails on the finger's back, a little longer than the tip. */
function nailsOf(fingers, field, fromHand, toHand) {
  const out = { position: [], normal: [], index: [], weights: [] };
  const digits = [...Object.entries(fingers).map(([name, f]) => ({ joints: f.joints, r: f.r[3], up: [0, 0, 1], bone: `Middle1` })), { joints: THUMB.joints, r: THUMB.r[3], up: unit([.62, 0, .78]), bone: "Thumb1" }];
  const base = [];
  for (const { joints, r, up, bone } of digits) {
    const t = unit(sub(joints[3], joints[2])), n = unit(sub(up, t.map(v => v * dot(up, t)))), a = cross(t, n), wide = r * .86, long = r * 2.55, tip = add(joints[3], t, r), rows = 5, cols = 4, grid = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const v = i / rows, u = 2 * j / cols - 1, w = wide * (v < .2 ? mix(.78, 1, smoothstep(0, .2, v)) : sqrt(max(.03, 1 - (max(0, v - .5) / .52) ** 2.4))), s = -long * .82 + v * long * 1.12 - (i === 0 ? -1 : 0) * .9 * u * u;
      const across = u * w, high = sqrt(max(0, r * r * 1.25 - across * across)) - r * .12, q = add(add(add(tip, t, s), a, across), n, high - .1 * max(0, s) * 1.2);
      // On the finger it lies on the skin; past the tip it runs on straight.
      const under = add(q, t, min(0, -r * .4 - s)), d = field(...fromHand(under)) * 1000, on = add(q, n, clamp(1.75 - d, -1.2, 3.4));
      grid.push({ q: on, n: unit(add(n.map(v => v * r), a, across * 1.05)) });
    }
    base.push({ grid, rows, cols, bone });
  }
  for (const side of [1, -1]) for (const { grid, rows, cols, bone } of base) {
    const start = out.position.length / 3;
    for (const { q, n } of grid) { const p = fromHand(q), o = fromHand([0, 0, 0]), m = unit(sub(fromHand(n.map(v => v * 1000)), o)); out.position.push(side * p[0], p[1], p[2]); out.normal.push(side * m[0], m[1], m[2]); out.weights.push(new Map([[`${bone}${side > 0 ? "L" : "R"}`, 1]])); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = start + i * (cols + 1) + j, b = a + cols + 1, quad = [a, a + 1, b, a + 1, b + 1, b]; out.index.push(...(side > 0 ? quad : quad.map((_, k) => quad[k - k % 3 + [0, 2, 1][k % 3]]))); }
  }
  return out;
}

// ---------- necklace ----------
/** A fine chain that hangs in a V on the skin, with a small set stone. `f`: skin and dress together. */
function necklace(f) {
  const front = Array.from({ length: 33 }, (_, i) => { const u = i / 16 - 1, x = .049 * u; return [x, 1.374 + .094 * abs(u) ** 1.28, .1 - .08 * abs(u) ** 1.6]; });
  const back = [[.053, 1.478, -.012], [.046, 1.482, -.034], [.026, 1.482, -.052], [0, 1.481, -.057], [-.026, 1.482, -.052], [-.046, 1.482, -.034], [-.053, 1.478, -.012]];
  let path = [...front, ...back, front[0]].map(p => project(f, p, .0011, 8));
  const smooth = spline(path, 6), total = smooth.slice(1).reduce((s, p, i) => s + len(sub(p, smooth[i])), 0), beads = 112, even = [];
  let done = 0, k = 0;
  for (let i = 0; i < beads; i++) { const s = i / beads * total; while (done + len(sub(smooth[k + 1], smooth[k])) < s) { done += len(sub(smooth[k + 1], smooth[k])); k++; } const step = len(sub(smooth[k + 1], smooth[k])) || 1; even.push(project(f, lerp3(smooth[k], smooth[k + 1], (s - done) / step), .001, 3)); }
  const position = [], normal = [], index = [], tone = [], sides = 3;
  for (let i = 0; i < beads; i++) {
    const t = unit(sub(even[(i + 1) % beads], even[(i + beads - 1) % beads])), n = gradient(f, ...even[i], .003), a = unit(cross(t, n)), up = cross(a, t), r = i % 2 ? .00062 : .00105;
    for (let j = 0; j < sides; j++) { const g = 2 * PI * (j + .25) / sides, d = add(a.map(v => v * cos(g)), up, sin(g)); position.push(...add(even[i], d, r)); normal.push(...d); tone.push(0); }
    for (let j = 0; j < sides; j++) { const p = i * sides + j, q = i * sides + (j + 1) % sides, e = (i + 1) % beads * sides; index.push(p, e + j, q, q, e + j, e + (j + 1) % sides); }
  }
  // The stone in its setting, hanging from the lowest point.
  const low = even.reduce((a, b) => a[1] < b[1] ? a : b), o = project(f, [0, low[1] - .0062, low[2]], .0016, 6), n = gradient(f, ...o, .006), up = unit(sub([0, 1, 0], n.map(v => v * n[1]))), a = cross(up, n);
  const ring = (w, h, z, k) => Array.from({ length: 8 }, (_, j) => { const g = 2 * PI * (j + .5) / 8, e = v => Math.sign(v) * abs(v) ** .55; return [add(add(add(o, a, w * e(cos(g))), up, h * e(sin(g))), n, z), unit(add(add(n.map(v => v * k), a, cos(g)), up, sin(g)))]; });
  const layers = [[ring(.0034, .0048, -.0006, 0), 0], [ring(.0034, .0048, .0012, .8), 0], [ring(.0026, .004, .0014, 1.5), 0], [ring(.0026, .004, .0014, .9), 1], [ring(.0014, .0024, .0025, 2.6), 1]];
  const start = position.length / 3;
  for (const [points, stone] of layers) for (const [p, m] of points) { position.push(...p); normal.push(...m); tone.push(stone); }
  layers.slice(1).forEach(([, stone], l) => { if (stone !== layers[l][1]) return; for (let j = 0; j < 8; j++) { const p = start + l * 8 + j, q = start + l * 8 + (j + 1) % 8; index.push(p, q, p + 8, q, q + 8, p + 8); } });
  position.push(...add(o, n, .0025)); normal.push(...n); tone.push(1);
  for (let j = 0; j < 8; j++) index.push(position.length / 3 - 1, start + 32 + j, start + 32 + (j + 1) % 8);
  return { position, normal, index, tone, weights: null };
}

// ---------- tattoos ----------
/** Lines (mm: across, up; `w` wide) as thin ribbons on a limb: wrapped round its axis from `from` to `to`, middle at `mid` along it, facing `out`. */
function inked(f, strokes, { from, to, mid, out }) {
  const axis = unit(sub(from, to)), o = lerp3(from, to, mid), face = unit(sub(out, axis.map(v => v * dot(out, axis)))), side = cross(axis, face);
  const radius = (() => { let r = .03; for (let i = 0; i < 12; i++) r -= f(...add(o, face, r)); return r; })();
  const place = ([u, v]) => { const g = u / 1000 / radius, d = add(face.map(c => c * cos(g)), side, sin(g)); return project(f, add(add(o, axis, v / 1000), d, radius), .00045, 6); };
  return strokes.map(({ path, w, taper = .25 }) => {
    const position = [], normal = [], index = [], n = path.length;
    const points = path.map(place), closed = len(sub(points[0], points[n - 1])) < 1e-5;
    points.forEach((p, i) => {
      const t = unit(sub(points[closed ? (i + 1) % (n - 1) : min(n - 1, i + 1)], points[closed && !i ? n - 2 : max(0, i - 1)])), m = gradient(f, ...p, .003), a = unit(cross(m, t)), s = closed ? 1 : min(1, taper + 3 * min(i, n - 1 - i) / (n - 1)), half = w / 2000 * s;
      position.push(...add(p, a, half), ...add(p, a, -half)); normal.push(...m, ...m);
      if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
    });
    return { position, normal, index };
  });
}
const curveOf = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
/** A rose from above: a wound heart, petals in three rings that overlap. */
function bloom([cx, cy], size, turn, w) {
  const at = (r, g) => [cx + size * r * cos(g), cy + size * r * sin(g)], out = [{ path: curveOf(20, t => at(.05 + .21 * t, turn + 4 * PI * t)), w }];
  [[3, .44, .25], [4, .7, .42], [5, 1, .66]].forEach(([count, r, inner], k) => {
    for (let i = 0; i < count; i++) { const from = turn + k * .8 + 2 * PI * i / count, wide = 2 * PI / count * 1.14; out.push({ path: curveOf(9, t => { const b = sin(PI * t); return at(mix(inner, r, b ** .5) * (1 + .05 * cos(3 * PI * t)), from + wide * (t + .06 * sin(2 * PI * t))); }), w: w * (k === 2 ? 1.15 : 1) }); }
  });
  return out;
}
/** A pointed leaf from its stalk: outline, vein and side veins. */
function leaf([x, y], long, wide, angle, w) {
  const at = (s, e) => [x + long * s * cos(angle) - wide * e * sin(angle), y + long * s * sin(angle) + wide * e * cos(angle)], edge = s => .5 * sin(PI * s ** .8) ** 1.1;
  return [{ path: curveOf(8, t => at(t, edge(t))), w }, { path: curveOf(8, t => at(t, -edge(t))), w }, { path: curveOf(3, t => at(.02 + .8 * t, .02 * sin(PI * t))), w: .75 * w },
    ...[.32, .55].flatMap(s => [1, -1].map(e => ({ path: [at(s, 0), at(s + .14, .62 * e * edge(s + .14))], w: .6 * w })))];
}
/** On her left upper arm: a big and a small rose with leaves. */
function rose(f, at) {
  const w = .85, strokes = [...bloom([-1, 12], 16.5, .4, w), ...bloom([5, -15], 10.5, 1.5, .9 * w), ...leaf([-13, 23], 17, 9, 2.2, w), ...leaf([9, 25.5], 17, 9, 1.05, w), ...leaf([-5, -9], 16, 8.5, 3.7, w), ...leaf([14, -8], 14, 8, .35, w), ...leaf([4, -25], 17, 8.5, -1.75, w), ...leaf([11, -23], 13, 7, -.75, w)];
  return inked(f, strokes, { from: at("UpperArmL"), to: at("LowerArmL"), mid: .4, out: [.62, 0, .78] });
}
/** Along her right forearm: a fine twig. */
function sprig(f, at) {
  const w = .75, stem = t => [5 * sin(2.6 * t - .4), -48 + 96 * t], strokes = [{ path: curveOf(16, stem), w, taper: .4 }];
  [.14, .27, .4, .53, .66, .78].forEach((t, k) => { const side = k % 2 ? 1 : -1, [x, y] = stem(t), long = 17 - 6.5 * t; strokes.push(...leaf([x, y], long, .46 * long, PI / 2 - side * .72, .9 * w).slice(0, 3)); });
  strokes.push(...leaf(stem(.985), 11, 5, 1.62, .9 * w).slice(0, 3));
  return inked(f, strokes, { from: at("LowerArmR"), to: at("HandR"), mid: .46, out: [.1, 0, 1] });
}
/** A closed line at even steps of `step`, its corners rounded. */
function evenLoop(points, soft, step = .006) {
  const lengths = points.map((p, i) => len(sub(points[(i + 1) % points.length], p))), total = lengths.reduce((s, v) => s + v, 0), n = round(total / step), out = [];
  let i = 0, done = 0;
  for (let k = 0; k < n; k++) { const s = k / n * total; while (done + lengths[i] < s) { done += lengths[i]; i++; } out.push(lerp3(points[i], points[(i + 1) % points.length], (s - done) / (lengths[i] || 1))); }
  const r = Math.ceil(3 * soft), w = Array.from({ length: 2 * r + 1 }, (_, m) => exp(-((m - r) ** 2) / (2 * soft * soft))), sum = w.reduce((s, v) => s + v, 0);
  return out.map((_, k) => w.reduce((s, v, m) => add(s, out[(k + m - r + n) % n], v / sum), [0, 0, 0]));
}

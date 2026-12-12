/**
 * Mili's body under Codex' dress, for the bikini (build-mili.mjs). Codex' skin ends where the dress covers it
 * (MakeHuman deletes hidden skin): in a ring under the breasts (y 1.214) and in rings round the thighs
 * (y ≈ .82; on the slit leg the ring rises to the slit). The missing part is built as a loft between them:
 *
 * - the torso, ring by ring from the ring under the breasts down to the hips (`JUNCTION`): the dress's
 *   section a few millimetres further in (it fits close from the bust to the bottom), at the top the skin's
 *   own ring, so the seam is shared;
 * - below the hips it splits like trousers: each half of the hip ring and a path through the crotch form the
 *   top of a leg; each leg runs down to its thigh ring in curves that leave the torso and reach the thigh
 *   in their own directions (the cheek of the bottom rounds under into the fold above the thigh).
 *
 * Its weights come from the dress above (Codex' bones), towards the thighs from their rings; the seams share
 * positions, weights and normals with the skin, so they stay closed when she moves.
 */
import { smoothstep } from "./sdf-model.mjs";

const vec = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];
const sub = (a, b) => a.map((v, k) => v - b[k]), add = (a, b) => a.map((v, k) => v + b[k]), scale = (a, f) => a.map(v => v * f);
const len = a => Math.hypot(...a), unit = a => scale(a, 1 / (len(a) || 1)), lerp = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const TAU = 2 * Math.PI;
const wrap = a => ((a % TAU) + TAU) % TAU;

/** Closed boundary loops of a piece (positions welded, so UV seams are no edges): per loop the copies of each point, in order. */
export function boundaryLoops(piece) {
  const n = piece.position.length / 3, id = new Int32Array(n), keys = new Map();
  for (let i = 0; i < n; i++) {
    const k = vec(piece.position, i).map(v => Math.round(v * 2e4)).join();
    if (!keys.has(k)) keys.set(k, keys.size);
    id[i] = keys.get(k);
  }
  const copies = Array.from({ length: keys.size }, () => []);
  for (let i = 0; i < n; i++) copies[id[i]].push(i);
  const edges = new Map();
  for (let t = 0; t < piece.index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = id[piece.index[t + k]], b = id[piece.index[t + (k + 1) % 3]], e = a < b ? a * 1e7 + b : b * 1e7 + a;
    edges.set(e, (edges.get(e) ?? 0) + 1);
  }
  const next = new Map();
  for (const [e, c] of edges) if (c === 1) {
    const a = Math.floor(e / 1e7), b = e % 1e7;
    (next.get(a) ?? next.set(a, []).get(a)).push(b); (next.get(b) ?? next.set(b, []).get(b)).push(a);
  }
  const seen = new Set(), loops = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let cur = start, prev = -1; cur !== undefined && !seen.has(cur);) {
      seen.add(cur); loop.push(cur);
      const step = next.get(cur).find(v => v !== prev && !seen.has(v)); prev = cur; cur = step;
    }
    loops.push(loop.map(w => copies[w]));
  }
  return loops;
}

/** Point of a closed polyline (points sorted by `angle`, rising) at an angle, linear between neighbours. */
function atAngle(list, angle, key = "p") {
  const n = list.length, a = wrap(angle);
  for (let i = 0; i < n; i++) {
    const p = list[i], q = list[(i + 1) % n], from = wrap(p.angle), span = wrap(q.angle - p.angle) || TAU;
    const t = wrap(a - from) / span;
    if (t <= 1) return lerp(p[key], q[key], t);
  }
  return list[0][key];
}

/** Section of a triangle mesh at height y: segments in (x, z). */
function section(position, index, y) {
  const segments = [];
  for (let t = 0; t < index.length; t += 3) {
    const tri = [vec(position, index[t]), vec(position, index[t + 1]), vec(position, index[t + 2])], d = tri.map(p => p[1] - y), hits = [];
    for (let k = 0; k < 3; k++) {
      const a = k, b = (k + 1) % 3;
      if ((d[a] < 0) !== (d[b] < 0)) { const s = d[a] / (d[a] - d[b]); hits.push([tri[a][0] + (tri[b][0] - tri[a][0]) * s, tri[a][2] + (tri[b][2] - tri[a][2]) * s]); }
    }
    if (hits.length === 2) segments.push(hits);
  }
  return segments;
}
/** Nearest crossing of a ray from (cx, cz) in direction (sin θ, cos θ) with the segments, or NaN. */
function ray(segments, [cx, cz], theta) {
  const dx = Math.sin(theta), dz = Math.cos(theta);
  let best = NaN;
  for (const [[x1, z1], [x2, z2]] of segments) {
    const ex = x2 - x1, ez = z2 - z1, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((x1 - cx) * ez - (z1 - cz) * ex) / den, s = ((x1 - cx) * dz - (z1 - cz) * dx) / den;
    if (t > 0 && s >= 0 && s <= 1 && !(t >= best)) best = t;
  }
  return best;
}

/**
 * Triangles between two closed rings (point indices sorted by their angles in [0, 2π), rising), advancing
 * the one that lags; `tag` goes with each triangle.
 */
function zipper(a, b, angleA, angleB, out, tag) {
  const n = a.length, m = b.length, angA = k => angleA[k % n] + (k >= n ? TAU : 0), angB = k => angleB[k % m] + (k >= m ? TAU : 0);
  for (let i = 0, j = 0; i < n || j < m;) {
    if (j >= m || (i < n && angA(i + 1) <= angB(j + 1))) { out.push([a[i % n], a[(i + 1) % n], b[j % m], tag]); i++; }
    else { out.push([a[i % n], b[(j + 1) % m], b[j % m], tag]); j++; }
  }
}
const nearestByAngle = (list, angle) => list.reduce((best, s) => Math.abs(((s.angle - angle + 3 * Math.PI) % TAU) - Math.PI) < Math.abs(((best.angle - angle + 3 * Math.PI) % TAU) - Math.PI) ? s : best);

/**
 * The body piece: `skin` and `dress` are Codex' pieces after shaping (positions, weights by his bone names).
 * Returns the piece (material of the skin, its own mesh) and the copies of the skin's seam points, whose
 * normals it shares (set on both sides).
 */
export function buildTorso({ skin, dress, GAP = .004, JUNCTION = .91, CROTCH = .838, RINGS = 15, AROUND = 64, LEG_RINGS = 8, LEG_AROUND = 48 }) {
  const loops = boundaryLoops(skin).map(copies => ({ copies, points: copies.map(c => vec(skin.position, c[0])) }));
  const centre = pts => pts.reduce((s, p) => add(s, scale(p, 1 / pts.length)), [0, 0, 0]);
  const top = loops.find(l => l.points.length > 60 && Math.abs(centre(l.points)[1] - 1.214) < .02);
  const legs = loops.filter(l => l.points.length >= 30 && Math.abs(centre(l.points)[0]) < .2 && centre(l.points)[1] > .78 && centre(l.points)[1] < .95);
  if (!top || legs.length !== 2) throw new Error(`Körper: Ränder der Haut nicht gefunden (${loops.map(l => l.points.length).join(", ")})`);
  // A stray point of the right thigh's ring stands 6 cm above its neighbours at the inner thigh: back into the ring.
  for (const leg of legs) leg.points.forEach((p, i, all) => {
    const before = all[(i + all.length - 1) % all.length], after = all[(i + 1) % all.length];
    if (p[1] - before[1] > .02 && p[1] - after[1] > .02) {
      const y = (before[1] + after[1]) / 2;
      p[1] = y;
      for (const c of leg.copies[i]) skin.position[3 * c + 1] = y;
    }
  });

  const position = [], weights = [], faces = [];
  const addPoint = (p, w) => { position.push(p); weights.push(w); return position.length - 1; };
  const weightOf = c => skin.weights[c[0]];

  // Weights of the dress nearby (inverse distance over its four nearest points).
  const dressPoints = Array.from({ length: dress.position.length / 3 }, (_, i) => vec(dress.position, i));
  const fromDress = q => {
    const near = dressPoints.map((p, i) => [i, len(sub(p, q))]).sort((a, b) => a[1] - b[1]).slice(0, 4), w = new Map();
    let total = 0;
    for (const [i, d] of near) { const f = 1 / (d + .005); total += f; for (const [bone, v] of dress.weights[i]) w.set(bone, (w.get(bone) ?? 0) + v * f); }
    for (const [bone, v] of w) w.set(bone, v / total);
    return w;
  };
  const blend = (a, b, t) => { const w = new Map(); for (const [k, v] of a) w.set(k, (w.get(k) ?? 0) + v * (1 - t)); for (const [k, v] of b) w.set(k, (w.get(k) ?? 0) + v * t); return w; };

  // ---------- torso: rings round a vertical axis, from the skin's ring under the breasts down to the hips ----------
  const AXIS = [0, -.02], Y0 = top.points.reduce((s, p) => s + p[1], 0) / top.points.length;
  const thetaOf = p => Math.atan2(p[0] - AXIS[0], p[2] - AXIS[1]);
  const topRing = top.points.map((p, i) => ({ p, angle: thetaOf(p), r: Math.hypot(p[0] - AXIS[0], p[2] - AXIS[1]), i })).sort((a, b) => wrap(a.angle) - wrap(b.angle));
  const topIds = topRing.map(t => addPoint(t.p, weightOf(top.copies[t.i])));
  const heights = Array.from({ length: RINGS }, (_, i) => Y0 - (i + 1) * (Y0 - JUNCTION) / RINGS);
  const angles = Array.from({ length: AROUND }, (_, k) => k * TAU / AROUND);
  // The dress's section per ring, a little smoothed round and down (its folds under the bust are jagged).
  const dressAt = y => { const s = section(dress.position, dress.index, y); return angles.map(a => ray(s, AXIS, a)); };
  let raw = [dressAt(Y0 - .004), ...heights.map(dressAt)];
  raw = raw.map(row => row.map((r, k) => Number.isNaN(r) ? row.find(v => !Number.isNaN(v)) : r));
  const smooth = raw.map((row, i) => row.map((r, k) => {
    const around = (row[(k + AROUND - 1) % AROUND] + 2 * r + row[(k + 1) % AROUND]) / 4;
    return i === 0 || i === raw.length - 1 ? around : (raw[i - 1][k] + 2 * around + raw[i + 1][k]) / 4;
  }));
  // How far the body lies inside the dress: at the top as far as the skin's ring, below GAP.
  const topR = angles.map(a => atAngle(topRing.map(t => ({ angle: t.angle, p: [t.r] })), a)[0]);
  const rings = [];
  heights.forEach((y, i) => {
    const fade = smoothstep(0, .06, Y0 - y);
    rings.push(angles.map((a, k) => {
      const gap = (smooth[0][k] - topR[k]) * (1 - fade) + GAP * fade, r = smooth[i + 1][k] - gap;
      const p = [AXIS[0] + r * Math.sin(a), y, AXIS[1] + r * Math.cos(a)];
      return addPoint(p, null);
    }));
  });
  zipper(topIds, rings[0], topRing.map(t => wrap(t.angle)), angles, faces, 0);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < AROUND; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % AROUND], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % AROUND];
    faces.push([a, b, d, 0], [a, d, c, 0]);
  }

  // ---------- crotch: a path on the middle plane from the back of the hip ring under to its front ----------
  const hips = rings.at(-1), back = hips[AROUND / 2], front = hips[0], zB = position[back][2], zF = position[front][2];
  const PATH = 9, crotch = [];
  for (let j = 1; j <= PATH; j++) {
    const phi = Math.PI + Math.PI * j / (PATH + 1), c = Math.cos(phi), s = Math.sin(phi), pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    crotch.push(addPoint([0, JUNCTION + (JUNCTION - CROTCH) * pow(s, .75), (zB + zF) / 2 + (zF - zB) / 2 * pow(c, .8)], null));
  }

  // ---------- legs: from each half of the hip ring and the crotch path down to the thigh's ring ----------
  const seams = [top.copies.map((c, i) => ({ skin: c, torso: topIds[topRing.findIndex(t => t.i === i)] }))];
  const legAxis = {};
  for (const leg of legs) {
    const side = Math.sign(centre(leg.points)[0]), axis = legAxis[side] = [centre(leg.points)[0], centre(leg.points)[2]];
    const phiOf = p => wrap(Math.atan2(p[0] - axis[0], p[2] - axis[1]));
    // Top: the hip ring's half on this side and the crotch path.
    const half = side > 0 ? hips.slice(0, AROUND / 2 + 1) : [...hips.slice(AROUND / 2), hips[0]];
    const above = rings.at(-2);
    // Directions down the torso at its hip ring. On the path: under the body sideways (both legs leave it level,
    // in opposite directions, so the body runs smoothly round under it instead of folding into a crease); towards
    // its front more and more down and forwards, as the front of the hips goes on into the thighs.
    const downOf = id => {
      const k = hips.indexOf(id);
      if (k >= 0) return unit(sub(position[id], position[above[k]]));
      const front = smoothstep(.5, .85, (crotch.indexOf(id) + 1) / (PATH + 1));
      return unit(add(scale([side, -.15, 0], 1 - front), scale([side * .45, -1, .35], front)));
    };
    const tops = [...half, ...crotch].map(id => ({ id, angle: phiOf(position[id]), p: position[id], down: downOf(id) })).sort((a, b) => a.angle - b.angle);
    // Bottom: the thigh's ring, and the thigh's direction there (from the skin 3 cm further down).
    const legPoints = [];
    for (let i = 0; i < skin.position.length / 3; i++) { const q = vec(skin.position, i); if (Math.sign(q[0]) === side && Math.abs(q[0]) < .26 && q[1] < .9 && q[1] > .7) legPoints.push(q); }
    const bottoms = leg.points.map((p, i) => {
      const angle = phiOf(p);
      let best = null, gap = Infinity;
      for (const q of legPoints) {
        const dy = p[1] - q[1], da = Math.abs(((phiOf(q) - angle + 3 * Math.PI) % TAU) - Math.PI);
        if (dy < .015 || dy > .05 || da > .25) continue;
        const score = Math.abs(dy - .03) + .05 * da;
        if (score < gap) { gap = score; best = q; }
      }
      return { angle, p, down: best ? unit(sub(best, p)) : [0, -1, 0], w: weightOf(leg.copies[i]), id: addPoint(p, weightOf(leg.copies[i])) };
    });
    seams.push(leg.copies.map((c, i) => ({ skin: c, torso: bottoms[i].id })));
    bottoms.sort((a, b) => a.angle - b.angle);
    // The cheek of the bottom rounds under: the curve leaves the hips far (A) and meets the thigh short (B).
    const legRings = [], phis = Array.from({ length: LEG_AROUND }, (_, k) => k * TAU / LEG_AROUND);
    for (let j = 1; j < LEG_RINGS; j++) {
      const t = j / LEG_RINGS;
      legRings.push(phis.map(phi => {
        const P0 = atAngle(tops, phi), P3 = atAngle(bottoms, phi), T0 = unit(atAngle(tops, phi, "down")), T1 = unit(atAngle(bottoms, phi, "down"));
        const d = len(sub(P3, P0)), backness = smoothstep(.2, .9, -Math.cos(phi)), A = (.55 + .3 * backness) * d, B = (.4 - .15 * backness) * d;
        const P1 = add(P0, scale(T0, A)), P2 = sub(P3, scale(T1, B)), u = 1 - t;
        const p = add(add(scale(P0, u * u * u), scale(P1, 3 * u * u * t)), add(scale(P2, 3 * u * t * t), scale(P3, t * t * t)));
        return addPoint(p, { from: nearestByAngle(tops, phi).id, to: nearestByAngle(bottoms, phi).w, t: smoothstep(0, 1, t) });
      }));
    }
    zipper(tops.map(t => t.id), legRings[0], tops.map(t => t.angle), phis, faces, side);
    for (let j = 0; j + 1 < legRings.length; j++) for (let k = 0; k < LEG_AROUND; k++) {
      const a = legRings[j][k], b = legRings[j][(k + 1) % LEG_AROUND], c = legRings[j + 1][k], d = legRings[j + 1][(k + 1) % LEG_AROUND];
      faces.push([a, b, d, side], [a, d, c, side]);
    }
    zipper(legRings.at(-1), bottoms.map(b => b.id), phis, bottoms.map(b => b.angle), faces, side);
  }

  // ---------- weights ----------
  // Torso rings and the crotch path from the dress (the top ring and the thighs' rings are the skin's own).
  for (let i = 0; i < position.length; i++) if (weights[i] === null) weights[i] = fromDress(position[i]);

  for (let i = 0; i < position.length; i++) if (!(weights[i] instanceof Map)) weights[i] = blend(weights[weights[i].from], weights[i].to, weights[i].t);
  // Under the breasts the torso's first rings take the skin ring's weights, fading out over 6 cm.
  const topWeights = topRing.map(t => ({ angle: t.angle, w: weightOf(top.copies[t.i]) }));
  rings.forEach((ring, i) => {
    const t = smoothstep(0, .06, Y0 - heights[i]);
    if (t >= 1) return;
    ring.forEach((id, k) => {
      weights[id] = blend(nearestByAngle(topWeights, angles[k]).w, weights[id], t);
    });
  });

  // ---------- orientation and smoothing ----------
  // Faces turn outwards: all alike (each edge runs one way in one face, the other way in its neighbour), and
  // outwards as most of them say, weighted by how clearly they face away from the torso's or their leg's axis
  // (under the bottom and between the legs they face down, and the axes say little).
  const tris = [];
  for (const [a, b, c, tag] of faces) if (a !== b && b !== c && a !== c) tris.push({ v: [a, b, c], tag });
  const outwards = ({ v: [a, b, c], tag }) => {
    const u = sub(position[b], position[a]), v = sub(position[c], position[a]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const mid = scale(add(add(position[a], position[b]), position[c]), 1 / 3), axis = tag ? legAxis[tag] : AXIS, o = [mid[0] - axis[0], 0, mid[2] - axis[1]];
    return (n[0] * o[0] + n[2] * o[2]) / ((len(n) * len(o)) || 1);
  };
  const byEdge = new Map(), edgeKey = (a, b) => a < b ? `${a},${b}` : `${b},${a}`;
  tris.forEach((t, i) => t.v.forEach((a, k) => { const key = edgeKey(a, t.v[(k + 1) % 3]); (byEdge.get(key) ?? byEdge.set(key, []).get(key)).push(i); }));
  const done = new Uint8Array(tris.length);
  for (let seed = 0; seed < tris.length; seed++) {
    if (done[seed]) continue;
    const part = [seed], queue = [seed];
    done[seed] = 1;
    while (queue.length) {
      const t = tris[queue.pop()];
      t.v.forEach((a, k) => {
        const b = t.v[(k + 1) % 3];
        for (const j of byEdge.get(edgeKey(a, b))) {
          if (done[j]) continue;
          const w = tris[j].v, runsAlike = w.some((x, m) => x === a && w[(m + 1) % 3] === b);
          if (runsAlike) tris[j].v = [w[0], w[2], w[1]];
          done[j] = 1; part.push(j); queue.push(j);
        }
      });
    }
    if (part.reduce((sum, i) => sum + outwards(tris[i]), 0) < 0) for (const i of part) { const w = tris[i].v; tris[i].v = [w[0], w[2], w[1]]; }
  }
  const index = tris.flatMap(t => t.v);
  // A light smoothing of the inner points (the seam rings stay): kinks where torso and legs meet even out.
  const fixed = new Set([...topIds, ...seams.slice(1).flatMap(s => s.map(e => e.torso))]);
  const neighbours = position.map(() => new Set());
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { neighbours[index[t + k]].add(index[t + (k + 1) % 3]); neighbours[index[t + (k + 1) % 3]].add(index[t + k]); }
  // Taubin: a step towards the neighbours, one back (no shrinking).
  for (const f of [.35, -.37, .35, -.37, .35, -.37]) {
    const moved = position.map((p, i) => {
      if (fixed.has(i) || !neighbours[i].size) return p;
      const m = [...neighbours[i]].reduce((s, j) => add(s, position[j]), [0, 0, 0]).map(v => v / neighbours[i].size);
      return lerp(p, m, f);
    });
    moved.forEach((p, i) => { position[i] = p; });
  }

  // ---------- normals ----------
  const normal = position.map(() => [0, 0, 0]);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]], u = sub(position[b], position[a]), v = sub(position[c], position[a]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) normal[i] = add(normal[i], f);
  }
  // At the seams both sides share one normal (the mean of the skin's and the body's).
  for (const seam of seams) for (const { skin: copies, torso } of seam) {
    const shared = unit(add(unit(normal[torso]), unit(vec(skin.normal, copies[0]))));
    normal[torso] = shared;
    for (const c of copies) skin.normal.set(shared, 3 * c);
  }

  // Texture: the skin's palette cell, whose shade the skin varies a little (u); at the seams the skin's own, between them blended.
  const seamUv = seams.map(seam => seam.map(({ skin: copies, torso }) => ({ p: position[torso], u: skin.uv[2 * copies[0]], v: skin.uv[2 * copies[0] + 1] })));
  const uvs = position.flatMap(p => {
    let su = 0, sv = 0, total = 0;
    for (const ring of seamUv) {
      let best = null, gap = Infinity;
      for (const e of ring) { const d = len(sub(e.p, p)); if (d < gap) { gap = d; best = e; } }
      const f = 1 / (gap + 1e-4) ** 2; su += best.u * f; sv += best.v * f; total += f;
    }
    return [su / total, sv / total];
  });

  return {
    name: "Torso", material: skin.material, mesh: "Torso",
    position: Float64Array.from(position.flat()), normal: Float64Array.from(normal.map(unit).flat()),
    uv: Float32Array.from(uvs), index, weights
  };
}

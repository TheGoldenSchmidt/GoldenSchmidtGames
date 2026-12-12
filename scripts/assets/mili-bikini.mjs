/**
 * Mili's bikini (build-mili.mjs), cut from her body: each part is the region of the skin or of the body under the
 * dress (mili-body.mjs) where a field is positive, cut smoothly along its zero line, lifted a few millimetres off
 * the body along its normals, with a hem (a thin tube) round its edge. Weights and the breasts' swing come from
 * the body beneath, so it moves with her.
 *
 * - top: two triangles on the breasts (in each breast's own frame), a band round the chest under them, a strap
 *   from each triangle's tip round the neck;
 * - bottom: front and back in one, from a low waistline down, the leg openings rising from the crotch to the
 *   hips (higher over the cheeks of the bottom).
 */
import { smoothstep } from "./sdf-model.mjs";

const vec = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];
const sub = (a, b) => a.map((v, k) => v - b[k]), add = (a, b) => a.map((v, k) => v + b[k]), scale = (a, f) => a.map(v => v * f);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(...a), unit = a => scale(a, 1 / (len(a) || 1)), lerp = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const mix = (a, b, t) => { const w = new Map(); for (const [k, v] of a) w.set(k, (w.get(k) ?? 0) + v * (1 - t)); for (const [k, v] of b) w.set(k, (w.get(k) ?? 0) + v * t); return w; };

/**
 * Pieces as one surface: points at the same place (UV seams, the seams between skin and body) become one, with
 * the mean of their normals and the weights of the first; `keep(weights)` false marks a point off the body.
 */
export function welded(pieces, keep = () => true) {
  const points = [], index = [], ids = new Map();
  for (const piece of pieces) {
    const own = [];
    for (let i = 0; i < piece.position.length / 3; i++) {
      const p = vec(piece.position, i), key = p.map(v => Math.round(v * 2e4)).join();
      if (!ids.has(key)) { ids.set(key, points.length); points.push({ p, n: [0, 0, 0], w: piece.weights[i], on: true }); }
      const q = points[ids.get(key)];
      q.n = add(q.n, vec(piece.normal, i)); q.on &&= keep(piece.weights[i]);
      own.push(ids.get(key));
    }
    for (const i of piece.index) index.push(own[i]);
  }
  for (const q of points) q.n = unit(q.n);
  return { points, index };
}

/**
 * The part of a welded surface where `field(p, point)` > 0, cut along its zero line (shared cut points keep it
 * whole), moved `lift` along the normals. Returns points (p, n, w; `cut` on the line) and triangles, and the
 * cut's loops in order.
 */
export function clip(surface, field, lift) {
  const source = surface.points, values = source.map(q => field(q.p, q));
  const points = [], index = [], own = new Map(), cuts = new Map(), edgeOf = new Map();
  const keep = i => { if (!own.has(i)) { own.set(i, points.length); points.push({ p: source[i].p, n: source[i].n, w: source[i].w }); } return own.get(i); };
  const cut = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!cuts.has(key)) {
      const t = values[a] / (values[a] - values[b]);
      cuts.set(key, points.length);
      points.push({ p: lerp(source[a].p, source[b].p, t), n: unit(lerp(source[a].n, source[b].n, t)), w: mix(source[a].w, source[b].w, t), cut: true });
    }
    return cuts.get(key);
  };
  for (let t = 0; t < surface.index.length; t += 3) {
    const tri = [surface.index[t], surface.index[t + 1], surface.index[t + 2]], inside = tri.map(i => values[i] > 0), count = inside.filter(Boolean).length;
    if (count === 0) continue;
    if (count === 3) { index.push(...tri.map(keep)); continue; }
    // Rotate so the odd corner comes first.
    const odd = count === 1 ? inside.indexOf(true) : inside.indexOf(false), [a, b, c] = [tri[odd], tri[(odd + 1) % 3], tri[(odd + 2) % 3]];
    const ab = cut(a, b), ac = cut(a, c);
    if (count === 1) { index.push(keep(a), ab, ac); edgeOf.set(ab, ac); }
    else { index.push(ab, keep(b), keep(c), ab, keep(c), ac); edgeOf.set(ac, ab); }
  }
  for (const q of points) q.p = add(q.p, scale(q.n, lift));
  // The cut's loops, in order (each cut point leads to the next round the kept part).
  const loops = [], seen = new Set();
  for (const start of edgeOf.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let at = start; at !== undefined && !seen.has(at); at = edgeOf.get(at)) { seen.add(at); loop.push(at); }
    if (loop.length > 2) loops.push(loop);
  }
  return { points, index, loops };
}

/**
 * Softer shading over a hollow the fabric still follows: normals near `centre` (fully within `radius`, fading
 * over as much again) take the mean of their neighbourhood's (Gaussian, `sigma`).
 */
function soften(piece, centre, radius, sigma) {
  const pts = piece.points;
  const next = pts.map(q => {
    const d = len(sub(q.p, centre)), w = 1 - smoothstep(radius, 2 * radius, d);
    if (w <= 0) return q.n;
    let sum = [0, 0, 0];
    for (const o of pts) { const e = len(sub(o.p, q.p)); if (e < 3 * sigma) sum = add(sum, scale(o.n, Math.exp(-e * e / (2 * sigma * sigma)))); }
    return unit(lerp(q.n, unit(sum), w));
  });
  pts.forEach((q, i) => { q.n = next[i]; });
}

/** A smooth closed or open curve through points: Chaikin's corner cutting, then evenly resampled every `step`. */
function smoothCurve(points, closed, step, rounds = 3) {
  let pts = points;
  for (let r = 0; r < rounds; r++) {
    const out = closed ? [] : [pts[0]];
    for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push(lerp(a, b, .25), lerp(a, b, .75));
    }
    if (!closed) out.push(pts.at(-1));
    pts = out;
  }
  const lengths = [0];
  for (let i = 1; i < pts.length + (closed ? 1 : 0); i++) lengths.push(lengths[i - 1] + len(sub(pts[i % pts.length], pts[i - 1])));
  const total = lengths.at(-1), count = Math.max(closed ? 3 : 2, Math.round(total / step)), out = [];
  for (let k = 0, j = 0; k < count + (closed ? 0 : 1); k++) {
    const s = k * total / count;
    while (j < lengths.length - 2 && lengths[j + 1] < s) j++;
    const t = (s - lengths[j]) / ((lengths[j + 1] - lengths[j]) || 1);
    out.push(lerp(pts[j % pts.length], pts[(j + 1) % pts.length], Math.min(1, Math.max(0, t))));
  }
  return out;
}

/**
 * A tube of `radius` along a curve (`closed` or with flat ends), its ring at each point turned by the body's
 * normal there (`normalAt`), weights from `weightsAt`. `rise` lifts it off what it lies on (so it sits on the
 * fabric's edge instead of sinking into the body); `arc` < 1 makes it a ridge (that part of the ring round the
 * top, `sides` faces) where its underside would never show.
 */
function tube(curve, closed, radius, sides, normalAt, weightsAt, part, { rise = 0, arc = 1 } = {}) {
  const n = curve.length, base = part.position.length, ring = arc < 1 ? sides + 1 : sides;
  for (let i = 0; i < n; i++) {
    const tangent = unit(sub(curve[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], curve[closed ? (i + n - 1) % n : Math.max(0, i - 1)]));
    const up = unit(sub(normalAt(curve[i]), scale(tangent, dot(normalAt(curve[i]), tangent)))), side = cross(tangent, up), w = weightsAt(curve[i]);
    const centre = add(curve[i], scale(up, rise));
    for (let k = 0; k < ring; k++) {
      const a = arc < 1 ? Math.PI * arc * (2 * k / sides - 1) : 2 * Math.PI * k / sides, dir = add(scale(up, Math.cos(a)), scale(side, Math.sin(a)));
      part.position.push(add(centre, scale(dir, radius))); part.normal.push(dir); part.weights.push(w);
    }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < sides; k++) {
    const next = arc < 1 ? k + 1 : (k + 1) % sides;
    const a = base + i * ring + k, b = base + i * ring + next, c = base + ((i + 1) % n) * ring + k, d = base + ((i + 1) % n) * ring + next;
    part.index.push(a, c, b, b, c, d);
  }
}

/** The body's points for what is laid on it: a smooth projection onto it, its normal and weights there. */
function surface(body) {
  const points = body.points.filter(q => q.on);
  const cell = .02, cells = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  points.forEach((q, i) => { const k = key(...q.p.map(v => Math.floor(v / cell))); (cells.get(k) ?? cells.set(k, []).get(k)).push(i); });
  const around = (p, count) => {
    const c = p.map(v => Math.floor(v / cell));
    for (let r = 1; r < 6; r++) {
      const found = [];
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) for (const i of cells.get(key(c[0] + a, c[1] + b, c[2] + d)) ?? []) found.push([len(sub(points[i].p, p)), points[i]]);
      found.sort((x, y) => x[0] - y[0]);
      if (found.length >= count && found[count - 1][0] < r * cell) return found.slice(0, count);
    }
    throw new Error("Bikini: kein Körperpunkt in der Nähe");
  };
  /** The body under a point: the mean of the nearest points' tangent planes (weighted by nearness) and normals. */
  const foot = p => {
    let sum = [0, 0, 0], n = [0, 0, 0], total = 0;
    for (const [d, q] of around(p, 6)) { const f = 1 / (d * d + 1e-6); sum = add(sum, scale(sub(p, scale(q.n, dot(sub(p, q.p), q.n))), f)); n = add(n, scale(q.n, f)); total += f; }
    return { p: scale(sum, 1 / total), n: unit(n) };
  };
  const onto = (p, lift) => { const f = foot(p); return add(f.p, scale(f.n, lift)); };
  /** Weights of the body there, blended like `foot` (the nearest point's alone would step from point to point when she moves). */
  const weightsAt = p => {
    const w = new Map();
    let total = 0;
    for (const [d, q] of around(p, 6)) { const f = 1 / (d * d + 1e-6); total += f; for (const [bone, v] of q.w) w.set(bone, (w.get(bone) ?? 0) + v * f); }
    for (const [bone, v] of w) w.set(bone, v / total);
    return w;
  };
  return { foot, onto, weightsAt };
}

/** The nearest point of a closed polyline. */
function nearestOn(line, p) {
  let best = line[0], gap = Infinity;
  for (let k = 0; k < line.length; k++) {
    const a = line[k], b = line[(k + 1) % line.length], e = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), e) / (dot(e, e) || 1))), q = add(a, scale(e, t)), d = len(sub(p, q));
    if (d < gap) { gap = d; best = q; }
  }
  return best;
}

/** The weights along a closed edge of points (p, w) at its nearest place to `p`. */
function edgeWeights(edge, p) {
  let best = edge[0].w, gap = Infinity;
  for (let k = 0; k < edge.length; k++) {
    const a = edge[k], b = edge[(k + 1) % edge.length], e = sub(b.p, a.p), t = Math.max(0, Math.min(1, dot(sub(p, a.p), e) / (dot(e, e) || 1))), d = len(sub(p, add(a.p, scale(e, t))));
    if (d < gap) { gap = d; best = mix(a.w, b.w, t); }
  }
  return best;
}

/** Signed distance to a triangle in 2D (negative inside). */
function triangleDistance(p, [a, b, c]) {
  const orient = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  let best = Infinity, inside = true;
  for (const [e0, e1] of [[a, b], [b, c], [c, a]]) {
    const ex = e1[0] - e0[0], ey = e1[1] - e0[1], px = p[0] - e0[0], py = p[1] - e0[1];
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey)));
    best = Math.min(best, Math.hypot(px - ex * t, py - ey * t));
    if (orient * (ex * py - ey * px) < 0) inside = false;
  }
  return inside ? -best : best;
}

/**
 * The bikini's pieces. `skin`, `torso`: body pieces after shaping (Codex' bone names); `frames`: per breast
 * { apex, axis, up } (side 1 her left); `uv`: its spot in the palette (the dress's cell, so its colours apply);
 * `onBody(weights)`: false for points that move with the arms.
 */
export function buildBikini({ skin, torso, frames, uv, onBody, LIFT = .003, HEM = .0022 }) {
  const chest = welded([skin], onBody), all = welded([skin, torso], onBody), body = surface(all);
  const parts = [];
  const part = name => { const p = { name, position: [], normal: [], weights: [], index: [] }; parts.push(p); return p; };
  /** A smooth line along the body: `rounds` times each point half way to its neighbours' mean, then onto the body. */
  const smoothOn = (curve, closed, rounds, lift) => {
    let c = curve;
    for (let r = 0; r < rounds; r++) c = c.map((p, k) => (!closed && (k === 0 || k === c.length - 1)) ? p : lerp(p, scale(add(c[(k + c.length - 1) % c.length], c[(k + 1) % c.length]), .5), .5));
    return c.map(p => body.onto(p, lift));
  };
  /**
   * A cut part as a piece: each edge (not slivers a few millimetres round where a cut barely touches the body)
   * along a smooth line, its points moved onto it, with a hem (a thin tube) there. The hem takes the weights of
   * the fabric's edge under it (between its two nearest points), so the two move as one.
   */
  const finish = (name, piece, lift) => {
    const length = loop => loop.reduce((s, i, k) => s + len(sub(piece.points[i].p, piece.points[loop[(k + 1) % loop.length]].p)), 0);
    const hems = [];
    for (const loop of piece.loops.filter(l => length(l) > .03)) {
      const line = smoothOn(smoothCurve(loop.map(i => piece.points[i].p), true, .004, 2), true, 8, lift);
      for (const i of loop) piece.points[i].p = nearestOn(line, piece.points[i].p);
      hems.push({ line, edge: loop.map(i => piece.points[i]) });
    }
    const p = part(name);
    for (const q of piece.points) { p.position.push(q.p); p.normal.push(q.n); p.weights.push(q.w); }
    p.index.push(...piece.index);
    for (const { line, edge } of hems) tube(smoothCurve(line, true, .01, 0), true, HEM, 3, q => body.foot(q).n, q => edgeWeights(edge, q), p, { rise: HEM * .6, arc: .6 });
  };

  // ---------- top: a triangle on each breast ----------
  const cupTips = {};
  for (const [S, side] of [["L", 1], ["R", -1]]) {
    const { apex, axis, up } = frames[S], out = scale(unit(cross(up, axis)), side);
    // Corners in the breast's frame (out, up from its front, metres): the tip above it a little inwards, the base under it.
    const shape = [[-.012, .088], [-.078, -.07], [.088, -.064]];
    const chart = p => { const d = sub(p, apex); return [dot(d, out), dot(d, up)]; };
    // Inside the triangle and in front of a plane 4.5 cm behind the breast's front (signed distances, metres).
    const field = (p, q) => (q.on ? Math.min(-triangleDistance(chart(p), shape), dot(sub(p, apex), axis) + .045) : -1);
    // Fabric stretched over the breast: its shading smooth, without the skin's small dents.
    const cup = clip(chest, field, LIFT);
    soften(cup, apex, .2, .015);
    finish(`Cup${S}`, cup, LIFT);
    cupTips[S] = add(add(apex, scale(out, shape[0][0])), scale(up, shape[0][1]));
  }

  // ---------- band under the breasts, round the chest (over the seam of skin and body) ----------
  const BAND = { y: 1.214, half: .0075 };
  finish("Band", clip(all, (p, q) => (q.on ? BAND.half - Math.abs(p[1] - BAND.y) : -1), LIFT * .8), LIFT * .8);

  // ---------- straps: from each triangle's tip over the chest round the neck ----------
  for (const [S, side] of [["L", 1], ["R", -1]]) {
    const guide = [cupTips[S], [side * .072, 1.40, .095], [side * .066, 1.455, .045], [side * .058, 1.485, -.01], [side * .03, 1.49, -.045], [0, 1.49, -.055]];
    const curve = smoothOn(smoothCurve(guide.map((p, k) => k === 0 ? p : body.onto(p, LIFT)), false, .008, 3).map(p => body.onto(p, LIFT + .0015)), false, 20, LIFT + .0015);
    tube(curve, false, .0028, 5, p => body.foot(p).n, body.weightsAt, part(`Strap${S}`));
  }

  // ---------- bottom ----------
  // Waistline low on the hips (lower in front); leg openings round each thigh, high at the hip, low at the crotch,
  // over the cheeks of the bottom higher than in front. Stretched over the body (no cleft, no crease).
  const legAxis = { 1: [.107, -.011], [-1]: [-.107, -.012] };
  const waist = p => { const th = Math.atan2(p[0], p[2] + .02); return .944 - .016 * Math.cos(th) + .006 * (1 - Math.cos(2 * th)) / 2 - p[1]; };
  const opening = (p, side) => {
    const [cx, cz] = legAxis[side], phi = Math.atan2((p[0] - cx) * side, p[2] - cz); // 0 front, +π/2 outwards, −π/2 inwards
    const outwards = (1 + Math.sin(phi)) / 2, backwards = (1 - Math.cos(phi)) / 2;
    const y = .846 + (.912 - .846) * outwards ** 1.2 + .018 * backwards * 4 * outwards * (1 - outwards);
    return p[1] - y;
  };
  // Between the legs a strip up to 5.6 cm wide under the body, from the front panel to the back (not down the
  // thighs, which nearly touch there).
  const gusset = p => Math.min(.028 - Math.abs(p[0]), p[1] - .832);
  const bottom = clip(all, (p, q) => (q.on ? Math.min(waist(p), Math.max(gusset(p), Math.min(opening(p, 1), opening(p, -1)))) : -1), LIFT * .85);
  soften(bottom, [0, .85, .045], .035, .025);
  finish("Bottom", bottom, LIFT * .85);

  // One piece: positions, normals, weights, triangles; texture spot as given.
  const piece = { name: "Bikini", material: "Bikini", mesh: "Bikini", position: [], normal: [], weights: [], index: [] };
  for (const p of parts) {
    const base = piece.position.length;
    piece.position.push(...p.position); piece.normal.push(...p.normal); piece.weights.push(...p.weights);
    piece.index.push(...p.index.map(i => i + base));
  }
  return {
    ...piece, position: Float64Array.from(piece.position.flat()), normal: Float64Array.from(piece.normal.flat()),
    uv: Float32Array.from(piece.position.flatMap(() => uv)), color: undefined
  };
}

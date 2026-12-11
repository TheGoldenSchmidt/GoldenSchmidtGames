/**
 * Hairstyles of "hot Mili (Claude)" on Codex' head (build-mili.mjs), each written to a file of its own and bound
 * to the same bones: long loose waves with a deep part on her right, dark at the roots and caramel towards the
 * ends (as in the picture), the same in honey blond, a chin-length bob (kurz) and the long waves with a fringe
 * (Pony).
 *
 * Built like game hair: a cap over the scalp (tiled strands, its edge frayed by vertex alpha along the hairline)
 * and alpha-tested sheets with drawn strands through neighbouring strands, in three layers. Each strand runs over
 * the scalp away from the part, leaves the head where the skull turns under, then hangs in soft waves in front
 * of the shoulders or behind them, kept clear of head, neck, shoulders and chest. Colour per vertex (balayage by
 * the length from the root), the textures are grey; lit as round hair (normals mostly outwards).
 * Weights: the head, blending below the jaw into the spine (as at the body's nearest point).
 * Light like Codex' file: wide sheets with few rows, so body and long hair stay below 45 000 triangles.
 *
 * Positions are Mili's (bind pose after the reshape, metres; +x her left, +z forward).
 */
import { PNG } from "pngjs";
import { smoothstep, clamp } from "./sdf-model.mjs";

const DEG = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, f) => [a[0] * f, a[1] * f, a[2] * f], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => scale(a, 1 / (len(a) || 1));
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const vec = (arr, i) => [arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]];
const lerpTable = (table, x) => {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (x <= table[i][0]) { const [x0, y0] = table[i - 1], [x1, y1] = table[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return table[table.length - 1][1];
};

/** Deterministic random numbers in [0, 1) (mulberry32). */
function random(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- colours (sRGB; vertex colours are linear) ----------
const linear = c => c.map(v => { const s = v / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; });
/** Mean of the strand textures (linear grey): vertex colours divide by it, so hair shows its colour on average. */
const TEXTURE_MEAN = .66;
const PALETTES = {
  // Dark brown roots, caramel from the cheeks down, lighter strands framing the face.
  brown: { root: [72, 46, 31], mid: [110, 70, 44], end: [156, 104, 64], light: [188, 136, 86] },
  // Honey blond with slightly darker roots, pale golden ends (warm: the stage's green ground light turns paler
  // yellows olive).
  blond: { root: [128, 86, 50], mid: [196, 138, 76], end: [226, 172, 104], light: [242, 198, 140] }
};
/** Tint of the sheen (glancing light on hair takes its colour; white made the dark brown look grey). */
const SHEEN = { brown: [1, .78, .56], blond: [1, .9, .72] };
/** Colour by the length from the root (m), `light` 0…1 towards the lighter strands. */
function hairColour(palette, along, light = 0) {
  const p = PALETTES[palette], c = along < .12 ? p.root : along < .24 ? mix(p.root, p.mid, smoothstep(.12, .24, along)) : mix(p.mid, p.end, smoothstep(.24, .44, along));
  return mix(c, p.light, light * smoothstep(.14, .34, along));
}

// ---------- head ----------
/** Centre of the skull, inside the head. */
const C = [0, 1.655, -.006];
const direction = (az, el) => [Math.cos(el * DEG) * Math.sin(az * DEG), Math.sin(el * DEG), Math.cos(el * DEG) * Math.cos(az * DEG)];
const anglesOf = d => [Math.atan2(d[0], d[2]) / DEG, Math.atan2(d[1], Math.hypot(d[0], d[2])) / DEG];
/** Spherical interpolation between two directions. */
function slerp(a, b, t) {
  const c = clamp(dot(a, b), -1, 1), w = Math.acos(c);
  if (w < 1e-5) return a;
  const s = Math.sin(w);
  return unit(add(scale(a, Math.sin((1 - t) * w) / s), scale(b, Math.sin(t * w) / s)));
}

/**
 * The scalp as seen from C: distance to the head's surface (nearest hit) for directions every 2°, so
 * `point(d, lift)` lies on the skull (not on the ears, which sit outside it) and `normal(d)` is its normal.
 */
function scalpOf(head) {
  const P = head.position, I = head.index, STEP = 2, EMIN = -70, NA = 180, NE = (90 - EMIN) / STEP + 1;
  const bins = Array.from({ length: NA * NE }, () => []);
  for (let t = 0; t < I.length; t += 3) {
    const ang = [I[t], I[t + 1], I[t + 2]].map(i => anglesOf(sub(vec(P, i), C)));
    const e0 = Math.min(...ang.map(a => a[1])), e1 = Math.max(...ang.map(a => a[1]));
    if (e1 < EMIN - 4) continue;
    let az = ang.map(a => a[0]);
    if (Math.max(...az) - Math.min(...az) > 180) az = az.map(a => a < 0 ? a + 360 : a);
    const [a0, a1] = e1 > 80 ? [-180, 180] : [Math.min(...az), Math.max(...az)];
    const ei0 = Math.max(0, Math.floor((e0 - EMIN) / STEP) - 1), ei1 = Math.min(NE - 1, Math.ceil((e1 - EMIN) / STEP) + 1);
    for (let a = Math.floor(a0 / STEP) - 1; a <= Math.ceil(a1 / STEP) + 1; a++) {
      const ai = ((a + NA / 2) % NA + NA) % NA;
      for (let ei = ei0; ei <= ei1; ei++) bins[ei * NA + ai].push(t);
    }
  }
  const r = new Float64Array(NA * NE).fill(NaN);
  for (let ei = 0; ei < NE; ei++) for (let ai = 0; ai < NA; ai++) {
    const d = direction(-180 + ai * STEP, EMIN + ei * STEP);
    let best = Infinity;
    for (const t of bins[ei * NA + ai]) {
      const a = vec(P, I[t]), e1 = sub(vec(P, I[t + 1]), a), e2 = sub(vec(P, I[t + 2]), a);
      const h = cross(d, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(C, a), u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = dot(d, q) / det;
      if (v < 0 || u + v > 1) continue;
      const dist = dot(e2, q) / det;
      if (dist > .01 && dist < best) best = dist;
    }
    if (best < Infinity) r[ei * NA + ai] = best;
  }
  // Holes (eyes, mouth, the neck's opening): from their neighbours.
  for (let pass = 0; pass < 400; pass++) {
    let open = 0;
    for (let ei = 0; ei < NE; ei++) for (let ai = 0; ai < NA; ai++) {
      if (!Number.isNaN(r[ei * NA + ai])) continue;
      let sum = 0, n = 0;
      for (const [da, de] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const e = ei + de; if (e < 0 || e >= NE) continue;
        const v = r[e * NA + (ai + da + NA) % NA]; if (!Number.isNaN(v)) { sum += v; n++; }
      }
      if (n >= 2) r[ei * NA + ai] = sum / n; else open++;
    }
    if (!open) break;
  }
  const at = (az, el) => {
    const x = ((az + 180) / STEP % NA + NA) % NA, y = clamp((el - EMIN) / STEP, 0, NE - 1.0001);
    const a0 = Math.floor(x), e0 = Math.floor(y), fa = x - a0, fe = y - e0, a1 = (a0 + 1) % NA;
    const g = (a, e) => r[e * NA + a];
    return (g(a0, e0) * (1 - fa) + g(a1, e0) * fa) * (1 - fe) + (g(a0, e0 + 1) * (1 - fa) + g(a1, e0 + 1) * fa) * fe;
  };
  const point = (d, lift = 0) => { const [az, el] = anglesOf(d); return add(C, scale(d, at(az, el) + lift)); };
  const normal = d => {
    const [az, el] = anglesOf(d);
    if (el > 84) return d;
    const p = point(d), pa = point(direction(az + 1.5, el)), pe = point(direction(az, el + 1.5));
    const n = unit(cross(sub(pe, p), sub(pa, p)));
    return dot(n, d) < 0 ? scale(n, -1) : n;
  };
  return { point, normal };
}

/** Elevation (°, from C) of the hairline by azimuth: forehead, temples, sideburn, over the ear, nape. */
const HAIRLINE = [[0, 36], [28, 34], [50, 28], [64, 18], [74, 2], [80, -2], [85, 22], [100, 27], [110, 18], [120, -6], [140, -26], [165, -34], [180, -36]];
const hairline = az => lerpTable(HAIRLINE, Math.abs(az));

// ---------- body ----------
/**
 * The surface hair keeps clear of: head, skin and dress without the arms (they swing through where hair
 * hangs), as points with normals in 2 cm cells. `push(p, gap)` moves p out to `gap` above it.
 */
function bodyOf(pieces, weightsOf) {
  const points = [], normals = [], owners = [];
  for (const piece of pieces) {
    const n = piece.position.length / 3;
    for (let i = 0; i < n; i++) {
      const w = weightsOf(piece, i);
      let arm = 0, total = 0;
      for (const [bone, v] of w) { total += v; if (/Arm|Hand|Thumb|Fingers/.test(bone)) arm += v; }
      if (arm > .4 * total) continue;
      points.push(vec(piece.position, i)); normals.push(vec(piece.normal, i)); owners.push([piece, i]);
    }
  }
  const CELL = .02, cells = new Map(), key = (a, b, c) => `${a},${b},${c}`;
  points.forEach((p, i) => { const k = key(...p.map(v => Math.floor(v / CELL))); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
  const nearest = (p, radius = .05) => {
    let best = -1, d2 = radius * radius;
    const r = Math.ceil(radius / CELL), c = p.map(v => Math.floor(v / CELL));
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let e = -r; e <= r; e++) for (const i of cells.get(key(c[0] + a, c[1] + b, c[2] + e)) ?? []) {
      const q = points[i], dd = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
      if (dd < d2) { d2 = dd; best = i; }
    }
    return best;
  };
  const push = (p, gap) => {
    for (let k = 0; k < 3; k++) {
      const i = nearest(p);
      if (i < 0) return p;
      const d = dot(sub(p, points[i]), normals[i]);
      if (d >= gap) return p;
      p = add(p, scale(normals[i], gap - d));
    }
    return p;
  };
  return { push, nearest, points, normals, owners };
}

/**
 * The ears stand out of the skull: hair that hangs past them goes over them (`gap` beyond their outer edge,
 * blending out round them). The hoops below them may show through.
 */
function earGuard(p, gap) {
  const ax = Math.abs(p[0]);
  if (ax < .05) return p;
  const w = smoothstep(1.575, 1.6, p[1]) * (1 - smoothstep(1.695, 1.72, p[1])) * smoothstep(-.07, -.042, p[2]) * (1 - smoothstep(.03, .055, p[2]));
  const need = (.097 + gap) * w;
  return ax < need ? [Math.sign(p[0]) * need, p[1], p[2]] : p;
}
const overEar = d => { const [az, el] = anglesOf(d); return Math.abs(az) > 76 && Math.abs(az) < 118 && el < 28; };

// ---------- strands ----------
/**
 * A strand: root on the scalp, over it towards `target` (a direction from C) while the skull carries it (its
 * normal still points up), then hanging down to `end` (height), pulled `bias` (forward +1, back −1) round the
 * shoulders, `gap` clear of the body, in waves. Returns points with their outward direction and where they are.
 */
function strand(head, body, s) {
  const pts = [];
  // Over the scalp.
  const STEPS = 40;
  let leftAt = STEPS;
  for (let k = 0; k <= STEPS; k++) {
    const t = k / STEPS, d = slerp(s.root, s.target, t), n = head.normal(d);
    const lift = (s.lift[0] + (s.lift[1] - s.lift[0]) * (1 - (1 - t) ** 2.5)) * (s.liftScale ?? 1);
    pts.push({ p: head.point(d, lift), out: n, scalp: true });
    if (!s.stayOn && k > 2 && (n[1] < s.leaveAt || overEar(d))) { leftAt = k; break; }
  }
  if (s.stayOn || s.end === undefined) return finish(pts, s);
  // Hanging: grows from where it left, bending towards its fall, pushed out of the body.
  const DS = .012;
  let p = pts[pts.length - 1].p, dir = unit(sub(p, pts[Math.max(0, pts.length - 4)].p));
  const leave = p[1];
  for (let k = 0; k < 120 && p[1] > s.end; k++) {
    const below = leave - p[1];
    // Towards the front of the shoulders (or behind them) before reaching them, then down the chest or back.
    const pull = .55 * smoothstep(1.64, 1.54, p[1]) * (1 - .8 * smoothstep(1.42, 1.34, p[1])) + .25 * smoothstep(1.5, 1.45, p[1]) * (1 - smoothstep(1.4, 1.34, p[1]));
    const outward = unit([p[0], 0, p[2] - C[2]]);
    const fall = unit(add(add([0, -1, 0], [0, 0, s.bias * ((s.pull ?? 1) * pull + .08)]), scale(outward, s.spread * (1 - smoothstep(0, .1, below)) + .05)));
    dir = unit(add(scale(dir, s.stiff), scale(fall, 1 - s.stiff)));
    let next = add(p, scale(dir, DS));
    next = earGuard(body.push(next, s.gap), s.gap);
    dir = unit(sub(next, p)); p = next;
    pts.push({ p, out: outward, scalp: false });
  }
  // Waves: across the strand (sideways round the body) and in depth, growing from where it left the head.
  const phase0 = s.phase;
  let drop = 0;
  for (let i = leftAt + 1; i < pts.length; i++) {
    drop += len(sub(pts[i].p, pts[i - 1].p));
    const a = smoothstep(.03, .14, drop) * s.wave, ph = drop / s.waveLength * 2 * Math.PI + phase0;
    const out = pts[i].out, side = unit(cross([0, 1, 0], out));
    pts[i].p = earGuard(body.push(add(pts[i].p, add(scale(side, a * Math.sin(ph)), scale(out, .45 * a * Math.cos(ph)))), s.gap * .8), s.gap * .8);
  }
  // Smooth (the ends stay).
  for (let pass = 0; pass < 3; pass++) for (let i = leftAt + 1; i < pts.length - 1; i++) pts[i].p = earGuard(body.push(scale(add(add(pts[i - 1].p, scale(pts[i].p, 2)), pts[i + 1].p), .25), s.gap * .8), s.gap * .8);
  return finish(pts, s);
}

/**
 * Arc length along the strand and resampled points: every SCALP_STEP over the scalp (its curve is gentle), then
 * every `rowStep` (a quarter of a wave): the waves keep their shape with few rows, hence few triangles.
 */
const SCALP_STEP = .035;
function finish(raw, s) {
  const arc = [0];
  for (let i = 1; i < raw.length; i++) arc.push(arc[i - 1] + len(sub(raw[i].p, raw[i - 1].p)));
  const total = arc[arc.length - 1], out = [];
  let at = 0, i = 0;
  while (true) {
    while (i < raw.length - 2 && arc[i + 1] < at) i++;
    const f = clamp((at - arc[i]) / ((arc[i + 1] - arc[i]) || 1), 0, 1), a = raw[i], b = raw[i + 1] ?? raw[i];
    out.push({ p: mix(a.p, b.p, f), out: unit(mix(a.out, b.out, f)), scalp: f < .5 ? a.scalp : b.scalp, along: at });
    if (at >= total) break;
    at = Math.min(total, at + (out[out.length - 1].scalp ? SCALP_STEP : s.rowStep ?? .026));
  }
  const leaveAlong = Math.max(0, ...out.filter(q => q.scalp).map(q => q.along));
  return { ...s, points: out, length: total, leaveAlong };
}

// ---------- sheets ----------
/**
 * The strand texture: its upper part one wide strip of hair (STRIP_WIDTH of hair across), its lower part the
 * fringe's (dense to uneven ends); both tile across, roots at the top.
 */
const STRIP_V = [.002, .664], FRINGE_V = [.669, .997], STRIP_WIDTH = .3;
/** Linear RGBA for a vertex; bright colours scale down as a whole (clipping one channel would turn blond green). */
function colourOf(palette, along, shade, light, alpha = 1) {
  const c = linear(hairColour(palette, along, light)).map(v => v * shade * (.8 + .2 * smoothstep(0, .06, along)) / TEXTURE_MEAN), top = Math.max(1, ...c);
  return [...c.map(v => v / top), alpha];
}

/** A point at `t` (0 root … 1 tip) of a strand's length. */
function sampleAt(st, t) {
  const target = t * st.length, pts = st.points;
  let i = 0;
  while (i < pts.length - 2 && pts[i + 1].along < target) i++;
  const a = pts[i], b = pts[i + 1] ?? a, f = clamp((target - a.along) / ((b.along - a.along) || 1), 0, 1);
  return { p: mix(a.p, b.p, f), out: unit(mix(a.out, b.out, f)), scalp: f < .5 ? a.scalp : b.scalp, along: target };
}

/**
 * A sheet through neighbouring strands (a lock of hair): their curves as its columns, rows at the same share
 * of each strand's length, both sides reaching a third of the way past the outer strands with frayed edges
 * (vertex alpha). Texture: the wide strip (or the fringe's), u by the distance across.
 */
function sheet(strands, palette, out, weigh, { offset, shade, light = [], fringe, alongShift = 0 }) {
  const [V0, V1] = fringe ? FRINGE_V : STRIP_V;
  const M = Math.max(...strands.map(st => st.points.length)), ts = Array.from({ length: M }, (_, i) => i / (M - 1));
  let cols = strands.map(st => ts.map(t => sampleAt(st, t)));
  const extend = (a, b) => a.map((q, i) => ({ ...q, p: add(add(q.p, scale(sub(q.p, b[i].p), .28)), scale(q.out, -.005)), edge: true }));
  const lights = [light[0] ?? 0, ...strands.map((_, c) => light[c] ?? 0), light[strands.length - 1] ?? 0];
  cols = [extend(cols[0], cols[1]), ...cols, extend(cols[cols.length - 1], cols[cols.length - 2])];
  const mid = Math.floor(M * .55), u = [0];
  for (let c = 1; c < cols.length; c++) u.push(u[c - 1] + len(sub(cols[c][mid].p, cols[c - 1][mid].p)) / STRIP_WIDTH);
  const span = Math.min(1, u[u.length - 1]), u0 = offset * (1 - span), squeeze = span / (u[u.length - 1] || 1);
  const C_ = cols.length, base = out.position.length / 3, P = (c, i) => cols[clamp(c, 0, C_ - 1)][clamp(i, 0, M - 1)].p;
  for (let c = 0; c < C_; c++) for (let i = 0; i < M; i++) {
    const q = cols[c][i];
    // Lit as round hair: mostly outwards from the head and body, the sheet's own bend (the waves) mixed in. A
    // sheet standing edge-on (between an inner and an outer strand) would otherwise turn dark.
    let n = unit(cross(sub(P(c + 1, i), P(c - 1, i)), sub(P(c, i + 1), P(c, i - 1))));
    if (dot(n, q.out) < 0) n = scale(n, -1);
    n = unit(add(scale(n, .6), q.out));
    out.position.push(...q.p); out.normal.push(...n);
    out.uv.push(u0 + u[c] * squeeze, V0 + (V1 - V0) * ts[i]);
    out.color.push(...colourOf(palette, q.along + alongShift, shade, lights[c], q.edge ? .4 : 1));
    out.weights.push(weigh(q.p, q.scalp));
  }
  // Each quad turns its front outwards (a sheet may twist round a shoulder).
  for (let c = 0; c < C_ - 1; c++) for (let i = 0; i < M - 1; i++) {
    const a = base + c * M + i, b = a + M, o = add(add(cols[c][i].out, cols[c + 1][i].out), add(cols[c][i + 1].out, cols[c + 1][i + 1].out));
    if (dot(cross(sub(P(c + 1, i), P(c, i)), sub(P(c, i + 1), P(c, i))), o) >= 0) out.index.push(a, b, a + 1, b, b + 1, a + 1);
    else out.index.push(a, a + 1, b, b, a + 1, b + 1);
  }
}

// ---------- textures ----------
/**
 * Drawn strands, grey with alpha (alpha-tested), and their normals (round across each strand), 1024 × 384: the
 * strip above (one dense sheet of hair), the fringe's below; roots at the top of each. Transparent texels take
 * the mean grey, so filtering keeps no dark rims.
 */
function strandAtlas() {
  const W = 1024, H = 384, grey = new Float32Array(W * H), alpha = new Float32Array(W * H), across = new Float32Array(W * H), rnd = random(1804);
  const draw = (x0, x1, y0, y1, kind) => {
    const width = x1 - x0, height = y1 - y0;
    for (let s = 0; s < kind.count; s++) {
      const centre = x0 + rnd() * width;
      const half = kind.half[0] + rnd() * (kind.half[1] - kind.half[0]), start = rnd() * .03, end = kind.ragged ? .8 + rnd() * .2 : kind.minEnd + (1 - kind.minEnd) * Math.sqrt(rnd());
      const lum = .58 + .42 * rnd() ** .7, opacity = kind.opacity[0] + (kind.opacity[1] - kind.opacity[0]) * rnd();
      const drift = (rnd() - .5) * 12, wob = .4 + rnd() * 1.6, freq = 1 + rnd() * 3, phase = rnd() * 6.3;
      for (let y = Math.floor(y0 + start * height); y < Math.min(y1, y0 + end * height); y++) {
        const t = ((y - y0) / height - start) / (end - start), cx = centre + drift * t + wob * Math.sin(freq * t * 6.283 + phase);
        // Tips thin out; the fringe's stay full almost to their (uneven) ends, or it would look short.
        const hw = half * (1 - (kind.ragged ? .5 : .85) * smoothstep(kind.ragged ? .85 : .6, 1, t)), a = opacity * (1 - (kind.ragged ? .3 : .6) * smoothstep(kind.ragged ? .9 : .75, 1, t)), round = Math.max(hw + .5, .7);
        for (let xx = Math.floor(cx - hw - 1); xx <= Math.ceil(cx + hw + 1); xx++) {
          const x = x0 + ((xx - x0) % width + width) % width, cover = clamp(hw + .5 - Math.abs(xx + .5 - cx), 0, 1) * a;
          if (cover <= 0) continue;
          const k = y * W + x, A = alpha[k], na = cover + A * (1 - cover), keep = A * (1 - cover) / na;
          grey[k] = (lum * cover) / na + grey[k] * keep; alpha[k] = na;
          across[k] = clamp((xx + .5 - cx) / round, -.9, .9) * cover / na + across[k] * keep;
        }
      }
    }
  };
  draw(0, W, 0, 256, { count: 3400, minEnd: .5, opacity: [.3, 1], half: [.32, .82] });
  // The fringe is seen with fewer texels across it: thicker strands, or they would vanish with the mipmaps.
  draw(0, W, 256, H, { count: 2600, opacity: [.65, 1], half: [.8, 1.6], ragged: true });
  const normals = new PNG({ width: W, height: H });
  for (let k = 0; k < W * H; k++) {
    const nx = across[k] * clamp(alpha[k] * 1.5, 0, 1), nz = Math.sqrt(1 - nx * nx);
    normals.data.set([Math.round((nx * .5 + .5) * 255), 128, Math.round((nz * .5 + .5) * 255), 255], 4 * k);
  }
  return { colour: greyPng(W, H, grey, alpha, W), normal: PNG.sync.write(normals, { colorType: 2 }) };
}

/** Tileable dense strands for the cap (128 × 256), alpha .55–1 (the edge frays where vertex alpha falls). */
function capTile() {
  const W = 128, H = 256, grey = new Float32Array(W * H), alpha = new Float32Array(W * H), rnd = random(1904);
  for (let s = 0; s < 260; s++) {
    const cx0 = rnd() * W, y0 = rnd() * H, length = H * (.5 + .5 * rnd()), half = .6 + .8 * rnd(), lum = .7 + .3 * rnd(), a = .55 + .45 * rnd(), drift = (rnd() - .5) * 8;
    for (let yy = 0; yy < length; yy++) {
      const y = Math.floor(y0 + yy) % H, cx = cx0 + drift * yy / length;
      for (let xx = Math.floor(cx - half - 1); xx <= Math.ceil(cx + half + 1); xx++) {
        const x = (xx % W + W) % W, cover = clamp(half + .5 - Math.abs(xx + .5 - cx), 0, 1) * a;
        if (cover <= 0) continue;
        const k = y * W + x, A = alpha[k], na = cover + A * (1 - cover);
        grey[k] = (lum * cover + grey[k] * A * (1 - cover)) / na; alpha[k] = na;
      }
    }
  }
  for (let k = 0; k < W * H; k++) alpha[k] = .45 + .55 * clamp(alpha[k], 0, 1);
  return greyPng(W, H, grey, alpha, W);
}

function greyPng(W, H, grey, alpha, column) {
  const png = new PNG({ width: W, height: H });
  for (let c = 0; c < W / column; c++) {
    let sum = 0, weight = 0;
    for (let y = 0; y < H; y++) for (let x = c * column; x < (c + 1) * column; x++) { const k = y * W + x; sum += grey[k] * alpha[k]; weight += alpha[k]; }
    const mean = weight ? sum / weight : .85;
    for (let y = 0; y < H; y++) for (let x = c * column; x < (c + 1) * column; x++) {
      const k = y * W + x, a = clamp(alpha[k], 0, 1), g = a > 0 ? grey[k] * a + mean * (1 - a) : mean;
      png.data.set([Math.round(g * 255), Math.round(g * 255), Math.round(g * 255), Math.round(a * 255)], 4 * k);
    }
  }
  return PNG.sync.write(png, { colorType: 4 });
}

// ---------- styles ----------
export const HAIRSTYLES = [
  { id: "original", palette: "brown", cut: "long" },
  { id: "blond", palette: "blond", cut: "long" },
  { id: "kurz", palette: "brown", cut: "lob" },
  { id: "pony", palette: "brown", cut: "long", fringe: true }
];
let textures = null;
for (const style of HAIRSTYLES) Object.defineProperty(style, "embed", {
  enumerable: true,
  get() {
    if (!textures) {
      const atlas = strandAtlas();
      textures = { Hair_Strands: { mimeType: "image/png", bytes: atlas.colour }, Hair_Strands_Normal: { mimeType: "image/png", bytes: atlas.normal }, Hair_Cap: { mimeType: "image/png", bytes: capTile() } };
    }
    const material = (name, image, cutoff, normal) => ({
      name, alphaMode: "MASK", alphaCutoff: cutoff, doubleSided: true,
      pbrMetallicRoughness: { baseColorTexture: { image }, metallicFactor: 0, roughnessFactor: .6 },
      ...normal ? { normalTexture: { image: normal, scale: .7 } } : {},
      extensions: { KHR_materials_specular: { specularFactor: .3, specularColorFactor: SHEEN[this.palette] } }
    });
    return {
      images: textures,
      materials: { Hair: material("Hair", "Hair_Strands", .38, "Hair_Strands_Normal"), "Hair cap": material("Hair cap", "Hair_Cap", .42) },
      sampler: { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
      extensionsUsed: ["KHR_materials_specular"]
    };
  }
});

/** Direction of the part's line at `lambda` (° over the head from the forehead, 90 on top, ~122 the crown). */
const PART_X = -.3;
const partAt = lambda => unit([PART_X, Math.sin(lambda * DEG), Math.cos(lambda * DEG)]);
const towards = (az, el) => direction(az, el);

/**
 * The strands of a style, in groups of neighbours that become sheets (`sheet`) or single cards. Sides: from the
 * part down each side (her left carries more, from a deep part on her right), split where they go in front of
 * the shoulders or behind; back: from the crown round the back of the head; under: from the nape (fills
 * beneath); fringe: from the front of the head forward over the forehead to the brows. Three layers each:
 * under (rooted lower, darker), middle, top (from the part, lifted most).
 */
/** Strands per sheet; neighbouring sheets share one. Wider sheets need fewer frayed edges, hence fewer triangles. */
const WINDOW = 6;
function groupsOf(style) {
  const rnd = random(style.cut === "lob" ? 77 : 41), groups = [];
  const long = style.cut === "long";
  const end = front => long ? (front ? 1.285 : 1.245) + (rnd() - .5) * .035 : (front ? 1.448 : 1.462) + (rnd() - .5) * .012;
  const wave = long ? .019 : .01, waveLength = long ? .13 : .085, rowStep = waveLength / 4;
  const partFrom = style.fringe ? 62 : 40;
  // Under (rooted lower, darker), middle, top. Their waves run in step, so the layers stay parallel and never cut
  // through each other; at the face the lower ones start further back, under the top one.
  const LAYERS = [
    { from: .28, lift: [.003, .01], gap: .008, shade: .8, behind: 9 },
    { from: .1, lift: [.005, .018], gap: .013, shade: .9, behind: 4 },
    { from: 0, lift: [.003, .026], gap: .018, shade: 1, behind: 0 }
  ];
  const sheetGroup = (strands, layer, extra = {}) => ({ strands, window: WINDOW, step: WINDOW - 1, shade: LAYERS[layer].shade, ...extra });
  // Sides: her right (−x) from the near part, her left (+x) over the top of the head.
  for (const side of [1, -1]) {
    // Behind the ears they follow the skull down like the back (no step where they meet it).
    const targets = side > 0 ? [[40, 70, 16], [55, 82, 12], [72, 96, 10], [90, 110, 4], [108, 126, -8], [122, 140, -16]] : [[40, -72, 12], [55, -84, 10], [72, -96, 10], [90, -112, 2], [108, -130, -10], [122, -142, -18]];
    const count = side > 0 ? 15 : 12;
    LAYERS.forEach((L, layer) => {
      const front = [], back = [];
      for (let i = 0; i < count; i++) {
        const lambda = partFrom + L.behind + (122 - partFrom - L.behind) * i / (count - 1);
        const az = lerpTable(targets.map(t => [t[0], t[1]]), lambda), el = lerpTable(targets.map(t => [t[0], t[2]]), lambda);
        const isFront = side > 0 ? lambda < 62 : lambda < 95;
        const target = towards(az + (rnd() - .5) * 4, el), root = slerp(partAt(lambda + (rnd() - .5) * 2), target, L.from);
        (isFront ? front : back).push({
          root, target, lift: L.lift, liftScale: i === 0 ? .45 : i === 1 ? .75 : .92 + .16 * rnd(), leaveAt: .16, end: end(isFront), bias: isFront ? 1 : -1,
          pull: isFront ? 1 : .6, spread: .35, stiff: .76,
          gap: L.gap, wave, waveLength, rowStep, phase: az * DEG * 1.2, light: layer === 2 && lambda < 52 ? .8 : 0
        });
      }
      // Over the scalp the front locks reach the first of the back ones (a copy that falls in front), so no seam
      // shows where they part at the shoulder.
      if (front.length && back.length) front.push({ ...back[0], bias: 1, end: end(true), light: front[front.length - 1].light });
      for (const list of [front, back]) if (list.length > 1) groups.push(sheetGroup(list, layer, { light: list.map(q => q.light) }));
    });
  }
  // Back: from the crown, round the back of the head.
  const crown = partAt(122);
  LAYERS.forEach((L, layer) => {
    const list = [];
    for (let i = 0; i < 15; i++) {
      const az = 118 + (360 - 236) * i / 14, a = az > 180 ? az - 360 : az, target = towards(a + (rnd() - .5) * 4, -22);
      list.push({
        root: slerp(crown, target, L.from), target, lift: L.lift, liftScale: .92 + .16 * rnd(), leaveAt: .16, end: end(false),
        bias: -1, pull: .25, spread: .2, stiff: .72, gap: L.gap, wave, waveLength, rowStep, phase: a * DEG * 1.2
      });
    }
    groups.push(sheetGroup(list, layer));
  });
  // Under: from the nape, beneath the rest.
  const under = [];
  for (let i = 0; i < 11; i++) {
    const a = 112 + (360 - 224) * i / 10, az = a > 180 ? a - 360 : a, el = hairline(az) + 5;
    under.push({
      root: towards(az, el), target: towards(az, el - 12), lift: [.002, .003], leaveAt: .5, end: end(false) + .02, bias: -1, pull: .2, spread: .1,
      stiff: .7, gap: .004, wave: wave * .6, waveLength, rowStep, phase: az * DEG * 1.2
    });
  }
  groups.push({ strands: under, window: WINDOW, step: WINDOW - 1, shade: .74 });
  // Fringe: a sheet lying on the forehead, ending above the brows.
  if (style.fringe) {
    const list = [];
    for (let i = 0; i < 11; i++) {
      const x = (i / 10 - .5) * 2, lambda = 50 + 6 * rnd();
      list.push({ root: unit([x * .4, Math.sin(lambda * DEG), Math.cos(lambda * DEG)]), target: towards(x * 44, 13 + 6 * x * x + (rnd() - .5) * 1.5), lift: [.008, .015], stayOn: true });
    }
    // Its colour as a little further from the roots (all of it would be root-dark).
    groups.push({ strands: list, window: 4, step: 3, shade: 1, fringe: true, alongShift: .1 });
  }
  return groups;
}

/** Weights along a strand: the head over the scalp, then into the body's spine (as its nearest point) below the jaw. */
function weighter(body, weightsOf) {
  // The spine only: shoulders swing out with a punch and the breasts bounce, hair on them would fly off.
  const ALLOWED = /^(Neck|UpperChest|Chest|Spine)$/;
  return (p, scalp) => {
    if (scalp || p[1] > 1.56) return new Map([["Head", 1]]);
    const share = smoothstep(1.56, 1.46, p[1]), w = new Map([["Head", 1 - share]]);
    const j = body.nearest(p, .12);
    let picked = new Map();
    if (j >= 0) {
      const [piece, k] = body.owners[j];
      if (piece.name !== "Head_Skin") for (const [bone, v] of weightsOf(piece, k)) if (ALLOWED.test(bone)) picked.set(bone, (picked.get(bone) ?? 0) + v);
    }
    const sum = [...picked.values()].reduce((a, b) => a + b, 0);
    if (!sum) picked = new Map([["UpperChest", 1]]);
    for (const [bone, v] of picked) w.set(bone, (w.get(bone) ?? 0) + share * v / (sum || 1));
    return w;
  };
}

/**
 * The style's pieces for build-mili.mjs (skinned there by bone name): cards and cap, with positions, normals,
 * UVs, linear RGBA colours and weights per vertex.
 */
export function hairPieces(style, { head, skin, dress, weights }) {
  const scalp = scalpOf(head), body = bodyOf([head, skin, dress], weights), weigh = weighter(body, weights);
  const hair = { name: "Hair_Locks", material: "Hair", position: [], normal: [], uv: [], color: [], index: [], weights: [] };
  const rnd = random(5);
  for (const group of groupsOf(style)) {
    const built = group.strands.map(s => strand(scalp, body, s));
    for (let k = 0; k + 1 < built.length; k += group.step) {
      const part = built.slice(k, k + group.window);
      sheet(part, style.palette, hair, weigh, { offset: rnd(), shade: group.shade * (.92 + .16 * rnd()), light: group.light?.slice(k, k + group.window), fringe: group.fringe, alongShift: group.alongShift });
      if (k + group.window >= built.length) break;
    }
  }
  return [capOf(scalp, style.palette), hair].map(p => ({ ...p, colorSize: 4 }));
}

/**
 * The cap: the scalp inside the hairline, 2 mm above it, in rows that follow the hairline (from 4° below it up to
 * the top), so its edge is smooth; it frays (vertex alpha) into the skin.
 */
function capOf(scalp, palette) {
  const out = { name: "Hair_Cap", material: "Hair cap", position: [], normal: [], uv: [], color: [], index: [], weights: [] };
  const AZ = 10, ROWS = 16, TOP = 86, NA = 360 / AZ, rows = [];
  const root = colourOf(palette, 0, 1, 0).slice(0, 3);
  for (let r = 0; r <= ROWS; r++) {
    const row = [];
    for (let a = 0; a < NA; a++) {
      const az = -180 + a * AZ, edge = hairline(az), from = edge - 4, el = from + (TOP - from) * (r / ROWS) ** 1.15;
      const d = direction(az, el);
      row.push(out.position.length / 3);
      out.position.push(...scalp.point(d, .002)); out.normal.push(...scalp.normal(d));
      out.uv.push(az * Math.cos(el * DEG) / 9, -el / 5);
      out.color.push(...root, smoothstep(edge - 3, edge + 7, el)); out.weights.push(new Map([["Head", 1]]));
    }
    rows.push(row);
  }
  for (let r = 0; r < ROWS; r++) for (let a = 0; a < NA; a++) {
    const i = rows[r][a], j = rows[r][(a + 1) % NA], k = rows[r + 1][a], l = rows[r + 1][(a + 1) % NA];
    out.index.push(i, j, k, j, l, k);
  }
  // Top: a fan to the pole.
  const top = rows[ROWS], pole = out.position.length / 3;
  out.position.push(...scalp.point([0, 1, 0], .002)); out.normal.push(0, 1, 0); out.uv.push(0, -18); out.color.push(...root, 1); out.weights.push(new Map([["Head", 1]]));
  for (let a = 0; a < NA; a++) out.index.push(top[a], top[(a + 1) % NA], pole);
  return out;
}

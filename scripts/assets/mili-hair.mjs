/**
 * Hair of "hot Mili (Claude)" after the reference picture: long, loose waves with a centre part,
 * dark at the roots, caramel towards the ends. Built from locks (flat sweeps): each starts at the
 * part, lies on the head going down its side (around the front-back axis, as hair falls from a
 * centre part), then hangs in waves, in front of or behind the shoulder, down to the bust.
 *
 * Positions are Mili's (bind pose after the reshape, metres). `surface(p, lift)` moves a point
 * onto the body (plus lift) and returns its normal there; `clear(p, lift)` moves a point out of
 * the body only where it is closer than `lift`.
 */
import { clamp, smoothstep, spline, noise3 } from "./sdf-model.mjs";

const TAU = Math.PI * 2;
/** Head: centre of the ellipse sections around the front-back axis, their half width and height by z. */
const HEAD = { y: 1.665, rx: z => .083 - .25 * Math.max(0, z - .02) ** 2 / .03, ry: z => .125 - .4 * (z + .01) ** 2 };

/**
 * One side's locks (x > 0; the right side mirrors with its own choices): front → back position
 * on the part, whether it hangs in front of the shoulder, its width and tone.
 */
function locksOf(side) {
  const out = [];
  const front = side > 0 ? .03 : -.03; // her right (−x) lets more hair fall to the front
  const parts = [.078, .06, .042, .024, .006, -.012, -.03, -.048, -.066, -.084, -.1];
  parts.forEach((z, j) => {
    // Lighter strands framing the face (balayage), mixed tones behind.
    const tone = j < 2 ? 2 : (j * 7 + (side > 0 ? 1 : 4)) % 3;
    out.push({ z, inFront: z > front, j, width: .021 + .004 * Math.sin(j * 2.3), tone });
  });
  return out;
}

/**
 * Control points of a lock: out from under the cap on the upper side of the head (around the
 * front-back axis, as hair falls from a centre part), over the ear, then hanging.
 */
function controlPoints(lock, side) {
  const pts = [], { z } = lock, rx = HEAD.rx(z);
  // Front locks sweep back over the temples (the face stays free).
  const back = .012 + .05 * smoothstep(.0, .08, z);
  for (const deg of [46, 62]) {
    const a = deg / 360 * TAU, zz = z - back * (deg / 98) ** 1.5;
    pts.push([side * HEAD.rx(zz) * Math.sin(a), HEAD.y + HEAD.ry(zz) * Math.cos(a), zz]);
  }
  const zz = z - back;
  pts.push([side * (HEAD.rx(zz) + .016), HEAD.y + .022, zz], [side * (HEAD.rx(zz) + .028), HEAD.y - .032, zz]);
  // Hanging: spread a little outwards below the jaw, over the shoulder to the front or the back.
  const k = lock.j / 10, spread = .014 * Math.sin(lock.j * 1.7), zs = pts[pts.length - 1][2];
  if (lock.inFront) {
    const zf = .04 + .05 * (1 - k);
    pts.push([side * (rx + .03), 1.56, zs + .01], [side * (.115 + spread), 1.485, zf], [side * (.13 + spread), 1.4, zf + .035], [side * (.138 + spread), 1.31, zf + .05], [side * (.14 + spread), 1.235, zf + .045]);
  } else {
    const zb = -.075 - .04 * k;
    pts.push([side * (rx + .028), 1.56, zs - .012], [side * (.105 + spread), 1.485, zb], [side * (.115 + spread), 1.4, zb - .03], [side * (.12 + spread), 1.31, zb - .04], [side * (.12 + spread), 1.245, zb - .035]);
  }
  return pts;
}

/** Locks down the back of the head from the crown, hanging between the shoulder blades. */
function backLocks() {
  const out = [];
  for (const x of [-.06, -.036, -.012, .012, .036, .06]) {
    const s = Math.sign(x), j = Math.round((x + .06) / .024);
    out.push({
      j, width: .026, tone: j % 3,
      points: [[x * .9, 1.72, -.125], [x, 1.66, -.135], [x * 1.1, 1.6, -.13], [x * 1.15, 1.53, -.115], [x * 1.25, 1.45, -.122], [x * 1.3, 1.36, -.135], [x * 1.3, 1.27, -.135]].map(([a, b, c]) => [a + s * .004, b, c])
    });
  }
  return out;
}

/**
 * The locks as paths ready to sweep: points, up vectors (away from the head), widths along the
 * path, tone. Waves: big S-curves from the jaw down, in step from lock to lock.
 */
export function hairPaths({ surface, clear }) {
  const locks = [];
  for (const side of [1, -1]) for (const lock of locksOf(side)) locks.push({ ...lock, side, points: controlPoints(lock, side) });
  for (const lock of backLocks()) locks.push({ ...lock, side: Math.sign(lock.points[0][0]) || 1, back: true });
  return locks.map(lock => {
    const raw = spline(lock.points, 10), n = raw.length;
    // Arc length along the path (root 0 … tip 1).
    const len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(...raw[i].map((v, k) => v - raw[i - 1][k])));
    const total = len[n - 1];
    const path = [], ups = [];
    raw.forEach((p, i) => {
      const t = len[i] / total, hang = smoothstep(1.6, 1.5, p[1]);
      // Waves in the hanging part: sideways (x) and a little in depth.
      const phase = (1.62 - p[1]) / .105 * TAU + (lock.back ? 1.3 : 0) + .35 * lock.j;
      const q = [p[0] + hang * .016 * Math.sin(phase) * (1 + .2 * noise3(lock.j, 3, 0)), p[1], p[2] + hang * .008 * Math.cos(phase)];
      // On the head (above the ears) the lock comes out from under the cap; below, it only keeps clear.
      const onHead = p[1] > 1.6 && Math.atan2(Math.abs(p[0]), p[1] - HEAD.y) < (lock.back ? 1.9 : 1.1);
      if (onHead) { const s = surface(q, .003 + .005 * smoothstep(.75, 1.1, Math.atan2(Math.abs(p[0]), p[1] - HEAD.y))); path.push(s.p); ups.push(s.n); }
      else {
        const c = clear(q, .012);
        path.push(c);
        const out = [c[0], 0, c[2] + .015], l = Math.hypot(out[0], out[2]) || 1;
        ups.push([out[0] / l, 0, out[2] / l]);
      }
    });
    // Smooth the snapped path a little (keeps the ends), then samples every STEP along it.
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < n - 1; i++) for (let k = 0; k < 3; k++) path[i][k] = (path[i - 1][k] + 2 * path[i][k] + path[i + 1][k]) / 4;
    const arc = [0]; for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(...path[i].map((v, k) => v - path[i - 1][k])));
    const STEP = .017, count = Math.max(3, Math.round(arc[n - 1] / STEP) + 1), P = [], U = [], A = [];
    for (let m = 0, i = 0; m < count; m++) {
      const s = arc[n - 1] * m / (count - 1);
      while (i < n - 2 && arc[i + 1] < s) i++;
      const f = clamp((s - arc[i]) / (arc[i + 1] - arc[i] || 1), 0, 1);
      P.push(path[i].map((v, k) => v + (path[i + 1][k] - v) * f)); U.push(ups[i].map((v, k) => v + (ups[i + 1][k] - v) * f)); A.push(s / arc[n - 1]);
    }
    const width = i => lock.width * (.55 + .45 * smoothstep(0, .12, A[i])) * (1 - .7 * smoothstep(.75, 1, A[i]));
    // Flat on the head, fuller where they hang.
    const thick = i => (lock.back ? .0026 : .0032) + .0024 * smoothstep(1.62, 1.54, P[i][1]);
    return { path: P, ups: U, width, along: A, tone: lock.tone, thick };
  });
}

/**
 * Mesh of a lock: a flat elliptic section (`sides` corners) along the path, the width across the
 * head's surface, the thickness along `ups`. UVs: u across the lock (0 at its edges, 1 on top and
 * below, so the section closes without a seam), v along it (root 0 … tip 1). Closed at the tip.
 */
export function lockMesh({ path, ups, width, along, thick }, sides = 6) {
  const position = [], normal = [], uv = [], index = [], n = path.length;
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    let t = b.map((v, k) => v - a[k]); const tl = Math.hypot(...t) || 1; t = t.map(v => v / tl);
    let u = ups[i]; const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = u.map((v, k) => v - d * t[k]);
    const ul = Math.hypot(...u) || 1; u = u.map(v => v / ul);
    const s = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    const w = width(i), h = thick(i) * (1 - .5 * smoothstep(.7, 1, along[i]));
    for (let c = 0; c < sides; c++) {
      const ang = c / sides * TAU, ca = Math.cos(ang), sa = Math.sin(ang);
      position.push(...[0, 1, 2].map(k => path[i][k] + s[k] * ca * w + u[k] * sa * h));
      const nx = ca / w, ny = sa / h, nl = Math.hypot(nx, ny);
      normal.push(...[0, 1, 2].map(k => (s[k] * nx + u[k] * ny) / nl));
      uv.push(Math.abs(c / sides - .5) * 2, along[i]);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let c = 0; c < sides; c++) {
    const a = i * sides + c, b = i * sides + (c + 1) % sides;
    index.push(a, b + sides, b, a, a + sides, b + sides);
  }
  // Tip: one point a little beyond the last ring.
  const last = path[n - 1], prev = path[n - 2], tip = last.map((v, k) => v + (v - prev[k]) * .6), centre = position.length / 3;
  const dir = tip.map((v, k) => v - last[k]), dl = Math.hypot(...dir) || 1;
  position.push(...tip); normal.push(...dir.map(v => v / dl)); uv.push(.5, 1);
  for (let c = 0; c < sides; c++) index.push((n - 1) * sides + c, centre, (n - 1) * sides + (c + 1) % sides);
  return { position, normal, uv, index };
}

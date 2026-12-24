/**
 * A small toolkit to model figures from signed distance functions (SDF) in a build script:
 * shapes and smooth booleans, meshing with surface nets, swept tubes and ribbons, and a
 * palette PNG writer. Used by scripts/assets/build-max-claude.mjs. Units are metres,
 * Y up, the figure faces +Z and its left side is +X.
 */
import { deflateSync } from "node:zlib";

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Polynomial smooth minimum; `k` is the blend radius in metres. */
export const smin = (a, b, k) => {
  if (k <= 0) return Math.min(a, b);
  const h = clamp(.5 + .5 * (b - a) / k, 0, 1);
  return mix(b, a, h) - k * h * (1 - h);
};
export const smax = (a, b, k) => -smin(-a, -b, k);

// ---------- shapes: (x, y, z) => signed distance ----------

export const sphere = ([cx, cy, cz], r) => (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;

/** Ellipsoid (approximate distance, exact sign). */
export const ellipsoid = ([cx, cy, cz], [rx, ry, rz]) => (x, y, z) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / rx, py / ry, pz / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};

/** Cone with round ends between `a` (radius r1) and `b` (radius r2). */
export function roundCone(a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = px * bx + py * by + pz * bz, u = t - l2;
    const qx = px * l2 - bx * t, qy = py * l2 - by * t, qz = pz * l2 - bz * t;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = t * t * l2, z2 = u * u * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(u) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(t) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + t * rr) * il2 - r1;
  };
}

/** Smooth chain of round cones through `points` with a radius per point. */
export function tube(points, radii, k = 0) {
  const parts = [];
  for (let i = 0; i < points.length - 1; i++) parts.push(roundCone(points[i], points[i + 1], radii[i], radii[i + 1]));
  return union(k, ...parts);
}

/** Box with rounded edges, centred at `c`, half sizes `h`, in the frame of the rotation `rot` (3×3 rows: local axes). */
export function roundBox(c, [hx, hy, hz], r, rot = IDENTITY) {
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const lx = Math.abs(rot[0] * px + rot[1] * py + rot[2] * pz) - hx + r;
    const ly = Math.abs(rot[3] * px + rot[4] * py + rot[5] * pz) - hy + r;
    const lz = Math.abs(rot[6] * px + rot[7] * py + rot[8] * pz) - hz + r;
    return Math.hypot(Math.max(lx, 0), Math.max(ly, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, ly, lz), 0) - r;
  };
}
export const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Rows of a rotation: about Z by `z`, then Y by `y`, then X by `x` (radians); local → world is the transpose. */
export function frame(x = 0, y = 0, z = 0) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  // world = Rx·Ry·Rz·local; rows of its transpose are the local axes in world space.
  const m = [cy * cz, -cy * sz, sy, sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy, -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy];
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

/** Torus around the local Y axis of `rot`, centred at `c`. */
export function torus(c, R, r, rot = IDENTITY) {
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const lx = rot[0] * px + rot[1] * py + rot[2] * pz, ly = rot[3] * px + rot[4] * py + rot[5] * pz, lz = rot[6] * px + rot[7] * py + rot[8] * pz;
    return Math.hypot(Math.hypot(lx, lz) - R, ly) - r;
  };
}

/** Half space on the side of `n` (unit) from the plane through `p`: negative inside. */
export const halfSpace = (p, n) => (x, y, z) => -((x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2]);

/**
 * Smooth piecewise cubic through rows `[t, v0, v1, …]` (Catmull-Rom tangents, clamped ends):
 * returns t => [v0, v1, …].
 */
export function profile(rows) {
  const n = rows.length, w = rows[0].length - 1;
  const slope = (i, j) => i <= 0 || i >= n - 1 ? 0 : (rows[i + 1][j] - rows[i - 1][j]) / (rows[i + 1][0] - rows[i - 1][0]);
  return t => {
    if (t <= rows[0][0]) return rows[0].slice(1);
    if (t >= rows[n - 1][0]) return rows[n - 1].slice(1);
    let i = 0; while (t > rows[i + 1][0]) i++;
    const t0 = rows[i][0], t1 = rows[i + 1][0], d = t1 - t0, s = (t - t0) / d, s2 = s * s, s3 = s2 * s;
    const out = new Array(w);
    for (let j = 1; j <= w; j++) {
      out[j - 1] = (2 * s3 - 3 * s2 + 1) * rows[i][j] + (s3 - 2 * s2 + s) * d * slope(i, j) + (-2 * s3 + 3 * s2) * rows[i + 1][j] + (s3 - s2) * d * slope(i + 1, j);
    }
    return out;
  };
}

/**
 * Vertical loft: elliptic cross sections `[y, halfWidth, halfDepth, zCentre]` along Y, closed
 * by flat caps with rounded edges (`round`). Distances are approximate, signs exact.
 */
export function loft(rows, round = .01) {
  const at = profile(rows), y0 = rows[0][0], y1 = rows[rows.length - 1][0];
  return (x, y, z) => {
    const [a, b, c] = at(clamp(y, y0, y1));
    const px = x / a, pz = (z - c) / b, k0 = Math.hypot(px, pz), k1 = Math.hypot(px / a, pz / b);
    const d2 = (k1 < 1e-9 ? -Math.min(a, b) : k0 * (k0 - 1) / k1) + round, dy = Math.max(y0 - y, y - y1) + round;
    return Math.hypot(Math.max(d2, 0), Math.max(dy, 0)) + Math.min(Math.max(d2, dy), 0) - round;
  };
}

// ---------- booleans ----------

export const union = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };
export const intersect = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smax(d, fs[i](x, y, z), k); return d; };
export const subtract = (k, f, ...gs) => (x, y, z) => { let d = f(x, y, z); for (const g of gs) d = smax(d, -g(x, y, z), k); return d; };
export const offset = (f, r) => (x, y, z) => f(x, y, z) - r;
/** Shell of thickness `t` around the surface of `f`. */
export const shell = (f, t) => (x, y, z) => Math.abs(f(x, y, z) + t / 2) - t / 2;
/** Scales a shape about `c` by `s` (uniform). */
export const scaled = (f, c, s) => (x, y, z) => f(c[0] + (x - c[0]) / s, c[1] + (y - c[1]) / s, c[2] + (z - c[2]) / s) * s;
/** Mirrors a shape built for the left side (+X) to both sides. */
export const mirrored = f => (x, y, z) => f(Math.abs(x), y, z);

/** Smooth value noise in [-1, 1] (for plush and fleece surfaces). */
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) & 0xffff) / 32767.5 - 1; };
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

/** Unit gradient of `f` at a point (central differences). */
export function gradient(f, x, y, z, e = 5e-4) {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

/** Moves a point onto the surface `f = d` along the gradient. */
export function project(f, p, d = 0, steps = 6) {
  let [x, y, z] = p;
  for (let i = 0; i < steps; i++) {
    const v = f(x, y, z) - d, [gx, gy, gz] = gradient(f, x, y, z);
    x -= v * gx; y -= v * gy; z -= v * gz;
  }
  return [x, y, z];
}

// ---------- meshing ----------

/**
 * Surface nets over the box `[[x0,y0,z0],[x1,y1,z1]]` with cell size `h`: one vertex per cell
 * that the surface crosses, projected onto it; one quad per crossed grid edge, split along the
 * shorter diagonal. Returns positions, normals (SDF gradient) and outward-wound triangles.
 */
export function surfaceNets(f, [[x0, y0, z0], [x1, y1, z1]], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1;
  const v = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  const cx = nx - 1, cy = ny - 1, cz = nz - 1, cell = new Int32Array(cx * cy * cz).fill(-1), cid = (i, j, k) => i + cx * (j + cy * k);
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const pos = [], d = new Float64Array(8);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { d[c] = v[id(i + C[c][0], j + C[c][1], k + C[c][2])]; if (d[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((d[a] < 0) === (d[b] < 0)) continue;
      const t = d[a] / (d[a] - d[b]);
      sx += C[a][0] + t * (C[b][0] - C[a][0]); sy += C[a][1] + t * (C[b][1] - C[a][1]); sz += C[a][2] + t * (C[b][2] - C[a][2]); n++;
    }
    cell[cid(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
  }
  // Onto the surface, at most a cell far.
  for (let p = 0; p < pos.length; p += 3) {
    let x = pos[p], y = pos[p + 1], z = pos[p + 2];
    for (let s = 0; s < 3; s++) { const val = clamp(f(x, y, z), -h, h), g = gradient(f, x, y, z, h * .25); x -= val * g[0]; y -= val * g[1]; z -= val * g[2]; }
    if (Math.hypot(x - pos[p], y - pos[p + 1], z - pos[p + 2]) < 1.5 * h) { pos[p] = x; pos[p + 1] = y; pos[p + 2] = z; }
  }
  const index = [], dist2 = (a, b) => (pos[3 * a] - pos[3 * b]) ** 2 + (pos[3 * a + 1] - pos[3 * b + 1]) ** 2 + (pos[3 * a + 2] - pos[3 * b + 2]) ** 2;
  const quad = (ca, cb, cc, ce, flip) => {
    let a = cell[ca], b = cell[cb], c = cell[cc], e = cell[ce];
    if (a < 0 || b < 0 || c < 0 || e < 0) return;
    if (flip) [b, e] = [e, b];
    if (dist2(a, c) < dist2(b, e)) index.push(a, b, c, a, c, e); else index.push(a, b, e, b, c, e);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const inside = v[id(i, j, k)] < 0;
    if (i < cx && j > 0 && j < cy && k > 0 && k < cz && inside !== (v[id(i + 1, j, k)] < 0)) quad(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k), !inside);
    if (j < cy && i > 0 && i < cx && k > 0 && k < cz && inside !== (v[id(i, j + 1, k)] < 0)) quad(cid(i - 1, j, k - 1), cid(i - 1, j, k), cid(i, j, k), cid(i, j, k - 1), !inside);
    if (k < cz && i > 0 && i < cx && j > 0 && j < cy && inside !== (v[id(i, j, k + 1)] < 0)) quad(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k), !inside);
  }
  const normal = [];
  for (let p = 0; p < pos.length; p += 3) normal.push(...gradient(f, pos[p], pos[p + 1], pos[p + 2], h * .3));
  return { position: pos, normal, index };
}

/**
 * Tube or ribbon along `path` (points): cross section of `sides` corners with half sizes `rw`
 * (across, along `side`) and `rh` (along `up`); `up(i)` gives the direction the section's
 * second axis points to. Ends are closed. Returns positions, normals and triangles.
 */
export function sweep(path, { rw, rh = rw, sides = 8, up, taper = () => 1 }) {
  const position = [], normal = [], index = [], n = path.length;
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let [ux, uy, uz] = up(i);
    const dot = ux * tx + uy * ty + uz * tz; ux -= dot * tx; uy -= dot * ty; uz -= dot * tz;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const sx = ty * uz - tz * uy, sy = tz * ux - tx * uz, sz = tx * uy - ty * ux, s = taper(i / (n - 1));
    for (let c = 0; c < sides; c++) {
      const ang = (c / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      // Superellipse-ish section: round for tubes; flat bands keep straight faces via rw ≫ rh.
      const ex = ca * rw * s, ey = sa * rh * s;
      position.push(path[i][0] + sx * ex + ux * ey, path[i][1] + sy * ex + uy * ey, path[i][2] + sz * ex + uz * ey);
      const nxl = ca / rw, nyl = sa / rh, nl = Math.hypot(nxl, nyl);
      normal.push((sx * nxl + ux * nyl) / nl, (sy * nxl + uy * nyl) / nl, (sz * nxl + uz * nyl) / nl);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let c = 0; c < sides; c++) {
    const a = i * sides + c, b = i * sides + (c + 1) % sides, e = a + sides, f = b + sides;
    index.push(a, f, b, a, e, f);
  }
  // Caps: a centre vertex at each end.
  for (const [i, dir] of [[0, -1], [n - 1, 1]]) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1;
    const centre = position.length / 3;
    position.push(...path[i]); normal.push(dir * tx / tl, dir * ty / tl, dir * tz / tl);
    for (let c = 0; c < sides; c++) {
      const a2 = i * sides + c, b2 = i * sides + (c + 1) % sides;
      if (dir > 0) index.push(centre, b2, a2); else index.push(centre, a2, b2);
    }
  }
  return { position, normal, index };
}

/** Catmull-Rom samples through control points (`per` samples per span). */
export function spline(points, per = 8) {
  const out = [], n = points.length, P = i => points[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < per; s++) {
    const t = s / per, t2 = t * t, t3 = t2 * t, p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    out.push([0, 1, 2].map(j => .5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
  }
  out.push([...points[n - 1]]);
  return out;
}

// ---------- palette ----------

/** PNG of colour cells side by side (each `cell` px wide, `cell` px high): RGB hex strings. */
/** PNG (RGBA, 8 bit) from `rgba` (width × height × 4 bytes, rows top to bottom). */
export function imagePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1); }
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6; header[10] = header[11] = header[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
/** "#rrggbb" → [r, g, b] (0–255). */
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** One row of colour cells, `cell` pixels square. */
export function palettePng(colors, cell = 4) {
  const width = colors.length * cell, height = cell, rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b] = rgb(colors[Math.floor(x / cell)]), o = (y * width + x) * 4; rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255; }
  return imagePng(width, height, rgba);
}

/**
 * Simplifies a mesh by edge collapses ordered by quadric error (Garland–Heckbert); each new
 * vertex is the edge's midpoint moved back onto the surface `f`. Boundary vertices stay, so
 * cut edges keep their shape. Stops at `maxError` (metres, as distance to the original planes)
 * or at `ratio` of the triangles; where given, edges longer than `reach(x, y, z)` stay (places that
 * bend need points even where they are flat). Returns compact positions and triangles; normals from `f`.
 */
export function simplify({ position, index }, f, { maxError = 4e-4, ratio = 0, reach } = {}) {
  const nv = position.length / 3, nt = index.length / 3, P = Float64Array.from(position), Tri = Int32Array.from(index);
  const alive = new Uint8Array(nt).fill(1), dead = new Uint8Array(nv), stamp = new Uint32Array(nv);
  const tris = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) tris[Tri[3 * t + k]].push(t);
  const Q = new Float64Array(nv * 10);
  const normalOf = (t, out) => {
    const a = 3 * Tri[3 * t], b = 3 * Tri[3 * t + 1], c = 3 * Tri[3 * t + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx; return out;
  };
  const n = [0, 0, 0];
  for (let t = 0; t < nt; t++) {
    normalOf(t, n); const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-14) continue;
    const a = n[0] / l, b = n[1] / l, c = n[2] / l, v0 = Tri[3 * t], d = -(a * P[3 * v0] + b * P[3 * v0 + 1] + c * P[3 * v0 + 2]);
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) { const o = Tri[3 * t + k] * 10; for (let i = 0; i < 10; i++) Q[o + i] += q[i]; }
  }
  const error = (o1, o2, x, y, z) => {
    const q = i => Q[o1 + i] + Q[o2 + i];
    return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
  };
  // Boundary vertices (an edge with one triangle) are fixed.
  const fixed = new Uint8Array(nv), edgeCount = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = Tri[3 * t + k], b = Tri[3 * t + (k + 1) % 3], key = a < b ? a * nv + b : b * nv + a;
    edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
  }
  for (const [key, count] of edgeCount) if (count !== 2) { fixed[Math.floor(key / nv)] = 1; fixed[key % nv] = 1; }
  const neighbours = v => { const s = new Set(); for (const t of tris[v]) if (alive[t]) for (let k = 0; k < 3; k++) { const w = Tri[3 * t + k]; if (w !== v) s.add(w); } return s; };
  // Min-heap of candidate collapses.
  const heap = [];
  const push = item => { heap.push(item); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const candidate = (a, b) => {
    if (fixed[a] || fixed[b]) return;
    let x = (P[3 * a] + P[3 * b]) / 2, y = (P[3 * a + 1] + P[3 * b + 1]) / 2, z = (P[3 * a + 2] + P[3 * b + 2]) / 2;
    if (reach && Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]) > reach(x, y, z)) return;
    if (f) [x, y, z] = project(f, [x, y, z], 0, 2);
    push([Math.max(0, error(a * 10, b * 10, x, y, z)), a, b, stamp[a], stamp[b], x, y, z]);
  };
  for (const key of edgeCount.keys()) candidate(Math.floor(key / nv), key % nv);
  let count = nt;
  const target = Math.floor(nt * ratio), limit = maxError * maxError * 6, before = [0, 0, 0], after = [0, 0, 0];
  while (heap.length && count > target) {
    const [cost, a, b, sa, sb, x, y, z] = pop();
    if (cost > limit) break;
    if (dead[a] || dead[b] || stamp[a] !== sa || stamp[b] !== sb) continue;
    // Link condition: shared neighbours are exactly the opposite corners of the shared triangles.
    const shared = tris[a].filter(t => alive[t] && tris[b].includes(t));
    const na = neighbours(a), nb = neighbours(b);
    let common = 0; for (const w of na) if (nb.has(w)) common++;
    if (shared.length !== 2 || common !== 2) continue;
    // No flipped or sliver triangles around the moved vertex.
    let ok = true;
    const ox = [P[3 * a], P[3 * a + 1], P[3 * a + 2]], oy = [P[3 * b], P[3 * b + 1], P[3 * b + 2]];
    for (const v of [a, b]) for (const t of tris[v]) {
      if (!alive[t] || shared.includes(t)) continue;
      normalOf(t, before);
      const saved = [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
      P[3 * v] = x; P[3 * v + 1] = y; P[3 * v + 2] = z;
      normalOf(t, after);
      P[3 * v] = saved[0]; P[3 * v + 1] = saved[1]; P[3 * v + 2] = saved[2];
      const lb = Math.hypot(...before), la = Math.hypot(...after);
      if (la < 1e-12 || (before[0] * after[0] + before[1] * after[1] + before[2] * after[2]) / (lb * la) < .3) { ok = false; break; }
    }
    if (!ok) continue;
    for (const t of shared) { alive[t] = 0; count--; }
    for (const t of tris[b]) if (alive[t]) { for (let k = 0; k < 3; k++) if (Tri[3 * t + k] === b) Tri[3 * t + k] = a; tris[a].push(t); }
    tris[a] = tris[a].filter(t => alive[t]);
    P[3 * a] = x; P[3 * a + 1] = y; P[3 * a + 2] = z;
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    dead[b] = 1; stamp[a]++;
    void ox; void oy;
    for (const w of neighbours(a)) candidate(a, w);
  }
  const remap = new Int32Array(nv).fill(-1), outPos = [], outIndex = [];
  for (let t = 0; t < nt; t++) {
    if (!alive[t]) continue;
    for (let k = 0; k < 3; k++) {
      const v = Tri[3 * t + k];
      if (remap[v] < 0) { remap[v] = outPos.length / 3; outPos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); }
      outIndex.push(remap[v]);
    }
  }
  const normal = [];
  for (let p = 0; p < outPos.length; p += 3) normal.push(...(f ? gradient(f, outPos[p], outPos[p + 1], outPos[p + 2], 1e-3) : [0, 1, 0]));
  return { position: outPos, normal, index: outIndex };
}

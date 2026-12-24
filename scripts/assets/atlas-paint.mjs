/**
 * Texture atlas for figures modelled in Node (sdf-model.mjs): unwraps parts into flat charts, packs them,
 * and paints colour, relief (normal map) and material (occlusion, roughness, metal) point by point in 3D.
 * JPEG in and out goes through Chromium (Playwright, a dev dependency), as Node has no codec of its own.
 */
import { chromium } from "@playwright/test";
import { clamp, gradient } from "./sdf-model.mjs";

/** { decode(bytes) → { width, height, data (RGBA) }, encode(image, quality) → Buffer, close() } */
export async function codec() {
  const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}), page = await browser.newPage();
  return {
    async decode(bytes, type = "image/jpeg") {
      const { width, height, data } = await page.evaluate(async src => {
        const im = await createImageBitmap(await (await fetch(src)).blob(), { colorSpaceConversion: "none" }), c = new OffscreenCanvas(im.width, im.height), x = c.getContext("2d");
        x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data; let s = "";
        for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768));
        return { width: im.width, height: im.height, data: btoa(s) };
      }, `data:${type};base64,${Buffer.from(bytes).toString("base64")}`);
      return { width, height, data: Buffer.from(data, "base64") };
    },
    async encode({ width, height, data }, quality) {
      const url = await page.evaluate(async ([w, h, b, q]) => {
        const s = atob(b), d = new Uint8ClampedArray(s.length); for (let i = 0; i < d.length; i++) d[i] = s.charCodeAt(i);
        const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").putImageData(new ImageData(d, w, h), 0, 0);
        return c.toDataURL("image/jpeg", q);
      }, [width, height, Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("base64"), quality]);
      return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    },
    close: () => browser.close()
  };
}

// ---------- unwrapping ----------
/** The six projections: direction, image axis u, image axis v (down). */
const VIEWS = [
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Charts of a mesh `{ position, index }`: connected triangles seen from one of six sides, small ones joined to a neighbour. */
export function unwrap({ position: P, index: I }, small = 40) {
  const nt = I.length / 3, N = [], view = new Int8Array(nt), at = new Map(), key = i => `${Math.round(P[3 * i] * 2e4)},${Math.round(P[3 * i + 1] * 2e4)},${Math.round(P[3 * i + 2] * 2e4)}`;
  const weld = Int32Array.from({ length: P.length / 3 }, (_, i) => { const k = key(i); if (!at.has(k)) at.set(k, i); return at.get(k); });
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [0, 1, 2].map(k => 3 * I[3 * t + k]), u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; N.push(n.map(x => x / l));
    let best = -2; VIEWS.forEach(([d], k) => { const s = dot(N[t], d); if (s > best + 1e-6) { best = s; view[t] = k; } });
  }
  const edges = new Map(), near = Array.from({ length: nt }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = weld[I[3 * t + k]], b = weld[I[3 * t + (k + 1) % 3]], e = a < b ? `${a},${b}` : `${b},${a}`;
    for (const s of edges.get(e) ?? []) { near[t].push(s); near[s].push(t); }
    edges.set(e, [...(edges.get(e) ?? []), t]);
  }
  // Straighter borders: a triangle joins the majority around it where that still sees it well.
  for (let round = 0; round < 12; round++) for (let t = 0; t < nt; t++) {
    const count = new Map(); for (const s of near[t]) count.set(view[s], (count.get(view[s]) ?? 0) + 1);
    for (const [v, c] of count) if (v !== view[t] && c >= 2 && dot(N[t], VIEWS[v][0]) > .36) view[t] = v;
  }
  const group = () => {
    const of = new Int32Array(nt).fill(-1), list = [];
    for (let t = 0; t < nt; t++) if (of[t] < 0) { const tris = [t]; of[t] = list.length; for (let i = 0; i < tris.length; i++) for (const s of near[tris[i]]) if (of[s] < 0 && view[s] === view[t]) { of[s] = list.length; tris.push(s); } list.push(tris); }
    return { of, list };
  };
  let { list } = group();
  for (let round = 0; round < 4; round++) {
    for (const tris of list) if (tris.length < small) {
      const score = new Map(); for (const t of tris) for (const s of near[t]) if (view[s] !== view[t]) score.set(view[s], (score.get(view[s]) ?? 0) + 1);
      for (const [v] of [...score].sort((a, b) => b[1] - a[1])) if (tris.every(t => dot(N[t], VIEWS[v][0]) > .16)) { for (const t of tris) view[t] = v; break; }
    }
    ({ list } = group());
  }
  return list.map(tris => {
    const [, U, V] = VIEWS[view[tris[0]]]; let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
    for (const t of tris) for (let k = 0; k < 3; k++) { const p = P.slice(3 * I[3 * t + k], 3 * I[3 * t + k] + 3), u = dot(p, U), v = dot(p, V); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    return { tris, U, V, u0, v0, w: u1 - u0, h: v1 - v0 };
  });
}

/** Places charts (`w`, `h` metres, `density` relative) in a square of `size` pixels: sets `s` (pixels per metre), `x`, `y`. Returns the scale found. */
export function pack(charts, size, gap = 5) {
  const place = scale => {
    const boxes = charts.map(c => ({ c, s: scale * c.density, w: Math.ceil(c.w * scale * c.density) + 2 * gap, h: Math.ceil(c.h * scale * c.density) + 2 * gap })).sort((a, b) => b.h - a.h || b.w - a.w);
    let sky = [[0, 0, size]]; const out = [];
    for (const b of boxes) {
      let best;
      for (let i = 0; i < sky.length; i++) {
        const x = sky[i][0]; if (x + b.w > size) break;
        let y = 0; for (let j = i; j < sky.length && sky[j][0] < x + b.w; j++) y = Math.max(y, sky[j][1]);
        if (y + b.h <= size && (!best || y < best[1])) best = [x, y];
      }
      if (!best) return null;
      const [x, y] = best, end = x + b.w, next = [];
      for (const [sx, sy, sw] of sky) {
        const e = sx + sw;
        if (e <= x || sx >= end) { next.push([sx, sy, sw]); continue; }
        if (sx < x) next.push([sx, sy, x - sx]);
        if (e > end) next.push([end, sy, e - end]);
      }
      next.push([x, y + b.h, b.w]); sky = next.sort((a, b) => a[0] - b[0]); out.push([b, x, y]);
    }
    return out;
  };
  let lo = 50, hi = 6000; for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (place(mid)) lo = mid; else hi = mid; }
  for (const [b, x, y] of place(lo)) { b.c.s = b.s; b.c.x = x + gap; b.c.y = y + gap; }
  return lo;
}

// ---------- painting ----------
/**
 * Paints `parts` ({ position, normal, index, charts, f?, detail?, light (per vertex), paint(p, t) }) into three images.
 * `paint` gets the point ([x, y, z], its normal in `t.n`, `t.light` 0–1 openness, `t.hollow`/`t.edge` 0–1 from `f`, `t.tri` and
 * `t.bary`) and sets `t.r/g/b` (sRGB 0–255), `t.rough`, `t.metal`, `t.lift` (relief in metres).
 * `t.n` may be changed to a finer normal (parts taken from another model).
 */
export function paintAtlas(parts, size) {
  const color = new Uint8ClampedArray(size * size * 4), relief = new Uint8ClampedArray(size * size * 4), stuff = new Uint8ClampedArray(size * size * 4), used = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) { relief.set([128, 128, 255, 255], 4 * i); color[4 * i + 3] = stuff[4 * i + 3] = 255; stuff[4 * i] = stuff[4 * i + 1] = 255; }
  const t = {};
  for (const part of parts) for (const c of part.charts) {
    const w = Math.ceil(c.w * c.s) + 3, h = Math.ceil(c.h * c.s) + 3, x0 = c.x - 1, y0 = c.y - 1, own = new Uint8Array(w * h), lift = new Float32Array(w * h), smooth = new Float32Array(w * h * 3), fine = new Float32Array(w * h * 3);
    const { position: P, normal: M, index: I } = part, uv = i => [(dot([P[3 * i], P[3 * i + 1], P[3 * i + 2]], c.U) - c.u0) * c.s + 1, (dot([P[3 * i], P[3 * i + 1], P[3 * i + 2]], c.V) - c.v0) * c.s + 1];
    for (const tri of c.tris) {
      const ids = [I[3 * tri], I[3 * tri + 1], I[3 * tri + 2]], [A, B, C] = ids.map(uv), det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(det) < 1e-9) continue;
      const xs = [A[0], B[0], C[0]], ys = [A[1], B[1], C[1]];
      for (let y = Math.max(0, Math.floor(Math.min(...ys) - 1)); y <= Math.min(h - 1, Math.max(...ys) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs) - 1)); x <= Math.min(w - 1, Math.max(...xs) + 1); x++) {
        const px = x + .5, py = y + .5; let b = ((px - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (py - A[1])) / det, g = ((B[0] - A[0]) * (py - A[1]) - (px - A[0]) * (B[1] - A[1])) / det, a = 1 - b - g;
        const inside = Math.min(a, b, g) >= -1e-6, o = y * w + x;
        // Half a pixel beyond the edge counts too, so that borders have no holes.
        if (!inside && (own[o] || Math.min(a, b, g) < -.75 * Math.max(Math.abs(B[0] - A[0]) + Math.abs(B[1] - A[1]), Math.abs(C[0] - A[0]) + Math.abs(C[1] - A[1]), Math.abs(C[0] - B[0]) + Math.abs(C[1] - B[1])) / Math.abs(det))) continue;
        if (own[o] === 2) continue;
        a = clamp(a, 0, 1); b = clamp(b, 0, 1); g = clamp(g, 0, 1); const l = a + b + g; a /= l; b /= l; g /= l;
        const mixed = (F, k, n = 3) => a * F[n * ids[0] + k] + b * F[n * ids[1] + k] + g * F[n * ids[2] + k];
        const p = [mixed(P, 0), mixed(P, 1), mixed(P, 2)], nl = [mixed(M, 0), mixed(M, 1), mixed(M, 2)], ln = Math.hypot(...nl) || 1; nl[0] /= ln; nl[1] /= ln; nl[2] /= ln;
        t.n = nl; t.light = part.light ? mixed(part.light, 0, 1) : 1; t.hollow = t.edge = 0; t.tri = tri; t.bary = [a, b, g];
        if (part.f) {
          const f = part.f, off = f(...p); for (let k = 0; k < 3; k++) p[k] -= nl[k] * clamp(off, -.004, .004);
          const G = gradient(f, ...p, part.fine ?? 1.2e-3); if (dot(G, nl) > .2) t.n = G;
          const r = part.reach ?? .008; t.hollow = clamp(1 - f(p[0] + G[0] * r, p[1] + G[1] * r, p[2] + G[2] * r) / r, 0, 1); t.edge = clamp(1 + f(p[0] - G[0] * r, p[1] - G[1] * r, p[2] - G[2] * r) / r, 0, 1);
        }
        t.r = t.g = t.b = 255; t.rough = .8; t.metal = 0; t.lift = 0; t.shade = undefined; part.paint(p, t);
        own[o] = inside ? 2 : 1; lift[o] = t.lift; smooth.set(nl, 3 * o); fine.set(t.n, 3 * o);
        const O = 4 * ((y0 + y) * size + x0 + x); if (x0 + x < 0 || y0 + y < 0 || x0 + x >= size || y0 + y >= size) continue;
        color[O] = t.r; color[O + 1] = t.g; color[O + 2] = t.b; stuff[O] = 255 * clamp(t.shade ?? t.light, 0, 1); stuff[O + 1] = 255 * clamp(t.rough, .04, 1); stuff[O + 2] = 255 * clamp(t.metal, 0, 1); used[O / 4] = 1;
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = y * w + x; if (!own[o] || x0 + x < 0 || y0 + y < 0 || x0 + x >= size || y0 + y >= size) continue;
      const at = (dx, dy) => { const q = (y + dy) * w + x + dx; return x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && own[q] ? lift[q] : lift[o]; };
      const du = (at(1, 0) - at(-1, 0)) * c.s / 2, dv = (at(0, 1) - at(0, -1)) * c.s / 2, N = smooth.subarray(3 * o, 3 * o + 3), n = fine.subarray(3 * o, 3 * o + 3);
      const un = dot(c.U, N), vn = dot(c.V, N), T = [0, 1, 2].map(k => c.U[k] - un * N[k]), D = [0, 1, 2].map(k => c.V[k] - vn * N[k]);
      const m = [0, 1, 2].map(k => n[k] - du * T[k] - dv * D[k]), len = Math.sqrt(Math.max(dot(T, T), dot(D, D))) || 1, tt = T.map(v => v / len), bb = D.map(v => -v / len);
      const aa = dot(tt, tt), ab = dot(tt, bb), cc = dot(bb, bb), mt = dot(m, tt), mb = dot(m, bb), q = aa * cc - ab * ab;
      let nx = q > 1e-4 ? (mt * cc - mb * ab) / q : 0, ny = q > 1e-4 ? (mb * aa - mt * ab) / q : 0, nz = Math.max(.12, dot(m, N)); const l = Math.hypot(nx, ny, nz);
      const O = 4 * ((y0 + y) * size + x0 + x); relief[O] = 127.5 + 127.5 * nx / l; relief[O + 1] = 127.5 + 127.5 * ny / l; relief[O + 2] = 127.5 + 127.5 * nz / l;
    }
  }
  // Colours run on past the charts' borders (smaller mip levels mix neighbours in).
  for (let round = 0; round < 6; round++) {
    const grown = [];
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) { const o = y * size + x; if (!used[o]) for (const q of [o - 1, o + 1, o - size, o + size]) if (used[q]) { grown.push([o, q]); break; } }
    for (const [o, q] of grown) for (const im of [color, relief, stuff]) im.copyWithin(4 * o, 4 * q, 4 * q + 3);
    for (const [o] of grown) used[o] = 1;
  }
  return { color: { width: size, height: size, data: color }, relief: { width: size, height: size, data: relief }, stuff: { width: size, height: size, data: stuff } };
}

/** The image at half the size (box filter). */
export function halved({ width, height, data }) {
  const w = width / 2, h = height / 2, out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { const o = 4 * (2 * y * width + 2 * x) + k; out[4 * (y * w + x) + k] = (data[o] + data[o + 4] + data[o + 4 * width] + data[o + 4 * width + 4]) / 4; }
  return { width: w, height: h, data: out };
}

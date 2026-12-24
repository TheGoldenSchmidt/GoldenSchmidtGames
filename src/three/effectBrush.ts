import * as T from "three";
import type { Own } from "./specialParts";

/**
 * Draws bands, rings and patches of light into one mesh that is filled anew for every picture. Bands turn to the
 * camera unless they lie on a surface (`flat`: its normal). What is drawn later lies on top.
 */
export type Brush = ReturnType<typeof createBrush>;
/** One point of a band: its place, half its width (m) and its cover (0–1). */
export interface Row { p: T.Vector3; wide: number; cover: number }
const ROWS = 48;

export function createBrush(own: Own, parent: T.Object3D, room = 9000) {
  const shape = own.keep(new T.BufferGeometry()), position = new T.BufferAttribute(new Float32Array(room * 3), 3), shade = new T.BufferAttribute(new Float32Array(room * 4), 4), index = new T.BufferAttribute(new Uint16Array(room * 6), 1);
  for (const a of [position, shade, index]) a.setUsage(T.DynamicDrawUsage);
  shape.setAttribute("position", position); shape.setAttribute("color", shade); shape.setIndex(index);
  const mesh = new T.Mesh(shape, own.keep(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false }))); mesh.frustumCulled = false; mesh.renderOrder = 1; parent.add(mesh);
  const colors = new Map<number, T.Color>(), colorOf = (hex: number) => { let c = colors.get(hex); if (!c) colors.set(hex, c = new T.Color(hex)); return c; };
  const rows: Row[] = Array.from({ length: ROWS }, () => ({ p: new T.Vector3(), wide: 0, cover: 1 }));
  const eye = new T.Vector3(-6, 1, 0), along = new T.Vector3(), side = new T.Vector3(), look = new T.Vector3(), v = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3();
  let points = 0, corners = 0;
  const put = (p: T.Vector3, c: T.Color, a: number) => { position.setXYZ(points, p.x, p.y, p.z); shade.setXYZW(points, c.r, c.g, c.b, a); return points++; };
  const face = (a: number, b: number, c: number) => { index.setX(corners++, a); index.setX(corners++, b); index.setX(corners++, c); };
  const fits = (n: number) => points + n <= room;
  return {
    mesh,
    /** Starts a picture seen from `from`. */
    begin(from?: T.Vector3) { if (from) eye.copy(from); points = corners = 0; },
    end() { shape.setDrawRange(0, corners); mesh.visible = corners > 0; position.needsUpdate = shade.needsUpdate = index.needsUpdate = true; },
    /** A band through `n` points filled in by `set`; `soft` is the part of its width that fades towards the edges. */
    band(n: number, set: (row: Row, k: number, i: number) => void, color: number, cover: number, soft = .5, flat?: T.Vector3) {
      if (cover <= .004 || !fits(n * 4)) return;
      const c = colorOf(color), first = points;
      for (let i = 0; i < n; i++) { rows[i].wide = 0; rows[i].cover = 1; set(rows[i], i / (n - 1), i); }
      for (let i = 0; i < n; i++) {
        const r = rows[i]; along.copy(rows[Math.min(n - 1, i + 1)].p).sub(rows[Math.max(0, i - 1)].p);
        side.crossVectors(along, flat ?? look.copy(eye).sub(r.p)); if (side.lengthSq() < 1e-12) side.set(0, 1, 0); side.normalize();
        for (const [k, a] of [[-1, 0], [soft - 1, 1], [1 - soft, 1], [1, 0]]) put(v.copy(r.p).addScaledVector(side, k * r.wide), c, a * r.cover * cover);
        if (i) for (let k = 0; k < 3; k++) { const at = first + i * 4 + k; face(at - 4, at, at - 3); face(at - 3, at, at + 1); }
      }
    },
    /** A ring between the ellipses of the half axes `x` and `y` and their `inner` part; 0 fills it. */
    ring(at: T.Vector3, x: T.Vector3, y: T.Vector3, inner: number, color: number, cover: number, soft = 0, n = 40) {
      if (cover <= .004 || !fits((n + 1) * 3)) return;
      const c = colorOf(color), first = points, middle = (1 + inner) / 2;
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2;
        for (const [k, w] of [[inner, inner ? 1 - soft : 1], [middle, 1], [1, 1 - soft]]) put(v.copy(at).addScaledVector(x, Math.cos(a) * k).addScaledVector(y, Math.sin(a) * k), c, w * cover);
        if (i) for (let k = 0; k < 2; k++) { const p = first + i * 3 + k; face(p - 3, p, p - 2); face(p - 2, p, p + 1); }
      }
    },
    /** Four corners: `a` and `b` with the first cover, `c` and `d` with the second. */
    patch(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, color: number, near: number, far: number) {
      if (!fits(4)) return;
      const ink = colorOf(color), first = put(a, ink, near); put(b, ink, near); put(c, ink, far); put(d, ink, far); face(first, first + 2, first + 1); face(first + 1, first + 2, first + 3);
    },
    /** A round spot of light of this radius that fades outwards. */
    spot(at: T.Vector3, radius: number, color: number, cover: number, n = 18) {
      if (cover <= .004 || radius <= .002 || !fits(n * 3 + 1)) return;
      const c = colorOf(color); look.copy(eye).sub(at).normalize(); right.crossVectors(up.set(0, 1, 0), look).normalize(); up.crossVectors(look, right);
      const middle = put(at, c, cover);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, next = middle + 1 + (i + 1) % n * 3, own = middle + 1 + i * 3;
        [.3, .62, 1].forEach((k, j) => put(v.copy(at).addScaledVector(right, Math.cos(a) * k * radius).addScaledVector(up, Math.sin(a) * k * radius), c, [.7, .25, 0][j] * cover));
        face(middle, own, next); for (let k = 0; k < 2; k++) { face(own + k, own + k + 1, next + k); face(next + k, own + k + 1, next + k + 1); }
      }
    },
    /** A thin splinter of light around `at`, both ends pointed. */
    splinter(at: T.Vector3, way: T.Vector3, half: number, wide: number, color: number, cover: number) {
      if (!fits(12)) return;
      this.band(3, (row, k, i) => { row.p.copy(at).addScaledVector(way, half * (k * 2 - 1)); row.wide = i === 1 ? wide : .0005; }, color, cover, .4);
    }
  };
}

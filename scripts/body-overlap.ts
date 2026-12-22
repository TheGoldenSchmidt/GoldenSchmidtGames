/**
 * How deep body parts stand inside each other, measured on the real meshes: a surface point lies inside
 * a part when the part's triangles enclose it (winding number), its depth is the way to the nearest
 * triangle. Slow and exact; the runtime solver (src/three/bodySolver.ts) works on a simpler body, this
 * is what judges it (combat-solid-test.ts).
 */
import * as T from "three";

export type Part = "head" | "torso" | "upperArmL" | "upperArmR" | "forearmL" | "forearmR" | "handL" | "handR" | "thighL" | "thighR" | "shinL" | "shinR" | "footL" | "footR";
export const PARTS: readonly Part[] = ["head", "torso", "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR", "thighL", "thighR", "shinL", "shinR", "footL", "footR"];
const RULES: [RegExp, string][] = [
  [/^(neck_01|Head|Neck)$/, "head"], [/^upperarm_|^UpperArm/, "upperArm"], [/^lowerarm_|^LowerArm/, "forearm"], [/^(hand|index|middle|pinky|ring|thumb)_|^(Hand|Thumb|Fingers)[LR]$/, "hand"],
  [/^thigh_|^UpperLeg/, "thigh"], [/^calf_|^LowerLeg/, "shin"], [/^(foot|ball)_|^(Foot|Toes)/, "foot"], [/^(pelvis|spine_|clavicle_|Hips|Spine|Chest|UpperChest|Shoulder[LR])/, "torso"]
];
/** Body part of a bone; none for capes, straps and other loose things. */
export function partOf(bone: string): Part | undefined {
  const rule = RULES.find(([re]) => re.test(bone));
  if (!rule) return undefined;
  return (rule[1] === "head" || rule[1] === "torso" ? rule[1] : rule[1] + (/(_l|L)$/.test(bone) || /_l$/.test(bone) ? "L" : "R")) as Part;
}

interface Source { mesh: T.Mesh; skinned: boolean; start: number }
/** One figure, ready to be measured in any pose. */
export class MeasuredBody {
  readonly pos: Float32Array; private part: Int8Array; private sources: Source[] = [];
  readonly tris: Uint32Array[]; /** Ends of the connected pieces in `tris`: vest, belt and belly are judged one by one. */ readonly shells: number[][]; readonly probes: Uint32Array[]; readonly box = PARTS.map(() => new T.Box3());
  constructor(readonly root: T.Object3D, count = 48) {
    root.updateMatrixWorld(true);
    let n = 0;
    const tris: number[][] = PARTS.map(() => []), parts: number[] = [];
    root.traverseVisible(o => {
      const mesh = o as T.SkinnedMesh; if (!mesh.isMesh) return;
      const material = mesh.material as T.Material; if (material.side === T.BackSide || material.name === "glass" || mesh.userData.extra) return;
      const count = mesh.geometry.attributes.position.count, index = mesh.geometry.index, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
      let rigid = -1;
      if (!mesh.isSkinnedMesh) for (let p: T.Object3D | null = mesh; p && rigid < 0; p = p.parent) { const part = partOf(p.name); if (part) rigid = PARTS.indexOf(part); }
      for (let i = 0; i < count; i++) {
        if (!mesh.isSkinnedMesh) { parts.push(rigid); continue; }
        let best = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
        const part = partOf(mesh.skeleton.bones[si.getComponent(i, best)]?.name ?? ""); parts.push(part ? PARTS.indexOf(part) : -1);
      }
      const m = index?.count ?? count;
      for (let t = 0; t < m; t += 3) {
        const [a, b, c] = [0, 1, 2].map(k => n + (index ? index.getX(t + k) : t + k)), votes = [parts[a], parts[b], parts[c]], p = votes[0] === votes[1] || votes[0] === votes[2] ? votes[0] : votes[1] === votes[2] ? votes[1] : votes[0];
        if (p >= 0) tris[p].push(a, b, c);
      }
      this.sources.push({ mesh, skinned: Boolean(mesh.isSkinnedMesh), start: n }); n += count;
    });
    this.part = Int8Array.from(parts); this.pos = new Float32Array(n * 3); this.tris = tris.map(t => Uint32Array.from(t));
    this.pose(); this.shells = this.tris.map((t, p) => { const { order, ends } = this.connected(t); this.tris[p] = order; return ends; });
    // Evenly spread surface points per part (farthest point first).
    this.probes = PARTS.map((name, p) => {
      const all: number[] = [...new Set(this.tris[p])]; const want = Math.min(all.length, name === "torso" ? count * 3 : name === "head" ? count * 2 : count);
      if (!all.length) return new Uint32Array();
      const near = new Float32Array(all.length).fill(Infinity), out: number[] = []; let next = 0;
      for (let k = 0; k < want; k++) { const v = all[next]; out.push(v); let far = -1; for (let i = 0; i < all.length; i++) { const d = this.gap(all[i], v); if (d < near[i]) near[i] = d; if (near[i] > far) { far = near[i]; next = i; } } }
      return Uint32Array.from(out);
    });
  }
  /** Triangles sorted into connected pieces (corners in the same place are one), with the end of each. */
  private connected(t: Uint32Array) {
    const id = new Map<string, number>(), up: number[] = [], find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const node = Array.from(t, v => { const key = [0, 1, 2].map(k => Math.round(this.pos[v * 3 + k] * 2e4)).join(); let i = id.get(key); if (i === undefined) { id.set(key, i = up.length); up.push(i); } return i; });
    for (let i = 0; i < node.length; i += 3) { up[find(node[i])] = find(node[i + 1]); up[find(node[i + 1])] = find(node[i + 2]); }
    const pieces = new Map<number, number[]>(); for (let i = 0; i < t.length; i += 3) { const k = find(node[i]); let list = pieces.get(k); if (!list) pieces.set(k, list = []); list.push(t[i], t[i + 1], t[i + 2]); }
    const order: number[] = [], ends: number[] = []; for (const list of pieces.values()) { for (const v of list) order.push(v); ends.push(order.length); }
    return { order: Uint32Array.from(order), ends };
  }
  private gap(a: number, b: number) { const p = this.pos; return (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2; }
  /** Reads the pose the figure stands in. */
  pose() {
    this.root.updateMatrixWorld(true);
    const v = new T.Vector3(); this.box.forEach(b => b.makeEmpty());
    for (const s of this.sources) {
      const attribute = s.mesh.geometry.attributes.position;
      if (s.skinned) (s.mesh as T.SkinnedMesh).skeleton.update();
      for (let i = 0, k = s.start; i < attribute.count; i++, k++) {
        s.mesh.getVertexPosition(i, v).applyMatrix4(s.mesh.matrixWorld);
        this.pos[k * 3] = v.x; this.pos[k * 3 + 1] = v.y; this.pos[k * 3 + 2] = v.z;
        if (this.part[k] >= 0) this.box[this.part[k]].expandByPoint(v);
      }
    }
    return this;
  }
}

/** Depth in metres of a point below the surface of a part (0 outside). */
function depthIn(x: number, y: number, z: number, body: MeasuredBody, part: number) {
  const t = body.tris[part], p = body.pos, q = new T.Vector3(x, y, z), tri = new T.Triangle(), at = new T.Vector3(); let depth = 0, i = 0;
  for (const end of body.shells[part]) {
    let turns = 0, near = Infinity; const start = i;
    for (; i < end; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
      const ax = p[a] - x, ay = p[a + 1] - y, az = p[a + 2] - z, bx = p[b] - x, by = p[b + 1] - y, bz = p[b + 2] - z, cx = p[c] - x, cy = p[c + 1] - y, cz = p[c + 2] - z;
      const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      const det = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      turns += Math.atan2(det, la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
      if (la < near) near = la; if (lb < near) near = lb; if (lc < near) near = lc;
    }
    if (turns / (2 * Math.PI) < .5 || near <= depth) continue;
    // The nearest triangle, only for points inside.
    for (let k = start; k < end; k += 3) { tri.a.fromArray(p, t[k] * 3); tri.b.fromArray(p, t[k + 1] * 3); tri.c.fromArray(p, t[k + 2] * 3); near = Math.min(near, tri.closestPointToPoint(q, at).distanceTo(q)); }
    depth = Math.max(depth, near);
  }
  return depth;
}
/** Deepest point of `a`'s part inside `b`'s part. */
export function overlap(a: MeasuredBody, from: Part, b: MeasuredBody, into: Part) {
  const i = PARTS.indexOf(from), j = PARTS.indexOf(into), box = b.box[j]; let deep = 0;
  if (!box.intersectsBox(a.box[i])) return 0;
  for (const v of a.probes[i]) {
    const x = a.pos[v * 3], y = a.pos[v * 3 + 1], z = a.pos[v * 3 + 2];
    if (x < box.min.x || x > box.max.x || y < box.min.y || y > box.max.y || z < box.min.z || z > box.max.z) continue;
    deep = Math.max(deep, depthIn(x, y, z, b, j));
  }
  return deep;
}
const other = (s: string) => s === "L" ? "R" : "L";
/** What must not touch within one body: hands and forearms against everything but their own arm, lower legs against the other leg. */
export const SELF: readonly [Part, Part][] = ["L", "R"].flatMap(s => {
  const o = other(s);
  return ([["hand", ["head", "torso", `thigh${s}`, `thigh${o}`, `shin${s}`, `shin${o}`, `upperArm${o}`, `forearm${o}`, `hand${o}`]], ["forearm", ["head", "torso", `thigh${s}`, `thigh${o}`, `upperArm${o}`, `forearm${o}`]],
    ["shin", [`thigh${o}`, `shin${o}`]], ["foot", [`thigh${o}`, `shin${o}`, `foot${o}`]]] as [string, string[]][]).flatMap(([p, list]) => list.map(q => [`${p}${s}`, q] as [Part, Part]));
});
export function selfOverlap(body: MeasuredBody) { return SELF.map(([a, b]) => ({ a, b, depth: overlap(body, a, body, b) })).filter(o => o.depth > 0); }
/** Every part of one figure against every part of the other, both ways. */
export function pairOverlap(a: MeasuredBody, b: MeasuredBody) {
  return PARTS.flatMap(p => PARTS.map(q => ({ a: p, b: q, depth: Math.max(overlap(a, p, b, q), overlap(b, q, a, p)) }))).filter(o => o.depth > 0);
}

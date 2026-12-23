import * as T from "three";

/**
 * Keeps bodies apart. One clip plays on figures of every shape, so a forearm that clears a slim body
 * stands inside a wide one; two fighters add each other. After the animation has posed a figure, this
 * moves arms and legs out of its own body and out of the other figures, with the lengths of the bones
 * kept and hands and feet facing as before.
 *
 * A body is a set of solids measured on the figure's own mesh: each follows a chain of joints and knows
 * its radius all around and all along (a lathe with a free outline). A limb is two bones from a fixed
 * shoulder or hip; points on its skin that lie inside a solid push elbow and hand (knee and foot) out.
 * A whole clip is solved in advance (`solveTrack`), so nothing trembles and scrubbing shows what playing shows.
 * What judges it on the real triangles is scripts/body-overlap.ts.
 */

type Side = "L" | "R";
const LIMB_PARTS = ["upperArm", "forearm", "hand", "thigh", "shin", "foot"] as const;
type LimbPart = typeof LIMB_PARTS[number];
export type SolidName = "torso" | "head" | `${LimbPart}${Side}`;

type Rig = "kit" | "max";
const RULES: [RegExp, "torso" | "head" | LimbPart][] = [
  [/^(neck_01|Head|Neck)$/, "head"], [/^(upperarm_|UpperArm)/, "upperArm"], [/^(lowerarm_|LowerArm)/, "forearm"],
  [/^((hand|index|middle|pinky|ring|thumb)_|(Hand|Thumb|Fingers)[LR]$)/, "hand"], [/^(thigh_|UpperLeg)/, "thigh"], [/^(calf_|LowerLeg)/, "shin"],
  [/^((foot|ball)_|(Foot|Toes)[LR]$)/, "foot"], [/^(pelvis|spine_|clavicle_|Hips|Spine|Chest|UpperChest|Shoulder[LR]$)/, "torso"]
];
/** The solid a bone's skin belongs to; none for capes, straps and other loose things. */
export function solidOf(bone: string): SolidName | undefined {
  const part = RULES.find(([re]) => re.test(bone))?.[1];
  return !part ? undefined : part === "torso" || part === "head" ? part : `${part}${/(_l|L)$/.test(bone) ? "L" : "R"}`;
}
/** Joints a solid follows, by skeleton; `~` continues the last bone's line. */
const CHAINS: Record<Rig, (name: "torso" | "head" | LimbPart, s: Side) => string[]> = {
  kit: (name, side) => { const s = side.toLowerCase(); return { torso: ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01"], head: ["neck_01", "Head"], upperArm: [`upperarm_${s}`, `lowerarm_${s}`], forearm: [`lowerarm_${s}`, `hand_${s}`], hand: [`hand_${s}`, `middle_01_${s}`], thigh: [`thigh_${s}`, `calf_${s}`], shin: [`calf_${s}`, `foot_${s}`], foot: [`foot_${s}`, `ball_${s}`] }[name]; },
  max: (name, s) => ({ torso: ["Hips", "Spine", "Chest", "UpperChest", "Neck"], head: ["Neck", "Head"], upperArm: [`UpperArm${s}`, `LowerArm${s}`], forearm: [`LowerArm${s}`, `Hand${s}`], hand: [`Hand${s}`, `Fingers${s}`], thigh: [`UpperLeg${s}`, `LowerLeg${s}`], shin: [`LowerLeg${s}`, `Foot${s}`], foot: [`Foot${s}`, `Toes${s}`] })[name]
};

/** Outline of a solid: `rows` slices of `STEP` metres (at 1.65 m) along the chain, `SECTORS` radii around each. */
const SECTORS = 28, STEP = .025;
/** Air kept between skin and skin (m at 1.65 m): covers what the outline smooths away. */
const SKIN = .004;
/** What the outline may lose of a sharp edge (m). */
const LOSS = .004;
interface Outline { from: number; rows: number; r: Float32Array; reach: number }
interface Probe { bone: T.Object3D; local: T.Vector3; s: number; at: T.Vector3 }

/** Surface points of all visible skin with the bone that carries each, in the pose the figure stands in. */
function skinPoints(root: T.Object3D, corners = false) {
  // `updateWorldMatrix` alone leaves the bind matrices of skinned meshes behind when the figure was moved or turned.
  root.updateWorldMatrix(true, false); root.updateMatrixWorld(true);
  const points = new Map<SolidName, { at: number[]; bone: T.Object3D[] }>(), v = new T.Vector3();
  const add = (name: SolidName, bone: T.Object3D, x: number, y: number, z: number) => { let p = points.get(name); if (!p) points.set(name, p = { at: [], bone: [] }); p.at.push(x, y, z); p.bone.push(bone); };
  root.traverseVisible(o => {
    const mesh = o as T.SkinnedMesh; if (!mesh.isMesh || mesh.userData.extra) return;
    const material = mesh.material as T.Material; if (material.side === T.BackSide || material.name === "glass") return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, index = mesh.geometry.index, n = position.count;
    const pos = new Float32Array(n * 3), names: (SolidName | undefined)[] = [], bones: T.Object3D[] = [];
    let holder: T.Object3D | null = mesh; if (!mesh.isSkinnedMesh) while (holder && !solidOf(holder.name)) holder = holder.parent;
    for (let i = 0; i < n; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
      let bone: T.Object3D | null = holder;
      if (mesh.isSkinnedMesh) { let best = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k; bone = mesh.skeleton.bones[skinIndex.getComponent(i, best)] ?? null; }
      bones.push(bone!); names.push(bone ? solidOf(bone.name) : undefined);
      if (names[i]) add(names[i]!, bone!, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    }
    if (corners) return;
    // Large triangles leave gaps between their corners: a few points on their edges and middle.
    const m = index?.count ?? n, far = STEP * 1.2;
    for (let t = 0; t < m; t += 3) {
      const c = [0, 1, 2].map(k => index ? index.getX(t + k) : t + k), name = names[c[0]]; if (!name || names[c[1]] !== name || names[c[2]] !== name) continue;
      const p = (k: number, a: number) => pos[c[k] * 3 + a], size = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(p(a, 0) - p(b, 0), p(a, 1) - p(b, 1), p(a, 2) - p(b, 2))));
      if (size < far) continue;
      const cuts = Math.min(16, Math.ceil(size / far));
      for (let i = 0; i <= cuts; i++) for (let j = 0; i + j <= cuts; j++) { const a = i / cuts, b = j / cuts, d = 1 - a - b; if (a === 1 || b === 1 || d === 1) continue; add(name, bones[c[0]], ...[0, 1, 2].map(k => a * p(0, k) + b * p(1, k) + d * p(2, k)) as [number, number, number]); }
    }
  });
  return points;
}

const A = new T.Vector3(), B = new T.Vector3(), V = new T.Vector3(), F = new T.Vector3(), S = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion();
/** Result of `Solid.depth`: outward direction at the point last asked. */
const OUT = new T.Vector3();

/** A part of the body that nothing may enter: joints with a "front" each, and the outline around them. */
class Solid {
  readonly at: T.Vector3[]; readonly fronts: T.Vector3[]; private local: T.Vector3[]; private lengths: number[]; private starts: number[];
  readonly mid = new T.Vector3(); radius = 0; outline!: Outline;
  constructor(readonly name: SolidName, readonly joints: T.Object3D[], private tip: T.Vector3 | undefined, facing: T.Vector3, private scale: number) {
    const n = joints.length + (tip ? 1 : 0);
    this.at = Array.from({ length: n }, () => new T.Vector3()); this.fronts = Array.from({ length: n }, () => new T.Vector3());
    this.local = joints.map(j => facing.clone().applyQuaternion(j.getWorldQuaternion(Q).invert())); if (tip) this.local.push(this.local.at(-1)!);
    this.lengths = []; this.starts = []; this.read();
    let sum = 0; for (let i = 0; i + 1 < n; i++) { const d = Math.max(1e-4, this.at[i].distanceTo(this.at[i + 1])); this.starts.push(sum); this.lengths.push(d); sum += d; }
  }
  /** Joints and fronts of the pose; `joints` need their world matrices. */
  read() {
    this.joints.forEach((j, i) => { this.at[i].setFromMatrixPosition(j.matrixWorld); this.fronts[i].copy(this.local[i]).transformDirection(j.matrixWorld); });
    if (this.tip) { const last = this.joints.at(-1)!, i = this.joints.length; this.at[i].copy(this.tip).applyMatrix4(last.matrixWorld); this.fronts[i].copy(this.fronts[i - 1]); }
    this.mid.copy(this.at[0]).add(this.at.at(-1)!).multiplyScalar(.5);
    if (this.outline) this.radius = this.at[0].distanceTo(this.at.at(-1)!) / 2 + this.outline.reach;
  }
  /** Position along the chain (m), distance from it and angle around it; axis in B, outward in V, front in F, side in S. */
  private place(p: T.Vector3) {
    const n = this.at.length - 1; let best = Infinity, seg = 0, t = 0;
    for (let i = 0; i < n; i++) {
      A.subVectors(this.at[i + 1], this.at[i]); const size = A.lengthSq();
      let u = V.subVectors(p, this.at[i]).dot(A) / Math.max(size, 1e-9);
      if (i > 0) u = Math.max(0, u); if (i < n - 1) u = Math.min(1, u);
      const d = V.addScaledVector(A, -u).lengthSq(); if (d < best) { best = d; seg = i; t = u; }
    }
    B.subVectors(this.at[seg + 1], this.at[seg]); V.subVectors(p, this.at[seg]).addScaledVector(B, -t); B.normalize();
    const k = Math.min(1, Math.max(0, t)); F.copy(this.fronts[seg]).lerp(this.fronts[seg + 1], k); F.addScaledVector(B, -F.dot(B)).normalize(); S.crossVectors(B, F);
    return { u: this.starts[seg] + t * this.lengths[seg], r: V.length(), a: Math.atan2(V.dot(S), V.dot(F)) };
  }
  /** Where surface points lie in this pose: along, out, around. */
  spots(points: number[]) { const out: [number, number, number][] = []; for (let i = 0; i < points.length; i += 3) { const { u, r, a } = this.place(A.set(points[i], points[i + 1], points[i + 2]).clone()); out.push([u, r, a]); } return out; }
  /** Measures the outline on surface points, taken in one or more poses. */
  carve(seen: [number, number, number][]) {
    const step = STEP * this.scale; let lo = Infinity, hi = -Infinity;
    for (const [u] of seen) { lo = Math.min(lo, u); hi = Math.max(hi, u); }
    // One closed slice beyond each end.
    const from = lo - step, rows = Math.max(3, Math.ceil((hi - lo) / step) + 3), raw = new Float32Array(rows * SECTORS).fill(-1);
    for (const [u, r, a] of seen) { const row = Math.round((u - from) / step), s = ((Math.round(a / (2 * Math.PI) * SECTORS) % SECTORS) + SECTORS) % SECTORS; raw[row * SECTORS + s] = Math.max(raw[row * SECTORS + s], r); }
    // Empty cells take the mean of their neighbours, around first, then along.
    for (let pass = 0; pass < SECTORS; pass++) {
      const now = raw.slice(); let empty = 0;
      for (let row = 1; row < rows - 1; row++) for (let s = 0; s < SECTORS; s++) {
        if (now[row * SECTORS + s] >= 0) continue;
        const near = [now[row * SECTORS + (s + 1) % SECTORS], now[row * SECTORS + (s + SECTORS - 1) % SECTORS]].filter(x => x >= 0);
        if (!near.length && pass > 6) for (const other of [row - 1, row + 1]) if (other > 0 && other < rows - 1 && now[other * SECTORS + s] >= 0) near.push(now[other * SECTORS + s]);
        if (near.length) raw[row * SECTORS + s] = near.reduce((x, y) => x + y) / near.length; else empty++;
      }
      if (!empty) break;
    }
    const r = new Float32Array(rows * SECTORS); let reach = 0;
    for (let row = 1; row < rows - 1; row++) for (let s = 0; s < SECTORS; s++) {
      const own = Math.max(0, raw[row * SECTORS + s]), left = Math.max(0, raw[row * SECTORS + (s + 1) % SECTORS]), right = Math.max(0, raw[row * SECTORS + (s + SECTORS - 1) % SECTORS]);
      r[row * SECTORS + s] = Math.max(own * .92, (2 * own + left + right) / 4); reach = Math.max(reach, r[row * SECTORS + s]);
    }
    // Corners (boxes, seams) lose height between the cells: raise them until every measured point is covered.
    for (let pass = 0; pass < 4; pass++) for (const [u, own, a] of seen) {
      const x = (u - from) / step, y = (a / (2 * Math.PI) * SECTORS + SECTORS) % SECTORS, i = Math.floor(x), j = Math.floor(y) % SECTORS, k = (j + 1) % SECTORS, fx = x - i, fy = y - Math.floor(y);
      const cells: [number, number][] = [[i * SECTORS + j, (1 - fx) * (1 - fy)], [i * SECTORS + k, (1 - fx) * fy], [(i + 1) * SECTORS + j, fx * (1 - fy)], [(i + 1) * SECTORS + k, fx * fy]];
      const lack = own - LOSS * this.scale - cells.reduce((sum, [c, w]) => sum + r[c] * w, 0), square = cells.reduce((sum, [c, w]) => sum + (c >= SECTORS && c < (rows - 1) * SECTORS ? w * w : 0), 0);
      if (lack > 0 && square > .05) for (const [c, w] of cells) if (c >= SECTORS && c < (rows - 1) * SECTORS) { r[c] += lack * w / square; reach = Math.max(reach, r[c]); }
    }
    const length = this.lengths.reduce((x, y) => x + y, 0);
    this.outline = { from, rows, r, reach: Math.hypot(reach, Math.max(0, -from, from + rows * step - length)) }; this.read();
  }
  /** How deep `p` lies inside (m, negative outside, -1 far away); the way out is left in OUT. */
  depth(p: T.Vector3) {
    if (this.mid.distanceToSquared(p) > this.radius * this.radius) return -1;
    const { u, r, a } = this.place(p), { from, rows, r: outline } = this.outline, step = STEP * this.scale;
    const x = (u - from) / step; if (x <= 0 || x >= rows - 1) return -1;
    const y = (a / (2 * Math.PI) * SECTORS + SECTORS) % SECTORS, i = Math.floor(x), j = Math.floor(y) % SECTORS, k = (j + 1) % SECTORS, fx = x - i, fy = y - Math.floor(y);
    const a0 = outline[i * SECTORS + j], a1 = outline[i * SECTORS + k], b0 = outline[(i + 1) * SECTORS + j], b1 = outline[(i + 1) * SECTORS + k];
    const R = (a0 * (1 - fy) + a1 * fy) * (1 - fx) + (b0 * (1 - fy) + b1 * fy) * fx; if (r > R + .05) return -1;
    const along = ((b0 - a0) * (1 - fy) + (b1 - a1) * fy) / step, around = ((a1 - a0) * (1 - fx) + (b1 - b0) * fx) * SECTORS / (2 * Math.PI) / Math.max(r, .04);
    if (r > 1e-5) V.divideScalar(r); else V.copy(F);
    // Gradient of (distance − outline): to first order the shortest way to the surface.
    const turn = T.MathUtils.clamp(around, -1, 1), steep = T.MathUtils.clamp(along, -4, 4); A.crossVectors(B, V);
    OUT.copy(V).addScaledVector(B, -steep).addScaledVector(A, -turn); const size = OUT.length(); OUT.divideScalar(size);
    return (R - r) / size;
  }
}

interface Limb { kind: "arm" | "leg"; side: Side; bones: [T.Object3D, T.Object3D, T.Object3D]; probes: Probe[]; own: Solid[]; pose: T.Vector3[]; now: T.Vector3[]; length: [number, number]; /** Elbow and hand (knee and foot) as the clip has them. */ clip: [T.Vector3, T.Vector3]; touched: boolean }
/** One body's solids and limbs; build it in any calm pose. */
export class Body {
  readonly solids = new Map<SolidName, Solid>(); readonly limbs: Limb[] = []; readonly core: (Probe & { part: SolidName })[] = [];
  /** Parts that are no longer there (a head that came off). */
  readonly gone = new Set<SolidName>();
  private raw: { bone: T.Object3D; q: T.Quaternion }[] = []; readonly scale: number; private all: T.Object3D[] = [];

  /** Air to keep; more of it where the outline is coarse for the body (scripts/assets/build-broad-fight.mjs). */
  skin = SKIN;
  static of(root: T.Object3D, height = 1.65) {
    const rig: Rig | undefined = root.getObjectByName("lowerarm_l") ? "kit" : root.getObjectByName("LowerArmL") ? "max" : undefined;
    return rig ? new Body(root, rig, height) : undefined;
  }
  private constructor(readonly root: T.Object3D, rig: Rig, height: number) {
    this.scale = height / 1.65;
    const skin = skinPoints(root), facing = new T.Vector3(0, 0, 1).transformDirection(root.matrixWorld), find = (n: string) => root.getObjectByName(n);
    for (const [name, points] of skin) {
      const limb = LIMB_PARTS.find(p => name.startsWith(p)), side = name.at(-1) as Side, joints = CHAINS[rig](limb ?? name as "torso" | "head", side).map(find);
      if (joints.some(j => !j)) continue;
      // Hand, foot and head reach beyond their last joint: the line runs on.
      let tip: T.Vector3 | undefined; const last = joints.at(-1)!, before = joints.at(-2)!;
      if (name === "head") tip = last.worldToLocal(new T.Vector3().setFromMatrixPosition(last.matrixWorld).addScaledVector(new T.Vector3(0, 1, 0), .16 * this.scale));
      else if (limb === "hand" || limb === "foot") tip = last.worldToLocal(new T.Vector3().setFromMatrixPosition(last.matrixWorld).multiplyScalar(2).sub(new T.Vector3().setFromMatrixPosition(before.matrixWorld)));
      const solid = new Solid(name, joints as T.Object3D[], tip, facing, this.scale); solid.carve(solid.spots(points.at)); this.solids.set(name, solid);
    }
    // A bent back carries belly, belt and beard elsewhere: the torso's outline covers it stooped and arched as well.
    const torso = this.solids.get("torso");
    if (torso) {
      const seen = torso.spots(skin.get("torso")!.at), back = torso.joints.slice(1, 4), rest = back.map(b => b.quaternion.clone()), side = new T.Vector3(1, 0, 0).transformDirection(root.matrixWorld);
      for (const lean of [.32, -.2]) {
        back.forEach((b, i) => { b.quaternion.copy(rest[i]); }); root.updateWorldMatrix(true, true);
        for (const b of back) { b.parent!.getWorldQuaternion(Q); Q2.setFromAxisAngle(A.copy(side).applyQuaternion(Q3.copy(Q).invert()), lean); b.quaternion.premultiply(Q2); b.updateWorldMatrix(false, true); }
        const bent = skinPoints(root, true).get("torso")!; torso.read(); seen.push(...torso.spots(bent.at));
      }
      back.forEach((b, i) => { b.quaternion.copy(rest[i]); }); root.updateWorldMatrix(true, true); torso.read(); torso.carve(seen);
    }
    /** Points spread evenly over a part's skin, carried by their bones. `s`: where between the two joints of its part. */
    const probes = (name: SolidName, count: number): Probe[] => {
      const p = skin.get(name), solid = this.solids.get(name); if (!p || !solid) return [];
      const n = p.bone.length, near = new Float32Array(n).fill(Infinity), out: Probe[] = [], a = solid.at[0], axis = solid.at[1].clone().sub(a); let next = 0;
      for (let k = 0; k < Math.min(count, n); k++) {
        const x = p.at[next * 3], y = p.at[next * 3 + 1], z = p.at[next * 3 + 2], at = new T.Vector3(x, y, z), bone = p.bone[next]; let far = -1;
        out.push({ bone, local: bone.worldToLocal(at.clone()), s: T.MathUtils.clamp(at.clone().sub(a).dot(axis) / Math.max(axis.lengthSq(), 1e-9), 0, 1), at });
        for (let i = 0; i < n; i++) { const d = (p.at[i * 3] - x) ** 2 + (p.at[i * 3 + 1] - y) ** 2 + (p.at[i * 3 + 2] - z) ** 2; if (d < near[i]) near[i] = d; if (near[i] > far) { far = near[i]; next = i; } }
      }
      return out;
    };
    for (const kind of ["arm", "leg"] as const) for (const side of ["L", "R"] as const) {
      const [upper, lower, end] = kind === "arm" ? ["upperArm", "forearm", "hand"] as const : ["thigh", "shin", "foot"] as const;
      const bones = [upper, lower, end].map(p => find(CHAINS[rig](p, side)[0])) as Limb["bones"]; if (bones.some(b => !b)) continue;
      // `s` runs 0 … 1 from shoulder to elbow, 1 … 2 to the wrist, 2 on the hand.
      const list = [...probes(`${upper}${side}`, 24).filter(p => p.s > .55), ...probes(`${lower}${side}`, 40).map(p => ({ ...p, s: 1 + p.s })), ...probes(`${end}${side}`, 30).map(p => ({ ...p, s: 2 }))];
      this.limbs.push({ kind, side, bones, probes: list, own: [upper, lower, end].flatMap(p => this.solids.get(`${p}${side}`) ?? []), pose: bones.map(() => new T.Vector3()), now: bones.map(() => new T.Vector3()), length: [0, 0], clip: [new T.Vector3(), new T.Vector3()], touched: false });
    }
    const core = (part: SolidName, count: number, until = 1) => this.core.push(...probes(part, count).filter(p => p.s <= until).map(p => ({ ...p, part })));
    core("torso", 70); core("head", 40); for (const s of ["L", "R"] as const) { core(`thigh${s}`, 14); core(`upperArm${s}`, 12, .6); }
    this.raw = this.limbs.flatMap(l => l.bones.map(bone => ({ bone, q: bone.quaternion.clone() })));
    const used = new Set<T.Object3D>(); for (const s of this.solids.values()) s.joints.forEach(j => used.add(j)); for (const p of [...this.core, ...this.limbs.flatMap(l => l.probes)]) used.add(p.bone); this.all = [...used];
  }
  /** Gives the limbs back the pose of the clip; call before the mixer moves on (it writes only what changes). */
  restore() { for (const l of this.limbs) if (l.touched) { for (const b of l.bones) b.quaternion.copy(this.raw.find(r => r.bone === b)!.q); l.touched = false; } }
  /** Takes in the pose the mixer has just written. */
  read() {
    for (const r of this.raw) r.q.copy(r.bone.quaternion);
    this.root.updateWorldMatrix(true, true); this.refresh();
    for (const l of this.limbs) { l.clip[0].copy(l.pose[1]); l.clip[1].copy(l.pose[2]); }
  }
  /** After the root has moved or limbs were turned. */
  refresh() { for (const s of this.solids.values()) s.read(); for (const l of this.limbs) this.spot(l); for (const p of this.core) p.at.copy(p.local).applyMatrix4(p.bone.matrixWorld); }
  private spot(l: Limb) {
    l.bones.forEach((b, i) => { l.pose[i].setFromMatrixPosition(b.matrixWorld); l.now[i].copy(l.pose[i]); });
    l.length = [l.pose[0].distanceTo(l.pose[1]), l.pose[1].distanceTo(l.pose[2])];
    for (const p of l.probes) p.at.copy(p.local).applyMatrix4(p.bone.matrixWorld);
  }
  /** Turns the bones of a limb so that elbow and hand stand where the solver put them; the hand keeps its direction. */
  private bend(l: Limb) {
    const [a, b, c] = l.bones; l.touched = true;
    const hand = c.getWorldQuaternion(new T.Quaternion()), upper = a.getWorldQuaternion(new T.Quaternion()), lower = b.getWorldQuaternion(new T.Quaternion());
    Q.setFromUnitVectors(A.subVectors(l.pose[1], l.pose[0]).normalize(), B.subVectors(l.now[1], l.now[0]).normalize()); upper.premultiply(Q);
    Q2.setFromUnitVectors(A.subVectors(l.pose[2], l.pose[1]).normalize().applyQuaternion(Q), B.subVectors(l.now[2], l.now[1]).normalize()); lower.premultiply(Q).premultiply(Q2);
    a.quaternion.copy(a.parent!.getWorldQuaternion(Q3).invert()).multiply(upper); a.updateWorldMatrix(false, false);
    b.quaternion.copy(b.parent!.getWorldQuaternion(Q3).invert()).multiply(lower); b.updateWorldMatrix(false, false);
    c.quaternion.copy(c.parent!.getWorldQuaternion(Q3).invert()).multiply(hand); a.updateWorldMatrix(false, true);
    for (const s of l.own) s.read(); this.spot(l);
  }

  /** Moves elbow and hand by a correction kept in the frame of the bone the limb hangs on; reads one back with `shifted`. */
  shift(l: Limb, from: Float32Array, i: number) {
    let any = 0; for (let k = 0; k < 6; k++) any = Math.max(any, Math.abs(from[i + k])); if (any < 5e-5) return;
    l.bones[0].parent!.getWorldQuaternion(Q); const [s, e0, w0] = l.pose, [, e, w] = l.now;
    e.copy(e0).add(A.fromArray(from, i).applyQuaternion(Q)); w.copy(w0).add(A.fromArray(from, i + 3).applyQuaternion(Q));
    e.sub(s).setLength(l.length[0]).add(s); w.sub(e).setLength(l.length[1]).add(e); this.bend(l);
  }
  shifted(l: Limb, to: Float32Array, i: number) {
    l.bones[0].parent!.getWorldQuaternion(Q).invert();
    A.subVectors(l.pose[1], l.clip[0]).applyQuaternion(Q).toArray(to, i); A.subVectors(l.pose[2], l.clip[1]).applyQuaternion(Q).toArray(to, i + 3);
  }

  /** Brings the hand of an arm (the foot of a leg) as near to a place as its bones allow; the elbow stays on its side. */
  reach(l: Limb, place: T.Vector3) {
    const [s] = l.pose, [, e, w] = l.now;
    for (let i = 0; i < 6; i++) { w.copy(place); e.sub(w).setLength(l.length[1]).add(w); e.sub(s).setLength(l.length[0]).add(s); w.sub(e).setLength(l.length[1]).add(e); }
    this.bend(l);
  }

  /** Pushes one limb out of `solids`; `share` of each push it takes itself. True when it moved. */
  private free(l: Limb, solids: { solid: Solid; share: number; own: boolean }[], rounds: number) {
    const [s, e0, w0] = l.pose, [, e, w] = l.now, skin = this.skin * this.scale, p = new T.Vector3(), de = new T.Vector3(), dw = new T.Vector3(), te = new T.Vector3(), tw = new T.Vector3(); let moved = false;
    for (let round = 0; round < rounds; round++) {
      let any = false;
      for (const probe of l.probes) for (const { solid, share, own } of solids) {
        // Near the shoulder the arm grows out of the torso, near the hip the leg does.
        if (own && (l.kind === "arm" ? solid.name === "torso" || solid.name === "head" ? probe.s < .8 : probe.s < .8 : probe.s < 1.1)) continue;
        de.subVectors(e, e0); dw.subVectors(w, w0);
        const k = probe.s <= 1 ? 0 : probe.s >= 2 ? 1 : probe.s - 1, up = probe.s <= 1 ? probe.s : 1 - k;
        p.copy(probe.at).addScaledVector(de, up).addScaledVector(dw, k);
        const deep = solid.depth(p) + skin; if (deep <= 1e-4 || deep < skin - .5) continue;
        // Two own arms part sideways, each to its side: folded hands and crossed fists have no other clear way out.
        if (own && l.kind === "arm" && share < 1 && deep > .012) { te.subVectors(s, this.limbs[l.side === "L" ? 1 : 0].now[0]).normalize(); OUT.lerp(te, .6).normalize(); }
        // Elbow and hand can only swing around the joint above them: push along what is left of the way out.
        te.subVectors(e, s).normalize(); te.multiplyScalar(-OUT.dot(te)).add(OUT); tw.subVectors(w, e).normalize(); tw.multiplyScalar(-OUT.dot(tw)).add(OUT);
        const f = deep * share / Math.max(.25, up * up * te.lengthSq() + k * k * tw.lengthSq()); e.addScaledVector(te, f * up); w.addScaledVector(tw, f * k); moved = true; if (deep > 4e-4) any = true;
        // The elbow keeps its distance from the shoulder, the hand from the elbow.
        e.sub(s).setLength(l.length[0]).add(s); w.sub(e).setLength(l.length[1]).add(e);
      }
      if (!any) break;
    }
    if (moved) this.bend(l);
    return moved;
  }
  /** Moves all limbs out of this body and `others` (both already read). */
  solve(others: readonly Body[] = [], rounds = 10) {
    let moved = false;
    for (const l of this.limbs) {
      const list: { solid: Solid; share: number; own: boolean }[] = [];
      const reach = l.length[0] + l.length[1] + .25 * this.scale, near = (s: Solid) => s.mid.distanceTo(l.now[0]) < s.radius + reach;
      for (const solid of this.solids.values()) {
        if (l.own.includes(solid) || this.gone.has(solid.name)) continue;
        const arm = /^(upperArm|forearm|hand)/.test(solid.name);
        // Arms make way for legs, not the other way round; the torso's outline includes skirt and belt, in which legs belong.
        if (l.kind === "leg" && (arm || solid.name === "torso")) continue;
        if (near(solid)) list.push({ solid, share: arm || (l.kind === "leg" && solid.name !== "torso" && solid.name !== "head") ? .55 : 1, own: true });
      }
      for (const o of others) for (const solid of o.solids.values()) if (!o.gone.has(solid.name) && near(solid)) list.push({ solid, share: /^(forearm|hand)/.test(solid.name) || (l.kind === "leg" && /^(shin|foot)/.test(solid.name)) ? .55 : 1, own: false });
      if (this.free(l, list, rounds)) moved = true;
    }
    return moved;
  }
  /** How far `other` has to move along `axis` (m, at most 0.8) until head, trunk, shoulders and thighs of both only just touch. */
  apart(other: Body, axis: T.Vector3) {
    const p = new T.Vector3(), solids = (b: Body) => [...b.solids.values()].filter(s => /^(torso|head|thigh)/.test(s.name) && !b.gone.has(s.name)), touch = .008 * this.scale;
    const sides = ([[this, other, -1], [other, this, 1]] as [Body, Body, number][]).map(([a, b, sign]) => ({ probes: a.core.filter(c => !a.gone.has(c.part)), solids: solids(b), sign }));
    const meets = (way: number) => sides.some(({ probes, solids, sign }) => probes.some(probe => { p.copy(probe.at).addScaledVector(axis, sign * way); return solids.some(solid => solid.depth(p) > touch); }));
    let way = 0; while (way < .8 && meets(way)) way += .03;
    if (!way) return 0;
    let near = way - .03; for (let i = 0; i < 4; i++) { const mid = (near + way) / 2; if (meets(mid)) near = mid; else way = mid; }
    return way;
  }
}

/** Frames per second of a solved track: twice the clips' own, since fast hands would else pass through a body between two frames. */
const FPS = 60;
/** Share of a correction kept from one frame to the next where nothing pushes any more. */
const KEEP = .88;
/** Corrections of a whole clip or scene: `apply(t)` turns the limbs of all bodies as solved, after the clips have posed them. */
export interface SolvedTrack { apply(t: number): void; /** Largest way of a hand or foot (m). */ readonly most: number }

/**
 * Solves a clip (one body) or a scene (two) from end to end. Frame by frame alone a hand between two ways out would
 * jump from one to the other; here each frame starts where the last one left off, the corrections are smoothed over
 * time, so an arm gives way before it would touch, and solved once more. `sample(t)` poses the figures by their clips,
 * `aim(t)` may move hands to where they belong (`Body.reach`) before the bodies push them out.
 */
export function solveTrack(bodies: readonly Body[], length: number, loop: boolean, sample: (t: number) => void, aim?: (t: number) => void): SolvedTrack {
  const n = Math.max(1, Math.round(length * FPS)), frames = loop ? n : n + 1, limbs = bodies.flatMap(b => b.limbs.map(limb => ({ b, limb }))), size = limbs.length * 6;
  let track = new Float32Array(frames * size); const row = new Float32Array(size), at = (f: number) => loop ? (f + frames) % frames : Math.min(frames - 1, Math.max(0, f));
  const frame = (f: number) => { for (const b of bodies) b.restore(); sample(f / FPS); for (const b of bodies) b.read(); };
  const solve = (f: number) => {
    frame(f); limbs.forEach(({ b, limb }, i) => b.shift(limb, row, i * 6)); aim?.(f / FPS);
    for (let pass = 0; pass < 3; pass++) { let moved = false; for (const b of bodies) if (b.solve(bodies.filter(o => o !== b))) moved = true; if (!moved) break; }
    limbs.forEach(({ b, limb }, i) => b.shifted(limb, track, f * size + i * 6));
  };
  const smooth = (kernel: readonly number[]) => {
    const next = new Float32Array(track.length), r = (kernel.length - 1) / 2;
    for (let f = 0; f < frames; f++) for (let k = -r; k <= r; k++) { const from = at(f + k) * size, w = kernel[k + r]; for (let i = 0; i < size; i++) next[f * size + i] += track[from + i] * w; }
    track = next;
  };
  // A loop runs in twice, so its first frame knows its last.
  for (let f = loop ? -Math.min(frames, 16) : 0; f < frames; f++) { solve(at(f)); for (let i = 0; i < size; i++) row[i] = track[at(f) * size + i] * KEEP; }
  for (const kernel of [[.04, .1, .2, .32, .2, .1, .04], [.06, .24, .4, .24, .06]]) {
    smooth(kernel);
    const start = track.slice(); for (let f = 0; f < frames; f++) { row.set(start.subarray(f * size, (f + 1) * size)); solve(f); }
  }
  smooth([.12, .76, .12]);
  for (const b of bodies) b.restore();
  let most = 0; for (let i = 0; i < track.length; i += 3) most = Math.max(most, Math.hypot(track[i], track[i + 1], track[i + 2]));
  return {
    most,
    apply(t) {
      const f = loop ? ((t * FPS) % n + n) % n : Math.min(frames - 1, Math.max(0, t * FPS)), i = Math.floor(f), a = at(i) * size, b = at(i + 1) * size, k = f - i;
      for (let j = 0; j < size; j++) row[j] = track[a + j] + (track[b + j] - track[a + j]) * k;
      for (const body of bodies) body.read();
      limbs.forEach(({ b: body, limb }, j) => body.shift(limb, row, j * 6));
    }
  };
}

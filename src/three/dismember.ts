import * as T from "three";
import { solidOf, type SolidName } from "./bodySolver";
import { randomFrom, type Fluid } from "./impactEffects";

/**
 * Takes a figure apart without touching its model: head, chest, belly, arms and legs come off at given moments. Every
 * triangle belongs to the part its corners hang on most. What stays keeps its skeleton and gets caps of flesh and bone
 * on the cuts; what comes off is frozen in the pose it had and flies on by itself. `set(t)` shows the figure as it is
 * at that moment, so a timeline can run back and forth.
 */
type Side = "L" | "R";
export type Piece = "head" | "chest" | "belly" | `${"arm" | "forearm" | "thigh" | "shin"}${Side}`;
export const PIECES: readonly Piece[] = ["head", "chest", "belly", "armL", "armR", "forearmL", "forearmR", "thighL", "thighR", "shinL", "shinR"];
/** The solids (bodySolver.ts) that are gone with a piece. */
export const SOLIDS: Record<Piece, readonly SolidName[]> = {
  head: ["head"], chest: ["torso"], belly: ["torso"], armL: ["upperArmL"], armR: ["upperArmR"], forearmL: ["forearmL", "handL"], forearmR: ["forearmR", "handR"],
  thighL: ["thighL"], thighR: ["thighR"], shinL: ["shinL", "footL"], shinR: ["shinR", "footR"]
};
/** `at` in seconds. */
export interface Cut { at: number; pieces: readonly Piece[] }
export interface Fragment {
  piece: Piece; at: number;
  /** Axes of the world, origin in the middle of the piece; `from` is where it was when it came off. */
  group: T.Group; from: T.Vector3;
  /** Longest direction and half its length (m). */
  long: T.Vector3; reach: number;
  /** Height of the middle above the lowest point when the piece is turned like this. */
  low(turn: T.Quaternion): number;
}
export interface Dismembered { fragments: Fragment[]; set(t: number): void; /** Middle (rest pose, world) and half the width of the cut between two pieces. */ joint(a: Piece, b: Piece): { at: T.Vector3; wide: number } | undefined; dispose(): void }

const LOWER_TRUNK = /^(pelvis|spine_01|Hips|Spine)$/;
/** The piece a bone belongs to; loose things (capes, straps) go with what they hang on. */
export function pieceOf(bone: T.Object3D | null): Piece {
  for (let b = bone; b; b = b.parent) {
    const solid = solidOf(b.name); if (!solid) continue;
    if (solid === "torso") return LOWER_TRUNK.test(b.name) ? "belly" : "chest";
    if (solid === "head") return "head";
    const side = solid.slice(-1) as Side, part = solid.slice(0, -1);
    return `${part === "upperArm" ? "arm" : part === "hand" ? "forearm" : part === "foot" ? "shin" : part as "forearm" | "thigh" | "shin"}${side}`;
  }
  return "belly";
}

/** Profile of a cut from its rim to its middle: distance from the middle, height, flesh (0) or bone (1), shade. The bone sticks out by one. */
const PROFILE = [[1, 0, 0, .8], [.84, .10, 0, 1.15], [.58, .05, 0, .55], [.30, .12, 0, .8], [.24, .12, 1, .8], [.20, 1, 1, 1], [0, 1.08, 1, .7]] as const;
/** How far the bone sticks out, in half widths of the cut: outer pieces drag a long splinter along, the body keeps a stump. */
const splinter = (own: Piece, other: Piece) => { const outer = /^(forearm|shin|arm|thigh)/; return own === "head" ? .1 : other === "head" ? .35 : outer.test(own) && !/^(chest|belly)$/.test(own) && PIECES.indexOf(own) > PIECES.indexOf(other) ? .95 : .42; };

interface Source { mesh: T.SkinnedMesh; tris: number[][]; shown: boolean; full: T.BufferGeometry; states: (T.BufferGeometry | undefined)[] }
interface Cap { own: Piece; other: Piece; mesh: T.SkinnedMesh }

/** `sample` poses the figure (world matrices included) at a time; `skin`: another look for what has come off. */
export function dismember(figure: T.Object3D, cuts: readonly Cut[], sample: (t: number) => void, fluid: Fluid, skin: (own: T.Material) => T.Material = m => m): Dismembered {
  const order = [...cuts].sort((a, b) => a.at - b.at), made: { dispose(): void }[] = [], sources: Source[] = [], caps: Cap[] = [], rigid: { mesh: T.Mesh; piece: Piece; shown: boolean }[] = [];
  const joints = new Map<string, { at: T.Vector3; wide: number }>(), flesh = new T.Color(fluid.glow ? 0x7a1c08 : 0x9c1a1c), bone = new T.Color(0xf1dfc0), random = randomFrom(911);
  const raw = new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, side: T.DoubleSide, emissive: fluid.glow ?? 0x000000, emissiveIntensity: fluid.glow ? .55 : 0 }); made.push(raw);
  /** Pieces that are off once the first `n` moments have passed. */
  const gone: ReadonlySet<Piece>[] = [new Set()]; for (const c of order) gone.push(new Set([...gone.at(-1)!, ...c.pieces]));
  const when = (p: Piece) => order.find(c => c.pieces.includes(p))?.at ?? Infinity;

  sample(0); figure.updateMatrixWorld(true);
  const meshes: T.Mesh[] = []; figure.traverse(o => { if ((o as T.Mesh).isMesh && !o.userData.gilding) meshes.push(o as T.Mesh); });
  for (const mesh of meshes) {
    if (!(mesh as T.SkinnedMesh).isSkinnedMesh) { rigid.push({ mesh, piece: pieceOf(mesh.parent), shown: mesh.visible }); continue; }
    const skinned = mesh as T.SkinnedMesh, g = skinned.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const of = skinned.skeleton.bones.map(b => PIECES.indexOf(pieceOf(b))), share = new Float32Array(pos.count * PIECES.length);
    for (let v = 0; v < pos.count; v++) for (let k = 0; k < 4; k++) share[v * PIECES.length + of[si.getComponent(v, k)]] += sw.getComponent(v, k);
    const n = g.index ? g.index.count : pos.count, id = (i: number) => g.index ? g.index.getX(i) : i, tris: number[][] = PIECES.map(() => []);
    // Corners at one place belong together, whatever seam lies between them.
    const weld = new Map<string, number>(), same = new Int32Array(pos.count);
    for (let v = 0; v < pos.count; v++) { const key = `${Math.round(pos.getX(v) * 2e4)}/${Math.round(pos.getY(v) * 2e4)}/${Math.round(pos.getZ(v) * 2e4)}`, found = weld.get(key); if (found === undefined) weld.set(key, v); same[v] = found ?? v; }
    const edges = new Map<string, [piece: number, a: number, b: number]>(), seams = new Map<number, Map<number, number[]>>(), middle = PIECES.map(() => ({ sum: new T.Vector3(), n: 0 })), p = new T.Vector3();
    for (let i = 0; i < n; i += 3) {
      const at = [id(i), id(i + 1), id(i + 2)]; let best = 0, most = -1;
      for (let q = 0; q < PIECES.length; q++) { const sum = at.reduce((s, v) => s + share[v * PIECES.length + q], 0); if (sum > most) { most = sum; best = q; } }
      tris[best].push(...at); for (const v of at) { middle[best].sum.add(p.fromBufferAttribute(pos, v)); middle[best].n++; }
      for (let k = 0; k < 3; k++) {
        const a = same[at[k]], b = same[at[(k + 1) % 3]]; if (a === b) continue;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`, first = edges.get(key); if (!first) { edges.set(key, [best, a, b]); continue; }
        if (first[0] === best) continue;
        const pair = Math.min(first[0], best) * 100 + Math.max(first[0], best), next = seams.get(pair) ?? new Map<number, number[]>(); seams.set(pair, next);
        next.set(a, [...next.get(a) ?? [], b]); next.set(b, [...next.get(b) ?? [], a]);
      }
    }
    sources.push({ mesh: skinned, tris, shown: skinned.visible, full: g, states: gone.map((off, i) => {
      if (!i) return g;
      const index = tris.flatMap((list, q) => off.has(PIECES[q]) ? [] : list); if (!index.length) return undefined;
      const rest = new T.BufferGeometry(); made.push(rest); for (const name of Object.keys(g.attributes)) rest.setAttribute(name, g.attributes[name]);
      rest.morphAttributes = g.morphAttributes; rest.morphTargetsRelative = g.morphTargetsRelative; rest.setIndex(index); return rest;
    }) });
    for (const [pair, next] of seams) {
      const a = Math.floor(pair / 100), b = pair % 100, whole = [PIECES[a], PIECES[b]].every(q => when(q) === when(PIECES[a])) && when(PIECES[a]) === Infinity; if (whole) continue;
      const seen = new Set<number>(), across = middle[b].sum.clone().divideScalar(Math.max(1, middle[b].n)).sub(p.copy(middle[a].sum).divideScalar(Math.max(1, middle[a].n)));
      const built = [a, b].map(q => ({ own: PIECES[q], other: PIECES[q === a ? b : a], corners: [] as number[], shade: [] as number[], source: [] as number[], faces: [] as number[] }));
      for (const start of next.keys()) {
        if (seen.has(start)) continue;
        const loop = [start]; seen.add(start);
        for (let v = start; ;) { const to = next.get(v)!.find(w => !seen.has(w)); if (to === undefined) break; loop.push(to); seen.add(to); v = to; }
        if (loop.length < 6) continue;
        const center = loop.reduce((s, v) => s.add(p.fromBufferAttribute(pos, v)), new T.Vector3()).divideScalar(loop.length), wide = loop.reduce((s, v) => s + p.fromBufferAttribute(pos, v).distanceTo(center), 0) / loop.length;
        // The cut faces from one piece to the other.
        const normal = new T.Vector3(), u = new T.Vector3(), w = new T.Vector3(); loop.forEach((v, i) => { u.fromBufferAttribute(pos, v).sub(center); w.fromBufferAttribute(pos, loop[(i + 1) % loop.length]).sub(center); normal.add(u.cross(w)); });
        if (normal.lengthSq() < 1e-16) normal.copy(across); normal.normalize(); if (normal.dot(across) < 0) normal.negate();
        const key = `${PIECES[a]}|${PIECES[b]}`, known = joints.get(key), world = mesh.localToWorld(skinned.applyBoneTransform(loop[0], center.clone())), scale = mesh.matrixWorld.getMaxScaleOnAxis() * new T.Matrix4().multiplyMatrices(skinned.skeleton.bones[si.getX(loop[0])].matrixWorld, skinned.skeleton.boneInverses[si.getX(loop[0])]).getMaxScaleOnAxis() / (skinned.bindMode === "attached" ? mesh.matrixWorld.getMaxScaleOnAxis() : 1);
        if (!known || known.wide < wide * scale) joints.set(key, { at: world, wide: wide * scale });
        for (const cap of built) {
          const side = cap.own === PIECES[a] ? 1 : -1, base = cap.corners.length / 3, count = loop.length, out = splinter(cap.own, cap.other), torn = loop.map(() => random());
          for (const [r, high, white, tone] of PROFILE) loop.forEach((v, i) => {
            const ragged = r < 1 && !white ? (torn[i] - .5) * .22 : 0, lift = wide * side * (white && high >= 1 ? out * high * (1 - .22 * torn[i]) : high + ragged);
            p.fromBufferAttribute(pos, v).lerp(center, 1 - r).addScaledVector(normal, lift); cap.corners.push(p.x, p.y, p.z); cap.source.push(v);
            const c = flesh.clone().lerp(bone, white ? .92 - .45 * (torn[i] > .7 ? 1 : 0) : 0).multiplyScalar(tone * (.8 + .4 * torn[i])); cap.shade.push(c.r, c.g, c.b);
          });
          for (let r = 0; r + 1 < PROFILE.length; r++) for (let i = 0; i < count; i++) { const c = base + r * count + i, d = base + r * count + (i + 1) % count; cap.faces.push(c, d, c + count, d, d + count, c + count); }
        }
      }
      for (const cap of built) {
        if (!cap.faces.length) continue;
        const shape = new T.BufferGeometry(); made.push(shape); shape.setAttribute("position", new T.Float32BufferAttribute(cap.corners, 3)); shape.setAttribute("color", new T.Float32BufferAttribute(cap.shade, 3)); shape.setIndex(cap.faces); shape.computeVertexNormals();
        // The whole cap moves with the bones of its rim's first corner, so bone and flesh stay stiff.
        shape.setAttribute("skinIndex", new T.Uint16BufferAttribute(cap.source.flatMap(v => [0, 1, 2, 3].map(k => si.getComponent(v, k))), 4)); shape.setAttribute("skinWeight", new T.Float32BufferAttribute(cap.source.flatMap(v => [0, 1, 2, 3].map(k => sw.getComponent(v, k))), 4));
        const lid = new T.SkinnedMesh(shape, raw); lid.bind(skinned.skeleton, skinned.bindMatrix); lid.bindMode = skinned.bindMode; lid.frustumCulled = false; lid.visible = false; lid.castShadow = true; lid.userData.gilding = true;
        lid.position.copy(skinned.position); lid.quaternion.copy(skinned.quaternion); lid.scale.copy(skinned.scale); skinned.parent!.add(lid); lid.updateMatrixWorld(true);
        caps.push({ own: cap.own, other: cap.other, mesh: lid });
      }
    }
  }

  // What comes off, frozen in the pose of its moment.
  const fragments: Fragment[] = [], v = new T.Vector3(), w = new T.Vector3();
  const freeze = (mesh: T.Mesh, list: readonly number[], look: T.Material | T.Material[]) => {
    const g = mesh.geometry, own = new T.BufferGeometry(), slot = new Map<number, number>(), order: number[] = [], skinned = (mesh as T.SkinnedMesh).isSkinnedMesh ? mesh as T.SkinnedMesh : undefined; made.push(own);
    const index = list.map(i => { let s = slot.get(i); if (s === undefined) { s = order.length; slot.set(i, s); order.push(i); } return s; });
    const place = new Float32Array(order.length * 3), out = new Float32Array(order.length * 3), pos = g.attributes.position, normal = g.attributes.normal, turn = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
    order.forEach((i, k) => {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(place, k * 3); if (!normal) return;
      w.fromBufferAttribute(normal, i);
      if (skinned) { v.fromBufferAttribute(pos, i); const tip = v.clone().addScaledVector(w, .001); skinned.applyBoneTransform(i, v); skinned.applyBoneTransform(i, tip); w.copy(tip).sub(v); }
      w.applyMatrix3(turn).normalize().toArray(out, k * 3);
    });
    own.setAttribute("position", new T.BufferAttribute(place, 3)); if (normal) own.setAttribute("normal", new T.BufferAttribute(out, 3));
    for (const name of Object.keys(g.attributes)) {
      if (/^(position|normal|tangent|skinIndex|skinWeight)$/.test(name)) continue;
      const from = g.attributes[name], size = from.itemSize, values = new Float32Array(order.length * size);
      order.forEach((i, k) => { for (let c = 0; c < size; c++) values[k * size + c] = from.getComponent(i, c); }); own.setAttribute(name, new T.BufferAttribute(values, size));
    }
    own.setIndex(index); const made3 = new T.Mesh(own, look); made3.castShadow = true; return made3;
  };
  const looks = new Map<T.Material, T.Material>(), lookOf = (m: T.Material | T.Material[]) => { const one = Array.isArray(m) ? m[0] : m; let l = looks.get(one); if (!l) looks.set(one, l = skin(one)); return l; };
  order.forEach((cut, k) => {
    sample(cut.at); figure.updateMatrixWorld(true); for (const s of sources) s.mesh.skeleton.update();
    for (const piece of cut.pieces) {
      const group = new T.Group(), box = new T.Box3(), q = PIECES.indexOf(piece), parts: T.Mesh[] = [];
      for (const s of sources) if (s.shown && s.tris[q].length) parts.push(freeze(s.mesh, s.tris[q], lookOf(s.mesh.material)));
      for (const c of caps) if (c.own === piece) parts.push(freeze(c.mesh, Array.from(c.mesh.geometry.index!.array), raw));
      for (const r of rigid) if (r.shown && r.piece === piece) { const g = r.mesh.geometry, n = g.index?.count ?? g.attributes.position.count; parts.push(freeze(r.mesh, Array.from({ length: n }, (_, i) => g.index ? g.index.getX(i) : i), lookOf(r.mesh.material))); }
      if (!parts.length) continue;
      for (const m of parts) { m.geometry.computeBoundingBox(); if (!isLine(m)) box.union(m.geometry.boundingBox!); }
      if (box.isEmpty()) continue;
      const from = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()), points: number[] = [];
      for (const m of parts) { m.geometry.translate(-from.x, -from.y, -from.z); group.add(m); if (isLine(m)) continue; const at = m.geometry.attributes.position, step = Math.max(1, Math.floor(at.count / 160)); for (let i = 0; i < at.count; i += step) points.push(at.getX(i), at.getY(i), at.getZ(i)); }
      group.visible = false; group.name = `Teil ${piece}`;
      const { long, reach } = axisOf(points, size);
      fragments.push({ piece, at: order[k].at, group, from, long, reach, low(turn) { let least = 0; for (let i = 0; i < points.length; i += 3) least = Math.min(least, v.set(points[i], points[i + 1], points[i + 2]).applyQuaternion(turn).y); return -least; } });
    }
  });

  return {
    fragments, joint: (a, b) => joints.get(`${a}|${b}`) ?? joints.get(`${b}|${a}`),
    set(t) {
      let n = 0; while (n < order.length && t >= order[n].at) n++;
      const off = gone[n];
      for (const s of sources) { const g = s.states[n]; s.mesh.visible = s.shown && Boolean(g); if (g && s.mesh.geometry !== g) s.mesh.geometry = g; }
      for (const r of rigid) r.mesh.visible = r.shown && !off.has(r.piece);
      for (const c of caps) c.mesh.visible = !off.has(c.own) && off.has(c.other);
      for (const f of fragments) f.group.visible = t >= f.at;
    },
    dispose() {
      for (const s of sources) { s.mesh.geometry = s.full; s.mesh.visible = s.shown; } for (const r of rigid) r.mesh.visible = r.shown;
      for (const c of caps) c.mesh.removeFromParent(); for (const f of fragments) f.group.removeFromParent(); for (const m of made) m.dispose();
    }
  };
}
/** An outline drawn around a figure: it goes along but has no weight. */
const isLine = (m: T.Mesh) => (m.material as T.Material).side === T.BackSide;
/** Direction in which a cloud of points is longest (power iteration on its spread). */
function axisOf(points: readonly number[], size: T.Vector3) {
  const m = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < points.length; i += 3) { const [x, y, z] = [points[i], points[i + 1], points[i + 2]]; m[0] += x * x; m[1] += y * y; m[2] += z * z; m[3] += x * y; m[4] += x * z; m[5] += y * z; }
  const long = size.clone().normalize(), next = new T.Vector3();
  for (let i = 0; i < 24; i++) { next.set(m[0] * long.x + m[3] * long.y + m[4] * long.z, m[3] * long.x + m[1] * long.y + m[5] * long.z, m[4] * long.x + m[5] * long.y + m[2] * long.z); if (next.lengthSq() < 1e-18) break; long.copy(next.normalize()); }
  let reach = 0; for (let i = 0; i < points.length; i += 3) reach = Math.max(reach, Math.abs(points[i] * long.x + points[i + 1] * long.y + points[i + 2] * long.z));
  return { long, reach };
}

const G = 9.81;
/** A piece thrown at its moment: it flies, bounces once, tips over onto its long side and stays. */
export function throwPiece(f: Fragment, v: T.Vector3, axis: T.Vector3, spin: number, floor = 0) {
  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), long = new T.Vector3(), flat = new T.Vector3(), way = axis.clone().normalize();
  let high = f.reach * .5, t1 = 0;
  for (let i = 0; i < 4; i++) { const drop = Math.max(.001, f.from.y - floor - high); t1 = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * G * drop))) / G; high = f.low(q1.setFromAxisAngle(way, spin * t1)); }
  const land = f.from.clone().addScaledVector(v, t1).setY(floor + high);
  long.copy(f.long).applyQuaternion(q1); flat.copy(long).setY(0); if (flat.lengthSq() < 1e-4) flat.set(.3, 0, 1); flat.normalize();
  q2.setFromUnitVectors(long, flat).multiply(q1); const rest = f.low(q2), up = Math.min(2.2, Math.abs(v.y - G * t1) * .3), t2 = (up + Math.sqrt(up * up + 2 * G * Math.max(0, high - rest))) / G, slide = .42;
  /** Where the piece is `t` seconds after its moment. */
  const at = (t: number, out: T.Vector3) => { if (t < t1) return out.copy(f.from).addScaledVector(v, t).setY(f.from.y + v.y * t - G / 2 * t * t); const k = Math.min(t - t1, t2); return out.copy(land).addScaledVector(v, slide * k).setY(k >= t2 ? floor + rest : land.y + up * k - G / 2 * k * k); };
  return {
    at, landed: f.at + t1,
    set(t: number) { const u = Math.max(0, t - f.at); at(u, f.group.position); if (u < t1) f.group.quaternion.setFromAxisAngle(way, spin * u); else f.group.quaternion.slerpQuaternions(q1, q2, T.MathUtils.smoothstep(u, t1, t1 + Math.max(.08, t2))); }
  };
}

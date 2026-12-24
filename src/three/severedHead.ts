import * as T from "three";

/**
 * Takes the head off a figure without touching its model: triangles that hang on the head bone move into a rigid
 * group, the body keeps the rest, and both cuts close with a cap. `set(true)` shows the parted figure, `set(false)`
 * the whole one, so a timeline can run back and forth.
 */
export interface SeveredHead {
  /** The head by itself: origin in its middle, axes of the head bone. Place it in the world. */
  group: T.Group;
  /** Middle of the head and of the cut, in the head bone's axes and its units. */
  middle: T.Vector3; neck: T.Vector3;
  /** The turn that sets the head upright, facing +Z. */
  upright: T.Quaternion;
  set(parted: boolean): void;
  dispose(): void;
}

const CAP_RIM = new T.Color(), CAP_CORE = new T.Color(0xf0d9b8);
/** Cap on the cut: rings of a loop towards its middle, the innermost pale like bone. */
const RINGS = [1, .62, .34, 0];

export function severHead(figure: T.Object3D, boneName: string, neckName: string, flesh: number, glow = 0): SeveredHead | undefined {
  figure.updateMatrixWorld(true);
  const bone = figure.getObjectByName(boneName) as T.Bone | undefined, neckBone = figure.getObjectByName(neckName) as T.Bone | undefined;
  if (!bone || !neckBone) return undefined;
  const group = new T.Group(), inner = new T.Group(); group.add(inner);
  const geometries: T.BufferGeometry[] = [], swaps: ((parted: boolean) => void)[] = [], stumps: T.Object3D[] = [], bounds = new T.Box3();
  const neck = new T.Vector3(); let widest = 0;
  CAP_RIM.setHex(flesh);
  const flat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: 0, side: T.DoubleSide, emissive: glow || 0x000000, emissiveIntensity: glow ? 1.4 : 0 });
  const upright = new T.Quaternion(), under = new Set<T.Object3D>(); bone.traverse(o => under.add(o));
  let rested = false;

  const meshes: T.Mesh[] = [];
  // The gold of the statue waits hidden on the same figure (finisherEffects.ts); it is no part of the head.
  figure.traverse(o => { if ((o as T.Mesh).isMesh && !o.userData.gilding) meshes.push(o as T.Mesh); });
  for (const mesh of meshes) {
    const skinned = (mesh as T.SkinnedMesh).isSkinnedMesh ? mesh as T.SkinnedMesh : undefined;
    if (!skinned) {
      // Rigid pieces on the head (caps, horns, a robot's head) go along as they are.
      if (!under.has(mesh)) continue;
      const copy = new T.Mesh(mesh.geometry, mesh.material); copy.castShadow = true;
      copy.applyMatrix4(new T.Matrix4().copy(bone.matrixWorld).invert().multiply(mesh.matrixWorld));
      mesh.geometry.computeBoundingBox(); bounds.union(mesh.geometry.boundingBox!.clone().applyMatrix4(copy.matrix));
      inner.add(copy);
      const shown = mesh.visible; swaps.push(parted => { mesh.visible = shown && !parted; });
      continue;
    }
    const bones = skinned.skeleton.bones, on = bones.map(b => under.has(b)), at = bones.indexOf(bone);
    if (at < 0) continue;
    const g = skinned.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    // From the model's rest shape into the head bone.
    const toBone = new T.Matrix4().multiplyMatrices(skinned.skeleton.boneInverses[at], skinned.bindMatrix);
    if (!rested) {
      // The rest pose faces +Z: the bone's axes seen from there.
      const rest = new T.Matrix4().copy(skinned.skeleton.boneInverses[at]).invert();
      rest.decompose(new T.Vector3(), upright, new T.Vector3()); rested = true;
    }
    const share = new Float32Array(pos.count);
    for (let v = 0; v < pos.count; v++) for (let k = 0; k < 4; k++) if (on[si.getComponent(v, k)]) share[v] += sw.getComponent(v, k);
    const n = g.index ? g.index.count : pos.count, id = (i: number) => g.index ? g.index.getX(i) : i;
    const head: number[] = [], body: number[] = [];
    for (let i = 0; i < n; i += 3) { const a = id(i), b = id(i + 1), c = id(i + 2); (share[a] + share[b] + share[c] > 1.5 ? head : body).push(a, b, c); }
    if (!head.length) continue;
    // Head: only its corners, moved into the bone.
    const slot = new Map<number, number>(), order: number[] = [];
    const index = head.map(v => { let s = slot.get(v); if (s === undefined) { s = order.length; slot.set(v, s); order.push(v); } return s; });
    const own = new T.BufferGeometry(); geometries.push(own);
    for (const name of Object.keys(g.attributes)) {
      if (name === "skinIndex" || name === "skinWeight") continue;
      const from = g.attributes[name], size = from.itemSize, values = new Float32Array(order.length * size);
      order.forEach((v, i) => { for (let k = 0; k < size; k++) values[i * size + k] = from.getComponent(v, k); });
      own.setAttribute(name, new T.BufferAttribute(values, size));
    }
    own.setIndex(index); own.applyMatrix4(toBone); own.computeBoundingBox(); bounds.union(own.boundingBox!);
    const part = new T.Mesh(own, skinned.material); part.castShadow = true; inner.add(part);
    if (!body.length) { const shown = skinned.visible; swaps.push(parted => { skinned.visible = shown && !parted; }); continue; }
    // Body: the same corners, fewer triangles.
    const rest = new T.BufferGeometry(); geometries.push(rest);
    for (const name of Object.keys(g.attributes)) rest.setAttribute(name, g.attributes[name]);
    rest.morphAttributes = g.morphAttributes; rest.morphTargetsRelative = g.morphTargetsRelative; rest.setIndex(body);

    // The cut: edges with the head on one side and the body on the other (seams joined by position).
    const weld = new Map<string, number>(), sameAs = (v: number) => {
      const key = `${Math.round(pos.getX(v) * 2e4)}/${Math.round(pos.getY(v) * 2e4)}/${Math.round(pos.getZ(v) * 2e4)}`;
      const found = weld.get(key); if (found !== undefined) return found; weld.set(key, v); return v;
    };
    const edges = (list: number[]) => { const all = new Map<string, [number, number]>(); for (let i = 0; i < list.length; i += 3) for (let k = 0; k < 3; k++) { const a = sameAs(list[i + k]), b = sameAs(list[i + (k + 1) % 3]); if (a !== b) all.set(a < b ? `${a}-${b}` : `${b}-${a}`, [a, b]); } return all; };
    const mine = edges(head), theirs = edges(body), next = new Map<number, number[]>();
    for (const [key, [a, b]] of mine) if (theirs.has(key)) { next.set(a, [...next.get(a) ?? [], b]); next.set(b, [...next.get(b) ?? [], a]); }
    const seen = new Set<number>(), loops: number[][] = [];
    for (const start of next.keys()) {
      if (seen.has(start)) continue;
      const loop = [start]; seen.add(start);
      for (let v = start; ;) { const to = next.get(v)!.find(w => !seen.has(w)); if (to === undefined) break; loop.push(to); seen.add(to); v = to; }
      if (loop.length > 5) loops.push(loop);
    }
    // The cap curves into the neck and into the head, so neither shows a lid sticking out.
    const rest0 = (b: T.Bone) => new T.Vector3().setFromMatrixPosition(new T.Matrix4().copy(skinned.bindMatrix).invert().multiply(new T.Matrix4().copy(skinned.skeleton.boneInverses[bones.indexOf(b)]).invert()));
    const axis = bones.includes(neckBone) ? rest0(bone).sub(rest0(neckBone)).multiplyScalar(.38) : new T.Vector3(), depth: number[] = [];
    const p = new T.Vector3(), corners: number[] = [], source: number[] = [], shade: number[] = [], faces: number[] = [];
    for (const loop of loops) {
      const middle = new T.Vector3(); for (const v of loop) middle.add(p.fromBufferAttribute(pos, v)); middle.divideScalar(loop.length);
      // The widest cut is the neck itself; the others belong to a collar or a beard.
      const width = Math.max(...loop.map(v => p.fromBufferAttribute(pos, v).distanceTo(middle)));
      if (width > widest) { widest = width; neck.copy(middle).applyMatrix4(toBone); }
      const base = corners.length / 3, count = loop.length;
      for (const r of RINGS) for (const v of loop) {
        p.fromBufferAttribute(pos, v).lerp(middle, 1 - r);
        corners.push(p.x, p.y, p.z); depth.push(1 - r); source.push(v);
        const c = CAP_RIM.clone().lerp(CAP_CORE, r < .5 ? .85 : 0).multiplyScalar(r === .62 ? .6 : 1); shade.push(c.r, c.g, c.b);
      }
      for (let r = 0; r + 1 < RINGS.length; r++) for (let i = 0; i < count; i++) { const a = base + r * count + i, b = base + r * count + (i + 1) % count; faces.push(a, b, a + count, b, b + count, a + count); }
    }
    let stump: T.SkinnedMesh | undefined;
    if (faces.length) {
      const sunk = (side: number) => new T.Float32BufferAttribute(corners.map((c, i) => c + side * depth[Math.floor(i / 3)] * axis.getComponent(i % 3)), 3);
      const cap = new T.BufferGeometry(); geometries.push(cap);
      cap.setAttribute("position", sunk(-1)); cap.setAttribute("color", new T.Float32BufferAttribute(shade, 3)); cap.setIndex(faces); cap.computeVertexNormals();
      const lid = cap.clone().setAttribute("position", sunk(1)).applyMatrix4(toBone); lid.computeVertexNormals(); geometries.push(lid);
      inner.add(new T.Mesh(lid, flat));
      cap.setAttribute("skinIndex", new T.Uint16BufferAttribute(source.flatMap(v => [0, 1, 2, 3].map(k => si.getComponent(v, k))), 4));
      cap.setAttribute("skinWeight", new T.Float32BufferAttribute(source.flatMap(v => [0, 1, 2, 3].map(k => sw.getComponent(v, k))), 4));
      stump = new T.SkinnedMesh(cap, flat); stump.bind(skinned.skeleton, skinned.bindMatrix); stump.bindMode = skinned.bindMode;
      stump.frustumCulled = false; stump.visible = false; stump.position.copy(skinned.position); stump.quaternion.copy(skinned.quaternion); stump.scale.copy(skinned.scale);
      skinned.parent!.add(stump); stumps.push(stump);
    }
    swaps.push(parted => { skinned.geometry = parted ? rest : g; if (stump) stump.visible = parted; });
  }
  if (!inner.children.length) { flat.dispose(); return undefined; }
  const middle = bounds.getCenter(new T.Vector3());
  inner.position.copy(middle).negate(); group.visible = false;
  if (!widest) neck.copy(bone.worldToLocal(neckBone.getWorldPosition(new T.Vector3())));
  return {
    group, middle, neck, upright,
    set(parted) { for (const swap of swaps) swap(parted); group.visible = parted; },
    dispose() { for (const swap of swaps) swap(false); group.removeFromParent(); for (const s of stumps) s.removeFromParent(); for (const g of geometries) g.dispose(); flat.dispose(); }
  };
}

import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Bake immobile, untextured scenery into a few vertex-coloured draw calls. Textured, see-through, hidden, instanced and
 * skinned meshes and sprites stay as they are; what casts or takes no shadow keeps that. `moving`: parts of the group that
 * are moved or changed later, left out with all they carry.
 */
export function batchScenery(group: T.Group, moving: readonly T.Object3D[] = []) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const batches = new Map<string, { material: T.MeshStandardMaterial; geometry: T.BufferGeometry[]; casts: boolean; takes: boolean }>();
  const sources: T.Mesh[] = [], originals = new Set<T.BufferGeometry>();
  const visit = (object: T.Object3D) => {
    if (!object.visible || moving.includes(object)) return;
    bake(object); object.children.forEach(visit);
  };
  const bake = (object: T.Object3D) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial) || object.material.map) return;
    if (object instanceof T.InstancedMesh || object instanceof T.SkinnedMesh || object.material.transparent) return;
    const material = object.material;
    const key = [material.roughness, material.metalness, material.flatShading, material.side, material.emissive.getHex(), material.emissiveIntensity, object.castShadow, object.receiveShadow].join("/");
    let batch = batches.get(key);
    if (!batch) {
      const copy = material.clone(); copy.color.set(0xffffff); copy.vertexColors = true;
      batch = { material: copy, geometry: [], casts: object.castShadow, takes: object.receiveShadow }; batches.set(key, batch);
    }
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, object.matrixWorld));
    const count = geometry.getAttribute("position").count, colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) material.color.toArray(colors, i * 3);
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    for (const attr of Object.keys(geometry.attributes)) if (!["position", "normal", "color"].includes(attr)) geometry.deleteAttribute(attr);
    batch.geometry.push(geometry); sources.push(object); originals.add(object.geometry);
  };
  visit(group);
  for (const source of sources) source.removeFromParent();
  for (const batch of batches.values()) {
    const geometry = mergeGeometries(batch.geometry, false)!;
    batch.geometry.forEach(g => g.dispose()); geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, batch.material);
    mesh.castShadow = batch.casts; mesh.receiveShadow = batch.takes; mesh.matrixAutoUpdate = false; group.add(mesh);
  }
  originals.forEach(g => g.dispose());
}

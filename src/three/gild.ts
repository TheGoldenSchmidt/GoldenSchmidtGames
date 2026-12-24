import * as T from "three";
import { owner } from "./impactEffects";

/** Turns a figure to gold from the feet up: a second skin over every mesh, cut off at a height. `set(height)` in metres. */
export function gild(figure: T.Object3D) {
  const own = owner(), plane = new T.Plane(new T.Vector3(0, -1, 0), 0), look = own.keep(new T.MeshStandardMaterial({ color: 0xf6bd35, metalness: .35, roughness: .28, emissive: 0x7a4708, emissiveIntensity: .55, clippingPlanes: [plane], polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const meshes: T.Mesh[] = [], skins: T.Mesh[] = [];
  figure.traverse(o => { const mesh = o as T.Mesh; if (mesh.isMesh && mesh.visible && !Array.isArray(mesh.material) && mesh.material.side !== T.BackSide) meshes.push(mesh); });
  for (const mesh of meshes) {
    const from = mesh as T.SkinnedMesh, skin: T.Mesh = from.isSkinnedMesh ? new T.SkinnedMesh(mesh.geometry, look) : new T.Mesh(mesh.geometry, look);
    skin.position.copy(mesh.position); skin.quaternion.copy(mesh.quaternion); skin.scale.copy(mesh.scale); skin.morphTargetInfluences = mesh.morphTargetInfluences; skin.morphTargetDictionary = mesh.morphTargetDictionary;
    if (from.isSkinnedMesh) { const own = skin as T.SkinnedMesh; own.bindMode = from.bindMode; own.bind(from.skeleton, from.bindMatrix); }
    skin.frustumCulled = false; mesh.parent!.add(skin); skins.push(skin);
  }
  return { set(height: number) { plane.constant = height; for (const s of skins) s.visible = height > .01; }, dispose() { for (const s of skins) s.removeFromParent(); own.dispose(); } };
}

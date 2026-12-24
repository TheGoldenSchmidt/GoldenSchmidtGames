import * as T from "three";

/** A second skin of one material over every mesh of a figure; it follows the pose. Outlines get none. */
export function coat(figure: T.Object3D, look: T.Material) {
  const under: T.Mesh[] = [], skins: T.Mesh[] = [], lines: T.Mesh[] = [];
  figure.traverse(o => { const mesh = o as T.Mesh; if (!mesh.isMesh || !mesh.visible || Array.isArray(mesh.material)) return; (mesh.material.side === T.BackSide ? lines : under).push(mesh); });
  for (const mesh of under) {
    const from = mesh as T.SkinnedMesh, skin: T.Mesh = from.isSkinnedMesh ? new T.SkinnedMesh(mesh.geometry, look) : new T.Mesh(mesh.geometry, look);
    skin.position.copy(mesh.position); skin.quaternion.copy(mesh.quaternion); skin.scale.copy(mesh.scale); skin.morphTargetInfluences = mesh.morphTargetInfluences; skin.morphTargetDictionary = mesh.morphTargetDictionary;
    if (from.isSkinnedMesh) { const own = skin as T.SkinnedMesh; own.bindMode = from.bindMode; own.bind(from.skeleton, from.bindMatrix); }
    skin.frustumCulled = false; mesh.parent!.add(skin); skins.push(skin);
  }
  return {
    show(on: boolean) { for (const s of skins) s.visible = on; },
    /** Leaves only the second skin: the figure itself goes to a layer no camera looks at. */
    alone(on: boolean) { for (const m of [...under, ...lines]) m.layers.set(on ? 1 : 0); },
    dispose() { for (const m of [...under, ...lines]) m.layers.set(0); for (const s of skins) s.removeFromParent(); }
  };
}

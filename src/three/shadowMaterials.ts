import * as T from "three";

/**
 * Depth materials for the shadow pass, one per way a mesh is transformed. three.js uses a single one for all and looks
 * its program up anew whenever a skinned mesh follows a plain or an instanced one, many times in every picture.
 */
export class ShadowMaterials {
  private kinds = new Map<string, T.MeshDepthMaterial>();
  assign(scene: T.Object3D) {
    scene.traverse(object => {
      const mesh = object as T.Mesh;
      if (!mesh.isMesh || !mesh.castShadow || mesh.customDepthMaterial) return;
      // For cut-out surfaces three.js makes copies of its own that carry the picture.
      if ((Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some(m => m.alphaTest > 0 || m.alphaToCoverage || "alphaMap" in m && m.alphaMap || "displacementMap" in m && m.displacementMap)) return;
      const { morphAttributes } = mesh.geometry, instanced = mesh as T.InstancedMesh, morphs = morphAttributes.position ?? morphAttributes.normal ?? morphAttributes.color;
      const kind = [(mesh as T.SkinnedMesh).isSkinnedMesh, instanced.isInstancedMesh, Boolean(instanced.instanceColor), Boolean(instanced.morphTexture), Boolean(morphAttributes.position), Boolean(morphAttributes.normal), Boolean(morphAttributes.color), morphs?.length ?? 0].join();
      let material = this.kinds.get(kind);
      if (!material) this.kinds.set(kind, material = new T.MeshDepthMaterial());
      mesh.customDepthMaterial = material;
    });
  }
  dispose() { this.kinds.forEach(material => material.dispose()); this.kinds.clear(); }
}

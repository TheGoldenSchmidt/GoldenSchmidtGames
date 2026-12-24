import * as T from "three";
import { noiseTexture } from "./fireEffects";
import { owner } from "./impactEffects";
import { uprightOf } from "./skeletonBody";

/**
 * Burns a figure away: it chars, holes with a glowing rim eat through it from the head down, and nothing is left. The
 * pattern sticks to the body (it follows the rest shape, not the pose). The model's own materials stay untouched:
 * every mesh gets a copy for the time being and its own one back with `dispose`.
 */
export interface BurnAway { /** `char` 0 … 1 blackens, `gone` 0 … 1 eats away. */ set(char: number, gone: number): void; dispose(): void }

export function burnAway(figure: T.Object3D, height: number): BurnAway {
  const own = owner(), uniforms = { uChar: { value: 0 }, uGone: { value: 0 }, uBurnNoise: { value: own.keep(noiseTexture()) } };
  const meshes: { mesh: T.Mesh; was: T.Material | T.Material[]; shown: boolean; shade: boolean }[] = [], box = new T.Box3(), all = new T.Box3(), rest = new T.Matrix4();
  // Rest shape of a mesh; rigid pieces hang on a bone and are taken where they are now.
  const restOf = (mesh: T.Mesh) => (mesh as T.SkinnedMesh).isSkinnedMesh ? rest.copy(uprightOf((mesh as T.SkinnedMesh).skeleton)).multiply((mesh as T.SkinnedMesh).bindMatrix) : rest.copy(figure.matrixWorld).invert().multiply(mesh.matrixWorld);
  figure.updateMatrixWorld(true);
  figure.traverse(o => { const mesh = o as T.Mesh; if (!mesh.isMesh) return; if ((mesh as T.SkinnedMesh).isSkinnedMesh) { mesh.geometry.computeBoundingBox(); all.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(restOf(mesh))); } meshes.push({ mesh, was: mesh.material, shown: mesh.visible, shade: mesh.castShadow }); });
  const low = all.min.y, tall = Math.max(1e-6, all.max.y - low);
  for (const { mesh, was } of meshes) {
    const skinned = (mesh as T.SkinnedMesh).isSkinnedMesh, scale = skinned ? height / tall : 1, matrix = new T.Matrix4().makeScale(scale, scale, scale).multiply(new T.Matrix4().makeTranslation(0, skinned ? -low : 0, 0)).multiply(restOf(mesh));
    const burn = (from: T.Material) => {
      const look = own.keep(from.clone()), before = from.onBeforeCompile, key = from.customProgramCacheKey.call(from), outline = from.side === T.BackSide;
      if (!outline) look.side = T.DoubleSide;
      look.onBeforeCompile = (shader, renderer) => {
        before.call(from, shader, renderer); Object.assign(shader.uniforms, uniforms, { uBurnRest: { value: matrix }, uBurnHigh: { value: height } });
        shader.vertexShader = shader.vertexShader.replace("void main() {", "uniform mat4 uBurnRest; varying vec3 vBurn;\nvoid main() {\n  vBurn = (uBurnRest * vec4(position, 1.)).xyz;");
        shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform float uChar; uniform float uGone; uniform float uBurnHigh; uniform sampler2D uBurnNoise; varying vec3 vBurn;\nvoid main() {\n  float burnAt = (texture2D(uBurnNoise, vBurn.xy * 1.9).r + texture2D(uBurnNoise, vBurn.zy * 1.9 + .37).r) * .5 * .62 + (1. - clamp(vBurn.y / uBurnHigh, 0., 1.)) * .55;\n  if (burnAt < uGone * 1.2 - .02) discard;")
          .replace("#include <opaque_fragment>", `#include <opaque_fragment>
  float burnRim = burnAt - (uGone * 1.2 - .02), burnt = clamp(uChar * smoothstep(1.25, .1, burnAt) * 1.5 + step(.001, uGone) * smoothstep(.34, .06, burnRim), 0., 1.);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.018, .012, .009) + gl_FragColor.rgb * .05, burnt);
  gl_FragColor.rgb += step(.001, uGone) * (smoothstep(.11, .0, burnRim) * vec3(2.6, .55, .04) + smoothstep(.035, .0, burnRim) * vec3(2., 1.6, .5));`);
      };
      look.customProgramCacheKey = () => `burn-${key}`;
      return look;
    };
    mesh.material = Array.isArray(was) ? was.map(burn) : burn(was);
  }
  return {
    set(char, gone) {
      uniforms.uChar.value = char; uniforms.uGone.value = gone;
      for (const m of meshes) { const line = !Array.isArray(m.was) && m.was.side === T.BackSide; m.mesh.visible = m.shown && gone < 1 && !(line && gone > 0); m.mesh.castShadow = m.shade && gone < .6; }
    },
    dispose() { for (const m of meshes) { m.mesh.material = m.was; m.mesh.visible = m.shown; m.mesh.castShadow = m.shade; } own.dispose(); }
  };
}

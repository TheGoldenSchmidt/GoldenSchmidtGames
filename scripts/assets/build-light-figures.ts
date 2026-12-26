/**
 * Shorter triangle lists for the figures the games offer → public/models/<file>.light.bin beside each model.
 *
 * The own models have 33,000 to 45,000 triangles, made for the fight stage. Boards and arenas show up to six at once,
 * each a few dozen pixels tall; there `riggedFigure(…, light)` draws about a quarter of the triangles. The vertices stay
 * those of the model, so textures, bones and clips fit unchanged and a list is only about 60 KB.
 *
 * File: vertex count and index count of every mesh in the order of the loaded scene (uint32), then all indices (uint16).
 * scripts/light-figures-test.ts compares the lists with the models. After changing a model:
 *
 *   npx tsx scripts/assets/build-light-figures.ts     (a few seconds)
 */
import { writeFile } from "node:fs/promises";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { LIGHT_FILES, meshesOf } from "../../src/three/riggedFigure";
import { loadModel } from "../figure-kit";

/** Share of the triangles that stays, unless that would move the surface further than `ERROR` (share of the size). */
const SHARE = .25, ERROR = .02;
/** Normal and UV against the shape: with less weight on the UV, triangles reach across texture seams and show splinters. */
const WEIGHTS = [.1, .1, .1, 3, 3];

await MeshoptSimplifier.ready;
for (const file of LIGHT_FILES) {
  const meshes = meshesOf((await loadModel(`${file}.glb`)).scene), counts: number[] = [], indices: number[] = [];
  let full = 0;
  for (const { geometry } of meshes) {
    const { position, normal, uv } = geometry.attributes, count = position.count;
    const places = new Float32Array(count * 3), looks = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      places.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
      looks.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv?.getX(i) ?? 0, uv?.getY(i) ?? 0], i * 5);
    }
    const all = geometry.index ? Uint32Array.from(geometry.index.array) : Uint32Array.from({ length: count }, (_, i) => i);
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(all, places, 3, looks, 5, WEIGHTS, null, Math.round(all.length / 3 * SHARE) * 3, ERROR, ["Permissive"]);
    counts.push(count, kept.length); indices.push(...kept); full += all.length;
  }
  await writeFile(new URL(`../../public/models/${file}.light.bin`, import.meta.url), Buffer.concat([Buffer.from(Uint32Array.from(counts).buffer), Buffer.from(Uint16Array.from(indices).buffer)]));
  console.log(`${file}: ${full / 3} → ${indices.length / 3} Dreiecke`);
}

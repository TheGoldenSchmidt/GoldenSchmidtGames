import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CHARACTERS } from "../shared/characters";
import { FIGURE_SPECS, LIGHT_FILES, lightModel, meshesOf, riggedFigure } from "../src/three/riggedFigure";
import { sourceOf, FILE as SUN } from "./assets/build-unity-sonnenschmied.mjs";
import { loadModel, nodeKit } from "./figure-kit";

// Every figure of the games has a shorter triangle list that belongs to its model as it is now.
assert.equal(LIGHT_FILES.size, CHARACTERS.length);
for (const file of LIGHT_FILES) {
  const { scene } = await loadModel(`${file}.glb`), bytes = await readFile(new URL(`../public/models/${file}.light.bin`, import.meta.url));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, light = lightModel(scene, buffer);
  assert.ok(light, `${file}: Liste passt nicht zum Modell, siehe scripts/assets/build-light-figures.ts`);
  let full = 0, fewer = 0;
  for (const { geometry } of meshesOf(scene)) {
    const short = light.get(geometry)!, index = short.index!;
    full += (geometry.index ?? geometry.attributes.position).count / 3; fewer += index.count / 3;
    assert.ok(index.count > 0 && index.count % 3 === 0, `${file}: jedes Netz bleibt sichtbar`);
    assert.ok((index.array as Uint16Array).every(i => i < geometry.attributes.position.count), `${file}: nur Ecken des Modells`);
    assert.equal(short.attributes.position, geometry.attributes.position, `${file}: dieselben Ecken, also dieselben Knochen und Texturen`);
  }
  assert.ok(fewer < full * .32 && fewer < 13000, `${file}: ${fewer} von ${full} Dreiecken`);
  // A list of another state of the model is refused; the figure then keeps all its triangles.
  const other = buffer.slice(0); new Uint32Array(other, 0, 1)[0]++;
  assert.equal(lightModel(scene, other), undefined); assert.equal(lightModel(scene, buffer.slice(0, -2)), undefined); assert.equal(lightModel(scene, new ArrayBuffer(4)), undefined);
}
// Both versions stand and move alike; the light one shows when asked for.
const id = "rig_max", kit = await nodeKit([id]), own = kit.own[(FIGURE_SPECS[id] as { file: string }).file];
const list = await readFile(new URL("../public/models/max_hornhelm.light.bin", import.meta.url));
own.light = lightModel(own.scene, list.buffer.slice(list.byteOffset, list.byteOffset + list.byteLength) as ArrayBuffer);
const triangles = (light: boolean) => {
  const figure = riggedFigure(kit, id, 0, 0x398fe2, 1.65, undefined, light);
  figure.setLoop("jog"); figure.update(.2);
  assert.ok(Math.abs(figure.group.userData.stride) > .02, "Laufen meldet den Schritt");
  figure.setLoop("idle"); figure.update(.2); assert.equal(figure.group.userData.stride, 0, "Stehen hat keinen Schritt");
  return meshesOf(figure.group).reduce((sum, mesh) => sum + (mesh.geometry.index ?? mesh.geometry.attributes.position).count / 3, 0);
};
assert.ok(triangles(true) * 3 < triangles(false));
// Unity's own version of the Sonnenschmied belongs to the same model and lost neither bones nor clips.
const sun = await readFile(new URL(`../public/models/${SUN}`, import.meta.url)), unitySun = await readFile(new URL(`../unity/GoldenSchmidtUnity/Assets/GSG/Models/${SUN}`, import.meta.url));
const json = (glb: Buffer) => JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")), [web, unity] = [json(sun), json(unitySun)];
assert.equal(unity.asset.extras.source, sourceOf(sun), "Unity-Sonnenschmied veraltet: node scripts/assets/build-unity-sonnenschmied.mjs");
const names = (doc: any) => doc.skins[0].joints.map((i: number) => doc.nodes[i].name), tracks = (doc: any) => doc.animations.map((a: any) => [a.name, a.channels.map((c: any) => `${doc.nodes[c.target.node].name}.${c.target.path}`)]);
assert.deepEqual(names(unity), names(web)); assert.deepEqual(tracks(unity), tracks(web));
assert.ok(unity.meshes.length < 12 && unity.meshes.reduce((n: number, m: any) => n + unity.accessors[m.primitives[0].indices].count / 3, 0) < 18000);
console.log("Leichte Figuren passen zu ihren Modellen.");

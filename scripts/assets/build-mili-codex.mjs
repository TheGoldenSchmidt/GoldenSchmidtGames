/**
 * Rebuild the v4 mobile asset with the portrait sculpt, retaining the body clips, facial rig and
 * sparse facial targets. Run from the repository root with node scripts/assets/build-mili-codex.mjs.
 */
import { writeFileSync } from "node:fs";
import * as T from "three";
import { PNG } from "pngjs";
import { writeGlb } from "./glb-embed.mjs";
import { applyPortrait, glbEditor, readMiliSource } from "./mili-face.mjs";
import { addMiliAnimations } from "./mili-codex-animations.mjs";
import { fitBody } from "./mili-codex-body.mjs";
import { ponytail, strandMap } from "./mili-ponytail.mjs";

const editor = glbEditor(readMiliSource()), { json, bin, typed, mesh, bounds, addView } = editor;

await fitBody({ json, mesh, typed, bounds });
// Skin and inverse binds are now fitted. Bake before adding any new buffer views.
await addMiliAnimations({ source: writeGlb(json, bin), json, attribute });

applyPortrait(editor);

function attribute(data, type, dim) {
  const componentType = data instanceof Uint16Array ? 5123 : data instanceof Uint8Array ? 5121 : 5126;
  return json.accessors.push({ bufferView: addView(data), componentType, type, count: data.length / dim }) - 1;
}
const { pos, normal, uv, col, index } = ponytail();
const joints = [], weights = [];
const bones = json.skins[0].joints.map(id => json.nodes[id].name);
const influences = ["Head", "Hair.R", "Chest"].map(name => bones.indexOf(name));
for (let i = 0; i < pos.length; i += 3) {
  const length = 1 - T.MathUtils.smoothstep(pos[i + 1], 1.45, 1.61);
  joints.push(...influences, 0);
  weights.push(1 - length, .32 * length, .68 * length, 0);
}
const attributes = {
  POSITION: attribute(Float32Array.from(pos), "VEC3", 3), NORMAL: attribute(normal, "VEC3", 3),
  TEXCOORD_0: attribute(Float32Array.from(uv), "VEC2", 2), COLOR_0: attribute(Float32Array.from(col), "VEC3", 3),
  JOINTS_0: attribute(Uint8Array.from(joints), "VEC4", 4), WEIGHTS_0: attribute(Float32Array.from(weights), "VEC4", 4)
};
bounds(json.accessors[attributes.POSITION], pos);
const hair = json.images.push({ name: "Strands", mimeType: "image/png", bufferView: addView(PNG.sync.write(strandMap(), { colorType: 2 })) }) - 1;
const texture = json.textures.push({ sampler: 0, source: hair }) - 1;
const blond = json.materials.push({ name: "Honey", doubleSided: true, pbrMetallicRoughness: {
  baseColorTexture: { index: texture }, roughnessFactor: .55, metallicFactor: 0
} }) - 1;
const name = "Hair_Ponytail";
const pony = json.meshes.push({ name, primitives: [{ attributes, material: blond, indices: attribute(Uint16Array.from(index), "SCALAR", 1) }] }) - 1;
json.scenes[0].nodes.push(json.nodes.push({ name, mesh: pony, skin: 0, extras: { extra: true } }) - 1);
const loose = ["Hair_Waves_Cards", "Hair_Flyaways", "Hair_Scalp"];
json.nodes.find(n => n.name === "Mili_Rig").extras = { looks: [{ id: "haar", name: "Frisur", options: [
  { id: "braun", name: "Braun offen", show: loose, hide: [name] },
  { id: "zopf", name: "Blonder Zopf", show: [name], hide: loose }
] }] };

writeFileSync("public/models/lab/mili_codex.glb", editor.pack());

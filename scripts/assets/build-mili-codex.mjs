/**
 * Rebuild the v4 mobile asset with the portrait sculpt, retaining the body clips, facial rig and
 * sparse facial targets. Run from the repository root with node scripts/assets/build-mili-codex.mjs.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as T from "three";
import { PNG } from "pngjs";
import { readGlb, writeGlb } from "./glb-embed.mjs";
import { sculptPortrait, eyes, lashes, makeup } from "./mili-portrait.mjs";
import { addMiliAnimations } from "./mili-codex-animations.mjs";
import { fitBody } from "./mili-codex-body.mjs";
import { ponytail, strandMap } from "./mili-ponytail.mjs";

const source = readFileSync("src/3DModels/Mili Codex/Game/Mili_Character_Mobile.glb");
if (createHash("sha256").update(source).digest("hex") !== "992fec0a8cd8cfe2c5eb0103f6b5b9962bef7f9598e0991f350d6000ea79be2a")
  throw new Error("Als Quelle die unveränderte Mili-v4-GLB angeben (siehe RIG.md).");

const { json, bin } = readGlb(source);
const views = json.bufferViews.map(v => bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
const typed = (id, Type) => new Type(views[id].buffer, views[id].byteOffset, views[id].length / Type.BYTES_PER_ELEMENT);
const material = name => json.materials.find(m => m.name === name);
const mesh = name => json.meshes[json.nodes.find(n => n.name === name).mesh];

function bounds(accessor, values) {
  const box = new T.Box3().setFromArray(values);
  if (accessor.sparse) box.expandByPoint(new T.Vector3());
  accessor.min = box.min.toArray();
  accessor.max = box.max.toArray();
}

/** Move each keyed eyelid through the same field as its rest position (blink and squint stay attached). */
function reshape(name, deform) {
  const m = mesh(name), p = m.primitives[0], attr = p.attributes;
  const array = id => typed(json.accessors[id].bufferView, Float32Array);
  const position = array(attr.POSITION), uv = array(attr.TEXCOORD_0), before = position.slice();
  const point = i => new T.Vector3().fromArray(before, 3 * i);
  const move = (v, i) => deform(v, uv[2 * i], uv[2 * i + 1], i);
  for (let i = 0; i < position.length / 3; i++) move(point(i), i).toArray(position, 3 * i);
  bounds(json.accessors[attr.POSITION], position);
  m.extras?.targetNames?.forEach((key, k) => {
    if (!/^(Blink|EyeSquint)/.test(key)) return;
    const a = json.accessors[p.targets[k].POSITION], { indices, values } = a.sparse;
    const delta = typed(values.bufferView, Float32Array);
    typed(indices.bufferView, indices.componentType === 5121 ? Uint8Array : Uint16Array).forEach((i, j) => {
      const end = point(i).add(new T.Vector3().fromArray(delta, 3 * j));
      move(end, i).sub(new T.Vector3().fromArray(position, 3 * i)).toArray(delta, 3 * j);
    });
    bounds(a, delta);
  });

  // Preserve the artist's smoothing across UV seams. Rotate normals by the local change of slope.
  const geometry = new T.BufferGeometry();
  geometry.setIndex(new T.BufferAttribute(typed(json.accessors[p.indices].bufferView, Uint16Array), 1));
  geometry.setAttribute("position", new T.BufferAttribute(before, 3));
  geometry.computeVertexNormals();
  const old = geometry.attributes.normal.clone();
  geometry.setAttribute("position", new T.BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  const normal = array(attr.NORMAL), rot = new T.Quaternion(), vector = new T.Vector3();
  for (let i = 0; i < old.count; i++) {
    rot.setFromUnitVectors(vector.fromBufferAttribute(old, i), new T.Vector3().fromBufferAttribute(geometry.attributes.normal, i));
    vector.fromArray(normal, 3 * i).applyQuaternion(rot).normalize().toArray(normal, 3 * i);
  }
  if (attr.TANGENT !== undefined) {
    geometry.setAttribute("normal", new T.BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
    geometry.setAttribute("tangent", new T.BufferAttribute(array(attr.TANGENT), 4));
  }
  return geometry;
}

await fitBody({ json, mesh, typed, bounds });
// Skin and inverse binds are now fitted. Bake before adding any new buffer views.
await addMiliAnimations({ source: writeGlb(json, bin), json, attribute });

// Fit the bottom of the head to the existing collar. The two meshes in v4 touch at
// the seam, but their normals diverge sharply and the upper ring flares out above it.
const body = mesh("Arcade Mili | Costume").primitives[0].attributes;
const vectors = id => new T.BufferAttribute(typed(json.accessors[id].bufferView, Float32Array), 3);
const skinPosition = vectors(body.POSITION), skinNormal = vectors(body.NORMAL);
const collar = [];
for (let i = 0; i < skinPosition.count; i++) {
  if (Math.abs(skinPosition.getY(i) - 1.4925) < .0008) collar.push({
    point: new T.Vector3().fromBufferAttribute(skinPosition, i),
    normal: new T.Vector3().fromBufferAttribute(skinNormal, i)
  });
}
sculptPortrait(reshape, collar);
const skin = material("Skin | warm rose");
skin.normalTexture.scale = .42;
skin.occlusionTexture.strength = .28;
const cosmetics = json.images.push({ name: "Gloss", mimeType: "image/png", bufferView: addView(PNG.sync.write(makeup(), { colorType: 2 })) }) - 1;
skin.emissiveTexture = { index: json.textures.push({ sampler: 0, source: cosmetics }) - 1 };
skin.emissiveFactor = [.58, .54, .52];
material("Brow").emissiveFactor = [.021, .009, .004];
material("Brow").alphaCutoff = .20;
material("Lash").alphaCutoff = .14;
material("Brow").pbrMetallicRoughness.roughnessFactor = .92;
views[json.images.find(i => i.name === "Lashes").bufferView] = PNG.sync.write(lashes());
const eye = json.images.find(i => i.name === "Eyes");
eye.mimeType = "image/png";
views[eye.bufferView] = PNG.sync.write(eyes(), { colorType: 2 });
const iris = material("Eyes");
iris.emissiveTexture = iris.pbrMetallicRoughness.baseColorTexture;
iris.emissiveFactor = [.65, .56, .53];

function addView(data) {
  views.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  return json.bufferViews.push({ buffer: 0 }) - 1;
}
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

// Pack all original and new views on four-byte boundaries.
const parts = [];
let length = 0;
for (const [i, bytes] of views.entries()) {
  const pad = (4 - length % 4) % 4;
  if (pad) { parts.push(Buffer.alloc(pad)); length += pad; }
  Object.assign(json.bufferViews[i], { byteOffset: length, byteLength: bytes.length });
  parts.push(bytes); length += bytes.length;
}
json.buffers[0].byteLength = length;
writeFileSync("public/models/lab/mili_codex.glb", writeGlb(json, Buffer.concat(parts)));

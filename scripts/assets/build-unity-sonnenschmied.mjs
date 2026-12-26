/**
 * The Sonnenschmied for the Unity games: public/models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb with the same skeleton,
 * clips, face expressions and materials, but fewer parts and triangles. Unity draws every part of a figure three times
 * (picture, outline, shadow), and the original has twenty of them with a material each.
 *
 * - Opaque parts without a picture or expressions become one mesh (those seen from both sides a second one). Colours move
 *   into the vertices, roughness and metalness into a palette with one cell per material. The cloth's weave is left out:
 *   it varies by a few percent of brightness, finer than a pixel of a phone.
 * - The surface keeps about a third of its triangles (SHARE), like Max' (build-own-figures.mjs). Kept vertices are
 *   originals, so normals, bone weights and expressions stay as they are.
 * - The twelve bars of the sun cube become one mesh.
 *
 *   node scripts/assets/build-unity-sonnenschmied.mjs     (a second; writes Assets/GSG/Models)
 *
 * scripts/unity-build.mjs refuses a model made from another original.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { imagePng } from "./sdf-model.mjs";

export const FILE = "TheGoldenSchmidt_Sonnenschmied_Mobile.glb";
const SOURCE = new URL(`../../public/models/${FILE}`, import.meta.url), TARGET = new URL(`../../unity/GoldenSchmidtUnity/Assets/GSG/Models/${FILE}`, import.meta.url);

/** Thin and round parts show missing corners first. */
const SHARE = .3, SHARES = { Skin: 1, Face: .55, Glasses: 1, Frame: 1, LinenEdge: .7, Stitch: .7, Bronze: .5, Gold: .45 };
/** Furthest a surface may move, as a share of the part's size. */
const ERROR = .012;
/** Mean brightness of the weave (linear). */
const WEAVE = .838;
const CELLS = 16;

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
/** Numbers stored in fewer bits (compact-glb.mjs), as three.js reads them. */
const STEPS = { 5120: 1 / 127, 5121: 1 / 255, 5122: 1 / 32767, 5123: 1 / 65535 };
const pick = (array, size, kept) => { const out = new array.constructor(kept.length * size); kept.forEach((from, to) => { for (let c = 0; c < size; c++) out[to * size + c] = array[from * size + c]; }); return out; };
const concat = arrays => { const out = new arrays[0].constructor(arrays.reduce((n, a) => n + a.length, 0)); let at = 0; for (const a of arrays) { out.set(a, at); at += a.length; } return out; };

/** Names the original a file was made from. */
export const sourceOf = glb => createHash("sha256").update(glb).digest("hex");

export async function unitySonnenschmied(glb) {
  await MeshoptSimplifier.ready;
  const length = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + length).toString("utf8")), bin = glb.subarray(28 + length);
  const viewBytes = i => { const v = doc.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const read = i => {
    const a = doc.accessors[i], size = SIZES[a.type], Type = ARRAYS[a.componentType], bytes = viewBytes(a.bufferView), item = size * Type.BYTES_PER_ELEMENT, step = doc.bufferViews[a.bufferView].byteStride ?? item;
    if (a.sparse) throw new Error("Zahlenformat nicht vorgesehen");
    const packed = new Uint8Array(a.count * item);
    for (let k = 0; k < a.count; k++) { const at = (a.byteOffset ?? 0) + k * step; packed.set(bytes.subarray(at, at + item), k * item); }
    const values = new Type(packed.buffer);
    return a.normalized ? Float32Array.from(values, v => Math.max(v * STEPS[a.componentType], -1)) : values;
  };

  // ---- parts ----------------------------------------------------------------------------------------------
  const node = name => { const i = doc.nodes.findIndex(n => n.name === name); if (i < 0) throw new Error(`Teil fehlt: ${name}`); return i; };
  const part = index => {
    const { primitives: [p, more] } = doc.meshes[doc.nodes[index].mesh];
    if (more) throw new Error("Nur ein Material je Netz vorgesehen");
    const attributes = Object.fromEntries(Object.entries(p.attributes).map(([name, i]) => [name, { size: SIZES[doc.accessors[i].type], array: read(i) }]));
    const count = attributes.POSITION.array.length / 3;
    return { name: doc.nodes[index].name, material: doc.materials[p.material], materialIndex: p.material, attributes, targets: (p.targets ?? []).map(t => Object.fromEntries(Object.entries(t).map(([name, i]) => [name, read(i)]))),
      index: p.indices === undefined ? Uint32Array.from({ length: count }, (_, i) => i) : Uint32Array.from(read(p.indices)), extras: doc.meshes[doc.nodes[index].mesh].extras, weights: doc.meshes[doc.nodes[index].mesh].weights };
  };
  const compact = (it, index) => {
    const place = new Map(), kept = [];
    for (const i of index) if (!place.has(i)) { place.set(i, kept.length); kept.push(i); }
    return { ...it, index: Uint32Array.from(index, i => place.get(i)), attributes: Object.fromEntries(Object.entries(it.attributes).map(([name, a]) => [name, { size: a.size, array: pick(a.array, a.size, kept) }])),
      targets: it.targets.map(t => Object.fromEntries(Object.entries(t).map(([name, array]) => [name, pick(array, 3, kept)]))) };
  };
  /** Vertices that agree in everything become one: some parts carry three of their own for every triangle. */
  const weld = it => {
    const all = [...Object.values(it.attributes), ...it.targets.flatMap(t => Object.values(t).map(array => ({ size: 3, array })))], first = new Map(), to = [];
    for (let i = 0; i < it.attributes.POSITION.array.length / 3; i++) {
      const key = all.map(a => a.array.subarray(i * a.size, i * a.size + a.size).join()).join("|");
      if (!first.has(key)) first.set(key, i);
      to.push(first.get(key));
    }
    return compact(it, it.index.map(i => to[i]));
  };
  const lighter = it => {
    const share = SHARES[it.name] ?? SHARE;
    if (share === 1) return it;
    const position = Float32Array.from(it.attributes.POSITION.array), count = position.length / 3, normal = it.attributes.NORMAL.array, uv = it.material.pbrMetallicRoughness?.baseColorTexture && it.attributes.TEXCOORD_0?.array;
    // Normals, the picture's place and how far an expression moves the vertex count beside the shape.
    const columns = [[normal, 3, .1], ...(uv ? [[uv, 2, 3]] : []), ...it.targets.map(t => [t.POSITION, 3, 1])], size = columns.reduce((n, c) => n + c[1], 0);
    let extent = 0; for (let c = 0; c < 3; c++) { let low = Infinity, high = -Infinity; for (let i = c; i < position.length; i += 3) { low = Math.min(low, position[i]); high = Math.max(high, position[i]); } extent = Math.max(extent, high - low); }
    const looks = new Float32Array(count * size), weights = columns.flatMap(([, n, weight]) => Array(n).fill(weight));
    for (let i = 0; i < count; i++) { let at = i * size; for (const [k, [array, n]] of columns.entries()) for (let c = 0; c < n; c++) looks[at++] = array[i * n + c] / (k >= columns.length - it.targets.length ? extent : 1); }
    const [index] = MeshoptSimplifier.simplifyWithAttributes(it.index, position, 3, looks, size, weights, null, Math.round(it.index.length / 3 * share) * 3, ERROR, ["Permissive"]);
    return compact(it, index);
  };

  // ---- a new file, filled bit by bit ----------------------------------------------------------------------
  const out = { accessors: [], bufferViews: [] }, chunks = []; let size = 0;
  const view = bytes => { const at = size; chunks.push(bytes, Buffer.alloc((4 - bytes.length % 4) % 4)); size += bytes.length + (4 - bytes.length % 4) % 4; out.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length }); return out.bufferViews.length - 1; };
  const write = (array, type, extra = {}) => {
    const n = SIZES[type], componentType = Number(Object.entries(ARRAYS).find(([, A]) => array instanceof A)[0]), accessor = { bufferView: view(Buffer.from(array.buffer, array.byteOffset, array.byteLength)), componentType, count: array.length / n, type, ...extra };
    if (extra.bounds) { delete accessor.bounds; accessor.min = Array(n).fill(Infinity); accessor.max = Array(n).fill(-Infinity); array.forEach((v, i) => { accessor.min[i % n] = Math.min(accessor.min[i % n], v); accessor.max[i % n] = Math.max(accessor.max[i % n], v); }); }
    out.accessors.push(accessor); return out.accessors.length - 1;
  };
  const copied = new Map();
  const copy = i => { if (!copied.has(i)) { const { type, min, max } = doc.accessors[i]; copied.set(i, write(read(i), type, { ...(min && { min }), ...(max && { max }) })); } return copied.get(i); };

  const meshes = [], materials = []; let triangles = 0;
  const materialOf = new Map(), keepMaterial = i => { if (!materialOf.has(i)) { materialOf.set(i, materials.length); materials.push(structuredClone(doc.materials[i])); } return materialOf.get(i); };
  const TYPES = { 2: "VEC2", 3: "VEC3", 4: "VEC4" };
  const addMesh = (it, material) => {
    const count = it.attributes.POSITION.array.length / 3, attributes = Object.fromEntries(Object.entries(it.attributes).map(([name, a]) => [name, write(a.array, TYPES[a.size], { ...(name === "POSITION" && { bounds: true }), ...(name === "COLOR_0" && { normalized: true }) })]));
    const primitive = { attributes, indices: write(count > 65535 ? it.index : Uint16Array.from(it.index), "SCALAR"), material };
    if (it.targets.length) primitive.targets = it.targets.map(t => Object.fromEntries(Object.entries(t).map(([name, array]) => [name, write(array, "VEC3", name === "POSITION" ? { bounds: true } : {})])));
    triangles += it.index.length / 3;
    meshes.push({ primitives: [primitive], ...(it.weights && { weights: it.weights }), ...(it.extras && { extras: it.extras }) });
    return meshes.length - 1;
  };
  const join = parts => { let at = 0; const index = concat(parts.map(p => { const moved = p.index.map(i => i + at); at += p.attributes.POSITION.array.length / 3; return moved; }));
    return { attributes: Object.fromEntries(Object.keys(parts[0].attributes).map(name => [name, { size: parts[0].attributes[name].size, array: concat(parts.map(p => p.attributes[name].array)) }])), targets: [], index }; };

  // ---- which parts belong together --------------------------------------------------------------------------
  const nodes = doc.nodes.map(n => structuredClone(n)), gone = new Set(), palette = new Uint8Array(CELLS * 4).fill(255);
  const skinned = doc.nodes.flatMap((n, i) => n.mesh !== undefined && n.skin !== undefined ? [i] : []), plain = [], sided = [], pictures = new Map();
  let cell = 0;
  for (const i of skinned) {
    const it = lighter(weld(part(i))), { pbrMetallicRoughness: pbr = {}, alphaMode, doubleSided } = it.material, map = pbr.baseColorTexture;
    const picture = map && doc.images[doc.textures[map.index].source].name !== "WovenCloth";
    if (it.targets.length || alphaMode === "BLEND") { nodes[i].mesh = addMesh(it, keepMaterial(it.materialIndex)); continue; }
    if (picture) { pictures.set(it.materialIndex, [...(pictures.get(it.materialIndex) ?? []), [i, it]]); continue; }
    const count = it.attributes.POSITION.array.length / 3, tone = map ? WEAVE : 1, factor = pbr.baseColorFactor ?? [1, 1, 1, 1], own = it.attributes.COLOR_0;
    const color = new Uint16Array(count * 4).fill(65535), uv = new Float32Array(count * 2);
    for (let v = 0; v < count; v++) { for (let c = 0; c < 3; c++) color[v * 4 + c] = Math.round(Math.min(1, factor[c] * tone * (own ? own.array[v * own.size + c] : 1)) * 65535); uv[v * 2] = (cell + .5) / CELLS; uv[v * 2 + 1] = .5; }
    if (cell === CELLS) throw new Error("Palette voll");
    palette.set([255, Math.round((pbr.roughnessFactor ?? 1) * 255), Math.round((pbr.metallicFactor ?? 1) * 255), 255], cell++ * 4);
    const { POSITION, NORMAL, JOINTS_0, WEIGHTS_0 } = it.attributes;
    (doubleSided ? sided : plain).push([i, { ...it, attributes: { POSITION, NORMAL, TEXCOORD_0: { size: 2, array: uv }, COLOR_0: { size: 4, array: color }, JOINTS_0, WEIGHTS_0 } }]);
  }
  const group = (name, parts, material) => { const [[first]] = parts; nodes[first] = { name, mesh: addMesh(join(parts.map(([, it]) => it)), material), skin: nodes[first].skin }; for (const [i] of parts.slice(1)) gone.add(i); };
  const surface = (name, extra) => { materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicRoughnessTexture: { index: 1 } }, ...extra }); return materials.length - 1; };
  group("Body", plain, surface("Body")); group("Cloth", sided, surface("Cloth", { doubleSided: true }));
  for (const [material, parts] of pictures) group("Eyes", parts, keepMaterial(material));
  const cube = node("SunCube"), bars = doc.nodes[cube].children, first = bars[0];
  nodes[cube].mesh = addMesh(part(cube), keepMaterial(part(cube).materialIndex));
  nodes[first] = { mesh: addMesh(join(bars.map(i => { const it = part(i), [x, y, z] = doc.nodes[i].translation; delete it.attributes.TEXCOORD_0; it.attributes.POSITION.array.forEach((_, k, a) => { a[k] += [x, y, z][k % 3]; }); return it; })), keepMaterial(part(first).materialIndex)) };
  nodes[cube].children = [first]; for (const i of bars.slice(1)) gone.add(i);

  // ---- the file ---------------------------------------------------------------------------------------------
  const moved = new Map(); nodes.forEach((_, i) => { if (!gone.has(i)) moved.set(i, moved.size); });
  const at = i => moved.get(i), face = doc.images.find(i => i.name !== "WovenCloth"), faceTexture = doc.textures.find(t => doc.images[t.source] === face);
  for (const m of materials) { const map = m.pbrMetallicRoughness?.baseColorTexture; if (map) map.index = 0; }
  const file = {
    asset: { ...doc.asset, extras: { source: sourceOf(glb) } }, extensionsUsed: doc.extensionsUsed?.filter(name => name !== "KHR_mesh_quantization"), scene: doc.scene,
    scenes: doc.scenes.map(s => ({ ...s, nodes: s.nodes.filter(i => !gone.has(i)).map(at) })),
    nodes: nodes.flatMap((n, i) => gone.has(i) ? [] : [{ ...n, ...(n.children && { children: n.children.filter(c => !gone.has(c)).map(at) }) }]),
    meshes, materials,
    skins: doc.skins.map(s => ({ ...s, inverseBindMatrices: copy(s.inverseBindMatrices), joints: s.joints.map(at), ...(s.skeleton !== undefined && { skeleton: at(s.skeleton) }) })),
    animations: doc.animations.map(a => ({ ...a, samplers: a.samplers.map(s => ({ ...s, input: copy(s.input), output: copy(s.output) })), channels: a.channels.map(c => ({ ...c, target: { ...c.target, node: at(c.target.node) } })) })),
    images: [{ name: face.name, mimeType: face.mimeType, bufferView: view(viewBytes(face.bufferView)) }, { name: "Surface", mimeType: "image/png", bufferView: view(imagePng(CELLS, 1, palette)) }],
    samplers: [doc.samplers[faceTexture.sampler], { magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }],
    textures: [{ source: 0, sampler: 0 }, { source: 1, sampler: 1 }],
    ...out, buffers: [{ byteLength: size }]
  };
  let json = Buffer.from(JSON.stringify(file)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8), body = Buffer.concat(chunks);
  head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + body.length, 8); head.writeUInt32LE(json.length, 12); head.write("JSON", 16);
  mid.writeUInt32LE(body.length, 0); mid.write("BIN\0", 4);
  return { glb: Buffer.concat([head, json, mid, body]), triangles, meshes: meshes.length, vertices: meshes.reduce((n, m) => n + out.accessors[m.primitives[0].attributes.POSITION].count, 0) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = await unitySonnenschmied(readFileSync(SOURCE));
  writeFileSync(TARGET, made.glb);
  console.log(`${FILE}: ${made.meshes} Netze, ${made.triangles} Dreiecke, ${made.vertices} Ecken, ${(made.glb.length / 1024).toFixed(0)} KB`);
}

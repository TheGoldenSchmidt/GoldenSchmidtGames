/**
 * Stores a .glb with fewer bytes, without a decoder (the app's CSP allows no WebAssembly) and without a visible change:
 *
 * - Identical key times, tracks and vertex data are stored once; the clip packs repeat most of theirs per bone.
 * - Rotations as 16-bit values (error below 0.003°).
 * - `mesh: true` also stores normals, texture coordinates, weights, joints and vertex colours in 8 or 16 bits
 *   (KHR_mesh_quantization, as the forge figures). Not for the kit bodies: riggedFigure.ts merges them with generated
 *   parts, whose data are floats. Positions stay exact: the body solver picks its measuring points one after the other,
 *   so hundredths of a millimetre already lead to other grips (scripts/combat-solid-test.ts).
 *
 * Compacting a compact file changes nothing.
 *
 * Command line:  node scripts/assets/compact-glb.mjs [--mesh] file.glb …
 */
import { readFileSync, writeFileSync } from "node:fs";
import { readGlb, writeGlb } from "./glb-embed.mjs";

const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const FLOAT = 5126, INT16 = 5122, INT8 = 5120, UINT16 = 5123, UINT8 = 5121;

/** The values of an accessor without gaps. */
function valuesOf({ json, bin }, accessor) {
  if (accessor.sparse || accessor.bufferView === undefined) throw new Error("Sparse Accessoren werden nicht unterstützt");
  const view = json.bufferViews[accessor.bufferView], Type = ARRAYS[accessor.componentType], width = WIDTH[accessor.type];
  const size = Type.BYTES_PER_ELEMENT, stride = view.byteStride ?? width * size, from = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = new Type(accessor.count * width), bytes = Buffer.from(values.buffer);
  for (let i = 0; i < accessor.count; i++) bin.copy(bytes, i * width * size, from + i * stride, from + i * stride + width * size);
  return values;
}

const between = (values, min, max) => values.every(v => v >= min && v <= max);
const scaled = (values, Type, factor) => Type.from(values, v => Math.round(v * factor));

/**
 * Weights of a vertex in steps of 1/255 that still add up to 1: the largest one takes the rounding error. It stays the
 * largest, the first of equal ones: the body solver (src/three/bodySolver.ts) gives the vertex to that bone.
 */
function byteWeights(values, full) {
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i += 4) {
    const sum = values[i] + values[i + 1] + values[i + 2] + values[i + 3] || full;
    let rest = 255, top = i;
    for (let k = i; k < i + 4; k++) { out[k] = Math.round(values[k] / sum * 255); rest -= out[k]; if (values[k] > values[top]) top = k; }
    out[top] += rest;
    for (let k = i; k < i + 4; k++) while (k !== top && (out[k] > out[top] || k < top && out[k] === out[top])) { out[k]--; out[top]++; }
  }
  return out;
}

/** Smaller storage of one vertex attribute, or undefined to keep it. */
function smallerAttribute(name, accessor, values) {
  const float = accessor.componentType === FLOAT;
  if (name === "NORMAL" && float && between(values, -1.001, 1.001)) return { componentType: INT8, normalized: true, values: scaled(values.map(v => Math.max(-1, Math.min(1, v))), Int8Array, 127) };
  if (/^TEXCOORD_/.test(name) && float && between(values, 0, 1)) return { componentType: UINT16, normalized: true, values: scaled(values, Uint16Array, 65535) };
  if (/^COLOR_/.test(name) && float && between(values, 0, 1)) return { componentType: UINT16, normalized: true, values: scaled(values, Uint16Array, 65535) };
  if (/^WEIGHTS_/.test(name) && accessor.componentType !== UINT8) return { componentType: UINT8, normalized: true, values: byteWeights(values, float ? 1 : 65535) };
  if (/^JOINTS_/.test(name) && accessor.componentType === UINT16 && between(values, 0, 255)) return { componentType: UINT8, values: Uint8Array.from(values) };
}

export function compactGlb(bytes, { mesh = false } = {}) {
  const glb = readGlb(Buffer.from(bytes)), { json } = glb;
  const accessors = [], views = [], chunks = [], known = new Map();
  let offset = 0, shared; // `shared`: one view for all tracks
  const put = (raw, align = 4) => { const pad = (align - offset % align) % align; if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; } const at = offset; chunks.push(raw); offset += raw.length; return at; };

  /** Adds data once; `target` is the buffer target of vertex data and indices, undefined for tracks and matrices. */
  function add(source, change, target, bounds) {
    const accessor = { ...source, ...change }, values = change?.values ?? valuesOf(glb, source), width = WIDTH[accessor.type];
    const { componentType, type, normalized } = accessor, count = source.count, item = width * values.BYTES_PER_ELEMENT;
    const stride = target === 34962 ? Math.ceil(item / 4) * 4 : item, tight = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
    const key = [componentType, type, !!normalized, count, target, tight.toString("latin1")].join("|");
    if (known.has(key)) return known.get(key);
    let raw = tight;
    if (stride !== item) { raw = Buffer.alloc(count * stride); for (let i = 0; i < count; i++) tight.copy(raw, i * stride, i * item, (i + 1) * item); }
    const entry = { bufferView: 0, componentType, count, type };
    if (normalized) entry.normalized = true;
    if (target === undefined) {
      const at = put(raw);
      shared ??= views.push({ buffer: 0, byteOffset: at, byteLength: 0 }) - 1;
      entry.bufferView = shared; views[shared].byteLength = offset - views[shared].byteOffset;
      if (at !== views[shared].byteOffset) entry.byteOffset = at - views[shared].byteOffset;
    } else entry.bufferView = views.push({ buffer: 0, byteOffset: put(raw), byteLength: raw.length, ...(stride !== item ? { byteStride: stride } : {}), target }) - 1;
    if (bounds) {
      const each = pick => Array.from({ length: width }, (_, k) => { let best = values[k]; for (let i = k; i < values.length; i += width) best = pick(best, values[i]); return best; });
      entry.min = each(Math.min); entry.max = each(Math.max);
    }
    known.set(key, accessors.push(entry) - 1);
    return accessors.length - 1;
  }

  // Tracks and matrices first (one view), then the vertex data.
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = add(json.accessors[skin.inverseBindMatrices]);
  for (const animation of json.animations ?? []) {
    const samplers = [], index = new Map();
    for (const channel of animation.channels) {
      const sampler = animation.samplers[channel.sampler], output = json.accessors[sampler.output], cubic = sampler.interpolation === "CUBICSPLINE";
      const values = channel.target.path === "rotation" && output.componentType === FLOAT && !cubic ? valuesOf(glb, output) : undefined;
      const packed = { input: add(json.accessors[sampler.input], undefined, undefined, true),
        output: add(output, values && { componentType: INT16, normalized: true, values: scaled(values.map(v => Math.max(-1, Math.min(1, v))), Int16Array, 32767) }),
        ...(sampler.interpolation && sampler.interpolation !== "LINEAR" ? { interpolation: sampler.interpolation } : {}) };
      const key = JSON.stringify(packed);
      if (!index.has(key)) index.set(key, samplers.push(packed) - 1);
      channel.sampler = index.get(key);
    }
    animation.samplers = samplers;
  }
  let quantized = false;
  for (const { primitives } of json.meshes ?? []) for (const primitive of primitives) {
    for (const [name, i] of Object.entries(primitive.attributes)) {
      const source = json.accessors[i], change = mesh ? smallerAttribute(name, source, valuesOf(glb, source)) : undefined;
      quantized ||= !!change;
      primitive.attributes[name] = add(source, change, 34962, name === "POSITION");
    }
    for (const target of primitive.targets ?? []) for (const [name, i] of Object.entries(target)) target[name] = add(json.accessors[i], undefined, 34962, name === "POSITION");
    if (primitive.indices !== undefined) primitive.indices = add(json.accessors[primitive.indices], undefined, 34963);
  }
  for (const image of json.images ?? []) if (image.bufferView !== undefined) {
    const view = json.bufferViews[image.bufferView], raw = glb.bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    image.bufferView = views.push({ buffer: 0, byteOffset: put(raw), byteLength: raw.length }) - 1;
  }
  json.accessors = accessors; json.bufferViews = views;
  const bin = Buffer.concat(chunks);
  json.buffers = [{ byteLength: bin.length }];
  if (quantized) for (const list of ["extensionsUsed", "extensionsRequired"]) json[list] = [...new Set([...json[list] ?? [], "KHR_mesh_quantization"])];
  return writeGlb(json, bin);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mesh = process.argv.includes("--mesh");
  for (const file of process.argv.slice(2).filter(a => a !== "--mesh")) {
    const before = readFileSync(file), after = compactGlb(before, { mesh });
    writeFileSync(file, after);
    console.log(`${file}: ${(before.length / 1024).toFixed(0)} → ${(after.length / 1024).toFixed(0)} KB`);
  }
}

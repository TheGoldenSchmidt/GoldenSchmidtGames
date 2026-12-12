/**
 * Images and full material definitions for .glb files written by GLTFExporter in Node, which can
 * export geometry, skins and clips but no textures (it would need a canvas). The exporter writes
 * named placeholder materials; `embed` puts the images into the binary chunk and replaces each
 * placeholder by its definition (textures named by image).
 */

/** JSON and binary chunk of a .glb. */
export function readGlb(bytes) {
  const size = bytes.readUInt32LE(12), json = JSON.parse(bytes.subarray(20, 20 + size).toString("utf8"));
  const binAt = 20 + size, binSize = bytes.readUInt32LE(binAt);
  return { json, bin: bytes.subarray(binAt + 8, binAt + 8 + binSize) };
}

/** A .glb from its JSON and binary chunk (both padded to four bytes). */
export function writeGlb(json, bin) {
  const raw = Buffer.from(JSON.stringify(json), "utf8"), text = Buffer.concat([raw, Buffer.alloc((4 - raw.length % 4) % 4, 0x20)]);
  const body = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + 8 + body.length, 8);
  head.writeUInt32LE(text.length, 12); head.write("JSON", 16);
  mid.writeUInt32LE(body.length, 0); mid.write("BIN\0", 4, "latin1");
  return Buffer.concat([head, text, mid, body]);
}

/** The bytes of an image of a .glb (`readGlb`), by index. */
export function imageBytes({ json, bin }, index) {
  const view = json.bufferViews[json.images[index].bufferView];
  return bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
}

/** The same .glb without images and texture references (Node's GLTFLoader cannot decode images). */
export function withoutImages(bytes) {
  const { json, bin } = readGlb(bytes);
  const strip = o => { for (const key of Object.keys(o)) { if (/Texture$/.test(key)) delete o[key]; else if (o[key] && typeof o[key] === "object") strip(o[key]); } };
  delete json.images; delete json.textures; delete json.samplers; strip(json.materials ?? []);
  const out = writeGlb(json, bin);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

/**
 * Embeds images and material definitions into an exported .glb.
 * `images`: { name: { mimeType, bytes } }; `materials`: { name: glTF material whose texture infos
 * name their image (`{ image: "Face", ... }` instead of `index`) }; `sampler`: one sampler for all;
 * `copyright`: the asset's credit line (licences that ask for attribution). Placeholders without a
 * definition stay as exported.
 */
export function embed(bytes, { images, materials, sampler, extensionsUsed = [], copyright }) {
  const { json, bin } = readGlb(bytes), parts = [bin], used = new Map();
  let offset = bin.length;
  json.images = []; json.textures = []; json.samplers = [sampler];
  const textureOf = name => {
    if (!used.has(name)) {
      const image = images[name];
      if (!image) throw new Error(`Bild fehlt: ${name}`);
      const pad = (4 - offset % 4) % 4;
      if (pad) { parts.push(Buffer.alloc(pad)); offset += pad; }
      json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: image.bytes.length });
      parts.push(image.bytes); offset += image.bytes.length;
      json.images.push({ name, mimeType: image.mimeType, bufferView: json.bufferViews.length - 1 });
      json.textures.push({ sampler: 0, source: json.images.length - 1 });
      used.set(name, json.textures.length - 1);
    }
    return used.get(name);
  };
  const resolve = o => {
    if (Array.isArray(o)) return o.map(resolve);
    if (!o || typeof o !== "object") return o;
    const out = {};
    for (const [key, value] of Object.entries(o)) {
      if (key === "image") out.index = textureOf(value);
      else out[key] = resolve(value);
    }
    return out;
  };
  json.materials = (json.materials ?? []).map(m => materials[m.name] ? { name: m.name, ...resolve(materials[m.name]) } : m);
  json.buffers[0].byteLength = offset;
  if (extensionsUsed.length) json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), ...extensionsUsed])];
  if (copyright) json.asset.copyright = copyright;
  return writeGlb(json, Buffer.concat(parts));
}

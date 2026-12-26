/** Figures as the app shows them, built in Node without images (textures stay empty): for tests and measurements on the real meshes. */
import { readFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FIGURE_SPECS, ownModel, riggedFigure, texturedModel, type CharacterKit, type FigureId } from "../src/three/riggedFigure";
import { withFist } from "../src/three/combatPilot";

const file = (name: string) => readFile(new URL(`../public/models/${name}`, import.meta.url));
/** A .glb without its images: Node decodes none. */
export function withoutTextures(bytes: Buffer) {
  const size = bytes.readUInt32LE(12), json = JSON.parse(bytes.subarray(20, 20 + size).toString("utf8"));
  const strip = (o: Record<string, unknown>) => { for (const key of Object.keys(o)) { if (/Texture$/.test(key)) delete o[key]; else if (o[key] && typeof o[key] === "object") strip(o[key] as Record<string, unknown>); } };
  delete json.images; delete json.textures; delete json.samplers; strip(json.materials ?? {});
  let text = Buffer.from(JSON.stringify(json)); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - text.length % 4, 0x20)]);
  const out = Buffer.concat([Buffer.alloc(20), text, bytes.subarray(20 + size)]);
  out.write("glTF", 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(text.length, 12); out.write("JSON", 16);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
/** A model of public/models without its images. */
export const loadModel = async (name: string) => new GLTFLoader().parseAsync(withoutTextures(await file(name)) as ArrayBuffer, "");

const HAIRS = ["buns", "beard", "buzzed"];
let shared: Promise<CharacterKit> | undefined;
/** The kit of `loadCharacterKit` with the own models of `ids`. */
export async function nodeKit(ids: readonly FigureId[]): Promise<CharacterKit> {
  shared ??= (async () => {
    const [m, f, anims, ...hairs] = await Promise.all([loadModel("body_m.glb"), loadModel("body_f.glb"), loadModel("anims.glb"), ...HAIRS.map(h => loadModel(`hair_${h}.glb`))]);
    const textures = new Proxy({}, { get: () => new T.Texture() }) as Record<string, T.Texture>;
    return { bodies: { m, f }, hairs: Object.fromEntries(HAIRS.map((h, i) => [h, hairs[i]])), rig: anims.scene, clips: anims.animations, textures, own: {} } as unknown as CharacterKit;
  })();
  const kit = await shared;
  for (const id of ids) {
    const spec = FIGURE_SPECS[id];
    if (spec.kind !== "own" || kit.own[spec.file]) continue;
    const gltf = await loadModel(`${spec.file}.glb`);
    kit.own[spec.file] = spec.textured ? texturedModel(gltf.scene, gltf.animations) : ownModel(gltf.scene, gltf.animations, null);
  }
  return kit;
}
export async function nodeFigure(id: FigureId, height = 1.65) { return riggedFigure(await nodeKit([id]), id, 0, 0x398fe2, height); }

const packs = new Map<string, Promise<T.AnimationClip[]>>();
/** Clips of a pack in public/models, as the stage hands them to a figure. */
export async function nodeClip(pack: string, name: string, figure: FigureId) {
  if (!packs.has(pack)) packs.set(pack, loadModel(pack).then(g => g.animations));
  const clip = (await packs.get(pack)!).find(c => c.name === name);
  if (!clip) throw new Error(`${pack}: ${name} fehlt`);
  return withFist(figure, clip);
}

/** Build both on-demand, animation-only GLBs. Run from the repository root. */
import { readFileSync, writeFileSync } from "node:fs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { chainOf, poseLibrary, quaterniusClips } from "./max-animation-styles.mjs";
import { combatPoses } from "./combat-poses.mjs";

globalThis.self = globalThis;
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); }
};
const load = path => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, "");
const kit = await load("public/models/anims.glb");
// The mobile kit skips distal finger tracks. Read the closed hand from the full CC0 source.
const library = await load("src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb");
const fist = library.animations.find(c => c.name === "Punch_Cross");
const extra = await load("unity/GoldenSchmidtUnity/Assets/GSG/Models/fight_anims.glb");
const max = await load("public/models/max_hornhelm.glb");
const groups = JSON.parse(readFileSync("src/figures/combatAnimations.json", "utf8"));
const names = Object.values(groups).flatMap(Object.keys);
const idle = kit.animations.find(c => c.name === "idle");
const cc0 = [...kit.animations, ...extra.animations].filter(c => names.includes(c.name) && !(c.name in combatPoses));

async function write(id, scene, clips) {
  const animations = names.map(name => {
    const found = clips.find(c => c.name === name);
    if (!found?.validate()) throw new Error(`Fehlender oder ungültiger Clip: ${name}`);
    return found;
  });
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations });
  writeFileSync(`public/models/lab/combat.${id}.glb`, Buffer.from(glb));
  console.log(id, animations.length, "Clips,", Math.round(glb.byteLength / 1024), "KiB");
}

const transferred = quaterniusClips(max.scene, kit.scene, [idle, ...cc0]);
const original = poseLibrary(kit.scene, combatPoses, true);
for (const clip of [...original, ...cc0.filter(c => ["punch", "cross", "hook"].includes(c.name))]) {
  for (const track of fist.tracks.filter(t => /^(thumb|index|middle|ring|pinky)_0[123]_[lr]\.quaternion$/.test(t.name))) {
    if (clip.tracks.some(t => t.name === track.name)) continue;
    const value = track.values.slice(0, 4);
    clip.tracks.push(new track.constructor(track.name, [0, clip.duration], [...value, ...value]));
  }
}
// Drop GLTFLoader's scene wrapper so Unity sees the same bone paths as fight_anims.glb.
await write("kit", kit.scene.children[0], [...original, ...cc0]);
await write("max", chainOf(max.scene), [...poseLibrary(max.scene, combatPoses), ...transferred]);

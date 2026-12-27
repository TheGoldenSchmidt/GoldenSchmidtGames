/** Build the two animation-only GLBs in the PWA's offline model directory. Run from the repository root. */
import { readFileSync, writeFileSync } from "node:fs";
import { compactGlb } from "./compact-glb.mjs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { chainOf, poseLibrary, quaterniusClips } from "./max-animation-styles.mjs";
import { libraryClips } from "./fight-cc0.mjs";
import { closeFists, combatPoses } from "./combat-poses.mjs";

globalThis.self = globalThis;
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); }
};
const load = path => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, "");
const kit = await load("public/models/anims.glb");
// The mobile kit skips distal finger tracks. Read the closed hand from the full CC0 source.
const library = await load("src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb");
const fist = library.animations.find(c => c.name === "Punch_Cross");
// Read the original CC0 clips directly. Unity now uses different poses under the same names.
const second = await load("src/3DModels/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb");
const max = await load("public/models/max_hornhelm.glb");
const groups = JSON.parse(readFileSync("src/figures/combatAnimations.json", "utf8"));
const names = Object.values(groups).flatMap(Object.keys);
const idle = kit.animations.find(c => c.name === "idle");
const cc0 = [...kit.animations, ...libraryClips([library, second], names)].filter(c => names.includes(c.name) && !(c.name in combatPoses));

async function write(id, scene, clips) {
  const animations = names.map(name => {
    const found = clips.find(c => c.name === name);
    if (!found?.validate()) throw new Error(`Fehlender oder ungültiger Clip: ${name}`);
    return found;
  });
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations });
  writeFileSync(`public/models/combat.${id}.glb`, compactGlb(glb));
  console.log(id, animations.length, "Clips,", Math.round(glb.byteLength / 1024), "KiB");
}

const transferred = quaterniusClips(max.scene, kit.scene, [idle, ...cc0]);
const original = poseLibrary(kit.scene, combatPoses, true);
closeFists([...original, ...cc0.filter(c => ["punch", "cross", "hook"].includes(c.name))], fist);
// Drop GLTFLoader's scene wrapper so Unity sees the same bone paths as fight_anims.glb.
await write("kit", kit.scene.children[0], [...original, ...cc0]);
await write("max", chainOf(max.scene), [...poseLibrary(max.scene, combatPoses), ...transferred]);

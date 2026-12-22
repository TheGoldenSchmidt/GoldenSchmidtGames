/** Unity combat packs. Use the same keys, markers and ground correction as the pilot.
 * Keep weapon and locomotion extras from the CC0 library. Never thin authored attacks.
 * Run from the repository root with node scripts/assets/build-fight-anims.mjs.
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { bakeCombat } from "./bake-combat.mjs";
import { PILOT } from "./combat-pilot-poses.mjs";
import { STAGE2 } from "./combat-pilot2-poses.mjs";
import { STAGE3 } from "./combat-pilot3-poses.mjs";
import { variants } from "./combat-codex-poses.mjs";
import { FIGHT_CLIPS, keepFrames, libraryClips, thinKeys } from "./fight-cc0.mjs";
import { chainOf, quaterniusClips } from "./max-animation-styles.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const ROOT = "src/3DModels";
const UAL1 = `${ROOT}/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb`;
const UAL2 = `${ROOT}/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb`;
const OUT = "unity/GoldenSchmidtUnity/Assets/GSG/Models";

/** anims.glb clips the fight plays; Max gets them transferred (his model has none of them). */
const BASE_FOR_MAX = ["punch", "hit", "hitLight", "dash", "slideStart", "roll", "crouch", "climb", "cheer", "dance"];

const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

async function write(file, scene, clips) {
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false });
  writeFileSync(`${OUT}/${file}`, Buffer.from(glb));
  console.log(`${file} ${(glb.byteLength / 1024).toFixed(0)} KB:`, clips.map(c => `${c.name} ${c.duration.toFixed(2)}s`).join(", "));
}

// ---- base humans --------------------------------------------------------------------------
const libraries = [await load(UAL1), await load(UAL2)];
const fight = libraryClips(libraries);
// The same bare skeleton as anims.glb: an unnamed group (Unity: "Node-0") holding the root bone.
const bones = new T.Group();
libraries[0].scene.traverse(o => { if (o.isBone && !o.parent?.isBone) bones.add(o.clone(true)); });

const alternatives = [...variants[1], ...variants[2]];
// Stage 3 replaces the borrowed clips of jabRun, airUp, gFS, gDT and both throws; it has no Codex variants.
const entries = [...[...PILOT, ...STAGE2].map(e => alternatives.find(v => v.id === e.id) ?? e), ...STAGE3];
const max = await load("public/models/max_hornhelm.glb"), kit = await load("public/models/anims.glb");
const sources = [...kit.animations.filter(c => c.name === "idle" || BASE_FOR_MAX.includes(c.name)), ...fight];
const wanted = new Set([...BASE_FOR_MAX, "hang", ...Object.values(FIGHT_CLIPS)]);
const transferred = quaterniusClips(max.scene, kit.scene, sources).filter(c => wanted.has(c.name));
for (const clip of transferred) if (!keepFrames(clip.name)) clip.tracks = clip.tracks.map(thinKeys);

// Preserve clip order for existing sub-assets and append new states once.
const combine = (base, poses) => {
  const clips = new Map([...base, ...poses].map(c => [c.name, c]));
  return [...clips.values()];
};
const humans = await bakeCombat(kit.scene, true, entries, libraries[0].animations.find(c => c.name === "Punch_Cross"));
const own = await bakeCombat(max.scene, false, entries);
await write("fight_anims.glb", bones, combine(fight, humans));
await write("max_fight.glb", chainOf(max.scene), combine(transferred, own));

// Time in the animation, never a rule time. Only superPunch starts from a held charge.
const clips = entries.map((e, i) => {
  const seconds = humans[i].duration;
  if (Math.abs(seconds - own[i].duration) > .001) throw Error(e.id);
  const contact = e.markers?.contact?.[0];
  return { id: e.id, ms: Math.round(seconds * 1000),
    ...(contact != null && { peak: +(contact / seconds).toFixed(6) }),
    ...(e.markers?.ground != null && { ground: +(e.markers.ground / seconds).toFixed(6) }),
    ...(e.chain && { linkIn: +(e.chain.in / seconds).toFixed(6), linkOut: +(e.chain.out / seconds).toFixed(6) }),
    ...(e.id === "superPunch" && { start: +(e.chain.in / seconds).toFixed(6) }) };
});
writeFileSync(`${OUT}/../Resources/GSG/CombatClips.json`, JSON.stringify({ clips }, null, 2) + "\n");

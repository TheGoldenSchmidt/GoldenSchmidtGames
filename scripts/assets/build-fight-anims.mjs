/** Unity combat packs. Use the same keys, markers and ground correction as the pilot.
 * Keep weapon and locomotion extras from the CC0 library. Never thin authored attacks.
 * Arms and legs that stand in the own body are moved out on the bodies that play the pack (solid-clips.ts).
 * Run from the repository root with npx tsx scripts/assets/build-fight-anims.mjs [--only=id,id]. With --only the packs
 * keep every other clip as it lies there and get just these anew: approved clips stay as they were approved, even if
 * the bodies they are cleared for (solidClips below) have changed since. CombatClips.json and FinishScenes.json (what
 * happens when in the big fatalities, for Unity) are always written in full.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { compactGlb } from "./compact-glb.mjs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { bakeCombat } from "./bake-combat.mjs";
import { pathOf } from "./combat-pilot-timeline.mjs";
import { PAIRS as SCENES } from "./combat-pilot4-poses.mjs";
import { PAIRS } from "./combat-pilot5-poses.mjs";
import { GAME, SCENES as FINISHES } from "./combat-pilot9-poses.mjs";
import { FIGHT_CLIPS, keepFrames, libraryClips, thinKeys } from "./fight-cc0.mjs";
import { FLAMES } from "./mili-fight-poses.mjs";
import { solidClips } from "./solid-clips.ts";
import { chainOf, quaterniusClips } from "./max-animation-styles.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const ROOT = "src/3DModels";
const UAL1 = `${ROOT}/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb`;
const UAL2 = `${ROOT}/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb`;
const OUT = "unity/GoldenSchmidtUnity/Assets/GSG/Models";

/** anims.glb clips the fight plays; Max gets them transferred (his model has none of them). */
const BASE_FOR_MAX = ["punch", "hit", "hitLight", "dash", "slideStart", "roll", "crouch", "climb", "cheer", "dance"];

const only = process.argv.find(a => a.startsWith("--only="))?.slice(7).split(",").filter(Boolean);
const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

async function write(file, scene, made) {
  const lies = only && (await load(`${OUT}/${file}`)).animations;
  const clips = lies ? [...lies.map(c => made.find(m => m.name === c.name) ?? c), ...made.filter(m => !lies.some(c => c.name === m.name))] : made;
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false });
  writeFileSync(`${OUT}/${file}`, compactGlb(glb));
  console.log(`${file} ${(glb.byteLength / 1024).toFixed(0)} KB:`, clips.map(c => `${c.name} ${c.duration.toFixed(2)}s`).join(", "));
}

// ---- base humans --------------------------------------------------------------------------
const libraries = [await load(UAL1), await load(UAL2)];
const fight = libraryClips(libraries);
// The same bare skeleton as anims.glb: an unnamed group (Unity: "Node-0") holding the root bone.
const bones = new T.Group();
libraries[0].scene.traverse(o => { if (o.isBone && !o.parent?.isBone) bones.add(o.clone(true)); });

// The approved clips of all stages: the older ones in the guard of stage 5, the reworked ones in their place, then stages 6 to 9.
const entries = GAME;
const max = await load("public/models/max_hornhelm.glb"), kit = await load("public/models/anims.glb");
const sources = [...kit.animations.filter(c => c.name === "idle" || BASE_FOR_MAX.includes(c.name)), ...fight];
const wanted = new Set([...BASE_FOR_MAX, "hang", ...Object.values(FIGHT_CLIPS)]);
const transferred = quaterniusClips(max.scene, kit.scene, sources).filter(c => wanted.has(c.name));
for (const clip of transferred) if (!keepFrames(clip.name)) clip.tracks = clip.tracks.map(thinKeys);

// Preserve clip order for existing sub-assets and append new states once.
const combine = (base, poses) => {
  const clips = new Map([...base, ...poses].map(c => [c.name, c]));
  return [...clips.values()].filter(c => !only || only.includes(c.name));
};
const humans = await bakeCombat(kit.scene, true, entries, libraries[0].animations.find(c => c.name === "Punch_Cross"));
const own = await bakeCombat(max.scene, false, entries);
// The Flammenteufel on this skeleton (Krösus) and their opponents: last, so that existing sub-assets stay where they are.
const flames = await solidClips(await bakeCombat(max.scene, false, FLAMES), ["rig_max", "rig_sonnenschmied", "lab_kroesus", "lab_lil_forge", "lab_goldie_forge"], new Set());
for (const id of only ?? []) if (![...fight, ...humans, ...transferred, ...flames].some(c => c.name === id)) throw Error(`Kein Clip: ${id}`);
const loops = new Set([...entries.filter(e => e.loop).map(e => e.id), "pistolIdle", "swordIdle", "spellIdle", "hang", "ninjaAir", "dizzy", "dance"]);
const pack = await solidClips(combine(fight, humans), ["rig_malik", "rig_kiki_komet"], loops);
// The rounder body last: what clears it clears the slim ones.
const packMax = combine(await solidClips(combine(transferred, own), ["rig_max", "lab_max_forge", "lab_schmidt_forge", "rig_sonnenschmied", "lab_kroesus"], loops), flames);
await write("fight_anims.glb", bones, pack);
await write("max_fight.glb", chainOf(max.scene), packMax);

/** Clips for two: the other one's distance (m) and way (m, forward and up per frame), the blows of a scene (ms). */
function pair(e, seconds) {
  const of = list => list.find(p => p.attacker === e.id || p.victim === e.id), scene = of(SCENES), finish = of(FINISHES), held = PAIRS.find(p => p.victim === e.id) ?? [scene, finish].find(p => p?.victim === e.id);
  return { ...(held && { grip: held.distance }), ...((held || scene || finish) && { path: pathOf(e.path, seconds).flat() }),
    ...(scene?.attacker === e.id && { blows: scene.contacts.map(([t]) => Math.round(t * 1000)), caught: Math.round(scene.headCaught * 1000) }) };
}
// Time in the animation, never a rule time. Only superPunch starts from a held charge.
const clips = entries.map((e, i) => {
  const seconds = humans[i].duration;
  if (Math.abs(seconds - own[i].duration) > .001) throw Error(e.id);
  const contact = e.markers?.contact?.[0];
  return { id: e.id, ms: Math.round(seconds * 1000),
    ...(contact != null && { peak: +(contact / seconds).toFixed(6) }),
    ...(e.markers?.ground != null && { ground: +(e.markers.ground / seconds).toFixed(6) }),
    ...(e.chain && { linkIn: +(e.chain.in / seconds).toFixed(6), linkOut: +(e.chain.out / seconds).toFixed(6) }),
    ...(e.markers?.release != null && { release: +(e.markers.release / seconds).toFixed(6) }),
    ...pair(e, seconds),
    ...(e.id === "superPunch" && { start: +(e.chain.in / seconds).toFixed(6) }) };
});
writeFileSync(`${OUT}/../Resources/GSG/CombatClips.json`, JSON.stringify({ clips }, null, 2).replace(/"(path|blows)": \[[^"]*?\]/g, block => block.replace(/\s+/g, " ")) + "\n");
// The big fatalities on one clock, for KombatGame.Finish.cs: JsonUtility reads neither dictionaries nor lists of lists.
const at = f => Math.round(f / 30 * 1000);
const scenes = FINISHES.map(p => ({ id: p.id, attacker: p.attacker, victim: p.victim, distance: p.distance, contacts: p.contacts.map(([t]) => Math.round(t * 1000)),
  moments: Object.entries(p.moments).map(([key, f]) => ({ key, ms: at(f) })), blows: p.blows.map(at), cuts: p.cuts.map(c => ({ ms: at(c.at), parts: c.parts })),
  swing: (p.swing ?? []).map(([f, deg, out]) => ({ ms: at(f), deg, turn: out === "out" })), both: p.weapon.both.flat().map(at), keys: p.weapon.keys.flatMap(([f, pitch, yaw]) => [at(f), pitch, yaw]) }));
writeFileSync(`${OUT}/../Resources/GSG/FinishScenes.json`, JSON.stringify({ scenes }, null, 2).replace(/"(contacts|blows|both|keys|parts)": \[[^\]]*?\]/g, block => block.replace(/\s+/g, " ")).replace(/\{[^{}[\]]*\}/g, block => block.replace(/\s+/g, " ")) + "\n");

/**
 * Fight clips for "Super Schulterkampf" (Unity only, not in the app's PWA cache):
 *
 * - unity/…/Models/fight_anims.glb  clips of the Universal Animation Library 1 and 2 (CC0) that
 *                                   anims.glb does not have, on the same bare 65-bone skeleton,
 *                                   thinned like anims.glb (scripts/assets/build-characters.mjs)
 * - unity/…/Models/max_fight.glb    the same clips plus the anims.glb clips the fight needs
 *                                   (hit, roll, climb, …), transferred onto Wikinger Max's own
 *                                   skeleton (quaterniusClips), with the node chain of
 *                                   max_hornhelm.glb above the hips so both bind to one animator
 *
 * GSGSetup (GSG → 4 and 4b) adds them as "k_…" states (FightStates); the other games keep
 * their states. Run: node scripts/assets/build-fight-anims.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { quaterniusClips } from "./max-animation-styles.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const ROOT = "src/3DModels";
const UAL1 = `${ROOT}/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb`;
const UAL2 = `${ROOT}/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb`;
const OUT = "unity/GoldenSchmidtUnity/Assets/GSG/Models";

/** Library clip → name in fight_anims.glb (none of them is in anims.glb). */
export const FIGHT_CLIPS = {
  Punch_Cross: "cross", Melee_Hook: "hook", Pistol_Aim_Up: "aimUp", TreeChopping_Loop: "hammer",
  Idle_Shield_Loop: "shield", Idle_Shield_Break: "shieldBreak", Zombie_Idle_Loop: "dizzy",
  NinjaJump_Start: "ninjaStart", NinjaJump_Idle_Loop: "ninjaAir", NinjaJump_Land: "ninjaLand",
  LayToIdle: "getUp", Hit_Head: "hitHead", PickUp_Table: "pickUp", OverhandThrow: "throw", Consume: "drink",
  Sword_Regular_A: "sword1", Sword_Regular_B: "sword2", Sword_Regular_C: "sword3", Sword_Attack: "swordAttack",
  Sword_Dash: "swordDash", Sword_Idle: "swordIdle", Sword_Block: "swordBlock",
  Pistol_Idle_Loop: "pistolIdle", Pistol_Shoot: "pistolShoot", Pistol_Reload: "pistolReload", Spell_Simple_Shoot: "spellShoot"
};
/** anims.glb clips the fight plays; Max gets them transferred (his model has none of them). */
const BASE_FOR_MAX = ["punch", "hit", "hitLight", "dash", "slideStart", "roll", "crouch", "climb", "cheer", "dance"];

const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

/** Keys at most every 50 ms (first and last kept), as in anims.glb. */
function thinKeys(track) {
  const stride = track.getValueSize(), times = [], values = []; let last = -1;
  for (let i = 0; i < track.times.length; i++) if (i === 0 || i === track.times.length - 1 || track.times[i] - last >= .05) {
    times.push(track.times[i]); last = track.times[i];
    for (let k = 0; k < stride; k++) values.push(track.values[i * stride + k]);
  }
  return new track.constructor(track.name, times, values);
}
/** Body rotations plus root/pelvis position, no finger tips or leaf bones (as anims.glb). */
const skip = bone => /(index|middle|ring|pinky|thumb)_0[2-4]|_leaf_/.test(bone);
function thin(clip) {
  clip.tracks = clip.tracks.filter(t => { const [bone, prop] = t.name.split("."); return !skip(bone) && (prop === "quaternion" || (prop === "position" && /^(root|pelvis)$/.test(bone))); }).map(thinKeys);
  return clip;
}

async function write(file, scene, clips) {
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false });
  writeFileSync(`${OUT}/${file}`, Buffer.from(glb));
  console.log(`${file} ${(glb.byteLength / 1024).toFixed(0)} KB:`, clips.map(c => `${c.name} ${c.duration.toFixed(2)}s`).join(", "));
}

// ---- base humans --------------------------------------------------------------------------
const libraries = [await load(UAL1), await load(UAL2)];
const fight = Object.entries(FIGHT_CLIPS).map(([source, name]) => {
  const clip = libraries.flatMap(l => l.animations).find(a => a.name === source || a.name.endsWith(`|${source}`));
  if (!clip) throw new Error(`Animation fehlt: ${source}`);
  const copy = thin(clip.clone()); copy.name = name; return copy;
});
// The same bare skeleton as anims.glb: an unnamed group (Unity: "Node-0") holding the root bone.
const bones = new T.Group();
libraries[0].scene.traverse(o => { if (o.isBone && !o.parent?.isBone) bones.add(o.clone(true)); });
await write("fight_anims.glb", bones, fight);

// ---- Wikinger Max ---------------------------------------------------------------------------
const max = await load("public/models/max_hornhelm.glb"), anims = await load("public/models/anims.glb");
// The transfer measures the source on the anims.glb skeleton; the fight clips bind there by bone name too.
const sources = [...anims.animations.filter(c => c.name === "idle" || BASE_FOR_MAX.includes(c.name)), ...fight];
const wanted = new Set([...BASE_FOR_MAX, "hang", ...Object.values(FIGHT_CLIPS)]);
const transferred = quaterniusClips(max.scene, anims.scene, sources).filter(c => wanted.has(c.name));
for (const clip of transferred) clip.tracks = clip.tracks.map(thinKeys);

/**
 * Max's node chain from the file's top node down to the bones (names and rest transforms, no
 * mesh): Unity addresses the clips of max_hornhelm.glb as "max_hornhelm/Node-1/Max_Rig/Root/Hips/…",
 * so the transferred clips must resolve to the same paths. The unnamed node gets that name here.
 */
function chainOf(root) {
  const copy = node => {
    const out = new T.Object3D(); out.name = node.name || "Node-1";
    out.position.copy(node.position); out.quaternion.copy(node.quaternion); out.scale.copy(node.scale);
    for (const child of node.children) { let bone = false; child.traverse(o => { bone ||= o.isBone; }); if (bone) out.add(copy(child)); }
    return out;
  };
  const scene = new T.Scene();
  for (const top of root.children) scene.add(copy(top));
  return scene;
}
const chain = chainOf(max.scene);
let path = [], node = chain.getObjectByName("Hips");
while (node && !node.isScene) { path.unshift(node.name); node = node.parent; }
if (path.join("/") !== "max_hornhelm/Node-1/Max_Rig/Root/Hips") throw new Error(`Unerwarteter Hüftpfad: ${path.join("/")}`);
await write("max_fight.glb", chain, transferred);

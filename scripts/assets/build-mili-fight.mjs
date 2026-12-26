/**
 * The Hot Mili's fight pack public/models/lab/mili.fight.glb (web games, gallery and Unity): the whole
 * fight set of the games on her own skeleton, with her stance and her own clips (mili-fight-poses.mjs),
 * and its gallery catalogue src/figures/combatPilotMili.json. Her opponents' clips for the gallery (poisoned,
 * burnt and the shared reactions) go to mili-foe.kit.glb and mili-foe.max.glb. Run after build-mili.mjs and after
 * changes to the shared poses, from the repository root:
 *   npx tsx scripts/assets/build-mili-fight.mjs        (--only=id,id --out=FILE: a few of her clips; --foe: the opponents alone;
 *                                                      --waiting: her clips that wait for approval, only for the Kampf-Pilot)
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bakeCombat } from "./bake-combat.mjs";
import { catalogueEntry } from "./combat-pilot-timeline.mjs";
import { GAME as SHARED } from "./combat-pilot5-poses.mjs";
import { FIGHT_CLIPS, keepFrames, libraryClips, thinKeys } from "./fight-cc0.mjs";
import { withoutImages } from "./glb-embed.mjs";
import { chainOf, quaterniusClips } from "./max-animation-styles.mjs";
import * as MILI from "./mili-fight-poses.mjs";
import { solidClips } from "./solid-clips.ts";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } };

const OUT = "public/models/lab/mili.fight.glb";
const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };
const mili = await new GLTFLoader().parseAsync(withoutImages(readFileSync("public/models/lab/mili.glb")), "");

/**
 * The poses assume a T-pose; Mili rests in an A-pose. A copy of her skeleton with the arm bones turned
 * into the T-pose gives local rotations that play on her own bones directly (as in build-mili.mjs).
 */
function tPose(root) {
  const copy = chainOf(root), bone = name => copy.getObjectByName(name), at = {};
  copy.updateMatrixWorld(true);
  for (const S of ["L", "R"]) for (const name of ["Shoulder", "UpperArm", "LowerArm", "Hand", "Thumb", "Fingers"]) at[name + S] = bone(name + S).getWorldPosition(new T.Vector3());
  for (const [S, sign] of [["L", 1], ["R", -1]]) {
    const side = new T.Vector3(sign, 0, 0), turn = {};
    for (const [name, next] of [["Shoulder", "UpperArm"], ["UpperArm", "LowerArm"], ["LowerArm", "Hand"], ["Hand", "Fingers"]])
      turn[name] = new T.Quaternion().setFromUnitVectors(side, at[next + S].clone().sub(at[name + S]).normalize());
    turn.Thumb = turn.Fingers = turn.Hand;
    const parent = { UpperArm: "Shoulder", LowerArm: "UpperArm", Hand: "LowerArm", Thumb: "Hand", Fingers: "Hand" };
    for (const name of Object.keys(turn)) bone(name + S).quaternion.copy((turn[parent[name]] ?? new T.Quaternion()).clone().multiply(turn[name].clone().invert()));
  }
  copy.updateMatrixWorld(true);
  return copy;
}

/** Clips of her opponents, on both shared skeletons. */
async function foePacks() {
  const entries = [...MILI.FOE_SUPPORT.map(id => SHARED.find(e => e.id === id)), ...MILI.FOE], kit = await load("public/models/anims.glb"), max = await load("public/models/max_hornhelm.glb");
  const punch = (await load("src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb")).animations.find(c => c.name === "Punch_Cross");
  for (const [name, isKit, root, clips] of [["kit", true, kit.scene.children[0], await bakeCombat(kit.scene, true, entries, punch)], ["max", false, chainOf(max.scene), await bakeCombat(max.scene, false, entries)]]) {
    const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips });
    writeFileSync(`public/models/lab/mili-foe.${name}.glb`, Buffer.from(glb));
    console.log(`public/models/lab/mili-foe.${name}.glb ${(glb.byteLength / 1024).toFixed(0)} KB, ${clips.length} Clips`);
  }
}
if (process.argv.includes("--foe")) { await foePacks(); process.exit(); }

/** What waits for approval: a pack of its own with its catalogue, so her games' pack stays as it is. */
async function waitingPack() {
  const entries = [...MILI.WAITING, ...MILI.WAITING_SUPPORT.map(id => MILI.GAME.find(e => e.id === id))], out = "public/models/lab/combat-pilot8.mili.glb";
  const clips = await solidClips(await bakeCombat(tPose(mili.scene), false, entries, undefined, [mili]), ["lab_mili"], new Set(entries.filter(e => e.loop).map(e => e.id)));
  const glb = await new GLTFExporter().parseAsync(chainOf(mili.scene), { binary: true, animations: clips, onlyVisible: false });
  writeFileSync(out, Buffer.from(glb));
  const catalogue = { note: "Erzeugt von scripts/assets/build-mili-fight.mjs --waiting aus mili-fight-poses.mjs; nicht von Hand ändern. Marken in ms und als Phase 0–1.", fps: 30, categories: ["Spezial"], support: MILI.WAITING_SUPPORT,
    clips: MILI.WAITING.map(e => catalogueEntry(e, clips.find(c => c.name === e.id).duration, "mili-fight-poses.mjs")) };
  writeFileSync("src/figures/combatPilot8Mili.json", JSON.stringify(catalogue, null, 2) + "\n");
  console.log(`${out} ${(glb.byteLength / 1024).toFixed(0)} KB, ${clips.length} Clips; src/figures/combatPilot8Mili.json ${catalogue.clips.length} Einträge`);
}
if (process.argv.includes("--waiting")) { await waitingPack(); process.exit(); }

const quick = process.argv.find(a => a.startsWith("--only="))?.slice(7).split(","), entries = quick ? MILI.GAME.filter(e => quick.includes(e.id)) : MILI.GAME;
const own = await bakeCombat(tPose(mili.scene), false, entries, undefined, [mili]);
let clips = own;
if (!quick) {
  // Weapon and locomotion extras of the CC0 library, as in the shared packs.
  const ROOT = "src/3DModels", kit = await load("public/models/anims.glb"), BASE = ["dash", "slideStart", "climb", "dance"];
  const fight = libraryClips([await load(`${ROOT}/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb`), await load(`${ROOT}/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb`)]);
  const wanted = new Set([...BASE, "hang", ...Object.values(FIGHT_CLIPS)]), have = new Set(own.map(c => c.name));
  const extra = quaterniusClips(mili.scene, kit.scene, [...kit.animations.filter(c => c.name === "idle" || BASE.includes(c.name)), ...fight]).filter(c => wanted.has(c.name) && !have.has(c.name));
  for (const clip of extra) if (!keepFrames(clip.name)) clip.tracks = clip.tracks.map(thinKeys);
  const loops = new Set([...entries.filter(e => e.loop).map(e => e.id), "pistolIdle", "swordIdle", "spellIdle", "hang", "ninjaAir", "dizzy", "dance"]);
  clips = await solidClips([...extra, ...own], ["lab_mili"], loops);
}
const glb = await new GLTFExporter().parseAsync(chainOf(mili.scene), { binary: true, animations: clips, onlyVisible: false });
const out = quick ? process.argv.find(a => a.startsWith("--out="))?.slice(6) ?? OUT : OUT;
writeFileSync(out, Buffer.from(glb));
console.log(`${out} ${(glb.byteLength / 1024).toFixed(0)} KB, ${clips.length} Clips`);
if (!quick) {
  await foePacks();
  const ms = t => Math.round(t * 1000), catalogue = { note: "Erzeugt von scripts/assets/build-mili-fight.mjs aus mili-fight-poses.mjs; nicht von Hand ändern. Marken in ms und als Phase 0–1.", fps: 30, categories: MILI.CATEGORIES,
    clips: MILI.MILI.map(e => catalogueEntry(e, own.find(c => c.name === e.id).duration, "mili-fight-poses.mjs")), combos: MILI.SEQUENCES,
    pairs: MILI.PAIRS.map(({ puff, kiss, ignite, bones, collapse, ...p }) => ({ ...p, puff: puff.map(ms), kiss: ms(kiss), ignite: ms(ignite), bones: ms(bones), collapse: ms(collapse) })) };
  writeFileSync("src/figures/combatPilotMili.json", JSON.stringify(catalogue, null, 2) + "\n");
  console.log("src/figures/combatPilotMili.json", catalogue.clips.length, "Einträge,", catalogue.combos.length, "Kombos");
}

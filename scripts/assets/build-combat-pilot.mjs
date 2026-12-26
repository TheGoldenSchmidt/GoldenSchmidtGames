/**
 * Combat animation pilot: bakes the pilot poses for both skeletons into animation-only GLBs next
 * to the existing combat set (which stays unchanged for the comparison) and writes the gallery's
 * catalogue with durations and markers. Stage 1 (combat-pilot-poses.mjs):
 *
 *   public/models/lab/combat-pilot.kit.glb   Quaternius skeleton (base humans, own kit figures)
 *   public/models/lab/combat-pilot.max.glb   Max skeleton (Wikinger Max, TheGoldenSchmidt)
 *   src/figures/combatPilot.json             entries, categories, markers, combos
 *
 * Stage 2 (combat-pilot2-poses.mjs, --stage=2): combat-pilot2.{kit,max}.glb and combatPilot2.json;
 * the packs also carry the stage-1 clips the sequences and checks need (`support`).
 * Stage 3 (combat-pilot3-poses.mjs, --stage=3): combat-pilot3.{kit,max}.glb and combatPilot3.json,
 * the moves that still borrow another clip in the games.
 * Stage 4 (combat-pilot4-poses.mjs, --stage=4): combat-pilot4.{kit,max}.glb and combatPilot4.json,
 * second versions of three stage-1 clips, a special and a fatality for two figures (`path`, `pairs`).
 * Stage 5 (combat-pilot5-poses.mjs, --stage=5): combat-pilot5.{kit,max}.glb and combatPilot5.json, the
 * reworked clips as the games play them (new guard, both throws as pairs).
 * Stage 6 (combat-pilot6-poses.mjs, --stage=6): combat-pilot6.{kit,max}.glb and combatPilot6.json, the
 * six specials of Golden Kombat that still borrow a clip.
 * Stage 7 (combat-pilot7-poses.mjs, --stage=7): combat-pilot7.{kit,max}.glb and combatPilot7.json, the
 * Sichelmond.
 * Stage 8 (combat-pilot8-poses.mjs, --stage=8): combat-pilot8.{kit,max}.glb and combatPilot8.json, the six older
 * specials of Golden Kombat (those of the Flammenteufel: build-mili-fight.mjs).
 * Stage 9 (combat-pilot9-poses.mjs, --stage=9): combat-pilot9.{kit,max}.glb and combatPilot9.json, two fatalities for
 * two figures (`scenes`: moments, blows, parts that come off, course of the weapon).
 *
 * --codex selects only the alternative poses and writes separate lab packs and catalogues.
 * Run from the repository root: node scripts/assets/build-combat-pilot.mjs [--stage=2|3|4|5|6|7|8|9] [--probe] [--only=id,id]
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { chainOf } from "./max-animation-styles.mjs";
import { bakeCombat, FPS } from "./bake-combat.mjs";
import { CATEGORIES, COMBOS, PILOT } from "./combat-pilot-poses.mjs";
import { CATEGORIES as CATEGORIES2, SEQUENCES, STAGE2, SUPPORT } from "./combat-pilot2-poses.mjs";
import { CATEGORIES as CATEGORIES3, SEQUENCES as SEQUENCES3, STAGE3, SUPPORT as SUPPORT3 } from "./combat-pilot3-poses.mjs";
import { CATEGORIES as CATEGORIES4, PAIRS, SEQUENCES as SEQUENCES4, STAGE4, SUPPORT as SUPPORT4 } from "./combat-pilot4-poses.mjs";
import { CATEGORIES as CATEGORIES5, GAME, PAIRS as PAIRS5, SEQUENCES as SEQUENCES5, STAGE5, SUPPORT as SUPPORT5 } from "./combat-pilot5-poses.mjs";
import { CATEGORIES as CATEGORIES6, SEQUENCES as SEQUENCES6, STAGE6, SUPPORT as SUPPORT6 } from "./combat-pilot6-poses.mjs";
import { CATEGORIES as CATEGORIES7, SEQUENCES as SEQUENCES7, STAGE7, SUPPORT as SUPPORT7 } from "./combat-pilot7-poses.mjs";
import { CATEGORIES as CATEGORIES8, SEQUENCES as SEQUENCES8, STAGE8, SUPPORT as SUPPORT8 } from "./combat-pilot8-poses.mjs";
import { CATEGORIES as CATEGORIES9, SCENES, SEQUENCES as SEQUENCES9, STAGE9, SUPPORT as SUPPORT9 } from "./combat-pilot9-poses.mjs";
import { catalogueEntry } from "./combat-pilot-timeline.mjs";

globalThis.self = globalThis;
globalThis.FileReader = class { async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); } };
const load = path => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, "");
const args = process.argv.slice(2), probe = args.includes("--probe");
const only = args.find(a => a.startsWith("--only="))?.slice(7).split(",");
const stage = Number(args.find(a => a.startsWith("--stage="))?.slice(8) ?? 1);
const STAGES = {
  1: { clips: PILOT, support: [], categories: CATEGORIES, combos: COMBOS, pack: "combat-pilot", catalogue: "combatPilot.json", poses: "combat-pilot-poses.mjs" },
  2: { clips: STAGE2, support: SUPPORT, categories: CATEGORIES2, combos: SEQUENCES, pack: "combat-pilot2", catalogue: "combatPilot2.json", poses: "combat-pilot2-poses.mjs" },
  3: { clips: STAGE3, support: SUPPORT3, categories: CATEGORIES3, combos: SEQUENCES3, pack: "combat-pilot3", catalogue: "combatPilot3.json", poses: "combat-pilot3-poses.mjs" },
  4: { clips: STAGE4, support: SUPPORT4, categories: CATEGORIES4, combos: SEQUENCES4, pairs: PAIRS, pack: "combat-pilot4", catalogue: "combatPilot4.json", poses: "combat-pilot4-poses.mjs" },
  5: { clips: STAGE5, support: SUPPORT5, from: GAME, categories: CATEGORIES5, combos: SEQUENCES5, pairs: PAIRS5, pack: "combat-pilot5", catalogue: "combatPilot5.json", poses: "combat-pilot5-poses.mjs" },
  6: { clips: STAGE6, support: SUPPORT6, from: GAME, categories: CATEGORIES6, combos: SEQUENCES6, pack: "combat-pilot6", catalogue: "combatPilot6.json", poses: "combat-pilot6-poses.mjs" },
  7: { clips: STAGE7, support: SUPPORT7, from: GAME, categories: CATEGORIES7, combos: SEQUENCES7, pack: "combat-pilot7", catalogue: "combatPilot7.json", poses: "combat-pilot7-poses.mjs" },
  8: { clips: STAGE8, support: SUPPORT8, from: GAME, categories: CATEGORIES8, combos: SEQUENCES8, pack: "combat-pilot8", catalogue: "combatPilot8.json", poses: "combat-pilot8-poses.mjs" },
  9: { clips: STAGE9, support: SUPPORT9, from: GAME, categories: CATEGORIES9, combos: SEQUENCES9, scenes: SCENES, pack: "combat-pilot9", catalogue: "combatPilot9.json", poses: "combat-pilot9-poses.mjs" }
};
const base = STAGES[stage];
if (!base) throw new Error(`Unbekannte Stufe ${stage}`);
const codex = args.includes("--codex");
const S = codex ? {
  clips: (await import("./combat-codex-poses.mjs")).variants[stage], support: [], categories: base.categories, combos: [],
  pack: base.pack + "-codex", catalogue: base.catalogue.replace(".json", "Codex.json"), poses: base.poses
} : base;
const ALL = [...S.clips, ...S.support.map(id => (S.from ?? PILOT).find(e => e.id === id))];

const ms = t => Math.round(t * 1000);
const contact = ([t, hands, part, how, rest]) => ({ ms: ms(t), hands, part, how, ...(rest ? { rest } : {}) });

const kit = await load("public/models/anims.glb");
const fist = (await load("src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb")).animations.find(c => c.name === "Punch_Cross");
const max = await load("public/models/max_hornhelm.glb");
const entries = ALL.filter(e => !only || only.includes(e.id));

const kitClips = await bakeCombat(kit.scene, true, entries, fist), maxClips = await bakeCombat(max.scene, false, entries);

if (probe) {
  // Joint positions at the markers, in metres of each rig (figure faces +Z, lead foot at +X).
  for (const [label, scene, clips, names] of [["kit", kit.scene, kitClips, ["hand_l", "hand_r", "foot_l", "foot_r", "Head", "pelvis"]],
    ["max", max.scene, maxClips, ["HandL", "HandR", "FootL", "FootR", "Head", "Hips"]]]) {
    const mixer = new T.AnimationMixer(scene);
    for (const clip of clips) {
      const entry = ALL.find(e => e.id === clip.name), times = [0, ...Object.values(entry.markers ?? {}).flat(), clip.duration];
      mixer.stopAllAction(); const action = mixer.clipAction(clip); action.play();
      console.log(`${label} ${clip.name} ${clip.duration.toFixed(3)}s`);
      for (const t of [...new Set(times)].sort((a, b) => a - b)) {
        mixer.setTime(Math.min(t, clip.duration - 1e-4)); scene.updateMatrixWorld(true);
        console.log(`  ${(t * 1000).toFixed(0).padStart(5)} ms ` + names.map(n => `${n} ${scene.getObjectByName(n).getWorldPosition(new T.Vector3()).toArray().map(v => v.toFixed(2)).join(",")}`).join(" | "));
      }
      mixer.uncacheClip(clip);
    }
  }
}

async function write(file, scene, clips) {
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips });
  writeFileSync(`public/models/lab/${file}`, Buffer.from(glb));
  console.log(file, clips.length, "Clips,", Math.round(glb.byteLength / 1024), "KiB");
}

if (!only) {
  await write(`${S.pack}.kit.glb`, kit.scene.children[0], kitClips);
  await write(`${S.pack}.max.glb`, chainOf(max.scene), maxClips);
  const catalogue = {
    note: codex ? `Erzeugt mit scripts/assets/build-combat-pilot.mjs --stage=${stage} --codex aus combat-codex-poses.mjs. Nicht von Hand ändern.` : `Erzeugt von scripts/assets/build-combat-pilot.mjs${stage === 1 ? "" : ` --stage=${stage}`} aus ${S.poses}; nicht von Hand ändern.`,
    fps: FPS, categories: S.categories,
    clips: S.clips.map(e => catalogueEntry(e, kitClips.find(c => c.name === e.id).duration, S.poses)),
    combos: S.combos,
    ...(S.support.length ? { support: S.support } : {}),
    ...(S.pairs ? { pairs: S.pairs.map(p => ({ ...p, ...Object.fromEntries(["headOff", "headCaught", "from", "release"].filter(k => k in p).map(k => [k, ms(p[k])])), ...(p.holes ? { holes: p.holes.map(ms) } : {}), contacts: p.contacts.map(contact) })) } : {}),
    ...(S.scenes ? { scenes: S.scenes.map(p => ({ ...p, contacts: p.contacts.map(contact), moments: Object.fromEntries(Object.entries(p.moments).map(([k, f]) => [k, ms(f / FPS)])), blows: p.blows.map(f => ms(f / FPS)), cuts: p.cuts.map(c => ({ ...c, at: ms(c.at / FPS) })), ...(p.swing ? { swing: p.swing.map(([f, ...rest]) => [ms(f / FPS), ...rest]) } : {}), weapon: { from: ms(p.weapon.from / FPS), to: ms(p.weapon.to / FPS), both: p.weapon.both.map(b => b.map(f => ms(f / FPS))), keys: p.weapon.keys.map(([f, ...turn]) => [ms(f / FPS), ...turn]) } })) } : {})
  };
  // Paths stay one line per clip.
  const text = JSON.stringify(catalogue, null, 2).replace(/"path": \[[^"]*?\n {6}\]/g, block => block.replace(/\s+/g, " "));
  writeFileSync(`src/figures/${S.catalogue}`, text + "\n");
  console.log(`src/figures/${S.catalogue}`, catalogue.clips.length, "Einträge,", catalogue.combos.length, "Kombos");
}

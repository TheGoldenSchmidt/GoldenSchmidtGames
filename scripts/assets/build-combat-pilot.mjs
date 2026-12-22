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
 *
 * --codex selects only the alternative poses and writes separate lab packs and catalogues.
 * Run from the repository root: node scripts/assets/build-combat-pilot.mjs [--stage=2|3|4] [--probe] [--only=id,id]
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
import { EASE } from "./combat-pilot-timeline.mjs";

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
  4: { clips: STAGE4, support: SUPPORT4, categories: CATEGORIES4, combos: SEQUENCES4, pairs: PAIRS, pack: "combat-pilot4", catalogue: "combatPilot4.json", poses: "combat-pilot4-poses.mjs" }
};
const base = STAGES[stage];
if (!base) throw new Error(`Unbekannte Stufe ${stage}`);
const codex = args.includes("--codex");
const S = codex ? {
  clips: (await import("./combat-codex-poses.mjs")).variants[stage], support: [], categories: base.categories, combos: [],
  pack: base.pack + "-codex", catalogue: base.catalogue.replace(".json", "Codex.json"), poses: base.poses
} : base;
const ALL = [...S.clips, ...S.support.map(id => PILOT.find(e => e.id === id))];

const ms = t => Math.round(t * 1000);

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

/** Root path of a clip, one [z, y] in metres per frame, from its keys [t, z, y, ease]. */
function pathOf(keys, duration) {
  return Array.from({ length: Math.round(duration * FPS) + 1 }, (_, f) => {
    const t = Math.min(f / FPS, keys.at(-1)[0]), i = Math.max(1, keys.findIndex(k => k[0] >= t - 1e-6)), [a, b] = [keys[i - 1], keys[i]];
    const u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), e = EASE[b[3] ?? "linear"](u);
    // Forward at an even pace, up and down with the easing: a leap draws a parabola.
    return [a[1] + (b[1] - a[1]) * (b[2] === a[2] ? e : u), a[2] + (b[2] - a[2]) * e].map(v => Math.round(v * 1000) / 1000 + 0);
  });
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
    clips: S.clips.map(e => {
      const duration = kitClips.find(c => c.name === e.id).duration;
      const at = t => ({ ms: Math.round(t * 1000), phase: Math.round(t / duration * 1000) / 1000 });
      const markers = Object.fromEntries(Object.entries(e.markers ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.map(at) : at(v)]));
      for (const v of Object.values(markers).flat()) if (v.ms < 0 || v.ms > Math.round(duration * 1000)) throw new Error(`Marke außerhalb: ${e.id}`);
      return { id: e.id, name: e.name, category: e.category, status: e.status, old: e.old, version: e.status === "behalten" ? 1 : 2,
        ms: Math.round(duration * 1000), loop: Boolean(e.loop), start: e.start, end: e.end, limb: e.limb, source: e.source ?? `Eigene Posen (${S.poses})`,
        ...(e.oldStage ? { oldStage: e.oldStage } : {}), ...(e.path ? { path: pathOf(e.path, duration) } : {}), ...(e.ground ? { ground: true } : {}), note: e.note ?? "", markers, chain: e.chain ? { out: at(e.chain.out), in: at(e.chain.in) } : undefined };
    }),
    combos: S.combos,
    ...(S.support.length ? { support: S.support } : {}),
    ...(S.pairs ? { pairs: S.pairs.map(p => ({ ...p, holes: p.holes.map(ms), headOff: ms(p.headOff), headCaught: ms(p.headCaught), contacts: p.contacts.map(([t, hands, part, how, rest]) => ({ ms: ms(t), hands, part, how, ...(rest ? { rest } : {}) })) })) } : {})
  };
  // Paths stay one line per clip.
  const text = JSON.stringify(catalogue, null, 2).replace(/"path": \[[^"]*?\n {6}\]/g, block => block.replace(/\s+/g, " "));
  writeFileSync(`src/figures/${S.catalogue}`, text + "\n");
  console.log(`src/figures/${S.catalogue}`, catalogue.clips.length, "Einträge,", catalogue.combos.length, "Kombos");
}

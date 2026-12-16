/**
 * Combat animation pilot: bakes scripts/assets/combat-pilot-poses.mjs for both skeletons into two
 * animation-only GLBs next to the existing combat set (which stays unchanged for the comparison)
 * and writes the gallery's catalogue with durations and markers.
 *
 *   public/models/lab/combat-pilot.kit.glb   Quaternius skeleton (base humans, own kit figures)
 *   public/models/lab/combat-pilot.max.glb   Max skeleton (Wikinger Max, TheGoldenSchmidt)
 *   src/figures/combatPilot.json             entries, categories, markers, combos
 *
 * Run from the repository root: node scripts/assets/build-combat-pilot.mjs [--probe] [--only=id,id]
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { bakePoses, chainOf, poseLibrary } from "./max-animation-styles.mjs";
import { closeFists, combatPoses } from "./combat-poses.mjs";
import { CATEGORIES, COMBOS, PILOT } from "./combat-pilot-poses.mjs";
import { timeline } from "./combat-pilot-timeline.mjs";

globalThis.self = globalThis;
globalThis.FileReader = class { async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); } };
const load = path => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, "");
const args = process.argv.slice(2), probe = args.includes("--probe");
const only = args.find(a => a.startsWith("--only="))?.slice(7).split(",");
const FPS = 30;

const kit = await load("public/models/anims.glb");
const fist = (await load("src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb")).animations.find(c => c.name === "Punch_Cross");
const max = await load("public/models/max_hornhelm.glb");
const entries = PILOT.filter(e => !only || only.includes(e.id));

function bake(root, isKit) {
  const clips = entries.map(entry => {
    if (entry.keep) return poseLibrary(root, { [entry.id]: combatPoses[entry.keep] }, isKit)[0];
    const { duration, sample } = timeline(entry.keys, { loop: entry.loop, lag: entry.lag });
    return bakePoses(root, entry.id, duration, sample, { kit: isKit, fps: FPS });
  });
  if (isKit) closeFists(clips.filter(c => !PILOT.find(e => e.id === c.name).openHands), fist);
  for (const clip of clips) if (!clip.validate() || clip.tracks.some(t => !t.values.every(Number.isFinite))) throw new Error(`Ungültiger Clip ${clip.name}`);
  return clips;
}

const kitClips = bake(kit.scene, true), maxClips = bake(max.scene, false);

if (probe) {
  // Joint positions at the markers, in metres of each rig (figure faces +Z, lead foot at +X).
  for (const [label, scene, clips, names] of [["kit", kit.scene, kitClips, ["hand_l", "hand_r", "foot_l", "foot_r", "Head", "pelvis"]],
    ["max", max.scene, maxClips, ["HandL", "HandR", "FootL", "FootR", "Head", "Hips"]]]) {
    const mixer = new T.AnimationMixer(scene);
    for (const clip of clips) {
      const entry = PILOT.find(e => e.id === clip.name), times = [0, ...Object.values(entry.markers ?? {}).flat(), clip.duration];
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
  await write("combat-pilot.kit.glb", kit.scene.children[0], kitClips);
  await write("combat-pilot.max.glb", chainOf(max.scene), maxClips);
  const catalogue = {
    note: "Erzeugt von scripts/assets/build-combat-pilot.mjs aus combat-pilot-poses.mjs; nicht von Hand ändern.",
    fps: FPS, categories: CATEGORIES,
    clips: PILOT.map(e => {
      const duration = kitClips.find(c => c.name === e.id).duration;
      const at = t => ({ ms: Math.round(t * 1000), phase: Math.round(t / duration * 1000) / 1000 });
      const markers = Object.fromEntries(Object.entries(e.markers ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.map(at) : at(v)]));
      for (const v of Object.values(markers).flat()) if (v.ms < 0 || v.ms > Math.round(duration * 1000)) throw new Error(`Marke außerhalb: ${e.id}`);
      return { id: e.id, name: e.name, category: e.category, status: e.status, old: e.old, version: e.status === "behalten" ? 1 : 2,
        ms: Math.round(duration * 1000), loop: Boolean(e.loop), start: e.start, end: e.end, limb: e.limb, source: e.source ?? "Eigene Posen (combat-pilot-poses.mjs)",
        note: e.note ?? "", markers, chain: e.chain ? { out: at(e.chain.out), in: at(e.chain.in) } : undefined };
    }),
    combos: COMBOS
  };
  writeFileSync("src/figures/combatPilot.json", JSON.stringify(catalogue, null, 2) + "\n");
  console.log("src/figures/combatPilot.json", catalogue.clips.length, "Einträge,", catalogue.combos.length, "Kombos");
}

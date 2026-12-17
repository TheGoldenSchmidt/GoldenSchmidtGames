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
 *
 * --codex selects only the alternative poses and writes separate lab packs and catalogues.
 * Run from the repository root: node scripts/assets/build-combat-pilot.mjs [--stage=2] [--probe] [--only=id,id]
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { bakePoses, chainOf, poseLibrary } from "./max-animation-styles.mjs";
import { closeFists, combatPoses } from "./combat-poses.mjs";
import { CATEGORIES, COMBOS, PILOT } from "./combat-pilot-poses.mjs";
import { CATEGORIES as CATEGORIES2, SEQUENCES, STAGE2, SUPPORT } from "./combat-pilot2-poses.mjs";
import { timeline } from "./combat-pilot-timeline.mjs";

globalThis.self = globalThis;
globalThis.FileReader = class { async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); } };
const load = path => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, "");
const args = process.argv.slice(2), probe = args.includes("--probe");
const only = args.find(a => a.startsWith("--only="))?.slice(7).split(",");
const stage = Number(args.find(a => a.startsWith("--stage="))?.slice(8) ?? 1);
const FPS = 30;
const STAGES = {
  1: { clips: PILOT, support: [], categories: CATEGORIES, combos: COMBOS, pack: "combat-pilot", catalogue: "combatPilot.json" },
  2: { clips: STAGE2, support: SUPPORT, categories: CATEGORIES2, combos: SEQUENCES, pack: "combat-pilot2", catalogue: "combatPilot2.json" }
};
const base = STAGES[stage];
if (!base) throw new Error(`Unbekannte Stufe ${stage}`);
const codex = args.includes("--codex");
const S = codex ? {
  clips: (await import("./combat-codex-poses.mjs")).variants[stage], support: [], categories: base.categories, combos: [],
  pack: base.pack + "-codex", catalogue: base.catalogue.replace(".json", "Codex.json")
} : base;
const ALL = [...S.clips, ...S.support.map(id => PILOT.find(e => e.id === id))];

const kit = await load("public/models/anims.glb");
const fist = (await load("src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb")).animations.find(c => c.name === "Punch_Cross");
const max = await load("public/models/max_hornhelm.glb");
const entries = ALL.filter(e => !only || only.includes(e.id));

/**
 * Floor contact for falls, rolls and lying (`ground`): per frame the lowest skinned vertex of the
 * rig's reference bodies is measured, and the hips are lifted until none sinks below the floor
 * the feet stand on in the guard. A rigid lift, so the pose itself is unchanged.
 */
async function groundBodies(files) {
  return Promise.all(files.map(async file => {
    const { scene } = await load(`public/models/${file}`), meshes = [];
    scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    return { scene, meshes, mixer: new T.AnimationMixer(scene) };
  }));
}
function lowest(body, clip, t) {
  body.mixer.stopAllAction();
  const action = body.mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
  action.clampWhenFinished = true; action.play(); body.mixer.setTime(Math.min(t, clip.duration));
  body.scene.updateMatrixWorld(true);
  let min = Infinity;
  const v = new T.Vector3();
  for (const mesh of body.meshes) for (let k = 0, n = mesh.geometry.attributes.position.count; k < n; k += 2) {
    mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrixWorld);
    if (v.y < min) min = v.y;
  }
  body.mixer.uncacheClip(clip);
  return min;
}
function ground(root, isKit, clips, bodies) {
  const guard = bakePoses(root, "guard", 1 / FPS, () => PILOT.find(e => e.id === "fightIdle").keys[0][1], { kit: isKit, fps: FPS });
  const floors = bodies.map(body => lowest(body, guard, 0)), hipsName = isKit ? "pelvis" : "Hips";
  for (const clip of clips.filter(c => ALL.find(e => e.id === c.name).ground)) {
    // Every frame gets its own hips key: the baked track may have dropped keys where the hips held still.
    const baked = clip.tracks.find(t => t.name === `${hipsName}.position`), n = Math.round(clip.duration * FPS);
    const times = Float32Array.from({ length: n + 1 }, (_, i) => Math.min(clip.duration, i / FPS)), interpolant = baked.createInterpolant();
    const track = new T.VectorKeyframeTrack(baked.name, times, Float32Array.from([...times].flatMap(t => [...interpolant.evaluate(t)])));
    clip.tracks[clip.tracks.indexOf(baked)] = track;
    const hips = bodies[0].scene.getObjectByName(hipsName), toLocal = new T.Matrix3().setFromMatrix4(hips.parent.matrixWorld.clone().invert());
    const lifts = Array.from(track.times, t => Math.max(0, ...bodies.map((body, i) => floors[i] - lowest(body, clip, t))));
    if (process.env.GROUND_LOG === clip.name) console.log(clip.name, isKit ? "kit" : "max", lifts.map(l => l.toFixed(2)).join(" "));
    lifts.forEach((lift, k) => {
      const d = new T.Vector3(0, lift, 0).applyMatrix3(toLocal);
      for (let c = 0; c < 3; c++) track.values[k * 3 + c] += d.getComponent(c);
    });
  }
}

async function bake(root, isKit) {
  const clips = entries.map(entry => {
    if (entry.keep) return poseLibrary(root, { [entry.id]: combatPoses[entry.keep] }, isKit)[0];
    const { duration, sample } = timeline(entry.keys, { loop: entry.loop, lag: entry.lag });
    return bakePoses(root, entry.id, duration, sample, { kit: isKit, fps: FPS });
  });
  if (entries.some(e => e.ground)) ground(root, isKit, clips, await groundBodies(isKit ? ["body_m.glb", "body_f.glb"] : ["max_hornhelm.glb"]));
  if (isKit) closeFists(clips.filter(c => !ALL.find(e => e.id === c.name).openHands), fist);
  for (const clip of clips) if (!clip.validate() || clip.tracks.some(t => !t.values.every(Number.isFinite))) throw new Error(`Ungültiger Clip ${clip.name}`);
  return clips;
}

const kitClips = await bake(kit.scene, true), maxClips = await bake(max.scene, false);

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
    note: codex ? `Erzeugt mit scripts/assets/build-combat-pilot.mjs --stage=${stage} --codex aus combat-codex-poses.mjs. Nicht von Hand ändern.` : `Erzeugt von scripts/assets/build-combat-pilot.mjs${stage === 1 ? "" : ` --stage=${stage}`} aus ${stage === 1 ? "combat-pilot-poses.mjs" : "combat-pilot2-poses.mjs"}; nicht von Hand ändern.`,
    fps: FPS, categories: S.categories,
    clips: S.clips.map(e => {
      const duration = kitClips.find(c => c.name === e.id).duration;
      const at = t => ({ ms: Math.round(t * 1000), phase: Math.round(t / duration * 1000) / 1000 });
      const markers = Object.fromEntries(Object.entries(e.markers ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.map(at) : at(v)]));
      for (const v of Object.values(markers).flat()) if (v.ms < 0 || v.ms > Math.round(duration * 1000)) throw new Error(`Marke außerhalb: ${e.id}`);
      return { id: e.id, name: e.name, category: e.category, status: e.status, old: e.old, version: e.status === "behalten" ? 1 : 2,
        ms: Math.round(duration * 1000), loop: Boolean(e.loop), start: e.start, end: e.end, limb: e.limb, source: e.source ?? `Eigene Posen (${stage === 1 ? "combat-pilot-poses.mjs" : "combat-pilot2-poses.mjs"})`,
        note: e.note ?? "", markers, chain: e.chain ? { out: at(e.chain.out), in: at(e.chain.in) } : undefined };
    }),
    combos: S.combos,
    ...(S.support.length ? { support: S.support } : {})
  };
  writeFileSync(`src/figures/${S.catalogue}`, JSON.stringify(catalogue, null, 2) + "\n");
  console.log(`src/figures/${S.catalogue}`, catalogue.clips.length, "Einträge,", catalogue.combos.length, "Kombos");
}

/**
 * Kampfanimationen-Pilot, Stufe 5 (public/models/lab/combat-pilot5.*.glb, src/figures/combatPilot5.json):
 * the reworked guard, blows and throws the games play. Catalogue, bindings on every rig, transition poses,
 * durations, contacts in the hit windows, limbs out of the own trunk by the poses
 * themselves (before any correction), weight in the shoulder charge and the gathering, and the throws' way.
 * Run alone with `npx tsx scripts/combat-pilot5-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import catalog from "../src/figures/combatPilot5.json";
import stage1 from "../src/figures/combatPilot.json";
import stage2 from "../src/figures/combatPilot2.json";
import stage3 from "../src/figures/combatPilot3.json";
import { MOVES as KOMBAT } from "../shared/matches/goldenKombat";
import { MOVES as SSK } from "../shared/matches/schulterkampf";
import { pilotFile, type GripSpec, type PilotTier } from "../src/three/combatPilot";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";
import { MeasuredBody, selfOverlap } from "./body-overlap";
import { nodeClip, nodeFigure, withoutTextures } from "./figure-kit";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; loop?: boolean; start: string; end: string; old: string | null; oldStage?: number; category: string; limb?: string; path?: [number, number][]; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark } }
const ENTRIES = catalog.clips as unknown as Entry[], PAIRS = catalog.pairs as GripSpec[];
const BEFORE = [stage1, stage2, stage3].map(c => c.clips as unknown as Entry[]);
const FRAME = 1 / catalog.fps;
const list = (m?: Mark | Mark[]) => m ? Array.isArray(m) ? m : [m] : [];
const entry = (id: string) => ENTRIES.find(e => e.id === id)!;
export const REWORKED = ["fightIdle", "charge", "cross", "shoulder", "superPunch", "uppercut", "hook", "bodyCheck", "throwOver", "throwPush", "thrown", "thrownPush"];
/** Move of the game whose first hit window holds the contact (rule modules read only). */
const WINDOWS: Record<string, { from: number; to: number }> = { cross: SSK.jab2.hits![0], hook: SSK.jab3.hits![0], uppercut: SSK.up.hits![0], shoulder: SSK.rempler.hits![0], superPunch: SSK.superPunch.hits![0] };
/** An arm lies against the trunk or head up to this deep (m) in the poses as authored; the solver takes the rest out (combat-solid-test.ts). */
const TOUCH = .03;

export async function glb(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new GLTFLoader().parseAsync(withoutTextures(data) as ArrayBuffer, "");
}
export async function nodeNames(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new Set((JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8")) as { nodes: { name?: string }[] }).nodes.map(n => n.name));
}
/** Marks inside the clip, phase = ms / length. */
export function checkMarks(entries: readonly Entry[], categories: readonly string[]) {
  for (const e of entries) {
    assert.ok(categories.includes(e.category), `${e.id}: Gruppe`);
    for (const m of Object.values(e.markers).flatMap(list)) {
      assert.ok(m.ms >= 0 && m.ms <= e.ms + 1, `${e.id}: Marke außerhalb`);
      assert.ok(Math.abs(m.phase - m.ms / e.ms) < .002, `${e.id}: Phase`);
    }
  }
}
/** Valid clips whose tracks all find a node in every model. */
export function checkBindings(file: string, clips: readonly T.AnimationClip[], models: Map<string, Set<string | undefined>>) {
  for (const clip of clips) {
    const tracks = new Set<string>();
    assert.ok(clip.validate(), `${file} / ${clip.name}`);
    for (const track of clip.tracks) {
      assert.ok(!tracks.has(track.name), `${clip.name} / ${track.name} doppelt`); tracks.add(track.name);
      for (const [model, names] of models) assert.ok(names.has(track.name.split(".")[0]), `${model} / ${clip.name} / ${track.name}`);
      assert.ok(track.values.every(Number.isFinite), `${clip.name} / ${track.name}`);
    }
  }
}

export async function checkCombatPilot5() {
  assert.deepEqual(ENTRIES.map(e => e.id), REWORKED);
  checkMarks(ENTRIES, catalog.categories);
  for (const e of ENTRIES) {
    if (!e.old) { assert.equal(e.id, "thrownPush", `${e.id}: ohne Vorgänger`); continue; }
    const old = BEFORE[e.oldStage! - 1].find(o => o.id === e.old)!;
    assert.ok(old, `${e.id}: Vorgänger`); assert.equal(e.loop, old.loop);
    // Stance and blows drop in: about as long as the clip they replace, linked before and after the contact. The throws got a grip of their own.
    if (e.category !== "Würfe") assert.ok(Math.abs(e.ms - old.ms) <= 70, `${e.id}: Dauer ${e.ms} ms, vorher ${old.ms} ms`);
    if (e.category === "Schläge") assert.ok(e.chain!.in.ms < list(e.markers.contact)[0].ms && e.chain!.out.ms > list(e.markers.contact)[0].ms, `${e.id}: Kettenpunkte`);
  }
  for (const [id, { from, to }] of Object.entries(WINDOWS)) {
    // The super blow starts from the held charge: its clock runs from the chain-in point.
    const e = entry(id), ms = list(e.markers.contact)[0].ms - (id === "superPunch" ? e.chain!.in.ms : 0);
    if (id === "superPunch") assert.ok(ms <= to, `${id}: Kontakt ${ms} ms nach ${to} ms`);
    else assert.ok(ms >= from && ms <= to, `${id}: Kontakt ${ms} ms außerhalb ${from}–${to} ms`);
  }
  for (const [id, move] of [["throwOver", KOMBAT.gThrow], ["throwPush", KOMBAT.sThrow]] as const) assert.ok(Math.abs(entry(id).ms - move.ms) <= 100, `${id}: Länge nahe am Zug`);

  // Every figure with a combat pack plays the pack of its skeleton, the drafts of the smithy included.
  const files = new Set((Object.keys(RIGGED_SPECS) as FigureId[]).map(id => pilotFile(id, 5)!));
  assert.deepEqual([...files].sort(), ["lab/combat-pilot5.kit.glb", "lab/combat-pilot5.max.glb"]);
  for (const id of ["lab_schmidt_forge", "lab_max_forge", "lab_lil_forge", "lab_kroesus", "lab_goldie_forge"] as FigureId[]) assert.equal(pilotFile(id, 5), "lab/combat-pilot5.max.glb");

  for (const rig of [
    { file: "lab/combat-pilot5.kit.glb", models: ["anims.glb", "body_m.glb", "body_f.glb"], figure: "rig_malik" as FigureId, bones: ["hand_l", "hand_r", "foot_l", "foot_r", "Head", "pelvis"], shoulders: ["upperarm_l", "upperarm_r"] },
    { file: "lab/combat-pilot5.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb", "lab/schmidt_forge.glb", "lab/wikinger_forge.glb", "lab/kroesus.glb"], figure: "rig_max" as FigureId, bones: ["HandL", "HandR", "FootL", "FootR", "Head", "Hips"], shoulders: ["UpperArmL", "UpperArmR"] }
  ]) {
    const pack = await glb(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [...REWORKED, ...catalog.support]);
    checkBindings(rig.file, pack.animations, new Map(await Promise.all(rig.models.map(async m => [m, await nodeNames(m)] as const))));
    for (const e of ENTRIES) assert.ok(Math.abs(pack.animations.find(c => c.name === e.id)!.duration - e.ms / 1000) <= FRAME / 2 + .001, `${rig.file} / ${e.id}: Dauer`);

    const fig = await nodeFigure(rig.figure), skin = new MeasuredBody(fig.group, 24);
    const at = (name: string) => fig.group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
    /** Frames of a clip as the figure plays it: joints, chest direction, deepest place in the own body. */
    const play = async (tier: PilotTier, id: string, depth = false) => {
      const clip = await nodeClip(pilotFile(rig.figure, tier)!, id, rig.figure), frames = [];
      fig.preview(clip);
      for (let f = 0; f <= Math.round(clip.duration / FRAME); f++) {
        fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration);
        const [l, r] = rig.shoulders.map(at);
        let deep = 0;
        if (depth) { skin.pose(); deep = Math.max(0, ...selfOverlap(skin).filter(o => o.b === "torso" || o.b === "head").map(o => o.depth)); }
        frames.push({ joints: rig.bones.map(at), chest: Math.atan2(l.z - r.z, l.x - r.x) * 180 / Math.PI, deep });
      }
      return frames;
    };
    type Pose = Awaited<ReturnType<typeof play>>[number];
    const guard = (await play(5, "fightIdle"))[0], height = guard.joints[4].y;
    const gap = (a: Pose, b: Pose) => Math.max(...a.joints.map((p, i) => p.distanceTo(b.joints[i]))) / height;
    const poses: Record<string, Pose> = { GUARD: guard, CHARGE: (await play(5, "charge"))[0] };
    for (const e of ENTRIES) {
      const frames = await play(5, e.id, true), deepest = Math.max(...frames.map(f => f.deep));
      for (const [name, pose] of [[e.start, frames[0]], [e.end, frames.at(-1)!]] as const) {
        const to = poses[name] ??= pose, off = gap(pose, to);
        assert.ok(off < .012, `${rig.file} / ${e.id}: ${name} ${off.toFixed(3)}`);
      }
      const before = e.old ? Math.max(...(await play(e.oldStage as PilotTier, e.old, true)).map(f => f.deep)) : 0;
      if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, "im Rumpf", (deepest * 100).toFixed(1), "cm, vorher", (before * 100).toFixed(1));
      assert.ok(deepest <= TOUCH, `${rig.file} / ${e.id}: ${(deepest * 100).toFixed(1)} cm im Rumpf, vorher ${(before * 100).toFixed(1)} cm`);
    }

    // What the audit missed: the charge leads with the shoulder, the gathering breathes, the blows still reach.
    const span = (v: number[]) => Math.max(...v) - Math.min(...v), contact = (id: string) => Math.round(list(entry(id).markers.contact)[0].ms / 1000 / FRAME);
    const side = async (tier: PilotTier) => Math.abs((await play(tier, "shoulder"))[contact("shoulder")].chest), sway = async (tier: PilotTier) => { const f = await play(tier, "charge"); return Math.max(...[0, 1, 5].flatMap(j => ["x", "y", "z"].map(k => span(f.map(p => p.joints[j][k as "x"]))))); };
    const now = { side: await side(5), sway: await sway(5) }, was = { side: await side(1), sway: await sway(2) };
    if (process.env.PILOT_DEBUG) console.log(rig.file, "neu", now, "vorher", was);
    assert.ok(now.side > 55 && now.side > was.side, `${rig.file}: Rempler mit der Schulter voran (${now.side.toFixed(0)}°, vorher ${was.side.toFixed(0)}°)`);
    assert.ok(now.sway > was.sway * 1.5, `${rig.file}: Aufladen bewegt sich (${(now.sway * 100).toFixed(1)} cm, vorher ${(was.sway * 100).toFixed(1)} cm)`);
    for (const [id, joint] of [["cross", 1], ["superPunch", 1], ["hook", 0]] as const) {
      // Furthest at the contact or in the two frames of follow-through.
      const reach = (await play(5, id)).map(p => p.joints[joint].z - p.joints[5].z), peak = reach.indexOf(Math.max(...reach)), hit = contact(id);
      if (id !== "hook") assert.ok(peak >= hit - 1 && peak <= hit + 2, `${rig.file} / ${id}: größte Streckung in Bild ${peak}, Kontakt in Bild ${hit}`);
      assert.ok(reach[hit] > .25 * height, `${rig.file} / ${id}: Faust ${(reach[hit] * 100).toFixed(0)} cm vor der Hüfte`);
    }
  }

  // Both ways of a throw: one point per frame, starting on the ground, over the thrower or away from them, landing at the end.
  for (const p of PAIRS) {
    const loser = entry(p.victim), way = loser.path!, winner = entry(p.attacker), release = list(loser.markers.release)[0];
    assert.equal(way.length, Math.round(loser.ms / 1000 / FRAME) + 1, `${p.id}: ein Wegpunkt je Bild`);
    assert.ok(way.flat().every(Number.isFinite)); assert.equal(way[0][1], 0, `${p.id}: Griff am Boden`); assert.equal(way.at(-1)![1], 0, `${p.id}: Landung am Boden`);
    assert.ok(Math.abs(p.from + release.ms - p.release) <= 1 && Math.abs(list(winner.markers.release)[0].ms - p.release) <= 1, `${p.id}: beide lassen im selben Bild los`);
    assert.ok(p.distance > .6 && p.distance < 1, `${p.id}: Griffabstand`);
    const end = way.at(-1)![0], top = Math.max(...way.map(w => w[1]));
    if (p.id === "throwOver") assert.ok(top > .5 && end > p.distance, `${p.id}: über die Schulter hinter den Werfer (${end} m, ${top} m hoch)`);
    else assert.ok(end < -.3, `${p.id}: vom Werfer weg (${end} m)`);
  }
  console.log(`Kampf-Pilot Stufe 5: ${ENTRIES.length} Clips und ${PAIRS.length} Würfe je Skelett, Bindungen, Übergangsposen, Dauer, Kettenpunkte, Trefferfenster, Arme außerhalb des Rumpfs und Wurfwege geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot5();

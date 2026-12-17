/**
 * Kampfanimationen-Pilot (public/models/lab/combat-pilot.*.glb, src/figures/combatPilot.json):
 * catalogue, bindings on every rig that loads a pilot pack, transition poses and contact markers.
 * Run alone with `npx tsx scripts/combat-pilot-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MOVES } from "../shared/matches/schulterkampf";
import alternatives from "../src/figures/combatPilotCodex.json";
import { codexCheck } from "./combat-codex-check";
import catalog from "../src/figures/combatPilot.json";
import { combatFile } from "../src/three/animationStyles";
import { LIMBS, bodyPoints, capsules, comboSpacing, limbModel, penetration, selfContact, type Limb } from "../src/three/bodyContact";
import { bakeSequence, comboSequence } from "../src/three/combatPilot";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; loop: boolean; start: string; end: string; old: string | null; category: string; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark }; limb?: Limb }
const ORIGINALS = catalog.clips as unknown as Entry[];
const FRAME = 1 / catalog.fps;
const list = (m: Mark | Mark[]) => Array.isArray(m) ? m : [m];
const first = (e: Entry, kind: string) => list(e.markers[kind])[0].ms / 1000;

async function load(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, "");
}

/** Node names in a GLB without decoding its meshes or textures. */
async function nodeNames(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8")) as { nodes: { name?: string }[] };
  return new Set(json.nodes.map(n => n.name));
}

/**
 * Strikes: the axis the striking limb of the catalogue drives along (forward from the hips or up).
 * `share`: part of the largest extension reached on the contact frame; `min`: extension over the
 * start pose in head heights. The fist or foot may travel on for up to two frames (follow-through).
 */
const STRIKES: Record<string, { axis: "z" | "y"; min: number; share?: number }> = {
  punch: { axis: "z", min: .15 }, cross: { axis: "z", min: .25 }, hook: { axis: "z", min: .06 },
  uppercut: { axis: "y", min: .1, share: .6 }, kickFront: { axis: "z", min: .5 }, roundhouseKick: { axis: "z", min: .5 },
  airPunch: { axis: "z", min: .15 }, jumpKick: { axis: "z", min: .3 }
};
const JOINT: Record<Limb, "lead" | "rear" | "leadFoot" | "rearFoot"> = { armL: "lead", armR: "rear", legL: "leadFoot", legR: "rearFoot" };
/**
 * Body contact (src/three/bodyContact.ts), in shares of the limb's thickness: a forearm, fist, shin
 * or foot may touch the other arm or leg and the head but not sink in. Forearms resting on the
 * torso and arms brushing the thighs are natural and stay unchecked.
 */
const SELF_LIMIT = .4;
/**
 * Combo target: no limb sinks deeper into head or torso than this (m), every hit reaches it, and the
 * attacker steps in by no more than a few centimetres (its feet would slide).
 */
const COMBO_DEPTH = .025, COMBO_REACH = .002, COMBO_STEP_IN = .05;
const FIGURE_HEIGHT = 1.65;

/** A model scaled to the preview's figure height on a root the tests can move and turn. */
async function figure(file: string) {
  const { scene } = await load(file);
  const box = new T.Box3().setFromObject(scene);
  scene.scale.setScalar(FIGURE_HEIGHT / (box.max.y - box.min.y));
  const root = new T.Group();
  root.add(scene);
  const mixer = new T.AnimationMixer(scene);
  return {
    root, play(clip: T.AnimationClip, time: number) {
      mixer.stopAllAction();
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play(); mixer.setTime(Math.min(time, clip.duration - 1e-4));
      root.updateMatrixWorld(true);
    }
  };
}

export async function checkCombatPilot() {
  await verify(ORIGINALS, load);
  const codex = codexCheck(load, ORIGINALS, alternatives.clips as unknown as Entry[]);
  // Only the alternatives are authored against these windows. The historical pilot is the reference.
  const windows: Record<string, keyof typeof MOVES> = {
    punch: "jab1", cross: "jab2", hook: "jab3", uppercut: "up", kickFront: "side", shoulder: "rempler", jumpKick: "air"
  };
  for (const [id, move] of Object.entries(windows)) {
    const contact = first(codex.entries.find(e => e.id === id)!, "contact") * 1000;
    const { from, to } = MOVES[move].hits![0];
    assert.ok(contact >= from && contact <= to, `${id}: Kontakt ${contact} ms außerhalb ${from}–${to} ms`);
  }
  await verify(codex.entries, codex.pack);
  console.log(`Codex · Stufe 1: ${alternatives.clips.length} Varianten auf beiden Skeletten geprüft.`);
}

async function verify(ENTRIES: Entry[], loadPack: typeof load) {
  const ids = ENTRIES.map(e => e.id);
  assert.equal(ENTRIES.length, 21);
  assert.equal(new Set(ids).size, ids.length);
  for (const e of ENTRIES) {
    assert.ok(catalog.categories.includes(e.category), e.id);
    for (const m of Object.values(e.markers).flatMap(list)) {
      assert.ok(m.ms >= 0 && m.ms <= e.ms + 1, `${e.id}: Marke außerhalb`);
      assert.ok(Math.abs(m.phase - m.ms / e.ms) < .002, `${e.id}: Phase`);
    }
    if (e.chain) assert.ok(e.chain.in.ms <= e.chain.out.ms && e.chain.out.ms <= e.ms, `${e.id}: Kette`);
    if (e.markers.contact && e.markers.follow) assert.ok(first(e, "contact") < first(e, "follow") && first(e, "follow") <= first(e, "recovery"), `${e.id}: Reihenfolge`);
    if (e.markers.anticipation && e.markers.contact) assert.ok(first(e, "anticipation") < first(e, "contact"), `${e.id}: Ausholen vor Kontakt`);
  }
  for (const combo of catalog.combos) {
    assert.equal(combo.steps.length, combo.reactions.length);
    for (const id of [...combo.steps, ...combo.reactions]) assert.ok(ids.includes(id), `${combo.id}: ${id}`);
    for (const id of combo.steps) assert.ok(ENTRIES.find(e => e.id === id)!.chain, `${combo.id}: ${id} ohne Kettenpunkt`);
  }

  // Every figure with a combat pack gets the pilot pack of the same skeleton.
  const files = new Set((Object.keys(RIGGED_SPECS) as FigureId[]).map(id => combatFile(id)!.replace("combat.", "lab/combat-pilot.")));
  assert.deepEqual([...files].sort(), ["lab/combat-pilot.kit.glb", "lab/combat-pilot.max.glb"]);

  for (const rig of [
    { file: "lab/combat-pilot.kit.glb", models: ["anims.glb"], bodies: ["body_m.glb", "body_f.glb"], bones: { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis" } },
    { file: "lab/combat-pilot.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb"], bodies: ["max_hornhelm.glb"], bones: { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips" } }
  ]) {
    const pack = await loadPack(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), ids);
    // Same node path to the hips as the existing packs, so a later swap needs no new binding (Unity included).
    const path: string[] = [];
    for (let node = pack.scene.getObjectByName(rig.bones.hips); node && node !== pack.scene; node = node.parent ?? undefined) path.unshift(node.name);
    assert.deepEqual(path, rig.bones.hips === "Hips" ? ["max_hornhelm", "Node-1", "Max_Rig", "Root", "Hips"] : ["", "root", "pelvis"]);
    const scene = (await load(rig.models[0])).scene, models = await Promise.all(rig.models.map(nodeNames));
    for (const clip of pack.animations) {
      const e = ENTRIES.find(x => x.id === clip.name)!;
      assert.ok(clip.validate() && Math.abs(clip.duration - e.ms / 1000) <= FRAME / 2 + .001, `${rig.file} / ${clip.name}: Dauer`);
      const tracks = new Set<string>();
      for (const track of clip.tracks) {
        const bone = track.name.split(".")[0];
        assert.ok(!tracks.has(track.name), `${clip.name} / ${track.name} doppelt`);
        models.forEach((names, i) => assert.ok(names.has(bone), `${rig.models[i]} / ${clip.name} / ${track.name}`));
        assert.ok(track.values.every(Number.isFinite), `${clip.name} / ${track.name}`);
        tracks.add(track.name);
      }
    }

    // Poses on the first model of the rig (sampled like the gallery and the games: one action, clamped).
    const mixer = new T.AnimationMixer(scene);
    const pose = (name: string, time: number) => {
      mixer.stopAllAction();
      const clip = pack.animations.find(c => c.name === name)!;
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play(); mixer.setTime(Math.min(time, clip.duration));
      scene.updateMatrixWorld(true);
      return Object.fromEntries(Object.entries(rig.bones).map(([k, n]) => [k, scene.getObjectByName(n)!.getWorldPosition(new T.Vector3())])) as Record<keyof typeof rig.bones, T.Vector3>;
    };
    const air = pack.animations.find(c => c.name === "jumpStart")!.duration;
    const refs: Record<string, ReturnType<typeof pose>> = { GUARD: pose("fightIdle", 0), SHIELD: pose("blockHigh", 0), AIR: pose("jumpStart", air) };
    const gap = (a: ReturnType<typeof pose>, b: ReturnType<typeof pose>) => Math.max(...(Object.keys(a) as (keyof typeof a)[]).map(k => a[k].distanceTo(b[k])));
    const height = refs.GUARD.head.y;

    for (const e of ENTRIES) {
      // Transition poses: clips that start or end in a shared pose meet it within a few millimetres.
      if (refs[e.start]) assert.ok(gap(pose(e.id, 0), refs[e.start]) < .01 * height, `${rig.file} / ${e.id}: Start ${e.start} ${gap(pose(e.id, 0), refs[e.start]).toFixed(3)}`);
      if (refs[e.end] && !e.loop) assert.ok(gap(pose(e.id, e.ms / 1000), refs[e.end]) < .01 * height, `${rig.file} / ${e.id}: Ende ${e.end}`);
      if (e.loop && refs[e.start]) assert.ok(gap(pose(e.id, e.ms / 1000 - 1e-4), pose(e.id, 0)) < .01 * height, `${rig.file} / ${e.id}: Schleife`);

      // Contact marker at the end of the acceleration: the limb is (nearly) fully extended.
      const strike = STRIKES[e.id];
      assert.equal(Boolean(strike), Boolean(e.limb), `${e.id}: Schlagglied`);
      if (strike) {
        const limb = JOINT[e.limb!];
        const reach = (t: number) => { const p = pose(e.id, t); return strike.axis === "z" ? p[limb].z - p.hips.z : p[limb].y; };
        const frames = Math.round(e.ms / 1000 / FRAME), contact = Math.round(first(e, "contact") / FRAME);
        let bestFrame = 0;
        for (let f = 1; f <= frames; f++) if (reach(f * FRAME) > reach(bestFrame * FRAME)) bestFrame = f;
        const rest = strike.axis === "z" ? refs[e.start][limb].z - refs[e.start].hips.z : refs[e.start][limb].y;
        const full = reach(bestFrame * FRAME) - rest, atContact = reach(contact * FRAME) - rest;
        if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, { contact, bestFrame, share: +(atContact / full).toFixed(2), extension: +(full / height).toFixed(2) });
        assert.ok(bestFrame >= contact && bestFrame <= contact + 2 && atContact >= (strike.share ?? .95) * full, `${rig.file} / ${e.id}: Kontakt Bild ${contact}, größte Streckung Bild ${bestFrame}`);
        assert.ok(full > strike.min * height, `${rig.file} / ${e.id}: Streckung ${(full / height).toFixed(2)}`);
      }
      // Ground clips keep the feet on or above the floor of the guard.
      if (e.start !== "AIR" && e.end !== "AIR") for (let t = 0; t <= e.ms / 1000; t += FRAME) {
        const p = pose(e.id, t);
        assert.ok(Math.min(p.leadFoot.y, p.rearFoot.y) > Math.min(refs.GUARD.leadFoot.y, refs.GUARD.rearFoot.y) - .02 * height, `${rig.file} / ${e.id}: Fuß im Boden`);
      }
    }
    // Specials and reactions read in silhouette: the slam lands low, the heavy hit throws the head back.
    const quake = first(ENTRIES.find(e => e.id === "sunQuake")!, "contact");
    assert.ok(pose("sunQuake", quake).lead.y < .35 * height, `${rig.file}: Sonnenbeben schlägt auf den Boden`);
    assert.ok(refs.GUARD.head.z - pose("hit", .167).head.z > .08 * height, `${rig.file}: Starker Treffer`);
    assert.ok(pose("land", .167).hips.y < refs.GUARD.hips.y - .05 * height, `${rig.file}: Landung federt ab`);
    mixer.stopAllAction();

    // No limb sinks into the other arm or leg or the head of its own body, on every body of the rig.
    for (const file of rig.bodies) {
      const body = await figure(file);
      body.play(pack.animations.find(c => c.name === "fightIdle")!, 0);
      let points = bodyPoints(body.root);
      const model = limbModel(body.root, FIGURE_HEIGHT, points)!;
      for (const clip of pack.animations) for (let f = 0; f <= Math.round(clip.duration / FRAME); f++) {
        body.play(clip, f * FRAME);
        points = bodyPoints(body.root, points);
        for (const limb of LIMBS) for (const [region, share] of Object.entries(selfContact(model, limb, points))) {
          if (region === "torso" || (limb.startsWith("arm") && region.startsWith("leg"))) continue;
          assert.ok(share <= SELF_LIMIT, `${file} / ${clip.name} Bild ${f}: ${limb} in ${region} (${Math.round(share * 100)} %)`);
        }
      }
    }

    // Combos against a kit target, spaced like the preview: every hit lands, nothing sinks into the body.
    const attacker = await figure(rig.bodies[0]), target = await figure("body_m.glb"), reactions = (await loadPack("lab/combat-pilot.kit.glb")).animations;
    target.root.rotation.y = Math.PI;
    for (const combo of catalog.combos) {
      const plan = comboSequence(combo, id => ENTRIES.find(e => e.id === id)!, pack.animations, reactions, .3);
      const steps = bakeSequence("kombo", plan.steps, plan.length, 30), hit = bakeSequence("ziel", plan.reactions!, plan.length, 30);
      const poseAt = (t: number) => { attacker.play(steps, t); target.play(hit, t); };
      const spacing = comboSpacing(plan.hits!, poseAt, attacker.root, target.root, FIGURE_HEIGHT)!;
      assert.ok(spacing, `${rig.file} / ${combo.id}: Abstand`);
      const gap = (t: number) => spacing.target(t) - spacing.attacker(t);
      poseAt(0);
      const model = limbModel(attacker.root, FIGURE_HEIGHT)!;
      let points = bodyPoints(target.root), deepest = 0;
      for (let f = 0; f <= Math.round(plan.length / FRAME); f++) {
        poseAt(f * FRAME);
        points = bodyPoints(target.root, points);
        for (const limb of LIMBS) {
          const depth = penetration(capsules(model, limb), points, { regions: ["head", "torso"], dz: gap(f * FRAME) }).depth;
          deepest = Math.max(deepest, depth);
          assert.ok(depth <= COMBO_DEPTH, `${rig.file} / ${combo.id} Bild ${f}: ${limb} ${(depth * 100).toFixed(1)} cm im Ziel`);
        }
      }
      plan.hits!.forEach((h, i) => {
        poseAt(h.t);
        points = bodyPoints(target.root, points);
        const depth = penetration(capsules(model, h.limb), points, { dz: gap(h.t) }).depth;
        assert.ok(depth > COMBO_REACH, `${rig.file} / ${combo.id}: Treffer ${i + 1} erreicht das Ziel nicht`);
      });
      for (let i = 1; i < spacing.hits.length; i++) assert.ok(spacing.hits[i].target >= spacing.hits[i - 1].target, `${combo.id}: Ziel tritt vor`);
      assert.ok(spacing.advance <= COMBO_STEP_IN, `${rig.file} / ${combo.id}: Angreifer rückt ${(spacing.advance * 100).toFixed(1)} cm nach`);
      if (process.env.PILOT_DEBUG) console.log(rig.file, combo.id, JSON.stringify(spacing.hits.map(h => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, +v.toFixed(3)])))), `tiefste ${(deepest * 100).toFixed(1)} cm`);
    }
  }
  console.log(`Kampf-Pilot: ${ENTRIES.length} Clips und ${catalog.combos.length} Kombos je Skelett, Bindungen, Übergangsposen, Kontakte und Körperdurchdringung geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot();

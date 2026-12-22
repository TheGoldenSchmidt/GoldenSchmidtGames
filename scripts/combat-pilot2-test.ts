/**
 * Kampfanimationen-Pilot, Stufe 2 (public/models/lab/combat-pilot2.*.glb, src/figures/combatPilot2.json):
 * catalogue, bindings on every rig, transition poses, loops, contacts inside the Super Schulterkampf
 * hit windows, floor, silhouettes, body contact and the two test sequences against a reacting target.
 * Run alone with `npx tsx scripts/combat-pilot2-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import alternatives from "../src/figures/combatPilot2Codex.json";
import { codexCheck } from "./combat-codex-check";
import catalog from "../src/figures/combatPilot2.json";
import { MOVES } from "../shared/matches/schulterkampf";
import { combatFile } from "../src/three/animationStyles";
import { LIMBS, bodyPoints, capsules, comboSpacing, limbModel, penetration, selfContact, type Limb } from "../src/three/bodyContact";
import { bakeSequence, comboSequence, pilotFile, type ComboSpec } from "../src/three/combatPilot";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; loop: boolean; start: string; end: string; old: string | null; category: string; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark }; limb?: Limb }
const ORIGINALS = catalog.clips as unknown as Entry[], SEQUENCES = catalog.combos as unknown as (ComboSpec & { id: string })[];
const FRAME = 1 / catalog.fps;
const list = (m: Mark | Mark[]) => Array.isArray(m) ? m : [m];
const first = (e: Entry, kind: string) => list(e.markers[kind])[0].ms / 1000;

async function load(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, "");
}
/** Node and animation names of a GLB without decoding its meshes or textures. */
async function names(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8")) as { nodes: { name?: string }[]; animations?: { name?: string }[] };
  return { nodes: new Set(json.nodes.map(n => n.name)), animations: new Set((json.animations ?? []).map(a => a.name)) };
}

/** Poses in the air (or thrown): no floor there. */
const AIRBORNE = new Set(["AIR", "TUMBLE", "STOMP"]);
/**
 * Strikes: the axis the striking limb drives along (forward from the hips, up, or down) and its
 * minimum travel over the start pose in head heights. The limb may travel on for up to two frames.
 */
const STRIKES: Record<string, { axis: "z" | "y" | "-y"; min: number; share?: number }> = {
  kickLow: { axis: "z", min: .35 }, kickHigh: { axis: "z", min: .35 }, superPunch: { axis: "z", min: .3 },
  airSlam: { axis: "-y", min: .3 }, rocket: { axis: "y", min: .15, share: .9 }
};
const JOINT: Record<Limb, "lead" | "rear" | "leadFoot" | "rearFoot"> = { armL: "lead", armR: "rear", legL: "leadFoot", legR: "rearFoot" };
/** The Super Schulterkampf moves (shared/matches/schulterkampf.ts, read only) whose hit window the contact must lie in. */
const WINDOWS: Record<string, keyof typeof MOVES> = { kickLow: "down", kickHigh: "kickHigh", superPunch: "superPunch", airSlam: "airDown", rocket: "rakete", stomp: "stampfer", stompLand: "stampfLand" };
/** Limbs may touch other limbs and the head but not sink in (share of their thickness), as in stage 1. */
const SELF_LIMIT = .4;
/** Floor: no skin point sinks deeper below the guard's floor (m, at the preview height). */
const FLOOR = .015;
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
const lowest = (root: T.Object3D) => { const p = bodyPoints(root); let y = Infinity; for (let i = 0; i < p.count; i++) y = Math.min(y, p.pos[i * 3 + 1]); return y; };

export async function checkCombatPilot2() {
  await verify(ORIGINALS, load);
  const codex = codexCheck(load, ORIGINALS, alternatives.clips as unknown as Entry[]);
  await verify(codex.entries, codex.pack);
  console.log(`Codex · Stufe 2: ${alternatives.clips.length} Varianten auf beiden Skeletten geprüft.`);
}

async function verify(ENTRIES: Entry[], loadPack: typeof load) {
  const entry = (id: string) => ENTRIES.find(e => e.id === id)!;
  const ids = ENTRIES.map(e => e.id), support = catalog.support;
  assert.equal(ENTRIES.length, 21);
  assert.equal(new Set(ids).size, ids.length);
  const old = { kit: await names("combat.kit.glb"), max: await names("combat.max.glb") };
  for (const e of ENTRIES) {
    assert.ok(catalog.categories.includes(e.category), e.id);
    for (const m of Object.values(e.markers).flatMap(list)) {
      assert.ok(m.ms >= 0 && m.ms <= e.ms + 1, `${e.id}: Marke außerhalb`);
      assert.ok(Math.abs(m.phase - m.ms / e.ms) < .002, `${e.id}: Phase`);
    }
    if (e.chain) assert.ok(e.chain.in.ms <= e.chain.out.ms && e.chain.out.ms <= e.ms, `${e.id}: Kette`);
    if (e.markers.contact && e.markers.follow) assert.ok(first(e, "contact") < first(e, "follow") && first(e, "follow") <= first(e, "recovery"), `${e.id}: Reihenfolge`);
    if (e.markers.anticipation && e.markers.contact) assert.ok(first(e, "anticipation") < first(e, "contact"), `${e.id}: Ausholen vor Kontakt`);
    // The predecessor exists in both existing packs, so the comparison works on every figure.
    if (e.old) for (const [rig, n] of Object.entries(old)) assert.ok(n.animations.has(e.old), `${e.id}: bisheriger Clip ${e.old} fehlt in combat.${rig}.glb`);
    // Contacts lie inside the game's hit window, so a later swap needs no time stretch.
    const move = WINDOWS[e.id];
    if (move) for (const c of list(e.markers.contact)) {
      const hit = MOVES[move].hits![0];
      assert.ok(c.ms >= hit.from && c.ms <= hit.to, `${e.id}: Kontakt ${c.ms} ms außerhalb ${hit.from}–${hit.to} ms (${move})`);
    }
  }
  for (const s of SEQUENCES) {
    for (const id of s.steps) assert.ok(entry(id)?.chain, `${s.id}: ${id} ohne Kettenpunkt`);
    for (const id of [...s.reactions, ...(s.after ?? []), ...[s.idle, s.between].filter((x): x is string => Boolean(x))]) assert.ok(ids.includes(id) || support.includes(id), `${s.id}: ${id}`);
  }

  // Every figure with a combat pack gets the stage-2 pack of the same skeleton.
  const files = new Set((Object.keys(RIGGED_SPECS) as FigureId[]).map(id => pilotFile(id, 2)!));
  assert.deepEqual([...files].sort(), ["lab/combat-pilot2.kit.glb", "lab/combat-pilot2.max.glb"]);
  assert.equal(pilotFile("rig_max", 2), combatFile("rig_max")!.replace("combat.", "lab/combat-pilot2."));

  for (const rig of [
    { file: "lab/combat-pilot2.kit.glb", models: ["anims.glb"], bodies: ["body_m.glb", "body_f.glb"], bones: { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis" } },
    { file: "lab/combat-pilot2.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb"], bodies: ["max_hornhelm.glb"], bones: { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips" } }
  ]) {
    const pack = await loadPack(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [...ids, ...support]);
    const path: string[] = [];
    for (let node = pack.scene.getObjectByName(rig.bones.hips); node && node !== pack.scene; node = node.parent ?? undefined) path.unshift(node.name);
    assert.deepEqual(path, rig.bones.hips === "Hips" ? ["max_hornhelm", "Node-1", "Max_Rig", "Root", "Hips"] : ["", "root", "pelvis"]);
    const scene = (await load(rig.models[0])).scene, models = await Promise.all(rig.models.map(async f => (await names(f)).nodes));
    for (const clip of pack.animations) {
      const e = ENTRIES.find(x => x.id === clip.name);
      assert.ok(clip.validate() && (!e || Math.abs(clip.duration - e.ms / 1000) <= FRAME / 2 + .001), `${rig.file} / ${clip.name}: Dauer`);
      const tracks = new Set<string>();
      for (const track of clip.tracks) {
        const bone = track.name.split(".")[0];
        assert.ok(!tracks.has(track.name), `${clip.name} / ${track.name} doppelt`);
        models.forEach((n, i) => assert.ok(n.has(bone), `${rig.models[i]} / ${clip.name} / ${track.name}`));
        assert.ok(track.values.every(Number.isFinite), `${clip.name} / ${track.name}`);
        tracks.add(track.name);
      }
    }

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
    type Pose = ReturnType<typeof pose>;
    const gap = (a: Pose, b: Pose) => Math.max(...(Object.keys(a) as (keyof Pose)[]).map(k => a[k].distanceTo(b[k])));
    const refs: Record<string, Pose> = { GUARD: pose("fightIdle", 0), SHIELD: pose("blockHigh", 0), AIR: pose("jumpStart", pack.animations.find(c => c.name === "jumpStart")!.duration) };
    const height = refs.GUARD.head.y;

    // Transition poses: every clip boundary in a shared pose meets the other clips' boundaries in it
    // (the first one met defines the new poses), loops close, and the super punch passes the charge pose.
    for (const e of ENTRIES) for (const [name, t] of [[e.start, 0], ...(e.loop ? [] : [[e.end, e.ms / 1000]])] as [string, number][]) {
      if (name === "Schrittstellung") continue;
      const p = pose(e.id, t);
      refs[name] ??= p;
      assert.ok(gap(p, refs[name]) < .01 * height, `${rig.file} / ${e.id}: ${t ? "Ende" : "Start"} ${name} ${(gap(p, refs[name]) / height).toFixed(3)}`);
    }
    for (const e of ENTRIES.filter(x => x.loop)) assert.ok(gap(pose(e.id, e.ms / 1000 - 1e-4), pose(e.id, 0)) < .01 * height, `${rig.file} / ${e.id}: Schleife`);
    // The lead arm trails the body by a frame (lag), the chain's crossfade covers the rest.
    const coil = gap(pose("superPunch", entry("superPunch").chain!.in.ms / 1000), refs.CHARGE) / height;
    assert.ok(coil < .02, `${rig.file}: Superschlag über die Ladepose (${coil.toFixed(3)})`);

    // Contact marker at the end of the acceleration: the limb is (nearly) fully extended.
    for (const e of ENTRIES) {
      const strike = STRIKES[e.id];
      assert.equal(Boolean(strike), Boolean(e.limb), `${e.id}: Schlagglied`);
      if (!strike) continue;
      const limb = JOINT[e.limb!];
      const along = (p: Pose) => strike.axis === "z" ? p[limb].z - p.hips.z : strike.axis === "y" ? p[limb].y - p.hips.y : p.hips.y - p[limb].y;
      const reach = (t: number) => along(pose(e.id, t));
      const frames = Math.round(e.ms / 1000 / FRAME), contact = Math.round(first(e, "contact") / FRAME);
      // The first frame within a centimetre of the largest extension: a held fist is not still driving.
      const reaches = Array.from({ length: frames + 1 }, (_, f) => reach(f * FRAME)), most = Math.max(...reaches);
      const bestFrame = reaches.findIndex(r => r >= most - .01 * height / 1.6);
      const rest = along(refs[e.start]), full = most - rest, atContact = reaches[contact] - rest;
      if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, { contact, bestFrame, share: +(atContact / full).toFixed(2), extension: +(full / height).toFixed(2) });
      assert.ok(bestFrame >= contact && bestFrame <= contact + 2 && atContact >= (strike.share ?? .95) * full, `${rig.file} / ${e.id}: Kontakt Bild ${contact}, größte Streckung Bild ${bestFrame}`);
      assert.ok(full > strike.min * height, `${rig.file} / ${e.id}: Streckung ${(full / height).toFixed(2)}`);
    }

    // Silhouettes: high above the shoulder, low below the knee, ducking clears the head, lying is flat.
    const at = (id: string, kind: string) => pose(id, first(entry(id), kind));
    const sil = {
      kickHigh: at("kickHigh", "contact").leadFoot.y / height, kickLow: at("kickLow", "contact").rearFoot.y / height,
      duck: (refs.GUARD.head.y - refs.DUCK.head.y) / height, down: refs.DOWN.head.y / height,
      blockLow: (refs.GUARD.lead.y - refs.SHIELD_LOW.lead.y) / height, broken: at("shieldBreak", "peak").lead.distanceTo(at("shieldBreak", "peak").rear) / height,
      cheer: (Math.max(refs.VICTORY.lead.y, refs.VICTORY.rear.y) - refs.VICTORY.head.y) / height,
      slam: (at("airSlam", "contact").hips.y - at("airSlam", "contact").rear.y) / height, rocket: (at("rocket", "contact").rear.y - at("rocket", "contact").head.y) / height
    };
    if (process.env.PILOT_DEBUG) console.log(rig.file, JSON.stringify(Object.fromEntries(Object.entries(sil).map(([k, v]) => [k, +v.toFixed(2)]))));
    assert.ok(sil.kickHigh > .75, `${rig.file}: Hoher Tritt über Schulterhöhe (${sil.kickHigh.toFixed(2)})`);
    assert.ok(sil.kickLow < .3, `${rig.file}: Tiefer Tritt unter Kniehöhe (${sil.kickLow.toFixed(2)})`);
    assert.ok(sil.duck > .18, `${rig.file}: Ducken senkt den Kopf (${sil.duck.toFixed(2)})`);
    assert.ok(sil.down < .2, `${rig.file}: Am Boden liegt flach (${sil.down.toFixed(2)})`);
    assert.ok(sil.blockLow > .15, `${rig.file}: Tiefe Deckung senkt die Führhand (${sil.blockLow.toFixed(2)})`);
    assert.ok(sil.broken > .6, `${rig.file}: Blockbruch reißt die Deckung weit auf (${sil.broken.toFixed(2)})`);
    assert.ok(sil.cheer > .1, `${rig.file}: Siegerpose mit erhobener Faust (${sil.cheer.toFixed(2)})`);
    assert.ok(sil.slam > .06, `${rig.file}: Luftschlag nach unten (${sil.slam.toFixed(2)})`);
    assert.ok(sil.rocket > .05, `${rig.file}: Rakete mit der Faust voran (${sil.rocket.toFixed(2)})`);
    mixer.stopAllAction();

    for (const file of rig.bodies) {
      const body = await figure(file);
      body.play(pack.animations.find(c => c.name === "fightIdle")!, 0);
      const floor = lowest(body.root);
      let points = bodyPoints(body.root);
      const model = limbModel(body.root, FIGURE_HEIGHT, points)!;
      for (const clip of pack.animations) {
        const e = ENTRIES.find(x => x.id === clip.name), grounded = e && !AIRBORNE.has(e.start) ? 0 : e?.id === "stompLand" ? first(e, "contact") : Infinity;
        for (let f = 0; f <= Math.round(clip.duration / FRAME); f++) {
          body.play(clip, f * FRAME);
          points = bodyPoints(body.root, points);
          // No limb sinks into another limb or the head of its own body.
          for (const limb of LIMBS) for (const [region, share] of Object.entries(selfContact(model, limb, points))) {
            if (region === "torso" || (limb.startsWith("arm") && region.startsWith("leg"))) continue;
            assert.ok(share <= SELF_LIMIT, `${file} / ${clip.name} Bild ${f}: ${limb} in ${region} (${Math.round(share * 100)} %)`);
          }
          // On the ground no part of the body sinks below the floor, lying and rolling included.
          if (f * FRAME >= grounded) {
            let y = Infinity;
            for (let i = 0; i < points.count; i++) y = Math.min(y, points.pos[i * 3 + 1]);
            assert.ok(y > floor - FLOOR, `${file} / ${clip.name} Bild ${f}: ${((floor - y) * 100).toFixed(1)} cm im Boden`);
          }
        }
      }
    }

    // Sequences against a kit target, spaced like the preview: every hit lands, nothing sinks into the body.
    const attacker = await figure(rig.bodies[0]), target = await figure("body_m.glb"), reactions = (await loadPack("lab/combat-pilot2.kit.glb")).animations;
    target.root.rotation.y = Math.PI;
    for (const s of SEQUENCES) {
      const plan = comboSequence(s, entry, pack.animations, reactions, .3);
      assert.ok(plan.reactions && plan.hits && plan.hits.length === s.steps.filter(id => entry(id).markers.contact).length, `${s.id}: Treffer`);
      // The target's clips follow the plan: idle, reactions at the contacts, its after clips at the end.
      const clips = plan.reactions!.map(r => r.clip.name);
      assert.equal(clips[0], s.idle ?? "fightIdle");
      for (const id of [...s.reactions, ...(s.after ?? [])]) assert.ok(clips.includes(id), `${s.id}: ${id} fehlt`);
      if (s.after) assert.equal(clips.at(-1), s.after.at(-1));
      const steps = bakeSequence("folge", plan.steps, plan.length, 30), hit = bakeSequence("ziel", plan.reactions!, plan.length, 30);
      const poseAt = (t: number) => { attacker.play(steps, t); target.play(hit, t); };
      const spacing = comboSpacing(plan.hits!, poseAt, attacker.root, target.root, FIGURE_HEIGHT)!;
      assert.ok(spacing, `${rig.file} / ${s.id}: Abstand`);
      const gapAt = (t: number) => spacing.target(t) - spacing.attacker(t);
      poseAt(0);
      const model = limbModel(attacker.root, FIGURE_HEIGHT)!;
      let points = bodyPoints(target.root), deepest = 0;
      for (let f = 0; f <= Math.round(plan.length / FRAME); f++) {
        poseAt(f * FRAME);
        points = bodyPoints(target.root, points);
        for (const limb of LIMBS) {
          const depth = penetration(capsules(model, limb), points, { regions: ["head", "torso"], dz: gapAt(f * FRAME) }).depth;
          deepest = Math.max(deepest, depth);
          assert.ok(depth <= COMBO_DEPTH, `${rig.file} / ${s.id} Bild ${f}: ${limb} ${(depth * 100).toFixed(1)} cm im Ziel`);
        }
      }
      plan.hits!.forEach((h, i) => {
        poseAt(h.t);
        points = bodyPoints(target.root, points);
        const depth = penetration(capsules(model, h.limb), points, { dz: gapAt(h.t) }).depth;
        assert.ok(depth > COMBO_REACH, `${rig.file} / ${s.id}: Treffer ${i + 1} erreicht das Ziel nicht`);
      });
      // Only a recovered target (`between`) steps back in; otherwise it never comes forward.
      for (let i = 1; i < spacing.hits.length; i++) if (plan.hits![i - 1].ready === undefined) assert.ok(spacing.hits[i].target >= spacing.hits[i - 1].target, `${s.id}: Ziel tritt vor`);
      assert.equal(plan.hits!.some(h => h.ready !== undefined), Boolean(s.between), `${s.id}: Erholung`);
      assert.ok(spacing.advance <= COMBO_STEP_IN, `${rig.file} / ${s.id}: Angreifer rückt ${(spacing.advance * 100).toFixed(1)} cm nach`);
      if (process.env.PILOT_DEBUG) console.log(rig.file, s.id, JSON.stringify(spacing.hits.map(h => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, +v.toFixed(3)])))), `tiefste ${(deepest * 100).toFixed(1)} cm`);
    }
  }
  console.log(`Kampf-Pilot Stufe 2: ${ENTRIES.length} Clips und ${SEQUENCES.length} Folgen je Skelett, Bindungen, Übergangsposen, Trefferfenster, Boden, Silhouetten und Körperdurchdringung geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot2();

/**
 * Kampfanimationen-Pilot, Stufe 3 (public/models/lab/combat-pilot3.*.glb, src/figures/combatPilot3.json):
 * the moves the games still borrow a clip for. Catalogue, bindings on every rig, transition poses,
 * contacts inside the hit windows of both games, strike extension, the planted foot of the moves
 * with a step sliding at the game's root speed, silhouettes, floor and body contact, and the test
 * sequence against a reacting target.
 * Run alone with `npx tsx scripts/combat-pilot3-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import catalog from "../src/figures/combatPilot3.json";
import stage1 from "../src/figures/combatPilot.json";
import { MOVES as SSK } from "../shared/matches/schulterkampf";
import { GK, MOVES as KOMBAT } from "../shared/matches/goldenKombat";
import { combatFile } from "../src/three/animationStyles";
import { LIMBS, bodyPoints, capsules, comboSpacing, limbModel, penetration, selfContact, type Limb } from "../src/three/bodyContact";
import { bakeSequence, comboSequence, pilotFile, type ComboSpec } from "../src/three/combatPilot";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; loop: boolean; start: string; end: string; old: string | null; category: string; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark }; limb?: Limb }
const ENTRIES = catalog.clips as unknown as Entry[], SEQUENCES = catalog.combos as unknown as (ComboSpec & { id: string })[];
const FRAME = 1 / catalog.fps;
const list = (m: Mark | Mark[]) => Array.isArray(m) ? m : [m];
const first = (e: Entry, kind: string) => list(e.markers[kind])[0].ms / 1000;
const entry = (id: string) => ENTRIES.find(e => e.id === id)!;
/** Sequence steps: stage-3 clips, then the stage-1 clips the games follow up with (as in the preview). */
const step = (id: string) => entry(id) ?? (stage1.clips as unknown as Entry[]).find(e => e.id === id)!;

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
const AIRBORNE = new Set(["AIR", "TUMBLE"]);
/** The hit window each clip's contact must lie in (both rule modules read only). */
const WINDOWS: Record<string, { from: number; to: number; move: string }> = {
  jabRun: { ...SSK.jabRun.hits![0], move: "Schulterkampf jabRun" }, airUp: { ...SSK.airUp.hits![0], move: "Schulterkampf airUp" },
  hammerFist: { ...KOMBAT.gFS.hits![0], move: "Golden Kombat gFS" }, sweep: { ...KOMBAT.gDT.hits![0], move: "Golden Kombat gDT" },
  // The rules grab at throwAt; the hands close at most two frames before it.
  throwOver: { from: GK.throwAt - 70, to: GK.throwAt, move: "Golden Kombat gThrow" }, throwPush: { from: GK.throwAt - 70, to: GK.throwAt, move: "Golden Kombat sThrow" }
};
/** The game move each clip replaces: its duration stays within two frames. */
const DURATIONS: Record<string, number> = { jabRun: SSK.jabRun.ms, airUp: SSK.airUp.ms, hammerFist: KOMBAT.gFS.ms, sweep: KOMBAT.gDT.ms, throwOver: KOMBAT.gThrow.ms, throwPush: KOMBAT.sThrow.ms };
/**
 * Strikes: the axis the striking limb drives along and its minimum travel over the start pose in head
 * heights. The running jab reaches further than the stage-1 jab (.15); the overhead comes down over
 * the top and ends shorter than a straight punch (superPunch .3).
 */
const STRIKES: Record<string, { axis: "z" | "y"; min: number }> = {
  jabRun: { axis: "z", min: .2 }, airUp: { axis: "y", min: .3 }, hammerFist: { axis: "z", min: .25 }, sweep: { axis: "z", min: .35 }
};
const JOINT: Record<Limb, "lead" | "rear" | "leadFoot" | "rearFoot"> = { armL: "lead", armR: "rear", legL: "leadFoot", legR: "rearFoot" };
/**
 * Moves with a step: the game moves the root at `speed` (m/s on a 1.7 m figure) until `until` (ms).
 * From `footDown` on the planted foot slides back at that speed in the clip, so it stands in the game.
 */
const STEPS: Record<string, { foot: "leadFoot"; speed: number; until: number }> = {
  jabRun: { foot: "leadFoot", speed: SSK.jabRun.step!.vx, until: SSK.jabRun.step!.to },
  hammerFist: { foot: "leadFoot", speed: KOMBAT.gFS.step![2], until: KOMBAT.gFS.step![1] }
};
const GAME_HEIGHT = 1.7;
/** Limbs may touch other limbs and the head but not sink in (share of their thickness), as in stage 1 and 2. */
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

export async function checkCombatPilot3() {
  const ids = ENTRIES.map(e => e.id), support = catalog.support;
  assert.deepEqual(ids, ["jabRun", "airUp", "hammerFist", "sweep", "throwOver", "throwPush", "thrown"]);
  const old = { kit: await names("combat.kit.glb"), max: await names("combat.max.glb") };
  for (const e of ENTRIES) {
    assert.ok(catalog.categories.includes(e.category), e.id);
    // New ids only: the existing packs keep their clips, the games swap them in after the approval.
    for (const n of Object.values(old)) assert.ok(!n.animations.has(e.id), `${e.id}: Kennung schon vergeben`);
    for (const m of Object.values(e.markers).flatMap(list)) {
      assert.ok(m.ms >= 0 && m.ms <= e.ms + 1, `${e.id}: Marke außerhalb`);
      assert.ok(Math.abs(m.phase - m.ms / e.ms) < .002, `${e.id}: Phase`);
    }
    assert.ok(e.chain && e.chain.in.ms <= e.chain.out.ms && e.chain.out.ms <= e.ms, `${e.id}: Kette`);
    if (e.markers.follow) assert.ok(first(e, "contact") < first(e, "follow") && first(e, "follow") <= first(e, "recovery"), `${e.id}: Reihenfolge`);
    if (e.markers.anticipation) assert.ok(first(e, "anticipation") < first(e, "contact"), `${e.id}: Ausholen vor Kontakt`);
    if (e.old) for (const [rig, n] of Object.entries(old)) assert.ok(n.animations.has(e.old), `${e.id}: bisheriger Clip ${e.old} fehlt in combat.${rig}.glb`);
    const window = WINDOWS[e.id];
    if (window) for (const c of list(e.markers.contact)) assert.ok(c.ms >= window.from && c.ms <= window.to, `${e.id}: Kontakt ${c.ms} ms außerhalb ${window.from}–${window.to} ms (${window.move})`);
    if (DURATIONS[e.id]) assert.ok(Math.abs(e.ms - DURATIONS[e.id]) <= 2 * FRAME * 1000, `${e.id}: Dauer ${e.ms} ms, Zug ${DURATIONS[e.id]} ms`);
  }
  for (const s of SEQUENCES) {
    for (const id of s.steps) assert.ok(step(id)?.chain && (entry(id) || support.includes(id)), `${s.id}: ${id} ohne Kettenpunkt`);
    for (const id of s.reactions) assert.ok(support.includes(id), `${s.id}: ${id}`);
  }

  // Every figure with a combat pack gets the stage-3 pack of the same skeleton.
  const files = new Set((Object.keys(RIGGED_SPECS) as FigureId[]).map(id => pilotFile(id, 3)!));
  assert.deepEqual([...files].sort(), ["lab/combat-pilot3.kit.glb", "lab/combat-pilot3.max.glb"]);
  assert.equal(pilotFile("rig_max", 3), combatFile("rig_max")!.replace("combat.", "lab/combat-pilot3."));

  for (const rig of [
    { file: "lab/combat-pilot3.kit.glb", stage2: "lab/combat-pilot2.kit.glb", models: ["anims.glb"], bodies: ["body_m.glb", "body_f.glb"], bones: { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis" } },
    { file: "lab/combat-pilot3.max.glb", stage2: "lab/combat-pilot2.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb"], bodies: ["max_hornhelm.glb"], bones: { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips" } }
  ]) {
    const pack = await load(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [...ids, ...support]);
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
    const pose = (clip: T.AnimationClip, time: number) => {
      mixer.stopAllAction();
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play(); mixer.setTime(Math.min(time, clip.duration));
      scene.updateMatrixWorld(true);
      return Object.fromEntries(Object.entries(rig.bones).map(([k, n]) => [k, scene.getObjectByName(n)!.getWorldPosition(new T.Vector3())])) as Record<keyof typeof rig.bones, T.Vector3>;
    };
    const clipOf = (name: string) => pack.animations.find(c => c.name === name)!;
    const at = (name: string, time: number) => pose(clipOf(name), time);
    type Pose = ReturnType<typeof pose>;
    const gap = (a: Pose, b: Pose) => Math.max(...(Object.keys(a) as (keyof Pose)[]).map(k => a[k].distanceTo(b[k])));
    const airHit = (await load(rig.stage2)).animations.find(c => c.name === "airHit")!;
    const refs: Record<string, Pose> = { GUARD: at("fightIdle", 0), AIR: at("jumpStart", clipOf("jumpStart").duration), TUMBLE: pose(airHit, airHit.duration) };
    const height = refs.GUARD.head.y;

    // Transition poses: every clip starts and ends exactly in the shared poses of stage 1 and 2.
    for (const e of ENTRIES) for (const [name, t] of [[e.start, 0], [e.end, e.ms / 1000]] as [string, number][]) {
      const p = at(e.id, t);
      assert.ok(gap(p, refs[name]) < .01 * height, `${rig.file} / ${e.id}: ${t ? "Ende" : "Start"} ${name} ${(gap(p, refs[name]) / height).toFixed(3)}`);
    }

    // Contact marker at the end of the acceleration: the limb is (nearly) fully extended.
    for (const e of ENTRIES) {
      const strike = STRIKES[e.id];
      assert.equal(Boolean(strike), Boolean(e.limb), `${e.id}: Schlagglied`);
      if (!strike) continue;
      const limb = JOINT[e.limb!];
      const along = (p: Pose) => strike.axis === "z" ? p[limb].z - p.hips.z : p[limb].y - p.hips.y;
      const frames = Math.round(e.ms / 1000 / FRAME), contact = Math.round(first(e, "contact") / FRAME);
      const reaches = Array.from({ length: frames + 1 }, (_, f) => along(at(e.id, f * FRAME))), most = Math.max(...reaches);
      const bestFrame = reaches.findIndex(r => r >= most - .01 * height / 1.6);
      const rest = along(refs[e.start]), full = most - rest, atContact = reaches[contact] - rest;
      if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, { contact, bestFrame, share: +(atContact / full).toFixed(2), extension: +(full / height).toFixed(2) });
      assert.ok(bestFrame >= contact && bestFrame <= contact + 2 && atContact >= .95 * full, `${rig.file} / ${e.id}: Kontakt Bild ${contact}, größte Streckung Bild ${bestFrame}`);
      assert.ok(full > strike.min * height, `${rig.file} / ${e.id}: Streckung ${(full / height).toFixed(2)}`);
    }

    // Silhouettes: the sweep stays low, the air uppercut ends above the head, the hammer fist comes
    // from above the head, the over-the-shoulder throw lifts both hands over the head, the push
    // throw reaches out with both hands, the thrown figure turns over.
    const mark = (id: string, kind: string) => at(id, first(entry(id), kind));
    const frames = (id: string) => Array.from({ length: Math.round(entry(id).ms / 1000 / FRAME) + 1 }, (_, f) => at(id, f * FRAME));
    const sil = {
      sweep: mark("sweep", "contact").rearFoot.y / height, sweepHips: (refs.GUARD.hips.y - mark("sweep", "contact").hips.y) / height,
      airUp: (mark("airUp", "contact").rear.y - mark("airUp", "contact").head.y) / height,
      hammer: Math.max(...frames("hammerFist").slice(0, Math.round(first(entry("hammerFist"), "contact") / FRAME)).map(p => p.rear.y - p.head.y)) / height,
      over: (Math.min(mark("throwOver", "peak").lead.y, mark("throwOver", "peak").rear.y) - mark("throwOver", "peak").head.y) / height,
      push: (Math.min(mark("throwPush", "peak").lead.z, mark("throwPush", "peak").rear.z) - mark("throwPush", "peak").hips.z) / height,
      thrown: (mark("thrown", "peak").hips.y - mark("thrown", "peak").head.y) / height
    };
    if (process.env.PILOT_DEBUG) console.log(rig.file, JSON.stringify(Object.fromEntries(Object.entries(sil).map(([k, v]) => [k, +v.toFixed(2)]))));
    assert.ok(sil.sweep < .15, `${rig.file}: Fußfeger auf Knöchelhöhe (${sil.sweep.toFixed(2)})`);
    assert.ok(sil.sweepHips > .2, `${rig.file}: Fußfeger aus der Hocke (${sil.sweepHips.toFixed(2)})`);
    assert.ok(sil.airUp > .2, `${rig.file}: Luft-Kinnhaken über den Kopf (${sil.airUp.toFixed(2)})`);
    assert.ok(sil.hammer > .05, `${rig.file}: Hammerfaust von über dem Kopf (${sil.hammer.toFixed(2)})`);
    assert.ok(sil.over > .05, `${rig.file}: Schulterwurf hebt beide Hände über den Kopf (${sil.over.toFixed(2)})`);
    assert.ok(sil.push > .25, `${rig.file}: Stoßwurf mit beiden Händen voran (${sil.push.toFixed(2)})`);
    assert.ok(sil.thrown > 0, `${rig.file}: Geworfener kopfüber (${sil.thrown.toFixed(2)})`);
    mixer.stopAllAction();

    for (const file of rig.bodies) {
      const body = await figure(file);
      body.play(clipOf("fightIdle"), 0);
      const floorAt = () => { const p = bodyPoints(body.root); let y = Infinity; for (let i = 0; i < p.count; i++) y = Math.min(y, p.pos[i * 3 + 1]); return y; };
      const floor = floorAt();
      let points = bodyPoints(body.root);
      const model = limbModel(body.root, FIGURE_HEIGHT, points)!;
      for (const clip of pack.animations) {
        const e = ENTRIES.find(x => x.id === clip.name);
        // Support clips are checked in stage 1. The thrown figure leaves the floor after the grab's
        // jerk (frame 3); the game lifts it from there.
        const grounded = !e || AIRBORNE.has(e.start) || e.end === "TUMBLE" ? Infinity : 0, airborneFrom = e?.end === "TUMBLE" ? 3 * FRAME : Infinity;
        for (let f = 0; f <= Math.round(clip.duration / FRAME); f++) {
          body.play(clip, f * FRAME);
          points = bodyPoints(body.root, points);
          for (const limb of LIMBS) for (const [region, share] of Object.entries(selfContact(model, limb, points))) {
            if (region === "torso" || (limb.startsWith("arm") && region.startsWith("leg"))) continue;
            assert.ok(share <= SELF_LIMIT, `${file} / ${clip.name} Bild ${f}: ${limb} in ${region} (${Math.round(share * 100)} %)`);
          }
          if (f * FRAME >= grounded || (e?.end === "TUMBLE" && f * FRAME < airborneFrom)) {
            let y = Infinity;
            for (let i = 0; i < points.count; i++) y = Math.min(y, points.pos[i * 3 + 1]);
            assert.ok(y > floor - FLOOR, `${file} / ${clip.name} Bild ${f}: ${((floor - y) * 100).toFixed(1)} cm im Boden`);
          }
        }
        // Moves with a step: the planted foot slides back at the game's root speed, so it stands.
        const slide = e && STEPS[e.id];
        if (slide) {
          const bone = rig.bones[slide.foot], foot = body.root.getObjectByName(bone)!, z = (t: number) => { body.play(clip, t); return foot.getWorldPosition(new T.Vector3()).z; };
          const expected = slide.speed * FIGURE_HEIGHT / GAME_HEIGHT;
          const from = first(e, "footDown"), to = Math.min(slide.until / 1000, first(e, "recovery"));
          const speed = (z(from) - z(to)) / (to - from);
          if (process.env.PILOT_DEBUG) console.log(file, e.id, { speed: +speed.toFixed(2), expected: +expected.toFixed(2) });
          assert.ok(Math.abs(speed - expected) < .15 * expected, `${file} / ${e.id}: Standfuß gleitet ${speed.toFixed(2)} m/s statt ${expected.toFixed(2)} m/s`);
        }
      }
    }

    // Sequences against a kit target, spaced like the preview: every hit lands, nothing sinks into the body.
    const attacker = await figure(rig.bodies[0]), target = await figure("body_m.glb"), reactions = (await load("lab/combat-pilot3.kit.glb")).animations;
    target.root.rotation.y = Math.PI;
    for (const s of SEQUENCES) {
      const plan = comboSequence(s, step, pack.animations, reactions, .3);
      assert.ok(plan.reactions && plan.hits && plan.hits.length === s.steps.length, `${s.id}: Treffer`);
      const steps = bakeSequence("folge", plan.steps, plan.length, 30), hit = bakeSequence("ziel", plan.reactions!, plan.length, 30);
      const poseAt = (t: number) => { attacker.play(steps, t); target.play(hit, t); };
      const spacing = comboSpacing(plan.hits!, poseAt, attacker.root, target.root, FIGURE_HEIGHT)!;
      assert.ok(spacing, `${rig.file} / ${s.id}: Abstand`);
      if (process.env.PILOT_DEBUG) console.log(rig.file, s.id, JSON.stringify(spacing.hits.map(h => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, +v.toFixed(3)])))), `vor ${(spacing.advance * 100).toFixed(1)} cm`);
      const gapAt = (t: number) => spacing.target(t) - spacing.attacker(t);
      poseAt(0);
      const model = limbModel(attacker.root, FIGURE_HEIGHT)!;
      let points = bodyPoints(target.root);
      for (let f = 0; f <= Math.round(plan.length / FRAME); f++) {
        poseAt(f * FRAME);
        points = bodyPoints(target.root, points);
        for (const limb of LIMBS) {
          const depth = penetration(capsules(model, limb), points, { regions: ["head", "torso"], dz: gapAt(f * FRAME) }).depth;
          assert.ok(depth <= COMBO_DEPTH, `${rig.file} / ${s.id} Bild ${f}: ${limb} ${(depth * 100).toFixed(1)} cm im Ziel`);
        }
      }
      plan.hits!.forEach((h, i) => {
        poseAt(h.t);
        points = bodyPoints(target.root, points);
        assert.ok(penetration(capsules(model, h.limb), points, { dz: gapAt(h.t) }).depth > COMBO_REACH, `${rig.file} / ${s.id}: Treffer ${i + 1} erreicht das Ziel nicht`);
      });
      // A move with a step still carries the figure forward after its contact; that much the attacker may close in.
      const carried = s.steps.slice(0, -1).reduce((sum, id) => {
        const slide = STEPS[id];
        return slide ? sum + slide.speed * Math.max(0, slide.until / 1000 - first(entry(id), "contact")) * FIGURE_HEIGHT / GAME_HEIGHT : sum;
      }, 0);
      assert.ok(spacing.advance <= COMBO_STEP_IN + carried, `${rig.file} / ${s.id}: Angreifer rückt ${(spacing.advance * 100).toFixed(1)} cm nach, erlaubt ${((COMBO_STEP_IN + carried) * 100).toFixed(1)} cm`);
    }
  }
  console.log(`Kampf-Pilot Stufe 3: ${ENTRIES.length} Clips und ${SEQUENCES.length} Folgen je Skelett, Bindungen, Übergangsposen, Trefferfenster beider Spiele, Standfuß, Boden, Silhouetten und Körperdurchdringung geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot3();

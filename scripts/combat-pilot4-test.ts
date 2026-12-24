/**
 * Kampfanimationen-Pilot, Stufe 4 (public/models/lab/combat-pilot4.*.glb, src/figures/combatPilot4.json):
 * second versions of three stage-1 clips, a special and a fatality for two figures. Catalogue, bindings
 * on every rig, transition poses, duration and chain points of stage 1 kept, silhouettes against stage 1,
 * root paths, floor and body contact, the pair's blows on the loser's head and the cut.
 * Run alone with `npx tsx scripts/combat-pilot4-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import catalog from "../src/figures/combatPilot4.json";
import stage1 from "../src/figures/combatPilot.json";
import { MOVES as SSK } from "../shared/matches/schulterkampf";
import { LIMBS, bodyPoints, capsules, limbModel, penetration, selfContact, type Limb } from "../src/three/bodyContact";
import { pilotFile } from "../src/three/combatPilot";
import type { PairSpec } from "../src/three/fatality";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";
import { severHead } from "../src/three/severedHead";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; start: string; end: string; old: string | null; oldStage?: number; category: string; limb?: Limb; path?: [number, number][]; ground?: boolean; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark } }
const ENTRIES = catalog.clips as unknown as Entry[], BEFORE = stage1.clips as unknown as Entry[], PAIRS = catalog.pairs as PairSpec[];
const FRAME = 1 / catalog.fps, FIGURE_HEIGHT = 1.65;
const list = (m: Mark | Mark[]) => Array.isArray(m) ? m : [m];
const first = (e: Entry, kind: string) => list(e.markers[kind])[0].ms / 1000;
const entry = (id: string) => ENTRIES.find(e => e.id === id)!;
const REWORKED = ["uppercut", "hook", "bodyCheck"];
/** As in stage 1 to 3: share of a limb's thickness that may sink into another limb; skin below the guard's floor (m). */
const SELF_LIMIT = .4, FLOOR = .015;
/** Clasped fists touch each other. */
const CLASPED = new Set(["meteorHammer", "nailStrike"]);

async function load(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, "");
}
async function names(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new Set((JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8")) as { nodes: { name?: string }[] }).nodes.map(n => n.name));
}
/** A model scaled to the preview's figure height; `play` poses it and moves the root along the clip's path. */
async function figure(file: string) {
  const { scene } = await load(file), box = new T.Box3().setFromObject(scene);
  scene.scale.setScalar(FIGURE_HEIGHT / (box.max.y - box.min.y));
  const root = new T.Group(); root.add(scene);
  const mixer = new T.AnimationMixer(scene);
  return {
    root, play(clip: T.AnimationClip, time: number, path?: [number, number][], from = 0, facing = 1) {
      mixer.stopAllAction();
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true; action.play(); mixer.setTime(Math.min(time, clip.duration - 1e-4));
      const [z, y] = path?.[Math.min(path.length - 1, Math.round(time / FRAME))] ?? [0, 0];
      root.position.set(0, y, from + z * facing); root.rotation.y = facing > 0 ? 0 : Math.PI; root.updateMatrixWorld(true);
    }
  };
}

export async function checkCombatPilot4() {
  const ids = ENTRIES.map(e => e.id), support = catalog.support;
  assert.deepEqual(ids, [...REWORKED, "meteorHammer", "nailStrike", "nailVictim"]);
  for (const e of ENTRIES) {
    assert.ok(catalog.categories.includes(e.category), e.id);
    for (const m of Object.values(e.markers).flatMap(list)) {
      assert.ok(m.ms >= 0 && m.ms <= e.ms + 1, `${e.id}: Marke außerhalb`);
      assert.ok(Math.abs(m.phase - m.ms / e.ms) < .002, `${e.id}: Phase`);
    }
    if (e.path) {
      assert.equal(e.path.length, Math.round(e.ms / 1000 / FRAME) + 1, `${e.id}: ein Wegpunkt je Bild`);
      assert.ok(e.path.flat().every(Number.isFinite), `${e.id}: Weg`);
    }
  }
  // The reworked clips drop in: same id, duration, chain points and transition poses as stage 1, and its contact
  // but for the uppercut, which lands a frame earlier, inside the hit window stage 1 missed.
  for (const id of REWORKED) {
    const now = entry(id), old = BEFORE.find(e => e.id === id)!;
    assert.equal(now.oldStage, 1); assert.equal(now.ms, old.ms, `${id}: Dauer`); assert.equal(now.start, old.start); assert.equal(now.end, old.end); assert.equal(now.limb, old.limb);
    if (id !== "uppercut") assert.deepEqual(list(now.markers.contact), list(old.markers.contact), `${id}: Kontakt wie Stufe 1`); assert.deepEqual(now.chain, old.chain, `${id}: Kettenpunkte wie Stufe 1`);
  }
  const up = SSK.up.hits![0], hit = first(entry("uppercut"), "contact") * 1000;
  assert.ok(hit >= up.from && hit <= up.to, `Aufwärtshaken: Kontakt ${hit} ms außerhalb ${up.from}–${up.to} ms`);
  const slam = entry("meteorHammer");
  assert.ok(slam.ground && slam.path!.at(-1)![1] === 0 && Math.max(...slam.path!.map(p => p[1])) > .5, "Meteorhammer: Sprung mit Landung am Boden");
  for (const p of PAIRS) {
    const winner = entry(p.attacker), loser = entry(p.victim);
    assert.equal(winner.ms, loser.ms, `${p.id}: gleiche Länge`);
    assert.ok(p.holes.every((ms, i) => ms > (p.holes[i - 1] ?? 0)) && p.holes.at(-1)! < p.headOff && p.headOff < p.headCaught && p.headCaught < winner.ms, `${p.id}: Reihenfolge`);
    // Every blow drives the loser deeper: the path drops right after it.
    for (const ms of p.holes) { const f = Math.round(ms / 1000 / FRAME); assert.ok(loser.path![f + 1][1] < loser.path![f - 1][1] - .2, `${p.id}: Schlag bei ${ms} ms versenkt`); }
  }

  // Every figure with a combat pack gets the stage-4 pack of the same skeleton, the forge figures included.
  const files = new Set((Object.keys(RIGGED_SPECS) as FigureId[]).map(id => pilotFile(id, 4)!));
  assert.deepEqual([...files].sort(), ["lab/combat-pilot4.kit.glb", "lab/combat-pilot4.max.glb"]);
  for (const id of ["lab_schmidt_forge", "lab_max_forge", "lab_lil_forge", "lab_kroesus", "lab_goldie_forge"] as FigureId[]) assert.equal(pilotFile(id, 4), "lab/combat-pilot4.max.glb");

  for (const rig of [
    { file: "lab/combat-pilot4.kit.glb", stage1: "lab/combat-pilot.kit.glb", model: "anims.glb", models: ["anims.glb"], bodies: ["body_m.glb", "body_f.glb"], bones: { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis", shoulderL: "upperarm_l", shoulderR: "upperarm_r" }, neck: "neck_01" },
    { file: "lab/combat-pilot4.max.glb", stage1: "lab/combat-pilot.max.glb", model: "max_hornhelm.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb", "lab/schmidt_forge.glb", "lab/wikinger_forge.glb", "lab/lil_forge.glb", "lab/kroesus.glb"], bodies: ["max_hornhelm.glb"], bones: { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips", shoulderL: "UpperArmL", shoulderR: "UpperArmR" }, neck: "Neck" }
  ]) {
    const pack = await load(rig.file), old = (await load(rig.stage1)).animations;
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [...ids, ...support]);
    const models = await Promise.all(rig.models.map(names));
    for (const clip of pack.animations) {
      const e = ENTRIES.find(x => x.id === clip.name), tracks = new Set<string>();
      assert.ok(clip.validate() && (!e || Math.abs(clip.duration - e.ms / 1000) <= FRAME / 2 + .001), `${rig.file} / ${clip.name}: Dauer`);
      for (const track of clip.tracks) {
        assert.ok(!tracks.has(track.name), `${clip.name} / ${track.name} doppelt`); tracks.add(track.name);
        models.forEach((n, i) => assert.ok(n.has(track.name.split(".")[0]), `${rig.models[i]} / ${clip.name} / ${track.name}`));
        assert.ok(track.values.every(Number.isFinite), `${clip.name} / ${track.name}`);
      }
    }

    const { scene } = await load(rig.model), mixer = new T.AnimationMixer(scene);
    const pose = (clip: T.AnimationClip, time: number) => {
      mixer.stopAllAction();
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true; action.play(); mixer.setTime(Math.min(time, clip.duration)); scene.updateMatrixWorld(true);
      return Object.fromEntries(Object.entries(rig.bones).map(([k, n]) => [k, scene.getObjectByName(n)!.getWorldPosition(new T.Vector3())])) as Record<keyof typeof rig.bones, T.Vector3>;
    };
    type Pose = ReturnType<typeof pose>;
    const clipOf = (name: string) => pack.animations.find(c => c.name === name)!, at = (id: string, t: number) => pose(clipOf(id), t);
    const gap = (a: Pose, b: Pose) => Math.max(...(Object.keys(a) as (keyof Pose)[]).map(k => a[k].distanceTo(b[k])));
    const guard = at("fightIdle", 0), height = guard.head.y;
    for (const e of ENTRIES) for (const [name, t] of [[e.start, 0], [e.end, e.ms / 1000]] as [string, number][]) {
      if (name !== "GUARD") continue;
      const off = gap(at(e.id, t), guard) / height;
      assert.ok(off < .01, `${rig.file} / ${e.id}: ${t ? "Ende" : "Start"} GUARD ${off.toFixed(3)}`);
    }

    // What stage 1 lacked, measured at the contact and in the follow-through: the uppercut ends above the head,
    // the hook comes from the turning trunk, the check leads with the shoulder.
    const frames = (clip: T.AnimationClip) => Array.from({ length: Math.round(clip.duration / FRAME) + 1 }, (_, f) => pose(clip, f * FRAME));
    const chest = (p: Pose) => Math.atan2(p.shoulderL.z - p.shoulderR.z, p.shoulderL.x - p.shoulderR.x) * 180 / Math.PI;
    const span = (v: number[]) => Math.max(...v) - Math.min(...v);
    const measure = (clips: T.AnimationClip[]) => {
      const [u, h, b] = REWORKED.map(id => frames(clips.find(c => c.name === id)!)), c = Math.round(first(entry("bodyCheck"), "contact") / FRAME);
      return { uppercut: Math.max(...u.map(p => p.rear.y - p.head.y)) / height, hook: span(h.map(chest)), side: Math.abs(chest(b[c])) };
    };
    const now = measure(pack.animations), before = measure(old);
    if (process.env.PILOT_DEBUG) console.log(rig.file, "neu", now, "Stufe 1", before);
    assert.ok(now.uppercut > .15 && now.uppercut > before.uppercut + .08, `${rig.file}: Aufwärtshaken endet über dem Kopf (${now.uppercut.toFixed(2)}, Stufe 1 ${before.uppercut.toFixed(2)})`);
    assert.ok(now.hook > 80 && now.hook > before.hook, `${rig.file}: Haken dreht den Rumpf (${now.hook.toFixed(0)}°, Stufe 1 ${before.hook.toFixed(0)}°)`);
    assert.ok(now.side > 55 && now.side > before.side, `${rig.file}: Körpercheck mit der Schulter voran (${now.side.toFixed(0)}°, Stufe 1 ${before.side.toFixed(0)}°)`);
    // The fist passes the chin at the contact and is up (95 % of its way) at most two frames later; there it hangs.
    const ups = frames(clipOf("uppercut")).map(p => p.rear.y - p.hips.y), low = ups[0], peak = ups.findIndex(y => y - low >= .95 * (Math.max(...ups) - low)), contact = Math.round(first(entry("uppercut"), "contact") / FRAME);
    assert.ok(peak >= contact && peak <= contact + 2, `${rig.file}: Aufwärtshaken, Kontakt Bild ${contact}, größte Streckung Bild ${peak}`);
    mixer.stopAllAction();

    for (const file of rig.bodies) {
      const body = await figure(file);
      const lowest = (points: ReturnType<typeof bodyPoints>) => { let y = Infinity; for (let i = 0; i < points.count; i++) y = Math.min(y, points.pos[i * 3 + 1]); return y; };
      body.play(clipOf("fightIdle"), 0);
      let points = bodyPoints(body.root);
      const floor = lowest(points), model = limbModel(body.root, FIGURE_HEIGHT, points)!, faults: string[] = [];
      for (const e of ENTRIES) {
        const clip = clipOf(e.id), sinks = PAIRS.find(p => p.victim === e.id)?.holes[0] ?? Infinity;
        for (let f = 0; f <= Math.round(clip.duration / FRAME); f++) {
          body.play(clip, f * FRAME, e.path);
          points = bodyPoints(body.root, points);
          if (f * FRAME * 1000 < sinks - 1 && lowest(points) <= floor - FLOOR) faults.push(`${file} / ${e.id} Bild ${f}: ${((floor - lowest(points)) * 100).toFixed(1)} cm im Boden`);
          for (const limb of LIMBS) for (const [region, share] of Object.entries(selfContact(model, limb, points))) {
            if (region === "torso" || (limb.startsWith("arm") && region.startsWith("leg")) || (CLASPED.has(e.id) && limb.startsWith("arm") && region.startsWith("arm"))) continue;
            if (share > SELF_LIMIT) faults.push(`${file} / ${e.id} Bild ${f}: ${limb} in ${region} (${Math.round(share * 100)} %)`);
          }
        }
      }
      assert.equal(faults.length, 0, `Durchdringung:\n${faults.join("\n")}`);
    }

    // The pair on this skeleton: both fists above the loser's head at the hammer blows, the head within the swing, its catch overhead.
    for (const p of PAIRS) {
      const a = await figure(rig.bodies[0]), b = await figure(rig.bodies[0]), winner = entry(p.attacker), loser = entry(p.victim);
      const both = (ms: number) => { a.play(clipOf(p.attacker), ms / 1000, winner.path); b.play(clipOf(p.victim), ms / 1000, loser.path, p.distance, -1); };
      const of = (root: T.Object3D, name: string) => root.getObjectByName(name)!.getWorldPosition(new T.Vector3());
      const fists = () => of(a.root, rig.bones.lead).add(of(a.root, rig.bones.rear)).multiplyScalar(.5);
      for (const ms of p.holes) {
        both(ms);
        const f = fists(), h = of(b.root, rig.bones.head);
        if (process.env.PILOT_DEBUG) console.log(rig.file, p.id, ms, "Fäuste − Kopf", f.sub(h).toArray().map(v => +v.toFixed(2)));
        else f.sub(h);
        assert.ok(f.y > 0 && f.y < .45 && Math.hypot(f.x, f.z) < .3, `${rig.file} / ${p.id}: Hammerschlag bei ${ms} ms auf den Kopf (${f.toArray().map(v => v.toFixed(2))})`);
      }
      // The swing goes through the head: a fist or forearm inside it on the way to the frame it comes off.
      a.play(clipOf("fightIdle"), 0); const arms = limbModel(a.root, FIGURE_HEIGHT)!;
      const through = [1.5, 1, .5, 0].map(back => { both(p.headOff - back * FRAME * 1000); const skin = bodyPoints(b.root); return Math.max(...(["armL", "armR"] as Limb[]).map(limb => penetration(capsules(arms, limb), skin, { regions: ["head"] }).depth)); });
      if (process.env.PILOT_DEBUG) console.log(rig.file, p.id, "Schwung im Kopf", through.map(v => +v.toFixed(3)));
      assert.ok(Math.max(...through) > .02, `${rig.file} / ${p.id}: Schwung trifft den Kopf (${through.map(v => v.toFixed(3))})`);
      const hand = p.hand === "R" ? rig.bones.rear : rig.bones.lead;
      both(p.headCaught); assert.ok(of(a.root, hand).y > of(a.root, rig.bones.head).y, `${rig.file} / ${p.id}: Fang über Kopfhöhe`);

      // The cut takes nothing away: head and body together keep all triangles, and joining again restores the figure.
      const count = (root: T.Object3D) => { let n = 0; root.traverse(o => { const m = o as T.Mesh; if (m.isMesh && m.visible) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
      // The gold of the statue waits hidden on the same figure; it stays out of the head.
      const bare = severHead(b.root, "Head", rig.neck, 0xa30d14)!, headOnly = count(bare.group), gold: T.Mesh[] = []; bare.dispose();
      b.root.traverse(o => { const m = o as T.SkinnedMesh; if (m.isSkinnedMesh) { const skin = new T.SkinnedMesh(m.geometry); skin.bind(m.skeleton, m.bindMatrix); skin.userData.gilding = true; skin.visible = false; gold.push(skin); } });
      const under: T.Object3D[] = []; b.root.traverse(o => { if ((o as T.SkinnedMesh).isSkinnedMesh) under.push(o); }); under.forEach((o, i) => o.add(gold[i]));
      const whole = count(b.root), head = severHead(b.root, "Head", rig.neck, 0xa30d14)!;
      assert.ok(gold.length && count(head.group) === headOnly, `${rig.file}: Vergoldung bleibt am Körper`);
      assert.ok(head, `${rig.file}: Kopf trennbar`);
      head.set(true); const parted = count(b.root) + count(head.group);
      assert.ok(parted >= whole && count(head.group) > 100 && count(b.root) > 100, `${rig.file}: ${whole} Dreiecke vorher, ${parted} getrennt`);
      head.set(false); assert.equal(count(b.root), whole, `${rig.file}: wieder ganz`); head.dispose(); assert.equal(count(b.root), whole); gold.forEach(s => s.removeFromParent());
    }
  }
  console.log(`Kampf-Pilot Stufe 4: ${ENTRIES.length} Clips und ${PAIRS.length} Fatality je Skelett, Bindungen, Übergangsposen, Dauer und Kettenpunkte wie Stufe 1, Silhouetten gegen Stufe 1, Wege, Boden, Körperkontakt und Abtrennen geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot4();

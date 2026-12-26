/**
 * The Hot Mili's fight pack (public/models/lab/mili.fight.glb, src/figures/combatPilotMili.json): every
 * fight clip of the games on her own skeleton with the same lengths and marks, so her moves look different
 * and hit alike; her own stance, blows and specials; bindings, transition poses, floor, reach at the contact.
 * Then what only she has: fire for every clip, the opponents' pack (mili-foe.*.glb), the poison cloud and the fatality.
 * Run alone with `npx tsx scripts/mili-fight-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog from "../src/figures/combatPilotMili.json";
import { MILI_PACK, combatFile } from "../src/three/animationStyles";
import { burnScene, miliStage, pilotFile } from "../src/three/combatPilot";
import { MILI_EFFECTS } from "../src/three/miliEffects";
import { isFireClip } from "../src/three/miliFight";
import { miliScene, type BurnSpec } from "../src/three/miliScene";
import { FIGURE_SPECS, type FigureId } from "../src/three/riggedFigure";
import { skeletonBody } from "../src/three/skeletonBody";
import { items, moves } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";
import { clips as SHARED } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { checkBindings, checkMarks, glb, nodeNames } from "./combat-pilot5-test";
import { nodeClip, nodeFigure } from "./figure-kit";

interface Mark { ms: number; phase: number }
const ENTRIES = catalog.clips as unknown as { id: string; name: string; ms: number; loop: boolean; start: string; end: string; category: string; limb?: string; old: null; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark } }[];
const OWN = ["fightIdle", "charge", "cheer", "punch", "cross", "hook", "uppercut", "kickFront", "roundhouseKick", "shoulder", "superPunch", "sunPulse", "meteorHammer", "gasCloud", "gasThrow", "fireBall", "fireLeap", "throwPush", "fireHook", "fireStar"];
const FRAME = 1 / catalog.fps, FLOOR = .02;
const first = (m?: Mark | Mark[]) => Array.isArray(m) ? m[0] : m;

export async function checkMiliFight() {
  assert.equal(combatFile("lab_mili"), undefined); assert.equal(pilotFile("lab_mili", "mili"), MILI_PACK);
  // Her opponents have a pack of their own, on either shared skeleton.
  assert.equal(pilotFile("rig_malik", "mili"), "lab/mili-foe.kit.glb"); assert.equal(pilotFile("rig_sonnenschmied", "mili"), "lab/mili-foe.max.glb");
  await access(new URL("../scripts/assets/build-mili-fight.mjs", import.meta.url));
  assert.deepEqual(ENTRIES.map(e => e.id), OWN);
  checkMarks(ENTRIES as never, catalog.categories);
  assert.equal(new Set(ENTRIES.map(e => e.name)).size, ENTRIES.length);

  const pack = await glb(MILI_PACK), clips = new Map(pack.animations.map(c => [c.name, c]));
  pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
  assert.equal(clips.size, pack.animations.length);
  checkBindings(MILI_PACK, pack.animations, new Map([["lab/mili.glb", await nodeNames("lab/mili.glb")]]));
  // Whatever Super Schulterkampf asks for is there; running and hanging in the air come from her own file.
  const source = await readFile(new URL("../src/matches/games/fightMotion.ts", import.meta.url), "utf8") + await readFile(new URL("../src/matches/games/fightWorld.ts", import.meta.url), "utf8");
  const played = new Set([...moves, ...items].map(m => m.clip).concat(Array.from(source.matchAll(/clip: "(\w+)"/g), m => m[1]))), base = (await glb("lab/mili.glb")).animations.map(c => c.name);
  assert.ok(played.size > 40);
  for (const id of played) assert.ok(clips.has(id) || base.includes(id) || ["jog", "sprint"].includes(id), `Spielclip ${id}`);
  // Only the look differs: length, contact and chain points are those of the shared set.
  for (const s of SHARED as { id: string; ms: number; peak?: number; linkIn?: number; linkOut?: number }[]) {
    const clip = clips.get(s.id);
    assert.ok(clip && Math.abs(clip.duration * 1000 - s.ms) <= 1, `${s.id}: Dauer wie bei allen`);
    const own = ENTRIES.find(e => e.id === s.id);
    if (!own) continue;
    if (s.peak !== undefined) assert.ok(Math.abs(first(own.markers.contact)!.phase - s.peak) < .001, `${s.id}: Kontakt wie bei allen`);
    if (s.linkIn !== undefined) assert.ok(Math.abs(own.chain!.in.phase - s.linkIn) < .001 && Math.abs(own.chain!.out.phase - s.linkOut!) < .001, `${s.id}: Kettenpunkte wie bei allen`);
  }

  const fig = await nodeFigure("lab_mili"), at = (name: string) => fig.group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
  const JOINTS = ["HandL", "HandR", "FootL", "FootR", "Head", "Hips"];
  const play = async (id: string) => {
    const clip = await nodeClip(MILI_PACK, id, "lab_mili");
    fig.preview(clip);
    return Array.from({ length: Math.round(clip.duration / FRAME) + 1 }, (_, f) => {
      fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration); fig.group.updateMatrixWorld(true);
      return Object.fromEntries(JOINTS.map(j => [j, at(j)])) as Record<string, T.Vector3>;
    });
  };
  type Pose = Awaited<ReturnType<typeof play>>[number];
  const guard = (await play("fightIdle"))[0], height = guard.Head.y, poses: Record<string, Pose> = { GUARD: guard };
  const gap = (a: Pose, b: Pose) => Math.max(...JOINTS.map(j => a[j].distanceTo(b[j]))) / height;
  const strike: Record<string, string> = { armL: "HandL", armR: "HandR", legR: "FootR" };
  for (const e of ENTRIES) {
    const frames = await play(e.id);
    for (const [name, pose] of [[e.start, frames[0]], [e.end, frames.at(-1)!]] as const) assert.ok(gap(pose, poses[name] ??= pose) < .012, `${e.id}: ${name} ${gap(pose, poses[name]).toFixed(3)}`);
    for (const [f, p] of frames.entries()) assert.ok(Math.min(p.FootL.y, p.FootR.y) > Math.min(guard.FootL.y, guard.FootR.y) - FLOOR, `${e.id}: Bild ${f} unter dem Boden`);
    // Once it recovers she is the right way up and does not unwind the turn she made.
    const back = first(e.markers.recovery);
    if (back) for (const [f, p] of frames.entries()) if (f * FRAME * 1000 >= back.ms) assert.ok(p.Head.y - p.Hips.y > .2 * height, `${e.id}: Bild ${f} kopfüber`);
    const contact = first(e.markers.contact), limb = strike[e.limb ?? ""];
    if (!contact || !limb) continue;
    // The blow is out at the contact: forward for a thrust, up for the uppercut.
    const hit = Math.round(contact.ms / 1000 / FRAME), axis = e.id === "uppercut" ? "y" : "z", way = frames.map(p => p[limb][axis] - p.Hips[axis]), most = Math.max(...way);
    if (process.env.PILOT_DEBUG) console.log(e.id, limb, "Kontakt", hit, "weiteste", way.indexOf(most), (way[hit] / height).toFixed(2), (most / height).toFixed(2));
    assert.ok(way.indexOf(most) >= hit - 1 && way.indexOf(most) <= hit + 2 && way[hit] > .85 * most, `${e.id}: ausgestreckt beim Kontakt`);
  }
  // Her own set, not the shared one with another stance: every own clip is hers alone.
  const max = new Map((await glb("lab/combat-pilot5.max.glb")).animations.map(c => [c.name, c]));
  const turns = (clip: T.AnimationClip, bone: string) => { const t = clip.tracks.find(t => t.name === `${bone}.quaternion`)!, q = new T.Quaternion(); return Array.from(t.times, (_, i) => q.fromArray(t.values, i * 4).clone()); };
  const far = (a: T.Quaternion[], b: T.Quaternion[]) => Math.max(...a.map((q, i) => q.angleTo(b[Math.min(b.length - 1, Math.round(i / a.length * b.length))]))) * 180 / Math.PI;
  for (const e of ENTRIES) {
    const shared = max.get(e.id);
    if (shared) assert.ok(far(turns(clips.get(e.id)!, "Chest"), turns(shared, "Chest")) + far(turns(clips.get(e.id)!, "Hips"), turns(shared, "Hips")) > 15, `${e.id}: eigene Bewegung`);
  }
  // The wheel turns all the way round.
  const before = new T.Vector3(0, 0, 1), now = new T.Vector3(); let angle = 0;
  for (const [i, q] of turns(clips.get("roundhouseKick")!, "Hips").entries()) {
    now.set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    if (i) angle += Math.atan2(before.z * now.x - before.x * now.z, before.dot(now)) * 180 / Math.PI;
    before.copy(now);
  }
  assert.ok(Math.abs(angle) > 300, `Flammenrad: ganze Drehung (${angle.toFixed(0)}°)`);
  // The teleport: she is gone before the blow, and the throw is gripped, kneed and let go in this order.
  const leap = ENTRIES.find(e => e.id === "fireLeap")!, hurl = ENTRIES.find(e => e.id === "throwPush")!, scene = miliScene("fireLeap")!;
  assert.ok(scene.gone! > .15 && scene.gone! < first(leap.markers.contact)!.ms / 1000 - .1, "Glutsprung: erst weg, dann der Schlag");
  const grip = miliScene("throwPush")!.grip!; assert.ok(grip && miliScene("throwPush")!.hit > first(hurl.markers.contact)!.ms / 1000 && miliScene("throwPush")!.hit < hurl.ms / 1000, "Glutwurf: greifen, dann loslassen");
  await checkFire(clips); await checkSkeletons();
  console.log(`The Hot Mili: ${pack.animations.length} Kampfclips auf ihrem Skelett, ${ENTRIES.length} eigene; Dauer, Kontakt und Kettenpunkte wie bei allen, Bindungen, Übergangsposen, Boden und Streckung geprüft.`);
}

/** Her fire and her opponents: the preview's scenes hold what they promise, and the clips carry them. */
async function checkFire(her: Map<string, T.AnimationClip>) {
  const FOE_CLIPS = ["fightIdle", "hitLight", "hit", "knockdown", "getUp", "dizzy", "gassed", "kissVictim", "thrownPush"], pair = catalog.pairs[0] as unknown as BurnSpec, S = (ms: number) => ms / 1000;
  // The fire of the last two is staged with their attacks (specialEffects.ts, combat-pilot8-test.ts) and lives in miliFight.ts.
  assert.deepEqual([...MILI_EFFECTS, "fireHook", "fireStar"].sort(), ENTRIES.map(e => e.id).sort(), "Jeder eigene Clip hat sein Feuer"); for (const id of ["fireHook", "fireStar", "fireStar:land"]) assert.ok(isFireClip(id), id);
  // The fatality runs in order: cloud, kiss, blast, bones, heap.
  assert.equal(catalog.pairs.length, 1);
  const order = [...pair.puff, pair.kiss, pair.ignite, pair.bones, pair.collapse, her.get(pair.attacker)!.duration * 1000];
  assert.ok(order.every((t, i) => !i || t > order[i - 1]), `Fatality: ${order.join(" ")}`);
  for (const [id, models] of [["rig_malik", ["anims.glb"]], ["rig_sonnenschmied", ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb"]]] as const) {
    const file = pilotFile(id, "mili")!, pack = await glb(file), clips = pack.animations;
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(clips.map(c => c.name).sort(), [...FOE_CLIPS].sort());
    checkBindings(file, clips, new Map(await Promise.all(models.map(async m => [m, await nodeNames(m)] as const))));
    assert.ok(Math.abs(clips.find(c => c.name === pair.victim)!.duration - her.get(pair.attacker)!.duration) < .001, "Beide Hälften der Fatality sind gleich lang");
    const player = { id: "lab_mili" as const, color: 0, clips: [...her.values()] }, foe = { id, color: 0, clips };
    for (const e of ENTRIES) {
      const plan = miliScene(e.id)!, scene = miliStage(e.id, e.id, player, foe)!, contact = first(e.markers.contact);
      assert.ok(plan.length >= S(e.ms) - .001 && scene.length === plan.length && plan.to > plan.from, `${e.id}: Szene`);
      assert.equal(scene.figures.length, plan.foe ? 2 : 1); assert.equal(scene.loops, e.loop);
      if (contact) assert.ok(Math.abs(plan.cast - S(contact.ms)) < .001 && plan.hit >= plan.cast - .001, `${e.id}: Wirkung ab dem Kontakt`);
      // Nobody answers before the blow, and every answer comes from the pack.
      for (const c of plan.foe?.clips ?? []) assert.ok(FOE_CLIPS.includes(c.id) && (c.id === "fightIdle" || c.start >= plan.cast), `${e.id}: Antwort ${c.id}`);
    }
    // Poisoned: over backwards, a while on the ground, up again and dazed; the cloud needs time to get there.
    const gas = miliScene("gasCloud")!, answers = gas.foe!.clips.map(c => c.id);
    assert.deepEqual(answers, ["fightIdle", "gassed", "getUp", "dizzy", "fightIdle"]);
    assert.ok(gas.puff![0] < gas.puff![1] && gas.puff![1] < gas.cast && gas.hit - gas.cast > .25 && gas.dazed![1] - gas.dazed![0] > 3);
    assert.equal(burnScene(pair, player, foe).figures[1].z, pair.distance);
    const fig = await nodeFigure(id), feet = id === "rig_malik" ? ["foot_l", "foot_r", "Head", "pelvis"] : ["FootL", "FootR", "Head", "Hips"], rows: Record<string, T.Vector3[][]> = {};
    for (const name of ["fightIdle", "gassed", "getUp", pair.victim]) {
      const clip = await nodeClip(file, name, id); fig.preview(clip);
      rows[name] = Array.from({ length: Math.round(clip.duration / FRAME) + 1 }, (_, f) => { fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration); fig.group.updateMatrixWorld(true); return feet.map(j => fig.group.getObjectByName(j)!.getWorldPosition(new T.Vector3())); });
    }
    const stand = rows.fightIdle[0], tall = stand[2].y, low = Math.min(stand[0].y, stand[1].y);
    for (const name of ["gassed", pair.victim]) for (const [f, p] of rows[name].entries()) assert.ok(Math.min(...p.map(v => v.y)) > low - .05, `${id} ${name}: Bild ${f} unter dem Boden`);
    assert.ok(rows.gassed.at(-1)![2].y < .3 * tall, `${id}: Vergiftet am Boden`);
    assert.ok(Math.max(...rows.gassed.at(-1)!.map((v, i) => v.distanceTo(rows.getUp[0][i]))) / tall < .03, `${id}: Aufstehen aus dieser Lage`);
    assert.ok(rows[pair.victim][Math.round(S(pair.collapse) / FRAME)][2].y > .85 * tall, `${id}: Das Skelett steht, bevor es zusammenfällt`);
  }
}

/** Everybody burns down to bones that fit: figures with a skin, from solid parts, and models drawn lying down. */
async function checkSkeletons() {
  for (const id of Object.keys(FIGURE_SPECS) as FigureId[]) {
    if (id === "lab_mili") continue;
    const { group } = await nodeFigure(id), shapes: T.BufferGeometry[] = [], bones = skeletonBody(group, { keep: <X,>(x: X) => { if ((x as { isBufferGeometry?: boolean }).isBufferGeometry) shapes.push(x as never); return x; } } as never);
    assert.ok(bones, `${id}: Skelett`); bones.follow(); bones.group.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(bones.group), size = box.getSize(new T.Vector3()), skull = bones.skull(new T.Vector3()), head = group.getObjectByName("Head")!.getWorldPosition(new T.Vector3());
    assert.ok(shapes.length > 10 && Math.abs(box.min.y) < .08 && size.y > 1.2 && size.y < 1.75, `${id}: Skelett ${box.min.y.toFixed(2)} bis ${box.max.y.toFixed(2)} m`);
    assert.ok(skull.y - head.y > .05 && skull.distanceTo(head) < .2 && box.max.y - skull.y < .2, `${id}: Schädel am Kopf`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkMiliFight();

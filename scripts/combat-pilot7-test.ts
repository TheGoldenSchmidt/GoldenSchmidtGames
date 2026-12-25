/**
 * Kampfanimationen-Pilot, Stufe 7 (public/models/lab/combat-pilot7.*.glb, src/figures/combatPilot7.json): the Sichelmond
 * of the Schattenklan with a movement of its own. Catalogue, bindings on every rig, transition poses, both blows against
 * the rules (read only), the scene with its opponent, silhouettes, the planted front foot, floor and arms out of the trunk.
 * Run alone with `npx tsx scripts/combat-pilot7-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog4 from "../src/figures/combatPilot4.json";
import catalog from "../src/figures/combatPilot7.json";
import { MOVES } from "../shared/matches/goldenKombat";
import { pilotFile, type PilotTier } from "../src/three/combatPilot";
import type { FigureId } from "../src/three/riggedFigure";
import { SPECIAL_SCENES } from "../src/three/specialScene";
import { MeasuredBody, selfOverlap } from "./body-overlap";
import { checkBindings, checkMarks, glb, nodeNames } from "./combat-pilot5-test";
import { nodeClip, nodeFigure } from "./figure-kit";

const [moon] = catalog.clips, move = MOVES.sMond, { contact: [bite, tear], anticipation, recovery } = moon.markers;
const FRAME = 1 / catalog.fps, FRAME_MS = 1000 * FRAME;
/** As in stage 6: how deep (m) an arm may lie against the trunk, and the body in the floor. */
const TOUCH = .03, FLOOR = .015;

export async function checkCombatPilot7() {
  assert.deepEqual(catalog.clips.map(e => e.id), ["shadowMoon"]);
  checkMarks(catalog.clips as never, catalog.categories);
  const taken = new Set((await Promise.all(["combat.kit.glb", "combat.max.glb", ...["", 2, 3, 4, 5, 6].map(n => `lab/combat-pilot${n}.kit.glb`)].map(glb))).flatMap(p => p.animations.map(c => c.name)));
  assert.ok(!taken.has(moon.id), "Kennung schon vergeben");

  // As long as the move; the bite stands when the rules let it land, the arms tear apart inside the window of the blades.
  assert.ok(Math.abs(moon.ms - move.ms) <= FRAME_MS / 2, `Dauer ${moon.ms} ms, Zug ${move.ms} ms`);
  assert.ok(Math.abs(bite.ms - move.slam[1]) <= FRAME_MS / 2 && bite.ms >= move.hits[0].from && bite.ms <= move.hits[0].to, `Aufschlag bei ${bite.ms} ms`);
  assert.ok(tear.ms >= move.hits[1].from && tear.ms <= move.hits[1].to, `Klingen bei ${tear.ms} ms`);
  assert.ok(anticipation.ms < bite.ms && moon.chain.out.ms > tear.ms && moon.chain.out.ms <= moon.ms, "Ausholen vor dem Aufschlag, Kette nach den Klingen");
  assert.equal(moon.start, "AIR"); assert.equal(moon.end, "GUARD");

  // The preview: the rules throw both blows, the opponent answers each, and the blades reach as far as they strike.
  const scene = SPECIAL_SCENES.shadowMoon, { foe, way, blows } = scene, top = (from: number, to: number) => Math.max(...Array.from({ length: 40 }, (_, i) => foe.way(from + (to - from) * i / 39)[1]));
  assert.ok(Math.abs(scene.hit * 1000 - bite.ms) <= FRAME_MS / 2 && Math.abs(blows[1] * 1000 - tear.ms) <= FRAME_MS / 2, "Effekt schlägt mit dem Körper");
  assert.ok(way(0)[1] > 1.5 && way(scene.hit + .02)[1] < .02 && way(scene.hit)[0] > .5, "Aus der Luft vor den Gegner");
  assert.ok(Math.abs(foe.way(scene.hit - .02)[0]) < 1e-6 && top(0, blows[1] - .02) === 0 && top(blows[1], scene.length) > .6, "Erst der Schlag von oben, dann hochgeschleudert");
  assert.deepEqual(foe.clips.slice(0, 3).map(c => c.id), ["fightIdle", "hit", "airHit"]);
  assert.ok(Math.abs(foe.clips[1].start - blows[0]) <= .03 && Math.abs(foe.clips[2].start - blows[1]) <= .03, "Gegner reagiert auf beide Treffer");
  assert.equal(scene.reach, move.hits[1].x + move.hits[1].r); assert.ok(scene.length * 1000 > moon.ms && scene.end * 1000 === move.hits[1].to, "Szene zeigt den ganzen Zug");

  for (const rig of [
    { file: "lab/combat-pilot7.kit.glb", models: ["anims.glb", "body_m.glb", "body_f.glb"], figure: "rig_malik" as FigureId, bones: { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis" } },
    { file: "lab/combat-pilot7.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb", "lab/schmidt_forge.glb", "lab/wikinger_forge.glb", "lab/kroesus.glb"], figure: "rig_max" as FigureId, bones: { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips" } }
  ]) {
    assert.equal(pilotFile(rig.figure, 7), rig.file);
    const pack = await glb(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [moon.id, ...catalog.support]);
    checkBindings(rig.file, pack.animations, new Map(await Promise.all(rig.models.map(async m => [m, await nodeNames(m)] as const))));
    assert.ok(Math.abs(pack.animations[0].duration - moon.ms / 1000) <= FRAME / 2 + .001, `${rig.file}: Dauer`);

    const fig = await nodeFigure(rig.figure), skin = new MeasuredBody(fig.group, 24), keys = Object.keys(rig.bones) as (keyof typeof rig.bones)[];
    const play = async (tier: PilotTier, id: string) => {
      const clip = await nodeClip(pilotFile(rig.figure, tier)!, id, rig.figure);
      fig.preview(clip);
      return Array.from({ length: Math.round(clip.duration / FRAME) + 1 }, (_, f) => {
        fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration); skin.pose();
        const box = new T.Box3().setFromObject(fig.group, true);
        return { ...Object.fromEntries(keys.map(k => [k, fig.group.getObjectByName(rig.bones[k])!.getWorldPosition(new T.Vector3())])) as Record<keyof typeof rig.bones, T.Vector3>,
          low: box.min.y, deep: Math.max(0, ...selfOverlap(skin).filter(o => o.b === "torso" || o.b === "head").map(o => o.depth)) };
      });
    };
    type Pose = Awaited<ReturnType<typeof play>>[number];
    const guard = (await play(7, "fightIdle"))[0], air = (await play(2, "stomp"))[0], frames = await play(7, moon.id), hammer = await play(4, "meteorHammer"), height = guard.head.y;
    const at = (list: Pose[], ms: number) => list[Math.round(ms / FRAME_MS)], gap = (a: Pose, b: Pose) => Math.max(...keys.map(k => a[k].distanceTo(b[k]))) / height;
    assert.ok(gap(frames[0], air) < .012, `${rig.file}: Start AIR ${gap(frames[0], air).toFixed(3)}`);
    assert.ok(gap(frames.at(-1)!, guard) < .012, `${rig.file}: Ende GUARD ${gap(frames.at(-1)!, guard).toFixed(3)}`);
    const deepest = Math.max(...frames.map(f => f.deep)), sunk = Math.max(...frames.map(f => guard.low - f.low));

    // Bent like a crescent with hands and heels behind the hips, shut like a trap, then one arm to each side and up.
    const bow = at(frames, anticipation.ms), shut = at(frames, bite.ms), apart = at(frames, tear.ms), horns = at(frames, recovery.ms), behind = (f: Pose, k: keyof typeof rig.bones) => (f.hips.z - f[k].z) / height;
    const seen = { head: behind(bow, "head"), hands: Math.min(behind(bow, "lead"), behind(bow, "rear")), heels: Math.max(behind(bow, "leadFoot"), behind(bow, "rearFoot")),
      reap: -Math.max(behind(shut, "lead"), behind(shut, "rear")), floor: Math.max(shut.lead.y, shut.rear.y) / height, crouch: shut.head.y / height,
      front: -behind(apart, "lead"), back: behind(apart, "rear"), rise: Math.min(horns.lead.y - apart.lead.y, horns.rear.y - apart.rear.y) / height,
      hammerUp: gap(bow, at(hammer, catalog4.clips.find(c => c.id === "meteorHammer")!.markers.anticipation!.ms)) };
    if (process.env.PILOT_DEBUG) console.log(rig.file, JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, +v.toFixed(2)]))), "im Rumpf", (deepest * 100).toFixed(1), "cm, im Boden", (sunk * 100).toFixed(1), "cm");
    assert.ok(deepest <= TOUCH, `${rig.file}: ${(deepest * 100).toFixed(1)} cm im Rumpf`);
    assert.ok(sunk <= FLOOR, `${rig.file}: ${(sunk * 100).toFixed(1)} cm im Boden`);
    assert.ok(seen.head > .25 && seen.hands > .4 && seen.heels > .1, `${rig.file}: Sichel in der Luft`);
    assert.ok(seen.reap > .2 && seen.floor < .25 && seen.crouch < .6, `${rig.file}: beide Hände in den Boden`);
    assert.ok(seen.front > .3 && seen.back > .3 && seen.rise > .2, `${rig.file}: Arme nach beiden Seiten, dann hoch`);
    assert.ok(seen.hammerUp > .4, `${rig.file}: vom Meteorhammer zu unterscheiden`);

    // From the landing to the recovery the front foot carries the weight (on the skeleton the clip is made for, as in stage 6).
    const made = await glb(rig.models[0]), mixer = new T.AnimationMixer(made.scene), foot: T.Vector3[] = [];
    mixer.clipAction(pack.animations[0]).setLoop(T.LoopOnce, 1).play();
    for (let f = Math.round(bite.ms / FRAME_MS); f <= Math.round(recovery.ms / FRAME_MS); f++) { mixer.setTime(f * FRAME); made.scene.updateMatrixWorld(true); foot.push(made.scene.getObjectByName(rig.bones.leadFoot)!.getWorldPosition(new T.Vector3())); }
    const slip = Math.max(...foot.map(p => p.distanceTo(foot[0])));
    assert.ok(slip < .01, `${rig.file}: Standfuß gleitet ${(slip * 100).toFixed(1)} cm`);
    fig.dispose();
  }
  console.log("Kampf-Pilot Stufe 7: Sichelmond je Skelett, Bindungen, Übergangsposen, beide Treffer gegen die Regeln, Szene mit Gegner, Silhouetten, Standfuß, Boden und Rumpf geprüft.");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot7();

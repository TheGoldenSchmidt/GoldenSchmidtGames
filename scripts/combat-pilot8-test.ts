/**
 * Kampfanimationen-Pilot, Stufe 8 (public/models/lab/combat-pilot8.*.glb, src/figures/combatPilot8.json; the two of The Hot Mili lie with her other clips in mili.fight.glb, combatPilotMili.json):
 * movements of their own for the eight specials the games used to play with borrowed clips, two of them The Hot Mili's.
 * Catalogues, bindings on every rig, transition poses, marks and lengths against the rules (read only), the scenes that
 * lead the clips through the moments of the rules, silhouettes, the planted front foot, floor and arms out of the trunk.
 * Run alone with `npx tsx scripts/combat-pilot8-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog from "../src/figures/combatPilot8.json";
import catalogMili from "../src/figures/combatPilotMili.json";
import { GK, MOVES } from "../shared/matches/goldenKombat";
import { MILI_PACK } from "../src/three/animationStyles";
import { pilotFile } from "../src/three/combatPilot";
import type { FigureId } from "../src/three/riggedFigure";
import { OWN_FRAMES, SPECIAL_SCENES, type SceneClip, type SpecialScene } from "../src/three/specialScene";
import { MeasuredBody, selfOverlap } from "./body-overlap";
import { checkBindings, checkMarks, glb, nodeNames } from "./combat-pilot5-test";
import { nodeClip, nodeFigure } from "./figure-kit";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; start: string; end: string; category: string; status: string; old: null; limb?: string; markers: Record<string, Mark | Mark[]>; chain: { in: Mark; out: Mark } }
const KIT = catalog.clips as unknown as Entry[], HERS = (catalogMili.clips as unknown as Entry[]).filter(e => e.id === "fireHook" || e.id === "fireStar"), ALL = [...KIT, ...HERS];
const FRAME = 1 / catalog.fps, FRAME_MS = 1000 * FRAME;
const list = (m?: Mark | Mark[]) => m ? Array.isArray(m) ? m : [m] : [];
const entry = (id: string) => ALL.find(e => e.id === id)!, mark = (id: string, kind: string) => list(entry(id).markers[kind])[0].ms;
/** Clip → move it is made for, and the clip the games played before with the time (ms) its blow stands. */
const MADE = {
  goldCoin: ["gTaler", "throw", 200], goldShield: ["gSchild", "parry", 100], goldCounter: ["gKonter", "hook", 200], goldCrown: ["gSturz", "uppercut", 267], shadowBlade: ["sKlinge", "throw", 200],
  shadowStep: ["sSchritt", "cross", 167], shadowSlide: ["sRutsch", "slideStart", 400], fireHook: ["fHaken", "uppercut", 267], fireStar: ["fDive", "goldDive", 133]
} as const;
/** As in the older stages: how deep (m) an arm may lie against the trunk, and the body in the floor. */
const TOUCH = .03, FLOOR = .015;

/** The scenes lead every clip forward through itself, and its blow stands when the rules let it land. */
function checkScenes() {
  for (const e of ALL) {
    const scene = SPECIAL_SCENES[(e.id === "goldCounter" ? "goldShield" : e.id) as keyof typeof SPECIAL_SCENES] as SpecialScene, own = scene.own!, c: SceneClip = own.find(x => x.id === e.id)!, frames = OWN_FRAMES[e.id as keyof typeof OWN_FRAMES];
    assert.ok(Math.abs(frames * FRAME_MS - e.ms) <= 1, `${e.id}: ${frames} Bilder, Katalog ${e.ms} ms`);
    own.forEach((x, i) => assert.ok(x.start <= scene.length && (!i || x.start >= own[i - 1].start), `${e.id} / ${x.id}: Reihenfolge`));
    // Between two moments the clip keeps to its own speed: never more than twice as fast or slower than a third.
    const keys = c.keys!, when = (ms: number) => { const phase = ms / e.ms, k = Math.max(1, keys.findIndex(([, u]) => u >= phase - 1e-6)), [a, u] = keys[k - 1], [b, v] = keys[k]; return a + (b - a) * Math.max(0, phase - u) / (v - u); };
    keys.slice(1).forEach(([t, phase], i) => {
      const pace = (phase - keys[i][1]) * e.ms / 1000 / (t - keys[i][0]);
      if (process.env.PILOT_DEBUG) console.log("Szene", e.id, `${keys[i][0].toFixed(2)}–${t.toFixed(2)} s`, `Tempo ${pace.toFixed(2)}`);
      assert.ok(phase <= 1 && t > keys[i][0] && pace > 1 / 3 && pace < 2.2, `${e.id}: Tempo ${pace.toFixed(2)} ab ${keys[i][0].toFixed(2)} s`);
    });
    // The hand lets go with the shot, the shield stands with the parry, the blow is out when the opponent is struck, or a frame of stretching later.
    const moment = ["goldCoin", "shadowBlade", "goldShield"].includes(e.id) ? scene.cast : scene.hit, late = when(mark(e.id, "contact")) - moment;
    if (process.env.PILOT_DEBUG) console.log("Szene", e.id, `Schlag ${Math.round(late * 1000)} ms nach der Regel`);
    assert.ok(late > -.01 && late <= .04, `${e.id}: Schlag steht ${Math.round(late * 1000)} ms nach der Regel`);
    if (scene.fire) assert.equal(e.category, "Spezial");
  }
  assert.ok(SPECIAL_SCENES.fireHook.fire!.id === "uppercut" && SPECIAL_SCENES.fireStar.fire!.id === "goldDive", "Vorher brannte das Feuer der geliehenen Clips");
  assert.deepEqual(Object.entries(SPECIAL_SCENES).filter(([, s]) => (s as SpecialScene).own).map(([id]) => id).sort(), ALL.map(e => e.id).filter(id => id !== "goldCounter").sort());
  // Flammenteufel: up and down by the rules, the opponent answers with the blow.
  const { fireHook, fireStar } = SPECIAL_SCENES as Record<string, SpecialScene>, top = (way: (t: number) => [number, number], length: number) => Math.max(...Array.from({ length: Math.round(length * 100) }, (_, i) => way(i / 100)[1]));
  const { hits: [up], rise } = MOVES.fHaken, { hits: [down] } = MOVES.fDive;
  assert.ok(Math.abs(fireHook.cast * 1000 - rise[0]) < .5 && fireHook.hit * 1000 >= up.from - 1 && fireHook.hit * 1000 <= up.to && fireHook.way!(fireHook.lands!)[1] < .02 && top(fireHook.foe!.way, fireHook.length) > top(fireHook.way!, fireHook.length), "Flammenhaken: Absprung, Treffer im Fenster, der Gegner fliegt höher");
  assert.ok(fireStar.way!(0)[1] > 2 && fireStar.hit * 1000 >= down.from - 1 && fireStar.hit < fireStar.lands! && fireStar.way!(fireStar.lands!)[1] < .02, "Sternschnuppe: trifft im Fall");
  for (const s of [fireHook, fireStar]) {
    assert.ok(Math.abs(s.foe!.way(s.hit - .02)[0]) < 1e-6 && s.foe!.clips.some(c => c.id !== "fightIdle" && Math.abs(c.start - s.hit) <= .03), "Gegner reagiert mit dem Treffer");
    assert.ok(s.marks!.some(m => m.kind === "contact" && m.t === s.hit) && s.marks!.some(m => m.kind === "footDown" && m.t === s.lands));
    s.act!.forEach((c, i) => assert.ok(c.start <= s.length && (!i || c.start >= s.act![i - 1].start), `${c.id}: Reihenfolge`));
  }
}

export async function checkCombatPilot8() {
  assert.deepEqual(KIT.map(e => e.id), Object.keys(MADE).slice(0, 7)); assert.deepEqual(HERS.map(e => e.id), Object.keys(MADE).slice(7));
  checkMarks(KIT as never, catalog.categories); checkMarks(HERS as never, catalogMili.categories);
  const taken = new Set((await Promise.all(["combat.kit.glb", "combat.max.glb", ...["", 2, 3, 4, 5, 6, 7].map(n => `lab/combat-pilot${n}.kit.glb`)].map(glb))).flatMap(p => p.animations.map(c => c.name)));
  for (const e of ALL) {
    if (KIT.includes(e)) assert.ok(!taken.has(e.id), `${e.id}: Kennung schon vergeben`);
    assert.ok(e.status === "neu" && e.old === null, `${e.id}: ohne Vorgänger`);
    // As long as the move, unless the end pose is held until the landing.
    const move = MOVES[MADE[e.id as keyof typeof MADE][0]] as { ms: number; hits?: readonly { from: number; to: number }[]; shot?: { at: number } }, held = e.end !== "GUARD", contact = mark(e.id, "contact");
    assert.ok(held ? e.ms < move.ms && e.chain.out.ms === e.ms : Math.abs(e.ms - move.ms) <= .52 * FRAME_MS, `${e.id}: Dauer ${e.ms} ms, Zug ${move.ms} ms`);
    assert.ok(contact < e.chain.out.ms && e.chain.out.ms <= e.ms && (!e.markers.anticipation || mark(e.id, "anticipation") < contact), `${e.id}: Ausholen, Kontakt, Kette`);
    if (move.shot) assert.ok(Math.abs(contact - move.shot.at) <= FRAME_MS / 2, `${e.id}: Kontakt ${contact} ms, Regel ${move.shot.at} ms`);
    else if (e.id === "goldShield") assert.ok(Math.abs(contact - GK.parry[0]) <= FRAME_MS / 2 && mark(e.id, "recovery") >= GK.parry[1], "Goldschild: steht, solange er fängt");
    else if (move.hits?.length) assert.ok(contact >= move.hits[0].from - FRAME_MS / 2 && contact <= move.hits[0].to, `${e.id}: Kontakt ${contact} ms, Fenster ${move.hits[0].from}–${move.hits[0].to} ms`);
  }
  assert.ok(Math.abs(mark("shadowStep", "vanish") - 200) <= 1 && mark("shadowStep", "contact") <= MOVES.sSchritt.hits[0].to, "Schattenschritt: eingerollt, wenn er verschwindet");
  checkScenes();

  const KIT_BONES = { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis" }, MAX_BONES = { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips" };
  for (const rig of [
    { file: "lab/combat-pilot8.kit.glb", game: "fight_anims.glb", entries: KIT, support: catalog.support, models: ["anims.glb", "body_m.glb", "body_f.glb"], figure: "rig_malik" as FigureId, bones: KIT_BONES },
    { file: "lab/combat-pilot8.max.glb", game: "max_fight.glb", entries: KIT, support: catalog.support, models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb", "lab/schmidt_forge.glb", "lab/wikinger_forge.glb", "lab/kroesus.glb"], figure: "rig_max" as FigureId, bones: MAX_BONES },
    { file: MILI_PACK, game: "", entries: HERS, support: [] as string[], models: ["lab/mili.glb"], figure: "lab_mili" as FigureId, bones: MAX_BONES }
  ]) {
    assert.equal(pilotFile(rig.figure, 8), rig.file);
    const pack = await glb(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    if (rig.game) assert.deepEqual(pack.animations.map(c => c.name), [...rig.entries.map(e => e.id), ...rig.support]);
    checkBindings(rig.file, pack.animations, new Map(await Promise.all(rig.models.map(async m => [m, await nodeNames(m)] as const))));
    for (const e of rig.entries) assert.ok(Math.abs(pack.animations.find(c => c.name === e.id)!.duration - e.ms / 1000) <= FRAME / 2 + .001, `${rig.file} / ${e.id}: Dauer`);

    const fig = await nodeFigure(rig.figure), skin = new MeasuredBody(fig.group, 24), keys = Object.keys(rig.bones) as (keyof typeof rig.bones)[];
    const play = async (file: string, id: string) => {
      const clip = await nodeClip(file, id, rig.figure);
      fig.preview(clip);
      return Array.from({ length: Math.round(clip.duration / FRAME) + 1 }, (_, f) => {
        fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration); skin.pose();
        return { ...Object.fromEntries(keys.map(k => [k, fig.group.getObjectByName(rig.bones[k])!.getWorldPosition(new T.Vector3())])) as Record<keyof typeof rig.bones, T.Vector3>,
          low: new T.Box3().setFromObject(fig.group, true).min.y, deep: Math.max(0, ...selfOverlap(skin).filter(o => o.b === "torso" || o.b === "head").map(o => o.depth)) };
      });
    };
    type Pose = Awaited<ReturnType<typeof play>>[number];
    const clips: Record<string, Pose[]> = {}; for (const e of rig.entries) clips[e.id] = await play(rig.file, e.id);
    const guard = (await play(rig.file, "fightIdle"))[0], air = (await play(rig.figure === "lab_mili" ? MILI_PACK : pilotFile(rig.figure, 2)!, "stomp"))[0], height = guard.head.y;
    const gap = (a: Pose, b: Pose) => Math.max(...keys.map(k => a[k].distanceTo(b[k]))) / height, at = (id: string, kind: string) => clips[id][Math.round(mark(id, kind) / FRAME_MS)];
    const poses: Record<string, Pose> = { GUARD: guard, AIR: air, ...(clips.goldShield && { SCHILD: at("goldShield", "stable") }) };

    const made = await glb(rig.models[0]), mixer = new T.AnimationMixer(made.scene);
    for (const e of rig.entries) {
      const frames = clips[e.id];
      for (const [name, pose] of [[e.start, frames[0]], [e.end, frames.at(-1)!]] as const) if (poses[name]) assert.ok(gap(pose, poses[name]) < .012, `${rig.file} / ${e.id}: ${name} ${gap(pose, poses[name]).toFixed(3)}`);
      // A pose the game holds until the landing does not move any more.
      if (e.end !== "GUARD") assert.ok(gap(frames.at(-1)!, frames.at(-2)!) < .005, `${rig.file} / ${e.id}: Endhaltung steht`);
      const deepest = Math.max(...frames.map(f => f.deep)), sunk = Math.max(...frames.map(f => guard.low - f.low));
      if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, "im Rumpf", (deepest * 100).toFixed(1), "cm, im Boden", (sunk * 100).toFixed(1), "cm");
      assert.ok(deepest <= TOUCH, `${rig.file} / ${e.id}: ${(deepest * 100).toFixed(1)} cm im Rumpf`);
      assert.ok(sunk <= FLOOR, `${rig.file} / ${e.id}: ${(sunk * 100).toFixed(1)} cm im Boden`);
      // Once off the ground it stays off until the clip ends; on the ground the front foot carries the blow (on the skeleton the clip is made for, as in stage 6).
      if (e.end !== "GUARD" || e.id === "shadowSlide") continue;
      const foot: T.Vector3[] = []; mixer.stopAllAction(); mixer.clipAction(pack.animations.find(c => c.name === e.id)!).setLoop(T.LoopOnce, 1).play();
      for (let f = Math.round(mark(e.id, "contact") / FRAME_MS); f <= Math.round(mark(e.id, "recovery") / FRAME_MS); f++) { mixer.setTime(f * FRAME); made.scene.updateMatrixWorld(true); foot.push(made.scene.getObjectByName(rig.bones.leadFoot)!.getWorldPosition(new T.Vector3())); }
      const slip = Math.max(...foot.map(p => p.distanceTo(foot[0])));
      if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, "Standfuß", (slip * 100).toFixed(2), "cm");
      assert.ok(slip < .01, `${rig.file} / ${e.id}: Standfuß gleitet ${(slip * 100).toFixed(1)} cm`);
    }

    const ahead = (f: Pose, k: keyof typeof rig.bones) => (f[k].z - f.hips.z) / height, over = (f: Pose, k: keyof typeof rig.bones) => (f[k].y - f.hips.y) / height;
    // Not the clip the games borrow: another body when the blow stands.
    const apart: Record<string, number> = {};
    for (const e of rig.entries) { const [, id, ms] = MADE[e.id as keyof typeof MADE], file = rig.game && id !== "slideStart" ? `../../unity/GoldenSchmidtUnity/Assets/GSG/Models/${rig.game}` : rig.game ? "" : MILI_PACK; if (file) apart[e.id] = gap(at(e.id, "contact"), (await play(file, id))[Math.round(ms / FRAME_MS)]); }
    const show = (o: Record<string, number>) => { if (process.env.PILOT_DEBUG) console.log(rig.file, JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(2)])))); };
    show(apart);
    if (rig.entries === KIT) {
      const seen = {
        coinBack: -ahead(at("goldCoin", "anticipation"), "rear"), coinOut: ahead(at("goldCoin", "contact"), "rear"), bladeHid: (at("shadowBlade", "anticipation").rear.x - at("shadowBlade", "anticipation").hips.x) / height, bladeOut: ahead(at("shadowBlade", "contact"), "rear"), bladeWing: (at("shadowBlade", "follow").hips.x - at("shadowBlade", "follow").rear.x) / height,
        shield: Math.min(...["contact", "stable", "recovery"].flatMap(k => [ahead(at("goldShield", k), "lead"), ahead(at("goldShield", k), "rear")])), ram: ahead(at("goldCounter", "contact"), "lead"),
        crouch: at("goldCrown", "anticipation").head.y / height, fist: (at("goldCrown", "contact").rear.y - at("goldCrown", "contact").head.y) / height,
        whirl: at("shadowStep", "vanish").head.y / height, stab: ahead(at("shadowStep", "contact"), "rear"), slide: ahead(at("shadowSlide", "contact"), "leadFoot"), flat: at("shadowSlide", "contact").hips.y / height, sickle: Math.abs(at("shadowSlide", "follow").leadFoot.x - clips.shadowSlide[6].leadFoot.x) / height
      };
      show(seen);
      for (const [id, a] of Object.entries(apart)) assert.ok(a > .25, `${rig.file} / ${id}: vom geliehenen Clip zu unterscheiden (${a.toFixed(2)})`);
      assert.ok(seen.coinBack > .2 && seen.coinOut > .4, `${rig.file}: Goldtaler von weit hinten bis vor den Körper`);
      assert.ok(seen.bladeHid > .1 && seen.bladeOut > .4 && seen.bladeWing > .3, `${rig.file}: Schattenklinge von der anderen Hüfte gezogen, Arm bleibt offen`);
      assert.ok(seen.shield > .3 && seen.ram > .3, `${rig.file}: beide Hände halten den Schild vor dem Körper, die vordere schlägt zurück`);
      assert.ok(seen.crouch < .75 && seen.fist > .18, `${rig.file}: Kronensturz aus der Hocke, Faust über dem Kopf`);
      assert.ok(seen.whirl < .75 && seen.stab > .4, `${rig.file}: Schattenschritt eingerollt, dann die Hand weit voraus`);
      assert.ok(seen.slide > .5 && seen.flat < .2 && seen.sickle > .15, `${rig.file}: Sichelrutsch flach, Bein voraus, der Fuß hakt ein`);
    } else {
      const seen = { crouch: at("fireHook", "anticipation").head.y / height, heel: over(at("fireHook", "contact"), "rearFoot"), heelTop: over(at("fireHook", "follow"), "rearFoot"), headDown: Math.min(...clips.fireHook.map(f => over(f, "head"))), upright: over(clips.fireHook.at(-1)!, "head"),
        curl: gap(at("fireStar", "anticipation"), at("fireStar", "contact")), span: at("fireStar", "contact").leadFoot.distanceTo(at("fireStar", "contact").rearFoot) / height, reach: at("fireStar", "contact").lead.distanceTo(at("fireStar", "contact").rear) / height, leads: ahead(at("fireStar", "follow"), "leadFoot") - ahead(at("fireStar", "follow"), "rearFoot") };
      show(seen);
      for (const [id, a] of Object.entries(apart)) assert.ok(a > .25, `${rig.file} / ${id}: vom geliehenen Clip zu unterscheiden (${a.toFixed(2)})`);
      assert.ok(seen.crouch < .75 && seen.heel > .25 && seen.heelTop > .45 && seen.headDown < -.3 && seen.upright > .35, "Flammenhaken: aus der Hocke mit der Ferse über den Kopf, einmal ganz herum");
      assert.ok(seen.curl > .5 && seen.span > .8 && seen.reach > .8 && seen.leads > .5, "Sternschnuppe: eingerollt, dann ein weiter Stern mit der vorderen Ferse voran");
    }
    fig.dispose();
  }
  console.log(`Kampf-Pilot Stufe 8: ${KIT.length} Clips je Skelett und ${HERS.length} von The Hot Mili, Bindungen, Übergangsposen, Marken, Längen und Szenen gegen die Regeln, Silhouetten, Standfuß, Boden und Rumpf geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot8();

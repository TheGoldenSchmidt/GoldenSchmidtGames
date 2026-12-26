/**
 * Kampfanimationen-Pilot, Stufe 6 (public/models/lab/combat-pilot6.*.glb, src/figures/combatPilot6.json):
 * the six specials of Golden Kombat that still borrow a clip and the two steps of the double tap. Catalogue, bindings on every rig, transition
 * poses, lengths and marks against the rules (read only), hands and feet where the rules let the shot or the
 * blow start, silhouettes, the planted front foot, floor and arms out of the own trunk.
 * Run alone with `npx tsx scripts/combat-pilot6-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog from "../src/figures/combatPilot6.json";
import { GK, MOVES, SHOTS } from "../shared/matches/goldenKombat";
import { bodyPoints } from "../src/three/bodyContact";
import { pilotFile, type PilotTier } from "../src/three/combatPilot";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";
import { MAW, STATUE } from "../src/three/finishScene";
import { FORMER_SUPERS, SPECIAL_SCENES as ALL_SCENES, type SpecialScene } from "../src/three/specialScene";
import { ULTIS, ultiPlace, type UltiAct } from "../src/matches/games/kombatUlti";
import { MeasuredBody, selfOverlap } from "./body-overlap";
import { checkBindings, checkMarks, glb, nodeNames } from "./combat-pilot5-test";
import { nodeClip, nodeFigure } from "./figure-kit";

interface Mark { ms: number; phase: number }
interface Entry { id: string; ms: number; loop?: boolean; start: string; end: string; old: string | null; oldStage?: number; category: string; limb?: string; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark } }
const ENTRIES = catalog.clips as unknown as Entry[];
/** The Sichelmond and the moves of the Flammenteufel are checked with their own stages (combat-pilot7-test.ts, combat-pilot8-test.ts). */
const { shadowMoon: _moon, fireHook: _hook, fireStar: _star, ...SPECIAL_SCENES } = ALL_SCENES;
const FRAME = 1 / catalog.fps, FRAME_MS = 1000 * FRAME;
const list = (m?: Mark | Mark[]) => m ? Array.isArray(m) ? m : [m] : [];
const entry = (id: string) => ENTRIES.find(e => e.id === id)!, mark = (id: string, kind: string) => list(entry(id).markers[kind])[0].ms;
/** Clip → move of Golden Kombat it is made for. */
export const SPECIALS = { goldBind: "gBann", goldStatue: "gStatue", goldDive: "gDive", chainHook: "sKette", shadowGeyser: "sFontaene", portKick: "sPort" } as const;
/** Clip → the moves of both factions it is made for: they sample the clip over their own length. */
export const STEPS = { dashStep: ["gDash", "sDash"], backStep: ["gEvade", "sEvade"] } as const;
/** Scene the games play with borrowed clips → its special; the clips of their own are checked in combat-pilot8-test.ts. */
export const BORROWED = { goldCoin: "gTaler", goldShield: "gSchild", goldCrown: "gSturz", shadowBlade: "sKlinge", shadowSlide: "sRutsch", shadowStep: "sSchritt" } as const;
/** The supers, by the rules like those, and the fatalities the games stage without rules: by their moments. */
/** The former supers and the ultis that took their place in the games: the pilot keeps both apart; the Flammenteufel only ever had theirs. */
export const SUPERS = { goldFist: "gSuper", thousandShadows: "sSuper" } as const, ULTI_SCENES = { sunAnvil: "gUlti", thousandBlades: "sUlti", hellEmbrace: "fUlti" } as const, FINISHERS = ["statueFinish", "shadowMaw"] as const;
/** The rules measure a figure of this height (m). */
const GAME_HEIGHT = 1.7;
/** As in stage 5: an arm lies against the trunk or head up to this deep (m) in the poses as authored; the floor as in stage 3. */
const TOUCH = .03, FLOOR = .015;

/** The scenes the rules themselves record, six specials and both supers: moments and places against the moves and shots, and clips that fill the whole scene. */
function checkBorrowed() {
  const { goldCoin, goldShield, goldCrown, shadowBlade, shadowSlide, shadowStep } = SPECIAL_SCENES, near = (a: number, b: number, by = .011) => Math.abs(a - b) <= by;
  const top = (way: (t: number) => [number, number], length: number) => Math.max(...Array.from({ length: Math.round(length * 100) }, (_, i) => way(i / 100)[1]));
  for (const [id, scene] of Object.entries(SPECIAL_SCENES).filter(([id]) => id in BORROWED || id in SUPERS) as [string, SpecialScene][]) {
    const { act, foe, marks, length } = scene;
    assert.ok(act?.[0].start === 0 && foe?.clips[0].start === 0 && marks?.length, `${id}: Clips für beide Figuren und Marken`);
    for (const list of [act!, foe!.clips]) list.forEach((c, i) => {
      assert.ok(c.start <= length && (!i || c.start >= list[i - 1].start), `${id} / ${c.id}: Reihenfolge`);
      c.keys?.forEach(([t, phase], k) => assert.ok(phase >= 0 && phase <= 1 && (!k || t > c.keys![k - 1][0]), `${id} / ${c.id}: Weg durch den Clip`));
    });
    assert.ok(marks!.every((m, i) => m.t >= 0 && m.t <= length && (!i || m.t >= marks![i - 1].t)), `${id}: Marken der Reihe nach`);
    assert.ok(marks!.some(m => m.kind === "contact" && m.t === scene.hit), `${id}: Kontakt markiert`);
    assert.ok(foe!.way(0)[0] === 0 && foe!.way(0)[1] === 0, `${id}: Gegner beginnt an seinem Platz`);
    // Nobody gives way before the hit (the one who strikes the shield steps in); the hit brings an answer.
    const [ahead, up] = foe!.way(scene.hit - .02); assert.ok((id === "goldShield" ? ahead < -.1 : Math.abs(ahead) < 1e-6) && up === 0, `${id}: Gegner vor dem Treffer`);
    assert.ok(foe!.clips.some(c => c.start >= scene.hit - .011 && c.id !== "fightIdle"), `${id}: Gegner reagiert mit dem Treffer`);
  }
  for (const [id, act] of Object.entries(SUPERS) as [keyof typeof SUPERS, "gSuper" | "sSuper"][]) {
    // One blow per hit of the rules, inside its window; each one stands in its clip when it lands, and the opponent flinches again.
    const scene = SPECIAL_SCENES[id] as SpecialScene, move = FORMER_SUPERS[act], flinches = scene.foe!.clips.filter(c => c.id !== "fightIdle").map(c => c.start);
    assert.equal(scene.blows!.length, move.hits.length, `${id}: alle Treffer`); assert.ok(near(scene.end * 1000, move.ms, .5), `${id}: ganzer Zug`);
    scene.blows!.forEach((t, i) => {
      assert.ok(t * 1000 >= move.hits[i].from - .5 && t * 1000 <= move.hits[i].to, `${id}: Schlag ${i + 1} im Fenster`);
      assert.ok(scene.act!.some(c => c.keys?.some(([at, phase]) => at === t && phase > .2 && phase < .5)), `${id}: Schlag ${i + 1} steht beim Treffer`);
      assert.ok(flinches.some(start => near(start, t)), `${id}: Gegner reagiert auf Schlag ${i + 1}`);
    });
    // The last one throws: high and far away.
    assert.ok(top(scene.foe!.way, scene.length) > 1 && scene.foe!.way(scene.length)[0] > 3, `${id}: letzter Schlag schleudert weg`);
  }
  for (const [id, act] of Object.entries(ULTI_SCENES) as [keyof typeof ULTI_SCENES, UltiAct][]) {
    const scene = SPECIAL_SCENES[id] as SpecialScene, { act: moves, foe, marks, blows, length } = scene, { start, base } = scene.ulti!, plan = ULTIS[act], last = start + plan.last / 1000;
    for (const list of [moves!, foe!.clips]) list.forEach((c, i) => {
      assert.ok(c.start <= length && (!i || c.start >= list[i - 1].start), `${id} / ${c.id}: Reihenfolge`);
      c.keys?.forEach(([t, phase], k) => assert.ok(phase >= 0 && phase <= 1 && (!k || t > c.keys![k - 1][0]), `${id} / ${c.id}: Weg durch den Clip`));
    });
    assert.ok(marks!.every((m, i) => m.t >= 0 && m.t <= length && (!i || m.t >= marks![i - 1].t)), `${id}: Marken der Reihe nach`);
    // The first blow of the super opens, every blow of the ulti stands where the rules count it.
    const { from, to } = MOVES[({ gUlti: "gSuper", sUlti: "sSuper", fUlti: "fSuper" } as const)[act]].hits[0];
    assert.ok(start * 1000 >= from && start * 1000 <= to && scene.hit === start && scene.ulti!.act === act, `${id}: Eröffnung nach den Regeln`);
    assert.deepEqual(blows!.map(t => Math.round((t - start) * 1000)), MOVES[act].hits.map(h => h.from), `${id}: Schläge nach den Regeln`);
    // Until the last blow both stand where the game stages them, then the opponent flies by the rules.
    for (const t of [.2, .9, 1.7, 2.5]) for (const [way, role, off] of [[scene.way!, "by", 0], [foe!.way, "on", foe!.at]] as const) { const [z, y] = ultiPlace(act, role, t * 1000), at = way(start + t); assert.ok(near(at[0] + off, base + z, 1e-6) && near(at[1], y, 1e-6), `${id}: Platz wie im Spiel`); }
    assert.ok(foe!.way(0)[0] === 0 && foe!.way(length)[0] > 1.5 && Math.max(...[.2, .3, .4, .5].map(t => foe!.way(last + t)[1])) > 1, `${id}: letzter Schlag schleudert weg`);
    assert.ok(length * 1000 >= plan.length, `${id}: bis der letzte Effekt vorbei ist`);
  }
  for (const id of FINISHERS) {
    const scene = SPECIAL_SCENES[id] as SpecialScene, [from, to] = scene.foe!.hidden!;
    assert.ok(near(scene.length - scene.cast, GK.fatalityMs / 1000), `${id}: so lang wie im Spiel`);
    assert.ok(scene.act![0].start === 0 && scene.foe!.clips.every(c => c.id === "dizzy") && scene.cast < scene.hit && scene.hit < scene.end, `${id}: Ablauf`);
    assert.ok(to > scene.length && (id === "statueFinish" ? from === scene.end : from < scene.end && scene.foe!.way(from)[1] === -MAW.deep), `${id}: Verlierer ist am Ende fort`);
  }
  // The moments the game stages them with (KombatGame.Finish.cs).
  const staged = readFileSync(new URL("../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Kombat/KombatGame.Finish.cs", import.meta.url), "utf8"), game = (name: string) => Number(staged.match(new RegExp(`${name} = ([\\d.]+)f`))![1]);
  assert.deepEqual([...STATUE.rise, STATUE.still, STATUE.crack, STATUE.burst], ["StatueRise", "StatueFull", "StatueStill", "StatueFull", "StatueBurst"].map(game), "Goldene Statue: Zeiten wie in Unity");
  assert.deepEqual([MAW.reach[0], ...MAW.sink, MAW.deep, ...MAW.shut], ["MawReach", "MawSink", "MawGone", "MawDeep", "MawShut", "MawClosed"].map(game), "Schattenschlund: Zeiten wie in Unity");
  for (const [id, scene, move, shot] of [["goldCoin", goldCoin, MOVES.gTaler, SHOTS.taler], ["shadowBlade", shadowBlade, MOVES.sKlinge, SHOTS.klinge]] as const) {
    assert.ok(near(scene.cast * 1000, move.shot.at, .5), `${id}: verlässt die Hand mit der Regel`);
    // Flown from the hand to the near side of the opponent's body.
    assert.ok(near(scene.hit, scene.cast + (scene.foe!.at - .7 - shot.r - GK.halfW) / shot.speed, .021), `${id}: Flugzeit`);
  }
  assert.ok(near(goldShield.cast * 1000, GK.parry[0], .5) && goldShield.hit * 1000 > GK.parry[0] && goldShield.hit * 1000 <= GK.parry[1], "Goldschild: fängt, solange er steht");
  assert.ok(near(goldShield.end - goldShield.hit, MOVES.gKonter.ms / 1000) && goldShield.act!.some(c => c.id === "hook" && c.start === goldShield.hit), "Goldschild: Konter ab dem Fang");
  const [rise] = MOVES.gSturz.rise, blow = MOVES.gSturz.hits[0];
  assert.ok(near(goldCrown.cast * 1000, rise, .5) && goldCrown.hit * 1000 >= blow.from - 1 && goldCrown.hit * 1000 <= blow.to, "Kronensturz: Absprung und Treffer im Fenster");
  assert.ok(goldCrown.way!(goldCrown.lands!)[1] < .02 && goldCrown.way!(goldCrown.lands! - .1)[1] > 0 && top(goldCrown.foe!.way, goldCrown.length) > top(goldCrown.way!, goldCrown.length), "Kronensturz: gelandet, der Gegner fliegt höher");
  const low = MOVES.sRutsch.hits[0];
  assert.ok(shadowSlide.hit * 1000 >= low.from - 1 && shadowSlide.hit * 1000 <= low.to && shadowSlide.way!(shadowSlide.end)[0] > 1.5 && top(shadowSlide.way!, shadowSlide.length) < .02, "Sichelrutsch: trifft im Fenster, bleibt am Boden");
  const { at, turned } = shadowStep.foe!, behind = MOVES.sSchritt.hits[0], [away, back] = shadowStep.hidden!;
  assert.ok(back * 1000 <= MOVES.sSchritt.inv[1] && away < shadowStep.turned! && shadowStep.turned! < back, "Schattenschritt: verschwunden, solange unverwundbar, und ungesehen gewendet");
  assert.ok(Math.abs(shadowStep.way!(away - .01)[0]) < .02 && shadowStep.way!(back)[0] > at + GK.halfW && turned !== undefined && turned >= away, "Schattenschritt: kommt hinter dem Gegner hervor, der sich danach dreht");
  assert.ok(shadowStep.hit * 1000 >= behind.from - 1 && shadowStep.hit * 1000 <= behind.to, "Schattenschritt: Treffer im Fenster");
}

export async function checkCombatPilot6() {
  assert.deepEqual(ENTRIES.map(e => e.id), [...Object.keys(SPECIALS), ...Object.keys(STEPS)]);
  checkMarks(ENTRIES as never, catalog.categories);
  const taken = new Set((await Promise.all(["combat.kit.glb", "combat.max.glb", ...[2, 3, 4, 5].map(n => `lab/combat-pilot${n}.kit.glb`)].map(glb))).flatMap(p => p.animations.map(c => c.name)));
  for (const e of ENTRIES) assert.ok(!taken.has(e.id), `${e.id}: Kennung schon vergeben`);
  for (const [id, acts] of Object.entries(STEPS)) for (const act of acts) {
    // Off the ground while the rules carry the fighter, landed when the push is over; the clip stays within a sixth of its own speed.
    const move = MOVES[act], pace = move.ms / entry(id).ms, [, until] = move.step;
    assert.ok(Math.abs(pace - 1) < 1 / 6, `${id} / ${act}: Tempo ${pace.toFixed(2)}`);
    assert.ok(mark(id, "follow") * pace <= until && mark(id, "footDown") * pace >= until, `${id} / ${act}: Flug mit dem Schub`);
    assert.equal(entry(id).start, "GUARD"); assert.equal(entry(id).end, "GUARD");
  }
  for (const e of ENTRIES.filter(e => e.id in SPECIALS)) {
    const move = (MOVES as Record<string, { ms: number; port?: number; air?: boolean; shot?: { at: number }; hits?: readonly { from: number }[] }>)[SPECIALS[e.id as keyof typeof SPECIALS]];
    assert.ok(e.chain && e.chain.in.ms < mark(e.id, "contact") && e.chain.out.ms > mark(e.id, "contact") && e.chain.out.ms <= e.ms, `${e.id}: Kette`);
    assert.ok(mark(e.id, "anticipation") < mark(e.id, "contact"), `${e.id}: Ausholen vor Kontakt`);
    // The shot leaves with the hand; the clip is as long as the move.
    if (move.shot) {
      assert.ok(Math.abs(mark(e.id, "contact") - move.shot.at) <= FRAME_MS / 2, `${e.id}: Kontakt ${mark(e.id, "contact")} ms, Regel ${move.shot.at} ms`);
      assert.ok(Math.abs(e.ms - move.ms) <= FRAME_MS / 2, `${e.id}: Dauer ${e.ms} ms, Zug ${move.ms} ms`);
      assert.equal(e.start, "GUARD"); assert.equal(e.end, "GUARD");
    } else {
      // In the air the blow stands within three frames of its first hit window; the end pose holds until the landing.
      const late = mark(e.id, "contact") - move.hits![0].from;
      assert.ok(late >= 0 && late <= 3 * FRAME_MS, `${e.id}: Schlag steht ${late} ms nach dem Trefferfenster`);
      assert.equal(e.start, "AIR"); assert.ok(e.ms < move.ms, `${e.id}: Endhaltung wird bis zur Landung gehalten`);
    }
  }
  // Folded by the time the rules move the figure, open when it is there; the pillar rises with the hand.
  assert.ok(mark("portKick", "vanish") <= MOVES.sPort.port && mark("portKick", "anticipation") >= MOVES.sPort.port, "Schattensprung: eingerollt vor dem Sprung, offen danach");
  assert.ok(Math.abs(mark("shadowGeyser", "pull") - MOVES.sFontaene.shot.at - SHOTS.fontaene.arm) <= FRAME_MS / 2, "Schattenfontäne: Hochreißen mit der Säule");
  const reach = MOVES.sKette.shot.at + SHOTS.kette.life;
  assert.ok(mark("chainHook", "pull") > mark("chainHook", "contact") + 4 * FRAME_MS && mark("chainHook", "pull") <= reach, "Schattenkette: heranreißen, solange sie draußen ist");

  // The preview's effects start with the clips and reach the opponent where the rules let them hit.
  assert.deepEqual(Object.keys(SPECIAL_SCENES), [...ENTRIES.map(e => e.id), ...Object.keys(BORROWED), ...Object.keys(SUPERS), ...Object.keys(ULTI_SCENES), ...FINISHERS]);
  for (const id of ["goldBind", "goldStatue", "chainHook", "shadowGeyser"] as const) assert.ok(Math.abs(SPECIAL_SCENES[id].cast * 1000 - mark(id, "contact")) <= FRAME_MS / 2, `${id}: Effekt beginnt mit dem Kontakt`);
  assert.ok(Math.abs(SPECIAL_SCENES.shadowGeyser.hit * 1000 - mark("shadowGeyser", "pull")) <= FRAME_MS / 2, "Schattenfontäne: Säule mit dem Hochreißen");
  assert.ok(Math.abs(SPECIAL_SCENES.portKick.hidden![0] * 1000 - mark("portKick", "vanish")) <= FRAME_MS / 2 && SPECIAL_SCENES.portKick.hidden![1] * 1000 >= MOVES.sPort.port, "Schattensprung: verschwindet eingerollt, kommt mit den Regeln wieder");
  assert.ok(SPECIAL_SCENES.goldDive.hit * 1000 >= MOVES.gDive.hits[0].from && SPECIAL_SCENES.goldDive.hit < SPECIAL_SCENES.goldDive.lands!, "Goldsturz: trifft im Fall");
  const moveOf: Record<string, keyof typeof MOVES> = { ...BORROWED, ...ULTI_SCENES, statueFinish: "fatality", shadowMaw: "fatality" };
  for (const [id, scene] of Object.entries(SPECIAL_SCENES)) assert.ok(scene.length > scene.end && scene.length * 1000 >= (id in SUPERS ? FORMER_SUPERS[SUPERS[id as keyof typeof SUPERS]] : id in moveOf ? MOVES[moveOf[id]] : entry(id)).ms, `${id}: die Szene zeigt den ganzen Clip und das Ende des Effekts`);
  const hooked = SPECIAL_SCENES.chainHook.foe!; assert.ok(Math.abs(hooked.at + hooked.way(9)[0] - SHOTS.kette.pull) < 1e-9, "Schattenkette: zieht so nah heran wie die Regeln");

  checkBorrowed();

  // Every figure with a combat pack gets the stage-6 pack of its skeleton.
  assert.deepEqual([...new Set((Object.keys(RIGGED_SPECS) as FigureId[]).map(id => pilotFile(id, 6)!))].sort(), ["lab/combat-pilot6.kit.glb", "lab/combat-pilot6.max.glb"]);

  for (const rig of [
    { file: "lab/combat-pilot6.kit.glb", models: ["anims.glb", "body_m.glb", "body_f.glb"], figure: "rig_malik" as FigureId, bones: { lead: "hand_l", rear: "hand_r", leadFoot: "foot_l", rearFoot: "foot_r", head: "Head", hips: "pelvis" } },
    { file: "lab/combat-pilot6.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb", "lab/schmidt_forge.glb", "lab/wikinger_forge.glb", "lab/kroesus.glb"], figure: "rig_max" as FigureId, bones: { lead: "HandL", rear: "HandR", leadFoot: "FootL", rearFoot: "FootR", head: "Head", hips: "Hips" } }
  ]) {
    const pack = await glb(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [...ENTRIES.map(e => e.id), ...catalog.support]);
    checkBindings(rig.file, pack.animations, new Map(await Promise.all(rig.models.map(async m => [m, await nodeNames(m)] as const))));
    for (const e of ENTRIES) assert.ok(Math.abs(pack.animations.find(c => c.name === e.id)!.duration - e.ms / 1000) <= FRAME / 2 + .001, `${rig.file} / ${e.id}: Dauer`);

    const made = await glb(rig.models[0]), mixer = new T.AnimationMixer(made.scene);
    const fig = await nodeFigure(rig.figure), skin = new MeasuredBody(fig.group, 24);
    const keys = Object.keys(rig.bones) as (keyof typeof rig.bones)[];
    let points = bodyPoints(fig.group);
    const play = async (tier: PilotTier, id: string) => {
      const clip = await nodeClip(pilotFile(rig.figure, tier)!, id, rig.figure), frames = [];
      fig.preview(clip);
      for (let f = 0; f <= Math.round(clip.duration / FRAME); f++) {
        fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration);
        skin.pose(); points = bodyPoints(fig.group, points);
        const wrist = fig.group.getObjectByName(rig.bones.rear)!.getWorldPosition(new T.Vector3()), foot = fig.group.getObjectByName(rig.bones.leadFoot)!.getWorldPosition(new T.Vector3());
        // Lowest skin of the body and of the rear hand (within its length of the wrist, not the front foot beside it).
        let low = Infinity, palm = Infinity;
        for (let i = 0; i < points.count; i++) {
          const [x, y, z] = points.pos.slice(i * 3, i * 3 + 3);
          low = Math.min(low, y);
          if (z > wrist.z - .08 && Math.abs(x - foot.x) > .09 && Math.hypot(x - wrist.x, y - wrist.y, z - wrist.z) < .24) palm = Math.min(palm, y);
        }
        frames.push({ ...Object.fromEntries(keys.map(k => [k, fig.group.getObjectByName(rig.bones[k])!.getWorldPosition(new T.Vector3())])) as Record<keyof typeof rig.bones, T.Vector3>,
          low, palm, deep: Math.max(0, ...selfOverlap(skin).filter(o => o.b === "torso" || o.b === "head").map(o => o.depth)) });
      }
      return frames;
    };
    type Pose = Awaited<ReturnType<typeof play>>[number];
    const guard = (await play(6, "fightIdle"))[0], height = guard.head.y, stomp = (await play(2, "stomp"))[0];
    const gap = (a: Pose, b: Pose) => Math.max(...keys.map(k => a[k].distanceTo(b[k]))) / height;
    const clips: Record<string, Pose[]> = {};
    for (const e of ENTRIES) clips[e.id] = await play(6, e.id);
    const at = (id: string, kind: string) => clips[id][Math.round(mark(id, kind) / FRAME_MS)];

    for (const e of ENTRIES) {
      const frames = clips[e.id], end = frames.at(-1)!;
      assert.ok(gap(frames[0], e.start === "GUARD" ? guard : stomp) < .012, `${rig.file} / ${e.id}: Start ${e.start} ${gap(frames[0], e.start === "GUARD" ? guard : stomp).toFixed(3)}`);
      assert.ok(gap(end, e.end === "GUARD" ? guard : at(e.id, "contact")) < .012, `${rig.file} / ${e.id}: Ende ${e.end}`);
      const deepest = Math.max(...frames.map(f => f.deep)), sunk = Math.max(...frames.map(f => guard.low - f.low));
      if (process.env.PILOT_DEBUG) console.log(rig.file, e.id, "im Rumpf", (deepest * 100).toFixed(1), "cm, im Boden", (sunk * 100).toFixed(1), "cm");
      assert.ok(deepest <= TOUCH, `${rig.file} / ${e.id}: ${(deepest * 100).toFixed(1)} cm im Rumpf`);
      assert.ok(sunk <= FLOOR, `${rig.file} / ${e.id}: ${(sunk * 100).toFixed(1)} cm im Boden`);
      // From the contact to the recovery the front foot carries the weight: it does not move on the skeleton the clips are
      // made for (other proportions shift it by some centimetres, as in every older clip).
      if (e.start === "GUARD" && e.markers.contact) {
        const clip = pack.animations.find(c => c.name === e.id)!, foot: T.Vector3[] = [], action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
        mixer.stopAllAction(); action.clampWhenFinished = true; action.play();
        for (let f = Math.round(mark(e.id, "contact") / FRAME_MS); f <= Math.round(mark(e.id, "recovery") / FRAME_MS); f++) { mixer.setTime(f * FRAME); made.scene.updateMatrixWorld(true); foot.push(made.scene.getObjectByName(rig.bones.leadFoot)!.getWorldPosition(new T.Vector3())); }
        const slip = Math.max(...foot.map(p => p.distanceTo(foot[0])));
        assert.ok(slip < .01, `${rig.file} / ${e.id}: Standfuß gleitet ${(slip * 100).toFixed(1)} cm`);
      }
    }

    // Where the rules let the shot start, or where the blow is measured: heights and reach on their scale.
    const scale = GAME_HEIGHT / height, seen = {
      bind: at("goldBind", "contact").rear.y * scale, bindReach: (at("goldBind", "contact").rear.z - at("goldBind", "contact").hips.z) / height,
      hook: at("chainHook", "contact").rear.y * scale, hookReach: (at("chainHook", "contact").rear.z - at("chainHook", "contact").hips.z) / height,
      haul: (at("chainHook", "contact").rear.z - at("chainHook", "pull").rear.z) / height,
      statueLow: Math.max(at("goldStatue", "contact").lead.y, at("goldStatue", "contact").rear.y) / height, statueHigh: (Math.min(at("goldStatue", "peak").lead.y, at("goldStatue", "peak").rear.y) - at("goldStatue", "peak").head.y) / height,
      palm: at("shadowGeyser", "contact").palm - guard.low, rip: (at("shadowGeyser", "pull").rear.y - at("shadowGeyser", "pull").head.y) / height,
      dive: (at("goldDive", "contact").rear.z - at("goldDive", "contact").hips.z) / height, diveDown: (at("goldDive", "contact").hips.y - at("goldDive", "contact").rear.y) / height, diveLegs: (at("goldDive", "contact").leadFoot.z - at("goldDive", "contact").hips.z) / height,
      fold: (at("portKick", "anticipation").head.y - at("portKick", "vanish").head.y) / height, heel: (at("portKick", "contact").leadFoot.y - at("portKick", "contact").rearFoot.y) / height
    };
    // Dash and evade step: a long, low stride with the body leading it, in opposite directions.
    const dash = at("dashStep", "follow"), back = at("backStep", "follow"), span = (f: Pose) => (f.leadFoot.z - f.rearFoot.z) / height;
    const steps = { dash: span(dash) - span(guard), back: span(back) - span(guard), forward: (dash.head.z - guard.head.z) / height, away: (back.head.z - guard.head.z) / height, low: (dash.head.y - guard.head.y) / height };
    if (process.env.PILOT_DEBUG) console.log(rig.file, JSON.stringify(steps));
    assert.ok(steps.dash > .1 && steps.back > .1, `${rig.file}: weiter Schritt (${steps.dash.toFixed(2)}, ${steps.back.toFixed(2)})`);
    assert.ok(steps.forward > .1 && steps.low < -.03, `${rig.file}: Vorstoß mit dem Oberkörper voran und tief (${steps.forward.toFixed(2)}, ${steps.low.toFixed(2)})`);
    assert.ok(steps.away < -.1, `${rig.file}: Ausweichschritt mit dem Kopf weg vom Gegner (${steps.away.toFixed(2)})`);
    if (process.env.PILOT_DEBUG) console.log(rig.file, JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, +v.toFixed(2)]))));
    assert.ok(Math.abs(seen.bind - SHOTS.bann.y) < .25 && seen.bindReach > .4, `${rig.file}: Goldbann verlässt die Hand vor dem Körper auf Geschosshöhe`);
    assert.ok(Math.abs(seen.hook - SHOTS.kette.y) < .25 && seen.hookReach > .4, `${rig.file}: Schattenkette verlässt die Hand vor dem Körper auf Geschosshöhe`);
    assert.ok(seen.haul > .6, `${rig.file}: Schattenkette reißt die Faust zurück (${seen.haul.toFixed(2)})`);
    assert.ok(seen.statueLow < .4 && seen.statueHigh > .05, `${rig.file}: Goldstatue vom Boden bis über den Kopf (${seen.statueLow.toFixed(2)}, ${seen.statueHigh.toFixed(2)})`);
    assert.ok(seen.palm < .05 && seen.rip > .1, `${rig.file}: Schattenfontäne mit der Hand am Boden, dann über den Kopf (${seen.palm.toFixed(2)}, ${seen.rip.toFixed(2)})`);
    assert.ok(seen.dive > .5 && seen.diveDown > .2 && seen.diveLegs < -.2, `${rig.file}: Goldsturz mit der Faust voran nach unten, Beine dahinter`);
    assert.ok(seen.fold > .1 && seen.heel > .25, `${rig.file}: Schattensprung eingerollt, dann eine Ferse nach unten`);
    fig.dispose();
  }
  console.log(`Kampf-Pilot Stufe 6: ${ENTRIES.length} Clips je Skelett, Bindungen, Übergangsposen, Marken und Längen gegen die Regeln, Startpunkte, Silhouetten, Standfuß, Boden und Rumpf, dazu ${Object.keys(SPECIAL_SCENES).length} Szenen geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot6();

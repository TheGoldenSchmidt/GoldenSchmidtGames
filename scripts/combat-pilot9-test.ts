/**
 * Kampfanimationen-Pilot, Stufe 9 (public/models/lab/combat-pilot9.*.glb, src/figures/combatPilot9.json): the gallows of
 * the Schattenklan and the molten gold of the Goldene Garde. Catalogue, bindings on every rig, transition poses, the order
 * of the scenes; on pairs of every build: weapon on its goal at each blow, noose at the neck, feet off the ground, bodies
 * that come apart without losing skin, floor, and a timeline that shows the same on the way back.
 * Run alone with `npx tsx scripts/combat-pilot9-test.ts` (`… rig_malik:rig_max` one pair); party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog from "../src/figures/combatPilot9.json";
import { Body } from "../src/three/bodySolver";
import { pilotFile } from "../src/three/combatPilot";
import { PIECES, dismember, type Piece } from "../src/three/dismember";
import { find } from "../src/three/fatality";
import { createFinish, planFinish, type FinishSpec } from "../src/three/finishers";
import { CLUB, HAMMER, heldWeapon } from "../src/three/gore";
import { pairFit } from "../src/three/pairFit";
import type { FigureId } from "../src/three/riggedFigure";
import { checkBindings, checkMarks, glb, nodeNames } from "./combat-pilot5-test";
import { nodeClip, nodeFigure } from "./figure-kit";

const SCENES = catalog.scenes as unknown as FinishSpec[], FRAME = 1 / catalog.fps, FRAME_MS = 1000 * FRAME;
const entry = (id: string) => catalog.clips.find(e => e.id === id)!;
const ORDER: Record<string, string[]> = { gallows: ["rise", "stand", "noose", "hoist", "sink", "emerge", "club", "burst", "end"], goldPour: ["knees", "forge", "tilt", "pour", "empty", "toss", "still", "crack", "call", "burst", "stomp", "end"] };
/** Slim, wide, caped and glowing figures, each as winner and as loser. */
const PAIRS = ["rig_malik:rig_max", "rig_max:rig_kiki_komet", "lab_lil_forge:lab_schmidt_forge", "rig_sonnenschmied:lab_kroesus"];
/** The weapon's head at the blow from where it should strike (m); the noose from the neck; skin and folds of a cape below the floor. */
const REACH = .10, NOOSE = .02, FLOOR = .025;

/** Effects paint their textures on a canvas; Node has none, and only the shapes are measured here. */
function withoutPaint() {
  const paint: unknown = new Proxy(() => paint, { get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === "getImageData" || key === "createImageData" ? (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h) }) : paint, set: () => true, apply: () => paint });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => paint }) };
}

async function checkPair(winner: FigureId, loser: FigureId) {
  for (const spec of SCENES) for (const calm of [false, true]) {
    if (calm && winner !== "rig_malik") continue;
    const name = `${winner} gegen ${loser}, ${spec.name}${calm ? " (reduziert)" : ""}`, sec = (k: string) => spec.moments[k] / 1000, blows = spec.blows.map(ms => ms / 1000);
    const [a, b] = [await nodeFigure(winner), await nodeFigure(loser)], clips = [await nodeClip(pilotFile(winner, 9)!, spec.attacker, winner), await nodeClip(pilotFile(loser, 9)!, spec.victim, loser)];
    const sides = [{ fig: a, path: entry(spec.attacker).path, z: 0, to: 1 }, { fig: b, path: entry(spec.victim).path, z: spec.distance, to: -1 }], length = clips[0].duration, world = new T.Scene();
    b.group.rotation.y = Math.PI; sides.forEach((s, i) => { s.fig.preview(clips[i]); world.add(s.fig.group); });
    const bodies = sides.map(s => Body.of(s.fig.group)!), way = (path: number[][], t: number, k: number) => { const f = Math.min(path.length - 1, Math.max(0, t / FRAME)), i = Math.floor(f), p = path[i][k]; return p + (path[Math.min(path.length - 1, i + 1)][k] - p) * (f - i); };
    let fit = (_: number) => 0, plan: ReturnType<typeof planFinish> | undefined;
    // As the stage does it (combatPilot.ts): clips and ways first, then who hangs where.
    const sample = (t: number) => {
      sides.forEach((s, i) => { bodies[i].restore(); s.fig.group.position.set(0, way(s.path, t, 1), s.z + s.to * way(s.path, t, 0) + (i ? 0 : plan ? plan.way(t, fit(t)) : fit(t))); s.fig.pose(0, Math.min(t, clips[i].duration - 1e-4) / clips[i].duration); });
      plan?.place(t); world.updateMatrixWorld(true);
    };
    if (spec.contacts.length) { let shift = 0; fit = () => shift; const found = pairFit(bodies[0], bodies[1], new T.Vector3(0, 0, 1), length, spec.contacts, (t, by) => { shift = by; sample(t); bodies.forEach(x => x.read()); }); fit = found.at; }
    plan = planFinish(spec, { id: winner, group: a.group }, { id: loser, group: b.group }, sample, calm); plan.fit();
    const place = (o: T.Object3D) => o.getWorldPosition(new T.Vector3()), soles = [["LeftFoot", "foot_l", "FootL"], ["RightFoot", "foot_r", "FootR"]].map(n => find(b.group, ...n)!);

    // Every swing ends where it should: the head of the weapon lies on its goal at the blow.
    const tool = spec.id === "gallows" ? CLUB : HAMMER, swing = heldWeapon(a.group, new T.Object3D(), spec.weapon, tool, plan.goals), misses = plan.goals.map(g => { sample(g.t); return swing(g.t).distanceTo(g.goal); });
    if (process.env.PILOT_DEBUG) console.log(name, "Waffe neben dem Ziel", misses.map(v => +v.toFixed(3)));
    assert.equal(plan.goals.length, spec.id === "gallows" ? 4 : 2, name);
    assert.ok(misses.every(v => v < REACH), `${name}: Schlag trifft nicht (${misses.map(v => (v * 100).toFixed(0))} cm)`);
    if (plan.rope) {
      const { rope } = plan, at = new T.Vector3(), lifts: number[] = [], off: number[] = [], angles: number[] = [];
      for (let t = sec("hoist") + .2; t < sec("burst"); t += FRAME) {
        sample(t); angles.push(Math.abs(rope.angle(t)));
        if (t > sec("sink")) { off.push(rope.at(t, at).distanceTo(rope.neck)); lifts.push(Math.min(...soles.map(s => place(s).y))); }
      }
      if (process.env.PILOT_DEBUG) console.log(name, "Schlinge", Math.max(...off).toFixed(3), "Füße ab", Math.min(...lifts).toFixed(2), "Ausschlag", (Math.max(...angles) * 57.3).toFixed(0));
      assert.ok(Math.max(...off) < NOOSE, `${name}: Schlinge ${(Math.max(...off) * 100).toFixed(1)} cm neben dem Hals`);
      assert.ok(Math.min(...lifts) > .15, `${name}: Füße hängen nur ${(Math.min(...lifts) * 100).toFixed(0)} cm über dem Boden`);
      // Each blow swings the body further than the one before, the last one as far as it goes.
      const peaks = blows.map((t, i) => { let most = 0; for (let x = t; x < (blows[i + 1] ?? length); x += FRAME) most = Math.max(most, rope.angle(x)); return most; });
      assert.ok(peaks.every((p, i) => i === 0 || p > peaks[i - 1]), `${name}: jeder Schlag stärker (${peaks.map(p => (p * 57.3).toFixed(0))}°)`);
    }

    // Nothing of the body gets lost: before the first cut all of its skin, after the last one all of it in pieces.
    const skins: T.Mesh[] = []; b.group.traverse(o => { const m = o as T.Mesh; if (m.isMesh && m.visible) skins.push(m); });
    const count = (list: Iterable<T.Mesh>) => { let n = 0; for (const m of list) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; return n; };
    const whole = count(skins), at = [...new Set(spec.cuts.map(c => c.at))], piecesAt = (ms: number) => { const named = spec.cuts.filter(c => c.at === ms).flatMap(c => c.parts); return named.includes("rest") ? PIECES.filter(p => !spec.cuts.some(c => c.at < ms && c.parts.includes(p))) : named as Piece[]; };
    assert.deepEqual(at.flatMap(piecesAt).sort(), [...PIECES].sort(), `${name}: jedes Teil fällt genau einmal`);
    const apart = dismember(b.group, at.map(ms => ({ at: ms / 1000, pieces: piecesAt(ms) })), sample, { glow: undefined } as never);
    assert.deepEqual(apart.fragments.map(f => f.piece).sort(), [...PIECES].sort(), `${name}: elf Teile`);
    apart.set(0); assert.equal(count(skins.filter(m => m.visible)), whole, `${name}: vor dem ersten Schlag ganz`);
    apart.set(length); assert.equal(count(skins.filter(m => m.visible && m.geometry.drawRange.count !== 0)), 0, `${name}: am Ende steht noch etwas vom Körper`);
    apart.dispose(); assert.equal(count(skins.filter(m => m.visible)), whole, `${name}: Figur danach wieder ganz`);

    // The drawn scene: numbers that are numbers, nothing under the floor at the end, the same picture on the way back.
    const effect = createFinish(world, spec, { id: winner, group: a.group }, { id: loser, group: b.group }, plan, sample, calm), eye = new T.Vector3(-6, 1.4, 1);
    const show = (t: number) => {
      sample(t); effect.update(t, eye); world.updateMatrixWorld(true); const seen: string[] = [], m = new T.Matrix4(); let low = Infinity;
      effect.object.traverseVisible(o => {
        const mesh = o as T.InstancedMesh; if (!mesh.isMesh) return; const e = mesh.isInstancedMesh ? Array.from(mesh.instanceMatrix.array.slice(0, 16 * mesh.count)) : mesh.matrixWorld.elements;
        assert.ok(Array.from(e).every(Number.isFinite), `${name}: ungültige Lage bei ${t.toFixed(2)} s in ${o.name || mesh.geometry.type}`);
        seen.push(`${seen.length}:${Array.from(e).reduce((s, v, i) => s + v * (i % 17 + 1), 0).toFixed(3)}`);
      });
      for (const f of effect.object.children.filter(c => c.userData.piece ?? /^Teil/.test(c.name))) low = Math.min(low, new T.Box3().setFromObject(f, true).min.y);
      return { seen: seen.join(" "), low, m };
    };
    const stops = [.3, sec("end") * .2, blows[0] + .1, blows[1] + .1, sec("burst") + .12, sec("burst") + .6, length - .02], there = stops.map(show), back = [...stops].reverse().map(show).reverse();
    stops.forEach((t, i) => assert.equal(back[i].seen, there[i].seen, `${name}: rückwärts anders bei ${t.toFixed(2)} s`));
    assert.ok(there.at(-1)!.low > -FLOOR || there.at(-1)!.low === Infinity, `${name}: Teile ${(there.at(-1)!.low * 100).toFixed(1)} cm im Boden`);
    if (process.env.PILOT_DEBUG) console.log(name, "Formen", there.map(x => x.seen.split(" ").length).join("/"), "tiefste Stelle", there.at(-1)!.low.toFixed(3));
    effect.dispose(); assert.ok(!world.children.includes(effect.object), `${name}: Szene aufgeräumt`);
    sample(0); assert.equal(count(skins.filter(m => m.visible)), whole, `${name}: Figur nach der Szene wieder ganz`);
  }
}

export async function checkCombatPilot9() {
  const ids = catalog.clips.map(e => e.id);
  assert.deepEqual(ids, ["gallowsStrike", "gallowsVictim", "pourStrike", "pourVictim"]);
  checkMarks(catalog.clips as never, catalog.categories);
  const taken = new Set((await Promise.all(["combat.kit.glb", "combat.max.glb", ...["", 2, 3, 4, 5, 6, 7, 8].map(n => `lab/combat-pilot${n}.kit.glb`)].map(glb))).flatMap(p => p.animations.map(c => c.name)));
  assert.deepEqual(ids.filter(id => taken.has(id)), [], "Kennung schon vergeben");

  assert.deepEqual(SCENES.map(s => s.id), ["gallows", "goldPour"]);
  for (const s of SCENES) {
    const [winner, loser] = [entry(s.attacker), entry(s.victim)], times = ORDER[s.id].map(k => s.moments[k]);
    assert.deepEqual(Object.keys(s.moments), ORDER[s.id]); assert.ok(times.every((t, i) => i === 0 || t > times[i - 1]), `${s.name}: Reihenfolge`);
    assert.equal(winner.ms, loser.ms); assert.equal(s.moments.end, winner.ms, `${s.name}: gleiche Länge`);
    for (const e of [winner, loser]) assert.equal(e.path.length, Math.round(e.ms / FRAME_MS) + 1, `${e.id}: ein Wegpunkt je Bild`);
    // The marks of the clip are the blows of the scene, and what comes off comes off with a blow.
    const contacts = [winner.markers.contact].flat().map(m => m!.ms);
    assert.ok(s.blows.every(ms => contacts.includes(ms)), `${s.name}: Schläge ${s.blows} im Clip ${contacts}`);
    assert.ok(s.cuts.every(c => s.blows.includes(c.at)) && s.cuts.at(-1)!.at === s.moments.burst && s.cuts.at(-1)!.parts.includes("rest"), `${s.name}: Teile fallen mit einem Schlag`);
    const { keys, both } = s.weapon; assert.ok(keys.every((k, i) => i === 0 || k[0] > keys[i - 1][0]) && both.every(([on, off]) => on < off), `${s.name}: Waffe`);
  }
  // Seen from the side the gallows stands behind the loser, a piñata: hoisted first, then four blows until it bursts.
  const [gallows, pour] = SCENES;
  assert.equal(gallows.blows.length, 4); assert.ok(gallows.moments.club < gallows.blows[0] && gallows.blows[3] === gallows.moments.burst);
  assert.ok(pour.blows[0] > pour.moments.crack && pour.blows[1] === pour.moments.burst && pour.blows[2] === pour.moments.stomp, "Erst erstarrt, dann zerschlagen, dann zertreten");

  for (const rig of [
    { file: "lab/combat-pilot9.kit.glb", models: ["anims.glb", "body_m.glb", "body_f.glb"], figure: "rig_malik" as FigureId, bones: ["hand_l", "hand_r", "foot_l", "foot_r", "Head", "pelvis"] },
    { file: "lab/combat-pilot9.max.glb", models: ["max_hornhelm.glb", "TheGoldenSchmidt_Sonnenschmied_Mobile.glb", "lab/schmidt_forge.glb", "lab/wikinger_forge.glb", "lab/lil_forge.glb", "lab/kroesus.glb", "lab/goldie_forge.glb"], figure: "rig_max" as FigureId, bones: ["HandL", "HandR", "FootL", "FootR", "Head", "Hips"] }
  ]) {
    assert.equal(pilotFile(rig.figure, 9), rig.file);
    const pack = await glb(rig.file);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), [...ids, ...catalog.support]);
    checkBindings(rig.file, pack.animations, new Map(await Promise.all(rig.models.map(async m => [m, await nodeNames(m)] as const))));
    const fig = await nodeFigure(rig.figure), pose = async (id: string, u: number) => { fig.preview(await nodeClip(rig.file, id, rig.figure)); fig.pose(0, u); fig.group.updateMatrixWorld(true); return { bones: rig.bones.map(n => fig.group.getObjectByName(n)!.getWorldPosition(new T.Vector3())), low: new T.Box3().setFromObject(fig.group, true).min.y }; };
    const guard = await pose("fightIdle", 0), height = guard.bones[4].y;
    for (const e of catalog.clips) {
      assert.ok(Math.abs(pack.animations.find(c => c.name === e.id)!.duration - e.ms / 1000) <= FRAME / 2 + .001, `${rig.file} / ${e.id}: Dauer`);
      if (e.start === "GUARD") { const first = await pose(e.id, 0), off = Math.max(...first.bones.map((p, i) => p.distanceTo(guard.bones[i]))) / height; assert.ok(off < .012, `${rig.file} / ${e.id}: Start GUARD ${off.toFixed(3)}`); }
    }
    // The winner stands on the floor all the time, on his own feet and knees.
    for (const id of SCENES.map(s => s.attacker)) for (let f = 0; f <= 1; f += .02) { const { low } = await pose(id, Math.min(f, .9999)); assert.ok(guard.low - low < FLOOR, `${rig.file} / ${id} bei ${f.toFixed(2)}: ${((guard.low - low) * 100).toFixed(1)} cm im Boden`); }
  }

  withoutPaint();
  const only = process.argv.slice(2).filter(a => a.includes(":")), pairs = only.length ? only : PAIRS;
  for (const p of pairs) { const [w, l] = p.split(":") as FigureId[]; await checkPair(w, l); }
  console.log(`Kampfanimationen Stufe 9: ${ids.length} Clips auf Kit- und Max-Skelett, „Galgen“ und „Goldene Statue“ mit ${pairs.length} Paaren geprüft (Schläge, Schlinge, Zerlegen, Boden, Zeitachse).`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCombatPilot9();

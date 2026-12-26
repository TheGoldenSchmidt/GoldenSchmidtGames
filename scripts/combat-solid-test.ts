/**
 * No body stands in itself or in the other one: every pilot clip on figures of every build, the fatality on several
 * pairs, measured on the real triangles (body-overlap.ts) after the solver (src/three/bodySolver.ts, pairFit.ts).
 * PILOT_DEBUG=1 prints the worst places; `npx tsx scripts/combat-solid-test.ts rig_max` checks one figure,
 * `… rig_max:rig_malik` one pair, `… rig_max+rig_malik` the throws of stage 5, `… lab_mili@` the pack the games
 * play on that figure, as it is: without the solver, its corrections are baked in (scripts/assets/solid-clips.ts). party-characters-test runs all of it with test:rules.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { availableParallelism } from "node:os";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import catalog1 from "../src/figures/combatPilot.json";
import catalog2 from "../src/figures/combatPilot2.json";
import catalog3 from "../src/figures/combatPilot3.json";
import catalog4 from "../src/figures/combatPilot4.json";
import catalog5 from "../src/figures/combatPilot5.json";
import catalog6 from "../src/figures/combatPilot6.json";
import catalog7 from "../src/figures/combatPilot7.json";
import catalog8 from "../src/figures/combatPilot8.json";
import catalog9 from "../src/figures/combatPilot9.json";
import { Body, solveTrack } from "../src/three/bodySolver";
import { FEET, gripScene, pilotFile, withFist, type GripSpec, type PilotTier } from "../src/three/combatPilot";
import type { PairSpec } from "../src/three/fatality";
import { gripAim, pairAim, pairFit } from "../src/three/pairFit";
import { BROAD_PACKS, MILI_PACK, withTracks } from "../src/three/animationStyles";
import { FIGURE_SPECS, type FigureId } from "../src/three/riggedFigure";
import { MeasuredBody, pairOverlap, selfOverlap } from "./body-overlap";
import { nodeClip, nodeFigure } from "./figure-kit";

/** Slim, small, wide, caped, and the drafts with armour and cloak. */
const FIGURES = ["rig_malik", "rig_kiki_komet", "rig_max", "rig_sonnenschmied", "lab_schmidt_forge", "lab_kroesus"];
const PAIRS = ["lab_schmidt_forge:lab_kroesus", "rig_malik:rig_max", "rig_max:rig_malik", "rig_sonnenschmied:rig_kiki_komet", "lab_kroesus:lab_lil_forge", "rig_max:rig_mc_goldie", "rig_malik:rig_lil_schmidt"];
/** Thrower and thrown: the figures of the games' throws, broad on broad, small on tall. */
const GRIPS = ["lab_schmidt_forge+lab_kroesus", "rig_sonnenschmied+rig_max", "rig_kiki_komet+rig_malik"];
/** The figures the baked game packs are made for (build-fight-anims.mjs, build-mili-fight.mjs, build-broad-fight.mjs). */
const PACKS = ["rig_malik@", "rig_max@", "lab_schmidt_forge@", "lab_max_forge@", "lab_kroesus@", "lab_goldie_forge@", "lab_lil_forge@", "lab_mili@", ...Object.keys(BROAD_PACKS).map(id => `${id}@`)];
/** Skin may touch skin: this deep (m) counts as touching, `DEEPEST` never happens, `SHARE` of the frames may lie between. */
const TOUCH = .012, DEEPEST = .035, SHARE = .03;
/** A hand moves by the solver at most this much further per half frame (m) than the clip moves it. */
const JERK = .12, FPS = 30;
const debug = Boolean(process.env.PILOT_DEBUG);
interface Entry { id: string; loop?: boolean; path?: number[][] }

async function figure(id: FigureId) {
  const fig = await nodeFigure(id), body = Body.of(fig.group)!, skin = new MeasuredBody(fig.group, 32);
  let frames = 0, touching = 0, deepest = { depth: 0, at: "" }, raw = 0;
  for (const [tier, entries] of [[1, catalog1.clips], [2, catalog2.clips], [3, catalog3.clips], [4, catalog4.clips], [5, catalog5.clips], [6, catalog6.clips], [7, catalog7.clips], [8, catalog8.clips], [9, catalog9.clips]] as [PilotTier, Entry[]][]) for (const e of entries) {
    const clip = await nodeClip(pilotFile(id, tier)!, e.id, id), d = clip.duration, pose = (t: number) => { body.restore(); fig.pose(0, Math.min(t, d - 1e-4) / d); };
    body.restore(); fig.preview(clip);
    const track = solveTrack([body], d, Boolean(e.loop), pose), ends = () => body.limbs.flatMap(l => [l.pose[1].clone(), l.pose[2].clone()]);
    let before: { clip: T.Vector3[]; now: T.Vector3[] } | undefined;
    for (let f = 0; f <= d * FPS; f += .5) {
      pose(f / FPS); track.apply(Math.min(f / FPS, d - 1e-4));
      const now = ends(), was = body.limbs.flatMap(l => [l.clip[0].clone(), l.clip[1].clone()]);
      if (before) now.forEach((p, i) => {
        const way = p.clone().sub(was[i]).distanceTo(before!.now[i].clone().sub(before!.clip[i])), own = was[i].distanceTo(before!.clip[i]);
        assert.ok(way < JERK + own, `${id} ${e.id} Bild ${f}: Korrektur springt um ${(way * 100).toFixed(1)} cm`);
      });
      before = { clip: was, now };
      if (f % 3) continue;
      skin.pose(); frames++;
      const worst = selfOverlap(skin).reduce((a, b) => b.depth > a.depth ? b : a, { a: "", b: "", depth: 0 });
      if (worst.depth > TOUCH) { touching++; if (debug) console.log(`${id} ${e.id}@${f} ${worst.a} in ${worst.b} ${(worst.depth * 100).toFixed(1)} cm`); }
      if (worst.depth > deepest.depth) deepest = { depth: worst.depth, at: `${e.id}@${f} ${worst.a} in ${worst.b}` };
    }
    raw = Math.max(raw, track.most);
  }
  console.log(`${id}: ${touching} von ${frames} Bildern über ${TOUCH * 100} cm, tiefste Stelle ${(deepest.depth * 100).toFixed(1)} cm ${deepest.at}`);
  assert.ok(deepest.depth < DEEPEST, `${id}: ${deepest.at} ${(deepest.depth * 100).toFixed(1)} cm im eigenen Körper`);
  assert.ok(touching <= frames * SHARE, `${id}: ${touching} von ${frames} Bildern mit Überschneidung`);
}

/** Every clip of the pack the games play on this figure. */
async function gamePack(id: FigureId) {
  const file = id === "lab_mili" ? `public/models/${MILI_PACK}` : `unity/GoldenSchmidtUnity/Assets/GSG/Models/${FIGURE_SPECS[id].kind === "own" ? "max_fight" : "fight_anims"}.glb`;
  const read = async (path: string) => (await new GLTFLoader().parseAsync(Uint8Array.from(await readFile(new URL(`../${path}`, import.meta.url))).buffer, "")).animations;
  const clips = BROAD_PACKS[id] ? withTracks(await read(file), await read(`public/models/${BROAD_PACKS[id]}`)) : await read(file);
  const fig = await nodeFigure(id), skin = new MeasuredBody(fig.group, 32);
  let deepest = { depth: 0, at: "" };
  for (const clip of clips) {
    fig.preview(withFist(id, clip));
    // Long clips every fourth frame, blows every second.
    for (let f = 0; f <= clip.duration * FPS; f += clip.duration > 1 ? 4 : 2) {
      fig.pose(0, Math.min(f / FPS, clip.duration - 1e-4) / (clip.duration || 1)); skin.pose();
      for (const o of selfOverlap(skin)) if (o.depth > deepest.depth) deepest = { depth: o.depth, at: `${clip.name}@${f} ${o.a} in ${o.b}` };
    }
  }
  console.log(`${id}, Spielpaket: ${clips.length} Clips, tiefste Stelle ${(deepest.depth * 100).toFixed(1)} cm ${deepest.at}`);
  assert.ok(deepest.depth < DEEPEST, `${id}, Spielpaket: ${deepest.at} ${(deepest.depth * 100).toFixed(1)} cm im eigenen Körper`);
}

/** Both figures of a fatality on one clock, placed as the stage does. */
async function pair(winner: FigureId, loser: FigureId) {
  for (const spec of catalog4.pairs as PairSpec[]) {
    const [a, b] = [await nodeFigure(winner), await nodeFigure(loser)], entry = (id: string) => (catalog4.clips as Entry[]).find(e => e.id === id)!;
    const sides = [{ fig: a, entry: entry(spec.attacker), z: 0, to: 1 }, { fig: b, entry: entry(spec.victim), z: spec.distance, to: -1 }], clips = await Promise.all([nodeClip(pilotFile(winner, 4)!, spec.attacker, winner), nodeClip(pilotFile(loser, 4)!, spec.victim, loser)]);
    const bodies = sides.map(s => Body.of(s.fig.group)!), skins = sides.map(s => new MeasuredBody(s.fig.group, 32)), length = clips[0].duration;
    b.group.rotation.y = Math.PI; sides.forEach((s, i) => s.fig.preview(clips[i]));
    let sink = 1, fit = (_: number) => 0;
    const way = (path: number[][], t: number, k: number) => { const f = Math.min(path.length - 1, t * FPS), i = Math.floor(f), p = path[i][k]; return p + (path[Math.min(path.length - 1, i + 1)][k] - p) * (f - i); };
    const pose = (t: number) => sides.forEach((s, i) => {
      bodies[i].restore(); const up = way(s.entry.path!, t, 1);
      s.fig.group.position.set(0, up < 0 ? up * sink : up, s.z + s.to * way(s.entry.path!, t, 0) + (i ? 0 : fit(t)));
      if (i) { if (t >= spec.headOff / 1000) bodies[1].gone.add("head"); else bodies[1].gone.delete("head"); }
      s.fig.pose(0, Math.min(t, clips[i].duration - 1e-4) / clips[i].duration);
    });
    pose((spec.holes.at(-1)! + 200) / 1000); b.group.updateWorldMatrix(true, true);
    sink = ((b.group.getObjectByName("Hips") ?? b.group.getObjectByName("pelvis"))!.getWorldPosition(new T.Vector3()).y - b.group.position.y) / spec.hipHeight;
    let shift = 0; fit = () => shift;
    const found = pairFit(bodies[0], bodies[1], new T.Vector3(0, 0, 1), length, spec.contacts, (t, by) => { shift = by; pose(t); bodies.forEach(x => x.read()); });
    fit = found.at; const track = solveTrack(bodies, length, false, pose, pairAim(bodies[0], bodies[1], spec.contacts));
    let frames = 0, touching = 0, deepest = { depth: 0, at: "" };
    for (let f = 0; f <= length * FPS; f += 1.5) {
      pose(f / FPS); track.apply(f / FPS); skins.forEach(s => s.pose()); frames++;
      const off = f / FPS >= spec.headOff / 1000, worst = pairOverlap(skins[0], skins[1]).filter(o => !(off && o.b === "head")).reduce((x, y) => y.depth > x.depth ? y : x, { a: "", b: "", depth: 0 });
      if (worst.depth > TOUCH) { touching++; if (debug) console.log(`${winner} gegen ${loser}@${f} ${worst.a} in ${worst.b} ${(worst.depth * 100).toFixed(1)} cm`); }
      if (worst.depth > deepest.depth) deepest = { depth: worst.depth, at: `Bild ${f} ${worst.a} in ${worst.b}` };
    }
    // The blows arrive: at each contact the hands that strike are at the part they strike.
    for (const c of spec.contacts) {
      pose(c.ms / 1000); track.apply(c.ms / 1000);
      const target = bodies[1].solids.get(c.part)!, near = Math.max(...bodies[0].limbs.filter(l => l.kind === "arm" && (c.hands === "both" || l.side === c.hands)).flatMap(l => l.probes.filter(p => p.s >= 2).map(p => target.depth(p.at))));
      if (debug) console.log(`${winner} gegen ${loser} ${c.ms} ms: Faust ${near < -.9 ? "fern" : `${(-near * 100).toFixed(1)} cm`} vor ${c.part}`);
      if (c.how === "touch") assert.ok(near > -.05, `${winner} gegen ${loser}: Schlag bei ${c.ms} ms trifft nicht`);
    }
    console.log(`${winner} gegen ${loser} (${spec.id}): ${touching} von ${frames} Bildern über ${TOUCH * 100} cm, tiefste Stelle ${(deepest.depth * 100).toFixed(1)} cm ${deepest.at}`);
    assert.ok(deepest.depth < DEEPEST, `${winner} gegen ${loser}: ${deepest.at} ${(deepest.depth * 100).toFixed(1)} cm ineinander`);
    assert.ok(touching <= frames * SHARE, `${winner} gegen ${loser}: ${touching} von ${frames} Bildern mit Überschneidung`);
  }
}

/** Thrower and thrown, placed as the stage does: hands on arms may touch, trunk and head of both stay apart. */
async function grip(thrower: FigureId, thrown: FigureId) {
  for (const spec of catalog5.pairs as GripSpec[]) {
    const [a, b] = [await nodeFigure(thrower), await nodeFigure(thrown)], clips = async (id: FigureId) => Promise.all(["fightIdle", "knockdown", spec.attacker, spec.victim].map(c => nodeClip(pilotFile(id, 5)!, c, id)));
    const scene = gripScene(spec, id => (catalog5.clips as Entry[]).find(e => e.id === id)!, { id: thrower, color: 0, clips: await clips(thrower) }, { id: thrown, color: 0, clips: await clips(thrown) });
    const figs = [a, b], bodies = figs.map(f => Body.of(f.group)!), skins = figs.map(f => new MeasuredBody(f.group, 32));
    b.group.rotation.y = Math.PI; figs.forEach((f, i) => f.preview(scene.figures[i].clip));
    const way = (path: number[][], t: number, k: number) => { const f = Math.min(path.length - 1, t * FPS), i = Math.floor(f), p = path[i][k]; return p + (path[Math.min(path.length - 1, i + 1)][k] - p) * (f - i); };
    let shift = 0;
    const pose = (t: number) => scene.figures.forEach((f, i) => {
      bodies[i].restore(); const local = Math.min(t, f.clip.duration - 1e-4);
      figs[i].group.position.set(0, f.path ? way(f.path, local, 1) : 0, (f.z ?? 0) + (f.path ? (f.facing ?? 1) * way(f.path, local, 0) : 0) + (i ? 0 : shift)); figs[i].pose(0, local / f.clip.duration);
    });
    const from = spec.from / 1000, release = spec.release / 1000;
    const { need } = pairFit(bodies[0], bodies[1], new T.Vector3(0, 0, 1), from + FEET, [], (t, by) => { shift = by; pose(t); bodies.forEach(x => x.read()); });
    shift = -Math.max(...need.slice(Math.floor(from * 30)));
    const track = solveTrack(bodies, scene.length, false, pose, gripAim(bodies[0], bodies[1], from, release));
    let deepest = { depth: 0, at: "" };
    for (let f = 0; f <= (release + .1) * FPS; f++) {
      pose(f / FPS); track.apply(f / FPS); skins.forEach(s => s.pose());
      const worst = pairOverlap(skins[0], skins[1]).filter(o => ["torso", "head"].includes(o.a) && ["torso", "head"].includes(o.b)).reduce((x, y) => y.depth > x.depth ? y : x, { a: "", b: "", depth: 0 });
      if (debug && worst.depth > TOUCH) console.log(`${thrower} wirft ${thrown} ${spec.id}@${f} ${worst.a} in ${worst.b} ${(worst.depth * 100).toFixed(1)} cm`);
      if (worst.depth > deepest.depth) deepest = { depth: worst.depth, at: `Bild ${f} ${worst.a} in ${worst.b}` };
    }
    // The grip closes: both hands are at an upper arm (measured to its axis) or at the trunk.
    const line = new T.Line3(), near = new T.Vector3(), gap = (t: number) => {
      pose(t); track.apply(t);
      const [by, on] = bodies, arms = on.limbs.filter(l => l.kind === "arm"), torso = on.solids.get("torso")!;
      return Math.max(...by.limbs.filter(l => l.kind === "arm").map(l => Math.min(...l.probes.filter(p => p.s >= 2).map(p =>
        Math.min(-torso.depth(p.at), ...arms.map(a => line.set(a.now[0], a.now[1]).closestPointToPoint(p.at, true, near).distanceTo(p.at)))))));
    };
    if (debug) console.log(`${thrower} wirft ${thrown} ${spec.id} Hand: ${Array.from({ length: Math.round((release - from) * FPS) + 1 }, (_, f) => (gap(from + f / FPS) * 100).toFixed(0)).join(" ")} cm`);
    const hold = gap(from);
    console.log(`${thrower} wirft ${thrown} (${spec.id}): Griff ${(hold * 100).toFixed(0)} cm von der Armachse, Rumpf und Kopf höchstens ${(deepest.depth * 100).toFixed(1)} cm ineinander ${deepest.at}`);
    if (debug) continue;
    assert.ok(hold < .15, `${thrower} wirft ${thrown}: ${spec.id} greift ${(hold * 100).toFixed(0)} cm daneben`);
    assert.ok(deepest.depth < DEEPEST, `${thrower} wirft ${thrown}: ${spec.id} ${deepest.at} ${(deepest.depth * 100).toFixed(1)} cm ineinander`);
  }
}

/** All figures and pairs: one process each, as many at once as the machine has cores (at most four). */
export async function checkCombatSolid() {
  const jobs = [...FIGURES, ...PAIRS, ...GRIPS, ...PACKS], failed: string[] = [], self = fileURLToPath(import.meta.url);
  const worker = async () => { for (let next = jobs.shift(); next; next = jobs.shift()) { const name = next; await new Promise<void>(done => spawn(process.execPath, [...process.execArgv, self, name], { stdio: "inherit" }).on("close", code => { if (code) failed.push(name); done(); })); } };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
  assert.deepEqual(failed, [], "Überschneidungen");
  console.log("Feste Körper: kein Clip und kein Paar steckt in sich oder im anderen.");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b] = (process.argv[2]?.split(/[:+@]/) ?? []) as FigureId[];
  await (process.argv[2]?.endsWith("@") ? gamePack(a) : b ? (process.argv[2].includes("+") ? grip : pair)(a, b) : a ? figure(a) : checkCombatSolid());
}

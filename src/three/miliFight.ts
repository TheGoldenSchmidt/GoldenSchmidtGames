import * as T from "three";
import { GK, MOVES, type ShotKind } from "../../shared/matches/goldenKombat";
import { clips as SHARED } from "../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { flash, type Part } from "./specialParts";
import { BEHIND, CLOUD, FLAME, SMOKE, blaze, embers, puffs, type Puff } from "./fireEffects";
import { owner, randomFrom, type Effect } from "./impactEffects";
import { BEHIND_HER, fireHook, starFall, starLanding } from "./flameSpecials";
import { DIVE_FIRE, EMBER, ballBurst, ballPuffs, burst, course, createMiliEffects, type Make } from "./miliEffects";
import { MILI_SCENES, type MiliScene } from "./miliScene";

/**
 * The Hot Mili's fire inside a running match: the effects of her clips (miliEffects.ts) are measured once on her own
 * body and then set down wherever she fights. Until the blow the fire goes with her clip, afterwards it burns on in
 * place and in real time. Shots, the cloud around a head and burning opponents are short loops that follow something.
 */
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), F = 1 / 30;

/** Clips with fire of their own in a match; the teleport comes in two halves for its two places, the falling star with its landing. */
export const FIRE_CLIPS = ["fightIdle", "punch", "cross", "uppercut", "kickFront", "hook", "roundhouseKick", "fireBall", "sweep", "kickHigh", "hammerFist", "shoulder", "airPunch", "jumpKick", "throwPush", "gasThrow", "sunPulse", "fireLeap:out", "fireLeap:in", "goldDive", "fireHook", "fireStar", "fireStar:land", "superPunch", "meteorHammer", "cheer"] as const;
export type FireClip = typeof FIRE_CLIPS[number];
export const isFireClip = (id: string): id is FireClip => (FIRE_CLIPS as readonly string[]).includes(id);

const { rise, step: [, , runs], hits: [up] } = MOVES.fHaken, { dive } = MOVES.fDive, ms = (x: number) => x / 1000;
/** As far as anybody can fall (s); the star goes out where she lands. */
const STAR_FALL = .4;
/** The moments and the way of the two flames that travel with the body, from the rules. */
const FLYING: Readonly<Partial<Record<FireClip, Partial<MiliScene>>>> = {
  fireHook: (() => { const lift = ms(rise[0]), lands = lift + 2 * rise[1] / GK.gravity; return { cast: lift, hit: ms(up.from), end: ms(up.to), lands, way: (t: number): [number, number] => { const u = Math.min(lands, t) - lift; return [runs * Math.min(lands, t), u > 0 ? rise[1] * u - GK.gravity / 2 * u * u : 0]; } }; })(),
  fireStar: { cast: 0, hit: ms(MOVES.fDive.hits[0].from), end: STAR_FALL, lands: STAR_FALL, way: t => [dive[0] * t, dive[1] * t - GK.gravity / 2 * t * t] },
  "fireStar:land": { cast: 0, hit: 0, end: 0 }
};
/** What is still in the air when she strikes: the end of the tail, along the way she came. */
const struck: Make = stage => {
  const random = randomFrom(441), fall = V(0, dive[1] - GK.gravity * .2, dive[0]), wob = () => (random() - .5) * .34;
  const tail: Puff[] = Array.from({ length: 60 }, (_, i) => { const t = -.24 * i / 60; return { t, life: .16 + .16 * random(), at: V(wob(), .5 + wob(), wob()).addScaledVector(fall, t), v: fall.clone().normalize().multiplyScalar(-1.2 - 1.8 * random()), size: .22 + .13 * random(), rise: .05, heat: .9, long: 1.9, grow: .9 }; });
  return [puffs(stage, tail, BEHIND), ...starLanding(stage, 0, V(0, .05, 0)), blaze(stage, EMBER, (t, out) => { out.set(0, .5, 0); return course([[0, 2.1], [.5, 0]], t); })];
};
const MORE: Readonly<Record<string, Make>> = { fireHook, fireStar: starFall, "fireStar:land": struck };

function liveScene(id: FireClip): MiliScene {
  const flying = FLYING[id]; if (flying) return { ...MILI_SCENES[id.split(":")[0]], foe: undefined, live: true, ...flying };
  const own = MILI_SCENES[id.split(":")[0]]; if (own) return { ...own, foe: undefined, live: true };
  const c = (SHARED as { id: string; ms: number; peak?: number }[]).find(s => s.id === id)!, d = c.ms / 1000, cast = c.peak! * d;
  return { clip: d, cast, hit: cast, end: d, length: d, from: 0, to: 0, live: true };
}
/** From this moment of her clip (s) the fire runs in real time, no matter what she does. */
const freeAt = (id: FireClip, s: MiliScene) => id === "fireLeap:out" ? s.gone! - F : id === "throwPush" ? s.hit : id === "fireHook" ? s.hit + F : id === "fireStar" ? Infinity : s.cast;

export interface Place { x: number; y: number; /** Turn of the figure (rad). */ yaw: number; /** On the ground by the rules, whatever the picture between two states shows. */ stands: boolean }
interface Fire { id: FireClip; scene: MiliScene; anchor: T.Group; behind?: T.Object3D; effect: Effect; lights: T.PointLight[]; free: number; t: number; key?: string; running: boolean }
/** Lights leave the scene: their number would change with every blow, and every change rebuilds all shaders. */
function takeLights(root: T.Object3D) { const lights: T.PointLight[] = []; root.traverse(o => { if ((o as T.PointLight).isPointLight) lights.push(o as T.PointLight); }); lights.forEach(l => l.removeFromParent()); return lights; }

/** The two brightest fires light the scene. */
export function lightPool(parent: T.Object3D, count = 2) {
  const pool = Array.from({ length: count }, () => { const l = new T.PointLight(0xff7a1e, 0, 5, 1.6); parent.add(l); return l; }), wanted: { at: T.Vector3; power: number; color: T.Color }[] = [];
  return {
    /** `from`: the object the light belongs to; `front`: where the camera is on its x axis. */
    add(light: T.PointLight, from: T.Object3D, front: 1 | -1) { if (light.intensity > .02) { const at = light.position.clone(); if (front > 0) at.x += 1; wanted.push({ at: from.localToWorld(at), power: light.intensity, color: light.color }); } },
    show() { wanted.sort((a, b) => b.power - a.power); pool.forEach((l, i) => { const w = wanted[i]; l.intensity = w?.power ?? 0; if (w) { l.position.copy(w.at); l.color.copy(w.color); } }); wanted.length = 0; },
    dispose() { pool.forEach(l => { l.removeFromParent(); l.dispose(); }); }
  };
}
export type LightPool = ReturnType<typeof lightPool>;

const wayOf = (id: FireClip, scene: MiliScene) => id === "meteorHammer" || id in FLYING ? scene.way : undefined;

/** `pose` puts her clip at a moment (s) while her figure stands at the origin, looking along +Z. */
export function createMiliFire(parent: T.Object3D, figure: T.Object3D, pose: (clip: string, t: number) => void, calm: boolean) {
  const fires = new Map<FireClip, Fire>(), waiting: FireClip[] = [...FIRE_CLIPS];
  function build(id: FireClip): Fire {
    const scene = liveScene(id), clip = id.split(":")[0], anchor = new T.Group(); anchor.visible = false;
    const at = figure.position.clone(), turn = figure.rotation.clone(); figure.rotation.set(0, 0, 0);
    // Her way through the air is in the fire's tail as well; the anchor takes it off again.
    const way = wayOf(id, scene);
    const effect = createMiliEffects(anchor, [{ id, scene }], figure, undefined, t => { const [far, up] = way?.(t) ?? [0, 0]; figure.position.set(0, up, far); pose(clip, Math.min(scene.clip, Math.max(0, t))); figure.updateMatrixWorld(true); }, calm, MORE);
    figure.position.copy(at); figure.rotation.copy(turn);
    const fire: Fire = { id, scene, anchor, behind: anchor.getObjectByName(BEHIND_HER), effect, lights: takeLights(anchor), free: scene.loop ? Infinity : freeAt(id, scene), t: 0, running: false };
    fires.set(id, fire); parent.add(anchor); return fire;
  }
  return {
    /** Builds one more; false when all are there. */
    warm(): boolean { const next = waiting.shift(); if (!next) return false; if (!fires.has(next)) build(next); return true; },
    /** For compiling the shaders ahead: everything visible for one picture. */
    showAll(on: boolean) { for (const f of fires.values()) { f.anchor.visible = on; if (on) f.effect.update(f.free === Infinity ? .1 : f.scene.cast + .05); } },
    /** Everything out. */
    clear() { for (const f of fires.values()) { f.running = false; f.anchor.visible = false; f.key = undefined; } },
    /** `now`: what she does (`key` changes with every action), how far her clip is (s) and where she stands; `dt` seconds passed. */
    update(current: { id: FireClip; key: string; t: number }[], place: Place, dt: number, lights: LightPool, front: 1 | -1) {
      for (const c of current) { const fire = fires.get(c.id) ?? build(c.id); if (fire.key !== c.key) { fire.key = c.key; fire.running = true; fire.t = c.t; fire.anchor.userData.set = false; } }
      for (const fire of fires.values()) {
        if (!fire.running) { fire.anchor.visible = false; continue; }
        const c = current.find(x => x.id === fire.id && x.key === fire.key), { scene } = fire, loose = fire.t >= fire.free;
        if (fire.id === "fireStar" && !c) {
          fire.running = false; fire.anchor.visible = false;
          // She is down: the star strikes the ground. Knocked out of the air it only goes out.
          if (place.stands) { const land = fires.get("fireStar:land") ?? build("fireStar:land"); land.key = fire.key; land.running = true; land.t = 0; land.anchor.userData.set = false; }
          continue;
        }
        if (scene.loop) { if (!c) { fire.running = false; fire.anchor.visible = false; fire.key = undefined; continue; } fire.t = c.t; }
        else if (loose) fire.t += dt;
        else if (c) fire.t = Math.min(c.t, fire.free + .001);
        else { fire.running = false; fire.anchor.visible = false; continue; }
        // A dive burns until she lands.
        if (fire.id === "goldDive" && loose && !c && fire.t < DIVE_FIRE) fire.t = DIVE_FIRE;
        const follows = fire.id === "goldDive" ? Boolean(c) : !loose || !fire.anchor.userData.set;
        if (follows) {
          const [f, up] = wayOf(fire.id, scene)?.(fire.t) ?? [0, 0]; fire.anchor.userData.set = true;
          fire.anchor.position.set(place.x - Math.sin(place.yaw) * f, fire.id === "fireStar:land" ? 0 : Math.max(0, place.y - up), -Math.cos(place.yaw) * f); fire.anchor.rotation.y = place.yaw;
        }
        if (fire.t > fire.free + 2.6) { fire.running = false; fire.anchor.visible = false; continue; }
        if (fire.behind) fire.behind.scale.x = -front;
        fire.anchor.visible = true; fire.effect.update(fire.t); fire.anchor.updateMatrixWorld(true);
        for (const l of fire.lights) lights.add(l, fire.anchor, front);
      }
    },
    dispose() { for (const f of fires.values()) { f.effect.dispose(); f.anchor.removeFromParent(); f.lights.forEach(l => l.dispose()); } fires.clear(); }
  };
}
export type MiliFire = ReturnType<typeof createMiliFire>;

interface Loop { group: T.Group; parts: Part[]; own: ReturnType<typeof owner>; lights: T.PointLight[]; opacity(k: number): void }
function loopOf(parent: T.Object3D, calm: boolean, make: (stage: { own: ReturnType<typeof owner>; object: T.Group; calm: boolean }) => Part[]): Loop {
  const own = owner(), group = new T.Group(), parts = make({ own, object: group, calm }), lights = takeLights(group); group.visible = false; parent.add(group);
  const looks: { u: { value: number }; full: number }[] = []; group.traverse(o => { const u = ((o as T.Mesh).material as T.ShaderMaterial | undefined)?.uniforms?.uOpacity; if (u) looks.push({ u, full: u.value }); });
  return { group, parts, own, lights, opacity(k) { for (const l of looks) l.u.value = l.full * k; } };
}
const LOOP = .6, origin = (_t: number, out: T.Vector3) => out.set(0, 0, 0);
/** The ball flies along +Z; its tail stays behind. */
const ballLoop = (parent: T.Object3D, calm: boolean) => loopOf(parent, calm, stage => [puffs(stage, ballPuffs(origin, V(0, 0, -8), 0, LOOP, .2, 301), FLAME, LOOP), blaze(stage, 0xff7a1e, (_t, out) => { out.set(0, .1, 0); return 1.1; })]);
/** The poison cloud: many soft puffs that turn over each other. */
const cloudLoop = (parent: T.Object3D, calm: boolean) => loopOf(parent, calm, stage => {
  const random = randomFrom(311), wob = (k: number) => (random() - .5) * 2 * k, list: Puff[] = Array.from({ length: 64 }, (_, i) => { const a = random() * 6.283, h = random() * 2 - 1, r = .34 * random() ** .4; return { t: 1.2 * i / 64, life: .95 + .2 * random(), at: V(Math.cos(a) * r, h * .30, Math.sin(a) * r), v: V(wob(.25), .1 + wob(.2), wob(.3)), size: .22 + .1 * random(), grow: 1.35, rise: .06 }; });
  return [puffs(stage, list, CLOUD, 1.2), blaze(stage, 0x8ee02a, (_t, out) => { out.set(0, 0, 0); return .35; })];
});
/** What hangs around the head of whoever breathed it. */
const fogLoop = (parent: T.Object3D, calm: boolean) => loopOf(parent, calm, stage => {
  const random = randomFrom(321), wob = (k: number) => (random() - .5) * 2 * k; return [puffs(stage, Array.from({ length: 34 }, (_, i) => ({ t: .9 * i / 34, life: .8, at: V(wob(.17), wob(.13), wob(.17)), v: V(wob(.16), .1, wob(.16)), size: .10 + .05 * random(), rise: .1, grow: 1.4 })), CLOUD, .9)];
});
/** Flames on somebody who was blown away. */
const torchLoop = (parent: T.Object3D, calm: boolean) => loopOf(parent, calm, stage => {
  const random = randomFrom(331), wob = (k: number) => (random() - .5) * 2 * k; return [puffs(stage, Array.from({ length: 46 }, (_, i) => ({ t: .5 * i / 46, life: .24 + .14 * random(), at: V(wob(.2), wob(.28), wob(.2)), v: V(wob(.6), 1 + .8 * random(), wob(.6)), size: .12 + .09 * random(), rise: .2, heat: .85, long: 1.6, grow: 1.1 })), FLAME, .5)];
});
/** Where a fire ball bursts. */
function boom(parent: T.Object3D, calm: boolean) {
  const own = owner(), group = new T.Group(), at = V(), ahead = V(0, 0, 1), stage = { own, object: group, calm, scene: { cast: 0, hit: 0, end: 0, length: 0, from: 0, to: 0 }, figure: group, sample: () => {} }; parent.add(group); group.visible = false;
  const parts = [puffs(stage, ballBurst(0, at, ahead), FLAME), puffs(stage, burst(.08, at, { n: 12, speed: .9, size: .24, life: .7, wide: 1, along: V(0, 1, 0), rise: .5, grow: 2, over: .15, seed: 341 }), SMOKE), embers(stage, { t: 0, at, count: 50, speed: 2.6, up: 1.2, along: ahead, life: .7, seed: 342 }), flash(stage, 0, at, 0xfff0c8, 1.3, .16), blaze(stage, 0xff7a1e, (t, out) => { out.set(0, 0, -.4); return t < 0 ? 0 : Math.max(0, 1.8 * (1 - t / .45)); })];
  return { group, parts, own, lights: takeLights(group), t: 9 };
}

export interface LiveShot { id: string | number; kind: ShotKind; x: number; y: number; dir: 1 | -1; age: number; life?: number; strong: boolean }
export interface LiveBody { id: string; /** Middle of the head and of the hips. */ head: T.Vector3; hips: T.Vector3; gassed: boolean; burning: boolean }

/** Everything of her fire that is not bound to her body. */
export function createMiliShots(parent: T.Object3D, calm: boolean) {
  const balls = [ballLoop(parent, calm), ballLoop(parent, calm)], clouds = [cloudLoop(parent, calm), cloudLoop(parent, calm)], fogs = new Map<string, Loop & { k: number }>(), torches = new Map<string, Loop & { k: number }>(), booms = [boom(parent, calm), boom(parent, calm)];
  let clock = 0, next = 0; const all = () => [...balls, ...clouds, ...fogs.values(), ...torches.values()];
  const show = (l: Loop, lights: LightPool, front: 1 | -1) => { l.group.visible = true; for (const p of l.parts) p(clock); l.group.updateMatrixWorld(true); for (const x of l.lights) lights.add(x, l.group, front); };
  const side = (map: Map<string, Loop & { k: number }>, id: string, make: typeof fogLoop) => { let l = map.get(id); if (!l) { l = Object.assign(make(parent, calm), { k: 0 }); map.set(id, l); } return l; };
  return {
    prepare(ids: readonly string[]) { for (const id of ids) { side(fogs, id, fogLoop); side(torches, id, torchLoop); } },
    showAll(on: boolean) { for (const l of [...all(), ...booms]) { l.group.visible = on; if (on) for (const p of l.parts) p(.2); } },
    clear() { for (const l of [...all(), ...booms]) l.group.visible = false; for (const b of booms) b.t = 9; for (const l of [...fogs.values(), ...torches.values()]) l.k = 0; },
    /** A ball bursts at this place, flying to the right (1) or left. */
    hit(x: number, y: number, dir: 1 | -1) { const b = booms[next++ % booms.length]; b.t = 0; b.group.position.set(x, y, 0); b.group.rotation.y = dir * Math.PI / 2; },
    update(shots: readonly LiveShot[], bodies: readonly LiveBody[], dt: number, lights: LightPool) {
      clock += dt; for (const l of [...balls, ...clouds]) l.group.visible = false;
      let b = 0, c = 0;
      for (const s of shots) {
        const loop = s.kind === "feuerball" ? balls[b++] : s.kind === "gift" ? clouds[c++] : undefined; if (!loop) continue;
        // Small out of the hand; the cloud swells and thins out.
        const grow = Math.min(1, .45 + s.age / 130), size = s.kind === "gift" ? (.55 + .55 * Math.min(1, s.age / 420)) * (s.strong ? 1.25 : 1) : grow * (s.strong ? 1.35 : 1);
        loop.group.position.set(s.x, s.y, 0); loop.group.rotation.y = s.dir * Math.PI / 2; loop.group.scale.setScalar(size);
        loop.opacity(s.life === undefined ? 1 : Math.min(1, Math.max(0, (s.life - s.age) / 260))); show(loop, lights, s.dir > 0 ? -1 : 1);
      }
      for (const body of bodies) for (const [map, make, on, at, speed] of [[fogs, fogLoop, body.gassed, body.head, 4], [torches, torchLoop, body.burning, body.hips, 7]] as const) {
        const l = side(map, body.id, make); l.k = Math.min(1, Math.max(0, l.k + (on ? speed : -speed) * dt)); if (l.k <= 0) { l.group.visible = false; continue; }
        l.group.position.copy(at); l.opacity(l.k); show(l, lights, -1);
      }
      for (const x of booms) { x.t += dt; x.group.visible = x.t < 1.3; if (!x.group.visible) continue; for (const p of x.parts) p(x.t); x.group.updateMatrixWorld(true); for (const l of x.lights) lights.add(l, x.group, x.group.rotation.y > 0 ? -1 : 1); }
    },
    dispose() { for (const l of [...all(), ...booms]) { l.group.removeFromParent(); l.own.dispose(); l.lights.forEach(x => x.dispose()); } }
  };
}

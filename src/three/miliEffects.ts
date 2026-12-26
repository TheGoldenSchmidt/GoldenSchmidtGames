import * as T from "three";
import { flash, glow, shock, smoke, type Part, type Stage } from "./specialParts";
import { find, place } from "./fatality";
import { BEHIND, CLOUD, FLAME, KISS, SMOKE, blaze, embers, joint, palm, puffs, scorch, tape, type Puff } from "./fireEffects";
import { crater, ease, owner, randomFrom, type Effect } from "./impactEffects";
import type { MiliScene } from "./miliScene";

/**
 * The Hot Mili's fire in the pilot's preview, by clip (src/figures/combatPilotMili.json): embers in the open hands,
 * flames that follow a blow, the meteor, and the poison cloud of `gasCloud`. The clips carry the bodies, miliScene.ts
 * the moments. A function of the timeline position throughout; `calm` thins the fire and drops flashes and sparks.
 */
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), F = 1 / 30, EMBER = 0xff7a1e, HOT = 0xffc65a;
const HEAD = ["Head"], HIPS = ["Hips", "pelvis"];
type Read = (name: "palmL" | "palmR" | "footL" | "footR" | "head" | "hips", t: number, out: T.Vector3) => T.Vector3;
const scratch = V(), scratch2 = V();

/** Everything of her the fire hangs on, sampled once over her clip. */
function read(stage: Stage, to: number): Read {
  const f = stage.figure, foot = (s: "L" | "R") => { const a = find(f, `Foot${s}`), b = find(f, `Toes${s}`), o = V(); return (out: T.Vector3) => { place(a, out); if (b) out.lerp(place(b, o), .6); }; };
  return tape(stage.sample, { palmL: palm(f, "L"), palmR: palm(f, "R"), footL: foot("L"), footR: foot("R"), head: joint(f, HEAD, .1), hips: joint(f, HIPS) }, 0, to);
}
type Name = Parameters<Read>[0];
interface Trail { n: number; size: number; life: number; spread?: number; /** Share of the limb's speed the flames keep. */ carry?: number; rise?: number; heat?: number; long?: number; grow?: number; seed: number }
/** Flames shed along the way of a point. */
function trail(at: Read, name: Name | readonly [Name, Name], from: number, to: number, o: Trail): Puff[] {
  const random = randomFrom(o.seed), wob = (k: number) => (random() - .5) * 2 * k, way = [0], steps = 40, middle = (t: number, out: T.Vector3) => typeof name === "string" ? at(name, t, out) : at(name[0], t, out).lerp(at(name[1], t, scratch2), .5);
  // Close together where the limb is fast, so that the tail never tears.
  for (let i = 1, p = middle(from, V()).clone(); i <= steps; i++) { const q = middle(from + (to - from) * i / steps, V()).clone(); way.push(way[i - 1] + p.distanceTo(q) + .012); p = q; }
  const timeAt = (u: number) => { const goal = u * way[steps], i = Math.max(1, way.findIndex(w => w >= goal)); return from + (to - from) * (i - 1 + (goal - way[i - 1]) / (way[i] - way[i - 1])) / steps; };
  return Array.from({ length: o.n }, (_, i) => {
    const t = timeAt((i + random()) / o.n), p = middle(t, V()).clone(), v = middle(t + .02, V()).sub(middle(t - .02, scratch)).divideScalar(.04).multiplyScalar(o.carry ?? .12), s = o.spread ?? .03;
    p.add(V(wob(s), wob(s), wob(s))); v.add(V(wob(.25), .15 + random() * .35, wob(.25)));
    return { t, life: o.life * (.7 + .6 * random()), at: p, v, size: o.size * (.7 + .6 * random()), rise: o.rise ?? .12, heat: o.heat ?? .85, long: o.long ?? 1.5, grow: o.grow ?? 1.2 };
  });
}
interface Burst { n: number; speed: number; size: number; life: number; along?: T.Vector3; /** 0 all along, 1 to all sides. */ wide: number; over?: number; rise?: number; heat?: number; grow?: number; long?: number; from?: number; flat?: number; seed: number }
/** Flames thrown out of one place. */
function burst(t: number, at: T.Vector3, o: Burst): Puff[] {
  const random = randomFrom(o.seed);
  return Array.from({ length: o.n }, () => {
    const a = random() * Math.PI * 2, h = random() * 2 - 1, r = Math.sqrt(1 - h * h), d = V(Math.cos(a) * r, h * (o.flat ?? 1), Math.sin(a) * r).multiplyScalar(o.wide); if (o.along) d.addScaledVector(o.along, 1 - o.wide * .5); d.normalize();
    const pace = o.speed * (.35 + .75 * random());
    return { t: t + (o.over ?? 0) * random(), life: o.life * (.65 + .6 * random()), at: at.clone().addScaledVector(d, (o.from ?? .03) * random()), v: d.multiplyScalar(pace), size: o.size * (.65 + .7 * random()), rise: o.rise ?? .1, heat: o.heat ?? .95, grow: o.grow ?? 1.6, long: o.long ?? 1.35 };
  });
}
/** A ring of flames that runs outwards over the ground. */
function ring(t: number, at: T.Vector3, o: { n: number; speed: number; size: number; life: number; r?: number; up?: number; heat?: number; seed: number }): Puff[] {
  const random = randomFrom(o.seed);
  return Array.from({ length: o.n }, (_, i) => { const a = (i + .6 * random()) / o.n * Math.PI * 2, d = V(Math.cos(a), 0, Math.sin(a)), r = o.r ?? .12; return { t: t + .02 * random(), life: o.life * (.8 + .4 * random()), at: at.clone().addScaledVector(d, r), v: d.multiplyScalar(o.speed * (.88 + .2 * random())).setY(o.up ?? .3), size: o.size * (.75 + .5 * random()), rise: .16, heat: o.heat ?? .9, grow: 1.35, long: 1.2 }; });
}
const FORWARD = V(0, 0, 1), HIGH = V(0, 1, 0);
const spotOf = (at: Read, name: Name, t: number) => at(name, t, V()).clone();
/** The light follows a point and swells and fades between the given moments [time, strength]. */
const follow = (at: Read, name: Name, keys: readonly (readonly [number, number])[]) => (t: number, out: T.Vector3) => { at(name, t, out); return course(keys, t); };
function course(keys: readonly (readonly [number, number])[], t: number) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return T.MathUtils.lerp(keys[i - 1][1], keys[i][1], (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return keys.at(-1)![1];
}

type Make = (stage: Stage, at: Read, scene: MiliScene) => Part[];

/** Glutstand: a small flame over either palm; in a match only over the front one, away from her face. */
const stand: Make = (stage, at, { loop, live }) => [puffs(stage, [...trail(at, "palmL", 0, loop!, { n: 18, size: .055, life: .38, spread: .018, rise: .12, heat: .8, seed: 11 }), ...live ? [] : trail(at, "palmR", 0, loop!, { n: 18, size: .055, life: .38, spread: .018, rise: .12, heat: .8, seed: 12 })], FLAME, loop)];

/** Glut sammeln: a ball of fire between the palms, sparks drawn in from all around. */
const gather: Make = (stage, at, { loop }) => {
  const random = randomFrom(21), core = trail(at, ["palmL", "palmR"], 0, loop!, { n: 46, size: .10, life: .30, spread: .04, carry: 0, rise: .05, heat: 1.15, long: 1, grow: 1.1, seed: 22 }), into: Puff[] = Array.from({ length: 40 }, (_, i) => {
    const t = loop! * i / 40, life = .42, a = random() * Math.PI * 2, h = random() * 1.4 - .4, r = .42 + .25 * random(), to = at("palmL", (t + life) % loop!, V()).lerp(at("palmR", (t + life) % loop!, scratch2), .5).clone(), from = to.clone().add(V(Math.cos(a) * r, h * r, Math.sin(a) * r));
    return { t, life, at: from, v: to.sub(from).multiplyScalar(2 / life), size: .045, heat: 1, grow: .7, long: 2.4, rise: 0 };
  });
  return [puffs(stage, [...core, ...into], FLAME, loop), blaze(stage, EMBER, (t, out) => { at("palmL", t % loop!, out).lerp(at("palmR", t % loop!, scratch2), .5); return .6 + .15 * Math.sin(t * 5); })];
};

/** Streichholz: struck along the forearm, a steady little flame on the finger, blown out. */
const match: Make = (stage, at, { cast, hit }) => {
  const lit = trail(at, "palmR", cast - .03, hit, { n: 60, size: .06, life: .24, spread: .008, carry: .02, rise: .14, heat: 1.1, long: 1.8, seed: 31 }).map(p => ({ ...p, at: p.at.clone().add(V(0, .055, 0)) })), tip = spotOf(at, "palmR", hit).add(V(0, .06, 0));
  return [puffs(stage, [...lit, ...burst(cast, spotOf(at, "palmR", cast), { n: 10, speed: 1, size: .055, life: .22, wide: 1, seed: 32 })], FLAME), embers(stage, { t: cast - .02, at: spotOf(at, "palmR", cast), count: 16, speed: 1.2, up: .8, life: .4, seed: 33 }),
    puffs(stage, burst(hit, tip, { n: 14, speed: .5, size: .07, life: .95, wide: .5, along: FORWARD, over: .3, rise: .42, grow: 2.4, seed: 34 }), SMOKE), blaze(stage, EMBER, follow(at, "palmR", [[cast - .04, 0], [cast, .9], [cast + .1, .35], [hit, .35], [hit + .03, 0]]))];
};

/** Funkenschlag: a short whip of flame and sparks off the back of the hand. */
const spark: Make = (stage, at, { cast }) => { const p = spotOf(at, "palmL", cast + .02); return [puffs(stage, [...trail(at, "palmL", cast - 2.6 * F, cast + F, { n: 30, size: .085, life: .22, spread: .015, carry: .2, seed: 41 }), ...burst(cast, p, { n: 12, speed: 2.4, size: .10, life: .2, wide: .7, along: FORWARD, seed: 42 })], FLAME), embers(stage, { t: cast, at: p, count: 30, speed: 1.3, up: .5, along: V(0, 0, 2), life: .42, seed: 43 }), flash(stage, cast, p, HOT, .5, .1), blaze(stage, EMBER, follow(at, "palmL", [[cast - .08, 0], [cast, .7], [cast + .2, 0]]))]; };

/** Glutstoß: the ember scooped at the hip grows in the hand and leaves it as a tongue of fire. */
const thrust: Make = (stage, at, { cast }) => {
  const p = spotOf(at, "palmR", cast);
  return [puffs(stage, trail(at, "palmR", .02, cast, { n: 44, size: .085, life: .2, spread: .02, carry: .1, heat: 1, seed: 51 }), BEHIND), puffs(stage, [...burst(cast - .005, p, { n: 46, speed: 6.4, size: .15, life: .34, wide: .3, along: FORWARD, over: .07, rise: .08, long: 1.9, seed: 52 })], FLAME), embers(stage, { t: cast, at: p, count: 34, speed: 1.1, up: .5, along: V(0, 0, 3.2), seed: 53 }), flash(stage, cast, p, HOT, .8, .12), blaze(stage, EMBER, follow(at, "palmR", [[0, 0], [cast - .06, .5], [cast, 1.2], [cast + .3, 0]]))];
};

/** Backpfeife: a fan of fire behind the flat hand. */
const slap: Make = (stage, at, { cast }) => { const p = spotOf(at, "palmL", cast); return [puffs(stage, trail(at, "palmL", cast - 3 * F, cast + 2.4 * F, { n: 72, size: .13, life: .30, spread: .025, carry: .16, seed: 61 }), BEHIND), puffs(stage, [...burst(cast, p, { n: 16, speed: 2.6, size: .13, life: .26, wide: .9, along: FORWARD, seed: 62 })], FLAME), embers(stage, { t: cast, at: p, count: 30, speed: 1.6, up: .7, along: V(-1.4, 0, .8), seed: 63 }), flash(stage, cast, p, HOT, .7, .11), blaze(stage, EMBER, follow(at, "palmL", [[cast - .1, 0], [cast, 1], [cast + .3, 0]]))]; };

/** Stichflamme: a jet out of the ground along the rising arm. */
const jet: Make = (stage, at, { cast }) => {
  const p = spotOf(at, "palmR", cast), base = V(p.x, .06, p.z + .04), column: Puff[] = [], random = randomFrom(71);
  for (let i = 0; i < 70; i++) column.push({ t: cast - .07 + .24 * random(), life: .34 + .2 * random(), at: base.clone().add(V((random() - .5) * .16, .05 * random(), (random() - .5) * .16)), v: V((random() - .5) * .5, 6.5 + 4.5 * random(), (random() - .5) * .5), size: .15 + .08 * random(), rise: .25, heat: 1, long: 2, grow: 1.5 });
  return [puffs(stage, [...trail(at, "palmR", .06, cast + .1, { n: 60, size: .095, life: .24, spread: .02, seed: 72 }), ...column], BEHIND), puffs(stage, [...ring(cast - .05, base, { n: 18, speed: 1.6, size: .12, life: .4, r: .06, seed: 73 })], FLAME), scorch(stage, cast - .05, base.x, base.z, .26, .8), embers(stage, { t: cast, at: base.clone().setY(1), count: 40, speed: 1, up: 3.4, seed: 74 }), flash(stage, cast - .03, base.clone().setY(.25), HOT, 1, .14), blaze(stage, EMBER, (t, out) => { out.copy(base).setY(1.1).add(V(-.35, 0, .15)); return course([[cast - .12, 0], [cast, 1.5], [cast + .2, 1], [cast + .5, 0]], t); })];
};

/** Fersenstoß: fire under the sole that bursts at the target. */
const heel: Make = (stage, at, { cast }) => { const p = spotOf(at, "footR", cast); return [puffs(stage, [...trail(at, "footR", cast - 4 * F, cast + F, { n: 36, size: .12, life: .26, spread: .03, seed: 81 }), ...burst(cast, p, { n: 34, speed: 4.4, size: .16, life: .32, wide: .5, along: FORWARD, over: .03, seed: 82 })], FLAME), embers(stage, { t: cast, at: p, count: 34, speed: 1.6, up: .6, along: V(0, 0, 2), seed: 83 }), flash(stage, cast, p, HOT, .9, .12), blaze(stage, EMBER, follow(at, "footR", [[cast - .12, 0], [cast, 1.2], [cast + .32, 0]]))]; };

/** Flammenrad: the heel draws a wheel of fire that stays in the air for a moment, a low ring runs off the turning foot. */
const wheel: Make = (stage, at, { cast }) => {
  const p = spotOf(at, "footR", cast), pivot = spotOf(at, "footL", cast).setY(.05);
  return [puffs(stage, [...trail(at, "footR", cast - 5.2 * F, cast + 3 * F, { n: 120, size: .15, life: .42, spread: .03, carry: .1, heat: .95, seed: 91 }), ...trail(at, "palmL", cast - 5 * F, cast + F, { n: 26, size: .08, life: .24, seed: 92 }), ...ring(cast - 4 * F, pivot, { n: 34, speed: 1.9, size: .13, life: .5, seed: 93 }), ...burst(cast, p, { n: 20, speed: 3, size: .16, life: .3, wide: .8, along: FORWARD, seed: 94 })], FLAME), embers(stage, { t: cast, at: p, count: 44, speed: 2, up: .8, along: V(0, 0, 1.2), seed: 95 }), flash(stage, cast, p, HOT, 1, .12), blaze(stage, EMBER, follow(at, "footR", [[cast - .18, 0], [cast - .05, 1.1], [cast + .05, 1.4], [cast + .45, 0]]))];
};

/** Hitzewelle: a wall of fire as wide as she is, pushed on by both palms. */
const wave: Make = (stage, at, { cast }) => {
  const random = randomFrom(101), from = at("palmL", cast, V()).lerp(at("palmR", cast, scratch2), .5).clone(), wall: Puff[] = Array.from({ length: 130 }, () => {
    // A breaker: low and slow at its back, highest and quickest at the crest, which bends over.
    const x = (random() - .5) * 1.05, y = random() ** .8, back = random() ** 1.5; return { t: cast - .02 + .05 * random() + .12 * back, life: .42 + .3 * random(), at: V(x, .07 + (1.3 - .9 * back) * y * (1 - .35 * Math.abs(x)), from.z + .02 - .28 * back), v: V(x * .5, 1.1 * (1 - y) + .1, 2.5 + 1.7 * y - .5 * back), size: (.19 - .07 * y) * (.75 + .6 * random()), rise: .24 * (1 - y) - .12 * y, heat: .8 + .3 * y, grow: 1.7, long: 1.5 };
  });
  return [puffs(stage, trail(at, ["palmL", "palmR"], .02, cast - .02, { n: 34, size: .11, life: .2, spread: .05, carry: .05, heat: 1.1, long: 1, seed: 102 }), BEHIND), puffs(stage, wall, FLAME), smoke(stage, { t: cast + .02, at: V(0, .06, from.z), color: 0xb9a488, count: 12, size: .3, out: .5, up: .15, life: .6, opacity: .5, seed: 103 }), embers(stage, { t: cast, at: from, count: 50, speed: 1.6, up: .9, along: V(0, 0, 3), seed: 104 }), flash(stage, cast, from, HOT, 1.2, .14), blaze(stage, EMBER, (t, out) => { at("palmL", Math.min(t, cast), out).lerp(at("palmR", Math.min(t, cast), scratch2), .5); out.z += Math.max(0, t - cast) * 2; return course([[0, 0], [cast - .06, .6], [cast, 1.6], [cast + .5, 0]], t); })];
};

/** Supernova: the ball from the hip bursts out of both hands as a blast. */
const nova: Make = (stage, at, { cast }) => {
  const from = at("palmL", cast, V()).lerp(at("palmR", cast, scratch2), .5).clone(), heart = from.clone().add(V(0, .02, .34));
  return [puffs(stage, trail(at, ["palmL", "palmR"], 2 * F, cast, { n: 60, size: .15, life: .2, spread: .05, carry: .05, heat: 1.2, long: 1, seed: 111 }), BEHIND), puffs(stage, [...burst(cast, heart, { n: 110, speed: 4.6, size: .27, life: .55, wide: .95, along: FORWARD, over: .06, from: .2, rise: .3, seed: 112 }), ...burst(cast, from, { n: 40, speed: 8, size: .2, life: .4, wide: .25, along: FORWARD, over: .08, long: 2, seed: 113 }), ...ring(cast, V(0, .06, heart.z), { n: 44, speed: 4.2, size: .16, life: .5, seed: 114 })], FLAME),
    puffs(stage, burst(cast + .16, heart, { n: 22, speed: 1.3, size: .34, life: 1, wide: 1, rise: .6, grow: 2, over: .2, seed: 115 }), SMOKE), scorch(stage, cast + .02, 0, heart.z, .62), embers(stage, { t: cast, at: heart, count: 90, speed: 3, up: 1.4, along: V(0, 0, 1.6), life: .85, seed: 116 }), flash(stage, cast, heart, 0xfff0c8, 2.6, .2), shock(stage, cast, heart.z, 1.6, HOT, .36),
    blaze(stage, EMBER, (t, out) => { at("palmL", Math.min(t, cast), out).lerp(at("palmR", Math.min(t, cast), scratch2), .5); if (t > cast) out.copy(heart).setX(-.5); return course([[.06, 0], [cast - .05, .8], [cast, 2.6], [cast + .2, 1.4], [cast + .7, 0]], t); })];
};

/** Feuerring: wound up over the head by the turning hands, driven down and out over the ground. */
const halo: Make = (stage, at, { cast }) => {
  const random = randomFrom(121), up = 10 * F, wound: Puff[] = Array.from({ length: 130 }, (_, i) => { const t = up + (cast - up) * i / 130, u = (t - up) / (cast - up), a = i * .61 + u * 9, r = .28 + .24 * Math.min(1, u * 1.6), hand = at("palmL", t, V()).lerp(at("palmR", t, scratch2), .5); return { t, life: .26, at: V(hand.x + Math.cos(a) * r, hand.y + .05, hand.z + Math.sin(a) * r), v: V(-Math.sin(a) * 1.6, .2, Math.cos(a) * 1.6), size: .12 * (.6 + .6 * u) + .03 * random(), rise: .08, heat: 1, long: 1.7, grow: 1.1 }; });
  const out = at("palmL", cast, V()).lerp(at("palmR", cast, scratch2), .5).clone(), middle = V(0, .1, .12);
  return [puffs(stage, [...trail(at, "palmL", 5 * F, cast, { n: 44, size: .08, life: .22, seed: 122 }), ...trail(at, "palmR", 5 * F, cast, { n: 44, size: .08, life: .22, seed: 123 }), ...wound, ...ring(cast, middle, { n: 84, speed: 5.4, size: .21, life: .62, r: .3, up: .5, seed: 124 }), ...ring(cast + .02, middle.clone().setY(.55), { n: 56, speed: 4.6, size: .17, life: .5, r: .35, up: .1, seed: 125 })], FLAME), scorch(stage, cast, 0, .12, .75, 1), embers(stage, { t: cast, at: out, count: 60, speed: 2.8, up: 1, life: .7, seed: 126 }), flash(stage, cast, out, HOT, 1.5, .16), shock(stage, cast, .12, 1.7, HOT, .4),
    blaze(stage, EMBER, (t, o) => { at("palmL", Math.min(t, cast), o).lerp(at("palmR", Math.min(t, cast), scratch2), .5); return course([[up, 0], [cast - .08, .9], [cast, 2], [cast + .55, 0]], t); })];
};

/** Meteorschlag: embers off the ground, the somersault as a ball of fire with a tail, a crater that glows, small meteors behind it. */
const meteor: Make = (stage, at, { cast }) => {
  const { own, object, calm } = stage, land = at("palmL", cast, V()).lerp(at("palmR", cast, scratch2), .5).clone().setY(0), launch = 7 * F, low = at("palmL", 5 * F, V()).lerp(at("palmR", 5 * F, scratch2), .5).clone(), random = randomFrom(131), parts: Part[] = [];
  const drawn: Puff[] = Array.from({ length: 30 }, () => { const a = random() * 6.283, r = .5 + .4 * random(), t = .16 * random(), from = V(low.x + Math.cos(a) * r, .04, low.z + Math.sin(a) * r), life = .26; return { t, life, at: from, v: low.clone().sub(from).multiplyScalar(2 / life), size: .07, heat: .95, long: 2.2, grow: .8, rise: 0 }; });
  const ball = trail(at, "hips", launch + F, cast - .01, { n: 150, size: .36, life: .32, spread: .17, carry: -.05, rise: .1, heat: .92, long: 1.25, grow: 1.05, seed: 132 }), licks = trail(at, "hips", launch + F, cast - .01, { n: 46, size: .15, life: .24, spread: .30, carry: -.08, rise: .14, heat: .95, long: 1.6, grow: 1, seed: 137 }), fists = trail(at, ["palmL", "palmR"], cast - 4 * F, cast, { n: 46, size: .17, life: .2, spread: .04, carry: .1, heat: 1.15, long: 1.6, seed: 138 }), hands = trail(at, ["palmL", "palmR"], 5 * F, cast, { n: 70, size: .15, life: .26, spread: .05, carry: .04, heat: 1.1, seed: 133 });
  const pillar: Puff[] = Array.from({ length: 46 }, () => ({ t: cast + .06 * random(), life: .42 + .28 * random(), at: land.clone().add(V((random() - .5) * .5, .05, (random() - .5) * .5)), v: V((random() - .5) * 1.4, 3.2 + 4.6 * random(), (random() - .5) * 1.4), size: .24 + .14 * random(), rise: .3, heat: 1, long: 1.6, grow: 1.5 }));
  const after: Puff[] = Array.from({ length: 74 }, () => { const a = random() * 6.283, r = .24 + .5 * random(); return { t: cast + .15 + .95 * random(), life: .42, at: land.clone().add(V(Math.cos(a) * r, .03, Math.sin(a) * r)), v: V(0, .5, 0), size: .09 + .06 * random(), rise: .16, heat: .82, long: 1.7, grow: 1 }; });
  // Small meteors rain down around the blow.
  const falls: Puff[] = [], rocks = Array.from({ length: calm ? 0 : 5 }, (_, i) => { const a = 1.1 + i * 1.27, r = .85 + .35 * random(), to = V(land.x + Math.cos(a) * r, .03, land.z + Math.sin(a) * r * .8), t = cast + .05 + .07 * i, way = V(.5 + .3 * random(), 3.4, -1.3 - .5 * random()); return { to, t, from: to.clone().add(way), fly: .26, size: .035 + .02 * random() }; });
  const stone = own.keep(new T.MeshStandardMaterial({ color: 0x3a2a22, roughness: .9, emissive: 0xff5a10, emissiveIntensity: 1.2, flatShading: true })), lump = own.keep(new T.DodecahedronGeometry(1, 0)), stones = rocks.map(() => { const m = new T.Mesh(lump, stone); object.add(m); return m; });
  rocks.forEach((r, i) => { for (let k = 0; k < 34; k++) { const u = (k + random()) / 34; falls.push({ t: r.t + r.fly * u, life: .10 + .20 * random(), at: r.from.clone().lerp(r.to, u).add(V((random() - .5) * .05, 0, (random() - .5) * .05)), v: r.to.clone().sub(r.from).multiplyScalar(.9), size: .07 + .06 * random(), rise: .03, heat: 1.05, long: 2.4, grow: .5 }); } falls.push(...burst(r.t + r.fly, r.to, { n: 9, speed: 1.6, size: .10, life: .34, wide: .8, along: HIGH, seed: 140 + i })); parts.push(scorch(stage, r.t + r.fly, r.to.x, r.to.z, .13, .7)); });
  parts.push(t => rocks.forEach((r, i) => { const u = (t - r.t) / r.fly; stones[i].visible = u >= 0; if (u >= 0) { stones[i].position.lerpVectors(r.from, r.to, Math.min(1, u)); stones[i].scale.setScalar(r.size); stones[i].rotation.set(t * 9 * Number(u < 1), i, 0); } }));
  const broken = crater({ t: cast, x: land.x, z: land.z, size: .56, lava: true }, 5, calm); object.add(broken.object); own.keep(broken); parts.push(t => broken.update(t));
  parts.push(scorch(stage, cast, land.x, land.z, .95, 1.1), puffs(stage, burst(cast + .12, land.clone().setY(.3), { n: 20, speed: 1.5, size: .32, life: 1, wide: 1, along: HIGH, rise: .8, grow: 2, over: .3, seed: 134 }), { ...SMOKE, opacity: .42, push: -.7 }), puffs(stage, [...ball, ...pillar], BEHIND), puffs(stage, [...drawn, ...hands, ...licks, ...fists, ...after, ...falls, ...ring(cast, land.clone().setY(.08), { n: 72, speed: 4.8, size: .22, life: .6, r: .25, up: .6, seed: 135 })], FLAME));
  parts.push(embers(stage, { t: cast, at: land.clone().setY(.1), count: 110, speed: 2.6, up: 4.2, life: 1, size: .018, seed: 136 }), flash(stage, cast, land.clone().setY(.3), 0xfff0c8, 3.2, .22), shock(stage, cast, land.z, 2, HOT, .42), shock(stage, cast + .07, land.z, 1.35, EMBER, .4));
  parts.push(blaze(stage, EMBER, (t, out) => { at(t < cast ? "hips" : "palmR", Math.min(t, cast), out); if (t >= cast) out.set(land.x - .85, .8, land.z); return course([[launch - .05, .1], [launch + .1, .35], [cast - .02, .35], [cast, 1.1], [cast + .25, .9], [cast + .9, .3], [cast + 1.3, 0]], t); }));
  return parts;
};

/** The ball on its way: a round core with tongues that stream back. `at` is its place, `dir` where it flies (m/s). */
export function ballPuffs(at: (t: number, out: T.Vector3) => T.Vector3, dir: T.Vector3, from: number, to: number, size: number, seed: number): Puff[] {
  const random = randomFrom(seed), list: Puff[] = [], n = Math.max(12, Math.round((to - from) * 170)), wob = (k: number) => (random() - .5) * 2 * k;
  for (let i = 0; i < n; i++) list.push({ t: from + (to - from) * (i + random()) / n - .02, life: .15 + .05 * random(), at: V(wob(.04), wob(.04), wob(.04)), v: V(wob(.3), wob(.3), wob(.3)), size: size * (1 + .25 * random()), heat: 1.25, long: 1, grow: 1, on: at });
  for (let i = 0; i < n * 1.6; i++) { const t = from + (to - from) * (i + random()) / (n * 1.6), a = random() * 6.283, r = size * .55; list.push({ t, life: .22 + .16 * random(), at: at(t, V()).clone().add(V(Math.cos(a) * r, Math.sin(a) * r, 0)), v: dir.clone().multiplyScalar(.28 + .2 * random()).add(V(wob(.5), .2 + wob(.4), 0)), size: size * (.6 + .5 * random()), heat: .95, long: 2, grow: .8, rise: .05 }); }
  return list;
}
/** What is left of the ball where it hits. */
export const ballBurst = (t: number, at: T.Vector3, dir: T.Vector3, size = 1): Puff[] => [...burst(t, at, { n: 48, speed: 3.6 * size, size: .18 * size, life: .34, wide: 1, along: dir, over: .04, from: .12, rise: .2, seed: 143 }), ...burst(t, at, { n: 16, speed: 1.2, size: .30 * size, life: .24, wide: 1, heat: 1.3, seed: 144 })];

/** Feuerball: picked up as an ember, grown over the shoulder, thrown off the fingertips. */
const ball: Make = (stage, at, { cast, hit, foe, live }) => {
  const random = randomFrom(141), wob = (k: number) => (random() - .5) * 2 * k, hand = spotOf(at, "palmR", cast), lit = 1.6 * F, held: Puff[] = Array.from({ length: 74 }, (_, i) => {
    const u = i / 74, t = lit + (cast - lit - .02) * u, size = .05 + .13 * ease(u * 1.3); return { t, life: .13, at: V(wob(.03), .03 + wob(.03), wob(.03)), v: V(wob(.2), .35, wob(.2)), size, heat: 1.2, long: 1.1, grow: 1, on: (n: number, out: T.Vector3) => at("palmR", Math.min(n, cast), out) };
  });
  const parts: Part[] = [puffs(stage, [...trail(at, "palmR", lit, cast + 1.5 * F, { n: 64, size: .10, life: .15, spread: .03, carry: .12, seed: 142 })], BEHIND), puffs(stage, [...held, ...burst(cast, hand, { n: 14, speed: 2.2, size: .12, life: .2, wide: .8, along: FORWARD, seed: 145 })], FLAME), embers(stage, { t: cast, at: hand, count: 20, speed: 1.4, up: .8, along: V(0, 0, 2.4), life: .4, seed: 146 })];
  const light = follow(at, "palmR", [[lit, 0], [cast - .04, 1], [cast, live ? 0 : 1]]);
  if (live) return [...parts, blaze(stage, EMBER, light)];
  const goal = V(0, 1.2, foe!.at - .24), dir = goal.clone().sub(hand).divideScalar(hit - cast), way = (t: number, out: T.Vector3) => out.copy(hand).addScaledVector(dir, Math.min(hit, t) - cast), ahead = dir.clone().normalize();
  parts.push(puffs(stage, ballPuffs(way, dir, cast, hit, .2, 147), FLAME));
  if (stage.foe) parts.push(puffs(stage, ballBurst(hit, goal, ahead), FLAME), puffs(stage, burst(hit + .08, goal, { n: 12, speed: .9, size: .24, life: .8, wide: 1, along: HIGH, rise: .5, grow: 2, over: .15, seed: 148 }), SMOKE), embers(stage, { t: hit, at: goal, count: 60, speed: 2.6, up: 1.2, along: V(0, 0, 1), life: .7, seed: 149 }), flash(stage, hit, goal, 0xfff0c8, 1.3, .16));
  parts.push(blaze(stage, EMBER, (t, out) => { if (t < cast) return light(t, out); way(t, out); return course([[cast, 1.1], [hit, 1.1], [hit + .03, 1.8], [hit + .5, 0]], t); }));
  return parts;
};

/** Glutsprung, away: the turn winds a rope of fire round her, a column swallows her. */
const vanish: Make = (stage, at, { gone }) => {
  const random = randomFrom(161), t0 = 1.5 * F, spot = spotOf(at, "hips", gone! - 1.2 * F).setY(0), rope: Puff[] = Array.from({ length: 150 }, (_, i) => {
    const u = i / 150, t = t0 + (gone! - t0) * u ** .75, a = -(i % 2) * Math.PI - 13 * u * (.5 + .5 * u), r = .46 - .10 * u, y = .12 + 1.55 * ((u * 1.0 + (i % 5) * .04) % 1), side = V(Math.sin(a), 0, -Math.cos(a));
    return { t, life: .18 + .14 * random(), at: spot.clone().add(V(Math.cos(a) * r + (random() - .5) * .08, y + (random() - .5) * .14, Math.sin(a) * r + (random() - .5) * .08)), v: side.multiplyScalar(-2.2 - 2.2 * u).setY(1.2 + 1.8 * random()), size: (.08 + .07 * u) * (.7 + .7 * random()), heat: .62 + .3 * random() + .15 * u, long: 2.4, grow: 1.2, rise: .12 };
  });
  return [puffs(stage, rope.filter((_, i) => i % 2), BEHIND), puffs(stage, [...rope.filter((_, i) => i % 2 === 0), ...pillar(spot, gone! - 1.6 * F, 1, 162), ...ring(gone! - F, spot.clone().setY(.06), { n: 26, speed: 2.2, size: .13, life: .42, seed: 163 })], FLAME), scorch(stage, gone! - 1.5 * F, spot.x, spot.z, .42, .9),
    puffs(stage, burst(gone! + .1, spot.clone().setY(.8), { n: 12, speed: .7, size: .28, life: .8, wide: 1, along: HIGH, rise: .5, grow: 2, over: .2, seed: 164 }), SMOKE), embers(stage, { t: gone! - F, at: spot.clone().setY(.6), count: 44, speed: 1.5, up: 2.6, life: .8, seed: 165 }),
    blaze(stage, EMBER, (t, out) => { out.copy(spot).setY(1).setX(-.4); return course([[t0, 0], [gone! - .06, .8], [gone!, 1.8], [gone! + .4, 0]], t); })];
};
/** A column of fire as tall as she is. */
function pillar(at: T.Vector3, t: number, strong: number, seed: number): Puff[] {
  const random = randomFrom(seed);
  return Array.from({ length: Math.round(70 * strong) }, () => ({ t: t + .11 * random(), life: .26 + .18 * random(), at: at.clone().add(V((random() - .5) * .42, .05 + .55 * random(), (random() - .5) * .42)), v: V((random() - .5) * .5, 3.6 + 3.8 * random(), (random() - .5) * .5), size: .19 + .11 * random(), rise: .2, heat: 1.1, long: 1.7, grow: 1.1 }));
}
/** Glutsprung, there again: out of a second column, the fire still turning, and the palm with it. */
const arrive: Make = (stage, at, { gone, cast, live }) => {
  const random = randomFrom(171), t0 = gone! + .3 * F, spot = spotOf(at, "hips", gone! + 2 * F).setY(0), hand = spotOf(at, "palmR", cast), ahead = live ? FORWARD : V(0, 0, -1), off: Puff[] = Array.from({ length: 60 }, (_, i) => {
    const u = i / 60, a = -9 * u - (i % 2) * Math.PI, r = .34 + .22 * u; return { t: t0 + .13 * u, life: .26 + .1 * random(), at: spot.clone().add(V(Math.cos(a) * r, .2 + 1.4 * random(), Math.sin(a) * r)), v: V(Math.cos(a) * 1.6 - Math.sin(a) * 1.6, .5, Math.sin(a) * 1.6 + Math.cos(a) * 1.6), size: .08 + .07 * random(), heat: .65 + .35 * random(), long: 2.2, grow: 1.1 };
  });
  return [puffs(stage, [...pillar(spot, t0 - .02, .8, 172), ...off], BEHIND), puffs(stage, [...ring(t0, spot.clone().setY(.06), { n: 22, speed: 1.9, size: .12, life: .38, seed: 173 }), ...trail(at, "palmR", gone! + 2 * F, cast, { n: 44, size: .10, life: .2, spread: .02, carry: .1, heat: 1, seed: 174 }), ...burst(cast - .005, hand, { n: 50, speed: 5.6, size: .17, life: .34, wide: .42, along: ahead, over: .05, long: 1.8, seed: 175 })], FLAME),
    scorch(stage, t0, spot.x, spot.z, .34, .7), embers(stage, { t: cast, at: hand, count: 46, speed: 2, up: .9, along: ahead.clone().multiplyScalar(2.6), life: .55, seed: 176 }), flash(stage, cast, hand, 0xffe6b0, .9, .14),
    blaze(stage, EMBER, (t, out) => { if (t < cast - .06) out.copy(spot).setY(1).setX(-.4); else out.copy(hand); return course([[t0 - .02, 0], [t0, 1.6], [cast - .06, .4], [cast, 1.7], [cast + .35, 0]], t); })];
};
const leap: Make = (stage, at, scene) => [...vanish(stage, at, scene), ...arrive(stage, at, scene)];

/** Glutwurf: glowing grips, a burst off the knee, then both palms blow the caught one away. */
const hurl: Make = (stage, at, scene) => {
  const { cast, hit: blast, live } = scene, knee = spotOf(at, "hips", 7 * F).lerp(spotOf(at, "footL", 7 * F), .32).add(V(0, .02, .2)), from = at("palmL", blast, V()).lerp(at("palmR", blast, scratch2), .5).clone(), heart = from.clone().add(V(0, 0, .26)), parts: Part[] = [];
  parts.push(puffs(stage, [...trail(at, "palmL", cast, 8 * F, { n: 30, size: .075, life: .22, spread: .025, seed: 181 }), ...trail(at, "palmR", cast, 8 * F, { n: 30, size: .075, life: .22, spread: .025, seed: 182 }), ...trail(at, "footL", 5 * F, 8 * F, { n: 30, size: .10, life: .24, spread: .03, seed: 183 }), ...trail(at, ["palmL", "palmR"], 8 * F, blast, { n: 44, size: .15, life: .16, spread: .04, carry: .05, heat: 1.2, long: 1, seed: 184 })], BEHIND),
    puffs(stage, [...burst(7 * F, knee, { n: 26, speed: 2.8, size: .15, life: .28, wide: .9, along: V(0, .5, .6), seed: 185 }), ...burst(blast, heart, { n: 96, speed: 5.4, size: .24, life: .46, wide: .6, along: FORWARD, over: .06, from: .16, rise: .22, seed: 186 }), ...burst(blast, heart, { n: 18, speed: 1.5, size: .32, life: .24, wide: 1, heat: 1.3, seed: 187 })], FLAME),
    smoke(stage, { t: blast + .02, at: V(0, .06, from.z + .1), color: 0xb9a488, count: 12, size: .3, out: .55, up: .15, life: .6, opacity: .6, seed: 188 }), embers(stage, { t: 7 * F, at: knee, count: 18, speed: 1.8, up: 1.2, life: .4, seed: 189 }), embers(stage, { t: blast, at: heart, count: 70, speed: 2.4, up: 1.4, along: V(0, 0, 3), life: .7, seed: 190 }), flash(stage, blast, heart, 0xfff0c8, 1.7, .18), shock(stage, blast, heart.z, 1.1, HOT, .36));
  if (stage.foe && !live) {
    // The caught one drags the fire along through the air.
    const body = tape(stage.sample, { hips: joint(stage.foe, HIPS, .08) }, blast, cast + .56, 30) as unknown as Read;
    parts.push(puffs(stage, trail(body, "hips", blast + .02, cast + .5, { n: 60, size: .22, life: .34, spread: .12, carry: .1, rise: .16, seed: 191 }), BEHIND));
  }
  parts.push(blaze(stage, EMBER, (t, out) => { at("palmL", Math.min(t, blast), out).lerp(at("palmR", Math.min(t, blast), scratch2), .5); if (t > blast) out.copy(heart).setX(-.5); return course([[cast - .03, 0], [cast + .05, .4], [7 * F, .9], [8 * F, .5], [blast - .02, 1], [blast, 2.2], [blast + .5, 0]], t); }));
  return parts;
};

/** Giftwolke: squeezed into the cupped hand, carried round, thrown as a cloud that keeps hanging around the head of whoever breathes it. */
const cloud: Make = (stage, at, { cast, hit, puff, dazed, foe, live }) => {
  const random = randomFrom(151), wob = (k: number) => (random() - .5) * 2 * k, seat = spotOf(at, "hips", puff![0]).add(V(0, -.05, -.17)), hand = spotOf(at, "palmR", cast), goal = V(0, 1.42, (foe?.at ?? 1.8) - .05), list: Puff[] = [];
  // The wind itself, in time with her shaking.
  for (let i = 0; i < 26; i++) { const t = puff![0] + (puff![1] - puff![0]) * i / 26; list.push({ t, life: .42 + .3 * random(), at: seat.clone().add(V(wob(.03), wob(.03), 0)), v: V(wob(.5), .25 + wob(.25), -.9 - .5 * random()), size: .075 + .05 * random(), rise: .10, grow: 1.9 }); }
  const held = (t: number, out: T.Vector3) => at("palmR", t, out), grown = (t: number) => .055 + .045 * Math.min(1, (t - puff![0]) / .3);
  for (let i = 0; i < 64; i++) { const t = puff![0] + .02 + (cast - puff![0] - .14) * i / 64; list.push({ t, life: .26, at: V(wob(.035), .015 + wob(.03), wob(.035)), v: V(wob(.1), .1, wob(.1)), size: grown(t), rise: .02, grow: 1.1, on: held }); }
  list.push(...trail(at, "palmR", puff![1], cast - .06, { n: 14, size: .04, life: .5, spread: .02, carry: .04, rise: .1, seed: 153 }));
  // Thrown: small and quick out of the hand, wide and slow around the head.
  if (!live) for (let i = 0; i < 46; i++) { const life = 1.0 + .7 * random(), to = goal.clone().add(V(wob(.32), wob(.34), wob(.26))); list.push({ t: cast + .10 * random(), life, at: hand.clone().add(V(wob(.05), wob(.05), wob(.05))), v: to.sub(hand).multiplyScalar(2 / life), size: .17 + .08 * random(), grow: 1.8, rise: .06, until: hit + .55 + .7 * random() }); }
  const parts: Part[] = [];
  if (stage.foe && !live) {
    // It clings to the head all the way down and up again.
    const nose = tape(stage.sample, { head: joint(stage.foe, HEAD, .10) }, hit, dazed![1], 24), p = V();
    for (let i = 0; i < 120; i++) { const t = hit + (dazed![1] - hit) * (i + random()) / 120, thin = .55 + .45 * Math.min(1, (dazed![1] - t) / 1.2); list.push({ t, life: .8, at: nose("head", t, V()).add(V(wob(.17), wob(.13), wob(.17))).clone(), v: V(wob(.16), .1, wob(.16)), size: (.10 + .05 * random()) * thin, rise: .16, grow: 1.7 }); }
    // Dazed: little stars turn around the head.
    const star = stage.own.keep(starShape()), look = stage.own.keep(new T.MeshStandardMaterial({ color: 0xf3e13a, emissive: 0xc7c312, emissiveIntensity: .7, roughness: .4 })), stars = Array.from({ length: 5 }, () => { const m = new T.Mesh(star, look); stage.object.add(m); return m; }), from = dazed![1] - 1.45;
    parts.push(t => { const on = Math.min(1, (t - from) / .2, (dazed![1] + .1 - t) / .2); nose("head", t, p); stars.forEach((m, i) => { m.visible = on > 0; if (on <= 0) return; const a = i / 5 * 6.283 + (stage.calm ? 0 : t * 4.6); m.position.set(p.x + Math.cos(a) * .24, p.y + .17 + .03 * Math.sin(a * 2 + t * 5), p.z + Math.sin(a) * .24); m.rotation.set(0, -a, stage.calm ? 0 : t * 3); m.scale.setScalar(.08 * on); }); });
    parts.push(blaze(stage, 0x8ee02a, (t, out) => { nose("head", t, out); out.x -= .35; out.y = Math.max(.75, out.y); return .5 * course([[hit - .1, 0], [hit + .15, 1], [dazed![1] - .8, .8], [dazed![1], 0]], t); }));
  }
  parts.push(puffs(stage, list, CLOUD), flash(stage, cast, hand, 0xb6e83a, .7, .14));
  return parts;
};
/** A little star for whoever is dazed. */
export function starShape() {
  const shape = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? .45 : 1; shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  return new T.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 1 }).translate(0, 0, -.15);
}

/** Fire along a limb for the clips she shares with everyone, seen only in a match. */
const swing = (limb: Name, seed: number, o: { before?: number; after?: number; n?: number; size?: number; life?: number; along?: T.Vector3; burst?: number; wide?: number } = {}): Make => (stage, at, { cast }) => {
  const p = spotOf(at, limb, cast), along = o.along ?? FORWARD, k = o.burst ?? 1;
  return [puffs(stage, trail(at, limb, Math.max(.01, cast - (o.before ?? 4) * F), cast + (o.after ?? 2) * F, { n: o.n ?? 70, size: o.size ?? .13, life: o.life ?? .28, spread: .03, carry: .14, seed }), BEHIND), puffs(stage, burst(cast, p, { n: Math.round(28 * k), speed: 3.6 * k, size: .15, life: .28, wide: o.wide ?? .6, along, over: .03, seed: seed + 1 }), FLAME),
    embers(stage, { t: cast, at: p, count: Math.round(26 * k), speed: 1.8, up: .8, along: along.clone().multiplyScalar(2), life: .5, seed: seed + 2 }), blaze(stage, EMBER, follow(at, limb, [[cast - .12, 0], [cast - .02, .7], [cast, 1.4 * k], [cast + .3, 0]]))];
};
/** Fußfeger: the heel drags a low blade of fire over the ground. */
const mow: Make = (stage, at, scene) => { const p = spotOf(at, "footR", scene.cast).setY(.05); return [...swing("footR", 211, { before: 5, after: 3, n: 110, size: .12, life: .4, burst: .7, along: V(0, .4, .8) })(stage, at, scene), puffs(stage, ring(scene.cast - F, V(0, .05, p.z * .3), { n: 26, speed: 1.7, size: .10, life: .36, r: .2, seed: 214 }), FLAME)]; };
/** How long she can fall (s): the fire of the dive goes on that long. */
export const DIVE_FIRE = .95;
/** Sturzflug: a comet with the fist in front, until she lands. */
const comet: Make = (stage, at, { cast, lands }) => {
  const random = randomFrom(221), wob = (k: number) => (random() - .5) * 2 * k, point = (name: Name) => (t: number, out: T.Vector3) => at(name, t, out), fist = point("palmR"), body = point("hips"), list: Puff[] = [], back: Puff[] = [], from = Math.max(.03, cast - 3 * F), ends = lands ?? DIVE_FIRE;
  for (let i = 0; i < 90; i++) { const t = from + (ends - from) * i / 90; list.push({ t, life: .16 + .08 * random(), at: V(wob(.05), wob(.05), wob(.05)), v: V(wob(.4), 1.4 + random(), -1.2 - random()), size: .15 + .06 * random(), heat: 1.15, long: 1.5, grow: 1, on: fist }); }
  for (let i = 0; i < 120; i++) { const t = from + (ends - from) * i / 120; back.push({ t, life: .24 + .14 * random(), at: V(wob(.2), wob(.3), wob(.2)), v: V(wob(.4), 2.6 + 1.6 * random(), -2 - 1.2 * random()), size: .17 + .09 * random(), heat: .85, long: 2, grow: .9, on: body }); }
  return [puffs(stage, back, BEHIND), puffs(stage, list, FLAME), blaze(stage, EMBER, follow(at, "palmR", [[from, 0], [from + .08, 1.1], [ends, 1.1], [ends + .15, 0]]))];
};
const SHARED_FIRE: Record<string, Make> = { kickHigh: swing("footL", 231, { before: 5 }), sweep: mow, airPunch: swing("palmR", 234, { size: .14, along: V(0, -.5, .8) }), jumpKick: swing("footR", 237, { size: .15, life: .32, along: V(0, -.5, .8) }), hammerFist: swing("palmR", 241, { before: 5, n: 90, size: .15, life: .34, burst: 1.5, wide: .8, along: V(0, -.3, .9) }), goldDive: comet, "fireLeap:out": vanish, "fireLeap:in": arrive };
/** Clips with fire in a match, hers and the shared ones. */
export const FIGHT_FIRE = Object.keys(SHARED_FIRE);

const MAKE: Record<string, Make> = { fightIdle: stand, charge: gather, cheer: match, punch: spark, cross: thrust, hook: slap, uppercut: jet, kickFront: heel, roundhouseKick: wheel, shoulder: wave, superPunch: nova, sunPulse: halo, meteorHammer: meteor, gasCloud: cloud, gasThrow: cloud, fireBall: ball, fireLeap: leap, throwPush: hurl };
export const MILI_EFFECTS = Object.keys(MAKE);

/** One attack of hers inside a scene: its clip begins `start` seconds into the timeline at its own time `from`. */
export interface MiliStep { id: string; scene: MiliScene; start?: number; from?: number }
/** `sample` poses the figures at a timeline position (s) and updates their world matrices; `more`: effects from other files. */
export function createMiliEffects(parent: T.Object3D, steps: readonly MiliStep[], figure: T.Object3D, foe: T.Object3D | undefined, sample: (t: number) => void, calm: boolean, more: Readonly<Record<string, Make>> = {}): Effect {
  const own = owner(), object = new T.Group(); object.name = `Effekt ${steps.map(s => s.id).join(" ")}`; parent.add(object);
  const all = steps.flatMap(({ id, scene, start = 0, from = 0 }) => {
    const shift = start - from, stage: Stage = { own, object, scene, figure, foe, calm, sample: t => sample(t + shift) }, make = MAKE[id] ?? SHARED_FIRE[id] ?? more[id];
    return make ? make(stage, read(stage, scene.clip), scene).map(part => (t: number) => part(t - shift)) : [];
  });
  return { object, update(t) { for (const part of all) part(t); }, dispose() { object.removeFromParent(); own.dispose(); } };
}
/** Colours of the burning kiss, for fireKiss.ts. */
export const KISS_LOOK = { ...FLAME, ramp: KISS };
export { EMBER, HOT, burst, course, ease, follow, glow, read, ring, spotOf, trail };
export type { Make, Read };

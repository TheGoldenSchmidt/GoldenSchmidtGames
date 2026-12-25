import { GK, goldenKombat, MOVES, SHOTS, type Act, type KombatState, type Kombatant, type Move } from "../../shared/matches/goldenKombat";
import { NEUTRAL_MATCH_INPUT } from "../../shared/matches/types";
import { STEP_AWAY as AWAY, STEP_BACK as BACK, sunk } from "../matches/games/kombatSpecials";
import { ULTIS, ultiPlace, ultiPose, valueAt, type UltiAct } from "../matches/games/kombatUlti";
import { FINISHERS, loserWay, type StagedFatality } from "./finishScene";

/**
 * A clip of the games' fight pack on the timeline of a scene, blended in from `start` over `blend` seconds. `keys` lead
 * through the clip as the game does: [time of the scene (s), phase of the clip], held before the first and after the
 * last one; without them the clip runs at its own speed.
 */
export interface SceneClip { id: string; start: number; from?: number; hold?: boolean; loop?: boolean; blend: number; keys?: [number, number][] }
/**
 * Where and when a special attack of Golden Kombat happens in the pilot's preview: the way of the figure, the opponent it
 * reaches and how that one answers. Times in seconds of the clip's timeline, places in metres from the attacker's start.
 * All numbers come from the rules (shared/matches/goldenKombat.ts), so the preview shows the attack as the game plays it.
 */
export interface SpecialScene {
  /** The shot leaves the hand, the ground is struck, the figure vanishes; the attack reaches the opponent; what it left behind is over. */
  cast: number; hit: number; end: number;
  /** The scene lasts this long. */
  length: number;
  /** Way of the attacker: forward and up. */
  way?: (t: number) => [number, number];
  /** The attacker is not to be seen between these times. */
  hidden?: [number, number];
  /** The attacker lands at this time and goes back to its guard. */
  lands?: number;
  /** What the attacker plays where the special borrows its clips from other moves. */
  act?: SceneClip[];
  /** What it plays with the clip of its own that waits beside them (src/figures/combatPilot8.json). */
  own?: SceneClip[];
  /** The fire the games light on The Hot Mili's borrowed clip (miliEffects.ts) and when it strikes. */
  fire?: { id: string; cast: number };
  /** The attacker faces back towards its start from this time on. */
  turned?: number;
  /** Moments for the marks of the timeline; default is the attacker's clip with its own marks. */
  marks?: { t: number; kind: "anticipation" | "contact" | "recovery" | "footDown"; label: string }[];
  /** Where the opponent stands, its way from there (towards the attacker is negative) and the clips it plays; from `turned` on it has turned round, between `hidden` it is not to be seen. */
  foe?: { at: number; way: (t: number) => [number, number]; turned?: number; hidden?: [number, number]; clips: SceneClip[] };
  /** Contacts of an attack that strikes more than once, one per blow; how far to both sides its last one reaches (m). */
  blows?: number[]; reach?: number;
  /** An ulti: which one, when its first blow lands (s) and where the attacker stands then (m). */
  ulti?: { act: UltiAct; start: number; base: number };
  /** What the camera keeps in view: height (or its course as [time, height]) and depth. */
  top?: number | [number, number][]; from: number; to: number;
  /** Where the action travels: the camera goes along, as [time, middle, depth]. */
  view?: [number, number, number][];
}
const { bann, kette, statue, fontaene } = SHOTS, half = GK.halfW, STILL = (): [number, number] => [0, 0];
const clamp = (x: number) => Math.min(1, Math.max(0, x)), smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
/** A shot of the rules reaches an opponent `at` metres away. */
const reach = (at: number, shot: { speed: number; r: number }, cast: number) => cast + (at - .7 - shot.r - half) / shot.speed;
/** Way of a body that starts with speed `v` and is braked by the floor. */
const slide = (v: number, t: number) => { const u = Math.min(Math.max(0, t), v / GK.friction); return v * u - GK.friction / 2 * u * u; };
/** Way of a step: full speed until `to` ms, then the floor brakes. */
const step = ([, to, speed]: readonly number[]) => (t: number): [number, number] => [Math.sign(speed) * (Math.abs(speed) * Math.min(t, to / 1000) + slide(Math.abs(speed), t - to / 1000)), 0];
const idle = (start: number, blend = .2) => ({ id: "fightIdle", start, loop: true, blend });

function goldBind(): SpecialScene {
  const at = 2.1, cast = MOVES.gBann.shot.at / 1000, hit = reach(at, bann, cast), end = hit + bann.hit.stun / 1000;
  // Bound: the flinch freezes while the rings hold.
  return { cast, hit, end, length: end + .4, from: -.45, to: at + .55, foe: { at, way: STILL, clips: [idle(0, 0), { id: "hitLight", start: hit, from: .02, hold: true, blend: .05 }, idle(end, .25)] } };
}
function goldStatue(): SpecialScene {
  const cast = MOVES.gStatue.shot.at / 1000, end = cast + statue.life / 1000;
  return { cast, hit: cast, end, length: end + .45, from: -.5, to: 1.9, top: 2.2 };
}
function goldDive(): SpecialScene {
  const [vx, vy] = MOVES.gDive.dive, high = 1.9, fall = (t: number) => high + vy * t - GK.gravity / 2 * t * t, hit = MOVES.gDive.hits[0].from / 1000 + .05;
  const lands = (Math.sqrt(vy * vy + 2 * GK.gravity * high) + vy) / GK.gravity, at = vx * lands + .62;
  return { cast: 0, hit, end: lands, lands, length: 1.15, way: t => [vx * Math.min(t, lands), t < lands ? fall(t) : 0], from: -.35, to: at + .75, top: 3.6,
    foe: { at, way: t => [slide(MOVES.gDive.hits[0].push, t - hit), 0], clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .6)] } };
}
function chainHook(): SpecialScene {
  const at = 2.2, cast = MOVES.sKette.shot.at / 1000, hit = reach(at, kette, cast), pull = [hit + .06, hit + .27];
  // The rules move the hooked opponent at once; the eye needs the way.
  return { cast, hit, end: pull[1], length: 1.35, from: -.8, to: at + .5, foe: { at, way: t => [(kette.pull - at) * smooth((t - pull[0]) / (pull[1] - pull[0])), 0], clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .7)] } };
}
function shadowGeyser(): SpecialScene {
  const at = 1.9, cast = MOVES.sFontaene.shot.at / 1000, hit = cast + fontaene.arm / 1000, end = cast + fontaene.life / 1000, [vx, vy] = fontaene.hit.launch!;
  const g = GK.juggleGravity * (1 + GK.juggleWeight), air = 2 * vy / g, down = hit + air;
  return { cast, hit, end, length: down + .55, from: -.45, to: at + .8, top: [[hit - .05, 2.15], [hit + .22, 4]],
    foe: { at, way: t => { const u = Math.min(air, Math.max(0, t - hit)); return [vx * u, Math.max(0, vy * u - g / 2 * u * u)]; }, clips: [idle(0, 0), { id: "airHit", start: hit, loop: true, blend: .05 }, { id: "knockdown", start: down - .06, from: .3, blend: .1 }] } };
}
function portKick(): SpecialScene {
  const at = 1.9, port = MOVES.sPort.port / 1000, high = 2.6, fall = (t: number) => high - (t - port) - GK.gravity / 2 * (t - port) ** 2, lands = port + (Math.sqrt(1 + 2 * GK.gravity * high) - 1) / GK.gravity;
  // Reached when the heel comes down to the shoulders; the body it lands on gives way.
  const hit = port + (Math.sqrt(1 + 2 * GK.gravity * (high - 1.7)) - 1) / GK.gravity, x = at - .35;
  return { cast: MOVES.sPort.port / 1000 - .05, hit, end: lands, lands, length: 1.25, way: t => [t < port ? 0 : x, t < port ? 0 : t < lands ? fall(t) : 0], hidden: [port - .05, port + .017], from: -.45, to: at + 1, top: 4.25,
    foe: { at, way: t => [2.4 * slide(MOVES.sPort.hits[0].push, (t - hit) * .7), 0], clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .7)] } };
}
const stepping = (rule: readonly number[]): SpecialScene => { const way = step(rule), far = way(1)[0]; return { cast: 0, hit: 0, end: rule[1] / 1000, length: .75, way, from: Math.min(0, far) - .55, to: Math.max(0, far) + .65 }; };

// ---- the six the factions had from the start: played by the rules themselves ----------------------

type Seen = Pick<Kombatant, "x" | "y" | "face" | "act" | "actAt" | "stun" | "stunUntil" | "hurtAt" | "fired"> & { shot?: number };
/**
 * The supers both factions had before the ultis, as the rules kept them: still in the pilot, under
 * "Nicht im Spiel". The games no longer play them.
 */
export const FORMER_SUPERS = {
  gSuper: { ms: 1150, special: true, inv: [0, 220], step: [0, 260, 9], hits: [
    { from: 150, to: 300, x: .85, y: 1.2, r: .6, dmg: 10, level: "mid", stun: 1000, block: 420, push: 0, chip: .25 },
    { from: 480, to: 560, x: .9, y: 1.2, r: .9, dmg: 8, level: "mid", stun: 800, block: 0, push: 0, link: true },
    { from: 800, to: 880, x: .9, y: 1.2, r: .9, dmg: 12, level: "mid", stun: 0, block: 0, push: 0, link: true, launch: [7, 9] }] },
  sSuper: { ms: 1250, special: true, inv: [0, 240], step: [0, 240, 10], hits: [
    { from: 150, to: 280, x: .85, y: 1.2, r: .6, dmg: 8, level: "mid", stun: 1100, block: 420, push: 0, chip: .25 },
    { from: 450, to: 520, x: .9, y: 1.2, r: .9, dmg: 5, level: "mid", stun: 900, block: 0, push: 0, link: true },
    { from: 650, to: 720, x: .9, y: 1.2, r: .9, dmg: 5, level: "mid", stun: 700, block: 0, push: 0, link: true },
    { from: 850, to: 930, x: .9, y: 1.2, r: .9, dmg: 9, level: "mid", stun: 0, block: 0, push: 0, link: true, launch: [6, 9] }] }
} satisfies Record<"gSuper" | "sSuper", Move>;
/** Lets the rules play one of the former supers; afterwards they are the games' again. */
function formerly<X>(act: keyof typeof FORMER_SUPERS, run: () => X): X {
  const rules = MOVES as Record<string, Move>, today = rules[act]; rules[act] = FORMER_SUPERS[act];
  try { return run(); } finally { rules[act] = today; }
}
/** Lets the rules play `act` against an opponent `at` metres away, who may strike with `blow` at `blowAt` (s), or from a jump `high` metres up; one frame per 10 ms, places from the attacker's start. */
function play(act: Act, at: number, length: number, blow?: Act, blowAt = 0, high = 0) {
  const s: KombatState = { id: "goldenkombat", seed: 1, rng: 1, time: 0, done: false, events: [], eventSeq: 0, game: undefined as never,
    players: ["a", "b"].map((id, i) => ({ id, style: i, team: i, input: { ...NEUTRAL_MATCH_INPUT }, inputUntil: 1e9, inputSeq: 0, usedA: 0, usedB: 0, usedN: 0, played: true, gone: false, rtt: 0 })) };
  const g = s.game = goldenKombat.create(s), [me, foe] = [g.players.a, g.players.b], from = -at / 2, me1: Seen[] = [], foe1: Seen[] = [];
  g.phase = "fight"; me.faction = act.startsWith("g") ? "garde" : act.startsWith("f") ? "flammen" : "schatten"; foe.faction = me.faction === "garde" ? "schatten" : "garde";
  me.x = from; foe.x = from + at; me.act = act; if (high) { me.y = high; me.ground = false; }
  const look = (k: Kombatant): Seen => ({ x: k.x - from, y: k.y, face: k.face, act: k.act, actAt: k.actAt / 1000, stun: k.stun, stunUntil: k.stunUntil / 1000, hurtAt: k.hurtAt / 1000, fired: k.fired });
  for (let i = 0; i <= Math.ceil(length * 100); i++) {
    if (i) { s.time += 10; goldenKombat.step(s, .01); }
    if (blow && i === Math.round(blowAt * 100)) { foe.act = blow; foe.actAt = s.time; }
    const shot = g.shots.find(x => x.owner === "a"); me1.push({ ...look(me), ...(shot ? { shot: shot.x - from } : {}) }); foe1.push(look(foe));
  }
  const way = (list: Seen[], zero: number) => (t: number): [number, number] => {
    const f = clamp(t / length) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(f)), a = list[i], b = list[i + 1];
    // A step through the floor is not a way between two places.
    const u = Math.abs(b.x - a.x) > 1 ? 0 : f - i;
    return [a.x + (b.x - a.x) * u - zero, a.y + (b.y - a.y) * u];
  };
  const when = (list: Seen[], is: (x: Seen) => boolean) => { const i = list.findIndex(is); return i < 0 ? undefined : i / 100; };
  return { me: me1, foe: foe1, way: way(me1, 0), foeWay: way(foe1, at), when, hit: when(foe1, x => x.hurtAt >= 0)!, turned: when(foe1, x => x.face > 0 && x.stun === "") };
}
/** The clips the opponent answers with, as the game picks and stretches them (KombatGame.Views.cs). */
function answers(list: Seen[]): SceneClip[] {
  const out: SceneClip[] = [idle(0, 0)]; let was = "";
  list.forEach((x, i) => {
    // Every blow of a super starts the flinch anew.
    const now = x.stun === "hit" ? `hit ${x.hurtAt}` : x.stun || x.act; if (now === was) return; was = now;
    const t = i / 100, end = x.stunUntil;
    if (x.stun === "hit") out.push({ id: end - t > .35 ? "hit" : "hitLight", start: t, blend: .04, keys: [[t, 0], [end, 1]] });
    else if (x.stun === "air") out.push({ id: "airHit", start: t, blend: .05 });
    else if (x.stun === "down") out.push({ id: "knockdown", start: t, blend: .08, keys: [[t, 0], [end, 1]] });
    else if (x.act === "getup") out.push({ id: "getUp", start: t, blend: .08, keys: [[t, 0], [t + GK.getupMs / 1000, 1]] });
    else if (x.act) { const h = (MOVES as Record<string, { ms: number; hits?: readonly { from: number; to: number }[] }>)[x.act], hit = h.hits![0]; out.push({ id: "cross", start: t, blend: .05, keys: [[t, 0], [t + (hit.from + hit.to) / 2000, CROSS], [t + h.ms / 1000, 1]] }); }
    else out.push(idle(t));
  });
  return out;
}

/** Phase of the blow in the clips the game borrows (CombatClips.json), of the throw and of the slide (KombatMotion.cs). */
const CROSS = .294, HOOK = .353, PARRY = .286, THROW = [4 / 40, 11 / 40, 30 / 40], SLIDE = 13 / 25;
/**
 * The clips of their own that wait for approval, with their length in frames: the scene leads them through the moments of the
 * rules, given as [time (s), frame] (scripts/combat-pilot8-test.ts holds both against the catalogues).
 */
export const OWN_FRAMES = { goldCoin: 19, goldShield: 23, goldCounter: 17, goldCrown: 20, shadowBlade: 16, shadowStep: 25, shadowSlide: 20, fireHook: 20, fireStar: 12 } as const;
const led = (id: keyof typeof OWN_FRAMES, moments: [number, number][], blend = 0): SceneClip => ({ id, start: moments[0][0], blend, keys: moments.map(([t, frame]) => [t, frame / OWN_FRAMES[id]]) });
/** Off the ground with the blow: the clip of its own holds its last pose until the landing. */
const landing = (lands: number): SceneClip[] => [borrowed("land", lands, [[lands, .15], [lands + ms(GK.landMs), .69]], .03), idle(lands + ms(GK.landMs), .15)];
const ms = (x: number) => x / 1000, borrowed = (id: string, start: number, keys: [number, number][], blend = .05): SceneClip => ({ id, start, blend, keys });
/** Goldtaler and Schattenklinge: thrown out of the hand, they reach the opponent and are gone. */
function thrown(act: "gTaler" | "sKlinge", name: string, own: "goldCoin" | "shadowBlade", leaves: number): SpecialScene {
  const at = 2.7, move = MOVES[act], cast = ms(move.shot.at), end = ms(move.ms), length = 1.25, run = play(act, at, length);
  return { cast, hit: run.hit, end, length, from: -.85, to: at + .6, act: [idle(0, 0), borrowed("throw", 0, [[0, THROW[0]], [cast, THROW[1]], [end, THROW[2]]]), idle(end, .12)],
    own: [led(own, [[0, 0], [cast, leaves], [end, OWN_FRAMES[own]]]), idle(end, .12)],
    marks: [{ t: cast, kind: "anticipation", label: `${name} verlässt die Hand` }, { t: run.hit, kind: "contact", label: "Treffer" }, { t: end, kind: "recovery", label: "Zug endet" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) } };
}
/** Goldschild: the opponent strikes into the raised shield; the caught blow turns into the counter that throws it back. */
function goldShield(): SpecialScene {
  const at = 1.35, length = 2.6, run = play("gSchild", at, length, "sFS", .2), hit = run.when(run.me, x => x.act === "gKonter")!, end = hit + ms(MOVES.gKonter.ms), down = run.when(run.foe, x => x.stun === "down")!;
  const from = ms(GK.parry[0]);
  return { cast: from, hit, end, length: 1.95, from: -.6, to: at + 2.3, top: [[hit, 2.2], [hit + .2, 3.1]], act: [idle(0, 0), borrowed("parry", 0, [[0, 0], [from, PARRY]]), borrowed("hook", hit, [[hit, HOOK], [end, 1]], .03), idle(end, .12)],
    own: [led("goldShield", [[0, 0], [from, 2], [ms(MOVES.gSchild.ms), 23]]), led("goldCounter", [[hit, 2], [end, 17]], .03), idle(end, .12)],
    marks: [{ t: from, kind: "anticipation", label: "Schild steht" }, { t: hit, kind: "contact", label: "Abgefangen, Konter" }, { t: down, kind: "footDown", label: "Gegner fällt" }, { t: end, kind: "recovery", label: "Konter endet" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) } };
}
/** Kronensturz and Flammenhaken: up with the blow, the opponent flies higher and longer. */
function riser(act: "gSturz" | "fHaken", own: "goldCrown" | "fireHook", over: string): SpecialScene {
  const at = .95, [from, to] = [MOVES[act].hits[0].from, MOVES[act].hits[0].to].map(ms), length = 1.75, run = play(act, at, length), lift = ms(MOVES[act].rise[0]), lands = run.when(run.me, x => x.act === "land")!, blow = (from + to) / 2;
  return { cast: lift, hit: run.hit, end: to, length, way: run.way, lands, from: -.55, to: at + 2.2, top: [[lift - .06, 2.5], [lift + .24, 4.7]],
    act: [idle(0, 0), borrowed("uppercut", 0, [[0, 0], [blow, 8 / 20], [to, 10 / 20]]), { id: "ninjaAir", start: to, loop: true, blend: .12 }, ...landing(lands)],
    // A frame of stretching after the rules' first contact; the rest runs at the clip's own speed.
    own: [led(own, [[0, 0], [lift, 3], [run.hit + .035, 5], [run.hit + .035 + 15 / 30, 20]]), ...landing(lands)],
    marks: [{ t: lift, kind: "anticipation", label: "Absprung" }, { t: run.hit, kind: "contact", label: "Treffer" }, { t: to, kind: "recovery", label: over }, { t: lands, kind: "footDown", label: "Landung" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) } };
}
/** Flammenhaken: the same way up; today the fist takes the fire along. */
const fireHook = (): SpecialScene => { const { from, to } = MOVES.fHaken.hits[0]; return { ...riser("fHaken", "fireHook", "Flammenrad verlischt"), fire: { id: "uppercut", cast: (from + to) / 2000 } }; };
/** Sternschnuppe: from the top of a jump down on the opponent, who falls back. */
function fireStar(): SpecialScene {
  const high = 2.25, length = 1.45, falls = MOVES.fDive.dive, fell = (Math.sqrt(falls[1] ** 2 + 2 * GK.gravity * high) + falls[1]) / GK.gravity, at = falls[0] * fell + .5, run = play("fDive", at, length, undefined, 0, high), lands = run.when(run.me, x => x.y <= 0)!;
  return { cast: 0, hit: run.hit, end: lands, lands, length, way: run.way, from: -.4, to: at + run.foeWay(length)[0] + .85, top: [[0, 4.5], [lands, 3.3], [lands + .3, 2.6]], fire: { id: "goldDive", cast: ms(MOVES.fDive.hits[0].from) },
    act: [{ id: "goldDive", start: 0, blend: 0 }, idle(lands + .06, .22)], own: [led("fireStar", [[0, 0], [run.hit + .02, 4], [lands, 7]]), ...landing(lands)],
    marks: [{ t: run.hit, kind: "contact", label: "Treffer" }, { t: lands, kind: "footDown", label: "Aufschlag" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) } };
}
/** Sichelrutsch: low along the floor through the opponent's legs. */
function shadowSlide(): SpecialScene {
  const at = 2, [go, stop] = MOVES.sRutsch.step.map(ms), [from, to] = [MOVES.sRutsch.hits[0].from, MOVES.sRutsch.hits[0].to].map(ms), end = ms(MOVES.sRutsch.ms), length = 1.6, run = play("sRutsch", at, length);
  return { cast: go, hit: run.hit, end: stop, length, way: run.way, from: -.55, to: run.foeWay(length)[0] + at + .9, act: [idle(0, 0), borrowed("slideStart", 0, [[0, 0], [(from + to) / 2, SLIDE], [end, 1]]), idle(end, .14)],
    own: [led("shadowSlide", [[0, 0], [run.hit, 4], [end, 20]]), idle(end, .14)],
    marks: [{ t: go, kind: "anticipation", label: "Rutscht los" }, { t: run.hit, kind: "contact", label: "Treffer" }, { t: end, kind: "recovery", label: "Zug endet" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) } };
}
/** Schattenschritt: through the floor under the opponent, who turns too late. */
function shadowStep(): SpecialScene {
  const at = 1.6, [from, to] = [MOVES.sSchritt.hits[0].from, MOVES.sSchritt.hits[0].to].map(ms), end = ms(MOVES.sSchritt.ms), length = 1.55, run = play("sSchritt", at, length), blow = (from + to) / 2, start = .28;
  return { cast: AWAY, hit: run.hit, end, length, way: t => [run.way(t)[0], -sunk(t)], hidden: [AWAY, BACK], turned: run.when(run.me, x => x.face < 0), from: -.9, to: at + 1.75,
    act: [idle(0, 0), borrowed("cross", start, [[start, 0], [blow, CROSS], [end, 1]]), idle(end, .12)],
    own: [led("shadowStep", [[0, 0], [AWAY, 6], [run.hit, 12], [end, 25]]), idle(end, .12)],
    marks: [{ t: AWAY, kind: "anticipation", label: "Im Schatten" }, { t: BACK, kind: "footDown", label: "Hinter dem Gegner" }, { t: run.hit, kind: "contact", label: "Treffer" }, { t: end, kind: "recovery", label: "Zug endet" }],
    foe: { at, way: run.foeWay, turned: run.turned, clips: answers(run.foe) } };
}
/** Sichelmond: down from a jump with the sickle, then the blades run out to both sides and throw the opponent into the air. */
function shadowMoon(): SpecialScene {
  const at = 1.75, length = 1.9, { hits, slam } = MOVES.sMond, run = play("sMond", at, length, undefined, 0, 1.9);
  return { cast: 0, hit: ms(slam[1]), end: ms(hits[1].to), length, way: run.way, from: -.75, to: at + run.foeWay(length)[0] + .75, top: [[.12, 3.85], [.42, 2.75], [.8, 2.75], [1.1, 2.75]], blows: [ms(hits[0].from), ms(hits[1].from)], reach: hits[1].x + hits[1].r,
    foe: { at, way: run.foeWay, clips: answers(run.foe) } };
}

// ---- ultis, old and new, and fatalities -------------------------------------------------------------------------

/** Phases of the blows a super strings together (CombatClips.json): entry in a chain, contact, where the next one takes over. */
const CHAIN: Record<string, [number, number, number]> = { punch: [0, .308, .538], cross: [.059, .294, .412], hook: [.059, .353, .529], uppercut: [.05, .35, .6], kickHigh: [.048, .429, .857] };
/**
 * The blows of a super, each in the clip and the stretch of time the game gives it (KombatMotion.cs). The game strikes in the
 * middle of a hit window; here the blow stands at `at`, when the rules let it land, so blow, light and answer are one moment.
 */
function blows(act: "gSuper" | "sSuper", ids: string[], at: number[]) {
  const move = FORMER_SUPERS[act], hits = move.hits, end = ms(move.ms), between = (i: number) => ms(hits[i].to + hits[i + 1].from) / 2;
  return { end, clips: [...ids.map((id, i) => { const [enter, contact, leave] = CHAIN[id], from = i ? between(i - 1) : 0, last = i === ids.length - 1; return borrowed(id, from, [[from, i ? enter : 0], [at[i], contact], [last ? end : between(i), last ? 1 : leave]], i ? .04 : 0); }), idle(end, .14)] };
}
/** Moments a super lands, by the rules. */
const landed = (foe: Seen[]) => foe.flatMap((x, i) => i && x.hurtAt !== foe[i - 1].hurtAt ? [x.hurtAt] : []);
/** Goldene Faust, the super of the Garde before its ulti: three blows in a row, the last one throws the opponent far away. */
function goldFist(): SpecialScene {
  const at = 2.6, length = 1.95, run = formerly("gSuper", () => play("gSuper", at, length)), hits = landed(run.foe), { end, clips } = blows("gSuper", ["punch", "cross", "uppercut"], hits), far = run.way(end)[0], down = run.when(run.foe, x => x.stun === "down")!;
  return { cast: ms(FORMER_SUPERS.gSuper.step[1]), hit: run.hit, end, length, way: run.way, act: clips, from: -.6, to: at + run.foeWay(length)[0] + .7, top: [[hits[1] + .08, 2.25], [hits[2], 2.95], [hits[2] + .3, 3.2]],
    view: [[0, 1.15, 3.7], [hits[0] + .1, far + .3, 2.9], [hits[2], far + .45, 2.9], [hits[2] + .5, far + 2.35, 6]],
    marks: [...hits.map((t, i) => ({ t, kind: "contact" as const, label: `Treffer ${i + 1}` })), { t: end, kind: "recovery", label: "Zug endet" }, { t: down, kind: "footDown", label: "Gegner fällt" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) }, blows: hits };
}
/** Tausend Schatten, the super of the Schattenklan before its ulti: four blows, and with each one more shadows strike along. */
function thousandShadows(): SpecialScene {
  const at = 2.6, length = 2, run = formerly("sSuper", () => play("sSuper", at, length)), hits = landed(run.foe), { end, clips } = blows("sSuper", ["punch", "cross", "hook", "kickHigh"], hits), far = run.way(end)[0], down = run.when(run.foe, x => x.stun === "down")!;
  return { cast: ms(FORMER_SUPERS.sSuper.step[1]), hit: run.hit, end, length, way: run.way, act: clips, from: -.6, to: at + run.foeWay(length)[0] + .7, top: [[hits[3] - .06, 2.25], [hits[3] + .3, 3.1]],
    view: [[0, 1.15, 3.7], [hits[0] + .1, far + .4, 3.3], [hits[3], far + .55, 3.3], [hits[3] + .5, far + 2.2, 6]],
    marks: [...hits.map((t, i) => ({ t, kind: "contact" as const, label: `Treffer ${i + 1}` })), { t: end, kind: "recovery", label: "Zug endet" }, { t: down, kind: "footDown", label: "Gegner fällt" }],
    foe: { at, way: run.foeWay, clips: answers(run.foe) }, blows: hits };
}
/**
 * The ultis the games play: the super's first blow opens, then both bodies follow the course of kombatUlti.ts, clip by clip
 * and place by place; from the last blow on the rules let the opponent fly.
 */
function ulti(opener: "gSuper" | "sSuper" | "fSuper", act: UltiAct, blow: (i: number) => string, tall: [number, number][]): SpecialScene {
  const at = 2.2, plan = ULTIS[act], long = ms(plan.length), run = play(opener, at, at + long), start = run.when(run.me, x => x.act === act)!, last = start + ms(plan.last), over = start + ms(MOVES[act].ms), length = start + long;
  const base = run.way(start)[0], staged = (role: "by" | "on", t: number) => { const [z, y] = ultiPlace(act, role, (t - start) * 1000); return [base + z, y] as [number, number]; };
  /** The clips of one of the two, each led through its phases as the game does. */
  const course = (role: "by" | "on", end: number): SceneClip[] => plan[role].cuts.map((cut, i, all) => {
    const to = all[i + 1]?.from ?? end, n = Math.max(1, Math.ceil((to - cut.from) / 40));
    return { id: cut.clip, start: start + ms(cut.from), blend: ms(cut.blend ?? 60), keys: Array.from({ length: n + 1 }, (_, k) => { const t = Math.min(to - .01, cut.from + (to - cut.from) * k / n); return [start + ms(t), ultiPose(act, role, t, end).phase] as [number, number]; }) };
  });
  const flown = answers(run.foe).filter(c => c.start >= last - .005 && c.start < length), hits = MOVES[act].hits.map(h => start + ms(h.from)), far = at + run.foeWay(length)[0], middle = base + GK.ultiGap / 2;
  return { cast: ms(MOVES[opener].step[1]), hit: start, end: over, length, from: -.6, to: far + .7, hidden: plan.by.gone?.map(t => start + ms(t)) as [number, number] | undefined,
    way: t => t < start ? run.way(t) : staged("by", t), act: [idle(0, 0), borrowed("cross", 0, [[0, 0], [start, plan.by.cuts[0].a]]), ...course("by", MOVES[act].ms), idle(over, .15)],
    // The camera comes as near as in the game, and goes along with the last blow.
    view: [[0, at / 2, at + 1.5], [start, middle, 3.9], ...plan.zoom.filter(([t]) => t > 0 && t < plan.last).map(([t]) => [start + ms(t), middle, 4.4 / valueAt(plan.zoom, t)] as [number, number, number]), [last, middle + .15, 4], [last + .55, (base + far) / 2, far - base + 1.9]],
    top: tall.map(([t, high]) => [start + ms(t), high]),
    marks: [{ t: start, kind: "anticipation", label: "Eröffnung trifft, kein Entkommen" }, ...hits.map((t, i) => ({ t, kind: "contact" as const, label: i === hits.length - 1 ? "Letzter Schlag" : blow(i) })), { t: over, kind: "recovery", label: "Zug endet" }],
    foe: { at, way: t => { if (t < start || t >= last) return run.foeWay(t); const [z, y] = staged("on", t); return [z - at, y]; }, clips: [idle(0, 0), ...course("on", plan.last), ...flown] }, blows: hits, ulti: { act, start, base } };
}
/** Both fatalities begin after this short look at the winner and the dizzy loser (s). */
const FINISH = .25;
/** What both fatalities share: the winner takes the pose of its faction and keeps it, the loser goes the way of the scene. */
function finisher(id: StagedFatality) {
  const { at, hit, end, clip, takes, gone } = FINISHERS[id];
  return { cast: FINISH, hit: FINISH + hit, end: FINISH + end, length: FINISH + ms(GK.fatalityMs), from: -.6, act: [idle(0, 0), borrowed(clip, FINISH, [[FINISH, 0], [FINISH + takes, 1]], .1)],
    foe: { at, way: (t: number) => loserWay(id, t - FINISH), hidden: [FINISH + gone, 99] as [number, number] } };
}
/** Goldene Statue: gold climbs up the loser with a ring of light, the statue cracks and bursts into coins. */
function statueFinish(): SpecialScene {
  const plan = finisher("statue");
  return { ...plan, to: plan.foe.at + 1.1, top: 2.5,
    marks: [{ t: FINISH, kind: "anticipation", label: "Lichtsäule" }, { t: plan.hit, kind: "contact", label: "Erstarrt" }, { t: plan.end, kind: "footDown", label: "Zerspringt" }],
    foe: { ...plan.foe, clips: [{ id: "dizzy", start: 0, blend: 0, keys: [[0, 0], [plan.hit, .97]] }] } };
}
/** Schattenschlund: a maw of shadow opens under the loser, arms drag them down and it snaps shut. */
function shadowMaw(): SpecialScene {
  const plan = finisher("schlund");
  return { ...plan, to: plan.foe.at + 1.6, top: 2.6,
    marks: [{ t: FINISH, kind: "anticipation", label: "Schlund öffnet sich" }, { t: plan.hit, kind: "contact", label: "Hinabgezogen" }, { t: plan.end, kind: "footDown", label: "Schnappt zu" }],
    foe: { ...plan.foe, clips: [{ id: "dizzy", start: 0, loop: true, blend: 0 }] } };
}

/** By clip of the stages 6 and 7 (src/figures/combatPilot6.json, combatPilot7.json), then what borrows its clips from other moves: eight specials whose own clips wait beside them (combatPilot8.json, combatPilot8Mili.json), the former supers, the ultis and two fatalities. */
export const SPECIAL_SCENES = { goldBind: goldBind(), goldStatue: goldStatue(), goldDive: goldDive(), chainHook: chainHook(), shadowGeyser: shadowGeyser(), portKick: portKick(), dashStep: stepping(MOVES.gDash.step), backStep: stepping(MOVES.gEvade.step), shadowMoon: shadowMoon(),
  goldCoin: thrown("gTaler", "Goldtaler", "goldCoin", 8), goldShield: goldShield(), goldCrown: riser("gSturz", "goldCrown", "Krone zerbricht"), shadowBlade: thrown("sKlinge", "Schattenklinge", "shadowBlade", 5), shadowSlide: shadowSlide(), shadowStep: shadowStep(), fireHook: fireHook(), fireStar: fireStar(),
  goldFist: goldFist(), thousandShadows: thousandShadows(),
  sunAnvil: ulti("gSuper", "gUlti", i => i ? `Hammerschlag ${i}` : "Auf den Amboss", [[0, 2.3], [400, 2.6], [860, 2.4], [2200, 2.4], [2750, 3.3], [3200, 3.3], [3500, 3.1]]),
  thousandBlades: ulti("sSuper", "sUlti", i => i < 5 ? `Schatten ${i + 1}` : "Klingen aus dem Boden", [[0, 2.3], [2000, 2.3], [2400, 4.9], [3040, 4.9], [3500, 3.1]]), hellEmbrace: ulti("fSuper", "fUlti", i => ["Klauen packen zu", "Zerquetscht", "Zu Boden geschlagen"][i], [[0, 2.3], [500, 2.75], [1600, 2.75], [1950, 3.3], [2240, 2.6], [3180, 2.6], [3320, 3.5], [3600, 4.2]]),
  statueFinish: statueFinish(), shadowMaw: shadowMaw() } satisfies Record<string, SpecialScene>;
export type SpecialId = keyof typeof SPECIAL_SCENES;
export const specialScene = (id: string | undefined): SpecialScene | undefined => id === undefined ? undefined : (SPECIAL_SCENES as Record<string, SpecialScene>)[id];
/** A way per frame of 1/30 s, as the stage plays it. */
export const framesOf = (way: (t: number) => [number, number], length: number) => Array.from({ length: Math.ceil(length * 30) + 1 }, (_, i) => way(i / 30));

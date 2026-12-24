import { GK, MOVES, SHOTS } from "../../shared/matches/goldenKombat";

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
  /** Where the opponent stands, its way from there (towards the attacker is negative) and the clips it plays, from the pilot pack of `tier`. */
  foe?: { at: number; way: (t: number) => [number, number]; tier: 2 | 5 | 7; clips: { id: string; start: number; from?: number; hold?: boolean; loop?: boolean; blend: number }[] };
  /** What the camera keeps in view: height (or its course as [time, height]) and depth. */
  top?: number | [number, number][]; from: number; to: number;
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
  return { cast, hit, end, length: end + .4, from: -.45, to: at + .55, foe: { at, way: STILL, tier: 5, clips: [idle(0, 0), { id: "hitLight", start: hit, from: .02, hold: true, blend: .05 }, idle(end, .25)] } };
}
function goldStatue(): SpecialScene {
  const cast = MOVES.gStatue.shot.at / 1000, end = cast + statue.life / 1000;
  return { cast, hit: cast, end, length: end + .45, from: -.5, to: 1.9, top: 2.2 };
}
function goldDive(): SpecialScene {
  const [vx, vy] = MOVES.gDive.dive, high = 1.9, fall = (t: number) => high + vy * t - GK.gravity / 2 * t * t, hit = MOVES.gDive.hits[0].from / 1000 + .05;
  const lands = (Math.sqrt(vy * vy + 2 * GK.gravity * high) + vy) / GK.gravity, at = vx * lands + .62;
  return { cast: 0, hit, end: lands, lands, length: 1.15, way: t => [vx * Math.min(t, lands), t < lands ? fall(t) : 0], from: -.35, to: at + .75, top: 3.6,
    foe: { at, way: t => [slide(MOVES.gDive.hits[0].push, t - hit), 0], tier: 5, clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .6)] } };
}
function chainHook(): SpecialScene {
  const at = 2.2, cast = MOVES.sKette.shot.at / 1000, hit = reach(at, kette, cast), pull = [hit + .06, hit + .27];
  // The rules move the hooked opponent at once; the eye needs the way.
  return { cast, hit, end: pull[1], length: 1.35, from: -.8, to: at + .5, foe: { at, way: t => [(kette.pull - at) * smooth((t - pull[0]) / (pull[1] - pull[0])), 0], tier: 5, clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .7)] } };
}
function shadowGeyser(): SpecialScene {
  const at = 1.9, cast = MOVES.sFontaene.shot.at / 1000, hit = cast + fontaene.arm / 1000, end = cast + fontaene.life / 1000, [vx, vy] = fontaene.hit.launch!;
  const g = GK.juggleGravity * (1 + GK.juggleWeight), air = 2 * vy / g, down = hit + air;
  return { cast, hit, end, length: down + .55, from: -.45, to: at + .8, top: [[hit - .05, 2.15], [hit + .22, 4]],
    foe: { at, way: t => { const u = Math.min(air, Math.max(0, t - hit)); return [vx * u, Math.max(0, vy * u - g / 2 * u * u)]; }, tier: 2, clips: [idle(0, 0), { id: "airHit", start: hit, loop: true, blend: .05 }, { id: "knockdown", start: down - .06, from: .3, blend: .1 }] } };
}
function portKick(): SpecialScene {
  const at = 1.9, port = MOVES.sPort.port / 1000, high = 2.6, fall = (t: number) => high - (t - port) - GK.gravity / 2 * (t - port) ** 2, lands = port + (Math.sqrt(1 + 2 * GK.gravity * high) - 1) / GK.gravity;
  // Reached when the heel comes down to the shoulders; the body it lands on gives way.
  const hit = port + (Math.sqrt(1 + 2 * GK.gravity * (high - 1.7)) - 1) / GK.gravity, x = at - .35;
  return { cast: MOVES.sPort.port / 1000 - .05, hit, end: lands, lands, length: 1.25, way: t => [t < port ? 0 : x, t < port ? 0 : t < lands ? fall(t) : 0], hidden: [port - .05, port + .017], from: -.45, to: at + 1, top: 4.25,
    foe: { at, way: t => [2.4 * slide(MOVES.sPort.hits[0].push, (t - hit) * .7), 0], tier: 5, clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .7)] } };
}
const stepping = (rule: readonly number[]): SpecialScene => { const way = step(rule), far = way(1)[0]; return { cast: 0, hit: 0, end: rule[1] / 1000, length: .75, way, from: Math.min(0, far) - .55, to: Math.max(0, far) + .65 }; };

/** By clip of stage 6 (src/figures/combatPilot6.json). */
export const SPECIAL_SCENES = { goldBind: goldBind(), goldStatue: goldStatue(), goldDive: goldDive(), chainHook: chainHook(), shadowGeyser: shadowGeyser(), portKick: portKick(), dashStep: stepping(MOVES.gDash.step), backStep: stepping(MOVES.gEvade.step) } satisfies Record<string, SpecialScene>;
export type SpecialId = keyof typeof SPECIAL_SCENES;
export const specialScene = (id: string | undefined): SpecialScene | undefined => id === undefined ? undefined : (SPECIAL_SCENES as Record<string, SpecialScene>)[id];
/** A way per frame of 1/30 s, as the stage plays it. */
export const framesOf = (way: (t: number) => [number, number], length: number) => Array.from({ length: Math.ceil(length * 30) + 1 }, (_, i) => way(i / 30));

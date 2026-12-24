import catalog from "../figures/combatPilotMili.json";
import { clips as SHARED } from "../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { GK, SHOTS } from "../../shared/matches/goldenKombat";
import type { SpecialScene } from "./specialScene";

/**
 * Where and when The Hot Mili's attacks happen in the pilot's preview: the moments come from her clips
 * (src/figures/combatPilotMili.json), the opponents and their answers from here. Times in seconds, places in metres
 * from her start. Opponents play the clips of public/models/lab/mili-foe.*.glb.
 */
export interface MiliScene extends SpecialScene {
  /** Length of her clip (s). */
  clip: number;
  /** The clip repeats with this length (s). */
  loop?: number;
  /** She keeps the last pose instead of going back to her guard. */
  stays?: boolean;
  /** Something leaves her before the blow: the first and the last moment of it. */
  puff?: [number, number];
  /** The camera goes along (see PilotScene.pan). */
  pan?: readonly (readonly [number, number, number])[];
  /** The opponent is dazed from … to …, with its head in the cloud. */
  dazed?: [number, number];
  /** She is gone at this time and stands behind the opponent, turned round. */
  gone?: number;
  /** She holds the opponent from … to …. */
  grip?: GripSpec;
  /** Played inside a match: shots, clouds and whoever they hit are the match's own (kombatWorld.ts). */
  live?: boolean;
}
/** A throw: the victim's clip starts with the grip at `from`, the hands let go at `release` (ms). */
export interface GripSpec { id: string; name: string; attacker: string; victim: string; distance: number; from: number; release: number }
interface Mark { ms: number }
interface Entry { id: string; name: string; ms: number; loop: boolean; markers: Record<string, Mark | Mark[]>; path?: number[][] }
const ENTRIES = catalog.clips as unknown as Entry[], F = 1 / 30;
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); }, brake = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2;
const mark = (e: Entry, name: string) => { const m = e.markers[name]; return m === undefined ? undefined : (Array.isArray(m) ? m[0] : m).ms / 1000; };
type Foe = NonNullable<SpecialScene["foe"]>;
const idle = (start: number, blend = .2): Foe["clips"][number] => ({ id: "fightIdle", start, loop: true, blend });
/** Thrown on the back by a blast: driven off while falling, then up again. */
const felled = (at: number, hit: number, push: number, high = 0): Foe => ({ at, tier: 7, way: t => { const u = Math.min(1, Math.max(0, (t - hit) / .44)); return [push * brake((t - hit) / .62), high * 4 * u * (1 - u)]; }, clips: [idle(0, 0), { id: "knockdown", start: hit, blend: .04 }] });

/** Poisoned: stiff as a board over backwards with the heels on the spot, a while on the ground, up again and dazed. */
const GASSED = 55 * F, TIP = [37 * F, 45 * F], LIES = .55, UP = .5, DAZED = 1.5;
function gasCloud(e: Entry, cast: number): Partial<MiliScene> {
  const at = 1.8, hit = cast + .42, tip = hit + TIP[0], down = hit + TIP[1], up = hit + GASSED + LIES, dizzy = up + UP, end = dizzy + DAZED;
  return { hit, end, length: end + .55, puff: [mark(e, "puff")!, mark(e, "puff")! + 6 * F], dazed: [hit, end], from: -.95, to: at + 1.65, pan: [[0, .62, 3.15], [tip - .25, .62, 3.15], [down, 1.3, 4.35], [dizzy, 1.3, 4.35], [dizzy + .6, 1.05, 3.6]],
    foe: { at, tier: 7, way: t => [.8 * Math.max(0, (t - tip) / (down - tip) >= 1 ? 1 : ((t - tip) / (down - tip)) ** 2 * Number(t > tip)), 0], clips: [idle(0, 0), { id: "gassed", start: hit, blend: .06 }, { id: "getUp", start: up, blend: .06 }, { id: "dizzy", start: dizzy - .08, loop: true, blend: .22 }, idle(end, .3)] } };
}

/** The ball flies as in the rules and drives the opponent back. */
function fireBall(cast: number): Partial<MiliScene> {
  const at = 2.7, { speed, r } = SHOTS.feuerball, hit = cast + (at - .7 - r - GK.halfW) / speed;
  return { hit, end: hit + .5, length: hit + 1.05, to: at + .75, foe: { at, tier: 7, way: t => [.32 * brake((t - hit) / .4), 0], clips: [idle(0, 0), { id: "hit", start: hit, blend: .04 }, idle(hit + .55)] } };
}
/** Gone in front of the opponent, there again behind it, the blow in its back. */
function fireLeap(e: Entry, contact: number): Partial<MiliScene> {
  const at = 1.35, gone = mark(e, "gone")!, behind = at + .84;
  return { gone, hit: contact, length: e.ms / 1000 + .6, from: -.75, to: behind + .8, top: 2.25, way: t => [t >= gone - .5 * F ? behind : 0, 0],
    foe: { at, tier: 7, way: t => [-.45 * brake((t - contact - .02) / .45), 0], clips: [idle(0, 0), { id: "hit", start: contact + .02, blend: .04 }, idle(contact + .6)] } };
}
/** Pulled in, the knee, blown off; the victim's way comes with its clip. */
function fireThrow(e: Entry, contact: number): Partial<MiliScene> {
  const thrown = SHARED.find(c => c.id === "thrownPush") as unknown as { ms: number; grip: number; path: number[] }, d = thrown.ms / 1000, land = contact + d, path = thrown.path, last = path.length / 2 - 1;
  const way = (t: number): [number, number] => { const f = Math.min(last, Math.max(0, (t - contact) * 30)), i = Math.min(last - 1, Math.floor(f)), u = f - i, k = (o: number) => path[i * 2 + o] + (path[i * 2 + 2 + o] - path[i * 2 + o]) * u; return [-k(0), k(1)]; };
  return { grip: { id: "throwPush", name: e.name, attacker: "throwPush", victim: "thrownPush", distance: thrown.grip, from: contact * 1000, release: 11 * F * 1000 }, hit: 11 * F, way: () => [0, 0], length: land + .95, from: -.75, to: thrown.grip - path[last * 2] + .85, top: 2.2,
    foe: { at: thrown.grip, tier: 7, way, clips: [idle(0, 0), { id: "thrownPush", start: contact, blend: .05 }, { id: "knockdown", start: land, from: .433, blend: .1 }] } };
}

const REST = .5;
function sceneOf(e: Entry): MiliScene {
  const d = e.ms / 1000, contact = mark(e, "contact") ?? 0, way = e.path?.at(-1)?.[0] ?? 0, base: MiliScene = { clip: d, cast: contact, hit: contact, end: d, length: d + REST, from: -.7, to: 1.35 + way };
  const path = e.path && ((t: number): [number, number] => { const f = Math.min(e.path!.length - 1, Math.max(0, t * 30)), i = Math.floor(f), a = e.path![i], b = e.path![Math.min(e.path!.length - 1, i + 1)]; return [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)]; });
  if (e.loop) return { ...base, loop: d, length: d };
  switch (e.id) {
    case "cheer": return { ...base, stays: true, cast: 9 * F, hit: 21 * F, length: d + .8, to: .9 };
    case "meteorHammer": return { ...base, way: path, length: d + .75, from: -.55, to: way + 2.5, top: 2.95, foe: felled(way + .98, contact + .02, .72, .22) };
    case "gasCloud": case "gasThrow": return { ...base, ...gasCloud(e, contact) };
    case "fireBall": return { ...base, ...fireBall(contact) };
    case "fireLeap": return { ...base, ...fireLeap(e, contact) };
    case "throwPush": return { ...base, ...fireThrow(e, contact) };
    case "superPunch": return { ...base, length: d + .8, to: 2.95, top: 2.25, foe: felled(1.45, contact + .05, .75, .12) };
    case "sunPulse": return { ...base, length: d + .5, to: 2.8, top: 2.45, foe: felled(1.35, contact + .07, .7, .08) };
    case "shoulder": return { ...base, length: d + .55, to: 2.35, foe: { at: 1.4, tier: 7, way: t => [.5 * smooth((t - contact - .06) / .4), 0], clips: [idle(0, 0), { id: "hit", start: contact + .06, blend: .04 }, idle(contact + .66)] } };
    default: return base;
  }
}
/** By clip of her catalogue. */
export const MILI_SCENES: Record<string, MiliScene> = Object.fromEntries(ENTRIES.map(e => [e.id, sceneOf(e)]));
export const miliScene = (id: string | undefined): MiliScene | undefined => id === undefined ? undefined : MILI_SCENES[id];

/** Her fatality (`pairs` of the catalogue): the cloud leaves her from … to …, the kiss leaves the hand, the cloud goes up, only bones are left, and they fall (ms). */
export interface BurnSpec { id: string; name: string; attacker: string; victim: string; distance: number; puff: [number, number]; kiss: number; ignite: number; bones: number; collapse: number }

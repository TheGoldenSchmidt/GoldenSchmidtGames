import { AM, arrowsOf, shootsIn, sightPitch, swayAt, WEATHERS, type Arrow, type ArrowGame, type Conditions } from "../../../shared/matches/arrowMasters";
import type { MatchFrame } from "../client";

/**
 * What the canvas, the 3D world and the sight of Arrow Masters share: the own bow on this device, the camera and the
 * flight of the arrows. Presentation only. Same space as the rules: the eye is the origin, z leads to the target.
 */

/** The own bow, kept in `MatchIO.local` (written by the controls, read by the drawing loops). Times are `performance.now()`. */
export interface BowLocal {
  /** Aim without the trembling (radians); `aimRound`: the round it belongs to. */
  yaw?: number; pitch?: number; aimRound?: number;
  /** The bow is being drawn since; 0 = down. Lies ahead while the next arrow is put on the string. */
  drawAt?: number; reloadAt?: number;
  /** Last own shot: shown at once, before the room confirms it. */
  shotAt?: number; shotRound?: number; shotNo?: number; shotX?: number; shotY?: number; shotMs?: number; shotWind?: number; shotPoints?: number;
  /** 0 … 1: view through the sight; 0 … 1: camera at the target. */
  zoom?: number; watch?: number; watchAt?: number;
}
/** Marks of the sight in metres; the picture is centred on the middle one. */
export const PINS = [20, 30, 40, 50, 60, 70] as const;
export const SIGHT_MID = sightPitch(45);
/** How far behind the target the earth bank stands that stops the arrows. */
export const BANK = 6;

export const roundKey = (g: ArrowGame) => g.round * 2 + (g.tiebreak ? 1 : 0);
export const drawOf = (b: BowLocal, now: number) => b.drawAt ? Math.max(0, Math.min(1, (now - b.drawAt) / AM.drawMs)) : 0;
/** Aim as the sight shows it right now, trembling included. */
export function shownAim(b: BowLocal, c: Conditions, simTime: number, now: number): [number, number] {
  const [dx, dy] = b.drawAt ? swayAt(c, simTime, Math.max(0, now - b.drawAt)) : [0, 0];
  return [(b.yaw ?? 0) + dx, (b.pitch ?? 0) + dy];
}
/** CSS px per radian through the sight: rings stay readable on tall phones, all marks fit on low ones. */
export const sightFocal = (h: number) => Math.min(2700, h / 2 / .126);
/** The view with the bow down, as a share of the one through the sight. */
export const WIDE = .3;
const focalAt = (h: number, zoom: number) => sightFocal(h) * WIDE ** (1 - zoom);

/** True while this device follows the target instead of its own sight: own arrows used up, not in the shoot-off, or the evaluation. */
export function watches(g: ArrowGame, viewer: string, simTime: number) {
  if (g.phase === "result" || g.phase === "done") return true;
  if (g.phase !== "aim") return false;
  if (!shootsIn(g, viewer)) return true;
  const own = g.arrows.filter(a => a.owner === viewer);
  return g.archers[viewer].shots >= arrowsOf(g) && own.every(a => simTime > a.landAt + 700);
}

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; focal: number; watch: number }
const ease = (t: number) => t * t * (3 - 2 * t);
/** Camera of this frame: at the own bow, close to the target, or on its way (every round starts at the target and flies back). */
export function poseOf(f: Pick<MatchFrame, "cur" | "viewer" | "simTime" | "t" | "reduced"> & { local: BowLocal }, w: number, h: number): Pose {
  const g = f.cur.game as ArrowGame, b = f.local, c = g.conditions, dt = Math.min(100, Math.max(0, f.t - (b.watchAt ?? f.t)));
  b.watchAt = f.t;
  if (g.phase === "announce" && !f.reduced) b.watch = 1 - Math.max(0, Math.min(1, (f.simTime - g.phaseStart - 500) / (AM.announceMs - 900)));
  else {
    const goal = watches(g, f.viewer, f.simTime) ? 1 : 0;
    b.watch = f.reduced ? goal : Math.max(0, Math.min(1, (b.watch ?? 0) + (goal ? dt : -dt) / 900));
  }
  const k = ease(b.watch), zoom = b.zoom ?? 0, [yaw, pitch] = shownAim(b, c, f.simTime, f.t);
  // Close view: the face fills the width, slightly from the right so the shafts show; the lower part stays free for the points.
  const near = focalAt(h, 0), room = Math.min(w * .5, h * .27), dist = Math.min(c.distance - 1, (AM.radius * 1.12) * near / room), side = .3;
  const closeX = Math.sin(side) * dist, closeZ = c.distance - Math.cos(side) * dist, closeY = .25;
  const mix = (a: number, z: number) => a + (z - a) * k;
  return {
    x: mix(0, closeX), y: mix(0, closeY), z: mix(0, closeZ), yaw: mix(yaw, -side), focal: Math.exp(mix(Math.log(focalAt(h, zoom)), Math.log(near))),
    pitch: mix(pitch - SIGHT_MID, Math.atan(-closeY / dist) - Math.atan(h * .13 / near)), watch: b.watch
  };
}

export interface Shown { key: string; owner: string; ms: number; flightMs: number; x: number; y: number; wind: number; points: number; landed: boolean }
/** Arrows of the round to draw now; the own last shot runs on this device's clock from the moment of the release. */
export function shownArrows(g: ArrowGame, viewer: string, b: BowLocal, simTime: number, now: number): Shown[] {
  const count: Record<string, number> = {}, key = roundKey(g), out: Shown[] = [];
  const add = (owner: string, no: number, a: Pick<Arrow, "x" | "y" | "wind" | "points">, ms: number, flightMs: number) => out.push({ key: `${owner}:${no}`, owner, ms, flightMs, x: a.x, y: a.y, wind: a.wind, points: a.points, landed: ms >= flightMs });
  for (const a of g.arrows) {
    const no = count[a.owner] = (count[a.owner] ?? -1) + 1, mine = a.owner === viewer && b.shotRound === key && b.shotNo === no;
    add(a.owner, no, a, mine ? now - b.shotAt! : simTime - a.at, a.landAt - a.at);
  }
  // Not confirmed yet: the flight this device expects.
  if (b.shotRound === key && b.shotNo! > (count[viewer] ?? -1) && now - b.shotAt! < 2500) add(viewer, b.shotNo!, { x: b.shotX!, y: b.shotY!, wind: b.shotWind!, points: b.shotPoints! }, now - b.shotAt!, b.shotMs!);
  return out;
}

/** Place and direction of an arrow; a hit stays in the face, a miss flies on to the ground or the bank. */
export function flightPoint(a: Shown, c: Conditions) {
  const T = a.flightMs / 1000, side = a.wind * AM.windPush, fall = AM.gravity * WEATHERS[c.weather].drop, up = a.y / T + fall * T / 2;
  const ground = (up + Math.sqrt(up * up + 2 * fall * AM.eyeHeight)) / fall, end = a.points ? T : Math.min(ground, T * (c.distance + BANK) / c.distance);
  const t = Math.max(0, Math.min(end, a.ms / 1000));
  return { x: a.x * t / T + side * (t * t - t * T) / 2, y: up * t - fall * t * t / 2, z: c.distance * t / T, vx: a.x / T + side * (t - T / 2), vy: up - fall * t, vz: c.distance / T, stuck: a.ms / 1000 >= end };
}

/** Colours of the target face from the outside in, two rings each; line colour on top. */
export const FACE = [["#f7f4ea", "#24133f"], ["#2b2833", "#f7f4ea"], ["#3d8fd6", "#24133f"], ["#e0453c", "#24133f"], ["#ffd44a", "#24133f"]] as const;
/** Paints the target face around the origin with radius `r`. */
export function paintFace(ctx: CanvasRenderingContext2D, r: number, line = r * .006) {
  for (let i = 0; i < AM.rings; i++) {
    const [fill, stroke] = FACE[i >> 1];
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = line;
    ctx.beginPath(); ctx.arc(0, 0, r * (1 - i / AM.rings), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.lineWidth = line * .8; ctx.strokeStyle = "#24133f"; ctx.beginPath(); ctx.arc(0, 0, r / AM.rings / 2, 0, Math.PI * 2); ctx.stroke();
}

export interface Mood { sky: string; horizon: string; ground: string; lane: string; leaves: string; bank: string; cloud: string; near: number; far: number; sun: number; ambient: number }
/** Colours and light per weather, for the canvas and the 3D world. */
export const MOODS: Readonly<Record<Conditions["weather"], Mood>> = {
  sun: { sky: "#4aa3e6", horizon: "#cfeaf6", ground: "#7db455", lane: "#94c766", leaves: "#4f9147", bank: "#5f7f3c", cloud: "#ffffff", near: 110, far: 420, sun: 2.3, ambient: 1.5 },
  wind: { sky: "#6fa9d2", horizon: "#e4e6da", ground: "#8fae54", lane: "#a5bf66", leaves: "#6f9440", bank: "#6b7a3c", cloud: "#eef2f4", near: 100, far: 400, sun: 1.8, ambient: 1.5 },
  rain: { sky: "#5b6f83", horizon: "#9fb0ba", ground: "#58804a", lane: "#678f55", leaves: "#386a45", bank: "#47603a", cloud: "#76889a", near: 35, far: 240, sun: .6, ambient: 1.5 },
  fog: { sky: "#c3cdd1", horizon: "#d7dedf", ground: "#8aa180", lane: "#99ad8c", leaves: "#6d8a70", bank: "#75876a", cloud: "#dfe5e6", near: 0, far: 100, sun: .5, ambient: 1.9 },
  snow: { sky: "#9fb9d2", horizon: "#dfe8f0", ground: "#e9f0f7", lane: "#f6f9fc", leaves: "#dbe7f0", bank: "#c9d6e2", cloud: "#eef3f8", near: 40, far: 230, sun: 1.1, ambient: 1.6 },
  storm: { sky: "#2c3148", horizon: "#6d7488", ground: "#46634a", lane: "#527052", leaves: "#2c5040", bank: "#3b5138", cloud: "#3f455c", near: 45, far: 260, sun: .45, ambient: 1.3 }
};
/** Brightness of the lightning (0 … 1): one soft flash about every seven seconds, none with reduced motion. */
export function lightning(c: Conditions, simTime: number, reduced: boolean) {
  if (c.weather !== "storm" || reduced) return 0;
  const t = (simTime + c.gustAt * 7000) % 7100;
  return t < 420 ? (1 - t / 420) ** 2 : 0;
}

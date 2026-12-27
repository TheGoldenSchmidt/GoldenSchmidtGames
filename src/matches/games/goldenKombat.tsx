import { useEffect, useState, type ReactNode } from "react";
import {
  DIR_NAMES, FACTION_INFO, FATALITIES, FREE_FACTIONS, GK, GK_CMD, MOVES, MOVE_LIST, V2_MOVE_LIST, METER_LIST, STEP_LIST, shotDef, superReady, isUlti, fatalitiesOf, fatalityArrows, fatalityOf, factionOf, kombatDebug, opponentOf,
  type Act, type Faction, type FatalityId, type KombatGame, type KombatState, type Kombatant, type Move, type MoveListEntry, type ShotKind
} from "../../../shared/matches/goldenKombat";
import { usesKombatV2 } from "../fightControls";
import { isArrow, KeyArrow } from "../KeyArrow";
import { trainingDirName } from "../fightTraining";
import { CATCH_UP_MS, drawHitSparks, hitClassOf, hitSound, poseStop } from "./hitFeedback";
import { hauled, shotSpecial, specialOf, type LiveId } from "./kombatSpecials";
import { ULTIS, ultiPlace, ultiRun, valueAt, type UltiPlan, type UltiRun } from "./kombatUlti";
import { drawCombatDebug } from "./combatDebug";
import { clearSideTap, newSideTap, trackSideTap } from "../../../shared/matches/combat/input";
import type { MatchEvent, MatchState } from "../../../shared/matches/types";
import { FightControlSettings, FightControlsFrame } from "../fightPad";
import { lerp, playerColor, type MatchClient, type MatchControlsProps, type MatchFrame } from "../client";

/**
 * Golden Kombat in the web view: the Goldschmiede arena from the side, health bars below the floating
 * HUD, announcer calls and the fatality scenes. The fighters are the chosen 3D figures (kombatWorld.ts
 * draws them between the arena and the effects); without WebGL they are jointed figures in their
 * faction's armour. Everything is derived from the authority's snapshots; reduced motion keeps
 * the same states and drops shakes, particles and the animated steps of the fatalities.
 */

// ---- palette (materials from the design rules) -------------------------------------------------

const INK = "#1a1030", PAPER = "#fff8ea", GOLD_HI = "#ffd777", GOLD_LO = "#f1aa4c", AME_HI = "#dcaefc", AME_LO = "#c18ef2", EMBER = "#ff7a3c", EMBER_HI = "#ffb08a", GAS_HI = "#d7f07a", GAS_LO = "#78b020";
const DISPLAY = `"Lilita One", "Trebuchet MS", sans-serif`, UI = `"Lexend", "Trebuchet MS", sans-serif`;

interface Look { metal: string; metal2: string; cloth: string; cloth2: string; under: string; glow: string; line: string }
const LOOKS: Record<Faction, readonly [Look, Look]> = {
  garde: [
    { metal: GOLD_HI, metal2: "#c9852f", cloth: PAPER, cloth2: "#e3c98f", under: "#4a3326", glow: "#fff1b8", line: INK },
    { metal: "#f6b99a", metal2: "#b0623e", cloth: PAPER, cloth2: "#e8c3b0", under: "#3d2a2a", glow: "#ffe3d3", line: INK }],
  schatten: [
    { metal: AME_LO, metal2: "#7b4bc4", cloth: "#3a2a5c", cloth2: "#251a3d", under: "#1b1430", glow: "#f4e8ff", line: INK },
    { metal: "#7fe0d0", metal2: "#2f8f86", cloth: "#1f3f4a", cloth2: "#142a33", under: "#0f1f26", glow: "#e6fffb", line: INK }],
  flammen: [
    { metal: EMBER, metal2: "#c23a1a", cloth: "#6b2118", cloth2: "#431410", under: "#e9b48f", glow: "#ffe2a8", line: INK },
    { metal: "#ffc65a", metal2: "#c9762a", cloth: "#5a3512", cloth2: "#38210c", under: "#e9b48f", glow: "#fff4c9", line: INK }]
};
/** Light and dark tone of a faction's effects and names, and its banner on the VS screen. */
const TONES: Record<Faction, { hi: string; lo: string; edge: string; card: readonly [string, string]; ink: string }> = {
  garde: { hi: GOLD_HI, lo: GOLD_LO, edge: "#c9852f", card: [GOLD_HI, GOLD_LO], ink: INK },
  schatten: { hi: AME_HI, lo: AME_LO, edge: AME_LO, card: ["#3a2458", "#1d1230"], ink: PAPER },
  flammen: { hi: EMBER_HI, lo: EMBER, edge: EMBER, card: ["#7a2413", "#3a0f0c"], ink: PAPER }
};
const toneOf = (me: Kombatant) => TONES[factionOf(me)];
const SILHOUETTE: Look = { metal: "#3a3052", metal2: "#2b2340", cloth: "#3a3052", cloth2: "#2b2340", under: "#2b2340", glow: "#7c7092", line: "#120c1f" };
const STATUE: Look = { metal: "#ffe08a", metal2: "#d89a3c", cloth: GOLD_HI, cloth2: "#e8b24e", under: "#d39a40", glow: "#fff4c9", line: "#7a4a12" };
const BONES: Look = { metal: "#efe6d0", metal2: "#cfc3a6", cloth: "#efe6d0", cloth2: "#cfc3a6", under: "#efe6d0", glow: EMBER, line: "#3a2a1c" };
const FLASH: Look = { metal: PAPER, metal2: PAPER, cloth: PAPER, cloth2: PAPER, under: PAPER, glow: PAPER, line: PAPER };

function lookOf(g: KombatGame, me: Kombatant): Look {
  if (!me.faction) return SILHOUETTE;
  const other = opponentOf(g, me.id);
  return LOOKS[me.faction][other?.faction === me.faction && me.slot === 1 ? 1 : 0];
}

// ---- small helpers ----------------------------------------------------------------------------

type V = readonly [number, number];
const rad = (d: number) => d * Math.PI / 180;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const ease = (k: number) => { const c = clamp01(k); return c * c * (3 - 2 * c); };
const rnd = (i: number, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Screen mapping: `ax` is the screen x of the camera centre (left of the middle, clear of the attack buttons). */
interface View { X(x: number): number; Y(y: number): number; s: number; ax: number; w: number; h: number; reduced: boolean }

// ---- poses: hand and foot targets relative to the feet (x towards the facing), solved with two-bone IK ----

interface Pose { hip: number; hx: number; lean: number; head: number; fh: V; bh: V; ff: V; bf: V; spin?: number; at?: number }
const STANCE: Pose = { hip: .8, hx: -.02, lean: 8, head: -4, fh: [.34, 1.42], bh: [.18, 1.3], ff: [.28, 0], bf: [-.3, 0] };
const pose = (o: Partial<Pose>): Pose => ({ ...STANCE, ...o });
const mixV = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
function mix(a: Pose, b: Pose, k: number): Pose {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return { hip: lerp(a.hip, b.hip, k), hx: lerp(a.hx, b.hx, k), lean: lerp(a.lean, b.lean, k), head: lerp(a.head, b.head, k),
    fh: mixV(a.fh, b.fh, k), bh: mixV(a.bh, b.bh, k), ff: mixV(a.ff, b.ff, k), bf: mixV(a.bf, b.bf, k),
    spin: lerp(a.spin ?? 0, b.spin ?? 0, k), at: lerp(a.at ?? a.hip, b.at ?? b.hip, k) };
}

const P = {
  crouch: pose({ hip: .5, lean: 32, head: -14, fh: [.42, 1.0], bh: [.28, .92], ff: [.34, 0], bf: [-.34, 0] }),
  block: pose({ lean: -2, head: -10, fh: [.4, 1.66], bh: [.36, 1.42] }),
  crouchBlock: pose({ hip: .5, lean: 26, head: -12, fh: [.46, 1.18], bh: [.4, 1.0], ff: [.34, 0], bf: [-.34, 0] }),
  hit: pose({ hx: -.1, lean: -20, head: -26, fh: [.1, 1.15], bh: [-.2, 1.2], ff: [.3, 0], bf: [-.34, 0] }),
  crouchHit: pose({ hip: .5, lean: 10, head: -24, fh: [.2, .8], bh: [-.1, .85], ff: [.34, 0], bf: [-.34, 0] }),
  jump: pose({ hip: 1.0, lean: 4, head: -6, fh: [.34, 1.5], bh: [.06, 1.62], ff: [.3, .45], bf: [-.14, .3] }),
  fall: pose({ hip: .95, lean: 6, fh: [.4, 1.45], bh: [.1, 1.5], ff: [.2, .05], bf: [-.2, .15] }),
  air: pose({ hip: .9, lean: -8, head: -24, fh: [.3, 1.75], bh: [-.25, 1.6], ff: [.3, .25], bf: [0, .1] }),
  lying: pose({ hip: .86, lean: 0, head: 6, fh: [.2, .95], bh: [-.15, 1.0], ff: [.06, 0], bf: [-.1, .02], spin: 88, at: .17 }),
  dizzy: pose({ lean: -4, head: -16, fh: [.16, .95], bh: [-.08, .92], ff: [.18, 0], bf: [-.2, 0] })
};
const S = {
  jab: pose({ lean: 14, hx: .05, fh: [.8, 1.48], bh: [.2, 1.34], ff: [.38, 0] }),
  cross: pose({ lean: 20, hx: .08, fh: [.3, 1.36], bh: [.84, 1.44], ff: [.4, 0], bf: [-.32, 0] }),
  hookWind: pose({ lean: -4, hx: -.04, fh: [.1, 1.3], bh: [-.1, 1.2] }),
  hook: pose({ lean: 24, hip: .78, hx: .12, fh: [.94, 1.12], bh: [.18, 1.3], ff: [.5, 0], bf: [-.36, 0] }),
  palm: pose({ lean: 20, hx: .1, fh: [.88, 1.26], bh: [.12, 1.3], ff: [.45, 0] }),
  upperWind: pose({ lean: 30, hip: .58, fh: [.36, 1.05], bh: [.25, .75], ff: [.34, 0], bf: [-.34, 0] }),
  upper: pose({ lean: -4, hip: .82, hx: .06, head: -16, fh: [.25, 1.3], bh: [.6, 1.98], ff: [.36, 0], bf: [-.24, 0] }),
  overWind: pose({ lean: -10, hx: -.04, fh: [.3, 1.4], bh: [-.1, 2.05] }),
  over: pose({ lean: 28, hip: .76, hx: .14, fh: [.25, 1.3], bh: [.9, 1.28], ff: [.52, 0], bf: [-.36, 0] }),
  chamber: pose({ lean: -6, fh: [.3, 1.42], bh: [.05, 1.3], ff: [.42, .62], bf: [-.1, 0] }),
  kick: pose({ lean: -16, hx: -.06, fh: [.28, 1.42], bh: [-.06, 1.3], ff: [1.02, .95], bf: [-.1, 0] }),
  kickHigh: pose({ lean: -20, hx: -.08, fh: [.24, 1.46], bh: [-.12, 1.26], ff: [1.0, 1.22], bf: [-.1, 0] }),
  high: pose({ lean: -26, hx: -.1, head: 8, fh: [.2, 1.5], bh: [-.2, 1.2], ff: [1.0, 1.44], bf: [-.1, 0] }),
  sweep: pose({ hip: .4, lean: 34, head: -8, hx: -.02, fh: [.22, .25], bh: [-.05, .7], ff: [1.08, .1], bf: [-.28, 0] }),
  poke: pose({ hip: .48, lean: 26, head: -10, fh: [.4, .98], bh: [.26, .9], ff: [.98, .12], bf: [-.3, 0] }),
  axeWind: pose({ lean: -20, fh: [.2, 1.5], bh: [-.05, 1.3], ff: [.45, 1.95], bf: [-.12, 0] }),
  axe: pose({ lean: 6, fh: [.25, 1.42], bh: [.05, 1.3], ff: [.86, 1.05], bf: [-.12, 0] }),
  slide: pose({ hip: .3, lean: -46, hx: -.15, head: 20, fh: [-.35, .35], bh: [.05, .9], ff: [.8, .22], bf: [.2, .05] }),
  grab: pose({ lean: 20, hx: .1, fh: [.76, 1.32], bh: [.7, 1.18], ff: [.42, 0] }),
  lift: pose({ lean: -14, hx: -.05, head: -10, fh: [-.12, 1.95], bh: [-.25, 1.85] }),
  push: pose({ lean: -14, fh: [.3, 1.42], bh: [-.05, 1.3], ff: [.96, 1.0], bf: [-.1, 0] }),
  coinWind: pose({ lean: -8, fh: [.38, 1.38], bh: [-.38, 1.9] }),
  coin: pose({ lean: 18, hx: .06, fh: [.2, 1.25], bh: [.86, 1.38], ff: [.4, 0] }),
  bladeWind: pose({ lean: 10, fh: [-.08, 1.25], bh: [.05, 1.2] }),
  blade: pose({ lean: 16, hx: .05, fh: [.88, 1.34], bh: [.1, 1.25] }),
  rise: pose({ hip: .95, lean: -2, head: -14, fh: [.42, 2.3], bh: [.05, 1.15], ff: [.3, .4], bf: [-.1, .15] }),
  shield: pose({ lean: -4, fh: [.5, 1.48], bh: [.24, 1.25] }),
  airPunch: pose({ hip: 1.0, lean: 10, fh: [.66, .98], bh: [.1, 1.4], ff: [.25, .35], bf: [-.2, .4] }),
  airKick: pose({ hip: 1.0, lean: -14, fh: [.25, 1.6], bh: [-.15, 1.5], ff: [.86, .55], bf: [-.1, .55] }),
  dash: pose({ hip: .7, hx: .1, lean: 30, head: -18, fh: [.5, 1.2], bh: [.2, 1.1], ff: [.56, .06], bf: [-.62, .05] }),
  evade: pose({ hip: .72, hx: -.12, lean: -14, head: 6, fh: [.36, 1.4], bh: [.1, 1.28], ff: [.42, .05], bf: [-.5, 0] }),
  breaker: pose({ lean: -10, head: -10, fh: [.55, 1.95], bh: [-.45, 1.9] }),
  raise: pose({ lean: -4, head: -18, fh: [.22, 2.22], bh: [.12, 1.25] }),
  cast: pose({ lean: 12, head: -6, fh: [.96, 1.46], bh: [.86, 1.24], ff: [.38, 0] }),
  hammerWind: pose({ hip: .98, lean: -14, head: -4, fh: [.1, 2.12], bh: [-.04, 2.08], ff: [.32, .34], bf: [-.16, .3] }),
  meteor: pose({ hip: .46, hx: .06, lean: 58, head: -42, fh: [.72, .08], bh: [.6, .06], ff: [.38, 0], bf: [-.42, 0] })
};

interface ActPose { strike?: Pose; seq?: readonly Pose[]; wind?: Pose; after?: Pose; at?: readonly [number, number] }
const ACT_POSE: Partial<Record<Exclude<Act, "">, ActPose>> = {
  gS1: { strike: S.jab }, gS2: { strike: S.cross }, gK3: { strike: S.hook, wind: S.hookWind },
  gT1: { strike: S.kick, wind: S.chamber }, gT2: { strike: S.kickHigh, wind: S.chamber }, gS3: { strike: S.upper, wind: S.upperWind },
  gFS: { strike: S.over, wind: S.overWind }, gFS2: { strike: S.hook }, gFT: { strike: S.kick, wind: S.chamber },
  gBS: { strike: S.cross }, gBT: { strike: S.high, wind: S.chamber }, gDS: { strike: S.upper, wind: S.upperWind },
  gDT: { strike: S.sweep, wind: P.crouch }, gJS: { strike: S.airPunch }, gJT: { strike: S.airKick },
  gThrow: { strike: S.grab, after: S.lift, at: [50, GK.throwAt] }, gTaler: { strike: S.coin, wind: S.coinWind },
  gSturz: { strike: S.rise, wind: S.upperWind }, gSchild: { strike: S.shield, at: GK.parry }, gKonter: { strike: S.cross, at: [90, 260] },
  gBann: { strike: S.coin, wind: S.coinWind }, gStatue: { strike: S.raise, wind: S.coinWind }, gDive: { strike: S.airKick },
  gSuper: { strike: S.cross }, gUlti: { seq: [S.upper, S.over, S.over, S.meteor] }, gMeteor: { strike: S.meteor, wind: S.hammerWind },
  sS1: { strike: S.jab }, sS2: { strike: S.cross }, sS3: { strike: S.palm, wind: S.hookWind }, sK2: { strike: S.kick, wind: S.chamber },
  sS4: { strike: S.jab }, sK5: { strike: S.high, wind: S.chamber }, sT1: { strike: S.kick, wind: S.chamber }, sFS: { strike: S.palm },
  sFT: { strike: S.axe, wind: S.axeWind }, sBS: { strike: S.cross }, sBT: { strike: S.kick, wind: S.chamber }, sBT2: { strike: S.axe, wind: S.axeWind },
  sDS: { strike: S.upper, wind: S.upperWind }, sDT: { strike: S.poke, wind: P.crouch }, sJS: { strike: S.airPunch }, sJT: { strike: S.airKick },
  sThrow: { strike: S.grab, after: S.push, at: [50, GK.throwAt] }, sKlinge: { strike: S.blade, wind: S.bladeWind },
  sSchritt: { strike: S.palm, at: [380, 460] }, sRutsch: { strike: S.slide, wind: P.crouch },
  sKette: { strike: S.blade, wind: S.bladeWind }, sFontaene: { strike: S.cast, wind: P.crouch }, sPort: { strike: S.airKick }, sMond: { strike: S.meteor, wind: S.hammerWind }, sSuper: { strike: S.jab }, sUlti: { seq: [S.jab, S.kick, S.cross, S.high, S.hook, S.cast, S.upper] },
  fS1: { strike: S.jab }, fS2: { strike: S.cross }, fS3: { strike: S.upper, wind: S.upperWind }, fK2: { strike: S.kick, wind: S.chamber },
  fH3: { strike: S.hook, wind: S.hookWind }, fR4: { strike: S.high, wind: S.chamber }, fT1: { strike: S.kick, wind: S.chamber },
  fFS: { strike: S.palm }, fFS2: { strike: S.over, wind: S.overWind }, fFT: { strike: S.kickHigh, wind: S.chamber }, fBS: { strike: S.hook },
  fBT: { strike: S.high, wind: S.chamber }, fDS: { strike: S.upper, wind: S.upperWind }, fDT: { strike: S.sweep, wind: P.crouch },
  fJS: { strike: S.airPunch }, fJT: { strike: S.airKick }, fThrow: { strike: S.grab, after: S.cast, at: [50, GK.throwAt] },
  fBall: { strike: S.cast, wind: S.bladeWind }, fGift: { strike: S.coin, wind: S.coinWind }, fPuls: { strike: S.breaker, wind: P.crouch },
  fSprung: { strike: S.palm, at: [390, 470] }, fHaken: { strike: S.rise, wind: S.upperWind }, fDive: { strike: S.airKick },
  fSuper: { strike: S.jab }, fUlti: { seq: [S.cast, S.cast, S.meteor, S.raise] }, fMeteor: { strike: S.meteor, wind: S.hammerWind },
  fDash: { strike: S.dash, at: [50, 180] }, fEvade: { strike: S.evade, at: [50, 190] },
  gDash: { strike: S.dash, at: [60, 200] }, sDash: { strike: S.dash, at: [50, 180] },
  gEvade: { strike: S.evade, at: [60, 200] }, sEvade: { strike: S.evade, at: [50, 190] },
  breaker: { strike: S.breaker, at: [0, 260] }
};

/** Pose of a fighter that is not in an attack: stuns first, then stance, crouch, jump or walk. */
function basePose(me: Kombatant, now: number, freeze: number): Pose {
  if (me.stun === "ko" || me.stun === "down") return P.lying;
  if (me.stun === "dizzy" || me.stun === "fatal") {
    const t = me.stun === "fatal" ? freeze : now, k = Math.sin(t / 260);
    return { ...P.dizzy, lean: -4 + k * 10, head: -16 + Math.sin(t / 190) * 14, hx: k * .06 };
  }
  if (me.stun === "air") return { ...P.air, spin: Math.max(20, Math.min(78, 25 + Math.max(0, -me.vy) * 4.5)) };
  if (me.stun === "hit" || me.stun === "held" || me.stun === "ulti") return me.crouch ? P.crouchHit : P.hit;
  if (me.stun === "block" || me.guard) return me.crouch ? P.crouchBlock : P.block;
  if (!me.ground) return me.vy > 0 ? P.jump : P.fall;
  if (me.crouch) return P.crouch;
  if (Math.abs(me.vx) > .5 && !me.act) {
    const ph = me.x * 3.1, s1 = Math.sin(ph), c1 = Math.cos(ph);
    return pose({ hip: .79 + Math.abs(c1) * .02, ff: [.26 + s1 * .2, Math.max(0, c1) * .1], bf: [-.28 - s1 * .2, Math.max(0, -c1) * .1], fh: [.36, 1.4 + c1 * .02] });
  }
  const b = Math.sin(now / 320) * .012;
  return pose({ hip: .8 + b, fh: [.34, 1.42 + b], bh: [.18, 1.3 + b] });
}

/** Attack poses follow the move's own timing: wind-up until the first active frame, hold, recover. */
function actPose(me: Kombatant, t: number, base: Pose): Pose {
  const act = me.act;
  if (!act) return base;
  if (act === "land") return mix(P.crouch, base, .5 + .5 * ease(t / GK.landMs));
  if (act === "getup") return mix(P.lying, base, ease(t / GK.getupMs));
  if (act === "fatality") return mix(base, factionOf(me) === "garde" ? S.raise : S.cast, ease(t / 420));
  const spec = ACT_POSE[act], def = MOVES[act] as Move;
  if (!spec) return base;
  const hits = def.hits ?? [];
  if (spec.seq && hits.length) {
    let i = -1;
    hits.forEach((hh, k) => { if (t >= hh.from - 110) i = k; });
    if (i < 0) return mix(base, spec.seq[0], ease(t / Math.max(1, hits[0].from - 110)));
    const strike = spec.seq[Math.min(i, spec.seq.length - 1)], before = i === 0 ? base : spec.seq[Math.min(i - 1, spec.seq.length - 1)];
    const last = hits[hits.length - 1];
    if (i === hits.length - 1 && t >= last.to) return mix(strike, base, ease((t - last.to) / Math.max(1, def.ms - last.to)));
    return mix(before, strike, ease((t - (hits[i].from - 110)) / 90));
  }
  const strike = spec.strike ?? base;
  const from = spec.at?.[0] ?? hits[0]?.from ?? (def.shot ? def.shot.at - 40 : def.ms * .3);
  const to = spec.at?.[1] ?? (hits.length ? hits[hits.length - 1].to : def.shot ? def.shot.at + 90 : from + 100);
  if (t < from) {
    const e = t / Math.max(1, from);
    if (spec.wind) return e < .6 ? mix(base, spec.wind, ease(e / .6)) : mix(spec.wind, strike, ease((e - .6) / .4));
    return mix(base, strike, ease(e));
  }
  if (t < to) return strike;
  const r = (t - to) / Math.max(1, def.ms - to);
  if (spec.after) return r < .55 ? mix(strike, spec.after, ease(r / .55)) : mix(spec.after, base, ease((r - .55) / .45));
  return mix(strike, base, ease(r));
}

// ---- skeleton ----------------------------------------------------------------------------------

const BONE = { thigh: .43, shin: .43, spine: .54, neck: .08, head: .15, upper: .31, fore: .31 };
interface Sk { pel: V; neck: V; sh: V; head: V; up: V; hd: V; fk: V; ff: V; ft: V; bp: V; bk: V; bf: V; bt: V; fe: V; fh: V; bs: V; be: V; bh: V }

/** Two-bone IK from `r` towards `t`; `side` 1 bends forward (knees), −1 downward (elbows). Returns joint and end. */
function ik(r: V, t: V, a: number, b: number, side: 1 | -1): [V, V] {
  const dx = t[0] - r[0], dy = t[1] - r[1], d0 = Math.hypot(dx, dy) || 1e-4;
  const ux = dx / d0, uy = dy / d0, d = Math.max(Math.abs(a - b) + .01, Math.min(a + b - .002, d0));
  const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const nx = -uy * side, ny = ux * side;
  return [[r[0] + (ux * cos + nx * sin) * a, r[1] + (uy * cos + ny * sin) * a], [r[0] + ux * d, r[1] + uy * d]];
}

function skeleton(p: Pose): Sk {
  const L = rad(p.lean), up: V = [Math.sin(L), Math.cos(L)], pel: V = [p.hx, p.hip];
  const add = (o: V, d: V, k: number): V => [o[0] + d[0] * k, o[1] + d[1] * k];
  const neck = add(pel, up, BONE.spine), sh = add(pel, up, BONE.spine - .06);
  const H = rad(p.lean + p.head), hd: V = [Math.sin(H), Math.cos(H)];
  const head = add(neck, hd, BONE.neck + BONE.head);
  const [fk, ff] = ik(pel, p.ff, BONE.thigh, BONE.shin, 1);
  const bp: V = [pel[0] - .05, pel[1]];
  const [bk, bf] = ik(bp, p.bf, BONE.thigh, BONE.shin, 1);
  const bs: V = [sh[0] - .08, sh[1] + .01];
  const [fe, fh] = ik(sh, p.fh, BONE.upper, BONE.fore, -1);
  const [be, bh] = ik(bs, p.bh, BONE.upper, BONE.fore, -1);
  const sk: Sk = { pel, neck, sh, head, up, hd, fk, ff, ft: [ff[0] + .13, ff[1] + .015], bp, bk, bf, bt: [bf[0] + .13, bf[1] + .015], fe, fh, bs, be, bh };
  const spin = p.spin ?? 0, lift = (p.at ?? p.hip) - p.hip;
  if (!spin && !lift) return sk;
  const c = Math.cos(rad(spin)), s = Math.sin(rad(spin)), [px, py] = pel;
  const turn = (q: V): V => [px + (q[0] - px) * c - (q[1] - py) * s, py + (q[0] - px) * s + (q[1] - py) * c + lift];
  const dir = (q: V): V => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
  const out = {} as Record<keyof Sk, V>;
  for (const key of Object.keys(sk) as (keyof Sk)[]) out[key] = key === "up" || key === "hd" ? dir(sk[key]) : turn(sk[key]);
  return out;
}

// ---- drawing a fighter --------------------------------------------------------------------------

function drawFighter(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, face: 1 | -1, sk: Sk, look: Look, faction: Faction | "", now: number, part: "all" | "body" | "head" = "all") {
  const s = v.s, ol = Math.max(1.5, s * .028);
  const px = (q: V) => v.X(x + face * q[0]), py = (q: V) => v.Y(y + q[1]);
  const path = (pts: readonly V[]) => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(px(q), py(q)) : ctx.moveTo(px(q), py(q))); };
  const stroke = (pts: readonly V[], width: number, color: string, outline = true) => {
    path(pts);
    if (outline) { ctx.strokeStyle = look.line; ctx.lineWidth = width * s + ol * 2; ctx.stroke(); }
    ctx.strokeStyle = color; ctx.lineWidth = width * s; ctx.stroke();
  };
  const limb = (a: V, j: V, b: V, w1: number, w2: number, c1: string, c2: string) => {
    ctx.strokeStyle = look.line;
    path([a, j]); ctx.lineWidth = w1 * s + ol * 2; ctx.stroke();
    path([j, b]); ctx.lineWidth = w2 * s + ol * 2; ctx.stroke();
    path([a, j]); ctx.strokeStyle = c1; ctx.lineWidth = w1 * s; ctx.stroke();
    path([j, b]); ctx.strokeStyle = c2; ctx.lineWidth = w2 * s; ctx.stroke();
  };
  const dot = (q: V, r: number, fill: string, outline = true) => {
    ctx.beginPath(); ctx.arc(px(q), py(q), r * s, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    if (outline) { ctx.strokeStyle = look.line; ctx.lineWidth = ol; ctx.stroke(); }
  };
  const poly = (pts: readonly V[], fill: string) => { path(pts); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = look.line; ctx.lineWidth = ol; ctx.stroke(); };
  const heavy = faction === "garde", shade = faction === "schatten", fire = faction === "flammen";
  const W = heavy ? { th: .17, sh: .14, up: .13, fo: .12, fist: .07 } : { th: .15, sh: .12, up: .11, fo: .1, fist: .06 };
  const perp: V = [sk.up[1], -sk.up[0]];
  const T = (o: V, a: number, b: number): V => [o[0] + perp[0] * a + sk.up[0] * b, o[1] + perp[1] * a + sk.up[1] * b];
  const hp: V = [sk.hd[1], -sk.hd[0]];
  const Hd = (a: number, b: number): V => [sk.head[0] + hp[0] * a + sk.hd[0] * b, sk.head[1] + hp[1] * a + sk.hd[1] * b];
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  if (part !== "head") {
  // Far side: arm and leg in the darker shades.
  limb(sk.bs, sk.be, sk.bh, W.up, W.fo, heavy ? look.under : look.cloth2, heavy ? look.metal2 : look.cloth2);
  dot(sk.bh, W.fist, heavy ? look.metal2 : look.under);
  limb(sk.bp, sk.bk, sk.bf, W.th, W.sh, heavy ? look.under : look.cloth2, heavy ? look.metal2 : look.cloth2);
  stroke([sk.bf, sk.bt], .09, look.under);
  // Schattenklan: the scarf trails behind.
  if (shade) {
    const wave = (k: number, ph: number, len: number): V => {
      const q = T(sk.neck, -(.04 + k * .09 * len), -.04);
      return [q[0] + Math.sin(now / 160 + k * 1.1 + ph) * .02 * k, q[1] - k * .1 * len];
    };
    stroke([0, 1, 2, 3, 4].map(k => wave(k, 0, 1)), .055, look.metal);
    stroke([0, 1, 2, 3].map(k => wave(k, 1.9, .8)), .045, look.metal2);
  }
  // Near leg.
  limb(sk.pel, sk.fk, sk.ff, W.th, W.sh, heavy ? look.under : look.cloth, heavy ? look.metal : look.cloth);
  if (heavy) dot(sk.fk, .075, look.metal);
  if (shade) for (const k of [.3, .55, .8]) { const a = mixV(sk.fk, sk.ff, k); stroke([[a[0] - .05, a[1] + .02], [a[0] + .05, a[1] - .02]], .025, look.metal2, false); }
  stroke([sk.ff, sk.ft], .095, look.under);
  // Torso.
  poly(heavy
    ? [T(sk.pel, -.13, -.02), T(sk.pel, .12, -.02), T(sk.sh, .17, -.08), T(sk.sh, .1, .07), T(sk.sh, -.13, .06)]
    : [T(sk.pel, -.11, -.02), T(sk.pel, .1, -.02), T(sk.sh, .13, -.08), T(sk.sh, .08, .06), T(sk.sh, -.11, .05)], heavy ? look.metal : look.cloth);
  if (heavy) {
    stroke([T(sk.sh, .07, -.04), T(sk.pel, .06, .14)], .03, look.glow, false);
    poly([T(sk.pel, -.02, .1), T(sk.pel, .11, .1), T(sk.pel, .14, -.34), T(sk.pel, -.01, -.34)], look.cloth);
    stroke([T(sk.pel, .06, .08), T(sk.pel, .075, -.32)], .025, look.metal2, false);
    stroke([T(sk.pel, -.13, .1), T(sk.pel, .12, .1)], .05, look.metal2);
  } else if (shade) {
    stroke([T(sk.sh, -.1, .02), T(sk.pel, .09, .06)], .055, look.metal);
    stroke([T(sk.pel, -.11, .1), T(sk.pel, .1, .1)], .04, look.metal2);
    dot(T(sk.pel, .1, .09), .035, look.metal);
  } else if (fire) {
    // Flammenteufel: a flared skirt with a glowing hem.
    poly([T(sk.pel, -.11, .12), T(sk.pel, .11, .12), T(sk.pel, .22, -.3), T(sk.pel, .04, -.36), T(sk.pel, -.2, -.3)], look.cloth);
    stroke([T(sk.pel, -.2, -.3), T(sk.pel, .04, -.36), T(sk.pel, .22, -.3)], .035, look.metal, false);
    stroke([T(sk.pel, -.11, .11), T(sk.pel, .1, .11)], .045, look.metal);
  }
  }
  // Head: crowned helmet with T-visor, or hood with glowing eyes.
  if (part === "body") dot(T(sk.neck, 0, .01), .055, BLOOD);
  else if (heavy) {
    // Helmet with a cream plume, a crown band and a face plate with the eye slit.
    stroke([Hd(-.04, .13), Hd(-.2, .1), Hd(-.3, -.06)], .075, look.cloth);
    dot(sk.head, .155, look.metal);
    poly([Hd(.02, .06), Hd(.165, .04), Hd(.16, -.1), Hd(.06, -.16), Hd(-.02, -.12)], look.metal2);
    stroke([Hd(.05, .0), Hd(.17, -.005)], .035, look.line, false);
    poly([Hd(-.11, .09), Hd(-.1, .2), Hd(-.05, .14), Hd(0, .23), Hd(.05, .14), Hd(.1, .2), Hd(.11, .09)], look.metal);
    stroke([Hd(-.11, .095), Hd(.11, .095)], .035, look.metal2, false);
  } else if (shade) {
    // Hood falling back over the neck.
    poly([Hd(-.02, .15), Hd(-.2, .06), Hd(-.24, -.16), Hd(-.06, -.12)], look.cloth2);
    dot(sk.head, .15, look.cloth2);
    stroke([Hd(.03, -.07), Hd(.135, -.06)], .07, look.cloth, false);
    const [ex, ey] = [px(Hd(.1, .02)), py(Hd(.1, .02))], halo = ctx.createRadialGradient(ex, ey, 0, ex, ey, .11 * s);
    halo.addColorStop(0, `${look.glow}cc`); halo.addColorStop(1, `${look.glow}00`);
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ex, ey, .11 * s, 0, Math.PI * 2); ctx.fill();
    stroke([Hd(.05, .025), Hd(.15, .02)], .035, look.glow, false);
  } else if (fire) {
    // Hair of flames blowing back.
    const lick = (a: number, b: number, len: number, ph: number) => { const w = Math.sin(now / 110 + ph) * .03; poly([Hd(a, b + .07), Hd(a - len, b + .05 + w), Hd(a - .02, b - .08)], look.metal); };
    lick(-.06, .1, .3, 0); lick(-.09, 0, .34, 1.7); lick(-.07, -.1, .26, 3.1);
    dot(sk.head, .14, look.under);
    poly([Hd(-.13, -.06), Hd(-.13, .08), Hd(-.02, .17), Hd(.12, .1), Hd(.06, .05), Hd(-.05, .02)], look.metal2);
    stroke([Hd(.06, .0), Hd(.13, -.005)], .03, look.line, false);
  } else dot(sk.head, .15, look.cloth);
  if (part === "head") return;
  // Near arm on top.
  limb(sk.sh, sk.fe, sk.fh, W.up, W.fo, heavy ? look.under : look.cloth, heavy ? look.metal : look.cloth);
  if (shade) for (const k of [.35, .65]) { const a = mixV(sk.fe, sk.fh, k); stroke([[a[0] - .04, a[1] - .03], [a[0] + .04, a[1] + .03]], .022, look.metal2, false); }
  dot(sk.fh, W.fist, heavy ? look.metal : look.under);
  if (heavy) dot(T(sk.sh, .01, .02), .12, look.metal);
}

// ---- arena -----------------------------------------------------------------------------------------

const WALL_K = .6;

function emblem(c: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  // The Golden Kombat crest: an anvil under a crown inside a gold ring.
  const ring = c.createLinearGradient(cx, cy - r, cx, cy + r);
  ring.addColorStop(0, GOLD_HI); ring.addColorStop(1, GOLD_LO);
  c.fillStyle = "#1b1330"; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = ring; c.lineWidth = r * .13; c.stroke();
  c.strokeStyle = "#7a4a12"; c.lineWidth = Math.max(1, r * .03); c.beginPath(); c.arc(cx, cy, r * .84, 0, Math.PI * 2); c.stroke();
  c.fillStyle = ring;
  c.beginPath();
  c.moveTo(cx - r * .62, cy - r * .02); c.lineTo(cx + r * .5, cy - r * .02); c.quadraticCurveTo(cx + r * .62, cy - r * .02, cx + r * .7, cy - r * .14);
  c.lineTo(cx + r * .38, cy + r * .16); c.lineTo(cx + r * .18, cy + r * .16); c.lineTo(cx + r * .26, cy + r * .42); c.lineTo(cx - r * .3, cy + r * .42);
  c.lineTo(cx - r * .2, cy + r * .16); c.lineTo(cx - r * .42, cy + r * .16); c.closePath(); c.fill();
  c.beginPath();
  c.moveTo(cx - r * .4, cy - r * .14); c.lineTo(cx - r * .46, cy - r * .58); c.lineTo(cx - r * .22, cy - r * .36); c.lineTo(cx, cy - r * .66);
  c.lineTo(cx + r * .22, cy - r * .36); c.lineTo(cx + r * .46, cy - r * .58); c.lineTo(cx + r * .4, cy - r * .14); c.closePath(); c.fill();
}

/** Crown (Garde), crescent (Schattenklan) or a flame with two horns (Flammenteufel) for banners and the VS screen. */
function factionMark(c: CanvasRenderingContext2D, faction: Faction, cx: number, cy: number, r: number, fill: string) {
  c.fillStyle = fill; c.beginPath();
  if (faction === "garde") {
    c.moveTo(cx - r, cy + r * .55); c.lineTo(cx - r, cy - r * .55); c.lineTo(cx - r * .45, cy - r * .05); c.lineTo(cx, cy - r * .8);
    c.lineTo(cx + r * .45, cy - r * .05); c.lineTo(cx + r, cy - r * .55); c.lineTo(cx + r, cy + r * .55); c.closePath(); c.fill();
  } else if (faction === "flammen") {
    c.moveTo(cx, cy + r); c.bezierCurveTo(cx - r * 1.05, cy + r * .95, cx - r * 1.1, cy - r * .1, cx - r * .72, cy - r * .95);
    c.bezierCurveTo(cx - r * .62, cy - r * .45, cx - r * .38, cy - r * .25, cx - r * .24, cy - r * .3); c.bezierCurveTo(cx - r * .2, cy - r * .65, cx - r * .1, cy - r * .85, cx, cy - r * 1.05);
    c.bezierCurveTo(cx + r * .1, cy - r * .85, cx + r * .2, cy - r * .65, cx + r * .24, cy - r * .3); c.bezierCurveTo(cx + r * .38, cy - r * .25, cx + r * .62, cy - r * .45, cx + r * .72, cy - r * .95);
    c.bezierCurveTo(cx + r * 1.1, cy - r * .1, cx + r * 1.05, cy + r * .95, cx, cy + r); c.closePath(); c.fill();
  } else {
    // Crescent: the left part of a circle minus a smaller circle shifted to the right.
    c.arc(cx, cy, r, rad(53.9), rad(306.1)); c.arc(cx + r * .45, cy, r * .82, rad(-80.2), rad(80.2), true); c.closePath(); c.fill();
  }
}

/**
 * Back wall at 60 % of the floor's scale and speed (parallax): forge arches, pillars, the banners
 * of the fighting factions and the Golden Kombat crest. Drawn as a few vector shapes per frame, so the
 * camera may zoom.
 */
const BANNER: Record<Faction, readonly [cloth: string, edge: string, mark: string]> = { garde: ["#b97a2a", GOLD_HI, GOLD_HI], schatten: ["#4b2f7a", AME_LO, AME_HI], flammen: ["#8a2a16", EMBER, EMBER_HI] };
function drawWall(c: CanvasRenderingContext2D, v: View, camX: number, back: number, banners: readonly [Faction, Faction]) {
  const S = v.s * WALL_K, U = (u: number) => v.ax + (u - camX) * S, Vy = (y: number) => back - y * S;
  const lo = camX - v.ax / S - 2, hi = camX + (v.w - v.ax) / S + 2, seen = (u: number, r: number) => u + r > lo && u - r < hi;
  const sky = c.createLinearGradient(0, 0, 0, back);
  sky.addColorStop(0, "#110b1d"); sky.addColorStop(.7, "#221a35"); sky.addColorStop(1, "#30254a");
  c.fillStyle = sky; c.fillRect(0, 0, v.w, back);
  // Forge arches with fire glowing inside.
  for (const u of [-18, -12, -6, 6, 12, 18]) {
    if (!seen(u, 2)) continue;
    const x0 = U(u - 1.7), x1 = U(u + 1.7), top = Vy(3.6);
    c.beginPath(); c.moveTo(x0, back); c.lineTo(x0, top); c.arc(U(u), top, (x1 - x0) / 2, Math.PI, 0); c.lineTo(x1, back); c.closePath();
    c.fillStyle = "#0c0715"; c.fill();
    const fire = c.createRadialGradient(U(u), back, 0, U(u), back, 2.6 * S);
    fire.addColorStop(0, "#ff7a3ccc"); fire.addColorStop(.45, "#f1aa4c55"); fire.addColorStop(1, "#f1aa4c00");
    c.fillStyle = fire; c.fill();
    c.strokeStyle = "#4a3f63"; c.lineWidth = .22 * S; c.stroke();
  }
  // Pillars with gold bands.
  for (const u of [-15, -9, -3, 3, 9, 15]) {
    if (!seen(u, 1)) continue;
    const x0 = U(u - .45), pw = .9 * S, grad = c.createLinearGradient(x0, 0, x0 + pw, 0);
    grad.addColorStop(0, "#3a3052"); grad.addColorStop(.45, "#5a4d74"); grad.addColorStop(1, "#2b2340");
    c.fillStyle = grad; c.fillRect(x0, 0, pw, back);
    c.fillStyle = "#c9852f"; for (const y of [1.1, 3.9]) c.fillRect(x0 - .06 * S, Vy(y), pw + .12 * S, .16 * S);
  }
  // Banners of both factions beside the crest.
  for (const [i, u] of [-1.95, 1.95].entries()) {
    if (!seen(u, 1)) continue;
    const faction = banners[i], [cloth, edge, mark] = BANNER[faction];
    const x0 = U(u - .45), x1 = U(u + .45), y0 = Vy(5.4), y1 = Vy(1.9);
    c.fillStyle = cloth;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0); c.lineTo(x1, y1); c.lineTo(U(u), y1 - .32 * S); c.lineTo(x0, y1); c.closePath(); c.fill();
    c.strokeStyle = edge; c.lineWidth = .06 * S; c.stroke();
    factionMark(c, faction, U(u), Vy(2.75), .28 * S, mark);
  }
  if (seen(0, 1.2)) emblem(c, U(0), Vy(3.05), 1.12 * S);
  // Plinth along the back of the floor.
  c.fillStyle = "#3d3155"; c.fillRect(0, Vy(.5), v.w, back - Vy(.5) + 1);
  c.fillStyle = "#5a4d74"; c.fillRect(0, Vy(.5), v.w, .07 * S);
}

function drawArena(ctx: CanvasRenderingContext2D, v: View, camX: number, t: number, banners: readonly [Faction, Faction]) {
  const { w, h, s, ax } = v, fy = v.Y(0), back = fy - .55 * s;
  drawWall(ctx, v, camX, back, banners);
  // Molten gold channel between wall and floor.
  const melt = ctx.createLinearGradient(0, back - .16 * s, 0, back + .04 * s);
  melt.addColorStop(0, EMBER); melt.addColorStop(.5, GOLD_HI); melt.addColorStop(1, GOLD_LO);
  ctx.fillStyle = melt; ctx.fillRect(0, back - .16 * s, w, .2 * s);
  const glow = ctx.createLinearGradient(0, back - 1.1 * s, 0, back);
  glow.addColorStop(0, "#ff7a3c00"); glow.addColorStop(1, "#ff7a3c40");
  ctx.fillStyle = glow; ctx.fillRect(0, back - 1.1 * s, w, 1.1 * s);
  const flow = v.reduced ? 0 : t / 1000 * .45;
  ctx.fillStyle = "#fff8eacc";
  for (let i = 0; i < 14; i++) {
    const u = ((rnd(i) * 24 + flow) % 24) - 12, sx = ax + (u - camX * .9) * s;
    if (sx < -40 || sx > w + 40) continue;
    ctx.beginPath(); ctx.ellipse(sx, back - .07 * s, (.18 + rnd(i, 1) * .25) * s, .025 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Floor plates in perspective with a gold inlay ring.
  const floor = ctx.createLinearGradient(0, back, 0, h);
  floor.addColorStop(0, "#4a3f63"); floor.addColorStop(.35, "#3a3052"); floor.addColorStop(1, "#1f1830");
  ctx.fillStyle = floor; ctx.fillRect(0, back + .04 * s, w, h - back);
  ctx.strokeStyle = "#1a103066"; ctx.lineWidth = 1.5;
  for (let u = -12; u <= 12; u += 1.5) {
    ctx.beginPath(); ctx.moveTo(ax + (u - camX) * s * .9, back + .04 * s); ctx.lineTo(ax + (u - camX) * s * 1.35, h); ctx.stroke();
  }
  for (const k of [.32, .72]) { const y = back + (h - back) * k; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.strokeStyle = "#ffd77766"; ctx.lineWidth = Math.max(1.5, s * .035);
  ctx.beginPath(); ctx.ellipse(v.X(0), fy + .02 * s, 3.3 * s, .3 * s, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#ffd77733"; ctx.beginPath(); ctx.ellipse(v.X(0), fy + .02 * s, 2.9 * s, .24 * s, 0, 0, Math.PI * 2); ctx.stroke();
  // Pillars mark the arena walls.
  for (const side of [-1, 1]) {
    const inner = v.X(side * GK.arena.x1), outer = v.X(side * (GK.arena.x1 + 1.1)), x0 = Math.min(inner, outer), pw = Math.abs(outer - inner);
    if (x0 > w || x0 + pw < 0) continue;
    const grad = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
    grad.addColorStop(0, side < 0 ? "#2b2340" : "#6a5c86"); grad.addColorStop(1, side < 0 ? "#6a5c86" : "#2b2340");
    ctx.fillStyle = grad; ctx.fillRect(x0, 0, pw, fy + .1 * s);
    ctx.fillStyle = GOLD_LO; for (const yy of [.9, 2.6, 4.3]) ctx.fillRect(x0, v.Y(yy), pw, .14 * s);
    ctx.fillStyle = "#1a103055"; ctx.fillRect(side < 0 ? x0 + pw - 3 : x0, 0, 3, fy);
  }
  // Embers rising from the molten channel.
  if (!v.reduced) for (let i = 0; i < 16; i++) {
    const period = 2600 + rnd(i, 3) * 2400, ph = ((t + rnd(i, 4) * period) % period) / period;
    const sx = ax + ((rnd(i, 5) * 22 - 11) - camX * .85 + Math.sin(ph * 6 + i) * .25) * s, sy = back - .1 * s - ph * 3.2 * s;
    ctx.fillStyle = i % 3 ? `rgba(255,215,119,${(1 - ph) * .75})` : `rgba(255,122,60,${(1 - ph) * .8})`;
    ctx.fillRect(sx, sy, 2.5, 2.5);
  }
}

// ---- effects ----------------------------------------------------------------------------------------

function sparkAt(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, size: number, colors: readonly [string, string], rays = 8) {
  const k = clamp01(age / 220), r = size * (.35 + k * .9);
  ctx.globalAlpha = 1 - k;
  ctx.strokeStyle = colors[0]; ctx.lineWidth = Math.max(2, size * .09); ctx.lineCap = "round";
  for (let i = 0; i < rays; i++) {
    const a = i / rays * Math.PI * 2 + .3, inner = r * .35;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
  }
  ctx.fillStyle = colors[1]; ctx.beginPath(); ctx.arc(x, y, size * .22 * (1 - k * .6), 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

const GOLD_GLOW = ["#fff1c4", "#ffb63a"] as const, SHADE_GLOW = ["#e9d9ff", "#9a5ff0"] as const;
const SHOT_GLOW: Record<ShotKind, readonly [string, string]> = {
  taler: GOLD_GLOW, bann: GOLD_GLOW, statue: GOLD_GLOW, klinge: SHADE_GLOW, kette: SHADE_GLOW, fontaene: SHADE_GLOW,
  feuerball: ["#ffe2a8", "#ff5a14"], gift: ["#eaf79c", "#78b020"]
};
/** Projectiles kombatWorld.ts shows with its own fire and gas. */
const LIVE_SHOTS: readonly ShotKind[] = ["feuerball", "gift"];
function drawShot(ctx: CanvasRenderingContext2D, v: View, kind: ShotKind, boost: boolean, x: number, y: number, dir: number, t: number, age: number, fromX: number) {
  const def = shotDef(kind, boost), s = v.s, r = def.r * s, sx = v.X(x), sy = v.Y(y);
  if (boost) {
    // Boosted: a wide glow in the faction's colour behind the projectile.
    const [core, rim] = SHOT_GLOW[kind], gy = kind === "fontaene" ? v.Y(.9) : sy, wide = kind === "statue" || kind === "fontaene" ? 1.5 * s : r * 2.6;
    const glow = ctx.createRadialGradient(sx, gy, 0, sx, gy, wide);
    glow.addColorStop(0, `${core}cc`); glow.addColorStop(.45, `${rim}77`); glow.addColorStop(1, "#00000000");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, gy, wide, 0, Math.PI * 2); ctx.fill();
  }
  if (kind === "statue") {
    // Goldstatue: a small golden guardian on a plinth; fades at the end of its life.
    ctx.globalAlpha = clamp01(((def.life ?? 0) - age) / 200) * clamp01(age / 80 + .3);
    const base = v.Y(0), top = v.Y(1.75), w = .32 * s, grad = ctx.createLinearGradient(sx - w, 0, sx + w, 0);
    grad.addColorStop(0, GOLD_LO); grad.addColorStop(.45, GOLD_HI); grad.addColorStop(1, GOLD_LO);
    ctx.fillStyle = grad; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(sx - w * 1.2, base - .18 * s, w * 2.4, .18 * s, 3); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - w, base - .18 * s); ctx.lineTo(sx - w * .7, top + .4 * s); ctx.lineTo(sx + w * .7, top + .4 * s); ctx.lineTo(sx + w, base - .18 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, top + .22 * s, .2 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    factionMark(ctx, "garde", sx, v.Y(1), .1 * s, "#fff8ea");
    ctx.globalAlpha = 1;
    return;
  }
  if (kind === "fontaene") {
    // Schattenfontäne: a violet pillar shooting up from the ground under the opponent.
    const rise = clamp01(age / 90), h = 2.4 * rise * s, w = r * 1.1, base = v.Y(0);
    const grad = ctx.createLinearGradient(0, base, 0, base - h);
    grad.addColorStop(0, AME_LO); grad.addColorStop(1, "#d9c6ff00");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(sx - w, base); ctx.quadraticCurveTo(sx - w * .3, base - h * .6, sx, base - h); ctx.quadraticCurveTo(sx + w * .3, base - h * .6, sx + w, base); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = AME_HI; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx, base, w * 1.2, .1 * s, 0, 0, Math.PI * 2); ctx.stroke();
    return;
  }
  if (kind === "kette") {
    // Schattenkette: a chain from the thrower's hand to the sickle.
    ctx.strokeStyle = "#5b5470"; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(v.X(fromX), sy); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(dir, 1);
    ctx.fillStyle = AME_HI; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * .2, 0); ctx.quadraticCurveTo(r * 1.1, -r * 1.2, r * .2, -r * 1.3); ctx.quadraticCurveTo(r * .7, -r * .6, -r * .2, 0); ctx.fill(); ctx.stroke();
    ctx.restore();
    return;
  }
  if (kind === "gift") {
    // Giftwolke: a heap of round puffs that swells and thins out at the end of its life.
    const left = clamp01(((def.life ?? 0) - age) / 260), grown = clamp01(age / 220 + .45);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + t / 420, q = r * grown * (i ? .55 : 0), size = r * grown * (.5 + .22 * rnd(i, 51));
      ctx.globalAlpha = .55 * left; ctx.fillStyle = i % 3 ? GAS_LO : GAS_HI;
      ctx.beginPath(); ctx.arc(sx + Math.cos(a) * q, sy + Math.sin(a) * q * .8, size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (kind === "feuerball") {
    // Feuerball: a hot core with a tail of flames.
    for (let i = 5; i >= 1; i--) {
      const wave = Math.sin(t / 40 + i * 1.3) * r * .22;
      ctx.globalAlpha = .75 - i * .11; ctx.fillStyle = i > 3 ? "#c42606" : i > 1 ? EMBER : GOLD_LO;
      ctx.beginPath(); ctx.arc(sx - dir * i * r * .5, sy + wave * i / 4, r * (1 - i * .13), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    core.addColorStop(0, "#fff2c0"); core.addColorStop(.5, GOLD_LO); core.addColorStop(1, EMBER);
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    return;
  }
  for (let i = 1; i <= 3; i++) {
    ctx.globalAlpha = .25 / i;
    ctx.fillStyle = kind === "taler" ? GOLD_HI : AME_LO;
    ctx.beginPath(); ctx.arc(sx - dir * i * r * .9, sy, r * (1 - i * .15), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (kind === "taler" || kind === "bann") {
    const wobble = Math.max(.25, Math.abs(Math.cos(t / 60))), grad = ctx.createLinearGradient(sx, sy - r, sx, sy + r);
    grad.addColorStop(0, GOLD_HI); grad.addColorStop(1, GOLD_LO);
    ctx.fillStyle = grad; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx, sy, r * wobble, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#c9852f"; ctx.beginPath(); ctx.ellipse(sx, sy, r * wobble * .6, r * .6, 0, 0, Math.PI * 2); ctx.stroke();
    if (kind === "bann") {
      // Goldbann: a binding ring around the coin.
      ctx.strokeStyle = GOLD_HI; ctx.lineWidth = 2; ctx.globalAlpha = .7;
      ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.5, r * .5, t / 300, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate((t / 45) * dir);
    ctx.fillStyle = AME_HI; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r, rad(-150), rad(150)); ctx.arc(r * .5, 0, r * .8, rad(140), rad(-140), true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

/** Large announcer text with a thick ink edge; pops in unless motion is reduced. */
function callout(ctx: CanvasRenderingContext2D, v: View, text: string, x: number, y: number, size: number, age: number, fill: readonly [string, string] = [GOLD_HI, GOLD_LO]) {
  const pop = v.reduced ? 1 : clamp01(age / 180), k = v.reduced ? 1 : .55 + .45 * (1 - Math.pow(1 - pop, 3)) + Math.sin(pop * Math.PI) * .12;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.font = `${Math.round(size)}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  grad.addColorStop(0, fill[0]); grad.addColorStop(1, fill[1]);
  ctx.lineJoin = "round"; ctx.lineWidth = size * .16; ctx.strokeStyle = INK; ctx.strokeText(text, 0, 0);
  ctx.fillStyle = grad; ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Small line on a glass pill (names, sub titles). */
function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size = 13, align: CanvasTextAlign = "center") {
  ctx.font = `600 ${size}px ${UI}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  const tw = ctx.measureText(text).width, pw = tw + size * 1.4, ph = size * 1.9;
  const x0 = align === "center" ? x - pw / 2 : align === "right" ? x - pw : x;
  ctx.fillStyle = "#1f1c54d9"; ctx.beginPath(); ctx.roundRect(x0, y - ph / 2, pw, ph, ph / 2); ctx.fill();
  ctx.fillStyle = PAPER; ctx.fillText(text, x0 + size * .7, y + 1);
}

// ---- HUD: health bars, rounds, meter, timer and combo counter ----------------------------------

const trail = new Map<string, { hp: number; at: number; shown: number }>();
function trailHp(id: string, hp: number, now: number, reduced: boolean) {
  let e = trail.get(id);
  if (!e || hp > e.hp || reduced) { e = { hp, at: now, shown: hp }; trail.set(id, e); return hp; }
  if (hp < e.hp) { e.hp = hp; e.at = now; }
  if (now - e.at > 380) e.shown = Math.max(hp, e.shown - 1.2);
  return e.shown;
}

function drawHud(ctx: CanvasRenderingContext2D, f: MatchFrame, g: KombatGame, list: Kombatant[], top: number) {
  const { w } = f, now = f.simTime, mid = w / 2, gap = 40, barW = Math.max(110, Math.min(300, (w - 2 * gap - 40) / 2)), barH = 14;
  const y0 = top + 6;
  for (const me of list) {
    const left = me.slot === 0, x0 = left ? mid - gap - barW : mid + gap, name = (f.names[me.id] ?? "?").slice(0, 16);
    const plateX = x0 - 8, plateW = barW + 16;
    ctx.fillStyle = "#1f1c54bd"; ctx.beginPath(); ctx.roundRect(plateX, y0, plateW, 50, 12); ctx.fill();
    // Name and faction.
    ctx.font = `15px ${DISPLAY}`; ctx.textBaseline = "middle"; ctx.textAlign = left ? "left" : "right";
    ctx.fillStyle = PAPER;
    const nx = left ? x0 : x0 + barW;
    ctx.fillText(name, nx, y0 + 11);
    const nameW = ctx.measureText(name).width;
    if (me.id === f.viewer) {
      ctx.font = `600 10px ${UI}`; const tagW = ctx.measureText("Du").width + 12, tx = left ? nx + nameW + 6 : nx - nameW - 6 - tagW;
      ctx.fillStyle = GOLD_HI; ctx.beginPath(); ctx.roundRect(tx, y0 + 4, tagW, 14, 7); ctx.fill();
      ctx.fillStyle = INK; ctx.textAlign = "left"; ctx.fillText("Du", tx + 6, y0 + 11.5);
    }
    ctx.font = `500 10px ${UI}`; ctx.textAlign = left ? "right" : "left"; ctx.fillStyle = toneOf(me).hi;
    if (me.faction && barW > 170) ctx.fillText(FACTION_INFO[me.faction].name, left ? x0 + barW : x0, y0 + 11);
    // Health: shrinks towards the outer edge; the recent damage stays visible for a moment.
    const by = y0 + 20, k = me.hp / GK.hp, kt = trailHp(me.id, me.hp, now, f.reduced) / GK.hp;
    ctx.fillStyle = "#120c1f"; ctx.fillRect(x0, by, barW, barH);
    const fillX = (q: number) => left ? x0 + barW * (1 - q) : x0;
    ctx.fillStyle = EMBER; ctx.fillRect(left ? x0 + barW * (1 - kt) : x0, by, barW * kt, barH);
    const hpGrad = ctx.createLinearGradient(0, by, 0, by + barH);
    hpGrad.addColorStop(0, k < .25 ? "#ffb08a" : GOLD_HI); hpGrad.addColorStop(1, k < .25 ? EMBER : GOLD_LO);
    ctx.fillStyle = hpGrad; ctx.fillRect(fillX(k), by, barW * k, barH);
    ctx.strokeStyle = PAPER; ctx.lineWidth = 1.5; ctx.strokeRect(x0, by, barW, barH);
    // Round coins and the meter: cut into thirds (one boosts a special), light mark at the breaker cost.
    const ry = by + barH + 9;
    for (let i = 0; i < GK.wins; i++) {
      const cx = left ? x0 + 7 + i * 16 : x0 + barW - 7 - i * 16;
      ctx.beginPath(); ctx.arc(cx, ry, 5.5, 0, Math.PI * 2);
      if (me.rounds > i) { ctx.fillStyle = GOLD_HI; ctx.fill(); ctx.strokeStyle = "#c9852f"; } else ctx.strokeStyle = "#7c7092";
      ctx.lineWidth = 1.5; ctx.stroke();
    }
    const mw = Math.min(barW - 44, 150), mx0 = left ? x0 + barW - mw : x0, mk = me.meter / GK.meterMax, full = mk >= 1;
    ctx.fillStyle = "#120c1f"; ctx.fillRect(mx0, ry - 3, mw, 6);
    ctx.fillStyle = full ? (f.reduced || Math.floor(f.t / 220) % 2 ? GOLD_HI : PAPER) : me.hp > 0 && me.hp < GK.comebackHp ? EMBER : AME_LO;
    ctx.fillRect(left ? mx0 + mw * (1 - mk) : mx0, ry - 3, mw * mk, 6);
    ctx.fillStyle = "#120c1f"; for (const q of [GK.boostCost, 2 * GK.boostCost]) ctx.fillRect((left ? mx0 + mw * (1 - q / GK.meterMax) : mx0 + mw * q / GK.meterMax) - 1, ry - 3, 2, 6);
    ctx.fillStyle = PAPER; ctx.fillRect(mx0 + mw / 2 - .75, ry - 4, 1.5, 8);
    if (full) { ctx.font = `600 10px ${UI}`; ctx.textAlign = left ? "right" : "left"; ctx.fillStyle = GOLD_HI; ctx.fillText("Ulti bereit", left ? mx0 - 6 : mx0 + mw + 6, ry); }
    // A dodge has filled a little: its part lights up on the bar.
    const dodged = f.cur.events.find(e => e.kind === "dodge" && e.ids[0] === me.id && now - e.at >= 0 && now - e.at < 600);
    if (dodged) { const from = Math.max(0, mk - GK.gain.dodge / GK.meterMax); ctx.globalAlpha = 1 - (now - dodged.at) / 600; ctx.fillStyle = PAPER; ctx.fillRect(left ? mx0 + mw * (1 - mk) : mx0 + mw * from, ry - 5, mw * (mk - from), 10); ctx.globalAlpha = 1; }
  }
  // Timer medallion.
  let clock = "";
  if (g.phase === "fight") clock = String(Math.max(0, Math.ceil((GK.roundMs - (now - g.roundStart)) / 1000)));
  else if (g.phase === "intro" || g.phase === "vs") clock = String(GK.roundMs / 1000);
  else if (g.phase === "select") clock = String(Math.max(0, Math.ceil((GK.selectMs - (now - g.phaseAt)) / 1000)));
  else clock = g.roundEnd === "time" ? "0" : "–";
  const r = 22, cy = y0 + 25;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx[i ? "lineTo" : "moveTo"](mid + Math.cos(a) * r, cy + Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = "#1f1c54"; ctx.fill(); ctx.strokeStyle = GOLD_HI; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.font = `20px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = g.phase === "fight" && Number(clock) <= 10 ? "#ffb08a" : GOLD_HI; ctx.fillText(clock, mid, cy + 1);
  // Combo counter on the attacker's side.
  for (const me of list) {
    const o = opponentOf(g, me.id);
    if (!o || o.combo < 2 || (o.stun !== "hit" && o.stun !== "air" && now - o.hurtAt > 500)) continue;
    const left = me.slot === 0, x = left ? mid - gap - barW + 4 : mid + gap + barW - 4, y = y0 + 74;
    ctx.font = `24px ${DISPLAY}`; ctx.textAlign = left ? "left" : "right"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    const text = `${o.combo} Treffer`;
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(text, x, y); ctx.fillStyle = GOLD_HI; ctx.fillText(text, x, y);
  }
  const combo = [...f.cur.events].reverse().find(e => e.kind === "combo" && now - e.at < 1600);
  if (combo) {
    const me = g.players[combo.ids[0]];
    if (me) pill(ctx, combo.text, me.slot === 0 ? mid - gap - barW - 4 : mid + gap + barW + 4, y0 + 100, 13, me.slot === 0 ? "left" : "right");
  }
}

// ---- fatality scenes --------------------------------------------------------------------------------

/**
 * "Goldene Statue" and "Galgen": moments in ms of the scene (the winner of the Garde slides in for `delay` first), as in
 * the clips (combatPilot9.json). Without 3D both are only told: gold from above and the hammer, the rope and the club.
 */
const POUR = { delay: 380, knees: 947, pour: 1847, empty: 2847, still: 3113, blows: [4247, 5113, 6213], gap: 1.05 } as const;
const GALLOWS = { rise: 300, stand: 1000, noose: 1200, hoist: 1267, sink: 1900, emerge: 2133, blows: [3367, 3933, 4433, 5700], gap: .98, lift: .45, hook: 2.62, back: 1.05 } as const;
function coins(ctx: CanvasRenderingContext2D, v: View, x: number, age: number) {
  const tau = (age - POUR.blows[1]) / 1000;
  if (tau < 0) return;
  const grav = 14;
  for (let i = 0; i < 22; i++) {
    const x0 = x + (rnd(i, 1) - .5) * .5, y0 = .2 + rnd(i, 2) * 1.7, vx = (rnd(i, 3) - .5) * 6, vy = 1.5 + rnd(i, 4) * 5.5;
    const land = (vy + Math.sqrt(vy * vy + 2 * grav * y0)) / grav, tt = Math.min(tau, land);
    const cx = Math.max(GK.arena.x0, Math.min(GK.arena.x1, x0 + vx * tt)), cy = Math.max(0, y0 + vy * tt - .5 * grav * tt * tt);
    const flying = tau < land, sx = v.X(cx), sy = v.Y(cy + (flying ? 0 : .02)), r = .1 * v.s;
    ctx.fillStyle = i % 2 ? GOLD_HI : GOLD_LO; ctx.strokeStyle = "#7a4a12"; ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (flying) ctx.ellipse(sx, sy, r * Math.max(.2, Math.abs(Math.cos(age / 70 + i))), r, 0, 0, Math.PI * 2);
    else ctx.ellipse(sx, sy, r, r * .35, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

/**
 * "Nägel mit Köpfen": the winner closes in, two hammer blows drive the loser into the floor, the last one takes the
 * head, which lands in the winner's hand. Times in ms of the scene, as the clips in the Unity view.
 */
const NAIL = { gut: 647, blows: [1447, 2113], off: 3680, caught: 4580, gap: .82 } as const;
const BLOOD = "#a30d14";
const NAIL_POSES: readonly (readonly [number, Pose])[] = [
  [0, STANCE], [380, S.hookWind], [560, S.hookWind], [NAIL.gut, S.hook], [NAIL.gut + 160, S.hook], [1230, S.hammerWind],
  [NAIL.blows[0], pose({ hip: .84, lean: 26, fh: [.84, 1.5], bh: [.74, 1.46], ff: [.42, 0], bf: [-.34, 0] })], [NAIL.blows[0] + 170, pose({ hip: .76, lean: 32, fh: [.82, 1.24], bh: [.72, 1.2], ff: [.42, 0], bf: [-.34, 0] })],
  [1920, S.hammerWind], [NAIL.blows[1], pose({ hip: .7, lean: 40, fh: [.84, 1.12], bh: [.74, 1.08], ff: [.44, 0], bf: [-.36, 0] })],
  [NAIL.blows[1] + 200, pose({ hip: .6, lean: 46, fh: [.82, .84], bh: [.72, .8], ff: [.44, 0], bf: [-.36, 0] })], [2850, STANCE],
  [3420, pose({ lean: 10, hip: .68, hx: -.08, fh: [.2, 1.1], bh: [-.36, .96], ff: [.38, 0], bf: [-.36, 0] })],
  [NAIL.off, pose({ lean: 34, hip: .62, hx: .1, fh: [.2, 1.0], bh: [.84, .86], ff: [.48, 0], bf: [-.36, 0] })],
  [NAIL.off + 220, pose({ lean: 18, hip: .74, fh: [.3, 1.3], bh: [.6, 1.5], ff: [.4, 0] })], [NAIL.caught - 160, S.raise]
];
const HIT_LOW = pose({ hip: .7, lean: 40, fh: [.84, 1.12], bh: [.74, 1.08], ff: [.44, 0], bf: [-.36, 0] }), HIT_HIGH = pose({ hip: .84, lean: 16, fh: [.84, 1.5], bh: [.74, 1.46], ff: [.42, 0], bf: [-.34, 0] });
/** Winds up for every blow and strikes through. */
const swings = (blows: readonly number[], hit: Pose) => blows.flatMap(at => [[at - 190, S.hammerWind], [at, hit], [at + 190, hit]] as const);
const POUR_POSES: readonly (readonly [number, Pose])[] = [[0, STANCE], [380, S.hookWind], [560, S.hookWind], [647, S.hook], [820, S.hook], [1500, S.raise], [2900, S.raise], ...swings(POUR.blows.slice(0, 2), HIT_HIGH), [5900, STANCE], [6120, S.kick], [6213, P.crouch], [6500, P.crouch], [6900, S.raise]];
const GALLOWS_POSES: readonly (readonly [number, Pose])[] = [[0, STANCE], [300, S.cast], [900, S.raise], [1300, S.raise], [1900, P.crouch], [2133, P.crouch], [2600, STANCE], ...swings(GALLOWS.blows.slice(0, 3), HIT_HIGH), [4900, STANCE], ...swings(GALLOWS.blows.slice(3), HIT_LOW), [6700, S.raise]];
function posesAt(list: readonly (readonly [number, Pose])[], age: number): Pose {
  let k = 0;
  while (k < list.length && list[k][0] <= age) k++;
  if (k === list.length) return list[k - 1][1];
  const [from, a] = list[Math.max(0, k - 1)], [to, b] = list[k];
  return mix(a, b, ease((age - from) / Math.max(1, to - from)));
}
/** How deep the loser stands in the floor (to the knees, then to the hips), and the pose above it. */
const nailDepth = (age: number) => .42 * ease((age - NAIL.blows[0]) / 90) + .4 * ease((age - NAIL.blows[1]) / 90);
const NAILED = pose({ lean: 0, head: 0, fh: [.12, .86], bh: [-.12, .86], ff: [.08, 0], bf: [-.1, 0] });
const SLUMPED = pose({ lean: -66, head: 0, fh: [-.75, 1.25], bh: [-.3, .84], ff: [.08, 0], bf: [-.1, 0] });
function nailedPose(age: number, dizzy: Pose): Pose {
  if (age < NAIL.blows[0]) return mix(mix(dizzy, P.crouchHit, ease((age - NAIL.gut) / 60)), dizzy, ease((age - NAIL.gut - 260) / 260));
  const wave = Math.sin(age / 90) * .1, reach = pose({ lean: 4, head: -8, fh: [.46, 1.2 + wave], bh: [.3, 1.24 - wave], ff: [.08, 0], bf: [-.1, 0] });
  if (age < NAIL.off) return mix(NAILED, reach, ease((age - NAIL.blows[1] - 250) / 300));
  return mix(reach, SLUMPED, ease((age - NAIL.off - 350) / 450));
}

/** Broken floor slabs around `x`: the far half behind the body, the near half in front of it. */
function crater(ctx: CanvasRenderingContext2D, v: View, x: number, r: number, age: number, near: boolean, fade = 1) {
  if (age < 0 || fade <= 0) return;
  const s = v.s, k = ease(age / 110), y0 = v.Y(0);
  ctx.save(); ctx.globalAlpha *= fade; ctx.lineJoin = "round"; ctx.strokeStyle = "#1b1330"; ctx.lineWidth = Math.max(1.5, s * .025);
  if (!near) {
    ctx.fillStyle = "#1b1330"; ctx.beginPath(); ctx.ellipse(v.X(x), y0, r * s * k, r * .2 * s * k, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < (near ? 5 : 4); i++) {
    const u = ((i + .5) / (near ? 5 : 4) - .5) * 2, cx = v.X(x + u * r * 1.05), low = y0 + (near ? .13 : -.02) * s * (1 - u * u * .7);
    const width = r * .27 * s, up = (.1 + .12 * Math.abs(u) + .05 * rnd(i, near ? 31 : 32)) * s * k, tilt = u * .13 * s * k;
    ctx.fillStyle = near ? "#8a5a4a" : "#5d3a3c";
    ctx.beginPath(); ctx.moveTo(cx - width, low); ctx.lineTo(cx - width + tilt, low - up); ctx.lineTo(cx + width + tilt, low - up * .82); ctx.lineTo(cx + width, low); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Chips fly off with the blow.
  if (near && !v.reduced && age < 700) for (let i = 0; i < 9; i++) {
    const tau = age / 1000, vx = (rnd(i, 33) - .5) * 5, vy = 2 + rnd(i, 34) * 3, cy = Math.max(0, vy * tau - 7 * tau * tau), size = (.03 + .04 * rnd(i, 35)) * s;
    ctx.fillStyle = "#8a5a4a"; ctx.fillRect(v.X(x + vx * tau) - size, v.Y(cy) - size, size * 2, size * 2);
  }
  ctx.restore();
}

/** Sichelmond: the crescent turns with the fighter into the ground, then blades of shadow break out of it to both sides. */
function moonBlades(ctx: CanvasRenderingContext2D, v: View, me: Kombatant, x: number, y: number, t: number) {
  const s = v.s, [, lands] = MOVES.sMond.slam, { from, to } = MOVES.sMond.hits[1], big = me.boost ? 1.25 : 1, fall = clamp01(t / lands);
  const crescent = (cx: number, cy: number, r: number, turn: number, alpha: number) => {
    ctx.save(); ctx.translate(v.X(cx), v.Y(cy)); ctx.scale(me.face, 1); ctx.rotate(turn); ctx.globalAlpha *= alpha;
    ctx.beginPath(); ctx.arc(0, 0, r * s, -1.9, 1.25); ctx.quadraticCurveTo(r * .62 * s, r * .1 * s, r * s * Math.cos(-1.9), r * s * Math.sin(-1.9)); ctx.closePath();
    ctx.fillStyle = "#241640"; ctx.fill(); ctx.strokeStyle = AME_HI; ctx.lineWidth = Math.max(2, s * .035); ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
  };
  if (t < lands + 260) {
    const turn = v.reduced ? .9 : -2.4 + 3.3 * ease(fall), stuck = clamp01((t - lands) / 260);
    crescent(x + me.face * (.1 + .3 * fall), y + 1, 1.15 * big, turn, Math.min(1, t / 90) * (1 - stuck));
  }
  const run = (t - from + 90) / (to - from), fade = 1 - clamp01((t - to) / 170);
  if (run <= 0 || fade <= 0) return;
  for (const side of [1, -1]) for (let i = 0; i < 4; i++) {
    const up = clamp01((run - i * .16) / .3); if (!up) continue;
    const cx = x + side * (.55 + i * .42) * big, high = (.5 + .16 * i) * big * ease(up), w = .15 * big, lean = side * .22 * big;
    ctx.beginPath(); ctx.moveTo(v.X(cx - w), v.Y(0)); ctx.quadraticCurveTo(v.X(cx - w * .2), v.Y(high * .6), v.X(cx + lean), v.Y(high)); ctx.quadraticCurveTo(v.X(cx + w * 1.4), v.Y(high * .35), v.X(cx + w), v.Y(0)); ctx.closePath();
    ctx.globalAlpha = fade; ctx.fillStyle = "#241640"; ctx.fill(); ctx.strokeStyle = AME_HI; ctx.lineWidth = Math.max(1.5, s * .025); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

/** Drops from the neck, a trail behind the head and the spots they leave; the end picture only keeps the spots. */
function blood(ctx: CanvasRenderingContext2D, v: View, x: number, face: number, since: number, y0 = .62) {
  if (since < 0) return;
  ctx.fillStyle = BLOOD;
  for (let i = 0; i < 46; i++) {
    const tau = (since - i * 24) / 1000, vx = (rnd(i, 41) - .35) * 1.7 * face, vy = 1.4 + rnd(i, 42) * 2.4;
    if (tau < 0) continue;
    const land = (vy + Math.sqrt(vy * vy + 19.6 * y0)) / 9.8, t = Math.min(tau, land), r = (.018 + .022 * rnd(i, 43)) * v.s, cx = v.X(x + vx * t);
    if (tau < land) { if (v.reduced) continue; ctx.beginPath(); ctx.arc(cx, v.Y(y0 + vy * t - 4.9 * t * t), r, 0, Math.PI * 2); ctx.fill(); }
    else if (i % 3 === 0) { ctx.beginPath(); ctx.ellipse(cx, v.Y(0) + 3, r * 2.4, r * .8, 0, 0, Math.PI * 2); ctx.fill(); }
  }
}

/** "Brennender Luftkuss": moments of the scene in ms, as in the clips of The Hot Mili (combatPilotMili.json). */
const KISS = { gap: 2.05, step: 160, cloud: 560, kiss: 2067, ignite: 2533, bones: 3933, collapse: 5033 } as const;
/** From then on the loser is no longer (fully) there, and the moment the call appears. */
const LOSER_GONE: Record<FatalityId, number> = { statue: POUR.blows[1], nagel: NAIL.blows[0], galgen: GALLOWS.hoist, luftkuss: KISS.collapse };
const CALL_AT: Record<FatalityId, number> = { statue: POUR.blows[2] + 200, nagel: NAIL.off + 250, galgen: GALLOWS.blows[3] + 350, luftkuss: KISS.bones };

/** The cloud, the kiss, the fire on the loser and the embers of the heap, for the view without 3D. */
function kissScene(ctx: CanvasRenderingContext2D, v: View, from: number, x: number, age: number) {
  const s = v.s, t = v.reduced ? 0 : age, drift = ease((age - KISS.cloud) / 1300);
  if (age >= KISS.cloud && age < KISS.ignite + 160) for (let i = 0; i < 16; i++) {
    const cx = lerp(from, x + (rnd(i, 61) - .5) * 1.3, drift * (.75 + .25 * rnd(i, 62))), cy = lerp(.85, .5 + rnd(i, 63) * 1.3, drift);
    ctx.globalAlpha = .5 * clamp01((KISS.ignite + 160 - age) / 160); ctx.fillStyle = i % 3 ? GAS_LO : GAS_HI;
    ctx.beginPath(); ctx.arc(v.X(cx + Math.sin(t / 400 + i) * .05), v.Y(cy), (.16 + .24 * drift) * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (age >= KISS.kiss && age < KISS.ignite) {
    const u = (age - KISS.kiss) / (KISS.ignite - KISS.kiss), hx = v.X(lerp(from, x, u)), hy = v.Y(1.5 + .1 * Math.sin(u * Math.PI)), q = .12 * s;
    ctx.fillStyle = "#ff4a62"; ctx.beginPath(); ctx.moveTo(hx, hy + q); ctx.bezierCurveTo(hx - q * 1.6, hy, hx - q * .8, hy - q * 1.2, hx, hy - q * .4); ctx.bezierCurveTo(hx + q * .8, hy - q * 1.2, hx + q * 1.6, hy, hx, hy + q); ctx.fill();
  }
  const burns = clamp01((age - KISS.ignite) / 120) * (1 - ease((age - KISS.bones + 300) / 500)), heap = age >= KISS.collapse ? .3 : 0, power = Math.max(burns, heap);
  if (power > .02) for (let i = 0; i < 18; i++) {
    const ph = ((t / 520 + rnd(i, 64)) % 1), wide = heap && !burns ? .35 : .3, fx = x + (rnd(i, 65) - .5) * 2 * wide, high = (heap && !burns ? .3 : 1.9) * rnd(i, 66);
    ctx.globalAlpha = power * (1 - ph) * .85; ctx.fillStyle = i % 3 ? EMBER : GOLD_HI;
    ctx.beginPath(); ctx.ellipse(v.X(fx), v.Y(high + ph * .5), .13 * s * (1 - ph * .5), .24 * s * (1 - ph * .4), 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (age >= KISS.ignite && age < KISS.ignite + 260) sparkAt(ctx, v.X(x), v.Y(1.1), (age - KISS.ignite) * .85, 2 * s, [EMBER, PAPER], 14);
}

/** The body at the rope swings away from the winner after every blow (m). */
function swung(age: number) {
  const last = GALLOWS.blows.slice(0, 3).filter(at => age >= at).at(-1); if (last === undefined) return 0;
  const t = (age - last) / 1000; return .42 * Math.exp(-t * .9) * Math.sin(t * 5.6);
}
function fatalityBack(ctx: CanvasRenderingContext2D, v: View, id: FatalityId, x: number, age: number, face: number) {
  const s = v.s;
  if (id === "nagel") NAIL.blows.forEach((at, i) => crater(ctx, v, x, .42 + i * .16, age - at, false));
  if (id === "statue") crater(ctx, v, x, .5, age - POUR.blows[1], false);
  if (id !== "galgen" || age < GALLOWS.rise) return;
  // The gallows grows out of the floor behind the loser.
  const sunk = (GALLOWS.hook + .4) * (1 - ease((age - GALLOWS.rise) / (GALLOWS.stand - GALLOWS.rise))), post = x + face * GALLOWS.back, high = GALLOWS.hook + .08 - sunk;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, v.w, v.Y(0)); ctx.clip(); ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [wide, color] of [[.19, "#150b1c"], [.13, "#4b3436"]] as const) {
    ctx.strokeStyle = color; ctx.lineWidth = wide * s; ctx.beginPath(); ctx.moveTo(v.X(post), v.Y(-sunk)); ctx.lineTo(v.X(post), v.Y(high)); ctx.lineTo(v.X(x - face * .3), v.Y(high)); ctx.moveTo(v.X(post), v.Y(high - .7)); ctx.lineTo(v.X(post - face * .6), v.Y(high)); ctx.stroke();
  }
  ctx.restore();
}

function fatalityFront(ctx: CanvasRenderingContext2D, v: View, id: FatalityId, x: number, age: number, from: number, face: number) {
  const s = v.s, burst = (at: number, y: number, colors: readonly [string, string], size: number) => { if (age >= at && age < at + 300) sparkAt(ctx, v.X(x), v.Y(y), (age - at) * .8, size * s, colors, 12); };
  if (id === "luftkuss") { kissScene(ctx, v, from, x, age); return; }
  if (id === "nagel") NAIL.blows.forEach((at, i) => crater(ctx, v, x, .42 + i * .16, age - at, true));
  else if (id === "statue") {
    if (age >= POUR.pour && age < POUR.empty + 200) {
      // The gold runs from the crucible over the head.
      const top = v.Y(2.1), low = v.Y(Math.max(1.1, 2.1 - (age - POUR.pour) / 160)); ctx.strokeStyle = GOLD_HI; ctx.lineCap = "round"; ctx.lineWidth = .1 * s;
      ctx.beginPath(); ctx.moveTo(v.X(x - face * .16), top); ctx.quadraticCurveTo(v.X(x), top, v.X(x), low); ctx.stroke();
    }
    burst(POUR.blows[0], 1.3, [GOLD_HI, PAPER], 1.2); burst(POUR.blows[1], .8, [GOLD_HI, PAPER], 1.8); burst(POUR.blows[2], .1, [BLOOD, GOLD_HI], 1);
    crater(ctx, v, x, .5, age - POUR.blows[1], true); coins(ctx, v, x, age); blood(ctx, v, x, face, age - POUR.blows[1], .8); blood(ctx, v, x - face * .4, -face, age - POUR.blows[2], .1);
  } else {
    if (age >= GALLOWS.stand) {
      const nx = x + face * swung(age), ny = age < GALLOWS.noose ? 1.75 : 1.4 + GALLOWS.lift * ease((age - GALLOWS.hoist) / 160);
      ctx.strokeStyle = "#b08a56"; ctx.lineWidth = Math.max(2, .035 * s); ctx.beginPath(); ctx.moveTo(v.X(x), v.Y(GALLOWS.hook)); ctx.lineTo(v.X(nx), v.Y(ny)); ctx.ellipse(v.X(nx), v.Y(ny), .1 * s, .05 * s, 0, -Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    }
    GALLOWS.blows.forEach((at, i) => { burst(at, 1.35, [BLOOD, PAPER], i < 3 ? 1 : 2.2); blood(ctx, v, x, face, age - at, 1.3); }); blood(ctx, v, x, -face, age - GALLOWS.blows[3], 1.2);
  }
}

// ---- VS screen ------------------------------------------------------------------------------------

function drawVs(ctx: CanvasRenderingContext2D, v: View, f: MatchFrame, list: Kombatant[], top: number, age: number) {
  const { w, h } = v, k = v.reduced ? 1 : ease(age / 380), cy = top + (h - top) * .5;
  ctx.fillStyle = "#110b1dd9"; ctx.fillRect(0, 0, w, h);
  for (const me of list) {
    const left = me.slot === 0, faction = factionOf(me), off = (1 - k) * w * .6 * (left ? -1 : 1);
    ctx.save(); ctx.translate(off, 0);
    ctx.beginPath();
    if (left) { ctx.moveTo(0, top); ctx.lineTo(w / 2 + 30, top); ctx.lineTo(w / 2 - 30, h); ctx.lineTo(0, h); }
    else { ctx.moveTo(w, top); ctx.lineTo(w / 2 + 34, top); ctx.lineTo(w / 2 - 26, h); ctx.lineTo(w, h); }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, top, 0, h);
    const tone = TONES[faction]; grad.addColorStop(0, tone.card[0]); grad.addColorStop(1, tone.card[1]);
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = tone.edge; ctx.lineWidth = 3; ctx.stroke();
    const x = left ? w * .25 : w * .75, ink = tone.ink;
    factionMark(ctx, faction, x, cy - 46, 26, tone.edge);
    ctx.font = `${Math.round(Math.min(34, w * .045))}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = ink;
    ctx.fillText(FACTION_INFO[faction].name, x, cy + 8);
    ctx.font = `600 15px ${UI}`; ctx.fillText((f.names[me.id] ?? "?").slice(0, 18), x, cy + 40);
    ctx.restore();
  }
  callout(ctx, v, "VS", w / 2, cy, Math.min(84, h * .22), age - 250);
}

// ---- ultis ----------------------------------------------------------------------------------------

/** An ulti on screen; it stays until its effects have died down, even when the round ends with it. */
interface UltiNow { run: UltiRun; plan: UltiPlan; t: number }
const ultis = new WeakMap<MatchFrame["local"], UltiRun>();
function ultiNow(f: MatchFrame, g: KombatGame): UltiNow | undefined {
  const live = ultiRun(g); if (live) ultis.set(f.local, live);
  const run = live ?? ultis.get(f.local), t = run ? f.simTime - run.start : 0;
  if (!run || t < 0 || t >= ULTIS[run.act].length || g.phase === "fatality" || g.phase === "vs" || g.phase === "intro") { ultis.delete(f.local); return undefined; }
  return { run, plan: ULTIS[run.act], t };
}
const rise = (t: number, a: number, b: number) => ease((t - a) / (b - a));
/** The hall goes dark, and behind the two stands what the faction swears by: sun, moon or the pit. */
function ultiBack(ctx: CanvasRenderingContext2D, v: View, { run, plan, t }: UltiNow) {
  const { w, h, s } = v, k = rise(t, 60, 420) * (1 - rise(t, plan.last + 420, plan.length - 250)); if (k <= 0) return;
  const cx = v.X(run.base + run.face * GK.ultiGap), floor = v.Y(0), clock = v.reduced ? 0 : t, burst = Math.max(0, 1 - Math.abs(t - plan.last - 60) / 260);
  ctx.save(); ctx.globalAlpha = k;
  if (plan.faction === "garde") {
    const wall = ctx.createLinearGradient(0, 0, 0, h); wall.addColorStop(0, "#1a0a04f2"); wall.addColorStop(.7, "#4a1d06e6"); wall.addColorStop(1, "#1c0b05e6"); ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
    // The sun climbs behind the anvil and grows with every blow.
    const up = rise(t, 420, 1100), r = s * (.75 + .25 * rise(t, 1480, 1560) + .3 * rise(t, 2040, 2120) + .9 * rise(t, 2500, 3200) + 1.2 * burst), cy = floor - s * (.2 + .95 * up);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + clock / 5200, wide = .07 + .03 * (i % 3), far = r * (2.6 + .9 * (i % 2)); const ray = ctx.createRadialGradient(cx, cy, r * .8, cx, cy, far); ray.addColorStop(0, `rgba(255,170,50,${.34 * up})`); ray.addColorStop(1, "rgba(255,140,30,0)"); ctx.fillStyle = ray; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, far, a - wide, a + wide); ctx.closePath(); ctx.fill(); }
    const sun = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.35); sun.addColorStop(0, `rgba(255,214,120,${.85 * up})`); sun.addColorStop(.62, `rgba(255,150,36,${.75 * up})`); sun.addColorStop(.74, `rgba(230,96,14,${.4 * up})`); sun.addColorStop(1, "rgba(200,70,10,0)"); ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2); ctx.fill();
  } else if (plan.faction === "schatten") {
    ctx.fillStyle = "#05030bf5"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { ctx.fillStyle = `rgba(214,190,255,${.25 + .5 * rnd(i, 7)})`; const r = .6 + 1.1 * rnd(i, 3); ctx.fillRect(rnd(i, 1) * w, rnd(i, 2) * floor * .8, r, r); }
    // A sickle moon; the last cut goes through it as well.
    const r = s * (1.12 + .1 * rise(t, 1360, 2060)), my = floor - s * 1.55, mx = cx - run.face * .1 * s, apart = rise(t, plan.last, plan.last + 500) * .34 * s, tilt = -.62 * run.face;
    const halo = ctx.createRadialGradient(mx, my, r * .5, mx, my, r * 2.1); halo.addColorStop(0, `rgba(140,84,255,${.42 + .3 * burst})`); halo.addColorStop(1, "rgba(90,40,190,0)"); ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
    for (const half of apart > 0 ? [-1, 1] : [0]) {
      ctx.save(); ctx.translate(mx, my); ctx.rotate(tilt);
      if (half) { ctx.beginPath(); ctx.rect(-r * 2, half < 0 ? -r * 2 : 0, r * 4, r * 2); ctx.clip(); ctx.translate(half * apart * .8, half * apart * .35); }
      ctx.rotate(-tilt); const face = ctx.createLinearGradient(-r, -r, r, r); face.addColorStop(0, "#fbf4ff"); face.addColorStop(1, "#b79af0"); ctx.fillStyle = face;
      ctx.beginPath(); ctx.arc(0, 0, r, .62, Math.PI * 2 - .62); ctx.arc(r * .46, 0, r * .68, Math.PI * 2 - 1.02, 1.02, true); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    const mist = ctx.createLinearGradient(0, floor - .5 * s, 0, h); mist.addColorStop(0, "rgba(84,48,138,0)"); mist.addColorStop(.6, "rgba(84,48,138,.42)"); mist.addColorStop(1, "rgba(20,10,40,.6)"); ctx.fillStyle = mist; ctx.fillRect(0, floor - .5 * s, w, h);
  } else {
    const pit = ctx.createLinearGradient(0, 0, 0, h); pit.addColorStop(0, "#0d0303f5"); pit.addColorStop(.5, "#2a0704f2"); pit.addColorStop(.80, "#6b1a06ec"); pit.addColorStop(.88, "#3a0d05f0"); pit.addColorStop(1, "#160403f5"); ctx.fillStyle = pit; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    // Tongues of the pit along the horizon, sparks that rise from it.
    const horizon = floor - .28 * s, tall = .55 + .45 * rise(t, 400, 1000) + .8 * burst;
    for (const [deep, count, high] of [[0, 15, 1.9], [1, 21, 1.2]] as const) for (let i = 0; i < count; i++) {
      const wob = Math.sin(clock / (190 + 60 * rnd(i, deep)) + i * 2.4), x = (i + .5 + .5 * (rnd(i, 11 + deep) - .5)) / count * w, up = s * high * tall * (.45 + .55 * rnd(i, 13 + deep) + .16 * wob), wide = w / count * (.75 + .35 * rnd(i, 15)), lean = wob * wide * .35;
      const heat = ctx.createLinearGradient(0, horizon, 0, horizon - up); heat.addColorStop(0, deep ? "rgba(255,120,24,.46)" : "rgba(190,44,8,.42)"); heat.addColorStop(1, "rgba(150,24,4,0)"); ctx.fillStyle = heat;
      ctx.beginPath(); ctx.moveTo(x - wide, horizon); ctx.bezierCurveTo(x - wide * .75, horizon - up * .45, x + lean - wide * .1, horizon - up * .55, x + lean, horizon - up); ctx.bezierCurveTo(x + lean + wide * .15, horizon - up * .5, x + wide * .8, horizon - up * .4, x + wide, horizon); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < (v.reduced ? 12 : 44); i++) { const u = (rnd(i, 4) + clock / (1500 + 1400 * rnd(i, 5))) % 1, x = rnd(i, 6) * w + Math.sin(u * 9 + i) * 8; ctx.fillStyle = `rgba(255,${120 + Math.round(90 * rnd(i, 8))},40,${.8 * (1 - u)})`; const r = 1 + 1.8 * rnd(i, 9); ctx.fillRect(x, floor - u * floor, r, r); }
  }
  ctx.restore();
}
/** Light over everything at the great blows, and the call with the name. */
function ultiFront(ctx: CanvasRenderingContext2D, v: View, { plan, t }: UltiNow, y: number, size: number) {
  const age = t - plan.last, tone = plan.faction === "garde" ? "255,236,176" : plan.faction === "schatten" ? "226,208,255" : "255,196,120";
  if (!v.reduced && age >= 0 && age < 170) { ctx.fillStyle = `rgba(${tone},${.42 * (1 - age / 170) ** 1.4})`; ctx.fillRect(0, 0, v.w, v.h); }
  if (t > 160 && t < 1500) { ctx.save(); ctx.globalAlpha = 1 - rise(t, 1280, 1500); callout(ctx, v, plan.name, v.w / 2, y, size, t - 160, plan.faction === "garde" ? [PAPER, GOLD_HI] : plan.faction === "schatten" ? [PAPER, AME_LO] : [PAPER, EMBER]); ctx.restore(); }
}

/** The faction's shield without 3D: in front of the forearms, turned a little towards us. */
function drawShield(ctx: CanvasRenderingContext2D, v: View, me: Kombatant, x: number, y: number, hit: number) {
  const { s } = v, faction = factionOf(me), tone = TONES[faction], jolt = hit < 220 ? 1 - hit / 220 : 0; ctx.save(); ctx.translate(v.X(x + me.face * (.5 - .1 * jolt)), v.Y(y + (me.crouch ? .56 : 1.1))); ctx.scale(me.face * s * .3, -s * .46); ctx.beginPath();
  if (faction === "garde") { ctx.moveTo(-.9, .85); ctx.lineTo(0, 1); ctx.lineTo(.9, .85); ctx.lineTo(.95, 0); ctx.quadraticCurveTo(.7, -.7, 0, -1); ctx.quadraticCurveTo(-.7, -.7, -.95, 0); }
  else if (faction === "schatten") { ctx.moveTo(.1, 1.1); ctx.quadraticCurveTo(1.7, 0, .1, -1.1); ctx.quadraticCurveTo(.75, 0, .1, 1.1); ctx.moveTo(-.1, 1.1); ctx.quadraticCurveTo(-1.7, 0, -.1, -1.1); ctx.quadraticCurveTo(-.75, 0, -.1, 1.1); ctx.moveTo(0, .75); ctx.lineTo(.5, 0); ctx.lineTo(0, -.75); ctx.lineTo(-.5, 0); }
  else { ctx.moveTo(-1, 1.25); ctx.lineTo(-.55, .75); ctx.lineTo(0, .6); ctx.lineTo(.55, .75); ctx.lineTo(1, 1.25); ctx.lineTo(.95, 0); ctx.lineTo(.5, -.75); ctx.lineTo(0, -1); ctx.lineTo(-.6, -.7); ctx.lineTo(-.95, 0); }
  ctx.closePath(); ctx.restore(); const [hi, lo] = tone.card; ctx.fillStyle = jolt > .5 ? PAPER : faction === "garde" ? lo : faction === "flammen" ? hi : "#4a3b66"; ctx.fill(); ctx.strokeStyle = tone.hi; ctx.lineWidth = Math.max(2, .05 * s); ctx.lineJoin = "round"; ctx.stroke();
}

// ---- frame ---------------------------------------------------------------------------------------

interface HeldPose { seq: number; x: number; y: number; pose: Pose; overShoulder: boolean }
/** The meteors strike the ground this many ms after their start. */
const SLAMS = MOVES.gMeteor.slam[1];
/** See-through while nothing can hit it; gone between leaving and arriving. */
function alphaOf({ act, fired }: Kombatant, t: number) {
  // Gone until the snapshot knows the new place; the old one would flash up again otherwise.
  if (act === "sSchritt") return t < 260 ? 1 - clamp01(t / 220) : fired ? clamp01((t - 260) / 120) : 0;
  if (act === "fSprung") return t < GK.warpAt ? 1 - clamp01((t - 130) / 120) : fired ? clamp01((t - GK.warpAt) / 70) : 0;
  if (act === "sPort") return t < 150 ? 1 - clamp01(t / 130) : fired ? clamp01((t - 150) / 100) : 0;
  if ((act === "gEvade" || act === "sEvade" || act === "fEvade") && t < MOVES[act].inv[1]) return .55;
  return 1;
}
// One cache per mounted stage. Never write presentation state into a match snapshot.
const holds = new WeakMap<MatchFrame["local"], Map<string, HeldPose>>();

let fontsAsked = false;

/** The computed picture of one moment, for the 3D pass: where everyone is drawn, the mapping and the running fatality. */
export interface KombatPicture {
  frame: MatchFrame; game: KombatGame; prev: KombatGame;
  /** Pixels per metre; the camera centre stands at screen x `ax`, the floor (y 0) at `floor`. */
  s: number; ax: number; camX: number; floor: number;
  fighters: { me: Kombatant; x: number; y: number; /** Contact event whose pose is held. */ stop?: number; alpha: number }[];
  scene?: { id: FatalityId; age: number; winner: string; loser: string; x: number; face: 1 | -1 };
  ulti?: UltiNow;
  /** Filled by the world: the special attacks it shows itself, `${fighter}:${effect}` (kombatSpecials.ts). */
  shown: Set<string>;
}

export function render(ctx: CanvasRenderingContext2D, f: MatchFrame, world?: (picture: KombatPicture) => Map<string, V> | void) {
  if (!fontsAsked && typeof document !== "undefined" && document.fonts) { fontsAsked = true; void document.fonts.load(`20px "Lilita One"`); void document.fonts.load(`600 12px "Lexend"`); }
  const s0 = f.cur, g = s0.game as KombatGame, prev = f.prev.game as KombatGame, { w, h } = f, now = f.simTime, top = f.top;
  const list = s0.players.filter(p => g.players[p.id]).map(p => g.players[p.id]).sort((a, b) => a.slot - b.slot);
  if (list.length === 0) return;
  // Camera: both fighters in view, rising with high jumps; the HUD plates stay clear.
  const pos = (me: Kombatant) => {
    const b = prev.players?.[me.id], jump = !b || Math.abs(b.x - me.x) > 1.5 || s0.events.some(e => e.kind === "teleport" && e.ids[0] === me.id && s0.time - e.at < 50);
    return { x: jump ? me.x : lerp(b.x, me.x, f.alpha), y: jump ? me.y : lerp(b.y, me.y, f.alpha) };
  };
  const ulti = ultiNow(f, g);
  /** Whoever the ulti moves right now; afterwards the rules take over again. */
  const staged = (me: Kombatant) => ulti && (me.id === ulti.run.by ? me.act === ulti.run.act : me.stun === "ulti") ? me.id === ulti.run.by ? "by" as const : "on" as const : undefined;
  let held = holds.get(f.local);
  if (!held) { held = new Map(); holds.set(f.local, held); }
  const at = list.map(me => {
    const role = staged(me);
    if (role) { held.delete(me.id); const [z, y] = ultiPlace(ulti!.run.act, role, ulti!.t); return { x: ulti!.run.base + ulti!.run.face * z, y, pose: undefined, stop: undefined }; }
    const current = pos(me);
    const stop = g.phase === "fight" || g.phase === "ko" || g.phase === "finish" ? poseStop(s0.events, me.id, now, true) : undefined;
    if (!stop) { held.delete(me.id); return { ...current, pose: undefined, stop: undefined }; }
    let hold = held.get(me.id);
    if (now < stop.until && hold?.seq !== stop.seq) {
      const event = s0.events.find(e => e.seq === stop.seq)!;
      const base = basePose(me, event.at, g.phaseAt);
      const old = prev.players[me.id];
      const overShoulder = !world && event.hit?.move === "gThrow" && event.ids[0] === me.id && !!old;
      const pose = me.stun ? base : actPose(me, Math.max(0, event.at - me.actAt), base);
      hold = { seq: stop.seq, x: overShoulder ? old.x : current.x, y: overShoulder ? old.y : current.y, pose, overShoulder };
      held.set(me.id, hold);
    }
    const blend = clamp01((now - stop.until) / (hold?.overShoulder ? 140 : CATCH_UP_MS));
    if (!hold || hold.seq !== stop.seq || blend >= 1) return { ...current, pose: undefined, stop: undefined };
    const arc = hold.overShoulder && !f.reduced ? 1.3 * 4 * blend * (1 - blend) : 0;
    return { x: lerp(hold.x, current.x, blend), y: lerp(hold.y, current.y, blend) + arc, pose: hold.pose, blend, stop: now < stop.until ? stop.seq : undefined };
  });
  // Schattenkette: the rules put the hooked fighter in front of the thrower at once, the chain hauls them there.
  if (world) list.forEach((me, i) => { at[i].x = hauled(me, list.find(o => o !== me), s0.events, now, at[i].x); });
  // Fatality scene timing; reduced motion shows the end state at once. After its time the scene plays out.
  const winner = g.winner ? g.players[g.winner] : undefined, loser = g.loser ? g.players[g.loser] : undefined, def = g.finisher === "fatality" && winner && loser && (g.phase === "fatality" || g.phase === "end") ? fatalityOf(g) : undefined;
  const scene = def && winner && loser ? { def, age: f.reduced ? 99999 : now - g.phaseAt + (g.phase === "end" ? def.ms ?? GK.fatalityMs : 0), at: pos(loser), face: loser.x >= winner.x ? 1 as const : -1 as const } : undefined;
  // Camera: zooms out as the fighters part (like the genre), centred left of the middle so both stand
  // between the stick and the attack buttons; rises with high jumps; the HUD plates stay clear.
  const hudBottom = top + 60, floorY = h - Math.max(22, Math.round(h * .07));
  const sMax = Math.max(26, Math.min(w / 9.6, (floorY - hudBottom - 8) / 2.5)), sMin = Math.min(sMax, Math.max(24, w / 16));
  const gap = at.length === 2 ? Math.abs(at[0].x - at[1].x) : 0;
  const zoom = ulti && !f.reduced ? valueAt(ulti.plan.zoom, ulti.t) : 1;
  // The big fatalities: first both fighters, then close to what happens around the loser, as high as the scene needs.
  const shot = scene && (def?.id === "statue" ? { from: 0, to: 600, near: .30, high: 2.75, wide: 5.6 } : def?.id === "galgen" ? { from: GALLOWS.sink, to: GALLOWS.emerge + 500, near: .10, high: 3, wide: 5.8 } : undefined), close = shot ? ease((scene.age - shot.from) / (shot.to - shot.from)) : 0;
  const apart = Math.max(sMin, Math.min(sMax, w * .6 / (gap + 2.2))), s = (shot ? lerp(Math.min(apart, (floorY - hudBottom - 8) / shot.high), Math.min(w / shot.wide, (floorY - hudBottom - 8) / shot.high), close) : apart) * zoom, ax = w * .46;
  const x0 = GK.arena.x0 - 1.1, x1 = GK.arena.x1 + 1.1, left = ax / s, right = (w - ax) / s;
  const between = at.reduce((sum, p) => sum + p.x, 0) / at.length;
  // An ulti keeps the camera where it began until the opponent flies.
  const mid = ulti ? lerp(between, ulti.run.base + ulti.run.face * GK.ultiGap * .62, valueAt([[0, 0], [260, 1], [ulti.plan.last + 60, 1], [ulti.plan.last + 520, 0]], ulti.t)) : shot ? lerp(between, scene.at.x - scene.face * shot.near, close) : between;
  const camX = left + right >= x1 - x0 ? (left - right) / 2 : Math.max(x0 + left, Math.min(x1 - right, mid));
  const room = (floorY - hudBottom - 8) / s, camY = Math.max(0, Math.max(...at.map((p, i) => staged(list[i]) ? 0 : p.y)) + 2.05 - room);
  // Screen shake for heavy hits (not with reduced motion).
  let shake = 0;
  if (!f.reduced) for (const e of s0.events) {
    const cls = hitClassOf(e);
    const last = e.kind === "bighit", ours = isUlti(e.hit?.move as Act);
    const age = (now - e.at) * (ours && last ? .55 : 1), amp = ours ? last ? 13 : 7 : cls ? (cls === "heavy" ? 5 : 0) : e.kind === "bighit" ? 5 : e.kind === "throw" || e.kind === "ko" ? 7 : e.kind === "finished" ? 8 : 0;
    if (amp && age >= 0 && age < 220) shake = Math.max(shake, amp * (1 - age / 220));
  }
  if (shot && !f.reduced) (def!.id === "statue" ? POUR : GALLOWS).blows.forEach((at, i, all) => { const age = scene.age - at, amp = at === (def!.id === "statue" ? POUR.blows[1] : all[3]) ? 13 : 6; if (age >= 0 && age < 260) shake = Math.max(shake, amp * (1 - age / 260)); });
  const shakeX = shake ? Math.sin(f.t / 18) * shake : 0, shakeY = shake ? Math.cos(f.t / 23) * shake * .6 : 0;
  const v: View = { X: x => ax + (x - camX) * s + shakeX, Y: y => floorY - (y - camY) * s + shakeY, s, ax, w, h, reduced: f.reduced };
  // The banners of the fighting factions hang over their side; until the pick those of the two open ones.
  const flags = list.map(me => me.faction);
  drawArena(ctx, v, camX, f.t, [flags[0] || "garde", flags[1] || "schatten"]);
  if (ulti) ultiBack(ctx, v, ulti);

  const nailing = scene?.def.id === "nagel" && scene, pouring = scene?.def.id === "statue" && scene, hanging = scene?.def.id === "galgen" && scene;
  // The winner comes close enough for the hammer blows.
  // For the burning kiss she stands two metres away; from further off she comes through the fire.
  if (scene?.def.id === "luftkuss") for (const [i, me] of list.entries()) if (me === winner) {
    const goal = scene.at.x - scene.face * KISS.gap, far = Math.abs(at[i].x - goal) > 1;
    at[i] = { ...at[i], x: far ? scene.age < KISS.step ? at[i].x : goal : lerp(at[i].x, goal, ease(scene.age / 420)) };
  }
  if (nailing) for (const [i, me] of list.entries()) if (me === winner) at[i] = { ...at[i], x: lerp(at[i].x, nailing.at.x - nailing.face * NAIL.gap, ease(nailing.age / 360)) };
  if (pouring) for (const [i, me] of list.entries()) if (me === winner) at[i] = { ...at[i], x: lerp(at[i].x, pouring.at.x - pouring.face * POUR.gap, ease(pouring.age / 360)) };
  // Down into its own shadow and up again beside the gallows.
  if (hanging) for (const [i, me] of list.entries()) if (me === winner && hanging.age >= GALLOWS.emerge) at[i] = { ...at[i], x: hanging.at.x - hanging.face * GALLOWS.gap };
  if (scene && !world) fatalityBack(ctx, v, scene.def.id, scene.at.x, scene.age, scene.face);

  // Shadows and player rings.
  list.forEach((me, i) => {
    const { x, y } = at[i], k = Math.max(.4, 1 - y / 4);
    if (scene && me === loser && scene.age > LOSER_GONE[scene.def.id]) return;
    // The big scenes move both off their marks and show everything on the ground themselves.
    if (pouring ? pouring.age > 200 : hanging && hanging.age > (me === winner ? GALLOWS.sink - 100 : GALLOWS.hoist)) return;
    const role = staged(me), gone = role && ulti!.plan[role].gone; if (gone && ulti!.t >= gone[0] && ulti!.t < gone[1]) return;
    ctx.fillStyle = "#0b061466"; ctx.beginPath(); ctx.ellipse(v.X(x), v.Y(0) + 2, .5 * s * k, .1 * s * k, 0, 0, Math.PI * 2); ctx.fill();
    const player = s0.players.find(p => p.id === me.id);
    if (player && !role) { ctx.strokeStyle = playerColor(player.style); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(v.X(x), v.Y(0) + 2, .52 * s, .13 * s, 0, 0, Math.PI * 2); ctx.stroke(); }
  });

  const shown = new Set<string>(), shows = (id: string, effect: LiveId | undefined) => shown.has(`${id}:${effect}`);
  /** Things that belong to a fighter and lie over it; `sk` where its head, hands and shoulders are. */
  const attachments = (me: Kombatant, x: number, y: number, sk: Pick<Sk, "head" | "fh">, t: number) => {
    if ((me.act === "gMeteor" && !shows(me.id, "goldHammer") || (me.act === "fMeteor" && !world)) && t >= SLAMS) crater(ctx, v, x + me.face * .6, .5, t - SLAMS, true, 1 - ease((t - SLAMS - 430) / 240));
    if (me.act === "sMond" && !shows(me.id, "shadowMoon")) moonBlades(ctx, v, me, x, y, t);
    // Goldschild: a disc of light in the parry window.
    const parry = me.boost ? GK.boostParry : GK.parry;
    if (!world && me.act === "gSchild" && t >= parry[0] && t < parry[1]) {
      ctx.strokeStyle = GOLD_HI; ctx.lineWidth = 4; ctx.fillStyle = "#ffd77744";
      ctx.beginPath(); ctx.ellipse(v.X(x + me.face * (sk.fh[0] + .08)), v.Y(y + sk.fh[1]), .16 * s, .42 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (me.act === "breaker" && !f.reduced && t < 360) {
      ctx.strokeStyle = `rgba(255,248,234,${1 - t / 360})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(v.X(x), v.Y(y + 1), (.4 + t / 360 * 1.6) * s, 0, Math.PI * 2); ctx.stroke();
    }
    // Dizzy, or still dazed by the poison cloud: stars around the head.
    const dazed = (me.dazedUntil ?? 0) > now && me.stun === "hit";
    if (me.stun === "dizzy" || dazed) for (let k = 0; k < 3; k++) {
      const a = (f.reduced ? 0 : now / 300) + k * Math.PI * 2 / 3, hx = v.X(x + me.face * sk.head[0] + Math.cos(a) * .25), hy = v.Y(y + sk.head[1] + .3) + Math.sin(a) * .06 * s;
      factionMark(ctx, "garde", hx, hy, .07 * s, dazed ? GAS_HI : GOLD_HI);
    }
    // Own fighter: a gold marker above the head.
    if (me.id === f.viewer && me.stun !== "ko" && me.stun !== "down" && alphaOf(me, t) > .15) {
      const mx = v.X(x + me.face * sk.head[0]), my = v.Y(y + sk.head[1] + .36);
      ctx.fillStyle = GOLD_HI; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mx - 7, my - 8); ctx.lineTo(mx + 7, my - 8); ctx.lineTo(mx, my); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (!me.faction && g.phase === "select") { ctx.font = `${Math.round(.5 * s)}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.fillStyle = "#7c7092"; ctx.fillText("?", v.X(x), v.Y(y + 2.3)); }
  };
  /** Special glow behind the body while a special move or the super runs. */
  const aura = (me: Kombatant, x: number, y: number, shoulder: V) => {
    const def = me.act ? MOVES[me.act] as Move : undefined;
    if (staged(me) || !def?.special && me.act !== "breaker" && me.act !== "fatality") return;
    const cx = v.X(x + me.face * shoulder[0]), cy = v.Y(y + shoulder[1] - .2), r = (isUlti(me.act) || me.act.endsWith("Super") || me.boost ? 1.3 : .9) * s;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r), { lo } = toneOf(me);
    glow.addColorStop(0, lo + (me.boost ? "cc" : "66")); glow.addColorStop(1, `${lo}00`);
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  };

  if (world) {
    // The figures in one 3D pass between the arena and the effects.
    list.forEach((me, i) => { if (!scene) aura(me, at[i].x, at[i].y, [0, 1.35]); });
    const heads = world({ frame: f, game: g, prev, shown, s, ax: ax + shakeX, camX, floor: v.Y(0),
      fighters: list.map((me, i) => ({ me, x: at[i].x, y: at[i].y, stop: at[i].stop, alpha: scene ? 1 : alphaOf(me, now - me.actAt) })),
      ...(scene && winner && loser && { scene: { id: scene.def.id, age: scene.age, winner: winner.id, loser: loser.id, x: scene.at.x, face: scene.face } }), ...(ulti && !scene && { ulti }) });
    if (!scene) list.forEach((me, i) => { if (staged(me)) return; const low = me.crouch || me.stun === "down" || me.stun === "ko"; const head = heads?.get(me.id); attachments(me, at[i].x, at[i].y, { head: head ? [(head[0] - at[i].x) * me.face, head[1] - at[i].y] : [.08, low ? 1.15 : 1.62], fh: [.5, 1.3] }, now - me.actAt); });
  }

  // Fighters without 3D: the attacker is drawn on top.
  const order = world ? [] : list.map((me, i) => ({ me, i })).sort((a, b) => (a.me.act ? 1 : 0) - (b.me.act ? 1 : 0));
  for (const { me, i } of order) {
    const { x, y } = at[i], faction = me.faction, look = lookOf(g, me), t = now - me.actAt;
    const base = basePose(me, now, g.phaseAt), still = nailing ? me === winner ? posesAt(NAIL_POSES, nailing.age) : nailedPose(nailing.age, base) : pouring ? me === winner ? posesAt(POUR_POSES, pouring.age) : mix(base, P.crouchHit, ease((pouring.age - 647) / 300)) : hanging ? me === winner ? posesAt(GALLOWS_POSES, hanging.age) : base : me.stun === "" || me.act === "getup" ? actPose(me, t, base) : base;
    // The slams turn over once on the way down.
    const lands = me.act ? (MOVES[me.act] as Move).slam?.[1] : undefined, p = lands && !f.reduced && t < lands * .8 ? { ...still, spin: -360 * ease(t / (lands * .8)) } : still;
    const drawn = at[i];
    const sk = skeleton(drawn.pose ? mix(drawn.pose, p, drawn.blend) : p);
    aura(me, x, y, sk.sh);
    const role = staged(me), gone = role && ulti!.plan[role].gone, alpha = gone && ulti!.t >= gone[0] && ulti!.t < gone[1] ? 0 : alphaOf(me, t);
    if (scene && me === loser) {
      if (nailing) {
        const { age, face } = nailing, off = age >= NAIL.off, deep = nailDepth(age);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, v.Y(0)); ctx.clip(); drawFighter(ctx, v, x, y - deep, me.face, sk, look, faction, now, off ? "body" : "all"); ctx.restore();
        blood(ctx, v, x, face, age - NAIL.off);
        if (!off) continue;
        // The head flies in an arc from the neck into the winner's hand.
        const hand = skeleton(S.raise).fh, u = clamp01((age - NAIL.off) / (NAIL.caught - NAIL.off)), turn = -Math.PI * 2 * (1 - ease(u));
        const from: V = [x, .78], to: V = [x - face * (NAIL.gap - hand[0]), hand[1] + .15];
        drawFighter(ctx, v, lerp(from[0], to[0], u), lerp(from[1], to[1], u) + 1.5 * u * (1 - u), me.face, { ...sk, head: [0, 0], hd: [Math.sin(turn), Math.cos(turn)] }, look, faction, now, "head");
        continue;
      }
      if (scene.def.id === "luftkuss") {
        // Burnt down to the bones, which stand for a moment and fall.
        const bare = scene.age >= KISS.bones - 500, heap = scene.age >= KISS.collapse;
        drawFighter(ctx, v, x, y, me.face, heap ? skeleton(mix(P.dizzy, P.lying, ease((scene.age - KISS.collapse) / 420))) : sk, bare ? BONES : scene.age >= KISS.ignite ? { ...look, cloth: "#2a1a14", cloth2: "#1c120e", metal: "#4a2a1c", metal2: "#33201a" } : look, bare ? "" : faction, now);
        continue;
      }
      if (hanging) {
        // At the rope; in the end only the head is left in the noose.
        const { age, face } = hanging, dead = age >= GALLOWS.blows[3], off = face * swung(age), up = GALLOWS.lift * ease((age - GALLOWS.hoist) / 160);
        if (dead) drawFighter(ctx, v, x, 1.4 + GALLOWS.lift, me.face, { ...sk, head: [0, 0], hd: [0, 1] }, look, faction, now, "head"); else drawFighter(ctx, v, x + off, y + up, me.face, sk, look, faction, now);
        continue;
      }
      if (scene.age >= POUR.blows[1]) continue;
      drawFighter(ctx, v, x, y, me.face, sk, look, faction, now);
      const k = ease((scene.age - POUR.pour - 100) / 1100);
      if (k > 0) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, v.Y(y + 1.7 * (1 - k))); ctx.clip(); drawFighter(ctx, v, x, y, me.face, sk, STATUE, faction, now); ctx.restore(); }
      continue;
    }
    ctx.globalAlpha = hanging && me === winner && hanging.age >= GALLOWS.sink && hanging.age < GALLOWS.emerge + 233 ? 0 : alpha;
    drawFighter(ctx, v, x, y, me.face, sk, look, faction, now);
    if (now - me.hurtAt >= 0 && now - me.hurtAt < 110) { ctx.globalAlpha = .45 * alpha; drawFighter(ctx, v, x, y, me.face, sk, FLASH, faction, now); }
    ctx.globalAlpha = 1;
    if (me.ground && !me.act && (me.guard || me.stun === "block")) drawShield(ctx, v, me, x, y, now - Math.max(-1e6, ...s0.events.filter(e => e.ids[0] === me.id && hitClassOf(e) === "block").map(e => e.at)));
    if (!role) attachments(me, x, y, sk, t);
  }

  // Projectiles.
  for (const shot of g.shots) {
    if (world && LIVE_SHOTS.includes(shot.kind) || shows(shot.owner, shotSpecial(shot.kind))) continue;
    const b = prev.shots?.find(o => o.id === shot.id), x = b ? lerp(b.x, shot.x, f.alpha) : shot.x;
    const owner = g.players[shot.owner], from = owner ? lerp(prev.players[owner.id]?.x ?? owner.x, owner.x, f.alpha) + owner.face * .5 : x;
    drawShot(ctx, v, shot.kind, !!shot.boost, x, shot.y, Math.sign(shot.vx) || owner?.face || 1, f.reduced ? 0 : now, now - shot.born, from);
  }
  // What the world shows itself bursts there; a caught blow keeps its spark, and so does everything with reduced motion.
  const bursts = (e: MatchEvent) => { const move = e.hit?.move as Act, cls = hitClassOf(e); return isUlti(move) || !f.reduced && (cls === "parry" ? shows(e.ids[0], "goldShield") : cls !== "block" && cls !== "break") && (cls === "parry" || shows(e.hit?.by ?? "", specialOf(move) ?? shotSpecial(e.hit?.move as ShotKind))); };
  drawHitSparks(ctx, world ? s0.events.filter(e => !bursts(e)) : s0.events, now, v.X, v.Y, s, f.reduced, false);
  // Clashes and saved contacts from before the optional hit metadata.
  for (const e of s0.events) {
    if (hitClassOf(e)) continue;
    const age = now - e.at;
    if (age < 0 || age > 240) continue;
    const o = g.players[e.ids[0]];
    if ((e.kind === "hit" || e.kind === "bighit" || e.kind === "block") && o) {
      const big = e.kind === "bighit", sx = v.X(o.x + o.face * .28), sy = v.Y(o.y + (o.crouch ? .8 : 1.25));
      if (e.kind === "block") sparkAt(ctx, sx, sy, age, .55 * s, [AME_HI, PAPER], 6);
      else sparkAt(ctx, sx, sy, age, (big ? 1 : .7) * s, big ? [GOLD_HI, EMBER] : [PAPER, GOLD_HI], big ? 10 : 8);
    } else if (e.kind === "parry" && o) sparkAt(ctx, v.X(o.x + o.face * .5), v.Y(o.y + 1.4), age, .9 * s, [GOLD_HI, PAPER], 12);
    else if (e.kind === "clash" && list.length === 2) sparkAt(ctx, v.X((list[0].x + list[1].x) / 2), v.Y(1.3), age, .8 * s, [AME_HI, GOLD_HI], 10);
    else if (e.kind === "boost" && o && !f.reduced) {
      // The paid third of the meter bursts out of the body.
      ctx.strokeStyle = toneOf(o).hi; ctx.globalAlpha = 1 - age / 240; ctx.lineWidth = 5 * (1 - age / 240) + 1;
      ctx.beginPath(); ctx.arc(v.X(o.x), v.Y(o.y + 1), (.3 + age / 240 * 1.1) * s, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    else if (e.kind === "teleport" && o && !(world && o.faction === "flammen") && !(shows(o.id, "shadowStep") && shows(o.id, "portKick"))) {
      ctx.fillStyle = o.faction === "flammen" ? `rgba(255,122,60,${.7 * (1 - age / 240)})` : `rgba(58,42,92,${.7 * (1 - age / 240)})`;
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(v.X(o.x + (k - 2) * .2), v.Y(o.y + .4 + (k % 2) * .5), (.25 + age / 600) * s, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  if (scene && !world) fatalityFront(ctx, v, scene.def.id, scene.at.x, scene.age, winner ? pos(winner).x + winner.face * .4 : 0, scene.face);

  if (f.debug) {
    drawCombatDebug(ctx, kombatDebug(s0 as KombatState, f.viewer), v, { x: 8, y: hudBottom + 4, names: f.names,
      dir: trainingDirName(s0, f.viewer) });
  }
  // HUD and announcer (no shake).
  drawHud(ctx, f, g, list, top);
  const big = Math.min(32, h * .08), cy = hudBottom + big * .56 + 4, age = now - g.phaseAt;
  // The head held up stands where the call usually goes, so does the one at the rope: it moves over the crater beside it, or over the winner.
  const aside = nailing ? nailing.at.x + nailing.face * .75 : scene?.def.id === "galgen" ? scene.at.x - scene.face * 2.1 : undefined;
  const cx = aside === undefined ? w / 2 : Math.max(w * .24, Math.min(w * .76, v.X(aside)));
  const name = (id?: string) => id ? (id === f.viewer ? "Du" : (f.names[id] ?? "?").slice(0, 14)) : "";
  if (ulti && !scene) ultiFront(ctx, v, ulti, cy, big * .9);
  switch (g.phase) {
    case "select": ctx.fillStyle = "#110b1d99"; ctx.fillRect(0, 0, w, h); break;
    case "vs": drawVs(ctx, v, f, list, top, age); break;
    case "intro": {
      const last = list.every(me => me.rounds === GK.wins - 1);
      if (age < GK.fightCall) callout(ctx, v, last ? "Letzte Runde" : `Runde ${g.round}`, w / 2, cy, big * .8, age);
      else if (age >= GK.introMs - 400) callout(ctx, v, "Los!", w / 2, cy, big, age - (GK.introMs - 400), [PAPER, GOLD_HI]);
      break;
    }
    case "fight": {
      const said = [...s0.events].reverse().find(e => (e.kind === "comeback" || e.kind === "ultistop") && now - e.at < 1100);
      if (said && ulti) pill(ctx, `${said.text}!`, w / 2, cy + big, 14);
      else if (said) callout(ctx, v, `${said.text}!`, w / 2, cy, big * .8, now - said.at, [PAPER, said.kind === "comeback" ? EMBER : GOLD_HI]);
      break;
    }
    case "ko": {
      if (age < 700) callout(ctx, v, g.roundEnd === "time" ? "Zeit!" : "K.O.", w / 2, cy, big, age, [PAPER, EMBER]);
      else pill(ctx, g.roundWinner ? `${name(g.roundWinner)} ${g.roundWinner === f.viewer ? "gewinnst" : "gewinnt"} die Runde${g.flawless ? " · makellos" : ""}` : "Unentschieden", w / 2, cy + big, 14);
      break;
    }
    case "finish":
      if (g.phaseAt < 0) callout(ctx, v, g.roundEnd === "time" ? "Zeit!" : "K.O.", w / 2, cy, big, now - (s0.events.find(e => e.kind === "ko" || e.kind === "time")?.at ?? now), [PAPER, EMBER]);
      else if (age < 800 && g.winner !== f.viewer) callout(ctx, v, "FINISH IT!", w / 2, cy, big * .9, age, [PAPER, EMBER]);
      break;
    case "fatality": {
      const show = scene ? CALL_AT[scene.def.id] : 0;
      if (scene && (scene.age >= show || f.reduced)) {
        callout(ctx, v, "FATALITY", cx, cy, big, scene.age - show, [GOLD_HI, EMBER]);
        pill(ctx, scene.def.name, cx, cy + big, 14);
      }
      break;
    }
    case "end": {
      if (g.finisher === "fatality") callout(ctx, v, "FATALITY", cx, cy, big, 999, [GOLD_HI, EMBER]);
      else if (g.winner) callout(ctx, v, g.finisher === "hit" ? "Erledigt!" : "Sieg", w / 2, cy, big * .8, age);
      pill(ctx, g.winner ? `${name(g.winner)} ${g.winner === f.viewer ? "gewinnst" : "gewinnt"} den Kampf` : "Unentschieden", cx, cy + big, 14);
      break;
    }
  }
}

// ---- touch controls ------------------------------------------------------------------------------

const icon = (d: string, filled = false) => filled
  ? <path d={d} fill="currentColor" />
  : <path d={d} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />;
const ICON = {
  jump: icon("M12 17V4M5 11l7-7 7 7M5 20h14"),
  fist: icon("M6.5 11V8.4a1.7 1.7 0 0 1 3.4 0V11M9.9 10.2V7.3a1.7 1.7 0 0 1 3.4 0v2.9M13.3 10.2V8a1.7 1.7 0 0 1 3.4 0v4.6a6.4 6.4 0 0 1-6.4 6.4h-.6A4.7 4.7 0 0 1 5 14.3v-1.4a1.9 1.9 0 0 1 1.9-1.9h3.4"),
  kick: icon("M9 3v8.5l-3.6 5.2A1.6 1.6 0 0 0 6.7 19H18a1.8 1.8 0 0 0 1.8-1.8v-.4a2.8 2.8 0 0 0-2.2-2.7L13.5 13V3"),
  shield: icon("M12 3l7 2.8v5.6c0 4.3-3 7.6-7 9.6-4-2-7-5.3-7-9.6V5.8z", true),
  spark: icon("M12 2.5l2.3 6.2 6.2 2.3-6.2 2.3L12 19.5l-2.3-6.2L3.5 11l6.2-2.3z", true),
  flame: icon("M12 2.8c1 3.6 5.2 5.6 5.2 10.3a5.2 5.2 0 0 1-10.4 0c0-2.5 1.3-3.9 2.5-5.2.3 1.7 1 2.7 2.2 3.2C11 8.7 11.3 5.6 12 2.8z", true),
  grab: icon("M5 19v-7a7 7 0 0 1 14 0v1.5M15.5 10.5 19 14l3.5-3.5")
};

type Tone = "gold" | "amethyst" | "stone" | "glass";
function PadButton({ label, glyph, tone, slot, disabled, charge, ready, onDown, onUp }: { label: string; glyph: ReactNode; tone: Tone; slot: string; disabled?: boolean; charge?: number; ready?: boolean; onDown: () => void; onUp?: () => void }) {
  return <button type="button" className={`gk-btn gk-btn--${tone} fight-slot--${slot}${ready ? " is-ready" : ""}`} aria-label={label} disabled={disabled}
    style={charge === undefined ? undefined : { ["--charge" as string]: `${Math.round(clamp01(charge) * 360)}deg` }}
    onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); onDown(); }}
    onPointerUp={() => onUp?.()} onPointerCancel={() => onUp?.()} onLostPointerCapture={() => onUp?.()}
    onClick={event => { if (event.detail === 0) { onDown(); onUp?.(); } }}
    onContextMenu={event => event.preventDefault()}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{glyph}</svg><span>{label}</span>
  </button>;
}

function Emblem({ faction }: { faction: Faction }) {
  return <svg className="gk-emblem" viewBox="0 0 48 48" aria-hidden="true">
    {faction === "garde"
      ? <path d="M6 36V14l10 10 8-14 8 14 10-10v22z" fill="currentColor" />
      : faction === "flammen" ? <path d="M24 44C7 43 5 22 11 6c2 9 6 13 9 12 1-6 2-10 4-14 2 4 3 8 4 14 3 1 7-3 9-12 6 16 4 37-13 38z" fill="currentColor" />
      : <path d="M34.2 9.2A18 18 0 1 0 34.2 38.8A15 15 0 1 1 34.2 9.2z" fill="currentColor" />}
  </svg>;
}

function finishButton(button: string, v2: boolean) {
  return v2 ? (button === "a" ? "Angriff" : "Spezial") : (button === "a" ? "Schlag" : "Tritt");
}

/** The keys of a move list entry with its arrows as they are on the screen for a fighter facing `face`. */
function moveKeys(input: string, face: 1 | -1) {
  return input.split(/([→←↓↑↗↖↘↙])/).map((part, i) => isArrow(part) ? <KeyArrow key={i} arrow={part} face={face} /> : part);
}

function FactionPick({ v2, g, me, viewer, io, active, now }: { v2: boolean; g: KombatGame; me: Kombatant; viewer: string; io: MatchControlsProps["io"]; active: boolean; now: number }) {
  const other = opponentOf(g, viewer), left = Math.max(0, Math.ceil((GK.selectMs - (now - g.phaseAt)) / 1000));
  return <div className="gk-pick" role="group" aria-labelledby="gk-pick-title">
    <h3 id="gk-pick-title">Wähle deine Fraktion</h3>
    <div className="gk-pick__cards">
      {FREE_FACTIONS.map(faction => {
        const picked = me.faction === faction, info = FACTION_INFO[faction], list = (v2 ? V2_MOVE_LIST : MOVE_LIST)[faction];
        return <button key={faction} type="button" className={`gk-card gk-card--${faction}${picked ? " is-picked" : ""}`} aria-pressed={picked}
          aria-label={info.name} aria-describedby={`gk-card-${faction}`}
          disabled={!active || (!!me.faction && !picked)} onClick={() => { if (!me.faction) io.command(GK_CMD[faction]); }}>
          <Emblem faction={faction} />
          <strong>{info.name}</strong>
          <span id={`gk-card-${faction}`}>{info.text}</span>
          <ul aria-hidden="true">{[...list.strings.slice(0, 2), ...list.specials.slice(0, 2)].map(e => <li key={e.name}><b>{e.name}</b> {moveKeys(e.input, me.face)}</li>)}</ul>
          <small aria-hidden="true">Ulti „{list.ultis[0].name}“</small>
          <small aria-hidden="true">Fatality {FATALITIES[faction].map(def => `„${def.name}“`).join(" oder ")}</small>
          {picked && <em>Gewählt ✓</em>}
        </button>;
      })}
    </div>
    <p>{other?.faction ? `Gegenüber: ${FACTION_INFO[other.faction].name}` : "Dein Gegenüber wählt noch …"} · noch {left} s, danach entscheidet der Zufall</p>
  </div>;
}

const METERS: Record<number, string> = { 2: "zwei", 3: "drei" };
/** The move list; its arrows point as the fighter stands now and turn when the two change sides. */
function MovePanel({ v2, faction, face, onClose }: { v2: boolean; faction: Faction; face: 1 | -1; onClose: () => void }) {
  const list = (v2 ? V2_MOVE_LIST : MOVE_LIST)[faction], [boost, comeback, fill] = METER_LIST;
  const row = (e: MoveListEntry) => <li key={e.input}><b>{e.name}</b><kbd>{moveKeys(e.input, face)}</kbd><span>{e.note}</span>
    {v2 && e.boost && <span className="gk-moves__boost">Verstärkt: {e.boost}</span>}</li>;
  return <section className="gk-moves" aria-label={`Kombos der ${FACTION_INFO[faction].name}`}>
    <header><h3>{FACTION_INFO[faction].name}</h3><button type="button" onClick={onClose}>Schließen</button></header>
    <div className="gk-moves__scroll">
      <p>{v2 && "A = Angriff. "}Dein Gegner steht {face === 1 ? "rechts" : "links"} von dir. Wechselt ihr die Seiten, drehen sich die Pfeile mit. Tasten im Takt drücken.</p>
      <h4>Kombos</h4><ul>{list.strings.map(row)}</ul>
      <h4>Spezialangriffe</h4><p>Gehen jederzeit. Die Richtung wählt den Angriff, auch in der Luft.</p><ul>{[...list.specials, ...v2 ? [boost] : []].map(row)}</ul>
      <h4>Ulti</h4><p>Nur mit voller Leiste, in jede Richtung dieselbe. Lässt sich blocken.</p><ul>{list.ultis.map(row)}</ul>
      <h4>Fatality</h4><p>Nur nach dem Sieg, bei FINISH IT!</p>
      <ul>{FATALITIES[faction].map(fat => <li key={fat.id}><b>{fat.name}</b><kbd>{fatalityArrows(fat, face).map((a, i) => <KeyArrow key={i} arrow={a} />)} + {finishButton(fat.button, v2)}</kbd><span>{fat.range === "nah" ? "nah dran" : `mit mindestens ${METERS[Math.ceil(fat.min)] ?? Math.ceil(fat.min)} Metern Abstand`}</span></li>)}</ul>
      <h4>Allgemein</h4>
      <ul>
        {v2 && STEP_LIST.map(row)}
        <li><b>Block</b><kbd>Block halten</kbd><span>tiefe Angriffe nur geduckt, Überkopf nur stehend</span></li>
        <li><b>Ausbrechen</b><kbd>Block tippen</kbd><span>während einer gegnerischen Kombo, kostet die halbe Leiste</span></li>
        {row(fill)}
        {row(comeback)}
        <li><b>Wurf</b><kbd>Wurf</kbd><span>packt aus der Nähe, auch durch den Block</span></li>
        <li><b>Wurf lösen</b><kbd>Wurf</kbd><span>sofort tippen, wenn du gepackt wirst</span></li>
      </ul>
    </div>
  </section>;
}

function FinishHint({ v2, me, opp, now }: { v2: boolean; me: Kombatant; opp: Kombatant; now: number }) {
  const list = fatalitiesOf(me), recent = me.hist.filter(e => now - e.at <= GK.historyMs).map(e => e.d), dist = Math.abs(opp.x - me.x);
  const entered = (seq: readonly number[]) => {
    for (let k = Math.min(seq.length, recent.length); k > 0; k--) if (seq.slice(0, k).every((d, i) => recent[recent.length - k + i] === d)) return k;
    return 0;
  };
  // All fatalities of a faction share their range.
  const { min, max, range } = list[0], inRange = dist >= min && dist <= max;
  const spoken = list.map(def => `${def.name}: ${def.seq.map(d => DIR_NAMES[d]).join(", ")}, dann ${finishButton(def.button, v2)}`).join(" oder ");
  return <div className={`gk-finish${list.length > 1 ? " gk-finish--two" : ""}`} role="status" aria-label={`Fatality ${spoken}`}>
    <b>FINISH IT!{list.length === 1 && ` · ${list[0].name}`}</b>
    <div className="gk-finish__list">{list.map(def => {
      const done = entered(def.seq);
      return <div key={def.id}>{list.length > 1 && <em>{def.name}</em>}
        <ol>{fatalityArrows(def, me.face).map((a, i) => <li key={i} className={i < done ? "is-done" : ""}>{a}</li>)}<li className="gk-finish__key">{finishButton(def.button, v2)}</li></ol>
      </div>;
    })}</div>
    <span className={inRange ? "is-ok" : ""}>{inRange ? "Abstand passt ✓" : range === "nah" ? "Näher heran" : "Mehr Abstand"}</span>
  </div>;
}

function KombatControls({ io, view, viewer, active }: MatchControlsProps) {
  const g = view.game as KombatGame, me = g.players[viewer];
  const [v2] = useState(() => usesKombatV2(view));
  const [moves, setMoves] = useState(false);
  const [steps] = useState(newSideTap);
  const [blocking, setBlocking] = useState(false);
  const controlled = active && !!me && (g.phase === "fight" || (g.phase === "finish" && g.winner === viewer && g.phaseAt >= 0));
  // A held block must not outlast the fight (a disabled button gets no release).
  useEffect(() => { if (!controlled) { io.set({ ha: false }, true); setBlocking(false); } }, [controlled, io]);
  if (!me) return null;
  if (g.phase === "select") return <FactionPick v2={v2} g={g} me={me} viewer={viewer} io={io} active={active} now={view.time} />;
  const faction = factionOf(me), ready = superReady(me), opp = opponentOf(g, viewer);
  // The held block turns Spezial into its boosted version, if the meter pays for it.
  const boosting = v2 && blocking && me.meter >= GK.boostCost;
  const inReach = v2 && me.ground && opp?.ground && Math.abs(opp.x - me.x) <= GK.throwRange, held = me.stun === "held";
  const finishing = g.phase === "finish" && g.winner === viewer && g.phaseAt >= 0;
  // Two quick taps to one side are a step, only during the fight; an action button in between keeps them apart.
  const move = (x: number, y: number) => {
    io.set({ x, y }, true);
    if (v2 && trackSideTap(steps, x, y, performance.now()) && controlled && g.phase === "fight") io.command(GK_CMD.dash);
  };
  const act = (run: () => void) => () => { clearSideTap(steps); run(); };
  return <>
    {moves && <MovePanel v2={v2} faction={faction} face={me.face} onClose={() => setMoves(false)} />}
    {finishing && opp && <FinishHint v2={v2} me={me} opp={opp} now={view.time} />}
    <FightControlsFrame disabled={!active} onMove={move}
      aside={<button type="button" className="gk-moves-toggle" aria-expanded={moves} onClick={() => setMoves(!moves)}>Kombos</button>}>
      <PadButton slot="main" tone="gold" label={v2 ? "Angriff" : "Schlag"} glyph={ICON.fist} disabled={!controlled} onDown={act(() => io.press("a"))} />
      <PadButton slot="left" tone={v2 ? "glass" : "amethyst"} label={v2 ? "Sprung" : "Tritt"} glyph={v2 ? ICON.jump : ICON.kick} disabled={!controlled} onDown={act(() => v2 ? io.command(GK_CMD.jump) : io.press("b"))} />
      <PadButton slot="diag" tone={boosting ? "gold" : "glass"} label="Spezial" glyph={ICON.spark} disabled={!controlled} ready={boosting} onDown={act(() => io.command(v2 ? GK_CMD.specialV2 : GK_CMD.special))} />
      <PadButton slot="up" tone="stone" label="Block" glyph={ICON.shield} disabled={!controlled}
        onDown={act(() => { setBlocking(true); io.set({ ha: true }); io.command(GK_CMD.block); })} onUp={() => { setBlocking(false); io.set({ ha: false }, true); }} />
      <PadButton slot="edge-up" tone={inReach || held ? "gold" : "stone"} label={held ? "Lösen" : "Wurf"} glyph={ICON.grab} disabled={!controlled} ready={held}
        onDown={act(() => io.command(GK_CMD.throw))} />
      <PadButton slot="edge-left" tone={ready ? "gold" : "glass"} label="Ulti" glyph={ICON.flame} disabled={!controlled || !ready} ready={ready}
        charge={me.meter / GK.meterMax} onDown={act(() => io.command(GK_CMD.super))} />
    </FightControlsFrame>
  </>;
}

// ---- client ------------------------------------------------------------------------------------------

function status(view: MatchState, viewer: string) {
  const g = view.game as KombatGame, me = g.players[viewer], now = view.time;
  const sec = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
  switch (g.phase) {
    case "select": return `Fraktion wählen · noch ${sec(GK.selectMs - (now - g.phaseAt))} s`;
    case "vs": return "Gleich geht es los";
    case "intro": return `Runde ${g.round}`;
    case "fight": return `Runde ${g.round} · noch ${sec(GK.roundMs - (now - g.roundStart))} s`;
    case "ko":
      if (!g.roundWinner) return `Runde ${g.round}: unentschieden`;
      return !me ? `Runde ${g.round} entschieden` : g.roundWinner === viewer ? `Runde ${g.round} geht an dich` : `Runde ${g.round} geht an dein Gegenüber`;
    case "finish": return !me ? "FINISH IT!" : g.winner === viewer ? "FINISH IT! Gib die Fatality ein" : "Du bist benommen …";
    case "fatality": return `Fatality: ${fatalityOf(g)?.name ?? ""}`;
    case "end": return !g.winner ? "Unentschieden" : !me ? "Kampf entschieden" : g.winner === viewer ? "Du gewinnst den Kampf!" : "Kampf verloren";
  }
}

export const goldenKombatClient: MatchClient = {
  render: (ctx, frame) => render(ctx, frame),
  world: () => import("./kombatWorld").then(m => m.kombatWorld),
  fullBleed: true,
  backdrop: "#110b1d",
  unit: "Runden",
  quiet: ["combo"],
  Controls: KombatControls,
  Settings: () => <FightControlSettings compact />,
  // The shared text describes the unified layout; the classic profile keeps its own buttons.
  controls: view => usesKombatV2(view) ? undefined : "Stick laufen, springen, ducken · Schlag · Tritt · Block halten · Spezial mit Richtung · Ulti bei voller Leiste.",
  status,
  sound(event, viewer) {
    if (event.kind !== "breaker" && hitClassOf(event)) return hitSound(event, viewer);
    switch (event.kind) {
      case "hit": return "punch";
      case "bighit": return "smash";
      case "block": case "grab": return "guard";
      case "clash": return "parry";
      case "throw": case "ko": case "fatality": return "smash";
      case "time": return "gong";
      case "shot": return event.ids.includes(viewer) ? "shot" : undefined;
      case "parry": return "parry";
      case "super": case "breaker": case "boost": case "comeback": return "power";
      case "dodge": return event.ids.includes(viewer) ? "swing" : undefined;
      case "ultistop": return "shatter";
      case "dazed": return event.ids.includes(viewer) ? "fail" : "tick";
      case "round": case "pick": return "tick";
      case "fight": case "finish": return "gong";
      case "finished": return "hit";
      case "combo": return event.ids.includes(viewer) ? "score" : undefined;
      case "win": return event.ids.includes(viewer) ? "win" : "score";
      default: return undefined;
    }
  }
};

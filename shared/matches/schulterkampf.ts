import { byId, inWindow } from "./combat/contact";
import { PRESS_MAX, freshPresses, platformDir, platformHigh, queuePress } from "./combat/input";
import { contactPoint, type HitClass, type HitWeight } from "./combat/feedback";
import { circleTouchesBox, movePhase, trainingModeAt, type Box, type Circle, type CombatDebug, type CombatTraining, type TrainingMode } from "./combat/training";
import { FACTION_INFO, FACTIONS, figureFaction, type Faction } from "./goldenKombat";
import { emit, hash, inputOfPlayer, presence, random, rank, type BotIntent, type MatchModule, type MatchPlayer, type MatchState, type Press } from "./types";

/**
 * Super Schulterkampf – a platform fighter seen from the side. Hits raise a
 * fighter's damage in percent; the higher it is, the farther the next hit
 * launches them. Whoever leaves the blast zone loses a life; the last one with
 * lives left wins (at the time limit: most lives, then least damage).
 *
 * As in Golden Kombat every figure fights with the moves of its faction (`FIGURE_FACTION`, `ACTS`): the same
 * inputs start other blows and specials. A fighter without one of the figures fights like the Goldene Garde.
 *
 * World units are metres: x to the right, y up, the main stage top at y = 0.
 * Controls (`MatchInput`): stick (x right, y down as on every device), A = attack,
 * B = special (held to charge), commands 1 = jump, 2 = dodge/block,
 * 3 = pick up/throw a weapon. Presses are queued and run at the next fixed
 * sub-step, so the authority, the Unity port and the prediction agree.
 */
export const SK = {
  substeps: 5,
  stage: { x0: -7.5, x1: 7.5, top: 0, bottom: -3 },
  /** Thin platforms: land from above, drop through with the stick down. */
  platforms: [{ x0: -6.2, x1: -2.6, y: 2.9 }, { x0: 2.6, x1: 6.2, y: 2.9 }, { x0: -1.9, x1: 1.9, y: 5.6 }],
  blast: { x: 17, bottom: -10, top: 15 },
  halfW: .35, height: 1.7,
  run: 7, groundAccel: 70, friction: 40,
  air: 6, airAccel: 30, airDrag: 4,
  gravity: 32, fall: 14, fastFall: 21,
  jump: 12.5, airJump: 11.5,
  /** Launched fighters fly farther: less gravity, slow horizontal decay. */
  tumbleGravity: 18, tumbleDrag: 1.25, tumbleFall: 24, tumbleKb: 9,
  hitstunBase: 180, hitstunPerKb: 28,
  dodgeGap: 900, rollSpeed: 9, airDodgeSpeed: 8,
  shieldMax: 100, shieldRegen: 12, shieldCost: 5,
  ledgeMax: 2800, ledgeInv: 600, ledgeBlock: 450,
  respawnMs: 1800, respawnInv: 2000, spawnY: 8.5,
  /** A fall counts as a K.o. for the last hitter within this time. */
  koCredit: 6000,
  chargeMax: 800,
  itemFirst: 5000, itemGapMin: 8000, itemGapMax: 12000, itemMax: 2, itemLife: 20000, pickRange: 1.3, itemGravity: 22,
  heal: 30,
  buffer: 200,
  endDelay: 1500
} as const;

export type ItemKind = "sword" | "blaster" | "wand" | "bomb" | "potion";
export const ITEM_KINDS: readonly ItemKind[] = ["sword", "blaster", "wand", "bomb", "potion"];
export const ITEM_NAMES: Record<ItemKind, string> = { sword: "Schwert", blaster: "Blaster", wand: "Zauberstab", bomb: "Wurfbombe", potion: "Kräutertrank" };
/** Ammunition when an item appears: blaster = shots per magazine and spare magazines; wand = fireballs. */
export const ITEM_AMMO: Record<ItemKind, [number, number]> = { sword: [0, 0], blaster: [6, 2], wand: [4, 0], bomb: [1, 0], potion: [1, 0] };
export const ITEM_WEIGHT: Record<ItemKind, number> = { sword: 3, blaster: 3, wand: 2, bomb: 3, potion: 1 };

export type Act = "" | "jab1" | "jabRun" | "jab2" | "jab3" | "side" | "up" | "down" | "air" | "airUp" | "airDown" | "landLag" | "getup"
  | "charge" | "rempler" | "rakete" | "stampfer" | "stampfLand"
  | "kickHigh" | "superPunch" | "sunPulse" | "sunQuake"
  | "roll" | "airDodge" | "block" | "blockLow" | "parry" | "broken" | "climb" | "pickup" | "throw"
  | "sword1" | "sword2" | "sword3" | "swordUp" | "swordDash" | "swordAir" | "swordAirDown"
  | "shoot" | "reload" | "spell" | "drink"
  // Schattenklan
  | "sJab1" | "sRun" | "sJab2" | "sJab3" | "sJab4" | "sSide" | "sUp" | "sDown" | "sHigh" | "sAir" | "sAirUp" | "sAirDown"
  | "sKette" | "sFontaene" | "sWelle" | "sSchritt" | "sSprung" | "sSturz" | "sSturzLand"
  // Flammenteufel
  | "fJab1" | "fRun" | "fJab2" | "fJab3" | "fSide" | "fUp" | "fDown" | "fHigh" | "fAir" | "fAirUp" | "fAirDown"
  | "fBall" | "fWalze" | "fMeteor" | "fSprung" | "fHaken" | "fSturz" | "fSturzLand";

/** A hit window: circle relative to the fighter's feet (x along the facing), active from…to ms into the move. */
export interface HitBox { from: number; to: number; x: number; y: number; r: number; dmg: number; base: number; grow: number; angle: number; radial?: boolean }
export interface MoveDef {
  ms: number; hits?: HitBox[];
  /** An air move: landing cuts it short (landing lag). */
  air?: boolean;
  /** Next move of a combo when A comes again from `chainFrom` ms on (stick neutral or sideways). */
  chain?: Act; chainFrom?: number;
  /** On the ground, A with the stick sideways, up or down inside the chain window leaves the chain with this move. */
  finish?: { side?: Act; up?: Act; down?: Act };
  /** Forward push along the facing between from…to ms (m/s). */
  step?: { from: number; to: number; vx: number };
  /** Invulnerable between from…to ms. */
  inv?: [number, number];
  /** Charged specials scale damage and launch. */
  charged?: boolean;
  /** How hard a landed hit feels (views only; a launch always counts as heavy). Every move with hits names one. */
  weight?: HitWeight;
  /** Only the low or only the high block stops it; without it both do. */
  guard?: "low" | "high";
  /** Special to the side: weightless until `to`, from `from` on forward with vx + power × charge (m/s), afterwards at most `exit` m/s. Once per flight. */
  dash?: { from: number; to: number; vx: number; power: number; exit?: number };
  /** Special up: climbs until `to` with vy + power × charge (m/s), helpless once it is over. Once per flight. */
  rise?: { to: number; vy: number; power: number };
  /** Special down: from `from` on it falls with vy until the ground, where the move `land` follows. */
  fall?: { from: number; vy: number; land: Act };
  /** Fires this projectile at its `at`. */
  shot?: ShotKind;
}

/** Frame data in ms. Damage in percent; launch speed = (base + grow × damage after the hit), angle in degrees along the facing. */
export const MOVES: Record<Exclude<Act, "">, MoveDef> = {
  jab1: { ms: 300, weight: "light", chain: "jab2", chainFrom: 125, finish: { up: "up", down: "down" }, hits: [{ from: 100, to: 175, x: .7, y: 1.2, r: .45, dmg: 3, base: 2.5, grow: .02, angle: 30 }] },
  // Attack while running (stick sideways): the jab with a step, so moving never turns a punch into a kick.
  jabRun: { ms: 300, weight: "light", chain: "jab2", chainFrom: 125, finish: { up: "up", down: "down" }, step: { from: 0, to: 175, vx: 4 }, hits: [{ from: 100, to: 175, x: .75, y: 1.2, r: .45, dmg: 3, base: 2.5, grow: .02, angle: 30 }] },
  jab2: { ms: 300, weight: "light", chain: "jab3", chainFrom: 125, finish: { side: "side", up: "up", down: "down" }, hits: [{ from: 100, to: 175, x: .7, y: 1.2, r: .45, dmg: 3, base: 3, grow: .03, angle: 35 }] },
  jab3: { ms: 450, weight: "medium", hits: [{ from: 125, to: 225, x: .8, y: 1.2, r: .55, dmg: 6, base: 5.5, grow: .09, angle: 40 }] },
  side: { ms: 450, weight: "medium", step: { from: 0, to: 200, vx: 3 }, hits: [{ from: 150, to: 250, x: .9, y: 1.1, r: .55, dmg: 8, base: 5, grow: .12, angle: 38 }] },
  up: { ms: 450, weight: "medium", guard: "high", hits: [{ from: 125, to: 250, x: .3, y: 1.9, r: .65, dmg: 7, base: 6.5, grow: .13, angle: 88 }] },
  down: { ms: 550, weight: "medium", guard: "low", step: { from: 60, to: 190, vx: 2 }, hits: [{ from: 180, to: 300, x: .85, y: .35, r: .55, dmg: 7, base: 5, grow: .08, angle: 75 }] },
  air: { ms: 400, weight: "medium", guard: "high", air: true, hits: [{ from: 100, to: 250, x: .7, y: 1, r: .6, dmg: 7, base: 4.5, grow: .1, angle: 42 }] },
  airUp: { ms: 400, weight: "medium", guard: "high", air: true, hits: [{ from: 100, to: 250, x: .2, y: 2, r: .65, dmg: 7, base: 5, grow: .1, angle: 85 }] },
  airDown: { ms: 500, weight: "heavy", guard: "high", air: true, hits: [{ from: 150, to: 300, x: .2, y: -.05, r: .6, dmg: 9, base: 4, grow: .09, angle: -75 }] },
  landLag: { ms: 120 },
  getup: { ms: 500, inv: [0, 500] },
  charge: { ms: SK.chargeMax + 1000 },
  rempler: { ms: 550, weight: "heavy", charged: true, dash: { from: 0, to: 300, vx: 13, power: 6 }, hits: [{ from: 50, to: 300, x: .55, y: 1.2, r: .65, dmg: 9, base: 7, grow: .13, angle: 35 }] },
  rakete: { ms: 600, weight: "heavy", charged: true, guard: "high", rise: { to: 350, vy: 15, power: 3 }, hits: [{ from: 50, to: 350, x: .2, y: 1.8, r: .7, dmg: 8, base: 6, grow: .11, angle: 82 }] },
  stampfer: { ms: 1500, weight: "heavy", charged: true, fall: { from: 100, vy: -24, land: "stampfLand" }, hits: [{ from: 100, to: 1500, x: 0, y: .2, r: .7, dmg: 10, base: 5, grow: .1, angle: -80 }] },
  stampfLand: { ms: 350, weight: "medium", charged: true, guard: "low", hits: [{ from: 0, to: 100, x: 0, y: .4, r: 2, dmg: 6, base: 6, grow: .1, angle: 70, radial: true }] },
  roll: { ms: 400, inv: [50, 300] },
  airDodge: { ms: 350, inv: [0, 300] },
  kickHigh: { ms: 580, weight: "medium", guard: "high", hits: [{ from: 230, to: 340, x: 0.95, y: 1.58, r: 0.5, dmg: 9, base: 6, grow: 0.12, angle: 54 }] },
  superPunch: { ms: 620, weight: "heavy", hits: [{ from: 270, to: 370, x: 1, y: 1.22, r: 0.6, dmg: 11, base: 7, grow: 0.13, angle: 32 }] },
  sunPulse: { ms: 840, weight: "heavy", hits: [{ from: 420, to: 550, x: 1.5, y: 1.1, r: 1, dmg: 13, base: 7.5, grow: 0.14, angle: 40 }] },
  sunQuake: { ms: 1280, weight: "heavy", guard: "low", hits: [{ from: 650, to: 800, x: 0, y: 0.4, r: 2.7, dmg: 16, base: 8, grow: 0.16, angle: 68, radial: true }] },
  blockLow: { ms: 450 },
  parry: { ms: 520 },
  block: { ms: 450 },
  broken: { ms: 1400 },
  climb: { ms: 400, inv: [0, 400] },
  pickup: { ms: 200 },
  throw: { ms: 350 },
  sword1: { ms: 400, weight: "medium", chain: "sword2", chainFrom: 150, hits: [{ from: 125, to: 225, x: 1, y: 1.2, r: .8, dmg: 6, base: 4, grow: .06, angle: 35 }] },
  sword2: { ms: 400, weight: "medium", chain: "sword3", chainFrom: 150, hits: [{ from: 125, to: 225, x: 1, y: 1.2, r: .8, dmg: 7, base: 4.5, grow: .07, angle: 38 }] },
  sword3: { ms: 650, weight: "heavy", hits: [{ from: 200, to: 350, x: 1.1, y: 1.2, r: .9, dmg: 10, base: 7, grow: .14, angle: 40 }] },
  swordUp: { ms: 500, weight: "heavy", hits: [{ from: 125, to: 300, x: .4, y: 2.1, r: .9, dmg: 9, base: 7, grow: .14, angle: 85 }] },
  swordDash: { ms: 600, weight: "heavy", step: { from: 0, to: 300, vx: 10 }, hits: [{ from: 50, to: 300, x: .9, y: .7, r: .8, dmg: 9, base: 6, grow: .11, angle: 30 }] },
  swordAir: { ms: 450, weight: "medium", air: true, hits: [{ from: 100, to: 275, x: .9, y: 1, r: .85, dmg: 8, base: 5, grow: .1, angle: 40 }] },
  swordAirDown: { ms: 500, weight: "heavy", air: true, hits: [{ from: 150, to: 300, x: .3, y: -.1, r: .75, dmg: 10, base: 4.5, grow: .1, angle: -70 }] },
  shoot: { ms: 250 },
  reload: { ms: 1200 },
  spell: { ms: 450 },
  drink: { ms: 1000 },

  // Schattenklan: quick and light. Four blows in a row, a slide, a chain that pulls, steps through the shadow.
  sJab1: { ms: 250, weight: "light", chain: "sJab2", chainFrom: 100, finish: { up: "sUp", down: "sDown" }, hits: [{ from: 80, to: 150, x: .7, y: 1.2, r: .45, dmg: 2, base: 2, grow: .015, angle: 28 }] },
  sRun: { ms: 260, weight: "light", chain: "sJab2", chainFrom: 110, finish: { up: "sUp", down: "sDown" }, step: { from: 0, to: 170, vx: 5.5 }, hits: [{ from: 90, to: 170, x: .75, y: 1.2, r: .45, dmg: 3, base: 2.2, grow: .015, angle: 28 }] },
  sJab2: { ms: 250, weight: "light", chain: "sJab3", chainFrom: 100, finish: { side: "sSide", up: "sUp", down: "sDown" }, step: { from: 0, to: 90, vx: 2.5 }, hits: [{ from: 80, to: 150, x: .7, y: 1.2, r: .45, dmg: 2, base: 2.2, grow: .02, angle: 30 }] },
  sJab3: { ms: 280, weight: "light", chain: "sJab4", chainFrom: 120, finish: { side: "sSide", up: "sUp", down: "sDown" }, step: { from: 0, to: 100, vx: 2.5 }, hits: [{ from: 90, to: 170, x: .75, y: 1.2, r: .5, dmg: 3, base: 2.6, grow: .025, angle: 32 }] },
  sJab4: { ms: 430, weight: "medium", step: { from: 0, to: 110, vx: 3 }, hits: [{ from: 120, to: 220, x: .9, y: 1.1, r: .55, dmg: 5, base: 5.2, grow: .1, angle: 38 }] },
  sSide: { ms: 430, weight: "medium", step: { from: 0, to: 200, vx: 6 }, hits: [{ from: 130, to: 240, x: .8, y: 1.1, r: .6, dmg: 7, base: 5.6, grow: .125, angle: 34 }] },
  sUp: { ms: 430, weight: "medium", guard: "high", hits: [{ from: 110, to: 230, x: .5, y: 1.8, r: .65, dmg: 7, base: 6.2, grow: .125, angle: 84 }] },
  sDown: { ms: 480, weight: "medium", guard: "low", step: { from: 40, to: 240, vx: 7 }, hits: [{ from: 100, to: 260, x: .7, y: .35, r: .5, dmg: 6, base: 4.5, grow: .07, angle: 78 }] },
  sHigh: { ms: 540, weight: "medium", guard: "high", hits: [{ from: 200, to: 310, x: .95, y: 1.5, r: .55, dmg: 8, base: 5.8, grow: .115, angle: 50 }] },
  sAir: { ms: 360, weight: "medium", guard: "high", air: true, hits: [{ from: 80, to: 220, x: .7, y: .9, r: .55, dmg: 6, base: 4.4, grow: .1, angle: 40 }] },
  sAirUp: { ms: 360, weight: "medium", guard: "high", air: true, hits: [{ from: 80, to: 220, x: .2, y: 2, r: .6, dmg: 6, base: 4.8, grow: .095, angle: 86 }] },
  sAirDown: { ms: 460, weight: "heavy", guard: "high", air: true, hits: [{ from: 130, to: 280, x: .15, y: -.05, r: .55, dmg: 8, base: 3.8, grow: .085, angle: -78 }] },
  // Angles beyond 90° pull towards the attacker.
  sKette: { ms: 520, weight: "medium", hits: [1.1, 2, 2.9].map(x => ({ from: 160, to: 260, x, y: 1.15, r: .5, dmg: 6, base: 6, grow: .015, angle: 148 })) },
  sFontaene: { ms: 760, weight: "heavy", guard: "low", hits: [{ from: 380, to: 520, x: 2.2, y: .8, r: 1, dmg: 12, base: 7.2, grow: .135, angle: 82 }] },
  sWelle: { ms: 1150, weight: "heavy", guard: "low", hits: [1.3, 2.7, 4.1].map((x, i) => ({ from: 560 + 90 * i, to: 650 + 90 * i, x, y: .5, r: .95, dmg: 15, base: 7.8, grow: .155, angle: 62 })) },
  sSchritt: { ms: 520, weight: "heavy", charged: true, dash: { from: 60, to: 180, vx: 22, power: 8, exit: 4 }, inv: [60, 190], hits: [{ from: 190, to: 320, x: 0, y: 1.1, r: 1.1, dmg: 9, base: 6.5, grow: .125, angle: 38, radial: true }] },
  sSprung: { ms: 560, weight: "heavy", charged: true, guard: "high", rise: { to: 300, vy: 18, power: 3 }, inv: [40, 180], hits: [{ from: 180, to: 320, x: .15, y: 1.7, r: .65, dmg: 7, base: 5.5, grow: .105, angle: 84 }] },
  sSturz: { ms: 1500, weight: "heavy", charged: true, fall: { from: 60, vy: -28, land: "sSturzLand" }, hits: [{ from: 60, to: 1500, x: 0, y: .2, r: .65, dmg: 9, base: 4.8, grow: .095, angle: -80 }] },
  sSturzLand: { ms: 300, weight: "medium", charged: true, guard: "low", hits: [{ from: 0, to: 100, x: 0, y: .4, r: 1.6, dmg: 5, base: 5.5, grow: .09, angle: 72, radial: true }] },

  // Flammenteufel: slower wind-up, wider flames, fire at any distance.
  fJab1: { ms: 310, weight: "light", chain: "fJab2", chainFrom: 130, finish: { up: "fUp", down: "fDown" }, hits: [{ from: 105, to: 180, x: .72, y: 1.2, r: .48, dmg: 3, base: 2.5, grow: .02, angle: 30 }] },
  fRun: { ms: 340, weight: "light", chain: "fJab2", chainFrom: 150, finish: { up: "fUp", down: "fDown" }, step: { from: 0, to: 180, vx: 4.5 }, hits: [{ from: 120, to: 200, x: .8, y: 1.2, r: .5, dmg: 4, base: 2.8, grow: .025, angle: 30 }] },
  fJab2: { ms: 320, weight: "light", chain: "fJab3", chainFrom: 135, finish: { side: "fSide", up: "fUp", down: "fDown" }, hits: [{ from: 105, to: 180, x: .75, y: 1.2, r: .5, dmg: 3, base: 3, grow: .03, angle: 36 }] },
  fJab3: { ms: 500, weight: "medium", step: { from: 0, to: 140, vx: 2 }, hits: [{ from: 150, to: 260, x: .85, y: 1.1, r: .6, dmg: 7, base: 5.2, grow: .095, angle: 58 }] },
  fSide: { ms: 480, weight: "medium", step: { from: 0, to: 210, vx: 4 }, hits: [{ from: 160, to: 270, x: .85, y: 1.1, r: .6, dmg: 8, base: 5.6, grow: .125, angle: 40 }] },
  fUp: { ms: 480, weight: "medium", guard: "high", hits: [{ from: 130, to: 260, x: .35, y: 1.9, r: .72, dmg: 8, base: 6.2, grow: .13, angle: 86 }] },
  fDown: { ms: 580, weight: "medium", guard: "low", hits: [{ from: 190, to: 310, x: .85, y: .35, r: .65, dmg: 7, base: 5, grow: .08, angle: 74 }] },
  fHigh: { ms: 600, weight: "medium", guard: "high", hits: [{ from: 230, to: 350, x: .95, y: 1.5, r: .6, dmg: 9, base: 6, grow: .12, angle: 52 }] },
  fAir: { ms: 420, weight: "medium", guard: "high", air: true, hits: [{ from: 110, to: 260, x: .75, y: 1.1, r: .6, dmg: 7, base: 4.5, grow: .1, angle: 44 }] },
  fAirUp: { ms: 420, weight: "medium", guard: "high", air: true, hits: [{ from: 110, to: 260, x: .2, y: 2, r: .7, dmg: 7, base: 5, grow: .1, angle: 86 }] },
  fAirDown: { ms: 500, weight: "heavy", guard: "high", air: true, hits: [{ from: 150, to: 300, x: .3, y: 0, r: .6, dmg: 9, base: 4, grow: .09, angle: -70 }] },
  fBall: { ms: 500, shot: "glut" },
  fWalze: { ms: 860, shot: "walze" },
  fMeteor: { ms: 1300, weight: "heavy", guard: "low", hits: [{ from: 660, to: 800, x: 1.1, y: .5, r: 2.3, dmg: 16, base: 8, grow: .155, angle: 66, radial: true }] },
  fSprung: { ms: 600, weight: "heavy", charged: true, dash: { from: 100, to: 220, vx: 20, power: 8, exit: 3 }, inv: [100, 230], hits: [{ from: 230, to: 370, x: .1, y: 1, r: 1.2, dmg: 10, base: 6.8, grow: .13, angle: 48, radial: true }] },
  fHaken: { ms: 620, weight: "heavy", charged: true, guard: "high", rise: { to: 360, vy: 14.5, power: 3.5 }, hits: [{ from: 60, to: 360, x: .25, y: 1.7, r: .75, dmg: 8, base: 6, grow: .11, angle: 82 }] },
  fSturz: { ms: 1500, weight: "heavy", charged: true, fall: { from: 120, vy: -23, land: "fSturzLand" }, hits: [{ from: 120, to: 1500, x: 0, y: .2, r: .75, dmg: 10, base: 5, grow: .1, angle: -80 }] },
  fSturzLand: { ms: 400, weight: "medium", charged: true, guard: "low", hits: [{ from: 0, to: 110, x: 0, y: .4, r: 2.2, dmg: 7, base: 6, grow: .1, angle: 68, radial: true }] }
};

/** The inputs without an item: attack in place, in a run, up, diagonally up, down, in the air; special tapped, half and fully charged in place, released sideways, up and down. */
export type FightSlot = "jab" | "run" | "up" | "high" | "down" | "air" | "airUp" | "airDown" | "tap" | "half" | "full" | "side" | "rise" | "fall";
export const ACTS: Record<Faction, Record<FightSlot, Exclude<Act, "">>> = {
  garde: { jab: "jab1", run: "jabRun", up: "up", high: "kickHigh", down: "down", air: "air", airUp: "airUp", airDown: "airDown", tap: "superPunch", half: "sunPulse", full: "sunQuake", side: "rempler", rise: "rakete", fall: "stampfer" },
  schatten: { jab: "sJab1", run: "sRun", up: "sUp", high: "sHigh", down: "sDown", air: "sAir", airUp: "sAirUp", airDown: "sAirDown", tap: "sKette", half: "sFontaene", full: "sWelle", side: "sSchritt", rise: "sSprung", fall: "sSturz" },
  flammen: { jab: "fJab1", run: "fRun", up: "fUp", high: "fHigh", down: "fDown", air: "fAir", airUp: "fAirUp", airDown: "fAirDown", tap: "fBall", half: "fWalze", full: "fMeteor", side: "fSprung", rise: "fHaken", fall: "fSturz" }
};
const actsOf = (me: Brawler) => ACTS[me.faction];

/** Names of all moves a press can start, for the status line, the help, the training and Unity. */
export const MOVE_NAMES: Partial<Record<Act, string>> = {
  jab1: "Schlag", jabRun: "Laufschlag", jab2: "Gerade", jab3: "Haken", side: "Frontkick", up: "Kinnhaken", down: "Tiefer Kick", kickHigh: "Hoher Kick",
  air: "Luftschlag", airUp: "Luft-Kinnhaken", airDown: "Luftschlag abwärts",
  charge: "Aufladen", superPunch: "Superschlag", sunPulse: "Sonnenpuls", sunQuake: "Sonnenbeben", rempler: "Rempler", rakete: "Rakete", stampfer: "Stampfer",
  roll: "Rolle", airDodge: "Luftausweichen", block: "Block", blockLow: "Tiefer Block", parry: "Parade", climb: "Hochklettern",
  pickup: "Aufheben", throw: "Wurf", sword1: "Schwerthieb", sword2: "Zweiter Hieb", sword3: "Dritter Hieb", swordUp: "Hieb nach oben", swordDash: "Schwertstoß", swordAir: "Lufthieb", swordAirDown: "Lufthieb abwärts",
  shoot: "Schuss", reload: "Nachladen", spell: "Zauber", drink: "Trank",
  sJab1: "Stich", sRun: "Huschschlag", sJab2: "Zweiter Stich", sJab3: "Kurzer Haken", sJab4: "Nachtritt", sSide: "Schulterstoß", sUp: "Mondkick", sDown: "Rutschtritt", sHigh: "Sichelkick",
  sAir: "Fersenkick", sAirUp: "Stich nach oben", sAirDown: "Fersenschlag",
  sKette: "Schattenkette", sFontaene: "Schattenfontäne", sWelle: "Schattenwelle", sSchritt: "Schattenschritt", sSprung: "Schattensprung", sSturz: "Nachtsturz",
  fJab1: "Funkenschlag", fRun: "Glutschlag", fJab2: "Flammenstoß", fJab3: "Gluthammer", fSide: "Feuerramme", fUp: "Stichflamme", fDown: "Glutfeger", fHigh: "Flammenrad",
  fAir: "Feuerfaust", fAirUp: "Funkenflug", fAirDown: "Glutsturz",
  fBall: "Feuerball", fWalze: "Feuerwalze", fMeteor: "Glutmeteor", fSprung: "Glutsprung", fHaken: "Flammenhaken", fSturz: "Höllensturz"
};

/** Projectiles: speed (m/s), lifetime (ms), radius, gravity and their hit. `glut` and `walze` are the specials of the Flammenteufel. */
export const SHOTS = {
  bullet: { weight: "light", speed: 26, life: 550, r: .2, gravity: 0, at: 75, hit: { dmg: 4, base: 3, grow: .04, angle: 20 } },
  fireball: { weight: "medium", speed: 11, life: 1200, r: .45, gravity: 0, at: 200, hit: { dmg: 9, base: 6, grow: .1, angle: 40 } },
  bomb: { weight: "heavy", speed: 13, life: 2500, r: .3, gravity: 22, at: 150, hit: { dmg: 13, base: 8, grow: .15, angle: 55 }, radius: 2.3, fuse: 1000 },
  thrown: { weight: "medium", speed: 16, life: 3000, r: .35, gravity: 22, at: 150, hit: { dmg: 6, base: 5, grow: .08, angle: 45 } },
  glut: { weight: "medium", speed: 11, life: 750, r: .38, gravity: 0, at: 190, hit: { dmg: 6, base: 4.8, grow: .07, angle: 38 } },
  walze: { weight: "heavy", speed: 7.5, life: 900, r: .8, gravity: 0, at: 440, hit: { dmg: 11, base: 7, grow: .125, angle: 46 } }
} as const;
export type ShotKind = keyof typeof SHOTS;

interface Queued { k: "a" | "b" | "j" | "d" | "t"; x: number; y: number; at: number }

export interface Brawler {
  id: string; slot: number;
  /** Decides the moves; fixed by the figure. */
  faction: Faction;
  x: number; y: number; vx: number; vy: number; face: 1 | -1;
  /** Damage in percent. */
  dmg: number; lives: number; kos: number; falls: number; dealt: number;
  /** -1 in the air, 0 on the main stage, 1–3 on a thin platform. */
  ground: number;
  airJumps: number; upUsed: boolean; sideUsed: boolean; airDodged: boolean; helpless: boolean;
  act: Act; actAt: number;
  /** Charge 0…1 of the special in progress. */
  power: number;
  hitUntil: number; tumble: boolean; invUntil: number; dodgeAt: number; dropUntil: number; downAt: number;
  /** Hanging at the left (-1) or right (1) ledge, else 0. */
  ledge: number; ledgeAt: number; ledgeBlock: number; ledgeInv: boolean;
  shield: number;
  weapon: ItemKind | ""; ammo: number; mags: number;
  lastHitBy: string; lastHitAt: number;
  /** Respawn time while knocked out; -1 when in play. */
  respawnAt: number;
  /** Time the last life was lost; -1 while still in the match. */
  outAt: number;
  /** Ids already hit by the current move; presses waiting for the next sub-step (authority only). */
  hitIds: string[]; queue: Queued[];
  /** The move fired its projectile, drink or throw already. */
  fired: boolean;
}
export interface FightItem { id: number; kind: ItemKind; x: number; y: number; vy: number; ground: boolean; until: number; ammo: number; mags: number }
export interface FightShot { id: number; kind: ShotKind; item: ItemKind | ""; owner: string; x: number; y: number; vx: number; vy: number; born: number; landed: number; ammo: number; mags: number }
export interface FightGame {
  lives: number; players: Record<string, Brawler>; items: FightItem[]; shots: FightShot[];
  nextId: number; nextItem: number; winner?: string; endAt: number; decided: boolean;
  /** Developer training only (never in rooms): partner behaviour, no lost lives, no items. */
  training?: CombatTraining;
}
export type FightState = MatchState<FightGame>;

export const START_X = [-4.6, 4.6, -1.6, 1.6, -6.4, 6.4];
export const RESPAWN_X = [-1.2, 1.2, -.4, .4, -.8, .8];
const DEG = Math.PI / 180;
const alive = (me: Brawler) => me.outAt < 0 && me.respawnAt < 0;
const surfaceY = (ground: number) => ground === 0 ? SK.stage.top : SK.platforms[ground - 1].y;
const onSurface = (ground: number, x: number) => ground === 0 ? x >= SK.stage.x0 - .1 && x <= SK.stage.x1 + .1 : x >= SK.platforms[ground - 1].x0 - .05 && x <= SK.platforms[ground - 1].x1 + .05;
const sign = (v: number): 1 | -1 => v < 0 ? -1 : 1;

/** Stick direction: 0 neutral, 1 side, 2 up, 3 down (profile „Plattform“, stick y points down as on the devices). */
export const stickDir = platformDir;

function newBrawler(id: string, slot: number, x: number, lives: number, faction: Faction): Brawler {
  return { id, slot, faction, x, y: SK.stage.top, vx: 0, vy: 0, face: x > 0 ? -1 : 1, dmg: 0, lives, kos: 0, falls: 0, dealt: 0, ground: 0,
    airJumps: 1, upUsed: false, sideUsed: false, airDodged: false, helpless: false, act: "", actAt: 0, power: 0,
    hitUntil: 0, tumble: false, invUntil: 0, dodgeAt: -1e9, dropUntil: 0, downAt: 0, ledge: 0, ledgeAt: 0, ledgeBlock: 0, ledgeInv: true, shield: SK.shieldMax,
    weapon: "", ammo: 0, mags: 0, lastHitBy: "", lastHitAt: -1e9, respawnAt: -1, outAt: -1, hitIds: [], queue: [], fired: false };
}

function startAct(me: Brawler, act: Act, now: number) { me.act = act; me.actAt = now; me.hitIds = []; me.fired = false; }
function endAct(me: Brawler) { me.act = ""; me.power = 0; me.hitIds = []; me.fired = false; }
function land(me: Brawler, ground: number, now: number) {
  me.ground = ground; me.y = surfaceY(ground); me.vy = 0;
  me.airJumps = 1; me.upUsed = false; me.sideUsed = false; me.airDodged = false; me.helpless = false; me.ledgeInv = true;
  if (me.tumble && now < me.hitUntil) { me.tumble = false; me.hitUntil = now; startAct(me, "getup", now); return; }
  me.tumble = false;
  const def = me.act ? MOVES[me.act] : undefined;
  if (def?.fall) { const power = me.power; startAct(me, def.fall.land, now); me.power = power; }
  else if (def?.air || def?.rise || me.act === "airDodge") startAct(me, "landLag", now);
}
const invulnerable = (me: Brawler, now: number) => {
  if (now < me.invUntil) return true;
  const inv = me.act ? MOVES[me.act].inv : undefined;
  return !!inv && inWindow(now - me.actAt, inv[0], inv[1]);
};

/** Action for A by stick direction, weapon and ground/air. */
function attackFor(me: Brawler, dir: number): Act {
  const air = me.ground < 0;
  if (me.weapon === "sword") {
    if (dir === 2) return "swordUp";
    if (air) return dir === 3 ? "swordAirDown" : "swordAir";
    return dir === 3 ? "swordDash" : "sword1";
  }
  if (me.weapon === "blaster") return me.ammo > 0 ? "shoot" : "reload";
  if (me.weapon === "wand") return "spell";
  if (me.weapon === "bomb") return "throw";
  if (me.weapon === "potion") return "drink";
  const acts = actsOf(me);
  if (air) return dir === 2 ? acts.airUp : dir === 3 ? acts.airDown : acts.air;
  return dir === 2 ? acts.up : dir === 3 ? acts.down : dir === 1 ? acts.run : acts.jab;
}

/**
 * A inside a chain window: neutral or sideways continues the chain; on the ground the stick sideways, up or
 * down leaves it with the move's finisher. With a sword only the chain.
 */
function comboNext(me: Brawler, def: MoveDef, dir: number): Act | undefined {
  if (me.weapon) return dir === 0 || (dir === 1 && me.weapon === "sword") ? def.chain : undefined;
  const finish = me.ground < 0 ? undefined : dir === 1 ? def.finish?.side : dir === 2 ? def.finish?.up : dir === 3 ? def.finish?.down : undefined;
  return finish ?? (dir <= 1 ? def.chain : undefined);
}

/** Help and training follow the same chain links and exits as handleQueue. */
function comboList(faction: Faction) {
  const rows: { name: string; input: string }[] = [];
  for (const [first, name] of [[ACTS[faction].jab, "Schläge"], ["sword1", "Schwert"]] as const) {
    const exits = new Map<Act, { arrow: string; counts: number[] }>();
    let act: Act = first, steps = 0;
    while (act) {
      const def: MoveDef = MOVES[act];
      steps++;
      for (const [dir, next] of Object.entries(def.finish ?? {})) {
        const arrow = dir === "up" ? "↑" : dir === "down" ? "↓" : "←/→";
        exits.set(next, { arrow, counts: [...(exits.get(next)?.counts ?? []), steps] });
      }
      act = def.chain ?? "";
    }
    rows.push({ name, input: `${steps}× Angriff` });
    for (const [move, { arrow, counts }] of exits) {
      rows.push({ name: MOVE_NAMES[move] ?? move, input: `${counts.length > 2 ? `${counts[0]} bis ${counts.at(-1)}` : counts.join(" oder ")}× Angriff, dann ${arrow} + Angriff` });
    }
  }
  return rows;
}
const perFaction = <T>(of: (faction: Faction) => T): Record<Faction, T> => ({ garde: of("garde"), schatten: of("schatten"), flammen: of("flammen") });
export const FIGHT_COMBOS = perFaction(comboList);
/** The specials of a faction as the help shows them. */
export const FIGHT_SPECIALS = perFaction(faction => ([["tap", "Spezial tippen"], ["half", "ab 0,4 s halten"], ["full", "voll aufladen"], ["side", "←/→ beim Loslassen"], ["rise", "↑ beim Loslassen"], ["fall", "↓ beim Loslassen"]] as const)
  .map(([slot, input]) => ({ name: MOVE_NAMES[ACTS[faction][slot]]!, input })));

/** Runs queued presses that fit the current state; others wait up to `SK.buffer` ms. */
function handleQueue(s: FightState, me: Brawler, now: number) {
  me.queue = freshPresses(me.queue, now, SK.buffer);
  while (me.queue.length) {
    const q = me.queue[0], dir = stickDir(q.x, q.y);
    if (me.ledge) {
      // From the ledge: jump off, drop, everything else climbs up.
      if (me.act) return;
      me.queue.shift();
      if (q.k === "j") { leaveLedge(me, now, SK.ledgeBlock); me.vy = SK.jump; me.airJumps = 1; }
      else if (q.k !== "b") startAct(me, "climb", now);
      continue;
    }
    if (now < me.hitUntil || me.helpless) return;
    // Combos: the next A inside the chain window continues the chain or finishes it by the stick.
    const def = me.act ? MOVES[me.act] : undefined;
    if (q.k === "a" && def?.chain && now - me.actAt >= def.chainFrom!) {
      const next = comboNext(me, def, dir);
      if (next) { me.queue.shift(); if (dir === 1 && !me.weapon) me.face = sign(q.x); startAct(me, next, now); continue; }
    }
    // Jump out of a block.
    if (q.k === "j" && isGuard(me.act)) endAct(me);
    if (me.act) return;
    me.queue.shift();
    if (q.k === "j") {
      if (me.ground >= 0) { me.ground = -1; me.vy = SK.jump; }
      else if (me.airJumps > 0) { me.airJumps--; me.vy = SK.airJump; me.vx = Math.abs(q.x) > .2 ? q.x * SK.air : me.vx * .5; emit(s, "airjump", "", [me.id]); }
    } else if (q.k === "a") {
      const highKick = !me.weapon && me.ground >= 0 && platformHigh(q.x, q.y);
      if (dir === 1 || highKick) me.face = sign(q.x);
      const act = highKick ? actsOf(me).high : attackFor(me, dir);
      if (act === "reload" && me.mags <= 0) { me.weapon = ""; me.ammo = 0; emit(s, "empty", "Blaster leer", [me.id]); continue; }
      startAct(me, act, now);
    } else if (q.k === "b") {
      startAct(me, "charge", now);
    } else if (q.k === "d") {
      if (now - me.dodgeAt < SK.dodgeGap) continue;
      if (me.ground >= 0) {
        if (dir === 1) { me.face = sign(q.x); me.dodgeAt = now; startAct(me, "roll", now); }
        else if (dir === 2) { me.dodgeAt = now; startAct(me, "parry", now); }
        else if (me.shield > 0) startAct(me, dir === 3 ? "blockLow" : "block", now);
      } else if (!me.airDodged) {
        me.airDodged = true; me.dodgeAt = now; startAct(me, "airDodge", now);
        const n = Math.hypot(q.x, q.y);
        me.vx = n > .3 ? q.x / n * SK.airDodgeSpeed : 0; me.vy = n > .3 ? -q.y / n * SK.airDodgeSpeed : 0;
      }
    } else if (q.k === "t") {
      if (me.weapon) { if (dir === 1) me.face = sign(q.x); startAct(me, "throw", now); }
      else {
        const item = nearestItem(s.game, me);
        if (item) { pickUp(s, me, item); startAct(me, "pickup", now); }
      }
    }
  }
}

function nearestItem(g: FightGame, me: Brawler) {
  let best: FightItem | undefined, d: number = SK.pickRange;
  for (const item of g.items) {
    const dd = Math.hypot(item.x - me.x, item.y - (me.y + .4));
    if (dd <= d) { d = dd; best = item; }
  }
  return best;
}
function pickUp(s: FightState, me: Brawler, item: FightItem) {
  s.game.items = s.game.items.filter(i => i.id !== item.id);
  me.weapon = item.kind; me.ammo = item.ammo; me.mags = item.mags;
  emit(s, "pickup", `${ITEM_NAMES[item.kind]} aufgenommen`, [me.id]);
}
function leaveLedge(me: Brawler, now: number, block: number) { me.ledge = 0; me.ledgeBlock = now + block; me.ground = -1; }

/** Same selection for the release preview and the actual move, including spent air recoveries. */
export function chargedMove(me: Brawler, dir: number, power: number): Act {
  const acts = actsOf(me);
  if (dir === 0 && me.ground >= 0 && !me.weapon) return power >= 1 ? acts.full : power >= .5 ? acts.half : acts.tap;
  if (dir === 2) return me.upUsed ? "" : acts.rise;
  if (dir === 3) return acts.fall;
  return me.ground >= 0 || !me.sideUsed ? acts.side : "";
}

/** Fire special: charge released (or full). Direction at release. */
function releaseCharge(me: Brawler, x: number, y: number, now: number) {
  const dir = stickDir(x, y), power = Math.min(1, (now - me.actAt) / SK.chargeMax);
  const act = chargedMove(me, dir, power);
  if (dir === 1) me.face = sign(x);
  if (!act) { endAct(me); return; }
  const def = MOVES[act];
  if (def.rise) { me.upUsed = true; me.ground = -1; }
  if (def.fall && me.ground >= 0) { me.ground = -1; me.vy = 7; }
  if (def.dash && me.ground < 0) me.sideUsed = true;
  startAct(me, act, now);
  me.power = power;
}

/** One sub-step of movement, moves and collisions for a fighter in play. */
function moveFighter(s: FightState, p: MatchPlayer, me: Brawler, now: number, h: number) {
  const input = inputOfPlayer(s, p), sx = Math.abs(input.x) > .2 ? input.x : 0, down = input.y > .65, upStick = -input.y > .5;
  // Moves end; charging fires on release or at full charge.
  if (me.act) {
    const t = now - me.actAt;
    if (me.act === "charge") {
      if (!input.hb || t >= SK.chargeMax) releaseCharge(me, input.x, input.y, now);
    } else if (me.act === "climb" && t >= MOVES.climb.ms) {
      const side = me.ledge; me.ledge = 0; me.x = side < 0 ? SK.stage.x0 + .6 : SK.stage.x1 - .6; me.y = SK.stage.top; me.ground = 0; me.vx = 0; me.vy = 0; endAct(me);
    } else if (!MOVES[me.act].fall && t >= MOVES[me.act].ms) endAct(me);
  }
  if (!isGuard(me.act) && me.shield < SK.shieldMax) me.shield = Math.min(SK.shieldMax, me.shield + SK.shieldRegen * h);
  handleQueue(s, me, now);
  if (me.act === "shoot" || me.act === "spell" || me.act === "throw" || me.act === "drink" || me.act === "reload" || (me.act && MOVES[me.act].shot)) actionEffect(s, me, input.x, input.y, now);

  // Ledge: hold on, climb with the stick towards the stage or up, let go down or away.
  if (me.ledge) {
    me.vx = 0; me.vy = 0;
    if (me.act === "climb") return;
    const towards = input.x * -me.ledge > .5;
    if (towards || upStick) startAct(me, "climb", now);
    else if (down || input.x * me.ledge > .5 || now - me.ledgeAt > SK.ledgeMax) leaveLedge(me, now, SK.ledgeBlock);
    return;
  }

  const stunned = now < me.hitUntil, act = me.act, t = now - me.actAt, def = act ? MOVES[act] : undefined;
  const dash = def?.dash, rise = def?.rise, fall = def?.fall, dashing = !!dash && inWindow(t, dash.from, dash.to), left = dash?.exit !== undefined && t >= dash.to ? dash.exit : Infinity;
  if (me.ground < 0) me.downAt = 0;
  // Horizontal control.
  if (me.ground >= 0) {
    if (!stunned && !act && sx) me.face = sign(sx);
    const target = !stunned && !act ? sx * SK.run : 0;
    if (def?.step && inWindow(t, def.step.from, def.step.to)) me.vx = me.face * def.step.vx;
    else if (dashing) me.vx = me.face * (dash.vx + dash.power * me.power);
    else if (act === "roll" && t < 300) me.vx = me.face * SK.rollSpeed;
    else me.vx = approach(Math.max(-left, Math.min(left, me.vx)), target, (target && Math.sign(target) === Math.sign(me.vx || target) ? SK.groundAccel : SK.friction) * h);
    // A short grace period lets the second thumb choose low guard or kick before dropping.
    me.downAt = me.ground > 0 && down && !stunned && !act ? me.downAt || now : 0;
    if (me.downAt && now - me.downAt >= 180) { me.ground = -1; me.dropUntil = now + 250; me.y -= .05; }
  } else if (stunned) {
    me.vx *= Math.exp(-SK.tumbleDrag * h);
  } else if (dash && t < dash.to) {
    me.vx = dashing ? me.face * (dash.vx + dash.power * me.power) : me.vx * Math.exp(-8 * h); me.vy = 0;
  } else if (act === "airDodge") {
    me.vx *= Math.exp(-3 * h); me.vy *= Math.exp(-3 * h);
  } else {
    if (!act && !me.helpless && sx) me.face = sign(sx);
    const control = act ? .5 : 1;
    me.vx = Math.max(-left, Math.min(left, me.vx));
    if (sx) me.vx = approach(me.vx, sx * SK.air, SK.airAccel * control * h);
    else me.vx = approach(me.vx, 0, SK.airDrag * h);
  }

  // Vertical.
  if (me.ground < 0) {
    if (rise && t < rise.to) { me.vy = rise.vy + rise.power * me.power; me.vx = approach(me.vx, sx * 4, 20 * h); }
    else if (fall && t >= fall.from) me.vy = fall.vy;
    else if (dash && t < dash.to) me.vy = 0;
    else if (act === "airDodge" && t < 300) { /* drifts along the dodge */ }
    else if (stunned) me.vy = Math.max(-SK.tumbleFall, me.vy - SK.tumbleGravity * h);
    else {
      const maxFall = act === "charge" ? 6 : down && me.vy < 2 && !act ? SK.fastFall : SK.fall;
      me.vy -= SK.gravity * h;
      if (down && me.vy < 2 && !act) me.vy = -SK.fastFall;
      me.vy = Math.max(-maxFall, me.vy);
    }
    if (rise && t >= def!.ms - 10) me.helpless = true;
  }

  // Integrate and collide.
  const px = me.x, py = me.y;
  me.x += me.vx * h; me.y += me.vy * h;
  if (me.ground >= 0) {
    if (onSurface(me.ground, me.x)) me.y = surfaceY(me.ground);
    else { me.ground = -1; if (me.act === "roll" || me.act === "swordDash" || (def?.step && def.guard === "low")) endAct(me); }
  }
  collideStage(me, px, py, now);
  if (me.ground < 0) {
    for (let i = 0; i < SK.platforms.length; i++) {
      const pl = SK.platforms[i];
      if (me.vy <= 0 && py >= pl.y - 1e-6 && me.y < pl.y && me.x >= pl.x0 && me.x <= pl.x1 && now >= me.dropUntil && !(down && !me.tumble && now >= me.hitUntil && !me.act)) { land(me, i + 1, now); break; }
    }
  }
  grabLedge(s, me, now);
}

function approach(v: number, target: number, delta: number) { return v < target ? Math.min(target, v + delta) : Math.max(target, v - delta); }

/** The main stage is a solid block: land on top, bump the sides and the bottom. */
function collideStage(me: Brawler, px: number, py: number, now: number) {
  const st = SK.stage, w = SK.halfW;
  if (me.ground >= 0) return;
  if (me.vy <= 0 && py >= st.top - 1e-6 && me.y < st.top && me.x >= st.x0 - .1 && me.x <= st.x1 + .1) { land(me, 0, now); return; }
  const inside = me.x > st.x0 - w && me.x < st.x1 + w && me.y < st.top && me.y + SK.height > st.bottom;
  if (!inside) return;
  if (py + SK.height <= st.bottom + 1e-6) { me.y = st.bottom - SK.height; me.vy = Math.min(0, me.vy); return; }
  if (px <= st.x0 - w + 1e-6 || me.x < (st.x0 + st.x1) / 2) { me.x = st.x0 - w; if (me.vx > 0) me.vx = now < me.hitUntil ? -me.vx * .3 : 0; }
  else { me.x = st.x1 + w; if (me.vx < 0) me.vx = now < me.hitUntil ? -me.vx * .3 : 0; }
}

function grabLedge(s: FightState, me: Brawler, now: number) {
  if (me.ground >= 0 || me.ledge || now < me.hitUntil || now < me.ledgeBlock || me.vy > 1) return;
  if (me.act && !MOVES[me.act].rise && me.act !== "airDodge" && !MOVES[me.act].air) return;
  const st = SK.stage, hands = me.y + SK.height;
  if (hands < st.top - .3 || hands > st.top + .9) return;
  for (const side of [-1, 1]) {
    const edge = side < 0 ? st.x0 : st.x1, out = (me.x - edge) * side;
    if (out < -.15 || out > 1.1) continue;
    if (Object.values(s.game.players).some(o => o.id !== me.id && o.ledge === side)) continue;
    endAct(me);
    me.ledge = side; me.ledgeAt = now; me.x = edge + side * (SK.halfW + .05); me.y = st.top - 1.6; me.vx = 0; me.vy = 0;
    me.face = side < 0 ? 1 : -1;
    me.airJumps = 1; me.upUsed = false; me.sideUsed = false; me.airDodged = false; me.helpless = false;
    if (me.ledgeInv) { me.invUntil = Math.max(me.invUntil, now + SK.ledgeInv); me.ledgeInv = false; }
    emit(s, "ledge", "", [me.id]);
    return;
  }
}

/** Projectile, drink, throw and reload effects at their moment in the move. */
function actionEffect(s: FightState, me: Brawler, x: number, y: number, now: number) {
  const t = now - me.actAt, g = s.game;
  if (me.fired) return;
  if (me.act === "reload" && t >= MOVES.reload.ms - 10) { me.fired = true; me.mags--; me.ammo = ITEM_AMMO.blaster[0]; emit(s, "reload", "Nachgeladen", [me.id]); return; }
  if (me.act === "drink" && t >= 800) {
    me.fired = true; me.dmg = Math.max(0, me.dmg - SK.heal); me.weapon = ""; me.ammo = 0;
    emit(s, "heal", `Geheilt: −${SK.heal} %`, [me.id]); return;
  }
  const kind: ShotKind | undefined = me.act === "shoot" ? "bullet" : me.act === "spell" ? "fireball" : me.act === "throw" ? (me.weapon === "bomb" ? "bomb" : "thrown") : me.act ? MOVES[me.act].shot : undefined;
  if (!kind || t < SHOTS[kind].at) return;
  me.fired = true;
  const def = SHOTS[kind], dir = stickDir(x, y);
  let vx = me.face * def.speed, vy = 0;
  if (kind === "bullet") { const a = (dir === 2 ? 25 : dir === 3 ? -25 : 0) * DEG; vx = me.face * def.speed * Math.cos(a); vy = def.speed * Math.sin(a); }
  else if (kind === "bomb" || kind === "thrown") { vx = me.face * def.speed * (dir === 2 ? .55 : 1); vy = dir === 2 ? 14 : dir === 3 ? -4 : 4; }
  const shot: FightShot = { id: g.nextId++, kind, item: kind === "thrown" ? me.weapon as ItemKind : "", owner: me.id, x: me.x + me.face * .5, y: me.y + 1.2, vx, vy, born: now, landed: -1, ammo: me.ammo, mags: me.mags };
  g.shots.push(shot);
  const own = kind === "glut" || kind === "walze";
  if (own) { /* Needs no item and leaves none. */ }
  else if (kind === "bullet") { me.ammo--; }
  else if (kind === "fireball") { me.ammo--; if (me.ammo <= 0) { me.weapon = ""; emit(s, "empty", "Zauberstab leer", [me.id]); } }
  else { me.weapon = ""; me.ammo = 0; me.mags = 0; }
  emit(s, kind === "bullet" ? "shot" : own || kind === "fireball" ? "spell" : "throw", "", [me.id]);
}

/** A fighter's body box: what hit circles must touch. */
export const bodyBox = (o: Brawler): Box => ({ x0: o.x - SK.halfW, x1: o.x + SK.halfW, y0: o.y, y1: o.y + SK.height });
/** Overlap of a hit circle with a fighter's body box. */
const touches = (o: Brawler, cx: number, cy: number, r: number) => circleTouchesBox({ x: cx, y: cy, r }, bodyBox(o));
/** The hit circles of a fighter's move active at `now` (charged radial hits grow with the charge). */
export function activeHits(me: Brawler, now: number): { box: HitBox; c: Circle }[] {
  const def = me.act ? MOVES[me.act] : undefined, t = now - me.actAt, out: { box: HitBox; c: Circle }[] = [];
  for (const box of def?.hits ?? []) {
    if (!inWindow(t, box.from, box.to)) continue;
    out.push({ box, c: { x: me.x + me.face * box.x, y: me.y + box.y, r: box.r * (box.radial && def!.charged ? 1 + .25 * me.power : 1) } });
  }
  return out;
}

export const isGuard = (act: Act) => act === "block" || act === "blockLow";
const lowAttack = (act: Act) => !!act && MOVES[act].guard === "low";
const highAttack = (act: Act) => !!act && MOVES[act].guard === "high";

type Hit = { dmg: number; base: number; grow: number; angle: number };
/** A hit circle, projectile or blast touching a fighter in this sub-step (`by` is credited for it). */
interface Contact { o: Brawler; by: Brawler | undefined; hit: Hit; dirX: number; scale: number; attack: Act; at: Circle; move: string; weight: HitWeight }
/** Contacts of a sub-step in canonical order: attackers by id, then projectiles by id; "boom" ends a blast. */
type Touch = Contact | "boom";

/** Collects the hits of active moves; each move hits a fighter once (`hitIds`). */
function collectMelee(list: Brawler[], now: number, out: Touch[]) {
  for (const me of list) {
    if (!me.act || now < me.hitUntil) continue;
    const def = MOVES[me.act];
    if (!def.hits) continue;
    const scale = def.charged ? 1 + .45 * me.power : 1;
    for (const { box, c } of activeHits(me, now)) {
      for (const o of list) {
        if (o === me || me.hitIds.includes(o.id) || invulnerable(o, now) || !touches(o, c.x, c.y, c.r)) continue;
        me.hitIds.push(o.id);
        out.push({ o, by: me, hit: box, dirX: box.radial ? sign(o.x - me.x) : me.face, scale, attack: me.act, at: c, move: me.act, weight: def.weight ?? "medium" });
      }
    }
  }
}

/**
 * Applies the contacts of a sub-step together, each judged against the state before any of them, so
 * mirrored hits trade. A parry or a fitting block catches a contact; blocks drain the shield in contact
 * order. Landed hits on one fighter add their damage, and each hit's knockback uses the new damage;
 * the strongest hit sets launch, hit stun and the K.o. credit (the strongest with an attacker; on a tie
 * the first in canonical order). A landed hit outweighs blocks of the same sub-step, and a hit attacker
 * loses its own move effects (they are applied first and overwritten).
 */
function resolveContacts(s: FightState, list: Touch[], now: number) {
  if (!list.length) return;
  const outcome = list.map(c => c === "boom" ? "" : c.o.act === "parry" && now - c.o.actAt < 160 ? "parry"
    : (c.o.act === "block" && !lowAttack(c.attack)) || (c.o.act === "blockLow" && !highAttack(c.attack)) ? "block" : "land");
  const dmgOf = (c: Contact) => Math.round(c.hit.dmg * c.scale);
  // Training: the last contact of the sub-step for the overlay, judged like all others.
  const training = s.game.training;
  let lastAt = list.length - 1;
  while (lastAt >= 0 && list[lastAt] === "boom") lastAt--;
  if (training && lastAt >= 0) {
    const c = list[lastAt] as Contact, o = outcome[lastAt];
    training.last = { at: now, by: c.by?.id ?? "", o: c.o.id, act: c.attack, hit: { ...c.at }, body: bodyBox(c.o),
      outcome: o === "parry" ? "Parade" : o === "block" ? "Block" : "Treffer", dmg: o === "land" ? dmgOf(c) : 0 };
  }
  const total = new Map<Brawler, number>();
  list.forEach((c, i) => { if (c !== "boom" && outcome[i] === "land") total.set(c.o, (total.get(c.o) ?? 0) + dmgOf(c)); });
  const kb = list.map((c, i) => c === "boom" || outcome[i] !== "land" ? 0
    : (c.hit.base + c.hit.grow * Math.min(999, c.o.dmg + total.get(c.o)!)) * (c.scale > 1 ? 1 + (c.scale - 1) * .6 : 1));
  const best = new Map<Brawler, number>(), credit = new Map<Brawler, number>(), guard = new Map<Brawler, number>();
  list.forEach((c, i) => {
    if (c === "boom") return;
    if (outcome[i] === "block") { const g = guard.get(c.o); if (g === undefined || c.hit.dmg * c.scale > (list[g] as Contact).hit.dmg * (list[g] as Contact).scale) guard.set(c.o, i); }
    if (outcome[i] !== "land") return;
    const b = best.get(c.o), cr = credit.get(c.o);
    if (b === undefined || kb[i] > kb[b]) best.set(c.o, i);
    if (c.by && (cr === undefined || kb[i] > kb[cr])) credit.set(c.o, i);
  });
  // The attackers first: a shoulder charge stops on the fighters it meets, a stomp bounces off.
  list.forEach((c, i) => {
    if (c === "boom" || outcome[i] !== "land" || !c.by || !c.attack) return;
    if (MOVES[c.attack].dash) c.by.vx *= .3;
    if (MOVES[c.attack].fall) { c.by.vy = 6; endAct(c.by); }
  });
  // Events in contact order; blocks and parries. Each names attacker, move, contact point and class for the views.
  const broke = new Set<Brawler>();
  const contact = (c: Contact, cls: HitClass) => ({ by: c.by?.id ?? "", move: c.move, ...contactPoint(c.at.x, c.at.y, bodyBox(c.o)), cls });
  list.forEach((c, i) => {
    if (c === "boom") { emit(s, "boom", "", []); return; }
    const o = c.o;
    if (outcome[i] === "parry") { emit(s, "block", "", [o.id], contact(c, "parry")); return; }
    if (outcome[i] === "block") {
      o.shield -= c.hit.dmg * c.scale * SK.shieldCost;
      if (!best.has(o) && guard.get(o) === i) o.vx = c.dirX * 3;
      if (o.shield > 0) { emit(s, "block", "", [o.id], contact(c, "block")); return; }
      o.shield = 0;
      if (broke.has(o)) return;
      broke.add(o);
      if (!best.has(o)) startAct(o, "broken", now);
      emit(s, "break", "Schild gebrochen!", [o.id], contact(c, "break"));
      return;
    }
    if (c.by) c.by.dealt += dmgOf(c);
    // Only the hit fighter: the devices vibrate for "hit" events that name them. A launch feels heavy.
    emit(s, kb[i] >= 15 ? "bighit" : "hit", "", [o.id], contact(c, kb[i] >= 15 ? "heavy" : c.weight));
  });
  for (const [o, i] of best) {
    const c = list[i] as Contact, k = kb[i], cr = credit.get(o);
    let angle = c.hit.angle;
    if (angle < 0 && o.ground >= 0) angle = 70;
    o.dmg = Math.min(999, o.dmg + total.get(o)!);
    o.vx = Math.cos(angle * DEG) * k * c.dirX; o.vy = Math.sin(angle * DEG) * k;
    if (o.ground >= 0 && o.vy > 0) o.ground = -1;
    if (o.ledge) { o.ledge = 0; o.ground = -1; o.ledgeBlock = now + 300; }
    o.hitUntil = now + SK.hitstunBase + k * SK.hitstunPerKb;
    o.tumble = k >= SK.tumbleKb;
    endAct(o); o.helpless = false; o.upUsed = false; o.sideUsed = false; o.queue = [];
    if (cr !== undefined) { o.lastHitBy = (list[cr] as Contact).by!.id; o.lastHitAt = now; }
  }
}

/** Moves projectiles; their contacts join the sub-step's list (a thrown item drops where it hits). */
function moveShots(s: FightState, list: Brawler[], now: number, h: number, out: Touch[]) {
  const g = s.game;
  const keep: FightShot[] = [];
  for (const shot of g.shots) {
    const def = SHOTS[shot.kind];
    const py = shot.y;
    if (shot.landed < 0) { shot.vy -= def.gravity * h; shot.x += shot.vx * h; shot.y += shot.vy * h; }
    let gone = now - shot.born > def.life || Math.abs(shot.x) > SK.blast.x || shot.y < SK.blast.bottom;
    // Bombs and thrown items land on surfaces; bullets and fireballs stop at the stage.
    const surface = landingSurface(shot.x, py, shot.y);
    const st = SK.stage, inStage = shot.x > st.x0 && shot.x < st.x1 && shot.y < st.top && shot.y > st.bottom;
    if (shot.landed < 0 && (surface !== undefined || inStage)) {
      if (shot.kind === "bomb") { shot.landed = now; shot.vx = 0; shot.vy = 0; if (surface !== undefined) shot.y = surface; }
      else if (shot.kind === "thrown") { dropItem(g, shot, now); gone = true; }
      else if (inStage) gone = true;
    }
    if (shot.kind === "bomb" && shot.landed >= 0 && now - shot.landed >= SHOTS.bomb.fuse) { explode(s, shot, list, now, out); gone = true; }
    if (!gone) {
      for (const o of list) {
        if ((o.id === shot.owner && now - shot.born < 400) || invulnerable(o, now) || !touches(o, shot.x, shot.y, def.r)) continue;
        if (shot.kind === "bomb") { explode(s, shot, list, now, out); gone = true; break; }
        out.push({ o, by: g.players[shot.owner], hit: def.hit, dirX: sign(shot.vx || o.x - shot.x), scale: 1, attack: "", at: { x: shot.x, y: shot.y, r: def.r }, move: shot.kind, weight: def.weight });
        if (shot.kind === "thrown") dropItem(g, { ...shot, vx: 0 }, now);
        gone = true; break;
      }
    }
    if (gone && shot.kind === "bomb" && shot.landed < 0 && now - shot.born > def.life) explode(s, shot, list, now, out);
    if (!gone) keep.push(shot);
  }
  g.shots = keep;
}

function explode(s: FightState, shot: FightShot, list: Brawler[], now: number, out: Touch[]) {
  const owner = s.game.players[shot.owner];
  for (const o of list) {
    if (invulnerable(o, now) || !touches(o, shot.x, shot.y, SHOTS.bomb.radius)) continue;
    out.push({ o, by: o.id === shot.owner ? undefined : owner, hit: SHOTS.bomb.hit, dirX: sign(o.x - shot.x || 1), scale: 1, attack: "", at: { x: shot.x, y: shot.y, r: SHOTS.bomb.radius }, move: "bomb", weight: SHOTS.bomb.weight });
  }
  out.push("boom");
}

/** A surface crossed from above between two heights at x (y of its top), else undefined. */
function landingSurface(x: number, py: number, y: number): number | undefined {
  const st = SK.stage;
  if (py >= st.top && y < st.top && x >= st.x0 && x <= st.x1) return st.top;
  for (const pl of SK.platforms) if (py >= pl.y && y < pl.y && x >= pl.x0 && x <= pl.x1) return pl.y;
  return undefined;
}

function dropItem(g: FightGame, shot: FightShot, now: number) {
  if (!shot.item) return;
  g.items.push({ id: g.nextId++, kind: shot.item, x: Math.max(SK.stage.x0 - 2, Math.min(SK.stage.x1 + 2, shot.x)), y: shot.y, vy: 0, ground: false, until: now + SK.itemLife, ammo: shot.ammo, mags: shot.mags });
}

function moveItems(s: FightState, now: number, h: number) {
  const g = s.game;
  for (const item of g.items) {
    if (item.ground) continue;
    const py = item.y;
    item.vy = Math.max(-16, item.vy - SK.itemGravity * h); item.y += item.vy * h;
    const surface = landingSurface(item.x, py, item.y);
    if (surface !== undefined) { item.y = surface; item.vy = 0; item.ground = true; }
  }
  g.items = g.items.filter(item => now < item.until && item.y > SK.blast.bottom);
}

function spawnItem(s: FightState, now: number) {
  const g = s.game;
  g.nextItem = now + SK.itemGapMin + Math.floor(random(s) * (SK.itemGapMax - SK.itemGapMin));
  if (g.items.length >= SK.itemMax) return;
  const total = ITEM_KINDS.reduce((sum, k) => sum + ITEM_WEIGHT[k], 0);
  let roll = random(s) * total, kind: ItemKind = "sword";
  for (const k of ITEM_KINDS) { roll -= ITEM_WEIGHT[k]; if (roll < 0) { kind = k; break; } }
  const surfaces = [{ x0: SK.stage.x0 + 1, x1: SK.stage.x1 - 1 }, ...SK.platforms.map(pl => ({ x0: pl.x0 + .4, x1: pl.x1 - .4 }))];
  const surface = surfaces[Math.floor(random(s) * surfaces.length)], x = surface.x0 + random(s) * (surface.x1 - surface.x0);
  const [ammo, mags] = ITEM_AMMO[kind];
  g.items.push({ id: g.nextId++, kind, x: Math.round(x * 100) / 100, y: 11, vy: 0, ground: false, until: now + SK.itemLife, ammo, mags });
  emit(s, "spawn", "", []);
}

/** Leaving the blast zone costs a life; the last hitter scores the K.o. */
function checkBlast(s: FightState, me: Brawler, now: number) {
  const b = SK.blast;
  if (me.y > b.top && now >= me.hitUntil) { me.y = b.top; me.vy = Math.min(0, me.vy); }
  if (Math.abs(me.x) <= b.x && me.y >= b.bottom && me.y <= b.top) return;
  // Training keeps every life: the partner and the developer come back endlessly.
  if (!s.game.training) me.lives--;
  me.falls++;
  const by = now - me.lastHitAt <= SK.koCredit ? s.game.players[me.lastHitBy] : undefined;
  if (by && by !== me) by.kos++;
  me.weapon = ""; me.ammo = 0; me.mags = 0; me.ledge = 0; me.queue = []; endAct(me); me.vx = 0; me.vy = 0;
  if (me.lives <= 0) { me.outAt = now; emit(s, "lost", "Ausgeschieden!", [me.id]); }
  else { me.respawnAt = now + SK.respawnMs; emit(s, "out", "K.o.!", [me.id]); }
}

function respawn(me: Brawler, now: number) {
  me.respawnAt = -1; me.x = RESPAWN_X[me.slot % RESPAWN_X.length]; me.y = SK.spawnY; me.vx = 0; me.vy = 0; me.dmg = 0; me.ground = -1;
  me.invUntil = now + SK.respawnInv; me.hitUntil = 0; me.tumble = false; me.airJumps = 1; me.upUsed = false; me.sideUsed = false;
  me.airDodged = false; me.helpless = false; me.shield = SK.shieldMax; me.lastHitBy = ""; me.lastHitAt = -1e9; me.ledgeInv = true;
}

/** Pushes overlapping fighters on the ground apart a little (no blocking). */
function separate(list: Brawler[], h: number) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (Math.abs(a.y - b.y) > 1 || Math.abs(a.x - b.x) >= SK.halfW * 1.6) continue;
    const push = (a.x <= b.x ? -1 : 1) * 2.5 * h;
    a.x += push; b.x -= push;
  }
}

function step(s: FightState, dt: number) {
  const g = s.game, h = dt / SK.substeps, order = byId(s.players);
  for (let k = 0; k < SK.substeps; k++) {
    const now = s.time - dt * 1000 + (k + 1) * h * 1000;
    if (g.endAt >= 0) continue;
    for (const p of order) {
      const me = g.players[p.id];
      if (p.gone || me.outAt >= 0) continue;
      if (me.respawnAt >= 0) { if (now >= me.respawnAt) respawn(me, now); else continue; }
      moveFighter(s, p, me, now, h);
      checkBlast(s, me, now);
    }
    const inPlay = order.filter(p => !p.gone).map(p => g.players[p.id]).filter(alive);
    separate(inPlay.filter(me => me.ground >= 0), h);
    // Hits of this sub-step: first all contacts, then all at once.
    const contacts: Touch[] = [];
    collectMelee(inPlay, now, contacts);
    moveShots(s, inPlay, now, h, contacts);
    resolveContacts(s, contacts, now);
    moveItems(s, now, h);
    if (now >= g.nextItem && !g.training) spawnItem(s, now);
  }
  const standing = s.players.filter(p => !p.gone && g.players[p.id].outAt < 0);
  if (g.endAt < 0 && standing.length <= 1) {
    g.endAt = s.time; g.winner = standing[0]?.id; g.decided = true;
    if (g.winner) emit(s, "win", "Spiel!", [g.winner]);
  }
  if (g.endAt >= 0 && s.time - g.endAt >= SK.endDelay) s.done = true;
}

function press(s: FightState, p: MatchPlayer, kind: Press, _at: number, value: number) {
  const me = s.game.players[p.id];
  if (!me || p.gone || me.outAt >= 0 || s.game.endAt >= 0) return;
  const k = kind === "a" ? "a" : kind === "b" ? "b" : value === 1 ? "j" : value === 2 ? "d" : value === 3 ? "t" : undefined;
  if (!k) return;
  const queued: Queued = { k, x: p.input.x, y: p.input.y, at: s.time };
  // Jump and attack or special in the same step: the jump goes first, so the attack happens in the air.
  const before = k === "j" ? me.queue.findIndex(q => q.at === s.time && (q.k === "a" || q.k === "b")) : -1;
  if (before >= 0) { if (me.queue.length < PRESS_MAX) me.queue.splice(before, 0, queued); }
  else queuePress(me.queue, queued);
}

// ---- bots ------------------------------------------------------------------------------------

function botIntent(s: FightState, id: string): BotIntent {
  const g = s.game, me = g.players[id];
  if (!me || !alive(me) || g.endAt >= 0) return {};
  const st = SK.stage, salt = hash(`${id}:${Math.floor(s.time / 350)}`), roll = (salt % 1000) / 1000;
  const toward = (x: number) => x > me.x ? 1 : -1;
  // Hanging: climb up after a moment.
  if (me.ledge) return s.time - me.ledgeAt > 250 + (salt % 400) ? { x: -me.ledge, command: roll < .3 ? 1 : undefined } : {};
  // Charging: hold until the planned power, then release in the chosen direction.
  if (me.act === "charge") {
    const others = Object.values(g.players).filter(o => o.id !== id && alive(o));
    const target = others.sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    const offstage = me.x < st.x0 || me.x > st.x1;
    const hold = !offstage && s.time - me.actAt < 150 + (salt % 500);
    return offstage ? { x: toward(0) * .3, y: -1, hb: false } : { x: target ? toward(target.x) : me.face, hb: hold };
  }
  // Recovery: back towards the stage, jump, then the rocket.
  const offstage = me.x < st.x0 - .2 || me.x > st.x1 + .2;
  if (offstage || (me.ground < 0 && me.y < st.top - .5)) {
    const x = toward(0);
    if (me.helpless || me.act || s.time < me.hitUntil) return { x };
    if (me.vy < 0 && me.airJumps > 0 && me.y < st.top + 1.5) return { x, command: 1 };
    if (me.vy < 0 && !me.upUsed && me.y < st.top - .4) return { x: x * .4, y: -1, pressB: true, hb: false };
    if (me.vy < 0 && !me.sideUsed && me.y > st.top - 1.5 && Math.abs(me.x) - st.x1 > 2.5) return { x, pressB: true, hb: false };
    return { x };
  }
  if (g.training) return trainingIntent(s, me, g.training);
  const combo = botCombo(s, me, roll);
  if (combo) return combo;
  if (me.act || s.time < me.hitUntil) return {};
  // Presses only on the bot's own beat (every 200 ms), moving in between.
  const intent = botOnStage(s, me, roll), beat = (Math.floor(s.time / 50) + hash(id)) % 4 === 0;
  return beat || intent.hb ? intent : { x: intent.x, y: intent.y };
}

/** Inside a jab's chain window with a target in reach: on towards it, so the second jab ends with the front kick. */
function botCombo(s: FightState, me: Brawler, roll: number): BotIntent | undefined {
  const def = me.act ? MOVES[me.act] : undefined, t = s.time - me.actAt;
  if (!def?.chain || me.weapon || t < def.chainFrom! || t >= def.chainFrom! + 50 || roll >= .6) return undefined;
  const target = Object.values(s.game.players).filter(o => o.id !== me.id && alive(o))
    .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  if (!target || Math.abs(target.x - me.x) > 1.6 || Math.abs(target.y - me.y) > 1.2) return undefined;
  // The Schattenklan now and then plays its long string to the end.
  return { x: me.faction === "schatten" && roll < .25 ? 0 : sign(target.x - me.x), pressA: true };
}

/**
 * The training partner on the stage (recovery and ledge as above): stands, blocks high or low without a
 * gap (the next block waits in the buffer while the current one ends), jumps every 1.2 s or attacks
 * with the jab chain from close range. Deterministic: time and id only.
 */
function trainingIntent(s: FightState, me: Brawler, training: CombatTraining): BotIntent {
  const g = s.game, mode = trainingModeAt(training, me.id, s.time, hash), stunned = s.time < me.hitUntil;
  const target = Object.values(g.players).filter(o => o.id !== me.id && alive(o))
    .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  if (mode === "blocken" || mode === "blocken-tief") {
    const y = mode === "blocken" ? 0 : 1;
    if (isGuard(me.act)) return s.time - me.actAt >= MOVES.block.ms - 50 ? { command: 2, y } : { y };
    return me.act || stunned || me.ground < 0 ? { y } : { command: 2, y };
  }
  if (me.act || stunned) return {};
  if (mode === "springen") return me.ground >= 0 && Math.floor(s.time / 50) % 24 === 0 ? { command: 1 } : {};
  if (mode !== "angreifen" || !target) return {};
  const dx = target.x - me.x, beat = (Math.floor(s.time / 50) + hash(me.id)) % 4 === 0;
  if (Math.abs(dx) > 1.1 || Math.abs(target.y - me.y) > 1) return { x: sign(dx) };
  return sign(dx) !== me.face ? { x: sign(dx) * .5 } : beat ? { pressA: true } : {};
}

function botOnStage(s: FightState, me: Brawler, roll: number): BotIntent {
  const g = s.game, id = me.id, st = SK.stage, toward = (x: number) => x > me.x ? 1 : -1;
  const others = Object.values(g.players).filter(o => o.id !== id && alive(o) && o.x > st.x0 - 1 && o.x < st.x1 + 1);
  // Weapons first when one lies close and the hands are empty.
  if (!me.weapon) {
    const item = g.items.filter(i => i.ground && Math.abs(i.y - me.y) < 1.5).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (item && Math.abs(item.x - me.x) < 6) {
      if (Math.hypot(item.x - me.x, item.y - me.y - .4) < SK.pickRange * .9) return { command: 3 };
      return { x: toward(item.x) };
    }
  }
  if (me.weapon === "potion" && me.dmg > 40) return { pressA: true };
  const target = others.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  if (!target) return { x: Math.abs(me.x) > 3 ? toward(0) : 0 };
  const dx = target.x - me.x, dy = target.y - me.y, adx = Math.abs(dx);
  const facing = sign(dx) === me.face;
  // Keep away from the edges unless the target is there.
  const nearEdge = me.x < st.x0 + 1 || me.x > st.x1 - 1;
  // Ranged weapons from afar.
  if ((me.weapon === "blaster" || me.weapon === "wand") && Math.abs(dy) < 1 && adx < (me.weapon === "blaster" ? 11 : 8)) {
    if (!facing) return { x: sign(dx) * .5 };
    return roll < .45 ? { pressA: true } : {};
  }
  if (me.weapon === "bomb" && adx < 8 && adx > 2.5 && Math.abs(dy) < 2) return facing ? { command: 3, x: sign(dx) } : { x: sign(dx) * .5 };
  // Under a target above: up attacks; a target far above: jump.
  if (adx < 1.2 && dy > 1 && dy < 3) return roll < .5 ? { pressA: true, y: -1 } : {};
  if (dy > 2 && adx < 3 && me.ground >= 0) return { x: sign(dx), command: 1 };
  if (dy < -1.5 && me.ground > 0 && adx < 3) return { y: 1 };
  // In reach: attack, sometimes the charged shoulder charge at high damage, block now and then.
  if (adx < 1.4 && Math.abs(dy) < 1.2) {
    if (target.act && target.act !== "charge" && roll > .8 && me.ground >= 0) return { command: 2, y: lowAttack(target.act) ? 1 : 0 };
    if (facing && !me.weapon && me.ground >= 0) {
      if (roll < .08) return { pressA: true, y: 1 };
      if (roll < .14) return { pressA: true, x: sign(dx) * .7, y: -.7 };
      if (roll < .19) return { pressB: true };
    }
    if (target.dmg > 80 && roll < .25 && me.ground >= 0) return { x: sign(dx), pressB: true, hb: true };
    if (roll < .55) return { x: facing ? 0 : sign(dx), pressA: true };
    if (roll < .7) return { x: sign(dx), pressA: true };
    return {};
  }
  if (adx < 4 && Math.abs(dy) < 1 && roll < .08 && me.ground >= 0) return { x: sign(dx), pressB: true, hb: false };
  // The chain and the fireball reach farther than a fist.
  if (me.faction !== "garde" && facing && !me.weapon && me.ground >= 0 && Math.abs(dy) < 1 && adx < (me.faction === "schatten" ? 3.2 : 7) && roll > .8) return { pressB: true };
  if (nearEdge && (target.x - me.x) * sign(me.x) > 0) return { x: -sign(me.x) };
  return { x: sign(dx) * (adx > 2 ? 1 : .6), command: dy > 1.5 && me.ground >= 0 && roll < .3 ? 1 : undefined };
}

// ---- training (developers) ---------------------------------------------------------------------

/** Turns a fresh match into a training match (developer view only): partner behaviour, endless lives, no items. */
export function startFightTraining(s: FightState, mode: TrainingMode) {
  s.game.training = { ...s.game.training, mode };
}
/** Training tool: sets a fighter's damage in percent. */
export function setFightDamage(s: FightState, id: string, dmg: number) {
  const me = s.game.players[id];
  if (!s.game.training || !me) throw new Error("Nur im Training.");
  me.dmg = Math.max(0, Math.min(999, Math.round(dmg)));
}
const GUARD_NAMES: Partial<Record<Act, string>> = { block: "hoch", blockLow: "tief", parry: "Parade" };
/** Overlay data at the view's time from the rules' own functions (body box, active hit circles). */
export function fightDebug(s: FightState, viewer: string): CombatDebug {
  const g = s.game, now = s.time;
  const fighters = byId(Object.values(g.players)).filter(alive).map(me => {
    const def = me.act ? MOVES[me.act] : undefined, t = now - me.actAt, { phase, window } = movePhase(def?.hits, t);
    return { id: me.id, body: bodyBox(me), hits: now < me.hitUntil ? [] : activeHits(me, now).map(h => h.c), act: me.act, t: me.act ? t : 0, phase, window,
      inv: invulnerable(me, now), guard: me.act === "parry" && t >= 160 ? "" : GUARD_NAMES[me.act] ?? "" };
  });
  const queue = (g.players[viewer]?.queue ?? []).map(q => ({ a: "Angriff", b: "Spezial", j: "Sprung", d: "Block", t: "Aufheben" })[q.k]);
  return { time: now, fighters, queue, last: g.training?.last };
}

// ---- module ----------------------------------------------------------------------------------

/** The match game for both variants: the minigame (short, 2 lives) and the standalone game (3 lives). */
export function schulterkampfModule(id: string, lives: number, minutes: number): MatchModule<FightGame> {
  return {
    id,
    eventBurstMs: 100, // two snapshots at 20 Hz, including a missed update
    meta: {
      name: "Super Schulterkampf", seconds: minutes * 60 + 2, players: [2, 3, 4, 5, 6], hz: 20,
      instruction: `Hau die anderen aus der Arena: Je mehr Schaden jemand hat, desto weiter fliegt er. Jeder hat ${lives} Leben – wer zuletzt noch steht, gewinnt.`,
      rules: `Plattformkampf von der Seite, Handy quer halten. Treffer erhöhen den Schaden in Prozent; je höher er ist, desto weiter fliegt man beim nächsten Treffer. Wer die Arena verlässt, verliert ein Leben (${lives} Leben) und kommt nach kurzer Zeit oben zurück. Deine Figur bestimmt deine Angriffe: Jede Fraktion hat eigene Schläge, Tritte, Spezials und Bewegungen, die Eingaben sind für alle gleich. Ohne Gegenstand schlägst du mit Angriff drei- bis viermal hintereinander, seitlich und im Laufen mit einem Schritt nach vorn. Oben, schräg oben und unten geben eigene Treffer, auch als Abschluss nach den Schlägen; nach zwei Schlägen beendet auch seitlich die Folge. In der Luft greifst du nach vorn, oben oder unten an. Block schützt oben und mittig, unten + Block tief und mittig. Oben + Block pariert kurz beide Höhen. Seitlich rollst du, in der Luft weichst du aus. Spezial im Stand ohne Gegenstand wirkt getippt, ab 0,4 s und bei voller Ladung (0,8 s) verschieden; mit einer Richtung beim Loslassen geht es seitlich, nach oben oder nach unten. ${FACTIONS.map(f => `${FACTION_INFO[f].name}: ${FIGHT_SPECIALS[f].map(row => row.name).join(", ")}`).join(". ")}. Doppelsprung und das Spezial nach oben retten dich zur Kante. Waffen fallen vom Himmel: Schwert, Blaster (6 Schuss, nachladen), Zauberstab, Wurfbombe und Kräutertrank (−${SK.heal} %). „Aufheben“ nimmt sie auf, mit Waffe wirft es sie. Wer zuletzt noch Leben hat, gewinnt; nach ${minutes} Minuten entscheiden Leben, dann weniger Schaden.`,
      controls: "Angriff mehrmals, → mit Schritt · Angriff + ↑, ↗ oder ↓ · 2 Schläge, dann → Abschluss · Block + ↓ tief, ↑ Parade, → Rolle · Spezial halten · Sprung · Aufheben/Werfen.",
      look: { icon: "💥", action: "Hauen, aufladen, rausrempeln", hint: "Angriff + ↑, ↗ oder ↓ · Block + ↓ tief · Spezial halten", goal: `Als Letzter mit Leben (${lives})` }
    },
    create(s) {
      const g: FightGame = { lives, players: {}, items: [], shots: [], nextId: 1, nextItem: SK.itemFirst, endAt: -1, decided: false };
      s.players.forEach((p, i) => { g.players[p.id] = newBrawler(p.id, i, START_X[i % START_X.length], lives, figureFaction(p.characterId) ?? "garde"); });
      s.game = g;
      return g;
    },
    step,
    press,
    remove(s, pid) {
      const me = s.game.players[pid];
      if (me && me.outAt < 0) { me.outAt = s.time; me.lives = 0; me.respawnAt = -1; me.ledge = 0; }
    },
    standings(s) {
      const g = s.game;
      return rank(s.players.map(p => {
        const me = g.players[p.id], out = me.outAt >= 0;
        return { id: p.id, score: me.kos,
          detail: `${out ? "ausgeschieden" : `${me.lives} Leben · ${Math.round(me.dmg)} %`} · ${me.kos} K.o.`,
          keys: [presence(p), out ? 0 : 1, out ? me.outAt : 0, me.lives, -Math.round(me.dmg), me.kos] };
      }));
    },
    finish(s) { s.game.decided = true; },
    publicGame(s, viewer) {
      // The hit lists and the viewer's own waiting presses let Unity's prediction continue exactly.
      const g = s.game, players: Record<string, Brawler> = {};
      for (const [pid, me] of Object.entries(g.players)) players[pid] = { ...me, hitIds: [...me.hitIds], queue: pid === viewer ? me.queue.map(q => ({ ...q })) : [] };
      return { ...g, players, items: g.items.map(i => ({ ...i })), shots: g.shots.map(x => ({ ...x })) };
    },
    bot: (s, id) => botIntent(s as FightState, id)
  };
}

/** Minigame in the pools (Inselparty, Freies Minispiel, Schlag den GoldenSchmidt). */
export const schulterkampf = schulterkampfModule("schulterkampf", 2, 2.5);
/** The standalone game behind its own tile: three lives, longer limit. */
export const schulterkampfVoll = schulterkampfModule("schulterkampfvoll", 3, 7);

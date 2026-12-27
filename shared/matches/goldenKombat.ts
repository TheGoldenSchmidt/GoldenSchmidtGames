import type { CharacterId } from "../characters";
import { contactPoint, type HitClass } from "./combat/feedback";
import { byId, inWindow } from "./combat/contact";
import { duelDir, platformHigh, freshPresses, queuePress, type DuelDir } from "./combat/input";
import { circleTouchesBox, movePhase, trainingModeAt, type Box, type Circle, type CombatDebug, type CombatTraining, type TrainingMode } from "./combat/training";
import { emit, hash, inputOfPlayer, presence, random, rank, type BotIntent, type MatchHit, type MatchModule, type MatchPlayer, type MatchState, type Press } from "./types";

/**
 * Golden Kombat – a one-on-one fighting game seen from the side. The faction decides normals,
 * strings, specials, the ulti and the fatality. Every playable figure belongs to one for good
 * (`FIGURE_FACTION`); a fighter without one picks from `FREE_FACTIONS` at the start. Best of three rounds (at most five with draws);
 * whoever takes the deciding round may finish the dizzy opponent with a fatality.
 *
 * World units are metres: x to the right, y up, the floor at y = 0, walls at the arena ends.
 * Controls (`MatchInput`): stick (x right, y down as on every device; legacy up = jump, down = crouch),
 * held `ha` = block, A = punch or directional attack with hb, B = legacy kick, commands: see `GK_CMD`.
 * Presses wait up to `GK.buffer` ms and run at the next fixed sub-step, so string timing
 * does not depend on the network packet that carried them.
 */
export type Faction = "garde" | "schatten" | "flammen";
export const FACTIONS: readonly Faction[] = ["garde", "schatten", "flammen"];
/** What a fighter without a faction of its own may pick (none of the figures of the games). The Flammenteufel fight with clips the stand-ins do not have. */
export const FREE_FACTIONS: readonly Faction[] = ["garde", "schatten"];
/** Every figure of the games fights with the skills of its faction. */
export const FIGURE_FACTION: Readonly<Record<CharacterId, Faction>> = {
  rig_sonnenschmied: "garde", lab_schmidt_forge: "garde", rig_max: "garde", lab_max_forge: "garde",
  lab_goldie_forge: "schatten", lab_lil_forge: "schatten",
  lab_kroesus: "flammen", lab_mili: "flammen"
};
export const figureFaction = (id: CharacterId | undefined): Faction | undefined => id && FIGURE_FACTION[id];
export const FACTION_INFO: Record<Faction, { name: string; text: string }> = {
  garde: { name: "Goldene Garde", text: "Schwere Rüstung, harte Treffer, Goldmünzen, Goldstatue und Konter mit dem Goldschild." },
  schatten: { name: "Schattenklan", text: "Schnell, lange Kombos, Wurfklinge, Sichelkette, Teleport und Rutschtritt." },
  flammen: { name: "Flammenteufel", text: "Feuer auf jede Entfernung: Feuerball, Teleport in der Stichflamme und eine Giftwolke, die benebelt." }
};

/** Commands carried in `MatchInput.n`. */
export const GK_CMD = { special: 1, super: 2, throw: 3, block: 4, specialV2: 5, jump: 6, dash: 7, garde: 10, schatten: 11, flammen: 12 } as const;

export const GK = {
  substeps: 5,
  arena: { x0: -7, x1: 7 },
  startX: 2.3,
  /** Largest distance between both fighters (the camera keeps both in view). */
  maxGap: 9,
  halfW: .36, height: 1.8, crouch: 1.1,
  walk: { garde: 3, schatten: 3.6, flammen: 3.3 }, back: { garde: 2.3, schatten: 2.8, flammen: 2.6 },
  gravity: 34, jumpVy: 12.5, jumpVx: 3.4,
  /** Launched fighters fall a little slower so juggles are possible; each juggle hit adds weight. */
  juggleGravity: 28, juggleWeight: .14,
  friction: 28,
  hp: 100, wins: 2, maxRounds: 5,
  roundMs: 60000,
  selectMs: 15000, vsMs: 2000, introMs: 1800, fightCall: 1100, koMs: 2600, finishMs: 6500, fatalityMs: 4600, endMs: 2200,
  buffer: 200,
  meterMax: 100, breakerCost: 50, breakerInv: 450,
  /** Boosted special (block held + Spezial): a third of the meter. */
  boostCost: 33,
  /** Block let go this many ms ago still boosts, so one thumb can change from Block to Spezial. */
  boostGrace: 200,
  /**
   * Only one's own good actions fill the meter: per point of damage dealt, per blocked blow, per Goldschild catch,
   * per dodged blow (evade step, teleport, duck, jump) or freed throw. Taking hits, whiffing or being blocked gives nothing.
   */
  gain: { damage: 1, block: 4, parry: 8, dodge: 8 },
  /** One dodge counts at most this often (ms); it counts once the blow or projectile has passed without touching. */
  dodgeEvery: 700, dodgeShot: 200,
  /** Below this energy one's own good actions fill the meter this much faster. */
  comebackHp: 30, comebackGain: 1.5,
  /** A blocked first blow ends the ulti: the attacker staggers this long, longer than the blocker is held. */
  ultiRecoil: 700,
  downMs: 650, getupMs: 320, landMs: 80,
  throwRange: 1.3, throwAt: 110,
  /** A throw holds both fighters this long after the grip; the held fighter's throw button frees them. */
  grabMs: 300,
  /** An escaped throw pushes both apart; they slide this long. */
  escapeMs: 260,
  /** A neutral opener still becomes the move of a direction that comes this many ms after the tap. */
  lateAim: 50,
  /** Goldschild: a hit inside this window (ms into the move) is caught and countered. */
  parry: [70, 520] as const, boostParry: [30, 640] as const, counterDmg: 12, boostCounterDmg: 18,
  /** Giftwolke: whoever was dazed by it only takes the hit for this long afterwards, so nobody is dazed over and over. */
  gasSafe: 8000,
  /** Teleports on the ground: the fighter appears behind the opponent this many ms into the move. */
  warpAt: 260,
  /** Ulti: once its first blow lands both stand this far apart until the last one. */
  ultiGap: 1.15,
  /** Direction inputs older than this do not count towards a fatality. */
  historyMs: 2200
} as const;

export type Level = "high" | "mid" | "low" | "over";
export const LEVEL_NAMES: Record<Level, string> = { high: "hoch", mid: "mittel", low: "tief", over: "Überkopf" };
/**
 * One hit: a circle relative to the feet (x along the facing), active from…to ms into the move.
 * `stun`/`block`: stun in ms on hit/block; `push`: slide speed (m/s); `launch`: [vx, vy] into the air.
 * `link`: only lands if an earlier hit of the same move landed (super sequences).
 */
export interface Hit { from: number; to: number; x: number; y: number; r: number; dmg: number; level: Level; stun: number; block: number; push: number; launch?: readonly [number, number]; chip?: number; link?: boolean;
  /** Knocks down (with `launch`); once up again the target stays dazed for this many ms (see `GK.gasSafe`). */
  daze?: number;
  /** First blow of an ulti: if it lands, the opponent is caught and the ulti runs to its end (`Move.ulti`). */
  seize?: boolean }
export interface Move {
  ms: number; hits?: Hit[];
  /** Next move of a string for Schlag (a) or Tritt (b) when pressed from `from` ms on. */
  next?: { a?: string; b?: string; from: number };
  /** String ender: its name is announced when it finishes a combo of three or more hits. */
  name?: string;
  /** Forward push along the facing between from…to ms (m/s). */
  step?: readonly [number, number, number];
  /** Invulnerable between from…to ms. */
  inv?: readonly [number, number];
  /** Low profile: crouching hurt box during the move. */
  low?: boolean;
  /** Jump attack: ends on landing. */
  air?: boolean;
  special?: boolean;
  shot?: { at: number; kind: ShotKind };
  /** Rises from `at` ms with the given vertical speed (rising uppercut). */
  rise?: readonly [number, number];
  /** Air special: at the start the fighter dives with this speed along the facing and vertically (m/s). */
  dive?: readonly [number, number];
  /** Air special: at this ms the fighter appears above the opponent and drops. */
  port?: number;
  /** Air special: hops up once more and strikes the ground this many ms after the start (second value) from any height, moving towards the opponent at up to this speed (first, m/s); goes on with its recovery after the landing. */
  slam?: readonly [number, number];
  /** Dash: from this ms on any press or the held block ends the move early. */
  cancel?: number;
  /** An ulti after its first blow: its hits need no contact, each lands at `from` ms on the caught opponent, the last one launches. */
  ulti?: boolean;
}

const hit = (from: number, to: number, x: number, y: number, r: number, dmg: number, level: Level, stun: number, block: number, push: number, extra: Partial<Hit> = {}): Hit =>
  ({ from, to, x, y, r, dmg, level, stun, block, push, ...extra });
/** A blow of a running ulti: only its moment and damage count. */
const beat = (at: number, dmg: number, extra: Partial<Hit> = {}): Hit => hit(at, at + 60, GK.ultiGap, 1.2, .4, dmg, "mid", 0, 0, 0, extra);

/**
 * All moves, prefixed by faction (g = Goldene Garde, s = Schattenklan, f = Flammenteufel). Frame data in ms,
 * damage in hit points of 100. Uppercut (↓ Schlag) and the string enders launch.
 */
export const MOVES = {
  // --- Goldene Garde: slower, heavier, armoured.
  gS1: { ms: 300, hits: [hit(90, 150, .72, 1.5, .36, 4, "high", 300, 200, 2.2)], next: { a: "gS2", b: "gT2", from: 110 } },
  gS2: { ms: 340, hits: [hit(100, 160, .75, 1.45, .38, 5, "high", 320, 210, 2.4)], next: { b: "gK3", from: 120 } },
  gK3: { ms: 560, step: [40, 200, 2], hits: [hit(160, 240, .95, 1.05, .46, 9, "mid", 560, 260, 6.5)], name: "Goldkette" },
  gT1: { ms: 400, hits: [hit(130, 200, .95, .95, .42, 6, "mid", 360, 220, 2.6)], next: { b: "gT2", from: 160 } },
  gT2: { ms: 430, hits: [hit(140, 210, .95, 1.25, .42, 6, "mid", 380, 230, 2.6)], next: { a: "gS3", from: 170 } },
  gS3: { ms: 640, hits: [hit(170, 270, .7, 1.6, .52, 10, "mid", 0, 280, 0, { launch: [2.4, 11] })], name: "Kronenbrecher" },
  gFS: { ms: 620, step: [0, 220, 2.2], hits: [hit(270, 350, .85, 1.35, .5, 9, "over", 420, 260, 2.4)], next: { a: "gFS2", from: 300 } },
  gFS2: { ms: 480, hits: [hit(120, 190, .95, 1.3, .45, 8, "mid", 500, 250, 7)], name: "Hammerfaust" },
  gFT: { ms: 520, step: [0, 200, 3], hits: [hit(170, 250, 1.05, .95, .45, 8, "mid", 420, 240, 5)] },
  gBS: { ms: 380, hits: [hit(110, 170, .7, 1.25, .4, 6, "mid", 340, 210, 3)] },
  gBT: { ms: 600, hits: [hit(220, 300, 1.05, 1.45, .45, 10, "high", 0, 260, 0, { launch: [6, 5] })] },
  gDS: { ms: 720, hits: [hit(190, 290, .6, 1.5, .55, 13, "mid", 0, 300, 0, { launch: [3, 13.5] })] },
  gDT: { ms: 680, low: true, hits: [hit(190, 290, 1.05, .22, .45, 8, "low", 0, 280, 0, { launch: [1.5, 4.5] })] },
  gJS: { ms: 900, air: true, hits: [hit(90, 480, .6, .95, .5, 8, "over", 420, 250, 2)] },
  gJT: { ms: 900, air: true, hits: [hit(90, 480, .8, .55, .5, 9, "over", 440, 260, 2.4)] },
  gThrow: { ms: 650 },
  gTaler: { ms: 620, special: true, shot: { at: 260, kind: "taler" } },
  gSturz: { ms: 860, special: true, inv: [0, 170], step: [0, 220, 2], rise: [110, 10], hits: [hit(110, 380, .6, 1.8, .6, 12, "mid", 0, 300, 0, { launch: [2, 14], chip: .2 })] },
  gSchild: { ms: 760, special: true },
  gBann: { ms: 700, special: true, shot: { at: 280, kind: "bann" } },
  gStatue: { ms: 640, special: true, shot: { at: 240, kind: "statue" } },
  gDive: { ms: 900, special: true, air: true, dive: [6, -9], hits: [hit(60, 900, .55, .45, .5, 9, "over", 460, 260, 3, { chip: .2 })] },
  gKonter: { ms: 560, special: true, inv: [0, 560] },
  // Amboss der Sonne: the first blow opens, then an anvil breaks out of the ground, two hammer blows and the great one.
  gSuper: { ms: 900, special: true, inv: [0, 220], step: [0, 260, 9], hits: [hit(150, 300, .85, 1.2, .6, 8, "mid", 700, 420, 0, { chip: .25, seize: true })] },
  gUlti: { ms: 3900, special: true, ulti: true, inv: [0, 3900], hits: [beat(860, 4), beat(1500, 5), beat(2060, 5), beat(3200, 12, { launch: [7, 9] })] },
  // Meteorhammer: from the air down on the opponent with both fists; slow, one heavy overhead blow, over which one can jump.
  gMeteor: { ms: 1170, special: true, slam: [3.2, 500], hits: [hit(490, 570, .55, .35, .9, 13, "over", 0, 320, 6, { launch: [4, 8.5], chip: .2 })] },
  // --- Schattenklan: faster, longer strings, less damage per hit.
  sS1: { ms: 260, hits: [hit(70, 130, .7, 1.5, .34, 3, "high", 280, 180, 2)], next: { a: "sS2", b: "sK2", from: 100 } },
  sS2: { ms: 280, hits: [hit(80, 140, .72, 1.45, .36, 4, "high", 300, 190, 2.2)], next: { a: "sS3", from: 110 } },
  sS3: { ms: 520, step: [40, 200, 3], hits: [hit(150, 220, .9, 1.25, .45, 8, "mid", 520, 250, 7)], name: "Rauchstoß" },
  sK2: { ms: 330, hits: [hit(100, 160, .9, 1.0, .4, 4, "mid", 320, 200, 2.2)], next: { a: "sS4", from: 120 } },
  sS4: { ms: 320, hits: [hit(90, 150, .75, 1.4, .38, 4, "high", 320, 200, 2.2)], next: { b: "sK5", from: 120 } },
  sK5: { ms: 600, hits: [hit(160, 260, .95, 1.2, .5, 9, "mid", 0, 280, 0, { launch: [4.5, 8.5] })], name: "Schattenwirbel" },
  sT1: { ms: 360, hits: [hit(110, 170, .95, .9, .4, 5, "mid", 330, 210, 2.6)] },
  sFS: { ms: 440, step: [0, 180, 3.5], hits: [hit(130, 200, .9, 1.3, .42, 6, "mid", 380, 220, 3)] },
  sFT: { ms: 580, step: [0, 260, 3], hits: [hit(240, 320, .8, 1.2, .48, 8, "over", 420, 250, 3)] },
  sBS: { ms: 340, hits: [hit(100, 160, .7, 1.2, .4, 5, "mid", 330, 200, 2.6)] },
  sBT: { ms: 420, hits: [hit(130, 200, .95, 1.0, .42, 5, "mid", 360, 220, 2.4)], next: { b: "sBT2", from: 170 } },
  sBT2: { ms: 580, hits: [hit(230, 310, .85, 1.3, .5, 8, "over", 0, 260, 0, { launch: [3, 6] })], name: "Nachtsichel" },
  sDS: { ms: 700, hits: [hit(180, 280, .6, 1.5, .55, 12, "mid", 0, 300, 0, { launch: [3, 13] })] },
  sDT: { ms: 360, low: true, hits: [hit(100, 160, .95, .2, .4, 4, "low", 300, 190, 2)] },
  sJS: { ms: 900, air: true, hits: [hit(80, 460, .6, .95, .48, 7, "over", 400, 240, 2)] },
  sJT: { ms: 900, air: true, hits: [hit(80, 460, .8, .55, .48, 8, "over", 420, 250, 2.4)] },
  sThrow: { ms: 620 },
  sKlinge: { ms: 520, special: true, shot: { at: 180, kind: "klinge" } },
  sSchritt: { ms: 820, special: true, inv: [0, 300], hits: [hit(380, 460, .85, 1.25, .48, 9, "mid", 520, 260, 6, { chip: .2 })] },
  sKette: { ms: 760, special: true, shot: { at: 220, kind: "kette" } },
  sFontaene: { ms: 820, special: true, shot: { at: 260, kind: "fontaene" } },
  sPort: { ms: 1000, special: true, air: true, port: 150, inv: [0, 160], hits: [hit(170, 1000, .3, .15, .6, 10, "over", 480, 260, 3, { chip: .2 })] },
  sRutsch: { ms: 680, special: true, low: true, step: [80, 430, 8], hits: [hit(100, 420, .7, .3, .45, 8, "low", 0, 280, 0, { launch: [2, 5], chip: .2 })] },
  // Sichelmond: rides a crescent of shadow into the ground, sooner than the meteors; then blades run out along the ground to both sides, so the guard has to change from high to low.
  sMond: { ms: 1040, special: true, slam: [2.4, 400], hits: [hit(390, 460, .4, .6, .7, 7, "over", 440, 250, 1, { chip: .2 }), hit(560, 700, 1.25, .22, .6, 5, "low", 0, 240, 0, { launch: [1.6, 6.5], chip: .2 }), hit(560, 700, -1.25, .22, .6, 5, "low", 0, 240, 0, { launch: [1.6, 6.5], chip: .2 })] },
  // Nacht der tausend Klingen: five shadows cut through the opponent, blades out of the ground lift them, the sickle ends it.
  sSuper: { ms: 880, special: true, inv: [0, 240], step: [0, 240, 10], hits: [hit(150, 280, .85, 1.2, .6, 6, "mid", 700, 420, 0, { chip: .25, seize: true })] },
  sUlti: { ms: 3700, special: true, ulti: true, inv: [0, 3700], hits: [beat(620, 2), beat(860, 2), beat(1060, 2), beat(1220, 2), beat(1360, 2), beat(2060, 4), beat(3040, 8, { launch: [6, 9] })] },
  // --- Flammenteufel: between the two; keep the distance with fire, then burst in.
  fS1: { ms: 280, hits: [hit(80, 140, .71, 1.48, .35, 4, "high", 290, 190, 2.1)], next: { a: "fS2", b: "fK2", from: 105 } },
  fS2: { ms: 310, hits: [hit(90, 150, .74, 1.45, .37, 4, "high", 310, 200, 2.3)], next: { a: "fS3", from: 115 } },
  fS3: { ms: 600, hits: [hit(150, 250, .68, 1.58, .5, 9, "mid", 0, 270, 0, { launch: [2.8, 10.5] })], name: "Stichflamme" },
  fK2: { ms: 380, hits: [hit(120, 190, .93, 1.02, .42, 5, "mid", 350, 210, 2.4)], next: { a: "fH3", from: 145 } },
  fH3: { ms: 390, hits: [hit(120, 190, .74, 1.36, .4, 5, "mid", 370, 220, 2.2)], next: { b: "fR4", from: 145 } },
  fR4: { ms: 660, hits: [hit(210, 300, .95, 1.25, .48, 9, "mid", 560, 260, 7.5)], name: "Feuerrad" },
  fT1: { ms: 390, hits: [hit(120, 190, .95, .95, .41, 6, "mid", 350, 215, 2.8)] },
  fFS: { ms: 520, step: [0, 200, 3], hits: [hit(190, 270, .82, 1.28, .46, 8, "mid", 420, 240, 2.4)], next: { a: "fFS2", from: 220 } },
  fFS2: { ms: 620, hits: [hit(230, 310, .8, 1.25, .5, 9, "over", 0, 260, 0, { launch: [3.4, 5.5] })], name: "Glutkeule" },
  fFT: { ms: 540, step: [0, 220, 3], hits: [hit(180, 260, 1.0, 1.2, .45, 8, "mid", 420, 245, 5)] },
  fBS: { ms: 360, hits: [hit(105, 165, .7, 1.24, .4, 5, "mid", 335, 205, 2.8)] },
  fBT: { ms: 560, hits: [hit(210, 290, 1.0, 1.4, .46, 9, "high", 0, 255, 0, { launch: [5.4, 5] })] },
  fDS: { ms: 710, hits: [hit(185, 285, .6, 1.5, .55, 12, "mid", 0, 300, 0, { launch: [3, 13.2] })] },
  fDT: { ms: 520, low: true, hits: [hit(150, 230, 1.0, .21, .43, 6, "low", 0, 240, 0, { launch: [1.3, 4.2] })] },
  fJS: { ms: 900, air: true, hits: [hit(85, 470, .6, .95, .49, 7, "over", 410, 245, 2)] },
  fJT: { ms: 900, air: true, hits: [hit(85, 470, .8, .55, .49, 8, "over", 430, 255, 2.4)] },
  // Glutwurf: grabs, then a blast between both throws the opponent off.
  fThrow: { ms: 640 },
  fBall: { ms: 600, special: true, shot: { at: 240, kind: "feuerball" } },
  fGift: { ms: 860, special: true, shot: { at: 420, kind: "gift" } },
  fPuls: { ms: 780, special: true, hits: [hit(300, 400, 0, 1, 1.35, 9, "mid", 0, 280, 0, { launch: [5.5, 5.5], chip: .2 })] },
  // Glutsprung: gone in a jet of flame, back behind the opponent.
  fSprung: { ms: 840, special: true, inv: [0, 290], hits: [hit(390, 470, .8, 1.3, .48, 9, "mid", 520, 260, 6, { chip: .2 })] },
  fHaken: { ms: 840, special: true, inv: [0, 160], step: [0, 200, 2], rise: [110, 10], hits: [hit(110, 370, .58, 1.8, .58, 11, "mid", 0, 300, 0, { launch: [2, 13.5], chip: .2 })] },
  fDive: { ms: 900, special: true, air: true, dive: [6.6, -8.6], hits: [hit(60, 900, .55, .45, .5, 9, "over", 460, 260, 3, { chip: .2 })] },
  // Umarmung der Hölle: two claws of lava take the opponent, squeeze, slam them down, drag them under, and the ground spits them out.
  fSuper: { ms: 890, special: true, inv: [0, 230], step: [0, 250, 9.5], hits: [hit(150, 280, .85, 1.2, .6, 7, "mid", 700, 420, 0, { chip: .25, seize: true })] },
  fUlti: { ms: 4000, special: true, ulti: true, inv: [0, 4000], hits: [beat(1040, 6), beat(1480, 5), beat(2120, 6), beat(3320, 12, { launch: [4.5, 12.5] })] },
  // Meteorschlag: turns over as a ball of fire and comes down with both fists.
  fMeteor: { ms: 1170, special: true, slam: [3.4, 500], hits: [hit(490, 570, .55, .35, .95, 12, "over", 0, 320, 6, { launch: [4, 8.5], chip: .2 })] },
  // --- Double tap: the dash forward leads into any attack, throw or block; the evade step back is
  // invulnerable at first and open to a punish at the end.
  gDash: { ms: 320, step: [0, 140, 7], cancel: 150 },
  sDash: { ms: 280, step: [0, 120, 8], cancel: 120 },
  fDash: { ms: 300, step: [0, 130, 7.5], cancel: 135 },
  gEvade: { ms: 360, step: [0, 120, -6.5], inv: [0, 150] },
  sEvade: { ms: 320, step: [0, 130, -7.2], inv: [0, 170] },
  fEvade: { ms: 340, step: [0, 125, -6.9], inv: [0, 160] },
  // --- Shared.
  land: { ms: GK.landMs },
  getup: { ms: GK.getupMs, inv: [0, GK.getupMs] },
  breaker: { ms: 420, inv: [0, 420] },
  fatality: { ms: GK.fatalityMs, inv: [0, GK.fatalityMs] }
} satisfies Record<string, Move>;
export type Act = keyof typeof MOVES | "";
/** Boosted specials that differ in their own data; the act keeps its name, `Kombatant.boost` marks it. */
export const BOOST_MOVES = {
  gSturz: { ...MOVES.gSturz, inv: [0, 300], hits: [hit(110, 380, .6, 1.8, .65, 17, "mid", 0, 300, 0, { launch: [2, 15.5], chip: .2 })] },
  gSchild: { ...MOVES.gSchild },
  gDive: { ...MOVES.gDive, hits: [hit(60, 900, .55, .45, .55, 13, "over", 0, 300, 3, { launch: [3, 9], chip: .2 })] },
  gMeteor: { ...MOVES.gMeteor, inv: [0, 260], hits: [hit(490, 570, .55, .35, 1.1, 18, "over", 0, 360, 7, { launch: [4.5, 10.5], chip: .2 })] },
  sSchritt: { ...MOVES.sSchritt, inv: [0, 440], hits: [hit(380, 460, .85, 1.25, .52, 13, "mid", 0, 300, 6, { launch: [3.5, 9.5], chip: .2 })] },
  sPort: { ...MOVES.sPort, hits: [hit(170, 1000, .3, .15, .65, 14, "over", 0, 300, 3, { launch: [2, 9], chip: .2 })] },
  sMond: { ...MOVES.sMond, inv: [0, 220], hits: [hit(390, 460, .4, .6, .75, 9, "over", 460, 280, 1, { chip: .2 }), hit(560, 700, 1.45, .25, .8, 8, "low", 0, 270, 0, { launch: [1.8, 9.5], chip: .2 }), hit(560, 700, -1.45, .25, .8, 8, "low", 0, 270, 0, { launch: [1.8, 9.5], chip: .2 })] },
  sRutsch: { ...MOVES.sRutsch, hits: [hit(100, 420, .7, .3, .5, 12, "low", 0, 300, 0, { launch: [2, 10], chip: .2 })] },
  fPuls: { ...MOVES.fPuls, inv: [0, 300], hits: [hit(300, 420, 0, 1, 1.65, 13, "mid", 0, 300, 0, { launch: [6.5, 7], chip: .2 })] },
  fSprung: { ...MOVES.fSprung, inv: [0, 430], hits: [hit(390, 470, .8, 1.3, .52, 13, "mid", 0, 300, 6, { launch: [3.5, 9.5], chip: .2 })] },
  fHaken: { ...MOVES.fHaken, inv: [0, 290], hits: [hit(110, 370, .58, 1.8, .63, 16, "mid", 0, 300, 0, { launch: [2, 15], chip: .2 })] },
  fDive: { ...MOVES.fDive, hits: [hit(60, 900, .55, .45, .55, 13, "over", 0, 300, 3, { launch: [3, 9], chip: .2 })] },
  fMeteor: { ...MOVES.fMeteor, inv: [0, 260], hits: [hit(490, 570, .55, .35, 1.15, 17, "over", 0, 360, 7, { launch: [4.5, 10.5], chip: .2 })] }
} satisfies Partial<Record<keyof typeof MOVES, Move>>;
const moveOf = (act: Act, boost?: boolean): Move | undefined => !act ? undefined
  : boost && (BOOST_MOVES as Record<string, Move>)[act] || (MOVES as Record<string, Move>)[act];
/** The move a fighter is in, in its boosted version if paid for. */
const defOf = (me: Kombatant) => moveOf(me.act, me.boost);

/**
 * Projectiles: speed (m/s), radius, flight height and their hit. `life`: gone after so many ms; `spawn`:
 * distance in front of the owner (default 0.7 m); `target`: appears under the opponent instead, never clashes;
 * `arm`: harmless warning for so many ms; `pull`: a hit pulls the target to this distance in front of the
 * owner; `strong`: clears an ordinary projectile and goes on. A shot without speed stands where it appeared.
 */
export interface ShotDef { speed: number; r: number; y: number; hit: Hit; life?: number; spawn?: number; target?: boolean; arm?: number; pull?: number; strong?: boolean }
export const SHOTS = {
  taler: { speed: 9, r: .32, y: 1.3, hit: hit(0, 0, 0, 0, 0, 8, "mid", 420, 250, 3, { chip: .25 }) },
  klinge: { speed: 13, r: .26, y: 1.3, hit: hit(0, 0, 0, 0, 0, 6, "mid", 360, 220, 2.6, { chip: .25 }) },
  // Goldbann: slow, holds the target long enough for a combo.
  bann: { speed: 6, r: .34, y: 1.2, hit: hit(0, 0, 0, 0, 0, 5, "mid", 950, 250, 0, { chip: .2 }) },
  // Schattenkette: short reach, pulls the target in front of the owner.
  kette: { speed: 18, r: .3, y: 1.25, life: 320, pull: .95, hit: hit(0, 0, 0, 0, 0, 6, "mid", 850, 220, 0, { chip: .2 }) },
  // Goldstatue: a guardian in front of the Garde; catches a projectile or holds an attacker who walks in.
  statue: { speed: 0, r: .45, y: 1.0, life: 1200, spawn: 1.1, hit: hit(0, 0, 0, 0, 0, 4, "mid", 900, 200, 0) },
  // Schattenfontäne: marks the ground under the opponent, then a pillar launches whoever still stands there.
  fontaene: { speed: 0, r: .42, y: .8, life: 440, arm: 280, target: true, hit: hit(0, 0, 0, 0, 0, 9, "mid", 0, 260, 0, { launch: [.5, 12], chip: .2 }) },
  feuerball: { speed: 8.5, r: .34, y: 1.28, hit: hit(0, 0, 0, 0, 0, 8, "mid", 430, 250, 3.2, { chip: .25 }) },
  // Giftwolke: slow and short, one can walk away from it, jump it or block it; whoever breathes it in falls over and is dazed.
  gift: { speed: 3.4, r: .5, y: 1.05, life: 1050, hit: hit(0, 0, 0, 0, 0, 4, "mid", 520, 230, 1.2, { launch: [.6, 3.6], daze: 650 }) }
} satisfies Record<string, ShotDef>;
export type ShotKind = keyof typeof SHOTS;
/** The projectiles of boosted specials. */
export const BOOST_SHOTS: Record<ShotKind, ShotDef> = {
  taler: { ...SHOTS.taler, r: .42, strong: true, hit: hit(0, 0, 0, 0, 0, 12, "mid", 480, 280, 4, { chip: .25 }) },
  klinge: { ...SHOTS.klinge, r: .36, strong: true, hit: hit(0, 0, 0, 0, 0, 9, "mid", 440, 250, 3.4, { chip: .25 }) },
  bann: { ...SHOTS.bann, speed: 9, r: .42, hit: hit(0, 0, 0, 0, 0, 7, "mid", 1250, 280, 0, { chip: .2 }) },
  kette: { ...SHOTS.kette, life: 420, hit: hit(0, 0, 0, 0, 0, 9, "mid", 1000, 250, 0, { chip: .2 }) },
  statue: { ...SHOTS.statue, r: .55, life: 2000, strong: true, hit: hit(0, 0, 0, 0, 0, 8, "mid", 1100, 230, 0) },
  fontaene: { ...SHOTS.fontaene, r: .6, arm: 220, hit: hit(0, 0, 0, 0, 0, 13, "mid", 0, 300, 0, { launch: [.5, 13.5], chip: .2 }) },
  feuerball: { ...SHOTS.feuerball, r: .46, strong: true, hit: hit(0, 0, 0, 0, 0, 12, "mid", 490, 280, 4.2, { chip: .25 }) },
  gift: { ...SHOTS.gift, speed: 4.4, r: .62, life: 1250, hit: hit(0, 0, 0, 0, 0, 6, "mid", 560, 250, 1.2, { launch: [.6, 3.6], daze: 900 }) }
};
/** Data of a projectile, in its boosted version if thrown so. */
export const shotDef = (kind: ShotKind, boost?: boolean): ShotDef => boost ? BOOST_SHOTS[kind] : SHOTS[kind];

/** Inputs per faction: what the move list and the controls show. */
export type Slot = "S1" | "T1" | "FS" | "FT" | "BS" | "BT" | "DS" | "DT" | "JS" | "JT" | "Throw" | "Shot" | "Fwd" | "Down" | "Back" | "Up" | "Air" | "AirDown" | "Super" | "Dash" | "Evade";
export const ACT: Record<Faction, Record<Slot, Act>> = {
  garde: { S1: "gS1", T1: "gT1", FS: "gFS", FT: "gFT", BS: "gBS", BT: "gBT", DS: "gDS", DT: "gDT", JS: "gJS", JT: "gJT", Throw: "gThrow", Shot: "gTaler", Fwd: "gBann", Down: "gSturz", Back: "gSchild", Up: "gStatue", Air: "gDive", AirDown: "gMeteor", Super: "gSuper", Dash: "gDash", Evade: "gEvade" },
  schatten: { S1: "sS1", T1: "sT1", FS: "sFS", FT: "sFT", BS: "sBS", BT: "sBT", DS: "sDS", DT: "sDT", JS: "sJS", JT: "sJT", Throw: "sThrow", Shot: "sKlinge", Fwd: "sKette", Down: "sSchritt", Back: "sRutsch", Up: "sFontaene", Air: "sPort", AirDown: "sMond", Super: "sSuper", Dash: "sDash", Evade: "sEvade" },
  flammen: { S1: "fS1", T1: "fT1", FS: "fFS", FT: "fFT", BS: "fBS", BT: "fBT", DS: "fDS", DT: "fDT", JS: "fJS", JT: "fJT", Throw: "fThrow", Shot: "fBall", Fwd: "fGift", Down: "fSprung", Back: "fPuls", Up: "fHaken", Air: "fDive", AirDown: "fMeteor", Super: "fSuper", Dash: "fDash", Evade: "fEvade" }
};

/** Relative directions: 1 forward (towards the opponent), 2 back, 3 down, 4 up. */
export type Dir = DuelDir;
export const DIR_NAMES: Record<Exclude<Dir, 0>, string> = { 1: "vor", 2: "zurück", 3: "runter", 4: "hoch" };
export type FatalityId = "statue" | "nagel" | "galgen" | "luftkuss";
export interface FatalityDef { id: FatalityId; name: string; seq: readonly Exclude<Dir, 0>[]; button: "a" | "b"; range: "nah" | "weit"; min: number; max: number;
  /** Length of the scene if it is not `GK.fatalityMs`. */
  ms?: number }
/** Entered during „FINISH IT!“: directions one after the other, then the button, at the right distance. */
export const FATALITIES: Record<Faction, readonly FatalityDef[]> = {
  garde: [
    { id: "statue", name: "Goldene Statue", seq: [1, 1, 3], button: "a", range: "nah", min: 0, max: 1.9, ms: 7500 },
    { id: "nagel", name: "Nägel mit Köpfen", seq: [3, 1, 3], button: "a", range: "nah", min: 0, max: 1.9 }
  ],
  schatten: [{ id: "galgen", name: "Galgen", seq: [2, 3, 2], button: "b", range: "weit", min: 3, max: 99, ms: 7200 }],
  flammen: [{ id: "luftkuss", name: "Brennender Luftkuss", seq: [2, 1, 2], button: "b", range: "weit", min: 1.8, max: 99, ms: 6800 }]
};

/**
 * Move list for the controls' help panel and the rules text. Three kinds of attack stand apart from the combos:
 * `specials` work at any time (Spezial, one per direction), `ultis` take a full meter, FATALITIES end a won match.
 */
export interface MoveListEntry { input: string; name: string; note: string;
  /** Specials: what the boosted version (block held) adds. */
  boost?: string }
export const MOVE_LIST: Record<Faction, { strings: MoveListEntry[]; specials: MoveListEntry[]; /** One per faction, whatever the direction. */ ultis: MoveListEntry[] }> = {
  garde: {
    strings: [
      { input: "Schlag · Schlag · Tritt", name: "Goldkette", note: "3 Treffer, stößt weg" },
      { input: "Tritt · Tritt · Schlag", name: "Kronenbrecher", note: "3 Treffer, schleudert hoch" },
      { input: "→ Schlag · Schlag", name: "Hammerfaust", note: "Überkopf, dann Stoß" },
      { input: "↓ Schlag", name: "Aufwärtshaken", note: "schleudert hoch" },
      { input: "↓ Tritt", name: "Fußfeger", note: "tief, wirft um" }
    ],
    specials: [
      { input: "Spezial", name: "Goldtaler", note: "Münzwurf", boost: "mehr Schaden, räumt Geschosse weg" },
      { input: "→ Spezial", name: "Goldbann", note: "langsame Münze, hält fest für eine Kombo", boost: "schneller, hält länger fest" },
      { input: "← Spezial", name: "Goldschild", note: "fängt einen Treffer und kontert", boost: "fängt länger, kontert härter" },
      { input: "↓ Spezial", name: "Kronensturz", note: "steigender Haken, kurz unverwundbar", boost: "mehr Schaden, länger unverwundbar" },
      { input: "↑ Spezial", name: "Goldstatue", note: "Wächter fängt ein Geschoss oder hält fest", boost: "steht länger, übersteht Geschosse" },
      { input: "Spezial in der Luft", name: "Goldsturz", note: "Sturzflug schräg nach vorn, Überkopf", boost: "mehr Schaden, schleudert hoch" },
      { input: "↓ Spezial in der Luft", name: "Meteorhammer", note: "langsam, schwerer Schlag von oben, Überkopf", boost: "größer, mehr Schaden, kurz unverwundbar" }
    ],
    ultis: [
      { input: "Ulti (volle Leiste)", name: "Amboss der Sonne", note: "trifft der erste Schlag, gibt es kein Entkommen" }
    ]
  },
  schatten: {
    strings: [
      { input: "Schlag · Tritt · Schlag · Tritt", name: "Schattenwirbel", note: "4 Treffer, schleudert hoch" },
      { input: "Schlag · Schlag · Schlag", name: "Rauchstoß", note: "3 Treffer, stößt weg" },
      { input: "← Tritt · Tritt", name: "Nachtsichel", note: "zweiter Tritt Überkopf" },
      { input: "↓ Schlag", name: "Aufwärtshaken", note: "schleudert hoch" },
      { input: "↓ Tritt", name: "Schienbeintritt", note: "tief und schnell" }
    ],
    specials: [
      { input: "Spezial", name: "Schattenklinge", note: "schnelle Wurfklinge", boost: "mehr Schaden, räumt Geschosse weg" },
      { input: "→ Spezial", name: "Schattenkette", note: "Sichelkette zieht heran, Kombo folgt", boost: "mehr Reichweite, hält länger fest" },
      { input: "← Spezial", name: "Sichelrutsch", note: "tiefer Rutschtritt", boost: "mehr Schaden, schleudert hoch" },
      { input: "↓ Spezial", name: "Schattenschritt", note: "Teleport hinter den Gegner", boost: "länger unverwundbar, schleudert hoch" },
      { input: "↑ Spezial", name: "Schattenfontäne", note: "Säule unter dem Gegner, schleudert hoch", boost: "breiter, bricht früher aus" },
      { input: "Spezial in der Luft", name: "Schattensprung", note: "Teleport über den Gegner, Tritt von oben", boost: "mehr Schaden, schleudert hoch" },
      { input: "↓ Spezial in der Luft", name: "Sichelmond", note: "erst Überkopf, dann tiefe Klingen zu beiden Seiten", boost: "Klingen reichen weiter, schleudern hoch" }
    ],
    ultis: [
      { input: "Ulti (volle Leiste)", name: "Nacht der tausend Klingen", note: "trifft der erste Schlag, gibt es kein Entkommen" }
    ]
  },
  flammen: {
    strings: [
      { input: "Schlag · Tritt · Schlag · Tritt", name: "Feuerrad", note: "4 Treffer, stößt weg" },
      { input: "Schlag · Schlag · Schlag", name: "Stichflamme", note: "3 Treffer, schleudert hoch" },
      { input: "→ Schlag · Schlag", name: "Glutkeule", note: "zweiter Schlag Überkopf" },
      { input: "↓ Schlag", name: "Aufwärtshaken", note: "schleudert hoch" },
      { input: "↓ Tritt", name: "Fußfeger", note: "tief, wirft um" }
    ],
    specials: [
      { input: "Spezial", name: "Feuerball", note: "fliegt durch die ganze Arena", boost: "mehr Schaden, räumt Geschosse weg" },
      { input: "→ Spezial", name: "Giftwolke", note: "langsam und kurz; wirft um und benebelt", boost: "größer und schneller, benebelt länger" },
      { input: "← Spezial", name: "Sonnenpuls", note: "Feuerring rundum, wirft weg", boost: "größer, kurz unverwundbar" },
      { input: "↓ Spezial", name: "Glutsprung", note: "Teleport in der Stichflamme hinter den Gegner", boost: "länger unverwundbar, schleudert hoch" },
      { input: "↑ Spezial", name: "Flammenhaken", note: "steigt auf, holt Springer herunter", boost: "mehr Schaden, länger unverwundbar" },
      { input: "Spezial in der Luft", name: "Sternschnuppe", note: "brennender Sturzflug schräg nach vorn, Überkopf", boost: "mehr Schaden, schleudert hoch" },
      { input: "↓ Spezial in der Luft", name: "Meteorschlag", note: "langsam, schwerer Schlag als Feuerball, Überkopf", boost: "größer, mehr Schaden, kurz unverwundbar" }
    ],
    ultis: [
      { input: "Ulti (volle Leiste)", name: "Umarmung der Hölle", note: "trifft der erste Schlag, gibt es kein Entkommen" }
    ]
  }
};

// Keep descriptions and faction-specific specials shared between both layouts and renderers.
function directionalList(faction: Faction, inputs: string[]) {
  const { strings, specials, ultis } = MOVE_LIST[faction];
  const moves = strings.map((entry, i) => ({ ...entry, input: inputs[i] }));
  if (faction === "garde") moves.push({ ...moves[1], input: "A · →A · A" });
  moves.push(
    { input: "←A", name: "Rückwärtsschlag", note: "vom Gegner weg" },
    { input: "↗A / ↖A", name: "Tritt", note: "vorwärts / rückwärts" },
    { input: "A / ↓A", name: "In der Luft", note: "Schlag / Tritt, eine Luftaktion pro Sprung" }
  );
  if (faction !== "garde") moves.push({ input: faction === "schatten" ? "→A / ↘A" : "↘A", name: "Vorwärts", note: faction === "schatten" ? "Schlag / Tritt" : "hoher Tritt" });
  return { strings: moves, specials, ultis };
}
/** Double taps of a direction (new layout), the same for all factions. */
export const STEP_LIST: readonly MoveListEntry[] = [
  { input: "→→", name: "Vorstoß", note: "zweimal tippen, danach sofort Angriff, Wurf oder Block" },
  { input: "←←", name: "Ausweichschritt", note: "zweimal tippen, kurz unverwundbar" }
];
/** What the meter pays for (boosting: new layout only), what the comeback changes and what fills it, the same for all factions. */
export const METER_LIST: readonly MoveListEntry[] = [
  { input: "Block halten + Spezial", name: "Verstärken", note: "jeder Spezialangriff wird stärker, kostet ein Drittel der Leiste" },
  { input: "unter 30 % Energie", name: "Comeback", note: "deine guten Aktionen füllen die Leiste anderthalbmal so schnell" },
  { input: "treffen · blocken · ausweichen", name: "Leiste füllen", note: "nur eigene gute Aktionen zählen, auch ein gelöster Wurf" }
];

export const V2_MOVE_LIST: typeof MOVE_LIST = {
  garde: directionalList("garde", ["A · A · A", "↘A · A · A", "→A · A", "↑A", "↓A / ↙A"]),
  schatten: directionalList("schatten", ["A · →A · A · A", "A · A · A", "↖A · A", "↑A", "↓A / ↙A"]),
  flammen: directionalList("flammen", ["A · →A · A · A", "A · A · A", "→A · A", "↑A", "↓A / ↙A"])
};

/** Stun states: hit/block slide on the ground, held = in a throw's grip, ulti = caught by an ulti (no way out), air = launched, down = knocked down, dizzy = waiting for the finisher, ko/fatal = out. */
export type Stun = "" | "hit" | "block" | "held" | "ulti" | "air" | "down" | "dizzy" | "ko" | "fatal";
interface Queued { k: "a" | "b" | "attack" | "jump" | "dash" | "sp2" | "sp" | "su" | "th" | "bl"; x: number; y: number; at: number;
  /** Spezial pressed with the block: boosted if the meter pays for it. */
  boost?: boolean }

export interface Kombatant {
  id: string; slot: number;
  faction: Faction | "";
  x: number; y: number; vx: number; vy: number; face: 1 | -1;
  ground: boolean; crouch: boolean; guard: boolean; airUsed: boolean;
  hp: number; rounds: number; meter: number; dealt: number; fatality: boolean;
  /** The comeback was announced in this fight (absent on older hosts). */
  comeback?: boolean;
  /** Combo scaling of the running ulti, fixed at its first blow. */
  force?: number;
  /** Hit by a super in this combo: no breaker until the fighter is on the ground again. */
  noBreak?: boolean;
  act: Act; actAt: number;
  /** The running special is boosted; last time the block was held. */
  boost?: boolean; blockAt?: number;
  /** A dodge that counts at this moment unless the blow still lands, and when the last one began. */
  dodgeAt?: number; dodgedAt?: number;
  stun: Stun; stunUntil: number; invUntil: number;
  /** Giftwolke: daze (ms) waiting until the fighter is up again, end of the running daze, end of the protection against the next one. */
  gassed?: number; dazedUntil?: number; gasSafeUntil?: number;
  /** Hits taken in the running combo and juggle hits in the current flight. */
  combo: number; juggle: number;
  /** Time of the last hit taken (flinch), of the last landed own hit (string names). */
  hurtAt: number;
  /** Hits of the current move that landed or were blocked. */
  hitIds: string[]; landed: number; blocked: number;
  fired: boolean;
  /** Recent direction changes (own view only) and the direction of the last sub-step. */
  hist: { d: Dir; at: number }[]; dir: Dir;
  /** Presses waiting for the next sub-step (own view only). */
  queue: Queued[];
}
export interface KombatShot { id: number; kind: ShotKind; owner: string; x: number; y: number; vx: number; born: number; boost?: boolean }
export type KombatPhase = "select" | "vs" | "intro" | "fight" | "ko" | "finish" | "fatality" | "end";
export interface KombatGame {
  /** Absent on older hosts and persisted V1 matches. */
  controlsVersion?: 2;
  phase: KombatPhase; phaseAt: number;
  round: number; roundStart: number;
  /** Winner of the last decided round ("" = draw) and how it ended. */
  roundWinner?: string; roundEnd?: "ko" | "time"; flawless?: boolean;
  players: Record<string, Kombatant>;
  shots: KombatShot[]; nextId: number;
  /** Match winner once decided; `finisher` says how the last round ended. */
  winner?: string; loser?: string; finisher?: "fatality" | "hit" | "";
  /** Which fatality runs (absent on older hosts: the first one of the faction). */
  fatality?: FatalityId;
  decided: boolean;
  /** Developer training only (never in rooms): partner behaviour, no round end, a K.o. refills the energy. */
  training?: CombatTraining;
}
export type KombatState = MatchState<KombatGame>;

const sign = (v: number): 1 | -1 => v < 0 ? -1 : 1;
const approach = (v: number, target: number, delta: number) => v < target ? Math.min(target, v + delta) : Math.max(target, v - delta);
const fighting = (g: KombatGame) => g.phase === "fight" || g.phase === "finish";
const free = (me: Kombatant) => me.act === "" && me.stun === "";
export const isThrow = (act: Act) => act === "gThrow" || act === "sThrow" || act === "fThrow";
const isDash = (act: Act) => act === "gDash" || act === "sDash" || act === "fDash";
export const isUlti = (act: Act) => act === "gUlti" || act === "sUlti" || act === "fUlti";
const isSuper = (act: Act) => isUlti(act) || act === "gSuper" || act === "sSuper" || act === "fSuper";
const ULTI: Record<Faction, Exclude<Act, "">> = { garde: "gUlti", schatten: "sUlti", flammen: "fUlti" };
const isEvade = (act: Act) => act === "gEvade" || act === "sEvade" || act === "fEvade";
/** Rising blows that end with the landing. */
export const isRiser = (act: Act) => act === "gSturz" || act === "fHaken";
/** Teleports on the ground, behind the opponent. */
export const isWarp = (act: Act) => act === "sSchritt" || act === "fSprung";
export const factionOf = (me: Kombatant): Faction => me.faction || "garde";
export const superReady = (me: Kombatant) => me.meter >= GK.meterMax;
export const opponentOf = (g: KombatGame, id: string) => Object.values(g.players).find(o => o.id !== id);
export const fatalitiesOf = (me: Kombatant) => FATALITIES[factionOf(me)];
/** The fatality that ended this match, once there is a winner. */
export function fatalityOf(g: KombatGame): FatalityDef | undefined {
  const winner = g.finisher === "fatality" && g.winner ? g.players[g.winner] : undefined, list = winner && fatalitiesOf(winner);
  return list?.find(def => def.id === g.fatality) ?? list?.[0];
}
/** Length of the running fatality scene (ms). */
export const fatalityMs = (g: KombatGame) => fatalityOf(g)?.ms ?? GK.fatalityMs;
export const actFor = (faction: Faction, slot: Slot): Act => ACT[faction][slot];

/** Stick to a relative direction (profile „Duell“): the dominant axis wins, a light touch is neutral. */
export const dirOf = duelDir;

// Neutral, forward, back, down, up, then diagonals up-forward/up-back/down-forward/down-back.
// Only A distinguishes diagonals. Specials and the finisher history keep the four-way profile.
export const ATTACK_SLOTS: readonly Slot[] = ["S1", "FS", "BS", "DT", "DS", "FT", "BT", "T1", "DT"];
export const AIR_SLOTS: readonly Slot[] = ["JS", "JS", "JS", "JT", "JS", "JS", "JS", "JT", "JT"];
export function attackDirection(x: number, y: number, face: 1 | -1) {
  const d = duelDir(x, y, face);
  if (!d || !platformHigh(x, -Math.abs(y))) return d;
  return (y < 0 ? 5 : 7) + (x * face < 0 ? 1 : 0);
}

function newFighter(id: string, slot: number, faction: Faction | "" = ""): Kombatant {
  return { id, slot, faction, x: slot === 0 ? -GK.startX : GK.startX, y: 0, vx: 0, vy: 0, face: slot === 0 ? 1 : -1,
    ground: true, crouch: false, guard: false, airUsed: false, hp: GK.hp, rounds: 0, meter: 0, dealt: 0, fatality: false,
    act: "", actAt: 0, stun: "", stunUntil: 0, invUntil: 0, combo: 0, juggle: 0, hurtAt: -1e9,
    hitIds: [], landed: 0, blocked: 0, fired: false, hist: [], dir: 0, queue: [] };
}
function startAct(me: Kombatant, act: Act, now: number) { endAct(me); me.act = act; me.actAt = now; }
function endAct(me: Kombatant) { me.act = ""; me.boost = false; me.hitIds = []; me.landed = 0; me.blocked = 0; me.fired = false; }
/** Starts a special, boosted when pressed with the block and the meter pays for it. */
function startSpecial(s: KombatState, me: Kombatant, act: Act, boost: boolean | undefined, now: number) {
  startAct(me, act, now);
  if (!boost || me.meter < GK.boostCost) return;
  me.boost = true; me.meter -= GK.boostCost;
  emit(s, "boost", "", [me.id]);
}

const invulnerable = (me: Kombatant, now: number) => {
  if (now < me.invUntil || me.stun === "down" || me.stun === "ko" || me.stun === "fatal") return true;
  const inv = defOf(me)?.inv;
  return !!inv && inWindow(now - me.actAt, inv[0], inv[1]);
};
/** Crouching hurt box: ducking, crouch-blocking or a low-profile move. */
const ducking = (me: Kombatant) => me.ground && (me.crouch || !!defOf(me)?.low);
const hurtHeight = (me: Kombatant) => ducking(me) ? GK.crouch : GK.height;
/** A fighter's body box: what hit circles must touch (lower while ducking). */
export const bodyBox = (o: Kombatant): Box => ({ x0: o.x - GK.halfW, x1: o.x + GK.halfW, y0: o.y, y1: o.y + hurtHeight(o) });
const touches = (o: Kombatant, cx: number, cy: number, r: number) => circleTouchesBox({ x: cx, y: cy, r }, bodyBox(o));
/** Fills the meter for a good action of one's own, faster in the comeback. */
function charge(me: Kombatant, amount: number) { me.meter = Math.min(GK.meterMax, me.meter + amount * (me.hp < GK.comebackHp ? GK.comebackGain : 1)); }
/** Out of the way by one's own doing: in the air, ducked, or in the untouchable part of an evade step or teleport nobody paid for. */
const evading = (me: Kombatant, now: number) => me.stun === "" && !me.boost && !isSuper(me.act)
  && (!me.ground || ducking(me) || ((isEvade(me.act) || isWarp(me.act)) && invulnerable(me, now)));
/** A blow that would have touched the fighter standing there is on its way past; it counts as dodged at `until`. */
function evade(me: Kombatant, c: Circle, now: number, until: number) {
  if (me.dodgeAt !== undefined || now - (me.dodgedAt ?? -1e9) < GK.dodgeEvery || !evading(me, now)) return;
  if (!circleTouchesBox(c, { x0: me.x - GK.halfW, x1: me.x + GK.halfW, y0: 0, y1: GK.height })) return;
  me.dodgedAt = now; me.dodgeAt = until;
}
/** The hit circles of a fighter's move active at `now`; a link hit only after a landed one. */
export function activeHits(me: Kombatant, now: number): { i: number; box: Hit; c: Circle }[] {
  const def = defOf(me), t = now - me.actAt, out: { i: number; box: Hit; c: Circle }[] = [];
  (def?.hits ?? []).forEach((box, i) => {
    if (inWindow(t, box.from, box.to) && !(box.link && me.landed === 0)) out.push({ i, box, c: { x: me.x + me.face * box.x, y: me.y + box.y, r: box.r } });
  });
  return out;
}

// ---- rounds and phases ----------------------------------------------------------------------

function setPhase(s: KombatState, phase: KombatPhase, now: number) { s.game.phase = phase; s.game.phaseAt = now; }

function startRound(s: KombatState, round: number, now: number) {
  const g = s.game;
  g.round = round; g.shots = []; g.roundWinner = undefined; g.roundEnd = undefined; g.flawless = undefined;
  for (const me of Object.values(g.players)) {
    Object.assign(me, { x: me.slot === 0 ? -GK.startX : GK.startX, y: 0, vx: 0, vy: 0, face: me.slot === 0 ? 1 : -1, ground: true, crouch: false, guard: false,
      airUsed: false, hp: GK.hp, stun: "", stunUntil: 0, invUntil: 0, combo: 0, juggle: 0, hurtAt: -1e9, hist: [], dir: 0, queue: [] });
    delete me.gassed; delete me.dazedUntil; delete me.gasSafeUntil; delete me.noBreak;
    endAct(me);
  }
  setPhase(s, "intro", now);
  emit(s, "round", "", []);
}

/** A round is over: by K.o. (`loser` at 0 HP, or both) or at the time limit. */
function endRound(s: KombatState, now: number, how: "ko" | "time") {
  const g = s.game, list = Object.values(g.players);
  const [a, b] = list;
  let winner: Kombatant | undefined;
  if (how === "ko") winner = a.hp <= 0 && b.hp <= 0 ? undefined : a.hp <= 0 ? b : a;
  else winner = a.hp === b.hp ? undefined : a.hp > b.hp ? a : b;
  g.roundWinner = winner?.id ?? ""; g.roundEnd = how;
  g.flawless = !!winner && winner.hp >= GK.hp;
  g.shots = [];
  if (winner) winner.rounds++;
  const loser = winner && list.find(o => o !== winner)!;
  if (winner && loser && winner.rounds >= GK.wins) {
    // Deciding round: the loser stays up dizzy (after landing) and waits for the finisher.
    g.winner = winner.id; g.loser = loser.id; g.decided = true;
    loser.queue = []; endAct(loser);
    setPhase(s, "finish", -1);
    emit(s, how === "ko" ? "ko" : "time", "", [loser.id]);
    return;
  }
  for (const me of list) { me.queue = []; if (me.hp <= 0 && me.stun !== "air") { endAct(me); me.stun = "ko"; } }
  setPhase(s, "ko", now);
  emit(s, how === "ko" ? "ko" : "time", "", loser ? [loser.id] : []);
}

/** Without a decided winner after the last round: more rounds, then more health, then more damage dealt. */
function decideByPoints(g: KombatGame) {
  const [a, b] = Object.values(g.players);
  const key = (me: Kombatant) => [me.rounds, me.hp, me.dealt];
  const ka = key(a), kb = key(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] > kb[i] ? a : b;
  return undefined;
}

function phaseTick(s: KombatState, now: number) {
  const g = s.game, list = s.players.filter(p => !p.gone).map(p => g.players[p.id]);
  const since = now - g.phaseAt;
  switch (g.phase) {
    case "select":
      if (list.every(me => me.faction) || since >= GK.selectMs) {
        for (const me of byId(Object.values(g.players))) if (!me.faction) me.faction = FREE_FACTIONS[Math.floor(random(s) * FREE_FACTIONS.length)];
        setPhase(s, "vs", now);
        emit(s, "vs", "", []);
      }
      break;
    case "vs": if (since >= GK.vsMs) startRound(s, 1, now); break;
    case "intro":
      if (since >= GK.introMs) { setPhase(s, "fight", now); g.roundStart = now; emit(s, "fight", "", []); }
      break;
    case "fight": if (!g.training && now - g.roundStart >= GK.roundMs) endRound(s, now, "time"); break;
    case "ko":
      if (since >= GK.koMs) {
        if (g.round >= GK.maxRounds) {
          const best = decideByPoints(g);
          g.winner = best?.id; g.loser = best ? opponentOf(g, best.id)?.id : undefined; g.decided = true; g.finisher = "";
          setPhase(s, "end", now);
          if (best) emit(s, "win", "", [best.id]);
        } else startRound(s, g.round + 1, now);
      }
      break;
    case "finish": {
      const loser = g.players[g.loser!];
      if (g.phaseAt < 0) {
        // Waiting for the loser to land; then the dizzy stand.
        if (loser.ground && loser.stun !== "air") {
          endAct(loser); loser.stun = "dizzy"; loser.vx = 0; loser.crouch = false; loser.guard = false;
          const winner = g.players[g.winner!]; winner.hist = [];
          g.phaseAt = now;
          emit(s, "finish", "", [g.winner!]);
        }
      } else if (since >= GK.finishMs) {
        loser.stun = "ko"; g.finisher = "";
        setPhase(s, "end", now);
        emit(s, "win", "", [g.winner!]);
      }
      break;
    }
    case "fatality":
      if (since >= fatalityMs(g)) { setPhase(s, "end", now); emit(s, "win", "", [g.winner!]); }
      break;
    case "end": if (since >= GK.endMs) s.done = true; break;
  }
}

// ---- fighters --------------------------------------------------------------------------------

function slotAct(me: Kombatant, slot: Slot): Act { return actFor(factionOf(me), slot); }

/** Runs queued presses that fit the current state; others wait up to `GK.buffer` ms. */
function handleQueue(s: KombatState, me: Kombatant, opp: Kombatant, now: number) {
  const g = s.game;
  me.queue = freshPresses(me.queue, now, GK.buffer);
  // Throw escape: in a grip the throw button frees both, wherever it waits in the queue.
  const escape = me.stun === "held" ? me.queue.findIndex(q => q.k === "th") : -1;
  if (escape >= 0) { me.queue.splice(escape, 1); escapeThrow(s, opp, me, now); }
  while (me.queue.length) {
    const q = me.queue[0], dir = dirOf(q.x, q.y, me.face);
    // Breaker: block tap while taking a combo, paid with half the meter.
    if (q.k === "bl") {
      me.queue.shift();
      if ((me.stun === "hit" || me.stun === "air") && !me.noBreak && me.meter >= GK.breakerCost && g.phase === "fight") breaker(s, me, opp, now);
      continue;
    }
    const def = defOf(me), t = now - me.actAt, open = def?.cancel !== undefined && t >= def.cancel;
    // A dash that has to wait never holds up a later press.
    if (q.k === "dash" && me.queue.length > 1 && (me.stun !== "" || !me.ground || (me.act && !open))) { me.queue.shift(); continue; }
    if (me.stun !== "" || !fighting(g)) return;
    // Strings: the next button inside the chain window continues the move (also on whiff or block).
    if (def?.next && t >= def.next.from) {
      const { a, b } = def.next;
      const next = q.k === "attack" ? (a && b && attackDirection(q.x, q.y, me.face) === 1 ? b : a ?? b)
        : q.k === "a" ? a : q.k === "b" ? b : undefined;
      if (next) { me.queue.shift(); startAct(me, next as Act, now); continue; }
    }
    // Specials and the super cancel a normal that connected.
    const cancel = (q.k === "sp" || q.k === "sp2" || q.k === "su") && def && !def.special && !def.air && !isThrow(me.act) && me.landed + me.blocked > 0;
    if (me.act && !cancel && !open) return;
    me.queue.shift();
    if (me.act) endAct(me);
    startPress(s, me, opp, q, dir, now);
  }
}

function startPress(s: KombatState, me: Kombatant, opp: Kombatant, q: Queued, dir: Dir, now: number) {
  const g = s.game;
  if (q.k === "jump") {
    if (me.ground && !me.guard) jump(me, q.x);
    return;
  }
  if (q.k === "dash") {
    // Not during the finisher: there a doubled direction belongs to the fatality.
    if (!me.ground || g.phase !== "fight" || Math.abs(q.x) <= .3) return;
    me.crouch = false; me.guard = false;
    startAct(me, slotAct(me, sign(q.x) === me.face ? "Dash" : "Evade"), now);
    return;
  }
  if (g.phase === "finish" && g.winner === me.id && g.phaseAt >= 0 && (q.k === "attack" || q.k === "sp2")
    && tryFatality(s, me, opp, q.k === "attack" ? "a" : "b", now)) return;
  if (q.k === "attack") {
    if (!me.ground && me.airUsed) return;
    const slot = (me.ground ? ATTACK_SLOTS : AIR_SLOTS)[attackDirection(q.x, q.y, me.face)];
    if (!me.ground) me.airUsed = true;
    me.crouch = slot === "DS" || slot === "DT";
    startAct(me, slotAct(me, slot), now);
    return;
  }
  if (q.k === "a" || q.k === "b") {
    if (g.phase === "finish" && g.winner === me.id && g.phaseAt >= 0 && tryFatality(s, me, opp, q.k, now)) return;
    const punch = q.k === "a";
    if (!me.ground) { if (!me.airUsed) { me.airUsed = true; startAct(me, slotAct(me, punch ? "JS" : "JT"), now); } return; }
    const slot: Slot = dir === 3 ? (punch ? "DS" : "DT") : dir === 1 ? (punch ? "FS" : "FT") : dir === 2 ? (punch ? "BS" : "BT") : (punch ? "S1" : "T1");
    me.crouch = dir === 3;
    startAct(me, slotAct(me, slot), now);
    return;
  }
  if (!me.ground) {
    // Spezial in the air: one air action per jump, like a jump attack.
    if ((q.k === "sp" || q.k === "sp2") && !me.airUsed) { me.airUsed = true; startSpecial(s, me, slotAct(me, dir === 3 ? "AirDown" : "Air"), q.boost, now); }
    return;
  }
  me.crouch = false;
  if (q.k === "th") { startAct(me, slotAct(me, "Throw"), now); return; }
  if (q.k === "su") {
    if (!superReady(me)) return;
    me.meter = 0;
    startAct(me, slotAct(me, "Super"), now);
    emit(s, "super", "", [me.id]);
    return;
  }
  // Spezial: the direction picks one of five; a projectile only while none of one's own flies.
  const slot: Slot = dir === 1 ? "Fwd" : dir === 2 ? "Back" : dir === 3 ? "Down" : dir === 4 ? "Up" : "Shot";
  const act = slotAct(me, slot);
  if (moveOf(act)?.shot && g.shots.some(shot => shot.owner === me.id)) return;
  startSpecial(s, me, act, q.boost, now);
}

/**
 * A neutral opener whose direction came a moment after the tap (two thumbs are rarely exact): within
 * `GK.lateAim` ms and before any hit it becomes the move of that direction, from the same start.
 * Only with the attack button of the new layout (`hb`); the old A and B buttons keep their move.
 */
function lateAim(s: KombatState, me: Kombatant, x: number, y: number, now: number) {
  if (s.game.controlsVersion !== 2 || me.stun !== "" || now - me.actAt > GK.lateAim || me.hitIds.length) return;
  const ground = me.ground && me.act === slotAct(me, "S1"), air = !me.ground && me.act === slotAct(me, "JS");
  const d = ground || air ? attackDirection(x, y, me.face) : 0;
  if (!d) return;
  const slot = (ground ? ATTACK_SLOTS : AIR_SLOTS)[d], act = slotAct(me, slot);
  if (act === me.act) return;
  me.act = act;
  if (ground) me.crouch = slot === "DS" || slot === "DT";
}

function tryFatality(s: KombatState, me: Kombatant, opp: Kombatant, button: "a" | "b", now: number) {
  const dist = Math.abs(opp.x - me.x), recent = me.hist.filter(h => now - h.at <= GK.historyMs).map(h => h.d);
  const def = fatalitiesOf(me).find(f => button === f.button && dist >= f.min && dist <= f.max
    && recent.length >= f.seq.length && f.seq.every((d, i) => recent[recent.length - f.seq.length + i] === d));
  if (!def) return false;
  const g = s.game;
  me.fatality = true; me.queue = []; me.vx = 0; startAct(me, "fatality", now);
  opp.stun = "fatal"; opp.vx = 0;
  g.finisher = "fatality"; g.fatality = def.id;
  setPhase(s, "fatality", now);
  emit(s, "fatality", "", [me.id, opp.id]);
  return true;
}

function breaker(s: KombatState, me: Kombatant, opp: Kombatant, now: number) {
  me.meter -= GK.breakerCost; me.stun = ""; me.combo = 0; me.vx = 0; startAct(me, "breaker", now);
  const away = sign(opp.x - me.x);
  // The attacker is knocked back and loses the rest of the string.
  endAct(opp); opp.queue = [];
  opp.vx = away * 9; opp.stun = "hit"; opp.stunUntil = now + 450;
  emit(s, "breaker", "", [me.id], impact(me, me, "breaker", "break", me.x, me.y + 1));
}

function jump(me: Kombatant, x: number) {
  me.ground = false; me.vy = GK.jumpVy; me.airUsed = false; me.crouch = false; me.guard = false;
  me.vx = Math.abs(x) > .3 ? sign(x) * GK.jumpVx : 0;
}

/** One sub-step of movement for a fighter during a fight phase. */
function moveFighter(s: KombatState, p: MatchPlayer, me: Kombatant, opp: Kombatant, now: number, h: number) {
  const g = s.game, input = inputOfPlayer(s, p);
  const controlled = g.phase === "fight" || (g.phase === "finish" && g.winner === me.id && g.phaseAt >= 0);
  if (input.ha) me.blockAt = now;
  // Stuns run out.
  if ((me.stun === "hit" || me.stun === "block") && now >= me.stunUntil) { me.stun = ""; }
  if (me.stun === "down" && now >= me.stunUntil) { me.stun = ""; startAct(me, "getup", now); }
  if (me.stun === "" && !me.act) { me.combo = 0; me.noBreak = undefined; }
  // A grip stops the thrower's move clock until the throw lands or is escaped.
  if (opp.stun === "held" && isThrow(me.act) && me.fired) me.actAt += h * 1000;
  // Moves end (jump attacks on landing).
  const def = defOf(me);
  if (def && now - me.actAt >= def.ms && !(def.air && !me.ground)) {
    const up = me.act === "getup";
    endAct(me);
    // Giftwolke: up again, but dazed.
    if (up && me.gassed) { me.stun = "hit"; me.stunUntil = me.dazedUntil = now + me.gassed; me.gasSafeUntil = now + GK.gasSafe; me.gassed = undefined; emit(s, "dazed", "", [me.id]); }
  }
  else if (def?.cancel !== undefined && now - me.actAt >= def.cancel && controlled && input.ha) endAct(me);

  // Direction history (fatality inputs) and held stance.
  const dir = controlled ? dirOf(input.x, input.y, me.face) : 0;
  if (dir !== me.dir) { if (dir) me.hist = [...me.hist.filter(e => now - e.at <= GK.historyMs).slice(-7), { d: dir, at: now }]; me.dir = dir; }
  if (me.ground && (free(me) || me.stun === "block")) {
    me.crouch = controlled && input.y > .5;
    me.guard = controlled && input.ha && (free(me) || me.stun === "block");
  } else if (!me.ground) { me.crouch = false; me.guard = false; }
  else me.guard = false;
  if (free(me) && me.ground && Math.abs(opp.x - me.x) > .05) me.face = sign(opp.x - me.x);

  if (controlled) { handleQueue(s, me, opp, now); if (input.hb) lateAim(s, me, input.x, input.y, now); }
  else me.queue = [];
  actEffects(s, me, opp, now);

  // Horizontal motion.
  const act = me.act, t = now - me.actAt, d = defOf(me);
  if (me.ground) {
    if (free(me) && controlled && !me.guard && !me.crouch && input.y >= -.55 && Math.abs(input.x) > .3) {
      const forward = sign(input.x) === me.face, faction = factionOf(me);
      me.vx = sign(input.x) * (forward ? GK.walk[faction] : GK.back[faction]);
    } else if (d?.step && inWindow(t, d.step[0], d.step[1])) me.vx = me.face * d.step[2];
    else me.vx = approach(me.vx, 0, GK.friction * h);
    // Older clients still jump with the stick.
    if (free(me) && controlled && !me.guard && input.y < -.55 && !(g.controlsVersion === 2 && input.hb)) jump(me, input.x);
  }
  // A dash stops at the opponent instead of pushing them along.
  if (isDash(act) && me.ground && opp.y < GK.height * .75 && (opp.x - me.x) * me.face > 0 && Math.abs(opp.x - me.x) <= GK.halfW * 2 + .05) me.vx = 0;
  // Rising uppercut.
  if (d?.rise && me.ground && t >= d.rise[0] && t < d.rise[0] + 30) { me.ground = false; me.vy = d.rise[1]; me.airUsed = true; }
  // Vertical.
  if (!me.ground) {
    const gravity = me.stun === "air" ? GK.juggleGravity * (1 + GK.juggleWeight * me.juggle) : GK.gravity;
    me.vy -= gravity * h;
  }
  me.x += me.vx * h; me.y += me.vy * h;
  // Walls.
  const lo = GK.arena.x0 + GK.halfW, hi = GK.arena.x1 - GK.halfW;
  if (me.x < lo) { me.x = lo; if (me.stun === "air") me.vx = Math.abs(me.vx) * .3; else me.vx = Math.max(0, me.vx); }
  if (me.x > hi) { me.x = hi; if (me.stun === "air") me.vx = -Math.abs(me.vx) * .3; else me.vx = Math.min(0, me.vx); }
  // Landing.
  if (!me.ground && me.y <= 0 && me.vy <= 0) land(s, me, now);
}

function land(s: KombatState, me: Kombatant, now: number) {
  me.y = 0; me.vy = 0; me.ground = true; me.juggle = 0;
  if (me.stun === "air") {
    me.vx *= .3;
    // Knocked out: lies down, except the loser of the deciding round, who gets up dizzy for the finisher.
    if (me.hp <= 0) { endAct(me); const g = s.game; me.stun = g.phase === "finish" && g.loser === me.id && g.phaseAt < 0 ? "" : "ko"; return; }
    me.stun = "down"; me.stunUntil = now + GK.downMs; endAct(me);
    emit(s, "down", "", [me.id]);
    return;
  }
  me.vx = 0;
  const def = defOf(me);
  // A slam strikes the ground and goes on with its recovery.
  if (def?.air || isRiser(me.act)) startAct(me, "land", now);
}

/** Projectiles and the teleport at their moment in the move (throws: resolveThrows). */
function actEffects(s: KombatState, me: Kombatant, opp: Kombatant, now: number) {
  const g = s.game, t = now - me.actAt, def = defOf(me);
  if (!def || me.fired) return;
  if (def.shot && t >= def.shot.at) {
    me.fired = true;
    const shot = shotDef(def.shot.kind, me.boost);
    const lo = GK.arena.x0 + .3, hi = GK.arena.x1 - .3;
    const x = shot.target ? opp.x : shot.speed ? me.x + me.face * (shot.spawn ?? .7) : Math.max(lo, Math.min(hi, me.x + me.face * (shot.spawn ?? .7)));
    g.shots.push({ id: g.nextId++, kind: def.shot.kind, owner: me.id, x, y: shot.y, vx: me.face * shot.speed, born: now, ...(me.boost ? { boost: true } : {}) });
    emit(s, "shot", "", [me.id]);
  } else if (def.dive) {
    me.fired = true;
    me.vx = me.face * def.dive[0]; me.vy = def.dive[1];
  } else if (def.slam) {
    me.fired = true;
    // Down in front of the opponent, not past them.
    const [speed, ms] = def.slam, time = ms / 1000, dx = opp.x - me.x;
    if (Math.abs(dx) > .05) me.face = sign(dx);
    me.vx = me.face * Math.min(speed, Math.max(0, Math.abs(dx) - .8) / time);
    me.vy = GK.gravity * time / 2 - me.y / time; me.ground = false;
  } else if (def.port !== undefined && t >= def.port) {
    me.fired = true;
    // Appear above the opponent, a little on one's own side, and drop.
    const side = sign(opp.x - me.x), lo = GK.arena.x0 + GK.halfW, hi = GK.arena.x1 - GK.halfW;
    me.x = Math.max(lo, Math.min(hi, opp.x - side * .35)); me.y = Math.max(me.y, 2.6); me.vy = -1; me.vx = 0; me.ground = false;
    me.face = sign(opp.x - me.x);
    emit(s, "teleport", "", [me.id]);
  } else if (isWarp(me.act) && t >= GK.warpAt) {
    me.fired = true;
    // Appear behind the opponent; in a corner in front of them.
    const side = sign(opp.x - me.x), lo = GK.arena.x0 + GK.halfW, hi = GK.arena.x1 - GK.halfW;
    let x = opp.x + side * 1.1;
    if (x < lo || x > hi) x = Math.max(lo, Math.min(hi, opp.x - side * 1.1));
    me.x = x; me.y = 0; me.ground = true; me.vx = 0; me.face = sign(opp.x - me.x);
    emit(s, "teleport", "", [me.id]);
  }
}

function damage(s: KombatState, by: Kombatant, o: Kombatant, amount: number, now: number, act: Act = by.act, paid = false) {
  const dealt = Math.min(o.hp, amount);
  o.hp = Math.max(0, o.hp - amount); o.hurtAt = now;
  by.dealt += dealt;
  // What the meter paid for does not refill it: the super (`act`: the move that hit) and boosted specials (`paid`).
  if (!isSuper(act) && !paid) charge(by, amount * GK.gain.damage);
}

// Capture points before any fighter is moved by a simultaneous contact.
// Weight is independent of combo scaling and the target's remaining HP.
function impact(by: Kombatant, target: Kombatant, move: string, cls: HitClass, x: number, y: number): MatchHit {
  return { by: by.id, move, cls, ...contactPoint(x, y, bodyBox(target)) };
}

/** Combo scaling: full damage for two hits, then −10 % per hit down to half. */
const scaleOf = (combo: number) => combo < 2 ? 1 : Math.max(.5, 1 - (combo - 1) * .1);

/** A hit box or projectile touching the opponent in this sub-step, with the attacker's move at that moment. */
interface Contact { by: Kombatant; o: Kombatant; h: Hit; dirX: 1 | -1; projectile: boolean; shot?: ShotKind; boost?: boolean; act: Act; name?: string; at: Circle }
/** Contacts of a sub-step in canonical order: attackers by id, then projectiles by id; "clash" marks two projectiles cancelling. */
type Touch = Contact | "clash";

/**
 * Throws whose moment came, judged together against the state before any of them. Only a free or blocking
 * opponent can be grabbed; throws beat blocks and the Goldschild, and a throw ends a strike of the same
 * sub-step before the hits. The grip holds both for `GK.grabMs`, then the throw lands: the Garde throws
 * over the shoulder, the Schattenklan kicks away, the Flammenteufel blast away. A throw meeting a throw is escaped at once: both grabbed
 * each other, or the grabbed fighter was starting a throw or had pressed it a moment ago.
 */
function resolveThrows(s: KombatState, order: MatchPlayer[], now: number) {
  const g = s.game;
  // Grips whose time ran out.
  for (const p of order) {
    const held = g.players[p.id];
    if (!p.gone && held.stun === "held" && now >= held.stunUntil) landThrow(s, opponentOf(g, p.id)!, held, now);
  }
  const grabs: { me: Kombatant; opp: Kombatant }[] = [];
  for (const p of order) {
    const me = g.players[p.id];
    if (p.gone || me.stun === "ko" || me.stun === "fatal" || !isThrow(me.act) || me.fired || now - me.actAt < GK.throwAt) continue;
    me.fired = true;
    const opp = opponentOf(g, p.id)!;
    const reach = Math.abs(opp.x - me.x) <= GK.throwRange && opp.ground && Math.abs(opp.y - me.y) < .3;
    if (reach && !invulnerable(opp, now) && (opp.stun === "" || opp.stun === "block")) grabs.push({ me, opp });
  }
  for (const { me, opp } of grabs) {
    const mutual = grabs.some(other => other.me === opp);
    if (mutual && me.id > opp.id) continue;
    if (mutual || (isThrow(opp.act) && !opp.fired) || opp.queue.some(q => q.k === "th")) escapeThrow(s, me, opp, now, mutual);
    else grip(s, me, opp, now);
  }
}

/** The grip: the grabbed fighter is held, nothing else touches either of them until the throw lands or is escaped. */
function grip(s: KombatState, me: Kombatant, opp: Kombatant, now: number) {
  endAct(opp); opp.queue = []; opp.guard = false; opp.crouch = false; opp.vx = 0; me.vx = 0; opp.dodgeAt = undefined;
  opp.stun = "held"; opp.stunUntil = now + GK.grabMs;
  me.invUntil = opp.invUntil = now + GK.grabMs;
  emit(s, "grab", "", [opp.id, me.id]);
}

/**
 * The first blow of an ulti landed: the opponent is caught until the last one, wherever both were. Nothing touches
 * either of them meanwhile, no press frees the caught fighter, and the round clock stands still.
 */
function seize(s: KombatState, c: Contact, hit: MatchHit, now: number) {
  const { by, o, h } = c, act = ULTI[factionOf(by)], blows = (MOVES[act] as Move).hits!, side = c.dirX, scale = scaleOf(o.combo), lo = GK.arena.x0 + GK.halfW, hi = GK.arena.x1 - GK.halfW;
  endAct(o); o.queue = []; o.gassed = undefined; o.dazedUntil = undefined;
  damage(s, by, o, Math.min(Math.max(1, Math.round(h.dmg * scale)), Math.max(0, o.hp - 1)), now, c.act);
  startAct(by, act, now); by.force = scale; by.queue = []; by.face = side; o.face = -side as 1 | -1;
  // At a wall the attacker makes room.
  o.x = Math.max(lo, Math.min(hi, by.x + side * GK.ultiGap)); by.x = o.x - side * GK.ultiGap;
  for (const f of [by, o]) { f.y = 0; f.vx = 0; f.vy = 0; f.ground = true; f.crouch = false; f.guard = false; }
  o.stun = "ulti"; o.stunUntil = now + blows[blows.length - 1].from; o.invUntil = o.stunUntil; o.noBreak = true; o.juggle = 0; o.combo++;
  s.game.shots = [];
  emit(s, "bighit", "", [o.id], hit);
  emit(s, "ulti", "", [by.id, o.id]);
}

/** The blows of a running ulti. Before the last one the caught fighter keeps one point of energy, so it always plays to its end. */
function resolveUlti(s: KombatState, order: MatchPlayer[], now: number) {
  const g = s.game;
  let struck = false;
  for (const p of order) {
    const me = g.players[p.id], o = opponentOf(g, p.id), blows = isUlti(me.act) ? defOf(me)!.hits! : undefined;
    if (!blows || !o || o.stun !== "ulti") continue;
    for (let i = 0; i < blows.length; i++) {
      const h = blows[i], last = i === blows.length - 1;
      if (now - me.actAt < h.from || me.hitIds.includes(`${o.id}:${i}`)) continue;
      me.hitIds.push(`${o.id}:${i}`); me.landed++; struck = true;
      const dmg = Math.max(1, Math.round(h.dmg * (me.force ?? 1))), mark = impact(me, o, me.act, last ? "heavy" : "medium", o.x, o.y + 1.2);
      damage(s, me, o, last ? dmg : Math.min(dmg, Math.max(0, o.hp - 1)), now);
      o.combo++;
      if (last) { o.stun = "air"; o.ground = false; o.y = .05; o.vx = me.face * h.launch![0]; o.vy = h.launch![1]; o.juggle = 3; o.invUntil = now; }
      emit(s, last ? "bighit" : "hit", "", [o.id], mark);
    }
  }
  if (struck) checkKo(s, now);
}

function landThrow(s: KombatState, me: Kombatant, opp: Kombatant, now: number) {
  const g = s.game, act = me.act;
  opp.stun = "";
  if (!fighting(g) || !isThrow(act)) return;
  const face = me.face, over = act === "gThrow", dmg = act === "sThrow" ? 11 : 12, hit = impact(me, opp, act, "heavy", me.x, me.y + 1.15);
  if (g.training) g.training.last = { at: now, by: me.id, o: opp.id, act, body: bodyBox(opp), outcome: "Treffer", dmg };
  if (over) opp.x = Math.max(GK.arena.x0 + GK.halfW, Math.min(GK.arena.x1 - GK.halfW, me.x - face * 1.1));
  damage(s, me, opp, dmg, now, act);
  opp.combo++;
  opp.ground = false; opp.y = .05; opp.vy = over ? 7 : 6; opp.vx = (over ? -face : face) * (over ? 3 : 5); opp.stun = "air"; opp.juggle = 3;
  emit(s, "throw", "", [opp.id], hit);
  checkKo(s, now);
}

/** An escaped throw: both let go and slide apart; `me` threw, `opp` was grabbed (`mutual`: each the other). */
function escapeThrow(s: KombatState, me: Kombatant, opp: Kombatant, now: number, mutual = false) {
  const g = s.game, hit = impact(me, opp, me.act, "break", me.x, me.y + 1.15), face = me.face;
  if (g.training) g.training.last = { at: now, by: me.id, o: opp.id, act: me.act, body: bodyBox(opp), outcome: "Gelöst", dmg: 0 };
  for (const f of [me, opp]) {
    endAct(f); f.queue = []; f.guard = false; f.crouch = false;
    f.stun = "block"; f.stunUntil = now + GK.escapeMs; f.invUntil = now;
  }
  me.vx = -face * 6; opp.vx = face * 6;
  if (!mutual) charge(opp, GK.gain.dodge);
  emit(s, "escape", "Wurf gelöst", [opp.id, me.id], hit);
}

/** The Goldschild catches hits now; boosted sooner and longer. */
function shielded(o: Kombatant, now: number) {
  const window = o.boost ? GK.boostParry : GK.parry;
  return o.act === "gSchild" && inWindow(now - o.actAt, window[0], window[1]);
}

/** Collects the active hit boxes touching the opponent; each box hits once per move (`hitIds`), link hits only after a landed one. */
function collectMelee(s: KombatState, a: Kombatant, b: Kombatant, now: number, out: Touch[]) {
  const g = s.game;
  for (const me of [a, b]) {
    const o = me === a ? b : a, def = defOf(me);
    if (!def?.hits || def.ulti || me.stun !== "" || (g.phase === "finish" && o.stun !== "dizzy")) continue;
    if (o.stun === "ko" || o.stun === "fatal") continue;
    const safe = invulnerable(o, now);
    for (const { i, box, c } of activeHits(me, now)) {
      if (me.hitIds.includes(`${o.id}:${i}`)) continue;
      if (safe || !touches(o, c.x, c.y, c.r)) { evade(o, c, now, me.actAt + box.to); continue; }
      me.hitIds.push(`${o.id}:${i}`);
      out.push({ by: me, o, h: box, dirX: me.face, projectile: false, boost: me.boost, act: me.act, name: def.name, at: c });
    }
  }
}

/** Moves projectiles: two meeting cancel each other, a strong one clears an ordinary one; a hit joins the sub-step's contacts. */
function moveShots(s: KombatState, now: number, h: number, out: Touch[]) {
  const g = s.game, gone = new Set<KombatShot>();
  for (const shot of g.shots) shot.x += shot.vx * h;
  for (const shot of g.shots) {
    if (gone.has(shot)) continue;
    const def = shotDef(shot.kind, shot.boost);
    if (shot.x < GK.arena.x0 - .5 || shot.x > GK.arena.x1 + .5 || (def.life !== undefined && now - shot.born >= def.life)) { gone.add(shot); continue; }
    if (def.arm && now - shot.born < def.arm) continue;
    const clash = !def.target && g.shots.find(o => o !== shot && !gone.has(o) && o.owner !== shot.owner && !shotDef(o.kind).target && Math.abs(o.x - shot.x) < shotDef(o.kind, o.boost).r + def.r);
    if (clash) {
      const other = shotDef(clash.kind, clash.boost), wins = !!def.strong && !other.strong;
      if (!wins) gone.add(shot);
      if (!other.strong || def.strong) gone.add(clash);
      out.push("clash");
      if (!wins) continue;
    }
    const owner = g.players[shot.owner], o = opponentOf(g, shot.owner);
    if (!o || !owner || !fighting(g) || o.stun === "ko" || o.stun === "fatal" || (g.phase === "finish" && o.stun !== "dizzy")) continue;
    if (invulnerable(o, now) || !touches(o, shot.x, shot.y, def.r)) evade(o, { x: shot.x, y: shot.y, r: def.r }, now, now + GK.dodgeShot);
    else {
      gone.add(shot);
      // A standing shot pushes away from where it stands.
      const dirX = shot.vx > 0 ? 1 : shot.vx < 0 ? -1 : o.x >= shot.x ? 1 : -1;
      out.push({ by: owner, o, h: def.hit, dirX, projectile: true, shot: shot.kind, boost: shot.boost, act: owner.act, at: { x: shot.x, y: shot.y, r: def.r } });
    }
  }
  g.shots = g.shots.filter(shot => !gone.has(shot));
}

/**
 * Applies the contacts of a sub-step together. Each is judged against the state before any of them:
 * Goldschild parry, finishing a dizzy loser, block or hit. So mirrored hits trade and a double K.o.
 * is a drawn round. The attackers first (string counters, sliding back from a fighter at the wall),
 * then the hit fighters in contact order; the round ends after all of them.
 */
function resolveContacts(s: KombatState, list: Touch[], now: number) {
  if (!list.length) return;
  const g = s.game;
  const outcome = list.map(c => {
    if (c === "clash") return "";
    const o = c.o, h = c.h;
    // Touched after all: nothing was dodged.
    o.dodgeAt = undefined;
    if (shielded(o, now)) return "parry";
    if (o.stun === "dizzy") return "finish";
    const stands = !ducking(o);
    return o.guard && o.ground && (h.level === "high" || h.level === "mid" || (h.level === "low" && !stands) || (h.level === "over" && stands)) ? "block" : "hit";
  });
  const impacts = list.map((c, i) => {
    if (c === "clash") return;
    const cls = outcome[i] === "parry" ? "parry" : outcome[i] === "block" ? "block"
      : outcome[i] === "finish" || c.h.launch || c.h.dmg >= 10 ? "heavy" : c.h.dmg <= 5 ? "light" : "medium";
    return impact(c.by, c.o, c.shot ?? c.act, cls, c.at.x, c.at.y);
  });
  // Training: the last contact of the sub-step for the overlay, judged like all others.
  let lastAt = list.length - 1;
  while (lastAt >= 0 && list[lastAt] === "clash") lastAt--;
  if (g.training && lastAt >= 0) {
    const c = list[lastAt] as Contact, o = outcome[lastAt];
    g.training.last = { at: now, by: c.by.id, o: c.o.id, act: c.projectile ? "Geschoss" : c.act, hit: { ...c.at }, body: bodyBox(c.o),
      outcome: o === "parry" ? "Parade" : o === "block" ? "Block" : "Treffer", dmg: o === "hit" ? Math.max(1, Math.round(c.h.dmg * scaleOf(c.o.combo))) : 0 };
  }
  // The first blow of an ulti takes the opponent out of everything else. Two at once only trade.
  const caught = list.flatMap((c, i) => c !== "clash" && c.h.seize && outcome[i] === "hit" ? [i] : []);
  if (caught.length === 1) { seize(s, list[caught[0]] as Contact, impacts[caught[0]]!, now); return; }
  // Against the wall the attacker slides back instead (a hit that leaves a grounded fighter on the ground).
  list.forEach((c, i) => {
    if (c === "clash") return;
    const o = c.o;
    if (outcome[i] === "hit" && !c.h.launch && o.ground && o.stun !== "air" && (o.x <= GK.arena.x0 + GK.halfW + .05 || o.x >= GK.arena.x1 - GK.halfW - .05)) c.by.vx = -c.dirX * c.h.push * .6;
    if (c.projectile) return;
    if (outcome[i] === "hit" || outcome[i] === "finish") c.by.landed++;
    else if (outcome[i] === "block") c.by.blocked++;
  });
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "clash") { emit(s, "clash", "", []); continue; }
    const { by, o, h, dirX } = c;
    if (outcome[i] === "parry") {
      // Goldschild: catches the hit and counters a close attacker.
      const boost = o.boost;
      startAct(o, "gKonter", now);
      o.boost = boost;
      if (!boost) charge(o, GK.gain.parry);
      emit(s, "parry", "", [o.id], impacts[i]);
      if (!c.projectile) {
        endAct(by); by.queue = [];
        damage(s, o, by, boost ? GK.boostCounterDmg : GK.counterDmg, now, "gKonter", boost); by.combo = 1;
        by.ground = false; by.y = Math.max(by.y, .05); by.vy = 9; by.vx = -dirX * 4; by.stun = "air"; by.juggle = 2;
        emit(s, "hit", "", [by.id], impact(o, by, "gKonter", "heavy", o.x, o.y + 1.25));
      }
      continue;
    }
    if (outcome[i] === "finish") {
      // Dizzy loser: any hit finishes the fight.
      o.stun = "air"; o.ground = false; o.y = .05; o.vy = 7; o.vx = dirX * 5; o.hurtAt = now; o.hp = 0;
      g.finisher = "hit";
      setPhase(s, "end", now);
      emit(s, "finished", "", [by.id, o.id], impacts[i]);
      if (c.name && o.combo >= 3) emit(s, "combo", c.name, [by.id]);
      return;
    }
    if (outcome[i] === "block") {
      o.stun = "block"; o.stunUntil = now + h.block; o.vx = dirX * h.push * .7;
      if (h.chip) { const chip = Math.max(1, Math.round(h.dmg * h.chip)); o.hp = Math.max(1, o.hp - chip); o.hurtAt = now; }
      charge(o, GK.gain.block);
      emit(s, "block", "", [o.id], impacts[i]);
      // A blocked first blow is the end of the ulti: the attacker bounces off and stands open.
      if (h.seize && by.stun === "") {
        endAct(by); by.queue = [];
        by.stun = "hit"; by.stunUntil = now + GK.ultiRecoil; by.noBreak = true; by.vx = -dirX * 6;
        emit(s, "ultistop", "Ulti geblockt", [by.id, o.id]);
      }
      continue;
    }
    const dmg = Math.max(1, Math.round(h.dmg * scaleOf(o.combo)));
    endAct(o); o.queue = []; o.guard = false; o.dazedUntil = undefined;
    // Only a fighter on the ground breathes the cloud in, and not again right after the last time.
    const gas = h.daze !== undefined, dazes = gas && o.ground && o.stun !== "air" && now >= (o.gasSafeUntil ?? 0);
    o.gassed = dazes ? h.daze : undefined;
    damage(s, by, o, dmg, now, c.act, c.boost);
    o.combo++;
    if (isSuper(c.act) && !c.projectile) o.noBreak = true;
    if ((h.launch && (!gas || dazes)) || !o.ground || o.stun === "air") {
      // Launch or juggle: into the air until landing; each juggle hit lifts less.
      const lift = h.launch ? h.launch[1] : 5.5;
      o.vy = lift * Math.max(.45, 1 - .12 * o.juggle); o.vx = dirX * (h.launch ? h.launch[0] : 1.5);
      o.ground = false; o.y = Math.max(o.y, .05); o.stun = "air"; o.juggle++; o.crouch = false;
    } else {
      o.stun = "hit"; o.stunUntil = now + h.stun; o.vx = dirX * h.push;
    }
    // Schattenkette: the hit pulls the target in front of the thrower.
    const pull = c.shot ? shotDef(c.shot, c.boost).pull : undefined;
    if (pull !== undefined && o.stun === "hit") o.x = Math.max(GK.arena.x0 + GK.halfW, Math.min(GK.arena.x1 - GK.halfW, by.x + dirX * pull));
    emit(s, dmg >= 10 ? "bighit" : "hit", "", [o.id], impacts[i]);
    if (c.name && o.combo >= 3) emit(s, "combo", c.name, [by.id]);
  }
  checkKo(s, now);
}

/** Says once per fight that `GK.comebackGain` counts from here. */
function comeback(s: KombatState, me: Kombatant) {
  if (me.comeback || me.hp <= 0 || me.hp >= GK.comebackHp) return;
  me.comeback = true;
  emit(s, "comeback", "Comeback", [me.id]);
}

/** The dodged blow is past. */
function dodge(s: KombatState, me: Kombatant, now: number) {
  if (me.dodgeAt === undefined || now < me.dodgeAt) return;
  me.dodgeAt = undefined;
  charge(me, GK.gain.dodge);
  emit(s, "dodge", "Ausgewichen", [me.id]);
}

function checkKo(s: KombatState, now: number) {
  const g = s.game;
  if (g.phase !== "fight") return;
  // Training: no K.o.; the energy fills up again and the fight goes on.
  if (g.training) {
    for (const me of byId(Object.values(g.players))) if (me.hp <= 0) { me.hp = GK.hp; me.combo = 0; me.comeback = false; emit(s, "refill", "Energie aufgefüllt", [me.id]); }
    return;
  }
  if (Object.values(g.players).some(me => me.hp <= 0)) endRound(s, now, "ko");
}

/** Bodies push each other apart on the ground; a jump can pass over the head. */
function separate(a: Kombatant, b: Kombatant) {
  const over = a.y > b.y + GK.height * .75 || b.y > a.y + GK.height * .75;
  const dx = b.x - a.x, min = GK.halfW * 2;
  if (!over && Math.abs(dx) < min) {
    const push = (min - Math.abs(dx)) / 2, side = dx === 0 ? (a.slot < b.slot ? 1 : -1) : sign(dx);
    a.x -= side * push; b.x += side * push;
  }
  // Keep both on screen: the gap closes from both sides.
  const gap = Math.abs(b.x - a.x);
  if (gap > GK.maxGap) { const pull = (gap - GK.maxGap) / 2, side = sign(b.x - a.x); a.x += side * pull; b.x -= side * pull; }
  const lo = GK.arena.x0 + GK.halfW, hi = GK.arena.x1 - GK.halfW;
  for (const me of [a, b]) me.x = Math.max(lo, Math.min(hi, me.x));
  // A body pushed into the wall moves the other one instead.
  if (!over && Math.abs(b.x - a.x) < min - 1e-6) {
    const side = sign(b.x - a.x);
    if (a.x <= lo + 1e-6 || a.x >= hi - 1e-6) b.x = a.x + side * min; else a.x = b.x - side * min;
  }
}

function step(s: KombatState, dt: number) {
  const g = s.game, h = dt / GK.substeps, order = byId(s.players);
  for (let k = 0; k < GK.substeps; k++) {
    const now = s.time - dt * 1000 + (k + 1) * h * 1000;
    if (s.done) return;
    // The round clock stands still while an ulti runs.
    if (g.phase === "fight" && order.some(p => g.players[p.id].stun === "ulti")) g.roundStart += h * 1000;
    phaseTick(s, now);
    const ids = order.filter(p => !p.gone).map(p => p.id);
    if (ids.length < 2 || g.phase === "select" || g.phase === "vs" || g.phase === "intro") continue;
    if (g.phase === "fatality") continue;
    resolveThrows(s, order, now);
    resolveUlti(s, order, now);
    for (const p of order) {
      if (p.gone) continue;
      const me = g.players[p.id], opp = opponentOf(g, p.id)!;
      if (me.stun === "ko" || me.stun === "fatal") { me.vx = approach(me.vx, 0, GK.friction * h); continue; }
      moveFighter(s, p, me, opp, now, h);
    }
    const [a, b] = ids.map(id => g.players[id]);
    separate(a, b);
    // Hits of this sub-step: first all contacts, then all at once.
    if (fighting(g)) { const contacts: Touch[] = []; collectMelee(s, a, b, now, contacts); moveShots(s, now, h, contacts); resolveContacts(s, contacts, now); }
    else g.shots = [];
    if (g.phase === "fight") for (const id of ids) { dodge(s, g.players[id], now); comeback(s, g.players[id]); }
    else for (const id of ids) g.players[id].dodgeAt = undefined;
  }
}

function press(s: KombatState, p: MatchPlayer, kind: Press, _at: number, value: number) {
  const g = s.game, me = g.players[p.id];
  if (!me || p.gone || s.done) return;
  const picked = kind === "n" ? FACTIONS.find(f => GK_CMD[f] === value) : undefined;
  if (picked) {
    if (g.phase === "select" && !me.faction && FREE_FACTIONS.includes(picked)) { me.faction = picked; emit(s, "pick", "", [me.id]); }
    return;
  }
  const v2 = g.controlsVersion === 2;
  const k: Queued["k"] | undefined = kind === "a" ? (v2 && p.input.hb ? "attack" : "a") : kind === "b" ? "b"
    : v2 && value === GK_CMD.jump ? "jump" : v2 && value === GK_CMD.dash ? "dash" : v2 && value === GK_CMD.specialV2 ? "sp2"
    : value === GK_CMD.special ? "sp" : value === GK_CMD.super ? "su" : value === GK_CMD.throw ? "th" : value === GK_CMD.block ? "bl" : undefined;
  const boost = k === "sp2" && (p.input.ha || (me.blockAt !== undefined && s.time - me.blockAt <= GK.boostGrace));
  if (k && fighting(g)) queuePress(me.queue, { k, x: p.input.x, y: p.input.y, at: s.time, ...(boost ? { boost } : {}) });
}

// ---- bots ------------------------------------------------------------------------------------

/** A string per faction the bot plays: the buttons after the opener. */
export const BOT_STRINGS: Record<Faction, { open: "a" | "b"; dir?: Dir; rest: ("a" | "b")[] }[]> = {
  garde: [{ open: "a", rest: ["a", "b"] }, { open: "b", rest: ["b", "a"] }, { open: "a", dir: 1, rest: ["a"] }],
  schatten: [{ open: "a", rest: ["b", "a", "b"] }, { open: "a", rest: ["a", "a"] }, { open: "b", dir: 2, rest: ["b"] }],
  flammen: [{ open: "a", rest: ["b", "a", "b"] }, { open: "a", rest: ["a", "a"] }, { open: "a", dir: 1, rest: ["a"] }]
};

// Keep the tactical decisions shared between layouts. Translate the chosen move into
// a real V2 input, including a change of direction at a fork in a string.
function botIntent(s: KombatState, id: string): BotIntent {
  const intent = chooseMove(s, id), me = s.game.players[id];
  if (!me || s.game.controlsVersion !== 2) return intent;
  if (s.game.phase === "finish" && intent.pressB) return { command: GK_CMD.specialV2 };
  // Two of five specials boosted while the meter pays for them.
  if (intent.command === GK_CMD.special) return { ...intent, command: GK_CMD.specialV2, hb: true, ha: me.meter >= GK.boostCost && hash(`${id}:boost:${Math.floor(s.time / 300)}`) % 5 < 2 };
  if (intent.pressA || intent.pressB) {
    const next = moveOf(me.act)?.next;
    const v2 = { pressA: true, hb: true };
    if (next) return { ...v2, x: next.a && next.b && intent.pressB ? me.face : 0 };
    if (intent.y === 1) return { ...v2, y: intent.pressB ? 1 : -1 };
    if (intent.pressB) return { ...v2, x: intent.x || me.face, y: intent.x ? -1 : 1 };
    return { ...intent, hb: true };
  }
  if (intent.y === -1) return { command: GK_CMD.jump, x: intent.x ?? 0 };
  return intent;
}

function chooseMove(s: KombatState, id: string): BotIntent {
  const g = s.game, me = g.players[id], opp = opponentOf(g, id);
  if (!me || !opp) return {};
  const salt = hash(`${id}:${Math.floor(s.time / 300)}`), roll = (salt % 1000) / 1000;
  if (g.phase === "select") return !me.faction && s.time - g.phaseAt > 900 + (hash(id) % 1400) ? { command: hash(`${id}:${s.seed}`) % 2 ? GK_CMD.schatten : GK_CMD.garde } : {};
  const fwd = sign(opp.x - me.x), dx = Math.abs(opp.x - me.x);
  // Finisher: walk to the distance, enter the fatality (about two thirds of the time), else a plain hit.
  if (g.phase === "finish") {
    if (g.winner !== id || g.phaseAt < 0) return {};
    const mood = hash(`${id}:${g.phaseAt}`), fats = fatalitiesOf(me), fat = fats[mood % fats.length], wants = mood % 3 !== 0, since = s.time - g.phaseAt;
    if (!wants) return dx > 1.3 ? { x: fwd } : since > 900 ? { pressA: true } : {};
    if (dx > fat.max - .3) return { x: fwd };
    if (dx < fat.min + .3) return { x: -fwd };
    if (since < 1200) return {};
    // Each direction for 100 ms with a neutral gap, then the button.
    const beat = Math.floor((since - 1200) / 100) % (fat.seq.length * 2 + 2);
    if (beat < fat.seq.length * 2) {
      if (beat % 2) return {};
      const d = fat.seq[beat / 2];
      return d === 1 ? { x: me.face } : d === 2 ? { x: -me.face } : d === 3 ? { y: 1 } : { y: -1 };
    }
    return beat === fat.seq.length * 2 ? (fat.button === "a" ? { pressA: true } : { pressB: true }) : {};
  }
  if (g.phase !== "fight") return {};
  if (g.training) return trainingIntent(s, me, opp, g.training);
  // Breaker when a combo hurts and the meter allows it.
  if (me.stun === "hit" && me.meter >= GK.breakerCost && me.combo >= 3 && roll < .3) return { command: GK_CMD.block, ha: true };
  // Throw escape after a human-like reaction, in about two of five grips.
  if (me.stun === "held") return s.time - (me.stunUntil - GK.grabMs) >= 150 && roll < .3 ? { command: GK_CMD.throw } : {};
  if (me.stun === "air" || me.stun === "down") return {};
  const oppDef = moveOf(opp.act), oppT = s.time - opp.actAt;
  // Defence: block a coming attack (crouching against lows), sometimes too late.
  const swing = !!oppDef?.hits?.some(box => oppT < box.to && box.from - oppT < 260), threat = swing || g.shots.some(shot => shot.owner === opp.id && Math.abs(shot.x - me.x) < 4 && sign(me.x - shot.x) === sign(shot.vx));
  if (threat && dx < 3.2 + (g.shots.length ? 2 : 0) && roll < .62) {
    // The next blow decides: the Sichelmond comes high first, then low.
    const low = oppDef?.hits?.find(box => oppT < box.to)?.level === "low";
    return { ha: true, y: low ? 1 : 0 };
  }
  // Now and then an evade step instead of the block.
  if (swing && free(me) && me.ground && dx < 2.2 && roll < .7) return { command: GK_CMD.dash, x: -fwd };
  // Anti-air: uppercut against a jump-in.
  if (!opp.ground && opp.stun === "" && dx < 2.2 && opp.vy < 2 && roll < .55) return { y: 1, pressA: true };
  if (me.act) {
    // Continue the chosen string inside the chain window.
    const def = moveOf(me.act), plan = BOT_STRINGS[factionOf(me)][salt % 3];
    // Out of a dash straight into a throw or the opener.
    if (isDash(me.act) && s.time - me.actAt >= def!.cancel! && dx < 1.35 && roll < .8) return opp.guard ? { command: GK_CMD.throw } : { pressA: true };
    if (def?.next && s.time - me.actAt >= def.next.from) {
      const next = plan.rest.find(k => def.next![k]);
      if (next && roll < .9) return next === "a" ? { pressA: true } : { pressB: true };
    }
    // Cancel a landed normal into a special now and then.
    if (def && !def.special && me.landed && roll > .82 && !def.next) return roll > .91 ? { command: GK_CMD.special, x: fwd } : { command: GK_CMD.special };
    return {};
  }
  if (me.stun !== "") return {};
  // Presses on the bot's own beat (every 150 ms), walking in between.
  const beat = (Math.floor(s.time / 50) + hash(id)) % 3 === 0, shooting = g.shots.some(shot => shot.owner === id);
  // Jump-in: an air special when above or close to the opponent, now and then the slam.
  if (!me.ground && !me.airUsed && dx < 2.4 && roll > .55) return roll > .78 ? { command: GK_CMD.special, y: 1 } : { command: GK_CMD.special };
  if (superReady(me) && dx < 2.2 && beat) return { command: GK_CMD.super };
  if (dx > 4.2) {
    if (beat && roll < .18 && !shooting) return { command: GK_CMD.special };
    if (beat && roll < .25 && !shooting) return { command: GK_CMD.special, x: fwd };
    // The teleports close the distance.
    if (factionOf(me) !== "garde" && beat && roll > .93) return { command: GK_CMD.special, y: 1 };
    if (beat && me.ground && roll > .78) return { command: GK_CMD.dash, x: fwd };
    return { x: fwd };
  }
  if (dx > 1.5) {
    if (beat && roll < .1) return { command: GK_CMD.special, x: -fwd };
    if (beat && roll < .15 && !shooting) return { command: GK_CMD.special, y: -1 };
    // The Glutsprung also surprises from the middle distance.
    if (factionOf(me) === "flammen" && beat && roll > .95) return { command: GK_CMD.special, y: 1 };
    if (beat && roll > .92) return { x: fwd, y: -1 };
    if (beat && me.ground && dx > 2.3 && roll > .8) return { command: GK_CMD.dash, x: fwd };
    return { x: fwd };
  }
  if (!beat) return roll < .2 ? { x: -fwd * .6 } : {};
  if (opp.guard && roll < .35) return { command: GK_CMD.throw };
  // Now and then a throw at close range, also against a fighter who does not guard.
  if (dx < GK.throwRange - .1 && roll > .9) return { command: GK_CMD.throw };
  if (roll < .14) return { y: 1, pressB: true };
  if (roll < .22) return { y: 1, pressA: true };
  const plan = BOT_STRINGS[factionOf(me)][salt % 3];
  const x = plan.dir === 1 ? fwd : plan.dir === 2 ? -fwd : 0;
  return plan.open === "a" ? { x, pressA: true } : { x, pressB: true };
}

/**
 * The training partner: stands, holds a high or low guard, jumps every 1.2 s or walks in and plays its
 * strings. Deterministic: time and id only.
 */
function trainingIntent(s: KombatState, me: Kombatant, opp: Kombatant, training: CombatTraining): BotIntent {
  const mode = trainingModeAt(training, me.id, s.time, hash), fwd = sign(opp.x - me.x), dx = Math.abs(opp.x - me.x);
  if (mode === "blocken") return { ha: true };
  if (mode === "blocken-tief") return { ha: true, y: 1 };
  if (me.stun !== "") return {};
  if (mode === "springen") return me.ground && !me.act && Math.floor(s.time / 50) % 24 === 0 ? { y: -1 } : {};
  if (mode !== "angreifen") return {};
  if (me.act) {
    const def = moveOf(me.act), plan = BOT_STRINGS[factionOf(me)][0];
    const next = def?.next && s.time - me.actAt >= def.next.from ? plan.rest.find(k => def.next![k]) : undefined;
    return next === "a" ? { pressA: true } : next === "b" ? { pressB: true } : {};
  }
  if (dx > 1.5) return { x: fwd };
  if ((Math.floor(s.time / 50) + hash(me.id)) % 3 !== 0) return {};
  // Every third opening is a throw, so the throw escape can be practised.
  return dx < GK.throwRange - .1 && Math.floor(s.time / 600) % 3 === 2 ? { command: GK_CMD.throw } : { pressA: true };
}

// ---- training (developers) ---------------------------------------------------------------------

/** Turns a fresh match into a training match (developer view only): chosen factions, straight into the fight. */
export function startKombatTraining(s: KombatState, mode: TrainingMode, factions: Record<string, Faction>) {
  const g = s.game, first = !g.training;
  g.training = { ...g.training, mode };
  if (!first) return;
  for (const me of Object.values(g.players)) me.faction = factions[me.id] ?? "garde";
  startRound(s, 1, s.time);
  setPhase(s, "fight", s.time); g.roundStart = s.time;
}
/** Training tool: sets a fighter's energy (1–100) and meter (0–100). */
export function setKombatValues(s: KombatState, id: string, values: { hp?: number; meter?: number }) {
  const me = s.game.players[id];
  if (!s.game.training || !me) throw new Error("Nur im Training.");
  if (values.hp !== undefined) me.hp = Math.max(1, Math.min(GK.hp, Math.round(values.hp)));
  if (values.meter !== undefined) me.meter = Math.max(0, Math.min(GK.meterMax, Math.round(values.meter)));
}
const QUEUE_NAMES: Record<Queued["k"], string> = { attack: "Angriff", jump: "Sprung", dash: "Doppeltipp", sp2: "Spezial", a: "Schlag", b: "Tritt", sp: "Spezial", su: "Ulti", th: "Wurf", bl: "Block" };
/** Overlay data at the view's time from the rules' own functions (body box, active hit circles). */
export function kombatDebug(s: KombatState, viewer: string): CombatDebug {
  const g = s.game, now = s.time;
  const fighters = byId(Object.values(g.players)).map(me => {
    const def = defOf(me), t = now - me.actAt, { phase, window } = movePhase(def?.hits, t);
    const shield = shielded(me, now);
    return { id: me.id, body: bodyBox(me), hits: me.stun === "" ? activeHits(me, now).map(h => h.c) : [], act: me.act, t: me.act ? t : 0, phase, window,
      inv: invulnerable(me, now), guard: shield ? "Goldschild" : me.guard && me.ground ? (ducking(me) ? "tief" : "hoch") : "" };
  });
  return { time: now, fighters, queue: (g.players[viewer]?.queue ?? []).map(q => QUEUE_NAMES[q.k]), last: g.training?.last };
}

// ---- module ----------------------------------------------------------------------------------

export const GOLDEN_KOMBAT_RULES = "1 gegen 1 von der Seite, Handy quer halten. Die Figur bestimmt die Fraktion: TheGoldenSchmidt und Wikinger Max kämpfen für die Goldene Garde (schwer, harte Treffer), MC Goldie und Lil Schmidt für den Schattenklan (schnell, lange Kombos), Krösus und The Hot Mili für die Flammenteufel (Feuer, Teleport, Giftwolke). Wer zuerst zwei Runden gewinnt, gewinnt den Kampf; eine Runde dauert 60 Sekunden, danach entscheidet die verbleibende Energie. Mit dem Stick laufen und nach unten ducken. Zweimal kurz zum Gegner tippen ist ein Vorstoß, zweimal weg ein Ausweichschritt, der kurz unverwundbar macht. Zum Springen Sprung tippen. Block halten wehrt Angriffe ab: Tiefe nur geduckt, Überkopf-Angriffe nur stehend. Angriff (A) im Takt drücken für Kombos. ↑A ist der Aufwärtshaken, ↓A trifft tief, Schräg nach vorn unten + A startet mit einem Tritt. Pfeile gelten mit Blick nach rechts. Bei der klassischen Belegung im Profil sind Schlag und Tritt getrennt, hoch springt und ↓ Schlag ist der Aufwärtshaken. Spezialangriffe gehen jederzeit: Spezial löst je nach Richtung einen von fünf aus, in der Luft einen sechsten und mit ↓ in der Luft einen siebten. Block halten und Spezial drücken verstärkt ihn für ein Drittel der Leiste. Die Leiste füllt sich nur, wenn du triffst, blockst oder ausweichst. Die Ulti geht nur mit voller Leiste und lässt sich blocken. Trifft ihr erster Schlag, kann sich der Gegner bis zum letzten nicht mehr befreien, die Rundenzeit steht so lange still; verfehlt sie, verpufft sie; geblockt bricht sie sofort ab, und du stehst kurz offen da. Eine Richtung ändert die Ulti nicht. Unter 30 % Energie füllt sich die Leiste anderthalbmal so schnell. Mit halber Leiste bricht Block während einer gegnerischen Kombo aus, nicht aber nach einem Treffer der Ulti-Taste. Wurf packt Blockende aus der Nähe. Die Fatality beendet nur den gewonnenen Kampf. Nach der entscheidenden Runde heißt es FINISH IT!: Mit einer der eingeblendeten Eingaben im richtigen Abstand gelingt sie, die Goldene Garde hat zwei zur Wahl.";

export const goldenKombat: MatchModule<KombatGame> = {
  id: "goldenkombat",
  meta: {
    name: "Golden Kombat", seconds: 360, players: [2], hz: 20,
    instruction: "Gewinne zwei Runden mit den Zügen deiner Fraktion. Kombos, Spezialangriffe und am Ende eine Fatality.",
    rules: GOLDEN_KOMBAT_RULES,
    controls: "Stick laufen und ducken, doppelt tippen für Vorstoß und Ausweichschritt · Angriff, die Richtung wählt den Zug · Sprung · Block halten · Spezial mit Richtung · mit Block verstärkt · Wurf in Reichweite · Ulti bei voller Leiste.",
    look: { icon: "♛", action: "Kombos, Spezialangriffe, Fatality", hint: "Stick · Angriff · Sprung · Block · Spezial", goal: "Zwei Runden gewinnen" }
  },
  create(s) {
    const g: KombatGame = { controlsVersion: 2, phase: "select", phaseAt: 0, round: 0, roundStart: 0, players: {}, shots: [], nextId: 1, decided: false };
    s.players.forEach((p, i) => { g.players[p.id] = newFighter(p.id, i, figureFaction(p.characterId)); });
    return g;
  },
  step,
  press,
  remove(s, pid) {
    const g = s.game, other = opponentOf(g, pid);
    if (!g.winner && other) { g.winner = other.id; g.loser = pid; g.decided = true; g.finisher = ""; }
  },
  standings(s) {
    const g = s.game;
    return rank(s.players.map(p => {
      const me = g.players[p.id], faction = me.faction ? FACTION_INFO[me.faction].name : "ohne Fraktion";
      return { id: p.id, score: me.rounds,
        detail: `${me.rounds} ${me.rounds === 1 ? "Runde" : "Runden"} · ${faction}${me.fatality ? " · Fatality" : ""}`,
        keys: [presence(p), g.winner === p.id ? 1 : 0, me.rounds, me.hp, me.dealt] };
    }));
  },
  finish(s) {
    const g = s.game;
    if (!g.winner) { const best = decideByPoints(g); g.winner = best?.id; g.loser = best ? opponentOf(g, best.id)?.id : undefined; }
    g.decided = true;
  },
  publicGame(s, viewer) {
    // Waiting presses and the direction history belong to their own device only.
    const g = s.game, players: Record<string, Kombatant> = {};
    for (const [pid, me] of Object.entries(g.players)) players[pid] = { ...me, hitIds: [...me.hitIds], queue: pid === viewer ? me.queue.map(q => ({ ...q })) : [], hist: pid === viewer ? me.hist.map(e => ({ ...e })) : [] };
    return { ...g, players, shots: g.shots.map(x => ({ ...x })) };
  },
  bot: (s, id) => botIntent(s as KombatState, id)
};

/** The finisher input in screen arrows for a fighter facing `face` (forward = towards the opponent). */
export function fatalityArrows(def: FatalityDef, face: 1 | -1) {
  return def.seq.map(d => d === 3 ? "↓" : d === 4 ? "↑" : (d === 1) === (face === 1) ? "→" : "←");
}

import { GK, isUlti, opponentOf, type Act, type Faction, type KombatGame, type Kombatant } from "../../../shared/matches/goldenKombat";

/**
 * How the ultis are staged in the web view: which clip both fighters show at a moment, where they are, how near the
 * camera comes and what the call says. Pure data and functions of the time since the first blow landed (ms); the
 * blows fall on the beats of the rules (`gUlti`, `sUlti`, `fUlti`). ultiEffects.ts adds anvil, blades and claws.
 */
export type UltiAct = "gUlti" | "sUlti" | "fUlti";
/** A clip from here to the next cut, between two phases; `loop`: length of one round of it instead. */
interface Cut { from: number; clip: string; a: number; b: number; ease?: Ease; loop?: number; blend?: number }
type Ease = "in" | "out" | "flat";
/** Value at a moment; the way there is smooth unless told otherwise. */
export type Key = readonly [ms: number, value: number, ease?: Ease];
interface Part { cuts: readonly Cut[]; /** Forward from the attacker's place, and up (m). */ z: readonly Key[]; y: readonly Key[]; gone?: readonly [number, number] }
export interface UltiPlan { faction: Faction; name: string; by: Part; on: Part; zoom: readonly Key[]; /** The last blow, from which the opponent flies by the rules. */ last: number; /** The effects have died down. */ length: number }

const GAP = GK.ultiGap, FLINCH = .14;
export const ULTIS: Readonly<Record<UltiAct, UltiPlan>> = {
  // The uppercut throws the opponent onto the anvil that breaks out of the ground, two blows of the sun hammer, then the leap.
  gUlti: {
    faction: "garde", name: "Amboss der Sonne", last: 3200, length: 4700,
    by: {
      cuts: [{ from: 0, clip: "cross", a: .29, b: .29 }, { from: 130, clip: "uppercut", a: .03, b: .35, ease: "in", blend: 90 }, { from: 400, clip: "uppercut", a: .35, b: .66 },
        { from: 840, clip: "hammerFist", a: 0, b: .3, ease: "out", blend: 180 }, { from: 1340, clip: "hammerFist", a: .3, b: .47, ease: "in" }, { from: 1500, clip: "hammerFist", a: .47, b: .5 }, { from: 1610, clip: "hammerFist", a: .5, b: .28 },
        { from: 1900, clip: "hammerFist", a: .28, b: .47, ease: "in" }, { from: 2060, clip: "hammerFist", a: .47, b: .52 }, { from: 2200, clip: "meteorHammer", a: 0, b: .15, blend: 160 }, { from: 2520, clip: "meteorHammer", a: .15, b: .52, ease: "flat" },
        { from: 3200, clip: "meteorHammer", a: .52, b: .56 }, { from: 3380, clip: "meteorHammer", a: .56, b: 1 }],
      z: [[130, 0], [400, .12], [840, 0], [1340, .1], [2200, .1], [2520, -.3], [3200, .22, "flat"], [3420, .22], [3880, 0]], y: [[2520, 0], [2880, 1.15, "out"], [3200, 0, "in"]]
    },
    on: {
      cuts: [{ from: 0, clip: "hit", a: FLINCH, b: FLINCH }, { from: 130, clip: "hit", a: FLINCH, b: .3 }, { from: 400, clip: "airHit", a: 0, b: .6, blend: 50 }, { from: 740, clip: "knockdown", a: .34, b: .48, blend: 120 },
        { from: 860, clip: "knockdown", a: .48, b: .62 }, { from: 1500, clip: "knockdown", a: .46, b: .62, ease: "out", blend: 30 }, { from: 2060, clip: "knockdown", a: .46, b: .62, ease: "out", blend: 30 }],
      z: [[0, GAP]], y: [[400, 0], [620, 1.1, "out"], [860, .6, "in"]]
    },
    zoom: [[0, 1], [240, 1.3], [2200, 1.36], [2850, 1.12], [3200, 1.2, "in"], [3560, 1.2], [3900, 1]]
  },
  // The attacker melts into the night, five shadows cut through the opponent, blades lift them, the sickle falls from the moon.
  sUlti: {
    faction: "schatten", name: "Nacht der tausend Klingen", last: 3040, length: 4500,
    by: {
      cuts: [{ from: 0, clip: "cross", a: .29, b: .29 }, { from: 120, clip: "crouch", a: 0, b: 1, blend: 120 }, { from: 2440, clip: "hammerFist", a: .1, b: .3, blend: 0 }, { from: 2860, clip: "hammerFist", a: .3, b: .47, ease: "in" },
        { from: 3040, clip: "hammerFist", a: .47, b: .52 }, { from: 3260, clip: "hammerFist", a: .52, b: 1 }],
      z: [[120, 0], [330, -.15], [2440, -.15], [3040, .12, "flat"], [3260, .12], [3680, 0]], y: [[335, 0], [340, 2.7], [2440, 2.7], [2640, 2.5, "out"], [3040, 0, "in"]], gone: [330, 2480]
    },
    on: {
      cuts: [{ from: 0, clip: "hit", a: FLINCH, b: FLINCH }, { from: 130, clip: "dizzy", a: .1, b: .45, blend: 160 }, { from: 610, clip: "hitLight", a: .02, b: .35, blend: 25 }, { from: 850, clip: "hit", a: .03, b: .2, blend: 25 }, { from: 1050, clip: "hitLight", a: .02, b: .3, blend: 25 },
        { from: 1210, clip: "hit", a: .03, b: .16, blend: 25 }, { from: 1350, clip: "hit", a: .06, b: .34, blend: 25 }, { from: 1620, clip: "dizzy", a: .15, b: .4, blend: 200 }, { from: 2050, clip: "airHit", a: 0, b: .4, ease: "out", blend: 50 }],
      z: [[0, GAP]], y: [[2045, 0], [2170, .6, "out"], [3040, .55]]
    },
    zoom: [[0, 1], [300, 1.28], [1360, 1.42], [2050, 1.42], [2240, 1.12, "out"], [2860, 1.1], [3040, 1.24, "in"], [3400, 1.2], [3700, 1]]
  },
  // Two claws of lava clap together on the opponent, squeeze, slam them down and drag them under; the ground spits them out.
  fUlti: {
    faction: "flammen", name: "Umarmung der Hölle", last: 3320, length: 4900,
    by: {
      cuts: [{ from: 0, clip: "cross", a: .29, b: .29 }, { from: 130, clip: "fightIdle", a: 0, b: 1, loop: 1000, blend: 160 }, { from: 1620, clip: "hammerFist", a: 0, b: .3, blend: 140 }, { from: 1980, clip: "hammerFist", a: .3, b: .47, ease: "in" }, { from: 2120, clip: "hammerFist", a: .47, b: .53 },
        { from: 2640, clip: "uppercut", a: 0, b: .2, blend: 200 }, { from: 3180, clip: "uppercut", a: .2, b: .35, ease: "in" }, { from: 3320, clip: "uppercut", a: .35, b: .42 }, { from: 3560, clip: "uppercut", a: .42, b: 1 }],
      z: [[130, 0], [470, -.55], [3480, -.55], [3980, 0]], y: [[0, 0]]
    },
    on: {
      cuts: [{ from: 0, clip: "hit", a: FLINCH, b: FLINCH }, { from: 130, clip: "dizzy", a: .1, b: .7, blend: 160 }, { from: 1030, clip: "hit", a: .04, b: .2, blend: 30 }, { from: 1470, clip: "hit", a: .04, b: .22, blend: 30 }, { from: 2110, clip: "airHit", a: 0, b: .3, ease: "out", blend: 40 }, { from: 2420, clip: "dizzy", a: 0, b: 1, loop: 700, blend: 160 }],
      z: [[0, GAP]], y: [[1600, 0], [1950, .85], [2120, 0, "in"], [2240, -.55, "out"], [3180, -.95], [3320, -.4, "in"]]
    },
    zoom: [[0, 1], [300, 1.24], [1480, 1.36], [1950, 1.12], [2120, 1.3, "in"], [3180, 1.36], [3320, 1.14, "in"], [3700, 1.05], [4000, 1]]
  }
};
export const ULTI_ACTS = Object.keys(ULTIS) as UltiAct[];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const shape = (u: number, e?: Ease) => e === "in" ? u * u : e === "out" ? 1 - (1 - u) ** 2 : e === "flat" ? u : u * u * (3 - 2 * u);
export function valueAt(keys: readonly Key[], t: number) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [from, a] = keys[i - 1], [to, b, e] = keys[i]; return a + (b - a) * shape((t - from) / (to - from), e); }
  return keys[keys.length - 1][1];
}

/** What one of the two shows `t` ms after the first blow. */
export function ultiPose(act: UltiAct, role: "by" | "on", t: number, end: number) {
  const { cuts, gone } = ULTIS[act][role]; let i = 0; while (i + 1 < cuts.length && t >= cuts[i + 1].from) i++;
  const c = cuts[i], to = cuts[i + 1]?.from ?? end, u = c.loop ? (((t - c.from) % c.loop) + c.loop) % c.loop / c.loop : shape(clamp((t - c.from) / Math.max(1, to - c.from)), c.ease ?? "flat");
  return { clip: c.clip, phase: c.a + (c.b - c.a) * u, blend: c.blend ?? 60, cut: i, hidden: Boolean(gone && t >= gone[0] && t < gone[1]) };
}
/** Where one of the two is, from the attacker's place: forward and up (m). */
export const ultiPlace = (act: UltiAct, role: "by" | "on", t: number): [number, number] => [valueAt(ULTIS[act][role].z, t), valueAt(ULTIS[act][role].y, t)];

/** A running ulti, read from the rules; the view keeps it until its effects have died down. */
export interface UltiRun { act: UltiAct; start: number; by: string; on: string; base: number; face: 1 | -1 }
const other = (g: KombatGame, id: string): Kombatant | undefined => opponentOf(g, id);
export function ultiRun(g: KombatGame): UltiRun | undefined {
  for (const me of Object.values(g.players)) { const foe = isUlti(me.act as Act) ? other(g, me.id) : undefined; if (foe) return { act: me.act as UltiAct, start: me.actAt, by: me.id, on: foe.id, base: me.x, face: me.face }; }
  return undefined;
}

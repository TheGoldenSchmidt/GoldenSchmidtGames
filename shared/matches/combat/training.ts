/**
 * Training and debug building blocks of both fighting games (developers only). A training match runs
 * on one device in the developer view; normal matches never carry `training` and play unchanged.
 *
 * The overlay reads the same functions the rules use for contacts (body box, active hit circles), so
 * what it shows is what the rules test.
 */

/** What the training partner does; "zufall" switches between the others every two seconds. */
export type TrainingMode = "stehen" | "blocken" | "blocken-tief" | "springen" | "angreifen" | "zufall";
export const TRAINING_MODES: readonly TrainingMode[] = ["stehen", "blocken", "blocken-tief", "springen", "angreifen", "zufall"];
export const TRAINING_NAMES: Record<TrainingMode, string> = {
  stehen: "Steht", blocken: "Blockt hoch", "blocken-tief": "Blockt tief", springen: "Springt", angreifen: "Greift an", zufall: "Zufällig"
};
export const isTrainingMode = (value: unknown): value is TrainingMode => TRAINING_MODES.includes(value as TrainingMode);

/** A rectangle in arena units (y up). */
export interface Box { x0: number; x1: number; y0: number; y1: number }
/** A hit circle in arena units. */
export interface Circle { x: number; y: number; r: number }

/** The last contact of a training match, as the rules judged it. */
export interface TrainingContact {
  at: number; by: string; o: string; act: string;
  /** The hit circle (projectiles: their own; throws have none) and the hit fighter's body box at contact time. */
  hit?: Circle; body: Box;
  outcome: "Treffer" | "Block" | "Parade" | "Gelöst";
  dmg: number;
}
export interface CombatTraining { mode: TrainingMode; last?: TrainingContact }

/** Mode the partner plays at `time`: the chosen one, or for "zufall" one per two-second span. */
export function trainingModeAt(training: CombatTraining, id: string, time: number, hash: (text: string) => number): Exclude<TrainingMode, "zufall"> {
  if (training.mode !== "zufall") return training.mode;
  const pick = TRAINING_MODES.filter(mode => mode !== "zufall") as Exclude<TrainingMode, "zufall">[];
  return pick[hash(`${id}:${Math.floor(time / 2000)}`) % pick.length];
}

/** Phase of a move at `t` ms by its hit windows: before, inside or after them. */
export type MovePhase = "" | "Anlauf" | "aktiv" | "Pause" | "Nachlauf";
export function movePhase(hits: readonly { from: number; to: number }[] | undefined, t: number): { phase: MovePhase; window?: readonly [number, number] } {
  if (!hits?.length) return { phase: "" };
  const from = Math.min(...hits.map(h => h.from)), to = Math.max(...hits.map(h => h.to));
  const active = hits.find(h => t >= h.from && t < h.to);
  if (active) return { phase: "aktiv", window: [active.from, active.to] };
  return { phase: t < from ? "Anlauf" : t >= to ? "Nachlauf" : "Pause", window: [from, to] };
}

/** One fighter in the overlay. */
export interface FighterDebug {
  id: string; body: Box; hits: Circle[];
  act: string; t: number; phase: MovePhase; window?: readonly [number, number];
  /** Invulnerable right now; the current guard ("hoch", "tief", "Parade" or ""). */
  inv: boolean; guard: string;
}
/** Overlay data of a fight at the snapshot's time. `queue`: the viewer's waiting presses. */
export interface CombatDebug { time: number; fighters: FighterDebug[]; queue: string[]; last?: TrainingContact }

/** Overlap of a hit circle with a body box: the contact test of both games (C# `Touches`). */
export function circleTouchesBox(c: Circle, b: Box) {
  const nx = Math.max(b.x0, Math.min(c.x, b.x1)), ny = Math.max(b.y0, Math.min(c.y, b.y1));
  return (c.x - nx) * (c.x - nx) + (c.y - ny) * (c.y - ny) <= c.r * c.r;
}

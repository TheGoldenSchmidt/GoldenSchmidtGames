/**
 * Common move schema of both fighting games: the union of the fields their move tables use today,
 * nothing speculative. The modules keep their own tables; `catalog.ts` reads both into this form for
 * data checks, tools and the C# generator.
 */

import type { HitWeight } from "./feedback";

/**
 * Stable name of a move: its act key in the module (`jab1`, `gS1`). Unity, `FightMotion.json`, events
 * and the generated C# data use it, so it is never renamed. Unique within one game only (both have `getup`).
 */
export type MoveId = string;

/** Block heights of Golden Kombat. */
export type HitLevel = "high" | "mid" | "low" | "over";

export interface CombatHit {
  /** Active in `[from, to)` ms into the move: a circle of radius `r` at `x` along the facing and `y` above the feet. */
  from: number; to: number; x: number; y: number; r: number;
  /** Damage: percent (Super Schulterkampf) or hit points of 100 (Golden Kombat). */
  dmg: number;
  /** Super Schulterkampf: launch speed `base + grow × damage` at `angle` degrees along the facing; `radial` pushes away from the centre. */
  base?: number; grow?: number; angle?: number; radial?: boolean;
  /** Golden Kombat: block height, stun on hit and on block (ms), slide (m/s), launch `[vx, vy]`, chip share, link hit. */
  level?: HitLevel; stun?: number; block?: number; push?: number; launch?: readonly [number, number]; chip?: number; link?: boolean;
}

export interface CombatMove {
  id: MoveId;
  /** Duration in ms. */
  ms: number;
  hits: readonly CombatHit[];
  /** Follow-up by button (`a`, `b`) when pressed from `from` ms on; Super Schulterkampf chains continue on `a`. */
  next?: { a?: MoveId; b?: MoveId; from: number };
  /** Super Schulterkampf: inside the chain window, A with the stick sideways, up or down finishes with this move. */
  finish?: { side?: MoveId; up?: MoveId; down?: MoveId };
  /** Forward push between `from` and `to` ms at `vx` m/s. */
  step?: { from: number; to: number; vx: number };
  /** Invulnerable in `[from, to)` ms. */
  inv?: readonly [number, number];
  /** Rises from `at` ms with `vy` m/s (rising uppercut). */
  rise?: { at: number; vy: number };
  /** Air special: dives from the start with `vx` along the facing and `vy` m/s. */
  dive?: { vx: number; vy: number };
  /** Air special: strikes the ground `lands` ms after the start from any height, up to `vx` m/s towards the opponent, and goes on with its recovery. */
  slam?: { vx: number; lands: number };
  /** Air special: appears above the opponent at this ms and drops. */
  port?: number;
  /** Super Schulterkampf: only this block stops it; special to the side (forward from…to ms), special down (falls with vy into the move `land`). */
  guard?: "low" | "high"; dash?: { from: number; to: number; vx: number; power: number }; fall?: { vy: number; land: MoveId };
  /** Dash: from this ms on any press or the held block ends the move early. */
  cancel?: number;
  /** Fires a projectile of `kind` at `at` ms. */
  shot?: { at: number; kind: string };
  /** Air move (landing ends it), low profile, special move, charged special. */
  air?: boolean; low?: boolean; special?: boolean; charged?: boolean;
  /** String ender: announced after a combo of three or more hits. */
  name?: string;
  /** How hard a landed hit feels (Super Schulterkampf; `feedback.ts`). */
  weight?: HitWeight;
}

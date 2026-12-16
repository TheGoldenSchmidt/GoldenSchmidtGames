/**
 * Strength classes of a contact and what the views do with them. The rules only label a contact
 * (`MatchEvent.hit.cls`); they never read this table, so the feedback changes nothing in a match.
 * Web (`fightWorld.ts`, canvas) and Unity (`FightGame`, generated `FightData.g.cs`) use the same values.
 */

/** Weight of a move or projectile: how hard its landed hit feels. A launch (knockback ≥ 15) always counts as heavy. */
export type HitWeight = "light" | "medium" | "heavy";
/** A landed hit by weight, or a caught one: block, parry, broken shield. */
export type HitClass = HitWeight | "block" | "parry" | "break";
export const HIT_CLASSES: readonly HitClass[] = ["light", "medium", "heavy", "block", "parry", "break"];

export interface HitFeel {
  /** The poses of attacker and target hold this long (ms); the simulation runs on, the views catch up afterwards. */
  stop: number;
  /** Sparks at the contact point. */
  sparks: number;
  /** Camera impulse (0 = none); never with reduced motion. */
  shake: number;
}

export const HIT_FEEL: Record<HitClass, HitFeel> = {
  light: { stop: 40, sparks: 8, shake: 0 },
  medium: { stop: 60, sparks: 12, shake: 0 },
  heavy: { stop: 90, sparks: 22, shake: .35 },
  block: { stop: 50, sparks: 8, shake: 0 },
  parry: { stop: 70, sparks: 14, shake: 0 },
  break: { stop: 90, sparks: 18, shake: 0 }
};

/** Where a hit circle meets a body box: the point of the box nearest to the circle's centre (rounded to cm). */
export function contactPoint(cx: number, cy: number, box: { x0: number; x1: number; y0: number; y1: number }) {
  const round = (v: number) => Math.round(v * 100) / 100;
  return { x: round(Math.max(box.x0, Math.min(box.x1, cx))), y: round(Math.max(box.y0, Math.min(box.y1, cy))) };
}

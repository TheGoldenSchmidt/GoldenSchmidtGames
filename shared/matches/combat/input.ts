/**
 * Input building blocks of both fighting games: the press buffer and the stick directions in two
 * profiles. The C# ports use the same rules (Unity `Runtime/Common/CombatKit.cs`).
 */

/** At most this many presses wait per fighter; further ones are ignored. */
export const PRESS_MAX = 3;

/** Queues a press unless `PRESS_MAX` presses already wait; true if it was queued. */
export function queuePress<Q>(queue: Q[], press: Q) {
  if (queue.length >= PRESS_MAX) return false;
  queue.push(press);
  return true;
}

/** The presses made at most `buffer` ms ago; older ones expire. */
export const freshPresses = <Q extends { at: number }>(queue: readonly Q[], now: number, buffer: number) => queue.filter(q => now - q.at <= buffer);

/**
 * Profile „Plattform“ (Super Schulterkampf): 0 neutral, 1 side, 2 up, 3 down. The stick's y points down
 * as on the devices; within 0.35 on both axes it is neutral, up and down need more than 0.5 on the
 * dominant axis, everything else is side.
 */
export function platformDir(x: number, y: number): 0 | 1 | 2 | 3 {
  const up = -y;
  if (Math.abs(x) < .35 && Math.abs(up) < .35) return 0;
  if (up > .5 && up >= Math.abs(x)) return 2;
  if (-up > .5 && -up >= Math.abs(x)) return 3;
  return 1;
}

/** Directions of profile „Duell“, relative to the facing: 1 forward, 2 back, 3 down, 4 up. */
export type DuelDir = 0 | 1 | 2 | 3 | 4;

/** Profile „Duell“ (Golden Kombat): the dominant axis wins, a light touch (up to 0.5) is neutral. */
export function duelDir(x: number, y: number, face: 1 | -1): DuelDir {
  if (Math.abs(y) >= Math.abs(x)) return y > .5 ? 3 : y < -.5 ? 4 : 0;
  return x * face > .5 ? 1 : x * face < -.5 ? 2 : 0;
}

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
 * as on the devices; below 0.35 deflection it is neutral, otherwise the dominant axis wins (a tie counts
 * as up or down), so a short push straight up is up and never side.
 */
export function platformDir(x: number, y: number): 0 | 1 | 2 | 3 {
  if (x * x + y * y < .35 * .35) return 0;
  if (Math.abs(x) > Math.abs(y)) return 1;
  return y < 0 ? 2 : 3;
}

/**
 * The upward diagonal of profile „Plattform“ (high kick): at least 0.5 deflection between 35° and 55°
 * above the horizontal (tan 35° ≈ 0.7002, tan 55° ≈ 1.4281; no trigonometry, so C# computes the same).
 * A thumb that drifts upwards while running by less than 35° stays sideways.
 */
export function platformHigh(x: number, y: number) {
  const up = -y, ax = Math.abs(x);
  return x * x + y * y >= .5 * .5 && up >= ax * .7002 && up <= ax * 1.4281;
}

/** Directions of profile „Duell“, relative to the facing: 1 forward, 2 back, 3 down, 4 up. */
export type DuelDir = 0 | 1 | 2 | 3 | 4;

/** Profile „Duell“ (Golden Kombat): the dominant axis wins, a light touch (up to 0.5) is neutral. */
export function duelDir(x: number, y: number, face: 1 | -1): DuelDir {
  if (Math.abs(y) >= Math.abs(x)) return y > .5 ? 3 : y < -.5 ? 4 : 0;
  return x * face > .5 ? 1 : x * face < -.5 ? 2 : 0;
}

/** A tap without a direction still takes a direction let go at most this many ms earlier (profile „Duell“). */
export const AIM_MEMORY = 100;

/** The last direction of one thumb; `at` is when it was let go (C#: `CombatKit.AimMemory`). */
export interface AimMemory { x: number; y: number; at: number; held: boolean }
export const newAim = (): AimMemory => ({ x: 0, y: 0, at: -Infinity, held: false });

/** Follows the stick: a direction is kept while held, letting go notes the time. */
export function trackAim(aim: AimMemory, x: number, y: number, now: number) {
  if (duelDir(x, y, 1)) { aim.x = x; aim.y = y; aim.held = true; }
  else if (aim.held) { aim.held = false; aim.at = now; }
}

/** The stick a tap carries: its own direction, else one let go at most `AIM_MEMORY` ms before (two thumbs are rarely exact). */
export function aimAtTap(aim: AimMemory, x: number, y: number, now: number) {
  return duelDir(x, y, 1) || aim.held || now - aim.at > AIM_MEMORY ? { x, y } : { x: aim.x, y: aim.y };
}

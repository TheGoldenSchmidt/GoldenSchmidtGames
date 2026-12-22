/** Short forms for writing and checking fight scenarios. */
import type { MatchEvent } from "../../shared/matches/types";
import type { Cue, Held, Run } from "./runner";

/** Whole stick positions as the devices send them (y points down); holding one replaces the previous direction. */
export const UP: Partial<Held> = { x: 0, y: -1 }, DOWN: Partial<Held> = { x: 0, y: 1 }, RIGHT: Partial<Held> = { x: 1, y: 0 }, LEFT: Partial<Held> = { x: -1, y: 0 };
export const UP_RIGHT: Partial<Held> = { x: .7, y: -.7 }, UP_LEFT: Partial<Held> = { x: -.7, y: -.7 }, NEUTRAL: Partial<Held> = { x: 0, y: 0 };

export const hold = (t: number, p: number, values: Partial<Held>): Cue => ({ t, p, hold: values });
export const tapA = (t: number, p: number, dir?: Partial<Held>): Cue => ({ t, p, tap: { a: 1 }, dir });
export const tapB = (t: number, p: number, dir?: Partial<Held>): Cue => ({ t, p, tap: { b: 1 }, dir });
export const command = (t: number, p: number, value: number | number[], dir?: Partial<Held>): Cue => ({ t, p, tap: { cmd: Array.isArray(value) ? value : [value] }, dir });

/** Fighter `i` after the run, and in every step of the script. */
export const final = (run: Run, i: number) => run.s.game.players[run.ids[i]];
export const series = (run: Run, i: number) => run.frames.map(f => f[run.ids[i]]);
/** Events of a kind (that name player `i`). */
export const eventsOf = (run: Run, kind: string, i?: number): MatchEvent[] => run.events.filter(e => e.kind === kind && (i === undefined || e.ids.includes(run.ids[i])));
/** The moves a fighter started during the script, in order. */
export function actsOf(run: Run, i: number) {
  const out: string[] = [];
  let previous = "", at = -1;
  for (const me of series(run, i)) { if (me.act && (me.act !== previous || me.actAt !== at)) out.push(me.act); previous = me.act; at = me.actAt; }
  return out;
}
export const most = (run: Run, i: number, field: string) => Math.max(...series(run, i).map(me => me[field] as number));
export const least = (run: Run, i: number, field: string) => Math.min(...series(run, i).map(me => me[field] as number));

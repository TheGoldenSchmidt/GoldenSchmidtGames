/**
 * Pacing of outgoing control packets. The authority ignores packets that arrive less than 25 ms after
 * the previous one, so a device keeps `CONTROL_GAP` ms between packets: a send inside the gap waits for
 * its end, and a later send inside the same gap replaces the waiting one (inputs are cumulative, so the
 * latest packet carries every tap). The timers are injected so the network harness
 * (scripts/fight-netsim-test.ts) runs the same code on a virtual clock.
 */
export const CONTROL_GAP = 30;

export interface PacerTimers { now(): number; set(run: () => void, ms: number): number; clear(handle: number | undefined): void }
export const browserTimers: PacerTimers = {
  now: () => performance.now(),
  set: (run, ms) => window.setTimeout(run, ms),
  clear: handle => window.clearTimeout(handle)
};

export interface Pacer<A extends unknown[]> { send(...args: A): void; cancel(): void }

/**
 * `ready` is checked first: while it is false nothing is sent and a waiting packet stays.
 * `clearFirst`: a packet sent at once also drops a waiting one (the room screen); otherwise only a
 * deferred send replaces it (the match view), so a waiting packet can still follow an immediate one.
 */
export function createPacer<A extends unknown[]>(timers: PacerTimers, ready: () => boolean, emit: (...args: A) => void, clearFirst: boolean, gap = CONTROL_GAP): Pacer<A> {
  let last = 0, waiting: number | undefined;
  const send = (...args: A) => {
    if (!ready()) return;
    if (clearFirst) timers.clear(waiting);
    const wait = gap - (timers.now() - last);
    if (wait > 0) { if (!clearFirst) timers.clear(waiting); waiting = timers.set(() => send(...args), wait); return; }
    last = timers.now();
    emit(...args);
  };
  return { send, cancel: () => timers.clear(waiting) };
}

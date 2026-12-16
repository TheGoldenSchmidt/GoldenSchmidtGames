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
 * `merge`: what a packet takes over from the waiting one it replaces (e.g. `keepReliable`).
 */
export function createPacer<A extends unknown[]>(timers: PacerTimers, ready: () => boolean, emit: (...args: A) => void, clearFirst: boolean, merge?: (waiting: A, next: A) => A, gap = CONTROL_GAP): Pacer<A> {
  let last = 0, waiting: number | undefined, queued: A | undefined;
  const replace = (args: A) => {
    const out = queued && merge ? merge(queued, args) : args;
    timers.clear(waiting); waiting = queued = undefined;
    return out;
  };
  const send = (...input: A) => {
    if (!ready()) return;
    let args = clearFirst ? replace(input) : input;
    const wait = gap - (timers.now() - last);
    if (wait > 0) {
      if (!clearFirst) args = replace(args);
      queued = args;
      waiting = timers.set(() => { waiting = queued = undefined; send(...args); }, wait);
      return;
    }
    last = timers.now();
    emit(...args);
  };
  return { send, cancel: () => { timers.clear(waiting); waiting = queued = undefined; } };
}

/** For packets whose last argument is the reliable flag: the newer packet, reliable if either was (a tap that had to wait stays reliable). */
export function keepReliable<A extends [...unknown[], boolean]>(waiting: A, next: A): A {
  const out = [...next] as A;
  out[out.length - 1] = waiting[waiting.length - 1] || next[next.length - 1];
  return out;
}

/**
 * Commands of a device: `cn` counts them, `n` carries only the latest value, and the authority presses
 * every new command of a packet with that value (setMatchControl). So all commands after the last one the
 * room confirmed (`usedN` in the device's own snapshot) share one value: a different command waits in
 * `held` until the earlier ones are confirmed. Refused, lost or replaced packets then only delay a
 * command, never change it. Moves released commands into `input`; true if any went.
 */
export function releaseCommands(input: { cn: number; n: number }, held: number[], confirmed: number) {
  let released = false;
  while (held.length && (input.cn <= confirmed || input.n === held[0])) { input.cn++; input.n = held.shift()!; released = true; }
  return released;
}

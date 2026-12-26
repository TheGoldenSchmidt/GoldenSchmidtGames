import { useEffect, useRef, useState } from "react";

const STEP = 250;
/** Milliseconds to the next step before `target`, so that a countdown changes on the second and the end is not missed. */
export function untilStep(now: number, target: number) {
  const rest = ((target - now) % STEP + STEP) % STEP;
  return rest < 1 ? STEP : rest;
}

/**
 * The room's clock for a screen, four times a second. `offset` leads from the device's clock to that of the room,
 * `targets` are the moments counted down to, soonest first. What moves with every picture reads `useLiveClock`.
 */
export function useRoomClock(offset: { current: number }, targets: readonly number[]) {
  const [now, setNow] = useState(() => Date.now() + offset.current), wanted = useRef(targets);
  wanted.current = targets;
  useEffect(() => {
    let timer = 0;
    const plan = () => {
      const at = Date.now() + offset.current, target = wanted.current.find(t => t > at) ?? 0;
      // A timer may ring a little early; the extra millisecond keeps the step from being counted twice.
      timer = window.setTimeout(() => { setNow(Date.now() + offset.current); plan(); }, untilStep(at, target) + 1);
    };
    setNow(Date.now() + offset.current); plan();
    return () => clearTimeout(timer);
  }, [offset, targets.join()]);
  return now;
}

/** The clock between two steps of `now`: a function to call for every picture. While `paused` it stands still. */
export function useLiveClock(now: number, paused: boolean) {
  const seen = useRef({ now, at: performance.now(), paused });
  if (seen.current.now !== now) seen.current = { now, at: performance.now(), paused };
  seen.current.paused = paused;
  return useRef(() => seen.current.paused ? seen.current.now : seen.current.now + performance.now() - seen.current.at).current;
}

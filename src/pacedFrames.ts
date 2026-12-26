import { energySaving } from "./lib/energy";

/** Shortest time between two drawn frames (ms): 60 and 90 Hz screens draw every refresh, 120 and 144 Hz every second one. */
const FRAME_MIN = 9.5;
/** Saving power: about 30 a second on every screen (every second refresh at 60 Hz, every fourth at 120 Hz). */
const FRAME_MIN_SAVING = 29;

/**
 * Animation frames for the games' drawing loops, at most about 60 to 90 a second. A 120 Hz phone would otherwise
 * draw twice as much for the same game and heat up. Same limit as the Unity page (TemplateData/boot.js).
 */
export function pacedFrames() {
  const least = energySaving() ? FRAME_MIN_SAVING : FRAME_MIN;
  let id = 0, drawn = -Infinity;
  return {
    request(run: FrameRequestCallback) {
      const tick = (time: number) => {
        if (time - drawn < least) { id = requestAnimationFrame(tick); return; }
        drawn = time;
        run(time);
      };
      id = requestAnimationFrame(tick);
    },
    cancel() { cancelAnimationFrame(id); }
  };
}

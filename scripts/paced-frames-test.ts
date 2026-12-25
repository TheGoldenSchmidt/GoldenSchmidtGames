import assert from "node:assert/strict";
import { pacedFrames } from "../src/pacedFrames";

/** Drawing loops of the web views on simulated screens: 120 and 144 Hz must not draw every refresh. */
let queue = new Map<number, FrameRequestCallback>(), ids = 0;
Object.assign(globalThis, {
  requestAnimationFrame: (run: FrameRequestCallback) => { queue.set(++ids, run); return ids; },
  cancelAnimationFrame: (id: number) => { queue.delete(id); }
});
const screen = (hz: number, seconds: number, from = 0) => {
  for (let i = 1; i <= hz * seconds; i++) { const due = queue; queue = new Map(); for (const run of due.values()) run(from + i * 1000 / hz); }
};

for (const [hz, drawn] of [[30, 30], [60, 60], [90, 90], [120, 60], [144, 72]]) {
  const frames = pacedFrames(), times: number[] = [];
  const draw = (time: number) => { times.push(time); frames.request(draw); };
  frames.request(draw); screen(hz, 2);
  assert.ok(Math.abs(times.length / 2 - drawn) <= 1, `${hz} Hz: ${times.length / 2} statt ${drawn} Bilder/s`);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < .01, `${hz} Hz: gleichmäßig`);
  // Stops at once, also in a refresh that draws nothing.
  screen(hz, 1 / hz, 2000); frames.cancel(); const count = times.length; screen(hz, 1, 3000);
  assert.equal(times.length, count, `${hz} Hz: angehalten`); assert.equal(queue.size, 0);
}
console.log("Bildtakt der Web-Ansichten erfolgreich: 60 und 90 Hz jedes Bild, 120 und 144 Hz jedes zweite, gleichmäßig, hält sofort an.");

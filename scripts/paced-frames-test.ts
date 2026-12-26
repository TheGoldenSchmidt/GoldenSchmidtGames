import assert from "node:assert/strict";
import { saveEnergySaving } from "../src/lib/energy";
import { untilStep } from "../src/lib/steadyClock";
import { pacedFrames } from "../src/pacedFrames";
import { unityGameUrl } from "../src/unityGames";
import { unityMatchUrl } from "../src/unityMatch";
import { unityRollItUpUrl } from "../src/unityRollItUp";

/** Drawing loops of the web views on simulated screens: 120 and 144 Hz must not draw every refresh. */
let queue = new Map<number, FrameRequestCallback>(), ids = 0;
Object.assign(globalThis, {
  requestAnimationFrame: (run: FrameRequestCallback) => { queue.set(++ids, run); return ids; },
  cancelAnimationFrame: (id: number) => { queue.delete(id); }
});
const screen = (hz: number, seconds: number, from = 0) => {
  for (let i = 1; i <= hz * seconds; i++) { const due = queue; queue = new Map(); for (const run of due.values()) run(from + i * 1000 / hz); }
};

const stored = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => { stored.set(key, value); }, removeItem: (key: string) => { stored.delete(key); } } });

for (const [hz, drawn, saving] of [[30, 30], [60, 60], [90, 90], [120, 60], [144, 72], [30, 30, 1], [60, 30, 1], [90, 30, 1], [120, 30, 1], [144, 28.8, 1]]) {
  saveEnergySaving(!!saving);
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
// Every address of the Unity build carries the choice, but only when it is on.
const addresses = () => [unityGameUrl("kart", "rig_max", false), unityMatchUrl(true), unityRollItUpUrl(false)].map(url => new URL(url, "http://localhost").searchParams.get("sparen"));
saveEnergySaving(true); assert.deepEqual(addresses(), ["1", "1", "1"]);
saveEnergySaving(false); assert.deepEqual(addresses(), [null, null, null]);

// Clock of the party screen: every step lands on a quarter second before the start or the end, never behind it.
for (const [now, target, wait] of [[1000, 2000, 250], [1010, 2000, 240], [1990, 2000, 10], [2000, 2000, 250], [1999.5, 2000, 250], [5100, 2000, 150]]) assert.equal(untilStep(now, target), wait, `${now} → ${target}`);
console.log("Bildtakt der Web-Ansichten erfolgreich: 60 und 90 Hz jedes Bild, 120 und 144 Hz jedes zweite, gleichmäßig, hält sofort an, 30 Bilder/s mit „Energie sparen“; Uhr auf die Viertelsekunde.");

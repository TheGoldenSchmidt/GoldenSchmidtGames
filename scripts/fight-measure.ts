/**
 * Measurement of the fighting games (not part of CI): authority cost per 50-ms room tick and the size
 * of each device's view. Per tick as in the room: bot inputs, setMatchControl, advanceMatch and one
 * publicMatch per player. Container or PC CPU only; phones are measured by hand (docs/minigames/geraetetest.md).
 * Run: npx tsx scripts/fight-measure.ts
 */
import { advanceMatch, botMatchInput, createMatch, publicMatch, setMatchControl, type MatchId } from "../shared/matches/framework";

function measure(id: MatchId, players: number, seed: number, ticks: number, quiet = false) {
  // Normal player ids are UUIDs. The same id occurs in contacts and in the fighter map.
  const s = createMatch(id, Array.from({ length: players }, (_, i) => ({ id: `c80fbd56-e491-4d06-8c85-4fc6d545a80${i}`, style: i, bot: true })), seed);
  const times: number[] = [], sizes: number[] = [];
  let seq = 0, last = 0, missing = 0, peak = 0;
  for (let n = 0; n < ticks && !s.done; n++) {
    const t0 = performance.now();
    seq++;
    for (const p of s.players) setMatchControl(s, p.id, botMatchInput(s, p.id), seq, s.time);
    advanceMatch(s, s.time + 50);
    for (const p of s.players) {
      const view = publicMatch(s, p.id);
      sizes.push(Buffer.byteLength(JSON.stringify(view)));
      if (p === s.players[0]) {
        const received = view.events.filter(e => e.seq > last).length;
        peak = Math.max(peak, view.eventSeq - last);
        missing += view.eventSeq - last - received;
        last = view.eventSeq;
      }
    }
    times.push(performance.now() - t0);
  }
  if (quiet) return;
  const sorted = [...times].sort((a, b) => a - b), q = (k: number) => sorted[Math.min(sorted.length - 1, Math.floor(k * sorted.length))];
  sizes.sort((a, b) => a - b);
  const avgSize = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  console.log(`${id} ${players} Bots, ${times.length} Takte: Median ${q(.5).toFixed(3)} ms, P95 ${q(.95).toFixed(3)} ms, Max ${sorted.at(-1)!.toFixed(2)} ms; Sicht je Gerät Ø ${(avgSize / 1024).toFixed(1)} KiB (${(avgSize * 20 / 1024).toFixed(0)} KiB/s bei 20 Hz), P95 ${sizes[Math.floor(sizes.length * .95)]} B, Max ${sizes.at(-1)} B, Ereignisse je Takt max. ${peak}, ${missing} von ${last} fehlen`);
}
// Warm-up, then the measured runs.
measure("schulterkampfvoll", 6, 1, 400, true);
for (const id of ["schulterkampf", "schulterkampfvoll"] as const) {
  for (const n of [2, 4, 6]) measure(id, n, n === 2 ? 41 : 37, 2400);
}
measure("goldenkombat", 2, 5, 2400);

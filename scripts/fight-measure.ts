/**
 * Measurement of the fighting games (not part of CI): authority cost per 50-ms room tick and the size
 * of each device's view. Per tick as in the room: bot inputs, setMatchControl, advanceMatch and one
 * publicMatch per player. Container or PC CPU only; phones are measured by hand (docs/minigames/geraetetest.md).
 * Run: npx tsx scripts/fight-measure.ts
 */
import { advanceMatch, botMatchInput, createMatch, publicMatch, setMatchControl, type MatchId } from "../shared/matches/framework";

function measure(id: MatchId, players: number, seed: number, ticks: number, quiet = false) {
  const s = createMatch(id, Array.from({ length: players }, (_, i) => ({ id: `b${i}`, style: i, bot: true })), seed);
  const times: number[] = [], sizes: number[] = [];
  let seq = 0;
  for (let n = 0; n < ticks && !s.done; n++) {
    const t0 = performance.now();
    seq++;
    for (const p of s.players) setMatchControl(s, p.id, botMatchInput(s, p.id), seq, s.time);
    advanceMatch(s, s.time + 50);
    let bytes = 0;
    for (const p of s.players) bytes += JSON.stringify(publicMatch(s, p.id)).length;
    times.push(performance.now() - t0);
    sizes.push(bytes / s.players.length);
  }
  if (quiet) return;
  const sorted = [...times].sort((a, b) => a - b), q = (k: number) => sorted[Math.min(sorted.length - 1, Math.floor(k * sorted.length))];
  const avgSize = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  console.log(`${id} ${players} Bots, ${times.length} Takte: Median ${q(.5).toFixed(3)} ms, P95 ${q(.95).toFixed(3)} ms, Max ${sorted.at(-1)!.toFixed(2)} ms; Sicht je Gerät Ø ${(avgSize / 1024).toFixed(1)} KiB (${(avgSize * 20 / 1024).toFixed(0)} KiB/s bei 20 Hz)`);
}
// Warm-up, then the measured runs.
measure("schulterkampfvoll", 6, 1, 400, true);
measure("schulterkampfvoll", 2, 41, 2400);
measure("schulterkampfvoll", 6, 37, 2400);
measure("goldenkombat", 2, 5, 2400);

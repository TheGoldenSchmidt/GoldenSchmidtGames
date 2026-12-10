/**
 * Writes reference traces of Super Schulterkampf for the C# port (scripts/unity-fight-sim-test):
 * whole bot matches through the real framework (createMatch, botMatchInput, setMatchControl,
 * advanceMatch) with every held input and tap per step and the resulting state after each step.
 * Run: npx tsx scripts/unity-fight-trace.ts .artifacts/fight-traces.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { advanceMatch, botMatchInput, createMatch, setMatchControl, type MatchId } from "../shared/matches/framework";
import type { FightGame } from "../shared/matches/schulterkampf";

const out = process.argv[2] ?? ".artifacts/fight-traces.json";
const r = (v: number) => Math.round(v * 1e9) / 1e9;

function trace(id: MatchId, players: number, seed: number, maxSteps: number) {
  const ids = Array.from({ length: players }, (_, i) => `p${i}`);
  const s = createMatch(id, ids.map((pid, i) => ({ id: pid, style: i, bot: true })), seed);
  const steps: unknown[] = [];
  let seq = 0;
  for (let n = 0; n < maxSteps && !s.done; n++) {
    const inputs: number[][] = [], presses: [number, string, number][] = [];
    seq++;
    s.players.forEach((p, i) => {
      const input = botMatchInput(s, p.id);
      if (input.ca > p.usedA) presses.push([i, "a", 0]);
      if (input.cb > p.usedB) presses.push([i, "b", 0]);
      if (input.cn > p.usedN) presses.push([i, "n", input.n]);
      setMatchControl(s, p.id, input, seq, s.time);
      inputs.push([input.x, input.y, input.hb ? 1 : 0]);
    });
    advanceMatch(s, s.time + 50);
    const g = s.game as FightGame;
    steps.push({
      inputs, presses,
      players: ids.map(pid => { const b = g.players[pid]; return [r(b.x), r(b.y), r(b.vx), r(b.vy), r(b.dmg), b.lives, b.kos, b.ground, b.ledge, b.act, b.weapon, b.ammo, b.face]; }),
      items: g.items.map(i => [i.id, i.kind, r(i.x), r(i.y)]),
      shots: g.shots.map(x => [x.id, x.kind, r(x.x), r(x.y)]),
      done: s.done, winner: g.winner ?? ""
    });
  }
  return { id, players, seed, lives: (s.game as FightGame).lives, minutes: id === "schulterkampf" ? 2.5 : 7, steps };
}

const traces = [trace("schulterkampf", 2, 11, 3200), trace("schulterkampf", 4, 23, 3200), trace("schulterkampfvoll", 6, 37, 2400)];
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(traces));
console.log(`${out}: ${traces.map(t => `${t.players} Spieler, ${t.steps.length} Schritte`).join("; ")}`);

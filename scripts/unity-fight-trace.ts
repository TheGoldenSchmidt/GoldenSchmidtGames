/**
 * Writes reference traces of Super Schulterkampf for the C# port (scripts/unity-fight-sim-test):
 * whole bot matches through the real framework (createMatch, botMatchInput, setMatchControl,
 * advanceMatch) with every held input and tap per step and the resulting state after each step,
 * then every fight scenario (scripts/fight-scenarios) with its start set-up (`puts`).
 * Run: npx tsx scripts/unity-fight-trace.ts .artifacts/fight-traces.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { advanceMatch, botMatchInput, createMatch, setMatchControl, type MatchId } from "../shared/matches/framework";
import type { FightGame } from "../shared/matches/schulterkampf";
import type { MatchState } from "../shared/matches/types";
import { runScenario } from "./fight-scenarios/runner";
import { SCHULTERKAMPF_SCENARIOS } from "./fight-scenarios/schulterkampf";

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
    steps.push({ inputs, presses, ...state(s) });
  }
  return { id, players, seed, lives: (s.game as FightGame).lives, minutes: id === "schulterkampf" ? 2.5 : 7, steps };
}

/** The compared state after a step. */
function state(s: MatchState<unknown>) {
  const g = s.game as FightGame;
  return {
    players: s.players.map(p => { const b = g.players[p.id]; return [r(b.x), r(b.y), r(b.vx), r(b.vy), r(b.dmg), b.lives, b.kos, b.ground, b.ledge, b.act, b.weapon, b.ammo, b.face]; }),
    items: g.items.map(i => [i.id, i.kind, r(i.x), r(i.y)]),
    shots: g.shots.map(x => [x.id, x.kind, r(x.x), r(x.y)]),
    done: s.done, winner: g.winner ?? ""
  };
}

const scenarios = SCHULTERKAMPF_SCENARIOS.map(sc => {
  const steps: unknown[] = [];
  const run = runScenario(sc, ({ s, inputs, presses }) => steps.push({ inputs: inputs.map(h => [h.x, h.y, h.hb ? 1 : 0]), presses, ...state(s) }));
  return { id: sc.game, scenario: sc.id, players: run.ids.length, seed: sc.seed ?? 1, lives: (run.s.game as FightGame).lives, minutes: sc.game === "schulterkampf" ? 2.5 : 7, puts: run.puts, steps };
});
const traces = [trace("schulterkampf", 2, 11, 3200), trace("schulterkampf", 4, 23, 3200), trace("schulterkampfvoll", 6, 37, 2400), ...scenarios];
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(traces));
console.log(`${out}: ${traces.filter(t => !("scenario" in t)).map(t => `${t.players} Spieler, ${t.steps.length} Schritte`).join("; ")}; ${scenarios.length} Szenarien, ${scenarios.reduce((n, t) => n + t.steps.length, 0)} Schritte`);

/**
 * Writes reference traces of Super Schulterkampf for the C# port (scripts/unity-fight-sim-test):
 * whole bot matches through the real framework (createMatch, botMatchInput, setMatchControl,
 * advanceMatch) with every held input and tap per step and the resulting state after each step,
 * then every fight scenario (scripts/fight-scenarios) with its start set-up (`puts`), and last a grid of
 * the shared building blocks (shared/matches/combat) for Runtime/Common/CombatKit.cs.
 * Run: npx tsx scripts/unity-fight-trace.ts .artifacts/fight-traces.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { byId, inWindow } from "../shared/matches/combat/contact";
import { AIM_MEMORY, PRESS_MAX, aimAtTap, duelDir, newAim, platformDir, platformHigh, trackAim } from "../shared/matches/combat/input";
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
/** Stick directions on a grid around every threshold, half-open windows and the order by id, as TypeScript computes them. */
function kit() {
  const axis = [-1, -.866, -.82, -.7, -.6, -.57, -.51, -.5, -.49, -.36, -.35, -.34, -.25, 0, .25, .34, .35, .36, .49, .5, .51, .57, .6, .7, .82, .866, 1];
  const platform: number[][] = [], duel: number[][] = [];
  for (const x of axis) for (const y of axis) {
    platform.push([x, y, platformDir(x, y), platformHigh(x, y) ? 1 : 0]);
    for (const face of [1, -1] as const) duel.push([x, y, face, duelDir(x, y, face)]);
  }
  const windows = [99, 100, 101, 174, 175, 176].map(t => [t, 100, 175, inWindow(t, 100, 175) ? 1 : 0]);
  const orders = [["p2", "p10", "p1"], ["b", "B", "a", "A", "_", "0"], ["bot-3", "bot-12", "Ä", "z", "ä"]].map(ids => [ids, byId(ids.map(id => ({ id }))).map(o => o.id)]);
  // Direction memory: stick moves and taps in time order; a tap row holds the direction it carries.
  const aim = newAim(), aims: number[][] = [];
  const moves: [number, number, number, boolean][] = [[0, 0, 0, true], [1, 0, 10, false], [0, 0, 40, false], [0, 0, 70, true], [0, 0, 40 + AIM_MEMORY, true],
    [0, 0, 41 + AIM_MEMORY, true], [.7, .7, 200, false], [.3, .2, 230, true], [0, 0, 260, false], [-1, 0, 300, true], [0, -1, 320, false], [.4, 0, 340, false],
    [0, 0, 350, true], [0, 1, 500, false], [0, 0, 600, false], [0, 0, 600 + AIM_MEMORY, true]];
  for (const [x, y, t, tap] of moves) {
    trackAim(aim, x, y, t);
    const carried = tap ? aimAtTap(aim, x, y, t) : { x: NaN, y: NaN };
    aims.push([x, y, t, tap ? 1 : 0, tap ? carried.x : 0, tap ? carried.y : 0]);
  }
  return { kit: { pressMax: PRESS_MAX, aimMemory: AIM_MEMORY, platform, duel, windows, orders, aims } };
}

const bots = [trace("schulterkampf", 2, 11, 3200), trace("schulterkampf", 4, 23, 3200), trace("schulterkampfvoll", 6, 37, 2400)];
const traces = [...bots, ...scenarios, kit()];
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(traces));
console.log(`${out}: ${bots.map(t => `${t.players} Spieler, ${t.steps.length} Schritte`).join("; ")}; ${scenarios.length} Szenarien, ${scenarios.reduce((n, t) => n + t.steps.length, 0)} Schritte`);

/**
 * Writes reference traces of Golden Kombat for the C# port (scripts/unity-kombat-sim-test):
 * whole bot matches through the real framework (createMatch, botMatchInput, setMatchControl,
 * advanceMatch) with every held input and tap per step and the resulting state after each step.
 * The player ids differ per trace, so the bots pick both factions and mirror matches.
 * Then every fight scenario (scripts/fight-scenarios) with its start set-up (`puts`).
 * Run: npx tsx scripts/unity-kombat-trace.ts .artifacts/kombat-traces.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { advanceMatch, botMatchInput, createMatch, setMatchControl } from "../shared/matches/framework";
import { GK_CMD, type Faction, type KombatGame } from "../shared/matches/goldenKombat";
import type { MatchState } from "../shared/matches/types";
import { command, tapA } from "./fight-scenarios/helpers";
import type { Scenario } from "./fight-scenarios/runner";
import { GOLDEN_KOMBAT_SCENARIOS } from "./fight-scenarios/goldenKombat";
import { figureOf, runScenario } from "./fight-scenarios/runner";
import type { CharacterId } from "../shared/characters";

const out = process.argv[2] ?? ".artifacts/kombat-traces.json";
const r = (v: number) => Math.round(v * 1e9) / 1e9;

function trace(ids: [string, string], seed: number, figures: [CharacterId?, CharacterId?] = []) {
  const s = createMatch("goldenkombat", ids.map((pid, i) => ({ id: pid, style: i, bot: true, ...(figures[i] ? { characterId: figures[i] } : {}) })), seed);
  const steps: unknown[] = [];
  let seq = 0;
  while (!s.done) {
    const inputs: (number | boolean)[][] = [], presses: [number, string, number][] = [];
    seq++;
    s.players.forEach((p, i) => {
      const input = botMatchInput(s, p.id);
      if (input.ca > p.usedA) presses.push([i, "a", 0]);
      if (input.cb > p.usedB) presses.push([i, "b", 0]);
      if (input.cn > p.usedN) presses.push([i, "n", input.n]);
      setMatchControl(s, p.id, input, seq, s.time);
      inputs.push([input.x, input.y, input.ha, input.hb]);
    });
    advanceMatch(s, s.time + 50);
    steps.push({ inputs, presses, ...state(s) });
  }
  const g = s.game as KombatGame;
  return { ids, seed, figures: ids.map((_, i) => figures[i] ?? null), finisher: g.finisher ?? "", factions: ids.map(id => g.players[id].faction), steps };
}

/** The compared state after a step. */
function state(s: MatchState<unknown>) {
  const g = s.game as KombatGame;
  return {
    players: s.players.map(p => { const b = g.players[p.id]; return [r(b.x), r(b.y), r(b.vx), r(b.vy), r(b.hp), r(b.meter), r(b.dealt), b.rounds, b.act, r(b.actAt), b.stun, r(b.stunUntil),
      b.combo, b.juggle, b.face, b.ground, b.crouch, b.guard, b.faction, b.fatality, b.landed, b.blocked, b.queue.length, b.hist.length, !!b.boost, !!b.comeback]; }),
    game: [g.phase, r(g.phaseAt), g.round, r(g.roundStart), g.winner ?? "", g.loser ?? "", g.finisher ?? "", g.roundWinner ?? "", g.decided, g.fatality ?? ""],
    shots: g.shots.map(x => [x.id, x.kind, r(x.x), !!x.boost]),
    meter: s.events.filter(e => e.at === s.time && ["boost", "super", "clash", "dodge", "ultistop"].includes(e.kind)).map(e => [e.kind, e.text, ...e.ids]),
    contacts: s.events.filter(e => e.at === s.time && e.hit).map(e => [e.kind, ...e.ids, e.hit!.by, e.hit!.move, e.hit!.cls, e.hit!.x, e.hit!.y]),
    done: s.done
  };
}

// Exercise every V2 sector on both sides, including air attacks and the
// four-way special resolver, plain and boosted with the block. Run mirrored inputs through the normal packet path.
const directions: Scenario[] = [];
for (const factions of [["garde", "schatten"], ["flammen", "flammen"]] as [Faction, Faction][]) for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
  const scale = x && y ? .7 : 1;
  for (const kind of ["attack", "jump", "special", "boost", "airboost"]) {
    const id = (factions[0] === "flammen" ? "gk-f-" : "gk-v2-") + kind + "-" + x + "-" + y;
    const cues = [0, 1].flatMap(p => {
      const dir = { x: (p ? -x : x) * scale, y: y * scale, hb: true };
      if (kind === "boost") return [command(0, p, GK_CMD.specialV2, { ...dir, ha: true })];
      if (kind === "airboost") return [command(0, p, GK_CMD.jump), command(200, p, GK_CMD.specialV2, { ...dir, ha: true })];
      if (kind === "special") return [command(0, p, GK_CMD.specialV2, dir)];
      if (kind === "jump") return [command(0, p, GK_CMD.jump), tapA(100, p, dir)];
      return [tapA(0, p, dir)];
    });
    directions.push({ id, game: "goldenkombat", family: "richtungen", title: id, factions,
      put: kind.endsWith("boost") ? { 0: { meter: 100 }, 1: { meter: 100 } } : undefined, cues, ms: 1200, check(run) {
        for (const pid of run.ids) if (!run.frames.some(frame => frame[pid].act)) throw new Error(id + ": kein Angriff");
        if (kind.endsWith("boost") && run.events.filter(e => e.kind === "boost").length !== 2) throw new Error(id + ": nicht verstärkt");
      } });
  }
}
const scenarios = [...GOLDEN_KOMBAT_SCENARIOS, ...directions].map(sc => {
  const steps: unknown[] = [];
  const run = runScenario(sc, ({ s, inputs, presses }) => steps.push({ inputs: inputs.map(h => [h.x, h.y, h.ha, h.hb]), presses, ...state(s) }));
  sc.check(run);
  return { ids: run.ids, seed: sc.seed ?? 1, figures: run.ids.map((_, i) => figureOf(sc, i) ?? null), scenario: sc.id, puts: run.puts, steps };
});
const traces = [trace(["f1", "g1"], 5, ["lab_mili", "rig_max"]), trace(["s2", "f2"], 8, ["lab_kroesus", "lab_mili"]), trace(["f3", "f4"], 13, ["lab_mili", "lab_mili"]), trace(["a1", "b1"], 11), trace(["a2", "b2"], 23), trace(["a3", "b3"], 3), trace(["a9", "b9"], 9), trace(["kim", "lou"], 37), trace(["x7", "y7"], 71), trace(["a4", "c4"], 4), trace(["a5", "c5"], 5), ...scenarios];
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(traces));
console.log(`${out}: ${traces.flatMap(t => "factions" in t ? [`${t.factions.join("/")} ${t.steps.length} Schritte, ${t.finisher || "ohne Finisher"}`] : []).join("; ")}; ${scenarios.length} Szenarien, ${scenarios.reduce((n, t) => n + t.steps.length, 0)} Schritte`);

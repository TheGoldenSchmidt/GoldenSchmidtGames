/*
 * Regeln und Wertung liegen in shared/fuenfWege.ts, damit das Experiment und die
 * Online-Fassung auf zwei Handys dieselben Figuren, Bewegungen und Punkte nutzen.
 * Hier bleiben nur der Rundenstart an einem Gerät und der Bot.
 */
import {
  army,
  jumpTargets, jumpSpringer, canMoveTo,
  emptyArmy,
  disguise, defaultSpecials, specialists, validRoster,
  indices, exchange, resolveCompleteWays, result,
  moveFigure,
  movableSources,
  shuffle,
  swapPriority,
  ways,
  type Piece, type Army,
  type Round,
} from "../../../../shared/fuenfWege";

export {
  army,
  canMoveTo,
  canStartMove,
  currentWay,
  exchange,
  indices,
  lane,
  movableSources,
  moveFigure,
  pieces,
  power,
  result,
  reveal,
  shuffle,
  swapPriority,
  teams,
  types,
  ways,
  type Piece,
  type Round,
  type Side,
} from "../../../../shared/fuenfWege";

export type Phase = "planning" | "front" | "tactics" | "rear" | "result";

// Enumerate once so the bot can draw uniformly among all legal four-piece sets.
const rosters: Piece[][] = [[]];
for (const piece of specialists) {
  rosters.push(...rosters.filter(set => set.length < 4).map(set => [...set, piece]));
}

function chooseRoster(required: Piece[], previous?: Piece[]) {
  const options = rosters.filter(set => validRoster(set, previous) && required.every(k => set.includes(k)));
  return options[Math.floor(Math.random() * options.length)];
}

const allOpen = indices.map(() => true);

interface Scenario {
  foe: Army;
  bowRoll: number;
}

function simulate(own: Army, scenario: Scenario, resolved: Round["resolutions"]) {
  const players = [scenario.foe, own].map(p => ({ ...p, cells: p.cells.slice(), open: allOpen, activated: ways.map(() => true) }));
  const round = { players, step: 9, events: [], resolutions: resolved?.slice() };
  resolveCompleteWays(round, () => scenario.bowRoll);
  return result(round);
}

function plan(previous?: Piece[]): Army {
  const scenarios = Array.from({ length: 8 }, () => ({
    foe: { ...emptyArmy(), cells: army(chooseRoster([])), priorities: shuffle([1,2,3,4,5]) },
    bowRoll: Math.random(),
  }));
  let best: Army | undefined;
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < 36; attempt++) {
    const roster = chooseRoster([], previous);
    const candidate = { ...emptyArmy(), previous, roster, cells: army(roster) };
    // A front spy can uncover and lock enemy reserves before the tactics break.
    const spy = candidate.cells.indexOf("I");
    if (spy % 5 >= 3) exchange(candidate.cells, spy, shuffle(indices.filter(i => i % 5 < 3))[0]);
    const outcomes = scenarios.map(s => simulate(candidate, s, []));
    // Try all priority values per lane, including the rounded half points for ties.
    const expected = ways.map(r => [0, ...[1,2,3,4,5].map(priority =>
      outcomes.reduce((sum, o) => sum + (o.rows[r][0] === 0 ? priority :
        o.rows[r][1] > 0 ? Math.ceil(priority / 2) : 0), 0))]);
    const priorities = shuffle([1,2,3,4,5]);
    for (const a of ways) for (const b of ways) {
      const x = priorities[a], y = priorities[b];
      if (expected[a][y] + expected[b][x] > expected[a][x] + expected[b][y]) {
        [priorities[a], priorities[b]] = [y, x];
      }
    }
    const score = ways.reduce((sum,r) => sum + expected[r][priorities[r]], 0)
      - outcomes.reduce((sum,o) => sum + o.total[0], 0);
    if (score > bestScore) {
      bestScore = score;
      best = { ...candidate, priorities };
    }
  }
  if (best) return best;
  const roster = chooseRoster([], previous);
  return { ...emptyArmy(), previous, roster, cells: army(roster) };
}

export function newRound(twoPlayers = false, previous?: Piece[][]): Round {
  const human = (prior?: Piece[]): Army => ({ ...emptyArmy(), previous: prior, roster: [...(prior ?? defaultSpecials)] });
  return { players: [human(previous?.[0]), twoPlayers ? human(previous?.[1]) : plan(previous?.[1])], step: -1, events: [] };
}

function sampleOpponent(g: Round, priorities: number[]): Scenario {
  const foe = g.players[0];
  const seen = foe.open.map((open, i) => open ? disguise(foe.cells[i]) : null);
  // A defeated figure still consumes one slot in the original army.
  const fallen = new Set<number>();
  for (const event of g.resolutions ?? []) for (const shot of event.shots) {
    if (shot.side === 1 && !shot.blocked && shot.victim) {
      fallen.add(shot.to);
      seen[shot.to] = disguise(shot.victim);
    }
  }
  const known = seen.filter((k): k is Piece => k !== null && specialists.includes(k));
  const remaining = army(chooseRoster(known));
  const cells = seen.map((k, i) => {
    if (!foe.open[i]) return null;
    const at = remaining.findIndex(piece => disguise(piece) === k);
    return at >= 0 ? remaining.splice(at, 1)[0] : null;
  });
  const reserves = shuffle(remaining);
  for (const i of indices) {
    if (fallen.has(i)) cells[i] = null;
    if (!foe.open[i]) cells[i] = reserves.pop() ?? null;
  }
  return { foe: { ...emptyArmy(), cells, priorities }, bowRoll: Math.random() };
}

export function botDecision(g: Round, publicPriorities = [3,3,3,3,3]) {
  const bot = g.players[1];
  const scenarios = Array.from({ length: 12 }, () => sampleOpponent(g, publicPriorities));
  // Clashes are independent across ways. Reuse each lane's simulated margin
  // when another move order or another lane produces the same local position.
  const margins = ways.map(() => new Map<string, number>());
  function score(candidate: Army) {
    const keys = ways.map(r => [candidate.priorities[r], ...candidate.cells.slice(5*r, 5*r+5)].join(","));
    const missing = ways.filter(r => !margins[r].has(keys[r]));
    if (missing.length) {
      const totals = ways.map(() => 0);
      for (const scenario of scenarios) {
        const { rows } = simulate(candidate, scenario, g.resolutions);
        for (const r of missing) totals[r] += rows[r][1] - rows[r][0];
      }
      for (const r of missing) margins[r].set(keys[r], totals[r]);
    }
    return ways.reduce((total, r) => total + margins[r].get(keys[r])!, 0);
  }

  type Move = [from: number, to: number];
  let bestMoves: Move[] = [];
  let bestMargin = score(bot);
  function search(position: Army, moves: Move[]) {
    if (!position.moves || moves.length === 2) return;
    for (const from of movableSources(position)) for (const to of indices) {
      if (!canMoveTo(position, from, to) || position.cells[from] === position.cells[to]) continue;
      const next = structuredClone(position);
      moveFigure(next, from, to);
      const sequence: Move[] = [...moves, [from, to]];
      const margin = score(next);
      if (margin > bestMargin || (margin === bestMargin && sequence.length < bestMoves.length)) {
        bestMargin = margin;
        bestMoves = sequence;
      }
      search(next, sequence);
    }
  }
  search(bot, []);
  for (const [from, to] of bestMoves) moveFigure(bot, from, to);
  let jump: number | undefined;
  let jumpScore = score(bot);
  for (const to of jumpTargets(bot)) {
    const candidate = structuredClone(bot);
    jumpSpringer(candidate, to);
    const value = score(candidate);
    if (value > jumpScore) { jumpScore = value; jump = to; }
  }
  if (jump !== undefined) jumpSpringer(bot, jump);
  if (!bot.prioritySwap) return;
  let bestScore = score(bot);
  let best: [number, number] | undefined;
  for (const a of ways) for (const b of ways.slice(a+1)) {
    const candidate = structuredClone(bot);
    swapPriority(candidate,a,b);
    const value = score(candidate);
    if (value > bestScore) { bestScore = value; best = [a,b]; }
  }
  if (best) swapPriority(bot,...best);
}

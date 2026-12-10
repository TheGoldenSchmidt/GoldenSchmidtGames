import { exchange, indices, lane, pieces as basePieces, shuffle, teams, ways, type Piece as BasePiece, type Side } from "../../../../shared/fuenfWege";

export { exchange, indices, lane, shuffle, teams, ways, type Side };
export type Piece = BasePiece | "N";
export const pieces = {
  S: { name: "Ritter", points: 1, count: 7, rule: "1 Clashpunkt." },
  N: { name: "Adliger Ritter", points: 2, count: 4, rule: "2 Clashpunkte." },
  B: { ...basePieces.B, points: 1 },
  I: { ...basePieces.I, points: 0 },
  A: { ...basePieces.A, points: 1 },
} as const;
export const types = Object.keys(pieces) as Piece[];
export type Phase = "planning" | "front" | "tactics" | "rear" | "result";
export function army(): (Piece | null)[] {
  return shuffle([
    ...types.flatMap((k) => Array<Piece>(pieces[k].count).fill(k)),
    ...Array<null>(10).fill(null),
  ]);
}
function player(bot: boolean) {
  return {
    cells: bot ? army() : Array<Piece | null>(25).fill(null),
    open: indices.map(() => false),
    priorities: bot ? shuffle([1, 2, 3, 4, 5]) : [1, 2, 3, 4, 5],
    used: ways.map(() => false),
    moved: indices.map(() => false),
    moves: 2,
    prioritySwap: true,
  };
}
export function newRound(twoPlayers = false) {
  return {
    players: [player(false), player(!twoPlayers)],
    step: -1,
    events: [] as string[],
  };
}
export type Round = ReturnType<typeof newRound>;
type Player = Round["players"][number];
export const currentWay = (g: Round) => ways[g.step % ways.length];
export function canStartMove(p: Player, from: number) {
  return !!p.cells[from] && !p.open[from] && !p.used[lane(from)] && !p.moved[from] && p.moves > 0;
}
export function canMoveTo(p: Player, from: number, to: number) {
  if (!canStartMove(p, from) || to === from || !indices.includes(to) || p.open[to]) return false;
  return !p.cells[to] || (lane(to) !== lane(from) && canStartMove(p, to));
}
export function moveFigure(p: Player, from: number, to: number) {
  if (!canMoveTo(p, from, to)) return;
  const occupied = !!p.cells[to];
  exchange(p.cells, from, to);
  p.used[lane(from)] = true;
  if (occupied) p.used[lane(to)] = true;
  p.moved[from] = occupied;
  p.moved[to] = true;
  p.moves--;
}
export function swapPriority(p: Player, a: number, b: number) {
  if (!p.prioritySwap || a === b || !ways.includes(a) || !ways.includes(b)) return;
  exchange(p.priorities, a, b);
  p.prioritySwap = false;
}
export function movableSources(p: Player) {
  return indices.filter(from => canStartMove(p, from) && indices.some(to => canMoveTo(p, from, to)));
}
export function botDecision(g: Round) {
  const bot = g.players[1];
  while (bot.moves && Math.random() < 0.7) {
    const [from] = shuffle(movableSources(bot));
    if (from === undefined) break;
    const [to] = shuffle(indices.filter(i => canMoveTo(bot, from, i)));
    moveFigure(bot, from, to);
  }
  if (Math.random() < 0.5) {
    const [a, b] = shuffle(ways);
    swapPriority(bot, a, b);
  }
}
export function reveal(g: Round) {
  if (g.step >= 2 * ways.length - 1) return;
  g.step++;
  g.events = [];
  const spies: { side: Side; r: number }[] = [];
  function uncover(side: Side, r: number, cols: number[]) {
    const p = g.players[side];
    for (const c of cols) {
      const i = r * 5 + c;
      if (p.open[i]) continue;
      p.open[i] = true;
      if (p.cells[i] === "I") spies.push({ side, r });
    }
  }
  const cols = g.step < 5 ? [0, 1, 2] : [3, 4];
  uncover(0, currentWay(g), cols);
  uncover(1, currentWay(g), cols);
  for (const { side, r } of spies) {
    const foe = side === 0 ? 1 : 0,
      opponent = g.players[foe];
    if (opponent.cells.slice(r * 5, r * 5 + 5).includes("A")) {
      g.events.push("Der Späher blockiert den Spion auf Weg " + (r + 1) + ".");
      continue;
    }
    const target = [r, ...ways].find((n) =>
      [3, 4].some((c) => !opponent.open[5 * n + c]),
    );
    if (target !== undefined) {
      uncover(foe, target, [3, 4]);
      g.events.push(
        teams[side] +
          " deckt mit dem Spion Weg " +
          (target + 1) +
          " hinten auf.",
      );
    }
  }
}
export function power(p: Player, r: number, visible: boolean) {
  const figs = p.cells
    .slice(5 * r, 5 * r + 5)
    .filter((_, c) => !visible || p.open[5 * r + c]);
  return (
    figs.reduce((sum, k) => sum + (k ? pieces[k].points : 0), 0) *
    2 ** figs.filter((k) => k === "B").length
  );
}
export function result(g: Round) {
  const rows = ways.map((r) => {
    const [a, b] = g.players.map((p) => power(p, r, false));
    return g.players.map((p, s) =>
      a === b
        ? Math.ceil(p.priorities[r] / 2)
        : (s === 0 ? a > b : b > a)
          ? p.priorities[r]
          : 0,
    );
  });
  const total = [0, 1].map((s) => rows.reduce((n, row) => n + row[s], 0));
  return {
    rows,
    total,
    winner: total[0] === total[1] ? null : total[0] > total[1] ? 0 : 1,
  };
}

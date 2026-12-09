export type Piece = "S" | "B" | "I" | "A";
export type Side = 0 | 1;
export const teams = ["Bronze", "Schiefer"];
export const pieces = {
  S: { name: "Soldat", icon: "♟", count: 11, rule: "1 Clashpunkt." },
  B: {
    name: "Bannerträger",
    icon: "⚑",
    count: 2,
    rule: "1 Clashpunkt. Verdoppelt alle eigenen Punkte des Weges, einschließlich seiner eigenen. Zwei Banner zählen vierfach.",
  },
  I: {
    name: "Spion",
    icon: "◈",
    count: 1,
    rule: "0 Clashpunkte. Deckt hinten den gegnerischen Abschnitt seines Weges auf. Ist er offen, folgt der nächste verdeckte hintere Abschnitt in Aufdeckreihenfolge.",
  },
  A: {
    name: "Späher",
    icon: "✥",
    count: 1,
    rule: "1 Clashpunkt. Blockiert den gegnerischen Spion auf seinem Weg, auch verdeckt.",
  },
} as const;
export const types = Object.keys(pieces) as Piece[];
export const ways = [0, 1, 2, 3, 4];
const order = [...ways].reverse();
export const indices = Array.from({ length: 25 }, (_, i) => i);
export function shuffle<T>(input: T[]) {
  const values = input.slice();
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}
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
    swaps: 2,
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
export const lane = (i: number) => Math.floor(i / 5);
export const currentWay = (g: Round) => order[g.step % 5];
export function canSwap(p: Player, i: number) {
  return !!p.cells[i] && !p.open[i] && !p.used[lane(i)] && p.swaps > 0;
}
export function canChangePriority(p: Player, r: number) {
  return (
    p.prioritySwap &&
    indices.some((i) => lane(i) === r && p.cells[i] && !p.open[i])
  );
}
export function exchange<T>(a: T[], i: number, j: number) {
  [a[i], a[j]] = [a[j], a[i]];
}
export function swapFigures(p: Player, i: number, j: number) {
  if (i === j || !canSwap(p, i) || !canSwap(p, j)) return;
  exchange(p.cells, i, j);
  p.used[lane(i)] = p.used[lane(j)] = true;
  p.swaps--;
}
export function swapPriority(p: Player, r: number, s: number) {
  if (r === s || !canChangePriority(p, r) || !canChangePriority(p, s)) return;
  exchange(p.priorities, r, s);
  p.prioritySwap = false;
}
export function botDecision(g: Round) {
  const bot = g.players[1],
    cells = shuffle(indices.filter((i) => canSwap(bot, i))),
    rows = shuffle(ways.filter((r) => canChangePriority(bot, r)));
  if (cells.length >= 2 && Math.random() < 0.3)
    swapFigures(bot, cells[0], cells[1]);
  if (rows.length >= 2 && Math.random() < 0.16)
    swapPriority(bot, rows[0], rows[1]);
}
export function reveal(g: Round) {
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
    const target = [r, ...order].find((n) =>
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
    figs.filter((k) => k && k !== "I").length *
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

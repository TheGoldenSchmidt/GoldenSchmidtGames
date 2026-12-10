/**
 * Die Fünf Wege aus Rich’s Universe. Die Regeln gelten für das Experiment
 * (gegen den Bot oder zu zweit an einem Gerät) und für die Online-Fassung auf
 * zwei Handys; online entscheidet der Raum über Aufstellung, Tausch und Wertung.
 */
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
/** Die Wege öffnen von V bis I. */
export const revealOrder = [...ways].reverse();
export const indices = Array.from({ length: 25 }, (_, i) => i);
/** Figuren je Seite: 11 Soldaten, 2 Bannerträger, 1 Spion, 1 Späher. */
export const FIGURES = types.reduce((sum, k) => sum + pieces[k].count, 0);
/** Aufdeckschritte einer Partie: jeder Weg vorne, dann hinten. */
export const STEPS = ways.length * 2;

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
    ...Array<null>(25 - FIGURES).fill(null),
  ]);
}

/** Eine Seite: Felder 0–24 (Weg = Feld / 5, Spalten 0–2 vorne, 3–4 hinten). */
export interface Army {
  cells: (Piece | null)[];
  open: boolean[];
  priorities: number[];
  used: boolean[];
  swaps: number;
  prioritySwap: boolean;
}
export interface Round {
  players: Army[];
  step: number;
  events: string[];
}

export function emptyArmy(): Army {
  return {
    cells: Array<Piece | null>(25).fill(null),
    open: indices.map(() => false),
    priorities: [1, 2, 3, 4, 5],
    used: ways.map(() => false),
    swaps: 2,
    prioritySwap: true,
  };
}
export const lane = (i: number) => Math.floor(i / 5);
export const currentWay = (g: Round) => revealOrder[g.step % 5];
export function canSwap(p: Army, i: number) {
  return !!p.cells[i] && !p.open[i] && !p.used[lane(i)] && p.swaps > 0;
}
export function canChangePriority(p: Army, r: number) {
  return (
    p.prioritySwap &&
    indices.some((i) => lane(i) === r && p.cells[i] && !p.open[i])
  );
}
export function exchange<T>(a: T[], i: number, j: number) {
  [a[i], a[j]] = [a[j], a[i]];
}
export function swapFigures(p: Army, i: number, j: number) {
  if (i === j || !canSwap(p, i) || !canSwap(p, j)) return;
  exchange(p.cells, i, j);
  p.used[lane(i)] = p.used[lane(j)] = true;
  p.swaps--;
}
export function swapPriority(p: Army, r: number, s: number) {
  if (r === s || !canChangePriority(p, r) || !canChangePriority(p, s)) return;
  exchange(p.priorities, r, s);
  p.prioritySwap = false;
}
/** Deckt den nächsten Abschnitt beider Seiten auf; Spione wirken danach. */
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
    const target = [r, ...revealOrder].find((n) =>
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
export function power(p: Army, r: number, visible: boolean) {
  const figs = p.cells
    .slice(5 * r, 5 * r + 5)
    .filter((_, c) => !visible || p.open[5 * r + c]);
  return (
    figs.filter((k) => k && k !== "I").length *
    2 ** figs.filter((k) => k === "B").length
  );
}
export interface Outcome {
  /** Siegespunkte je Weg, [Bronze, Schiefer]. */
  rows: number[][];
  total: number[];
  winner: Side | null;
}
export function result(g: Round): Outcome {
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

/* ------------------------------------------------------------------------- */
/* Online auf zwei Handys                                                      */
/* ------------------------------------------------------------------------- */

export type WegeFormat = 1 | 3 | 5;
export const WEGE_FORMATS: readonly WegeFormat[] = [1, 3, 5];

export function isWegeFormat(value: unknown): value is WegeFormat {
  return WEGE_FORMATS.includes(value as WegeFormat);
}

/** Siege, die eine Seite für den Seriensieg braucht. */
export const winsNeeded = (format: WegeFormat) => (format + 1) / 2;

export interface WegeGame {
  /** Genau zwei Spieler-IDs: order[0] spielt Bronze, order[1] Schiefer. */
  order: string[];
  names: Record<string, string>;
  format: WegeFormat;
  /** Laufende Partie der Serie, ab 1. */
  number: number;
  /** Seriensiege in der Reihenfolge von order. */
  wins: number[];
  /**
   * planning: beide stellen verdeckt auf; tactic: Taktikzüge zwischen dem
   * Aufdecken; result: Partie ausgewertet, die Serie läuft weiter;
   * finished: Serie entschieden.
   */
  phase: "planning" | "tactic" | "result" | "finished";
  /**
   * Beide Seiten in der Reihenfolge von order. In der Sicht eines Handys sind
   * fremde verdeckte Felder null, fremde Prioritäten leer, solange sie
   * verdeckt sind, und fremde Tauschrechte auf den Ausgangswert gesetzt.
   */
  round: Round;
  /** Wer in der laufenden Phase fertig ist (Aufstellung, Taktikzug, nächste Partie). */
  ready: boolean[];
  /** Prioritäten beider Seiten beim letzten Aufdecken; ab dem fünften Abschnitt öffentlich. */
  publicPriorities: number[][];
  /** Wertung der zuletzt beendeten Partie. */
  outcome: Outcome | null;
  seriesWinner: string | null;
}

export function createWegeGame(players: { id: string; name: string }[], format: WegeFormat = 1): WegeGame {
  if (players.length !== 2) throw new Error("Die Fünf Wege braucht genau zwei Personen.");
  if (!isWegeFormat(format)) throw new Error("Unbekanntes Serienformat.");
  return {
    order: players.map((player) => player.id),
    names: Object.fromEntries(players.map((player) => [player.id, player.name])),
    format,
    number: 1,
    wins: [0, 0],
    phase: "planning",
    round: { players: [emptyArmy(), emptyArmy()], step: -1, events: [] },
    ready: [false, false],
    publicPriorities: [],
    outcome: null,
    seriesWinner: null,
  };
}

function sideOf(game: WegeGame, playerId: string): Side {
  const side = game.order.indexOf(playerId);
  if (side < 0) throw new Error("Du spielst in dieser Partie nicht mit.");
  return side as Side;
}

/** Eine Anfrage für eine frühere Partie oder einen früheren Abschnitt ändert nichts mehr. */
function isStale(game: WegeGame, number: unknown, step?: unknown) {
  if (!Number.isInteger(number)) throw new Error("Unbekannte Partie.");
  if ((number as number) < game.number) return true;
  if ((number as number) > game.number) throw new Error("Diese Partie hat noch nicht begonnen.");
  if (step === undefined) return false;
  if (!Number.isInteger(step)) throw new Error("Unbekannter Abschnitt.");
  if (game.phase !== "tactic") return game.phase !== "planning";
  if ((step as number) < game.round.step) return true;
  if ((step as number) > game.round.step) throw new Error("Dieser Abschnitt ist noch nicht offen.");
  return false;
}

export function isValidArmy(cells: unknown): cells is (Piece | null)[] {
  if (!Array.isArray(cells) || cells.length !== 25) return false;
  if (!cells.every((value) => value === null || types.includes(value as Piece))) return false;
  return types.every((k) => cells.filter((value) => value === k).length === pieces[k].count);
}

export function isValidPriorities(priorities: unknown): priorities is number[] {
  return Array.isArray(priorities) && priorities.length === ways.length
    && ways.every((r) => priorities.filter((value) => value === r + 1).length === 1);
}

/** Deckt den nächsten Abschnitt auf und merkt die Prioritäten für die öffentliche Anzeige. */
function advance(game: WegeGame) {
  reveal(game.round);
  game.publicPriorities = game.round.players.map((p) => p.priorities.slice());
  game.ready = [false, false];
  if (game.round.step < STEPS - 1) {
    game.phase = "tactic";
    return;
  }
  // Nach dem zehnten Abschnitt liegt alles offen: Clash auswerten.
  const outcome = result(game.round);
  game.outcome = outcome;
  if (outcome.winner !== null) game.wins[outcome.winner] += 1;
  const champion = game.wins.findIndex((wins) => wins >= winsNeeded(game.format));
  if (champion >= 0) {
    game.phase = "finished";
    game.seriesWinner = game.order[champion];
  } else game.phase = "result";
}

/** Legt die eigene Armee und die Prioritäten verdeckt fest. Sobald beide fertig sind, öffnet Weg V vorne. */
export function placeWege(current: WegeGame, playerId: string, number: unknown, cells: unknown, priorities: unknown): WegeGame {
  const side = sideOf(current, playerId);
  if (isStale(current, number)) return current;
  if (current.phase !== "planning") throw new Error("Die Aufstellung ist bereits abgeschlossen.");
  if (current.ready[side]) throw new Error("Deine Aufstellung ist bereits verdeckt.");
  if (!isValidArmy(cells)) throw new Error(`Stelle alle ${FIGURES} Figuren auf: ${types.map((k) => `${pieces[k].count} × ${pieces[k].name}`).join(", ")}.`);
  if (!isValidPriorities(priorities)) throw new Error("Vergib jede Priorität von 1 bis 5 genau einmal.");
  const game = structuredClone(current);
  game.round.players[side] = { ...emptyArmy(), cells: [...cells], priorities: [...priorities] };
  game.ready[side] = true;
  if (game.ready.every(Boolean)) advance(game);
  return game;
}

function tacticArmy(current: WegeGame, playerId: string, number: unknown, step: unknown) {
  const side = sideOf(current, playerId);
  if (isStale(current, number, step)) return null;
  if (current.phase !== "tactic") throw new Error("Getauscht wird erst nach der Aufstellung.");
  if (current.ready[side]) throw new Error("Dein Taktikzug für diesen Abschnitt ist abgeschlossen.");
  return side;
}

const isIndex = (value: unknown, size: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < size;

/** Tauscht zwei eigene verdeckte Figuren (zweimal je Partie, jeder Weg nur einmal). */
export function swapWegeFigures(current: WegeGame, playerId: string, number: unknown, step: unknown, a: unknown, b: unknown): WegeGame {
  const side = tacticArmy(current, playerId, number, step);
  if (side === null) return current;
  const own = current.round.players[side];
  if (!isIndex(a, 25) || !isIndex(b, 25) || a === b || !canSwap(own, a) || !canSwap(own, b)) {
    throw new Error(own.swaps > 0 ? "Tausche zwei eigene verdeckte Figuren auf Wegen, die du noch nicht getauscht hast." : "Du hast beide Figurentausche schon genutzt.");
  }
  const game = structuredClone(current);
  swapFigures(game.round.players[side], a, b);
  return game;
}

/** Tauscht einmal je Partie zwei eigene Prioritäten, solange auf beiden Wegen noch eine eigene Figur verdeckt steht. */
export function swapWegePriority(current: WegeGame, playerId: string, number: unknown, step: unknown, a: unknown, b: unknown): WegeGame {
  const side = tacticArmy(current, playerId, number, step);
  if (side === null) return current;
  const own = current.round.players[side];
  if (!isIndex(a, 5) || !isIndex(b, 5) || a === b || !canChangePriority(own, a) || !canChangePriority(own, b)) {
    throw new Error(own.prioritySwap ? "Tausche Prioritäten nur zwischen Wegen mit eigener verdeckter Figur." : "Du hast deinen Prioritätentausch schon genutzt.");
  }
  const game = structuredClone(current);
  swapPriority(game.round.players[side], a, b);
  return game;
}

/** Schließt den eigenen Taktikzug ab. Sobald beide fertig sind, öffnet der nächste Abschnitt. */
export function finishWegeTactic(current: WegeGame, playerId: string, number: unknown, step: unknown): WegeGame {
  const side = sideOf(current, playerId);
  if (isStale(current, number, step)) return current;
  if (current.phase !== "tactic") throw new Error("Gerade gibt es keinen Taktikzug.");
  if (current.ready[side]) return current;
  const game = structuredClone(current);
  game.ready[side] = true;
  if (game.ready.every(Boolean)) advance(game);
  return game;
}

/** Bereit für die nächste Partie der Serie. Sobald beide bereit sind, beginnt die neue Aufstellung. */
export function nextWegeGame(current: WegeGame, playerId: string, number: unknown): WegeGame {
  const side = sideOf(current, playerId);
  if (isStale(current, number)) return current;
  if (current.phase !== "result") throw new Error(current.phase === "finished" ? "Die Serie ist entschieden." : "Die Partie läuft noch.");
  if (current.ready[side]) return current;
  const game = structuredClone(current);
  game.ready[side] = true;
  if (!game.ready.every(Boolean)) return game;
  game.number += 1;
  game.phase = "planning";
  game.round = { players: [emptyArmy(), emptyArmy()], step: -1, events: [] };
  game.ready = [false, false];
  game.publicPriorities = [];
  game.outcome = null;
  return game;
}

/**
 * Sicht eines Handys: fremde Felder erst nach dem Aufdecken, fremde Prioritäten
 * ab dem fünften Abschnitt im Stand des letzten Aufdeckens, fremde Tausche nie.
 */
export function publicWege(game: WegeGame, viewerId: string): WegeGame {
  const view = structuredClone(game);
  const over = view.phase === "result" || view.phase === "finished";
  view.order.forEach((id, side) => {
    if (id === viewerId || over) return;
    const army = view.round.players[side];
    view.round.players[side] = {
      ...emptyArmy(),
      cells: army.cells.map((value, i) => (army.open[i] ? value : null)),
      open: army.open,
      priorities: view.round.step >= 4 ? (view.publicPriorities[side] ?? []) : [],
    };
  });
  view.publicPriorities = [];
  return view;
}

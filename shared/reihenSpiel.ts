/**
 * Das Reihen Spiel aus Rich’s Universe für zwei Handys. Beide verteilen ihre
 * Figuren gleichzeitig und verdeckt auf drei Linien; danach werden die Linien
 * nacheinander enthüllt. Die lokale Fassung im Experiment nutzt dieselbe Wertung.
 */
export const REIHEN_FIGURES = 13;
export const REIHEN_LINE_COUNT = 3;
export const REIHEN_LINE_MAX = 10;

export type ReihenLevel = 1 | 2;
export type ReihenMove = "Schere" | "Stein" | "Papier";
export const REIHEN_MOVES: readonly ReihenMove[] = ["Schere", "Stein", "Papier"];

export interface ReihenGame {
  /** Genau zwei Spieler-IDs; die Reihenfolge legt nur die Anzeige fest. */
  order: string[];
  names: Record<string, string>;
  level: ReihenLevel;
  round: 1 | 2;
  phase: "setup" | "reveal" | "rps" | "finished";
  /**
   * Aufstellungen je Durchgang. In der Sicht eines Handys fehlen fremde Linien,
   * solange sie verdeckt sind (null oder ein kürzeres Feld).
   */
  placements: Array<Record<string, number[] | null>>;
  /** Wer in der laufenden Aufstellung oder im Stichentscheid schon gewählt hat. */
  ready: Record<string, boolean>;
  /** Bereits enthüllte Linien des laufenden Durchgangs (0–3). */
  revealed: number;
  /** Gewonnene Linien über alle Durchgänge. */
  scores: Record<string, number>;
  /** Geheime Wahl im laufenden Stichentscheid; die fremde Wahl bleibt bis zur Auflösung verborgen. */
  rps: Record<string, ReihenMove | null>;
  /** Zuletzt aufgedeckte Wahl im Stichentscheid. */
  lastRps: Record<string, ReihenMove> | null;
  /** Wie oft Schere, Stein, Papier unentschieden ausging. */
  rpsTies: number;
  winner: string | null;
}

export function isReihenLevel(value: unknown): value is ReihenLevel {
  return value === 1 || value === 2;
}

export function isReihenMove(value: unknown): value is ReihenMove {
  return REIHEN_MOVES.includes(value as ReihenMove);
}

export function reihenTotal(lines: readonly number[]) {
  return lines.reduce((sum, value) => sum + value, 0);
}

/** 0: die erste Seite gewinnt die Linie, 1: die zweite, null: Gleichstand. */
export function reihenLineWinner(first: number, second: number): 0 | 1 | null {
  return first === second ? null : first > second ? 0 : 1;
}

/** 0: die erste Wahl gewinnt, 1: die zweite, null: gleiche Wahl. */
export function reihenRpsWinner(first: ReihenMove, second: ReihenMove): 0 | 1 | null {
  if (first === second) return null;
  const beats: Record<ReihenMove, ReihenMove> = { Schere: "Papier", Stein: "Schere", Papier: "Stein" };
  return beats[first] === second ? 0 : 1;
}

/**
 * Wie viele Figuren eine Person im laufenden Durchgang einsetzt. Stufe 1: alle 13.
 * Stufe 2: im ersten Durchgang frei 1–12, im zweiten der Rest. Funktioniert auch
 * mit der gefilterten Sicht, weil die eigenen Aufstellungen dort vollständig sind.
 */
export function reihenBudget(game: ReihenGame, playerId: string): { min: number; max: number } {
  if (game.level === 1) return { min: REIHEN_FIGURES, max: REIHEN_FIGURES };
  if (game.round === 1) return { min: 1, max: REIHEN_FIGURES - 1 };
  const rest = REIHEN_FIGURES - reihenTotal(game.placements[0]?.[playerId] ?? []);
  return { min: rest, max: rest };
}

export function isValidReihenLines(lines: unknown, budget: { min: number; max: number }): lines is number[] {
  if (!Array.isArray(lines) || lines.length !== REIHEN_LINE_COUNT) return false;
  if (!lines.every(value => Number.isInteger(value) && value >= 0 && value <= REIHEN_LINE_MAX)) return false;
  const sum = reihenTotal(lines);
  return sum >= budget.min && sum <= budget.max;
}

export function createReihenGame(players: { id: string; name: string }[], level: ReihenLevel = 1): ReihenGame {
  if (players.length !== 2) throw new Error("Das Reihen Spiel braucht genau zwei Personen.");
  if (!isReihenLevel(level)) throw new Error("Unbekannte Stufe.");
  const ids = players.map(player => player.id);
  const each = <T>(value: T) => Object.fromEntries(ids.map(id => [id, value])) as Record<string, T>;
  return {
    order: ids,
    names: Object.fromEntries(players.map(player => [player.id, player.name])),
    level,
    round: 1,
    phase: "setup",
    placements: Array.from({ length: level }, () => each<number[] | null>(null)),
    ready: each(false),
    revealed: 0,
    scores: each(0),
    rps: each<ReihenMove | null>(null),
    lastRps: null,
    rpsTies: 0,
    winner: null
  };
}

function member(game: ReihenGame, playerId: string) {
  if (!game.order.includes(playerId)) throw new Error("Du spielst in dieser Partie nicht mit.");
}

function resetReady(game: ReihenGame) {
  for (const id of game.order) game.ready[id] = false;
}

/** Legt die eigene Aufstellung verdeckt fest. Sobald beide fertig sind, beginnt die Enthüllung. */
export function placeReihenLines(current: ReihenGame, playerId: string, lines: unknown): ReihenGame {
  member(current, playerId);
  if (current.phase !== "setup") throw new Error("Die Aufstellung ist bereits abgeschlossen.");
  if (current.ready[playerId]) throw new Error("Deine Aufstellung ist bereits verdeckt.");
  const budget = reihenBudget(current, playerId);
  if (!isValidReihenLines(lines, budget)) {
    throw new Error(budget.min === budget.max
      ? `Verteile genau ${budget.min} Figuren, höchstens ${REIHEN_LINE_MAX} pro Linie.`
      : `Verteile ${budget.min} bis ${budget.max} Figuren, höchstens ${REIHEN_LINE_MAX} pro Linie.`);
  }
  const game = structuredClone(current);
  game.placements[game.round - 1][playerId] = [...lines];
  game.ready[playerId] = true;
  if (game.order.every(id => game.ready[id])) {
    game.phase = "reveal";
    game.revealed = 0;
    resetReady(game);
  }
  return game;
}

/**
 * Enthüllt die nächste Linie. Beide Handys dürfen enthüllen; eine bereits
 * erledigte Anfrage (gleichzeitiges Tippen) lässt den Stand unverändert.
 */
export function revealReihenLine(current: ReihenGame, playerId: string, round: unknown, line: unknown): ReihenGame {
  member(current, playerId);
  if (!Number.isInteger(round) || !Number.isInteger(line)) throw new Error("Unbekannte Linie.");
  const askedRound = round as number, index = line as number;
  if (index < 0 || index >= REIHEN_LINE_COUNT) throw new Error("Unbekannte Linie.");
  const stale = askedRound < current.round || (askedRound === current.round
    && (current.phase === "rps" || current.phase === "finished" || (current.phase === "reveal" && index < current.revealed)));
  if (stale) return current;
  if (askedRound !== current.round || current.phase !== "reveal") throw new Error("Die Linien werden erst nach beiden Aufstellungen enthüllt.");
  if (index !== current.revealed) throw new Error("Diese Linie ist noch nicht an der Reihe.");
  const game = structuredClone(current);
  const [first, second] = game.order;
  const placed = game.placements[game.round - 1];
  const lineWinner = reihenLineWinner(placed[first]![index], placed[second]![index]);
  if (lineWinner !== null) game.scores[game.order[lineWinner]] += 1;
  game.revealed += 1;
  return game;
}

/** Nach drei enthüllten Linien: zweiter Durchgang, Stichentscheid oder Ergebnis. */
export function continueReihen(current: ReihenGame, playerId: string, round: unknown): ReihenGame {
  member(current, playerId);
  if (!Number.isInteger(round)) throw new Error("Unbekannter Durchgang.");
  const stale = (round as number) < current.round || ((round as number) === current.round && (current.phase === "rps" || current.phase === "finished"));
  if (stale) return current;
  if ((round as number) !== current.round || current.phase !== "reveal" || current.revealed < REIHEN_LINE_COUNT) {
    throw new Error("Enthüllt zuerst alle drei Linien.");
  }
  const game = structuredClone(current);
  if (game.level === 2 && game.round === 1) {
    game.round = 2;
    game.phase = "setup";
    game.revealed = 0;
    resetReady(game);
    return game;
  }
  const [first, second] = game.order;
  if (game.scores[first] === game.scores[second]) {
    game.phase = "rps";
    resetReady(game);
    for (const id of game.order) game.rps[id] = null;
  } else {
    game.phase = "finished";
    game.winner = game.scores[first] > game.scores[second] ? first : second;
  }
  return game;
}

/** Geheime Wahl im Stichentscheid. Bei gleicher Wahl wählen beide erneut. */
export function chooseReihenRps(current: ReihenGame, playerId: string, move: unknown): ReihenGame {
  member(current, playerId);
  if (current.phase !== "rps") throw new Error("Gerade gibt es keinen Stichentscheid.");
  if (!isReihenMove(move)) throw new Error("Wähle Schere, Stein oder Papier.");
  if (current.rps[playerId]) throw new Error("Du hast bereits gewählt.");
  const game = structuredClone(current);
  game.rps[playerId] = move;
  game.ready[playerId] = true;
  const [first, second] = game.order;
  const a = game.rps[first], b = game.rps[second];
  if (!a || !b) return game;
  game.lastRps = { [first]: a, [second]: b };
  const result = reihenRpsWinner(a, b);
  if (result === null) {
    game.rpsTies += 1;
    resetReady(game);
    for (const id of game.order) game.rps[id] = null;
  } else {
    game.phase = "finished";
    game.winner = game.order[result];
  }
  return game;
}

/** Sicht eines Handys: fremde Linien erst nach ihrer Enthüllung, fremde Wahl erst nach der Auflösung. */
export function publicReihen(game: ReihenGame, viewerId: string): ReihenGame {
  const view = structuredClone(game);
  for (const id of view.order) {
    if (id === viewerId) continue;
    view.placements.forEach((round, index) => {
      const lines = round[id];
      if (!lines || index < view.round - 1 || view.phase === "rps" || view.phase === "finished") return;
      round[id] = index > view.round - 1 || view.phase === "setup" ? null : lines.slice(0, view.revealed);
    });
    if (view.phase === "rps") view.rps[id] = null;
  }
  return view;
}

/**
 * Die Fünf Wege aus Rich’s Universe. Die Regeln gelten für das Experiment
 * (gegen den Bot oder zu zweit an einem Gerät, game.ts) und für die
 * Online-Fassung auf zwei Handys; online entscheidet der Raum über Aufstellung,
 * Taktikzug und Wertung.
 */
export type Piece = "springer" | "S" | "N" | "B" | "I" | "A" | "bow" | "bolt" | "guard" | "captain" | "assassin" | "flag" | "dummyS" | "dummyN";
export type Side = 0 | 1;
export const teams = ["Bronze", "Schiefer"];
export const pieces = {
  springer: { name: "Springer", points: 2, count: 0, rule: "2 Clashpunkte. Zum Abschluss der Taktikpause darf er auf ein freies eigenes Feld im Weg direkt darüber oder darunter springen. Bereits ausgewertete Wege sind abgeschlossen." },
  S: { name: "Ritter", points: 1, count: 6, rule: "1 Clashpunkt." },
  N: { name: "Adliger Ritter", points: 2, count: 3, rule: "2 Clashpunkte." },
  dummyS: { name: "Ritter-Attrappe", points: 0, count: 1, rule: "Imitiert bis zum Clash einen Ritter. Der Vogel bringt keine Clashpunkte." },
  dummyN: { name: "Edelritter-Attrappe", points: 0, count: 1, rule: "Imitiert bis zum Clash einen adligen Ritter. Der Vogel bringt keine Clashpunkte." },
  B: {
    name: "Bannerträger",
    points: 1,
    count: 1,
    rule: "1 Clashpunkt. Verdoppelt alle eigenen Punkte des Weges, einschließlich seiner eigenen.",
  },
  I: {
    name: "Spion",
    points: 0,
    count: 1,
    rule: "0 Clashpunkte. Deckt hinten den gegnerischen Abschnitt seines Weges auf. Ist er offen, folgt der nächste verdeckte hintere Abschnitt in Aufdeckreihenfolge.",
  },
  A: {
    name: "Späher",
    points: 1,
    count: 1,
    rule: "1 Clashpunkt. Blockiert den gegnerischen Spion auf seinem Weg, auch verdeckt.",
  },
  bow: { name: "Bogenschütze", points: 1, count: 1, rule: "1 Clashpunkt. Trifft eine Figur auf einem der zwei hintersten Gegnerfelder. Sind beide besetzt, entscheidet das Los." },
  bolt: { name: "Armbrustschütze", points: 1, count: 1, rule: "1 Clashpunkt. Trifft die vorderste gegnerische Figur." },
  guard: { name: "Beschützer", points: 1, count: 1, rule: "1 Clashpunkt. Wehrt gegnerische Angriffe auf den gesamten Weg ab, einschließlich Angriffen auf sich selbst. Spione umgehen den Schild." },
  captain: { name: "Hauptmann", points: 1, count: 0, rule: "1 Clashpunkt. Solange er steht, erhält jeder eigene normale Ritter auf dem Weg einen zusätzlichen Punkt." },
  assassin: { name: "Attentäter", points: 0, count: 0, rule: "0 Clashpunkte. Trifft die stärkste gegnerische Figur einschließlich Boni. Bei Gleichstand trifft er die vorderste." },
  flag: { name: "Fahnenträger", points: 0, count: 0, rule: "0 Grundpunkte. Jede weitere eigene Figur auf dem Weg gibt ihm einen Clashpunkt, solange sie steht." },
} as const;
export const types = Object.keys(pieces) as Piece[];
/** Die Wege öffnen von I bis V, erst vorne, dann hinten. */
export const ways = [0, 1, 2, 3, 4];
export const indices = Array.from({ length: 25 }, (_, i) => i);
/** Figuren je Seite: 13 feste Figuren und vier verschiedene Spezialfiguren. */
export const FIGURES = types.reduce((sum, k) => sum + pieces[k].count, 0);
/** Aufdeckschritte einer Partie: fünf vordere, dann fünf hintere Abschnitte. */
export const STEPS = ways.length * 2;

export function shuffle<T>(input: T[]) {
  const values = input.slice();
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}
export const defaultSpecials: Piece[] = ["B","bow","guard","bolt"];
export const specialists: Piece[] = ["B", "bow", "guard", "bolt", "captain", "assassin", "flag", "springer"];
export function disguise(k: Piece | null): Piece | null {
  return k === "dummyS" ? "S" : k === "dummyN" ? "N" : k;
}

export function visibleArmy(p: Army, concealed: boolean): Army {
  return concealed ? { ...p, cells: p.cells.map(disguise) } : p;
}

export function quota(k: Piece, roster: Piece[]) {
  return specialists.includes(k) ? roster.filter(v => v === k).length : pieces[k].count;
}
export function validRoster(roster: Piece[], previous?: Piece[]) {
  return roster.length === 4 && roster.every(k => specialists.includes(k))
    && new Set(roster).size === roster.length
    && (!previous || specialists.reduce((n,k) => n + Math.max(0, quota(k,roster)-quota(k,previous)),0) <= 2);
}
/** Keep placed pieces when changing one of the four reserve slots. */
export function fitRoster(cells: (Piece|null)[], roster: Piece[]) {
  const available = Object.fromEntries(types.map(k => [k,quota(k,roster)]));
  return cells.map(k => k && available[k]-- > 0 ? k : null);
}
export function army(roster = defaultSpecials): (Piece | null)[] {
  return shuffle([
    ...types.flatMap((k) => Array<Piece>(quota(k,roster)).fill(k)),
    ...Array<null>(25 - FIGURES).fill(null),
  ]);
}

/** Eine Seite: Felder 0–24 (Weg = Feld / 5, Spalten 0–2 vorne, 3–4 hinten). */
export interface Army {
  roster?: Piece[];
  previous?: Piece[];
  activated?: boolean[];
  cells: (Piece | null)[];
  open: boolean[];
  priorities: number[];
  /** Wege, aus denen schon eine Figur bewegt wurde. */
  used: boolean[];
  /** Felder mit einer bereits bewegten Figur. */
  moved: boolean[];
  moves: number;
  prioritySwap: boolean;
}
export interface Shot { side: Side; from: number; to: number; kind: "bow"|"bolt"|"assassin"; victim: Piece|null; blocked: boolean }
export interface Resolution { way: number; step: number; shots: Shot[] }
export interface Round {
  resolutions?: Resolution[];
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
    moved: indices.map(() => false),
    moves: 2,
    prioritySwap: true,
  };
}
export const lane = (i: number) => Math.floor(i / 5);
export const currentWay = (g: Round) => ways[g.step % ways.length];
export function exchange<T>(a: T[], i: number, j: number) {
  [a[i], a[j]] = [a[j], a[i]];
}
export function canStartMove(p: Army, from: number) {
  return !!p.cells[from] && !p.open[from] && !p.used[lane(from)] && !p.moved[from] && p.moves > 0;
}
/** Ziel ist ein eigenes verdecktes Feld: frei, oder besetzt auf einem anderen Weg (Platztausch). */
export function canMoveTo(p: Army, from: number, to: number) {
  if (!canStartMove(p, from) || to === from || !indices.includes(to) || p.open[to]) return false;
  return !p.cells[to] || (lane(to) !== lane(from) && canStartMove(p, to));
}
export function moveFigure(p: Army, from: number, to: number) {
  if (!canMoveTo(p, from, to)) return;
  const occupied = !!p.cells[to];
  exchange(p.cells, from, to);
  p.used[lane(from)] = true;
  if (occupied) p.used[lane(to)] = true;
  p.moved[from] = occupied;
  p.moved[to] = true;
  p.moves--;
}
/** The optional jump is separate from the two ordinary tactical movements. */
export function jumpTargets(p: Army): number[] {
  const from = p.cells.indexOf("springer");
  if (from < 0 || p.activated?.[lane(from)]) return [];
  return indices.filter(i => !p.cells[i] && !p.activated?.[lane(i)] && Math.abs(lane(i) - lane(from)) === 1);
}
export function jumpSpringer(p: Army, to: number) {
  if (!jumpTargets(p).includes(to)) throw new Error("Wähle ein freies Feld im benachbarten Weg.");
  exchange(p.cells, p.cells.indexOf("springer"), to);
}
export function swapPriority(p: Army, a: number, b: number) {
  if (!p.prioritySwap || a === b || !ways.includes(a) || !ways.includes(b)) return;
  exchange(p.priorities, a, b);
  p.prioritySwap = false;
}
export function movableSources(p: Army) {
  return indices.filter(from => canStartMove(p, from) && indices.some(to => canMoveTo(p, from, to)));
}
/** Deckt den nächsten Abschnitt beider Seiten auf; Spione wirken danach. */
export function reveal(g: Round, random = Math.random) {
  if (g.step >= STEPS - 1) return;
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
    const target = [r, ...ways].find(n => [3,4].some(c => !opponent.open[5*n+c]));
    if (opponent.cells.slice(r * 5, r * 5 + 5).includes("A") ||
        (target !== undefined && opponent.cells.slice(target*5,target*5+5).includes("A"))) {
      g.events.push("Der Späher blockiert den Spion auf Weg " + ((opponent.cells.slice(r*5,r*5+5).includes("A") ? r : target ?? r) + 1) + ".");
      continue;
    }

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
  resolveCompleteWays(g, random);
}

export function unitPoints(p: Army, index: number, active: boolean) {
  const piece = p.cells[index];
  if (!piece) return 0;
  if (!active) return pieces[piece].points;
  const start = lane(index)*5;
  const allies = p.cells.slice(start,start+5).filter(Boolean);
  let base: number = pieces[piece].points;
  if (piece === "flag") base = allies.length-1;
  if (piece === "S" && allies.includes("captain")) base++;
  return base * 2 ** allies.filter(k=>k==="B").length;
}

export function resolveCompleteWays(g: Round, random = Math.random) {
  const log = g.resolutions ??= [];
  for (const way of ways) {
    const slots = indices.slice(way*5,way*5+5);
    if (!g.players.every(p=>slots.every(i=>p.open[i])) || log.some(e=>e.way===way)) continue;
    const shots: Shot[] = [];
    for (const side of [0,1] as const) {
      const own = g.players[side], foe = g.players[1-side];
      (own.activated ??= ways.map(()=>false))[way] = true;
      const enemies = slots.filter(i=>foe.cells[i]);
      for (const from of slots) {
        const kind = own.cells[from];
        if (kind!=="bow" && kind!=="bolt" && kind!=="assassin") continue;
        let to = enemies[0] ?? slots[0];
        if (kind==="bow") {
          const rear = enemies.filter(i=>i%5>=3);
          to = rear.length===2 ? rear[Math.floor(random()*2)] : rear[0] ?? slots[4];
        } else if (kind==="assassin") {
          for (const i of enemies) if (unitPoints(foe,i,true)>unitPoints(foe,to,true)) to=i;
        }
        shots.push({side,from,to,kind,victim:foe.cells[to],blocked:!!foe.cells[to] && slots.some(i=>foe.cells[i]==="guard")});
      }
    }
    log.push({way,step:g.step,shots});
    for (const shot of shots) if (!shot.blocked) g.players[1-shot.side].cells[shot.to]=null;
  }
}
export function power(p: Army, r: number, visible: boolean, active = !visible || !!p.activated?.[r]) {
  return ways.reduce((total,c)=>{
    const i=r*5+c;
    return total + (visible && !p.open[i] ? 0 : unitPoints(p,i,active));
  },0);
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
   * planning: beide stellen verdeckt auf; danach öffnen die vorderen Felder.
   * tactics: Taktikpause, beide ziehen gleichzeitig; danach öffnen die hinteren Felder.
   * result: Partie ausgewertet, die Serie läuft weiter; finished: Serie entschieden.
   */
  phase: "planning" | "tactics" | "result" | "finished";
  /**
   * Beide Seiten in der Reihenfolge von order. In der Sicht eines Handys sind
   * fremde verdeckte Felder null, fremde Prioritäten leer und fremde
   * Bewegungen auf den Ausgangswert gesetzt.
   */
  round: Round;
  /** Je Seite und Feld der Aufdeckschritt (0–9), -1 solange verdeckt: Die Handys spielen das Aufdecken Weg für Weg ab. */
  openedAt: number[][];
  /** Meldungen (Spion, Späher) je Aufdeckschritt. */
  reports: string[][];
  /** Wer in der laufenden Phase fertig ist (Aufstellung, Taktikzug, nächste Partie). */
  ready: boolean[];
  /** Prioritäten beider Seiten nach den vorderen Feldern; während der Taktikpause öffentlich. */
  publicPriorities: number[][];
  /** Private simultaneous orders, discarded before revelation. */
  jumps?: (number | null)[];
  /** Wertung der zuletzt beendeten Partie. */
  outcome: Outcome | null;
  seriesWinner: string | null;
}

function freshRound(): Pick<WegeGame, "round" | "openedAt" | "reports" | "ready" | "publicPriorities" | "outcome"> {
  return {
    round: { players: [emptyArmy(), emptyArmy()], step: -1, events: [] },
    openedAt: [indices.map(() => -1), indices.map(() => -1)],
    reports: [],
    ready: [false, false],
    publicPriorities: [],
    outcome: null,
  };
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
    ...freshRound(),
    seriesWinner: null,
  };
}

function sideOf(game: WegeGame, playerId: string): Side {
  const side = game.order.indexOf(playerId);
  if (side < 0) throw new Error("Du spielst in dieser Partie nicht mit.");
  return side as Side;
}

/** Eine Anfrage für eine frühere Partie ändert nichts mehr. */
function isStale(game: WegeGame, number: unknown) {
  if (!Number.isInteger(number)) throw new Error("Unbekannte Partie.");
  if ((number as number) > game.number) throw new Error("Diese Partie hat noch nicht begonnen.");
  return (number as number) < game.number;
}

export function isValidArmy(cells: unknown): cells is (Piece | null)[] {
  if (!Array.isArray(cells) || cells.length !== 25) return false;
  if (!cells.every((value) => value === null || types.includes(value as Piece))) return false;
  return types.every(k => specialists.includes(k) || cells.filter(v => v === k).length === pieces[k].count)
    && validRoster(cells.filter((k): k is Piece => specialists.includes(k)));
}

export function isValidPriorities(priorities: unknown): priorities is number[] {
  return Array.isArray(priorities) && priorities.length === ways.length
    && ways.every((r) => priorities.filter((value) => value === r + 1).length === 1);
}

/** Deckt bis einschließlich Schritt `last` auf und merkt, wann welches Feld aufging. */
function revealThrough(game: WegeGame, last: number) {
  while (game.round.step < last) {
    const before = game.round.players.map((p) => p.open.slice());
    reveal(game.round);
    game.round.players.forEach((p, side) => p.open.forEach((open, i) => {
      if (open && !before[side][i]) game.openedAt[side][i] = game.round.step;
    }));
    game.reports[game.round.step] = game.round.events.slice();
  }
}

/** Legt die eigene Armee und die Prioritäten verdeckt fest. Sobald beide fertig sind, öffnen die vorderen Felder. */
export function placeWege(current: WegeGame, playerId: string, number: unknown, cells: unknown, priorities: unknown): WegeGame {
  const side = sideOf(current, playerId);
  if (isStale(current, number)) return current;
  if (current.phase !== "planning") throw new Error("Die Aufstellung ist bereits abgeschlossen.");
  if (current.ready[side]) throw new Error("Deine Aufstellung ist bereits verdeckt.");
  if (!isValidArmy(cells)) throw new Error(`Stelle alle ${FIGURES} Figuren auf: 6 Ritter, 3 adlige Ritter, Spion, Späher, beide Attrappen und 4 verschiedene Spezialfiguren.`);
  const roster = cells.filter((k): k is Piece => k !== null && specialists.includes(k));
  if (!validRoster(roster,current.round.players[side].previous)) throw new Error("Höchstens zwei Spezialfiguren austauschen.");
  if (!isValidPriorities(priorities)) throw new Error("Vergib jede Priorität von 1 bis 5 genau einmal.");
  const game = structuredClone(current);
  game.round.players[side] = { ...current.round.players[side], roster, cells: [...cells], priorities: [...priorities] };
  game.ready[side] = true;
  if (!game.ready.every(Boolean)) return game;
  revealThrough(game, ways.length - 1);
  game.publicPriorities = game.round.players.map((p) => p.priorities.slice());
  game.ready = [false, false];
  game.phase = "tactics";
  return game;
}

function tacticSide(current: WegeGame, playerId: string, number: unknown) {
  const side = sideOf(current, playerId);
  if (isStale(current, number)) return null;
  if (current.phase !== "tactics") throw new Error("Bewegt wird in der Taktikpause.");
  if (current.ready[side]) throw new Error("Dein Taktikzug ist abgeschlossen.");
  return side;
}

const isIndex = (value: unknown, size: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < size;

/** Bewegt eine eigene verdeckte Figur auf ein freies Feld oder tauscht mit einer Figur auf einem anderen Weg. */
export function moveWegeFigure(current: WegeGame, playerId: string, number: unknown, from: unknown, to: unknown): WegeGame {
  const side = tacticSide(current, playerId, number);
  if (side === null) return current;
  const own = current.round.players[side];
  if (!isIndex(from, 25) || !isIndex(to, 25) || !canMoveTo(own, from, to)) {
    throw new Error(own.moves > 0
      ? "Bewege eine eigene verdeckte Figur auf ein eigenes verdecktes Feld. Je Weg darf nur eine Figur bewegt werden, jede Figur nur einmal."
      : "Du hast beide Bewegungen schon genutzt.");
  }
  const game = structuredClone(current);
  moveFigure(game.round.players[side], from, to);
  return game;
}

/** Tauscht einmal je Partie die Prioritäten zweier eigener Wege. */
export function swapWegePriority(current: WegeGame, playerId: string, number: unknown, a: unknown, b: unknown): WegeGame {
  const side = tacticSide(current, playerId, number);
  if (side === null) return current;
  const own = current.round.players[side];
  if (!own.prioritySwap) throw new Error("Du hast deinen Prioritätentausch schon genutzt.");
  if (!isIndex(a, 5) || !isIndex(b, 5) || a === b) throw new Error("Wähle zwei verschiedene Wege.");
  const game = structuredClone(current);
  swapPriority(game.round.players[side], a, b);
  return game;
}

/** Schließt den eigenen Taktikzug ab. Sobald beide fertig sind, öffnen die hinteren Felder und die Partie wird gewertet. */
export function finishWegeTactic(current: WegeGame, playerId: string, number: unknown, jump?: unknown): WegeGame {
  const side = sideOf(current, playerId);
  if (isStale(current, number)) return current;
  if (current.phase === "result" || current.phase === "finished") return current;
  if (current.phase !== "tactics") throw new Error("Der Taktikzug folgt nach den vorderen Feldern.");
  if (current.ready[side]) return current;
  const game = structuredClone(current);
  if (jump != null) {
    if (typeof jump !== "number" || !jumpTargets(game.round.players[side]).includes(jump)) throw new Error("Ungültiges Sprungziel.");
    (game.jumps ??= [null,null])[side] = jump;
  }
  game.ready[side] = true;
  if (!game.ready.every(Boolean)) return game;
  game.jumps?.forEach((to,s) => { if (to !== null) jumpSpringer(game.round.players[s],to); });
  delete game.jumps;
  revealThrough(game, STEPS - 1);
  game.ready = [false, false];
  const outcome = result(game.round);
  game.outcome = outcome;
  if (outcome.winner !== null) game.wins[outcome.winner] += 1;
  const champion = game.wins.findIndex((wins) => wins >= winsNeeded(game.format));
  if (champion >= 0) {
    game.phase = "finished";
    game.seriesWinner = game.order[champion];
  } else game.phase = "result";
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
  const fresh = freshRound();
  if (game.format > 1) fresh.round.players.forEach((p,s) => {
    const prior = game.round.players[s].roster ?? defaultSpecials;
    p.previous = [...new Set([...prior.filter(k => specialists.includes(k)), ...defaultSpecials])].slice(0,4);
  });
  return { ...game, ...fresh, number: game.number + 1, phase: "planning" };
}

/**
 * Sicht eines Handys: fremde Felder erst nach dem Aufdecken, fremde Prioritäten
 * erst in der Taktikpause (im Stand nach den vorderen Feldern), fremde
 * Bewegungen und der fremde Prioritätentausch erst nach der Partie.
 */
export function publicWege(game: WegeGame, viewerId: string): WegeGame {
  const view = structuredClone(game);
  delete view.jumps;
  const over = view.phase === "result" || view.phase === "finished";
  view.order.forEach((id, side) => {
    if (id === viewerId || over) return;
    const army = view.round.players[side];
    view.round.players[side] = {
      ...emptyArmy(),
      cells: army.cells.map((value, i) => (army.open[i] ? disguise(value) : null)),
      open: army.open,
      activated: army.activated,
      priorities: [],
    };
    view.openedAt[side] = view.openedAt[side].map((step, i) => (army.open[i] ? step : -1));
  });
  if (!over) for (const event of view.round.resolutions ?? []) {
    for (const shot of event.shots) if (view.order[1-shot.side] !== viewerId) shot.victim = disguise(shot.victim);
  }
  if (view.phase !== "tactics") view.publicPriorities = [];
  return view;
}

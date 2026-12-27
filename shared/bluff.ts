import { shuffled } from "./quiz";
import type { QuizChoiceQuestion, QuizQuestion } from "./quizPack/types";

export const BLUFF_LENGTHS = [3, 6, 9] as const;
export type BluffLength = typeof BLUFF_LENGTHS[number];
export const BLUFF_DEFAULT_LENGTH: BluffLength = 6;
export const BLUFF_LIMIT = 80;
export const BLUFF_POINTS = { right: 2, fooled: 1 };

export function isBluffLength(value: unknown): value is BluffLength {
  return BLUFF_LENGTHS.includes(value as BluffLength);
}

type Question = Pick<QuizQuestion, "id" | "category" | "text" | "url" | "source"> & { solution: string };
export interface BluffGame {
  order: string[];
  names: Record<string, string>;
  length: BluffLength;
  rounds: Question[];
  index: number;
  phase: "write" | "vote" | "reveal" | "finished";
  /** Wer mit der aktuellen Phase fertig ist. Die Reihenfolge verrät keine Abgabezeiten. */
  ready: string[];
  answers: Record<string, string>;
  choices: string[];
  votes: Record<string, number | null>;
  gains: Record<string, number>;
  scores: Record<string, number>;
  winners: string[];
}

/** Nur Fragen, die auch ohne die vorgegebenen vier Antworten eindeutig sind. */
function openQuestion(q: QuizQuestion): q is QuizChoiceQuestion {
  if (q.kind !== "choice" || q.clues || q.answers[0].length > BLUFF_LIMIT) return false;
  if (q.source === "wikidata") return /^wd-(hauptstadt|land|stadt|buch|regie|gemaelde|oper|album|element)-/.test(q.id);
  return q.source === "trivia-api" && !/\b(dies\w*|davon|folgend\w*|nicht|kein\w*|oder|hier|genannt\w*)\b/i.test(q.text);
}

function drawQuestions(pack: readonly QuizQuestion[], length: number, seen: Set<string>, random: () => number) {
  // Verschiedene Quellen können dieselbe Frage stellen. Bei abweichenden Lösungen entfällt sie ganz.
  const unique = new Map<string, QuizChoiceQuestion | null>(), used = new Set<string>();
  for (const q of pack) {
    if (!openQuestion(q)) continue;
    if (seen.has(q.id)) used.add(q.text);
    const previous = unique.get(q.text);
    if (previous === undefined) unique.set(q.text, q);
    else if (previous?.answers[0] !== q.answers[0]) unique.set(q.text, null);
  }
  const pool = shuffled([...unique.values()].filter(q => q !== null), random);
  const rounds: Question[] = [], categories = new Set<string>();
  for (let i = 0; i < length; i++) {
    // Erst neue Fragen, möglichst aus einer noch nicht gespielten Kategorie.
    const fresh = pool.filter(q => !used.has(q.text));
    const available = fresh.length ? fresh : pool;
    const q = available.find(item => !categories.has(item.category)) ?? available[0];
    if (!q) throw new Error("Es gibt zu wenige Fragen für diese Partie.");
    const { id, category, text, url, source, answers } = q;
    rounds.push({ id, category, text, url, source, solution: answers[0] });
    categories.add(category);
    pool.splice(pool.indexOf(q), 1);
  }
  return rounds;
}

function resetRound(order: string[]) {
  return {
    phase: "write" as const, ready: [], choices: [],
    answers: Object.fromEntries(order.map(id => [id, ""])),
    votes: Object.fromEntries(order.map(id => [id, null])),
    gains: Object.fromEntries(order.map(id => [id, 0]))
  };
}

export function createBluffGame(players: { id: string; name: string }[], length: BluffLength, pack: readonly QuizQuestion[],
  seen: readonly string[] = [], random = Math.random): BluffGame {
  const order = players.map(p => p.id);
  if (order.length < 2 || order.length > 6 || new Set(order).size !== order.length) throw new Error("Bluffbande braucht zwei bis sechs Personen.");
  if (!isBluffLength(length)) throw new Error("Wähle 3, 6 oder 9 Runden.");
  return {
    order, names: Object.fromEntries(players.map(p => [p.id, p.name])), length,
    rounds: drawQuestions(pack, length, new Set(seen), random), index: 0,
    ...resetRound(order), scores: Object.fromEntries(order.map(id => [id, 0])), winners: []
  };
}

function clean(text: string) {
  return text.normalize("NFKC").replace(/[\p{Cf}\p{Cc}]/gu, " ").replace(/\s+/gu, " ").trim();
}

const key = (text: string) => clean(text).toLocaleLowerCase("de").replace(/[.!?…\s]+$/u, "");
export function bluffChoice(game: BluffGame, id: string) {
  const own = key(game.answers[id]);
  return game.choices.findIndex(text => key(text) === own);
}

function checkTurn(game: BluffGame, id: string, index: unknown, phase: BluffGame["phase"]) {
  if (!game.order.includes(id)) throw new Error("Du spielst in dieser Partie nicht mit.");
  if (game.index !== index || game.phase !== phase) throw new Error("Diese Aktion passt nicht zur aktuellen Spielphase.");
  if (phase !== "reveal" && game.ready.includes(id)) throw new Error("Deine Wahl steht bereits fest.");
}

/** Gleiche Bluffs teilen sich eine Tafel. Wer die Lösung selbst geschrieben hat, muss nicht auf sich tippen. */
function beginVote(game: BluffGame, random: () => number) {
  const solution = game.rounds[game.index].solution;
  const choices = new Map([[key(solution), solution]]);
  for (const id of game.order) {
    const text = game.answers[id];
    if (!choices.has(key(text))) choices.set(key(text), text);
  }
  game.choices = shuffled([...choices.values()], random);
  game.phase = "vote";
  game.ready = game.order.filter(id => key(game.answers[id]) === key(solution));
  if (game.ready.length === game.order.length) resolve(game);
}

export function writeBluff(current: BluffGame, id: string, index: unknown, value: unknown, random = Math.random) {
  checkTurn(current, id, index, "write");
  const text = typeof value === "string" && value.length <= BLUFF_LIMIT ? clean(value) : "";
  if (text.length > BLUFF_LIMIT || !/[\p{L}\p{N}]/u.test(text)) throw new Error(`Schreibe eine Antwort mit Buchstaben oder Zahlen und höchstens ${BLUFF_LIMIT} Zeichen.`);
  const game = structuredClone(current);
  game.answers[id] = text;
  game.ready = game.order.filter(player => game.answers[player]);
  if (game.ready.length === game.order.length) beginVote(game, random);
  return game;
}

function resolve(game: BluffGame) {
  const right = game.choices.indexOf(game.rounds[game.index].solution);
  for (const id of game.order) {
    const own = bluffChoice(game, id);
    const correct = own === right || game.votes[id] === right;
    const fooled = own === right ? 0 : game.order.filter(voter => game.votes[voter] === own).length;
    game.gains[id] = (correct ? BLUFF_POINTS.right : 0) + fooled * BLUFF_POINTS.fooled;
    game.scores[id] += game.gains[id];
  }
  game.phase = "reveal";
}

export function voteBluff(current: BluffGame, id: string, index: unknown, choice: unknown) {
  checkTurn(current, id, index, "vote");
  if (typeof choice !== "number" || !Number.isInteger(choice) || !current.choices[choice]) throw new Error("Wähle eine der Antworten.");
  if (choice === bluffChoice(current, id)) throw new Error("Du kannst nicht auf deine eigene Antwort tippen.");
  const game = structuredClone(current);
  game.votes[id] = choice;
  game.ready = game.order.filter(player => player === id || current.ready.includes(player));
  if (game.ready.length === game.order.length) resolve(game);
  return game;
}

export function nextBluff(current: BluffGame, id: string, index: unknown) {
  checkTurn(current, id, index, "reveal");
  if (current.index + 1 < current.length) return { ...current, ...resetRound(current.order), index: current.index + 1 };
  const top = Math.max(...Object.values(current.scores));
  return { ...current, phase: "finished" as const, winners: current.order.filter(player => current.scores[player] === top) };
}

/** Bis zur Auflösung gibt es nur die eigene Zuordnung und den eigenen Tipp. Auch der Host bekommt diese Sicht. */
export function publicBluff(game: BluffGame, viewer: string): BluffGame {
  const view = structuredClone({ ...game, rounds: game.rounds.slice(0, game.index + 1) });
  if (view.phase === "write" || view.phase === "vote") {
    Object.assign(view.rounds[view.index], { id: "", solution: "", url: "" });
    for (const id of view.order) if (id !== viewer) {
      view.answers[id] = "";
      view.votes[id] = null;
    }
  }
  return view;
}

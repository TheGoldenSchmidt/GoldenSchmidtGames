/**
 * Goldwissen, das Quiz: Alle beantworten gleichzeitig und verdeckt dieselbe Frage auf dem eigenen Handy.
 * Die Fragen kommen aus einem geprüften Paket (`quizPack/`), das nur der Raumkern lädt.
 */
import type { QuizCategory, QuizQuestion, QuizSource } from "./quizPack/types";

export const QUIZ_LENGTHS = [8, 12, 16] as const;
export type QuizLength = (typeof QUIZ_LENGTHS)[number];
export const QUIZ_DEFAULT_LENGTH: QuizLength = 12;
/** Was gefragt wird; „beides“ mischt einzelne Logikrätsel unter die Wissensfragen. */
export const QUIZ_TOPICS = ["wissen", "logik", "beides"] as const;
export type QuizTopics = (typeof QUIZ_TOPICS)[number];
export const QUIZ_DEFAULT_TOPICS: QuizTopics = "wissen";
/** Bei „beides“ kommen so viele Rätsel; der Rest sind Wissensfragen. */
export const QUIZ_MIXED_LOGIC: Record<QuizLength, number> = { 8: 2, 12: 2, 16: 3 };
/** Richtige Auswahl und nächste Schätzung zählen gleich viel; ein Volltreffer beim Schätzen bringt einen Punkt mehr. */
export const QUIZ_POINTS = { choice: 2, nearest: 2, exact: 3, second: 1 } as const;
/** Ab so vielen Schätzungen zählt auch die zweitnächste. */
export const QUIZ_SECOND_FROM = 3;
export const QUIZ_ESTIMATE_LIMIT = 1e12;

export interface QuizRound {
  /** Bis zur Auflösung leer: Die ID kann die Lösung verraten. */
  id: string;
  kind: "choice" | "estimate";
  category: QuizCategory;
  text: string;
  /** Angaben und Hinweise eines Logikrätsels. */
  clues?: string[];
  /** Vier gemischte Antworten, beim Schätzen leer. */
  answers: string[];
  unit: string;
  /** Stelle der richtigen Antwort oder gesuchte Zahl; bis zur Auflösung null. */
  solution: number | null;
  source: QuizSource;
  /** Beleg zum Nachlesen, bis zur Auflösung leer. */
  url: string;
}

export interface QuizGame {
  order: string[];
  names: Record<string, string>;
  /** Anzahl der Fragen; in der Sicht eines Handys enthält `rounds` nur die bisherigen. */
  length: number;
  rounds: QuizRound[];
  index: number;
  phase: "question" | "reveal" | "finished";
  /** Antworten auf die laufende Frage; fremde bleiben bis zur Auflösung null. */
  answers: Record<string, number | null>;
  answered: Record<string, boolean>;
  /** Punkte je Frage und Person, sobald die Frage aufgelöst ist. */
  points: Array<Record<string, number>>;
  scores: Record<string, number>;
  /** Gemeldete Fragen (IDs), zum Weitergeben nach der Partie. */
  reported: string[];
  winners: string[];
}

export function isQuizLength(value: unknown): value is QuizLength {
  return QUIZ_LENGTHS.includes(value as QuizLength);
}

export function isQuizTopics(value: unknown): value is QuizTopics {
  return QUIZ_TOPICS.includes(value as QuizTopics);
}

export function shuffled<T>(entries: readonly T[], random: () => number): T[] {
  const result = [...entries];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Satzmuster einer Frage („wd-hauptstadt“); übersetzte Fragen sind jede für sich ein eigenes Muster. */
const template = (question: QuizQuestion) => question.source === "trivia-api" ? "" : question.id.split("-")[1];
const isLogic = (question: QuizQuestion) => question.category === "Logik";

/** Art jeder Frage der Partie: Wissensfragen mit jeder dritten zum Schätzen, Rätsel gleichmäßig auf Auswahlplätze verteilt. */
export function quizSlots(length: QuizLength, topics: QuizTopics): Array<"choice" | "estimate" | "logic"> {
  if (topics === "logik") return Array.from({ length }, () => "logic");
  const slots = Array.from({ length }, (_, slot): "choice" | "estimate" | "logic" => slot % 3 === 2 ? "estimate" : "choice");
  const puzzles = topics === "beides" ? QUIZ_MIXED_LOGIC[length] : 0;
  for (let n = 1; n <= puzzles; n++) {
    const slot = Math.floor(n * length / puzzles) - 1;
    slots[slots[slot] === "estimate" ? slot - 1 : slot] = "logic";
  }
  return slots;
}

/**
 * Zieht eine abwechslungsreiche Folge nach `quizSlots`: Wissensfragen abwechselnd aus beiden Quellen, dabei möglichst
 * wenig wiederholte Kategorien, Satzmuster und Rätselarten. Wissen und Logik ersetzen einander nie. Bekannte Fragen kommen erst dran, wenn neue fehlen.
 */
export function drawQuiz(pack: readonly QuizQuestion[], length: QuizLength, seen: ReadonlySet<string>, random: () => number, topics: QuizTopics = QUIZ_DEFAULT_TOPICS): QuizQuestion[] {
  const pool = shuffled(pack, random), used = new Set<string>();
  const categories = new Map<string, number>(), templates = new Map<string, number>();
  let choices = 0;
  return quizSlots(length, topics).map(kind => {
    const source = kind === "choice" && choices++ % 2 ? "wikidata" : "trivia-api";
    let best: QuizQuestion | undefined, bestCost = Infinity;
    for (const question of pool) {
      if (used.has(question.id) || isLogic(question) !== (kind === "logic")) continue;
      const cost = (kind === "logic" || question.kind === kind ? 0 : 1000) + (seen.has(question.id) ? 100 : 0) + (kind === "choice" && question.source !== source ? 10 : 0)
        + 2 * (categories.get(question.category) ?? 0) + 3 * (templates.get(template(question)) ?? 0);
      if (cost < bestCost) { best = question; bestCost = cost; }
    }
    if (!best) throw new Error("Das Fragenpaket enthält zu wenige Fragen.");
    used.add(best.id);
    categories.set(best.category, (categories.get(best.category) ?? 0) + 1);
    if (template(best)) templates.set(template(best), (templates.get(template(best)) ?? 0) + 1);
    return best;
  });
}

export function createQuizGame(players: { id: string; name: string }[], length: QuizLength, pack: readonly QuizQuestion[], seen: readonly string[] = [], random: () => number = Math.random, topics: QuizTopics = QUIZ_DEFAULT_TOPICS): QuizGame {
  if (players.length < 2 || players.length > 6) throw new Error("Das Quiz braucht zwei bis sechs Personen.");
  if (!isQuizLength(length)) throw new Error("Unbekannte Anzahl an Fragen.");
  if (!isQuizTopics(topics)) throw new Error("Unbekannte Fragenart.");
  const order = players.map(player => player.id);
  const rounds = drawQuiz(pack, length, new Set(seen), random, topics).map((question): QuizRound => {
    const { id, kind, category, text, source, url } = question;
    if (question.kind === "estimate") return { id, kind, category, text, answers: [], unit: question.unit, solution: question.solution, source, url };
    const answers = shuffled(question.answers, random);
    return { id, kind, category, text, ...(question.clues ? { clues: question.clues } : {}), answers, unit: "", solution: answers.indexOf(question.answers[0]), source, url };
  });
  return { order, names: Object.fromEntries(players.map(player => [player.id, player.name])), length, rounds, index: 0, phase: "question",
    answers: Object.fromEntries(order.map(id => [id, null])), answered: Object.fromEntries(order.map(id => [id, false])),
    points: [], scores: Object.fromEntries(order.map(id => [id, 0])), reported: [], winners: [] };
}

function member(game: QuizGame, playerId: string) {
  if (!game.order.includes(playerId)) throw new Error("Du spielst in dieser Partie nicht mit.");
}

/** Punkte für eine aufgelöste Frage. Gleich gute Antworten bringen gleich viele Punkte. */
export function quizPoints(round: Pick<QuizRound, "kind" | "solution">, answers: Record<string, number | null>): Record<string, number> {
  const given = Object.entries(answers).filter((entry): entry is [string, number] => entry[1] !== null);
  const points = Object.fromEntries(Object.keys(answers).map(id => [id, 0]));
  if (round.solution === null) return points;
  if (round.kind === "choice") {
    for (const [id, value] of given) if (value === round.solution) points[id] = QUIZ_POINTS.choice;
    return points;
  }
  const solution = round.solution, off = (value: number) => Math.abs(value - solution);
  const distances = [...new Set(given.map(([, value]) => off(value)))].sort((a, b) => a - b);
  // Zwei gleich nahe Schätzungen belegen die ersten beiden Plätze; dann gibt es keine zweitnächste.
  const second = given.length >= QUIZ_SECOND_FROM && given.filter(([, value]) => off(value) === distances[0]).length === 1 ? distances[1] : undefined;
  for (const [id, value] of given) {
    if (off(value) === distances[0]) points[id] = off(value) === 0 ? QUIZ_POINTS.exact : QUIZ_POINTS.nearest;
    else if (off(value) === second) points[id] = QUIZ_POINTS.second;
  }
  return points;
}

function resolve(game: QuizGame) {
  const points = quizPoints(game.rounds[game.index], game.answers);
  game.phase = "reveal";
  game.points.push(points);
  for (const id of game.order) game.scores[id] += points[id];
}

/** Legt die eigene Antwort fest. Mit der letzten Antwort löst sich die Frage auf. */
export function answerQuiz(current: QuizGame, playerId: string, index: unknown, value: unknown): QuizGame {
  member(current, playerId);
  if (index !== current.index || current.phase !== "question") throw new Error("Diese Frage ist schon aufgelöst.");
  if (current.answered[playerId]) throw new Error("Deine Antwort steht bereits fest.");
  const round = current.rounds[current.index];
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > (round.kind === "choice" ? round.answers.length - 1 : QUIZ_ESTIMATE_LIMIT)) {
    throw new Error(round.kind === "choice" ? "Wähle eine der vier Antworten." : "Gib eine ganze Zahl ein.");
  }
  const game = structuredClone(current);
  game.answers[playerId] = value as number;
  game.answered[playerId] = true;
  if (game.order.every(id => game.answered[id])) resolve(game);
  return game;
}

/** Der Host löst auf, ohne auf fehlende Antworten zu warten. Eine schon erledigte Anfrage ändert nichts. */
export function revealQuiz(current: QuizGame, playerId: string, index: unknown): QuizGame {
  member(current, playerId);
  if (!Number.isInteger(index) || (index as number) > current.index) throw new Error("Unbekannte Frage.");
  if (index !== current.index || current.phase !== "question") return current;
  if (!current.order.some(id => current.answered[id])) throw new Error("Es hat noch niemand geantwortet.");
  const game = structuredClone(current);
  resolve(game);
  return game;
}

/** Weiter zur nächsten Frage oder zum Ergebnis. Eine schon erledigte Anfrage ändert nichts. */
export function nextQuiz(current: QuizGame, playerId: string, index: unknown): QuizGame {
  member(current, playerId);
  if (!Number.isInteger(index) || (index as number) > current.index) throw new Error("Unbekannte Frage.");
  if (index !== current.index || current.phase === "finished") return current;
  if (current.phase !== "reveal") throw new Error("Löst zuerst die Frage auf.");
  const game = structuredClone(current);
  if (game.index + 1 >= game.length) {
    game.phase = "finished";
    const top = Math.max(...Object.values(game.scores));
    game.winners = game.order.filter(id => game.scores[id] === top);
    return game;
  }
  game.index += 1;
  game.phase = "question";
  for (const id of game.order) { game.answers[id] = null; game.answered[id] = false; }
  return game;
}

/** Meldet eine aufgelöste Frage als falsch oder unklar. Die Punkte bleiben. */
export function reportQuiz(current: QuizGame, playerId: string, index: unknown): QuizGame {
  member(current, playerId);
  if (!Number.isInteger(index) || (index as number) < 0 || (index as number) >= current.points.length) throw new Error("Melde eine Frage erst nach der Auflösung.");
  const id = current.rounds[index as number].id;
  if (current.reported.includes(id)) return current;
  const game = structuredClone(current);
  game.reported.push(id);
  return game;
}

/** Sicht eines Handys: keine künftigen Fragen, vor der Auflösung weder Lösung noch fremde Antworten. */
export function publicQuiz(game: QuizGame, viewerId: string): QuizGame {
  const view = structuredClone({ ...game, rounds: game.rounds.slice(0, game.index + 1) });
  if (view.phase !== "question") return view;
  Object.assign(view.rounds[view.index], { id: "", solution: null, url: "" });
  for (const id of view.order) if (id !== viewerId) view.answers[id] = null;
  return view;
}

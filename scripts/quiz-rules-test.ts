import assert from "node:assert/strict";
import { answerQuiz, createQuizGame, drawQuiz, nextQuiz, publicQuiz, QUIZ_LENGTHS, QUIZ_MIXED_LOGIC, quizPoints, quizSlots, reportQuiz, revealQuiz, type QuizGame } from "../shared/quiz";
import { QUIZ_PACK } from "../shared/quizPack";
import { QUIZ_CATEGORIES, type QuizQuestion } from "../shared/quizPack/types";
import { solve } from "./quiz/logik-loeser";

/** Goldwissen: Paketprüfung, Ziehung, Wertung, verdeckte Sicht. Fehlermeldungen nennen nur Fragen-IDs, nie den Wortlaut. */
function seeded(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Das ausgelieferte Paket ist vollständig und in sich stimmig.
{
  const bad = (rule: string, wrong: (question: QuizQuestion) => boolean) => assert.deepEqual(QUIZ_PACK.filter(wrong).map(question => question.id), [], rule);
  assert.ok(QUIZ_PACK.length >= 1000, "Das Paket enthält mindestens 1000 Fragen");
  assert.equal(new Set(QUIZ_PACK.map(question => question.id)).size, QUIZ_PACK.length, "Jede ID kommt einmal vor");
  bad("Text, Kategorie und Beleg sind gesetzt", q => !q.text.endsWith("?") && !/[?.“]$/.test(q.text) || !QUIZ_CATEGORIES.includes(q.category) || !/^https?:\/\/[^\s#]+$/.test(q.url));
  bad("Texte passen auf ein kleines Handy", q => q.text.length > 170 || q.kind === "choice" && q.answers.some(answer => answer.length > 80));
  bad("Keine Reste von Kennungen oder Trennzeichen", q => /\bQ\d{3,}\b|\||undefined|null|NaN/.test(q.text + (q.kind === "choice" ? q.answers.join(" ") : "")));
  bad("Auswahlfragen haben vier verschiedene Antworten", q => q.kind === "choice" && (q.answers.length !== 4 || new Set(q.answers.map(answer => answer.trim().toLowerCase())).size !== 4 || q.answers.some(answer => !answer.trim())));
  bad("Schätzfragen haben eine ganze, eintippbare Lösung", q => q.kind === "estimate" && (!Number.isSafeInteger(q.solution) || q.solution <= 0 || q.solution > 999_999_999));
  bad("Die Quelle passt zur ID", q => q.id.startsWith("wd-") !== (q.source === "wikidata") || q.id.startsWith("tt-") !== (q.source === "trivia-api") || q.id.startsWith("lg-") !== (q.source === "udgam"));
  // Gleicher Fragetext darf nie zu zwei verschiedenen Lösungen führen; Vergleichsfragen unterscheiden sich durch ihre Antworten.
  const solutions = new Map<string, string>(), clash: string[] = [];
  for (const q of QUIZ_PACK) {
    const key = q.kind === "choice" ? `${q.text}|${q.clues?.join("|") ?? ""}|${[...q.answers].sort().join("|")}` : q.text, solution = String(q.kind === "choice" ? q.answers[0] : q.solution);
    if (solutions.has(key) && solutions.get(key) !== solution) clash.push(q.id);
    solutions.set(key, solution);
  }
  assert.deepEqual(clash, [], "Keine widersprüchlichen Fragen");
  // Jedes Logikrätsel wird aus seinem deutschen Wortlaut neu gelöst: genau eine Lösung, und die steht als richtig im Paket.
  const puzzles = QUIZ_PACK.filter(q => q.category === "Logik");
  bad("Logikrätsel sind Auswahlfragen mit Angaben, alle anderen haben keine", q => (q.source === "udgam") !== (q.category === "Logik") || (q.kind === "choice" && !!q.clues?.length) !== (q.category === "Logik"));
  bad("Angaben passen auf ein kleines Handy", q => q.kind === "choice" && !!q.clues && (q.clues.length > 12 || q.clues.some(clue => clue.length > 140)));
  bad("Der Löser bestätigt jedes Logikrätsel", q => { if (q.kind !== "choice" || q.category !== "Logik") return false; try { return solve(q) !== q.answers[0]; } catch { return true; } });
  assert.ok(puzzles.length >= 400 && new Set(puzzles.map(q => q.id.split("-")[1])).size >= 8, "Mindestens 400 Rätsel in acht Arten");
  for (const category of QUIZ_CATEGORIES) assert.ok(QUIZ_PACK.filter(q => q.category === category).length >= 15, `${category} hat genug Fragen`);
}

// Ziehung: richtige Mischung, keine Wiederholung, abwechslungsreich, bekannte Fragen zuletzt.
for (const length of QUIZ_LENGTHS) for (let seed = 1; seed <= 25; seed++) {
  const drawn = drawQuiz(QUIZ_PACK, length, new Set(), seeded(seed));
  assert.equal(new Set(drawn.map(q => q.id)).size, length);
  assert.deepEqual(drawn.map(q => q.kind), Array.from({ length }, (_, i) => i % 3 === 2 ? "estimate" : "choice"));
  assert.ok(new Set(drawn.map(q => q.category)).size >= 5, "Mindestens fünf Kategorien je Partie");
  assert.ok(drawn.some(q => q.source === "wikidata" && q.kind === "choice") && drawn.some(q => q.source === "trivia-api"), "Beide Quellen kommen vor");
}
// Fragenart: nur Wissen, nur Logik oder beides; Rätsel sind gleichmäßig verteilt und wechseln die Art.
for (const length of QUIZ_LENGTHS) for (let seed = 1; seed <= 25; seed++) {
  const logic = (topics: "wissen" | "logik" | "beides") => drawQuiz(QUIZ_PACK, length, new Set(), seeded(seed), topics).filter(q => q.category === "Logik");
  assert.equal(logic("wissen").length, 0);
  assert.equal(logic("beides").length, QUIZ_MIXED_LOGIC[length]);
  assert.equal(new Set(logic("beides").map(q => q.id.split("-")[1])).size, QUIZ_MIXED_LOGIC[length], "Gemischt kommt jede Rätselart höchstens einmal");
  const only = logic("logik");
  assert.equal(only.length, length);
  assert.equal(new Set(only.map(q => q.id.split("-")[1])).size, 8, "Eine Rätselpartie enthält alle acht Arten");
}
assert.deepEqual(quizSlots(8, "beides"), ["choice", "choice", "estimate", "logic", "choice", "estimate", "choice", "logic"]);
assert.equal(quizSlots(12, "beides").filter(slot => slot === "estimate").length, 4, "Rätsel verdrängen keine Schätzfragen");
{
  const first = drawQuiz(QUIZ_PACK, 16, new Set(), seeded(7)).map(q => q.id);
  const again = drawQuiz(QUIZ_PACK, 16, new Set(first), seeded(7)).map(q => q.id);
  assert.ok(again.every(id => !first.includes(id)), "Schon gespielte Fragen kommen nicht wieder, solange es neue gibt");
  const few = QUIZ_PACK.filter(q => q.kind === "choice").slice(0, 8);
  assert.equal(drawQuiz(few, 8, new Set(few.map(q => q.id)), seeded(1)).length, 8, "Ohne neue Fragen werden alte wieder benutzt");
  assert.throws(() => drawQuiz(few.slice(0, 5), 8, new Set(), seeded(1)), /zu wenige/);
}

// Wertung.
const choice = { kind: "choice", solution: 2 } as const, estimate = { kind: "estimate", solution: 1000 } as const;
assert.deepEqual(quizPoints(choice, { a: 2, b: 0, c: 2, d: null }), { a: 2, b: 0, c: 2, d: 0 });
assert.deepEqual(quizPoints(estimate, { a: 990, b: 1200 }), { a: 2, b: 0 }, "Zu zweit zählt nur die nächste Schätzung");
assert.deepEqual(quizPoints(estimate, { a: 1000, b: 1200 }), { a: 3, b: 0 }, "Volltreffer");
assert.deepEqual(quizPoints(estimate, { a: 990, b: 1200, c: 1100 }), { a: 2, b: 0, c: 1 }, "Ab drei Schätzungen zählt die zweitnächste");
assert.deepEqual(quizPoints(estimate, { a: 990, b: 1010, c: 1100 }), { a: 2, b: 2, c: 0 }, "Gleich nah: beide vorn, kein zweiter Platz");
assert.deepEqual(quizPoints(estimate, { a: 1000, b: 1100, c: 900, d: 5 }), { a: 3, b: 1, c: 1, d: 0 }, "Gleich nahe Zweite");
assert.deepEqual(quizPoints(estimate, { a: null, b: null }), { a: 0, b: 0 });

// Ablauf und Sicht eines Handys.
const players = [{ id: "a", name: "Anna" }, { id: "b", name: "Ben" }, { id: "c", name: "Cleo" }];
assert.throws(() => createQuizGame(players.slice(0, 1), 8, QUIZ_PACK), /zwei bis sechs/);
assert.throws(() => createQuizGame(players, 9 as 8, QUIZ_PACK), /Unbekannte Anzahl/);
assert.throws(() => createQuizGame(players, 8, QUIZ_PACK, [], Math.random, "raten" as "logik"), /Unbekannte Fragenart/);
assert.ok(createQuizGame(players, 8, QUIZ_PACK, [], seeded(5), "logik").rounds.every(round => round.clues?.length), "Angaben gelangen in die Partie");
{
  const start = createQuizGame(players, 8, QUIZ_PACK, [], seeded(3));
  for (const round of start.rounds.filter(entry => entry.kind === "choice")) {
    const original = QUIZ_PACK.find(q => q.id === round.id)!;
    assert.ok(original.kind === "choice" && round.answers[round.solution!] === original.answers[0], "Mischen erhält die richtige Antwort");
  }
  const places = new Set(Array.from({ length: 30 }, (_, seed) => createQuizGame(players, 8, QUIZ_PACK, [], seeded(seed)).rounds[0].solution));
  assert.equal(places.size, 4, "Die richtige Antwort steht an jeder Stelle");

  const right = start.rounds[0].solution!, wrong = (right + 1) % 4;
  assert.throws(() => answerQuiz(start, "x", 0, 0), /nicht mit/);
  for (const value of [-1, 4, 1.5, "1", null, NaN]) assert.throws(() => answerQuiz(start, "a", 0, value), /vier Antworten/);
  assert.throws(() => answerQuiz(start, "a", 1, 0), /schon aufgelöst/);
  assert.throws(() => revealQuiz(start, "a", 0), /noch niemand/);
  assert.throws(() => nextQuiz(start, "a", 0), /Löst zuerst/);
  let game: QuizGame = answerQuiz(start, "a", 0, right);
  assert.throws(() => answerQuiz(game, "a", 0, wrong), /steht bereits fest/);

  const ben = publicQuiz(game, "b"), secret = JSON.stringify(ben);
  assert.equal(ben.rounds.length, 1, "Künftige Fragen bleiben im Raumkern");
  assert.ok(game.rounds.every(round => !secret.includes(round.id)), "IDs könnten Lösungen verraten");
  assert.deepEqual([ben.rounds[0].solution, ben.rounds[0].url, ben.answers.a, ben.answered.a], [null, "", null, true]);
  assert.equal(publicQuiz(game, "a").answers.a, right, "Die eigene Antwort bleibt sichtbar");
  assert.equal(game.rounds[0].solution, right, "Die Sicht verändert den Spielstand nicht");
  assert.throws(() => reportQuiz(game, "b", 0), /nach der Auflösung/);

  game = answerQuiz(game, "b", 0, wrong);
  assert.equal(game.phase, "question");
  game = revealQuiz(game, "a", 0);
  assert.equal(game.phase, "reveal", "Der Host wartet nicht auf Cleo");
  assert.deepEqual(game.scores, { a: 2, b: 0, c: 0 });
  assert.equal(revealQuiz(game, "a", 0), game, "Doppeltes Auflösen zählt einmal");
  assert.throws(() => answerQuiz(game, "c", 0, right), /schon aufgelöst/);
  assert.equal(publicQuiz(game, "c").rounds[0].solution, right);
  assert.equal(publicQuiz(game, "c").answers.b, wrong);
  game = reportQuiz(game, "b", 0);
  assert.equal(reportQuiz(game, "c", 0), game, "Eine Frage wird einmal gemeldet");
  assert.deepEqual(game.reported, [game.rounds[0].id]);
  assert.deepEqual(game.scores, { a: 2, b: 0, c: 0 }, "Melden ändert keine Punkte");
  const second = nextQuiz(game, "a", 0);
  assert.deepEqual([second.index, second.phase, second.answers.a, second.answered.b], [1, "question", null, false]);
  assert.equal(nextQuiz(second, "a", 0), second, "Doppeltes Weiter überspringt keine Frage");
  game = second;
  while (game.phase !== "finished") {
    const round = game.rounds[game.index];
    if (round.kind === "estimate") assert.throws(() => answerQuiz(game, "a", game.index, 1e13), /ganze Zahl/);
    for (const { id } of players) game = answerQuiz(game, id, game.index, id === "c" ? round.kind === "choice" ? (round.solution! + 1) % 4 : 0 : round.solution);
    assert.equal(game.phase, "reveal", "Mit der letzten Antwort löst sich die Frage auf");
    game = nextQuiz(game, "a", game.index);
  }
  assert.equal(game.points.length, 8);
  assert.deepEqual(game.winners, ["a"]);
  assert.equal(game.scores.a, game.scores.b + 2);
  assert.equal(nextQuiz(game, "a", 7), game);
}

console.log(`Goldwissen erfolgreich: ${QUIZ_PACK.length} Fragen geprüft (Logikrätsel neu gelöst), Fragenart, Ziehung, Wertung, verdeckte Sicht, Ablauf, Meldungen`);

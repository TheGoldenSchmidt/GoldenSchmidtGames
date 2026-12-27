import assert from "node:assert/strict";
import { bluffChoice, BLUFF_LENGTHS, createBluffGame, nextBluff, publicBluff, voteBluff, writeBluff } from "../shared/bluff";
import { QUIZ_PACK } from "../shared/quizPack";
import type { QuizChoiceQuestion } from "../shared/quizPack/types";

const players = Array.from("abcdef", id => ({ id, name: id.toUpperCase() }));
const pack: QuizChoiceQuestion[] = Array.from({ length: 10 }, (_, i) => ({
  id: `tt-${i}`, text: `Testfrage ${i}?`, category: "Allgemeinwissen", url: "https://example.org",
  kind: "choice", source: "trivia-api", answers: ["Lösung", "A", "B", "C"]
}));
const start = createBluffGame(players, 3, pack);
assert.throws(() => createBluffGame(players.slice(0, 1), 3, pack), /zwei bis sechs/);
assert.throws(() => createBluffGame([...players, { id: "g", name: "G" }], 3, pack), /zwei bis sechs/);
assert.throws(() => createBluffGame(players, 4 as 3, pack), /Runden/);
assert.throws(() => createBluffGame(players, 3, pack.slice(0, 2)), /zu wenige/);
// Dieselbe Frage steht in zwei Quellen. Übereinstimmung zählt einmal, Widerspruch gar nicht.
const duplicate = { ...pack[0], id: "tt-kopie" };
const conflict = { ...pack[1], id: "tt-unklar", answers: ["Andere Lösung", "A", "B", "C"] };
assert.throws(() => createBluffGame(players, 3, [...pack.slice(0, 2), duplicate]), /zu wenige/);
const filtered = createBluffGame(players, 3, [...pack.slice(0, 5), duplicate, conflict], [duplicate.id]);
assert.deepEqual(filtered.rounds.map(q => q.id).sort(), ["tt-2", "tt-3", "tt-4"]);
for (const length of BLUFF_LENGTHS) {
  const first = createBluffGame(players, length, QUIZ_PACK, [], () => 0.3);
  assert.equal(first.rounds.length, length);
  assert.equal(new Set(first.rounds.map(q => q.category)).size, length);
  const seen = first.rounds.map(q => q.id);
  const second = createBluffGame(players, length, QUIZ_PACK, seen, () => 0.3);
  assert.ok(second.rounds.every(q => q.solution && q.url && !seen.includes(q.id)));
}

assert.throws(() => writeBluff(start, "x", 0, "Test"), /nicht mit/);
assert.throws(() => writeBluff(start, "a", 1, "Test"), /Spielphase/);
assert.throws(() => nextBluff(start, "a", 0), /Spielphase/);
for (const value of ["   ", "…", "x".repeat(81), "\u200b", 42, true, null, ["x"]]) {
  assert.throws(() => writeBluff(start, "a", 0, value), /Antwort/);
}

let game = writeBluff(start, "a", 0, "  Mein\n  Bluff  ");
assert.equal(start.answers.a, "");
assert.equal(publicBluff(game, "a").answers.a, "Mein Bluff");
assert.throws(() => writeBluff(game, "a", 0, "Änderung"), /bereits/);
const b = publicBluff(game, "b");
assert.equal(b.answers.a, "");
assert.deepEqual(b.ready, ["a"]);
assert.equal(b.rounds.length, 1);
assert.ok(!/Mein Bluff|Lösung|example.org|tt-/.test(JSON.stringify(b)));
for (const id of ["b", "c", "d", "e"]) game = writeBluff(game, id, 0, id);
assert.equal(game.phase, "write");
assert.throws(() => voteBluff(game, "a", 0, 0), /Spielphase/);
const last = (random: () => number) => writeBluff(game, "f", 0, "F", random);
assert.notDeepEqual(last(() => 0).choices, last(() => 0.99).choices);
game = last(() => 0.41);
assert.equal(game.phase, "vote");
assert.equal(game.choices.length, 7);
const own = bluffChoice(game, "a"), right = game.choices.indexOf("Lösung");
for (const value of [-1, 7, 0.5, "1", null, NaN]) assert.throws(() => voteBluff(game, "a", 0, value), /Wähle/);
assert.throws(() => voteBluff(game, "a", 0, own), /eigene/);
game = voteBluff(game, "a", 0, right);
assert.throws(() => voteBluff(game, "a", 0, right), /bereits/);
const voter = publicBluff(game, "b");
assert.deepEqual(voter.choices, game.choices);
assert.equal(voter.rounds[0].solution, "");
assert.equal(voter.votes.a, null);
assert.equal(voter.answers.a, "");
assert.equal(publicBluff(game, "a").votes.a, right);
for (const id of ["b", "c", "d", "e"]) game = voteBluff(game, id, 0, own);
assert.equal(game.phase, "vote");
assert.equal(game.scores.a, 0);
game = voteBluff(game, "f", 0, right);
assert.equal(game.phase, "reveal");
assert.deepEqual(game.scores, { a: 6, b: 0, c: 0, d: 0, e: 0, f: 2 });
assert.equal(publicBluff(game, "b").votes.a, right);
assert.throws(() => voteBluff(game, "f", 0, right), /Spielphase/);
game = nextBluff(game, "a", 0);
assert.deepEqual([game.index, game.choices, game.ready, game.votes.a, game.answers.a], [1, [], [], null, ""]);
assert.throws(() => nextBluff(game, "a", 0), /Spielphase/);
assert.throws(() => writeBluff(game, "a", 0, "Alt"), /Spielphase/);

// Gemeinsamer Bluff, exakte Lösung und eine Runde ohne Abstimmungsbedarf.
for (const id of game.order) game = writeBluff(game, id, 1, id === "a" ? "Gleich" : id === "b" ? " GLEICH! " : id === "c" ? "lösung." : id);
assert.equal(game.choices.length, 5);
assert.deepEqual(game.ready, ["c"]);
assert.throws(() => voteBluff(game, "c", 1, 0), /bereits/);
assert.throws(() => voteBluff(game, "b", 1, bluffChoice(game, "a")), /eigene/);
for (const id of ["a", "b", "d", "e", "f"]) game = voteBluff(game, id, 1, "ab".includes(id) ? game.choices.indexOf("Lösung") : bluffChoice(game, "a"));
assert.deepEqual(game.gains, { a: 5, b: 5, c: 2, d: 0, e: 0, f: 0 });
game = nextBluff(game, "a", 1);
for (const id of game.order) game = writeBluff(game, id, 2, "Lösung");
assert.equal(game.phase, "reveal");
assert.equal(game.choices.length, 1);
assert.deepEqual(nextBluff(game, "a", 2).winners, ["a"]);

let tie = createBluffGame(players.slice(0, 2), 3, pack);
for (let i = 0; i < 3; i++) {
  for (const id of tie.order) tie = writeBluff(tie, id, i, id);
  for (const id of tie.order) tie = voteBluff(tie, id, i, tie.choices.indexOf("Lösung"));
  tie = nextBluff(tie, "a", i);
}
assert.equal(tie.phase, "finished");
assert.deepEqual(tie.winners, ["a", "b"]);
assert.throws(() => nextBluff(tie, "a", 2), /Spielphase/);
console.log("Bluffbande erfolgreich: Verdeckung, 2–6 Personen, Selbsttipps, gleiche Antworten, Punkte, Gleichstand");

import assert from "node:assert/strict";
import {
  chooseReihenRps, continueReihen, createReihenGame, isValidReihenLines, placeReihenLines, publicReihen,
  reihenBudget, reihenLineWinner, reihenRpsWinner, revealReihenLine, type ReihenGame
} from "../shared/reihenSpiel";

const players = [{ id: "a", name: "Anna" }, { id: "b", name: "Ben" }];

assert.throws(() => createReihenGame([players[0]]), /genau zwei/);
assert.throws(() => createReihenGame([...players, { id: "c", name: "C" }]), /genau zwei/);
assert.equal(reihenLineWinner(5, 3), 0);
assert.equal(reihenLineWinner(2, 9), 1);
assert.equal(reihenLineWinner(4, 4), null);
assert.equal(reihenRpsWinner("Schere", "Papier"), 0);
assert.equal(reihenRpsWinner("Stein", "Schere"), 0);
assert.equal(reihenRpsWinner("Papier", "Stein"), 0);
assert.equal(reihenRpsWinner("Papier", "Schere"), 1);
assert.equal(reihenRpsWinner("Stein", "Stein"), null);

const exact = { min: 13, max: 13 };
assert.ok(isValidReihenLines([5, 5, 3], exact));
assert.ok(!isValidReihenLines([5, 5, 2], exact), "Alle Figuren müssen verteilt werden");
assert.ok(!isValidReihenLines([11, 2, 0], exact), "Höchstens zehn Figuren pro Linie");
assert.ok(!isValidReihenLines([5, 5, 3, 0], exact), "Genau drei Linien");
assert.ok(!isValidReihenLines([5.5, 4.5, 3], exact), "Nur ganze Figuren");
assert.ok(!isValidReihenLines([-1, 10, 4], exact), "Keine negativen Figuren");
assert.ok(!isValidReihenLines("5,5,3", exact));

// Stufe 1: gleichzeitige, verdeckte Aufstellung.
let game = createReihenGame(players, 1);
assert.throws(() => placeReihenLines(game, "x", [5, 5, 3]), /nicht mit/);
assert.throws(() => placeReihenLines(game, "a", [5, 5, 2]), /genau 13/);
assert.throws(() => revealReihenLine(game, "a", 1, 0), /erst nach beiden/);
game = placeReihenLines(game, "a", [6, 4, 3]);
assert.throws(() => placeReihenLines(game, "a", [5, 5, 3]), /bereits verdeckt/);
assert.equal(game.phase, "setup");
assert.equal(publicReihen(game, "b").placements[0].a, null, "Ben sieht Annas Aufstellung nicht");
assert.equal(publicReihen(game, "b").ready.a, true, "Ben sieht, dass Anna fertig ist");
assert.deepEqual(publicReihen(game, "a").placements[0].a, [6, 4, 3], "Anna sieht ihre eigene Aufstellung");
game = placeReihenLines(game, "b", [3, 4, 6]);
assert.equal(game.phase, "reveal");
assert.deepEqual(game.ready, { a: false, b: false });
assert.deepEqual(publicReihen(game, "a").placements[0].b, [], "Vor der ersten Enthüllung bleibt alles verdeckt");

game = revealReihenLine(game, "b", 1, 0);
assert.equal(game.revealed, 1);
assert.deepEqual(game.scores, { a: 1, b: 0 });
assert.deepEqual(publicReihen(game, "a").placements[0].b, [3], "Nur die enthüllte Linie ist sichtbar");
assert.strictEqual(revealReihenLine(game, "a", 1, 0), game, "Gleichzeitiges Enthüllen derselben Linie zählt nur einmal");
assert.throws(() => revealReihenLine(game, "a", 1, 2), /noch nicht an der Reihe/);
assert.throws(() => revealReihenLine(game, "a", 1, 3), /Unbekannte Linie/);
assert.throws(() => continueReihen(game, "a", 1), /alle drei Linien/);
game = revealReihenLine(game, "a", 1, 1);
assert.deepEqual(game.scores, { a: 1, b: 0 }, "Gleichstand auf einer Linie zählt für niemanden");
game = revealReihenLine(game, "a", 1, 2);
assert.deepEqual(game.scores, { a: 1, b: 1 });
game = continueReihen(game, "b", 1);
assert.equal(game.phase, "rps", "Gesamtgleichstand führt zum Stichentscheid");
assert.strictEqual(continueReihen(game, "a", 1), game, "Doppeltes Weiter bleibt folgenlos");
assert.throws(() => chooseReihenRps(game, "a", "Brunnen"), /Schere, Stein oder Papier/);
game = chooseReihenRps(game, "a", "Stein");
assert.throws(() => chooseReihenRps(game, "a", "Papier"), /bereits gewählt/);
assert.equal(publicReihen(game, "b").rps.a, null, "Die fremde Wahl bleibt bis zur Auflösung geheim");
assert.equal(publicReihen(game, "b").ready.a, true);
game = chooseReihenRps(game, "b", "Stein");
assert.equal(game.phase, "rps");
assert.equal(game.rpsTies, 1);
assert.deepEqual(game.lastRps, { a: "Stein", b: "Stein" });
assert.deepEqual(game.rps, { a: null, b: null });
game = chooseReihenRps(game, "b", "Papier");
game = chooseReihenRps(game, "a", "Schere");
assert.equal(game.phase, "finished");
assert.equal(game.winner, "a");
assert.deepEqual(publicReihen(game, "b").placements[0].a, [6, 4, 3], "Nach dem Ende ist alles aufgedeckt");
assert.deepEqual(publicReihen(game, "b").rps, { a: "Schere", b: "Papier" });

// Klarer Sieg ohne Stichentscheid.
let clear = createReihenGame(players, 1);
clear = placeReihenLines(clear, "a", [5, 5, 3]);
clear = placeReihenLines(clear, "b", [10, 3, 0]);
for (let line = 0; line < 3; line++) clear = revealReihenLine(clear, "a", 1, line);
clear = continueReihen(clear, "a", 1);
assert.equal(clear.phase, "finished");
assert.equal(clear.winner, "a");
assert.deepEqual(clear.scores, { a: 2, b: 1 });

// Stufe 2: zwei Durchgänge mit aufgeteiltem Figurenvorrat.
let two: ReihenGame = createReihenGame(players, 2);
assert.equal(two.placements.length, 2);
assert.deepEqual(reihenBudget(two, "a"), { min: 1, max: 12 });
assert.throws(() => placeReihenLines(two, "a", [5, 5, 3]), /1 bis 12/);
assert.throws(() => placeReihenLines(two, "a", [0, 0, 0]), /1 bis 12/);
two = placeReihenLines(two, "a", [4, 0, 4]);
two = placeReihenLines(two, "b", [1, 1, 1]);
assert.equal(publicReihen(two, "a").placements[0].b?.length, 0);
for (let line = 0; line < 3; line++) two = revealReihenLine(two, line % 2 ? "a" : "b", 1, line);
assert.deepEqual(two.scores, { a: 2, b: 1 });
two = continueReihen(two, "a", 1);
assert.equal(two.round, 2);
assert.equal(two.phase, "setup");
assert.strictEqual(continueReihen(two, "b", 1), two, "Ein später Klick auf Durchgang 2 bleibt folgenlos");
assert.strictEqual(revealReihenLine(two, "b", 1, 2), two, "Eine späte Enthüllung aus Durchgang 1 bleibt folgenlos");
assert.deepEqual(reihenBudget(two, "a"), { min: 5, max: 5 });
assert.deepEqual(reihenBudget(publicReihen(two, "b"), "b"), { min: 10, max: 10 }, "Der Rest ergibt sich aus der eigenen Sicht");
assert.deepEqual(publicReihen(two, "b").placements[0].a, [4, 0, 4], "Der erste Durchgang bleibt aufgedeckt");
assert.throws(() => placeReihenLines(two, "a", [4, 0, 0]), /genau 5/);
two = placeReihenLines(two, "a", [0, 5, 0]);
assert.equal(publicReihen(two, "b").placements[1].a, null, "Der zweite Durchgang ist wieder verdeckt");
two = placeReihenLines(two, "b", [10, 0, 0]);
for (let line = 0; line < 3; line++) two = revealReihenLine(two, "b", 2, line);
assert.deepEqual(two.scores, { a: 3, b: 2 }, "Gewonnene Linien beider Durchgänge zählen zusammen");
two = continueReihen(two, "a", 2);
assert.equal(two.phase, "finished");
assert.equal(two.winner, "a");
assert.ok(JSON.parse(JSON.stringify(two)), "Der Spielstand lässt sich speichern");

console.log("Das Reihen Spiel erfolgreich: verdeckte Aufstellung, Linienwertung, zwei Durchgänge, Stichentscheid und geschützte Sicht");

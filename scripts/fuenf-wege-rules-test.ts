import "./fuenf-wege-specials-test";
import assert from "node:assert/strict";
import {
  army, createWegeGame, emptyArmy, finishWegeTactic, isValidArmy, isValidPriorities, moveWegeFigure, nextWegeGame, placeWege,
  power, publicWege, result, reveal, swapWegePriority, winsNeeded, type Army, type Piece, type Round, type WegeGame
} from "../shared/fuenfWege";

const players = [{ id: "a", name: "Anna" }, { id: "b", name: "Ben" }];

assert.throws(() => createWegeGame([players[0]]), /genau zwei/);
assert.throws(() => createWegeGame(players, 2 as never), /Serienformat/);
assert.deepEqual([1, 3, 5].map(format => winsNeeded(format as 1 | 3 | 5)), [1, 2, 3]);

// Aufstellung: 13 feste und 4 verschiedene Spezialfiguren auf 25 Feldern.
for (let i = 0; i < 20; i++) assert.ok(isValidArmy(army()), "Zufällige Aufstellung ist gültig");
function plan(placed: Record<number, Piece>): (Piece | null)[] {
  return Array.from({ length: 25 }, (_, i) => placed[i] ?? null);
}
// Bronze: Weg I drei Ritter, Banner und Beschützer, Weg II nur der Spion hinten, Weg V mit Späher.
const bronze = plan({0: "S", 1: "S", 2: "S", 3: "B", 4: "guard", 8: "I", 10: "N", 11: "N", 12: "S", 15: "N", 16: "S", 18: "S", 20: "dummyN", 21: "dummyS", 22: "A", 23: "flag", 24: "captain"});
// Schiefer: Späher auf Weg II blockiert Bronzes Spion, eigener Spion hinten auf Weg IV.
const schiefer = plan({0: "S", 1: "S", 2: "guard", 5: "N", 6: "S", 8: "A", 10: "N", 11: "N", 12: "S", 13: "B", 15: "S", 16: "S", 19: "I", 20: "dummyN", 21: "dummyS", 23: "flag", 24: "captain"});
assert.ok(isValidArmy(bronze) && isValidArmy(schiefer));
assert.ok(!isValidArmy(bronze.slice(0, 24)), "Genau 25 Felder");
assert.ok(!isValidArmy(bronze.map((k, i) => i === 0 ? null : k)), "Alle 17 Figuren");
assert.ok(!isValidArmy(bronze.map(k => k === "A" ? "S" : k)), "Genau ein Späher");
assert.ok(!isValidArmy(bronze.map(k => k === "N" ? "S" : k)), "Genau vier adlige Ritter");
assert.ok(!isValidArmy(bronze.map((k, i) => i === 24 ? "X" : k)), "Nur bekannte Figuren");
assert.ok(isValidPriorities([5, 4, 3, 2, 1]));
assert.ok(!isValidPriorities([1, 1, 3, 4, 5]) && !isValidPriorities([1, 2, 3, 4]) && !isValidPriorities([0, 1, 2, 3, 4]));

// Wertung: Adlige zählen 2, Spion 0, Banner verdoppeln den ganzen Weg; Gleichstand gibt die halbe Priorität aufgerundet.
const side = (cells: (Piece | null)[], priorities: number[]): Army => ({ ...emptyArmy(), cells, priorities });
assert.equal(power(side(bronze, [1, 2, 3, 4, 5]), 0, false), 5 * 2, "Ein Banner verdoppelt alle fünf Clashpunkte");
assert.equal(power(side(bronze, [1, 2, 3, 4, 5]), 1, false), 0, "Der Spion bringt keine Clashpunkte");
assert.equal(power(side(bronze, [1, 2, 3, 4, 5]), 2, false), 5, "Zwei adlige Ritter und ein Ritter");
assert.equal(power(side(schiefer, [1, 2, 3, 4, 5]), 2, false), 12, "Adlige vor dem Bannerbonus");
const scored = result({ players: [side(bronze, [5, 1, 2, 3, 4]), side(schiefer, [1, 2, 3, 4, 5])], step: 9, events: [] });
// Clashpunkte: Weg I 10:3, Weg II 0:4, Weg III 5:12, Weg IV 4:2, Weg V 4:3
assert.deepEqual(scored.rows, [[5, 0], [0, 2], [0, 3], [3, 0], [4, 0]]);
assert.deepEqual(scored.total, [12, 5]);
assert.equal(scored.winner, 0);
const tied = result({ players: [side(bronze, [1, 2, 3, 4, 5]), side(bronze, [5, 4, 3, 2, 1])], step: 9, events: [] });
assert.deepEqual(tied.rows, [[1, 3], [1, 2], [2, 2], [2, 1], [3, 1]], "Gleichstand: halbe Priorität, aufgerundet");

// Aufdecken: vorne Weg I bis V, dann hinten; Bronzes Spion wird blockiert, Schiefers Spion deckt Bronze hinten auf.
const round: Round = { players: [side(bronze, [1, 2, 3, 4, 5]), side(schiefer, [1, 2, 3, 4, 5])], step: -1, events: [] };
const events: string[] = [];
for (let i = 0; i < 12; i++) { reveal(round); events.push(...round.events); }
assert.equal(round.step, 9, "Zehn Schritte, danach ändert Aufdecken nichts");
assert.match(events.join(" "), /Späher blockiert den Spion auf Weg 2/);
assert.match(events.join(" "), /Späher blockiert den Spion auf Weg 5/);

// Online: gleichzeitige, verdeckte Aufstellung.
let game = createWegeGame(players, 3);
assert.equal(game.phase, "planning");
assert.throws(() => placeWege(game, "c", 1, bronze, [1, 2, 3, 4, 5]), /nicht mit/);
assert.throws(() => placeWege(game, "a", 1, bronze.slice(0, 20), [1, 2, 3, 4, 5]), /17 Figuren/);
assert.throws(() => placeWege(game, "a", 1, bronze, [1, 2, 2, 4, 5]), /Priorität/);
assert.throws(() => placeWege(game, "a", 2, bronze, [1, 2, 3, 4, 5]), /noch nicht begonnen/);
assert.throws(() => moveWegeFigure(game, "a", 1, 3, 13), /Taktikpause/, "Bewegt wird erst nach den vorderen Feldern");
assert.throws(() => finishWegeTactic(game, "a", 1), /vorderen Feldern/);
game = placeWege(game, "a", 1, bronze, [5, 1, 2, 3, 4]);
assert.throws(() => placeWege(game, "a", 1, bronze, [5, 1, 2, 3, 4]), /bereits verdeckt/);
let ben = publicWege(game, "b");
assert.ok(ben.round.players[0].cells.every(k => k === null), "Fremde Aufstellung bleibt verdeckt");
assert.deepEqual(ben.round.players[0].priorities, [], "Fremde Prioritäten bleiben verdeckt");
assert.deepEqual(ben.ready, [true, false]);
assert.deepEqual(publicWege(game, "a").round.players[0].cells, bronze, "Eigene Aufstellung bleibt sichtbar");

// Sobald beide stehen, öffnen alle vorderen Felder, und die Taktikpause beginnt.
game = placeWege(game, "b", 1, schiefer, [1, 2, 3, 4, 5]);
assert.equal(game.phase, "tactics");
assert.equal(game.round.step, 4);
assert.deepEqual(game.ready, [false, false]);
assert.deepEqual(game.publicPriorities, [[5, 1, 2, 3, 4], [1, 2, 3, 4, 5]]);
assert.deepEqual(game.openedAt[0].slice(0, 5), [0, 0, 0, -1, -1], "Weg I öffnet vorne im ersten Schritt");
assert.deepEqual(game.openedAt[1].slice(20, 25), [4, 4, 4, -1, -1], "Weg V öffnet vorne im fünften Schritt, auch leere Felder");
assert.equal(game.reports.length, 5);
ben = publicWege(game, "b");
assert.deepEqual(ben.round.players[0].cells.slice(0, 5), ["S", "S", "S", null, null], "Vordere Felder sind für beide sichtbar");
assert.deepEqual(ben.openedAt[0].slice(0, 5), [0, 0, 0, -1, -1]);
assert.deepEqual(ben.round.players[0].priorities, [], "Die laufenden Prioritäten bleiben verdeckt");
assert.deepEqual(ben.publicPriorities, [[5, 1, 2, 3, 4], [1, 2, 3, 4, 5]], "Prioritäten im Stand nach den vorderen Feldern");

// Taktikzug: bis zu zwei Bewegungen, je Weg eine, offene Figuren bleiben stehen; alles bleibt privat.
assert.throws(() => moveWegeFigure(game, "a", 1, 0, 13), /eigene verdeckte Figur/, "Offene Figuren bleiben stehen");
assert.throws(() => moveWegeFigure(game, "a", 1, 13, 14), /eigene verdeckte Figur/, "Ein leeres Feld lässt sich nicht bewegen");
assert.throws(() => moveWegeFigure(game, "a", 1, 3, 2), /eigene verdeckte Figur/, "Offene Felder sind kein Ziel");
assert.throws(() => moveWegeFigure(game, "a", 1, 3, 4), /eigene verdeckte Figur/, "Tausch nur mit einer Figur auf einem anderen Weg");
assert.throws(() => moveWegeFigure(game, "a", 1, 3, 99), /eigene verdeckte Figur/);
assert.throws(() => moveWegeFigure(game, "a", 2, 3, 13), /noch nicht begonnen/);
game = moveWegeFigure(game, "a", 1, 3, 13);
assert.deepEqual(game.round.players[0].cells.slice(10, 15), ["N", "N", "S", "B", null]);
assert.equal(game.round.players[0].moves, 1);
assert.throws(() => moveWegeFigure(game, "a", 1, 4, 14), /eigene verdeckte Figur/, "Aus Weg I wurde schon bewegt");
assert.throws(() => moveWegeFigure(game, "a", 1, 13, 23), /eigene verdeckte Figur/, "Jede Figur bewegt sich höchstens einmal");
ben = publicWege(game, "b");
assert.deepEqual(ben.round.players[0].cells.slice(10, 15), ["N", "N", "S", null, null], "Die bewegte Figur bleibt verdeckt");
assert.equal(ben.round.players[0].moves, 2, "Die Gegenseite sieht keine Bewegungen");
assert.ok(ben.round.players[0].used.every(used => !used) && ben.round.players[0].moved.every(moved => !moved));
assert.throws(() => swapWegePriority(game, "a", 1, 2, 2), /verschiedene Wege/);
game = swapWegePriority(game, "a", 1, 0, 1);
assert.deepEqual(game.round.players[0].priorities, [1, 5, 2, 3, 4]);
assert.throws(() => swapWegePriority(game, "a", 1, 2, 3), /schon genutzt/);
assert.deepEqual(publicWege(game, "b").publicPriorities[0], [5, 1, 2, 3, 4], "Der Prioritätentausch bleibt verdeckt");
assert.equal(publicWege(game, "b").round.players[0].prioritySwap, true);
// Tausch mit einer Figur auf einem anderen Weg zählt als eine Bewegung und verbraucht beide Wege.
const swapped = moveWegeFigure(game, "b", 1, 13, 19);
assert.equal(swapped.round.players[1].cells[13], "I");
assert.equal(swapped.round.players[1].cells[19], "B");
assert.deepEqual(swapped.round.players[1].used, [false, false, true, true, false]);
assert.equal(swapped.round.players[1].moves, 1);

game = finishWegeTactic(game, "a", 1);
assert.deepEqual(game.ready, [true, false]);
assert.throws(() => moveWegeFigure(game, "a", 1, 18, 24), /abgeschlossen/);
assert.equal(finishWegeTactic(game, "a", 1), game, "Doppeltes Abschließen ändert nichts");
assert.equal(publicWege(game, "b").round.players[0].cells[13], null, "Fertige Seite bleibt verdeckt");

// Sobald beide fertig sind, öffnen die hinteren Felder, und die Partie wird gewertet.
game = finishWegeTactic(game, "b", 1);
assert.equal(game.phase, "result", "Best of 3 läuft nach dem ersten Sieg weiter");
assert.equal(game.round.step, 9);
assert.ok(game.round.players.every(p => p.open.every(Boolean)), "Nach zehn Schritten liegt alles offen");
assert.match(game.reports[6].join(" "), /Späher blockiert den Spion auf Weg 2/);
assert.match(game.reports[8].join(" "), /Späher blockiert den Spion auf Weg 5/);
assert.deepEqual(game.openedAt[0].slice(23, 25), [9, 9], "Der Späher schützt auch das Ausweichziel");
// Clashpunkte: Weg I 8:6, Weg II 0:4, Weg III 12:12, Weg IV 4:2, Weg V 4:3
assert.deepEqual(game.outcome!.rows, [[1, 0], [0, 2], [1, 2], [3, 0], [4, 0]]);
assert.deepEqual(game.outcome!.total, [9, 4]);
assert.equal(game.outcome!.winner, 0);
assert.deepEqual(game.wins, [1, 0]);
assert.deepEqual(game.publicPriorities, [[5, 1, 2, 3, 4], [1, 2, 3, 4, 5]]);
ben = publicWege(game, "b");
assert.deepEqual(ben.round.players[0].priorities, [1, 5, 2, 3, 4], "Nach der Partie ist alles offen");
assert.deepEqual(ben.round.players[0].cells, game.round.players[0].cells);
assert.deepEqual(ben.publicPriorities, [], "Der Zwischenstand der Prioritäten gilt nur in der Taktikpause");
assert.equal(finishWegeTactic(game, "a", 1), game, "Ein später Taktikzug ändert die Wertung nicht");

// Nächste Partie: beide bestätigen, dann neue Aufstellung.
assert.throws(() => moveWegeFigure(game, "a", 1, 18, 24), /Taktikpause/);
game = nextWegeGame(game, "a", 1);
assert.equal(game.phase, "result");
assert.equal(nextWegeGame(game, "a", 1), game);
game = nextWegeGame(game, "b", 1);
assert.equal(game.phase, "planning");
assert.equal(game.number, 2);
assert.equal(game.round.step, -1);
assert.equal(game.outcome, null);
assert.deepEqual(game.reports, []);
assert.ok(game.openedAt.every(steps => steps.every(step => step === -1)));
assert.ok(game.round.players.every(p => p.cells.every(k => k === null) && p.moves === 2 && p.prioritySwap));
assert.equal(nextWegeGame(game, "a", 1), game, "Veraltete Bestätigung ändert nichts");
assert.equal(placeWege(game, "a", 1, bronze, [1, 2, 3, 4, 5]), game, "Veraltete Aufstellung ändert nichts");
assert.equal(moveWegeFigure(game, "a", 1, 3, 13), game, "Veraltete Bewegung ändert nichts");

// Serie: wer die nötigen Siege hat, gewinnt; ein Unentschieden zählt nicht.
function play(current: WegeGame, first: (Piece | null)[], second: (Piece | null)[]) {
  let next = placeWege(current, "a", current.number, first, [1, 2, 3, 4, 5]);
  next = placeWege(next, "b", next.number, second, [1, 2, 3, 4, 5]);
  return finishWegeTactic(finishWegeTactic(next, "a", next.number), "b", next.number);
}
const mirrored = play(createWegeGame(players, 1), bronze, bronze);
assert.equal(mirrored.outcome!.winner, null, "Gleiche Aufstellung endet unentschieden");
assert.equal(mirrored.phase, "result", "Unentschieden: die Serie läuft weiter");
assert.deepEqual(mirrored.wins, [0, 0]);
const first = plan({0: "N", 1: "N", 2: "N", 3: "B", 4: "guard", 5: "dummyN", 6: "S", 7: "S", 10: "S", 11: "S", 12: "S", 15: "S", 16: "dummyS", 18: "I", 20: "A", 23: "flag", 24: "captain"});
const second = plan({0: "S", 1: "S", 2: "S", 5: "S", 6: "S", 10: "S", 11: "B", 14: "flag", 15: "dummyS", 16: "A", 17: "captain", 18: "I", 20: "N", 21: "N", 22: "N", 23: "dummyN", 24: "guard"});
assert.ok(isValidArmy(first) && isValidArmy(second));
let series = play(createWegeGame(players, 3), first, second);
// Clashpunkte: Weg I 16:3, Weg II 4:2, Weg III 3:4, Weg IV 2:2, Weg V 1:9
assert.deepEqual(series.outcome!.total, [2, 13]);
assert.equal(series.outcome!.winner, 1);
series = nextWegeGame(nextWegeGame(series, "a", 1), "b", 1);
series = play(series, first, second);
assert.equal(series.phase, "finished");
assert.equal(series.seriesWinner, "b");
assert.deepEqual(series.wins, [0, 2]);
assert.throws(() => nextWegeGame(series, "a", 2), /entschieden/);

console.log("Die Fünf Wege: Regeln ok");

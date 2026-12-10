import assert from "node:assert/strict";
import {
  army, createWegeGame, emptyArmy, finishWegeTactic, isValidArmy, isValidPriorities, nextWegeGame, placeWege, power,
  publicWege, result, reveal, swapWegeFigures, swapWegePriority, winsNeeded, type Army, type Piece, type Round, type WegeGame
} from "../shared/fuenfWege";

const players = [{ id: "a", name: "Anna" }, { id: "b", name: "Ben" }];

assert.throws(() => createWegeGame([players[0]]), /genau zwei/);
assert.throws(() => createWegeGame(players, 2 as never), /Serienformat/);
assert.deepEqual([1, 3, 5].map(format => winsNeeded(format as 1 | 3 | 5)), [1, 2, 3]);

// Aufstellung: genau 11 Soldaten, 2 Bannerträger, 1 Spion, 1 Späher auf 25 Feldern.
for (let i = 0; i < 20; i++) assert.ok(isValidArmy(army()), "Zufällige Aufstellung ist gültig");
const S = "S" as Piece;
function plan(...placed: Array<[number, Piece]>): (Piece | null)[] {
  const cells = Array<Piece | null>(25).fill(null);
  for (const [i, k] of placed) cells[i] = k;
  return cells;
}
const soldiers = (from: number[]) => from.map(i => [i, S] as [number, Piece]);
// Bronze: Weg I drei Soldaten und zwei Banner, Weg II nur der Spion hinten, Weg III–V je drei Figuren.
const bronze = plan(...soldiers([0, 1, 2, 10, 11, 15, 16, 20, 21, 12, 17]), [3, "B"], [4, "B"], [8, "I"], [22, "A"]);
// Schiefer: Späher auf Weg II blockiert Bronzes Spion.
const schiefer = plan(...soldiers([0, 1, 5, 6, 7, 10, 11, 12, 15, 16, 20]), [2, "B"], [13, "B"], [9, "I"], [5 + 3, "A"]);
assert.ok(isValidArmy(bronze) && isValidArmy(schiefer));
assert.ok(!isValidArmy(bronze.slice(0, 24)), "Genau 25 Felder");
assert.ok(!isValidArmy(bronze.map((k, i) => i === 0 ? null : k)), "Alle 15 Figuren");
assert.ok(!isValidArmy(bronze.map(k => k === "A" ? "S" : k)), "Genau ein Späher");
assert.ok(!isValidArmy(bronze.map((k, i) => i === 24 ? "X" : k)), "Nur bekannte Figuren");
assert.ok(isValidPriorities([5, 4, 3, 2, 1]));
assert.ok(!isValidPriorities([1, 1, 3, 4, 5]) && !isValidPriorities([1, 2, 3, 4]) && !isValidPriorities([0, 1, 2, 3, 4]));

// Wertung: Banner verdoppeln, Spion zählt nicht; Gleichstand gibt die halbe Priorität aufgerundet.
const side = (cells: (Piece | null)[], priorities: number[]): Army => ({ ...emptyArmy(), cells, priorities });
assert.equal(power(side(bronze, [1, 2, 3, 4, 5]), 0, false), 5 * 4, "Zwei Banner vervierfachen alle fünf Figuren");
assert.equal(power(side(bronze, [1, 2, 3, 4, 5]), 1, false), 0, "Der Spion bringt keine Clashpunkte");
const scored = result({ players: [side(bronze, [5, 1, 2, 3, 4]), side(schiefer, [1, 2, 3, 4, 5])], step: 9, events: [] });
// Clashpunkte: Weg I 20:6, Weg II 0:4, Weg III 3:8, Weg IV 3:2, Weg V 3:1
assert.deepEqual(scored.rows, [[5, 0], [0, 2], [0, 3], [3, 0], [4, 0]]);
assert.deepEqual(scored.total, [12, 5]);
const tied = result({ players: [side(bronze, [1, 2, 3, 4, 5]), side(bronze, [5, 4, 3, 2, 1])], step: 9, events: [] });
assert.deepEqual(tied.rows, [[1, 3], [1, 2], [2, 2], [2, 1], [3, 1]], "Gleichstand: halbe Priorität, aufgerundet");
assert.equal(scored.winner, 0);

// Spione: Bronzes Spion auf Weg II wird vom Späher blockiert; Schiefers Spion deckt Bronze hinten auf.
const round: Round = { players: [side(bronze, [1, 2, 3, 4, 5]), side(schiefer, [1, 2, 3, 4, 5])], step: -1, events: [] };
for (let i = 0; i < 9; i++) reveal(round);
assert.equal(round.step, 8);
assert.match(round.events.join(" "), /Späher blockiert den Spion auf Weg 2/);
assert.match(round.events.join(" "), /Schiefer deckt mit dem Spion Weg 1 hinten auf/);

// Online: gleichzeitige, verdeckte Aufstellung.
let game = createWegeGame(players, 3);
assert.equal(game.phase, "planning");
assert.throws(() => placeWege(game, "c", 1, bronze, [1, 2, 3, 4, 5]), /nicht mit/);
assert.throws(() => placeWege(game, "a", 1, bronze.slice(0, 20), [1, 2, 3, 4, 5]), /15 Figuren/);
assert.throws(() => placeWege(game, "a", 1, bronze, [1, 2, 2, 4, 5]), /Priorität/);
assert.throws(() => placeWege(game, "a", 2, bronze, [1, 2, 3, 4, 5]), /noch nicht begonnen/);
game = placeWege(game, "a", 1, bronze, [5, 1, 2, 3, 4]);
assert.throws(() => placeWege(game, "a", 1, bronze, [5, 1, 2, 3, 4]), /bereits verdeckt/);
let ben = publicWege(game, "b");
assert.ok(ben.round.players[0].cells.every(k => k === null), "Fremde Aufstellung bleibt verdeckt");
assert.deepEqual(ben.round.players[0].priorities, [], "Fremde Prioritäten bleiben verdeckt");
assert.deepEqual(ben.ready, [true, false]);
assert.deepEqual(publicWege(game, "a").round.players[0].cells, bronze, "Eigene Aufstellung bleibt sichtbar");
game = placeWege(game, "b", 1, schiefer, [1, 2, 3, 4, 5]);
assert.equal(game.phase, "tactic");
assert.equal(game.round.step, 0, "Weg V vorne ist offen");
ben = publicWege(game, "b");
assert.deepEqual(ben.round.players[0].cells.slice(20, 25), ["S", "S", "A", null, null], "Offener Abschnitt ist für beide sichtbar");
assert.deepEqual(ben.round.players[0].cells.slice(0, 5), [null, null, null, null, null]);
assert.deepEqual(ben.round.players[0].priorities, []);
assert.equal(JSON.stringify(ben).includes("publicPriorities\":[["), false, "Prioritätenspeicher geht nicht an die Handys");

// Taktik: Tausche bleiben privat und wirken sofort.
assert.throws(() => swapWegeFigures(game, "a", 1, 0, 20, 0), /verdeckte Figuren/, "Offene Figuren bleiben stehen");
assert.throws(() => swapWegeFigures(game, "a", 1, 0, 0, 0), /verdeckte Figuren/);
assert.throws(() => swapWegeFigures(game, "a", 1, 0, 0, 99), /verdeckte Figuren/);
game = swapWegeFigures(game, "a", 1, 0, 0, 3);
assert.deepEqual(game.round.players[0].cells.slice(0, 4), ["B", "S", "S", "S"]);
assert.equal(game.round.players[0].swaps, 1);
assert.throws(() => swapWegeFigures(game, "a", 1, 0, 1, 10), /verdeckte Figuren/, "Weg I ist für weitere Tausche gesperrt");
ben = publicWege(game, "b");
assert.equal(ben.round.players[0].swaps, 2, "Die Gegenseite sieht keine Tauschrechte");
game = swapWegePriority(game, "a", 1, 0, 1, 2);
assert.deepEqual(game.round.players[0].priorities, [5, 2, 1, 3, 4]);
assert.throws(() => swapWegePriority(game, "a", 1, 0, 0, 1), /schon genutzt/);
assert.throws(() => swapWegePriority(game, "b", 1, 0, 4, 3), /verdeckter Figur|eigener/i, "Weg V hat für Schiefer keine verdeckte Figur mehr");

game = finishWegeTactic(game, "a", 1, 0);
assert.throws(() => swapWegeFigures(game, "a", 1, 0, 10, 15), /abgeschlossen/);
assert.equal(finishWegeTactic(game, "a", 1, 0), game, "Doppeltes Abschließen ändert nichts");
game = finishWegeTactic(game, "b", 1, 0);
assert.equal(game.round.step, 1);
assert.equal(finishWegeTactic(game, "b", 1, 0), game, "Ein veralteter Abschnitt ändert nichts");
assert.throws(() => finishWegeTactic(game, "b", 1, 2), /noch nicht offen/);

// Ab dem fünften Abschnitt sind die Prioritäten im Stand des letzten Aufdeckens öffentlich.
const finishStep = (current: WegeGame) => finishWegeTactic(finishWegeTactic(current, "a", current.number, current.round.step), "b", current.number, current.round.step);
while (game.round.step < 4) game = finishStep(game);
assert.equal(game.round.step, 4);
ben = publicWege(game, "b");
assert.deepEqual(ben.round.players[0].priorities, [5, 2, 1, 3, 4]);
assert.deepEqual(ben.round.players[0].cells.slice(0, 5), ["B", "S", "S", null, null], "Weg I ist vorne offen, hinten verdeckt");
while (game.phase === "tactic") game = finishStep(game);
assert.equal(game.phase, "result", "Best of 3 läuft nach dem ersten Sieg weiter");
assert.ok(game.round.players.every(p => p.open.every(Boolean)), "Nach zehn Abschnitten liegt alles offen");
assert.ok(game.outcome);
assert.deepEqual(game.wins, game.outcome!.winner === null ? [0, 0] : game.outcome!.winner === 0 ? [1, 0] : [0, 1]);
assert.deepEqual(publicWege(game, "b").round.players[0].priorities, [5, 2, 1, 3, 4], "Nach der Partie ist alles offen");

// Nächste Partie: beide bestätigen, dann neue Aufstellung.
assert.equal(finishWegeTactic(game, "a", 1, 9), game, "Ein später Taktikzug ändert die Wertung nicht");
game = nextWegeGame(game, "a", 1);
assert.equal(game.phase, "result");
assert.equal(nextWegeGame(game, "a", 1), game);
game = nextWegeGame(game, "b", 1);
assert.equal(game.phase, "planning");
assert.equal(game.number, 2);
assert.equal(game.round.step, -1);
assert.ok(game.round.players.every(p => p.cells.every(k => k === null) && p.swaps === 2 && p.prioritySwap));
assert.equal(nextWegeGame(game, "a", 1), game, "Veraltete Bestätigung ändert nichts");
assert.equal(placeWege(game, "a", 1, bronze, [1, 2, 3, 4, 5]), game, "Veraltete Aufstellung ändert nichts");

// Serie: wer die nötigen Siege hat, gewinnt; ein Unentschieden zählt nicht.
function play(current: WegeGame, first: (Piece | null)[], second: (Piece | null)[]) {
  let next = placeWege(current, "a", current.number, first, [1, 2, 3, 4, 5]);
  next = placeWege(next, "b", next.number, second, [1, 2, 3, 4, 5]);
  while (next.phase === "tactic") next = finishStep(next);
  return next;
}
const mirrored = play(createWegeGame(players, 1), bronze, bronze);
assert.equal(mirrored.outcome!.winner, null, "Gleiche Aufstellung endet unentschieden");
assert.equal(mirrored.phase, "result", "Unentschieden: die Serie läuft weiter");
assert.deepEqual(mirrored.wins, [0, 0]);
const first = plan(...soldiers([0, 1, 2, 3, 5, 6, 7, 10, 11, 15, 16]), [4, "B"], [8, "B"], [12, "I"], [13, "A"]);
const second = plan(...soldiers([20, 21, 22, 23, 24, 15, 16, 17, 18, 19, 10]), [11, "B"], [12, "B"], [5, "I"], [6, "A"]);
assert.ok(isValidArmy(first) && isValidArmy(second));
let series = play(createWegeGame(players, 3), first, second);
const firstWinner = series.outcome!.winner;
assert.notEqual(firstWinner, null);
series = nextWegeGame(nextWegeGame(series, "a", 1), "b", 1);
series = play(series, first, second);
assert.equal(series.phase, "finished");
assert.equal(series.seriesWinner, players[firstWinner!].id);
assert.deepEqual(series.wins, firstWinner === 0 ? [2, 0] : [0, 2]);
assert.throws(() => nextWegeGame(series, "a", 2), /entschieden/);

console.log("Die Fünf Wege: Regeln ok");

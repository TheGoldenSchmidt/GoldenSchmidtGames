import assert from "node:assert/strict";
import { checkRaceReport, createRaceGame, drawRaceStops, endRace, goalRace, nextRace, noteRaceReport, publicRace, RACE_DEFAULTS, RACE_ROW, RACE_TIMES, raceOptions, raceStandings, readyRace, tickRace, type RaceGame, type RaceOptions } from "../shared/race";
import { RACE_NUMBERS, RACE_SIZES, RACE_TRACKS, raceStopSize } from "../shared/raceTracks";
import { raceReport, raceSetup, raceTime } from "../src/raceStage";

function dice(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; }; }
const all = new Set(["a", "b"]), players = [{ id: "a", name: "Anna", characterId: "rig_malik" }, { id: "b", name: "Ben" }];
const row = (seat: number, way: number) => { const values = Array<number>(RACE_ROW).fill(0); values[0] = seat; values[13] = way; return values; };

// Auslosung: richtige Anzahl und Länge, keine Strecke doppelt; „fest“ füllt fehlende mit Zufallsstrecken auf.
for (const kind of ["kart", "tricky"] as const) for (const races of [1, 3, 5] as const) for (const pool of ["gemischt", "fest", "zufall"] as const) for (const size of ["alle", ...RACE_SIZES] as const) {
  for (let seed = 1; seed <= 20; seed++) {
    const stops = drawRaceStops(kind, { races, pool, size, bots: true }, dice(seed));
    assert.equal(stops.length, races);
    assert.equal(new Set(stops.map(stop => `${stop.track}/${stop.number}`)).size, races, "Keine Strecke kommt zweimal");
    const fixed = stops.filter(stop => stop.track < RACE_TRACKS[kind].length).length, there = RACE_TRACKS[kind].filter(track => size === "alle" || track.size === size).length;
    if (size !== "alle") assert.ok(stops.every(stop => raceStopSize(kind, stop) === size));
    if (pool === "zufall") assert.equal(fixed, 0);
    if (pool === "fest") assert.equal(fixed, Math.min(races, there));
    if (pool === "gemischt" && races > 1) assert.equal(fixed, Math.min(Math.ceil(races / 2), there));
    assert.ok(stops.every(stop => stop.number >= 0 && stop.number < 10000));
  }
}
assert.deepEqual([RACE_NUMBERS.kurz[1], RACE_NUMBERS.mittel[1]], [RACE_NUMBERS.mittel[0], RACE_NUMBERS.lang[0]], "Die Nummern lassen keine Lücke");
for (const bad of [{ races: 2 }, { pool: "x" }, { size: "riesig" }, { bots: 1 }]) assert.throws(() => raceOptions(bad), /Ungültige/);

function start(options: Partial<RaceOptions> = {}, kind: "kart" | "tricky" = "kart") {
  let game = createRaceGame(players, kind, { ...RACE_DEFAULTS, ...options }, dice(5), 1000);
  assert.equal(tickRace(game, all, 1100), game, "Der Raum wartet auf die Handys");
  game = readyRace(readyRace(game, "a", 0), "b", 0);
  game = tickRace(game, all, 2000);
  assert.deepEqual([game.phase, game.startAt], ["racing", 2000 + RACE_TIMES.countdown]);
  return game;
}

// Bots füllen auf sechs, ihre Figuren doppeln die der Menschen erst zuletzt.
let game = start();
assert.equal(game.seats.length, 6);
assert.ok(!game.seats.slice(2, 6).some(seat => seat.characterId === "rig_malik"));
assert.equal(start({ bots: false }).seats.length, 2);
assert.equal(start({}, "tricky").seats.length, 2, "Tricky Tracks fährt ohne Bots");

// Langsame Handys: nach Ablauf der Wartezeit starten die fertigen, ohne ein einziges nicht.
const loading = createRaceGame(players, "kart", RACE_DEFAULTS, dice(1), 0);
assert.equal(tickRace(loading, all, RACE_TIMES.loading + 1), loading);
const late = tickRace(readyRace(loading, "b", 0), all, RACE_TIMES.loading);
assert.deepEqual([late.phase, late.pilot], ["racing", "b"], "Die Bots fährt ein Handy, das fertig ist");
assert.equal(tickRace(readyRace(loading, "a", 0), new Set(["a"]), 10).phase, "racing", "Auf getrennte Handys wartet niemand");

// Meldungen: nur eigene Plätze, Bots nur vom zuständigen Handy, nur endliche Zahlen.
const at = game.startAt, report = (rows: number[], events: number[] = []) => ({ race: 0, clock: 1, rows, events });
assert.ok(checkRaceReport(game, "a", report([...row(0, 10), ...row(3, 10)])));
assert.equal(checkRaceReport(game, "b", report(row(3, 10))), undefined, "Bens Handy fährt keine Bots");
assert.equal(checkRaceReport(game, "b", report(row(0, 10))), undefined, "Ben fährt nicht für Anna");
assert.equal(checkRaceReport(game, "b", report([], [100, 0, 0, 0, 0, 0, 0, 0])), undefined, "Auch keine Ereignisse für Anna");
assert.ok(checkRaceReport(game, "b", report([], [100, 1, 0, 0, 0, 0, 0, 0])));
for (const bad of [report([1, 2]), report([...row(1, Infinity)]), { ...report(row(1, 1)), race: 1 }, { ...report(row(1, 1)), clock: "x" }, report(row(1, 1), Array(8 * 41).fill(1)), { race: 0 }]) assert.equal(checkRaceReport(game, "b", bad as object), undefined);
assert.equal(checkRaceReport(game, "z", report([])), undefined);

// Zielzeiten: nicht vor der Raumuhr, nicht unmöglich schnell, einmalig, nicht für andere.
assert.throws(() => goalRace(game, "a", 0, 0, 80, at + 60_000), /Ungültige Zielzeit/);
assert.throws(() => goalRace(game, "a", 0, 0, 20, at + 90_000), /Ungültige Zielzeit/);
assert.throws(() => goalRace(game, "b", 0, 0, 80, at + 90_000), /anderes Handy/);
assert.throws(() => goalRace(game, "b", 0, 4, 80, at + 90_000), /anderes Handy/);
assert.throws(() => goalRace(game, "a", 1, 0, 80, at + 90_000), /vorbei/);
game = goalRace(game, "a", 0, 4, 78, at + 78_100);
assert.equal(game.endsAt, 0, "Ein Bot im Ziel drängt niemanden");
game = goalRace(game, "a", 0, 0, 80, at + 80_100);
assert.equal(game.endsAt, at + 80_100 + RACE_TIMES.closing);
assert.equal(goalRace(game, "a", 0, 0, 79, at + 81_000), game, "Die erste Zielzeit gilt");
const view = publicRace(game, at + 81_000);
assert.deepEqual([view.startIn, view.endsIn, view.startAt], [-81_000, RACE_TIMES.closing - 900, 0]);

// Wertung: Zeiten zuerst, dann der gefahrene Weg.
noteRaceReport(game, "a", report([...row(2, 500), ...row(3, 900), ...row(5, 100)]), at + 82_000);
noteRaceReport(game, "b", report(row(1, 700)), at + 82_000);
let scored = tickRace(game, all, game.endsAt);
assert.equal(scored.phase, "results");
assert.deepEqual(scored.results[0].order, [4, 0, 3, 1, 2, 5]);
assert.deepEqual(scored.totals, [7, 3, 2, 5, 10, 1]);
assert.throws(() => nextRace(game, 0, 0), /erst nach dem Ergebnis/);
assert.equal(tickRace(scored, all, scored.phaseAt + RACE_TIMES.results).race, 1, "Das nächste Rennen kommt auch von selbst");
scored = nextRace(scored, 0, at + 100_000);
assert.deepEqual([scored.phase, scored.race, scored.times.every(time => time === null), Object.keys(scored.ready).length], ["loading", 1, true, 0]);
assert.throws(() => readyRace(scored, "a", 0), /vorbei/);

// Sind alle Menschen da, wartet der Raum nicht auf Bots; danach steht das Rennen kurz.
let quick = goalRace(goalRace(start({ races: 1 }), "a", 0, 0, 80, at + 80_000), "b", 0, 1, 81, at + 81_000);
quick = tickRace(quick, all, at + 81_100);
assert.equal(quick.endsAt, at + 81_100 + RACE_TIMES.cheering);
quick = tickRace(quick, all, quick.endsAt);
assert.deepEqual([quick.phase, quick.winners], ["finished", ["a"]]);
const gone = tickRace(goalRace(start(), "a", 0, 0, 80, at + 80_000), new Set(["a"]), at + 80_100);
assert.equal(gone.endsAt, at + 80_100 + RACE_TIMES.cheering, "Auf getrennte Handys wartet niemand");
assert.equal(tickRace(start(), all, at + RACE_TIMES.limit).phase, "results", "Spätestens an der Höchstdauer endet das Rennen");

// Fällt das Handy mit den Bots aus, übernimmt ein anderes, das meldet.
let pilots: RaceGame = start();
noteRaceReport(pilots, "b", report(row(1, 5)), at + 5000);
assert.equal(tickRace(pilots, all, at + 5100).pilot, "b");
pilots = start();
noteRaceReport(pilots, "a", report(row(0, 5)), at + 5000); noteRaceReport(pilots, "b", report(row(1, 5)), at + 5000);
assert.equal(tickRace(pilots, all, at + 5100), pilots);
assert.equal(tickRace(pilots, new Set(["b"]), at + 5100).pilot, "b");

// Vorzeitiges Ende: gezählte Rennen bleiben, ohne eines gewinnt niemand.
assert.deepEqual(endRace(start(), at).winners, []);
const ended = endRace(tickRace(goalRace(start({ bots: false }), "b", 0, 1, 80, at + 80_000), all, at + 80_000 + RACE_TIMES.closing), at + 130_000);
assert.deepEqual([ended.phase, ended.winners, raceStandings(ended).map(entry => entry.place)], ["finished", ["b"], [1, 2]]);

// Aufbau für den Unity-Build: Plätze in Raumreihenfolge, Bots nur beim zuständigen Handy, letzte Orte erst nach dem Start.
const fresh = start(), setup = raceSetup(fresh, "b", true);
assert.deepEqual(setup.players.map(player => [player.id, player.slot, player.bot]), fresh.seats.map((seat, slot) => [seat.id, slot, !!seat.bot]));
assert.deepEqual([setup.type, setup.game, setup.viewer, setup.pilot, setup.reduced, setup.resume], ["setup", "kart", "b", false, true, ""]);
assert.equal(raceSetup(fresh, fresh.pilot, false).pilot, true);
assert.deepEqual([setup.track, setup.number, setup.times], [fresh.stops[0].track, fresh.stops[0].number, fresh.seats.map(() => 0)]);
noteRaceReport(fresh, "b", report(row(1, 5)), at + 5000);
assert.equal(raceSetup({ ...fresh, startIn: 1500 }, "b", false).resume, "", "Vor dem Start gibt es keinen letzten Ort");
assert.deepEqual(JSON.parse(raceSetup({ ...fresh, startIn: -5000 }, "b", false).resume), { rows: row(1, 5) });
const finishedOne = goalRace(start(), "b", 0, 1, 80.5, at + 81_000);
assert.deepEqual(raceSetup(finishedOne, "a", false).times.slice(0, 2), [0, 80.5], "Zielzeiten bleiben nach dem Neuladen erhalten");

// Fahrmeldungen aus Unity: gerundet, mit Rennen, und so vom Raum angenommen.
assert.deepEqual(raceReport({ type: "race", clock: 1.23456, rows: [1.00049, 2], events: [0.1234] }, 2), { race: 2, clock: 1.235, rows: [1, 2], events: [.123] });
assert.deepEqual(raceReport({ type: "race" }, 0), { race: 0, clock: 0, rows: [], events: [] });
assert.deepEqual([80.35, 5.007, 59.999, 0].map(raceTime), ["1:20,35", "0:05,01", "1:00,00", "0:00,00"]);
console.log("Rennregeln geprüft");

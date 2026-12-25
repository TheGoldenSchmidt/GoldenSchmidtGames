import { RACE_ROW, type RaceGame, type Versus } from "../shared/race";
import { unityFigure } from "./unityGames";

/** Nachrichten des Renn-Builds an die App (`Racing/RaceGame.Online.cs`). */
export interface RaceFrameMessage { type: string; kind?: string; clock?: number; rows?: number[]; events?: number[]; seat?: number; time?: number; fuel?: number; text?: string }

const short = (value: number) => Math.round(value * 1000) / 1000;

/** Rundet eine Fahrmeldung (JsonUtility schreibt lange Zahlen) und nennt ihr Rennen. */
export const raceReport = (message: RaceFrameMessage, race: number) => ({ race, clock: short(message.clock ?? 0), rows: (message.rows ?? []).map(short), events: (message.events ?? []).map(short) });

/** Aufbau eines Rennens: Strecke, Plätze und, nach einem Neuladen, die letzten Meldungen. */
export function raceSetup(game: RaceGame, viewer: string, reduced: boolean) {
  const stop = game.stops[game.race], rows = game.rows.flatMap(row => row?.length === RACE_ROW ? row : []);
  return {
    type: "setup", game: game.kind === "kart" ? "kart" : "trickytracks", viewer, reduced, sound: true, startIn: 0,
    track: stop.track, number: stop.number, seed: (game.seed + game.race * 7919) % 1_000_000, pilot: game.pilot === viewer, times: game.times.map(time => time ?? 0),
    // Im Versus beginnt nach einem Neuladen die laufende Runde neu, der Tank steht im Raum.
    versus: !!game.versus, resume: !game.versus && rows.length && (game.startIn ?? 0) < 0 ? JSON.stringify({ rows }) : "",
    players: game.seats.map((seat, slot) => ({ id: seat.id, slot, name: seat.name, figure: unityFigure(seat.characterId, slot), bot: !!seat.bot }))
  };
}

/** Versus: Wer fährt, mit Tank und Bestzeit aller Plätze (`RaceTurn` in `Racing/TrickyGame.Duel.cs`). */
export const raceTurn = (duel: Versus, times: RaceGame["times"], waited: number) => ({
  type: "race-turn", lap: duel.lap, tank: duel.tank, startIn: Math.round((duel.turnIn ?? 0) - waited), turn: duel.turn, rank: duel.rank, fuel: duel.fuel, times: times.map(time => time ?? 0)
});

/** 1:20,35 */
export function raceTime(seconds: number) {
  const hundredths = Math.round(seconds * 100);
  return `${Math.floor(hundredths / 6000)}:${String(Math.floor(hundredths / 100) % 60).padStart(2, "0")},${String(hundredths % 100).padStart(2, "0")}`;
}

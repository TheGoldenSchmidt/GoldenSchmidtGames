/**
 * Strecken der Rennspiele, wie sie der Unity-Build kennt (`Racing/Core/RaceTracks.cs`, `TrackGenerator.cs`).
 * Der .NET-Test `scripts/unity-race-sim-test` vergleicht diese Datei mit dem C#-Stand.
 */
export type RaceKind = "kart" | "tricky";
export const RACE_SIZES = ["kurz", "mittel", "lang"] as const;
export type RaceSize = (typeof RACE_SIZES)[number];

/** Feste Strecken in der Reihenfolge des Builds. */
export const RACE_TRACKS: Record<RaceKind, ReadonlyArray<{ name: string; size: RaceSize }>> = {
  kart: [
    { name: "Goldschmiede-Eiland", size: "kurz" },
    { name: "Himmelswerft", size: "mittel" },
    { name: "Goldgräberstollen", size: "lang" }
  ],
  tricky: [
    { name: "Goldene Schlucht", size: "mittel" },
    { name: "Neonnacht", size: "kurz" },
    { name: "Frostgrat", size: "mittel" },
    { name: "Titanenlauf", size: "lang" }
  ]
};

/** Zufallsstrecken: Die Nummer legt Strecke und Länge fest (von einschließlich, bis ausschließlich). */
export const RACE_NUMBERS: Record<RaceSize, readonly [number, number]> = { kurz: [0, 3000], mittel: [3000, 7000], lang: [7000, 10000] };

/** Eine gezogene Strecke: `track` zeigt auf eine feste; dahinter beginnt der Zufall mit `number`. */
export interface RaceStop { track: number; number: number }

export const isRandomStop = (kind: RaceKind, stop: RaceStop) => stop.track >= RACE_TRACKS[kind].length;
export function raceStopSize(kind: RaceKind, stop: RaceStop): RaceSize {
  if (!isRandomStop(kind, stop)) return RACE_TRACKS[kind][stop.track].size;
  return RACE_SIZES.find(size => stop.number < RACE_NUMBERS[size][1]) ?? "lang";
}
export const raceStopName = (kind: RaceKind, stop: RaceStop) => isRandomStop(kind, stop) ? `Zufallsstrecke ${stop.number}` : RACE_TRACKS[kind][stop.track].name;

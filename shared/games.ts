import type { GameDefinition, GameId } from "./types";
import type { RaceKind } from "./raceTracks";

/**
 * "schulterkampf": the tile of Super Schulterkampf – one fight with three lives (match `schulterkampfvoll`);
 * "golden-kombat": the tile of Golden Kombat – one duel (match `goldenkombat`). Both run like a free minigame.
 */
export type MinigameMode = "free-minigame" | "goldenschmidt" | "schulterkampf" | "golden-kombat";
export const isMinigameMode = (id: unknown): id is MinigameMode => id === "free-minigame" || id === "goldenschmidt" || id === "schulterkampf" || id === "golden-kombat";
export function isPartyMode(id: unknown): id is "party" | "roll-it-up" | MinigameMode {
  return id === "party" || id === "roll-it-up" || isMinigameMode(id);
}

/** Online-Rennen: Raumspiel → Fahrspiel im Unity-Build. */
export const RACE_KINDS: Partial<Record<GameId, RaceKind>> = { kart: "kart", "tricky-tracks": "tricky" };

export const GAMES: GameDefinition[] = [
  { id: "roll-it-up", name: "Roll It Up!", shortDescription: "Sammle sechs Utensilien in der Bauschale und erreiche den Jayspot.", minPlayers: 2, maxPlayers: 6, status: "ready" },
  { id: "party", name: "Inselparty", shortDescription: "Eine Insel, Trophäen, Items und gemeinsame Minispiele.", minPlayers: 2, maxPlayers: 6, status: "ready" },
  { id: "free-minigame", name: "Freies Minispiel", shortDescription: "Wählt ein Minispiel und spielt direkt gegeneinander.", minPlayers: 2, maxPlayers: 6, status: "ready" },
  { id: "goldenschmidt", name: "Schlag den GoldenSchmidt", shortDescription: "Zufällige Minispiele, einmalige Einsätze und ein Gesamtsieg.", minPlayers: 2, maxPlayers: 6, status: "ready" },
  { id: "schulterkampf", name: "Super Schulterkampf", shortDescription: "Plattformkampf mit drei Leben: Schaden sammeln, rausrempeln, als Letzter stehen.", minPlayers: 2, maxPlayers: 6, status: "ready" },
  { id: "golden-kombat", name: "Golden Kombat", shortDescription: "1 gegen 1 mit drei Fraktionen: Kombos, Spezialangriffe und zum Schluss die Fatality.", minPlayers: 2, maxPlayers: 2, status: "ready" },
  { id: "kart", name: "GoldenSchmidts Kart Adventure", shortDescription: "Party-Kart mit Drift, Items und Glück: einzeln oder als Grand Prix.", minPlayers: 2, maxPlayers: 6, status: "ready", onlineOnly: true },
  { id: "tricky-tracks", name: "GoldenSchmidts Tricky Tracks", shortDescription: "Alle starten gleichzeitig, wer die schnellste Linie fährt, gewinnt.", minPlayers: 2, maxPlayers: 6, status: "ready", onlineOnly: true },
  {
    id: "qwixx",
    name: "Qwixx",
    shortDescription: "Vier Farbreihen, sechs Würfel und Entscheidungen bei jedem Wurf.",
    minPlayers: 2,
    maxPlayers: 5,
    status: "ready"
  },
  {
    id: "durak",
    name: "Durak",
    shortDescription: "Angreifen, verteidigen und als Erster alle Karten loswerden.",
    minPlayers: 2,
    maxPlayers: 6,
    status: "ready"
  },
  {
    id: "kribbeln",
    name: "Kribbeln",
    shortDescription: "Sechs Würfel, wechselnde Farbaufgaben und spannende Kribbelfelder.",
    minPlayers: 2,
    maxPlayers: 5,
    status: "ready"
  },
  {
    id: "reihen-spiel",
    name: "Das Reihen Spiel",
    shortDescription: "Verteilt 13 Figuren verdeckt auf drei Linien und gewinnt die meisten.",
    minPlayers: 2,
    maxPlayers: 2,
    status: "ready",
    onlineOnly: true
  },
  {
    id: "fuenf-wege",
    name: "Die Fünf Wege",
    shortDescription: "Stellt 17 Figuren verdeckt auf fünf Wege und gewinnt den Clash.",
    minPlayers: 2,
    maxPlayers: 2,
    status: "ready",
    onlineOnly: true
  },
  {
    id: "quiz",
    name: "Goldwissen",
    shortDescription: "Wissen, Schätzen, Knobeln: Alle antworten gleichzeitig und verdeckt.",
    minPlayers: 2,
    maxPlayers: 6,
    status: "ready",
    onlineOnly: true
  },
  {
    id: "bluff",
    name: "Bluffbande",
    shortDescription: "Erfinde eine glaubhafte Antwort und finde die Wahrheit unter den Bluffs.",
    minPlayers: 2,
    maxPlayers: 6,
    status: "ready",
    onlineOnly: true
  },
  {
    id: "binokel",
    name: "Binokel",
    shortDescription: "Reizen, melden und mit dem richtigen Trumpf Stiche sammeln.",
    minPlayers: 2,
    maxPlayers: 4,
    status: "soon"
  }
];

/** Sections of the game selection, online and local; every ready game stands in exactly one. */
export const GAME_GROUPS: readonly { title: string; ids: readonly GameId[] }[] = [
  { title: "Kampfspiele", ids: ["golden-kombat", "schulterkampf"] },
  { title: "Rennspiele", ids: ["kart", "tricky-tracks"] },
  { title: "Partyspiele", ids: ["party", "roll-it-up", "quiz", "bluff"] },
  { title: "Karten, Würfel und Taktik", ids: ["qwixx", "kribbeln", "durak", "reihen-spiel", "fuenf-wege"] },
  { title: "Minispiele", ids: ["goldenschmidt", "free-minigame"] }
];

export function getGame(id: GameId): GameDefinition {
  const game = GAMES.find((entry) => entry.id === id);
  if (!game) throw new Error(`Unbekanntes Spiel: ${id}`);
  return game;
}

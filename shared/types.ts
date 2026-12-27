export type GameId = "qwixx" | "durak" | "kribbeln" | "reihen-spiel" | "fuenf-wege" | "binokel" | "party" | "roll-it-up" | "free-minigame" | "goldenschmidt" | "schulterkampf" | "golden-kombat" | "quiz" | "bluff" | "kart" | "tricky-tracks";

export type QwixxColor = "red" | "yellow" | "green" | "blue";

export interface QwixxDice {
  white: [number, number];
  colors: Record<QwixxColor, number | null>;
}

export interface QwixxSheet {
  playerId: string;
  playerName: string;
  marks: Record<QwixxColor, number[]>;
  locks: QwixxColor[];
  failedThrows: number;
}

export interface QwixxGameState {
  playerOrder: string[];
  sheets: Record<string, QwixxSheet>;
  turnIndex: number;
  round: number;
  phase: "awaiting-roll" | "white-choice" | "color-choice" | "finished";
  dice?: QwixxDice;
  whiteChoices: Partial<Record<string, QwixxColor | null>>;
  closedRows: QwixxColor[];
  winnerIds: string[];
  log: string[];
}

export type DurakSuit = "clubs" | "diamonds" | "hearts" | "spades";
export type DurakRank = "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A";

export interface DurakCard {
  id: string;
  suit: DurakSuit;
  rank: DurakRank;
}

export interface DurakTablePair {
  attack: DurakCard;
  defense?: DurakCard;
  attackPlayedBy: string;
  defensePlayedBy?: string;
  attackIllegal?: boolean;
  defenseIllegal?: boolean;
}

export interface DurakGameState {
  playerOrder: string[];
  playerNames: Record<string, string>;
  hands: Record<string, DurakCard[]>;
  handCounts: Record<string, number>;
  deck: DurakCard[];
  trumpSuit: DurakSuit;
  trumpCard: DurakCard;
  attackerId: string;
  defenderId: string;
  phase: "attack" | "defend" | "throw-in" | "finished";
  table: DurakTablePair[];
  maxAttackCards: number;
  defenderTakes: boolean;
  finishedPlayerIds: string[];
  durakId: string | null;
  cheatMode: boolean;
  cheatBannedPlayerIds: string[];
  accusationUsedPlayerIds: string[];
  log: string[];
}

export interface GameDefinition {
  id: GameId;
  name: string;
  shortDescription: string;
  minPlayers: number;
  maxPlayers: number;
  status: "ready" | "soon";
  /** Nur in Online-Räumen; die Fassung für ein Handy liegt in Rich’s Universe. */
  onlineOnly?: boolean;
}

export interface Player {
  id: string;
  name: string;
  connected: boolean;
  ready: boolean;
  score: number;
  characterId?: import("./characters").CharacterId;
  bot?: boolean;
}

export interface RoomConfig {
  gameId: GameId;
  playerCount: number;
  durakCheatMode?: boolean;
  /** Das Reihen Spiel: Stufe 1 (ein Durchgang) oder 2 (zwei Durchgänge). */
  reihenLevel?: import("./reihenSpiel").ReihenLevel;
  /** Die Fünf Wege: Serie über Best of 1, 3 oder 5. */
  wegeFormat?: import("./fuenfWege").WegeFormat;
  bluffLength?: import("./bluff").BluffLength;
  /** Goldwissen: Anzahl der Fragen. */
  quizLength?: import("./quiz").QuizLength;
  /** Goldwissen: Wissensfragen, Logikrätsel oder beides. */
  quizTopics?: import("./quiz").QuizTopics;
  /** GoldenSchmidts Kart Adventure und GoldenSchmidts Tricky Tracks: Rennen, Strecken und Bots. */
  race?: import("./race").RaceOptions;
  party?: import("./party").PartyOptions;
  minigames?: import("./minigameModes").MinigameOptions;
}

export interface RoomState {
  /** Stable across reconnects; replaced for every new game in the same room. */
  statisticsId?: string;
  code: string;
  hostId: string;
  players: Player[];
  config: RoomConfig;
  phase: "lobby" | "playing";
  /** Personen, die in der laufenden Partie nicht mitspielen; sie erhalten keinen Spielstand. */
  sittingOut?: string[];
  /** Nur für Aussetzende: Die Partie ist vorbei, der Raum kann zurück in die Lobby. */
  gameOver?: boolean;
  game?: QwixxGameState;
  durakGame?: DurakGameState;
  kribbelnGame?: import("./kribbeln").KribbelnGame;
  reihenGame?: import("./reihenSpiel").ReihenGame;
  wegeGame?: import("./fuenfWege").WegeGame;
  bluffGame?: import("./bluff").BluffGame;
  quizGame?: import("./quiz").QuizGame;
  /** Fragen, die dieser Raum schon hatte; bleibt im Raumkern. */
  quizSeen?: string[];
  raceGame?: import("./race").RaceGame;
  partyGame?: import("./party").PartyGame;
  /** Private to the receiving player, including while the room is in the lobby. */
  sessionToken?: string;
  moveSequence?: number;
  partyToken?: string;
  partyTest?: { seed: number; commandSeq?: number };
}

export interface GuestProfile {
  id: string;
  username: string;
  characterId?: import("./characters").CharacterId;
}

export interface Ack<T = undefined> {
  retryable?: boolean;
  ok: boolean;
  data?: T;
  error?: string;
}

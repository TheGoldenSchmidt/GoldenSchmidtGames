/**
 * Fight training for developers: a match of the real rules on this device only, the developer against
 * a training partner. It never touches a room; the developer view drives it with one 50-ms step at a
 * time and may pause or step singly. `scripts/fight-training-test.ts` drives the same functions.
 */
import { advanceMatch, botMatchInput, createMatch, MATCH_STEP, publicMatch, setMatchControl } from "../../shared/matches/framework";
import type { CharacterId } from "../../shared/characters";
import type { MatchState } from "../../shared/matches/types";
import type { CombatDebug, TrainingMode } from "../../shared/matches/combat/training";
import { fightDebug, setFightDamage, startFightTraining, stickDir, type FightState } from "../../shared/matches/schulterkampf";
import { attackDirection, dirOf, GK, kombatDebug, figureFaction, setKombatValues, startKombatTraining, type Faction, type KombatState } from "../../shared/matches/goldenKombat";

export type TrainingGame = "schulterkampfvoll" | "goldenkombat";
export const TRAINING_GAMES: readonly { id: TrainingGame; name: string; value: string }[] = [
  { id: "schulterkampfvoll", name: "Super Schulterkampf", value: "Schaden in %" },
  { id: "goldenkombat", name: "Golden Kombat", value: "Energie" }
];
/** Id of the training partner (a bot of the match). */
export const PARTNER = "trainingspartner";
/** Fixed start value: the same set-up every time. */
const SEED = 0x7a11;

export interface TrainingSetup {
  game: TrainingGame; mode: TrainingMode; me: string;
  characters?: [CharacterId | undefined, CharacterId | undefined];
  /** Golden Kombat: own faction, then the partner's; figures with fixed skills keep their own. */
  factions?: [Faction, Faction];
}

/** A new training match: the developer on the left, the partner on the right, already fighting. */
export function createTraining(setup: TrainingSetup): MatchState {
  const [mine, partner] = setup.characters ?? [];
  const s = createMatch(setup.game, [
    { id: setup.me, style: 0, ...(mine ? { characterId: mine } : {}) },
    { id: PARTNER, style: 1, bot: true, ...(partner ? { characterId: partner } : {}) }
  ], SEED);
  setTrainingMode(s, setup.mode, trainingFactions(setup));
  return s;
}

/** The factions of a training: a figure with fixed skills keeps its own. */
export const trainingFactions = ({ characters = [undefined, undefined], factions = ["garde", "garde"] }: Pick<TrainingSetup, "characters" | "factions">): [Faction, Faction] =>
  [figureFaction(characters[0]) ?? factions[0], figureFaction(characters[1]) ?? factions[1]];

export function setTrainingMode(s: MatchState, mode: TrainingMode, factions: [Faction, Faction] = ["garde", "garde"]) {
  if (s.id === "goldenkombat") {
    const [me] = s.players;
    startKombatTraining(s as KombatState, mode, { [me.id]: factions[0], [PARTNER]: factions[1] });
  } else startFightTraining(s as FightState, mode);
}

/** One 50-ms step: the partner sends its input like a device, then the rules run. */
export function trainingStep(s: MatchState) {
  const partner = s.players.find(p => p.id === PARTNER)!;
  setMatchControl(s, PARTNER, botMatchInput(s, PARTNER), partner.inputSeq + 1, s.time);
  advanceMatch(s, s.time + MATCH_STEP);
}

/** A control packet of the developer at the current simulation time (sequence numbers ascending). */
export function trainingControl(s: MatchState, me: string, input: unknown, seq: number) {
  return setMatchControl(s, me, input, seq, s.time);
}

export const trainingView = (s: MatchState, viewer: string) => publicMatch(s, viewer);

export function trainingDebug(s: MatchState, viewer: string): CombatDebug {
  return s.id === "goldenkombat" ? kombatDebug(s as KombatState, viewer) : fightDebug(s as FightState, viewer);
}

/** The developer's current stick direction as the rules read it (for the data panel over Unity). */
export function trainingDirName(s: MatchState, viewer: string) {
  const input = s.players.find(p => p.id === viewer)?.input ?? { x: 0, y: 0, hb: false };
  if (s.id !== "goldenkombat") return ["neutral", "seitlich", "oben", "unten"][stickDir(input.x, input.y)];
  const game = (s as KombatState).game, me = game.players[viewer];
  if (!me) return "–";
  const direction = game.controlsVersion === 2 && input.hb ? attackDirection : dirOf;
  return ["neutral", "vor", "zurück", "runter", "hoch", "hoch-vor", "hoch-zurück", "runter-vor", "runter-zurück"][direction(input.x, input.y, me.face)];
}

/** The value the training tools set: damage in % (Schulterkampf) or energy (Golden Kombat). */
export function trainingValue(s: MatchState, id: string) {
  const fighter = (s.game as { players: Record<string, { dmg?: number; hp?: number }> }).players[id];
  return s.id === "goldenkombat" ? fighter.hp! : fighter.dmg!;
}
export function setTrainingValue(s: MatchState, id: string, value: number) {
  if (s.id === "goldenkombat") setKombatValues(s as KombatState, id, { hp: value });
  else setFightDamage(s as FightState, id, value);
}
/** Golden Kombat: a full meter for the super and the breaker. */
export function fillMeter(s: MatchState, id: string) {
  if (s.id === "goldenkombat") setKombatValues(s as KombatState, id, { meter: GK.meterMax });
}
/** Steps the presets offer for the value. */
export const VALUE_PRESETS: Record<TrainingGame, readonly number[]> = {
  schulterkampfvoll: [0, 50, 100, 150],
  goldenkombat: [GK.hp, 50, 20, 1]
};

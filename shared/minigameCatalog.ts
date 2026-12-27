import { ACTION_MINI_IDS, ARENA_META, isArenaId, type ArenaId } from "./partyArena";
import { MATCH_IDS, MATCH_MODULES, isMatchId, matchEligible, playerRange, type MatchId } from "./matches/framework";
import { COURSE_IDS } from "./matches/parcoursCourses";
import { VIEW_VARIANT_IDS } from "./minigameLooks";

/**
 * All digital minigames that rooms can play. Only the released ones (`READY_MINI_IDS`) are drawn;
 * all others wait under "Noch in Bearbeitung" and can only be picked there by hand.
 */
export type PlayableMiniId = ArenaId | MatchId;
/** Match games moved to the first generation; they stay playable but are not "new" (Wippenwerk: its seesaws now are part of Kreiselkurs). */
export const FIRST_GEN_MATCH_IDS: readonly MatchId[] = ["hooks", "chaosrun", "wippenwerk"];
/** The obstacle runs; each one is a standalone minigame with its own entry in every pool. */
export const PARCOURS_RUN_IDS: readonly MatchId[] = COURSE_IDS;
export const isParcoursRun = (id: unknown): id is MatchId => typeof id === "string" && (PARCOURS_RUN_IDS as readonly string[]).includes(id);
/** Match games that are only a view of another minigame (Turmsicht = Tank Trouble in 3rd/1st person) are left out. */
/** Match games with a tile of their own (Super Schulterkampf with three lives, Golden Kombat): played through their own mode, never drawn or chosen as a minigame. */
export const STANDALONE_MATCH_IDS: readonly MatchId[] = ["schulterkampfvoll", "goldenkombat"];
export const NEW_MATCH_IDS: readonly MatchId[] = MATCH_IDS.filter(id => !FIRST_GEN_MATCH_IDS.includes(id) && !VIEW_VARIANT_IDS.includes(id) && !STANDALONE_MATCH_IDS.includes(id));
export const FIRST_GEN_MINI_IDS: readonly PlayableMiniId[] = [...FIRST_GEN_MATCH_IDS, ...ACTION_MINI_IDS];
export const PLAYABLE_MINI_IDS: readonly PlayableMiniId[] = [...NEW_MATCH_IDS, ...FIRST_GEN_MINI_IDS];
export const isPlayableMini = (id: unknown): id is PlayableMiniId => typeof id === "string" && (isArenaId(id) || (isMatchId(id) && !VIEW_VARIANT_IDS.includes(id) && !STANDALONE_MATCH_IDS.includes(id)));
/**
 * Released minigames: drawn at random and listed under "Freies Minispiel". A minigame moves out of the workshop by joining
 * this list once it is accepted; a Unity view is not required (without one it plays in the web view).
 */
export const READY_MINI_IDS: readonly PlayableMiniId[] = ["tanks", "bombs", "lava", "sumo", "bumpercars", "snowball", "schulterkampf", "tuerenlotto", "kreiselkurs", "standhaft",
  "quickdraw", "trails", "pong", "tower", "towersurvival", "racer", "glibberflut", "geisterpfad", "fallklappen", "windkanal", "kletterwand"];
export const WORKSHOP_LABEL = "Noch in Bearbeitung";
export const WORKSHOP_MINI_IDS: readonly PlayableMiniId[] = PLAYABLE_MINI_IDS.filter(id => !READY_MINI_IDS.includes(id));
export const isWorkshopMini = (id: unknown): id is PlayableMiniId => typeof id === "string" && (WORKSHOP_MINI_IDS as readonly string[]).includes(id);

export function miniName(id: PlayableMiniId) { return isMatchId(id) ? MATCH_MODULES[id].meta.name : ARENA_META[id].name; }
export function miniEligible(id: PlayableMiniId, players: number) { return isMatchId(id) ? matchEligible(id, players) : players >= 1 && players <= 6; }
export function miniPlayerHint(id: PlayableMiniId) { return isMatchId(id) ? `${playerRange(id)} Spieler` : "1–6 Spieler"; }

/**
 * Game family for the draw: variants of one game (and all obstacle runs) count as one family,
 * so the random order mixes genres instead of repeating one.
 */
export function miniFamily(id: PlayableMiniId): string {
  const key: string = id;
  if (key === "standhaft" || key === "wippenwerk" || isParcoursRun(key)) return "parcours";
  return ({ tankview: "tanks", towersurvival: "tower", racertilt: "racer", schulterkampfvoll: "schulterkampf" } as Record<string, string>)[key] ?? key;
}

/**
 * Draw pool for a room, every minigame (each obstacle run too) as one entry. Whoever is the last one
 * left in a running party plays the arenas from the workshop: only they work alone.
 */
export function miniPool(players: number): PlayableMiniId[] {
  const ready = READY_MINI_IDS.filter(id => miniEligible(id, players));
  return ready.length ? ready : WORKSHOP_MINI_IDS.filter(id => miniEligible(id, players));
}

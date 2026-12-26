import { GAME_GROUPS } from "../../shared/games";
import { isPlayableMini, type PlayableMiniId } from "../../shared/minigameCatalog";
import type { GameId, RoomState } from "../../shared/types";

/** The game played last on this phone; "Raum erstellen" starts with it. */
export interface LastGame { gameId: GameId; miniId?: PlayableMiniId }
const KEY = "spielraum.last-game.v1";

export function rememberLastGame({ config }: RoomState) {
  const last: LastGame = { gameId: config.gameId };
  if (config.gameId === "free-minigame") last.miniId = config.minigames?.miniId;
  try { localStorage.setItem(KEY, JSON.stringify(last)); } catch { /* Only a convenience. */ }
}

/** Undefined without a game so far, or when the app no longer offers it. */
export function loadLastGame(): LastGame | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as LastGame | null;
    if (!saved || !GAME_GROUPS.some(group => group.ids.includes(saved.gameId))) return undefined;
    return { gameId: saved.gameId, miniId: isPlayableMini(saved.miniId) ? saved.miniId : undefined };
  } catch { return undefined; }
}

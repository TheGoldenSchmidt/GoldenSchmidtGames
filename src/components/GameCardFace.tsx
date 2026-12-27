import type { GameDefinition } from "../../shared/types";

/** "2–6 Spieler", or "2 Spieler" for a fixed number of players. */
export function playerRange(game: GameDefinition) {
  return `${game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers}–${game.maxPlayers}`} Spieler`;
}

/** `players` replaces the player range, e.g. for games against bots on this device. */
export function GameCardFace({ game, players }: { game: GameDefinition; players?: string }) {
  const kind = { durak: "Karten", qwixx: "Würfel", kribbeln: "Würfel", "reihen-spiel": "Taktik", "fuenf-wege": "Taktik", party: "Brettspiel",
    "roll-it-up": "Brettspiel", "free-minigame": "Minispiel", goldenschmidt: "Wettbewerb", schulterkampf: "Kampf", "golden-kombat": "Kampf", quiz: "Quiz", bluff: "Bluffspiel", kart: "Rennen", "tricky-tracks": "Rennen", binokel: "Karten" }[game.id];
  return <CardFace art={game.id === "tricky-tracks" ? "trickytracks" : game.id} name={game.name} meta={`${players ?? playerRange(game)} · ${kind}`}/>;
}

export function CardFace({ art, name, meta }: { art: string; name: string; meta: string }) {
  return <>
    <span className={`game-art game-art--${art}`} aria-hidden="true"/>
    <span className="game-shelf__caption"><strong>{name}</strong><small>{meta}</small></span>
  </>;
}

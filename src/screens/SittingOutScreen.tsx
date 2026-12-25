import { getGame } from "../../shared/games";
import type { RoomState } from "../../shared/types";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";

/** Die Partie läuft ohne diese Person: Sie hatte keinen Platz oder war beim Start getrennt. Danach geht es in die gemeinsame Lobby. */
export function SittingOutScreen({ room, onBack, onLobby }: { room: RoomState; onBack: () => void; onLobby: () => void }) {
  const playing = room.players.filter(player => !room.sittingOut?.includes(player.id)), over = room.gameOver;
  return <main className="page iw-menu screen-enter">
    <IslandWorld />
    <ScreenHeader title="Kurze Pause" onBack={onBack} />
    <section className="page__content">
      <section className="iw-card" aria-labelledby="sitting-out-title">
        <h2 id="sitting-out-title" className="iw-plank iw-card__title">{getGame(room.config.gameId).name}</h2>
        <p className="iw-card__lead" role="status">{over ? "Die Partie ist vorbei." : "Diese Partie läuft ohne dich. Bei der nächsten bist du wieder dabei."}</p>
        <ul className="sitting-out__players" aria-label="In dieser Partie">
          {playing.map(player => <li key={player.id}><CharacterAvatar id={player.characterId} decorative /><span>{player.name}</span></li>)}
        </ul>
      </section>
      {over ? <button className="button button--primary button--wide" onClick={onLobby}>Zurück zur Lobby</button>
        : <p className="iw-note">Bleib hier: Nach der Partie geht es für alle in die Lobby.</p>}
    </section>
  </main>;
}

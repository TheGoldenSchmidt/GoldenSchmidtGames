import { Fragment, useMemo, useState } from "react";
import { GameTile, UnityGameTile } from "../components/GameTile";
import { WorkshopShelf } from "../components/WorkshopShelf";
import { GAME_GROUPS, getGame, isPartyMode, RACE_KINDS } from "../../shared/games";
import type { PlayableMiniId } from "../../shared/minigameCatalog";
import type { GameId } from "../../shared/types";
import {isCharacterId,type CharacterId} from "../../shared/characters";
import { CharacterGallery } from "../components/RoomGalleries";
import { ScreenHeader } from "../components/ScreenHeader";
import { IslandWorld } from "../components/IslandWorld";
import { RELEASED_UNITY_GAMES, TEST_UNITY_GAMES, UNITY_LOAD_NOTE, type UnityGameId } from "../unityGames";
import { MenuIcon } from "../components/MenuIcon";
import { useBackStep } from "../lib/backNavigation";

/** `games`: the main list; `unity`: Unity minigames and developer tools. */
export type LocalSection = "games" | "unity";

/** The sections of the game selection with the games that run on one phone: against bots, alone (races) or passed around. */
const localGroups = GAME_GROUPS.map(group => ({ ...group, ids: group.ids.filter(id => isPartyMode(id) || RACE_KINDS[id] || !getGame(id).onlineOnly) }));
/** Races: room game → the same game alone on this phone. */
const SOLO_RACES: Partial<Record<GameId, UnityGameId>> = { kart: "kart", "tricky-tracks": "trickytracks" };
const isTableGame = (id: GameId) => !isPartyMode(id) && !RACE_KINDS[id];
/** Bot seats a game against bots offers: up to five, one for a duel. */
const botRange = (maxPlayers: number) => { const most = Math.min(5, maxPlayers - 1); return most === 1 ? "1 Bot" : `1–${most} Bots`; };

export function LocalSetupScreen({
  section = "games",
  onSection,
  onPractice,
  onFightTraining,
  onRace,
  online = true,
  onUnity,
  onUnityRollItUp,
  onBack,
  onTest,
  onStart
}: {
  section?: LocalSection;
  onSection?: (section: LocalSection) => void;
  onPractice?: () => void;
  /** Developer tool: fight training against a partner with the hit overlay (admins and developers only). */
  onFightTraining?: () => void;
  /** Released Unity games, open to everyone; they need a connection to load. */
  onRace: (id: UnityGameId) => void;
  online?: boolean;
  /** Unity test games (admins and developers only). */
  onUnity?: (id: UnityGameId) => void;
  /** Developer test: Roll It Up! against bots with the Unity board (admins and developers only). */
  onUnityRollItUp?: () => void;
  onBack: () => void;
  /** Party modes run with bots on this device (local table host, also offline). */
  onTest: (gameId: GameId, miniId?: PlayableMiniId) => void;
  onStart: (gameId: GameId, names: string[], options?: { durakCheatMode: boolean; characters:CharacterId[] }) => void;
}) {
  const [gameId, setGameId] = useState<GameId>("qwixx");
  const game = getGame(gameId);
  const [settingUp, setSettingUp] = useState(false);
  const [count, setCount] = useState(2);
  const [characters,setCharacters]=useState<Array<CharacterId|undefined>>([]);
  const [names, setNames] = useState(["Spieler 1", "Spieler 2"]);
  const [durakCheatMode, setDurakCheatMode] = useState(false);

  const visibleNames = useMemo(
    () => Array.from({ length: count }, (_, index) => names[index] ?? `Spieler ${index + 1}`),
    [count, names]
  );

  function changeCount(value: number) {
    setCount(value);
  }
  const unity = section === "unity" && !settingUp;
  // Back gesture: leave the player setup or the Unity list first.
  useBackStep(() => settingUp ? setSettingUp(false) : onSection?.("games"), settingUp || unity);
  const hasLab = Boolean(onPractice || onFightTraining || onUnity || onUnityRollItUp);

  return (
    <main className="page iw-menu local-setup screen-enter">
      <IslandWorld />
      <ScreenHeader title={settingUp ? game.name : unity ? "Unity-Minispiele" : "Lokal spielen"} onBack={settingUp ? () => setSettingUp(false) : unity ? () => onSection?.("games") : onBack} />
      {settingUp ? <>
      <div className="page__content">
        <section className="local-setup__players" aria-label="Mitspieler">
          <div className="local-player-count">
            <h2>Spielerzahl</h2>
            <div className="stepper">
              <button aria-label="Spieler entfernen" onClick={() => changeCount(count - 1)} disabled={count <= game.minPlayers}>−</button>
              <strong aria-live="polite">{count}</strong>
              <button aria-label="Spieler hinzufügen" onClick={() => changeCount(count + 1)} disabled={count >= game.maxPlayers}>+</button>
            </div>
          </div>
          {visibleNames.map((name, index) => (
            <div className="local-player-setup" key={index}>
              <label className="local-player-name">
                <span>Spieler {index + 1}</span>
                <input value={name} maxLength={24} aria-label={`Name von Spieler ${index + 1}`}
                  onChange={event => {
                    const next = [...names];
                    next[index] = event.target.value;
                    setNames(next);
                  }}/>
              </label>
              <CharacterGallery title={`Figur von Spieler ${index + 1}`} characterId={characters[index]} previewIndex={index}
                onChange={id => {
                  const next = [...characters];
                  next[index] = id;
                  setCharacters(next);
                }}/>
            </div>
          ))}

        {gameId === "durak" && (
          <label className="option-toggle">
            <span><strong>Schummelmodus</strong><small>Erlaubt bewusst falsches Decken und Nachlegen mit Verdachtsmeldungen.</small></span>
            <input type="checkbox" checked={durakCheatMode} onChange={(event) => setDurakCheatMode(event.target.checked)} />
          </label>
        )}
        </section>
      </div>
      <div className="sticky-action">
        <button className="button button--primary button--wide" disabled={visibleNames.some((_,i)=>!isCharacterId(characters[i]))} onClick={() => onStart(gameId, visibleNames.map((name, index) => name.trim() || `Spieler ${index + 1}`), { durakCheatMode, characters:characters.slice(0,count) as CharacterId[] })}>
          {game.name} starten
        </button>
      </div>
      </> : unity ? <nav className="page__content game-shelf" aria-label="Unity-Minispiel auswählen">
        <p className="iw-note game-shelf__note">{UNITY_LOAD_NOTE}</p>
        {onUnity&&TEST_UNITY_GAMES.map(entry=><button key={entry.id} className="practice-entry iw-card" onClick={()=>onUnity(entry.id)}><strong>{entry.name}</strong><span>{entry.text}</span><small>{entry.note}</small></button>)}
        {(onPractice||onFightTraining||onUnityRollItUp)&&<h2 className="iw-plank game-shelf__group">Entwicklung</h2>}
        {onUnityRollItUp&&<button className="practice-entry iw-card" onClick={onUnityRollItUp}><strong>Roll It Up! (Unity)</strong><span>Bauschale oder Grinder als Unity-Brett gegen Bots; Regeln und Minispiele wie im Original.</span><small>Nur Admin/Entwicklung</small></button>}
        {onFightTraining&&<button className="practice-entry iw-card" onClick={onFightTraining}><strong>Kampftraining</strong><span>Super Schulterkampf oder Golden Kombat gegen einen Trainingspartner, mit Trefferbild.</span><small>Nur Admin/Entwicklung · auch offline</small></button>}
        {onPractice&&<button className="practice-entry iw-card" onClick={onPractice}><strong>Proberaum</strong><span>Eine Insel für Bewegung, Hindernisse und Animationen.</span><small>Ohne Zeitlimit · auch offline</small></button>}
      </nav> : <nav className="page__content game-shelf" aria-label="Spiel auswählen">
        <p className="iw-note game-shelf__note">Du gegen Bots auf diesem Handy, auch ohne Internet.</p>
        {localGroups.map(group => <Fragment key={group.title}>
          <h2 className="iw-plank game-shelf__group">{group.title}</h2>
          {group.ids.some(id => RACE_KINDS[id]) && <p className="iw-note game-shelf__note">{online ? "Der erste Start lädt ca. 17 MB." : "Die Rennspiele brauchen eine Internetverbindung."}</p>}
          {group.ids.some(isTableGame) && <p className="iw-note game-shelf__note">Ihr spielt gemeinsam und reicht dieses Handy herum.</p>}
          {group.ids.map(id => {
            const entry = getGame(id), race = RELEASED_UNITY_GAMES.find(game => game.id === SOLO_RACES[id]);
            if (race) return <UnityGameTile key={id} game={race} disabled={!online} onSelect={() => onRace(race.id)}/>;
            if (isPartyMode(id)) return <GameTile key={id} game={entry} players={botRange(entry.maxPlayers)} onSelect={() => onTest(id)}/>;
            return <GameTile key={id} game={entry} onSelect={() => {
              setGameId(id);
              changeCount(Math.max(entry.minPlayers, Math.min(entry.maxPlayers, count)));
              setSettingUp(true);
            }}/>;
          })}
        </Fragment>)}
        <WorkshopShelf onSelect={id => onTest("free-minigame", id)}/>
        {hasLab&&<button className="iw-slab iw-slab--stone shelf-slab" onClick={()=>onSection?.("unity")}>
          <span className="iw-slab__face"><MenuIcon name="crown"/><span className="shelf-slab__copy"><strong>Unity-Minispiele</strong><small>{TEST_UNITY_GAMES.length} Spiele gegen Bots{onPractice?" · Proberaum":""}</small></span><MenuIcon name="next"/></span>
        </button>}
      </nav>}

    </main>
  );
}

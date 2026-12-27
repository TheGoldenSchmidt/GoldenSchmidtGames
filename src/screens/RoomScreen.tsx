import { isPartyMode, RACE_KINDS } from "../../shared/games";
import { RaceSettings } from "../components/RaceSettings";
import type { RaceOptions } from "../../shared/race";
import { useEffect, useMemo, useState } from "react";
import { getGame } from "../../shared/games";
import type { GameId, GuestProfile, RoomState } from "../../shared/types";
import { ScreenHeader } from "../components/ScreenHeader";
import { IslandWorld } from "../components/IslandWorld";
import { HostInvite } from "../nearby/Pairing";
import { copyText, shareInvite } from "../lib/invite";
import { socket } from "../lib/socket";
import { PartySettings } from "../components/PartySettings";
import { MinigameSettings } from "../components/MinigameSettings";
import { fixedMini, isMinigameMode, MINIGAME_DEFAULTS, minigameOptions, type MinigameOptions } from "../../shared/minigameModes";
import { isWorkshopMini, miniPool } from "../../shared/minigameCatalog";
import { defaultLook } from "../../shared/minigameLooks";
import { hasUnityMatch } from "../unityMatch";
import type { PartyOptions } from "../../shared/party";
import { BLUFF_DEFAULT_LENGTH, BLUFF_LENGTHS, isBluffLength, type BluffLength } from "../../shared/bluff";
import { isQuizLength, isQuizTopics, QUIZ_DEFAULT_LENGTH, QUIZ_DEFAULT_TOPICS, QUIZ_LENGTHS, QUIZ_TOPICS } from "../../shared/quiz";
import { isWegeFormat, WEGE_FORMATS, winsNeeded, type WegeFormat } from "../../shared/fuenfWege";
import { GameGallery, CharacterGallery } from "../components/RoomGalleries";
import {CharacterAvatar} from "../components/CharacterAvatar";
import {preloadFigures} from "../figures/catalog";
import { webglAvailable } from "../lib/webgl";
import { prefetchUnityBuild } from "../unityPrefetch";
import { characterId, characterName, type CharacterId } from "../../shared/characters";

const unityMini = (id: string) => hasUnityMatch(id) && defaultLook(id)?.renderer === "unity";
/** Whether the room's game can bring a minigame drawn by Unity by default (fixed minigame or the draw pool). */
export function lobbyCanBringUnity(room: RoomState) {
  const id = room.config.gameId;
  if (RACE_KINDS[id]) return true;
  try {
    if (isMinigameMode(id)) {
      const options = minigameOptions(room.config.minigames), fixed = fixedMini(id, options);
      return fixed ? unityMini(fixed) : miniPool(room.config.playerCount).some(unityMini);
    }
    return isPartyMode(id) && miniPool(room.config.playerCount).some(unityMini);
  } catch {
    return false;
  }
}

export function RoomScreen({
  profile,
  initialRoom,
  onBack,
  onLeave,
  onClose,
  onGameStart
}: {
  profile: GuestProfile;
  initialRoom: RoomState;
  onBack: () => void;
  /** Frees the own seat and returns to the start menu; reports an error otherwise. */
  onLeave: (done: (error?: string) => void) => void;
  /** Host only: closes the room for everyone. */
  onClose: (done: (error?: string) => void) => void;
  onGameStart: (room: RoomState) => void;
}) {
  const [room, setRoom] = useState(initialRoom);
  const [copied, setCopied] = useState<"code" | "link">();
  const [inviteError, setInviteError] = useState("");
  const [error, setError] = useState("");
  const [exit, setExit] = useState<"idle" | "confirm" | "busy">("idle");
  const [choosingHost, setChoosingHost] = useState(false);
  const viewerIndex = room.players.findIndex(player => player.id === profile.id);
  const botCount = room.players.filter(player => player.bot).length;
  const myFigure = room.players[viewerIndex]?.characterId;
  const isHost = room.hostId === profile.id;
  const connectedCount = room.players.filter((player) => player.connected).length;
  const readyCount = room.players.filter((player) => player.connected && player.ready).length;
  const currentPlayerReady = room.players.find((player) => player.id === profile.id)?.ready ?? false;
  const game = getGame(room.config.gameId);
  // More people than seats: the host and whoever is ready first play, everyone else sits this game out.
  const seats = room.config.playerCount, surplus = connectedCount > seats;
  const noSeat = surplus && !isHost && !currentPlayerReady && room.players.filter(player => player.connected && player.ready && player.id !== room.hostId).length >= seats - 1;
  const options = useMemo(
    () => Array.from({ length: game.maxPlayers - game.minPlayers + 1 }, (_, index) => game.minPlayers + index),
    [game]
  );

  useEffect(() => {
    const update = (nextRoom: RoomState) => setRoom(nextRoom);
    const start = (nextRoom: RoomState) => onGameStart(nextRoom);
    socket.on("room:updated", update);
    socket.on("game:started", start);
    return () => {
      socket.off("room:updated", update);
      socket.off("game:started", start);
    };
  }, [onGameStart]);

  useEffect(()=>{void preloadFigures(room.players.map(p=>p.characterId)).catch(()=>{});},[room.players.map(p=>p.characterId).join()]);
  // Party modes can bring Unity minigames (Freies Minispiel and the fight tiles start right with the intro):
  // the lobby already warms the browser cache with the Unity build, so nobody downloads it while the room waits.
  const unityAhead=lobbyCanBringUnity(room);
  useEffect(()=>{if(unityAhead&&webglAvailable())void prefetchUnityBuild();},[unityAhead]);

  function configure(gameId: GameId, playerCount: number, durakCheatMode = room.config.durakCheatMode ?? false, party:PartyOptions|undefined=room.config.party, minigames:MinigameOptions|undefined=room.config.minigames, reihenLevel=room.config.reihenLevel, wegeFormat=room.config.wegeFormat, quizLength=room.config.quizLength, quizTopics=room.config.quizTopics) {
    setError("");
    socket.emit("room:configure", { gameId, playerCount, durakCheatMode, party, minigames, reihenLevel, wegeFormat, quizLength, quizTopics }, (response: { ok: boolean; error?: string }) => {
      if (!response.ok) setError(response.error ?? "Einstellung konnte nicht gespeichert werden.");
    });
  }

  function configureSettings(settings: { race: Partial<RaceOptions> } | { bluffLength: BluffLength }) {
    setError("");
    socket.emit("room:configure", { gameId: room.config.gameId, playerCount: room.config.playerCount, ...settings }, (response: { ok: boolean; error?: string }) => {
      if (!response.ok) setError(response.error ?? "Einstellung konnte nicht gespeichert werden.");
    });
  }

  function toggleReady() {
    socket.emit("room:ready", (response: { ok: boolean; error?: string }) => {
      if (!response.ok) setError(response.error ?? "Status konnte nicht geändert werden.");
    });
  }

  function chooseCharacter(id:CharacterId){setError("");socket.timeout(8000).emit("room:character",{characterId:id},(err:Error|null,response:{ok:boolean;data?:RoomState;error?:string})=>{if(err||!response.ok||!response.data)setError(response?.error??"Die Figur konnte nicht gespeichert werden.");else setRoom(response.data);});}

  function finish(error?: string) { setExit("idle"); if (error) setError(error); }
  function leave() { setError(""); setExit("busy"); onLeave(finish); }
  function closeForAll() { setError(""); setExit("busy"); onClose(finish); }
  // The host phone is the room's authority: it can only end the party for everyone.
  const deviceHost = isHost && socket.tableRoute?.role === "host";

  function showCopied(what: "code" | "link") {
    setCopied(what);
    window.setTimeout(() => setCopied(undefined), 1600);
  }
  async function copyCode() {
    setInviteError("");
    if (await copyText(room.code)) showCopied("code");
    else setInviteError(`Kopieren ist hier nicht möglich. Nenne deinen Freunden den Raumcode ${room.code}.`);
  }
  // Everyone who could take over the host role; at a phone table it stays with the host phone.
  const nextHosts = isHost && !socket.tableRoute && !room.partyTest ? room.players.filter(player => player.connected && !player.bot && player.id !== profile.id) : [];
  function handOver(playerId: string) {
    setError(""); setChoosingHost(false);
    socket.timeout(8000).emit("room:host", { playerId }, (err: Error | null, response?: { ok: boolean; error?: string }) => {
      if (err || !response?.ok) setError(response?.error ?? "Die Host-Rolle konnte nicht weitergegeben werden. Prüfe die Verbindung und versuche es erneut.");
    });
  }
  async function invite() {
    setInviteError("");
    const result = await shareInvite(room.code);
    if (result === "copied") showCopied("link");
    else if (result === "failed") setInviteError(`Der Link ließ sich nicht teilen. Nenne deinen Freunden den Raumcode ${room.code}.`);
  }

  return (
    <main className="page iw-menu screen-enter">
      <IslandWorld />
      <ScreenHeader title="Lobby" onBack={onBack} />
      <section className="page__content room">
        {socket.tableRoute?.role==="host" && !room.partyTest && <HostInvite code={room.code}/>}
        {room.partyTest ? <div className="party-test-notice">
          <strong>{game.id === "schulterkampf" ? "Dein Bot-Kampf" : "Deine Partie mit Bots"}</strong><br/>
          Du und {botCount} {botCount === 1 ? "Bot" : "Bots"}. Nur du musst dich bereit melden.
        </div> : socket.tableRoute ? <div className="room-code"><small>Handy-Tisch · Beitritt per QR beim Host</small><strong>{room.code}</strong></div>:<div className="room-invite">
          <button className="room-code" onClick={copyCode} aria-label="Raumcode kopieren">
            <small>{copied === "code" ? "Code kopiert" : "Raumcode antippen zum Kopieren"}</small>
            <strong>{room.code}</strong>
          </button>
          <button className="button button--ghost button--wide" onClick={invite}>{copied === "link" ? "Link kopiert" : "Freunde einladen"}</button>
          {inviteError && <p className="error-message" role="alert">{inviteError}</p>}
        </div>}

        <GameGallery gameId={game.id} miniId={room.config.minigames?.miniId} disabled={!isHost || Boolean(room.partyTest)} onChange={(id, workshopMini) => {
          const next = getGame(id), minis = { ...MINIGAME_DEFAULTS, ...room.config.minigames };
          // The tile "Freies Minispiel" leads back to the finished minigames.
          const miniId = workshopMini ?? (id === "free-minigame" && isWorkshopMini(minis.miniId) ? MINIGAME_DEFAULTS.miniId : minis.miniId);
          if (id !== game.id || miniId !== minis.miniId) configure(id, Math.max(next.minPlayers, Math.min(next.maxPlayers, room.config.playerCount)), undefined, undefined, { ...minis, miniId });
        }}/>
        <CharacterGallery previewIndex={Math.max(0,viewerIndex)} characterId={myFigure} onChange={id => { if (id !== myFigure) chooseCharacter(id); }}/>

        <section className="iw-card">
          <h2 className="iw-plank iw-card__title">Mitspieler</h2>
        <p className="iw-card__lead">{surplus ? `${connectedCount} Personen für ${seats} Plätze` : `${connectedCount} von ${seats} Plätzen besetzt`}</p>

        <div className="player-list">
          {room.players.map((player) => (
            <div className={`player-row ${!player.connected ? "is-disconnected" : ""}`} key={player.id}>
              <CharacterAvatar id={player.characterId} className="player-avatar"/>
              <span className="player-row__name">
                <strong>{player.name}{player.id === profile.id ? " (du)" : ""}</strong>
                <small>{player.bot?"Bot":player.id === room.hostId ? "Host" : player.connected ? "Verbunden" : "Verbindung getrennt"}{` · ${characterName(characterId(player.characterId,room.players.indexOf(player)))}`}</small>
              </span>
              <span className={`ready-mark ${player.ready ? "is-ready" : ""}`}>{player.ready ? "Bereit" : "Wartet"}</span>
            </div>
          ))}
          {Array.from({ length: Math.max(0, room.config.playerCount - connectedCount) }, (_, index) => (
            <div className="player-row player-row--empty" key={`empty-${index}`}>
              <span className="player-avatar">+</span>
              <span className="player-row__name"><strong>Freier Platz</strong><small>{socket.tableRoute?"Beim Host per QR verbinden":"Über „Freunde einladen“ dazuholen"}</small></span>
            </div>
          ))}
        </div>
        {nextHosts.length > 0 && (choosingHost ? <div className="lobby-exit__confirm host-choice" role="group" aria-labelledby="host-choice-title">
          <h2 id="host-choice-title">Wer soll Host sein?</h2>
          <p>Der Host wählt das Spiel und die Einstellungen und kann die Party für alle beenden.</p>
          {nextHosts.map(player => <button key={player.id} className="button button--secondary button--wide" onClick={() => handOver(player.id)}>{player.name}</button>)}
          <button className="button button--ghost button--wide" data-menu-direction="back" onClick={() => setChoosingHost(false)}>Abbrechen</button>
        </div> : <button className="button button--ghost button--wide host-choice" onClick={() => setChoosingHost(true)}>Host-Rolle weitergeben</button>)}
        </section>

        <section className="iw-card lobby-settings">
          <h2 className="iw-plank iw-card__title">Spieleinstellungen</h2>
        <div className="settings-fields">
          <label>
            <span>Spielerzahl</span>
            <select value={room.config.playerCount} disabled={!isHost||Boolean(room.partyTest)} onChange={(event) => configure(room.config.gameId, Number(event.target.value))}>
              {options.map((option) => <option key={option} value={option} disabled={option < Math.min(connectedCount, game.maxPlayers)}>{option}</option>)}
            </select>
          </label>
          {room.config.gameId === "reihen-spiel" && <label>
            <span>Stufe</span>
            <select value={room.config.reihenLevel ?? 1} disabled={!isHost} onChange={(event) => configure("reihen-spiel", room.config.playerCount, false, room.config.party, room.config.minigames, Number(event.target.value) === 2 ? 2 : 1)}>
              <option value={1}>Stufe 1 · ein Durchgang</option>
              <option value={2}>Stufe 2 · zwei Durchgänge</option>
            </select>
          </label>}
          {room.config.gameId === "fuenf-wege" && <label>
            <span>Serie</span>
            <select value={room.config.wegeFormat ?? 1} disabled={!isHost} onChange={(event) => configure("fuenf-wege", room.config.playerCount, false, room.config.party, room.config.minigames, undefined, isWegeFormat(Number(event.target.value)) ? Number(event.target.value) as WegeFormat : 1)}>
              {WEGE_FORMATS.map(format => <option key={format} value={format}>Best of {format} · {winsNeeded(format)} {format === 1 ? "Sieg" : "Siege"}</option>)}
            </select>
          </label>}
          {room.config.gameId === "quiz" && <label>
            <span>Fragenart</span>
            <select value={room.config.quizTopics ?? QUIZ_DEFAULT_TOPICS} disabled={!isHost} onChange={(event) => { const topics = event.target.value; if (isQuizTopics(topics)) configure("quiz", room.config.playerCount, false, room.config.party, room.config.minigames, undefined, undefined, undefined, topics); }}>
              {QUIZ_TOPICS.map(topics => <option key={topics} value={topics}>{{ wissen: "Wissen", logik: "Logik", beides: "Beides" }[topics]}</option>)}
            </select>
          </label>}
          {room.config.gameId === "quiz" && <label>
            <span>Fragen</span>
            <select value={room.config.quizLength ?? QUIZ_DEFAULT_LENGTH} disabled={!isHost} onChange={(event) => { const length = Number(event.target.value); if (isQuizLength(length)) configure("quiz", room.config.playerCount, false, room.config.party, room.config.minigames, undefined, undefined, length); }}>
              {QUIZ_LENGTHS.map(length => <option key={length} value={length}>{length} Fragen</option>)}
            </select>
          </label>}
          {room.config.gameId === "bluff" && <label>
            <span>Runden</span>
            <select value={room.config.bluffLength ?? BLUFF_DEFAULT_LENGTH} disabled={!isHost} onChange={event => {
              const length = Number(event.target.value);
              if (isBluffLength(length)) configureSettings({ bluffLength: length });
            }}>
              {BLUFF_LENGTHS.map(length => <option key={length} value={length}>{length} Runden</option>)}
            </select>
          </label>}
          {RACE_KINDS[room.config.gameId] && <RaceSettings kind={RACE_KINDS[room.config.gameId]!} value={room.config.race} disabled={!isHost} onChange={race => configureSettings({ race })}/>}
        </div>

        {isMinigameMode(room.config.gameId)
          ? <MinigameSettings mode={room.config.gameId} value={room.config.minigames} players={room.config.playerCount} disabled={!isHost} onChange={value=>configure(room.config.gameId,room.config.playerCount,false,room.config.party,value)}/>
          : isPartyMode(room.config.gameId) && <PartySettings rollItUp={room.config.gameId==="roll-it-up"} value={room.config.party} disabled={!isHost} onChange={value=>configure(room.config.gameId,room.config.playerCount,false,value)}/>}
        {room.config.gameId === "durak" && (
          <label className="option-toggle">
            <span><strong>Schummelmodus</strong><small>Regelwidrig decken oder nachlegen – auf eigenes Risiko.</small></span>
            <input
              type="checkbox"
              checked={room.config.durakCheatMode ?? false}
              disabled={!isHost}
              onChange={(event) => configure("durak", room.config.playerCount, event.target.checked)}
            />
          </label>
        )}
        </section>

        <button
          className={`button button--wide ${currentPlayerReady ? "button--secondary" : "button--primary"}`}
          onClick={toggleReady}
          disabled={connectedCount < seats || noSeat}
        >
          {connectedCount < seats
            ? `Warte auf ${seats - connectedCount} Spieler`
            : noSeat ? "Du setzt diese Partie aus"
            : currentPlayerReady
              ? `Bereit (${readyCount}/${room.config.playerCount})`
              : "Ich bin bereit"}
        </button>
        <p className="lobby-status iw-note">
          {surplus ? `${game.name} hat hier ${seats} Plätze: einen für den Host, die übrigen für alle, die zuerst bereit sind. Wer keinen Platz bekommt, setzt diese Partie aus.`
            : connectedCount === seats
            ? `Das Spiel startet automatisch, sobald alle ${room.config.playerCount} Spieler bereit sind.`
            : "Sobald alle Plätze besetzt sind, können sich alle Spieler bereit melden."}
        </p>
        {error && <p className="error-message" role="alert">{error}</p>}

        {!room.partyTest && <section className="lobby-exit" aria-label="Party verlassen oder beenden">
          {exit === "confirm" ? <div className="lobby-exit__confirm" role="group" aria-labelledby="lobby-exit-title">
            <h2 id="lobby-exit-title">Party für alle beenden?</h2>
            <p>Der Raum {room.code} wird geschlossen. Alle Mitspieler kehren ins Startmenü zurück.</p>
            <button className="button button--danger button--wide" onClick={closeForAll}>Ja, für alle beenden</button>
            <button className="button button--ghost button--wide" data-menu-direction="back" onClick={() => setExit("idle")}>Abbrechen</button>
          </div> : <>
            {!deviceHost && <button className="button button--ghost button--wide" disabled={exit === "busy"} data-menu-direction="back" onClick={leave}>Party verlassen</button>}
            {isHost && <button className="button button--danger button--wide" disabled={exit === "busy"} onClick={() => setExit("confirm")}>Party für alle beenden</button>}
            <p className="lobby-exit__hint iw-note">{isHost
              ? deviceHost ? "Dein Handy ist der Spieltisch. Beendest du die Party, schließt der Raum für alle." : "Verlässt du die Party, übernimmt ein Mitspieler die Rolle des Hosts."
              : "Dein Platz wird frei. Mit dem Raumcode kannst du später neu beitreten."}</p>
          </>}
        </section>}
      </section>
    </main>
  );
}

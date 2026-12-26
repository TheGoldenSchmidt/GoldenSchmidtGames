import { useContext, useEffect, useRef, useState } from "react";
import { miniEligible, miniName, type PlayableMiniId } from "../../shared/minigameCatalog";
import { MINIGAME_DEFAULTS } from "../../shared/minigameModes";
import { isSelectableCharacter, selectableCharacters, type CharacterId } from "../../shared/characters";
import { AdminFigures, GameGallery, CharacterGallery } from "../components/RoomGalleries";
import { MenuIcon } from "../components/MenuIcon";
import { getGame } from "../../shared/games";
import type { Ack, GameId, GuestProfile, RoomState } from "../../shared/types";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { AdventureChoice } from "../components/AdventureChoice";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { loadLastGame } from "../lib/lastGame";
import { displayName } from "../lib/profile";
import { tokenForJoin } from "../lib/roomSession";
import { socket, useTableTransport } from "../lib/socket";
import { GuestPair } from "../nearby/Pairing";
import { nearby } from "../nearby/nearbySocket";

type EntryMode = "host" | "join" | "test";

export function OnlineEntryScreen({ onBack, onSelect }: {
  onBack: () => void;
  onSelect: (role: "host" | "join") => void;
}) {
  return <main className="page iw-menu route-selection screen-enter">
    <IslandWorld />
    <ScreenHeader title="Online spielen" onBack={onBack} />
    <section className="page__content entry-choices">
      <AdventureChoice title="Raum erstellen" detail="Freunde zum Spiel einladen" icon="flag" onClick={() => onSelect("host")}/>
      <AdventureChoice title="Raum beitreten" detail="Mit Raumcode oder QR-Einladung" icon="door" violet onClick={() => onSelect("join")}/>
    </section>
  </main>;
}

export function RoomEntryForm({ mode, profile, testGameId = "party", testMiniId, developer = false, invite, ownRoom, onBack, onJoined, onCharacterChange, onNameChange }: {
  mode: EntryMode;
  /** Mode "test": the game against bots chosen under "Lokal spielen", for unfinished minigames with the minigame. */
  testGameId?: GameId;
  testMiniId?: PlayableMiniId;
  /** Development and admins choose the start value of a game against bots. */
  developer?: boolean;
  /** Mode "join": room code of the invitation link the app was opened with. */
  invite?: string;
  /** The room this device still belongs to; going back returns there. */
  ownRoom?: string;
  profile: GuestProfile;
  onBack: () => void;
  onJoined: (room: RoomState) => void;
  onCharacterChange: (id: CharacterId) => void;
  onNameChange: (name: string) => void;
}) {
  const [deviceHost, setDeviceHost] = useState(!navigator.onLine);
  const [qr, setQr] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [code, setCode] = useState(invite ?? "");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // "Freies Minispiel" with a certain minigame: the room takes it over right after its creation.
  const [lastGame] = useState(() => mode === "host" ? loadLastGame() : undefined);
  const [miniId, setMiniId] = useState(mode === "test" ? testMiniId : lastGame?.miniId);
  const botCounts = [1, 2, 3, 4, 5].filter(n => n < getGame(testGameId).maxPlayers && (!testMiniId || miniEligible(testMiniId, n + 1)));
  const [bots, setBots] = useState(botCounts.includes(3) ? 3 : botCounts[0]);
  // A new game every time; whoever wants to repeat one enters its start value again.
  const [seed, setSeed] = useState(() => String(crypto.getRandomValues(new Uint32Array(1))[0]));
  const [gameId, setGameId] = useState<GameId>(mode === "host" ? lastGame?.gameId ?? "qwixx" : testGameId);

  const active = useRef(true);
  const invitationCode = useRef("");
  // A saved admin draft counts only for admins; everyone else chooses again.
  const admin = useContext(AdminFigures);
  const characterId = isSelectableCharacter(profile.characterId, admin) ? profile.characterId : undefined;
  const title = mode === "host" ? "Raum erstellen" : mode === "join" ? "Raum beitreten" : miniId ? miniName(miniId) : getGame(gameId).name;
  const soloFight = mode === "test" && gameId === "schulterkampf";
  const submitLabel = soloFight ? "Kampf vorbereiten"
    : mode === "test" ? "Partie mit Bots erstellen"
    : mode === "host" ? "Neuen Raum erstellen" : title;
  const validSeed = seed !== "" && Number.isInteger(Number(seed)) && Number(seed) >= 0 && Number(seed) <= 0xffffffff;

  // An invitation skips the start screen, where guests otherwise enter their name.
  const asksName = Boolean(invite) && !profile.username.trim();
  const guestName = asksName ? name.trim() : "";

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!qr || !characterId) return;
    const paired = () => {
      const code = invitationCode.current;
      if (!code || nearby.route?.role !== "guest") return;
      socket.timeout(8000).emit("room:join", {
        code, playerId: profile.id, sessionToken: tokenForJoin(code, profile.id),
        characterId, name: displayName(profile)
      }, (err: Error | null, response?: Ack<RoomState>) => {
        if (!active.current || invitationCode.current !== code) return;
        if (err || !response?.ok || !response.data) setError(response?.error ?? "Der Host antwortet nicht.");
        else onJoined(response.data);
      });
    };
    nearby.on("connect", paired);
    return () => { nearby.off("connect", paired); };
  }, [qr, characterId, profile, onJoined]);

  async function submit() {
    if (loading || !characterId) return;
    setLoading(true);
    setError("");
    const player = { playerId: profile.id, characterId, name: guestName || displayName(profile) };
    if (mode === "test" || (mode === "host" && deviceHost)) {
      useTableTransport({ role: "host", table: crypto.randomUUID() });
      try { await nearby.start(); }
      catch {
        if (active.current) {
          setError("Der Tisch konnte nicht geöffnet werden. Prüfe den verfügbaren Gerätespeicher.");
          setLoading(false);
        }
        return;
      }
    } else {
      useTableTransport();
      socket.connect();
    }
    if (!active.current) return;
    const done = (err: Error | null, response?: Ack<RoomState>) => {
      if (!active.current) return;
      setLoading(false);
      if (err || !response?.ok || !response.data) setError(response?.error ?? "Der Spielhost antwortet gerade nicht. Versuche es erneut.");
      else if (miniId) chooseMini(response.data, miniId);
      else {
        if (guestName) onNameChange(guestName);
        onJoined(response.data);
      }
    };
    if (mode === "test") socket.timeout(15000).emit("party:test-create", { ...player, gameId, bots, seed: Number(seed) }, done);
    else if (mode === "host") socket.timeout(5000).emit("room:create", { ...player, gameId }, done);
    else socket.timeout(5000).emit("room:join", { ...player, code, sessionToken: tokenForJoin(code, profile.id) }, done);
  }

  function chooseMini(room: RoomState, miniId: PlayableMiniId) {
    setLoading(true);
    const minigames = { ...MINIGAME_DEFAULTS, miniId };
    socket.timeout(8000).emit("room:configure", { gameId, playerCount: room.config.playerCount, minigames }, (err: Error | null, response?: Ack<RoomState>) => {
      if (active.current) onJoined(err || !response?.ok ? room : { ...room, config: { ...room.config, minigames } });
    });
  }

  function changeJoinMethod(nextQr: boolean) {
    invitationCode.current = "";
    if (qr) nearby.disconnect();
    setPairing(false);
    setError("");
    setQr(nextQr);
  }

  return <main className="page iw-menu screen-enter">
    <IslandWorld />
    <ScreenHeader title={title} onBack={onBack} />
    <div className="page__content entry-frame"><form className={`iw-card room-entry ${mode !== "test" ? "host-entry" : ""}`} onSubmit={event => { event.preventDefault(); if (!qr) void submit(); }}>
      {mode === "host" && <GameGallery gameId={gameId} miniId={miniId} disabled={loading} initiallyOpen onChange={(id, mini) => { setGameId(id); setMiniId(mini); }}/>}
      {mode !== "test" ? <CharacterGallery characterId={characterId} disabled={loading || pairing} onChange={onCharacterChange}/> :
      <label className="local-character-field entry-character">
        <CharacterAvatar id={characterId} decorative />
        <span>Deine Spielfigur<select value={characterId ?? ""} disabled={loading || pairing} onChange={event => {
          if (isSelectableCharacter(event.target.value, admin)) onCharacterChange(event.target.value);
        }}><option value="" disabled>Figur wählen</option>{selectableCharacters(admin).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></span>
      </label>}
      {mode === "host" && <fieldset className="hosting-choice" disabled={loading}>
        <legend>Wo spielt ihr?</legend>
        <label><input type="radio" name="hosting" checked={!deviceHost} onChange={() => setDeviceHost(false)} /><MenuIcon name="globe"/><span><strong>Über das Internet</strong><small>Teile den Raumcode mit deinen Freunden.</small></span></label>
        <label><input type="radio" name="hosting" checked={deviceHost} onChange={() => setDeviceHost(true)} /><MenuIcon name="group"/><span><strong>Dieses Handy</strong><small>Im selben WLAN oder Hotspot per QR einladen. Lass dein Handy geöffnet.</small></span></label>
      </fieldset>}
      {mode === "join" && <>
        {ownRoom && <div className="own-room"><p>Du bist noch in Raum {ownRoom}. Trittst du hier bei, bist du dort nicht mehr dabei.</p>
          <button type="button" className="button button--ghost button--wide" data-menu-direction="back" disabled={loading} onClick={onBack}>Zurück in Raum {ownRoom}</button></div>}
        {!invite && <fieldset className="hosting-choice" disabled={loading}>
          <legend>Deine Einladung</legend>
          <label><input type="radio" name="invitation" checked={!qr} onChange={() => changeJoinMethod(false)} /><MenuIcon name="door"/><strong>Raumcode</strong></label>
          <label><input type="radio" name="invitation" checked={qr} onChange={() => changeJoinMethod(true)} /><MenuIcon name="group"/><strong>QR vom Handy-Host</strong></label>
        </fieldset>}
        {!qr && <label className="field field--code"><span>Raumcode</span><input value={code} maxLength={5} autoCapitalize="characters" placeholder="ABCDE" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></label>}
        {asksName && <label className="field field--name"><span>Dein Name</span><input value={name} maxLength={24} autoComplete="nickname" placeholder={displayName(profile)} disabled={loading} onChange={e => setName(e.target.value)} /></label>}
        {qr && !characterId && <p>Wähle deine Figur, um die Einladung zu scannen.</p>}
      </>}
      {mode === "test" && <>
        {soloFight
          ? <p>Du gegen bis zu fünf Bots. Jede Figur hat drei Leben. Halte das Handy quer. Die Webansicht läuft auch ohne Internet.</p>
          : <p>Du spielst allein gegen Bots. Alles läuft auf diesem Handy, auch ohne Internet, und der Spielstand bleibt hier.</p>}
        <label className="field"><span>Bot-Mitspieler</span><select value={bots} onChange={e => setBots(Number(e.target.value))}>{botCounts.map(n => <option key={n} value={n}>{n} {n === 1 ? "Bot" : "Bots"}</option>)}</select></label>
        {developer && <details><summary>Startwert anpassen</summary><label className="field"><span>Startwert für wiederholbare Partien</span><input type="number" min="0" max="4294967295" value={seed} onChange={e => setSeed(e.target.value)} /></label></details>}
      </>}
      {!qr && <button className="button button--primary button--wide" disabled={!characterId || loading || (mode === "join" && code.length !== 5) || (mode === "test" && !validSeed)}>
        {loading ? (soloFight ? "Kampf wird vorbereitet …" : "Verbindung wird hergestellt …") : submitLabel}
      </button>}
      {!characterId && !qr && <p className="iw-note entry-hint">Wähle zuerst deine Spielfigur.</p>}
      {error && <p className="error-message" role="alert">{error}</p>}
    </form>
    {qr && characterId && <div className="iw-card room-entry qr-entry"><GuestPair onReset={() => { setPairing(false); invitationCode.current = ""; setError(""); }} onOffer={(code, table) => {
      if (!active.current) return;
      setPairing(true);
      invitationCode.current = code;
      useTableTransport({ table, role: "guest" });
    }} /></div>}
    </div>
  </main>;
}

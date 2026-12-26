import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { RACE_POINTS, raceStandings, type RaceGame } from "../../shared/race";
import { raceStopName, raceStopSize } from "../../shared/raceTracks";
import type { Ack, GuestProfile, RoomState } from "../../shared/types";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { RACE_SIZE_NAMES } from "../components/RaceSettings";
import { webglAvailable } from "../lib/webgl";
import { socket } from "../lib/socket";
import { raceReport, raceSetup, raceTime, raceTurn, type RaceFrameMessage } from "../raceStage";
import { UNITY_MATCH_URL } from "../unityMatch";

/** Farben der Plätze wie im Unity-Build (`Palette.Players`). */
const COLORS = ["#e65c65", "#398fe2", "#67b94b", "#a16bd0", "#f4a53e", "#e8ca3b"];
const listed = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;

const freshScene = () => ({ sent: -1, built: -1, started: -1, lap: undefined as number | undefined, step: -1 });

/** Zählt eine Restzeit auf dem Handy weiter; `since` ist der Empfang der letzten Raumsicht. */
function useSeconds(left: number | undefined, since: number) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (left === undefined) return;
    setNow(performance.now());
    const timer = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(timer);
  }, [left, since]);
  return left === undefined ? undefined : Math.max(0, Math.ceil((left - (now - since)) / 1000));
}

function Standings({ game, me }: { game: RaceGame; me: string }) {
  const last = game.results.at(-1), cup = game.stops.length > 1;
  const rows = cup ? raceStandings(game) : last?.order.map((seat, i) => ({ seat, total: 0, place: i + 1 })) ?? [];
  return <ol className="race-table" aria-label={cup ? "Gesamtwertung" : "Ergebnis"}>
    {rows.map(({ seat, total, place }, i) => {
      const who = game.seats[seat], time = last?.times[seat], gained = last ? RACE_POINTS[last.order.indexOf(seat)] : 0;
      return <li key={who.id} className={who.id === me ? "is-me" : undefined} style={{ "--seat": COLORS[seat], "--i": i } as CSSProperties}>
        <b>{place}</b><CharacterAvatar id={who.characterId} decorative />
        <span>{who.name}{who.bot && <small> Bot</small>}</span>
        <small>{time ? raceTime(time) : game.versus ? "keine Zeit" : "nicht im Ziel"}</small>
        {cup && <strong>{total}<em>+{gained}</em></strong>}
      </li>;
    })}
  </ol>;
}

/** GoldenSchmidts Kart Adventure und GoldenSchmidts Tricky Tracks im Raum: ein Unity-Fenster für den ganzen Grand Prix, darüber Warten, Zielstand und Wertung. */
export function RaceGameScreen({ profile, initialRoom, connected = true, onExit, onLobby }: { profile: GuestProfile; initialRoom: RoomState; connected?: boolean; onExit: () => void; onLobby: () => void }) {
  const [view, setView] = useState({ room: initialRoom, at: performance.now() });
  const [frameReady, setFrameReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [error, setError] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  /** Aufgebautes, fertiges und gestartetes Rennen im Fenster; im Versus dazu die Sekunden einer Runde und der zuletzt gemeldete Wechsel. */
  const scene = useRef(freshScene());
  const [built, setBuilt] = useState(-1);
  const latest = useRef(view); latest.current = view;
  const reloads = useRef(0), goals = useRef(new Map<number, { time: number; fuel?: number }>());
  const me = profile.id, { room } = view, game = room.raceGame;
  const reduced = useMemo(() => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false, []);
  const capable = useMemo(() => webglAvailable(), []);

  const post = useCallback((payload: object) => frame.current?.contentWindow?.postMessage({ source: "gsg-app", payload }, window.location.origin), []);
  const apply = useCallback((next: RoomState) => { if (next.code === initialRoom.code) setView({ room: next, at: performance.now() }); }, [initialRoom.code]);
  const send = useCallback((event: string, payload?: object) => new Promise<boolean>(resolve => {
    const done = (timeout: Error | null, response?: Ack<unknown>) => {
      // Nach dem Rennende zählt keine Zielzeit mehr; die Wertung zeigt es schon.
      const late = event === "race:goal" && latest.current.room.raceGame?.phase !== "racing";
      if (!timeout && response && !response.ok && !late) setError(response.error ?? "Aktion nicht möglich.");
      resolve(!timeout && !(response && !response.ok && "retryable" in response && response.retryable));
    };
    socket.timeout(5000).emit(event, ...(payload ? [payload] : []), done);
  }), []);

  useEffect(() => {
    socket.on("room:updated", apply);
    socket.emit("qwixx:state", (response: Ack<RoomState>) => { if (response.ok && response.data) apply(response.data); });
    return () => { socket.off("room:updated", apply); };
  }, [apply]);

  // Meldungen der anderen gehen unverändert ins Fenster.
  useEffect(() => {
    const hear = (news: { code: string; race: number; clock: number; rows: number[]; events: number[] }) => {
      if (news.code === initialRoom.code && news.race === scene.current.built) post({ type: "race", clock: news.clock, rows: news.rows, events: news.events });
    };
    for (const event of ["race:state", "race:news"]) socket.on(event, hear);
    return () => { for (const event of ["race:state", "race:news"]) socket.off(event, hear); };
  }, [initialRoom.code, post]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const data = event.data as { source?: string; payload?: RaceFrameMessage };
      if (data?.source !== "gsg-unity" || !data.payload) return;
      const message = data.payload, race = scene.current.built;
      switch (message.type) {
        case "ready": scene.current = freshScene(); setBuilt(-1); setFrameReady(true); break;
        case "playing": scene.current.built = scene.current.sent; setBuilt(scene.current.sent); break;
        case "race": {
          const report = raceReport(message, race);
          if (report.events.length) socket.emit("race:news", report); else socket.volatile.emit("race:state", report);
          break;
        }
        case "race-lap": scene.current.lap = message.time; break;
        case "race-goal": if (typeof message.seat === "number" && typeof message.time === "number") goals.current.set(message.seat, { time: message.time, fuel: message.fuel }); void pushGoals(race); break;
        case "error":
          // Ein verlorenes WebGL-Bild kommt nur mit einem frischen Fenster zurück; danach geht es am letzten Ort weiter.
          if (message.kind !== "context") { setError(message.text ?? "Die 3D-Ansicht meldet einen Fehler."); break; }
          setFrameReady(false);
          if (++reloads.current > 2) setBroken(true); else frame.current?.contentWindow?.location.reload();
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [send]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Zielzeiten bleiben gemerkt, bis der Raum sie hat (Verbindung kurz weg). */
  async function pushGoals(race: number) {
    if (!socket.live) return;
    for (const [seat, goal] of [...goals.current]) if (await send("race:goal", { race, seat, ...goal }) && goals.current.get(seat) === goal) goals.current.delete(seat);
  }
  useEffect(() => {
    const timer = window.setInterval(() => { if (goals.current.size) void pushGoals(scene.current.built); }, 2500);
    return () => window.clearInterval(timer);
  });

  const race = game?.race ?? -1, phase = game?.phase;
  // Neues Rennen: Strecke im Fenster aufbauen.
  useEffect(() => {
    const now = latest.current.room.raceGame;
    if (!frameReady || !now || (phase !== "loading" && phase !== "racing") || scene.current.sent === race) return;
    scene.current = { ...freshScene(), sent: race }; goals.current.clear(); setBuilt(-1); setError("");
    post(raceSetup({ ...now, startIn: now.startIn === undefined ? undefined : now.startIn - (performance.now() - latest.current.at) }, me, reduced));
  }, [frameReady, race, phase, me, reduced, post]);

  // Aufgebaut: bereit melden, dann Start und Bot-Zuständigkeit weitergeben.
  useEffect(() => {
    if (built !== race || race < 0) return;
    if (phase === "loading" && !game?.ready[me] && socket.live) void send("race:ready", { race, lap: scene.current.lap });
    if (phase !== "racing" || game?.startIn === undefined) return;
    const waited = performance.now() - view.at, pilot = game.pilot === me, startIn = game.startIn - waited;
    post(scene.current.started === race ? { type: "race-pilot", pilot } : { type: "race-go", startIn: Math.round(startIn), pilot });
    scene.current.started = race;
    // Nur bei einem Wechsel: Jede Meldung stellt das Auto an den Start.
    if (game.versus && scene.current.step !== game.versus.step) { scene.current.step = game.versus.step; post(raceTurn(game.versus, game.times, waited)); }
  }, [built, race, phase, game?.pilot, view]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (phase === "finished") post({ type: "idle" }); }, [phase, post]);

  const endsIn = useSeconds(game?.endsIn, view.at), nextIn = useSeconds(game?.nextIn, view.at);
  if (!game) return <main className="unity-game"><p role="status">Das Rennen wird geladen …</p></main>;

  const cup = game.stops.length > 1, host = room.hostId === me, stop = game.stops[Math.min(game.race, game.stops.length - 1)];
  const own = game.seats.findIndex(seat => seat.id === me), time = game.times[own];
  const people = game.seats.filter(seat => !seat.bot), online = (id: string) => room.players.find(player => player.id === id)?.connected !== false;
  const heading = cup ? `Rennen ${game.race + 1} von ${game.stops.length}` : "Einzelnes Rennen";
  const problem = !capable ? "Dieses Handy kann die 3D-Ansicht nicht zeigen." : broken ? "Die 3D-Ansicht ist auf diesem Handy mehrfach abgestürzt." : "";
  const waiting = phase === "loading" || (phase === "racing" && (built !== race || !!problem));
  const driving = people.filter(seat => game.times[game.seats.indexOf(seat)] === null && online(seat.id)).map(seat => seat.name);
  const over = phase === "results" || phase === "finished";
  const champion = game.winners.length ? game.winners.includes(me) ? game.winners.length > 1 ? "Geteilter Sieg!" : cup ? "Der Pokal gehört dir!" : "Du gewinnst!"
    : `${listed(game.winners.map(id => game.seats.find(seat => seat.id === id)?.name ?? ""))} ${game.winners.length > 1 ? "gewinnen" : "gewinnt"}!`
    : game.results.length ? `${game.seats[raceStandings(game)[0].seat].name} gewinnt!` : "Vor dem ersten Ziel beendet";

  return <main className="unity-game unity-game--wide race">
    {capable && <iframe ref={frame} className="unity-game__frame" src={`${UNITY_MATCH_URL}${reduced ? "&ruhig=1" : ""}`} title={game.kind === "kart" ? "GoldenSchmidts Kart Adventure" : "GoldenSchmidts Tricky Tracks"} allow="autoplay; fullscreen" />}

    {phase === "racing" && !waiting && !game.versus && endsIn !== undefined && driving.length > 0 && <p className="race-ends" role="timer" aria-label={`Das Rennen endet in ${endsIn} Sekunden`}>noch {endsIn} s</p>}
    {phase === "racing" && !waiting && !game.versus && time !== null && time !== undefined && <section className="race-goal" role="status">
      <strong>Im Ziel: {raceTime(time)}</strong>
      <span>{driving.length ? `${listed(driving)} ${driving.length === 1 ? "fährt" : "fahren"} noch.` : "Alle sind da."}</span>
    </section>}

    {waiting && <section className="race-board is-loading" aria-labelledby="race-title">
      <div className="race-board__side">
        <p>{heading}</p>
        <h1 id="race-title">{raceStopName(game.kind, stop)}</h1>
        <p>{RACE_SIZE_NAMES[raceStopSize(game.kind, stop)]}</p>
        {cup && <ol className="race-stops" aria-label="Strecken des Grand Prix">{game.stops.map((entry, i) => <li key={i} aria-current={i === game.race || undefined} className={i < game.race ? "is-done" : undefined}>{raceStopName(game.kind, entry)}</li>)}</ol>}
      </div>
      <div className="race-board__main">
        {problem ? <p className="error-message" role="alert">{problem} Die anderen starten ohne dich, du siehst hier die Wertung.</p> : <>
          <h2>{phase === "racing" ? "Das Rennen läuft, deine Strecke wird gebaut …" : "Die Strecke wird gebaut …"}</h2>
          <ul className="race-ready">{people.map(seat => <li key={seat.id} className={game.ready[seat.id] ? "is-ready" : undefined} style={{ "--seat": COLORS[game.seats.indexOf(seat)] } as CSSProperties}>
            <CharacterAvatar id={seat.characterId} decorative /><span>{seat.name}</span><small>{!online(seat.id) ? "getrennt" : game.ready[seat.id] ? "bereit" : "lädt"}</small>
          </li>)}</ul>
          {game.versus && <p>Versus: {game.versus.turn === own ? "Du fährst zuerst" : `${game.seats[game.versus.turn]?.name ?? "Jemand"} fährt zuerst`}, die anderen schauen zu.</p>}
          <p className="race-hint">Haltet eure Handys quer. Der erste Start lädt etwa 17 MB.</p>
        </>}
      </div>
    </section>}

    {over && <section className="race-board" aria-labelledby="race-title">
      <div className="race-board__side">
        <p>{phase === "finished" && cup ? "Grand Prix" : heading}</p>
        <h1 id="race-title">{phase === "finished" ? champion : raceStopName(game.kind, stop)}</h1>
        {phase === "results" && <p>Als Nächstes: {raceStopName(game.kind, game.stops[game.race + 1])} ({RACE_SIZE_NAMES[raceStopSize(game.kind, game.stops[game.race + 1])].toLowerCase()})</p>}
        {phase === "results" && (host
          ? <><button className="race-action" onClick={() => void send("race:next", { race: game.race })}>Nächstes Rennen</button><button className="race-quiet" onClick={() => void send("race:end")}>Grand Prix beenden</button></>
          : null)}
        {phase === "results" && nextIn !== undefined && <p role="timer">Weiter in {nextIn} s</p>}
        {phase === "finished" && <button className="race-action" onClick={onLobby}>Zurück zur Lobby</button>}
      </div>
      <div className="race-board__main"><Standings game={game} me={me} /></div>
    </section>}

    {!connected && <p className="race-offline" role="status">Verbindung unterbrochen{phase === "racing" && !waiting ? ", du fährst weiter" : ""} …</p>}
    {error && <p className="race-error error-message" role="alert">{error}</p>}
    {host && phase === "loading" && <button className="race-stop race-quiet" onClick={() => void send("race:end")}>Rennen beenden</button>}
    <button className="unity-game__exit" onClick={onExit} aria-label="Rennen verlassen">×</button>
  </main>;
}

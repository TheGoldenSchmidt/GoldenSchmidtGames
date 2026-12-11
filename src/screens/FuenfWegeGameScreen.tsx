import { useEffect, useRef, useState } from "react";
import {
  jumpTargets, visibleArmy, army, defaultSpecials, fitRoster, quota, canMoveTo, exchange, FIGURES, movableSources, pieces, power, types, ways,
  type Piece, type Round, type Side, type WegeGame
} from "../../shared/fuenfWege";
import type { Ack, GuestProfile, RoomState } from "../../shared/types";
import { sendGameMove, socket } from "../lib/socket";
import { Sprungwahl } from "../richs-universe/experiments/die-fuenf-wege/Sprungwahl";
import { Spezialwahl, effectRules } from "../richs-universe/experiments/die-fuenf-wege/Spezialwahl";
import { useImpactFrame } from "../richs-universe/experiments/die-fuenf-wege/WegeEffekte";
import Feldkarte, { numerals, portraits } from "../richs-universe/experiments/die-fuenf-wege/Feldkarte";
import ClashAuswertung from "../richs-universe/experiments/die-fuenf-wege/ClashAuswertung";
import type { Phase } from "../richs-universe/experiments/die-fuenf-wege/game";

const emptyCells = () => Array<Piece | null>(25).fill(null);
/** Wie im Experiment: ein Aufdeckschritt je 1,2 Sekunden. */
const REVEAL_MS = 1200;

/** Stand nach Aufdeckschritt `at`: Felder, die später aufgingen, sind wieder verdeckt. */
function revealedUntil(game: WegeGame, at: number, mySide: Side): Round {
  return {
    step: at,
    events: game.reports[at] ?? [],
    resolutions: game.round.resolutions?.filter(e=>e.step<=at),
    players: game.round.players.map((army, side) => {
      const open = game.openedAt[side].map(step => step >= 0 && step <= at);
      const cells = army.cells.slice();
      for (const event of game.round.resolutions ?? []) if (event.step > at) {
        for (const shot of event.shots) if (shot.side !== side && !shot.blocked) cells[shot.to]=shot.victim;
      }
      const activated = ways.map(r=>game.round.resolutions?.some(e=>e.way===r && e.step<=at) ?? false);
      return { ...army, activated, open, cells: cells.map((k,i)=>side===mySide || open[i] ? k : null) };
    }),
  };
}

/**
 * Die Fünf Wege aus Rich’s Universe auf zwei Handys, mit Feldkarte und
 * Clash-Auswertung aus dem Experiment. Beide stellen gleichzeitig auf und machen
 * ihre Taktikzüge gleichzeitig; das Aufdecken spielt jedes Handy Weg für Weg ab.
 */
export function FuenfWegeGameScreen({ profile, initialRoom, onExit, onLobby }: {
  profile: GuestProfile;
  initialRoom: RoomState;
  /** Fragt vor dem Verlassen nach (wie die Zurück-Geste). */
  onExit: () => void;
  onLobby?: () => void;
}) {
  const [room, setRoom] = useState(initialRoom);
  const [error, setError] = useState("");
  const [jump,setJump] = useState<number|null>(null);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const [draft, setDraft] = useState(emptyCells);
  const [selection,setSelection] = useState<{number:number; roster:Piece[]}|null>(null);
  const [priorities, setPriorities] = useState([1, 2, 3, 4, 5]);
  const [card, setCard] = useState<Piece>("S");
  const [mode, setMode] = useState<"figures" | "priority" | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const game = room.wegeGame;
  // Aufdecken nachspielen: zuletzt gezeigter Schritt und laufender Schritt.
  const seen = useRef({ number: initialRoom.wegeGame?.number ?? 0, step: initialRoom.wegeGame?.round.step ?? -1 });
  const [revealAt, setRevealAt] = useState<number | null>(null);

  useEffect(() => {
    const update = (next: RoomState) => { if (next.code === initialRoom.code) setRoom(next); };
    socket.on("room:updated", update);
    socket.emit("qwixx:state", (response: Ack<RoomState>) => {
      if (response.ok && response.data?.code === initialRoom.code) setRoom(response.data);
    });
    return () => { socket.off("room:updated", update); };
  }, [initialRoom.code]);
  // Each game of the series starts with an empty board.
  useEffect(() => { setDraft(emptyCells()); setPriorities([1, 2, 3, 4, 5]); setCard("S"); }, [game?.number]);
  const ownReady = game ? game.ready[game.order.indexOf(profile.id)] : false;
  useEffect(() => { setMode(null); setFirst(null); setJump(null); }, [game?.number, game?.phase, ownReady]);
  useEffect(() => {
    if (!game) return;
    if (game.number !== seen.current.number) seen.current = { number: game.number, step: -1 };
    if (game.round.step > seen.current.step) setRevealAt(current => current ?? seen.current.step + 1);
    else setRevealAt(null);
  }, [game?.number, game?.round.step]);
  useEffect(() => {
    if (revealAt === null || !game) return;
    const timer = window.setTimeout(() => {
      if (revealAt < game.round.step) setRevealAt(revealAt + 1);
      else { seen.current.step = game.round.step; setRevealAt(null); }
    }, REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [revealAt, game?.round.step]);

  const playback = game && revealAt !== null ? revealedUntil(game,revealAt,game.order.indexOf(profile.id) as Side) : game?.round;
  const shown = useImpactFrame(playback ?? {players:[],step:-1,events:[]},revealAt !== null);
  if (!game) return <main className="ru-feldkarte wege-online"><div className="folio"><p className="map-note" role="status">Partie wird geladen …</p></div></main>;

  const seat = game.order.indexOf(profile.id);
  if (seat < 0) {
    return <main className="ru-feldkarte wege-online"><div className="folio">
      <nav className="folio-nav" aria-label="Spielnavigation">
        <button type="button" className="back-link" onClick={onExit}><span aria-hidden="true">‹</span> Zurück</button>
      </nav>
      <p className="map-note" role="status">Diese Partie spielen {game.order.map(id => game.names[id]).join(" und ")}.</p>
    </div></main>;
  }
  const mySide = seat as Side, foeSide: Side = mySide === 0 ? 1 : 0;
  const me = profile.id, foeId = game.order[foeSide];
  const foeName = game.names[foeId] ?? "Gegenseite";
  const foeAway = room.players.find(player => player.id === foeId)?.connected === false;
  const ready = game.ready[mySide], foeReady = game.ready[foeSide];
  const over = game.phase === "result" || game.phase === "finished";
  const playing = revealAt !== null;
  const phase: Phase = playing ? (revealAt < ways.length ? "front" : "rear")
    : game.phase === "planning" ? "planning" : game.phase === "tactics" ? "tactics" : "result";
  const planning = phase === "planning", tactics = phase === "tactics", finished = phase === "result";
  const editing = planning && !ready;

  const board: Round = editing
    ? { ...shown, players: shown.players.map((army, side) => (side === mySide ? { ...army, cells: draft, priorities } : army)) }
    : { ...shown, players: shown.players.map((p,s)=>visibleArmy(p, s!==mySide && phase!=="rear" && !finished)) };
  const own = board.players[mySide];
  const previous = game.round.players[mySide].previous;
  const roster = selection?.number===game.number ? selection.roster : previous ?? defaultSpecials;
  const count = draft.filter(Boolean).length;
  const names = game.order.map(id => (id === me ? "Du" : game.names[id] ?? ""));
  const seriesWinner = game.phase === "finished" && game.seriesWinner ? game.order.indexOf(game.seriesWinner) : -1;
  const hidden = (side: Side) => planning && side !== mySide;
  const totals = board.players.map(p => ways.reduce((n, r) => n + power(p, r, !planning, !!p.activated?.[r]), 0));

  function act(event: string, payload: object, done?: () => void) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    sendGameMove(room, event, payload, (timeout, response) => {
      lock.current = false;
      setPending(false);
      if (timeout) setError("Der Spieltisch antwortet nicht. Prüfe die Verbindung und tippe erneut.");
      else if (!response.ok) setError(response.error ?? "Aktion nicht möglich.");
      else {
        if (response.data) setRoom(response.data);
        done?.();
      }
    });
  }

  function clearSelection() {
    setFirst(null);
    setMode(null);
  }

  function placeTile(i: number) {
    const next = draft.slice();
    if (next[i]) next[i] = null;
    else if (next.filter(k => k === card).length < quota(card,roster)) {
      next[i] = card;
      // When a figure type runs out, pick the next one that is still available.
      if (next.filter(k => k === card).length === quota(card,roster)) {
        const open = types.find(k => next.filter(v => v === k).length < quota(k,roster));
        if (open) setCard(open);
      }
    }
    setDraft(next);
  }

  function selectTile(i: number) {
    if (editing) return placeTile(i);
    if (!tactics || ready || mode !== "figures" || pending) return;
    if (first === null || first === i) { setFirst(first === i ? null : i); return; }
    if (canMoveTo(own, first, i)) act("wege:move", { number: game!.number, from: first, to: i }, clearSelection);
  }

  function selectWay(r: number) {
    if (!tactics || ready || pending) return;
    if (first === null || first === r) { setFirst(first === r ? null : r); return; }
    act("wege:priority", { number: game!.number, a: first, b: r }, clearSelection);
  }

  function skipReveal() {
    seen.current.step = game!.round.step;
    setRevealAt(null);
  }

  const phaseLabel = planning ? "Planungsphase" : finished ? "Auswertung" : tactics ? "Taktikpause" : phase === "front" ? "Vordere Felder" : "Hintere Felder";
  const foeLine = foeAway && !over
    ? `${foeName} ist gerade nicht verbunden. Der Platz bleibt reserviert.`
    : planning ? (foeReady ? `${foeName} hat die Aufstellung verdeckt.` : `${foeName} stellt gleichzeitig auf.`)
      : tactics ? (foeReady ? `${foeName} hat den Taktikzug abgeschlossen.` : `${foeName} plant gleichzeitig.`)
        : "";
  const title = game.phase === "finished"
    ? (game.seriesWinner === me ? "Du gewinnst die Serie" : `${foeName} gewinnt die Serie`)
    : game.outcome?.winner === null ? "Partie unentschieden"
      : game.outcome?.winner === mySide ? "Du gewinnst die Partie" : `${foeName} gewinnt die Partie`;

  const rules = (
    <details className="rules">
      <summary>Figuren und Spielregeln</summary>
      {types.map(k => (
        <p key={k}>
          <img className="rule-print" src={portraits[k]} alt="" />
          <b>{pieces[k].name}</b> · {pieces[k].rule}
        </p>
      ))}
      <p>{effectRules}</p>
      <p>
        Ihr stellt gleichzeitig auf, jede Seite auf dem eigenen Handy: alle {FIGURES} Figuren und jede Priorität von 1 bis 5 einmal.
        Sobald beide bestätigt haben, öffnen sich die drei vorderen Felder beider Seiten von Weg I bis V.
        Danach sind die Prioritäten sichtbar und ihr macht gleichzeitig je einen Taktikzug.
        Haben beide ihn abgeschlossen, öffnen sich die zwei hinteren Felder von I bis V.
      </p>
      <p>
        Du darfst bis zu zwei eigene verdeckte Figuren bewegen. Wähle eine Figur und
        ein eigenes verdecktes Zielfeld. Ist es besetzt, tauschen beide den Platz.
        Das zählt als eine Bewegung. Von jedem Weg darf nur eine Figur bewegt werden.
        Beim Tausch sind beide Herkunftswege verbraucht. Jede Figur bewegt sich höchstens einmal.
        Zusätzlich oder stattdessen kannst du einmal die Prioritäten zweier Wege tauschen.
        Was du bewegst oder tauschst, sieht die Gegenseite während der Taktikpause nicht.
      </p>
      <p>
        Wer mehr Clashpunkte auf einem Weg hat, erhält seine eigene Priorität
        als Siegespunkte. Bei Gleichstand erhält jede Seite ihre halbe
        Priorität, aufgerundet. Wer mehr Siegespunkte hat, gewinnt die Partie.
        Ein Unentschieden gibt keinen Seriensiegpunkt. Die Serie läuft weiter,
        bis eine Seite die nötigen Siege erreicht.
      </p>
    </details>
  );
  const field = (
    <Feldkarte key={phase + (editing ? "-edit" : "")} game={board} viewer={mySide} phase={phase} twoPlayers
      names={names} locked={!editing} initialDetail={editing || (tactics && !ready) ? mySide : "all"}
      mode={tactics && !ready ? mode : null} first={first} publicPriorities={phase === "tactics" ? game.publicPriorities : []}
      onTile={selectTile} onSelectWay={selectWay}
      onPriority={(way, priority) => {
        const next = priorities.slice();
        exchange(next, way, next.indexOf(priority));
        setPriorities(next);
      }} />
  );

  return (
    <main className="ru-feldkarte wege-online">
      <div className="folio">
        <nav className="folio-nav" aria-label="Spielnavigation">
          <button type="button" className="back-link" onClick={onExit}><span aria-hidden="true">‹</span> Zurück</button>
          <span>Best of {game.format} · Partie {game.number} · Seriensiege {game.wins.join(" : ")}</span>
        </nav>
        <header className="masthead">
          <h1>Die Fünf Wege</h1>
          <strong className="phase">{phaseLabel}</strong>
        </header>
        {foeLine && <div className="turn-line" role="status">{foeLine}</div>}
        {playing && <div className="reveal-status" role="status">
          <strong>Weg {numerals[shown.step % ways.length]} · {phase === "front" ? "Vordere" : "Hintere"} Felder</strong>
          {shown.events.map(event => <span key={event}>{event}</span>)}
          <button type="button" className="wege-online__skip" onClick={skipReveal}>Aufdecken überspringen</button>
        </div>}
        {tactics && <section className="tactic-orders">
          {ready
            ? <p role="status"><strong>Taktikzug abgeschlossen.</strong> Warte auf {foeName}. Danach öffnen die hinteren Felder.</p>
            : <>
              <div className="controls">
                <button type="button" disabled={!movableSources(own).length || pending} aria-pressed={mode === "figures"}
                  onClick={() => { setFirst(null); setMode(mode === "figures" ? null : "figures"); }}>
                  Figur bewegen ({own.moves})
                </button>
                <button type="button" disabled={!own.prioritySwap || pending} aria-pressed={mode === "priority"}
                  onClick={() => { setFirst(null); setMode(mode === "priority" ? null : "priority"); }}>
                  Prioritäten tauschen ({Number(own.prioritySwap)})
                </button>
                <Sprungwahl army={own} value={jump} change={setJump}/>
                <button type="button" className="primary" disabled={pending} onClick={() => act("wege:done", { number: game.number, jump: jump !== null && jumpTargets(own).includes(jump) ? jump : null })}>
                  Taktikzug abschließen
                </button>
              </div>
              <p role="status">{mode === "figures"
                ? first === null ? "Wähle eine eigene verdeckte Figur." : "Wähle ein freies oder besetztes Zielfeld."
                : mode === "priority" ? "Tippe an zwei Wegen auf deine Priorität."
                  : "Bewege bis zu zwei Figuren und tausche auf Wunsch zwei Prioritäten."}</p>
            </>}
        </section>}
        {finished && <ClashAuswertung game={game.round} number={game.number} seriesWinner={seriesWinner} title={title}>
          {game.phase === "finished"
            ? <button type="button" className="primary" onClick={onLobby ?? onExit}>{onLobby ? "Zurück zur Lobby" : "Zum Startmenü"}</button>
            : ready
              ? <p className="wege-online__wait" role="status">Warte auf {foeName}. Partie {game.number + 1} beginnt, sobald ihr beide bereit seid.</p>
              : <>
                {foeReady && <p className="wege-online__wait" role="status">{foeName} ist bereit für Partie {game.number + 1}.</p>}
                <button type="button" className="primary" disabled={pending} onClick={() => act("wege:next", { number: game.number })}>
                  Bereit für Partie {game.number + 1}
                </button>
              </>}
        </ClashAuswertung>}
        {error && <p className="wege-online__error" role="alert">{error}</p>}
        {finished ? <details className="rules"><summary>Feldkarte ansehen</summary>{field}</details> : field}
        {editing && (
          <section className="panel deployment">
            <div className="reserve-heading">
              <h2>Armee aufstellen</h2>
              <span role="status">{count} / {FIGURES} Figuren</span>
            </div>
            <Spezialwahl series={game.format > 1} key={game.number} roster={roster} previous={previous} onChange={next=>{
              setSelection({number:game.number,roster:next}); setDraft(fitRoster(draft,next)); setCard("S");
            }}/>
            <div className="reserve" role="group" aria-label="Figur wählen">
              {types.filter(k=>quota(k,roster)>0).map(k => {
                const left = quota(k,roster) - draft.filter(v => v === k).length;
                return (
                  <button type="button" className="unit" key={k} aria-pressed={card === k}
                    aria-label={pieces[k].name + ", " + left + " verfügbar"} onClick={() => setCard(k)}>
                    <img src={portraits[k]} alt="" draggable={false} />
                    <span><b>{pieces[k].name}</b><small>{left}</small></span>
                  </button>
                );
              })}
            </div>
            <div className="orders">
              <button type="button" onClick={() => setDraft(army(roster))}>Zufällig aufstellen</button>
              <button type="button" className="primary" disabled={count !== FIGURES || pending}
                onClick={() => act("wege:place", { number: game.number, cells: draft, priorities })}>
                {pending ? "Wird verdeckt …" : "Aufstellung bestätigen"}
              </button>
            </div>
            <p className="map-note">Figur wählen und {mySide === 0 ? "links" : "rechts"} einsetzen. Erneutes Antippen nimmt sie zurück. Deine Priorität wählst du direkt am Weg.</p>
          </section>
        )}
        {planning && ready && <section className="tactic-orders">
          <p role="status"><strong>Aufstellung verdeckt.</strong> Warte auf {foeName}. Sobald beide Armeen stehen, öffnen die vorderen Felder von Weg I bis V.</p>
        </section>}
        {!finished && (
          <details className="rules point-list">
            <summary>Clashpunkte · Bronze {hidden(0) ? "?" : totals[0]} : {hidden(1) ? "?" : totals[1]} Schiefer</summary>
            <table>
              <thead><tr><th>Weg</th><th>Bronze</th><th>Schiefer</th></tr></thead>
              <tbody>{ways.map(r => <tr key={r}>
                <th>{numerals[r]}</th>
                <td>{hidden(0) ? "?" : power(board.players[0], r, !planning, !!board.players[0].activated?.[r])}</td>
                <td>{hidden(1) ? "?" : power(board.players[1], r, !planning, !!board.players[1].activated?.[r])}</td>
              </tr>)}</tbody>
            </table>
          </details>
        )}
        {rules}
      </div>
    </main>
  );
}

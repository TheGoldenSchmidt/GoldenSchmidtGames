import { useEffect, useRef, useState } from "react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import {
  army, canChangePriority, canSwap, currentWay, exchange, FIGURES, indices, pieces, power, revealOrder, STEPS, teams, types, ways,
  winsNeeded, type Army, type Piece, type Side
} from "../../shared/fuenfWege";
import type { Ack, GuestProfile, RoomState } from "../../shared/types";
import { sendGameMove, socket } from "../lib/socket";

const numerals = ["I", "II", "III", "IV", "V"];
const emptyCells = () => Array<Piece | null>(25).fill(null);
const teamClass = (side: Side) => (side === 0 ? "bronze" : "schiefer");

/**
 * Die Fünf Wege aus Rich’s Universe auf zwei Handys. Gestaltung aus dem
 * Experiment (wege.css); für das Hochformat stehen die Wege senkrecht:
 * die eigene Burg unten, die gegnerische oben, dazwischen die Frontlinie.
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
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const [draft, setDraft] = useState(emptyCells);
  const [priorities, setPriorities] = useState([1, 2, 3, 4, 5]);
  const [card, setCard] = useState<Piece>("S");
  const [mode, setMode] = useState<"figures" | "priority" | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const game = room.wegeGame;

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
  useEffect(() => { setMode(null); setFirst(null); }, [game?.number, game?.phase, game?.round.step, game?.ready.join()]);

  if (!game) return <main className="ru-wege wege-online"><div className="content"><p className="note" role="status">Partie wird geladen …</p></div></main>;

  const seat = game.order.indexOf(profile.id);
  if (seat < 0) {
    return <main className="ru-wege wege-online"><div className="content">
      <button type="button" onClick={onExit}>Zurück</button>
      <p className="note" role="status">Diese Partie spielen {game.order.map(id => game.names[id]).join(" und ")}.</p>
    </div></main>;
  }
  const mySide = seat as Side, foeSide: Side = mySide === 0 ? 1 : 0;
  const me = profile.id, foeId = game.order[foeSide];
  const foeName = game.names[foeId] ?? "Gegenseite";
  const foeAway = room.players.find(player => player.id === foeId)?.connected === false;
  const { phase, round } = game;
  const planning = phase === "planning", tactic = phase === "tactic", over = phase === "result" || phase === "finished";
  const ready = game.ready[mySide];
  const editing = planning && !ready;
  const own: Army = editing ? { ...round.players[mySide], cells: draft, priorities } : round.players[mySide];
  const foe = round.players[foeSide];
  const placed = draft.filter(Boolean).length;
  const way = tactic ? currentWay(round) : -1;
  const ownPower = (r: number) => power(own, r, tactic);
  const foePower = (r: number) => power(foe, r, tactic);
  const total = (side: "own" | "foe") => ways.reduce((sum, r) => sum + (side === "own" ? ownPower(r) : foePower(r)), 0);
  const seriesTarget = winsNeeded(game.format);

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

  function placeTile(i: number) {
    const next = draft.slice();
    if (next[i]) {
      next[i] = null;
      setDraft(next);
      return;
    }
    if (next.filter(k => k === card).length >= pieces[card].count) return;
    next[i] = card;
    setDraft(next);
    // When a figure type runs out, pick the next one that is still available.
    if (next.filter(k => k === card).length === pieces[card].count) {
      const open = types.find(k => next.filter(v => v === k).length < pieces[k].count);
      if (open) setCard(open);
    }
  }

  function clearSelection() {
    setMode(null);
    setFirst(null);
  }

  function tapOwnTile(i: number) {
    if (editing) return placeTile(i);
    if (mode !== "figures" || !canSwap(own, i)) return;
    if (first === null || first === i) { setFirst(first === i ? null : i); return; }
    act("wege:swap", { number: game!.number, step: round.step, a: first, b: i }, clearSelection);
  }

  function tapPriority(r: number) {
    if (first === null || first === r) { setFirst(first === r ? null : r); return; }
    act("wege:priority", { number: game!.number, step: round.step, a: first, b: r }, clearSelection);
  }

  function seatStatus(id: string, side: Side) {
    if (room.players.find(player => player.id === id)?.connected === false) return "Nicht verbunden";
    const done = game!.ready[side];
    if (planning) return done ? "Aufstellung verdeckt" : "Stellt auf";
    if (tactic) return done ? "Taktikzug abgeschlossen" : "Plant den Taktikzug";
    if (phase === "finished") return game!.seriesWinner === id ? "Gewinnt die Serie" : "Serie beendet";
    return done ? `Bereit für Partie ${game!.number + 1}` : "Sieht die Wertung";
  }

  function castle(side: Side, position: "top" | "bottom") {
    const id = game!.order[side], mine = side === mySide;
    const status = seatStatus(id, side);
    const points = mine ? total("own") : planning ? "?" : total("foe");
    return <div className={`wege-online__castle wege-online__castle--${position}`}>
      <div className={`wege-online__banner wege-online__banner--${teamClass(side)}${status === "Nicht verbunden" ? " is-away" : ""}`}>
        <CharacterAvatar id={room.players.find(player => player.id === id)?.characterId} decorative />
        <span className="wege-online__who"><strong>{mine ? "Du" : game!.names[id]} · {teams[side]}</strong><small>{status}</small></span>
        <span className="wege-online__points" aria-label={`Clashpunkte ${planning && !mine ? "verdeckt" : points}`}>
          <b aria-hidden="true">{points}</b><small aria-hidden="true">{over ? "Endstand" : planning ? "Aufstellung" : "aufgedeckt"}</small>
        </span>
      </div>
    </div>;
  }

  function foeTile(r: number, c: number) {
    const i = r * 5 + c, open = foe.open[i], k = foe.cells[i];
    const label = `${foeName}, Weg ${r + 1}, Feld ${c + 1}, ${!open ? "verdeckt" : k ? pieces[k].name : "leer"}`;
    return <span key={i} role="img" aria-label={label}
      className={["tile", "foe", c >= 3 ? "back" : "", open ? "shown" : "fog"].join(" ")}>
      {open && k ? pieces[k].icon : "·"}
    </span>;
  }

  function ownTile(r: number, c: number) {
    const i = r * 5 + c, k = own.cells[i];
    const usable = editing || (tactic && !ready && mode === "figures" && canSwap(own, i));
    return <button key={i} type="button" disabled={!usable || pending} onClick={() => tapOwnTile(i)}
      aria-pressed={mode === "figures" ? first === i : undefined}
      aria-label={`Dein Feld, Weg ${r + 1}, Feld ${c + 1}, ${k ? pieces[k].name : "leer"}${own.open[i] ? ", aufgedeckt" : ""}`}
      className={["tile", c >= 3 ? "back" : "", own.open[i] ? "shown" : "", mode === "figures" && first === i ? "pick" : ""].join(" ")}>
      {k ? pieces[k].icon : "·"}
    </button>;
  }

  function ownPriority(r: number) {
    if (editing) {
      return <select aria-label={`Deine Priorität für Weg ${r + 1}`} value={priorities[r]}
        onChange={event => { const next = priorities.slice(); exchange(next, r, next.indexOf(Number(event.target.value))); setPriorities(next); }}>
        {ways.map(n => <option key={n} value={n + 1}>{n + 1}</option>)}
      </select>;
    }
    if (mode === "priority") {
      return <button type="button" className={first === r ? "sel" : ""} aria-pressed={first === r}
        disabled={!canChangePriority(own, r) || pending} onClick={() => tapPriority(r)}
        aria-label={`Priorität ${own.priorities[r]} auf Weg ${r + 1} tauschen`}>{own.priorities[r]}</button>;
    }
    return <span aria-label={`Deine Priorität für Weg ${r + 1}: ${own.priorities[r]}`}>{own.priorities[r]}</span>;
  }

  function foePriority(r: number) {
    const value = foe.priorities[r];
    return <span aria-label={value ? `Priorität von ${foeName} für Weg ${r + 1}: ${value}` : `Priorität von ${foeName} für Weg ${r + 1}: verdeckt`}>{value ?? "?"}</span>;
  }

  const outcome = game.outcome;
  const wayClass = (r: number) => {
    if (!over || !outcome) return "";
    const a = power(round.players[0], r, false), b = power(round.players[1], r, false);
    return a === b ? " is-tie" : a > b ? " is-bronze" : " is-schiefer";
  };
  const swappable = indices.filter(i => canSwap(own, i)).length;
  const priorityWays = ways.filter(r => canChangePriority(own, r)).length;
  const nextStep = round.step + 1;
  const phaseLabel = planning ? "Planungsphase" : tactic ? `Taktikphase · ${round.step + 1}/${STEPS}` : "Clashphase";
  const outcomeTitle = !outcome ? "" : phase === "finished"
    ? (game.seriesWinner === me ? "Du gewinnst die Serie" : `${foeName} gewinnt die Serie`)
    : outcome.winner === null ? "Partie unentschieden" : outcome.winner === mySide ? "Du gewinnst die Partie" : `${foeName} gewinnt die Partie`;

  return <main className="ru-wege wege-online">
    <div className="content">
      <button type="button" onClick={onExit}>Zurück</button>
      <header>
        <h1>Die Fünf Wege</h1>
        <span className="tag phase">{phaseLabel}</span>
      </header>
      <p className="series" role="status">
        Best of {game.format} · Partie {game.number} · Seriensiege: du {game.wins[mySide]}, {foeName} {game.wins[foeSide]}
      </p>
      {foeAway && !over && <p className="note" role="status">{foeName} ist gerade nicht verbunden. Der Platz bleibt reserviert, bis die Verbindung zurück ist.</p>}

      <section className={`wege-online__field${mode === "figures" ? " is-swapping" : ""}`} aria-label="Fünf Wege zwischen den Burgen">
        {castle(foeSide, "top")}
        <div className="wege-online__ways">
          {ways.map(r => <div key={r} className={`wege-online__way${r === way ? " is-current" : ""}${wayClass(r)}`}>
            <div className="wege-online__prio wege-online__prio--foe">{foePriority(r)}</div>
            <div className="wege-online__section">{[4, 3].map(c => foeTile(r, c))}</div>
            <div className="wege-online__section">{[2, 1, 0].map(c => foeTile(r, c))}</div>
            <div className="wege-online__front" aria-label={`Weg ${r + 1}: Clashpunkte ${foeName} ${planning ? "verdeckt" : foePower(r)}, du ${ownPower(r)}`}>
              <small aria-hidden="true">{planning ? "?" : foePower(r)}</small>
              <b aria-hidden="true">{numerals[r]}</b>
              <small aria-hidden="true">{ownPower(r)}</small>
            </div>
            <div className="wege-online__section">{[0, 1, 2].map(c => ownTile(r, c))}</div>
            <div className="wege-online__section">{[3, 4].map(c => ownTile(r, c))}</div>
            <div className="wege-online__prio">{ownPriority(r)}</div>
          </div>)}
        </div>
        {castle(mySide, "bottom")}
      </section>

      <section className="panel">
        {editing && <>
          <div className="bar">
            <h2>Armee aufstellen</h2>
            <span aria-live="polite">{placed} / {FIGURES} Figuren</span>
          </div>
          <p>Wähle eine Figur und tippe auf ein Feld deiner Seite unten. Erneutes Antippen nimmt sie zurück. Unter jedem Weg vergibst du eine Priorität von 1 bis 5.</p>
          <div className="cards">
            {types.map(k => <button type="button" key={k} className={"card " + (card === k ? "sel" : "")} aria-pressed={card === k} onClick={() => setCard(k)}>
              <b>{pieces[k].icon} {pieces[k].name}</b>
              <small>{pieces[k].count - draft.filter(v => v === k).length} verfügbar</small>
            </button>)}
          </div>
          <footer>
            <button type="button" onClick={() => setDraft(army())}>Zufällig aufstellen</button>
            <button type="button" className="primary" disabled={placed !== FIGURES || pending}
              onClick={() => act("wege:place", { number: game.number, cells: draft, priorities })}>
              {pending ? "Wird verdeckt …" : "Aufstellung bestätigen"}
            </button>
          </footer>
          <p className="note">{foeName} stellt gleichzeitig auf dem eigenen Handy auf.</p>
        </>}

        {planning && ready && <>
          <h2>Aufstellung verdeckt</h2>
          <p role="status">Warte auf {foeName}. Sobald beide Armeen stehen, öffnet Weg {revealOrder[0] + 1} vorne.</p>
        </>}

        {tactic && <>
          <h2>Weg {way + 1} · {round.step < 5 ? "Vorderer" : "Hinterer"} Abschnitt</h2>
          <p className="report" role="status">{round.events.join(" ") || "Beide Seiten haben ihren Abschnitt aufgedeckt."}</p>
          <p className="note">
            Prioritäten von {foeName}: {round.step >= 4 ? "ab jetzt oben sichtbar." : "werden nach dem fünften Abschnitt sichtbar."}{" "}
            Als Nächstes öffnet Weg {revealOrder[nextStep % 5] + 1} {nextStep < 5 ? "vorne" : "hinten"}.
          </p>
          {ready
            ? <p role="status"><strong>Taktikzug abgeschlossen.</strong> Warte auf {foeName}.</p>
            : <>
              <div className="controls">
                <button type="button" aria-pressed={mode === "figures"} className={mode === "figures" ? "sel" : ""} disabled={swappable < 2 || pending}
                  onClick={() => { setFirst(null); setMode(mode === "figures" ? null : "figures"); }}>
                  Figuren tauschen ({own.swaps})
                </button>
                <button type="button" aria-pressed={mode === "priority"} className={mode === "priority" ? "sel" : ""} disabled={priorityWays < 2 || pending}
                  onClick={() => { setFirst(null); setMode(mode === "priority" ? null : "priority"); }}>
                  Prioritäten tauschen ({Number(own.prioritySwap)})
                </button>
              </div>
              {mode === "figures" && <p className="note">Tippe auf zwei eigene verdeckte Figuren. Aufgedeckte Felder haben einen grünen Unterstrich; ein getauschter Weg bleibt für weitere Figurentausche gesperrt.</p>}
              {mode === "priority" && <p className="note">Tippe unter zwei Wegen auf die Prioritäten, die du tauschen willst. Auf beiden Wegen muss noch eine eigene Figur verdeckt stehen.</p>}
              {game.ready[foeSide] && <p className="note">{foeName} hat den Taktikzug schon abgeschlossen.</p>}
              <button type="button" className="primary" disabled={pending} onClick={() => act("wege:done", { number: game.number, step: round.step })}>
                Taktikzug abschließen
              </button>
            </>}
        </>}

        {over && outcome && <>
          <h2 className="win">{outcomeTitle}</h2>
          <p>Siegespunkte dieser Partie: du {outcome.total[mySide]}, {foeName} {outcome.total[foeSide]}.{" "}
            {phase === "finished" ? `Seriensiege ${game.wins[mySide]} : ${game.wins[foeSide]}.` : `Für den Seriensieg braucht ihr ${seriesTarget} ${seriesTarget === 1 ? "Sieg" : "Siege"}.`}</p>
          {round.events.length > 0 && <p className="report">{round.events.join(" ")}</p>}
          <table>
            <thead><tr><th>Weg</th><th>Clashpunkte<br />du : {foeName}</th><th>Siegespunkte<br />du : {foeName}</th></tr></thead>
            <tbody>{ways.map(r => <tr key={r}>
              <td>{numerals[r]}</td>
              <td>{power(own, r, false)} : {power(foe, r, false)}</td>
              <td>{outcome.rows[r][mySide]} : {outcome.rows[r][foeSide]}</td>
            </tr>)}</tbody>
          </table>
          {phase === "finished"
            ? <button type="button" className="primary" onClick={onLobby ?? onExit}>{onLobby ? "Zurück zur Lobby" : "Zum Startmenü"}</button>
            : ready
              ? <p role="status">Warte auf {foeName}. Partie {game.number + 1} beginnt, sobald ihr beide bereit seid.</p>
              : <button type="button" className="primary" disabled={pending} onClick={() => act("wege:next", { number: game.number })}>Bereit für Partie {game.number + 1}</button>}
        </>}

        {error && <p className="wege-online__error" role="alert">{error}</p>}
      </section>

      <details className="panel">
        <summary>Figuren und Spielregeln</summary>
        {types.map(k => <p key={k}><b>{pieces[k].count} × {pieces[k].name}</b> · {pieces[k].rule}</p>)}
        <p>Ihr stellt gleichzeitig auf, jede Seite auf dem eigenen Handy: alle {FIGURES} Figuren und jede Priorität von 1 bis 5 einmal. Die Wege öffnen von V bis I, erst vorne, dann hinten. Nach dem fünften Abschnitt werden beide Prioritäten sichtbar.</p>
        <p>Vor jedem Abschnitt macht ihr gleichzeitig euren Taktikzug. Zweimal je Partie darfst du zwei eigene verdeckte Figuren tauschen; jeder beteiligte Weg ist danach für weitere Figurentausche gesperrt. Einmal darfst du zwei Prioritäten tauschen, wenn auf beiden Wegen noch je eine eigene Figur verdeckt steht. Deine Tausche sieht die Gegenseite nicht.</p>
        <p>Wer mehr Clashpunkte auf einem Weg hat, erhält seine eigene Priorität als Siegespunkte. Bei Gleichstand erhält jede Seite ihre halbe Priorität, aufgerundet. Wer mehr Siegespunkte hat, gewinnt die Partie. Ein Unentschieden gibt keinen Seriensiegpunkt; die Serie läuft weiter, bis eine Seite die nötigen Siege erreicht.</p>
      </details>
    </div>
  </main>;
}

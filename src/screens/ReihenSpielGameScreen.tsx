import { useEffect, useRef, useState } from "react";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { CharacterAvatar } from "../components/CharacterAvatar";
import Burgfeld from "../richs-universe/experiments/das-reihen-spiel/Burgfeld";
import { REIHEN_FIGURES, REIHEN_LINE_MAX, REIHEN_MOVES, reihenBudget, reihenLineWinner, reihenTotal, type ReihenGame, type ReihenMove } from "../../shared/reihenSpiel";
import type { Ack, GuestProfile, RoomState } from "../../shared/types";
import { sendGameMove, socket } from "../lib/socket";

const moveSymbol: Record<ReihenMove, string> = { Schere: "✂", Stein: "●", Papier: "▤" };

function lineCount(value: number) {
  return `${value} ${value === 1 ? "Linie" : "Linien"}`;
}

/**
 * Das Reihen Spiel aus Rich’s Universe auf zwei Handys. Jedes Handy zeigt die
 * eigene Seite als bronzene Burg vorne; Spielfläche und Bedienelemente stammen
 * aus dem Experiment (Burgfeld, dasReihenSpiel.css).
 */
export function ReihenSpielGameScreen({ profile, initialRoom, onExit, onLobby }: {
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
  const [draft, setDraft] = useState([0, 0, 0]);
  const [firstBudget, setFirstBudget] = useState(7);
  const game = room.reihenGame;

  useEffect(() => {
    const update = (next: RoomState) => { if (next.code === initialRoom.code) setRoom(next); };
    socket.on("room:updated", update);
    socket.emit("qwixx:state", (response: Ack<RoomState>) => {
      if (response.ok && response.data?.code === initialRoom.code) setRoom(response.data);
    });
    return () => { socket.off("room:updated", update); };
  }, [initialRoom.code]);
  // A new round starts with an empty board.
  useEffect(() => { setDraft([0, 0, 0]); }, [game?.round]);

  if (!game) return <main className="page iw-menu"><IslandWorld /><p className="iw-note" role="status">Partie wird geladen …</p></main>;

  const me = profile.id;
  const opponent = game.order.find(id => id !== me) ?? game.order[1];
  const opponentName = game.names[opponent] ?? "Gegenseite";
  const opponentAway = room.players.find(player => player.id === opponent)?.connected === false;
  const round = game.round - 1;
  const mine = game.placements[round]?.[me] ?? null;
  const theirs = game.placements[round]?.[opponent] ?? null;
  const budget = reihenBudget(game, me);
  const chooseBudget = budget.min !== budget.max;
  const target = chooseBudget ? firstBudget : budget.min;
  const placed = reihenTotal(draft);
  const roundLabel = game.level === 2 ? `Durchgang ${game.round} von 2` : null;

  function act(event: string, payload: object) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    sendGameMove(room, event, payload, (timeout, response) => {
      lock.current = false;
      setPending(false);
      if (timeout) setError("Der Spieltisch antwortet nicht. Prüfe die Verbindung und tippe erneut.");
      else if (!response.ok) setError(response.error ?? "Aktion nicht möglich.");
      else if (response.data) setRoom(response.data);
    });
  }

  function step(index: number, change: -1 | 1) {
    setDraft(current => {
      const next = [...current];
      if (change < 0 && next[index] > 0) next[index] -= 1;
      if (change > 0 && next[index] < REIHEN_LINE_MAX && reihenTotal(next) < target) next[index] += 1;
      return next;
    });
  }

  function seatStatus(id: string, current: ReihenGame) {
    if (room.players.find(player => player.id === id)?.connected === false) return "Nicht verbunden";
    if (current.phase === "setup") return current.ready[id] ? "Aufstellung verdeckt" : "Stellt auf";
    if (current.phase === "rps") return current.ready[id] ? "Hat gewählt" : "Wählt";
    if (current.phase === "finished") return current.winner === id ? "Gewinnt die Partie" : "Partie beendet";
    return "Verbunden";
  }

  /** Bronze is always this phone's side, slate the other phone's. */
  function seat(id: string, army: "bronze" | "schiefer", label: string) {
    const status = seatStatus(id, game!);
    return <div className={`reihen-online__seat reihen-online__seat--${army}${status === "Nicht verbunden" ? " is-away" : ""}`}>
      <CharacterAvatar id={room.players.find(player => player.id === id)?.characterId} decorative />
      <span><strong>{label}</strong><small>{status}</small></span>
    </div>;
  }

  const shown = game.revealed - 1;
  const ownAtLine = mine?.[shown] ?? 0, theirsAtLine = theirs?.[shown] ?? 0;
  const lineWinner = reihenLineWinner(ownAtLine, theirsAtLine);
  const surplus = Math.abs(ownAtLine - theirsAtLine);
  const myMove = game.rps[me];

  return <main className="page iw-menu route-selection ru-reihen-spiel reihen-online screen-enter">
    <IslandWorld />
    <ScreenHeader title="Das Reihen Spiel" onBack={onExit} />
    <section className="page__content">
      <div className="iw-card ru-reihen-spiel__card">
        <section className="reihen-online__duel" aria-label="Spielstand">
          {seat(me, "bronze", "Du")}
          <div className="reihen-online__tally" role="img" aria-label={`Gewonnene Linien: du ${game.scores[me]}, ${opponentName} ${game.scores[opponent]}`}>
            <strong>{game.scores[me]} : {game.scores[opponent]}</strong><small>Linien</small>
          </div>
          {seat(opponent, "schiefer", opponentName)}
        </section>

        {opponentAway && game.phase !== "finished" && <p className="ru-reihen-spiel__note" role="status">
          {opponentName} ist gerade nicht verbunden. Der Platz bleibt reserviert, bis die Verbindung zurück ist.
        </p>}

        {game.phase === "setup" && !game.ready[me] && <>
          <p className="ru-reihen-spiel__eyebrow">{roundLabel ?? "Aufstellung"}</p>
          <h2 className="iw-plank iw-card__title">Figuren verteilen</h2>
          <p className="iw-card__lead">Verteile {target} Figuren auf die drei Linien, höchstens {REIHEN_LINE_MAX} pro Linie. {opponentName} stellt gleichzeitig auf dem eigenen Handy auf.</p>
          {chooseBudget && <div className="ru-reihen-spiel__budget">
            <span>Figuren für Durchgang 1</span>
            <div className="ru-reihen-spiel__stepper">
              <button type="button" aria-label="Eine Figur weniger für Durchgang 1" disabled={firstBudget <= Math.max(budget.min, placed)} onClick={() => setFirstBudget(value => Math.max(budget.min, placed, value - 1))}>−</button>
              <strong aria-live="polite">{firstBudget}</strong>
              <button type="button" aria-label="Eine Figur mehr für Durchgang 1" disabled={firstBudget >= budget.max} onClick={() => setFirstBudget(value => Math.min(budget.max, value + 1))}>+</button>
            </div>
            <small>{REIHEN_FIGURES - firstBudget} Figuren bleiben für Durchgang 2.</small>
          </div>}
          {game.level === 2 && game.round === 2 && <p className="ru-reihen-spiel__note">Für diesen Durchgang bleiben dir {target} Figuren.</p>}
          <Burgfeld draft={draft} side={0} />
          <div className="ru-reihen-spiel__allocations">
            {draft.map((count, index) => <div className="ru-reihen-spiel__allocation" key={index}>
              <div><strong>Linie {index + 1}</strong><small>max. {REIHEN_LINE_MAX}</small></div>
              <div className="ru-reihen-spiel__stepper">
                <button type="button" aria-label={`Weniger Figuren auf Linie ${index + 1}`} disabled={count === 0} onClick={() => step(index, -1)}>−</button>
                <output aria-live="polite">{count}</output>
                <button type="button" aria-label={`Mehr Figuren auf Linie ${index + 1}`} disabled={count === REIHEN_LINE_MAX || placed >= target} onClick={() => step(index, 1)}>+</button>
              </div>
            </div>)}
          </div>
          <p className="ru-reihen-spiel__remaining" aria-live="polite">Noch zu verteilen: {target - placed}</p>
          <button className="button button--primary ru-reihen-spiel__wide-button" disabled={placed !== target || pending} onClick={() => act("reihen:place", { lines: draft })}>
            {pending ? "Wird verdeckt …" : "Aufstellung verdecken"}
          </button>
        </>}

        {game.phase === "setup" && game.ready[me] && <>
          <p className="ru-reihen-spiel__eyebrow">{roundLabel ?? "Aufstellung"}</p>
          <h2 className="iw-plank iw-card__title">Aufstellung verdeckt</h2>
          <p className="iw-card__lead" role="status">Warte auf {opponentName}. Sobald beide Aufstellungen stehen, werden die Linien nacheinander enthüllt.</p>
          <Burgfeld draft={mine ?? [0, 0, 0]} side={0} />
        </>}

        {game.phase === "reveal" && <>
          <p className="ru-reihen-spiel__eyebrow">{roundLabel ?? "Enthüllung"}</p>
          <h2 className="iw-plank iw-card__title">{game.revealed === 0 ? "Beide stehen bereit" : `Linie ${game.revealed}`}</h2>
          <p className="iw-card__lead">{game.revealed === 0
            ? "Ihr könnt beide enthüllen. Jede Linie erscheint gleichzeitig auf beiden Handys."
            : "Die Figuren treffen aufeinander."}</p>
          <Burgfeld armies={[mine, theirs]} visibleThrough={shown} clash={game.revealed > 0} showOwn />
          {game.revealed > 0 && <div className="ru-reihen-spiel__outcome" role="status">
            <p className="ru-reihen-spiel__score">Deine Figuren: {ownAtLine}. Figuren von {opponentName}: {theirsAtLine}.</p>
            {lineWinner === null
              ? <p>Gleichstand. Beide Seiten verlieren ihre Figuren; niemand gewinnt die Linie.</p>
              : <p><strong>{lineWinner === 0 ? "Du gewinnst" : `${opponentName} gewinnt`}</strong> die Linie. {surplus} {surplus === 1 ? "Figur bleibt" : "Figuren bleiben"} übrig.</p>}
          </div>}
          {game.revealed === 3 && game.level === 2 && game.round === 1 && <p className="ru-reihen-spiel__note">
            Durchgang 1 ist abgeschlossen. Das Brett wird zurückgesetzt; deine übrigen {REIHEN_FIGURES - reihenTotal(mine ?? [])} Figuren kommen in Durchgang 2 zum Einsatz.
          </p>}
          {game.revealed < 3
            ? <button className="button button--primary ru-reihen-spiel__wide-button" disabled={pending} onClick={() => act("reihen:reveal", { round: game.round, line: game.revealed })}>Linie {game.revealed + 1} enthüllen</button>
            : <button className="button button--primary ru-reihen-spiel__wide-button" disabled={pending} onClick={() => act("reihen:continue", { round: game.round })}>
              {game.level === 2 && game.round === 1 ? "Durchgang 2 vorbereiten" : "Gesamtergebnis"}
            </button>}
        </>}

        {game.phase === "rps" && <>
          <p className="ru-reihen-spiel__eyebrow">Stichentscheid</p>
          <h2 className="iw-plank iw-card__title">{myMove ? "Wahl verdeckt" : "Schere, Stein, Papier"}</h2>
          <p className="iw-card__lead">{game.lastRps
            ? `Gleichstand: Ihr habt beide ${game.lastRps[me]} gewählt. Wählt erneut.`
            : `Ihr habt beide ${lineCount(game.scores[me])} gewonnen. Wähle geheim; die Wahl erscheint erst, wenn ${opponentName} auch gewählt hat.`}</p>
          {myMove
            ? <p className="ru-reihen-spiel__note" role="status">Du hast {myMove} gewählt. Warte auf {opponentName}.</p>
            : <div className="ru-reihen-spiel__rps" role="group" aria-label="Deine geheime Wahl">
              {REIHEN_MOVES.map(move => <button key={move} type="button" disabled={pending} onClick={() => act("reihen:rps", { move })}>
                <span aria-hidden="true">{moveSymbol[move]}</span><strong>{move}</strong>
              </button>)}
            </div>}
        </>}

        {game.phase === "finished" && <>
          <p className="ru-reihen-spiel__eyebrow">Partie beendet</p>
          <h2 className="iw-plank iw-card__title">{game.winner === me ? "Du gewinnst!" : `${game.names[game.winner ?? opponent]} gewinnt!`}</h2>
          <p className="iw-card__lead">{game.lastRps
            ? `Gleich viele Linien. Im Stichentscheid hast du ${game.lastRps[me]} gewählt, ${opponentName} ${game.lastRps[opponent]}.`
            : `Du hast ${lineCount(game.scores[me])} gewonnen, ${opponentName} ${lineCount(game.scores[opponent])}.`}</p>
          <Burgfeld armies={[mine, theirs]} visibleThrough={2} showOwn />
          <button className="button button--primary ru-reihen-spiel__wide-button" onClick={onLobby ?? onExit}>{onLobby ? "Zurück zur Lobby" : "Zum Startmenü"}</button>
        </>}

        {error && <p className="error-message" role="alert">{error}</p>}
      </div>
    </section>
  </main>;
}

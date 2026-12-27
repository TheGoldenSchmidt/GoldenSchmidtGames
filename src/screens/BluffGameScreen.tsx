import { useEffect, useRef, useState } from "react";
import { bluffChoice, BLUFF_LIMIT, BLUFF_POINTS, type BluffGame } from "../../shared/bluff";
import type { Ack, GuestProfile, RoomState } from "../../shared/types";
import { CharacterAvatar, playerCharacters } from "../components/CharacterAvatar";
import { sendGameMove, socket } from "../lib/socket";

type Figures = ReturnType<typeof playerCharacters>;
const points = (n: number) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`;
const names = (game: BluffGame, ids: string[]) => ids.map(id => game.names[id]).join(", ");

function Scores({ game, figures, me }: { game: BluffGame; figures: Figures; me: string }) {
  const ranked = [...game.order].sort((a, b) => game.scores[b] - game.scores[a]);
  return <ol className="gs-scoreboard bluff-scores" aria-label="Punktestand">
    {ranked.map(id => <li key={id} className={game.scores[id] === game.scores[ranked[0]] ? "is-leader" : ""}>
      <CharacterAvatar id={figures[id]} decorative />
      <strong>{game.names[id]}{id === me && " (du)"}</strong>
      <span>{game.phase === "reveal" && <small>+{game.gains[id]}</small>}<b>{points(game.scores[id])}</b></span>
    </li>)}
  </ol>;
}

function Players({ game, figures, room }: { game: BluffGame; figures: Figures; room: RoomState }) {
  return <section className="bluff-players">
    <h2>{game.phase === "write" ? "Antworten" : "Tipps"} <span>{game.ready.length} von {game.order.length}</span></h2>
    <ul className="gs-bet-status">
      {game.order.map(id => {
        const ready = game.ready.includes(id), online = room.players.some(p => p.id === id && p.connected);
        return <li key={id} className={ready ? "is-set" : ""}>
          <CharacterAvatar id={figures[id]} decorative />
          <span>{game.names[id]}</span>
          <small>{!online ? "offline" : ready ? "fertig" : game.phase === "write" ? "schreibt" : "überlegt"}</small>
        </li>;
      })}
    </ul>
  </section>;
}

function Choices({ game, me, selected, disabled, onPick }: {
  game: BluffGame; me: string; selected?: number; disabled: boolean; onPick: (index: number) => void;
}) {
  const own = bluffChoice(game, me), reveal = game.phase === "reveal";
  return <ol className="bluff-choices" aria-label="Alle Antworten">
    {game.choices.map((text, i) => {
      const mine = i === own, right = reveal && text === game.rounds[game.index].solution;
      const authors = reveal ? game.order.filter(id => bluffChoice(game, id) === i) : [];
      const voters = reveal ? game.order.filter(id => game.votes[id] === i) : [];
      const content = <>
        <b aria-hidden="true">{String.fromCharCode(65 + i)}</b>
        <span>{text}
          {reveal ? <>
            <small>{right ? "Richtige Antwort" : `Bluff von ${names(game, authors)}`}</small>
            {right && authors.length > 0 && <small>Selbst gewusst · {names(game, authors)}</small>}
            {voters.length > 0 && <small>Getippt von {names(game, voters)}</small>}
          </> : mine ? <small>Deine Antwort · gesperrt</small> : selected === i && <small>Dein Tipp</small>}
        </span>
      </>;
      return <li key={i}>{reveal
        ? <div className={`bluff-option${right ? " is-right" : ""}`}>{content}</div>
        : <button className={`bluff-option${mine ? " is-own" : ""}`} disabled={disabled || mine} aria-pressed={i === selected} onClick={() => onPick(i)}>{content}</button>}
      </li>;
    })}
  </ol>;
}

export function BluffGameScreen({ profile, initialRoom, onExit, onLobby }: {
  profile: GuestProfile; initialRoom: RoomState; onExit: () => void; onLobby: () => void;
}) {
  const [room, setRoom] = useState(initialRoom);
  const [draft, setDraft] = useState("");
  const [choice, setChoice] = useState<number>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const game = room.bluffGame, me = profile.id;

  useEffect(() => {
    const update = (next: RoomState) => { if (next.code === initialRoom.code) setRoom(next); };
    socket.on("room:updated", update);
    socket.emit("qwixx:state", (response: Ack<RoomState>) => {
      if (response.ok && response.data) update(response.data);
    });
    return () => { socket.off("room:updated", update); };
  }, [initialRoom.code]);

  useEffect(() => {
    setChoice(undefined);
    setDraft("");
    setError("");
    window.scrollTo({ top: 0 });
  }, [game?.index, game?.phase]);

  if (!game) return <main className="gs-studio bluff"><p role="status">Die Partie wird geladen …</p></main>;

  const { phase, index, length } = game, round = game.rounds[index], last = index + 1 === length;
  const host = room.hostId === me, figures = playerCharacters(room, undefined, undefined);
  const locked = game.ready.includes(me), waiting = game.order.filter(id => !game.ready.includes(id));
  const finished = phase === "finished", reveal = phase === "reveal", writing = phase === "write";
  const selected = game.votes[me] ?? choice;
  const known = !writing && locked && game.votes[me] === null;
  const right = reveal && (known || selected !== undefined && game.choices[selected] === round.solution);
  const fooled = reveal && !known ? game.order.filter(id => game.votes[id] === bluffChoice(game, me)).length : 0;

  function act(action: "write" | "vote" | "next", value?: string | number) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    sendGameMove(room, "bluff:move", { action, index, value }, (timeout, response) => {
      lock.current = false;
      setPending(false);
      if (timeout) setError("Keine Verbindung zum Spieltisch. Versuche es erneut.");
      else if (!response.ok) setError(response.error ?? "Aktion nicht möglich.");
      else if (response.data) setRoom(response.data);
    });
  }

  return <main className="gs-studio bluff">
    <header className="bluff-header">
      <strong>Bluffbande</strong>
      <button onClick={onExit}>Verlassen</button>
    </header>
    {finished ? <section className="bluff-finish">
      <div className="bluff-mask" aria-hidden="true" />
      <p className="gs-kicker">Endstand</p>
      <h1>{game.winners.length > 1 ? "Geteilter Sieg!" : game.winners[0] === me ? "Du gewinnst!" : `${game.names[game.winners[0]]} gewinnt!`}</h1>
      {game.winners.length > 1 && <p>{names(game, game.winners)}</p>}
      <Scores game={game} me={me} figures={figures} />
      <button className="gs-action" onClick={onLobby}>Zurück zur Lobby</button>
      <p className="gs-note">Fragen aus <a href="https://www.wikidata.org/" rel="noreferrer" target="_blank">Wikidata</a> (CC0) und von <a href="https://the-trivia-api.com/" rel="noreferrer" target="_blank">The Trivia API</a> (deutsche Übersetzung, <a href="https://creativecommons.org/licenses/by-nc/4.0/deed.de" rel="noreferrer" target="_blank">CC BY-NC 4.0</a>).</p>
    </section> : <>
      <div className="bluff-round">
        <span>Runde {index + 1} von {length}</span>
        <div aria-hidden="true">{Array.from({ length }, (_, i) => <i key={i} className={i <= index ? "is-lit" : ""} />)}</div>
        <span>{points(game.scores[me])}</span>
      </div>
      <div className="bluff-stage" key={`${index}-${phase}`}>
        <section className="bluff-prompt" aria-labelledby="bluff-title">
          {writing && <div className="bluff-mask" aria-hidden="true" />}
          <div className="bluff-question">
            <p>{round.category}</p>
            <h1 id="bluff-title">{round.text}</h1>
          </div>
          {reveal && <a className="bluff-source" href={round.url} rel="noreferrer" target="_blank">Quelle ansehen · {round.source === "wikidata" ? "Wikidata" : "The Trivia API"}</a>}
        </section>

        <section className="bluff-play">
          {writing ? locked ? <div className="bluff-sent">
            <strong>Dein Bluff ist abgegeben</strong>
            <p>{game.answers[me]}</p>
          </div> : <form onSubmit={event => { event.preventDefault(); act("write", draft); }}>
            <div className="bluff-label"><label htmlFor="bluff-draft">Dein Bluff</label><span>{draft.length}/{BLUFF_LIMIT}</span></div>
            <p className="gs-note" id="bluff-hint">Denk dir eine kurze Antwort aus, die echt klingt.</p>
            <textarea id="bluff-draft" rows={2} autoComplete="off" maxLength={BLUFF_LIMIT} value={draft} aria-describedby="bluff-hint"
              placeholder="Schreib deine Antwort …" disabled={pending} onChange={event => setDraft(event.target.value)} />
            <button type="submit" className="gs-action" disabled={pending || !/[\p{L}\p{N}]/u.test(draft)}>Bluff abgeben</button>
            <p className="gs-note bluff-tip">+{BLUFF_POINTS.fooled} Punkt für jeden Tipp auf deinen Bluff</p>
          </form> : <>
            {reveal ? <div className="bluff-verdict" role="status">
              <strong>{known ? "Selbst gewusst!" : right ? "Richtig getippt!" : "Auf einen Bluff getippt"}</strong>
              <b>+{points(game.gains[me])}</b>
              <p>{known ? "Deine Antwort war die Lösung." : fooled === 0 ? "Niemand ist auf deinen Bluff hereingefallen."
                : fooled === 1 ? "Eine Person hat auf deinen Bluff getippt." : `${fooled} Personen haben auf deinen Bluff getippt.`}</p>
            </div> : <>
              <h2>{known ? "Du kennst die Lösung!" : locked ? "Dein Tipp steht fest" : "Was stimmt wirklich?"}</h2>
              <p className="gs-note">{known ? "Du hast die Lösung selbst geschrieben. Dafür bekommst du 2 Punkte ohne Tipp." : `Die richtige Antwort bringt dir ${BLUFF_POINTS.right} Punkte.`}</p>
            </>}
            <Choices game={game} me={me} selected={selected} disabled={pending || locked} onPick={setChoice} />
            {!reveal && !locked && <button className="gs-action" disabled={pending || choice === undefined} onClick={() => act("vote", choice)}>Tipp abgeben</button>}
          </>}

          {error && <p className="error-message" role="alert">{error}</p>}
          {reveal ? <>
            <h2>Zwischenstand</h2>
            <Scores game={game} figures={figures} me={me} />
            {host ? <button className="gs-action" disabled={pending} onClick={() => act("next")}>{last ? "Zum Ergebnis" : "Nächste Runde"}</button>
              : <p className="gs-note" role="status">{game.names[room.hostId]} {last ? "öffnet das Ergebnis" : "startet die nächste Runde"}.</p>}
          </> : <>
            {locked && <p role="status" className="bluff-wait">Warte auf {names(game, waiting)} …</p>}
            <Players game={game} figures={figures} room={room} />
          </>}
        </section>
      </div>
    </>}
  </main>;
}

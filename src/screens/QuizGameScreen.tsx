import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { QUIZ_POINTS, type QuizGame, type QuizRound } from "../../shared/quiz";
import type { Ack, GuestProfile, RoomState } from "../../shared/types";
import { sendGameMove, socket } from "../lib/socket";

const LETTERS = ["A", "B", "C", "D"];
const sourceName = { wikidata: "Wikidata", "trivia-api": "The Trivia API", udgam: "Udgam Labs" } as const;

/** Jahreszahlen (ohne Einheit) bleiben ohne Tausenderpunkt. */
export function quizNumber(value: number, unit: string) {
  return unit ? `${value.toLocaleString("de-DE")} ${unit}` : String(value);
}
const points = (value: number) => `${value} ${value === 1 ? "Punkt" : "Punkte"}`;
const listed = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;

type Figures = Record<string, string | undefined>;

/** Ein Lämpchen je Frage: Gold für eigene Punkte, ein Strich für keine. */
function Lamps({ game, me }: { game: QuizGame; me: string }) {
  return <ol className="quiz-lamps" aria-label="Deine Fragen bisher">
    {Array.from({ length: game.length }, (_, i) => {
      const gained = game.points[i]?.[me], state = gained === undefined ? i === game.index ? "current" : "open" : gained > 0 ? "won" : "missed";
      return <li key={i} className={`is-${state}`} aria-label={`Frage ${i + 1}: ${{ current: "läuft", open: "kommt noch", won: `+${gained}`, missed: "keine Punkte" }[state]}`} />;
    })}
  </ol>;
}

/** Alle Schätzungen auf einem Zahlenstrahl; der goldene Zeiger zeigt die Lösung. */
function Scale({ game, round, figures }: { game: QuizGame; round: QuizRound; figures: Figures }) {
  const solution = round.solution!, guesses = game.order.flatMap(id => game.answers[id] === null ? [] : [{ id, value: game.answers[id]! }]).sort((a, b) => a.value - b.value);
  const low = Math.min(solution, ...guesses.map(guess => guess.value)), high = Math.max(solution, ...guesses.map(guess => guess.value));
  const at = (value: number) => high === low ? 50 : 8 + (value - low) / (high - low) * 84;
  // Dicht beieinander liegende Figuren stehen übereinander statt aufeinander.
  const lanes: number[] = [];
  const placed = guesses.map(guess => {
    const x = at(guess.value);
    let lane = lanes.findIndex(end => x - end >= 15);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = x;
    return { ...guess, x, lane };
  });
  return <div className="quiz-scale" style={{ "--lanes": Math.max(1, lanes.length) } as CSSProperties} role="img"
    aria-label={`Gesucht: ${quizNumber(solution, round.unit)}. ${guesses.map(guess => `${game.names[guess.id]}: ${quizNumber(guess.value, round.unit)}`).join(", ")}`}>
    {placed.map(({ id, x, lane }) => <span key={id} className="quiz-scale__guess" style={{ left: `${x}%`, "--lane": lane } as CSSProperties}><CharacterAvatar id={figures[id]} decorative /></span>)}
    <span className="quiz-scale__line" />
    <span className="quiz-scale__solution" style={{ left: `${at(solution)}%` }} />
  </div>;
}

function Scoreboard({ game, figures, round }: { game: QuizGame; figures: Figures; round?: QuizRound }) {
  const best = Math.max(...Object.values(game.scores)), gained = round && game.points[game.index];
  return <ol className="gs-scoreboard quiz-scoreboard" aria-label="Punktestand">
    {[...game.order].sort((a, b) => game.scores[b] - game.scores[a]).map((id, i) => {
      const value = game.answers[id], leader = best > 0 && game.scores[id] === best;
      return <li key={id} className={leader ? "is-leader" : undefined} style={{ "--share": game.scores[id] / Math.max(1, best), "--i": i } as CSSProperties}>
        <CharacterAvatar id={figures[id]} decorative />
        <div>
          <strong>{leader && <span className="gs-crown" aria-label="führt">♛ </span>}{game.names[id]}</strong>
          {round && (value === null || round.kind === "estimate") && <span className="quiz-scoreboard__answer">{value === null ? "keine Antwort" : quizNumber(value, round.unit)}</span>}
          <i aria-hidden="true"><em /></i>
        </div>
        <span><b>{game.scores[id]}</b>{gained?.[id] ? <small>+{gained[id]}</small> : null}</span>
      </li>;
    })}
  </ol>;
}

function Finish({ game, figures, me, onLobby }: { game: QuizGame; figures: Figures; me: string; onLobby?: () => void }) {
  const [copied, setCopied] = useState(false);
  const places = game.order.map(id => ({ id, place: 1 + game.order.filter(other => game.scores[other] > game.scores[id]).length }));
  const won = game.winners.includes(me);
  async function copy() {
    try { await navigator.clipboard.writeText(game.reported.join("\n")); setCopied(true); } catch { setCopied(false); }
  }
  return <section aria-labelledby="quiz-title">
    <h1 id="quiz-title">{won ? game.winners.length > 1 ? "Geteilter Sieg!" : "Du gewinnst!" : `${listed(game.winners.map(id => game.names[id]))} ${game.winners.length > 1 ? "gewinnen" : "gewinnt"}!`}</h1>
    <div className="gs-podium" aria-label="Siegerpodest">
      {[2, 1, 3].map(place => places.filter(entry => entry.place === place)).filter(group => group.length).map(group =>
        <div key={group[0].place} className={`gs-step gs-step--${group[0].place}`}>
          <div className="gs-step__people">{group.map(({ id }) => <CharacterAvatar key={id} id={figures[id]} />)}</div>
          <strong>{listed(group.map(({ id }) => game.names[id]))}</strong>
          <span>{points(game.scores[group[0].id])}</span>
          <b aria-hidden="true">{group[0].place}</b>
        </div>)}
    </div>
    {game.order.length > 3 && <Scoreboard game={game} figures={figures} />}
    {onLobby && <button className="gs-action" onClick={onLobby}>Zurück zur Lobby</button>}
    {game.reported.length > 0 && <section className="quiz-reported" aria-labelledby="quiz-reported-title">
      <h2 id="quiz-reported-title">Gemeldete Fragen</h2>
      <p className="gs-note">Schick diese Kennungen an den Betreiber. Dann fliegen die Fragen aus dem Paket.</p>
      <ul>{game.reported.map(id => <li key={id}><code>{id}</code></li>)}</ul>
      <button className="button button--secondary" onClick={() => void copy()}>{copied ? "Kennungen kopiert" : "Kennungen kopieren"}</button>
    </section>}
    <p className="gs-note quiz-credits">Fragen aus <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a> (CC0) und von <a href="https://the-trivia-api.com" target="_blank" rel="noreferrer">The Trivia API</a> (<a href="https://creativecommons.org/licenses/by-nc/4.0/deed.de" target="_blank" rel="noreferrer">CC BY-NC 4.0</a>, ins Deutsche übersetzt). Logikrätsel aus <a href="https://huggingface.co/datasets/udgamlabs/logic-puzzles" target="_blank" rel="noreferrer">Udgam Logic Puzzles</a> von Udgam Labs (<a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noreferrer">CC BY 4.0</a>, übersetzt und um falsche Antworten ergänzt).</p>
  </section>;
}

/** Goldwissen: gleiche Frage auf allen Handys, verdeckte Antworten, gemeinsame Auflösung. */
export function QuizGameScreen({ profile, initialRoom, onExit, onLobby }: {
  profile: GuestProfile;
  initialRoom: RoomState;
  /** Fragt vor dem Verlassen nach (wie die Zurück-Geste). */
  onExit: () => void;
  onLobby?: () => void;
}) {
  const [room, setRoom] = useState(initialRoom);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [guess, setGuess] = useState("");
  const lock = useRef(false);
  const game = room.quizGame, me = profile.id;

  useEffect(() => {
    const update = (next: RoomState) => { if (next.code === initialRoom.code) setRoom(next); };
    socket.on("room:updated", update);
    socket.emit("qwixx:state", (response: Ack<RoomState>) => {
      if (response.ok && response.data?.code === initialRoom.code) setRoom(response.data);
    });
    return () => { socket.off("room:updated", update); };
  }, [initialRoom.code]);
  // Jede neue Frage beginnt oben und ohne die vorige Eingabe.
  useEffect(() => { setChoice(undefined); setGuess(""); setError(""); }, [game?.index]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [game?.index, game?.phase]);

  if (!game) return <main className="gs-studio quiz"><p className="gs-note quiz-stage" role="status">Das Quiz wird geladen …</p></main>;

  const round = game.rounds[game.index], host = room.hostId === me, hostName = game.names[room.hostId] ?? "Der Host";
  const figures: Figures = Object.fromEntries(room.players.map(player => [player.id, player.characterId]));
  const own = game.answers[me], locked = game.answered[me], reveal = game.phase === "reveal";
  const waiting = game.order.filter(id => !game.answered[id]);
  const gained = reveal ? game.points[game.index][me] ?? 0 : 0;
  const last = game.index + 1 === game.length;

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
  function submitGuess(event: FormEvent) {
    event.preventDefault();
    if (guess) act("quiz:answer", { index: game!.index, value: Number(guess) });
  }
  const verdict = own === null ? "Keine Antwort von dir." : gained === 0 ? round.kind === "choice" ? "Leider falsch." : "Andere lagen näher dran."
    : round.kind === "choice" ? "Richtig!" : gained === QUIZ_POINTS.exact ? "Volltreffer!" : gained === QUIZ_POINTS.second ? "Zweitnächste Schätzung!" : "Am nächsten dran!";

  return <main className="gs-studio quiz">
    <header className="quiz-header">
      <strong>{game.phase === "finished" ? "Goldwissen" : `Frage ${game.index + 1} von ${game.length}`}</strong>
      <button className="quiz-leave" onClick={onExit}>Verlassen</button>
      <Lamps game={game} me={me} />
    </header>
    <div className="quiz-stage" key={game.phase === "finished" ? "finish" : game.index}>
      {game.phase === "finished" ? <Finish game={game} figures={figures} me={me} onLobby={onLobby} /> : <>
        <section className="quiz-question" aria-labelledby="quiz-title">
          <p className="quiz-category">{round.category}{round.kind === "estimate" && <span>Schätzfrage</span>}</p>
          <h1 id="quiz-title">{round.text}</h1>
          {round.clues && <ul className="quiz-clues" aria-label="Angaben">{round.clues.map(clue => <li key={clue}>{clue}</li>)}</ul>}
          {round.kind === "choice" ? <ul className="quiz-answers" aria-label="Antworten">
            {round.answers.map((answer, i) => {
              const right = reveal && i === round.solution, mine = (locked ? own : choice) === i, takers = reveal ? game.order.filter(id => game.answers[id] === i) : [];
              return <li key={answer}><button className={`quiz-answer${mine ? " is-mine" : ""}${right ? " is-right" : ""}${reveal && !right ? " is-wrong" : ""}`}
                aria-pressed={mine} disabled={locked || reveal || pending} onClick={() => setChoice(i)}>
                <b aria-hidden="true">{right ? "✓" : LETTERS[i]}</b>
                <span>{answer}{right && <small>Richtige Antwort</small>}{mine && !right && (locked || reveal) && <small>Deine Antwort</small>}</span>
                {takers.length > 0 && <span className="quiz-answer__takers" role="img" aria-label={`Gewählt von ${listed(takers.map(id => game.names[id]))}`}>{takers.map(id => <CharacterAvatar key={id} id={figures[id]} decorative />)}</span>}
              </button></li>;
            })}
          </ul> : reveal ? <>
            <p className="quiz-solution"><span>Gesucht:</span> <strong>{quizNumber(round.solution!, round.unit)}</strong></p>
            <Scale game={game} round={round} figures={figures} />
          </> : locked ? <p className="quiz-solution"><span>Deine Schätzung:</span> <strong>{quizNumber(own!, round.unit)}</strong></p>
            : <form id="quiz-guess" className="quiz-guess" onSubmit={submitGuess}>
              <label htmlFor="quiz-number">Deine Schätzung{round.unit ? ` in ${round.unit === "Millionen" ? "Millionen" : round.unit}` : " (Jahr)"}</label>
              <input id="quiz-number" type="text" inputMode="numeric" enterKeyHint="done" autoComplete="off" maxLength={9} value={guess} disabled={pending}
                onChange={event => setGuess(event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))} />
            </form>}
        </section>

        <section className="quiz-side" aria-label={reveal ? "Auflösung" : "Antworten der Runde"}>
          {reveal ? <>
            <p className={`quiz-verdict${gained ? " is-good" : ""}`} role="status">{verdict}{gained > 0 && <b> +{points(gained)}</b>}</p>
            <Scoreboard game={game} figures={figures} round={round} />
            {host ? <button className="gs-action" disabled={pending} onClick={() => act("quiz:next", { index: game.index })}>{last ? "Zum Ergebnis" : "Nächste Frage"}</button>
              : <p className="gs-note quiz-wait">{hostName} {last ? "öffnet das Ergebnis" : "startet die nächste Frage"}.</p>}
            <div className="quiz-proof">
              <a href={round.url} target="_blank" rel="noreferrer">Quelle ansehen<small>{sourceName[round.source]}</small></a>
              <button disabled={pending || game.reported.includes(round.id)} onClick={() => act("quiz:report", { index: game.index })}>{game.reported.includes(round.id) ? "Frage gemeldet" : "Frage melden"}</button>
            </div>
          </> : <>
            {!locked && (round.kind === "choice"
              ? <button className="gs-action" disabled={pending || choice === undefined} onClick={() => act("quiz:answer", { index: game.index, value: choice })}>Antwort festlegen</button>
              : <button className="gs-action" type="submit" form="quiz-guess" disabled={pending || !guess}>{guess ? `${quizNumber(Number(guess), round.unit)} festlegen` : "Schätzung festlegen"}</button>)}
            {locked && <p className="quiz-verdict" role="status">Festgelegt. Es {waiting.length === 1 ? "fehlt" : "fehlen"} noch {listed(waiting.map(id => game.names[id]))}.</p>}
            <ul className="gs-bet-status" aria-label="Wer hat geantwortet?">{game.order.map(id => <li key={id} className={game.answered[id] ? "is-set" : undefined}>
              <CharacterAvatar id={figures[id]} decorative /><span>{game.names[id]}</span>
              <small>{game.answered[id] ? "fertig" : room.players.find(player => player.id === id)?.connected === false ? "getrennt" : "überlegt"}</small>
            </li>)}</ul>
            {host && locked && <button className="button button--secondary quiz-early" disabled={pending} onClick={() => act("quiz:reveal", { index: game.index })}>Ohne {waiting.length === 1 ? game.names[waiting[0]] : "die anderen"} auflösen</button>}
          </>}
          {error && <p className="error-message" role="alert">{error}</p>}
        </section>
      </>}
    </div>
  </main>;
}

import { useState } from "react";
import { IslandWorld } from "../../../components/IslandWorld";
import { ScreenHeader } from "../../../components/ScreenHeader";
import type { ExperimentProps } from "../../experiments";
import "./dasReihenSpiel.css";

type Player = 0 | 1;
type Level = 1 | 2;
type GameMode = "two-player" | "bot";
type Move = "Schere" | "Stein" | "Papier";
type Allocation = [number[] | null, number[] | null];
type AllocationRounds = [Allocation, Allocation];
type Scores = [number, number];
type Phase = "choose" | "handoff" | "setup" | "reveal" | "round-summary" | "rps-handoff" | "rps-choice" | "rps-result" | "finished";

const PLAYER_NAMES = ["Spieler 1", "Spieler 2"] as const;
const EMPTY_LINES = (): Allocation => [null, null];
const EMPTY_ROUNDS = (): AllocationRounds => [EMPTY_LINES(), EMPTY_LINES()];
const moveLabel: Record<Move, string> = { Schere: "✂", Stein: "●", Papier: "▤" };

function total(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0);
}

function winnerOf(a: number, b: number): Player | null {
  return a === b ? null : a > b ? 0 : 1;
}

/** Randomly fills a round while keeping at least two lines occupied. */
function randomBotPlacement(count: number) {
  const lineOrder = [0, 1, 2];
  for (let index = lineOrder.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [lineOrder[index], lineOrder[other]] = [lineOrder[other], lineOrder[index]];
  }
  const occupiedCount = count === 2 ? 2 : Math.random() < 0.5 ? 2 : 3;
  const occupied = lineOrder.slice(0, occupiedCount);
  const allocation = [0, 0, 0];
  occupied.forEach(index => { allocation[index] = 1; });
  let remaining = count - occupiedCount;
  while (remaining > 0) {
    const available = occupied.filter(index => allocation[index] < 10);
    const chosen = available[Math.floor(Math.random() * available.length)];
    allocation[chosen] += 1;
    remaining -= 1;
  }
  return allocation;
}

function randomBotFirstBudget() {
  return 2 + Math.floor(Math.random() * 10);
}

function DasReihenSpiel({ onExit }: ExperimentProps) {
  const [phase, setPhase] = useState<Phase>("choose");
  const [mode, setMode] = useState<GameMode>("two-player");
  const [level, setLevel] = useState<Level>(1);
  const [round, setRound] = useState<1 | 2>(1);
  const [turn, setTurn] = useState<Player>(0);
  const [allocations, setAllocations] = useState<AllocationRounds>(EMPTY_ROUNDS);
  const [firstBudgets, setFirstBudgets] = useState<Scores>([7, 7]);
  const [draftBudget, setDraftBudget] = useState(7);
  const [draftLines, setDraftLines] = useState([0, 0, 0]);
  const [lineIndex, setLineIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [scores, setScores] = useState<Scores>([0, 0]);
  const [winner, setWinner] = useState<Player | null>(null);
  const [rpsTurn, setRpsTurn] = useState<Player>(0);
  const [rpsChoices, setRpsChoices] = useState<[Move | null, Move | null]>([null, null]);
  const [rpsTied, setRpsTied] = useState(false);

  const activeBudget = level === 1
    ? 13
    : round === 1
      ? draftBudget
      : 13 - firstBudgets[turn];
  const playerNames: [string, string] = [PLAYER_NAMES[0], mode === "bot" ? "Bot" : PLAYER_NAMES[1]];

  function start(levelChoice: Level) {
    const prepared: AllocationRounds = EMPTY_ROUNDS();
    let budgets: Scores = [7, 7];
    if (mode === "bot") {
      const botFirstBudget = levelChoice === 1 ? 13 : randomBotFirstBudget();
      budgets = [7, botFirstBudget];
      prepared[0][1] = randomBotPlacement(botFirstBudget);
      if (levelChoice === 2) prepared[1][1] = randomBotPlacement(13 - botFirstBudget);
    }
    setAllocations(prepared);
    setFirstBudgets(budgets);
    setLevel(levelChoice);
    setRound(1);
    setTurn(0);
    setDraftBudget(7);
    setDraftLines([0, 0, 0]);
    setLineIndex(0);
    setRevealed(false);
    setScores([0, 0]);
    setWinner(null);
    setRpsTurn(0);
    setRpsChoices([null, null]);
    setRpsTied(false);
    setPhase(mode === "bot" ? "setup" : "handoff");
  }

  function beginPrivateSetup() {
    setDraftLines([0, 0, 0]);
    setDraftBudget(level === 1 ? 13 : round === 1 ? firstBudgets[turn] : 13 - firstBudgets[turn]);
    setPhase("setup");
  }

  function updateLine(index: number, change: -1 | 1) {
    setDraftLines(current => {
      const next = [...current];
      if (change < 0 && next[index] > 0) next[index] -= 1;
      if (change > 0 && next[index] < 10 && total(next) < activeBudget) next[index] += 1;
      return next;
    });
  }

  function submitAllocation() {
    if (total(draftLines) !== activeBudget || draftLines.some(count => count > 10)) return;
    const updated: AllocationRounds = [
      [...allocations[0]] as Allocation,
      [...allocations[1]] as Allocation
    ];
    updated[round - 1][turn] = [...draftLines];
    setAllocations(updated);

    if (level === 2 && round === 1) {
      setFirstBudgets(current => {
        const next: Scores = [...current];
        next[turn] = draftBudget;
        return next;
      });
    }

    if (mode === "bot") {
      setLineIndex(0);
      setRevealed(false);
      setPhase("reveal");
    } else if (turn === 0) {
      setTurn(1);
      setPhase("handoff");
    } else {
      setLineIndex(0);
      setRevealed(false);
      setPhase("reveal");
    }
  }

  function revealLine() {
    setRevealed(true);
    const first = allocations[round - 1][0]?.[lineIndex] ?? 0;
    const second = allocations[round - 1][1]?.[lineIndex] ?? 0;
    const lineWinner = winnerOf(first, second);
    if (lineWinner !== null) {
      setScores(current => {
        const next: Scores = [...current];
        next[lineWinner] += 1;
        return next;
      });
    }
  }

  function nextLineOrResult() {
    if (lineIndex < 2) {
      setLineIndex(current => current + 1);
      setRevealed(false);
      return;
    }
    if (level === 2 && round === 1) {
      setPhase("round-summary");
      return;
    }
    if (scores[0] === scores[1]) {
      setRpsTurn(0);
      setRpsChoices([null, null]);
      setRpsTied(false);
      setPhase(mode === "bot" ? "rps-choice" : "rps-handoff");
    } else {
      setWinner(scores[0] > scores[1] ? 0 : 1);
      setPhase("finished");
    }
  }

  function beginSecondRound() {
    setRound(2);
    setTurn(0);
    setLineIndex(0);
    setRevealed(false);
    setPhase(mode === "bot" ? "setup" : "handoff");
    if (mode === "bot") {
      setDraftBudget(13 - firstBudgets[0]);
      setDraftLines([0, 0, 0]);
    }
  }

  function revealRpsResult(next: [Move | null, Move | null]) {
    setRpsChoices(next);
    if (next[0] === next[1]) {
      setRpsTied(true);
      setPhase("rps-result");
      return;
    }
    const p1Wins = (next[0] === "Schere" && next[1] === "Papier")
      || (next[0] === "Stein" && next[1] === "Schere")
      || (next[0] === "Papier" && next[1] === "Stein");
    setWinner(p1Wins ? 0 : 1);
    setPhase("rps-result");
  }

  function chooseRps(move: Move) {
    const next: [Move | null, Move | null] = [...rpsChoices];
    next[rpsTurn] = move;
    if (mode === "bot") {
      const options: Move[] = ["Schere", "Stein", "Papier"];
      next[1] = options[Math.floor(Math.random() * options.length)];
      revealRpsResult(next);
      return;
    }
    if (rpsTurn === 0) {
      setRpsChoices(next);
      setRpsTurn(1);
      setPhase("rps-handoff");
      return;
    }
    revealRpsResult(next);
  }

  function retryRps() {
    setRpsTurn(0);
    setRpsChoices([null, null]);
    setRpsTied(false);
    setPhase(mode === "bot" ? "rps-choice" : "rps-handoff");
  }

  const player = playerNames[turn];
  const shownFirst = allocations[round - 1][0]?.[lineIndex] ?? 0;
  const shownSecond = allocations[round - 1][1]?.[lineIndex] ?? 0;
  const lineWinner = winnerOf(shownFirst, shownSecond);
  const shownWinner = lineWinner === null ? null : playerNames[lineWinner];

  return <main className="page iw-menu route-selection ru-reihen-spiel screen-enter">
    <IslandWorld />
    <ScreenHeader title="Das Reihen Spiel" onBack={onExit} />
    <section className="page__content">
      <div className="iw-card ru-reihen-spiel__card">
        {phase === "choose" && <>
          <h2 className="iw-plank iw-card__title">Drei Linien. Dreizehn Figuren.</h2>
          <div className="ru-reihen-spiel__rules">
            <p><strong>Ziel:</strong> Gewinnt möglichst viele der drei Linien. Verteilt eure 13 Figuren verdeckt; pro Linie darf jede Seite höchstens 10 einsetzen.</p>
            <p>Danach werden die Linien nacheinander aufgedeckt. Figuren treten paarweise gegeneinander an. Bei einem Überschuss gewinnt die stärkere Seite die Linie; bei gleicher Anzahl gewinnt niemand. Wer mehr Linien gewinnt, gewinnt die Partie. Bei Gleichstand entscheidet Schere, Stein, Papier.</p>
            <p><strong>Stufe 2:</strong> Teilt eure 13 Figuren auf zwei Durchgänge auf. Nach Durchgang 1 wird das Brett zurückgesetzt; die übrigen Figuren setzt ihr im zweiten Durchgang ein. Die gewonnenen Linien beider Durchgänge zählen zusammen.</p>
          </div>
          <h3 className="ru-reihen-spiel__section-title">Spielmodus</h3>
          <div className="ru-reihen-spiel__level-buttons" role="group" aria-label="Spielmodus">
            <button className={`button ${mode === "two-player" ? "button--primary" : "button--secondary"}`} aria-pressed={mode === "two-player"} onClick={() => setMode("two-player")}>
              <strong>Zu zweit</strong><small>Auf einem Gerät</small>
            </button>
            <button className={`button ${mode === "bot" ? "button--primary" : "button--secondary"}`} aria-pressed={mode === "bot"} onClick={() => setMode("bot")}>
              <strong>Gegen Bot</strong><small>Allein spielen</small>
            </button>
          </div>
          <h3 className="ru-reihen-spiel__section-title">Stufe wählen</h3>
          <div className="ru-reihen-spiel__level-buttons">
            <button className="button button--primary" onClick={() => start(1)}>
              <strong>Stufe 1</strong><small>Ein Durchgang</small>
            </button>
            <button className="button button--secondary" onClick={() => start(2)}>
              <strong>Stufe 2</strong><small>Zwei Durchgänge</small>
            </button>
          </div>
        </>}

        {phase === "handoff" && <>
          <p className="ru-reihen-spiel__eyebrow">{level === 2 ? `Durchgang ${round} von 2` : "Aufstellung"}</p>
          <h2 className="iw-plank iw-card__title">Gerät weitergeben</h2>
          <p className="iw-card__lead">Gib das Gerät an <strong>{player}</strong>. Die andere Person sollte nicht auf den Bildschirm sehen.</p>
          {level === 2 && round === 2 && <p className="ru-reihen-spiel__note">Für diesen Durchgang stehen noch {13 - firstBudgets[turn]} Figuren bereit.</p>}
          <button className="button button--primary ru-reihen-spiel__wide-button" onClick={beginPrivateSetup}>Ich bin {player} – weiter</button>
        </>}

        {phase === "setup" && <>
          <p className="ru-reihen-spiel__eyebrow">{level === 2 ? `Durchgang ${round} von 2 · ${player}` : `Aufstellung · ${player}`}</p>
          <h2 className="iw-plank iw-card__title">Figuren verteilen</h2>
          <p className="iw-card__lead">Verteile alle {activeBudget} Figuren. Pro Linie sind höchstens 10 erlaubt.</p>
          {level === 2 && round === 1 && <div className="ru-reihen-spiel__budget">
            <span>Figuren für Durchgang 1</span>
            <div className="ru-reihen-spiel__stepper" aria-label="Figuren für Durchgang 1">
              <button type="button" aria-label="Eine Figur weniger" onClick={() => setDraftBudget(value => Math.max(1, value - 1))}>−</button>
              <strong>{draftBudget}</strong>
              <button type="button" aria-label="Eine Figur mehr" onClick={() => setDraftBudget(value => Math.min(12, value + 1))}>+</button>
            </div>
            <small>{13 - draftBudget} Figuren bleiben für Durchgang 2.</small>
          </div>}
          <div className="ru-reihen-spiel__allocations">
            {draftLines.map((count, index) => <div className="ru-reihen-spiel__allocation" key={index}>
              <div><strong>Linie {index + 1}</strong><small>max. 10</small></div>
              <div className="ru-reihen-spiel__stepper">
                <button type="button" aria-label={`Weniger Figuren auf Linie ${index + 1}`} disabled={count === 0} onClick={() => updateLine(index, -1)}>−</button>
                <output aria-live="polite">{count}</output>
                <button type="button" aria-label={`Mehr Figuren auf Linie ${index + 1}`} disabled={count === 10 || total(draftLines) >= activeBudget} onClick={() => updateLine(index, 1)}>+</button>
              </div>
            </div>)}
          </div>
          <p className="ru-reihen-spiel__remaining" aria-live="polite">Noch zu verteilen: {activeBudget - total(draftLines)}</p>
          <button className="button button--primary ru-reihen-spiel__wide-button" disabled={total(draftLines) !== activeBudget} onClick={submitAllocation}>
            Aufstellung verdecken
          </button>
        </>}

        {phase === "reveal" && <>
          <p className="ru-reihen-spiel__eyebrow">{level === 2 ? `Durchgang ${round} von 2` : "Enthüllung"}</p>
          <h2 className="iw-plank iw-card__title">Linie {lineIndex + 1}</h2>
          <p className="iw-card__lead">{revealed ? "Die Figuren treffen aufeinander." : "Die nächste Linie wird enthüllt."}</p>
          <div className="ru-reihen-spiel__board" aria-label={revealed ? `Linie ${lineIndex + 1}: ${shownFirst} Figuren für Spieler 1 und ${shownSecond} für Spieler 2` : `Linie ${lineIndex + 1}, noch verdeckt`}>
            {[0, 1, 2].map(index => {
              const firstCount = allocations[round - 1][0]?.[index] ?? 0;
              const secondCount = allocations[round - 1][1]?.[index] ?? 0;
              const laneVisible = index < lineIndex || (index === lineIndex && revealed);
              return <div className={`ru-reihen-spiel__lane ${index === lineIndex ? "is-current" : ""}`} key={index}>
                <span className="ru-reihen-spiel__lane-name">Linie {index + 1}</span>
                <div className="ru-reihen-spiel__track" aria-hidden="true">
                  {Array.from({ length: 20 }, (_, cell) => {
                    const active = laneVisible && ((cell >= 10 - firstCount && cell < 10) || (cell >= 10 && cell < 10 + secondCount));
                    const side = cell < 10 ? "player-one" : "player-two";
                    return <span className={`ru-reihen-spiel__cell ${cell === 10 ? "is-center" : ""} ${active ? `is-filled ${side}` : ""}`} key={cell} />;
                  })}
                </div>
                {laneVisible && <span className="ru-reihen-spiel__counts"><b>{firstCount}</b><span>vs.</span><b>{secondCount}</b></span>}
                {!laneVisible && <span className="ru-reihen-spiel__hidden">verdeckt</span>}
              </div>;
            })}
          </div>
          {!revealed
            ? <button className="button button--primary ru-reihen-spiel__wide-button" onClick={revealLine}>Linie {lineIndex + 1} enthüllen</button>
            : <div className="ru-reihen-spiel__outcome" role="status">
              {lineWinner === null
                ? <p>Gleichstand. Beide Seiten verlieren ihre Figuren; niemand gewinnt die Linie.</p>
                : <p><strong>{shownWinner}</strong> gewinnt die Linie. {Math.abs(shownFirst - shownSecond)} {Math.abs(shownFirst - shownSecond) === 1 ? "Figur bleibt" : "Figuren bleiben"} übrig.</p>}
              <button className="button button--primary ru-reihen-spiel__wide-button" onClick={nextLineOrResult}>
                {lineIndex < 2 ? `Weiter zu Linie ${lineIndex + 2}` : level === 2 && round === 1 ? "Ergebnis von Durchgang 1" : "Gesamtergebnis"}
              </button>
            </div>}
          <p className="ru-reihen-spiel__score">Linien: {playerNames[0]} {scores[0]} · {playerNames[1]} {scores[1]}</p>
        </>}

        {phase === "round-summary" && <>
          <p className="ru-reihen-spiel__eyebrow">Zwischenstand</p>
          <h2 className="iw-plank iw-card__title">Durchgang 1 abgeschlossen</h2>
          <p className="iw-card__lead">Das Brett wird zurückgesetzt. Die übrigen Figuren kommen in Durchgang 2 zum Einsatz.</p>
          <Score scores={scores} names={playerNames} />
          <button className="button button--primary ru-reihen-spiel__wide-button" onClick={beginSecondRound}>Durchgang 2 vorbereiten</button>
        </>}

        {phase === "rps-handoff" && <>
          <p className="ru-reihen-spiel__eyebrow">Stichentscheid · Schere, Stein, Papier</p>
          <h2 className="iw-plank iw-card__title">Gerät weitergeben</h2>
          <p className="iw-card__lead">Gib das Gerät an <strong>{playerNames[rpsTurn]}</strong>. Die andere Person sollte nicht auf den Bildschirm sehen.</p>
          <button className="button button--primary ru-reihen-spiel__wide-button" onClick={() => setPhase("rps-choice")}>Weiter</button>
        </>}

        {phase === "rps-choice" && <>
          <p className="ru-reihen-spiel__eyebrow">Stichentscheid · {playerNames[rpsTurn]}</p>
          <h2 className="iw-plank iw-card__title">Wähle geheim</h2>
          <p className="iw-card__lead">Die andere Person sollte wegsehen.</p>
          <div className="ru-reihen-spiel__rps">
            {(["Schere", "Stein", "Papier"] as Move[]).map(move => <button key={move} type="button" onClick={() => chooseRps(move)}>
              <span aria-hidden="true">{moveLabel[move]}</span><strong>{move}</strong>
            </button>)}
          </div>
        </>}

        {phase === "rps-result" && <>
          <p className="ru-reihen-spiel__eyebrow">Stichentscheid</p>
          <h2 className="iw-plank iw-card__title">{rpsTied ? "Noch einmal" : `${playerNames[winner ?? 0]} gewinnt`}</h2>
          <p className="iw-card__lead">{playerNames[0]}: {rpsChoices[0]} · {playerNames[1]}: {rpsChoices[1]}</p>
          {rpsTied
            ? <><p className="ru-reihen-spiel__note">Gleichstand. Spielt Schere, Stein, Papier erneut.</p><button className="button button--primary ru-reihen-spiel__wide-button" onClick={retryRps}>Neue Runde</button></>
            : <button className="button button--primary ru-reihen-spiel__wide-button" onClick={() => setPhase("finished")}>Ergebnis anzeigen</button>}
        </>}

        {phase === "finished" && <>
          <p className="ru-reihen-spiel__eyebrow">Partie beendet</p>
          <h2 className="iw-plank iw-card__title">{playerNames[winner ?? 0]} gewinnt!</h2>
          <p className="iw-card__lead">{level === 1 ? "Stufe 1 · ein Durchgang" : "Stufe 2 · zwei Durchgänge"}</p>
          <Score scores={scores} names={playerNames} />
          <button className="button button--primary ru-reihen-spiel__wide-button" onClick={() => setPhase("choose")}>Neue Partie</button>
        </>}
      </div>
    </section>
  </main>;
}

function Score({ scores, names }: { scores: Scores; names: [string, string] }) {
  return <div className="ru-reihen-spiel__score-card" aria-label={`${names[0]} ${scores[0]} Linien, ${names[1]} ${scores[1]} Linien`}>
    <span><small>{names[0]}</small><strong>{scores[0]}</strong></span>
    <span><small>Linien gewonnen</small></span>
    <span><small>{names[1]}</small><strong>{scores[1]}</strong></span>
  </div>;
}

export default DasReihenSpiel;

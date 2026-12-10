import { useState } from "react";
import type { ExperimentProps } from "../../experiments";
import { useBackStep } from "../../../lib/backNavigation";
import {
  army,
  botDecision,
  canChangePriority,
  canSwap,
  currentWay,
  exchange,
  indices,
  newRound,
  pieces,
  power,
  result,
  reveal,
  swapFigures,
  swapPriority,
  teams,
  types,
  ways,
  type Piece,
  type Side,
} from "./game";
import "./wege.css";

export default function FuenfWege({ onExit }: ExperimentProps) {
  const [format, setFormat] = useState(0);
  const [wins, setWins] = useState([0, 0]);
  const [number, setNumber] = useState(1);
  const [twoPlayers, setTwoPlayers] = useState(false);
  const [active, setActive] = useState<Side>(0);
  const [handoff, setHandoff] = useState(false);
  const [publicPriorities, setPublicPriorities] = useState<number[][]>([]);
  const [game, setGame] = useState(() => newRound());
  const [finished, setFinished] = useState(false);
  const [card, setCard] = useState<Piece>("S");
  const [mode, setMode] = useState<"figures" | "priority" | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const back = () =>
    format && !leaving
      ? setLeaving(true)
      : leaving
        ? setLeaving(false)
        : onExit();
  useBackStep(back);
  const [bronze, schiefer] = game.players,
    me = game.players[active],
    planning = game.step < 0,
    visible = !planning && !finished;
  const target = (format + 1) / 2,
    seriesWinner = wins.findIndex((n) => n >= target);
  const score = result(game),
    count = me.cells.filter(Boolean).length;
  const totals = game.players.map((p) =>
    ways.reduce((n, r) => n + power(p, r, visible), 0),
  );
  function refresh() {
    setGame({ ...game });
  }
  function clearSelection() {
    setFirst(null);
    setMode(null);
  }
  function resetBoard() {
    setGame(newRound(twoPlayers));
    setActive(0);
    setHandoff(twoPlayers);
    setPublicPriorities([]);
    setFinished(false);
    setCard("S");
    clearSelection();
  }
  function start(value: number) {
    resetBoard();
    setFormat(value);
    setWins([0, 0]);
    setNumber(1);
  }
  function next() {
    clearSelection();
    if (finished || (planning && count !== 15)) return;
    if (twoPlayers && active === 0 && game.step !== 9) {
      setActive(1);
      setCard("S");
      setHandoff(true);
      return;
    }
    if (!twoPlayers && !planning) botDecision(game);
    if (game.step === 9) {
      if (score.winner !== null) {
        const updated = wins.slice();
        updated[score.winner]++;
        setWins(updated);
      }
      setFinished(true);
    } else {
      reveal(game);
      setPublicPriorities(game.players.map(p => p.priorities.slice()));
      if (twoPlayers) {
        setActive(0);
        setHandoff(true);
      }
    }
    refresh();
  }
  function selectTile(i: number) {
    if (planning) {
      if (me.cells[i]) me.cells[i] = null;
      else if (me.cells.filter((k) => k === card).length < pieces[card].count)
        me.cells[i] = card;
    } else if (mode === "figures" && canSwap(me, i)) {
      if (first === null || first === i) {
        setFirst(first === i ? null : i);
        return;
      }
      swapFigures(me, first, i);
      clearSelection();
    }
    refresh();
  }
  function selectWay(r: number) {
    if (first === null || first === r) {
      setFirst(first === r ? null : r);
      return;
    }
    swapPriority(me, first, r);
    clearSelection();
    refresh();
  }
  const rules = (
    <details className="panel">
      <summary>Figuren und Spielregeln</summary>
      {types.map((k) => (
        <p key={k}>
          <b>
            {pieces[k].count} × {pieces[k].name}
          </b>{" "}
          · {pieces[k].rule}
        </p>
      ))}
      <p>
        Verteile alle 15 Figuren und vergib jede Priorität von 1 bis 5 einmal.
        Die Wege öffnen von V bis I, erst vorne, dann hinten. Nach dem fünften
        Abschnitt werden beide Prioritäten sichtbar.
      </p>
      <p>
        Zweimal darfst du zwei eigene verdeckte Figuren tauschen. Jeder
        beteiligte Weg ist danach für weitere Figurentausche gesperrt. Einmal
        darfst du zwei Prioritäten tauschen, wenn auf beiden Wegen noch je eine
        eigene verdeckte Figur steht.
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
  return (
    <main className="ru-wege">
      <div className="content">
        <button onClick={back}>Zurück</button>
        <header>
          <h1>Die Fünf Wege</h1>
          {format > 0 && (
            <span className="tag phase">
              {planning
                ? "Planungsphase"
                : finished
                  ? "Clashphase"
                  : "Taktikphase · " + (game.step + 1) + "/10"}
            </span>
          )}
        </header>
        {leaving ? (
          <section className="panel">
            <h2>Serie verlassen?</h2>
            <p>Der aktuelle Serienstand geht verloren.</p>
            <div className="controls">
              <button onClick={() => setLeaving(false)}>Weiterspielen</button>
              <button onClick={onExit}>Serie verlassen</button>
            </div>
          </section>
        ) : !format ? (
          <>
            <section className="panel format">
              <h2>Spielmodus</h2>
              <div className="controls">
                <button aria-pressed={!twoPlayers} className={!twoPlayers ? "sel" : ""} onClick={() => setTwoPlayers(false)}>Gegen Bot</button>
                <button aria-pressed={twoPlayers} className={twoPlayers ? "sel" : ""} onClick={() => setTwoPlayers(true)}>Zu zweit auf einem Gerät</button>
              </div>
              <p className="note">Auf zwei Handys spielt ihr über „Online spielen“: Raum erstellen und Die Fünf Wege wählen.</p>
              <h2>Serienformat</h2>
              <div className="cards">
                {[1, 3, 5].map((f) => (
                  <button className="card" key={f} onClick={() => start(f)}>
                    <b>Best of {f}</b>
                    <small>
                      {(f + 1) / 2} {f === 1 ? "Sieg" : "Siege"} zum Gesamtsieg
                    </small>
                  </button>
                ))}
              </div>
            </section>
            {rules}
          </>
        ) : handoff ? (
          <section className="panel">
            <h2>Gerät an {teams[active]} geben</h2>
            <p>{planning ? "Verdeckte Aufstellung" : "Taktikphase"} · Partie {number}</p>
            <button className="primary" onClick={() => setHandoff(false)}>{teams[active]} ist bereit</button>
          </section>
        ) : (
          <>
            <div className="series" role="status">
              {twoPlayers && !finished && <strong>{teams[active]} ist am Zug · </strong>}Best of {format} · Partie {number} · Seriensiege {wins[0]} :{" "}
              {wins[1]}
            </div>
            <div className="scoreboard">
              <div className="br">
                Bronze · {twoPlayers ? "Spieler 1" : "Du"}<strong>{planning && active !== 0 ? "?" : totals[0]}</strong>
              </div>
              <div>
                Clashpunkte
                <small>
                  {planning
                    ? "Aufstellung"
                    : finished
                      ? "Endstand"
                      : "aufgedeckt"}
                </small>
              </div>
              <div className="sl">
                Schiefer · {twoPlayers ? "Spieler 2" : "Bot"}<strong>{planning && active !== 1 ? "?" : totals[1]}</strong>
              </div>
            </div>
            <div className="map" aria-label="Fünf Wege zwischen den Burgen">
              {ways.map((r) => {
                const a = power(bronze, r, visible),
                  b = power(schiefer, r, visible);
                const color = finished
                  ? a === b
                    ? "tie"
                    : a > b
                      ? "bronze"
                      : "schiefer"
                  : "";
                const tiles = (side: number, cols: number[]) =>
                  cols.map((c) => {
                    const i = r * 5 + c,
                      p = game.players[side],
                      k = p.cells[i],
                      fog = side !== active && !p.open[i];
                    return (
                      <button
                        key={side + "-" + i}
                        className={[
                          "tile",
                          c >= 3 ? "back" : "",
                          side ? "foe" : "",
                          fog ? "fog" : "",
                          p.open[i] ? "shown" : "",
                          side === active && mode === "figures" && first === i
                            ? "pick"
                            : "",
                        ].join(" ")}
                        aria-label={
                          teams[side] +
                          ", Weg " +
                          (r + 1) +
                          ", Feld " +
                          (c + 1) +
                          ", " +
                          (fog ? "verdeckt" : k ? pieces[k].name : "leer")
                        }
                        disabled={
                          side !== active ||
                          (!planning && !(mode === "figures" && canSwap(me, i)))
                        }
                        onClick={() => selectTile(i)}
                      >
                        {fog || !k ? "·" : pieces[k].icon}
                      </button>
                    );
                  });
                return (
                  <div key={r}>
                    <div className={"road-score " + color}>
                      <b>{planning && active !== 0 ? "?" : a}</b>
                      <span>
                        {finished
                          ? a === b
                            ? "Unentschieden"
                            : teams[a > b ? 0 : 1] + " gewinnt"
                          : "Clashpunkte"}
                      </span>
                      <b>{planning && active !== 1 ? "?" : b}</b>
                    </div>
                    <div
                      className={
                        "lane " +
                        color +
                        (visible && r === currentWay(game) ? " current" : "")
                      }
                    >
                      {tiles(0, [4, 3, 2, 1, 0])}
                      <span className="number">
                        {["I", "II", "III", "IV", "V"][r]}
                      </span>
                      {tiles(1, ways)}
                    </div>
                  </div>
                );
              })}
            </div>
            <section className="panel">
              {planning ? (
                <>
                  <div className="bar">
                    <h2>Armee aufstellen</h2>
                    <span>{count} / 15 Figuren</span>
                  </div>
                  <p>
                    Wähle eine Figur und tippe {active === 0 ? "links" : "rechts"} auf ein Feld. Erneutes
                    Antippen nimmt sie zurück.
                  </p>
                  <div className="cards">
                    {types.map((k) => (
                      <button
                        className={"card " + (card === k ? "sel" : "")}
                        key={k}
                        onClick={() => setCard(k)}
                      >
                        <b>
                          {pieces[k].icon} {pieces[k].name}
                        </b>
                        <small>
                          {pieces[k].count -
                            me.cells.filter((v) => v === k).length}{" "}
                          verfügbar
                        </small>
                      </button>
                    ))}
                  </div>
                  <strong>Deine Prioritäten</strong>
                  <div className="prior">
                    {ways.map((r) => (
                      <label key={r}>
                        Weg {r + 1}{" "}
                        <select
                          value={me.priorities[r]}
                          onChange={(e) => {
                            exchange(
                              me.priorities,
                              r,
                              me.priorities.indexOf(+e.target.value),
                            );
                            refresh();
                          }}
                        >
                          {ways.map((n) => (
                            <option key={n}>{n + 1}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <footer>
                    <button
                      onClick={() => {
                        me.cells = army();
                        refresh();
                      }}
                    >
                      Zufällig aufstellen
                    </button>
                    <button
                      className="primary"
                      disabled={count !== 15}
                      onClick={next}
                    >
                      Aufstellung bestätigen
                    </button>
                  </footer>
                </>
              ) : !finished ? (
                <>
                  <h2>
                    Weg {currentWay(game) + 1} ·{" "}
                    {game.step < 5 ? "Vorderer" : "Hinterer"} Abschnitt
                  </h2>
                  <p>
                    {game.events.join(" ") ||
                      "Beide Seiten haben ihren Abschnitt aufgedeckt."}
                  </p>
                  <p>
                    Prioritäten von Weg 1 bis 5<br />
                    {teams.map((team, side) => <span key={team}>{team} · {active === side
                      ? me.priorities.join(" ")
                      : game.step >= 4 ? publicPriorities[side]?.join(" ") : "verdeckt"}<br /></span>)}
                  </p>
                  <div className="controls">
                    <button
                      disabled={
                        indices.filter((i) => canSwap(me, i)).length < 2
                      }
                      onClick={() => {
                        setFirst(null);
                        setMode(mode === "figures" ? null : "figures");
                      }}
                    >
                      Figuren tauschen ({me.swaps})
                    </button>
                    <button
                      disabled={
                        ways.filter((r) => canChangePriority(me, r)).length < 2
                      }
                      onClick={() => {
                        setFirst(null);
                        setMode(mode === "priority" ? null : "priority");
                      }}
                    >
                      Prioritäten tauschen ({Number(me.prioritySwap)})
                    </button>
                  </div>
                  {mode === "figures" && (
                    <p>
                      Tippe auf zwei eigene verdeckte Figuren. Aufgedeckte
                      Felder haben einen grünen Unterstrich.
                    </p>
                  )}
                  {mode === "priority" && (
                    <div className="controls">
                      {ways.map((r) => (
                        <button
                          key={r}
                          className={first === r ? "sel" : ""}
                          disabled={!canChangePriority(me, r)}
                          onClick={() => selectWay(r)}
                        >
                          Weg {r + 1}
                        </button>
                      ))}
                    </div>
                  )}
                  <button className="primary" onClick={next}>
                    {game.step === 9
                      ? "Clash auswerten"
                      : twoPlayers && active === 0 ? "Taktikzug abschließen" : "Nächsten Abschnitt aufdecken"}
                  </button>
                </>
              ) : (
                <>
                  <h2 className="win">
                    {seriesWinner >= 0
                      ? teams[seriesWinner] + " gewinnt die Serie"
                      : score.winner === null
                        ? "Partie unentschieden"
                        : teams[score.winner] + " gewinnt die Partie"}
                  </h2>
                  <p>Siegespunkte dieser Partie · {score.total.join(" : ")}</p>
                  <table>
                    <thead>
                      <tr>
                        <th>Weg</th>
                        <th>
                          Clashpunkte
                          <br />
                          Bronze : Schiefer
                        </th>
                        <th>
                          Siegespunkte
                          <br />
                          Bronze : Schiefer
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ways.map((r) => (
                        <tr key={r}>
                          <td>{r + 1}</td>
                          <td>
                            {power(bronze, r, false)} : {power(schiefer, r, false)}
                          </td>
                          <td>{score.rows[r].join(" : ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button
                    className="primary"
                    onClick={() => {
                      if (seriesWinner >= 0) start(0);
                      else {
                        setNumber(number + 1);
                        resetBoard();
                      }
                    }}
                  >
                    {seriesWinner >= 0 ? "Neue Serie" : "Nächste Partie"}
                  </button>
                </>
              )}
            </section>
            {rules}
          </>
        )}
      </div>
    </main>
  );
}

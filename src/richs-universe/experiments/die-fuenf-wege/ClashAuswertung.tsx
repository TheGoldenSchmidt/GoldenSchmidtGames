import type { ReactNode } from "react";
import { numerals } from "./Feldkarte";
import { power, result, teams, ways, type Round } from "./game";
import "./auswertung.css";

export default function ClashAuswertung({ game, number, seriesWinner, onNext, title, children, names = teams }: {
  game: Round; number: number; seriesWinner: number; onNext?: () => void;
  /** Online: Überschrift mit Namen statt Farbe. */
  title?: string; names?: string[];
  /** Online: eigener Abschluss (Bereitschaft, Rückkehr zur Lobby) statt des Weiter-Knopfs. */
  children?: ReactNode;
}) {
  const score = result(game);
  return (
    <section className="clash-result" aria-label="Clash-Auswertung">
      <header className="verdict">
        <p>Clash-Auswertung · Partie {number}</p>
        <h2>{title ?? (score.winner === null ? "Partie unentschieden" : names[score.winner] + (seriesWinner >= 0 ? " gewinnt die Serie" : " gewinnt"))}</h2>
        <div className="final-totals" aria-label="Endstand in Siegespunkten">
          <span><b>{score.total[0]}</b>{names[0]}</span><i aria-hidden="true">:</i><span><b>{score.total[1]}</b>{names[1]}</span>
        </div>
      </header>
      <div className="ledger">
        <h3>Siegespunkte je Weg</h3>
        <div className="ledger-grid headings"><span>Weg</span><span>{names[0]}</span><span>{names[1]}</span></div>
        {ways.map(way => {
          const points = game.players.map(p => power(p, way, false));
          const tie = points[0] === points[1];
          return <details key={way} name="clash-weg" className="ledger-row">
            <summary className="ledger-grid">
              <span>Weg {numerals[way]}{tie && <small>geteilt</small>}</span>
              {score.rows[way].map((gain, side) => (
                <span className="gain" key={side} aria-label={teams[side] + ", " + gain + " Siegespunkte, Priorität " + game.players[side].priorities[way]}>
                  <b>{gain ? "+" + gain : "–"}</b><small>Prio. {game.players[side].priorities[way]}</small>
                </span>
              ))}
              <i className="disclose" aria-hidden="true" />
            </summary>
            <div className="ledger-grid clash-values"><span>Clashpunkte</span><b>{points[0]}</b><b>{points[1]}</b></div>
            {tie && <p>Bei Gleichstand zählt die halbe Priorität jeder Seite, aufgerundet.</p>}
          </details>;
        })}
        {children ?? <button className="primary" onClick={onNext}>{seriesWinner >= 0 ? "Neue Serie" : "Nächste Partie"}</button>}
      </div>
    </section>
  );
}

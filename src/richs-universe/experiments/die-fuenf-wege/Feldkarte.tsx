import { useState } from "react";
import { canSwap, currentWay, pieces, power, teams, ways, type Piece, type Round, type Side } from "./game";
import soldat from "./drucke/soldat.webp";
import banner from "./drucke/banner.webp";
import spion from "./drucke/spion.webp";
import spaeher from "./drucke/spaeher.webp";

export const portraits: Record<Piece, string> = { S: soldat, B: banner, I: spion, A: spaeher };
export const numerals = ["I", "II", "III", "IV", "V"];

interface Props {
  game: Round;
  active: Side;
  finished: boolean;
  twoPlayers: boolean;
  swapping: boolean;
  first: number | null;
  onTile: (index: number) => void;
  onPriority: (way: number, priority: number) => void;
}

export default function Feldkarte({ game, active, finished, twoPlayers, swapping, first, onTile, onPriority }: Props) {
  const [detail, setDetail] = useState<"all" | Side>("all");
  const planning = game.step < 0;
  const inTactics = !planning && !finished;

  function half(side: Side, way: number) {
    const player = game.players[side];
    return (
      <div className={side === 0 ? "army bronze" : "army slate"}>
        {(side === 0 ? [4, 3, 2, 1, 0] : ways).map(column => {
          const index = way * 5 + column;
          const hidden = active !== side && !player.open[index];
          const piece = hidden ? null : player.cells[index];
          const revealed = player.open[index];
          const name = hidden ? "verdeckt" : piece ? pieces[piece].name : "leer";
          return (
            <button type="button" className="tile" key={column}
              data-covered={hidden} data-open={revealed}
              data-selected={side === active && swapping && first === index}
              aria-label={teams[side] + ", Weg " + (way + 1) + ", Feld " + (column + 1) + ", " + name + (revealed ? ", aufgedeckt" : "")}
              disabled={side !== active || (!planning && !(swapping && canSwap(player, index)))}
              onClick={() => onTile(index)}>
              <span className="counter">
                {piece && <img src={portraits[piece]} alt="" draggable={false} />}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <section className="field" aria-label="Fünf Wege zwischen den Burgen" data-detail={detail}>
      <div className="map-zoom" role="group" aria-label="Kartenausschnitt">
        {(["all", 0, 1] as const).map(view => (
          <button key={view} aria-pressed={detail === view} onClick={() => setDetail(view)}>
            {view === "all" ? "Gesamtkarte" : teams[view] + " im Detail"}
          </button>
        ))}
      </div>
      <div className="valley">
        <div className="realm-names">
          <span>Bronze<small>{twoPlayers ? "Spieler 1" : "Du"}</small></span>
          <span>Schiefer<small>{twoPlayers ? "Spieler 2" : "Bot"}</small></span>
        </div>
        <div className="roads">
          {ways.map(way => {
            const current = inTactics && way === currentWay(game);
            const points = game.players.map(player => power(player, way, inTactics));
            return (
              <div key={way} className="road" data-current={current}>
                {planning && (
                  <label className="road-priority">
                    <select aria-label={"Deine Priorität für Weg " + numerals[way]}
                      value={game.players[active].priorities[way]}
                      onChange={event => onPriority(way, Number(event.target.value))}>
                      {ways.map(i => <option key={i}>{i + 1}</option>)}
                    </select>
                  </label>
                )}
                {half(0, way)}
                <div className="milestone" aria-label={"Weg " + numerals[way] + (current ? ", aktueller Weg" : "")}>
                  <b>{numerals[way]}</b>
                  {!planning && <small aria-label={"Clashpunkte " + points.join(" zu ")}>{points.join(" : ")}</small>}
                </div>
                {half(1, way)}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

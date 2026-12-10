import { useState } from "react";
import { canMoveTo, currentWay, movableSources, pieces, power, teams, ways, type Phase, type Piece, type Round, type Side } from "./game";
import { Volley } from "./WegeEffekte";
import { unitPoints } from "../../../../shared/fuenfWege";
import soldat from "./drucke/soldat.webp";
import adliger from "./drucke/adliger-ritter.webp";
import banner from "./drucke/banner.webp";
import spion from "./drucke/spion.webp";
import spaeher from "./drucke/spaeher.webp";

const bow = new URL("./drucke/bow.svg", import.meta.url).href;
const bolt = new URL("./drucke/bolt.svg", import.meta.url).href;
const guard = new URL("./drucke/guard.svg", import.meta.url).href;
const captain = new URL("./drucke/captain.svg", import.meta.url).href;
const assassin = new URL("./drucke/assassin.svg", import.meta.url).href;
const flag = new URL("./drucke/flag.svg", import.meta.url).href;

const bird = new URL("./drucke/attrappe.svg", import.meta.url).href;
export const portraits: Record<Piece, string> = { dummyS: bird, dummyN: bird, S: soldat, N: adliger, B: banner, I: spion, A: spaeher, bow, bolt, guard, captain, assassin, flag };
export const numerals = ["I", "II", "III", "IV", "V"];
export type Selection = "figures" | "priority" | null;

interface Props {
  game: Round;
  viewer: Side | null;
  phase: Phase;
  twoPlayers: boolean;
  mode: Selection;
  first: number | null;
  publicPriorities: number[][];
  onTile: (index: number) => void;
  onPriority: (way: number, priority: number) => void;
  onSelectWay: (way: number) => void;
  /** Online: Namen unter Bronze und Schiefer statt „Spieler 1/2“ bzw. „Du/Bot“. */
  names?: string[];
  /** Online: Aufstellung schon verdeckt, Felder und Prioritäten nur noch ansehen. */
  locked?: boolean;
  /** Anfangsausschnitt auf schmalen Handys. */
  initialDetail?: "all" | Side;
}

export default function Feldkarte({ game, viewer, phase, twoPlayers, mode, first, publicPriorities, onTile, onPriority, onSelectWay, names, locked = false, initialDetail = "all" }: Props) {
  const [detail, setDetail] = useState<"all" | Side>(initialDetail);
  const planning = phase === "planning";
  const placing = planning && !locked;
  const revealing = phase === "front" || phase === "rear";
  const moving = phase === "tactics" && mode === "figures";
  const sources = moving && viewer !== null ? movableSources(game.players[viewer]) : [];

  function half(side: Side, way: number) {
    const player = game.players[side];
    const own = viewer === side;
    const label = teams[side] + ", Priorität für Weg " + numerals[way];
    const priority = own || phase === "rear" || phase === "result"
      ? player.priorities[way] : publicPriorities[side]?.[way];
    return (
      <div className={side === 0 ? "army bronze" : "army slate"}>
        <div className="lane-rank">
          {placing && own ? (
            <label>Priorität <select aria-label={label} value={player.priorities[way]} onChange={e => onPriority(way, Number(e.target.value))}>
              {ways.map(i => <option key={i}>{i + 1}</option>)}
            </select></label>
          ) : phase === "tactics" && own && mode === "priority" ? (
            <button aria-label={label} aria-pressed={first === way} onClick={() => onSelectWay(way)}>Priorität {priority}</button>
          ) : (
            <span aria-label={label + (priority === undefined ? " verdeckt" : " " + priority)}>Priorität {priority ?? "?"}</span>
          )}
        </div>
        <div className="slots">
          {(side === 0 ? [4, 3, 2, 1, 0] : ways).map(column => {
            const index = way * 5 + column;
            const revealed = player.open[index];
            const hidden = !own && !revealed;
            const piece = hidden ? null : player.cells[index];
            const name = hidden ? "verdeckt" : piece ? pieces[piece].name : "leer";
            const selected = own && moving && first === index;
            const available = own && moving && (first === null ? sources.includes(index) : canMoveTo(player, first, index));
            const incoming = revealing ? game.resolutions?.filter(e=>e.step===game.step && e.way===way).flatMap(e=>e.shots).find(s=>s.side!==side && s.to===index) : undefined;
            const points = piece ? unitPoints(player,index,!!player.activated?.[way]) : 0;
            return (
              <button type="button" className="tile" key={column} data-slot={side+"-"+index} data-covered={hidden} data-open={revealed}
                data-selected={selected} data-available={available}
                aria-label={teams[side] + ", Weg " + (way + 1) + ", Feld " + (column + 1) + ", " + name + (revealed ? ", aufgedeckt" : "")}
                disabled={!(own && placing) && !available && !selected}
                onClick={() => onTile(index)}>
                <span className="counter" data-hit={!!(incoming?.victim && !incoming.blocked)} data-boost={piece==="S" && player.activated?.[way] && player.cells.slice(way*5,way*5+5).includes("captain")}>{piece && <img src={portraits[piece]} alt="" draggable={false} />}</span>
                {piece && <small key={points} className="piece-points" aria-label={points+" Clashpunkte"}>{points}</small>}
                {incoming?.blocked && <span className="shield-block" aria-label="Angriff abgewehrt">⛨</span>}
              </button>
            );
          })}
        </div>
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
          <span>Bronze<small>{names?.[0] ?? (twoPlayers ? "Spieler 1" : "Du")}</small></span>
          <span>Schiefer<small>{names?.[1] ?? (twoPlayers ? "Spieler 2" : "Bot")}</small></span>
        </div>
        <div className="roads">
          {ways.map(way => {
            const current = revealing && way === currentWay(game);
            const points = game.players.map(player => power(player, way, true));
            return (
              <div key={way} className="road" data-current={current}>
                {half(0, way)}
                <div className="milestone" aria-label={"Weg " + numerals[way] + (current ? ", aktueller Weg" : "")}>
                  <b>{numerals[way]}</b>
                  {!planning && <small aria-label={"Clashpunkte " + points.join(" zu ")}>{points.join(" : ")}</small>}
                </div>
                {half(1, way)}
                {revealing && game.resolutions?.filter(e=>e.step===game.step && e.way===way && e.shots.length).map(e=><Volley key={e.step} shots={e.shots}/>)}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

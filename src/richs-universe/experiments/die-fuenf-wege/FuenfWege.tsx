import { useEffect, useRef, useState } from "react";
import type { ExperimentProps } from "../../experiments";
import { useBackStep } from "../../../lib/backNavigation";
import {
  army,
  botDecision,
  canMoveTo,
  currentWay,
  exchange,
  movableSources,
  newRound,
  pieces,
  power,
  result,
  reveal,
  moveFigure,
  swapPriority,
  teams,
  types,
  ways,
  type Phase,
  type Piece,
  type Side,
} from "./game";
import { Sprungwahl } from "./Sprungwahl";
import { Tutorial } from "./Tutorial";
import { jumpTargets, jumpSpringer, visibleArmy, FIGURES, defaultSpecials, fitRoster, quota } from "../../../../shared/fuenfWege";
import { Spezialwahl, effectRules } from "./Spezialwahl";
import { useImpactFrame } from "./WegeEffekte";
import Feldkarte, { numerals, portraits } from "./Feldkarte";
import ClashAuswertung from "./ClashAuswertung";
import "./feldkarte.css";

export default function FuenfWege({ onExit, profile }: ExperimentProps) {
  const [lesson,setLesson] = useState<"guide"|"play"|"school"|null>(null);
  const [jump,setJump] = useState<number|null>(null);
  const jumps = useRef<(number|null)[]>([null,null]);
  const [format, setFormat] = useState(0);
  const [wins, setWins] = useState([0, 0]);
  const [number, setNumber] = useState(1);
  const [twoPlayers, setTwoPlayers] = useState(false);
  const [active, setActive] = useState<Side>(0);
  const [handoff, setHandoff] = useState(false);
  const [publicPriorities, setPublicPriorities] = useState<number[][]>([]);
  const [game, setGame] = useState(() => newRound());
  const [phase, setPhase] = useState<Phase>("planning");
  const viewport = useRef<HTMLElement>(null);
  const [card, setCard] = useState<Piece>("S");
  const [mode, setMode] = useState<"figures" | "priority" | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const back = () =>
    lesson && lesson !== "play" ? (setLesson(null), setFormat(0)) : format && !leaving
      ? setLeaving(true)
      : leaving
        ? setLeaving(false)
        : onExit();
  useBackStep(back);
  const me = game.players[active];
  const planning = phase === "planning";
  const tactics = phase === "tactics";
  const finished = phase === "result";
  const revealing = phase === "front" || phase === "rear";
  const viewer = twoPlayers && revealing ? null : active;
  const score = result(game);
  const seriesWins = wins.map((n, side) => n + Number(finished && score.winner === side));
  const seriesWinner = seriesWins.findIndex(n => n >= (format + 1) / 2);
  const count = me.cells.filter(Boolean).length;
  const frame = useImpactFrame(game,revealing);
  const shown = {...frame, players:frame.players.map((p,s) => visibleArmy(p, phase !== "rear" && !finished && viewer !== s))};
  const totals = shown.players.map(p => ways.reduce((n, r) => n + power(p, r, !planning, !!p.activated?.[r]), 0));

  function uncoverNext() {
    const next = structuredClone(game);
    reveal(next);
    setGame(next);
  }
  useEffect(() => {
    viewport.current?.scrollTo(0, 0);
  }, [phase, handoff, format]);

  useEffect(() => {
    if (!revealing || leaving || lesson === "play") return;
    const timer = window.setTimeout(advanceReveal, 1200);
    return () => window.clearTimeout(timer);
  }, [phase, revealing, game, leaving, twoPlayers, lesson]);
  function advanceReveal() {
      if (phase === "front" && game.step === ways.length - 1) {
        setPublicPriorities(game.players.map(p => p.priorities.slice()));
        setPhase("tactics");
        setActive(0);
        setHandoff(twoPlayers);
      } else if (phase === "rear" && game.step === 2 * ways.length - 1) {
        setPhase("result");
      } else {
        uncoverNext();
      }
  }
  function refresh() {
    setGame({ ...game });
  }
  function clearSelection() {
    setFirst(null);
    setMode(null);
  }
  const roster = me.roster ?? defaultSpecials;
  function resetBoard(previous?: Piece[][]) {
    setJump(null); jumps.current = [null,null];
    setGame(newRound(twoPlayers,previous));
    setActive(0);
    setHandoff(twoPlayers);
    setPublicPriorities([]);
    setPhase("planning");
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
    if ((!planning && !tactics) || (planning && count !== FIGURES)) return;
    if (tactics) { jumps.current[active] = jump !== null && jumpTargets(me).includes(jump) ? jump : null; setJump(null); }
    if (twoPlayers && active === 0) {
      setActive(1);
      setCard("S");
      setHandoff(true);
      return;
    }
    if (!twoPlayers && tactics) botDecision(game, publicPriorities[0]);
    setActive(0);
    if (tactics) jumps.current.forEach((to,s) => { if (to !== null) jumpSpringer(game.players[s],to); });
    setPhase(planning ? "front" : "rear");
    uncoverNext();
  }
  function selectTile(i: number) {
    if (planning) {
      if (me.cells[i]) me.cells[i] = null;
      else if (me.cells.filter((k) => k === card).length < quota(card,roster))
        me.cells[i] = card;
    } else if (tactics && mode === "figures") {
      if (first === null || first === i) {
        setFirst(first === i ? null : i);
        return;
      }
      if (!canMoveTo(me, first, i)) return;
      moveFigure(me, first, i);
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
    <details className="rules">
      <summary>Figuren und Spielregeln</summary>
      {types.map((k) => (
        <p key={k}>
          <img className="rule-print" src={portraits[k]} alt="" />
          <b>
            {pieces[k].name}
          </b>{" "}
          · {pieces[k].rule}
        </p>
      ))}
      <p>{effectRules}</p>
      <p>
        Verteile alle 17 Figuren und vergib jede Priorität von 1 bis 5 einmal.
        Zuerst öffnen sich die drei vorderen Felder beider Seiten automatisch von Weg I bis V.
        Danach sind die Prioritäten sichtbar und beide Seiten haben je einen Taktikzug.
        Anschließend öffnen sich die zwei hinteren Felder von I bis V.
      </p>
      <p>
        Du darfst bis zu zwei eigene verdeckte Figuren bewegen. Wähle eine Figur und
        ein eigenes verdecktes Zielfeld. Ist es besetzt, tauschen beide den Platz.
        Das zählt als eine Bewegung. Von jedem Weg darf nur eine Figur bewegt werden.
        Beim Tausch sind beide Herkunftswege verbraucht. Jede Figur bewegt sich höchstens einmal.
        Zusätzlich oder stattdessen kannst du einmal die Prioritäten zweier Wege tauschen.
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
    <Feldkarte key={viewer ?? "public"} game={shown} names={twoPlayers ? undefined : [profile?.username?.trim() || "Käptn Balu","Michael Gary Scott"]} viewer={viewer} lessonFocus={lesson === "play" ? (planning ? [0] : tactics ? [1,3] : revealing ? [currentWay(game)] : []) : undefined} phase={phase} twoPlayers={twoPlayers}
      mode={mode} first={first} publicPriorities={publicPriorities} onTile={selectTile} onSelectWay={selectWay}
      onPriority={(way, priority) => {
        exchange(me.priorities, way, me.priorities.indexOf(priority));
        refresh();
      }} />
  );
  return (
    <main ref={viewport} className="ru-feldkarte">
      <div className="folio">
        <nav className="folio-nav" aria-label="Spielnavigation">
          <button className="back-link" onClick={back}><span aria-hidden="true">‹</span> Zurück</button>
          {format > 0 && <span>Best of {format} · Partie {number} · Seriensiege {seriesWins.join(" : ")}</span>}
        </nav>
        <header className={format ? "masthead" : "cover"}>
          <h1>Die Fünf Wege</h1>
          {format > 0 && <strong className="phase">{planning ? "Planungsphase" : finished ? "Auswertung" : tactics ? "Taktikpause" : phase === "front" ? "Vordere Felder" : "Hintere Felder"}</strong>}
        </header>
        {lesson === "guide" || lesson === "school" ? <Tutorial school={lesson === "school"} onStart={() => {
          start(1); setTwoPlayers(false); setHandoff(false); setLesson("play");
          const round = newRound(false);
          round.players[0].cells = ["S","S",null,null,"B","bow","S",null,null,"N","I","dummyS",null,"S",null,"guard","N",null,"S",null,"bolt","A","dummyN","S",null];
          round.players[0].priorities = [5,2,1,4,3];
          setCard("N");
          round.players[1].cells = [...round.players[0].cells.slice(20),...round.players[0].cells.slice(15,20),...round.players[0].cells.slice(10,15),...round.players[0].cells.slice(5,10),"S","S",null,"N","B"];
          round.players[1].roster = [...defaultSpecials];
          setGame(round);
        }} onExit={()=>{setLesson(null);setFormat(0);}}/> : leaving ? (
          <section className="panel notice">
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
              <div className="mode-choice">
                <h2>Spielmodus</h2>
                <button onClick={()=>setLesson("guide")}>Übungsplatz · Spiel lernen</button>
                <div className="controls">
                  <button aria-pressed={!twoPlayers} className={!twoPlayers ? "sel" : ""} onClick={() => setTwoPlayers(false)}>Gegen Bot</button>
                  <button aria-pressed={twoPlayers} className={twoPlayers ? "sel" : ""} onClick={() => setTwoPlayers(true)}>Zu zweit auf einem Gerät</button>
                </div>
                <p className="map-note">Für zwei Handys wähle im Hauptmenü „Online spielen“ und erstelle einen Raum für Die Fünf Wege.</p>
              </div>
              <div className="series-choice">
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
              </div>
            </section>
            {rules}
          </>
        ) : handoff ? (
          <section className="panel notice">
            <h2>Gerät an {teams[active]} geben</h2>
            <p>{planning ? "Verdeckte Aufstellung" : "Taktikpause"} · Partie {number}</p>
            <button className="primary" onClick={() => setHandoff(false)}>{teams[active]} ist bereit</button>
          </section>
        ) : (
          <>
            {twoPlayers && (planning || tactics) && <div className="turn-line" role="status">{teams[active]} ist am Zug</div>}
            {revealing && <div className="reveal-status" role="status">
              <strong>Weg {numerals[currentWay(game)]} · {phase === "front" ? "Vordere" : "Hintere"} Felder</strong>
              {game.events.map(event => <span key={event}>{event}</span>)}
            </div>}
            {lesson === "play" && !finished && <div className="panel">
              <p>{planning ? "Setze den letzten adligen Ritter hinten auf Weg I zum Bannerträger. Mit Priorität 5 bringt dir ein Sieg dort fünf Siegespunkte. Du kannst die Aufstellung auch selbst ändern." : tactics ? "Du kannst bis zu zwei Figuren bewegen und zwei Prioritäten tauschen." : phase === "front" ? "Die vorderen Felder werden sichtbar. Spione und Späher reagieren sofort." : "Alle zehn Felder offen: Angriffe wirken gleichzeitig. Rote Figuren zählen als leer."}</p>
              {revealing && game.resolutions?.filter(e=>e.step===game.step).map(e=><p key={e.way}>
                Weg {numerals[e.way]}: {e.shots.map(s=>pieces[s.kind].name + (s.blocked ? " wurde abgewehrt" : s.victim ? " trifft " + pieces[s.victim].name : " verfehlt")).join(" · ")} {game.players.map(p=>power(p,e.way,false)).join(" : ")} Clashpunkte.
              </p>)}
              {revealing && <button onClick={advanceReveal}>{game.step===9?"Zur Abrechnung":game.step===4?"Zur Taktikpause":"Weiter aufdecken"}</button>}
            </div>}
            {tactics && <section className="tactic-orders">
              <div className="controls">
                <button disabled={!movableSources(me).length} aria-pressed={mode === "figures"}
                  onClick={() => { setFirst(null); setMode(mode === "figures" ? null : "figures"); }}>
                  Figur bewegen ({me.moves})
                </button>
                <button disabled={!me.prioritySwap} aria-pressed={mode === "priority"}
                  onClick={() => { setFirst(null); setMode(mode === "priority" ? null : "priority"); }}>
                  Prioritäten tauschen ({Number(me.prioritySwap)})
                </button>
                <Sprungwahl army={me} value={jump} change={setJump}/>
                <button className="primary" onClick={next}>Taktikzug abschließen</button>
              </div>
              <p role="status">{mode === "figures"
                ? first === null ? "Wähle eine eigene verdeckte Figur." : "Wähle ein freies oder besetztes Zielfeld."
                : mode === "priority" ? "Tippe an zwei Wegen auf deine Priorität."
                : "Bewege bis zu zwei Figuren und tausche auf Wunsch zwei Prioritäten."}</p>
            </section>}
            {finished && <ClashAuswertung game={game} names={twoPlayers ? undefined : [profile?.username?.trim() || "Käptn Balu","Michael Gary Scott"]} number={number} seriesWinner={seriesWinner} onNext={() => {
              if (seriesWinner >= 0) start(0);
              else { setWins(seriesWins); setNumber(number + 1); resetBoard(format > 1 ? game.players.map(p=>p.roster ?? defaultSpecials) : undefined); }
            }}>{lesson === "play" ? <button onClick={()=>setLesson("school")}>Zur Figurenschule</button> : undefined}</ClashAuswertung>}
            {finished ? <details className="rules"><summary>Feldkarte ansehen</summary>{field}</details> : field}
            {planning && (
              <section className="panel deployment">
                  <div className="reserve-heading">
                    <h2>Armee aufstellen</h2>
                    <span role="status">{count} / {FIGURES} Figuren</span>
                  </div>
                  {lesson !== "play" && <Spezialwahl series={format > 1} key={number+"-"+active} roster={roster} previous={me.previous} onChange={next=>{
                    me.roster=next; me.cells=fitRoster(me.cells,next); setCard("S"); refresh();
                  }}/>}
                  <div className="reserve" role="group" aria-label="Figur wählen">
                    {types.filter(k=>quota(k,roster)>0).map(k => {
                      const left = quota(k,roster) - me.cells.filter(v => v === k).length;
                      return (
                        <button className="unit" key={k} aria-pressed={card === k}
                          aria-label={pieces[k].name + ", " + left + " verfügbar"} onClick={() => setCard(k)}>
                          <img src={portraits[k]} alt="" draggable={false} />
                          <span><b>{pieces[k].name}</b><small>{left}</small></span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="orders">
                    <button onClick={() => { me.cells = army(roster); refresh(); }}>Zufällig aufstellen</button>
                    <button className="primary" disabled={count !== FIGURES} onClick={next}>Aufstellung bestätigen</button>
                  </div>
                  <p className="map-note">Figur wählen und {active === 0 ? "links" : "rechts"} einsetzen. Erneutes Antippen nimmt sie zurück. Deine Priorität wählst du direkt am Weg.</p>
              </section>
            )}
            {!finished && (
              <details className="rules point-list">
                <summary>Clashpunkte · Bronze {planning && active !== 0 ? "?" : totals[0]} : {planning && active !== 1 ? "?" : totals[1]} Schiefer</summary>
                <table>
                  <thead><tr><th>Weg</th><th>Bronze</th><th>Schiefer</th></tr></thead>
                  <tbody>{ways.map(r => <tr key={r}>
                    <th>{numerals[r]}</th>
                    <td>{planning && active !== 0 ? "?" : power(shown.players[0], r, !planning, !!shown.players[0].activated?.[r])}</td>
                    <td>{planning && active !== 1 ? "?" : power(shown.players[1], r, !planning, !!shown.players[1].activated?.[r])}</td>
                  </tr>)}</tbody>
                </table>
              </details>
            )}
            {rules}
          </>
        )}
      </div>
    </main>
  );
}

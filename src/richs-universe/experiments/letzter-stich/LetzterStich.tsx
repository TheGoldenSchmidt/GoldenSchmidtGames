import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ExperimentProps } from "../../experiments";
import { useBackStep } from "../../../lib/backNavigation";
import { useWakeLock } from "../../../lib/wakeLock";
import { advance, availableDraws, deckSize, begin, botMove, complete, current, drawCount, face, finishUnansweredOpening, lead, legal, mayPass, rank, standings, suit, turn, type Game } from "./rules";
import "./stich.css";

const suitNames = {"♦":"Karo", "♥":"Herz", "♠":"Pik", "♣":"Kreuz"};
// Each suit is centered on (0,0), independently of the browser font.
const pipPaths = {
  "♦": "M0 -10 L9 0 0 10 -9 0Z",
  "♥": "M0 9 C-3 6 -10 1 -10 -4 C-10 -10 -3 -12 0 -6 C3 -12 10 -10 10 -4 C10 1 3 6 0 9Z",
  "♠": "M0 -10 C-2 -7 -10 -2 -10 3 C-10 8 -4 9 -1 5 Q-1 8 -4 10 H4 Q1 8 1 5 C4 9 10 8 10 3 C10 -2 2 -7 0 -10Z",
  "♣": "M0 -10 C-5 -10 -7 -5 -3 -1 C-8 -4 -12 1 -9 5 C-7 9 -3 8 -1 5 Q-1 8 -4 10 H4 Q1 8 1 5 C3 8 7 9 9 5 C12 1 8 -4 3 -1 C7 -5 5 -10 0 -10Z"
};
const pipPositions: Record<number, number[][]> = {
  2:[[50,39],[50,111]], 3:[[50,39],[50,75],[50,111]],
  4:[[32,39],[68,39],[32,111],[68,111]],
  5:[[32,39],[68,39],[50,75],[32,111],[68,111]],
  6:[[32,39],[68,39],[32,75],[68,75],[32,111],[68,111]],
  7:[[32,35],[68,35],[50,55],[32,75],[68,75],[32,115],[68,115]],
  8:[[32,35],[68,35],[50,55],[32,75],[68,75],[50,95],[32,115],[68,115]],
  9:[[32,30],[68,30],[32,60],[68,60],[50,75],[32,90],[68,90],[32,120],[68,120]],
  10:[[32,30],[68,30],[50,45],[32,60],[68,60],[32,90],[68,90],[50,105],[32,120],[68,120]],
  14:[[50,75]]
};
function Card({id}:{id:number}) {
  const symbol = suit(id) as keyof typeof suitNames;
  const value = rank(id), label = suitNames[symbol]+" "+face(id);
  const court = value >= 11 && value <= 13;
  return <span role="img" aria-label={label} className={"playing-card pipCard "+("♥♦".includes(symbol) ? "red" : "")}>
    {court && <span className="courtArt" aria-hidden="true" style={{
      backgroundPosition:(Math.floor(id/13)%4)*100/3+"% "+(value-11)*50+"%"
    }}/>}
    {[0,1,2,3].map(c=><i key={c} className={"corner c"+c}>{face(id)}<em>{symbol}</em></i>)}
    {!court && <svg className="pipGrid" viewBox="0 0 100 150" aria-hidden="true">
      {pipPositions[value].map(([x,y])=><path key={x+"-"+y} d={pipPaths[symbol]}
        transform={`translate(${x} ${y}) rotate(${y>75 ? 180 : 0}) scale(${value===14 ? 1.65 : 1})`}/>)}
    </svg>}
  </span>;
}
function Sheet({close, children, title}:{close:()=>void; children:ReactNode; title:string}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); },[]);
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target === e.currentTarget) close();}}>
    <section><header><h2>{title}</h2><button aria-label="Schließen" onClick={close}>×</button></header>{children}</section>
  </dialog>;
}
function DrawFlight({target, count}:{target:HTMLElement; count:number}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const pile = ref.current;
    if (!pile || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = pile.getBoundingClientRect(), to = target.getBoundingClientRect();
    const x = to.left + to.width / 2 - from.left - from.width / 2;
    const y = to.top + to.height / 2 - from.top - from.height / 2;
    const animations = Array.from(pile.children, (card,index) => card.animate([
      {transform:"translate(0,0)",opacity:1},
      {transform:`translate(${x}px,${y}px) scale(.8)`,opacity:1}
    ], {duration:460, delay:index*130, easing:"ease-in-out", fill:"backwards"}));
    return () => animations.forEach(a => a.cancel());
  }, [target,count]);
  return <span ref={ref} className="flightOrigin" aria-hidden="true">{Array.from({length:count},(_,i)=><span key={i} className="back"/>)}</span>;
}
const range = (n:number) => Array.from({length:n},(_,i)=>i);
export default function LetzterStich({onExit}:ExperimentProps) {
  const [seats,setSeats] = useState(5), [people,setPeople] = useState(1);
  const [g,setGame] = useState<Game>(), [sheet,setSheet] = useState<"rules"|"hand"|"exit">();
  const [selection,select] = useState<number[]>([]);
  const [keep, setKeep] = useState<Game>();
  const done = !!g && complete(g), ended = !!g?.finished.length;
  const round = g?.round;
  const [dealtRound, setDealtRound] = useState<number>();
  const board = useRef<HTMLElement>(null);
  const [flight, setFlight] = useState<{seat:number; count:number}>();
  const [target,setTarget] = useState<HTMLElement | null>(null);
  const [autoPass,setAutoPass] = useState(false);
  const [notice, setNotice] = useState("");
  const dealing = !!round && drawCount(round) > 0 && dealtRound !== round;
  useEffect(() => {
    if (!round) { setDealtRound(undefined); setNotice(""); return; }
    const message = round === 5 ? "Runde 5 · Jeder zieht drei Karten." :
      round === 7 ? "Runde 7 · Letzte Ziehphase. Wer nach dem Stich keine Karten hat, gewinnt." : "";
    setNotice(message);
    if (drawCount(round)) setFlight({seat:0,count:drawCount(round)});
    const dealTimer = window.setTimeout(() => setDealtRound(round), 1100);
    const noticeTimer = message ? window.setTimeout(() => setNotice(""), 5000) : undefined;
    return () => { window.clearTimeout(dealTimer); window.clearTimeout(noticeTimer); };
  }, [round]);
  const active = g && !done && !dealing ? current(g) : -1;
  const human = active >= 0 && active < people;
  const drawingHuman = flight && !dealing && flight.seat < people;
  const viewer = drawingHuman ? flight.seat : human ? active : 0;
  useEffect(() => {
    if (!flight) { setTarget(null); return; }
    const seat = board.current?.querySelector<HTMLElement>(`[data-draw-seat="${flight.seat}"]`);
    setTarget(seat?.querySelector<HTMLElement>(".handFan, .dealHand") ?? seat ?? null);
    const timer = window.setTimeout(()=>setFlight(undefined), 490 + (flight.count-1)*130);
    return () => window.clearTimeout(timer);
  },[flight]);
  const name = (i:number) => i < people ? (people === 1 ? "Du" : "Spieler " + (i+1)) : "Bot " + (i-people+1);
  const close = () => {setSheet(undefined); select([]);};
  const back = () => {if(sheet) close(); else if(g && !ended) setSheet("exit"); else onExit();};
  useBackStep(back);
  useWakeLock(!!g && !ended);
  useEffect(()=>{
    if (!g || flight || dealing || done || human || sheet) return;
    const timer = window.setTimeout(()=>applyTurn(g,botMove(g)),720);
    return ()=>window.clearTimeout(timer);
  },[g,flight,dealing,done,human,sheet]);
  useEffect(() => {
    if (!autoPass || !g || keep || sheet) return;
    const timer = window.setTimeout(() => {
      setAutoPass(false);
      if (!g.finished.length) setGame(advance(g));
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [autoPass,g,keep,sheet]);
  function applyTurn(state: Game, cards:number[]) {
    const played = turn(state,cards);
    const opening = cards.length > 0 && !lead(state) && played !== state;
    const next = opening ? finishUnansweredOpening(played) : played;
    const skipped = next !== played;
    if (skipped) setAutoPass(true);
    if (played.deck.length < state.deck.length) setFlight({seat:current(state),count:1});
    if (complete(next) && next.next < people && next.removed.length > state.removed.length) {
      const withoutBonus = skipped ? finishUnansweredOpening(played,false) : turn(state,cards,false);
      if (withoutBonus.removed.length < next.removed.length) setKeep(withoutBonus);
    }
    setGame(next);
  }
  function play(cards:number[]) { if(g && human) {applyTurn(g,cards); close();} }
  function toggle(card:number) {
    if(selection.includes(card)) select(selection.filter(c=>c!==card));
    else if(!selection.length || rank(selection[0]) !== rank(card)) select([card]);
    else if(selection.length < (g && lead(g)?.cards.length || 4)) select([...selection,card]);
    else select([card]);
  }
  const others = range(seats-1).map(i=>(viewer+i+1)%seats);
  function rail(indices:number[]) { return <aside>{indices.map(i=><div key={i} data-draw-seat={i} className={i===active ? "seat active" : "seat"}>
    <b>{name(i)}</b><small>{i===active ? "am Zug" : g!.players[i].hand.length + " K."}</small></div>)}</aside>; }
  return <main ref={board} className="ru-letzter-stich"><div className="felt">
    <header className="mast"><button onClick={back} aria-label="Zurück">‹</button><strong>Letzter Stich</strong><button onClick={()=>setSheet("rules")} aria-label="Spielregeln">?</button></header>
    {!g ? <section className="setup">
      <div className="emblem" aria-hidden="true"><Card id={12}/><Card id={25}/></div>
      <h1>Letzter Stich</h1><section className="quickRules"><h2>So spielt ihr</h2>
      <ul><li>Bis Runde 7 zieht jeder eine Karte, in Runde 5 drei. Wer am Rundenende ab Runde 7 eine leere Hand hat, beendet die Partie.</li>
      <li>Die erste Person gibt vor, wie viele Karten jeder legt. Lege eine Einzelkarte oder genauso viele Karten gleichen Werts wie gefordert. Alternativ ziehst du eine Karte. Ist der Stapel leer, legst du, wenn du kannst.</li>
      <li>Drillinge, Vierlinge und Asspaare kommen aus dem Spiel. Die höchste übrige Karte gewinnt den Stich. Legen mehrere Personen denselben höchsten Wert, gewinnt die zuletzt gespielte Karte.</li>
      <li>Eröffnest du mit einem einzelnen Ass und niemand legt ein weiteres Ass, kommt dein Ass aus dem Spiel. Die übrigen Karten des Stichs nimmst du auf.</li></ul></section>
      <p>Am besten mit 5 oder 9 Spielern.</p>
      <div className="settings"><label>Plätze am Tisch<select value={seats} onChange={e=>{const n=Number(e.target.value);setSeats(n);setPeople(Math.min(n,people));}}>{range(8).map(i=><option key={i}>{i+2}</option>)}</select></label>
      <label>Menschen am Handy<select value={people} onChange={e=>setPeople(Number(e.target.value))}>{range(seats).map(i=><option key={i}>{i+1}</option>)}</select></label></div>
      <p className="sub">{seats-people} {seats-people===1 ? "Bot spielt" : "Bots spielen"} mit. · {deckSize(seats)} Karten</p>
      <button className="gold" onClick={()=>setGame(begin(seats))}>Partie starten</button></section>
    : ended && !autoPass && !keep && !flight ? <section className="scoreboard" aria-label="Endstand">
      <h1>Endstand</h1><p>{g.finished[0] === 0 && people === 1 ? "Du gewinnst" : name(g.finished[0]) + " gewinnt"} in Runde {g.round}.</p>
      <table><thead><tr><th>Platz</th><th>Spieler</th><th>Handkarten</th></tr></thead>
      <tbody>{standings(g).map(({seat,place,cards})=><tr key={seat}><td>{place}.</td><th scope="row">{name(seat)}</th><td>{cards}</td></tr>)}</tbody></table>
      <button className="gold" onClick={()=>setGame(undefined)}>Neue Partie</button></section>
    : <><div className="round"><strong>Runde {g.round}</strong><span>{drawCount(g.round) ? '+'+drawCount(g.round)+' pro Person' : 'Ohne Ziehphase'} · <span className="drawPile">{flight && target && <DrawFlight key={g.round+"-"+g.turns.length} target={target} count={flight.count}/>}Nachziehstapel {availableDraws(g)}</span></span></div>
      <ol className="phaseTrack" aria-label="Rundenphasen">
        {(drawCount(g.round) ? ["Ziehen", "Spielen", "Stichwertung"] : ["Spielen", "Stichwertung"]).map(label =>
          <li key={label} aria-current={label === (dealing ? "Ziehen" : done ? "Stichwertung" : "Spielen") ? "step" : undefined}>{label}</li>)}
      </ol>
      {autoPass && <p className="roundNote" role="status">niemand kann, alle passen</p>}
      {!autoPass && notice && <p className="roundNote" role="status">{notice}</p>}
      <div className="table">{rail(others.slice(Math.ceil(others.length/2)))}
        <section className="trick" aria-label="Stich"><h2>Stich</h2>
          {dealing && <div className="dealCards" aria-label={drawCount(g.round)+" Karten pro Person"}>{range(drawCount(g.round)).map(i=><span className="back" key={i}/>)}</div>}
          {!dealing && !g.turns.length && <span className="empty">Noch keine Karte</span>}
          {g.turns.map(p=><div className="group" key={p.seat}><small>{name(p.seat)}</small>
            <div>{p.cards.length ? p.cards.map(c=><Card key={c} id={c}/>) : <i>gepasst</i>}</div></div>)}
        </section>{rail(others.slice(0,Math.ceil(others.length/2)).reverse())}</div>
      <footer data-draw-seat={viewer} aria-live="polite">{dealing || drawingHuman ? <><strong>{dealing ? "Karten werden ausgeteilt …" : name(viewer) + (people === 1 ? " ziehst eine Karte." : " zieht eine Karte.")}</strong><span className="dealHand back" aria-hidden="true"/></> : keep ? <><strong>{name(g.next)} · Karten aus dem Spiel nehmen?</strong>
        <div className="actions"><button onClick={()=>{setGame(keep);setKeep(undefined);}}>Behalten</button>
        <button className="gold" onClick={()=>setKeep(undefined)}>{g.removed.length-keep.removed.length} entfernen</button></div></> : done ? <>
        <strong>{g.result.replace(/^Platz (\d+)/,(_,n)=>name(Number(n)-1)).replace(/^Du nimmt/,"Du nimmst").replace(/^Du eröffnet/,"Du eröffnest")}</strong>
        {!autoPass && <button className="gold" onClick={()=>setGame(advance(g))}>Nächste Runde</button>}</>
        : <><strong>{human ? (people===1 ? "Du bist am Zug" : "Handy an "+name(active)+" weitergeben") : name(active)+" ist am Zug"}</strong>
          <small>{lead(g) ? ["","Einzelkarte","Paar","Drilling","Vierling"][lead(g)!.cards.length]+" gefragt" : "Erste Auslage · 1 bis 4 gleiche Werte"}</small>
          {(human || people === 1) && <button className={'handOpen '+(human ? 'active' : '')} disabled={!!flight} onClick={()=>setSheet("hand")}>
            <span className="handFan" aria-hidden="true">{g.players[viewer].hand.slice(0,5).map(c=>people===1
              ? <Card key={c} id={c}/> : <span className="back" key={c}/>)}</span>
            Hand anschauen · {g.players[viewer].hand.length}</button>}</>}</footer></>}
    {sheet==="hand" && g && <Sheet title={people===1 ? "Deine Hand" : "Hand von "+name(viewer)} close={close}>
      <p>{human ? "Karten gleichen Werts auswählen." : "Der Bot ist am Zug."}</p>
      <div className="cards">{[...g.players[viewer].hand].sort((a,b)=>rank(a)-rank(b)||a-b).map(c=><button key={c} disabled={!human} aria-pressed={selection.includes(c)} onClick={()=>toggle(c)}><Card id={c}/></button>)}</div>
      {human && <div className="actions"><button disabled={!mayPass(g)} onClick={()=>play([])}>{availableDraws(g) ? "Karte ziehen" : "Passen"}</button>
      <button className="gold" disabled={!legal(g,selection)} onClick={()=>play(selection)}>Legen{selection.length ? ' ('+selection.length+')' : ''}</button></div>}</Sheet>}
    {sheet==="rules" && <Sheet title="Spielregeln" close={close}><ol className="rules">
      <li>Alle starten mit leerer Hand. Ein zufälliger Platz beginnt. Gespielt wird gegen den Uhrzeigersinn. Bei 2–5 Spielern gibt es 52 Karten von 2 bis Ass, bei 6–9 Spielern 104.</li>
      <li>Bis einschließlich Runde 7 zieht jeder zu Beginn eine Karte. In Runde 5 sind es drei. Die Karten für diese Ziehphasen liegen getrennt vom frei verfügbaren Nachziehstapel. Ab Runde 8 entfällt die Ziehphase.</li>
      <li>Wer zuerst legt, bestimmt die Anzahl: Einzelkarte, Paar, Drilling oder Vierling. Danach legt jeder genauso viele gleichrangige Karten eines beliebigen Werts oder zieht eine Karte. Zweimal hintereinander freiwillig ziehen ist gesperrt.</li>
      <li>Jeder gelegte Drilling, Vierling und jedes Asspaar kommt aus dem Spiel. Wer eine solche Kombination legt, nimmt nichts auf. Von den übrigen Auslagen nimmt die höchste alle verbliebenen Karten und eröffnet. Sind alle Auslagen entfernt, eröffnet die höchste gespielte Kombination. Bei Gleichstand zählt die spätere Auslage.</li>
      <li>Aufgenommene Karten dürfen sofort wieder gespielt werden. Nimmt der Eröffner mit seinem letzten gewöhnlichen Paar auf, darf er eine der beiden Karten entfernen. Wer mit einem einzelnen Ass eröffnet, entfernt es automatisch, wenn kein weiteres Ass folgt. Die übrigen Karten des Stichs nimmt der Eröffner auf. Hat er nur noch Asse auf der Hand, darf er auch diese entfernen. Folgt ein weiteres Ass, nimmt das zuletzt gelegte Ass den ganzen Stich.</li>
      <li>Bei leerem Stapel legt, wer kann. Wer keine erlaubte Auslage hat, passt kostenlos. Passen alle, eröffnet der nächste Platz.</li>
      <li>Ab Ende der siebten Runde gewinnt, wer nach Verteilung des Stichs keine Karten hat. Wer seine letzte Karte später gelegt hat, steht bei mehreren leeren Händen oben. Alle Spieler mit gleich vielen Handkarten teilen sich einen Platz.</li>
    </ol></Sheet>}
    {sheet==="exit" && <Sheet title="Partie verlassen?" close={close}><div className="actions"><button onClick={onExit}>Verlassen</button><button className="gold" onClick={close}>Weiterspielen</button></div></Sheet>}
  </div></main>;
}

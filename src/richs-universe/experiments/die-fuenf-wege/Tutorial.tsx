import { useState } from "react";
import { pieces, defaultSpecials, specialists, type Piece } from "../../../../shared/fuenfWege";
import { portraits } from "./Feldkarte";

const questions: [Piece, string, string[], number, string][] = [
    ["S", "Ein Ritter trifft allein auf einen adligen Ritter. Wer gewinnt?", ["Der Ritter", "Der adlige Ritter"], 1, "Der Ritter hat 1 Clashpunkt, der Adlige 2. Der Adlige gewinnt den Weg."],
    ["N", "Zwei normale Ritter treffen auf einen adligen Ritter. Wie endet der Clash?", ["Unentschieden", "Der Adlige gewinnt"], 0, "2 gegen 2. Beide Seiten bekommen die Hälfte ihrer eigenen Priorität, aufgerundet."],
    ["B", "Dein Bannerträger steht mit einem adligen Ritter. Wie stark ist der Weg?", ["4 Clashpunkte", "6 Clashpunkte"], 1, "Der Bannerträger zählt selbst 1. Mit dem Adligen sind es 3, die das Banner auf 6 verdoppelt."],
    ["bow", "Vorne steht ein Ritter, hinten ein Bannerträger. Wen trifft dein Bogenschütze?", ["Den Bannerträger", "Den Ritter"], 0, "Er zielt auf die zwei hintersten Felder. Bei zwei besetzten Zielen entscheidet das Los. Sind beide leer, verfehlt er."],
    ["bolt", "Ganz vorne ist ein Feld frei. Dahinter steht eine Attrappe, dahinter ein Adliger. Wen trifft die Armbrust?", ["Die Attrappe", "Den Adligen"], 0, "Der Armbrustschütze trifft die vorderste besetzte Position. Die Attrappe fängt den Treffer ab."],
    ["guard", "Ein gegnerischer Schütze zielt auf deinen Beschützer. Wer wird getroffen?", ["Der Beschützer", "Niemand"], 1, "Der Beschützer schützt den ganzen Weg, auch sich selbst. Ein Spion kann den Weg trotzdem aufdecken."],
    ["I", "Dein Spion wird vorne aufgedeckt. Der gegnerische Rückraum ist verdeckt, ein Späher fehlt. Wann siehst du die beiden hinteren Felder?", ["Sofort", "Erst beim Clash"], 0, "Der Spion wirkt direkt beim Aufdecken. Ist der Rückraum schon offen, sucht er den nächsten verdeckten Rückraum in Aufdeckreihenfolge."],
    ["A", "Dein Späher steht noch verdeckt auf dem Weg des gegnerischen Spions. Wird dein Rückraum aufgedeckt?", ["Ja", "Nein"], 1, "Der Späher blockiert den Spion auch verdeckt. Er schützt ebenso den Zielweg, wenn ein Spion auf einen anderen Rückraum ausweicht."],
    ["dummyS", "Dein Gegner sieht einen normalen Ritter. Beim Clash entpuppt er sich als Attrappe. Wie viel zählt sie?", ["0 Clashpunkte", "1 Clashpunkt"], 0, "Die Ritter-Attrappe imitiert einen Ritter, besetzt ein Feld und kann einen Treffer abfangen. Ihr Grundwert ist 0."],
    ["dummyN", "Deine Edelritter-Attrappe steht allein gegen einen echten Ritter. Wer gewinnt?", ["Die Attrappe", "Der Ritter"], 1, "Die Attrappe sieht für den Gegner wie ein Adliger aus. Beim Clash zählt sie 0, der echte Ritter zählt 1."],
    ["captain", "Ein Hauptmann steht mit zwei normalen Rittern. Alle drei überleben. Wie viele Clashpunkte zählen sie?", ["3 Clashpunkte", "5 Clashpunkte"], 1, "Der Hauptmann zählt 1. Jeder normale Ritter erhält einen zusätzlichen Punkt und zählt jetzt 2. Adlige und Attrappen erhalten diesen Bonus nicht."],
    ["assassin", "Zwei adlige Ritter sind gleich stark. Welchen trifft der Attentäter?", ["Den vorderen", "Den hinteren"], 0, "Er trifft die stärkste gegnerische Figur einschließlich Boni. Bei Gleichstand trifft er die vordere. Er selbst zählt 0."],
    ["flag", "Der Fahnenträger steht mit drei weiteren Figuren. Eine davon fällt. Wie viele Punkte hat seine Fahne beim Zählen?", ["2 Clashpunkte", "3 Clashpunkte"], 0, "Für jede weitere eigene Figur, die noch auf diesem Weg steht, erhält der Fahnenträger 1 Punkt. Sein Grundwert ist 0."],
    ["springer", "Dein Springer steht auf Weg III. In Weg II ist ein eigenes Feld frei, Weg IV ist voll. Was darf er vor dem Clash tun?", ["Auf Weg II springen oder stehen bleiben","Über Weg IV hinweg nach V springen"], 0, "Er darf genau eine Reihe nach oben oder unten springen, sofern dort ein eigenes Feld frei und der Weg noch offen für den Clash ist."],
];
export function Tutorial({school, onStart, onExit}: {school:boolean; onStart:()=>void; onExit:()=>void}) {
  const [page,setPage] = useState(0);
  const [answer,setAnswer] = useState<number|null>(null);
  if (school) {
    if (page >= questions.length) return <section className="panel"><h2>Figurenschule abgeschlossen</h2><button onClick={onExit}>Zum Spielmenü</button></section>;
    const [key,question,options,correct,feedback] = questions[page];
    return <section className="panel"><p>Figur {page+1} von {questions.length}</p>
      <h2><img className="rule-print" src={portraits[key]} alt=""/> {pieces[key].name}</h2><p>{pieces[key].rule}</p>
      <h3>{question}</h3>{options.map((option,i)=><button key={option} onClick={()=>setAnswer(i)}>{option}</button>)}
      <p role="status">{answer===null ? "" : answer===correct ? feedback : "Schau dir die Fähigkeit an und versuche es noch einmal."}</p>
      {answer===correct && <button onClick={()=>{setPage(page+1);setAnswer(null);}}>{page+1===questions.length ? "Abschließen" : "Nächste Figur"}</button>}
    </section>;
  }
  const fixed: Piece[] = ["S","N","I","A","dummyS","dummyN"];
  const list = (figures:Piece[]) => figures.map(k=><p key={k}><img className="rule-print" src={portraits[k]} alt=""/> <b>{pieces[k].name}</b> · {pieces[k].rule}</p>);
  return <section className="panel"><h2>{["Das Spielprinzip","Dein Standardset","Weitere Spezialfiguren"][page]}</h2>
    {page===0 ? <>
      <p>Wer auf den fünf Wegen insgesamt mehr Siegespunkte sammelt, gewinnt die Partie. Bei gleicher Summe endet sie unentschieden.</p>
      <ol>
        <li><strong>Planungsphase.</strong> Verteile deine 17 Figuren verdeckt auf fünf Reihen. Weise jeder Reihe eine Priorität von 1 bis 5 zu. Jede Zahl darf nur einmal vorkommen. Gewinnst du eine Reihe, erhältst du so viele Siegespunkte, wie deine eigene Priorität für diese Reihe angibt.</li>
        <li><strong>Erste Enthüllungsphase.</strong> In jeder Reihe werden auf beiden Seiten die drei vordersten Felder aufgedeckt.</li>
        <li><strong>Taktikphase.</strong> Du darfst bis zu zwei verdeckte Figuren auf eigene verdeckte Felder bewegen. Aus jeder Reihe darf höchstens eine Figur bewegt werden. Zusätzlich oder stattdessen kannst du die Prioritäten zweier eigener Reihen tauschen.</li>
        <li><strong>Zweite Enthüllungsphase.</strong> In jeder Reihe werden auf beiden Seiten die zwei hinteren Felder aufgedeckt.</li>
        <li><strong>Clashphase.</strong> Sobald alle zehn Felder einer Reihe offen sind, wirken die Spezialeffekte dieser Reihe. Spion und Späher reagieren bereits beim Aufdecken. Der Springer entscheidet am Ende der Taktikphase, ob er springt. Anschließend zählt jede Seite die Clashpunkte ihrer überlebenden Figuren. Wer mehr Clashpunkte hat, gewinnt die Reihe. Bei Gleichstand erhält jede Seite die Hälfte ihrer eigenen Priorität als Siegespunkte, aufgerundet.</li>
      </ol>
      <p>Beispiel: Dein Ritter und dein Adliger gewinnen mit 3 zu 2 Clashpunkten gegen zwei Ritter. Hast du dieser Reihe Priorität 5 gegeben, erhältst du 5 Siegespunkte.</p>
    </> : page===1 ? <><h3>13 feste Figuren</h3>{list(fixed)}<h3>Vier Spezialfiguren</h3>{list(defaultSpecials)}</> : list(specialists.filter(k=>!defaultSpecials.includes(k)))}
    {page>0 && <button onClick={()=>setPage(page-1)}>Zurück</button>}
    <button className="primary" onClick={()=>page===2 ? onStart() : setPage(page+1)}>{["Standardset kennenlernen","Weitere Spezialfiguren","Testdurchlauf starten"][page]}</button>
  </section>;
}

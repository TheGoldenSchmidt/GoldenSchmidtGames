import { useId, useRef, type ReactNode } from "react";
import type { GameDefinition } from "../../shared/types";
import type { RELEASED_UNITY_GAMES } from "../unityGames";
import { CardFace, GameCardFace, playerRange } from "./GameCardFace";

const rules: Record<GameDefinition["id"], string> = {
  party: "Das Auftakt-Minispiel legt die Zugreihenfolge fest. Würfle, wähle an Abzweigungen deinen Weg und kaufe Trophäen. Nach jeder Brettrunde spielt ihr um Münzen. Für den Gesamtsieg zählen zuerst die Trophäen.",
  "roll-it-up": "Der Host wählt das Brett: die Bauschale mit einem Rundweg oder den Grinder mit zwei gegenläufigen Ringen, Speichen und Rohrpost. Würfle und besuche die Stationen auf dem Brett. Kaufe Grinder, Pape, Filter und drei Weedbuds für deine Bauschale. Wer mit vollständigem Set zuerst den Jayspot erreicht, gewinnt.",
  goldenschmidt: "Ihr spielt zufällig gezogene Minispiele ohne Wiederholung. Vor jeder Runde setzt jede Person verdeckt einen Wert von 1 bis zur Anzahl der Runden. Jeder Wert ist nur einmal verfügbar. Wer gewinnt, erhält den eigenen Einsatz als Punkte. Die höchste Gesamtsumme gewinnt. Bei Gleichstand teilt ihr euch den Sieg.",
  "free-minigame": "Der Host wählt ein zur Spielerzahl passendes Minispiel. Ihr könnt die Steuerung vor dem Start ohne Wertung üben. Im gewerteten Durchgang spielen alle auf dem eigenen Gerät. Die Wertung des gewählten Minispiels entscheidet.",
  qwixx: "Alle dürfen die Summe der beiden weißen Würfel ankreuzen. Wer am Zug ist, darf zusätzlich einen weißen mit einem farbigen Würfel kombinieren. Kreuze jede Farbreihe von links nach rechts an. Mehr Kreuze bringen mehr Punkte, Fehlwürfe kosten Punkte.",
  durak: "Greife mit einer Karte an. Die Verteidigung deckt mit einer höheren Karte derselben Farbe oder mit Trumpf. Wer nicht decken kann oder möchte, nimmt die Karten auf. Sobald der Nachziehstapel leer ist, gewinnt, wer seine Karten loswird. Wer zuletzt Karten hält, verliert.",
  kribbeln: "Würfle bis zu dreimal und behalte passende Würfel für die Farbaufgabe. Erfüllst du sie, zählt die Summe aller sechs Würfel. Auf dem Kribbelfeld muss die nächste eigene Summe höher sein als die vorherige. Punkte gibt es für die Platzierung in jeder Zeile.",
  "reihen-spiel": "Beide verteilen gleichzeitig auf dem eigenen Handy 13 Figuren verdeckt auf drei Linien, höchstens 10 pro Linie. Danach werden die Linien nacheinander enthüllt: Gleich viele Figuren schlagen sich gegenseitig, bei einem Überschuss gewinnt die stärkere Seite die Linie. Wer mehr Linien gewinnt, gewinnt die Partie; bei Gleichstand entscheidet Schere, Stein, Papier. In Stufe 2 teilt ihr die Figuren auf zwei Durchgänge auf.",
  "fuenf-wege": "Beide stellen gleichzeitig auf dem eigenen Handy 17 Figuren verdeckt auf fünf Wege und vergeben die Prioritäten 1 bis 5. Erst öffnen die vorderen Felder von Weg I bis V, dann folgt die Taktikpause: Jede Seite darf bis zu zwei verdeckte Figuren bewegen und einmal zwei Prioritäten tauschen. Danach öffnen die hinteren Felder. Wer auf einem Weg mehr Clashpunkte hat, erhält dessen Priorität als Siegespunkte; adlige Ritter zählen doppelt, Bannerträger verdoppeln den Weg, Spione decken auf, Späher blockieren Spione. Der Host wählt eine Serie über Best of 1, 3 oder 5.",
  schulterkampf: "Plattformkampf von der Seite, Handy quer halten. Treffer erhöhen den Schaden in Prozent, und je höher er ist, desto weiter fliegt man. Wer aus der Arena fliegt, verliert eines von drei Leben. Oben + Angriff für den Kinnhaken, unten + Block für tiefe Deckung. Spezial ohne Richtung für Superschlag, Sonnenpuls oder Sonnenbeben, zur Seite für den Rempler. Die Richtung zählt beim Loslassen oder bei voller Ladung. Im Minispielmenü findest du unter „Kombos“ die Schlagfolgen. Vom Himmel fallen Schwert, Blaster, Zauberstab, Wurfbombe und Kräutertrank. Wer zuletzt noch Leben hat, gewinnt. Unter „Lokal spielen“ kannst du offline gegen bis zu fünf Bots kämpfen.",
  "golden-kombat": "Halte dein Handy quer: Deine Figur kämpft für ihre Fraktion. Die Goldene Garde trifft hart und kontert, der Schattenklan reiht lange Kombos, die Flammenteufel kämpfen mit Feuer und Gift. Wer zuerst zwei Runden gewinnt, siegt. Eine Runde dauert 60 Sekunden. Mit dem Stick läufst du und duckst dich. Springe mit der Sprungtaste. Drücke Angriff im Takt für Kombos. Hoch + Angriff ist der Aufwärtshaken, schräg nach vorn unten + Angriff ein Tritt. Halte Block zur Deckung oder wirf dein Gegenüber aus der Nähe. Die Richtung bestimmt den Spezialangriff. Mit voller Leiste ist die Ulti bereit: Sie lässt sich blocken, trifft sie aber, gibt es kein Entkommen. Nach dem Sieg zeigt FINISH IT! die Eingabe für die Fatality. Unter „Steuerung in Kampfspielen“ kannst du die klassische Belegung wählen. Zum Üben kämpfst du unter „Lokal spielen“ gegen einen Bot.",
  bluff: "Alle schreiben verdeckt einen kurzen Bluff. Dann mischt sich die echte Antwort darunter. Tippe auf die Wahrheit – deine eigene Antwort ist gesperrt. Ein Treffer bringt dir 2 Punkte, jeder fremde Tipp auf deinen Bluff 1 Punkt. Gleiche Bluffs stehen zusammen und alle Urheber punkten. Wer die Lösung selbst schreibt, erhält die 2 Punkte ohne Tipp. Nach 3, 6 oder 9 Runden gewinnt die höchste Summe, bei Gleichstand gemeinsam.",
  quiz: "Alle beantworten auf dem eigenen Handy gleichzeitig dieselbe Frage; die Antworten bleiben verdeckt, bis alle festgelegt haben. Eine richtige Antwort bringt 2 Punkte. Bei Schätzfragen bekommt die nächste Schätzung 2 Punkte, ein Volltreffer 3; ab drei Schätzungen gibt es für die zweitnächste 1 Punkt. Der Host löst bei Bedarf früher auf und startet die nächste Frage. Der Host wählt Wissensfragen, Logikrätsel oder beides. Es zählt die höchste Summe.",
  kart: "Haltet eure Handys quer. Jedes Handy fährt sein eigenes Kart, Bots füllen auf Wunsch das Feld auf sechs. Das Kart gibt von selbst Gas, du lenkst mit dem Stick. Halte „Drift“ in der Kurve und lass los, sobald der Auspuff farbig glüht. Goldwürfel geben Items. Ist die erste Person im Ziel, haben alle anderen noch 45 Sekunden. Im Grand Prix bringt jeder Platz Punkte: 10, 7, 5, 3, 2 und 1. Die höchste Summe gewinnt.",
  "tricky-tracks": "Haltet eure Handys quer. Alle starten gleichzeitig auf derselben Strecke und fahren sie einmal, die anderen Autos sind durchsichtig und stören nicht. Das Auto gibt von selbst Gas. Tippe in der Kurve kurz auf „Drift“ und halte den Winkel mit dem Lenken. Fällst du von der Strecke, geht es am letzten Kontrollpunkt weiter. Die schnellste Zeit gewinnt. Ist die erste Person im Ziel, haben alle anderen noch 45 Sekunden. Im Versus fahrt ihr abwechselnd, die anderen schauen zu: Jeder Tank reicht für etwa vier Runden, und es fährt immer die schlechteste Zeit, bis sie jemanden überholt oder der Sprit leer ist. Im Grand Prix bringt jeder Platz Punkte: 10, 7, 5, 3, 2 und 1.",
  binokel: "Reize, melde Kombinationen und sammle Punkte in den Stichen."
};

export function GameTile({game, selected, disabled, players, onSelect}: {
  game: GameDefinition; selected?: boolean; disabled?: boolean; players?: string; onSelect: () => void;
}) {
  return <Tile name={game.name} meta={playerRange(game)} intro={game.shortDescription} rules={rules[game.id]} selected={selected} disabled={disabled} onSelect={onSelect}>
    <GameCardFace game={game} players={players}/>
  </Tile>;
}

/** Tile of a released Unity game: runs only on this phone and has no entry in the room catalogue. */
export function UnityGameTile({ game, disabled, onSelect }: { game: typeof RELEASED_UNITY_GAMES[number]; disabled?: boolean; onSelect: () => void }) {
  return <Tile name={game.name} meta={game.note} intro={game.text} rules={game.rules} disabled={disabled} onSelect={onSelect}>
    <CardFace art={game.id} name={game.name} meta={game.note}/>
  </Tile>;
}

function Tile({ name, meta, intro, rules, selected, disabled, onSelect, children }: {
  name: string; meta: string; intro: string; rules: string; selected?: boolean; disabled?: boolean; onSelect: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  return <div className="game-tile">
    <button type="button" disabled={disabled} aria-pressed={selected} onClick={onSelect}>{children}</button>
    <button type="button" className="game-help" aria-label={`Regeln für ${name}`} aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}><span aria-hidden="true">?</span></button>
    <dialog ref={dialog} className="game-rules" aria-labelledby={heading}>
      <small>Spielregeln · {meta}</small>
      <h2 id={heading}>{name}</h2>
      <p>{intro}</p><p>{rules}</p>
      <button type="button" onClick={() => dialog.current?.close()}>Schließen</button>
    </dialog>
  </div>;
}

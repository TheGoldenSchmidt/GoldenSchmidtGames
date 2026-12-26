# Rennspiele: GoldenSchmidts Kart Adventure und GoldenSchmidts Tricky Tracks

Zwei eigenständige Rennspiele im gemeinsamen Unity-Projekt, spielbar in der App (GSG mobile, WebGL) und in der [GSG Console Edition](console-edition.md) (Windows, Gamepad). Vorbilder für Spielgefühl und Ablauf: Mario Kart und Trackmania Turbo. Namen, Figuren, Items, Fahrzeuge und Strecken sind eigene Entwürfe aus der GSG-Welt.

| | GoldenSchmidts Kart Adventure (`kart`) | GoldenSchmidts Tricky Tracks (`trickytracks`) |
| --- | --- | --- |
| Versprechen | Party-Rennen mit Chaos, Glück und Items | Zeitrennen auf die Hundertstel, ein Knopf bis zum nächsten Versuch |
| Gegner | fünf Bots, an der Konsole auch zu zweit, im Raum bis zu sechs Personen | die Uhr, vier Medaillen, Geister, im Raum bis zu sechs Personen gleichzeitig oder abwechselnd im [Versus](#versus) |
| Tempo | gemächlich, volles Feld, viel Ablenkung | sehr hoch, freie Strecke, nichts dem Zufall überlassen |
| Lenkung | verzeihend, Kart folgt der Nase | präzise, Kurvenradius wächst mit dem Quadrat des Tempos |
| Drift | Hüpfer, dann gehaltene Drift mit Funkenstufen und Turbo beim Loslassen | Bremstipp beim Lenken, echter Schwimmwinkel, enger als Grip, kostet Tempo |
| Fehler | Dreher, Aufholhilfe durch bessere Items | Zeitverlust, Neustart in unter einer Sekunde |

## Architektur

`Assets/GSG/Scripts/Runtime/Racing/` trennt Regeln und Darstellung.

- **Kern** (`Core/`, reines C# ohne UnityEngine, 100 Schritte pro Sekunde): Streckenformat, Bodenkontakt, beide Fahrmodelle, Items, Bots. Läuft ohne Editor im .NET-Test. Gleiche Eingaben ergeben dieselbe Fahrt; das ist die Grundlage für Geister, Medaillen und Online-Rennen.
- **Strecke** (`RaceTrack`): Abtastpunkte im Meterabstand mit Lage, Breite, Neigung, Belag, Banden und Abgründen. Zwei Wege erzeugen sie: eine Bausteinkette für Start-Ziel-Strecken und ein geschlossener Zug aus Bausteinen für Rundkurse. Physik, Streckenmodell, Minikarte und Bots lesen dieselben Daten.
- **Darstellung**: Streckenmodell, Kulisse, Fahrzeuge, Verfolgerkamera, Anzeige und Ton entstehen zur Laufzeit aus den Streckendaten und der Farbpalette. Für neue Strecken sind deshalb keine Modelle nötig.
- **Eingabe**: Touch in der App, Gamepad an der Konsole; beide liefern dieselbe `RaceInput`.

## Strecken

Vier feste Strecken in GoldenSchmidts Tricky Tracks, drei in GoldenSchmidts Kart Adventure und je Spiel 10.000 Zufallsstrecken nach Nummer, alle in **kurz, mittel und lang** eingeteilt ([Grenzen](rennspiele-bauteile.md#längen)); die Streckenwahl filtert danach. Bauteile, Streckendaten und Generator beschreibt [Bauteile und Strecken](rennspiele-bauteile.md). Die Wahl steht auf der Titelkarte der App bzw. auf einer eigenen Seite der Konsole; das Gerät merkt sich Strecke, Nummer und je Strecke Bestzeit und Geist.

Items in GoldenSchmidts Kart Adventure: Blasebalg (einzeln, dreifach), Goldklumpen (einzeln, dreifach), Spürhammer, Ölkanne, Amboss für den Führenden, Goldrüstung, Schmelzblitz und Glückswürfel mit sechs Ausgängen. Je weiter hinten, desto stärker die Items. Eine Übersicht aller Items mit Bild und Wirkung steht auf der Titelkarte und im Pausemenü der App, in den Raumeinstellungen und auf der Konsole unter Optionen (`KartCodex.cs`, `src/raceItems.ts`; ein Test vergleicht die Texte).

Im Zahlentest zieht der Tricky-Tracks-Drift den Kurvenradius bei 200 km/h von 68 m auf 29 m zusammen und kostet dabei Tempo. Das Kart fährt höchstens 25 m/s, mit Turbo 35 m/s. Aus dem Stand sind 95 % davon nach rund 5,5 s erreicht: Unten zieht es kräftig, oben zäh, damit Fehler Tempo kosten. Eine Rettung setzt ohne Turbo ein. Der Drift hält sich von selbst: neutral 45 m Radius, voll eingelenkt 23,5 m (volles Lenken ohne Drift 28 m), gegengelenkt 125 m; er setzt weich ein und löst sich weich. Turbo beim Loslassen ab 0,5 s Drift, stärker ab 1,5 s und 2,8 s; Funken, Flamme und Einblendung zeigen die Stufe in derselben Farbe.

## Grand Prix

Drei oder fünf Strecken hintereinander, ausgelost in der gewählten Länge und keine doppelt; der Würfel zieht andere. GoldenSchmidts Kart Adventure vergibt je Rennen 10, 7, 5, 3, 2 und 1 Punkt, bei Gleichstand steht vorn, wer im letzten Rennen besser war; im Raum teilt ihr euch den Platz. Allein gibt es in GoldenSchmidts Tricky Tracks je Strecke einen Versuch, jede Medaille bringt ein bis vier Punkte. App und Konsole nutzen `RaceCup` und `RaceChoice`, der Raum dieselben Punkte aus `shared/race.ts`.

## Versus

Zweite Spielart von GoldenSchmidts Tricky Tracks auf einer einzelnen Strecke. Es fährt immer nur eine Person, und zwar die mit der schlechtesten Zeit, bis sie jemanden überholt oder ihr Tank leer ist.

- **Tank:** reicht für vier Runden in der Zeit der Silbermedaille und leert sich nur beim Fahren. Neustart und Rückkehr zum Kontrollpunkt kosten nur die gefahrene Zeit. Ist er leer, darf die laufende Runde zu Ende gefahren werden; ist damit keine bessere Zeit mehr möglich, endet sie von selbst. Ein Neustart mit leerem Tank gibt auf und fragt deshalb nach.
- **Ende:** wenn niemand mit Sprit mehr eine schlechtere Zeit als die beste hat. Wer keine Runde schafft, steht hinten.
- **An einem Gerät:** zu zweit bis zu viert, das Handy oder der Controller geht reihum; eine Tafel nennt vor jedem Wechsel, wer dran ist.
- **Im Raum:** jedes Handy steuert nur das eigene Auto, die anderen schauen der Fahrt zu. Der Raum führt Tank, Reihenfolge und Zeiten; meldet sich ein Handy 30 s nicht (solange es noch lädt: 60 s), ist die nächste Person dran.

`Core/TrickyDuel.cs` und `shared/race.ts` rechnen dasselbe; beide Tests lesen `scripts/race-versus-cases.json`. Ansicht: `TrickyGame.Duel.cs`.

## Online auf getrennten Handys

Eigene Spiele im Raum (`kart`, `tricky-tracks`) für 2–6 Personen, einzeln oder als Grand Prix. Der Host wählt Anzahl, Länge, feste oder Zufallsstrecken und bei GoldenSchmidts Kart Adventure, ob Bots das Feld auf sechs auffüllen.

- **Jedes Handy fährt selbst.** Lenken fühlt sich ohne Verzögerung an, auch bei schlechtem Netz. Jedes Handy rechnet sein eigenes Fahrzeug und meldet rund 14-mal pro Sekunde Ort, Tempo und Zustand (`race:state`, darf verloren gehen). Ereignisse wie Items und Treffer kommen als `race:news` zuverlässig an. Ob ein Kart getroffen ist, entscheidet das Handy, das es fährt.
- **Bots** fährt ein Handy für alle. Fällt es aus, bestimmt der Raum ein anderes, das gerade meldet.
- **Der Raum entscheidet** über Strecken, gemeinsamen Start, Zielzeiten, Punkte und Weiterschalten (`shared/race.ts`). Er nimmt Meldungen nur für eigene Plätze an und Zielzeiten nur, wenn sie zur Raumuhr passen und nicht unmöglich schnell sind. Die Fahrt selbst rechnet er nicht nach: Im Freundeskreis reicht das, gegen Manipulation am eigenen Handy schützt es nicht.
- **Ablauf:** Das Rennen startet, sobald alle verbundenen Handys die Strecke gebaut haben, spätestens nach der Wartezeit mit den fertigen. Ist die erste Person im Ziel, bleiben den anderen 45 Sekunden; wer nicht ankommt, zählt nach gefahrenem Weg. Nach dem Ergebnis geht es von selbst oder per Host weiter.
- **Wiederbeitritt:** Mit dem Sitzungsschlüssel setzt das Handy an der letzten gemeldeten Stelle ein, die Uhr läuft weiter.
- **GoldenSchmidts Tricky Tracks:** Die anderen Autos sind durchsichtig und stören nicht; alle fahren gleichzeitig einen Versuch oder abwechselnd im [Versus](#versus).

Unity-Seite: `RaceGame.Online.cs`, `TrickyGame.Online.cs`, `Core/KartNet.cs`, `Core/RaceGuest.cs`; App: `src/screens/RaceGameScreen.tsx`, `src/raceStage.ts`. Ein Unity-Fenster bleibt für den ganzen Grand Prix offen.

## Etappen

| Etappe | Inhalt | Stand |
| --- | --- | --- |
| R1 Vertical Slice | Beide Spiele mit je einer Strecke, eigenem Fahrgefühl, Anzeige, Ton, Ergebnis; App und Konsole | umgesetzt und in der App für alle freigegeben |
| R2 Gerätetest | Lenkung, Drift und Bildrate auf echten Handys und am TV beurteilen, Werte nachziehen | Handy: vom Betreiber gefahren und freigegeben, Kart-Drift danach entschärft; TV mit Gamepad offen |
| R3 Bauteile und Zufallsstrecken | 13 Bauteile und drei feste Strecken je Spiel; Zufallsgenerator, der nur Probe gefahrene Strecken herausgibt ([Regeln](rennspiele-bauteile.md#zufallsstrecken)); Streckenwahl in App und Konsole | umgesetzt; geprüft im .NET-Test, im Editor und im WebGL-Build per Touch-Emulation |
| R4 Längen und Grand Prix | Kurz, mittel und lang für alle Strecken, vierte Tricky-Strecke, Grand Prix in App und Konsole | umgesetzt; geprüft im .NET-Test und im Editor |
| R5 Online | Beide Spiele im Raum auf getrennten Handys, einzeln oder als Grand Prix | umgesetzt; geprüft mit drei simulierten Handys samt Verzögerung und mit zwei Browser-Handys; echte Handys offen |
| R6 Inhalte | Schwierigkeitsstufen, Strecken-Serien mit Medaillenkonto, Geister teilen, Fahrzeugwahl | offen |
| R7 Versus | Abwechselnd mit Tank, an einem Gerät und im Raum ([Regeln](#versus)) | umgesetzt; Regeln im .NET-, Regel- und Raumtest geprüft, Fahrt auf echten Geräten offen |


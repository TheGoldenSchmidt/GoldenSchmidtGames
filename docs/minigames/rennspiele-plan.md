# Rennspiele: Kart Adventure und Tricky Tracks

Zwei eigenständige Rennspiele im gemeinsamen Unity-Projekt, spielbar in der App (GSG mobile, WebGL) und in der [GSG Console Edition](console-edition.md) (Windows, Gamepad). Vorbilder für Spielgefühl und Ablauf: Mario Kart und Trackmania Turbo. Namen, Figuren, Items, Fahrzeuge und Strecken sind eigene Entwürfe aus der GSG-Welt.

| | GoldenSchmidts Kart Adventure (`kart`) | GoldenSchmidts Tricky Tracks (`trickytracks`) |
| --- | --- | --- |
| Versprechen | Party-Rennen mit Chaos, Glück und Items | Zeitrennen auf die Hundertstel, ein Knopf bis zum nächsten Versuch |
| Gegner | fünf Bots, an der Konsole auch zu zweit | die Uhr, vier Medaillen, Geister |
| Tempo | gemächlich, volles Feld, viel Ablenkung | sehr hoch, freie Strecke, nichts dem Zufall überlassen |
| Lenkung | verzeihend, Kart folgt der Nase | präzise, Kurvenradius wächst mit dem Quadrat des Tempos |
| Drift | Hüpfer, dann gehaltene Drift mit Funkenstufen und Turbo beim Loslassen | Bremstipp beim Lenken, echter Schwimmwinkel, enger als Grip, kostet Tempo |
| Fehler | Dreher, Aufholhilfe durch bessere Items | Zeitverlust, Neustart in unter einer Sekunde |

## Architektur

`Assets/GSG/Scripts/Runtime/Racing/` trennt Regeln und Darstellung.

- **Kern** (`Core/`, reines C# ohne UnityEngine, 100 Schritte pro Sekunde): Streckenformat, Bodenkontakt, beide Fahrmodelle, Items, Bots. Läuft ohne Editor im .NET-Test. Gleiche Eingaben ergeben dieselbe Fahrt; das ist die Grundlage für Geister, Medaillen und später Online-Rennen.
- **Strecke** (`RaceTrack`): Abtastpunkte im Meterabstand mit Lage, Breite, Neigung, Belag, Banden und Abgründen. Zwei Wege erzeugen sie: eine Bausteinkette für Start-Ziel-Strecken und ein geschlossener Zug aus Stützpunkten für Rundkurse. Physik, Streckenmodell, Minikarte und Bots lesen dieselben Daten.
- **Darstellung**: Streckenmodell, Kulisse, Fahrzeuge, Verfolgerkamera, Anzeige und Ton entstehen zur Laufzeit aus den Streckendaten und der Farbpalette. Für neue Strecken sind deshalb keine Modelle nötig.
- **Eingabe**: Touch in der App, Gamepad an der Konsole; beide liefern dieselbe `RaceInput`.

## Stand der Strecken

- **Goldschmiede-Eiland** (Kart Adventure): Rundkurs über rund 1.070 m, drei Runden in etwa zwei Minuten. Brücke über die eigene Strecke, Vulkanhang, fallende Schmiedehämmer, Turbofelder und Rampen. Items: Blasebalg (einzeln, dreifach), Goldklumpen (einzeln, dreifach), Spürhammer, Ölkanne, Amboss für den Führenden, Goldrüstung, Schmelzblitz und Glückswürfel mit sechs Ausgängen. Je weiter hinten, desto stärker die Items.
- **Goldene Schlucht** (Tricky Tracks): Start-Ziel-Strecke über rund 2.300 m mit Looping, Steilwand, Tunnel, Sprüngen und Kontrollpunkten. Der Testfahrer braucht 35,1 s. Medaillen: Bronze 48,5 s, Silber 40,4 s, Gold 36,9 s, Schmidt 34,6 s.

Im Zahlentest zieht der Tricky-Tracks-Drift den Kurvenradius bei 200 km/h von 68 m auf 29 m zusammen und kostet dabei Tempo. Das Kart fährt höchstens 24 m/s, mit Turbo 34 m/s, und hält den Drift von selbst.

## Etappen

| Etappe | Inhalt | Stand |
| --- | --- | --- |
| R1 Vertical Slice | Beide Spiele mit je einer Strecke, eigenem Fahrgefühl, Anzeige, Ton, Ergebnis; App-Testbereich und Konsole | umgesetzt; geprüft im .NET-Test, im Editor und im WebGL-Build per Touch-Emulation, nicht auf echten Geräten |
| R2 Gerätetest | Lenkung, Drift und Bildrate auf echten Handys und am TV beurteilen, Werte nachziehen | offen |
| R3 Zufallsstrecken | Startwert erzeugt Bausteinkette bzw. Stützpunktring; Annahme nur, wenn der Testfahrer ankommt, nichts sich überschneidet und die Zeit im Zielbereich liegt | offen |
| R4 Inhalte | Weitere Kulissen, Schwierigkeitsstufen, Strecken-Serien mit Medaillenkonto, Grand Prix über mehrere Strecken, Fahrzeugwahl | offen |
| R5 Gemeinsam | Tricky Tracks: Streckencode und Geister teilen, abwechselnd an einem Gerät. Kart: Räume auf getrennten Handys (braucht Absprache zu `shared/roomCore.ts`) | offen |


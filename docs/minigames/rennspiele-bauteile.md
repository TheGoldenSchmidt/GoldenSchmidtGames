# Rennspiele: Bauteile und Strecken

Bauteile beider [Rennspiele](rennspiele-plan.md), ihr Einsatz auf den festen Strecken und der Zufallsgenerator. Namen und Reihenfolge im Spiel kommen aus `TrackKit` (`Racing/Core/TrackKit.cs`); die Titelkarte und die Streckenwahl der Konsole zeigen sie an.

## GoldenSchmidts Tricky Tracks

Bauteile wirken immer gleich und auf die Hundertstel vorhersehbar.

| Bauteil | Wirkung | Goldene Schlucht | Neonnacht | Frostgrat | Titanenlauf |
| --- | --- | :-: | :-: | :-: | :-: |
| Schub | Harter, kurzer Tritt nach vorn (0,7 s) | ● | ● | ● | ● |
| Superschub | Stärker und länger (1 s), trägt durch Looping und weite Sprünge | ● | ● | ● | ● |
| Motor aus | Kein Gas, bis die Strecke den Motor wieder einschaltet; führt immer bergab | | | ● | ● |
| Cockpitsicht (POV) | Kamera springt hinter das Lenkrad | | ● | | |
| Zeitlupe | Weiter Sprung in halber Geschwindigkeit; die Rennuhr zählt Fahrzeit und bleibt fair | | ● | | |
| Looping | Mit Tempo einmal über Kopf | ● | ● | | ● |
| Korkenzieher | Die Straße dreht sich um ihre Längsachse | | ● | | ● |
| Magnetbahn | Hält das Auto an der Decke | | ● | | ● |
| Steilwand | Volles Tempo durch die schräge Kurve | ● | ● | | ● |
| Schanze | Rampe, Loch, Landung; zu langsam heißt Sturz | ● | ● | ● | ● |
| Bodenwellen | Kuppen heben die Räder ab, in der Luft lenkt das Auto nicht | ● | | ● | ● |
| Eis | 40 % Grip, breite Straße zum Rutschen | | | ● | |
| Schotter | 62 % Grip, das Heck kommt von selbst | ● | | | ● |

## GoldenSchmidts Kart Adventure

Bauteile bringen Glück, Chaos und Aufholchancen; niemand bleibt daran hängen.

| Bauteil | Wirkung | Goldschmiede-Eiland | Himmelswerft | Goldgräberstollen |
| --- | --- | :-: | :-: | :-: |
| Turboplatte | Weicher, längerer Schub; trägt auch durchs Gras | ● | ● | ● |
| Glücksfeld | Rad wechselt zwischen Turbo, Münzen, Item und Niete; es zählt, was beim Überfahren zu sehen ist | | ● | ● |
| Sprungschanze | „Drift“ in der Luft gibt einen Trick, die Landung einen Turbo | ● | ● | ● |
| Trommeln | Schleudern über das Loch, Trick inklusive | | ● | |
| Fasskanone | Schießt das Kart in hohem Bogen weiter, unterwegs unverwundbar | | ● | |
| Gleitschirm | Segeln, dabei lenken und Münzen aus der Luft holen | | ● | |
| Magnetbahn | Rempeln lädt beide Karts auf, statt sie zu bremsen | | ● | |
| Looping | Auf der Magnetbahn über Kopf | | ● | |
| Korkenzieher | Auf der Magnetbahn einmal um die eigene Achse | | ● | |
| Förderbänder | Eines schiebt, eines bremst und trägt die Münzen | | | ● |
| Schmiedehämmer | Schlagen im Takt auf die Straße und plätten das Kart | ● | | ● |
| Rollfässer | Rollen quer über die Bahn | | | ● |
| Weggabelung | Eine Seite Münzen, die andere Turbo | | | ● |

## Feste Strecken

| Strecke | Welt | Einteilung | Länge | Zeit |
| --- | --- | --- | --- | --- |
| Goldene Schlucht | Canyon | mittel | 2,3 km | Testfahrer 35,1 s; Bronze 48,5, Silber 40,4, Gold 36,9, Schmidt 34,6 |
| Neonnacht | Großstadt bei Nacht | kurz | 1,9 km | Testfahrer 26,9 s; Bronze 37,2, Silber 31,0, Gold 28,3, Schmidt 26,6 |
| Frostgrat | Verschneites Hochgebirge | mittel | 2,1 km | Testfahrer 32,9 s; Bronze 45,5, Silber 37,9, Gold 34,6, Schmidt 32,5 |
| Titanenlauf | Canyon | lang | 3,4 km | Testfahrer 50,2 s; Bronze 69,3, Silber 57,8, Gold 52,8, Schmidt 49,5 |
| Goldschmiede-Eiland | Vulkaninsel mit Schmiede | kurz | 1,1 km, 2 Runden | Bot-Sieger rund 1:20 |
| Himmelswerft | Werft über den Wolken | mittel | 1,7 km, 2 Runden | Bot-Sieger rund 1:55 |
| Goldgräberstollen | Wüste mit Goldmine | lang | 1,4 km, 3 Runden | Bot-Sieger rund 2:46 |

## Längen

Die Einteilung folgt der Fahrzeit, nicht den Metern (`TrackCheck.TrickyTime`, `KartTime`); langsamere Fahrten brauchen bis zu einem Drittel mehr.

| | kurz | mittel | lang |
| --- | --- | --- | --- |
| GoldenSchmidts Tricky Tracks, schneller Testfahrer | 15–28 s | 28–45 s | 45–85 s |
| GoldenSchmidts Kart Adventure, schnellster Bot über alle Runden | 50–95 s | 95–138 s | 138–215 s |
| Nummern der Zufallsstrecken | 0–2999 | 3000–6999 | 7000–9999 |

`shared/raceTracks.ts` führt Namen, Längen und Nummernbereiche für den Raum; der .NET-Test vergleicht beide Fassungen.

## Zufallsstrecken

Letzte Karte der Streckenwahl. Der Würfel zieht eine Nummer von 0 bis 9999 in der gewählten Länge, oder ihr gebt eine ein. Gleiche Nummer heißt gleiche Strecke, in der App und an der Konsole. Name, Welt, Bauteile und Verlauf folgen aus der Nummer.

**Immer spielbar:** `TrackGenerator` setzt Bauteile aneinander, nimmt zurück, was keinen Platz findet, und schließt Kart-Strecken zum Rundkurs. Danach entscheidet `TrackCheck`, der die Strecke wirklich fährt:

- keine Überschneidung, keine zu enge Kurve, Kontrollpunkte auf der Straße, „Motor aus“ nur bergab;
- GoldenSchmidts Tricky Tracks: Ein schneller und ein vorsichtiger Testfahrer kommen ohne Sturz an und in der Zeit ihrer Länge. Von jedem Kontrollpunkt ist der nächste aus dem Neustart erreichbar.
- GoldenSchmidts Kart Adventure: Sechs Bots beenden das Rennen in der Zeit seiner Länge, keiner stürzt wiederholt. Auch ein Kart, das nur Gas gibt und nie lenkt, kommt herum.

Fällt ein Versuch durch, folgt der nächste mit neuem Zufall. Alle 10.000 Nummern je Spiel sind vorab gefahren, zusätzlich mit einem unsicheren Anfänger (GoldenSchmidts Tricky Tracks) und einem ganzen Rennen mit Items (GoldenSchmidts Kart Adventure). `TrackTable.g.cs` hält je Nummer den bestandenen Versuch und ein Prüfzeichen der Form fest. Deshalb lädt eine Strecke ohne Probefahrt, und jedes Gerät baut dieselbe. Stimmt das Prüfzeichen nicht, fährt das Gerät selbst Probe; als letzte Sicherung dient eine feste Strecke.

**Nach Änderungen an Generator, Bauteilen, Fahrphysik oder Bots die Tabelle neu schreiben**, sonst schlägt der Test fehl (Dauer rund 20 Minuten auf vier Kernen):

```sh
dotnet run -c Release --project scripts/unity-race-sim-test --artifacts-path .artifacts/unity-race-sim-test -- table unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Racing/Core/TrackTable.g.cs
```

## Neues Bauteil ergänzen

1. `Part` und bei Bedarf `Effect` in `RaceTrack.cs`, Name und Hinweis in `TrackKit.cs`.
2. Wirkung in `TrickySim.cs` bzw. `KartSim.cs`; Bots und Testfahrer müssen damit umgehen (`KartBots.cs`, `TrickyDriver`).
3. Baustein in `TrackGenerator.cs` (GoldenSchmidts Tricky Tracks) bzw. `KartPieces.cs` (GoldenSchmidts Kart Adventure), Darstellung in `TrackParts.cs`, `TrickyGame.Worlds.cs` oder `KartGame.Parts.cs`.
4. Neue feste Strecken auch in `shared/raceTracks.ts` eintragen.
5. Prüfung in `scripts/unity-race-sim-test/Program.cs`, dann Tabelle neu schreiben. Der Test verlangt, dass jedes Bauteil auf einer festen Strecke und bei den Zufallsstrecken vorkommt.

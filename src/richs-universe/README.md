# Rich’s Universe

Lokale Spielwiese für Rich. Die Stein-Tafel unter den Spielmodi öffnet die Experimentliste.

## Bereich und Grenzen

- `experiments/<id>/`: freie Spielidee, Gestaltung und Ablauf, auch unfertig. Hier dürfen Experimente von den Designregeln abweichen.
- `experiments.ts`, `RichsUniverseScreen.tsx`, `richsUniverse.css`: gemeinsame Registrierung und Untermenü; Zugang/Untermenü folgen den [Designregeln](../../designregeln.md).
- Änderungen außerhalb dieses Bereichs vorher absprechen. [AGENTS.md](../../AGENTS.md) gilt auch hier.
- Experiment-CSS mit `.ru-<id>` kapseln, keine ungeschützten globalen Selektoren. Smartphone-Touch und reduzierte Bewegung berücksichtigen.
- Keine extern geladenen Schriften, Skripte oder Bilder; offline und ohne laufende Kosten nutzbar halten.

## Experiment hinzufügen

1. `experiments/hallo-universum/` kopieren, Ordner/ID eindeutig benennen.
2. Komponente mit `profile` und `onExit` gemäß `ExperimentProps` in [experiments.ts](experiments.ts) implementieren.
3. In `EXPERIMENTS` registrieren:

```ts
{
  id: "sternenjagd",
  title: "Sternenjagd",
  detail: "Fange so viele Sterne wie möglich",
  component: lazy(() => import("./experiments/sternenjagd/Sternenjagd"))
}
```

Lazy Loading lädt ein Experiment beim Öffnen. Die Fehlergrenze fängt Renderfehler ab; sie ersetzt keine Fehlerbehandlung für Ereignisse/Async-Code. Beim Entfernen der Vorlage Registrierung und zugehörigen Browserfall anpassen; leere Listen haben einen Leerhinweis.

## Prüfen

Node.js ≥22:

```bash
npm ci
npm run dev
npm run build
npm run test:screens
npm run test:browser -- tests/browser/richs-universe.spec.ts
```

Einmalig Chromium mit `npx playwright install chromium` installieren. Entwicklung: `http://localhost:5173`, am Handy über die Netzwerkadresse. Produktionsbuild vor Playwright; der Test prüft Zugang und Vorlage auf Smartphone-Größe. Eigene Mechaniken zusätzlich passend prüfen.

## Zusammenarbeit über Git

Persönliche Aufgabenbranches folgen dem Muster `rich/<thema>`, Agentenbranches den [zentralen Regeln](../../AGENTS.md#zusammenarbeit-und-auslieferung). Vom aktuellen `origin/main` starten, vor dem PR aktualisieren und prüfen. Liegen alle Dateiänderungen unter `src/richs-universe/` und ist die schnelle CI für den aktuellen PR-Stand grün, darf Rich selbst nach `main` mergen. Sobald der PR auch Dateien außerhalb dieses Ordners ändert, braucht der Merge die Freigabe von TheGoldenSchmidt.

Ein reguläres Online-Spiel gemeinsam planen: Regeln nach `shared/`, Einbindung über `shared/roomCore.ts`, Darstellung in `src/`. Experimente selbst laufen nur lokal.

## Die Lichtung

Spielbarer Prototyp für zwei Personen auf einem Smartphone oder
für eine Person gegen einen Bot (Leicht, Mittel oder Schwer). Stufen 1–3
lassen sich im Spiel auswählen. Beim Wechsel beginnt eine neue Partie. Stufe 1 beginnt
mit 16 Hasen pro Seite. Zwei gespiegelte Dreiecke mit je sechs Reihen umgeben
das Zentrum. Die fünf Zugänge pro Seite sind für Sprünge paarweise gerade
gegenüber verbunden und gestrichelt markiert. Links und rechts verbinden je
drei weitere gestrichelte Linien die beiden Hälften für direkte Züge und
Sprünge ab Stufe 1. Seitlich-vorwärts und vorwärts-seitlich sind als
Sprünge erlaubt. Ein besetztes Zentrum kann nach drei gegnerischen Zügen
zum Sieg führen. Wenn es keine legalen Züge gibt, wird gepasst. Zweimal
aufeinanderfolgendes Passen bei leerem Zentrum ergibt ein Unentschieden.

Stufe 2 erlaubt Hasen seitliche Schritte zur Reihenmitte und schützt den
mittleren Hasen eines gleichfarbigen Dreiergespanns vor gegnerischen Sprüngen.
Stufe 3 ergänzt Hirsche, Affen und Doppelsprünge. Hirsche können seitlich oder
diagonal vorwärts bis zum letzten freien Feld vor Hindernis oder Brettrand laufen,
auch über die Spielfeldmitte hinweg. Zum Testen sperren Hirsche
bei vier bis sechs Feldern Abstand dazwischen. Affen hangeln vorwärts oder
seitlich, mit höchstens einer Lücke und ohne zu schlagen.

## Das Reihen Spiel

Lokales Pass-and-play-Spiel für zwei Personen auf einem Gerät. Beide verteilen ihre 13 Figuren verdeckt auf drei Linien mit höchstens 10 Figuren pro Linie. Danach werden die Linien nacheinander enthüllt. Gleich viele Figuren schlagen sich gegenseitig; bei einem Überschuss bleiben nur die Figuren der stärkeren Seite übrig, die damit die Linie gewinnt. Bei Gleichstand auf der Linie gewinnt niemand. Wer mehr Linien gewinnt, gewinnt die Partie; ein Gesamtgleichstand wird mit Schere, Stein, Papier entschieden.

Stufe 2 spielt zwei getrennte Durchgänge. Jede Person teilt ihre 13 Figuren auf beide Durchgänge auf und verteilt den ersten Anteil auf die drei Linien. Nach dem ersten Durchgang wird das Brett zurückgesetzt; die übrigen Figuren werden für den zweiten Durchgang verteilt. Die gewonnenen Linien beider Durchgänge zählen zusammen. Bei erneutem Gleichstand entscheidet Schere, Stein, Papier.

Gegen den Bot spielt eine Person allein. Der Bot verteilt seine Figuren zufällig, besetzt aber in jedem Durchgang mindestens zwei Linien. In Stufe 2 wählt er auch zufällig, wie viele Figuren er für den ersten Durchgang einsetzt.

Das Burgfeld zeigt die verdeckte Aufstellung von oben. Beim Enthüllen wechselt die Ansicht zur bronzenen Burg. Auf jedem Weg treffen die Ritter paarweise aufeinander. Bei reduzierter Bewegung erscheint das Ergebnis sofort.

**Online auf zwei Handys:** Unter „Online spielen“ → „Raum erstellen“ steht Das Reihen Spiel als reguläres Spiel für genau zwei Personen; der Host wählt in der Lobby Stufe 1 oder 2. Beide stellen gleichzeitig auf dem eigenen Handy auf, ohne Weitergeben. Danach darf jede Person die nächste Linie enthüllen; beide Handys zeigen dasselbe, und die eigene Seite steht jeweils als Bronze vorne. Bei Gleichstand wählen beide geheim Schere, Stein, Papier. Regeln und Sichtschutz: [`shared/reihenSpiel.ts`](../../shared/reihenSpiel.ts), Ansicht: [`ReihenSpielGameScreen.tsx`](../screens/ReihenSpielGameScreen.tsx). Die Online-Fassung verwendet `Burgfeld.tsx`, `dasReihenSpiel.css` und `burg.webp` aus diesem Ordner; Änderungen daran wirken auch online. Dann zusätzlich `npm run test:screens` und `npm run test:browser -- tests/browser/reihen-spiel.spec.ts` ausführen.

## Letzter Stich

Zwei bis neun Plätze an einem Gerät, freie Plätze übernehmen Bots. Drillinge, Vierlinge und Asspaare kommen aus dem Spiel. Die höchste übrige Auslage nimmt die verbleibenden Karten auf. Sind alle Auslagen entfernt, eröffnet die höchste gespielte Kombination. Ab Ende der siebten Runde gewinnt eine leere Hand. Bei mehreren leeren Händen zählt die umgekehrte Ausspielreihenfolge. Die vollständigen Regeln stehen im Spiel unter „?“.

## Die Fünf Wege

Der Übungsplatz erklärt zuerst das Standardset und die Reserve, begleitet eine Partie und bietet anschließend die Figurenschule an. Der Springer ist eine optionale Spezialfigur mit 2 Clashpunkten. Beim Abschluss des Taktikzugs kann er zusätzlich auf ein freies eigenes Feld im direkt benachbarten, noch ungewerteten Weg springen. Getroffene Figuren bleiben als rote Markierungen mit Pfeil oder Messer sichtbar und zählen als leere Felder.

Lokales Strategiespiel gegen den Bot oder zu zweit auf einem Gerät. Im Zweipersonenmodus verdeckt ein Übergabebildschirm beide Aufstellungen und Taktikzüge. Beide Armeen besetzen fünf Wege mit je sechs Rittern, drei adligen Rittern (je zwei Clashpunkte), Spion, Späher, zwei Attrappen und vier verschiedenen Spezialfiguren. Die eigenen Prioritäten bestimmen die Siegespunkte der Wege. Best of 1, 3 oder 5 endet mit dem ersten, zweiten oder dritten Partiesieg einer Seite. Unentschiedene Partien zählen für keine Seite.

Der Bot vergleicht vor jeder Partie mehrere Spezialsets und Aufstellungen anhand simulierter Clashes. In der Taktikpause schätzt er verdeckte Figuren anhand der sichtbaren Aufstellung. Er vergleicht Abwarten, Einzelzüge und legale Folgen aus zwei Bewegungen. Bei gleichem erwarteten Punktevorsprung spart er Bewegungen. Anschließend prüft er den Prioritätentausch. Regelgrundlage ist dieselbe Clash-Wertung wie im Spiel.


Vor der Aufstellung stehen das voreingestellte Set (Bannerträger, Bogenschütze, Beschützer, Armbrustschütze) und ein individuelles Set zur Wahl. Die zwei Attrappen erscheinen gegnerischen Spielern bis zum Ende der Taktikpause als Ritter bzw. adliger Ritter. Beim Clash erscheinen sie als Vogel mit null Punkten. Zur Wahl stehen Bannerträger, Bogenschütze, Armbrustschütze, Beschützer, Hauptmann, Attentäter und Fahnenträger (jede Spezialfigur höchstens einmal). Ab der zweiten Partie dürfen höchstens zwei Spezialfiguren der letzten Aufstellung ersetzt werden, unabhängig von Verlusten. Sind alle zehn Felder eines Weges offen, werden Schutz und Boni angewendet, alle Angriffsziele gemeinsam bestimmt und Treffer gleichzeitig entfernt. Überlebende werden neu gewertet. Spion und Späher reagieren unmittelbar. Der Raum speichert online die einmal bestimmte Zielwahl und die Treffer je Aufdeckschritt.

Die Feldkarte zeigt Bronze links und Schiefer rechts. Die Zahlen an den Wegen ändern in der Planung die eigenen Prioritäten. Auf schmalen Bildschirmen lassen sich beide Seiten einzeln vergrößern. Schraffierte Felder sind verdeckt, ein Haken kennzeichnet aufgedeckte Felder.

Die drei vorderen Felder öffnen automatisch von Weg I bis V. In der anschließenden Taktikpause darf jede Seite bis zu zwei eigene verdeckte Figuren bewegen und einmal zwei Wegprioritäten tauschen. Ein besetztes Zielfeld löst einen Platztausch aus. Jede bewegte Figur und ihr Herkunftsweg sind für weitere Bewegungen verbraucht. Nach beiden Taktikzügen öffnen die hinteren Felder ebenfalls von I bis V. Die Auswertung zeigt die Siegespunkte und Prioritäten direkt je Weg. Antippen öffnet die Clashpunkte.

**Online auf zwei Handys:** Unter „Online spielen“ → „Raum erstellen“ steht Die Fünf Wege als reguläres Spiel für genau zwei Personen; der Host wählt in der Lobby Best of 1, 3 oder 5. Beide stellen gleichzeitig auf dem eigenen Handy auf. Sobald beide bestätigt haben, spielt jedes Handy das Aufdecken der vorderen Felder Weg für Weg ab (überspringbar). In der Taktikpause ziehen beide gleichzeitig; Bewegungen und Prioritätentausch sieht die Gegenseite erst in der Auswertung. Nach beiden Taktikzügen folgen die hinteren Felder und die Clash-Auswertung. Die Feldkarte stellt die eigene Seite beim Aufstellen und in der Taktikpause zuerst im Detail dar.

Regeln, Wertung und Sichtschutz liegen in [`shared/fuenfWege.ts`](../../shared/fuenfWege.ts); `game.ts` übernimmt sie und ergänzt nur Rundenstart und Bot. Regeländerungen dort wirken lokal und online gleichzeitig und brauchen als Änderung außerhalb dieses Ordners die Freigabe von TheGoldenSchmidt. Die Online-Ansicht [`FuenfWegeGameScreen.tsx`](../screens/FuenfWegeGameScreen.tsx) verwendet `Feldkarte.tsx`, `ClashAuswertung.tsx`, `feldkarte.css`, `auswertung.css` und die Drucke aus diesem Ordner; die optionalen Angaben `names`, `locked` und `initialDetail` bzw. `title` und `children` dienen nur ihr. Nach Änderungen daran zusätzlich `npx tsx --test src/richs-universe/experiments/die-fuenf-wege/game.test.ts`, `npm run test:rules`, `npm run test:screens` und `npm run test:browser -- tests/browser/fuenf-wege.spec.ts` ausführen.

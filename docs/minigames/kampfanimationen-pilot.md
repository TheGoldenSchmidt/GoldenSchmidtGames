# Kampfanimationen-Pilot

**Im Spiel seit dem gemeinsamen Unity-Build U2d.** Super Schulterkampf nutzt die Auswahl auch in der Webansicht. Golden Kombat verwendet sie in Unity. Zwei Stufen mit je 21 Clips für beide Skelettfamilien:
- **Stufe 1:** Angriffe, Deckung und Treffer, dazu zwei Kombos.
- **[Stufe 2](#stufe-2-bewegung-abwehr-reaktionen):** Bewegung, tiefe Abwehr, Tritte, Aufladen, Plattformangriffe, Niederschlag und Rundenende, dazu zwei Folgen.

**[Stufe 3](#stufe-3-bisher-geliehene-züge)** (7 Clips, seit U4a im Spiel): Züge, für die beide Spiele vorher einen fremden Clip abspielten.

**[Stufe 4](#stufe-4-zweite-fassungen-spezialattacke-und-fatality)** (6 Clips): zweite Fassungen von drei Clips aus Stufe 1, die Stufe 5 ins Spiel übernimmt, dazu Spezialattacke und Fatality der Goldenen Garde in Golden Kombat.

**[Stufe 5](#stufe-5-haltung-schläge-und-würfe-des-spiels)** (12 Clips): die Fassung, die das Spiel lädt, mit neuer Kampfhaltung, sauberen Schlägen und Würfen mit gemeinsamem Griff. **[The Hot Mili](#the-hot-mili-eigene-haltung-und-schläge)** hat alle Kampfclips in eigener Haltung, 18 davon als eigene Bewegungen. Beides läuft im Web und in Unity. Ihre [Feuereffekte, die Giftwolke und ihre Fatality](#feuer-giftwolke-und-fatality) zeigen die Vorschau und Golden Kombat im Web, Unity noch nicht.

**[Stufe 6](#stufe-6-spezialangriffe-von-golden-kombat)** (8 Clips, abgenommen und in Unity im Spiel): eigene Bewegungen und Effekte für die Spezialangriffe und die Schritte per Doppeltipp von Golden Kombat.

**[Stufe 7](#stufe-7-sichelmond)** (1 Clip, abgenommen und in Web und Unity im Spiel): eigene Bewegung für den Sichelmond des Schattenklans.

**[Stufe 8](#stufe-8-spezialangriffe-mit-bisher-geliehener-bewegung)** (9 Clips, abgenommen und in Web und Unity im Spiel): eigene Bewegungen für die acht Spezialangriffe von Golden Kombat, die sich ihre vorher liehen, zwei davon nur für die Flammenteufel.

**[Stufe 9](#stufe-9-galgen-und-goldene-statue)** (4 Clips, abgenommen und in Web und Unity im Spiel): zwei neu inszenierte Fatalities, der Galgen für den Schattenklan und die Goldene Statue mit flüssigem Gold für die Goldene Garde.

Die bisherigen [Webpakete](kampfanimationen.md) bleiben als Vergleich erhalten. Die Spielansichten verwenden gemeinsame Kampfpakete.

**Abnahme:** TheGoldenSchmidt hat Stufe 1, 2, 3, 6, 7, 8 und 9 zur Übernahme ins Spiel freigegeben und Stufe 5, Milis Clips sowie die Regeln für Meteorhammer und Fatality fürs Spiel beauftragt; einzelne Clips können danach nachgearbeitet werden ([B10](kampfsystem-plan.md#52-während-der-prototypentwicklung)). Die Arbeitsweise für Änderungen und weitere Clips beschreibt der Projekt-Skill [combat-animation](../../.agents/skills/combat-animation/SKILL.md).

## Vorschau öffnen

Entwickleransicht: **Schatztruhe → Figurengalerie → Figur mit Kampfpaket → Animationen → Kampf-Pilot öffnen**. Die Kampfpakete laden erst dort.

Die Ansicht ordnet nach Themen, nicht nach Stufen: *Garde*, *Schatten*, *Schläge*, *Tritte*, *Luft*, *Kombos*, *Würfe*, *Bewegung*, *Abwehr* und *Treffer*. Jede Animation steht genau einmal in der Liste und öffnet mit der Fassung, die das Spiel abspielt, oder mit der neuen, die auf Abnahme wartet. Die Stufen unten beschreiben, wann eine Fassung entstand. Die Ordnung steht in [pilotThemes.ts](../../src/figures/pilotThemes.ts): Ein neuer Clip braucht dort einen Platz, eine neue Stufe eine Zeile in `SOURCES`. Wartet sie auf Abnahme, bekommt sie `version: "neu"` und `waiting: true`.

Bühne und Wiedergabe bleiben immer sichtbar. Die Pfeile auf der Bühne blättern durch alle Animationen, auch über Themen hinweg und aus jedem Reiter. Darunter liegen fünf Reiter:

- **Auswahl:** oben die zehn Themen, bei The Hot Mili darüber *Flammen*, darunter ihre Animationen. Vergebene Noten stehen auf der Kachel.
- **Fassung:** *Im Spiel* oder *Neu* (wartet auf Abnahme), *Zweite Fassung* (Stufe 4), *Codex*, *Erste Fassung* (Stufen 1 bis 3) und *Vorher* (der Clip vor dem Pilot), soweit vorhanden. Ein Paket lädt erst, wenn seine Fassung gewählt ist. *Daneben zeigen* stellt eine zweite Fassung dazu: die ältere oben oder links, mit derselben Figur, Kamera und demselben Tempo. Marken, Effekte und Gegner gehören zur neueren. *Gleicher Start* zeigt die echten Dauern, *Gleiche Phase* streckt die ältere auf die Dauer der neueren. Der Vergleich bleibt beim Blättern an. Eine Folge läuft ganz in der gewählten Fassung, auch das Ziel; die Szenen der Stufe 9 zeigt die Vorschau nur nacheinander mit der früheren.
- **Figur:** alle Skelettfiguren mit Kampfpaket, die [Schmiede-Figuren](figuren-rigged.md#schmiede-figuren), die erst beim Antippen laden, und The Hot Mili. Zur Fatality, zu den Würfen und zu Milis Attacken mit Gegner wählt *Gegner* die zweite Figur. Mili zeigt dieselben Themen aus ihrem eigenen Paket, mit eigenen Namen und Folgen, ihrem [Feuer](#feuer-giftwolke-und-fatality) und in einer Fassung; nur Flammenhaken und Sternschnuppe zeigen auch die geliehene. *Flammen* sammelt die Spezialangriffe, den Meteorschlag und die Fatality ihrer Fraktion, noch ohne die Ulti; der Glutwurf ersetzt bei ihr den Wurf nach vorn zu zweit.
- **Ansicht:** Kamera von der Seite (Spielperspektive), Gegenseite, schräg oder vorne. Ein- und ausschalten lassen sich der Gegner in Kombos und Spezialangriffen, die [Effekte](#effekte-der-spezialangriffe), die Marken samt Phasenanzeige, das Bodenraster, [Feste Körper](#feste-körper) und die Schleife. Kamerawackeln und Trefferstopp gibt es bewusst nicht; bei den Szenen der Stufe 9 fährt die Kamera mit, damit Galgen, Schlag und Endbild ins Bild passen.
- **Bewerten:** je Fassung eine Note von 1 bis 5 und eine Anmerkung, dazu die Daten der Animation. Beides wird nur auf dem Gerät gespeichert, unter denselben Schlüsseln wie zur Zeit der Stufen. *Bewertungen kopieren* legt alle vergebenen Noten als eine Markdown-Tabelle in die Zwischenablage, mit Fassung und Tempo bei der Vergabe.

Die Wiedergabe kann Pause, Neustart, eine Zeitleiste in ganzen Bildern, ein Bild vor oder zurück sowie 1×, 80 % und ¼×.

Lokal: `npm ci`, `npm run build`, dann den Server mit einem eigenen `GSG_ADMIN_INVITE` starten (siehe [Deployment](../../DEPLOYMENT.md#einrichtung-durch-den-betreiber)) und mit dem Betreiberkonto anmelden.

## Codex-Varianten beider Stufen

Neun Angriffe der ersten und acht Bewegungen der zweiten Stufe haben eine Codex-Fassung. Wo Stufe 5 sie nicht ersetzt, ist sie die Fassung *Im Spiel*; sonst steht sie als *Codex* zur Wahl. Folgen mit Codex-Schritten nehmen die übrigen Schritte aus dem Pilot.

- Für die Tempofrage zuerst **Gleicher Start** bei **1×** ansehen. Danach bei **80 %** wiederholen. Die Wiedergabe dauert dann ein Viertel länger. **Gleiche Phase** gleicht die Gesamtdauern an, um die Posen zu vergleichen. Die Kontaktzeitpunkte können trotzdem auseinanderliegen.
- Stehen zwei Fassungen nebeneinander, wählt **Bewerten** oben, welche die Note bekommt.

### Vergleich der Bewegungen

Angaben in Millisekunden ab Bild 0 bei 1×. Die Marke meint den Treffer, soweit keine andere angegeben ist. Die Noten sind eine Einschätzung der **Pilotfassung** durch Codex. Der Viewer gibt sie nicht vor. Die restlichen 13 Clips der zweiten Stufe erhielten jeweils eine 4. Die Auswahl der ersten Stufe dient dem Kraftvergleich vom Jab bis zum Rundtritt.

| Stufe | Clip | Pilotnote | Dauer Pilot → Codex | Marke Pilot → Codex | Beobachtung und Ansatz der Variante |
| --- | --- | ---: | ---: | --- | --- |
| 2 | `roll` | 3 | 433 → 533 | Aufsetzen 333 → 400 | Die Beine öffnen früh. Die Schultern führen die Rolle, die Knie bleiben länger angezogen. |
| 2 | `blockLowHit` | 3 | 400 → 467 | Maximum 67 → 167 | Der Rumpf reagiert kaum. Der Unterarm weicht seitlich am Knie vorbei, das hintere Bein gibt nach. |
| 2 | `kickLow` | 3 | 567 → 633 | 233 → 267 | Das Bein eilt der Hüfte voraus. Aus tieferer Stellung dreht das Becken vor dem Schienbein ein. |
| 2 | `kickHigh` | 3 | 600 → 700 | 267 → 300 | Der Fuß erreicht die Höhe sehr plötzlich. Das Knie führt den Bogen an, das Standbein übernimmt früher das Gewicht. |
| 2 | `superPunch` | 3 | 700 → 767 | 333 → 367 | Die Faust startet mit dem Rumpf. Die hintere Ferse hebt sich jetzt, während die Faust noch zurückbleibt. |
| 2 | `airSlam` | 3 | 500 → 567 | 233 → 267 | Der Armzug dominiert. Der Rumpf klappt zuerst ein und die Beine schwingen nach. |
| 2 | `knockdown` | 3 | 800 → 900 | Boden 433 → 433 | Der Körper kippt als Einheit. Erst weicht die Brust zurück, dann sinkt das Becken, die Beine federn aus. |
| 2 | `getUp` | 2 | 500 → 600 | Stabil 467 → 567 | Der Stützfuß rutscht in der Hocke. Links früher aufsetzen, rechts anheben und zurücktreten. |
| 1 | `punch` | 4 | 400 → 433 | 133 → 133 | Als leichter Vergleich behält der Jab seinen schnellen Kontakt. Die Schulter schiebt vor, die Hand kehrt gedeckt zurück. |
| 1 | `cross` | 3 | 533 → 567 | 200 → 167 | Arm und Hüfte strecken sich gleichzeitig. Das hintere Bein setzt früher an, die Faust folgt. |
| 1 | `hook` | 4 | 567 → 633 | 200 → 200 | Der seitliche Bogen ist knapp. Das Gewicht geht vor der Drehung tiefer über das vordere Knie. |
| 1 | `uppercut` | 3 | 667 → 700 | 267 → 233 | Der Ellenbogen führt fast allein. Die Beine beugen sich tiefer und treiben die Schulter hoch. |
| 1 | `kickFront` | 3 | 633 → 733 | 167 → 233 | Der Fuß schnellt sehr früh vor. Das Knie hebt sich vor dem Hüftstoß und klappt beim Rückzug wieder ein. |
| 1 | `roundhouseKick` | 3 | 833 → 933 | 300 → 367 | Das Knie streckt sich fast in einem Bild. Eine Zwischenpose trennt Knieführung und Streckung. |
| 1 | `shoulder` | 3 | 600 → 667 | 233 → 267 | Der Vorstoß kommt abrupt. Der Abdruck des Hinterfußes schiebt die Schulter über das vordere Knie. |
| 1 | `jumpKick` | 3 | 467 → 533 | 167 → 233 | Das Bein zieht sich früh wieder ein. Hüftstoß und Gegenbein bleiben länger unterscheidbar. |
| 1 | `airPunch` | 3 | 400 → 500 | 167 → 267 | Die Faust wirkt isoliert. Der Rumpf holt aus, das hintere Bein gleicht die Drehung aus. |

Die Varianten sind ein bis drei Bilder länger (rund 33 bis 100 ms). Bei der Geraden und beim Aufwärtshaken fällt der Kontakt trotzdem ein Bild früher und damit in das jeweilige Trefferfenster von Super Schulterkampf. Der Jab bleibt bei 133 ms, damit die Folge ohne großen Ausgleichsschritt auskommt. Das Ende des Durchziehens liegt maximal zwei Bilder nach dem Kontakt. Alle Schlüssel und Übergänge sind im [Posenmodul](../../scripts/assets/combat-codex-poses.mjs) und die vollständigen Marken in den generierten Katalogen [Stufe 1](../../src/figures/combatPilotCodex.json) und [Stufe 2](../../src/figures/combatPilot2Codex.json) nachlesbar.

**Grenzen der Galerie.** Der Superschlag trifft bei 367 ms im Fenster 270–370 ms. Nach dem Einstieg aus der Ladepose bei 200 ms bleiben nur 167 ms. Diese beiden Startarten brauchen bei Übernahme getrennte Zeitabläufe. Rundtritt und Luftfaust haben hier keine eigene Fensterprüfung. Sonnenpuls und Sonnenbeben bleiben im Pilot außerhalb ihrer heutigen Trefferfenster. Spielbewegung, Matchdauer, Trefferstopp und Sprunghöhe fehlen in der Galerie. Das starre Tuch des Sonnenschmieds kann beim Rollen oder Fallen den Boden schneiden und beim Rundtritt das Bein verdecken.

## Übersicht Stufe 1

Dauern in ms. Kontakt und Kette (Einstieg/Übergabe) gelten ab Clipbeginn. *Behalten* = unveränderte Quelle, *verbessert* = überarbeitete Choreografie zum selben Zweck, *neu* = neu animiert, auch wenn es einen CC0-Clip mit derselben Kennung gab.

| Kategorie | Clip | Kennung | Entscheidung | Bisher | Neu | Start → Ende | Kontakt | Kette |
| --- | --- | --- | --- | ---: | ---: | --- | ---: | --- |
| Bodenbewegung | Kampfhaltung | `fightIdle` | verbessert | 1.600 | 1.000 | GUARD, Schleife | — | — |
| | Vorrücken | `advance` | behalten | 760 | 760 | Schrittstellung, Schleife | — | — |
| Sprung und Luft | Absprung | `jumpStart` | neu | 1.333 | 333 | GUARD → AIR | — | 0 / 233 |
| | Landung | `land` | neu | 1.267 | 433 | AIR → GUARD | — | 67 / 300 |
| Faustangriffe | Jab | `punch` | neu | 867 | 400 | GUARD → GUARD | 133 | 0 / 200 |
| | Gerade | `cross` | neu | 1.000 | 533 | GUARD → GUARD | 200 | 33 / 267 |
| | Haken | `hook` | neu | 467 | 567 | GUARD → GUARD | 200 | 33 / 300 |
| | Aufwärtshaken | `uppercut` | neu | 780 | 667 | GUARD → GUARD | 267 | 33 / 400 |
| Tritte | Frontkick | `kickFront` | verbessert | 700 | 633 | GUARD → GUARD | 167 | 33 / 467 |
| | Rundtritt | `roundhouseKick` | neu, ohne Vorgänger | — | 833 | GUARD → GUARD | 300 | 67 / 633 |
| Körperangriffe | Rempler | `shoulder` | verbessert | 650 | 600 | GUARD → GUARD | 233 | 33 / 433 |
| | Körpercheck | `bodyCheck` | neu, ohne Vorgänger | — | 633 | GUARD → GUARD | 300 | 33 / 467 |
| Luftangriffe | Sprungkick | `jumpKick` | verbessert | 1.090 | 467 | AIR → AIR | 167 | 0 / 333 |
| | Luftfaust | `airPunch` | neu, ohne Vorgänger | — | 400 | AIR → AIR | 167 | 0 / 300 |
| Universelle Specials | Sonnenpuls | `sunPulse` | verbessert | 1.440 | 1.200 | GUARD → GUARD | 700 | 0 / 1.000 |
| | Sonnenbeben | `sunQuake` | verbessert | 2.640 | 2.067 | GUARD → GUARD | 1.133 | 0 / 1.800 |
| Verteidigung | Block oben | `blockHigh` | behalten | 1.000 | 1.000 | SHIELD, Schleife | — | — |
| | Block-Aufprall | `blockHit` | verbessert | 360 | 400 | SHIELD → SHIELD | 0 | 0 / 267 |
| | Parade | `parry` | verbessert | 520 | 467 | GUARD → GUARD | 133 | 0 / 300 |
| Trefferreaktionen | Leichter Treffer | `hitLight` | neu | 333 | 367 | GUARD → GUARD | 0 | 0 / 267 |
| | Starker Treffer | `hit` | neu | 833 | 767 | GUARD → GUARD | 0 | 0 / 667 |

Bisherige Dauern stammen aus `combat.kit.glb` und sind in `combat.max.glb` identisch. Die bisherigen CC0-Clips `punch`, `cross`, `hook`, `jumpStart`, `land`, `hitLight` und `hit` haben lange Ein- und Ausläufe aus einer anderen Grundhaltung. Sie wurden deshalb durch eigene Clips aus der Kampfhaltung ersetzt.

## Marken und Übergangsposen

Alle Marken mit ms und Phase (0–1) sowie die Kettenpunkte stehen in [combatPilot.json](../../src/figures/combatPilot.json). Sie sind Animationsdaten für Vorschau und spätere Integration, keine Trefferfenster der Kampfregeln.

- **Angriffe:** `anticipation` (Ausholen endet), `contact` (ein oder mehrere), `follow` (Durchziehen endet), `recovery` (Rückkehr beginnt); bei Tritten zusätzlich `footDown`.
- **Bewegung:** `footUp` und `footDown`; beim Absprung `pushOff`, ab dem das Spiel die Wurzel anhebt.
- **Reaktionen:** `contact` bei 0, `peak` (größte Auslenkung), `stable` (wieder stabil).
- **Kette:** `chain.out` gibt an, ab wann ein Folgeclip übernehmen darf. `chain.in` gibt an, an welcher Stelle ein Clip beim Verketten beginnt. Für die Landung entspricht `chain.in` dem Bodenkontakt.

Gemeinsame Übergangsposen, die jeder Clip am Anfang und Ende auf wenige Millimeter genau trifft (automatisch geprüft):

| Pose | Definition | Clips |
| --- | --- | --- |
| GUARD | Bild 0 von `fightIdle`: Linksauslage, Fäuste vor dem Kinn, Knie gebeugt | Boden- und Spezialangriffe, Parade, Reaktionen |
| SHIELD | Bild 0 von `blockHigh` | `blockHigh`, `blockHit` |
| AIR | Ende von `jumpStart`: Knie angezogen, Deckung | `jumpStart` (Ende), `land` (Anfang), `jumpKick`, `airPunch` |

Alle Clips bleiben am Platz: Die Hüfte bewegt sich nur relativ zur Wurzel, Ortsveränderung und Sprunghöhe steuert das Spiel.

## Kombos

| Kombo | Schritte (Beginn im Clip) | Kontakte | Reaktion des Ziels |
| --- | --- | --- | --- |
| Jab → Gerade → Haken | `punch` ab 0, `cross` ab 200 (Einstieg 33), `hook` ab 434 (Einstieg 33) | 133 / 367 / 601 ms | `hitLight`, `hitLight`, `hit` |
| Jab → Gerade → Rundtritt | `punch` ab 0, `cross` ab 200, `roundhouseKick` ab 434 (Einstieg 67) | 133 / 367 / 667 ms | `hitLight`, `hitLight`, `hit` |

Jeder Schritt beginnt am `chain.out` des vorherigen und steigt bei seinem `chain.in` ein. Die Überblendung dauert 70 ms. Die Vorschau berechnet die Kombo mit 60 Bildern pro Sekunde zu einem Clip. Das Ziel ist immer eine Kit-Figur, der Basismensch Malik, mit Malik als Angreifer Kiki Komet. Es reagiert genau bei jedem Kontakt.

**Abstand.** Die Bühne misst auf den gezeigten Körpern, wo jeder Treffer gerade ankommt (`comboSpacing` in [bodyContact.ts](../../src/three/bodyContact.ts)). Ein Treffer gilt als angekommen, wenn er 1 cm in Kopf oder Rumpf eindringt oder die Deckung höchstens 3,5 cm streift.
- **Rückstoß:** Nach jedem Treffer rutscht das Ziel höchstens 0,22 s lang zurück, nach dem letzten 0,4 s lang zusätzlich um den Rückstoß der Reaktion (`hitLight` 4 cm, `hit` 28 cm).
- **Nachrücken:** Erreicht der nächste Schlag das Ziel von der Stelle aus nicht, rückt der Angreifer in den 0,2 s davor nach. Auf den Referenzkörpern sind das höchstens 5 cm, bei breiten Figuren wie MC Goldie bis etwa 14 cm.
- **Gemessene Abstände** von Wurzel zu Wurzel bei 1,65 m Figurengröße, Ziel Basismensch:

| Angreifer | Jab | Gerade | Haken | Rundtritt |
| --- | ---: | ---: | ---: | ---: |
| Kit, Basismensch | 0,80 m | 0,90 m | 0,90 m | 1,31 m |
| Max, Wikinger Max | 0,80 m | 0,85 m | 0,85 m | 1,06 m |

`data-spacing` an der Bühne nennt die Abstände der gezeigten Figuren je Treffer.

## Stufe 2: Bewegung, Abwehr, Reaktionen

Auswahl: vor allem Clips, die Super Schulterkampf heute abspielt und Stufe 1 nicht abdeckt, dazu Ducken, tiefe Deckung, Niederschlag und Aufstehen für Golden Kombat. Spaltenbedeutung wie in der [Übersicht Stufe 1](#übersicht-stufe-1); *Bisher* misst den Vergleichsclip (`old`).

| Kategorie | Clip | Kennung | Entscheidung | Bisher | Neu | Start → Ende | Kontakt | Kette |
| --- | --- | --- | --- | ---: | ---: | --- | ---: | --- |
| Bodenbewegung | Rückschritt | `retreat` | behalten | 760 | 760 | Schrittstellung, Schleife | — | — |
| | Ducken | `crouch` | neu | 2.933 | 233 | GUARD → DUCK | — | 0 / 167 |
| | Rolle | `roll` | neu | 1.467 | 433 | GUARD → GUARD | — | 0 / 367 |
| Verteidigung | Tiefe Deckung | `blockLow` | verbessert | 1.000 | 1.000 | SHIELD_LOW, Schleife | — | — |
| | Tiefer Block-Aufprall | `blockLowHit` | neu, ohne Vorgänger | — | 400 | SHIELD_LOW → SHIELD_LOW | 0 | 0 / 267 |
| | Luftausweichen | `evade` | neu | 510 | 367 | AIR → AIR | — | 0 / 300 |
| Tritte | Tiefer Tritt | `kickLow` | neu | 580 | 567 | GUARD → GUARD | 233 | 33 / 433 |
| | Hoher Tritt | `kickHigh` | neu | 870 | 600 | GUARD → GUARD | 267 | 33 / 500 |
| Aufladen und Superschlag | Aufladen | `charge` | verbessert | 800 | 800 | CHARGE, Schleife | — | 0 / 800 |
| | Superschlag | `superPunch` | verbessert | 1.100 | 700 | GUARD → GUARD | 333 | 200 / 567 |
| Luft- und Plattformangriffe | Luftschlag abwärts | `airSlam` | verbessert | 500 | 500 | AIR → AIR | 233 | 0 / 367 |
| | Schulterrakete | `rocket` | verbessert | 600 | 600 | GUARD → AIR | 200 | 0 / 367 |
| | Stampfer | `stomp` | verbessert | 500 | 333 | AIR → STOMP | 133 | 0 / 333 |
| | Stampfer-Aufprall | `stompLand` | verbessert | 350 | 367 | STOMP → GUARD | 0 | 0 / 267 |
| Trefferreaktionen | Niederschlag | `knockdown` | neu, Vergleich `hit` | 833 | 800 | GUARD → DOWN | 0 | 0 / 733 |
| | Aufstehen | `getUp` | neu | 1.533 | 500 | DOWN → GUARD | — | 0 / 400 |
| | Treffer in der Luft | `airHit` | neu, ohne Vorgänger | — | 400 | AIR → TUMBLE | 0 | 0 / 333 |
| | Blockbruch | `shieldBreak` | neu | 1.067 | 700 | SHIELD → DIZZY | 0 | 0 / 633 |
| | Benommen | `dizzy` | neu | 1.333 | 1.200 | DIZZY, Schleife | — | — |
| Rundenende | K.o. | `death` | neu | 2.400 | 1.200 | GUARD → DOWN | 0 | — |
| | Sieg | `cheer` | neu | 2.500 | 1.000 | GUARD → VICTORY | — | — |

Abspielhinweise (auch als `note` im Katalog):
- **Halten:** `crouch` hält DUCK, `stomp` hält STOMP bis zum Bodenkontakt und `airHit` hält TUMBLE während des Flugs. `charge` und `dizzy` laufen als Schleife.
- **Folgen:** `stomp` → `stompLand`, `knockdown` → `getUp`, `shieldBreak` → `dizzy`, `charge` → `superPunch` ab `chain.in` (= Ladepose).
- **Ort:** Alle Clips bleiben am Platz. Rolle rückwärts ist die rückwärts abgespielte Rolle; Rakete, Ausweichen und Luftclips bewegt das Spiel.
- **Ausweichen:** `evade` ist jetzt eine Drehung um die Hochachse in der Luft, bisher ein Ausweichen am Boden.

Neue Übergangsposen; Prüfung wie in Stufe 1:

| Pose | Definition | Clips |
| --- | --- | --- |
| DUCK | tiefe Hocke mit Deckung vor dem Kopf | `crouch` (Ende) |
| SHIELD_LOW | gebeugte Knie, Unterarme schützen Bauch und Beine | `blockLow`, `blockLowHit` |
| DOWN | Rückenlage, Füße zum Gegner | `knockdown`, `death` (Ende), `getUp` (Anfang) |
| TUMBLE | durch die Luft geworfen | `airHit` (Ende) |
| DIZZY | benommener Stand, Deckung offen | `shieldBreak` (Ende), `dizzy` |
| CHARGE | Schlagarm und Hüfte zurückgedreht | `charge`, `superPunch` bei `chain.in` |
| STOMP | Beine nach unten gestoßen, in der Luft | `stomp` (Ende), `stompLand` (Anfang) |
| VICTORY | Siegerpose | `cheer` (Ende) |

Neue Marken: `ground` (Körper liegt am Boden) und `beat` (Takt in Schleifen und Jubel). `pushOff` gibt es jetzt auch bei der Rakete; ab dort hebt das Spiel die Wurzel.

### Trefferfenster von Super Schulterkampf

Die Kontakte liegen in den heutigen Trefferfenstern der Züge (nur gelesen, `MOVES` in [schulterkampf.ts](../../shared/matches/schulterkampf.ts)), gemessen ab Clipbeginn:

| Clip | SK-Zug | Fenster | Kontakt | SK-Dauer | Clip |
| --- | --- | ---: | ---: | ---: | ---: |
| `kickLow` | `down` | 180–300 | 233 | 550 | 567 |
| `kickHigh` | `kickHigh` | 230–340 | 267 | 580 | 600 |
| `superPunch` | `superPunch` | 270–370 | 333 | 620 | 700 |
| `airSlam` | `airDown` | 150–300 | 233 | 500 | 500 |
| `rocket` | `rakete` | 50–350 | 200 | 600 | 600 |
| `stomp` | `stampfer` | 100–1.500 | 133 | 1.500 | 333, dann gehalten |
| `stompLand` | `stampfLand` | 0–100 | 0 | 350 | 367 |

`getUp` dauert wie `getup` 500 ms, `roll` 433 statt 400 ms.

### Folgen

Statt Kombos zeigt Stufe 2 zwei Folgen, in denen das Ziel abwehrt, getroffen wird und sich erholt:

| Folge | Angreifer | Kontakte | Ziel |
| --- | --- | ---: | --- |
| Tief, dann hoch | `kickLow` ab 0, 250 ms Pause, `kickHigh` ab 683 (Einstieg 33) | 233 / 917 ms | `blockLow` → `blockLowHit` → `fightIdle` → `knockdown` → `getUp` → `fightIdle` |
| Aufladen gegen Deckung | `charge` ab 0, `superPunch` ab 800 (Einstieg 200) | 933 ms | `blockHigh` → `shieldBreak` → `dizzy` |

Im Katalog steuern das `idle` (Ausgangshaltung des Ziels), `between` (Haltung zwischen den Treffern), `after` (Clips nach dem letzten Treffer, der letzte als Schleife) und `pause` (Pause zwischen den Schritten). Ohne diese Felder verhalten sich die Kombos wie in Stufe 1.

**Abstand.** Wie in Stufe 1. Neu: Hat sich das Ziel nach einem Treffer erholt (`Hit.ready` in [bodyContact.ts](../../src/three/bodyContact.ts)), rückt es zum nächsten Treffer wieder vor, statt dass der Angreifer nachrückt. Rückstoß in der Vorschau: `blockLowHit` 5 cm, `knockdown` 30 cm, `shieldBreak` 12 cm. Gemessener Abstand von Wurzel zu Wurzel bei 1,65 m:

| Angreifer | Tiefer Tritt | Hoher Tritt | Superschlag |
| --- | ---: | ---: | ---: |
| Kit, Basismensch | 1,13 m | 1,04 m | 1,12 m |
| Max, Wikinger Max | 1,05 m | 0,86 m | 1,06 m |

### Gestaltung und Korrekturen

- **Boden:** Stürze, Rolle, Liegen und Aufstehen hebt der Generator Bild für Bild so an, dass kein Teil der Referenzkörper unter den Boden der Kampfhaltung sinkt (`ground: true`). Dafür wird die Hüftspur vorher auf jedes Bild abgetastet.
- **Fußballen:** Hebt sich eine Ferse, ergibt sich die Neigung des Fußes aus der Hubhöhe (`onBall`), damit der Ballen am Boden bleibt. Vor und nach jeder frei geführten Beinphase steht ein IK-Schlüssel mit angehobenem Fuß, damit beim Überblenden keine Zehe in den Boden taucht.
- **Aufstehen:** Sitzen, nach vorn rollen, Füße unterziehen, mit dem hinteren Fuß zurücktreten. Der Körper steigt dabei stetig, ohne Schweben.
- **Superschlag:** Er liegt auf der Kampflinie; die Faust weicht beim Kontakt wie bei der Geraden um etwa 10° ab statt um 39°.
- **Durchdringung:** Deckungsfaust im Gesicht (tiefe Deckung, Ducken), Fäuste ineinander (Luftschlag, Ausweichen, Rolle, Sieg) und Arme in den Knien (Aufstehen, K.o.) wurden korrigiert.

## Stufe 3: bisher geliehene Züge

Die Lücken aus [Ersatzanimationen](kampfanimationen.md#ersatzanimationen-in-unity), soweit sie ohne Waffe und ohne figurbezogene Freigabe auskommen. Neue Kennungen; seit U4a spielen Web und Unity sie anstelle der Ersatzclips. Spalten wie in Stufe 2, *Bisher* ist der vorher ausgeliehene Clip.

| Spiel | Clip | Kennung | Zug | Bisher | Neu | Start → Ende | Kontakt | Kette |
| --- | --- | --- | --- | ---: | ---: | --- | ---: | --- |
| Super Schulterkampf | Laufschlag | `jabRun` | `jabRun` | `punch` 867 | 300 | GUARD → GUARD | 133 | 0 / 200 |
| | Luft-Kinnhaken | `airUp` | `airUp` | `uppercut` 780 | 400 | AIR → AIR | 167 | 0 / 267 |
| Golden Kombat | Hammerfaust, Überkopf | `hammerFist` | `gFS` | `superPunch` 1.100 | 633 | GUARD → GUARD | 300 | 0 / 333 |
| | Fußfeger | `sweep` | `gDT` | `kickLow` 580 | 667 | GUARD → GUARD | 233 | 0 / 533 |
| | Wurf über die Schulter | `throwOver` | `gThrow` (Garde) | — | 667 | GUARD → GUARD | 100 (Griff) | 0 / 500 |
| | Wurf nach vorn | `throwPush` | `sThrow` (Schattenklan) | — | 633 | GUARD → GUARD | 100 (Griff) | 0 / 433 |
| | Geworfen | `thrown` | Reaktion auf beide Würfe | — | 433 | GUARD → TUMBLE | 0 | 0 / 433 |

Trefferfenster und Dauern stammen aus den Regelmodulen (nur gelesen): `jabRun` 100–175 ms bei 300 ms, `airUp` 100–250 bei 400, `gFS` 270–350 bei 620, `gDT` 190–290 bei 680. Die Würfe greifen nach den Regeln bei 110 ms (`GK.throwAt`); die Hände schließen bei 100 ms. Alle Dauern liegen höchstens zwei Bilder neben dem Zug.

- **Schritt im Zug:** Beim Laufschlag schiebt das Spiel die Wurzel in 175 ms um 70 cm vor, bei der Hammerfaust in 220 ms um 48 cm. Der Standfuß gleitet ab `footDown` im Clip mit dieser Geschwindigkeit zurück und steht dadurch im Spiel. Die Posen gelten für beide Skelette, Max hat für seine Größe kürzere Beine: Der Kit-Fuß gleitet etwa 4 % schneller, der Max-Fuß etwa 9 % langsamer als die Wurzel.
- **Hammerfaust:** Schritt, Faust hinter dem Kopf, dann über die Deckung auf den Kopf; das ist der Überkopf-Eröffner `gFS`. Den Folgeschlag `gFS2` spielt das Spiel mit der Geraden aus Stufe 1.
- **Fußfeger:** aus der tiefen Hocke, die Führhand Richtung Boden, das gestreckte hintere Bein fegt auf Knöchelhöhe von außen nach vorn.
- **Würfe:** Beide greifen mit beiden Händen auf Brusthöhe. Die Garde zieht heran, streckt die Beine und hebt über den Kopf nach hinten; der Schattenklan lädt auf das vordere Knie und stößt mit beiden Händen. Flugbahn, Landung und Abstand steuert das Spiel; gemeinsame Griffposen beider Figuren gibt es nicht.
- **Geworfen:** Ruck nach vorn, ab Bild 3 vom Boden, eine Drehung rückwärts, Ende in TUMBLE. Danach gelten die Abspielhinweise von `airHit` aus Stufe 2.

**Folgen** mit Stufe-1-Clips, die das Spiel dort anschließt: *Laufschlag → Gerade* (Ziel `hitLight`, dann `hit`) und *Hammerfaust gegen Ziel* (`hit`). Die Überkopf-Hammerfaust trifft die erhobene Deckung weiter vorn, als die Gerade reicht; im Spiel schließt der größere Trefferkreis von `gFS2` diese Lücke, deshalb zeigt die Vorschau den Eröffner allein.

## Stufe 4: zweite Fassungen, Spezialattacke und Fatality

Alle sechs Clips stehen über die [Spielpakete](#spielpakete) im Spiel. Meteorhammer und Fatality haben [eigene Regeln](#integrationshinweise-für-das-kampfsystem) in Golden Kombat; für die drei Schläge sind Trefferfenster und Zugtabellen unverändert. Spalten wie in Stufe 1.

| Clip | Kennung | Stufe 1 | Neu | Start → Ende | Kontakt | Kette |
| --- | --- | ---: | ---: | --- | ---: | --- |
| Aufwärtshaken | `uppercut` | 667 | 667 | GUARD → GUARD | 233 (vorher 267) | 33 / 400 |
| Haken | `hook` | 567 | 567 | GUARD → GUARD | 200 | 33 / 300 |
| Körpercheck | `bodyCheck` | 633 | 633 | GUARD → GUARD | 300 | 33 / 467 |
| Meteorhammer | `meteorHammer` | — | 1.400 | GUARD → GUARD | 733 | 0 / 1.167 |
| Nägel mit Köpfen, Sieger | `nailStrike` | — | 4.600 | GUARD → Trophäe | 267, 1.067, 1.733, 3.300 | — |
| Nägel mit Köpfen, Verlierer | `nailVictim` | — | 4.600 | DIZZY → im Boden | — | — |

**Warum diese drei:** Sie waren aus der Spielperspektive am schwächsten zu lesen. Gemessen am Kit-Skelett (Max ähnlich):

- **Aufwärtshaken:** Die Faust blieb auf Kinnhöhe, der Arm gebeugt, beide Füße standen. Jetzt geht sie durch das Kinn nach oben und endet 0,31 statt 0,12 Kopfhöhen über dem Kopf (vorherige Spielfassung von Codex: 0,13); vorderer Fuß auf den Zehen, hinteres Knie zieht hoch. Der Kontakt liegt ein Bild früher und damit im Trefferfenster von `up` (125–250 ms).
- **Haken:** Der Rumpf drehte, die Faust blieb vor dem Gesicht. Jetzt lädt der Ellenbogen hinter dem Körper, und die Schultern drehen über 177° statt 89° (vorherige Spielfassung: 105°).
- **Körpercheck:** Brust und Kinn voran, die Arme hinter dem Rücken. Jetzt trifft die Schulter: Der Oberkörper steht im Kontakt 113° statt 4° quer, in tiefem, breitem Stand.

Dauer, Kettenpunkte und Übergangsposen gleichen Stufe 1, die Clips lassen sich also einzeln austauschen.

**Meteorhammer** (Spezialattacke): Sprung, Überschlag vorwärts, dann schlagen beide Fäuste mit dem Knie am Boden ein. Die Wurzel wandert 92 cm vor und bis 74 cm hoch.

**Nägel mit Köpfen** (Fatality): Schlag in den Magen, zwei Hammerschläge mit verschränkten Fäusten treiben den Verlierer erst bis zu den Knien, dann bis zur Hüfte in den Boden. Der Sieger misst mit der Faust nach, holt aus, schlägt den Kopf ab, fängt ihn und hält ihn hoch; der Körper kippt um. Funktioniert mit jeder Figur mit Kampfpaket als Sieger und Verlierer.

- **`path`** je Clip im Katalog: Weg der Wurzel je Bild als [vor, hoch] in Metern für eine 1,65 m große Figur. Vorschau und Spiel bewegen die Figur damit.
- **`pairs`**: Abstand der beiden Figuren, Zeitpunkte der Bodentreffer, des Abtrennens und des Fangens, dazu `contacts`: welche Hand wann welchen Körperteil trifft (für [Feste Körper](#feste-körper)). `hipHeight` skaliert die Tiefe im Boden auf die Hüfthöhe des Verlierers.
- **Effekte** berechnet die Vorschau aus der Zeitleiste, sie laufen deshalb auch rückwärts und in Einzelbildern: `src/three/fatality.ts` (Ablauf), `severedHead.ts` (trennt die Kopfdreiecke zur Laufzeit ab und schließt beide Schnitte), `impactEffects.ts` (Krater, Tropfen, Feuerschweif). Krösus verliert flüssiges Gold. Bei reduzierter Bewegung entfallen Schweif und die meisten Tropfen.

## Stufe 5: Haltung, Schläge und Würfe des Spiels

Grundlage der Spielpakete. Zwölf Clips sind neu gezeichnet oder aus Stufe 4 übernommen, alle übrigen behalten ihre Bewegung und bekommen die neue Haltung. Trefferfenster und Zugtabellen sind unverändert.

| Clip | Kennung | Dauer | Start → Ende | Kontakt | Kette | Was sich ändert |
| --- | --- | ---: | --- | ---: | --- | --- |
| Kampfhaltung | `fightIdle` | 1.000 | GUARD, Schleife | — | — | Hintere Faust neben dem Kinn, Ellenbogen vor den Rippen; vorher lag der rechte Unterarm bei zehn von zwölf Figuren im Rumpf |
| Aufladen | `charge` | 800 | CHARGE, Schleife | — | — | Gespannter Bogen: Zielarm vorn, Faust hinter dem Ohr, der Körper schraubt sich ein und zittert (Weg der Gelenke 23 statt 8 cm) |
| Gerade | `cross` | 567 | GUARD → GUARD | 167 | 33 / 233 | Hüfte, Rumpf, Faust nacheinander; Deckungshand an der Wange statt 9 cm in den Rippen |
| Rempler | `shoulder` | 667 | GUARD → GUARD | 267 | 33 / 500 | Ellenbogen und Schulter als Rammbock, der Körper dreht sich quer |
| Superschlag | `superPunch` | 767 | GUARD → GUARD | 367 | 200 / 633 | Der Bogen schnellt los, die vordere Faust reißt als Gegengewicht zurück |
| Aufwärtshaken, Haken, Körpercheck | `uppercut`, `hook`, `bodyCheck` | 667, 567, 633 | GUARD → GUARD | 233, 200, 300 | wie [Stufe 4](#stufe-4-zweite-fassungen-spezialattacke-und-fatality) | aus Stufe 4 in der neuen Haltung |
| Wurf über die Schulter | `throwOver`, `thrown` | 733, 600 | GUARD → GUARD, GRIP → BACKFALL | Griff 100, loslassen 400 | 0 / 533 | Griff an beiden Oberarmen, unterlaufen, der ganze Körper hebt; der Geworfene fliegt kopfüber hinter den Werfer |
| Wurf nach vorn | `throwPush`, `thrownPush` | 700, 567 | GUARD → GUARD, GRIP → BACKFALL | Griff 100, Knie 233, loslassen 367 | 0 / 533 | Heranziehen, Knie in den Bauch, wegstoßen; eigene Reaktion statt der des Schulterwurfs |

- **Neue Haltung für alle:** `reguard` (`combat-pilot5-poses.mjs`) schiebt die Arme jeder Pose, die nahe an der alten Haltung liegt, um denselben Schritt mit. Weit entfernte Posen (Schläge in der Streckung) bleiben. So passen alle Clips weiter ohne Sprung aneinander.
- **Würfe zu zweit:** `pairs` nennt Abstand (78 cm), Griff und Loslassen; `path` des Geworfenen ist sein Weg je Bild ab dem Griff, [zum Werfer hin, hoch] in Metern. Beide Clips lassen im selben Bild los. Danach übernimmt das Spiel die Flugbahn der Regeln.
- **Folgen:** Jab → Gerade → Haken, Gerade → Aufwärtshaken, Haken → Rempler.

## Stufe 6: Spezialangriffe von Golden Kombat

Eigene Clips für die sechs Spezialangriffe und die beiden Schritte per Doppeltipp, abgenommen und seit U4e in Unity im Spiel. Alle beginnen in der Haltung der Stufe 5. Zeiten in ms; *Kontakt* ist der Moment, in dem die Regeln wirken: Das Geschoss fliegt los, Statue oder Warnring erscheinen, oder der Schlag steht.

| Fraktion | Clip | Kennung | Zug | Bisher | Neu | Start → Ende | Kontakt (Regel) | Bewegung |
| --- | --- | --- | --- | --- | ---: | --- | ---: | --- |
| Goldene Garde | Goldbann | `goldBind` | `gBann` | `k_throw` | 700 | GUARD → GUARD | 267 (280) | Schwere Münze von unten geschwungen, die Hand läuft über den Kopf aus und schließt sich |
| | Goldstatue | `goldStatue` | `gStatue` | `sunPulse` | 633 | GUARD → GUARD | 233 (240) | Aufstampfen, unter den Koloss greifen, mit Beinen und Rücken aus dem Boden heben |
| | Goldsturz | `goldDive` | `gDive` | `airSlam` | 333 | AIR → DIVE | 133 (60–900) | Faust spannen, vornüber kippen, eine Linie hinter der Faust schräg nach unten |
| Schattenklan | Schattenkette | `chainHook` | `sKette` | `k_throw` | 767 | GUARD → GUARD | 233 (220) | Sichel schleudern, Kette mit der zweiten Hand fassen, bei 467 ms mit dem ganzen Körper heranreißen |
| | Schattenfontäne | `shadowGeyser` | `sFontaene` | `sunQuake` | 833 | GUARD → GUARD | 267 (260) | Handfläche auf den Boden, zittern, bei 533 ms mit der Säule hochreißen |
| | Schattensprung | `portKick` | `sPort` | `stomp` | 433 | AIR → KICKFALL | 233 (170–1000) | Einrollen bis 100 ms, über dem Gegner öffnen, Ferse nach unten |
| Beide | Vorstoß | `dashStep` | `gDash`, `sDash` | `advance` | 300 | GUARD → GUARD | – | Das hintere Bein drückt ab, der Körper schießt flach nach vorn, bei 167 ms steht der vordere Fuß |
| | Ausweichschritt | `backStep` | `gEvade`, `sEvade` | `retreat` | 333 | GUARD → GUARD | – | Der vordere Fuß stößt ab, die Hüfte flieht zuerst, bei 167 ms fängt das hintere Bein tief ab |

- **DIVE und KICKFALL** sind gehaltene Endposen: Das Spiel zeigt sie bis zur Landung. Goldbann und Schattenkette liehen sich `k_throw` aus dem allgemeinen Paket; dafür zeigt die Vorschau „ohne Vorgänger“.
- **Schritte:** Beide Fraktionen teilen sich den Clip. Er läuft über die Dauer des Zugs (280–360 ms), höchstens ein Sechstel schneller oder langsamer. Den Weg macht das Spiel; die Vorschau zeigt ihn mit den Werten der Garde.
- Weitere Marken: `pull` (Heranreißen, Hochreißen) und `vanish` (eingerollt, das Spiel blendet die Figur aus).

### Effekte der Spezialangriffe

Die Clips enthalten nur den Körper. Münze, Kette, Schild, Säule und Rauch rechnet die Vorschau aus der Zeitleiste, dazu einen Gegner, der reagiert. Beides zeigen die Fassungen *Im Spiel* und *Neu*. Die sechs Angriffe, die beide Fraktionen von Anfang an hatten, haben ihre Bewegung aus [Stufe 8](#stufe-8-spezialangriffe-mit-bisher-geliehener-bewegung); für sie nimmt [specialScene.ts](../../src/three/specialScene.ts) den Ablauf direkt aus den Regeln auf (`goldenKombat.step`).

| Angriff | Effekt |
| --- | --- |
| Goldbann | Goldmünze mit zwei Lichtringen und Schweif; am Gegner öffnen sich drei Bänder mit Zeichen, schließen sich und bersten am Ende der Betäubung |
| Goldstatue | Lichtsäule, daraus steigt ein goldener Wächter mit Sonnenschild und Speer auf einem Sockel; er zerfällt am Ende in Münzen |
| Goldsturz | goldener Schweif an Faust und Körper, Krater, Druckwelle und Funken bei der Landung |
| Schattenkette | Sichel kreist an der Hand, schießt an einer Kette aus einzelnen Gliedern los, hakt ein und zieht den Gegner heran |
| Schattenfontäne | Riss im Boden bis zum Gegner, Schattenstrudel mit Zacken als Vorwarnung, dann eine gewundene Säule, die ihn hochschleudert |
| Schattensprung | Figur zieht sich zu einem Strich zusammen, Rauch am Abflug und über dem Gegner, violetter Schweif an der Ferse |
| Goldtaler | Licht sammelt sich in der Hand zu einer Münze mit Krone, sie fliegt mit Schweif und zerspringt in kleine Münzen |
| Goldschild mit Konter | goldene Sonne vor dem Körper; der Gegner schlägt hinein, die Platten bersten und fliegen mit dem Haken auf ihn |
| Kronensturz | Licht bricht aus dem Boden, zwei goldene Bänder winden sich um die Figur, auf der Faust steigt eine Krone auf und zerbricht oben |
| Schattenklinge | drei Sicheln wirbeln als Stern durch die Luft und schneiden beim Treffer ein Kreuz |
| Sichelrutsch | ein Schattenbogen läuft vor dem Fuß her, dahinter glüht eine Spur im Boden |
| Schattenschritt | die Figur versinkt, ihr Schatten läuft unter dem Gegner hindurch, sie steigt hinter ihm auf |
| Flammenhaken (*Neu*) | Feuer bricht unter dem Absprung aus dem Boden, die Ferse zieht ein Flammenrad nach oben, der Gegner reißt Feuer mit; bei der Landung laufen kleine Flammen aus |
| Sternschnuppe (*Neu*) | aus der eingerollten Figur platzt ein fünfzackiger Feuerstern, sie fällt mit Schweif schräg nach unten, Glutfleck und Flammen beim Einschlag |
| Vorstoß, Ausweichschritt | Staub am Abdruck und beim Abfangen, kurze Luftstreifen |
| Goldene Faust (nicht im Spiel) | ein goldener Handschuh mit Krone schließt sich um die Faust und wächst mit jedem der drei Schläge; der letzte bricht den Boden auf und schleudert den Gegner mit goldenem Schweif weg, der Handschuh zerfällt in Münzen |
| Tausend Schatten (nicht im Spiel) | beim Ansturm lösen sich Schatten von der Figur; bei jedem der vier Schläge schlagen mehr Doppelgänger von allen Seiten mit, violette Schnitte, zuletzt ein Stern |
| Amboss der Sonne (Ulti) | Effekte des Spiels: Der Gegner landet auf einem Amboss, der aus dem Boden bricht, zwei Hammerschläge, dann der große aus dem Sprung |
| Nacht der tausend Klingen (Ulti) | Effekte des Spiels: Die Figur verschwindet im Rauch, fünf Schatten schneiden durch den Gegner, Klingen heben ihn an, die Sichel fällt von oben |
| Goldene Statue, frühere Fassung (steht unter *Vorher*) | Lichtsäule, ein Ring steigt am Verlierer hoch und lässt Gold zurück; die Statue bekommt leuchtende Risse und zerspringt in Münzen, die liegen bleiben |
| Schattenschlund, frühere Fatality des Schattenklans (steht unter *Galgen* → *Vorher*) | ein Strudel mit Zähnen öffnet sich, sechs Arme winden sich um den Verlierer und ziehen ihn hinab, der Schlund schnappt zu |

- **Zeiten und Orte** kommen aus den Regeln (`src/three/specialScene.ts` liest `MOVES` und `SHOTS`): Abwurf, Flugzeit, Betäubung, Lebensdauer, Zugweite, Sturz und Wurfhöhe. Eine Abweichung ist gewollt: Die Regeln setzen den Gehakten sofort heran, die Vorschau zeigt den Weg in 210 ms.
- **Ordnung:** *Garde* und *Schatten* trennen die [Angriffsarten](konzept.md#angriffsarten-in-golden-kombat) in Spezialangriffe, Ulti und Fatality. Goldene Faust und Tausend Schatten, die früheren Ultis, stehen unter *Nicht im Spiel*: Die Regeln kennen sie nicht mehr, ihre Werte stehen in `FORMER_SUPERS` (`specialScene.ts`). Die Ultis nehmen Ablauf, Plätze und Effekte aus dem Spiel (`kombatUlti.ts`, `ultiEffects.ts`, auf die Bühne gestellt von `ultiStage.ts`) und zeigen immer einen Gegner.
- **Frühere Ultis und Fatalities** haben keinen eigenen Clip. Die früheren Ultis spielen Schlag, Gerade und Aufwärtshaken bzw. Schlag, Gerade, Haken und hohen Kick in den Zeitabschnitten des Spiels; Schlag, Effekt und Reaktion stehen auf dem Treffer der Regeln, also am Anfang des Trefferfensters (das Spiel streckt den Schlag auf dessen Mitte, 35–75 ms später). Die früheren Fatalities folgen `src/three/finishScene.ts` in ihrer damaligen Länge von 4,6 s. Doppelgänger sind zweite Körper derselben Figur, das Gold der Statue liegt auf dem Skelett des Verlierers.
- **Zeichnung** in `src/three/specialEffects.ts`, die sechs geliehenen Angriffe in `specialEffectsBase.ts` nach den Unity-Effekten, frühere Ultis und Fatalities in `finisherEffects.ts`, die beiden Angriffe von The Hot Mili in `flameSpecials.ts`, gemeinsame Teile in `specialParts.ts` und `effectBrush.ts`, Krater und Schweif aus `impactEffects.ts`. Bei reduzierter Bewegung bleiben Münze, Bänder, Statue, Schild, Krone, Sicheln, Kette, Strudel, Säule, Krater, Handschuh, zwei Doppelgänger, Gold und Fangarme; Schweife, Funken, Blitze und Druckwellen entfallen.
- **Im Web-Spiel**, also in der Web-Ansicht von Räumen und Training, laufen die zwölf Spezialangriffe mit genau diesen Effekten ([Aufbau](kampfanimationen.md#golden-kombat-im-web)). Beide Schritte laufen dort ohne Staub.
- **Unity** zeichnet die Effekte der zwölf Spezialangriffe und beider Schritte ebenso ([Aufbau](../../UnityGames.md#effekte-der-spezialangriffe)). Der Gebannte erstarrt in der Trefferpose, der Gehakte wird auch dort sichtbar herangezogen. Farben und Leuchten sind auf das Licht der Goldschmiede abgestimmt.

## Stufe 7: Sichelmond

↓ + Spezial des Schattenklans in der Luft (`sMond`). Beide Spielansichten spielen ihn mit seinem Effekt.

| Clip | Kennung | Bisher | Neu | Start → Ende | Kontakt 1 (Regel) | Kontakt 2 (Regel) | Bewegung |
| --- | --- | --- | ---: | --- | ---: | ---: | --- |
| Sichelmond | `shadowMoon` | `meteorHammer` | 1.033 | AIR → GUARD | 400 (390–460) | 567 (560–700) | Der Körper biegt sich in der Luft zur Sichel, Hände und Fersen hinten, und schnappt zu: Beide Hände schlagen in den Boden. Dann reißen die Arme nach beiden Seiten auseinander und steigen wie Hörner |

- **Aufschlag:** Die Hände erreichen den Boden, wenn die Regeln die Figur landen lassen (400 ms, .8 m vor dem Gegner). Kontakt 2 ist der Moment, in dem die Klingen zu beiden Seiten ausbrechen. Ausholen 267, Erholung 733, Kette ab 800.
- **Effekt:** Eine große Schattensichel schwingt mit dem Körper herum und schließt sich um den Gegner, dann laufen Klingen vom Aufschlag nach beiden Seiten, so weit wie das Trefferfenster (1,85 m), und schleudern ihn hoch. `shadowMoon` in `src/three/slamEffects.ts` zeichnet ihn für Vorschau und Web-Spiel; bei reduzierter Bewegung bleiben Sichel und Klingen.
- **Vorschau:** Ablauf, Fall und Gegner kommen aus `goldenKombat.step`, der Sprung beginnt 1,9 m über dem Boden.

## Stufe 8: Spezialangriffe mit bisher geliehener Bewegung

Eigene Clips für die acht Spezialangriffe, die vorher in beiden Spielansichten eine fremde Bewegung zeigten. Die Vorschau öffnet sie als *Im Spiel*, die geliehene steht unter *Vorher*. Zeiten in ms; *Kontakt* wie in Stufe 6.

| Fraktion | Clip | Kennung | Zug | Vorher | Dauer | Start → Ende | Kontakt (Regel) | Bewegung |
| --- | --- | --- | --- | --- | ---: | --- | ---: | --- |
| Goldene Garde | Goldtaler | `goldCoin` | `gTaler` | `throw` | 633 | GUARD → GUARD | 267 (260) | Diskuswurf: weit ausgedreht, die Hüfte öffnet zuerst, der Arm schwingt flach um den Körper |
| | Goldschild | `goldShield` | `gSchild` | `parry` | 767 | GUARD → GUARD | 67 (70) | Beide Handflächen drücken die Sonne aus der Brust, der Körper steht breit dahinter |
| | Goldschild, Konter | `goldCounter` | `gKonter` | `hook` | 567 | SCHILD → GUARD | 67 (Einstieg) | Der gefangene Schlag geht durch die vordere Handfläche zurück |
| | Kronensturz | `goldCrown` | `gSturz` | `uppercut` | 667 | GUARD → CROWNFALL | 167 (110–380) | Aus der tiefsten Hocke hoch, einmal um den gestreckten Arm gedreht |
| Schattenklan | Schattenklinge | `shadowBlade` | `sKlinge` | `throw` | 533 | GUARD → GUARD | 167 (180) | Mit dem Handrücken voran von der anderen Hüfte gezogen, der Arm bleibt offen wie ein Flügel |
| | Schattenschritt | `shadowStep` | `sSchritt` | `cross` | 833 | GUARD → GUARD | 400 (380–460) | Wirbelt sich in den eigenen Schatten, schießt dahinter aus der Hocke hoch und sticht mit der flachen Hand |
| | Sichelrutsch | `shadowSlide` | `sRutsch` | `slideStart` | 667 | GUARD → GUARD | 133 (100–420) | Flach auf einer Hand, das gestreckte vordere Bein voran, der Fuß hakt wie eine Sichel ein |
| Flammenteufel | Flammenhaken | `fireHook` | `fHaken` | `uppercut` | 667 | GUARD → HOOKFALL | 167 (110–370) | Rückwärtssalto, die Ferse zieht ein Feuerrad nach oben |
| | Sternschnuppe | `fireStar` | `fDive` | `goldDive` | 400 | AIR → STARFALL | 133 (60–900) | Einrollen, als fünfzackiger Stern aufplatzen, mit der vorderen Ferse voran fallen |

- **Skelette:** Garde und Schattenklan je für Kit und Max. Die beiden Flammenteufel-Clips liegen in `mili-fight-poses.mjs` und stecken im Paket von The Hot Mili und, für Krösus, im Max-Spielpaket.
- **Gehaltene Endposen:** CROWNFALL, HOOKFALL und STARFALL stehen bis zur Landung der Regeln, danach folgt `land`.
- **Abschnitte:** `own` in `specialScene.ts` nennt je Zug, wann welches Bild steht. Kronensturz, Sichelrutsch, Flammenhaken und Sternschnuppe laufen in Echtzeit; die übrigen legen Kontakt und Erholung auf die Regelzeiten. Beim Schattenschritt ist die Figur ab Bild 6 im Boden, der Schild steht ab Bild 2, und der Konter steigt dort ein.
- **Effekte und Gegner** wie bei den geliehenen Bewegungen. Flammenhaken und Sternschnuppe haben ein eigenes Feuer: Die Ferse zieht ein Flammenrad, die Sternschnuppe fällt vor einem fünfzackigen Stern. *Vorher* behält das von Stichflamme und Goldsturz.

## Stufe 9: Galgen und Goldene Statue

Zwei Fatalities neu inszeniert, nach dem Vorbild von *Nägel mit Köpfen*: Beide Figuren haben eigene Clips, jeder Schlag trifft sichtbar, am Ende steht ein klares Bild. Beide sind abgenommen und laufen in Web und Unity. Der Galgen ersetzt den Schattenschlund, die Goldene Statue ihre frühere Fassung; Eingabe und Abstand sind geblieben, die Regeln geben den Szenen 7,2 und 7,5 s.

| Szene | Clips (Sieger, Verlierer) | Dauer | Abstand | Schläge | Ablauf |
| --- | --- | ---: | ---: | --- | --- |
| **Galgen** (Schattenklan) | `gallowsStrike`, `gallowsVictim` | 7.133 | 2,60 m | 3.367, 3.933, 4.433, 5.700 | Ein Galgen wächst hinter dem Verlierer aus dem Boden, die Schlinge fällt um den Hals und zieht ihn hoch, er strampelt. Der Sieger versinkt im Schatten, taucht mit einer Stachelkeule vor ihm auf und schlägt wie auf eine Piñata: Bauch, Unterschenkel ab, Unterarm ab und Bauch offen, dann platzt der Körper, mit Bonbons. Der Kopf mit Wirbelsäule bleibt in der Schlinge |
| **Goldene Statue** (Goldene Garde) | `pourStrike`, `pourVictim` | 7.100 | 0,66 m | 3.867, 4.733, 5.833 | Schlag in den Magen, der Verlierer geht auf die Knie. Der Sieger gießt ihm einen Tiegel flüssiges Gold über den Kopf, er erstarrt mit hochgerissenen Armen, das Gold reißt auf und blutet. Ein Hammerschlag nimmt beide Unterarme, der zweite zerschlägt die Statue, der Kopf rollt vor den Stiefel und wird zertreten |

- **Katalog:** `scenes` in `combatPilot9.json` nennt je Szene die Momente, Schläge, was mit welchem Schlag abfällt (`cuts`, `rest`: alles Übrige), den Ausschlag am Seil (`swing`) und die Haltung der Waffe (`weapon`: Neigung je Zeitpunkt, `both`: beidhändig). Alles in ms, erzeugt aus [combat-pilot9-poses.mjs](../../scripts/assets/combat-pilot9-poses.mjs).
- **Aufbau:** `finishers.ts` stellt beide Figuren: Es misst Hals und Haken, hängt den Verlierer an die Schlinge und rückt den Sieger so weit vor, dass Keule, Tiegel und Hammer jede Figur erreichen. `gallowsFinish.ts` und `goldPourFinish.ts` zeichnen die Szenen, `gore.ts` gemeinsame Teile (Spritzer, Lachen, Wunden auf der Haut, Waffe in der Hand).
- **Zerlegen:** `dismember.ts` teilt jede Figur zur Laufzeit in elf Teile (Kopf, Brust, Bauch, Arme, Unterarme, Ober- und Unterschenkel) und schließt die Schnitte mit Fleisch und Knochen; das Modell bleibt unberührt. Abgetrenntes behält die Pose des Augenblicks, fliegt und bleibt liegen.
- **Zeitleiste:** Alles ist eine Funktion der Zeit, auch rückwärts und in Einzelbildern. *Effekte* aus zeigt nur beide Clips mit ganzen Figuren.
- **Figuren:** jede mit Kampfpaket als Sieger und Verlierer, wählbar unter *Figur* → *Gegner*. Krösus blutet flüssiges Gold.
- **Reduzierte Bewegung:** halber Ausschlag am Seil, weniger Tropfen, keine Schweife und Blitze; Schläge, Zerlegen und Endbild bleiben.
- **Im Spiel:** Web nutzt dieselben Dateien, Unity eigene Fassungen von Zerlegen und Zeichnung ([Aufbau](../../UnityGames.md#große-fatalities)). Der Ablauf kommt für beide aus dem Katalog. Mit reduzierter Bewegung zeigt das Spiel nur das Endbild.
- **Grenzen:** Die Bildrate auf echten Handys ist nicht gemessen.

## The Hot Mili: eigene Haltung und Schläge

Ihr Thema ist Feuer. Sie steht aufrecht und leicht auf den Füßen, die Hände offen, und kämpft aus der Drehung. `lab/mili.fight.glb` enthält alle Kampfclips des Spiels auf ihrem Skelett (31 Knochen, andere Ruhelage), Waffen-, Gegenstands- und Bewegungsclips sowie fünf Clips, die nur sie hat (`gasCloud`, `gasThrow`, `fireBall`, `fireLeap`, `kissStrike`). **Bei den Clips des Spiels sind Dauer, Kontakt und Kettenpunkte wie bei allen**: Sie sieht anders aus, trifft aber wie jede andere Figur.

| Clip | Kennung | Idee |
| --- | --- | --- |
| Glutstand | `fightIdle` | aufrecht, halb seitlich, offene Hände |
| Glut sammeln | `charge` | tief im Stand, die Handflächen kreisen um eine wachsende Glut an der hinteren Hüfte |
| Streichholz | `cheer` | reißt ein Streichholz an, bläst es am Finger aus |
| Funkenschlag | `punch` | peitschender Handrücken mit der vorderen Hand |
| Glutstoß | `cross` | Handballen aus der Hüfte |
| Backpfeife | `hook` | flache Hand im weiten Bogen |
| Stichflamme | `uppercut` | steigt mit gestrecktem Arm senkrecht auf |
| Fersenstoß | `kickFront` | gerader Tritt mit der Ferse |
| Flammenrad | `roundhouseKick` | ganze Drehung auf dem Ballen in den Fersentritt |
| Hitzewelle | `shoulder` | stößt mit beiden Handflächen statt mit der Schulter |
| Supernova | `superPunch` | schleudert die gesammelte Glut mit beiden Händen |
| Feuerring | `sunPulse` | Pirouette wickelt den Ring über dem Kopf auf, beide Hände treiben ihn auseinander |
| Meteorschlag | `meteorHammer` | schöpft Glut vom Boden, überschlägt sich als Feuerball und schlägt mit beiden Handflächen ein |
| Giftwolke | `gasCloud`, im Kampf kurz als `gasThrow` | pupst in die hohle Hand, trägt es mit zugehaltener Nase nach vorn und wirft die Wolke auf den Gegner |
| Feuerball | `fireBall` | hebt Glut auf, zielt mit der offenen Hand und wirft aus einem langen Schritt |
| Glutsprung | `fireLeap` | wickelt sich in einer Drehung in Flammen, verschwindet und schlägt hinter dem Gegner zu |
| Glutwurf | `throwPush` | zieht heran, Knie in den Bauch, dann sprengt eine Flammenwelle aus beiden Handflächen den Gegner weg |

Die übrigen Kampfclips überträgt `restance` (`mili-fight-poses.mjs`) aus der gemeinsamen Haltung in ihre; außer beim Schlagen bleiben die Hände offen. Folgen: Funkenschlag → Glutstoß → Backpfeife, Glutstoß → Stichflamme, Backpfeife → Flammenrad.

### Feuer, Giftwolke und Fatality

Die Effekte gehören nicht zu den Clips. Die Vorschau zeigt sie aus der Zeitleiste, Golden Kombat [im Web](kampfanimationen.md#golden-kombat-im-web) aus dem Stand der Regeln (`src/three/miliFight.ts`), mit einer kurzen Fassung der Giftwolke für den laufenden Kampf. In Unity fehlen sie.

| Attacke | Effekt |
| --- | --- |
| Glutstand, Glut sammeln, Streichholz | Flämmchen in den Händen; Feuerkugel, die Funken ansaugt; Zündholzflamme, die sie ausbläst |
| Funkenschlag, Glutstoß, Backpfeife | Feuerpeitsche, Feuerstoß aus der Hand, Feuerfächer |
| Stichflamme, Fersenstoß, Flammenrad | Feuersäule aus dem Boden, Feuer unter der Sohle, Flammenspur mit Ring am Standfuß |
| Hitzewelle, Supernova, Feuerring | brechende Feuerwelle, Explosion, aufgewickelter Ring, der über den Boden ausläuft |
| Meteorschlag | Glut vom Boden, Feuerball mit Schweif, glühender Krater, Feuersäule und Feuerring, kleine Meteore |
| Giftwolke | grünes Gas in der Hand, Wolke um den Kopf des Gegners |
| Feuerball, Glutsprung, Glutwurf | fliegende Feuerkugel mit Schweif, Stichflamme an Anfang und Ziel des Sprungs, Flammenwelle aus den Händen |

- **Giftwolke:** Der Gegner hustet, taumelt, kippt steif nach hinten um (`gassed`), steht wieder auf und bleibt 1,5 s benebelt, mit Sternen um den Kopf.
- **Fatality „Brennender Luftkuss“** (`kissStrike` und `kissVictim`, Abstand 2,05 m): Große Gaswolke, brennender Luftkuss, Explosion. Der Verlierer verkohlt und verbrennt von oben nach unten bis aufs Skelett. Es betrachtet seine Hände, zuckt mit den Schultern und fällt zu einem Haufen zusammen. Die Kamera geht mit.
- **Gegner:** Ihre Clips für beide Skelettfamilien stehen in `lab/mili-foe.*.glb`; Mili trifft in Feuerball, Glutsprung, Glutwurf, Meteorschlag, Supernova, Feuerring, Hitzewelle und Giftwolke einen Gegner.
- **Zeiten und Orte** kommen aus den Marken des Katalogs (`src/three/miliScene.ts`). **Zeichnung:** Flammen, Gas und Rauch sind Partikel mit eigenem Shader (`fireEffects.ts`), je Attacke zusammengesetzt in `miliEffects.ts`, die Fatality in `fireKiss.ts`. `burnAway.ts` brennt jede Figur samt Kleidung weg, ohne ihre Materialien zu ändern; `skeletonBody.ts` baut die Knochen aus den Gelenken der Figur, auch wenn sie aus festen Teilen statt einer Haut besteht. Alles hängt nur vom Zeitpunkt ab, die Zeitleiste läuft also auch rückwärts.
- **Reduzierte Bewegung:** halb so viele Flammen, feste Kamera, ohne Blitze, Funken, Druckwellen und Meteore.

## Feste Körper

Ein Clip kennt nur den Körper, für den er gezeichnet ist. Auf breiteren, kleineren oder gerüsteten Figuren stecken Hände im Rumpf, zu zweit stehen Körper ineinander. Die Vorschau korrigiert das für jede Figur, jeden Clip und jedes Paar, ohne die Clips zu ändern; die [Spielpakete](#spielpakete) haben die Korrektur eingerechnet:

1. **Körper messen** (`src/three/bodySolver.ts`, `Body.of`): Jede Figur bekommt aus ihrem eigenen Mesh einen Umriss je Körperteil, samt Kleidung, Rüstung und Kopfbedeckung. Haare und Umhänge zählen nicht.
2. **Abstand** (`src/three/pairFit.ts`, nur zu zweit): Der Angreifer steht so, dass seine Treffer die Oberfläche erreichen und sich Köpfe und Rümpfe nie überschneiden. In den Kombos weicht stattdessen das Ziel.
3. **Glieder** (`solveTrack`): Arme und Beine weichen dem eigenen und dem fremden Körper aus, Knochenlängen und Schultern bleiben. Hammerfäuste landen auf dem höchsten Punkt des Kopfs. Der ganze Clip wird einmal vorab mit 60 Schritten je Sekunde gelöst und über die Zeit geglättet, damit keine Hand springt; beim Abspielen wird die Korrektur nur noch angewendet.

Gemessen an den echten Dreiecken (`scripts/body-overlap.ts`), jedes Bild der 55 Clips aus Stufe 1 bis 4. Als Überschneidung zählt alles über 1,2 cm:

| Figur | Bilder vorher | Bilder jetzt | tiefste Stelle jetzt |
| --- | ---: | ---: | ---: |
| MC Goldie | 75,6 % | 0,1 % | 2,5 cm |
| Lil Schmidt (Claude) | 63,7 % | 0,2 % | 1,3 cm |
| Krösus | 57,9 % | 0 % | 0,9 cm |
| TheGoldenSchmidt | 44,9 % | 2,3 % | 3,1 cm |
| Kiki Komet | 36,0 % | 0 % | 1,2 cm |
| Wikinger Max (Claude) | 34,7 % | 0 % | 0,9 cm |
| TheGoldenSchmidt (Claude) | 12,5 % | 0 % | 0,9 cm |
| Wikinger Max | 11,2 % | 0 % | 0,6 cm |

Die Fatality überschnitt sich auf vier gemessenen Paaren in 20 bis 33 % der Bilder, bis 11 cm tief. Jetzt sind es auf 34 Paaren (jede Figur je zweimal Sieger und Verlierer) höchstens 2 von 92 geprüften Bildern, bis 2,9 cm tief.

### Spielpakete

Web und Unity lösen nicht zur Laufzeit. `scripts/assets/solid-clips.ts` rechnet die Korrektur beim Bauen in Arme und Beine der Clips ein, über mehrere Körper desselben Skeletts nacheinander (Kit: Malik, Kiki Komet; Max: Wikinger Max alt und neu, beide TheGoldenSchmidt, Krösus). Tiefste Stelle in allen Clips der Pakete:

| Figur | tiefste Stelle |
| --- | ---: |
| TheGoldenSchmidt (neu), Wikinger Max | 0 cm |
| The Hot Mili, TheGoldenSchmidt | 0,1 / 0,2 cm |
| Wikinger Max (neu), Kiki Komet | 0,5 / 0,6 cm |
| Krösus | 1,8 cm |
| Lil Schmidt, MC Goldie | 1,2 / 1,3 cm |

Die beiden letzten sind breiter als die Körper, nach denen das Kit-Paket gerechnet ist; allein damit stünden ihre Arme mindestens 7,5 cm im Rumpf. Die Kampfspiele laden im Web deshalb je Figur ein Zusatzpaket (`BROAD_PACKS`), das nur die abweichenden Arm- und Beinspuren enthält; fehlt es, gilt das Kit-Paket. In Unity tritt für sie Malik auf.

**Grenzen:** Im freien Kampf trennt nur der Abstand der Regeln die beiden Körper. Rumpf und Kopf bleiben, wie der Clip sie stellt. Umhänge weichen dem Gegner nicht aus. Das Vorabrechnen dauert im Container bis etwa 0,7 s je Paar; auf echten Handys ist es nicht gemessen.

## Methode

Geprüft wurden vier Wege:

- **CC0-Bibliotheken:** passen nur teilweise. Es fehlen Tritte, die Grundhaltung weicht ab und die Ausläufe sind lang.
- **Motion-Capture-Daten:** aus Netz-, Lizenz- und Retargeting-Gründen nicht nutzbar.
- **Blender:** als Python-Paket `bpy` von PyPI installierbar, für Clips aber nicht nötig; genutzt wird es für die [Schmiede-Figuren](figuren-rigged.md#schmiede-figuren).
- **Eigene Posen mit verbessertem Zeitverlauf:** gewählt.

Der Generator übernimmt das bewährte Posensystem aus `max-animation-styles.mjs`: Rotationen relativ zum Elternknochen, Bein-IK mit festen Füßen, Lösung pro Skelett. Neu ist der Zeitverlauf in `combat-pilot-timeline.mjs`:

- **Easing je Abschnitt:** träges Ausholen, explosiver Antritt über `strike` (u^2,4) und `snap` (u³), Bremsen nach dem Kontakt, Überschwingen beim Einrasten.
- **Verzögerung (lag):** nur für Kopf und andere nicht schlagende Glieder, damit der Kontakt nicht später kommt.
- **Takt:** Schlüssel liegen auf Bildgrenzen bei 30 Bildern pro Sekunde.

Gestaltungsregeln für alle Angriffe:

- Ausholen gegen die Schlagrichtung.
- Hüfte und Schulter drehen vor dem Arm.
- Gewicht auf den vorderen Fuß, der hintere Fuß dreht auf dem Ballen.
- Kontaktpose fast gestreckt.
- Durchziehen höchstens zwei Bilder über den Kontakt hinaus.
- Gedeckte Rückkehr in GUARD.

## Qualitätsprüfung

**Sichtprüfung aus der Spielperspektive.** Jeder Clip wurde von der Seite bei Bild 0, an jeder Marke und am Ende gerendert und als Kontaktbogen geprüft. Die Bögen erzeugt [render-combat-sheets.mjs](../../scripts/assets/render-combat-sheets.mjs), auf Wunsch mit der bisherigen Fassung in gleicher Phase darunter. Geprüfte Figuren:

- Basismensch
- Kiki Komet (größerer Kopf, größere Hände und Füße)
- Wikinger Max
- TheGoldenSchmidt mit Tuchknochen

Stufe 2 wurde ebenso geprüft: Basismensch von der Seite, Kiki Komet, Wikinger Max und TheGoldenSchmidt von vorn, geänderte Clips nach jeder Korrektur erneut.

Zusätzlich wurden die Kombos mit Ziel bei jedem Kontaktbild sowie Hochformat (390 und 412 px) und Querformat (915 × 412) in der App geprüft. Daraus entstandene Korrekturen:

- **Haken:** Die Drehrichtung war umgekehrt. Außerdem haben Ellbogen und Vortrieb gefehlt, sodass der Haken von der Seite wie eine Gerade wirkte.
- **Aufwärtshaken:** Die Faust lag zu weit außen.
- **Parade:** Sie wurde neu angelegt, weil die Bewegung entlang der Kameraachse von der Seite nicht lesbar war.
- **Sonnenbeben:** Die Arme lagen waagerecht statt am Boden.
- **Sonnenpuls, Sonnenbeben, Körpercheck:** Der Kontakt kam wegen der Armverzögerung zu spät.

**Durchdringung.** Glieder dürfen weder den eigenen Körper noch das Ziel durchdringen. [bodyContact.ts](../../src/three/bodyContact.ts) bildet dafür jedes Glied als konische Kapsel aus dem Mesh nach und prüft die per CPU gehäuteten Körperpunkte jedes Bildes dagegen.
- **Am eigenen Körper geprüft:** Arm gegen anderen Arm und gegen Kopf, Bein gegen alles. Grenze: höchstens 40 % des Gliedradius tief.
- **Nicht in diesen Tests:** Arm gegen Rumpf und Arm gegen Oberschenkel, weil das Kapselmaß dort die Tiefe überschätzt. Das misst `combat-solid-test.ts` an den echten Dreiecken, nach der Korrektur durch [Feste Körper](#feste-körper). Die Rohclips überschneiden sich dort (siehe [Einschränkungen](#bekannte-einschränkungen)).
- **Am Ziel geprüft:** höchstens 2,5 cm in Kopf oder Rumpf in jedem Bild der Kombos.

Daraus entstandene Korrekturen:
- **Körpercheck:** Die Unterarme kreuzten sich vor der Brust. Sie liegen jetzt angelegt nebeneinander.
- **Rempler:** Die Arme drückten beim Ausholen und im Stoß ineinander.
- **Sonnenpuls und Sonnenbeben:** Die Fäuste verschmolzen beim Sammeln, Laden und Aufschlagen. Sie bleiben jetzt getrennt.
- **Block-Aufprall, Parade, Gerade, Jab, Aufwärtshaken:** Die Deckungsfaust drückte ins Gesicht oder in den anderen Arm.
- **Haken:** Er reicht jetzt so weit wie die Gerade, mit mehr Hüftvortrieb, offenerem Ellbogen und stärkerer Drehung. Vorher traf er nach der Geraden ins Leere.
- **Leichter Treffer:** Die Deckung schließt zuletzt, damit der nächste Schlag der Kombo die Deckung trifft statt den Körper.
- **Rundtritt-Kombo:** Das Ziel stand fest in 0,86 m Abstand, deshalb verschwand der Fuß im Körper. Seither stellt die Bühne den Abstand je Treffer (siehe [Kombos](#kombos)).

**Automatisch:** [combat-pilot-test.ts](../../scripts/combat-pilot-test.ts) läuft mit `npm run test:rules` und prüft:

- Katalog und Kombos
- Bindung jeder Spur an Kit-Skelett, Max und TheGoldenSchmidt
- Dauern
- Übergangsposen und Schleifen
- Kontaktbild an der Stelle größter Streckung, höchstens zwei Bilder Durchziehen
- Mindeststreckung je Angriff
- kein Fuß unter dem Boden
- Silhouetten von Sonnenbeben, Starker Treffer und Landung
- Durchdringung des eigenen Körpers in jedem Bild jedes Clips, auf Basismensch, Basisfrau und Wikinger Max
- Kombos: Durchdringung des Ziels, jeder Treffer kommt an, das Ziel rückt nie vor, der Angreifer rückt höchstens 5 cm nach

[combat-pilot2-test.ts](../../scripts/combat-pilot2-test.ts) prüft Stufe 2 ebenso, dazu:

- Kontakte in den Trefferfenstern von Super Schulterkampf
- Übergangsposen der Stufe 2; der Superschlag trifft bei `chain.in` die Ladepose
- kein Körperteil unter dem Boden, nicht nur die Füße (ausgenommen Clips, die in der Luft beginnen)
- Silhouetten: hoher Tritt über Schulterhöhe, tiefer Tritt unter Kniehöhe, Ducken und Liegen senken den Kopf, Blockbruch öffnet die Deckung
- Folgen: Reaktionsreihenfolge des Ziels, Durchdringung, jeder Treffer kommt an, das Ziel rückt nur nach seiner Erholung vor

Der Fall *Kampf-Pilot* in [figure-gallery.spec.ts](../../tests/browser/figure-gallery.spec.ts) prüft:

- Laden erst beim Öffnen
- Bisher, Neu und Beide
- Bildschritt und Phasenanzeige
- Kombo mit und ohne Ziel, Abstand je Treffer
- Wechsel auf das Max-Skelett
- Bewertung
- Rückkehr
- genau vier Paketabrufe, keine Bindungsfehler

[combat-pilot3-test.ts](../../scripts/combat-pilot3-test.ts) prüft Stufe 3 mit denselben Grenzwerten für Selbstberührung, Boden und Folgen, dazu:

- Kontakte in den Trefferfenstern beider Spiele, Griff spätestens bei `GK.throwAt`, Dauern höchstens zwei Bilder neben dem Zug
- Übergangsposen GUARD, AIR und TUMBLE (Ende von `airHit` aus Stufe 2)
- Standfuß der Züge mit Schritt: Gleitgeschwindigkeit ab `footDown` höchstens 15 % neben der Wurzelgeschwindigkeit des Spiels
- Silhouetten: Fußfeger auf Knöchelhöhe aus der Hocke, Luft-Kinnhaken über den Kopf, Hammerfaust von über dem Kopf, Schulterwurf mit beiden Händen über dem Kopf, Stoßwurf mit beiden Händen voran, Geworfener kopfüber
- Folgen: Nach einem Zug mit Schritt darf der Angreifer um den Weg nachrücken, den das Spiel ihn nach dem Kontakt noch schiebt (Laufschlag: 16 cm bei 1,65 m)

[combat-pilot4-test.ts](../../scripts/combat-pilot4-test.ts) prüft Stufe 4 mit denselben Grenzwerten für Selbstberührung und Boden, dazu:

- Dauer, Kettenpunkte und Übergangsposen wie Stufe 1, Aufwärtshaken im Trefferfenster von `up`
- Silhouetten gegen Stufe 1 (Werte oben), Bindung an alle Figuren mit Max-Skelett samt Schmiede-Figuren
- Fatality: gleiche Länge, Reihenfolge, Hammerfäuste über dem Kopf, der Schwung dringt in den Kopf ein, Fang über Kopfhöhe; beim Abtrennen geht kein Dreieck verloren, und die Figur lässt sich wieder zusammensetzen

[combat-pilot6-test.ts](../../scripts/combat-pilot6-test.ts) prüft Stufe 6 samt Beginn und Treffer der Effekte aller zwölf Spezialangriffe, beider früheren Ultis und zweier Fatalities gegen die Regeln von Golden Kombat (nur gelesen):

- Kontakt und Dauer der Bodenzüge höchstens ein halbes Bild neben dem Zug; Luftschläge stehen höchstens drei Bilder nach Beginn des Trefferfensters
- Geschosse verlassen die Hand vor dem Körper auf ihrer Höhe, Handfläche am Boden, Hochreißen mit der Säule, Einrollen vor dem Versetzen
- Schritte: Tempo je Fraktion, Flug während des Schubs, weiter tiefer Schritt, Kopf beim Ausweichen vom Gegner weg
- Standfuß vom Kontakt bis zur Erholung fest, Übergangsposen, Boden (1,5 cm) und Arme höchstens 3 cm im Rumpf

[combat-pilot7-test.ts](../../scripts/combat-pilot7-test.ts) prüft Stufe 7 mit denselben Grenzwerten für Übergangsposen, Standfuß, Boden und Rumpf: beide Kontakte in den Trefferfenstern, Aufschlag zur Landung der Regeln, Silhouetten (Sichel in der Luft, Hände am Boden, Arme nach beiden Seiten), deutlicher Unterschied zum Meteorhammer und die Szene mit Gegner.

[combat-pilot8-test.ts](../../scripts/combat-pilot8-test.ts) prüft Stufe 8 mit denselben Grenzwerten für Übergangsposen, Standfuß, Boden und Rumpf, auch für die beiden Clips von The Hot Mili:

- Kontakte und Dauern gegen die Regeln (nur gelesen), der Schlag der Szene höchstens 40 ms nach dem Regelmoment
- Silhouetten je Clip und deutlicher Unterschied zur geliehenen Bewegung

[combat-pilot9-test.ts](../../scripts/combat-pilot9-test.ts) prüft Stufe 9 auf vier Paaren (schlank, breit, mit Umhang, Krösus), eines davon auch mit reduzierter Bewegung:

- Reihenfolge der Momente, Schläge auf den Kontakten der Clips, jedes Teil fällt genau einmal und mit einem Schlag
- Waffe bei jedem Schlag am Ziel, Schlinge am Hals, Füße über dem Boden, jeder Keulenschlag schwingt weiter aus als der vorige
- beim Zerlegen geht kein Dreieck verloren, danach ist die Figur wieder ganz; liegende Teile stecken nicht im Boden
- die Zeitleiste zeigt rückwärts dasselbe wie vorwärts

[combat-solid-test.ts](../../scripts/combat-solid-test.ts) prüft [Feste Körper](#feste-körper) an den echten Dreiecken: alle Clips auf sechs Figuren und die Fatality auf sieben Paaren.

- keine Stelle tiefer als 3,5 cm, höchstens 3 % der Bilder tiefer als 1,2 cm
- keine Korrektur springt
- der Schlag in den Magen kommt an

[pilot-themes-test.ts](../../scripts/pilot-themes-test.ts) prüft die Ordnung der Vorschau: jede Animation aller Kataloge genau einmal, alle Spezialangriffe der Zugliste mit Szene, dazu Ultis und Fatalities, jede Fassung in ihrem Paket auf beiden Skeletten und die bisherigen Notenschlüssel. *Im Spiel* muss die Fassung sein, deren Bewegung in den [Spielpaketen](#spielpakete) am nächsten liegt.

Die Smartphone-Fälle *Kampf-Pilot* in [figure-gallery.spec.ts](../../tests/browser/figure-gallery.spec.ts) prüfen:

- alle Themen ohne Scrollen, das Blättern und dass zu Beginn nur die Pakete der ersten Animation laden
- alle zwölf Spezialangriffe, beide Schritte, Ultis, frühere Ultis und frühere Fatalities über ihre ganze Zeitleiste
- der Sichelmond mit beiden Treffern und Effekt auf beiden Skeletten und auf The Hot Mili
- die acht Angriffe der Stufe 8 mit Effekt und Gegner auf Max und The Hot Mili, die geliehene Bewegung allein und daneben
- Fassungen nebeneinander auf beiden Skeletten, Noten und Tabelle, 320 × 568 und 915 × 412
- alle Folgen mit Ziel, Würfe und Fatality mit gewähltem Gegner
- Galgen und Goldene Statue der Stufe 9 mit Marken, Wechsel zur früheren Fassung, eigener Note, gewähltem Gegner und reduzierter Bewegung
- The Hot Mili mit ihrem Thema *Flammen*, antwortenden Gegnern und ihrer Fatality auf beiden Skeletten

Beide Stufentests prüfen zuerst die unveränderten Pakete und dann die Kombination aus Pilot und Codex mit denselben Grenzwerten. Ein [gemeinsamer Testhelfer](../../scripts/combat-codex-check.ts) prüft zusätzlich die Zuordnung, Übergänge und Abweichung der Spuren.

## Retargeting

- Eine Choreografie wird pro Skelett getrennt gelöst: für das Kit-Skelett aus `anims.glb` und für das Max-Skelett aus `max_hornhelm.glb`. Hüfthöhe, Beinlängen und IK-Ziele stammen aus dem jeweiligen Skelett. Die Animationen binden über Knotennamen; Pfade und Wurzeln entsprechen den bisherigen Paketen.
- Kit-Figuren mit abweichenden Proportionen (Kiki Komet, Rapper) verwenden dasselbe Paket; die breiten bekommen im Web [Zusatzpakete](#spielpakete).
- TheGoldenSchmidt verwendet das Max-Paket. Die Vorschau schließt seine Fäuste über die Modellform `Fist_R`. Tuch- und Augenknochen bleiben unanimiert.
- Die geschlossene Faust der Kit-Figuren stammt wie bisher aus `Punch_Cross`.
- Der Mili-Entwurf und die klassischen Figuren erhalten kein Kampfpaket.

## Dateien, Größen und Reproduktion

| Datei | Inhalt | Größe |
| --- | --- | ---: |
| [combat-pilot.kit.glb](../../public/models/lab/combat-pilot.kit.glb) | 21 Clips, Kit-Skelett | 776.716 B |
| [combat-pilot.max.glb](../../public/models/lab/combat-pilot.max.glb) | 21 Clips, Max-Skelett | 436.904 B |
| [combat-pilot2.kit.glb](../../public/models/lab/combat-pilot2.kit.glb) | 21 Clips der Stufe 2 und 3 Hilfsclips (`fightIdle`, `blockHigh`, `jumpStart`), Kit-Skelett | 866.516 B |
| [combat-pilot2.max.glb](../../public/models/lab/combat-pilot2.max.glb) | dasselbe, Max-Skelett | 481.156 B |
| [combat-pilot3.kit.glb](../../public/models/lab/combat-pilot3.kit.glb) | 7 Clips der Stufe 3 und 5 Hilfsclips (`fightIdle`, `jumpStart`, `cross`, `hitLight`, `hit`), Kit-Skelett | 439.880 B |
| [combat-pilot3.max.glb](../../public/models/lab/combat-pilot3.max.glb) | dasselbe, Max-Skelett | 241.780 B |
| [combat-pilot4.kit.glb](../../public/models/lab/combat-pilot4.kit.glb) | 6 Clips der Stufe 4 und 5 Hilfsclips (`fightIdle`, `punch`, `cross`, `hitLight`, `hit`), Kit-Skelett | 462.708 B |
| [combat-pilot4.max.glb](../../public/models/lab/combat-pilot4.max.glb) | dasselbe, Max-Skelett | 280.920 B |
| [combat-pilot5.kit.glb](../../public/models/lab/combat-pilot5.kit.glb) | 12 Clips der Stufe 5 und 4 Hilfsclips (`punch`, `hitLight`, `hit`, `knockdown`), Kit-Skelett | 525.336 B |
| [combat-pilot5.max.glb](../../public/models/lab/combat-pilot5.max.glb) | dasselbe, Max-Skelett | 334.660 B |
| [combat-pilot6.kit.glb](../../public/models/lab/combat-pilot6.kit.glb) | 8 Clips der Stufe 6 und `fightIdle`, Kit-Skelett | 301.440 B |
| [combat-pilot6.max.glb](../../public/models/lab/combat-pilot6.max.glb) | dasselbe, Max-Skelett | 185.676 B |
| [combat-pilot7.kit.glb](../../public/models/lab/combat-pilot7.kit.glb) | Sichelmond und `fightIdle`, Kit-Skelett | 76.560 B |
| [combat-pilot7.max.glb](../../public/models/lab/combat-pilot7.max.glb) | dasselbe, Max-Skelett | 52.108 B |
| [combat-pilot8.kit.glb](../../public/models/lab/combat-pilot8.kit.glb) | 7 Clips der Stufe 8 und Hilfsclips, Kit-Skelett | 290.512 B |
| [combat-pilot8.max.glb](../../public/models/lab/combat-pilot8.max.glb) | dasselbe, Max-Skelett | 192.312 B |
| [combat-pilot9.kit.glb](../../public/models/lab/combat-pilot9.kit.glb) | 4 Clips der Stufe 9 und Hilfsclips, Kit-Skelett | 337.872 B |
| [combat-pilot9.max.glb](../../public/models/lab/combat-pilot9.max.glb) | dasselbe, Max-Skelett | 256.316 B |
| [mili.fight.glb](../../public/models/lab/mili.fight.glb) | 109 Clips auf dem Skelett von The Hot Mili, für Galerie, Web und Unity | 1.086.064 B |
| [mili-foe.kit.glb](../../public/models/lab/mili-foe.kit.glb), [mili-foe.max.glb](../../public/models/lab/mili-foe.max.glb) | 9 Clips ihrer Gegner für Vorschau und Web (`gassed`, `kissVictim`, sieben Reaktionen) | 363.512 / 232.468 B |
| `lil_schmidt`, `mc_goldie` `.fight.glb` in [public/models/lab](../../public/models/lab) | Zusatzpakete der breiten Figuren, nur Arm- und Beinspuren, fürs Web | 324.376 / 326.964 B |
| [combat.kit.glb](../../public/models/combat.kit.glb), [combat.max.glb](../../public/models/combat.max.glb) | bisherige 42 Clips, unverändert | 1.544.196 B / 1.208.660 B |

Die vier Codex-Pakete setzen sich wie folgt zusammen.

| Datei | Inhalt | Vorher | Jetzt |
| --- | --- | ---: | ---: |
| [combat-pilot-codex.kit.glb](../../public/models/lab/combat-pilot-codex.kit.glb) | Stufe 1, 9 Varianten, Kit | – | 335.540 B |
| [combat-pilot-codex.max.glb](../../public/models/lab/combat-pilot-codex.max.glb) | Stufe 1, 9 Varianten, Max | – | 184.624 B |
| [combat-pilot2-codex.kit.glb](../../public/models/lab/combat-pilot2-codex.kit.glb) | Stufe 2, 8 Varianten, Kit | – | 300.392 B |
| [combat-pilot2-codex.max.glb](../../public/models/lab/combat-pilot2-codex.max.glb) | Stufe 2, 8 Varianten, Max | – | 164.540 B |

Die Pilotdateien liegen in `models/lab/` und damit außerhalb des PWA-Vorabspeichers. Die PWA speichert die beiden Kampfpakete für das Spiel zusätzlich zu den bisherigen Vergleichspaketen.

Die Quellen sind versioniert:

- [Posen und Katalogeinträge](../../scripts/assets/combat-pilot-poses.mjs)
- [Zeitverlauf](../../scripts/assets/combat-pilot-timeline.mjs)
- [Posen und Katalogeinträge Stufe 2](../../scripts/assets/combat-pilot2-poses.mjs), [Stufe 3](../../scripts/assets/combat-pilot3-poses.mjs), [Stufe 4](../../scripts/assets/combat-pilot4-poses.mjs), [Stufe 5](../../scripts/assets/combat-pilot5-poses.mjs), [Stufe 6](../../scripts/assets/combat-pilot6-poses.mjs), [Stufe 7](../../scripts/assets/combat-pilot7-poses.mjs), [Stufe 8](../../scripts/assets/combat-pilot8-poses.mjs), [Stufe 9](../../scripts/assets/combat-pilot9-poses.mjs) und [The Hot Mili](../../scripts/assets/mili-fight-poses.mjs)
- [Generator](../../scripts/assets/build-combat-pilot.mjs): erzeugt je Stufe beide GLBs und `combatPilot.json` bzw. mit `--stage=2` bis `--stage=9` `combatPilot2.json` bis `combatPilot9.json`
- [Spielpakete](../../scripts/assets/build-fight-anims.mjs) für Web und Unity samt `CombatClips.json`, [Milis Paket](../../scripts/assets/build-mili-fight.mjs) samt `combatPilotMili.json`, [Zusatzpakete der breiten Figuren](../../scripts/assets/build-broad-fight.mjs); alle mit [festen Körpern](../../scripts/assets/solid-clips.ts)
- [Kontaktbögen](../../scripts/assets/render-combat-sheets.mjs): rendert Clips auf Galeriefiguren in Chromium, ohne App-Build; Optionen im Dateikopf

Vorschau: Themen und Fassungen in `src/figures/pilotThemes.ts`, Ansicht in `src/screens/CombatPilotView.tsx`, Bühne in `src/three/combatPilot.ts`; Körpermodell der Tests und Kombo-Abstand: `src/three/bodyContact.ts`; Korrektur der Überschneidungen: `src/three/bodySolver.ts` und `src/three/pairFit.ts`.

```sh
node scripts/assets/build-combat-pilot.mjs            # --probe: Gelenkpositionen an den Marken, --only=hook,uppercut
node scripts/assets/build-combat-pilot.mjs --stage=2  # GROUND_LOG=getUp: Bodenanhebung je Bild
node scripts/assets/render-combat-sheets.mjs --stage=2 --clips=getUp --figures=rig_malik,rig_max --views=side,front --old
# Separate Ausgaben, ohne --codex bleiben die bisherigen Befehle gültig
for n in 1 2; do
  node scripts/assets/build-combat-pilot.mjs --stage=$n --codex
  node scripts/assets/render-combat-sheets.mjs --stage=$n --codex --figures=rig_malik,rig_max,rig_kiki_komet,rig_sonnenschmied --views=side,angle --old --size=190 --cols=16
done
npx tsx scripts/combat-pilot-test.ts
npx tsx scripts/combat-pilot2-test.ts                 # PILOT_DEBUG=1 für Messwerte
node scripts/assets/build-combat-pilot.mjs --stage=3
node scripts/assets/render-combat-sheets.mjs --stage=3 --figures=rig_malik,rig_max,rig_kiki_komet,rig_sonnenschmied --views=side,angle --old
npx tsx scripts/combat-pilot3-test.ts                 # PILOT_DEBUG=1: Streckung, Standfuß, Abstand
node scripts/assets/build-combat-pilot.mjs --stage=4
node scripts/assets/render-combat-sheets.mjs --stage=4 --figures=rig_malik,lab_schmidt_forge --old
npx tsx scripts/combat-pilot4-test.ts                 # PILOT_DEBUG=1: Silhouetten, Treffer der Fatality
node scripts/assets/build-combat-pilot.mjs --stage=5
npx tsx scripts/assets/build-fight-anims.mjs          # Spielpakete, nach jeder Änderung an Posen; --only=shadowMoon,…: nur diese Clips neu, alle anderen bleiben, wie sie sind
npx tsx scripts/assets/build-mili-fight.mjs           # The Hot Mili und ihre Gegner, ebenso; --foe: nur die Gegner
npx tsx scripts/assets/build-broad-fight.mjs          # breite Figuren, nach build-fight-anims.mjs
npx tsx scripts/combat-pilot5-test.ts                 # PILOT_DEBUG=1: tiefste Stelle im Rumpf, vorher und jetzt
node scripts/assets/build-combat-pilot.mjs --stage=6
npx tsx scripts/combat-pilot6-test.ts                 # PILOT_DEBUG=1: Startpunkte, Silhouetten, Boden
node scripts/assets/build-combat-pilot.mjs --stage=7
npx tsx scripts/combat-pilot7-test.ts                 # PILOT_DEBUG=1: Silhouetten, Rumpf, Boden
node scripts/assets/build-combat-pilot.mjs --stage=8
node scripts/assets/render-combat-sheets.mjs --stage=8 --figures=rig_malik,rig_max --views=side,front  # --mili: ihre Clips
npx tsx scripts/combat-pilot8-test.ts                 # PILOT_DEBUG=1: Silhouetten, Rumpf, Boden
node scripts/assets/build-combat-pilot.mjs --stage=9
npx tsx scripts/combat-pilot9-test.ts                 # Ablauf, Boden, Schläge, Schnitte
node scripts/assets/build-combat-pilot.mjs --stage=9
npx tsx scripts/combat-pilot9-test.ts rig_malik:rig_max # ein Paar; ohne Angabe alle, PILOT_DEBUG=1: Schlag, Schlinge, Boden
npx tsx scripts/mili-fight-test.ts
npx tsx scripts/combat-solid-test.ts rig_max:rig_malik # Überschneidung; ohne Angabe alle, PILOT_DEBUG=1 nennt die Stellen
npx tsx scripts/combat-solid-test.ts rig_max@          # dasselbe im Spielpaket
npm run test:rules
npm run build
npm run test:screens
npm run test:browser -- tests/browser/figure-gallery.spec.ts --timeout=240000
```

## Bekannte Einschränkungen

- **Spielpakete** vor der WebGL-Kompression mit allen Schlüsseln der Waffenangriffe und Zauberhaltung. `fight_anims.glb` wächst von 2.210.780 auf 2.252.796 Bytes, `max_fight.glb` von 1.483.200 auf 1.588.164 Bytes. Mit Stufe 5, Meteorhammer und Fatality sind es 2.698.168 und 1.949.724 Bytes, mit Stufe 6 2.951.448 und 2.113.692 Bytes, mit Stufe 7 2.974.808 und 2.139.084 Bytes, mit den Clips der Flammenteufel und Stufe 8 3.181.384 und 2.564.224 Bytes. [Kompakt gespeichert](figuren-rigged.md) sind es 914.824 und 912.260 Bytes, mit Stufe 9 1.042.240 und 1.042.036 Bytes. Vite übernimmt die Dateien unverändert.
- **Sonnenschmied:** Sein Tuch folgt dem Körper ohne eigene Nachbewegung.
- **Starker Treffer:** `hit` ist ein stehender Taumel. Für Niederschlag und Umfallen im Plattformkampf passt weiterhin die bisherige Fassung.
- **Sprungkick:** `jumpKick` enthält nur die Luftphase. Absprung und Landung kommen aus `jumpStart` und `land`.
- **Geräte:** Bewertet wurde nur in Software-Rendering und Emulation. Flüssigkeit auf echten Handys ist nicht belegt.
- **Gestaltungsgrenze:** Die Clips nutzen keine Finger- oder Gesichtsanimation und keine Root Motion.
- **Rohclips der Stufen 1 bis 4 überschneiden sich:** Ohne [Feste Körper](#feste-körper) stecken Arme im eigenen Rumpf, bei `cross` im Mittel 9 cm. Die Posen der Stufe 5 liegen auch ohne Korrektur höchstens 3 cm an; im Spiel gelten die [Spielpakete](#spielpakete).
- **Nachrücken:** Wo ein Schlag zu kurz ist, gleitet der Angreifer in der Vorschau ohne Schritt nach, bei breiten Figuren bis etwa 14 cm. In der Folge *Tief, dann hoch* gleitet stattdessen das Ziel aus der Kampfhaltung vor.
- **Stufe 2, Sonnenschmied:** Sein Tuch verdeckt ihn mitten in der Rolle teilweise.
- **Stufe 2, Dauern:** Superschlag, Tritte, Rolle und Stampfer-Aufprall weichen um 17–80 ms von den Zügen in Super Schulterkampf ab, die Kontakte liegen aber in den Fenstern.
- **Stufe 2, Pause:** In *Tief, dann hoch* hält der Angreifer zwischen den Tritten 250 ms die Kampfhaltung; das ist eine Einstellung der Folge, nicht des Clips.
- **Stufe 3, Schritt in der Vorschau:** Die Vorschau bewegt die Wurzel nicht; der Standfuß von Laufschlag und Hammerfaust gleitet dort sichtbar zurück. Im Spiel steht er.
- **Stufe 5, Würfe im Spiel:** Der Griff sitzt auf Figuren üblicher Breite. Auf Krösus greift der Schulterwurf 14 cm neben die Armachse, weil seine Arme dicker sind.
- **The Hot Mili:** Wie flüssig Feuer und Gas auf echten Handys laufen, ist nicht belegt. Die Finger bewegen sich nicht einzeln. Ihr Kleid folgt den Beinen ohne eigene Nachbewegung.
- **Stufe 3, Schwerthiebe in der Luft:** `swordAir` und `swordAirDown` fehlen noch; sie brauchen eine Schwert-Requisite in der Vorschau.
- **Stufe 6, Hand am Boden:** Kit-Figuren haben kürzere Arme als Max. In der Schattenfontäne bleibt ihre Hand etwa 3 cm über dem Boden, Max’ Hand berührt ihn.
- **Spielpaket Kit:** Seine Arme und Beine sind an Jonas, Lena und Kiki Komet nachgeführt. Jonas und Lena gibt es nicht mehr, der Generator rechnet inzwischen mit Malik und Kiki Komet. Ein Lauf ohne `--only` ändert deshalb 44 abgenommene Clips, einen Unterarm um bis zu 37°; das gehört vorher angesehen.
- **Stufe 9, Umhänge:** Beim Zerlegen gehört der Umhang ganz zu dem Teil, an dem er hängt; er reißt nicht.
- **Stufe 4, Umhänge:** Der Umhang der Schmiede-Figuren reagiert auf Körper und Boden, nicht auf den Gegner.

## Integrationshinweise für das Kampfsystem

[Unity-Build und Prüfung](../../UnityGames.md#kampfanimationen-für-unity). Kampfregeln und Move-Tabellen bleiben unverändert. `FightMotion.json` enthält die gemeinsamen Zuordnungen. Die Kontaktmarken der Spielauswahl stehen in `CombatClips.json`.

- **Kennungen** werden über `CombatClip.cs` auf Animator-Zustände abgebildet. Für `punch` gilt `k_jab`, für `cheer` gilt `k_victory`.
- **Auswahl** je Skelett in `build-fight-anims.mjs` (`GAME` in `combat-pilot9-poses.mjs`): die 12 Clips der Stufe 5, sonst die Codex-Varianten und Pilotclips der Stufen 1 bis 4 in der neuen Haltung, dazu die Stufen 6 bis 9. Galerie und Unity nutzen denselben Generator `bake-combat.mjs`.
- **Unity-Ausdünnung:** Die Waffenangriffe, der Wurf und die Pilotclips behalten ihre Schlüssel. Das erhält auch kurze Kontaktposen.
- **Kontaktmarken:** Die Marken stellen Kontaktposen dar und legen keine Trefferfenster fest. Bei Abweichungen werden Marken oder Zeitwerte angepasst; die Hitbox wird nicht an die Animation gekoppelt.
- **Ketten in Unity** verwenden die Übergangsmarken `linkIn` und `linkOut` aus `chain.in` und `chain.out`. `CombatPose` blendet von der zuletzt gezeigten Körperhaltung in den Folgeschlag. Die Überblendung dauert im Schulterkampf höchstens 55 ms und in Golden Kombat höchstens 50 ms. Sie endet vor dem Kontakt. Mehrfachtreffer teilen die Bewegung in der Pause zwischen zwei Trefferfenstern.
- **Landung und Aufstehen** folgen der Spielzeit. Bei einem Sturz im Schulterkampf beginnt `knockdown` am Bodenmarker und federt 100 ms aus. `getUp` nutzt die übrigen 400 ms. Der stehende Treffer bleibt `hit`, in der Luft reagiert die Figur mit `airHit`.
- **Abstand und Rückstoß:** Die Kontaktposen treffen nur ohne Durchdringung, wenn das Spiel den Abstand hält: Rückstoß je Treffer und ein Mindestabstand ab der gemessenen Reichweite (siehe [Kombos](#kombos)). `comboSpacing` zeigt nur die Bühne. Hitboxen und Reichweiten der Kampfregeln bleiben maßgeblich.
- **Superschlag** steigt nach dem Aufladen bei `chain.in` ein. Ohne vorher sichtbare Ladehaltung beginnt er bei Bild 0. Beide Wege erreichen die Streckung im [Trefferfenster](kampfanimationen.md#treffer-und-darstellung).
- **Stufe 2, Halten und Folgen:** Siehe Abspielhinweise in [Stufe 2](#stufe-2-bewegung-abwehr-reaktionen). Liegen und Aufstehen setzen voraus, dass das Spiel die Wurzel am Boden hält; die Clips enthalten keine Root Motion.
- **Stufe 2, Rückstoß:** Die Werte der Vorschau (5, 30 und 12 cm) sind Anhaltspunkte für Pushbox und Rückstoß, keine Regelwerte.
- **Stufe 3:** `FightMotion.json` ordnet `jabRun` und `airUp` ihren Clips zu. `KombatMotion.cs` spielt `hammerFist` für `gFS`, `sweep` für `gDT`, `throwOver` für `gThrow` und `throwPush` für `sThrow`; der Griff liegt beim Wurfzeitpunkt der Regeln. Ein Treffer in der Luft wechselt zu `airHit`. `gFS2` und `sDT` behalten Gerade und tiefen Tritt.
- **Stufe 5, Würfe in Golden Kombat:** `CombatClips.json` enthält `release`, `grip` und `path`. Bis zum Loslassen führt `KombatGame.Views` den Geworfenen auf seinem Weg am Werfer, zum Werfer gedreht (`thrown` bei `gThrow`, `thrownPush` bei `sThrow`); danach geht er in die Flugbahn der Regeln über und landet auf dem Rücken. Der Trefferstopp liegt im Bild des Loslassens.
- **Stufe 6:** `KombatMotion.cs` legt den Kontakt der Bodenzüge auf `shot.at`. `goldDive` und `portKick` beginnen mit dem Zug, laufen in Echtzeit und halten danach die Endpose bis zur Landung; `vanish` liegt vor dem Versetzen. Die Schritte laufen über die Dauer des Zugs. Die Clips stecken auch in den Paketen von Mili und den breiten Figuren.
- **Stufe 7:** `sMond` spielt `shadowMoon` ab dem ersten Bild, denn der Clip beginnt in der Luft; der Aufschlag liegt bei `slam[1]`. Der zweite Treffer (die Klingen) gehört zum selben Clip. Der Clip steckt auch in den Paketen von Mili und den breiten Figuren.
- **Stufe 8:** `gKonter` steigt bei Bild 2 von `goldCounter` ein, der Schild steht ab 70 ms. Beim Schattenschritt liegt das Versinken in Bild 6, passend zur ausgeblendeten Zeit ab 200 ms. Kronensturz, Sichelrutsch, Flammenhaken und Sternschnuppe laufen in Echtzeit und halten danach ihre letzte Pose. `fireHook` und `fireStar` fehlen im Kit-Paket; Unity spielt sie über `KombatMotion.Own` und fällt ohne sie auf Kinnhaken und Goldsturz zurück. Ihr Feuer zeichnen `miliFight.ts` im Web (dieselben Teile wie die Vorschau) und `KombatGame.Fire.cs`. Der Aufschlag der Sternschnuppe beginnt, wenn die Regeln die Figur am Boden melden.
- **Stufe 9:** `build-fight-anims.mjs` schreibt neben den Clips den Ablauf beider Szenen (Momente, Schläge, Schnitte, Pendel, Waffe) nach `FinishScenes.json`. Regeln: `galgen` und `statue` in `FATALITIES`, Länge je Szene in `ms`.
- **The Hot Mili im Spiel:** `fightWorld.ts` lädt `lab/mili.fight.glb` statt des Pakets nach Skelett, Unity dieselbe Datei zur Laufzeit (`LabFigures.cs`, `Spec.fight`). Die Marken kommen für alle aus `CombatClips.json`.
- **Meteorhammer (`gMeteor`):** ↓ + Spezial der Goldenen Garde in der Luft. 1.170 ms, Treffer 490–570 ms: Überkopf, 13 Schaden, Abschuss; verstärkt 18 Schaden und bis 260 ms unverwundbar. Der Clip beginnt im Bild des Abhebens. In Unity landet die Figur bis 36 cm kürzer, wenn der Gegner sonst im Weg stünde (`SlamRoom`).
- **Nägel mit Köpfen (`nagel`):** zweite Fatality der Goldenen Garde neben der Statue, ↓ → ↓ + Angriff aus höchstens 1,9 m. `KombatGame.Nail.cs` führt beide Figuren auf den Abstand der Szene, passt die Tiefe an die Hüfthöhe des Verlierers an, trennt den Kopf und zeichnet Krater (`Crater.cs`) und Tropfen. Am Ende dreht sich der Sieger zur Kamera. Das Web zeigt dieselbe Szene in 2D. Bei reduzierter Bewegung erscheint nur das Endbild.
- **Überschneidung:** Die Korrektur aus [Feste Körper](#feste-körper) steckt fertig in den [Spielpaketen](#spielpakete); Web und Unity brauchen keinen eigenen Löser. Zu zweit gilt sie nur bei festem Abstand (Würfe, Fatality). Im freien Kampf muss die Pushbox der Regeln die Rümpfe trennen.
- **Trefferstopp:** Er friert das Kontaktbild ein und macht jede Überschneidung länger sichtbar. Er setzt deshalb die durchdringungsfreien Kontaktposen voraus, ändert sie aber nicht.

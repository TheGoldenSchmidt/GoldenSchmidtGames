# Bewegungen für Kampfspiele

**Galerie „Kampf“ mit 42 Vergleichsclips pro Skelett**, davon 20 aus den CC0-Bibliotheken von Quaternius und 22 selbst animiert. In der Entwickleransicht **Schatztruhe → Figurengalerie → Animationen → Kampf** wählen. Beim Wechsel der Figur bleibt die Bewegung erhalten. Seitlich drehen, pausieren oder mit ¼× abspielen, um Höhe, Reichweite und Rückkehr in die Deckung zu vergleichen.

Überarbeitete Fassungen mit Kontaktmarken, Kombos und Folgen stehen im [Kampfanimationen-Pilot](kampfanimationen-pilot.md). Das Spiel verwendet die 12 Clips der [Stufe 5](kampfanimationen-pilot.md#stufe-5-haltung-schläge-und-würfe-des-spiels) und die übrigen aus den Stufen 1 bis 3 in deren neuer Haltung, wo vorhanden als [Codex-Variante](kampfanimationen-pilot.md#codex-varianten-beider-stufen) ([B15](kampfsystem-plan.md#52-während-der-prototypentwicklung)). Die Galerie bietet den Vergleich über **Kampf-Pilot öffnen**. Super Schulterkampf nutzt in Web und Unity dieselbe Auswahl. Golden Kombat verwendet im Web weiterhin eigene 2D-Posen.

Im **Super Schulterkampf** verwenden die Web- und die Unity-Ansicht in beiden Spielvarianten dieselben Eingaben und Trefferfenster. In der Galerie laufen die Clips einzeln in Schleife. Im Spiel steuert der Kampfzustand den Ablauf. Bei fehlendem WebGL oder während des Ladens zeigt die Webansicht einfache 2D-Figuren. Die Figurenfreigabe bleibt unverändert.

## Ersatzanimationen in Unity

Alle 78 Aktionen von Super Schulterkampf sind im gemeinsamen Unity-Spieler zugeordnet. 54 Einträge in `FightMotion.json` verwenden den Pilot, 17 vorhandene Waffen-, Gegenstands-, Kletter- oder Feuerclips. Die übrigen sieben Aktionen steuern Landung, Aufstehen, Aufladen, Rolle, hohe und tiefe Deckung sowie Blockbruch. Für die beiden Schwerthiebe in der Luft bleiben vorerst die vorhandenen Ersatzclips auf beiden Skeletten im Einsatz. Eigene Choreografien sind zurückgestellt.

| Zug | Ersatz in Web und Unity | Befund |
| --- | --- | --- |
| `swordAir` | `sword1` | Der weite Bodenschritt passt nicht zum Flug. Es fehlt ein horizontaler Hieb mit angezogenen Beinen. |
| `swordAirDown` | `hammer` | Der Holzschlag endet auf Rumpfhöhe. Unity richtet die Klinge während des Hiebs zum tiefen Trefferkreis aus. |

Alle sieben Schwertaktionen haben in Unity eigene Ausschnitte mit Kontaktmarken. Die Werte in `FightMotion.json` bezeichnen das erste, das treffende und das letzte Bild bei 30 Bildern pro Sekunde. Die Webansicht verwendet weiterhin die ursprüngliche Zeitaufteilung der Waffenclips. Der Zauberstab und der Trank sitzen links, der gemeinsame Wurf beginnt rechts. Das Aufheben greift auf Tischhöhe und bleibt bei Bodenobjekten ein Kompromiss.

Golden Kombat spielt in Unity für die Überkopf-Hammerfaust `gFS` den Clip `hammerFist` und für den Fußfeger `gDT` den Clip `sweep` aus [Pilot Stufe 3](kampfanimationen-pilot.md#stufe-3-bisher-geliehene-züge). Die Garde wirft mit `throwOver` über die Schulter nach hinten, der Schattenklan stößt mit `throwPush` nach vorn; beide greifen beim Wurfzeitpunkt der Regeln (110 ms). Die geworfene Figur spielt `thrown`. Beide Clips teilen sich die Griffpose aus [Pilot Stufe 5](kampfanimationen-pilot.md#stufe-5-haltung-schläge-und-würfe-des-spiels). Der Kombo-Ausbruch `breaker` setzt direkt am Höhepunkt von `sunPulse` ein.

Der Meteorhammer `gMeteor`, der Meteorschlag `fMeteor` und die Fatality „Nägel mit Köpfen“ spielen ihre eigenen Clips aus [Pilot Stufe 4](kampfanimationen-pilot.md#stufe-4-zweite-fassungen-spezialattacke-und-fatality). Die Spezialangriffe aus Paket B, Vorstoß und Ausweichschritt spielen in Unity die Clips aus [Pilot Stufe 6](kampfanimationen-pilot.md#stufe-6-spezialangriffe-von-golden-kombat) samt ihren [Effekten](kampfanimationen-pilot.md#effekte-der-spezialangriffe). Bodenzüge treffen ihren Kontakt beim Abwurf der Regeln. `gDive` und `sPort` laufen in Echtzeit und halten ihre Endpose bis zur Landung. Die Schläge von oben beginnen in der Luft und schlagen bei `slam[1]` auf: `gMeteor` und `fMeteor` setzen im Clip `meteorHammer` beim Abheben ein (233 ms, `LEAPS`), der Sichelmond `sMond` spielt seinen eigenen Clip aus [Pilot Stufe 7](kampfanimationen-pilot.md#stufe-7-sichelmond) von Anfang an.

Goldtaler, Goldschild mit Konter, Kronensturz, Schattenklinge, Schattenschritt, Sichelrutsch, Flammenhaken und Sternschnuppe spielen in Web und Unity ihre eigenen Clips aus [Pilot Stufe 8](kampfanimationen-pilot.md#stufe-8-spezialangriffe-mit-bisher-geliehener-bewegung). Damit leiht sich kein Spezialangriff von Golden Kombat mehr eine Bewegung.

Das alles gilt für den Unity-Port, den die Console Edition und der Testbereich zeigen. Die Räume spielen Golden Kombat [im Web](#golden-kombat-im-web); dort zeichnet ohne WebGL der Canvas einfache Posen statt der Clips.

### Golden Kombat im Web

Räume und Training zeigen Golden Kombat in Unity, wählbar ist auch diese Ansicht; offline steht nur sie bereit. Arena und HUD zeichnet der Canvas (`goldenKombat.tsx`), dazwischen liegt ein durchsichtiger 3D-Durchgang mit den gewählten Figuren (`kombatWorld.ts`). Scheitert er, übernehmen die gezeichneten Kämpfer.

- **Bewegungen:** `kombatMotion.ts` setzt jede Aktion auf einen Clip und legt dessen Kontaktbild in das Trefferfenster. Figuren mit Quaternius- oder Max-Skelett nutzen die Kampfpakete, The Hot Mili ihr eigenes.
- **Deckung:** Wer blockt, hebt einen Schild seiner Fraktion (`kombatShield.ts`): Garde Kronenschild, Klan gekreuzte Sicheln, Flammenteufel eine glühende Felsplatte. Er öffnet in 0,1 s, sitzt geduckt tiefer und ruckt bei einem Treffer zurück. Der Goldschild der Garde zeigt ihn größer.
- **Ultis:** Den Ablauf beider Körper legt `kombatUlti.ts` fest, Requisiten und Effekte `ultiEffects.ts`, Himmel, Blitz und Namenszug `goldenKombat.tsx`. Alles hängt nur von der Zeit seit dem ersten Treffer ab; ein Wiederbeitritt steigt mitten in die Szene ein.
- **Spezialangriffe** von Garde und Schattenklan laufen mit den Effekten der [Vorschau](kampfanimationen-pilot.md#effekte-der-spezialangriffe), dazu Meteorhammer und Sichelmond (`slamEffects.ts`). `kombatSpecials.ts` liest aus dem Stand der Regeln, wie weit jeder Angriff ist und wo er liegt; `liveSpecial.ts` zeichnet ihn dort. Geschosse fliegen am Ort der Regeln, Bänder halten so lange wie die Betäubung, ein abgebrochener Angriff verschwindet. Den Gehakten zieht die Ansicht in 210 ms heran, die Regeln setzen ihn sofort um. Vorstoß und Ausweichschritt wirbeln hier keinen Staub auf. Ohne WebGL zeichnet der Canvas die Geschosse einfach. `scripts/kombat-specials-test.ts` hält Orte, Einschläge und Dauer in `npm run test:rules` gegen die Regeln.
- **Feuer und Gas** der Flammenteufel kommen aus `miliFight.ts`, das Flammenrad des Flammenhakens und der Stern der Sternschnuppe aus `flameSpecials.ts` wie in der Vorschau. Beide folgen der Flugbahn der Regeln.
- **Fatalities** baut `kombatFinish.ts`. Alle vier spielen beide Körper gemeinsam in einem eigenen Bezugssystem. *Galgen* und *Goldene Statue* sind dieselben Szenen wie in der [Vorschau](kampfanimationen-pilot.md#stufe-9-galgen-und-goldene-statue) (`finishers.ts`); die Kamera fährt mit, damit Galgen, Schläge und Endbild ins Bild passen. Der Galgen steht, wo der Verlierer steht; der Sieger kommt aus jeder Entfernung durch seinen Schatten. Zur Goldenen Statue rückt der Sieger in 380 ms auf seinen Platz. Die gezeichneten Fassungen in `goldenKombat.tsx` gelten nur ohne WebGL.
- **Kein Ruckeln:** Vor dem Kampf entstehen alle Teile nacheinander, die Shader kompilieren vorab und jeder Moment der Spezialangriffe, der Ultis und der beiden großen Fatalities (Galgen, Goldene Statue) wird einmal unsichtbar gezeichnet.
- **Vorausberechnung:** Online rechnet das Handy mit den Regeln aus `shared/` um die gemessene Verzögerung voraus (`kombatPredict.ts`, Vorbild `KombatGame.Online.cs`): eigener Stick und noch nicht bestätigte Tipps wirken sofort, der Gegner behält Deckung, Ducken und Laufrichtung. Figuren, Geschosse und Kontakte zeigen dabei denselben gerechneten Moment, sonst fehlt den Effekten der Einschlag; eigene Treffer funken darum sofort. Energie, Leiste, Rundenende, K.o., Beginn einer Ulti, Fatality und Töne kommen nur vom Raum; Abweichungen blenden aus. Trifft oder blockt der Gegner zuerst, nimmt der Raum einen schon gezeigten Zug oder Treffer zurück. Im Training gibt es nichts zu überbrücken. Belege: `kombat-predict-test.ts` (0–250 ms) und ein Browserfall mit verzögerter Verbindung in `match-games.spec.ts`; auf echten Handys noch offen.
- **Reduzierte Bewegung:** ruhige Kamera, keine Blitze, weniger Partikel, dieselben Treffer und Zeiten.

## Bewegungsbedarf und Bestand

| Situation | Vorhandene CC0-Clips im Set | Neue Clips im Set |
| --- | --- | --- |
| Kampfhaltung, Abstand halten und aufschließen | — | `fightIdle`, `advance`, `retreat` |
| Laufen, Antritt und tiefe Bewegung | `jog`, `dash`, `crouch`, `crouchWalk` | — |
| Sprung, Flug, Landung und Kante | `jumpStart`, `air`, `land`, `climb` | — |
| Ausweichen, Parade und Block | `roll` | `evade`, `parry`, `blockHigh`, `blockLow`, `blockHit` |
| Schlagfolge, Aufwärtshaken, Aufladen und Superschlag | `punch`, `cross`, `hook` | `uppercut`, `charge`, `superPunch` |
| Tritte nach Höhe und aus dem Sprung | — | `kickLow`, `kickFront`, `kickHigh`, `jumpKick` |
| Rempler, vertikale Rettung, Luftschlag und Stampfer | — | `shoulder`, `rocket`, `airSlam`, `stomp`, `stompLand` |
| Spezialattacke und Ultimate | — | `sunPulse` (Sonnenpuls), `sunQuake` (Sonnenbeben) |
| Reaktion, Blockbruch, Benommenheit | `hitLight`, `hit`, `hitHead`, `shieldBreak`, `dizzy` | — |
| K. o., Aufstehen und Sieg | `death`, `getUp`, `cheer` | — |

**Schon außerhalb des Pakets vorhanden.** Sprint, Rutschen, Doppelsprung, Kantenhang, Aufheben, Werfen, Trinken und Gegenstandsaktionen kommen aus dem bisherigen Spielbestand. Die Spiele steuern Flugbahn, Sturzrotation, Durchfallen durch Plattformen, Rückstoß, Wiedererscheinen und Unverwundbarkeit. Bei Sumo sind vor allem Spurt, Rempler, Rückstoß und Ausscheiden relevant. Für kurze Partyaktionen genügen häufig Schubsen, Faustschlag, Treffer und Jubel.

**Für einen späteren Zweikampf.** Als Grundumfang bieten sich Vor- und Rückschritt mit Blick zum Gegner, Ducken, hohe und tiefe Deckung, Abfedern, Parade, Ausweichen, Schlagfolge, Kickhöhen, Sprungangriff, Aufladen, Spezial, Ultimate, Blockbruch, Aufstehen und Rundenende an. Gegenangriffe lassen sich aus Parade und Einzelaktion zusammensetzen. Falls das Spiel später Griffe und Würfe erhält, braucht es synchronisierte Clips beider Figuren samt Befreiung. Weitere mögliche Lücken sind Wandkontakt, Rückwärtsrolle beim Aufstehen, eine eigene Taumelpose in der Luft und individuelle Einläufe. Diese hängen von Arena und Regeln ab.

## Super Schulterkampf

### Offline gegen Bots

Unter **Lokal spielen → Super Schulterkampf** eine Figur und ein bis fünf Bots auswählen. Auf **Kampf vorbereiten** tippen und in der Lobby sowie vor dem Kampf die Bereitschaft bestätigen. Das Handy rechnet den Kampf mit drei Leben. Die Webansicht ist vorausgewählt und nach dem ersten vollständigen Laden der App auch ohne Internet verfügbar. Für die kurze Variante unter **Freies Minispiel** gilt dieselbe Voreinstellung.

### Angriffe je Fraktion

Die Figur bestimmt die Fraktion wie in [Golden Kombat](konzept.md#angriffsarten-in-golden-kombat) (`figureFaction`) und damit alle Züge ohne Gegenstand. Die Eingaben sind für alle gleich, `ACTS` in `schulterkampf.ts` ordnet ihnen je Fraktion einen Zug zu. Die Goldene Garde schlägt hart und trifft auf der Stelle, der Schattenklan ist schnell und zieht mit vier Schlägen durch, die Flammenteufel wirken auf Abstand. Mit Schwert, Blaster und den übrigen Gegenständen kämpfen alle gleich.

| Eingabe | Goldene Garde | Schattenklan | Flammenteufel |
| --- | --- | --- | --- |
| Angriff | Schlag, Gerade, Haken | Vier schnelle Schläge | Drei Feuerschläge |
| Seitlich / im Laufen | Laufschlag | Huschschlag | Glutschlag |
| Nach zwei Schlägen seitlich | Frontkick | Schulterstoß | Feuerramme |
| ↑ · ↗ · ↓ | Kinnhaken · Hoher Kick · Tiefer Kick | Mondkick · Sichelkick · Rutschtritt | Stichflamme · Flammenrad · Glutfeger |
| Luft neutral · ↑ · ↓ | Luftschlag · Luft-Kinnhaken · Luftschlag abwärts | Fersenkick · Stich nach oben · Fersenschlag | Feuerfaust · Funkenflug · Glutsturz |
| Spezial getippt | Superschlag | Schattenkette (zieht heran) | Feuerball (Geschoss) |
| Spezial ab 400 ms | Sonnenpuls | Schattenfontäne (aus dem Boden) | Feuerwalze (großes Geschoss) |
| Spezial voll | Sonnenbeben (ringsum) | Schattenwelle (läuft nach vorn) | Glutmeteor (vor den Füßen) |
| Spezial ←/→ | Rempler | Schattenschritt (durch den Gegner) | Glutsprung (verschwindet, landet mit Wucht) |
| Spezial ↑ | Rakete | Schattensprung | Flammenhaken |
| Spezial ↓ | Stampfer | Nachtsturz | Höllensturz |

Schritt und Sprung durch Schatten oder Flamme sind kurz unverwundbar; so lange ist die Figur nicht zu sehen. Web und Unity zeichnen Treffer in der Fraktionsfarbe.

### Steuerung ohne Gegenstand

Die Tabelle nennt die Züge der Goldenen Garde; die anderen Fraktionen haben an denselben Stellen ihre eigenen.

| Stick | Angriff | Block | Spezial |
| --- | --- | --- | --- |
| Neutral | Bis zu drei Faustschläge hintereinander | Hohe Deckung | Superschlag, Sonnenpuls oder Sonnenbeben |
| ↑ | Hoher Kinnhaken | Parade | Schulterrakete |
| ↓ | Tiefer Kick | Tiefe Deckung | Stampfer |
| ← oder →, auch im Laufen | Schlag mit Schritt | Rolle | Rempler |
| ↖ oder ↗ | Hoher Kick | Je nach Hauptrichtung | Je nach Hauptrichtung |
| In der Luft | Sprungkick, mit ↑ Kinnhaken, mit ↓ Luftschlag | Ausweichen | Rempler, mit ↑ Rakete, mit ↓ Stampfer |

**Faustkette.** Jeder weitere Angriff im Kettenfenster setzt die Kette fort: Schlag, Gerade, Haken. Der Stick wählt dabei den Abschluss: ↑ ergibt sofort den Kinnhaken, ↓ den tiefen Kick und seitlich nach der Geraden den Frontkick. Neutral oder seitlich davor läuft die Kette weiter; seitlich dreht die Figur zur Stickrichtung. Beim Schattenklan folgt ein vierter Schlag, der seitliche Abschluss geht nach dem zweiten und dritten.

**Richtungen.** Unter 35 % Stickausschlag gilt der Stick als neutral. Darüber entscheidet die stärkere Achse. Den hohen Kick gibt es nur ab halbem Ausschlag im Schrägbereich zwischen 35° und 55°, damit ein beim Laufen leicht angehobener Daumen beim Schlag mit Schritt bleibt. Wer Sprung und Angriff gleichzeitig drückt, springt zuerst und greift in der Luft an.

**Deckung.** Beide Höhen schützen 450 ms und lassen sich mit einem Sprung verlassen. Der tiefe Kick, der Aufprall des Stampfers und das Sonnenbeben gehen unter der hohen Deckung durch. Kinnhaken, hoher Kick, Luftangriffe und Schulterrakete überwinden die tiefe Deckung. Bei Schattenklan und Flammenteufeln gehen ebenso der tiefe Angriff, der Aufprall und das Spezial aus dem Boden unter der hohen Deckung durch; `guard` in `MOVES` nennt die nötige Höhe. Die übrigen Treffer fangen beide ab. Die Parade schützt in den ersten 160 von 520 ms auf beiden Höhen ohne Schildverlust. Auf dünnen Plattformen lässt ↓ nach 180 ms durchfallen. Die Zeit davor reicht für ↓ und eine Aktion zusammen.

**Spezial.** Die Richtung beim Loslassen zählt. Am Boden mit neutralem Stick ergibt kurzes Tippen den Superschlag, Loslassen ab 400 ms den Sonnenpuls nach vorne. Nach 800 ms löst das Sonnenbeben automatisch aus und trifft auf beiden Seiten. Ein Treffer kann das Aufladen unterbrechen.

### Ladeanzeige und Kombos

Beim Halten von Spezial zeigen Ladestand und Zugname, was beim Loslassen oder bei voller Ladung ausgelöst wird. Im Stand ohne Waffe wechselt die Anzeige nach 400 ms, bei der Garde vom Superschlag zum Sonnenpuls. Bei 800 ms startet das volle Spezial. Die Richtung lässt sich bis zum Auslösen ändern. Mit einer Waffe oder in der Luft ergibt die neutrale Stellung einen Rempler in Blickrichtung. Bereits verbrauchte Luftrettungen sind gekennzeichnet.

Im Minispielmenü **Kombos** stehen die Folgen für Faust und Schwert sowie die Spezials der eigenen Fraktion, auch im Training. Die Liste liest die Verkettungen und Abschlüsse aus `MOVES`. Der Zähler wertet nur bestätigte Treffer auf dieselbe Figur im Abstand von höchstens 550 ms. Er erscheint ab zwei Treffern für 750 ms ab dem letzten Treffer. Block, Parade, K.o. und gegnerische Treffer unterbrechen die Folge. Ein Flächentreffer zählt pro Ziel einzeln. Die Anzeige verändert weder Schaden noch Eingabefenster.

### Treffer und Darstellung

Zeiten in Millisekunden ab Aktionsbeginn nach [schulterkampf.ts](../../shared/matches/schulterkampf.ts) und [FightSim.cs](../../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Fight/FightSim.cs). [FightMotion.json](../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json) legt für [Web](../../src/matches/games/fightMotion.ts) und [Unity](../../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Fight/FightMotion.cs) fest, welcher Clip zu welchem Zug gehört. Die Kontaktposen des Piloten stehen in `CombatClips.json`. Unity legt sie in die Fenstermitte, bei Ketten spätestens auf den frühesten erlaubten Wechsel. So erreichen die ersten Faustschläge ihre Streckung bei 125 ms und die ersten beiden Schwertschläge bei 150 ms. Trifft ein Schlag früher, hält der Trefferstopp bereits die Kontaktpose. Der Stampfer hält die Streckung ab Fensterbeginn bis zur Landung.

Unity verwendet für Superschlag, Sonnenpuls und Sonnenbeben die Kontaktzeiten 320, 485 und 725 ms. Die Auslöser von Blaster (75 ms), Zauber (200 ms) sowie Bombe und Gegenstandswurf (je 150 ms) stammen aus der Geschosstabelle. Beim Trinken erreicht die Hand bei 800 ms die Einnahmepose.

In Golden Kombat hat jeder Schlag einer Ulti sein eigenes Kontaktbild. Unity ordnet es über die Nummer des Schlags zu. Der Aufwärtsangriff der Garde (`gSturz`) nutzt Bild 8 des Kinnhakens als Kontakt und wechselt am Ende des Trefferfensters in die Flughaltung. Bei der Schulterrakete richtet Unity den Oberkörper und die erhobene rechte Faust zum Trefferkreis aus. Das verändert weder die Trefferkreise noch die Positionen der Spieler in den Regeln.

| Aktion | Dauer | Trefferfenster | Darstellung |
| --- | ---: | --- | --- |
| `jab1`, `jab2` | je 300 | 100–175 | `punch`, `cross`, ab 125 ms verkettbar |
| `jabRun` | 300 | 100–175 | `punch` mit Schritt nach vorn, ab 125 ms verkettbar |
| `jab3` | 450 | 125–225 | `hook` |
| `side` | 450 | 150–250 | `kickFront`, Abschluss nach `jab2` |
| `up` | 450 | 125–250 | `uppercut` |
| `down` | 550 | 180–300 | `kickLow` |
| `kickHigh` | 580 | 230–340 | `kickHigh` |
| `superPunch` | 620 | 270–370 | `superPunch` |
| `sunPulse` | 840 | 420–550 | `sunPulse` |
| `sunQuake` | 1.280 | 650–800 | `sunQuake` |
| `air`, `airUp` | je 400 | 100–250 | Flugphase von `jumpKick` bzw. Aufwärtsbewegung von `uppercut` |
| `airDown` | 500 | 150–300 | `airSlam` |
| `rempler` | 550 | 50–300 | `shoulder` |
| `rakete` | 600 | 50–350 | `rocket` |
| `stampfer` | bis 1.500 | 100–1.500 | `stomp` abstrecken und bis zum Bodenkontakt halten |
| `stampfLand` | 350 | 0–100 | `stompLand` direkt ab Kontakt |

Schattenklan und Flammenteufel:

| Aktion | Zug | Dauer | Trefferfenster | Clip |
| --- | --- | ---: | --- | --- |
| `sJab1` | Stich | 250 | 80–150 | `punch` |
| `sJab2` | Zweiter Stich | 250 | 80–150 | `cross` |
| `sJab3` | Kurzer Haken | 280 | 90–170 | `hook` |
| `sJab4` | Nachtritt | 430 | 120–220 | `kickFront` |
| `sSide` | Schulterstoß | 430 | 130–240 | `bodyCheck` |
| `sUp` | Mondkick | 430 | 110–230 | `kickHigh` |
| `sDown` | Rutschtritt | 480 | 100–260 | `slideStart` |
| `sRun` | Huschschlag | 260 | 90–170 | `jabRun` |
| `sHigh` | Sichelkick | 540 | 200–310 | `roundhouseKick` |
| `sAir` | Fersenkick | 360 | 80–220 | `portKick` |
| `sAirUp` | Stich nach oben | 360 | 80–220 | `airUp` |
| `sAirDown` | Fersenschlag | 460 | 130–280 | `stomp` |
| `sKette` | Schattenkette | 520 | 160–260, 160–260, 160–260 | `chainHook` |
| `sFontaene` | Schattenfontäne | 760 | 380–520 | `shadowGeyser` |
| `sWelle` | Schattenwelle | 1.150 | 560–650, 650–740, 740–830 | `hammerFist` |
| `sSchritt` | Schattenschritt | 520 | 190–320 | `cross` |
| `sSprung` | Schattensprung | 560 | 180–320 | `airUp` |
| `sSturz` | Nachtsturz | bis 1.500 | 60–1.500 | `goldDive` |
| `sSturzLand` | Aufprall | 300 | 0–100 | `stompLand` |
| `fJab1` | Funkenschlag | 310 | 105–180 | `punch` |
| `fJab2` | Flammenstoß | 320 | 105–180 | `cross` |
| `fJab3` | Gluthammer | 500 | 150–260 | `hammerFist` |
| `fSide` | Feuerramme | 480 | 160–270 | `shoulder` |
| `fUp` | Stichflamme | 480 | 130–260 | `uppercut` |
| `fDown` | Glutfeger | 580 | 190–310 | `sweep` |
| `fRun` | Glutschlag | 340 | 120–200 | `hook` |
| `fHigh` | Flammenrad | 600 | 230–350 | `roundhouseKick` |
| `fAir` | Feuerfaust | 420 | 110–260 | `airPunch` |
| `fAirUp` | Funkenflug | 420 | 110–260 | `airUp` |
| `fAirDown` | Glutsturz | 500 | 150–300 | `goldDive` |
| `fBall` | Feuerball | 500 | Geschoss ab 190 | `fireBall` |
| `fWalze` | Feuerwalze | 860 | Geschoss ab 440 | `sunPulse` |
| `fMeteor` | Glutmeteor | 1.300 | 660–800 | `meteorHammer` |
| `fSprung` | Glutsprung | 600 | 230–370 | `fireLeap` |
| `fHaken` | Flammenhaken | 620 | 60–360 | `uppercut` |
| `fSturz` | Höllensturz | bis 1.500 | 120–1.500 | `airSlam` |
| `fSturzLand` | Aufprall | 400 | 0–110 | `stompLand` |

Weitere Übergänge sind Aufladen bis 800 ms, Block 450 ms, Blockbruch 1.400 ms, Rolle 400 ms, Ausweichen in der Luft 350 ms, Hochziehen 400 ms, Landeverzögerung 120 ms und Aufstehen 500 ms.

**Trefferklassen:** Jeder Zug mit Trefferfenster und jedes Geschoss nennt in `schulterkampf.ts` eine Stärke (`weight`: `light`, `medium`, `heavy`); der Katalogtest meldet fehlende oder unbekannte. Leicht sind `jab1`, `jabRun`, `jab2` und Kugeln, schwer die Abschlüsse und Sonderzüge (unter anderem `airDown`, `rempler`, `rakete`, `stampfer`, `superPunch`, die Sonnenzüge, `sword3` und Bomben), die übrigen mittel. Ein Treffer mit Rückstoß ab 15 (`bighit`) zählt immer als schwer. Block, Parade und Schildbruch sind eigene Klassen. Das Ereignis nennt das Ziel in `ids` und in `hit` Angreifer, Zug, Kontaktpunkt (nächster Punkt der Körperbox zur Mitte des Trefferkreises, auf cm gerundet) und Klasse. Die Rückmeldung je Klasse steht einmal in `HIT_FEEL` ([feedback.ts](../../shared/matches/combat/feedback.ts), für Unity als `FightSim.HitFeel` erzeugt):

| Klasse | Posen-Stopp | Funken | Kamera |
| --- | ---: | ---: | --- |
| `light` | 40 | 8 | – |
| `medium` | 60 | 12 | – |
| `heavy` | 90 | 22 | Stoß |
| `block` | 50 | 8 | – |
| `parry` | 70 | 14 | – |
| `break` | 90 | 18 | – |

Golden Kombat teilt nach Grundschaden vor der Komboabschwächung ein. Bis 5 Punkte zählen als leicht, 6 bis 9 als mittel und ab 10 als schwer. Hochschleudern, Würfe, Schildkonter und Abschlusstreffer zählen immer als schwer. Block, Parade und Ausbruch haben eigene Klassen. Geschosse halten nur das Ziel an, damit der Schütze die nächste Bewegung fortsetzen kann. Beim Gardewurf folgt das Ziel dem Seitenwechsel in 140 ms.

Beim Posen-Stopp halten Ziel und Angreifer Pose und Ort, während die Regeln weiterlaufen; danach holt die Figur ihren Regelort in 80 ms ein. Das Web zählt den Stopp auf der Simulationsuhr, Unity ab Eintreffen des Ereignisses; beides offline und online gleich, ohne Einfluss auf Regeln und Wertung. Funken sitzen am Kontaktpunkt, der Ton folgt der Klasse (eigener Treffer, fremder Treffer, Block oder Parade nur für Beteiligte). Mit reduzierter Bewegung entfällt der Kamerastoß und Funken verblassen am Ort.

## Wann eine Eingabe greift

Beide Kampfspiele arbeiten die Tasten einer Figur in der Reihenfolge ab, in der sie gedrückt wurden, und prüfen sie in jedem Teilschritt erneut. Eine Taste, die gerade nicht passt, wartet höchstens 200 ms und verfällt dann. Je Figur warten höchstens drei Tasten; weitere werden ignoriert. Solange die vorderste Taste wartet, warten auch die dahinter. Die erste passende Zeile entscheidet. Jede Zeile belegt mindestens ein Szenario aus `scripts/fight-scenarios/`. `scripts/fight-combat-test.ts` prüft, dass diese Szenarien existieren und dass jedes Szenario der Familie „eingabe“ hier vorkommt.

### Super Schulterkampf

| Zustand | Taste | Ergebnis | Belege |
| --- | --- | --- | --- |
| An der Kante, keine Bewegung läuft | Sprung | Abspringen, danach ist ein Luftsprung frei | `sk-kante-sprung` |
| An der Kante, keine Bewegung läuft | Spezial | Verfällt | `sk-kante-spezial` |
| An der Kante, keine Bewegung läuft | Angriff, Ausweichen, Gegenstand | Hochklettern | `sk-kante-spezial` |
| Trefferstarre oder hilflos nach der Rakete | jede | Wartet | `sk-trefferstarre`, `sk-rakete` |
| Faustschlag ab seinem Kettenfenster | Angriff mit ↑ oder ↓, nach der Geraden auch seitlich | Abschluss sofort: Kinnhaken, tiefer Kick oder Frontkick | `sk-kette-richtung`, `sk-frontkick-abschluss`, `sk-laufkette` |
| Kettenschlag ab seinem Kettenfenster | Angriff ohne Richtung oder seitlich (mit Gegenstand nur ohne Richtung, mit Schwert auch seitlich) | Nächster Kettenschlag sofort, auch ins Leere | `sk-jab-kette`, `sk-kette-gepuffert`, `sk-kette-ins-leere`, `sk-laufkette`, `sk-schwert-kette` |
| Hohe oder tiefe Deckung | Sprung | Deckung endet, Sprung im selben Teilschritt | `sk-sprung-aus-deckung` |
| Jede andere laufende Bewegung | jede | Wartet auf ihr Ende | `sk-kette-gepuffert`, `sk-kette-ende-wartet`, `sk-puffer-verfaellt` |
| Frei | Sprung und Angriff im selben Teilschritt | Erst Sprung, dann Luftangriff | `sk-sprung-vor-angriff` |
| Frei | Angriff | Angriff nach Richtung, seitlich Schlag mit Schritt, in der Luft Luftangriff, mit Gegenstand dessen Aktion; ein leerer Blaster ohne Magazin fällt weg | `sk-jab`, `sk-laufschlag`, `sk-lauf-daumen`, `sk-kinnhaken`, `sk-luft`, `sk-blaster`, `sk-blaster-leer` |
| Frei | Spezial | Aufladen; die Richtung beim Loslassen wählt die Attacke, die Rakete einmal je Flug | `sk-superschlag`, `sk-rempler`, `sk-rakete`, `sk-stampfer`, je Fraktion z. B. `sk-schattenkette`, `sk-feuerball` |
| Frei | Sprung | Am Boden Sprung, in der Luft ein Luftsprung je Flug | `sk-luftsprung` |
| Frei | Ausweichen | Bis 900 ms nach Rolle, Parade oder Luftausweichen verfällt es. Sonst am Boden seitlich Rolle, mit ↑ Parade, sonst Deckung (nur mit Schild); in der Luft einmal je Flug | `sk-rolle`, `sk-parade`, `sk-block`, `sk-rolle-abklingzeit`, `sk-luftausweichen` |
| Frei | Gegenstand | Werfen; ohne Gegenstand in Reichweite aufheben | `sk-werfen`, `sk-aufheben` |

### Golden Kombat

Außerhalb der Kampfphase (Fraktionswahl, Ansage, Rundenende) verfallen Tasten sofort (`gk-wahl-fest`).

| Zustand | Taste | Ergebnis | Belege |
| --- | --- | --- | --- |
| Treffer- oder Luftstarre in der Kampfphase, mindestens halbe Leiste, nicht nach einem Treffer der Ulti-Taste und nicht in der Ulti | Block | Ausbrecher; in jedem anderen Zustand verfällt die Taste | `gk-ausbrecher`, `gk-ausbrecher-ohne-leiste` |
| Im Griff eines Wurfs | Wurf | Wurf lösen, auch hinter anderen wartenden Tasten: beide weichen auseinander; nach dem Griff zu spät | `gk-wurf-loesen`, `gk-wurf-loesen-gemischt`, `gk-wurf-zu-spaet` |
| Starre jeder Art (Treffer, Block, Griff, Luft, am Boden) | jede andere | Wartet | `gk-starre-wartet` |
| Kettenglied ab seinem Kettenfenster | Angriff, nach dem ersten neutralen Schlag vor + Angriff für den Trittzweig (klassisch Schlag oder Tritt) | Nächstes Glied sofort, auch ins Leere oder in den Block | `gk-v2-mischung`, `gk-v2-nachtsichel`, `gk-goldkette`, `gk-schattenwirbel`, `gk-kette-ins-leere` |
| Normaler Angriff am Boden, der getroffen hat oder geblockt wurde | Spezial oder Ulti | Bricht ab und startet sofort | `gk-abbruch` |
| Vorstoß ab seinem Abbruchfenster (Garde 150 ms, Klan 120 ms, Flammenteufel 135 ms) | Angriff, Spezial, Wurf, Ulti, Sprung oder gehaltener Block | Der Vorstoß endet, die Eingabe gilt sofort | `gk-dash-schlag`, `gk-dash-block` |
| Jede andere laufende Bewegung, auch Spezialattacken, Würfe, Ausweichschritt und Angriffe ins Leere | jede | Wartet auf ihr Ende; ein wartender Doppeltipp macht einer späteren Taste Platz; Sprungangriffe enden erst bei der Landung | `gk-kein-abbruch-ins-leere`, `gk-kein-abbruch-aus-spezial`, `gk-dash-spaeter`, `gk-sprungangriff` |
| Frei in der Luft | Angriff, mit Abwärtsrichtung Tritt (klassisch Schlag oder Tritt), oder Spezial | Eine Luftaktion je Sprung: Sprungangriff oder Luft-Spezial (Goldsturz, Schattensprung, Sternschnuppe; mit ↓ in der neuen Belegung der Schlag von oben: Meteorhammer, Sichelmond, Meteorschlag) | `gk-v2-sprung`, `gk-goldsturz`, `gk-schattensprung`, `gk-sprungangriff`, `gk-meteor`, `gk-meteor-klassisch`, `gk-sichelmond` |
| Frei in der Luft | Sprung, Doppeltipp, Ulti, Wurf; nach der Luftaktion auch Angriff und Spezial | Verfällt | `gk-sprungangriff`, `gk-dash-luft` |
| Frei am Boden, auch mit gehaltener Deckung | Richtung zweimal tippen (neue Belegung) | Zum Gegner Vorstoß, von ihm weg Ausweichschritt, zu Beginn unverwundbar; im Finish ohne Wirkung | `gk-dash`, `gk-dash-halt`, `gk-ausweichen`, `gk-ausweichen-strafe`, `gk-dash-finale` |
| Finish, als Sieger | Angriff für die Garde, Spezial für Klan und Flammenteufel (klassisch Schlag bzw. Tritt) | Fatality bei passender Folge und passendem Abstand, sonst wie frei am Boden | `gk-v2-finale-garde`, `gk-v2-finale-nagel`, `gk-v2-finale-schatten`, `gk-fatality-garde`, `gk-fatality-schatten`, `gk-fatality-falsche-folge`, `gk-fatality-falscher-abstand` |
| Frei am Boden, ohne Deckung | Sprung (klassisch Stick hoch) | Einmal springen, mit seitlichem Stick in Stickrichtung | `gk-v2-sprung`, `gk-v2-haken` |
| Frei am Boden | Angriff (klassisch Schlag oder Tritt) | [Neutral oder acht Richtungen](kampfsystem-plan.md#anhang-b--golden-kombat), klassisch neutral, vor, zurück oder unten | `gk-v2-haken`, `gk-goldkette`, `gk-hammerfaust`, `gk-nachtsichel`, `gk-aufwaertshaken`, `gk-fussfeger` |
| Neutraler Eröffner, höchstens 50 ms alt, noch ohne Treffer | Richtung (Angriffstaste der neuen Belegung) | Wird zum Angriff dieser Richtung, ab demselben Start; später bleibt der Eröffner | `gk-spaet-vorwaerts`, `gk-spaet-zu-spaet`, `gk-spaet-tief` |
| Frei am Boden | Wurf | Griff, nach 300 ms der Wurf; greifen beide zugleich oder steckt der Gegriffene im eigenen Wurfanlauf, lösen sich beide | `gk-wurf-gegen-block`, `gk-wurf-ausser-reichweite`, `gk-wurf-griff`, `gk-wurf-gegenseitig`, `gk-wurf-gegen-anlauf` |
| Frei am Boden | Ulti | Nur mit voller Leiste, in jede Richtung dieselbe; sitzt der erste Schlag, folgt die [Ulti](konzept.md#ultis-in-golden-kombat), in der keine Taste mehr wirkt | `gk-super`, `gk-ulti-richtung`, `gk-ulti-kein-ausweg`, `gk-ulti-geblockt`, `gk-ulti-uhr`, `gk-super-ohne-leiste` |
| Frei am Boden | Spezial | Je Hauptrichtung eine Spezialattacke, neutral das Geschoss; Geschosse nur, solange kein eigenes unterwegs ist | `gk-taler`, `gk-sturz`, `gk-schild-konter`, `gk-rutsch`, `gk-taler-nur-einer` |

## Zeitmarken für die neuen Bewegungen

| Clip | Länge | Sichtbarer Akzent im Rohclip |
| --- | ---: | --- |
| `kickLow`, `kickFront`, `kickHigh` | 580 / 700 / 870 ms | Bein bei 56 % gestreckt, danach zurück in die Haltung |
| `jumpKick` | 1.090 ms | 470–560 ms in der Luft, bei 820 ms abfedern |
| `uppercut`, `shoulder` | 780 / 650 ms | 360 / 230 ms |
| `charge`, `superPunch` | 800 / 1.100 ms | Aufladen als Schleife, beim Superschlag 410 ms Spannung und 620 ms Streckung |
| `parry`, `blockHit` | 520 / 360 ms | 200 ms zur Seite führen bzw. bei 80 ms zurückfedern |
| `rocket`, `airSlam`, `stomp`, `stompLand` | 600 / 500 / 500 / 350 ms | Aufsteigen bei 230 ms, Luftschlag bei 230 ms, Stampfer bei 130 ms, Aufprall bei 80 ms |
| `sunPulse` | 1.440 ms | Energie sammeln, bei 890 ms beide Arme vorstrecken |
| `sunQuake` | 2.640 ms | Hände über den Kopf, bei 1.510 ms in die Hocke, bei 2.260 ms aufrichten |

Die Spezialbewegungen sind eigenständige Körperanimationen. Licht, Druckwelle, Kamera, Kosten und Wirkung gehören zur jeweiligen Spielumsetzung. Die Schritte und die übrigen eigenen Clips bewegen die Hüfte relativ zur Wurzel. Beim Sprungkick für ein Spiel mit eigener Sprungphysik nur die Flugpose verwenden oder den Höhenversatz ausgleichen.

## Quellen und Nutzung

- [Quaternius Animation Viewer](https://quaternius.com/animviewer.html) und die beiden im Projekt vorliegenden Standardpakete der Universal Animation Library. Die [Lizenz für UAL 1](../../src/3DModels/Universal%20Animation%20Library%5BStandard%5D/License.txt) und [Lizenz für UAL 2](../../src/3DModels/Universal%20Animation%20Library%202%5BStandard%5D/License.txt) weisen [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) aus. Die Dateien ohne Root Motion passen zum gemeinsamen Skelett. Die Quellen der 20 übernommenen Bewegungen sind in [CLIPS](../../scripts/assets/build-characters.mjs) und [FIGHT_CLIPS](../../scripts/assets/build-fight-anims.mjs) zugeordnet.
- Das geprüfte [KinemIQ-Paket mit 35 freien Bewegungen](https://github.com/Kinemiq/free-game-animations) basiert ebenfalls auf Quaternius. Es bietet unter anderem die gleichen Faustschläge. Der größere Onlinekatalog nennt auch Tritte und Blocks unter unterschiedlichen Lizenzen. Aus diesem Katalog wurde nichts übernommen.
- In den beiden lokalen Standardpaketen fehlen passende Tritte und eine hohe und tiefe Deckung ohne Requisit. Die 22 neuen Bewegungsabläufe sind im Projekt gesetzt, mit Bein-IK und der geschlossenen Fingerhaltung aus `Punch_Cross` für das Basisskelett. Die CC0-Angabe zu den Quellbibliotheken ist keine gesonderte Freigabe der eigenen Figuren oder Choreografien.

## Dateien und Reproduktion

| Datei | Figuren |
| --- | --- |
| [combat.kit.glb](../../public/models/combat.kit.glb) | Malik, MC Goldie, Lil Schmidt und Kiki Komet |
| [combat.max.glb](../../public/models/combat.max.glb) | Wikinger Max, TheGoldenSchmidt und die beiden Max-Entwürfe |

Beide GLBs enthalten das Skelett und benannte Animationen ohne Figur, Materialien oder Texturen. Nur die Galerie braucht sie; offline bereit sind sie, sobald sie dort einmal geladen wurden. Die Galerie liest das passende Paket bei Auswahl von **Kampf**. Das Spiel lädt die ausgewählten [Kampfpakete](../../UnityGames.md#kampfanimationen-für-unity). Für TheGoldenSchmidt schließt die Galerie zusätzlich die rechte Hand über seine Modellform `Fist_R`. The Hot Mili hat eine andere Ruhelage und deshalb ein [eigenes Paket](kampfanimationen-pilot.md#the-hot-mili-eigene-haltung-und-schläge), das Galerie und Spiele laden. Die klassischen Figuren haben kein passendes Skelett.

Die [Galerieliste](../../src/figures/combatAnimations.json) legt Namen und Reihenfolge fest. Die [Posen](../../scripts/assets/combat-poses.mjs) werden mit etwa 30 Bildern pro Sekunde für beide Skelette einzeln gelöst. Die Webpakete beziehen ihre CC0-Clips aus `anims.glb` und den ursprünglichen Quaternius-Bibliotheken. Die [Unity-Pakete](../../UnityGames.md#kampfanimationen-für-unity) lassen sich unabhängig davon neu erzeugen.

```sh
npx tsx scripts/assets/build-fight-anims.mjs
npx tsx scripts/assets/build-mili-fight.mjs
npx tsx scripts/assets/build-broad-fight.mjs
node scripts/assets/build-combat-library.mjs
npm run test:rules
npm run build
npm run test:screens
npm run test:browser -- tests/browser/figure-gallery.spec.ts --timeout=240000
```

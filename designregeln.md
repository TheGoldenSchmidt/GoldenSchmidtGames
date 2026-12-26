# Designregeln für GoldenSchmidtGames

Bei jeder UI-Erweiterung und -Bearbeitung anwenden. Technik und Prüfungen: [AGENTS.md](AGENTS.md). Für HUDs/Menüs/Overlays zusätzlich `game-ui-frontend`.

## Geltungsbereich

| Bereich | Gestaltung |
| --- | --- |
| Start, lokale/Online-Auswahl, Lobby, Profil, QR, Wiederverbindung, Figurengalerie | Inselwelt: `HomeScreen.tsx`, `AdventureChoice.tsx`, `home.css`, `menus.css`, `figureGallery.css` |
| Rich’s Universe: Zugang/Experimentliste | Inselwelt; [Bereich](src/richs-universe/README.md). Nur dortige `experiments/` gestalten sich frei. |
| Roll It Up! | Bauschale mit Inselwelt-HUD; [Umsetzung](docs/inselparty-3d.md#roll-it-up-die-bauschale) |
| Schlag den GoldenSchmidt und Freies Minispiel zwischen den Spielen, Goldwissen durchgehend | Gameshow-Studio: `.gs-studio`, `studio.css` (dunkle Bühne, Gold für Hauptaktion und Einsatzmünzen, Glas für Status, Lilita/Lexend); Goldwissen zusätzlich `quiz.css` (Fragenlampen, Antworttafeln, Zahlenstrahl, Grün nur für die richtige Antwort) |
| Minispiele | Vollbild; Match-Spiele mit dunklem Glas-HUD, klassische Arenen mit Inselwelt-Tafeln (siehe [Spielflächen](#spielflächen)) |
| Übrige Spiele/Live-HUDs | Eigene bisherige Gestaltung; Umstellung nur auf Auftrag |

Eine Ansicht vollständig umstellen oder ihren bestehenden Stil fortführen; nicht mischen. Menüänderungen verändern keine Spielflächen nebenbei. Umstellungen hier nachführen; implementiert, geprüft und geplant unterscheiden. Die Experiment-Ausnahme hebt gemeinsame Sicherheits-, Offline- und Zugänglichkeitsanforderungen nicht auf.

## Visuelle Richtung

Schwebende Insel als plastische Abenteuerwelt: Landschaft rahmt freie Inhalte, Materialien machen Aktionen erkennbar. Warme Sonne, kühles Füll-/Kantenlicht, weiche Schatten, facettierte Körper und leichte Körnung. Pro Ansicht ein Blickfang und eine wichtigste nächste Aktion; danach Ruhe.

Aktuelle Illustrationen/Buttons: `src/assets/expedition/`. Frühere prozedurale Quellen: [Grafikwerkzeuge](docs/startscreen-render.md). Historische Renderkompositionen sind keine aktuelle Menüvorgabe. Neue Grafik im Projekt modellieren; fremde Modelle nur mit geprüfter Lizenz/Herkunft. Keine Fotos, Emoji oder flachen Ersatzflächen für Weltgrafik.

## Materialien und Schrift

Farben aus `--iw-*` in [inselwelt.css](src/styles/inselwelt.css); alte Renderpalette in `kit.ts`/`sprites.ts`. Keine ähnlichen Parallelpaletten.

| Material | Grundfarbe | Rolle |
| --- | --- | --- |
| Gold/Citrin | `#ffd777` → `#f1aa4c` | Hauptaktion |
| Amethyst | `#dcaefc` → `#c18ef2` | Gleichrangige zweite Wahl, Online |
| Stein | `#7c7092` → `#605575` | Nebenaktionen, Werkzeuge, Fortsetzen |
| Holz | `#dea468` | Schilder/Abschnittstitel |
| Glas | `#1f1c54`, 74 % | Status/kurze Hinweise |
| Papier | `#fff8ea` | Formulare, Listen, Hilfetexte |

Textkontrast ≥4,5:1 auf tatsächlichen Flächen, nach Neurendern/neuen Kombinationen erneut messen. Text braucht Materialhintergrund. Farben nie allein: Auswahl mit Rahmen/Häkchen, Bereitschaft mit Text, Fehler konkret. Spielfarben (Qwixx, Würfel, Karten) semantisch erhalten.

Lilita One: Titel/kurze Hauptzeilen; Lexend: Bedienung/Fließtext (400–500, Bedienelemente 600). Lokal über Fontsource und offline verfügbar; keine weiteren/externen Schriften. Bestehende Spielansichten behalten ihre Systemschriften (Trebuchet, Georgia für Karten und Intro-Titel) bis zur Umstellung. Logo als Bild mit Alternativtext „GoldenSchmidtGames“.

Großschreibung per CSS nur auf kurzen Tafel-/Schildtiteln (etwa 18 Zeichen). Klare Titelhierarchie, kurze deutsche Aktionsnamen, gleiche Aktion gleich benennen. Beschriftung, zugänglicher Name und bestätigte Auswahl stimmen überein. Markenname GoldenSchmidtGames, Kurzform GSG.

## Menüs und Bausteine

`.iw-menu`/`.iw-dialog`, `IslandWorld`, `ScreenHeader`, `.iw-card`, `.iw-chip`, `.iw-note` und vorhandene Tasten verwenden. Ansichtsspezifisches CSS in eigener Datei; keine globalen Selektoren oder `!important` als Ersatz für Zuständigkeit. Regeln, Sitzungen und Transport bleiben außerhalb der Gestaltung.

- Höchstens eine goldene Hauptaktion; Amethyst daneben nur bei gleichrangiger Wahl, sonst Stein. „Party für alle beenden“ dunkel, niemals Gold, mit Papierbestätigung.
- Materialtasten mit heller Kante, sichtbarer Tiefe und Druckzustand. Expedition-Flächen verwenden; alte Sprites an der Renderquelle ändern.
- Symbole einfarbig ohne zusätzliche Kachel; große Tafeln mit Symbol, Haupt-/Unterzeile und Pfeil. Runde Pillen für Chips, Papier/Eingaben mit 12–16 px Radius.
- Eingaben mit sichtbarem Label. Fehler nennen Ursache/nächsten Schritt; Hinweise unterscheiden sich von Fehlern. Deaktivierte Aktionen entsättigt und technisch deaktiviert.
- Touch-Ziele ≥44 × 44 CSS-px, Stein-Tafeln ≥52 px, große Tafeln ≥70 px hoch; Abstand zwischen Nachbaraktionen.
- Nur [freigegebene Figuren](docs/approved-character-design.md). Eine gemeinsame drehbare 3D-Vorschau je Auswahl, unverzerrte statische Portraits in Listen; keine zusätzlichen Canvas-Vorschauen.

Spielauswahl online und lokal in denselben Gruppen (`GAME_GROUPS`): Kampfspiele, Rennspiele, Partyspiele, Karten/Würfel/Taktik, Minispiele; am Ende zugeklappt „Noch in Bearbeitung“ als Stein-Tafel.

Online zuerst Erstellen/Beitreten; Raumcode/QR sind Beitrittsarten. In Internet-Räumen teilt „Freunde einladen“ unter dem Raumcode einen Link; er öffnet das Beitrittsformular mit ausgefülltem Code, fragt Gäste ohne Namen danach und führt nie ungefragt aus dem eigenen Raum. Startwert und Testwerkzeuge von Partien mit Bots sehen nur Entwicklung und Admins. Erstellen beginnt mit dem zuletzt gespielten Spiel. „Host-Rolle weitergeben“ steht unter der Spielerliste und fragt auf Papier nach der Person. Galerie in Erstellen, Beitreten und Lobby aufklappbar; lokale Plätze mit Namen/eigener Galerie. Nur Partienoptionen in Einstellungen; Fragezeichen an Spielkarten öffnen Regeln. Verlassen/Beenden unter Bereitschaft absetzen.

Lokal: oben der Hinweis „Du gegen Bots auf diesem Handy, auch ohne Internet.“; Rennspiele nennen Ladegröße bzw. fehlendes Internet, Karten/Würfel/Taktik das gemeinsame Handy. Zuletzt für Entwicklung und Admins eine Stein-Tafel „Unity-Minispiele“ mit Untermenü (Unity-Spiele, Ladehinweis einmal oben; für Entwicklung zusätzlich Roll It Up! (Unity), Kampftraining und Proberaum). Bot-Karten nennen 1–5 Bots, Einrichtung trägt Spielnamen.

## Smartphone-Layout

Touch zuerst; ab 320 px kein horizontaler Überlauf. Lange Namen umbrechen/kürzen, ohne Aktionen/Portraits zu verdrängen. Hochkant untereinander; im Querformat ab 700 px passende Bereiche nebeneinander. Ausnahmen werden quer gespielt: Neon Racer – Kippen, Super Schulterkampf (Web und Unity) und Golden Kombat (Web) sowie die Unity-Rennspiele GoldenSchmidts Kart Adventure und GoldenSchmidts Tricky Tracks; im Hochformat dreht sich das ganze Spiel um 90°, oben rechts bleibt das App-Menü. Kulisse bildschirmfüllend; Abstände etwa 8/16/24/32 px. PC-Prüfungen ruhen.

Feste Aktionen brauchen Inhaltsabstand und Safe Areas; Bildschirmtastatur berücksichtigen. Dialoge passen in sichtbare Fläche, scrollen innen, haben erreichbare Schließen-Aktion und Fokus-Rückgabe. Die Zurück-Geste macht denselben Schritt wie die sichtbare Zurück-/Schließen-Aktion (`useBackStep`); im laufenden Spiel fragt sie „Partie verlassen?“ mit „Weiterspielen“ als Hauptaktion. Lobby und Spiele halten den Bildschirm wach (`useWakeLock`). Kamera-/Welteingaben unter Modals sperren. QR-Codes quadratisch, unverzerrt, mit weißem Rand.

## Start und Bewegung

Startbildschirm eine Bildschirmhöhe ohne Scrollen; bei Platzmangel zuerst Illustration verkleinern, Touch-Ziele erhalten. Status/Ton/Profil oben; Wappen/Motto und Spielzugänge darübergelegt. Rich’s Universe als kompakte Stein-Tafel unter den Spielmodi. Unten eine Werkzeugzeile: Fortsetzen links (falls verfügbar), Installation/Updates rechts; auf schmalen Handys Installation nur als Symbol. Kurzmeldungen als Glashinweis darüber, ohne Logo/Insel zu verkleinern. Keine Figuren oder Live-3D-Szene; CSS-Himmel bis Bilder bereitstehen. Die gemalte Schatztruhe ist nur für Entwickler und Admins eine Tippfläche zur Figurengalerie (ohne eigene Grafik, goldenes Leuchten beim Drücken, mindestens 44 × 44 px); für alle anderen bleibt sie Bild.

Beim ersten Einstieg landen Steintafel, GOLDEN, SCHMIDT, GAMES und Krone nacheinander; einmaliger warmer Kronenreflex. Kursives, zweizeiliges Motto zwischen goldenen englischen Anführungszeichen (“ … ”), Signatur außerhalb; es blendet ein, danach Spielbuttons. Bei Rückkehr/reduzierter Bewegung sofort verfügbar. Kurzer mechanischer Klick für Menüaktionen, Ton je Gerät schaltbar.

Bewegung erklärt Auftritt/Handlung; kein ständiges Wackeln/Blinken/Schweben. Höchstens ein Auftritt je Ansicht. `prefers-reduced-motion` entfernt Dekoration/Übergänge und erhält Auswahl, Bestätigung, Ergebnis. Fehlende Grafik blockiert keinen Zugang; WebGL-Ersatz bleibt nutzbar.

## Spielflächen

Brett-/Roll-It-Up-Details: [3D-Spielansichten](docs/inselparty-3d.md). Größere Figuren, schmale Wege, flache Symbole mit Tiefenprüfung; keine Feldnummern auf Karten. Plus blau, Minus rot, Ereignis grün, Shop hellblau, identisch in 3D/2D/Legende/Vorschau. Aktive Figur gelb markieren; Kamera startet bei ihr, „Zur Figur“/„Ganze Insel/Schale“ setzen zurück.

Brettansicht eine Bildschirmhöhe; Spielerleiste unten, Ziel/Inventar und seltene Informationen in schließbaren Panels. Feldinfo verändert keinen Ausschnitt. Keine Minispielauswahl unter dem Brett. Inselparty behält ihre Farbwelt. Bauschale: Emaille/Messing/Hügel, Lilita/Lexend, Glas und Gold/Stein; oben Münzen/Set/Ziel, unten Entscheidung/Reihenfolge. Vorschau vor Bestätigung, Kauf kompakt, Feldwirkung einmal, Kamera während Zug stabil.

Schlussrunden gelb markieren; bis erstem Wurf tiefblaue ×2-Ansage, Würfeln erreichbar. Siegerehrung: je Bonus-Trophäe eine Zeile mit goldenem/grauem Stern, danach Konfetti/Sieg; reduzierte Bewegung zeigt alles sofort.

Minispiele laufen im Vollbild: Die Spielfläche füllt den ganzen Bildschirm samt Safe Areas, ohne Rahmen. Match-Spiele: schwebendes dunkles Glas-HUD oben (links Titel in Gelb, Status, Spielerchips; rechts eigene Punkte, Ton, Menü „⋯“ mit Aufgeben, in der Übungsrunde „Übung verlassen“ und für den Host „Übung für alle beenden“); Canvas-Spiele beginnen unter dem HUD auf ihrer Hintergrundfarbe, Übersichtskameras halten das Feld darunter frei. 1st-Generation-Arenen behalten ihr Inselwelt-HUD als schwebende Tafeln. Eigene Themen je Spiel. Stick links, Aktionen rechts; bei Bomb Arena/Tank Trouble 132 px Steuerreserve und gelber Eigenmarker. Countdown/Ergebnis/Rückmeldung gemeinsam; keine Tastatur-/PC-Erweiterung. [Minispiel-Konzept](docs/minigames/konzept.md).

## Prüfung

Smartphone visuell/per Touch: schmale/kurze Displays, Querformat, lange Namen, Auswahl/Fehler, Fokus, reduzierte Bewegung, Offline-Zugriff. Prüfungen gemäß AGENTS.md; Start/Menüs in `home-screen.spec.ts`/`party-menus.spec.ts`, Rich’s Universe in eigenem Spec. Browseremulation ersetzt keine Android-/iPhone-Messung.

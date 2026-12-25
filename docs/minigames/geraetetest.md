# Gerätetest

Reale Leistung, Touch, Kamera und Funklatenz prüfen. Chromium-Emulation ersetzt das nicht; bisher kein Geräteprotokoll eingetragen.

## Ablauf

Android und iPhone, möglichst älteres Gerät; sechs für Volllast. Je relevanter Fall Node- und Handy-Host. App pro Gerät mit `?messung` öffnen, `?messung=0` schaltet aus; Einstellung bleibt lokal gespeichert.

| Wert | Orientierung |
| --- | --- |
| FPS | ≥50 |
| 95. Perzentil Bildzeit | ≤25 ms |
| Bilder >50 ms in 5 s | 0–2 |
| Zustandsabstand / längste Pause | Soll 50/100 ms je Modul; bei 20 Hz möglichst ≤70 ms, Pause ≤200 ms |
| Rundlauf | ≤150 ms |

„Werte kopieren“ übernimmt Werte/Gerät. Kamera-Regler sind lokale Diagnosewerte; der alte Nachdreh-Regler belegt keine aktive automatische Kameradrehung.

## Schwerpunkte

| Bereich | Prüfen |
| --- | --- |
| Tower Tumble | Hohe Türme, Handy-Host mit sechs Personen, Pfeil-Tipp-/Haltegeschwindigkeit |
| Lava | Etagen, Wischkamera/Übersicht, Schubser/Hechten, Randsturz ohne Respawn, Startschutz, Rundenlänge |
| Turmsicht | Orientierung, Lesbarkeit hell/dunkel und „zuletzt gesehen“, kamerarelatives Zielen, gleichzeitiges Lenken/Kamerawischen oben rechts |
| Neon Pong | Schräge/schnelle Bälle treffbar, kein Flackern; knapp verpasste Bälle noch rettbar, weit verfehlte gehen durch |
| Bumper Mayhem | Item-Kisten erkennbar, Ölfleck/Schockwelle verständlich, Riesenauto-Größe |
| Neon Racer | Lenkrad und Pedale mit zwei Daumen, Item-Knopf, Lesbarkeit bei voller Fahrt; Kippen: gedrehtes Querformat in der installierten App, Safe Areas, Freigabe (iOS), Lenkrichtung, „Lenkrad ausrichten“, Pfeil-Rückfall |
| Golden Kombat | Gedrehtes Querformat, Safe Areas, Daumenbogen (Angriff/Sprung/Block/Spezial/Ulti/Wurf, klassisch Schlag/Tritt) ohne Verdecken der Kämpfer, [Kampfsteuerung](konzept.md#kampfsteuerung) mit Joystick und Richtungstasten in allen drei Größen, Kombos im Takt, Doppeltipp zur Seite (Vorstoß, Ausweichschritt) ohne ungewollte Auslösung beim Laufen, Block halten, Block halten + Spezial mit einem Daumen (verstärkt), Schlag von oben (Sprung, dann ↓ + Spezial), Comeback (Leiste steigt einmal um ein Drittel) unter 30 % Energie, Fatality-Eingabe, Fraktionswahl |
| Super Schulterkampf | Gedrehtes Querformat, Safe Areas, Daumenbogen (Angriff/Spezial/Sprung/Abwehr/Aufheben) ohne Verdecken, [Kampfsteuerung](konzept.md#kampfsteuerung): Joystick (Totzone, Ring), Richtungstasten (Diagonalen, Gleiten) und alle drei Größen, Umstellen im Menü ⋯ während der Partie, Kamera mit sechs Kämpfern, Vorhersage der eigenen Figur in Unity bei Funklatenz |
| Kampfsteuerung (K08) | Auf jedem Handy in beiden Spielen Bewegung links und rechts mit Joystick und Richtungstasten probieren. Bei gehaltenem Stick die Seite wechseln, erst nach erneutem Drücken darf die Figur loslaufen. Gegenrichtungen mit zwei Fingern, Gleiten zur Diagonalen und Schlag aus der Bewegung testen. Bei 80 % Deckkraft auf hellen und dunklen Flächen Texte, Symbole und Ladering prüfen. Hochformat, Notch, große Tasten und „Kombos“ auf Überschneidungen prüfen. Nach Wiedereintritt müssen Seite und Deckkraft erhalten bleiben. |
| Kampfspiele (Ausgangswerte) | Je Spiel eine Runde Web und Unity mit `?messung`. Eingabe bis Bild: Zeitlupenvideo der Handykamera (z. B. 240 Bilder/s) von der Berührung bis zur ersten sichtbaren Bewegung, für Angriff und Sprung je zehnmal; Median und Höchstwert in die Beobachtung. Zielwerte: [Kampfsystem-Plan](kampfsystem-plan.md#62-zielwerte-arbeitshypothesen-in-k00k15-kalibrieren) |
| Kampftraining (Entwicklung) | Lokal spielen → Unity-Minispiele → Kampftraining (nur Admin/Entwicklung): Spiel, Darstellung, beide Figuren und Partner wählen (steht, blockt hoch/tief, springt, greift an, zufällig). **Unity** zeigt Figuren und Animationen wie im Raum, gesteuert über Unitys HUD, darüber die Trefferdaten (Move, Phase, Fenster, Warteschlange, letzter Kontakt, Richtung, Takt); braucht beim ersten Start Internet. **Web** funktioniert auch offline. Beide zeichnen das Trefferbild (Körperboxen, Trefferkreise, letzter Kontakt). Menü „⋯“: Darstellung wechseln, Partner wechseln, Schaden bzw. Energie setzen, Trefferbild und Eingaben an/aus, Pause mit Einzelschritt (50 ms), Zurücksetzen. Unten zwischen Bewegung und Tasten stehen die letzten Eingaben: Richtung, Taste und der Zug, der daraus wurde (golden verbunden: Folge), oder warum keiner („zu früh“, „getroffen“, „Leiste nicht voll“). Prüfen: Die Anzeige verdeckt weder Kämpfer noch Tasten, Richtungskombos aus der Liste „Kombos“ kommen auch nach einem Seitenwechsel wie dort gezeigt, Animation passt zum Trefferfenster, Treffer passen zum Bild, Block hält ohne Lücke, Richtung stimmt mit dem Daumen überein |
| Vollbild | HUD lesbar und nicht über wichtigen Spielteilen, Menü „⋯“ (Aufgeben/Übung), Notch/Home-Leiste, Verbindungshinweis |
| Tower Survival / Schneeballschlacht | Survival-Tempo gegen Ende; Schneeball: Startkamera Richtung Mitte, Zielring, Antippen-Wurf, Antippen-Formen, 3D-Leistung mit sechs Figuren |
| Fallklappen / Windkanal / Glibberflut | Dauer und Schwierigkeit der verlängerten Läufe, Glibber gegen Ende; Serpentinen: Kamera an den Ecken, Kanten mit getimtem Festhalten; Wind: Streifen und Vorwarnung erkennbar |
| Parcours | Laufzeiten, Aktionen, Balkentreffer, Klettern/Wippen/Flut, Klappenwarnung/Wind/Standhaft |
| Übrige | FPS/Ruckler, kleine Figuren, Quick-Draw-Fairness, Light-Trails-Lenkung |
| Alle 3D-Szenen | Laden, Erwärmung über mehrere Runden, beide Bewegungseinstellungen |

## Protokoll

| Datum/Commit | Gerät/Browser | Hosting/Spielerzahl | Spiel | FPS/p95/Ruckler | Netz/Rundlauf | Kamera | Beobachtung |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

## Werte anpassen

Kamera: `ChaseCamera` in `src/three/lavaWorld.ts`, `tankWorld.ts`, `parcoursWorld.ts`, `snowWorld.ts`; tatsächliche Drehlogik prüfen. Glibber: `glibberflut()` in `shared/matches/parcoursCourses.ts` (`goo.rate`, `goo.accel`); Wippen/Aktionen: Strecken und `PC` in `parcours.ts`. Tower-Pfeile: `REPEAT_DELAY`/`REPEAT_EVERY` in `src/matches/games/towerTumble.tsx`.

Regel-/Balancewerte gelten auf allen Geräten gleich. Erst messen, dann Code ändern; anschließend `npm run test:rules` und betroffene UI-Prüfungen.

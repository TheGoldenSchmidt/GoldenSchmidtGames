# Technisches Konzept: Match-Minispiele

Gemeinsame Technik und gültige Regeln aller Match-Minispiele. Ursprüngliche Anforderungen: [Spezifikation](spezifikation.md); was hier steht, geht vor. Offene Arbeit: [Backlog](backlog.md).

## Einbindung

- **Ablauf:** `shared/party.ts` steuert Inselparty, Roll It Up!, Freies Minispiel und Schlag den GoldenSchmidt mit denselben Phasen `mini-bet → mini-intro → mini-play → mini-result/finished`: Anleitung, Bereitschaft, 3-s-Countdown (`mini.startAt`), Zeitlimit (`deadline`), Pause bei Verbindungsabbruch, Wiederbeitritt, Wertung (`partyMiniResults`). Ergebnisse der Brettspiele bestätigen alle aktiven Menschen.
- **Übungsrunde:** Nur der Host startet sie im Intro für alle (Aktion `practice`, Hostprüfung in `roomCore`) und kann sie für alle beenden; Einzelne verlassen sie über „Übung verlassen“. Sie läuft als `mini-play` mit `mini.practice.active`: dasselbe Minispiel in der gewählten Variante und Ansicht mit denselben Teilnehmenden wie das echte Spiel (Bots nur in Testpartien, im Duell nur die Duellanten), eigenes Layout aus einem abgeleiteten Seed. Sie vergibt keine Münzen, Punkte, Siege oder Duellpötte; danach geht es mit neuer Bereitschaft und dem Übungsplatz zurück ins Intro, das echte Spiel behält seinen Seed.
- **Ladesperre (Unity):** Bei Unity-Darstellung meldet jedes Handy mit der Aktion `loading`, solange sein Unity-Build lädt (`src/components/useUnityLoading.ts`, höchstens 60 s je Intro; ohne Verbindung gar nicht, und nach einem gescheiterten Laden hält das Handy bis zum Neuladen niemanden mehr auf). Start nach „Ich bin bereit“ und Übungsrunden warten darauf (`miniLoading`), die Intro nennt die Wartenden; spätestens die Intro-Frist (90 s) startet. Handys ohne Meldung (Bots, ältere App-Stände) halten nichts auf.
- **Intro-Spielszene:** Für Floor is Lava, Türenlotto und Bomb Arena (`MINI_TEASERS` in `src/components/MiniTeaser.tsx`) zeigt die Intro statt des Bildes einige Sekunden des Levels: Bots spielen nur auf diesem Handy mit festem Seed (nie dem des Raums) in der Web-Welt, als Zuschauersicht. Danach Bild mit „Spielszene ansehen“ bei gleicher Höhe; bei reduzierter Bewegung nur auf Wunsch, ohne WebGL nur das Bild.
- **Autorität:** `shared/roomCore.ts` läuft unverändert im Node-Server und im Handy-Worker (`src/nearby/host.worker.ts`). Ein 50-ms-Takt ruft `tickParty`; `party:control` wird geprüft und erst nach dem Speichern bestätigt. Ein Fehler im Spielschritt bleibt in seinem Raum (`tickRoom`): einmal protokolliert, nach 20 Fehlschlägen in Folge endet nur diese Partie; Nachrichten nach dem Speichern gelten nicht als Speicherausfall.
- **Ausfälle vor dem Start:** Passt das gezogene Minispiel beim Start nicht mehr zur Zahl der Teilnehmenden (der Host setzt ohne Getrennte fort), wird ein passendes gezogen (`fitMini`, notfalls eine klassische Arena) und die Intro nennt es; ohne Teilnehmende endet das Minispiel ohne Wertung. Ein Duell behält seine zwei Duellanten.
- **Module:** Jedes Spiel ist ein `MatchModule` in `shared/matches/` (reine, deterministische Funktionen über serialisierbarem Zustand mit eigenem Zufall). Das Framework (`framework.ts`) übernimmt Registrierung, Spielerzahl/Teams, Eingabeprüfung, festen Schritt, Sicht, Rangliste und Bots. Die 14 klassischen Arenen laufen getrennt in `shared/partyArena.ts`.
- **Eingaben `MatchInput`:** Stick (`x`,`y`), Zielvektor (`ax`,`ay`), gehaltene Tasten (`ha`,`hb`), kumulative Tipp-/Kommandozähler (`ca`,`cb`,`cn` + `n`), `echo`/`held` für die Laufzeitmessung. Werte begrenzt, alte Folgenummern und zurücklaufende Zähler ignoriert; fehlende Eingaben laufen nach 400 ms auf neutral aus.
- **Übertragung:** `party:match` mit 10 oder 20 Hz als eigene Sicht je Gerät (ohne Geheimnisse, Zahlen auf 1/1000 gerundet, Ereignisse 1,5 s). Tipps sofort zuverlässig, Stick alle 100 ms.
- **Darstellung:** Canvas 2D oder nachgeladene Three.js-Szene; Canvas bleibt Rückfall bei fehlendem WebGL, Ladefehler oder Kontextverlust. Interpolation und lokale Vorhersage glätten.
- **Nur Smartphone:** Touch (Stick, Tasten, Tippen, Wischen, Ziehen), keine Tastatur- oder PC-Layouts, keine `desktop`-Tests.
- **Texte:** `meta.instruction` ist der kurze Ziel-Satz im Intro, `meta.controls` erscheint im Countdown, `meta.rules` hinter „Alle Regeln“.

## Auswahl

`shared/minigameCatalog.ts`: Pool je Spielerzahl; `classic` (Standard an) nimmt die erste Generation (14 Arenen, Hook Wars, Chaos Run, Wippenwerk) hinzu. Gezogen wird aus einem Beutel mit einem Eintrag je Spielfamilie (`miniFamily`: Varianten wie Survival/Kippen zählen zur Familie, alle Hindernisläufe sind eine Familie mit zwei Einträgen); dieselbe Familie kommt nie zweimal hintereinander. Wettbewerbe wiederholen kein Spiel. Proberaum ist nie im Pool.

## Bausteine

| Baustein | Ort |
| --- | --- |
| Modulvertrag, Eingaben, Zufall | `shared/matches/types.ts` |
| Framework, Pool, Bots | `shared/matches/framework.ts`, `shared/partyBots.ts` |
| Geometrie, Physik | `shared/matches/geometry.ts`, `physics2d.ts` |
| Bühne (Vollbild, schwebendes HUD, Takt, Interpolation, Countdown, Menü) | `src/matches/MatchStage.tsx` |
| Steuerung (Stick, Taste, Tipp-, Wisch-, Zielfläche, Schieberegler) | `src/matches/controls.tsx` |
| Darstellung | `src/matches/render/*.ts`, 3D in `src/three/*World.ts`, gemeinsame Kamera `src/three/matchScene.ts` |

## Wertung und Fairness

- Das Modul liefert Platzierung, Spielpunkte und geteilte Plätze; eigene Stechregeln (Golden Goal, Stechdurchgang, Sudden Death) spielt es aus. Bleibt danach ein Gleichstand, wird der Platz geteilt: Inselparty gleiche Münzen (10/4/2), Wettbewerb gleicher erster Platz mit eigenem Einsatz.
- Teilnahme heißt: mindestens eine Eingabe. „Aufgeben“ beendet die Teilnahme; später Aufgebende stehen vor früher Aufgebenden. Bleibt eine Person übrig, endet das Match. Wer nach einer Pause passiv bleibt, gilt als ausgeschieden.
- Seeds bleiben bei der Autorität: `publicParty` entfernt `mini.arenaSeed`, `publicMatch` setzt `seed` und `rng` auf 0, damit Geräte verdeckte Teile (Türen, Täuschungen) nicht nachrechnen. Grenze: Klassische Arenen berechnen ihre angekündigten Hinweise (Lückenwand, Kommandos, Fotopunkte) auf dem Gerät aus `arena.seed`; künftige Hinweise wären dort vorhersagbar.
- Gleichzeitige Ereignisse werden in fester Reihenfolge symmetrisch aufgelöst (z. B. Kopf an Kopf in Light Trails); Module dürfen den 50-ms-Schritt unterteilen.
- **Quick Draw:** Nur der Server kennt den Signalzeitpunkt und sendet ihn erst bei Erreichen. Die Gerätezeit (Anzeige bis Tipp) gilt nur in `[Serverdauer − Zuschlag, Serverdauer]`, Zuschlag = gemessene Laufzeit (≤300 ms) + Takt; unter 80 ms oder vor dem Signal ist Fehlstart.

## Gültige Regeln je Spiel

Nur Abweichungen von der [Spezifikation](spezifikation.md); Werte stehen als Konstanten im jeweiligen Modul.

| Spiel | Gültiger Stand |
| --- | --- |
| Neon Pong | Hochformat, eigenes Tor unten, Schläger per waagrechtem Ziehen (≤42 Einheiten/s, eigene Anzeige bis 250 ms voraus). Trefferfläche = Ball × 1,2 + 0,04; knapp verpasste Bälle (≤0,7 daneben) bleiben halbe Laufzeit + 50 ms rettbar. Ball 6,5, +0,45 je Treffer, höchstens 15; Kurve höchstens 70°. Power-up alle 10–15 s für das Team des letzten Treffers: breiter Schläger 5 s, Mehrball, Kurve 6 s, Zeitlupe 4 s (nur Bälle Richtung Sammlerteam). Nur 2 oder 4 Spieler. Golden Goal höchstens 30 s, danach geteilter Sieg. |
| Quick Draw | Duell höchstens 9 Runden, Gruppenstechen höchstens 3 Durchgänge, danach Rundenstand bzw. geteilter Platz. |
| Light Trails | Feld 30 × 48, konstante Fahrt, stufenlose Lenkung (Stick = Richtung, ⟲/⟳ halten = voll). Startplätze auf einem inneren Ring, im Uhrzeigersinn, Zuordnung rotiert je Durchgang. Schrumpfen ab 14 s, Durchgang höchstens 45 s; Überlebende teilen ohne Bonus. |
| Tank Trouble | Labyrinth 7 × 11, Ziegel halten 2 Treffer und schlucken die Kugel. Rechts ziehen = zielen, loslassen = schießen, kurz tippen = letzte Richtung. Stechen höchstens 30 s. 2.5D mit gewählter Figur in der Luke; eigener Ziellaser nur bis zur ersten Wand, keine Abprallvorhersage; 132 px Steuerreserve. |
| Tank Trouble in 3rd/1st Person (`tankview`) | Ansicht, kein eigenes Minispiel (nicht im Pool). Tank-Regeln; Sicht = von der Panzermitte ausgeleuchtete Fläche (Strahlen bis 6, enden an der ersten Mauer). Objekte zählen dazu, sobald ein Teil ihres Umrisses darin liegt; wer sie verlässt, hinterlässt 2 s „zuletzt gesehen“. Zuschauer sehen alles, Bots dieselbe Sicht. Kamera oben rechts wischen. |
| Bomb Arena | K.o. = letztes Leben durch fremde Bombe (+2). Kettenreaktion = eine Explosion (höchstens 1 Schaden je Spieler). Spirale ab 25 s (1 Feld je 0,35 s); geteilter Rundenbonus anteilig. Sudden Death nur Punktgleiche: 1 Leben, Schließen ab 8 s, höchstens 30 s. Feste geneigte 3D-Kamera, ganzes Feld sichtbar, 132 px Steuerreserve. |
| Floor is Lava | 3 Etagen à 9 × 13 Platten; über einem Loch fällt man in 0,45 s eine Etage tiefer, nur ein Loch der untersten führt in die Lava. Kein Respawn: Lava = raus für den Durchgang. 0,5 s Startschutz, Rand bricht bei 16 s und 23 s. Sprung 0,55 s (× 1,4), Hechten, Schubser 0,22 s (Abklingzeit 2,5 s; Getroffene rutschen 0,35 s mit 6,5/s; nur dieselbe Etage, nicht im Fall). Überleben +3, je früher gefallene Person +1. Durchgänge bis 30 s, Stechrunde nur Punktgleiche bis 25 s. Kamera folgt der eigenen Etage. |
| Sumo Smash, Bumper Mayhem | Gemeinsamer Kern `ringCore.ts`: Ring-Out gilt für die Person, die in den letzten 3 s am stärksten geschoben hat (+2). Rangfolge Sieger, Ausscheidezeit, Leben, Ring-Outs. Sudden Death nur Gleichauf (1 Leben, kleiner Ring, höchstens 20 s). Neustart aller nur, wenn zwei übrig sind. |
| Sumo Smash | Stoß 0,24 s, Abklingzeit 2,5 s, kein Stoß (bzw. Turbo) im Rutschen nach einem Treffer, starke Treffer mit Kontrollverlust; stoßen zwei frontal gegeneinander, gewinnt der schnellere Stoß, gleich schnelle prallen beide zurück (die Reihenfolge der Spielerliste entscheidet nie). Ring schrumpft 40–75 s. Kampfspielkamera. |
| Bumper Mayhem | Lenkung mit begrenzter Drehrate, Turbo 0,8 s alle 4 s, zwei Pfosten, Schrumpfen ab 45 s. Gummi prallt: Elastizität 0,95, jede Berührung stößt beide um ≥ 2,6 m/s auseinander, harte Treffer × 1,3 (≤ 14), der Rammer prallt zurück. Item-Kisten ab 4 s alle 6–9 s (höchstens 2): Riesenauto 6 s (Körper × 1,45), Ölfleck 8 s, Schockwelle (Radius 2,8). Keine Items im Sudden Death. |
| Chaos Run | Brücken stürzen je Läufer ein, keine Beeinflussung. 8 Module à 24 m mit Checkpoint, jeder der 6 Typen mindestens einmal; Wand 1,7 nur mit gehaltenem Sprung, Balken nur rutschend; Wischen nach unten in der Luft = schnell fallen und rutschen. |
| Arrow Masters | Zielen wie an einer Bogensehne, Vorschau der ersten 0,35 s ohne Wind, Ziel bis zum Abschuss verdeckt. Arena 20 × 14, neun Standplätze je Runde neu, „DU“-Hinweis, Wind bis ±3. Besiegte bis Rundenende raus, Eigentreffer kosten ohne Punkte. Je einmal Dreifach- und schwerer Pfeil. Stechen: kleinster Abstand zur Scheibenmitte. |
| Tower Tumble | Turmrennen: alle gleichzeitig auf eigenem Sockel (5 Zellen), gleiche Steinfolge aus 7er-Beuteln; Sieg nach 2 s über 16 m, sonst nach 120 s Höhe ruhender Steine. Eigene deterministische Physik `physics2d.ts` (Box2D-Lite, 3 Teilschritte je 50 ms, 12 Iterationen, Warmstart im JSON-Zustand, damit ein Neustart exakt fortsetzt). Fallender Stein kinematisch im Halbzellenraster bis zum ersten Kontakt; ⇦/⇨ verschieben (Halten: 240 ms, dann alle 80 ms). Turm schläft nach 0,4 s Ruhe. Verloren unter −6 m oder neben dem Sockel. Sicht: Körper gepackt, fremde Türme auf 1 cm. |
| Tower Tumble – Survival | Keine Ziellinie; 3 verlorene Steine = raus; Fall wird bis 180 s auf × 1,8 schneller. Letzter Baumeister gewinnt, sonst höchster Turm, dann weniger Verluste. |
| Neon Racer | Rundkurs ≈318 Einheiten, 3 Runden, 15 s Nachlauf, höchstens 150 s. Lenkrad (±120° = voll, federt zurück), Gas/Bremse getrennt, Item per Tipp. Kisten in vier Reihen (3 s Rückkehr), Items nach Platz gewichtet: Turbo 1,5 s, Blaster 3 Schüsse, Lenkrakete, Schild 5 s; Treffer 1–1,5 s Schleudern. Fortschritt entlang der Mittellinie. Nur Canvas. |
| Neon Racer – Kippen | Gleiches Rennen quer: Im Hochformat dreht sich das Spiel um 90°. Lenken über den Rollwinkel aus `deviceorientation` (32° = voll, 2,5° Totzone, Ruhelage beim Start oder „Lenkrad ausrichten“); ohne Sensor/HTTPS Pfeiltasten. |
| Schneeballschlacht | Arena 22 × 22, punktsymmetrisch. Höchstens 2 Bälle: „Formen“ antippen, dann formt jeder Stillstand je 1 s einen Ball; Schneehaufen (6 s Rückkehr). Flacher Wurf, Reichweite 12, Mauern/Bäume halten auf. Ziehen zielt, Antippen wirft auf den markierten Gegner (gelber Ring); Menschen rasten nur bis ±11° um Ziel bzw. Blick ein und halten nicht vor, Bots behalten ±22° mit Vorhalt. Treffer −10 % Tempo, 0,5 s Schutz, nach 3 Schneemann. Sieg: zuletzt übrig, sonst weniger kassierte, dann mehr ausgeteilte Treffer. |
| Super Schulterkampf | Plattformkampf von der Seite, quer gehalten (im Hochformat um 90° gedreht). Eigene Kachel `schulterkampfvoll` (3 Leben, 7 min) und Pool-Fassung `schulterkampf` (2 Leben, 2,5 min), 2–6 Personen. Bühne 15 m mit drei durchlässigen Plattformen, Blast-Zone ±17 / −10 / +15 m. Treffer erhöhen den Schaden in Prozent, Rückstoß wächst damit; Fall aus der Arena = Leben weg, K.o. für den letzten Treffer der vorigen 6 s, Rückkehr nach 1,8 s mit 2 s Schutz. [Kampfsteuerung](kampfanimationen.md#steuerung-ohne-gegenstand) mit Dreierkombo, Kinnhaken, drei Kickhöhen, Luftangriffen, hoher und tiefer Deckung, Parade, Rolle und Luftausweicher. Spezial nach Richtung und Ladung bis 0,8 s. Sprung, Doppelsprung, Kantengriff (≤2,8 s). Waffen ab 5 s alle 8–12 s, höchstens 2: Schwert, Blaster (6 Schuss, 2 Magazine, Nachladen), Zauberstab (4 Feuerbälle), Wurfbombe, Kräutertrank (−30 %). Tipps laufen in 5 Teilschritten je 50 ms und warten bis 200 ms; jede Sicht enthält die eigenen wartenden Tipps (Unity-Vorhersage). Nach der Zeit: Leben, dann weniger Schaden. |
| Hook Wars | Haken als Strahl (Reichweite 7,5) auf den nächsten Anker in 0,7 Abstand oder einen Gegner davor; Halten zieht mit 5/s, Seil begrenzt (Schwingen). Stick oben = Sprung, Plattformen von unten durchlässig. Abklingzeit 4 s nur nach Gegnertreffer, Fehlschuss 0,35 s. Spiegelbildliche Zonen, Kerne alle 6 s an 5 Punkten (höchstens 3). Gleichstand: höchstens 30 s Verlängerung. |

## 3D-Szenen und Parcours

`MatchClient.world`/`MatchStage` wählen WebGL oder Canvas, `preloadMatchWorld` lädt im Intro. Fehler führen ohne Raumverlust zur Canvas. Kamera: `ChaseCamera` und `cameraRelative`/`chaseStick`/`chaseAim` (`src/matches/client.ts`); Ausrichtung beim Start/Respawn, danach nur per Wischen. Skelettfiguren: [Figurenpipeline](figuren-rigged.md); klassische Figuren werden in Sumo, Bumper, Chaos Run und Parcours durch Basismenschen nach Farbplatz ersetzt.

**Parcours** (`shared/matches/parcours.ts`, Strecken `parcoursCourses.ts`): Laufen, Springen, Hechten, Festhalten und Ducken teilen deterministische Physik; Tür-/Pfadgeheimnisse werden vor Entdeckung nicht übertragen. Wertung nach Ankunft, sonst Fortschritt; Ende, wenn alle im Ziel/raus, 20 s nach der ersten Ankunft oder nach 120 s.

- **Kanten:** Festhalten fängt nur, wenn der Knopf beim Vorbeifallen frisch gedrückt wird (≤320 ms, `PC.grabWindow`); hängend zieht Stick zur Wand oder Springen hoch.
- **Hindernislänge:** Abschnitte über dem Abgrund sind länger als Sprung + Hechten (≈11 m nötig); `parcours-test.ts` misst das mit der Physik.
- **Gewundene Strecken:** `Course.route` (achsparallele Abschnitte); Fortschritt, Kontrollpunkte, Bots (`parcoursFrame.ts`) und Kamera folgen dem Weg.
- **Läufe:** Türenlotto, Kreiselkurs, Glibberflut (Serpentinen-Aufstieg, Glibber 0,2 m/s + 0,003 m/s² ab 3 s), Geisterpfad, Fallklappen, Windkanal (Böen mit 0,8 s Vorwarnung, `windState`), Kletterwand (zwei Wände mit je vier Stufen, Zwischenplateau mit Kontrollpunkt, an der zweiten Wand schmalere und schneller verschwindende Griffe); Wippenwerk gehört zur ersten Generation. **Standhaft:** Sturz = raus, letzter Überlebender bzw. Sturzzeit, höchstens 90 s.
- Eigene Gameshow-Strecken; kein Nachbau fremder Level oder Figuren.

## Proberaum und Unity

`shared/proberaum.ts` + `proberaumCourse.ts`: lokale Übungsinsel mit demselben Parcours-Kern, nicht in `MATCH_IDS`, `COURSE_IDS` oder im Pool; `practice` unterdrückt Rennende und Ausscheiden. Einstieg `PracticeWorldScreen` (nur Entwicklung/Admin).

**Darstellung und Ansicht:** Der Host wählt in der Intro-Tafel (und im Spielmenü) vor „Ich bin bereit“ für alle die Variante (Unity/Web) und Ansicht (Draufsicht, 3rd, 1st Person) des nächsten Minispiels (`shared/minigameLooks.ts`, Aktion `look`; Übungsrunden verwenden dieselbe Wahl). Für [Super Schulterkampf gegen Bots](kampfanimationen.md#offline-gegen-bots) ist Web voreingestellt. Mit Unity rechnet weiter die Raumautorität, Unity zeichnet nur; Ausnahme ist der Pilot „Unity · Host rechnet“ für Floor is Lava (Relais-Modul `lavahost`, Socket-Nachricht `party:unity`, [Unity-Minispiele](../../UnityGames.md#unity-als-darstellung-im-raum)). Die Einträge im Unity-Untermenü laufen dagegen lokal ohne `roomCore`. Beides: [Unity-Minispiele](../../UnityGames.md).

## Leistung

Pixelratio begrenzen, Geometrien teilen/instanzieren, Partikel begrenzen, `SceneKit`-Qualitätsstufen nutzen; Ziel 60 FPS, mindestens stabile 30. Der Handy-Host klont Zustände je Takt: Tower Tumble mit hohen Türmen und Lava mit mehreren Etagen besonders messen. Erst messen, dann optimieren; Physik/Fairness nie für Dekoration ändern. Reale Abnahme: [Gerätetest](geraetetest.md).

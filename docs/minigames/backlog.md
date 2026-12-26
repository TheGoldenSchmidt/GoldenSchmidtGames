# Minispiele: Stand und offene Arbeit

Architektur und gültige Regeln: [Konzept](konzept.md). Ausgangsregeln: [Spezifikation](spezifikation.md). Erledigtes steht in der Git-Historie.

## Implementiert

- Match-Framework, Touch-Steuerung, Bots/Übung, Party-/Wettbewerbsanbindung und beide Hostingadapter. Spiele: `MATCH_IDS` in `shared/matches/framework.ts`; Pool und Spielfamilien: `shared/minigameCatalog.ts`; gültige Regeln: [Konzept](konzept.md#gültige-regeln-je-spiel).
- Auslosung nur aus fertig überarbeiteten Minispielen; die übrigen einzeln spielbar unter „Noch in Bearbeitung“ ([Auswahl](konzept.md#auswahl)).
- Proberaum: lokale Übungsinsel, kein Pool-Eintrag. Unity-Fassungen: [Unity-Minispiele](../../UnityGames.md).
- 3D-Match-Szenen mit Canvas-Rückfall; Figuren: [Skelettfiguren](figuren-rigged.md).

**Implementiert ist keine Abnahme auf echten Handys.**

## Offen

| Thema | Nächster Schritt |
| --- | --- |
| Echte Geräte | Android/iPhone, möglichst älteres Gerät, Node und Handy-Host bis sechs Geräte nach [Gerätetest](geraetetest.md) prüfen. |
| Unity im Raum | Weitere Unity-Spiele nach demselben Muster auf die Darstellung im Raum umstellen; Stand und offene Spiele: [UnityGames.md](../../UnityGames.md#spiele-und-stand). Ansichten in `MINI_LOOKS` ergänzen. |
| Pilot „Host rechnet“ | Floor is Lava mit „Unity“ und „Unity · Host rechnet“ auf echten Handys vergleichen (Spielgefühl, Verzögerung der Mitspieler, Wärme des Host-Handys); danach entscheiden, welcher Weg für weitere Spiele gilt. |
| Noch in Bearbeitung | Minispiele aus `WORKSHOP_MINI_IDS` überarbeiten (Regeln, Steuerung, Unity-Fassung) und nach Abnahme in `READY_MINI_IDS` aufnehmen. Am nächsten dran: Quick Draw, Light Trails, Neon Pong (nur 2 oder 4 Personen). |
| Unity-Umstellung | Rückmeldungen auf echten Handys einholen, dann die Reihenfolge in [Unity-Minispiele](../../UnityGames.md#spiele-und-stand) weiter abarbeiten. |
| Handy-Hosting | `nearby.spec.ts` mit Match-Spielen in WebRTC-fähiger Umgebung prüfen. Frühere Cloud-Grenzen sind kein aktueller Laufbeleg. CI nur auf ausdrücklichen Wunsch. |
| Tower Tumble | Hohe Türme, Pfeilsteuerung und Leistung auf Handy-Host/Render Free messen. Bots nur zum Üben. |
| Kamera/Balance | Klettern, Balkentreffer, Sprung/Hechten, Lava-Etagen/Schubser, kleine Figuren, Light-Trails-Lenkung, Quick-Draw-Fairness und Funklatenz beurteilen. |
| Bots | Insbesondere Hook Wars und Chaos Run einfach; im Kreiselkurs bleibt gelegentlich ein Bot am Rührwerk hängen. Keine hohe Spielstärke zugesichert. |
| Arrow Masters | Ego-Perspektive offen, Spezialpfeile vorhanden. |
| Neon Racer | Kippsteuerung auf Android und iPhone (Vorzeichen, Ruhelage, Querformat-Layout, Freigabe) prüfen; Streckenlänge, Item-Balance und Lenkradgefühl beurteilen. Nur Canvas, keine 3D-Variante. |
| Super Schulterkampf | Auf echten Handys quer prüfen: Daumenbogen auf beiden Seiten mit Joystick und Richtungstasten in allen Größen, Lesbarkeit bei 80 % Deckkraft, Kamera mit sechs Kämpfern, Spürbarkeit der Vorhersage bei Funklatenz, Eingabefenster beim tiefen Block auf Plattformen, Balance von Sonnenbeben, Waffen und Rempler. [K07](kampfsystem-plan.md#k07--super-schulterkampf-vollständig) überschreitet mit sechs langen Spieler-IDs das 5-KiB-Ziel. Kompression in K14 nur mit F4. |
| Golden Kombat | Neue und klassische Belegung im selben Duell samt Wiederbeitritt prüfen. Auf echten Handys quer prüfen: Daumenbogen der sechs Tasten und „Kombos“ bei beiden Seiten und 80 % Deckkraft, Kombo-Takt und Fatality-Eingabe bei Funklatenz, Trefferstopp und beide Wurfrichtungen, Lesbarkeit der Ansagen, Bildrate und Wärme der 3D-Figuren, Schilde, Ultis und Fatalities, Ladezeit vor dem Kampf. Balance der drei Fraktionen und Bot-Stärke beurteilen. Offen: eigene Bühne und Klänge je Fraktion, zweite Figur und zweite Fatality für die Flammenteufel. |
| Doppelgänger | Auf echten Handys mit 3–6 Personen nebeneinander klären: Fallen Menschen am Laufstil auf (Stick-Zittern, gerade Wege zu Münzen)? Zahlt sich Gier zu sehr aus? In Bot-Simulationen holt eine Figur, die jede Münze direkt anläuft, trotz häufiger Enttarnung (40–47 % der Runden) das 1,6- bis 2-Fache der Punkte unauffälliger Bots, die allerdings schlecht beobachten; Stellschrauben: Bonus, Anteil behaltener Münzen, Münzwege der Statisten. Blindes Zuschlagen kostet zu sechst kaum etwas (Erwartung etwa −0,2 Punkte je Schlag). Außerdem Lesbarkeit der 20 Figuren, Gleichzeitigkeit der Töne, Markierung bei Funklatenz und Datenmenge (≈2 KB je Sicht, 20-mal je Sekunde) prüfen. Grenze: Das Host-Handy kennt beim Handy-Hosting den ganzen Spielstand. Ideen, nicht umgesetzt: geheime Aufträge, Marktereignisse, eine verdeckte Rolle in derselben Menge, daraus später ein eigenes Rollenspiel mit eigenem Namen und Aussehen. |
| Rennspiele | Für alle freigegeben: allein, auf der Konsole und zu 2–6 auf getrennten Handys, mit drei Längen, Zufallsstrecken und Grand Prix. Nächster Schritt: Online-Rennen auf echten Handys und Fahrgefühl am TV mit Gamepad, danach Inhalte ([Etappen](rennspiele-plan.md#etappen)). |
| Kampfsystem | Überarbeitung beider Kampfspiele nach dem [Kampfsystem-Plan](kampfsystem-plan.md); Paketstatus dort. Grenzen online ([Ist-Analyse](kampfsystem-audit.md#51-belegte-fehler)): Drücke zählen ab dem Takt nach ihrer Ankunft (BF3, bewusst beibehalten). Ein anderer Befehl direkt nach dem ersten wartet, bis die eigene Sicht den ersten bestätigt (im Netz-Harness WLAN Median 53 ms, Mobilfunk 171 ms); eine Befehlsliste je Paket (F4, K14) hebt das auf. Der Handy-Host hat 0 ms Eingabeweg (BF5). |
| Schneeballschlacht | Zielhilfe (±22°, Antippen ±66° im Kamerabild) und Antippen-Formen auf echten Handys beurteilen; Reichweite, Bot-Stärke und 3D-Leistung mit sechs Figuren prüfen. |
| Parcours-Länge | Verlängerte Fallklappen, Windkanal und Serpentinen-Glibberflut (Dauer, Glibbertempo, Kamera an Ecken) mit Menschen beurteilen; Bots sind kein Maßstab für die Schwierigkeit. |
| Kanten | Zeitfenster fürs Festhalten (320 ms) mit Funklatenz auf echten Handys prüfen. |
| Wind-Ideen | Nicht umgesetzt: Figur lehnt sich gegen den Wind, Windgeräusch je Böe, Böen-Zeitleiste im HUD, flatternde Fahnen an den Stegen. |
| Weitere Läufe | Ideen: Teamstaffel, Rutschbahn, wechselndes Labyrinth, weitere Finals. Nicht implementiert. |

## Prüfungen

Befehle/CI/Build-Reihenfolge: [AGENTS.md](../../AGENTS.md#passende-prüfungen).

Regeltests unter `scripts/`: Determinismus, JSON-Neustart, Gleichstände, Zeitlimits, Teilnahme, 2/4/6 Personen (Neon Pong 2/4). Online: Match-, Modus- und Neustarttests. Smartphone: `match-games.spec.ts`, `practice-world.spec.ts`, `nearby.spec.ts`. Zufallsminispiele mit `toArenaMini`/`participate` aus `party-session.ts` behandeln. Fälle zu den eigenen Welten der App spielen die Web-Ansicht (`onlineSession(…, web = true)`, in Intros `webLook`; `toMini` tut das selbst), weil Unity dort Standard ist; Unity prüfen `unity-*.spec.ts`.

Vergangene „grün“-Angaben ohne Commit/Laufbeleg sind kein aktueller Prüfstand. Ergebnisse mit Datum, Commit, Befehl und Grenzen erfassen; reale Gerätefreigabe gesondert.

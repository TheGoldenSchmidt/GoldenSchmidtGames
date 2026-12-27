# GoldenSchmidtGames

Installierbare Smartphone-PWA für eine Freundesrunde: lokale Tischspiele, Brettspiele und gemeinsame Minispiele. Ziel: Betrieb ohne laufende Kosten.

## Spielen

| Modus | Nutzung |
| --- | --- |
| Qwixx, Durak, Kribbeln | Zusammen an einem Handy oder online auf getrennten Geräten |
| Das Reihen Spiel, Die Fünf Wege | Online auf zwei Handys mit verdeckter Aufstellung; an einem Handy in Rich’s Universe |
| Goldwissen | Quiz für 2–6 Personen auf getrennten Handys: Wissensfragen aus belegten Quellen, nachgerechnete Logikrätsel oder beides ([Regeln und Fragenpaket](docs/quiz.md)) |
| Bluffbande | Bluffspiel für 2–6 Personen auf getrennten Handys. Erfindet Antworten, entlarvt die Bluffs und punktet mit jedem überzeugten Mitspieler ([Regeln](docs/quiz.md#bluffbande)) |
| Inselparty, Roll It Up! | Brettspiele auf getrennten Handys; allein mit 1–5 Bots |
| Freies Minispiel | Passendes Minispiel direkt wählen |
| Schlag den GoldenSchmidt | Wettbewerb mit einmaligen verdeckten Einsätzen |
| Super Schulterkampf | Plattformkampf mit drei Leben auf getrennten Handys (quer gehalten); [offline gegen 1–5 Bots](docs/minigames/kampfanimationen.md#offline-gegen-bots) unter **Lokal spielen**, als kurze Fassung auch im Minispiel-Pool |
| Golden Kombat | Kampfspiel 1 gegen 1 auf getrennten Handys (quer gehalten): drei Fraktionen mit eigenen Kombos, Spezialangriffen, Ulti und Fatality; allein gegen 1 Bot ([Regeln](docs/minigames/konzept.md#gültige-regeln-je-spiel)) |
| Unity-Minispiele | Für Entwickler und Admins: Unity-Fassungen gegen Bots unter **Lokal spielen → Unity-Minispiele**; viele davon laufen zusätzlich mit Unity-Darstellung und Ansichtswahl in Räumen; Internet beim ersten Start ([Liste und Stand](UnityGames.md#spiele-und-stand)) |
| GoldenSchmidts Kart Adventure, GoldenSchmidts Tricky Tracks | Zwei Unity-Rennspiele (quer gehalten): Party-Kart mit Items und Zeitfahren mit Drift, auch abwechselnd im Versus. Für 2–6 Personen auf getrennten Handys im Raum, allein unter **Lokal spielen → Rennspiele** (Internet nötig, erster Start ca. 12 MB) und mit Gamepad in der [GSG Console Edition](docs/minigames/console-edition.md). Kurze, mittlere und lange Strecken, Zufallsstrecken nach Nummer, Grand Prix ([Plan](docs/minigames/rennspiele-plan.md)) |
| Proberaum | Lokale Übungsinsel für Entwickler und Admins unter **Lokal spielen → Unity-Minispiele**; Verbindung zum Öffnen erforderlich |
| Kampftraining | Für Entwickler und Admins im selben Untermenü: Super Schulterkampf oder Golden Kombat gegen einen Trainingspartner, in Unity mit Figuren, Animationen und Trefferdaten oder im Web mit Trefferbild (auch offline) ([Kurzanleitung](docs/minigames/geraetetest.md#schwerpunkte)) |
| Figurengalerie | Für Entwickler und Admins: Tipp auf die Schatztruhe im Startbild zeigt alle animierten Figuren mit ihren Animationen ([Details](docs/minigames/figuren-rigged.md#figurengalerie)) |
| Rich’s Universe | Eigener Bereich für lokale Experimente |

Vorher eine Figur wählen. Modi/Spielerzahlen: [Spielekatalog](shared/games.ts), einzelne Minispiele: [Minispielkatalog](shared/minigameCatalog.ts). Binokel ist angekündigt, noch nicht spielbar.

**Lokal spielen** und Räume zeigen die Spiele nach Gruppen, unfertige Minispiele zugeklappt am Ende. Lokal spielst du gegen Bots, Karten- und Würfelspiele gemeinsam an einem Handy; **Online spielen** führt zu Erstellen/Beitreten. Nach vollständigem Laden der PWA funktionieren lokale Spiele und Handy-Räume offline.

Über das Profil anmelden oder ein Einladungskonto anlegen: Anzeigename, Figur und Spieltöne werden geräteübergreifend gespeichert; abgeschlossene Online-Partien und Siege pro Spiel unter **Deine Statistiken** angezeigt. Admins verteilen Einladungen und Entwicklerrechte. [Kontoeinrichtung und Grenzen](DEPLOYMENT.md#konten-rechte-und-statistiken).

## Zwei Hostingarten

- **Über das Internet:** Node-Server, Beitritt per Einladungslink (**Freunde einladen** in der Lobby) oder Raumcode. Der Link enthält nur den Raumcode. Auf dem iPhone öffnet er den Browser, nicht die App vom Home-Bildschirm; dort den Raumcode eintippen.
- **Dieses Handy:** Host spielt mit und berechnet die Partie. Gäste koppeln sich im selben erreichbaren WLAN/Hotspot per QR-Einladung und Antwort; Textcodes sind ebenfalls möglich. Keine externen Verbindungsserver. Host-Handy aktiv halten; kein automatischer Gerätewechsel.

Die App vorher auf jedem Gerät laden. Installation: Android über den Browser, iPhone über Safari → Teilen → Zum Home-Bildschirm. Voraussetzungen, Speicherung und Einrichtung: [Deployment](DEPLOYMENT.md).

**Updates prüfen** und **Neue Version laden** stehen im Startmenü. Laufende Spiele werden nicht automatisch neu geladen.

## Entwicklung starten

Node.js ≥22:

```bash
npm ci
npm run dev
```

Client: `http://localhost:5173`; Server: `http://localhost:3001`.
Produktion: `npm run build`, danach `npm start`.
Zwischenstände gemeinsam auf Handys prüfen, bevor sie nach `main` kommen: [separate Testadresse einrichten](DEPLOYMENT.md#zwischenstände-testen-ohne-main).
Für Browserprüfungen einmal `npx playwright install chromium`; Standardprojekt ist `phone`. Prüfungen und Build-Reihenfolge: [AGENTS.md](AGENTS.md#passende-prüfungen).

## Dateigröße und Builds

`node scripts/check-repo-size.mjs` prüft den Git-Index nach `git add` und läuft auch
vor `npm run test:rules`. Über 10 MiB pro Datei oder 200 MiB insgesamt gibt es einen
Hinweis. Die Prüfung meldet fehlende oder überzählige WebGL-Build-Dateien und
versehentlich vorgemerkte lokale Player als Fehler. Die gemeldete Größe umfasst
den vorgesehenen Dateistand ohne Git-Historie.

Nur den [aktiven WebGL-Build](UnityGames.md) unter `public/unity/spiele/` halten.
Lokale Windows-Player und Testpakete in `unity/GoldenSchmidtUnity/Builds/Console/`
ablegen. Die [Quellen der Figuren](docs/minigames/figuren-rigged.md) lassen sich
bei Bedarf separat archivieren.

## Mitarbeiten

Die [Regeln für Zusammenarbeit und Auslieferung](AGENTS.md#zusammenarbeit-und-auslieferung) legen für Menschen und Agenten fest, welche Prüfungen und Freigaben ein PR braucht. `main` ist für die Live-Auslieferung vorgesehen. Richs Arbeitsablauf steht in [seiner Anleitung](src/richs-universe/README.md#zusammenarbeit-über-git). Claude Code lädt dieselben Regeln über `CLAUDE.md`.

## Dokumentation

- [Designregeln](designregeln.md), [Betrieb und CI-Auslieferung](DEPLOYMENT.md)
- [Spielregeln und Modi](docs/island-party-rules.md), [Brettdarstellung](docs/inselparty-3d.md)
- Unity-Probe: [Unity-Minispiele](UnityGames.md)
- Minispiele: [Regelbasis](docs/minigames/spezifikation.md), [Technik/Abweichungen](docs/minigames/konzept.md), [offene Arbeit](docs/minigames/backlog.md), [Gerätetest](docs/minigames/geraetetest.md)
- Figuren: [Freigabe](docs/approved-character-design.md), [klassische Modelle/Bots](docs/party-characters-and-testing.md), [Skelettfiguren](docs/minigames/figuren-rigged.md)
- Ansichten: [Intros](docs/game-intros.md), [Qwixx](docs/qwixx-cup.md), [Kribbeln](docs/kribbeln-visuals.md), [Grafikwerkzeuge](docs/startscreen-render.md)

Browseremulation belegt keine Leistung oder Sensorfunktion auf echten Handys; Geräteprüfungen bleiben gesondert erforderlich.

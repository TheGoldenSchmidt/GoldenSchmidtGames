# Kampfsystem – Ist-Analyse (Baseline)

Gilt für Golden Kombat und Super Schulterkampf (Voll- und Pool-Fassung). Grundlage für den [Kampfsystem-Masterplan](kampfsystem-plan.md). Gültige Regeln stehen weiterhin im [Konzept](konzept.md), Unity-Details in [UnityGames.md](../../UnityGames.md), Clips und Bilddaten in [Kampfanimationen](kampfanimationen.md).

**Stand:** Analyse auf Commit `d665997` (`main`). Die Folgecommits `819cfbe` (Mili-Figurdaten) und `43a8424` (#106, Super Schulterkampf offline gegen Bots) lassen die Befunde zum Kampfsystem unberührt; #106 betrifft Startdarstellung, Startoberfläche und den Ort der Kampf-Animationspakete ([Abschnitt 8](#8-leistung-und-ressourcen)), nicht die Kampfregeln. Die Prüfläufe der Baseline (Paket K00) liefen auf `43a8424` ([Abschnitt 9](#9-tests-und-abdeckung)). Kein Produktivcode geändert. Kennzeichnung: **belegt** = im Code gelesen oder ausgeführt; **gemessen** = Zahl aus einem Lauf im Cloud-Container (kein Handy); **nicht geprüft** = offen.

## 1. Kurzfazit

1. Beide Spiele sind bereits sauber nach Projektarchitektur gebaut: reine, deterministische `MatchModule` in `shared/matches/`, Autorität im Raum, Unity zeigt und sagt die eigene Figur mit einem C#-Port voraus. Ein Neubau ist nicht nötig; die Arbeit ist **Angleichung, Datenhaltung, Fairness und Spielgefühl**.
2. **Super Schulterkampf hat schon fast die Zielsteuerung** (Angriff, Spezial mit Halten, Sprung, Abwehr, Aufheben/Werfen; Richtung entscheidet). Die eigentliche Steuerungsmigration betrifft **Golden Kombat** (Schlag/Tritt getrennt, sechs Tasten, Sprung über Stick hoch, Strings und Fatalities auf Schlag/Tritt).
3. Belegte Fehler unabhängig vom neuen Design: **gleichzeitige Treffer gewinnt immer, wer in der Spielerliste vorn steht** (beide Spiele), **zwei Befehle in einem Paket werden als zweimal der letzte Befehl ausgeführt**, Tastendrücke werden online auf den **50-ms-Raumtakt** gelegt.
4. Größtes Wartungsrisiko: **Move-Tabellen und Regeln liegen doppelt von Hand vor (TS und C#)**; die Paritätstests sind gut, laufen aber **nicht in der CI** und decken nur Bot-Partien ab. **Stand nach K03:** Die C#-Werte erzeugt `scripts/gen-fight-data.ts` aus den TS-Tabellen; der Abgleich deckt alle Kampfszenarien ab und läuft bei Kampfänderungen in der CI.
5. Spielgefühl online: Trefferrückmeldung in Unity kommt erst mit dem autoritativen Ereignis, Trefferstopp gibt es nur offline (über `Time.timeScale`), im Web gar nicht. Trefferereignisse tragen weder Angreifer noch Move noch Kontaktpunkt einheitlich. **Stand nach K06 (Super Schulterkampf):** Treffer-, Block-, Paraden- und Schildbruch-Ereignisse tragen Angreifer, Zug, Kontaktpunkt und Trefferklasse; Web und Unity halten die Pose je Figur offline und online an, ohne `Time.timeScale`. Golden Kombat folgt mit K11.
6. Leistung der Autorität ist unkritisch (gemessen P95 ≤ 1,5 ms je 50-ms-Takt bei sechs Kämpfern im Container, vier Läufe); relevanter sind **Snapshot-Datenmenge** (≈ 4,2 KiB je Gerät und Takt bei 6 Spielern) und die **fehlenden Messungen auf echten Handys**.
7. Allein gegen 1–5 Bots startet Super Schulterkampf offline und in der Web-Darstellung (#106); die Kampf-Animationspakete liegen dafür im PWA-Vorabspeicher ([Abschnitt 8](#8-leistung-und-ressourcen)). Für Solo-Partien ist damit das Web-Spielgefühl maßgeblich, für Mehrspielerräume bleibt Unity vorausgewählt.

## 2. Architektur und Datenfluss (belegt)

```text
Touch (Web: Stick + Tasten in src/matches/controls.tsx │ Unity: Hud.cs)
  └─ MatchIO (MatchStage.tsx: Paket ≥ 30 ms, Wiederholung alle 100 ms)
      └─ party:control (Node: Socket.IO │ Handy-Host: unzuverlässiger DataChannel)
          └─ roomCore (verwirft Pakete < 25 ms nach dem vorigen) → party.ts → setMatchControl
              └─ advanceMatch: 50-ms-Raumtakt, Modul rechnet 5 × 10 ms
                  └─ publicMatch je Gerät, 20 Hz → party:match (Handy-Host: zuverlässiger Kanal)
                      ├─ Web: Canvas (+ three.js-Figuren nur Schulterkampf), keine Vorhersage
                      └─ Unity: C#-Port lädt Zustand, sagt eigene Figur voraus (≤ 8 Takte), andere geschätzt
```

- **Regelkern** `shared/matches/`: `types.ts` (`MatchInput`, `MatchPlayer`, Ereignisse, LCG), `framework.ts` (`MATCH_IDS`, `advanceMatch`, `setMatchControl`, `publicMatch`, `botMatchInput`), `schulterkampf.ts` (775 Zeilen), `goldenKombat.ts` (866 Zeilen).
- **Katalog**: `shared/games.ts` (Kacheln `schulterkampf` 2–6, `golden-kombat` genau 2), `shared/minigameModes.ts` (`TILE_MINIS`: Kachel → `schulterkampfvoll`/`goldenkombat`), `shared/minigameCatalog.ts`, `shared/minigameLooks.ts` (beide nur Ansicht „side“, Unity und Web).
- **Web**: `src/matches/MatchStage.tsx`, `controls.tsx`, `client.ts`, `games/schulterkampf.tsx` (175), `games/goldenKombat.tsx` (1013, reines 2D-Canvas), `games/fightWorld.ts` (87, three.js), `games/fightMotion.ts` (40), `unityWorld.ts`, `src/unityMatch.ts` (Snapshots an Unity).
- **Unity** `unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/`: `Fight/FightSim.cs` (879) + `FightGame*.cs` (1156), `Kombat/KombatSim.cs` (921) + `KombatGame*.cs` (1988), `Common/Hud.cs` (587), `Fx.cs`, `Sfx.cs`, `CameraRig.cs`, `MatchBridge.cs`, `Figure.cs`.
- **Prüfwerkzeuge**: `scripts/schulterkampf-test.ts`, `golden-kombat-test.ts`, `match-framework-test.ts` (alle in `test:rules`), Spur-Erzeuger `scripts/unity-fight-trace.ts`, `unity-kombat-trace.ts`, C#-Projekte `scripts/unity-fight-sim-test/`, `unity-kombat-sim-test/`. Seit K01 dazu `fight-data-test.ts`, `fight-golden-test.ts` mit `scripts/fight-scenarios/` und `fight-netsim-test.ts` (alle in `test:rules`) sowie das Mess-Skript `fight-measure.ts`.

## 3. Kampfmechanik im Vergleich (belegt)

| Bereich | Super Schulterkampf | Golden Kombat |
|---|---|---|
| Takt | 50-ms-Raumtakt, 5 × 10 ms | gleich |
| Eingabepuffer | Warteschlange `{k,x,y,at}`, 200 ms, max. 3 | gleich (eigene Kopie) |
| Bewegung | Laufen, Luftsteuerung, Doppelsprung, Durchfallplattformen (Verzögerung 180 ms), schnelles Fallen, Kantengriff | Gehen, Sprung über Stick hoch (`y < −0,55`), Ducken (`y > 0,5`), Wände, Abstand max. 9 m |
| Richtung | `stickDir`: neutral < 0,35, hoch/runter ab 0,5 dominant, sonst seitlich; Hochtritt bei schräg oben | `dirOf`: dominante Achse relativ zur Blickrichtung (vor/zurück/runter/hoch), erst bei Ausführung aufgelöst |
| Angriffe | `MOVES` mit Dauer, Trefferkreisen `{from,to,x,y,r,dmg,base,grow,angle}`, Ketten (`chain`, `chainFrom`) | fraktionsgebundene `MOVES` (`g*`/`s*`), Treffer mit Höhe (hoch/mittel/tief/Überkopf), Stun, Blockstun, Push, Launch, Chip, `link` |
| Spezial | B gedrückt halten (max. 800 ms), Richtung beim Loslassen: Superschlag/Sonnenpuls/Sonnenbeben, Rakete, Stampfer, Rempler | Spezial-Taste je Richtung (neutral Projektil, runter, zurück), Super ab 100 Leiste, Ausbrecher ab 50 |
| Abwehr | Befehl Abwehr je Richtung: Block (450 ms), tiefer Block, Parade (schützt die ersten 160 ms), Rolle, Ausweichen in der Luft; Schild mit Bruch | Block halten (`ha`), hoch/tief, Wurf schlägt Block, Goldschild-Konter 70–520 ms |
| Trefferkörper | Trefferkreis gegen Körperbox (`touches`) | Trefferkreis gegen Körperbox, Höhe 1,8 m / geduckt 1,1 m |
| Ergebnis | Prozent, Rückstoß `(base + grow · Schaden) · Ladefaktor`, Stun `180 + 28 · kb`, Taumeln ab 9 | 100 HP, Kombo-Skalierung ab 3. Treffer −10 % je Treffer (min. 50 %), Jonglier-Schwerkraft/Hub-Skalierung |
| Gegenstände | Schwert, Blaster, Bombe, Trank, Zauberstab, Werfen | Projektile Taler/Klinge mit Zusammenstoß |
| Spielende | Leben, Zeit, Blast-Zone, K.o.-Gutschrift 6 s, Rückkehr 1,8 s + 2 s Schutz | Auswahl → Vorstellung → Kampf → K.o. → FINISH IT → Fatality → Ende; Best of 3 (max. 5 Runden), 60-s-Runden |
| Zustandsmodell | Zeichenketten `act`/`actAt` plus Felder (Stun, Schutz, Kante …), keine explizite Übergangsmatrix | gleich, plus Rundenphasen |
| Bots | `botIntent` über öffentliche Sicht, Takt 200 ms, Streuung per Hash; keine Schwierigkeitsstufen | `BOT_STRINGS`, Fatality-Eingabe, Ausbrecher; keine Schwierigkeitsstufen |
| Charaktere | rein optisch, alle Werte gleich | Fraktion bestimmt Moves; Figur rein optisch |

## 4. Eingabe und Touch

### 4.1 Vertrag `MatchInput` (belegt)

Stick `x,y` (y nach unten), Zielrichtung `ax,ay`, gehaltene Tasten `ha,hb`, kumulierte Zähler `ca,cb,cn` und `n` = Wert des **letzten** Befehls. `setMatchControl` arbeitet je Paket höchstens drei Drücke je Art in fester Reihenfolge a → b → n ab und gibt jedem Druck das `x/y` dieses Pakets. Die Module ignorieren den übergebenen Zeitpunkt (`press(s, p, kind, _at, value)`) und stempeln `s.time`.

### 4.2 Belegung heute

| Aktion | Super Schulterkampf | Golden Kombat |
|---|---|---|
| Stick | Laufen, Richtung für Angriff/Spezial/Abwehr, runter = Durchfallen/schnell fallen | Gehen, hoch = Sprung, runter = Ducken |
| Taste A (`ca`) | Angriff (Richtung) | Schlag |
| Taste B (`cb`, `hb`) | Spezial halten/loslassen | Tritt |
| Befehl 1 | Sprung | Spezial |
| Befehl 2 | Block/Ausweichen | Super |
| Befehl 3 | Aufheben/Werfen | Wurf |
| Befehl 4 / `ha` | – | Block halten; Tippen in Trefferstarre = Ausbrecher |
| Befehl 10/11 | – | Fraktion Garde/Schatten |

Golden-Kombat-Strings (`MOVE_LIST`) sind Schlag/Tritt-Folgen, z. B. Garde „Schlag · Schlag · Tritt“, Schatten „Schlag · Tritt · Schlag · Tritt“; Fatalities: Garde vor, vor, runter + Schlag (≤ 1,9 m), Schatten zurück, runter, zurück + Tritt (≥ 3 m). **Richtungskonflikt:** In Golden Kombat ist „runter + Schlag“ der Aufwärtshaken, im Schulterkampf „hoch + Angriff“.

### 4.3 Bedienelemente

| | Web (`controls.tsx`) | Unity (`Hud.cs`) |
|---|---|---|
| Stick | fest positioniert, Pointer-Capture, drehungsfest, **keine Totzone** | schwebend (Aufsetzpunkt), Radius 52, folgt ab 1,25 r, Mehrfinger |
| Tasten | `ActionButton`: Druck bei `pointerdown`, Loslassen bei up/cancel/lostcapture | Schulterkampf 5 Tasten (86/66/66/72/62 px), Golden Kombat 6 Tasten (80/68/64/58/50/50 px) |
| Neutralisieren | bei Inaktivität und `visibilitychange` | nicht geprüft |

Ob die Unity-Größen ≥ 44 CSS-px auf allen Handys ergeben, ist **nicht geprüft** (Skalierung des UI Toolkit).

### 4.4 Transport (belegt)

- Web und Unity (über `unityWorld.ts`) senden höchstens alle 30 ms; `PartyGameScreen.tsx` drosselt ein zweites Mal auf 30 ms und ersetzt ein wartendes Paket durch das neueste. Wiederholung alle 100 ms.
- `roomCore.ts` (Zeile 366) verwirft Steuerpakete, die < 25 ms nach dem vorigen eintreffen (`accepted:false`). Über TCP gebündelt ankommende Pakete können so verzögert werden; Zähler holen das beim nächsten Paket nach.
- Handy-Hosting: `party:control` läuft über den unzuverlässigen, ungeordneten DataChannel (`maxRetransmits: 0`), `party:match` über den zuverlässigen.

## 5. Treffer, Zustände, Fairness

### 5.1 Belegte Fehler

Prüfskript außerhalb des Repos (Spiegelbild, beide drücken im selben Paketfenster):

```text
Schulterkampf, gleichzeitiger Jab:      Reihenfolge L,R → L 0 %, R 3 %   │ R,L → L 3 %, R 0 %
Golden Kombat, gleichzeitiger Schlag:   Reihenfolge L,R → L 100, R 96 HP │ R,L → L 96, R 100 HP
Schulterkampf, Sprung + Block in einem Paket → Warteschlange: Block, Block
```

| ID | Befund | Ursache | Wirkung |
|---|---|---|---|
| BF1 | Gleichzeitige Treffer gewinnt die vordere Spielerposition | `resolveHits` geht die Spielerliste der Reihe nach durch; der erste Treffer beendet die Aktion des Opfers | Verstößt gegen den Fairness-Grundsatz im [Konzept](konzept.md) („symmetrisch“). Häufig, weil Drücke im selben 50-ms-Fenster im selben Teilschritt starten |
| BF2 | Zwei verschiedene Befehle im selben Paket → zweimal der letzte | `n` trägt nur den letzten Wert, `cn` zählt beide (Rahmenwerk) | Schulterkampf: Sprung + Block in < 30 ms wird Block, Block; Golden Kombat gleicher Mechanismus (z. B. Spezial + Wurf, nicht eigens ausgeführt) |
| BF3 | Drücke online auf den 50-ms-Raumtakt gelegt | Module stempeln `s.time` statt Ankunftszeit | Zusatzverzögerung 0–50 ms, Gleichstand-Häufung (BF1), feine Fenster (Parade 160 ms, `link`) gröber als gedacht |
| BF4 | Lokale Unity-Vorhersage und Autorität platzieren denselben Druck verschieden | Vorhersage zum lokalen Schritt, Autorität zum Takt nach Ankunft | Korrekturen der eigenen Figur bei schnellen Folgen (nicht gemessen) |
| BF5 | Handy-Host: Gastgeber hat 0 ms Weg | Architektur | Strukturieller Vorteil im Duell; bekannt, nicht behoben |

**Stand nach K02:** BF1 und BF2 sind behoben: Treffer eines Teilschritts werden gesammelt und gemeinsam angewendet, Spieler laufen nach ID; ein Paket trägt nur einen Befehlswert. BF3 bleibt bewusst, BF4 und BF5 bleiben offen. Begründung und Messwerte: [Plan, K02](kampfsystem-plan.md#k02--fairness-und-eingabetransport).

### 5.2 Zustände und Trefferpipeline

Je Teilschritt: Warteschlange abarbeiten (Zulässigkeit je Modul verstreut in `if`-Ketten), Bewegung, Treffer (`resolveHits` sequentiell, `hitIds` je Aktion gegen Mehrfachtreffer), Trennung (`separate`), Projektile/Gegenstände, Spielende. Es gibt **keine explizite Übergangsmatrix** und **keine getrennten Sammel-/Anwendungsphasen** für Kontakte. Golden Kombat hat Projektil-Zusammenstoß („clash“), aber keinen Nahkampf-Gleichstand.

### 5.3 Ereignisse

`emit` hält die letzten 12, `publicMatch` liefert je Sicht die letzten 6 aus 1,5 s. Treffer: Schulterkampf `hit`/`bighit` mit `ids = [Opfer]`, Golden Kombat `hit` mit `ids = [Angreifer]` – **uneinheitlich und ohne Move, Kontaktpunkt oder Stärkeklasse**.

## 6. Darstellung, Animation, Figuren

| | Web | Unity |
|---|---|---|
| Schulterkampf | Canvas + three.js-Figuren (`fightWorld.ts`), Posen aus `FightMotion.json`, nur Interpolation | 3D-Figuren, Posen aus `FightMotion.json` nach Simulationszeit, Schwung-Geräusch beim Start |
| Golden Kombat | 2D-Skelett im Canvas (eigene Zeichnung), Reduced Motion berücksichtigt | 3D-Figuren mit eigener `Looks`-Tabelle; **Tritte prozedural am Oberschenkel** |
| Trefferstopp | keiner (Schulterkampf seit K06: Posen-Stopp je Figur) | `Fx.HitStop` per `Time.timeScale = 0,05`, **nur offline**; aus bei `?ruhig=1` (Schulterkampf seit K06: Posen-Stopp je Figur, auch online) |
| Rückmeldung | Ton und `vibrate(60)` aus Ereignissen | Effekte nur aus autoritativen Ereignissen; vorhergesagte Ereignisse werden verworfen |

- 42 Clips je Skelett (20 CC0, 22 eigene), Generatoren `scripts/assets/build-fight-anims.mjs`, `build-combat-library.mjs`; Web-GLBs `combat.kit.glb` 1,54 MB, `combat.max.glb` 1,21 MB; Unity `fight_anims.glb` 1,67 MB, `max_fight.glb` 1,38 MB.
- `FightMotion.json` (19 Aktionen) wird von Web (`fightMotion.ts`) und Unity gelesen; `schulterkampf-test.ts` prüft Kontaktposen gegen die Trefferfenster. Für Golden Kombat gibt es diese Prüfung nicht.
- Alle drei Animator-Controller (`Figur`, `Figur_rig_max`, `Figur_rig_sonnenschmied`) enthalten 59 `k_*`-Zustände **einschließlich `k_kickFront`, `k_kickHigh`, `k_kickLow`** mit gebundenen Clips. Golden Kombat nutzt sie noch nicht und biegt die Tritte prozedural (Umstellung in K11).
- Zwei Rig-Familien: Quaternius (65 Knochen: Basisfiguren, MC Goldie, Lil Schmidt, Kiki, Bolt, Glubschi) und Max-Prototyp (27 Knochen: Wikinger Max, Sonnenschmied, Max-Entwürfe). Mili-Entwürfe (nur Admin) brauchen eigenes Retargeting (im Schulterkampf nur Schlag) und sind mit ≈ 5–7 MB je Figur groß.

## 7. Multiplayer und Vorhersage (belegt)

- Snapshots 20 Hz, vollständiger JSON-Zustand je Gerät (gerundet, ohne Seed/RNG, eigene Warteschlange sichtbar). Kompression im Code nicht aktiviert. Prüfpunkt alle 1 s (`transactions.dirty`), Neustart aus JSON wird getestet.
- Unity: lädt den vollen Zustand in den C#-Port, sagt die eigene Figur um die gemessene Vorlaufzeit voraus (≤ 8 Takte = 400 ms) mit Eingabeprotokoll und unbestätigten Drücken; andere Figuren geschätzt; Wiedergabepuffer für Kampfszenen ausgenommen.
- Web: keine Vorhersage. Online wirkt jede Eingabe erst nach Hin- und Rückweg plus Takt.
- Bots nutzen dieselbe öffentliche Sicht und denselben Eingabeweg (`botMatchInput`) – gute Grundlage.

## 8. Leistung und Ressourcen

| Messung | Wert | Art |
|---|---|---|
| Autorität je 50-ms-Takt (Bots, `setMatchControl`, `advanceMatch`, `publicMatch` für alle) | Schulterkampf 6 Spieler (2400 Takte): Median 0,63–0,89 ms, P95 0,97–1,43 ms, Spitzen 6–15 ms; 2 Spieler: Median 0,11–0,20 ms, P95 0,17–0,30 ms; Golden Kombat: Median 0,13–0,15 ms, P95 0,22–0,33 ms | gemessen, vier Läufe, Container-CPU (Xeon 2,1 GHz, 4 Kerne), kein Handy |
| Sicht je Gerät und Takt | Schulterkampf 6 Spieler ≈ 4,2 KiB (≈ 85 KiB/s je Gerät), 2 Spieler ≈ 1,8 KiB; Golden Kombat ≈ 1,5 KiB (≈ 30 KiB/s) | gemessen (JSON-Länge), in allen Läufen gleich |
| Handy-Host, 6 Spieler | ≈ 5 × 85 KiB/s ≈ 425 KiB/s Upload | abgeleitet |
| Unity-WebGL-Build | ≈ 15,2 MiB (Daten 8,08 MB, WASM 7,70 MB) | gemessen |
| PWA-Vorabspeicher (`dist/sw.js`) | 154 Einträge, 17,8 MiB: Code, Stile, Bilder und Töne 6,9 MiB (die Zahl, die der Build meldet), Modelle 9,6 MiB, Figurenbilder und Übriges 1,4 MiB. In den Modellen stecken die Kampf-Animationspakete `models/combat.kit.glb` (1,54 MB) und `models/combat.max.glb` (1,21 MB) | gemessen |
| Skripte | `index-*.js` 0,95 MB, `riggedFigure-*.js` 0,73 MB, `host.worker-*.js` 0,33 MB; die Kampfregeln liegen im Haupt-Bundle und im Host-Worker (Handy-Hosting), die 3D-Kampfszene in `fightWorld-*.js` (4,5 kB) | gemessen |
| Gerätewerte (FPS, Frame-Zeit, Eingabe bis Bild) | Protokoll in [Gerätetest](geraetetest.md) leer | nicht geprüft |

## 9. Tests und Abdeckung

Baseline-Lauf (K00) auf `43a8424` (`main` mit #106) zusammen mit der Testkorrektur unten, im Cloud-Container: Node 22.23, .NET 8.0 (nachinstalliert), Playwright 1.64.1. Das Projekt erwartet Chromium-Revision 1248, vorinstalliert ist 1243; deshalb läuft Playwright mit `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`.

| Prüfung | Inhalt | In CI | Ergebnis |
|---|---|---|---|
| `npm run build` | Typprüfung und Vite-Build | ja | bestanden (26 s) |
| `npm run test:rules` | alle Regelskripte, darunter die drei folgenden | ja | bestanden (71 s) |
| ↳ `schulterkampf-test.ts` | Katalog, Bewegung, Plattformen, Kanten, Treffer/Kombo/Rückstoß, K.o./Gutschrift/Rückkehr, Laden, Rakete, Stampfer, Block/Schildbruch, Rolle, Waffen, Zeit, Aufgeben, öffentliche Sicht, Bots 2/4/6, Determinismus, JSON-Neustart, Kontaktposen | ja | bestanden |
| ↳ `golden-kombat-test.ts` | Fraktionswahl, Bewegung, Kombos/Skalierung, Blockhöhen, Jonglieren, Projektile/Zusammenstoß, Specials, Konter, Wurf, Super, Ausbrecher, Runden/Zeit/Unentschieden, FINISH IT/Fatality, Sicht, Bots, Determinismus, JSON-Neustart | ja | bestanden |
| ↳ `match-framework-test.ts` | Rahmenwerk allgemein | ja | bestanden |
| `npm run test:screens`, `test:pwa`, `test:production` | Spielansichten, PWA-Update, Auslieferung samt PWA-Cache und Unity-Dateien; ohne kampfspezifische Fälle | ja | bestanden |
| `npm run test:online` | Raum, Sitzung, Match-Spiele online allgemein; ohne kampfspezifische Fälle | ja | bestanden (74 s) |
| TS→C#-Spuren + `dotnet` | Schulterkampf 3 Bot-Partien (2/4/6), Golden Kombat 8 Partien; Gleitkomma 1e-6, Zustände exakt. Seit K01 zusätzlich alle Kampfszenarien | seit K01 bei Änderungen an Kampfregeln oder Ports | bestanden |
| Playwright `match-games.spec.ts`, `unity-match.spec.ts` mit `-g "Schulterkampf\|Golden Kombat"` | je Spiel ein Bedienfall Web und Unity | nur manuell | 4 von 4 bestanden (1,2 min) nach der Testkorrektur unten |
| Playwright `party-test.spec.ts` | Solo-Test mit eigener Figur, „Lokal spielen“ allein mit Bots auch ohne Internet, Super Schulterkampf nach Offline-Neuladen mit Bots und animierten Figuren | nur manuell | 3 von 3 bestanden |
| Playwright `party.spec.ts` | Inselparty, Arena-Übungsrunden, Neigung, Online-Arena | nur manuell | 19 von 19 bestanden. Die Übungsfälle prüfen die Übungsrunde in der Raumansicht (kein eigener Dialog mehr): keine Verbindungspause während der Übung, danach beendet der Host sie für alle und alle stehen wieder im Intro. Der Hinweis „Wir warten auf die Verbindung“ in früheren Fehlerbildern stammte vom Testabbau (`session.close()` trennt den zweiten Spieler), nicht vom Spiel |
| Playwright `figure-gallery.spec.ts` | Galerie-Rundgang, Admin-Entwürfe, Kampfanimationen erst bei Auswahl | nur manuell | 2 von 3 bestanden. Der Rundgang „nur über die Schatztruhe …“ überschreitet in diesem Container die 60-s-Grenze je Fall (er braucht ≈ 1,2 min) und besteht mit `--timeout 180000`; auf `819cfbe` (vor #106) ebenso |

**Testkorrektur:** Der Golden-Kombat-Webfall legte die Variante nicht fest, obwohl Unity für Golden Kombat Standard ist. In diesem Container ist Unity ≈ 2 s nach dem Beitritt bereit; dann übernimmt Unitys HUD die Fraktionswahl, und die Web-Tasten fehlen. Der Fall scheiterte daher reproduzierbar und bestand nur in langsameren Umgebungen. Er spielt jetzt wie die übrigen Webfälle die Web-Ansicht (`onlineSession(…, web = true)`). Unity meldet beim Szenenstart zweimal `Can't add component because class 'SphereCollider' doesn't exist!`: Grundkörper erhalten einen Collider, den der Build entfernt hat. Das ist nur Konsolenrauschen ohne Spielwirkung.

**Seit K01–K03 abgedeckt:** gleichzeitige Treffer (Trades, Doppel-K.o., Prüfung mit vertauschter Spielerliste) und mehrere Befehle je Paket, Eingabezeitpunkt und Latenz im Netz-Harness, gezielte Szenarien mit Digests und C#-Abgleich, Parität in CI (bedingt), Datenprüfung beider Zugtabellen, erzeugte C#-Werte (`--check`), [Übergangstabellen](kampfanimationen.md#wann-eine-eingabe-greift) mit Belegszenarien. Prüfungen und Befunde: [Plan, K01](kampfsystem-plan.md#k01--charakterisierung-und-prüfharness).

**Lücken:** Kontaktmarken für Golden Kombat und Schwertangriffe (K11), kampfspezifische Online-/Sitzungsfälle, HUD-Layout im Hochformat/Querformat, Editor-Playtest `GSGPlaytest` ohne Kampfszenen, echte Geräte.

## 10. Dokumentation, offene Aufgaben, Werkzeuge

- **Widersprüche:** keine offenen. Golden Kombat steht als Querformat-Ausnahme in `designregeln.md` (F3).
- **Backlog** (beide Spiele): Gerätetests (Daumenbogen, Kamera bei 6, Vorhersage unter Latenz, tiefer Block auf Plattformen, Balance), Golden Kombat: sechs Tasten, Kombo-Timing und Fatality unter Latenz, Fraktionsbalance, „Figuren statt Fraktionskostümen“.
- **Unity-Arbeitsumgebung:** eigene Cloud-Umgebung, Einrichtung ≈ 20 min, Anmeldelink der Person (≈ 10 min gültig), EULA-Zustimmung; jeder Build ersetzt ≈ 15 MiB Binärdateien im Repo. CI baut Unity nicht.
- **Skills:** `.agents/skills/game-ui-frontend`, `documentation-audit`; dazu Plugin-Skills für Frontend-Design, UI-Review und Unity. Graphify optional.

## 11. Wiederverwendung

| Komponente | Empfehlung | Begründung |
|---|---|---|
| `MatchModule`-Rahmen, 50-ms-Takt, 10-ms-Teilschritte, `publicMatch`, `botMatchInput` | **beibehalten** | trägt Determinismus, Sicht je Gerät, Bots, Neustart |
| `MatchInput`-Vertrag | **beibehalten**, Client-Sendelogik korrigieren | Zielsteuerung (A/S/J/D/X) passt auf `ca/cb/ha/hb/cn`; Protokolländerung erst bei belegtem Bedarf |
| Warteschlange, Richtung, `hitIds`, Trefferfenster | **zusammenführen** (kleine gemeinsame Bausteine) | heute doppelt mit kleinen Abweichungen |
| `resolveHits` | **ersetzen** durch Sammeln + gleichzeitiges Anwenden | BF1 |
| Move-Tabellen TS/C# | **eine Quelle**, C#-Daten erzeugen | Drift-Risiko |
| Schulterkampf-Moves, Frame-Daten, Waffen, Kanten | **Referenz** für die gemeinsame Familie | kommt der Zielsteuerung am nächsten |
| Golden-Kombat-Regeln (HP, Runden, Skalierung, Wurf/Block, Super, Ausbrecher, Fatality) | **beibehalten**, Eingabe umhängen | D10 |
| Unity-Vorhersage (`*.Online.cs`), Paritätsspuren | **erweitern** | gezielte Szenarien, CI |
| `FightMotion.json` + Kontaktpose-Test | **erweitern** auf Golden Kombat | gemeinsame Kontaktmarker |
| Unity-Trittprozedur | **ersetzen** durch vorhandene `k_kick*`-Clips | Clips existieren in allen Controllern |
| Golden-Kombat-Web-2D | **vorerst beibehalten**, später entscheiden | 3D-Web über `fightWorld.ts` möglich |
| `Fx.HitStop` per `timeScale` | **ersetzen** durch Darstellungs-Stopp je Figur (Schulterkampf mit K06 erledigt, Golden Kombat mit K11) | online nutzbar, Simulation läuft weiter |
| Web-Stick ohne Totzone, fest | **angleichen** an Unity (schwebend, Totzone) | einheitliches Gefühl |

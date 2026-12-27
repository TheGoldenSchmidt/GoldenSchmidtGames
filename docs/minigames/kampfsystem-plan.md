# Kampfsystem-Masterplan (v0.2)

**Status:** In Umsetzung. K00 ist ohne Geräte abgeschlossen (`IMPLEMENTED_UNVERIFIED`), K01 ist umgesetzt und geprüft, K02 und K03 sind mit dem Unity-Build U1 umgesetzt (K03 geprüft, für K02 fehlt die Prüfung mit zwei Handys), K04 ist umgesetzt (Web und Unity-Darstellung mit Trefferbild, Unity-Teil mit U2c), K05 ist umgesetzt (Kampfsteuerung in Web und Unity mit Teilbuild U2a; Richtungsauflöser, Druckreihenfolge und neue Angriffsbelegung B9 mit U2c), K06 ist mit Teilbuild U2b umgesetzt (Trefferklassen und Rückmeldung in Web und Unity; Spieltest offen). Die [Pilot-Animationen (B10)](kampfanimationen.md#treffer-und-darstellung) sind mit U2d integriert und im Player gesichtet. K07 ist mit U3 umgesetzt, die Steuerungsoptionen K08 mit U3a. Für Golden Kombat sind die Belegung aus K09/K10 und die Darstellung aus K11 mit U4 umgesetzt. K12 läuft: Die Lückenclips aus Pilot Stufe 3 sind abgenommen und mit U4a im Spiel. Die Prüfung auf Handys und das Datenbudget bei sechs Spielern bleiben offen. Entscheidungen A1–A6 getroffen (Empfehlungen übernommen), Freigaben F1–F3 erteilt, F4–F6 offen. Überarbeitet den hochgeladenen Plan v0.1 auf Grundlage der [Ist-Analyse](kampfsystem-audit.md) (Analyse auf `d665997`, Baseline in [Abschnitt 3](#3-status)). Der Plan erteilt **keine** Freigabe für geschützte Bereiche, neue Abhängigkeiten oder Merges.
**Geltung:** Golden Kombat und Super Schulterkampf (Voll- und Pool-Fassung), Web und Unity, Bots, Node-Raum und Handy-Hosting.
**Rolle:** Roadmap und Statusübersicht. Gültige Regeln stehen im [Konzept](konzept.md), Unity-Stand in [UnityGames.md](../../UnityGames.md), Clips in [Kampfanimationen](kampfanimationen.md), Gerätewerte im [Gerätetest](geraetetest.md), offene Punkte im [Backlog](backlog.md). Was umgesetzt und geprüft ist, wird dort nachgeführt, hier nur der Paketstatus.

Lesereihenfolge für jede Sitzung: `AGENTS.md` → `UnityGames.md` (bei Unity-Arbeit) → `designregeln.md` (bei UI) → dieser Plan (Statustabelle, aktuelles Paket) → Ist-Analyse → betroffene Quelldateien.

## 0. Leitplanken

- Projektregeln gehen vor; der Plan ersetzt sie nicht. Geschützte Bereiche nur mit Freigabe ([Abschnitt 5.5](#55-freigaben-für-geschützte-bereiche)).
- **Weiterentwickeln, nicht neu schreiben.** Beide Module bleiben eigene `MatchModule` (= Regelprofil). Gemeinsam werden Eingabesemantik, kleine Bausteine, Daten und Darstellungsmuster – keine gemeinsame Zustandsmaschine, keine Basisklasse.
- **Zuerst festschreiben, dann ändern:** Verhaltensänderungen nur nach Charakterisierung (Szenario-Digests) und als ausdrückliche Regeländerung im PR.
- **TS ist Autorität und Datenquelle.** C# folgt im selben PR (Parität exakt, Toleranzen nicht lockern).
- **Kopplungsregel Unity:** Änderungen an Spielverhalten oder Daten werden erst zusammen mit dem passenden Unity-Build gemergt (sonst sagt Unity online falsch voraus und die Unity-Testansicht spielt alte Regeln). Verhaltensneutrale C#-Umbauten dürfen vorher gemergt werden, wenn die `dotnet`-Parität grün ist; Unity-Kompilierung und `.meta`-Dateien folgen im nächsten Bündel.
- **Nicht-Ziele:** Rollback-Netcode, eigene Kampf-Engine oder Basisklasse, öffentliche Trainingskachel, neue Figuren ohne Freigabe, Änderungen an Wertung, Pool- oder Inselparty-Regeln (D10).
- Kein neues Haptik-Feedback, keine Zeitlupe im Spiel, keine PC-/Tastaturbedienung, keine neuen Pakete oder Dienste (D06, D12).
- Status je Paket: `TODO / IN_PROGRESS / IMPLEMENTED_UNVERIFIED / VERIFIED / BLOCKED / DEFERRED`. „Code geschrieben“ ist kein Abschluss; manuelle und Geräteprüfungen getrennt ausweisen.

## 1. Entscheidungen

| ID | Entscheidung | Status |
|---|---|---|
| D01 | Gemeinsames Kampfsystem für beide Spiele, getrennte Regelprofile | bestätigt; umgesetzt als gemeinsame Bausteine + zwei Module |
| D02 | Richtungsbasierte Steuerung: Angriff, Spezial, Sprung, Verteidigung | bestätigt |
| D03 | Optionales Touch-Steuerkreuz neben dem Stick | entschieden (B2): Joystick oder Richtungstasten nach Wahl der Person, umgesetzt in K05 |
| D04 | Grundmoves, Kombos, datengesteuerte Attacken gemeinsam | bestätigt |
| D05 | Prioritäten: Trefferstopp, Hitstun, Puffer, Animation, Rückstoß, VFX/SFX, Kamera, Kombofenster | bestätigt |
| D06 | Kein neues haptisches Feedback, keine Zeitlupe; vorhandene globale Vibration bleibt | bestätigt |
| D07 | Gemeinsames Grundmoveset, wiederverwendbare Clips, ausgewählte Figuren mit eigenen Specials | bestätigt; Auswahl C3 |
| D08 | Casual-Einstieg, tieferes System erlernbar, dynamisches Tempo | Default |
| D09 | Gemeinsames Basis-Layout, kontextbezogene Zusatzaktion, keine Gestenpflicht | Default |
| D10 | Fraktionen, Fatalities, Waffen, Wertung, Pool-Regeln bleiben zunächst | Default |
| D11 | Autorität im TS-Raumkern; Unity zeigt und sagt voraus; C#-Port kompatibel | bestehend |
| D12 | Keine neuen Pakete/Dienste/Bezahl-Assets, keine PC-Bedienung | Projektregel |
| D13 | Vier Haupttasten; Wurf/Ulti nicht als feste Haupttasten | entschieden (A2 V2) |
| D14 | Gleiche Eingabeabsicht in beiden Spielen, Werte je Modus verschieden | Default |
| **D15** | Transport bleibt `MatchInput`; die Zielsteuerung wird auf `ca/cb/ha/hb/cn/n` abgebildet; Protokollerweiterung nur per ADR + Freigabe | gilt; Protokolländerung nur mit F4 |
| **D16** | Gleichzeitige Treffer werden unabhängig von der Spielerreihenfolge aufgelöst | entschieden (A3 V1: echter Trade) |
| **D17** | Move- und Konstantentabellen nur in TS; C#-Daten werden erzeugt und in `test:rules` auf Aktualität geprüft | entschieden (folgt aus A4 V3) |
| **D18** | Unity-Arbeit in Bündeln (U1–U4); Kopplungsregel s. o. | entschieden (A6 V1) |
| **D19** | Super Schulterkampf ist Referenz der Zielsteuerung, Golden Kombat migriert danach | aus v0.1 übernommen |
| **D20** | Trainings-/Debugmodus nur für Entwicklerrollen (`canDevelop`), keine öffentliche Kachel | aus v0.1; öffentliches Üben C8 |

## 2. Zielbild

### 2.1 Zwei Identitäten

| | Golden Kombat | Super Schulterkampf |
|---|---|---|
| Ziel | taktisches 1 gegen 1, Runden | 2–6 Kämpfer, Ring-outs |
| Treffer | HP, Hit-/Blockstun, Skalierung, Jonglieren | Prozent, wachsender Rückstoß, Taumeln |
| Abwehr | Block halten hoch/tief, Wurf schlägt Block, Ausbrecher | Schild-Block, Parade, Rolle, Luftausweichen |
| Ressourcen | Ulti-Leiste, Ausbrecher | Laden, Schild, Gegenstände, Leben |
| Kontext X | Wurf (in Reichweite) | Aufheben/Werfen |
| Eigenes | Fraktionen, FINISH IT/Fatality | Waffen, Kanten, Plattformen |

### 2.2 Architektur

```text
Eingabeadapter: Web-Stick │ D-Pad │ Unity-Hud │ Bot │ Szenario
  └─ MatchInput (unverändert) ← Client-Sendelogik als reine, getestete Funktion
Raumautorität: roomCore → party.ts → framework (unverändert)
  ├─ Modul Schulterkampf │ Modul Golden Kombat (Regelprofile, eigene Physik)
  │    └─ shared/matches/combat/: Puffer, Richtungsauflöser, Fenster [from,to),
  │       Kontakte sammeln → gleichzeitig anwenden, Trefferbuch, Datenprüfung
  ├─ Tabellen (TS) ──Generator──▶ C#-Daten (Unity, Testprojekte)
  └─ publicMatch → Snapshot + Ereignisse (additiv angereichert, F1)
Darstellung: Web (Canvas/three.js) │ Unity (C#-Port, Vorhersage, Views, Fx, Sfx, Hud)
  └─ gemeinsame Präsentationsdaten: Kontaktmarker (FightMotion.json + GK), Stärkeklassen
```

### 2.3 Zielsteuerung (Querformat)

Standardmäßig liegen Joystick oder Richtungstasten links (B1, B2) und der Daumenbogen rechts. Beide Seiten lassen sich tauschen. A ist die große goldene Taste in der Ecke, S, J und D liegen im Bogen darum. X und in Golden Kombat zusätzlich Ulti haben feste Plätze am Rand. Maße und Einstellungen stehen unter [Kampfsteuerung](konzept.md#kampfsteuerung).

| Taste | Super Schulterkampf (Transport wie heute) | Golden Kombat (A2 V2, K10) |
|---|---|---|
| Stick/D-Pad (`x,y`) | Laufen, Richtung; ↓ Durchfallen/schnell fallen | Gehen, ↓ Ducken; ↑ allein ohne Aktion |
| A | `ca`: Angriff je Richtung | `ca` mit V2-Kennzeichnung für Schlag oder Tritt nach [Anhang B](#anhang-b--golden-kombat) |
| S | `cb` + `hb`: Spezial laden, Richtung beim Loslassen | Befehl 5: Spezial je Richtung, sofort |
| J | Befehl 1: Sprung/Doppelsprung | Befehl 6: Sprung neutral/vor/zurück |
| D | Befehl 2: Block/Parade/Rolle/Luftausweichen je Richtung | `ha` + Befehl 4 (wie heute): Block halten hoch/tief; in Trefferstarre Ausbrecher |
| X | Befehl 3: Aufheben/Werfen | Befehl 3 wie bisher, Griff gelingt nur in Reichweite |
| Ulti | – | Befehl 2 (wie heute): nur bei voller Leiste aktiv |

Der Raum prüft keine App-Version; ältere App-Stände können bis zum Neuladen im Raum sein. Deshalb bekommen neue Bedeutungen **neue** Werte, und die alten Golden-Kombat-Felder (`cb` = Tritt, Befehl 1 = Spezial) bleiben gültig, solange ältere Stände oder das Legacy-Layout möglich sind (F6 für Unity-Werte > 11).

## 3. Status

| ID | Paket | Abhängig | Status | Entscheidungen/Freigaben | Unity | PR/Nachweis |
|---|---|---|---|---|---|---|
| K00 | Baseline und Klärung | – | IMPLEMENTED_UNVERIFIED | A1–A6 entschieden; F1–F3 erteilt, F3 umgesetzt | – | Baseline `43a8424`, Prüfläufe: [Ist-Analyse 9](kampfsystem-audit.md#9-tests-und-abdeckung); Geräte zurückgestellt |
| K01 | Charakterisierung und Prüfharness | K00 | VERIFIED | A4 entschieden, F2 erteilt und umgesetzt | – | [#110](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/110); Prüfungen in `test:rules`, C#-Abgleich in CI; Befunde für K02 im [Paketstand](#k01--charakterisierung-und-prüfharness) |
| K02 | Fairness und Eingabetransport | K01 | IMPLEMENTED_UNVERIFIED | A3 | U1 | [#113](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/113), [Paketstand](#k02--fairness-und-eingabetransport); U1 gebaut, zwei Handys offen |
| K03 | Eine Datenquelle, gemeinsame Bausteine | K01 (K02 für Kontakte) | VERIFIED | – | U1 | [#113](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/113), [Paketstand](#k03--eine-datenquelle-und-gemeinsame-bausteine); Unity-Kompilierung mit U1 bestätigt |
| K04 | Trainings- und Debugmodus (Entwickler) | K03 | IMPLEMENTED_UNVERIFIED | F1 erteilt | U2c | [#115](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/115), [Paketstand](#k04--trainings--und-debugmodus-nur-entwickler); Web und Unity-Darstellung mit Trefferbild umgesetzt (Unity mit U2c), Handy offen |
| K05 | Touch-Eingabeschicht (Schulterkampf zuerst) | K03, K04 | IMPLEMENTED_UNVERIFIED | A5, B1/B2 entschieden, B8 | U2a | [#118](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/118), [Paketstand](#k05--touch-eingabeschicht-super-schulterkampf-zuerst); Steuerung in Web und Unity, U2a gebaut, Richtungsauflöser und Belegung B9 mit U2c, Handy offen |
| K06 | Vertical Slice Trefferqualität (Schulterkampf) | K04, K05 | IMPLEMENTED_UNVERIFIED | F1 erteilt; B4 entschieden, B3 offen | U2b | [#119](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/119), [Paketstand](#k06--vertical-slice-trefferqualität-super-schulterkampf); U2b gebaut, Spieltest 1 und Handy offen |
| K07 | Super Schulterkampf vollständig | K06 | IMPLEMENTED_UNVERIFIED | B5 wie bisher | U3 | [Paketstand](#k07--super-schulterkampf-vollständig), Geräte und Datenbudget offen |
| K08 | Steuerungsoptionen (D-Pad, Spiegelung, Größe) | K05 | IMPLEMENTED_UNVERIFIED | B2 entschieden | U3a | [#125](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/125), [Paketstand](#k08--steuerungsoptionen-d-pad-spiegelung-größe), Handytest offen |
| K09 | Golden Kombat: Migrationsmatrix, Design Freeze | A2, K05-Spezifikation | IMPLEMENTED_UNVERIFIED | A2, B6 für K10 übernommen | – | [Matrix und Prüfung](#anhang-b--golden-kombat) |
| K10 | Golden Kombat: Steuerung und Move-Daten | K09, K03, K05 | IMPLEMENTED_UNVERIFIED | B6, kein F6 nötig | U4 | [PR #126](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/pull/126) auf main, Gerätetest offen |
| K11 | Golden Kombat: Darstellung, Trefferqualität | K06, K10 | IMPLEMENTED_UNVERIFIED | B7 entschieden | U4 | Abnahme auf zwei Handys offen |
| K12 | Figuren, Animationen, Charakterprofile | Inventar früh; Integration nach K07/K11 | IN_PROGRESS | C2, C3, F5 | U4a, U4e | [Pilot Stufe 3](kampfanimationen-pilot.md#stufe-3-bisher-geliehene-züge) und [Stufe 6](kampfanimationen-pilot.md#stufe-6-spezialangriffe-von-golden-kombat) (Spezialangriffe aus Paket B, Vorstoß und Ausweichschritt) abgenommen und im Spiel; Schwerthiebe in der Luft und Profile offen |
| K13 | Bots und Balance-Grundlage | K07, K10 | TODO | C1, C5, C7 | U4+ | |
| K14 | Netz- und Fehlerrobustheit | K01; K07/K10 | TODO | F4 bei Bedarf | – | |
| K15 | Geräte, Leistung, Spieltest-Abnahme | K07–K14 | TODO | C-Fragen | – | |
| K16 | Umstellung, Doku, Aufräumen | K15, Freigabe | TODO | C4 | – | |

Entschieden: A1–A6 ([Abschnitt 5.1](#51-zwingend-vor-der-implementierung)). Erteilt: F1–F3 ([Abschnitt 5.5](#55-freigaben-für-geschützte-bereiche)). Entschieden außerdem B1, B2, B4, B7, B9–B14. Nach Empfehlung umgesetzt, Spieltest offen: B5, B6. Offen: B3, B8, B15, C1–C10, F4, F5; F6 wird nicht benötigt. Die Geräte-Baseline (K00, Schritt 5) ist auf Wunsch zurückgestellt.

Baseline-Commit: `43a8424` (`main` mit #106), geprüft zusammen mit der Testkorrektur aus K00: Der Golden-Kombat-Webfall legt jetzt die Web-Variante fest (Testfehler, kein Spielfehler). Ergebnisse, Umgebung und die eine bekannte Zeitüberschreitung im Container stehen in der [Ist-Analyse](kampfsystem-audit.md#9-tests-und-abdeckung).

## 4. Arbeitspakete

Jedes Paket: ein Branch `claude/<thema>` bzw. `codex/<thema>` vom aktuellen `origin/main`, ein oder wenige kleine PRs, Übergabe nach [Abschnitt 9](#9-arbeitsprotokoll-für-agenten). Dateipfade für neue Dateien sind Vorschläge.

### K00 — Baseline und Klärung

- **Ziel/Motivation:** Messbare, reproduzierbare Ausgangslage; Grundsatzentscheidungen und offener PR #106 geklärt, bevor Code geändert wird.
- **Abhängigkeiten:** keine.
- **Schritte:**
  1. Entscheidungen A1–A6 und Freigabe F3 einholen (F1/F2 möglichst gleich mit); Ergebnis in Abschnitt 1/5 eintragen.
  2. PR #106 gemäß A1 abschließen (Konflikte mit `main` lösen, mergen); danach Baseline-Commit in Abschnitt 3 eintragen.
  3. Auf dem Baseline-Commit: `npm ci`, `npm run build`, `npm run test:rules`, `npm run test:online`, `npm run test:screens`; Spuren + `dotnet` für beide Spiele ([UnityGames.md](../../UnityGames.md#prüfungen)); Playwright nur Kampffälle: `npm run test:browser -- tests/browser/match-games.spec.ts tests/browser/unity-match.spec.ts -g "Schulterkampf|Golden Kombat"`.
  4. Messwerte der Ist-Analyse wiederholen (Autoritätskosten, Sichtgröße, Build-/GLB-Größen) und eintragen.
  5. Geräte-Baseline: je Spiel eine Runde Web und Unity auf mindestens einem Android- und einem iPhone-Gerät mit `?messung`; Zeile im Gerätetest-Protokoll; Eingabe→Bild per Hochgeschwindigkeitsvideo (Kamera des Handys) für Angriff und Sprung.
  6. Belegte Doku-Korrekturen: UnityGames.md (Trittclips vorhanden, von Golden Kombat noch nicht genutzt), Backlog (BF1–BF3 als bekannte Fehler, Verweis auf diesen Plan), `designregeln.md` Golden Kombat als Querformat-Ausnahme (nur mit F3).
- **Dateien:** `docs/minigames/kampfsystem-plan.md`, `kampfsystem-audit.md`, `backlog.md`, `geraetetest.md`, `UnityGames.md`, ggf. `designregeln.md`.
- **Wiederverwendung:** vorhandene Testbefehle, `?messung`-Panel, Messungen der Ist-Analyse.
- **Technische Anforderungen:** Baseline nennt Commit, Befehle, Umgebung, Seeds; keine Verhaltensänderung.
- **Risiken:** #106 verzögert sich; keine Testgeräte → Gerätezeilen als offen kennzeichnen, nicht schätzen.
- **Abnahme:** Baseline-Commit eingetragen; jeder Befehl mit Ergebnis; Gerätezeilen vorhanden oder ausdrücklich offen; Widersprüche korrigiert oder als Freigabe offen.
- **Prüfungen:** automatisiert s. Schritt 3; manuell Geräterunde.
- **Nutzerentscheidungen:** A1–A6, F3.
- **DoD:** Doku-PR gemergt; Status `VERIFIED` (ohne Geräte: `IMPLEMENTED_UNVERIFIED` mit Vermerk).
- **Stand:** `IMPLEMENTED_UNVERIFIED`. Schritte 1–4 und 6 sind erledigt: A1–A6 entschieden, F1–F3 erteilt; #106 ist mit gelösten Konflikten in `main` (`43a8424`); Prüfkette und Messwerte liegen für diese Baseline vor; der Golden-Kombat-Webfall ist korrigiert; die Doku-Korrekturen sind eingetragen, einschließlich `designregeln.md` (F3). Schritt 5 (Geräte) ist auf Wunsch zurückgestellt und wird spätestens vor Spieltest 1 nachgeholt (Risiko 5).

### K01 — Charakterisierung und Prüfharness

- **Ziel/Motivation:** Jede spätere Änderung gegen festgeschriebenes Verhalten prüfen; Parität über gezielte Eingaben statt nur Bot-Partien; Netzwirkungen (Zusammenlegen, Verwerfen, Verlust, Takt) messbar machen.
- **Abhängigkeiten:** K00; A4 für die CI-Einbindung.
- **Schritte:**
  1. Szenarioformat: Startaufstellung + Eingabeskript `{t, spieler, eingabe}` für beide Module; Helfer zum Senden/Takten (Muster der Ist-Analyse).
  2. Szenarien je Familie: Boden-/Luftangriffe, Ketten, Ladestufen, alle Abwehrarten, Waffen/Projektile/Bombe, Kanten, Durchfallen, K.o./Rückkehr, Pool-Fassung; Golden Kombat: Fraktionen, Strings, Blockhöhen, Wurf gegen Block, Super, Ausbrecher, Jonglieren, Runden/Zeit/Unentschieden, FINISH IT/Fatality (richtig, falscher Abstand, falsche Folge). BF1/BF2 als „bekannter Fehler“ markiert.
  3. Golden-Digests: Hash des gerundeten Zustands (wie `publicMatch`) alle n Schritte plus Ereignisfolge, als kleine Fixture committet; Aktualisierung nur mit `--update` und Hinweis „Regeländerung“ im PR.
  4. Spur-Erzeuger (`unity-fight-trace.ts`, `unity-kombat-trace.ts`) um die Szenarien erweitern; C#-Programme prüfen dieselben Fälle.
  5. Datenprüfungen: Fenster innerhalb der Dauer, endliche Werte, Folge-IDs vorhanden; Kontaktposen-Test für Golden Kombat vorbereiten (fehlende Marker als Lücke für K11 festhalten).
  6. Netz-Harness (headless): Autorität + Clients mit Verzögerung/Jitter/Verlust auf Steuer- und Sichtpaketen. Dazu die Sendelogik aus `MatchStage.tsx`/`PartyGameScreen.tsx` **ohne Verhaltensänderung** in eine reine Funktion verschieben. Kennzahlen: Eingabe→Autorität (Median/P95), verlorene/verfälschte Befehle, Gleichstände je Takt.
  7. Mess-Skript für Autoritätskosten und Sichtgröße ins Repo (nicht in CI, Ergebnisse dokumentieren).
  8. Nachweis, dass der Harness Fehler findet: absichtlich geänderte Konstante lässt Digests und Parität scheitern (im PR beschrieben, nicht committet).
  9. CI gemäß A4: Datenprüfungen in `test:rules`; `dotnet`-Job mit Pfadfilter (F2 erteilt).
- **Dateien:** neu `scripts/fight-scenarios/` (Szenarien, Fixtures), `scripts/fight-golden-test.ts`, `scripts/fight-netsim-test.ts`, `scripts/fight-measure.ts`; geändert `scripts/unity-fight-trace.ts`, `scripts/unity-kombat-trace.ts`, `scripts/unity-*-sim-test/Program.cs`, `package.json` (nur Skripte), `src/matches/MatchStage.tsx`, `src/screens/PartyGameScreen.tsx` (Extraktion); `.github/workflows/ci.yml` nur mit F2.
- **Wiederverwendung:** Trace-Infrastruktur, Helfer aus `schulterkampf-test.ts`/`golden-kombat-test.ts`, Bots als Lastszenarien.
- **Technische Anforderungen:** deterministisch, keine Wanduhr; `test:rules` wird höchstens ≈ 20 s länger; Fixtures als Hashes klein halten.
- **Risiken:** zu empfindliche Digests (Rundung) → über gerundeten Zustand bilden; Pflegeaufwand → Familien statt Einzelfälle; Extraktion verändert Senden → Vorher/Nachher-Test im Harness.
- **Abnahme:** Familienliste abgedeckt; TS = C# für alle Szenarien; BF1/BF2 reproduziert; Mutationsnachweis; Laufzeitbudget eingehalten.
- **Prüfungen:** `npm run test:rules`; Spuren + `dotnet` beider Spiele; wegen Client-Extraktion `npm run build`, `npm run test:screens`, `npm run test:online`, Playwright-Kampffälle.
- **Nutzerentscheidungen:** A4 (F2).
- **DoD:** gemergt; Status `VERIFIED` mit Befehlsnachweisen; UnityGames.md „Prüfungen“ um die neuen Befehle ergänzt.
- **Stand:** `VERIFIED`.
  - **Szenarien:** Schulterkampf- und Golden-Kombat-Szenarien in `scripts/fight-scenarios/` decken die Familienliste ab. Jedes Szenario hat eigene Prüfungen und einen Digest-Eintrag in `digests.json`. BF1 und BF2 sind je Spiel als bekannte Fehler festgehalten.
  - **Datenprüfung:** `fight-data-test.ts` prüft beide Zugtabellen. Alle Schulterkampf-Angriffe haben eine Kontaktmarke, für Golden Kombat listet sie die Lücke (K11).
  - **TS = C#:** Beide Spur-Erzeuger nehmen alle Szenarien samt Startaufstellung auf, beide C#-Programme stimmen überein (3991 und 5147 Schritte). CI führt den Abgleich im Job `test` als bedingte Schritte aus, nur wenn Kampfregeln, Szenarien, Spur-Erzeuger, C#-Ports oder `ci.yml` geändert sind. Ein eigener Job würde bei jedem PR einen zusätzlichen Runner starten.
  - **Sendelogik:** Die Taktung liegt verhaltensgleich in `src/matches/controlSend.ts`. Kampfansicht und Raumansicht nutzen sie mit ihrem bisherigen Unterschied: Die Kampfansicht behält ein wartendes Paket, die Raumansicht ersetzt es.
  - **Laufzeit:** Die drei neuen Prüfungen brauchen zusammen ≈ 1,6 s.
  - **Mutationsnachweis** (nicht committet): Eine um 2,5 % geänderte Luftbremse im Schulterkampf lässt viele Digests scheitern. Ein stärkerer erster Garde-Schlag lässt drei Golden-Kombat-Prüfungen scheitern.
  - **Befunde des Netz-Harness für K02** (`fight-netsim-test.ts`, je 4 Geräte, Schulterkampf voll):

    | Netz | Ankunft Median / P95 | Abgewiesen unter 25 ms | BF2-Fälle | Ungesicherte Tipps |
    |---|---|---|---|---|
    | WLAN | 27 / 100 ms | 40 von 1205 Paketen | 2 | 0 |
    | Mobilfunk | 107 / 182 ms | 165 von 1235 Paketen | 5 | 1 |
    | Handy-Host + 3 Mobilfunk | 92 / 168 ms | 100 von 1196 Paketen | 0 | 1 |

    - Jitter drückt den Client-Abstand von 30 ms unter die 25-ms-Sperre des Raums. Abgewiesene Tipps kommen erst mit dem nächsten Paket an; daher P95 100 ms im WLAN.
    - In der Raumansicht kann ein volatiles Paket einen wartenden zuverlässigen Tipp ersetzen.
    - Der Handy-Host hat 0 ms Eingabeweg, die übrigen Geräte im Median 106 ms (BF5).
    - Mehr als drei Tipps je Paket kamen nicht vor.
  - **Autoritätskosten** (`fight-measure.ts`, je Takt): Schulterkampf mit 2 Spielern 0,10 ms, mit 6 Spielern 0,55 ms; Golden Kombat 0,11 ms (Median, Node im Container). Sichtgröße 1,8 / 4,2 / 1,5 KiB.

### K02 — Fairness und Eingabetransport

- **Ziel/Motivation:** Belegte Fehler BF1–BF3 (Ist-Analyse) vor jedem Umbau beheben; erster spürbarer Gewinn in Online-Duellen.
- **Abhängigkeiten:** K01; A3; Auslieferung mit U1 (Kopplungsregel).
- **Schritte:**
  1. Trefferauflösung zweiphasig: alle Kontakte eines Teilschritts gegen den Zustand **vor** der Anwendung sammeln (Nahkampf, Projektile, Gegenstände, Würfe), dann gleichzeitig anwenden; nicht vertauschbare Größen (Schild, Leiste, K.o.-Gutschrift) nach dokumentierter, reihenfolgefreier Regel; Doppel-K.o. gemäß A3.
  2. Beide TS-Module und beide C#-Ports im selben PR; Digests bewusst aktualisieren.
  3. Neue Tests: jedes Szenario mit permutierter Spielerliste liefert das gespiegelte/gleiche Ergebnis; Dreifach-Gleichzeitigkeit im Schulterkampf; Doppel-K.o. in beiden Spielen.
  4. Client: verschiedene Befehle nie in einem Paket (höchstens ein Befehlswert je Paket, nächster im Folgepaket); im Handy-Hosting einen Befehl erst ersetzen, wenn `usedN` im eigenen Snapshot ihn bestätigt (unzuverlässiger Kanal). Unity läuft über denselben Weg – prüfen.
  5. Optional nach Messung (Agent, Abschnitt 5.4): Drücke im Modul auf den Ankunfts-Teilschritt legen (`at` statt `s.time`, auf 10 ms, nie rückwirkend); C#-Vorhersage gleich behandeln.
  6. Konzept (Gleichzeitigkeitsregel) und Backlog nachführen.
- **Dateien:** `shared/matches/schulterkampf.ts`, `goldenKombat.ts`, `src/matches/MatchStage.tsx`, `src/screens/PartyGameScreen.tsx`, `unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Fight/FightSim.cs`, `Kombat/KombatSim.cs`, Tests/Fixtures, `docs/minigames/konzept.md`, `backlog.md`.
- **Wiederverwendung:** `hitIds`, Projektil-Zusammenstoß, K01-Harness, `usedN`-Bestätigung (wie Unity-Vorhersage).
- **Technische Anforderungen:** Ergebnis unabhängig von der Spielerreihenfolge; deterministisch; JSON-Neustart unverändert; keine Protokoll- oder `roomCore`-Änderung.
- **Risiken:** mehr Trades verschieben Balance; Sonderfälle bei letzten Leben/Rundenende; ein anderer zweiter Befehl wartet eine Bestätigungsrunde; bis U1 abweichende Unity-Vorhersage → nur mit U1 mergen.
- **Abnahme:** Permutationstests grün; Sprung + Block in < 30 ms ergibt Sprung, Block; Netz-Harness: kein verfälschter Befehlswert bei 0–250 ms, Jitter 50 ms, Verlust 0–3 % (Verlust nur verzögert); TS = C#.
- **Prüfungen:** `test:rules`, `test:online`, Spuren + `dotnet`, `npm run build` + Playwright-Kampffälle, U1 + `unity-match.spec.ts`-Kampffälle; manuell zwei Handys mit gleichzeitigen Angriffen.
- **Nutzerentscheidungen:** A3.
- **DoD:** mit U1 gemergt; Konzept nachgeführt; `VERIFIED` inkl. Handyvermerk.
- **Stand:** `IMPLEMENTED_UNVERIFIED`. U1 ist gebaut; alle Fälle in `unity-match.spec.ts` und `unity-games.spec.ts` bestehen damit. Offen ist die Prüfung mit zwei Handys und gleichzeitigen Angriffen.
  - **Trefferauflösung:** Beide Module und beide C#-Ports gehen die Spieler je Teilschritt nach ID durch (Ordinalvergleich, in C# `StringComparer.Ordinal`). Nahkampf, Geschosse und Explosionen werden erst gesammelt, dann gegen den Stand davor gewertet (Parade, Block, Treffer) und gemeinsam angewendet.
    - Schulterkampf: Der Schaden je Ziel wird summiert. Der stärkste Rückstoß bestimmt Flug, Winkel, Trefferstarre und K.o.-Gutschrift. Das Schild verliert in Kontaktreihenfolge; Rückstoß aus Block und Schildbruch gibt es nur ohne gleichzeitigen Treffer.
    - Golden Kombat: Würfe kommen vor den Schlägen desselben Teilschritts; gegenseitige Würfe lösen sich, ein Wurf geht einem gleichzeitigen Schlag vor. Das K.o. wird einmal am Ende geprüft, ein Doppel-K.o. ist eine Runde ohne Sieger (A3). Folgetreffer (`link`) beginnen erst nach den früheren Fenstern ihres Zugs (Datenprüfung); sonst kämen sie einen Teilschritt später.
  - **Befehle:** `releaseCommands` in `src/matches/controlSend.ts` hält einen anderen Befehlswert zurück, bis die eigene Sicht die vorigen bestätigt (`usedN`). Verwerfen scheidet aus, weil die Unity-Vorhersage Tipps über `usedN` abzählt. „Nächster Befehl im Folgepaket“ reicht nicht: Der Raum weist Pakete unter 25 ms ab, dann kämen wieder zwei Befehle mit einem Wert an. Ein wartendes zuverlässiges Paket bleibt zuverlässig, auch wenn ein volatiles es ersetzt (`keepReliable`, Kampf- und Raumansicht). Unity-HUD-Befehle nehmen denselben Weg.
  - **Tests:** Familie „gleichzeitig“ mit Trade, Dreifachtreffer, gleichzeitigem Ausscheiden, Doppel-K.o., gegenseitigem Wurf, Wurf vor Schlag und zwei Befehlen nacheinander. Jedes Szenario läuft zusätzlich mit umgekehrter und, ab drei Spielern, rotierter Spielerliste und muss dasselbe Ergebnis liefern. Mutationsnachweis (nicht committet): Verarbeitung in Beitrittsreihenfolge lässt diese Prüfung in sieben Szenarien scheitern. TS = C# (4078 und 5426 Schritte).
  - **Netz-Harness** (je 4 Geräte, Schulterkampf voll):

    | Netz | Ankunft Median / P95 | Abgewiesen unter 25 ms | Zurückgehaltene Befehle (Median / max) | Verfälscht / ungesichert |
    |---|---|---|---|---|
    | WLAN | 27 / 98 ms | 30 von 1214 Paketen | 16 (53 / 101 ms) | 0 / 0 |
    | Mobilfunk | 106 / 320 ms | 140 von 1218 Paketen | 49 (171 / 615 ms) | 0 / 0 |
    | Handy-Host + 3 Mobilfunk | 101 / 289 ms | 105 von 1195 Paketen | 34 (189 / 398 ms) | 0 / 0 |

    - Der P95 im Mobilfunk steigt gegenüber K01 (182 ms), weil zurückgehaltene Befehle mitzählen.
    - Abnahmebereich 0–250 ms, Jitter 50 ms, Verlust 0 und 3 %: 1417 Tipps, keiner verloren, keiner verfälscht. Die Wartezeit wächst mit der Laufzeit: bei 0 ms Median 53 ms, bei 100 ms 258 ms, bei 250 ms 572 ms (max 2,1 s bei mehreren verschiedenen Befehlen in Folge).
  - **Schritt 5 nicht umgesetzt:** Drücke zählen weiter ab dem Takt nach ihrer Ankunft. Eine Platzierung auf den Ankunfts-Teilschritt brächte 0–50 ms mehr Verzögerung und ließe den Handy-Host mit 0 ms Weg gleichzeitige Drücke häufiger gewinnen. Seit BF1 behoben ist, ergeben Drücke im selben Takt Trades statt eines Reihenfolgevorteils.
  - **Folge für K14:** Eine Befehlsliste je Paket (F4) würde die Wartezeit aufheben.

### K03 — Eine Datenquelle und gemeinsame Bausteine

- **Ziel/Motivation:** Drift zwischen TS und C# verhindern; doppelte Hilfslogik zusammenführen; Grundlage für Richtungsauflöser und datengetriebene Moves – ohne Verhaltensänderung.
- **Abhängigkeiten:** K01; Kontaktsammler aus K02.
- **Schritte:**
  1. Generator `scripts/gen-fight-data.ts`: liest `SK`, `MOVES`, Waffen-/Projektiltabellen, `GK`, `MOVES`, `SHOTS`, `ACT`, `FATALITIES`; schreibt `Fight/FightData.g.cs`, `Kombat/KombatData.g.cs` mit rundlauf-exakten Zahlen und sortierten Schlüsseln; Ports nutzen sie statt eigener Wörterbücher; `--check` in `test:rules`.
  2. Datenprüfung als Funktion (Fenster, Folgen, Winkel, Radien, Kontaktmarker).
  3. `shared/matches/combat/`: Eingabepuffer (200 ms, max. 3), Richtungsauflöser (Totzone, Sektoren; Profil „Plattform“ = heutige Schulterkampf-Sektoren, Profil „Duell“ = relativ zur Blickrichtung), Fenster `[from,to)`, Trefferbuch, Kontaktsammler. C#-Gegenstücke klein und handportiert unter `Common/`.
  4. Kanonisches Move-Schema = Obermenge der Bestandsfelder; stabile `MoveId`; keine spekulativen Felder (Kapseln, Rüstung, Mehrfach-Hitgruppen erst bei Bedarf).
  5. Übergangszulässigkeit je Modul als Tabelle dokumentieren und testen; Code-Vereinheitlichung nur bei nachgewiesenem Nutzen.
- **Dateien:** neu `shared/matches/combat/*.ts`, `scripts/gen-fight-data.ts`, `*.g.cs` (+ von Unity erzeugte `.meta` im nächsten Bündel); geändert beide Module, beide `*Sim.cs`, C#-Testprojekte, `package.json` (Skript).
- **Wiederverwendung:** TS-Tabellen als Quelle; Muster „Web importiert `FightMotion.json` aus Unity-Resources“.
- **Technische Anforderungen:** Digests und Parität unverändert; Generat deterministisch; keine Unity-Paketänderung; Unity-Kompilierung spätestens in U1 bestätigt.
- **Risiken:** Zahlformat double/float → rundlauf-exakt erzeugen, Parität prüft; fehlende `.meta`-Dateien ohne Unity → in U1 erzeugen und committen; Bausteine werden zu allgemein → nur Bestandsverhalten.
- **Abnahme:** keine handgepflegten Move-Werte in C#; `--check` schlägt bei manueller C#-Änderung an; Hilfslogik je Sprache einmal; Digests/Parität unverändert.
- **Prüfungen:** `test:rules`, Spuren + `dotnet`, `npm run build`, Playwright-Kampffälle; Unity-Kompilierung in U1.
- **Nutzerentscheidungen:** keine.
- **DoD:** gemergt (verhaltensneutral, daher vor U1 zulässig; Unity-Kompilierung und `.meta` in U1); UnityGames.md beschreibt Generator und Prüfbefehl; `VERIFIED`.
- **Stand:** `VERIFIED`. Unity 6000.6.10f1 kompiliert die erzeugten Dateien und `CombatKit` im Build U1 ohne Fehler und ohne Warnung; die `.meta`-Dateien liegen im Repository.
  - **Datenquelle:** `scripts/gen-fight-data.ts` schreibt aus `SK`, `MOVES`, `SHOTS`, den Gegenstandstabellen, `GK`, `ACT`, `FATALITIES` und `BOT_STRINGS` die partiellen Klassen `FightData.g.cs` und `KombatData.g.cs`. Schlüssel stehen in Quellreihenfolge statt sortiert, damit das Generat der TS-Tabelle folgt; Zahlen sind rundlauf-exakt, unbekannte Felder brechen ab. `FightSim.cs` und `KombatSim.cs` enthalten keine Move-Werte mehr. Mutationsnachweis (nicht committet): `jab1`-Schaden 3 → 4 von Hand in C# schlug in `--check` und im C#-Abgleich an.
  - **Datenprüfung:** `fightDataProblems()` und `contactGaps()` in `shared/matches/combat/catalog.ts`; `fight-data-test.ts` baut 18 Fehler ein und erkennt alle.
  - **Bausteine:** `combat/input.ts` (Puffer, Profile „Plattform“ und „Duell“), `combat/contact.ts` (Fenster `[from, to)`, Reihenfolge nach ID), `combat/moves.ts` (kanonisches Schema, `MoveId` = Aktionsschlüssel). Trefferbuch und Kontaktsammler bleiben je Spiel, weil die Regeln abweichen (Schulterkampf: einmal je Zug und Ziel; Golden Kombat: einmal je Trefferkreis). C#: `Runtime/Common/CombatKit.cs`; die Spur vergleicht 1.092 Gitterfälle mit TypeScript, ein absichtlich verschobener Schwellwert fiel sofort auf.
  - **Übergänge:** Tabellen „[Wann eine Eingabe greift](kampfanimationen.md#wann-eine-eingabe-greift)“ mit 24 Zeilen, belegt durch Szenarien; 11 neue Szenarien der Familie „eingabe“, bestehende Digests unverändert. `fight-combat-test.ts` prüft Bausteine und Belege. Der Code bleibt je Spiel, eine Vereinheitlichung brächte keinen belegten Nutzen.
  - **Prüfungen:** `npm run build`, `test:rules`, `test:screens`, `test:online`, `test:pwa`, `test:production`; Spuren + `dotnet` (59 und 53 Szenarien, Gitter); Typprüfung der geänderten Skripte; Playwright-Kampffälle in `match-games.spec.ts`, alle Fälle in `unity-match.spec.ts` und `unity-games.spec.ts` mit Build U1 sowie die Offline-Fälle in `party-test.spec.ts` bestanden.
  - **Befunde für spätere Pakete:** K05: Im Profil „Plattform“ zählt ein Stick knapp über der Totzone senkrecht (0,35 < |y| ≤ 0,5 bei x = 0) als seitlich; Angriff, Rolle und Wurf drehen die Figur dann nach rechts. Im Richtungsauflöser bewusst entscheiden. K10: Die Kombo-Liste im Unity-HUD (`KombatGame.Hud.cs`) ist noch handgepflegt, das Web nutzt `MOVE_LIST`. K16: `GK.breakerInv` wird nirgends verwendet.

### K04 — Trainings- und Debugmodus (nur Entwickler)

- **Ziel/Motivation:** Treffer, Timing und Steuerung am Handy schnell und reproduzierbar prüfen – im bestehenden Spiel statt in einer dritten Simulation.
- **Abhängigkeiten:** K03 (Daten fürs Overlay); F1 (Trainingsoption im Match-Zustand).
- **Schritte:**
  1. Trainingspartner als Bot-Verhalten im jeweiligen Modul: stehen, blocken (hoch/tief), springen, angreifen, zufällig; deterministisch.
  2. Start nur über Entwicklerwege: Unity-Testansicht (`view "unity"`, lokale C#-Fassung) und Web-Solo für `canDevelop`.
  3. Web-Overlay: Körperboxen, aktive Trefferkreise, Fenster/Phase, Warteschlange, letzter Kontakt, Richtungssektor, Takt. Unity mit `?debug=1` in U2c.
  4. Nur im Training: Zurücksetzen, Prozent/HP setzen, Einzelschritt als Entwicklerwerkzeug (keine Zeitlupe im Spiel).
- **Dateien:** beide Module + Ports, `src/matches/games/schulterkampf.tsx`, `goldenKombat.tsx`, Solo-Start (`shared/party.ts`, Startoberfläche), Unity `FightGame*.cs`, `KombatGame*.cs`.
- **Wiederverwendung:** `botIntent`, `BOT_STRINGS`, URL-Parametermuster (`?messung`, `?ruhig=1`), `canDevelop`, Figurengalerie für Clipvorschau.
- **Technische Anforderungen:** keine Wirkung auf normale Partien und öffentliche Kataloge; Overlay nur bei Aktivierung; Sicht ohne fremde Geheimnisse.
- **Risiken:** Option gelangt in normale Partien → Tests auf öffentlichen Wegen; Overlay kostet Bildrate → nur aktiv zeichnen.
- **Abnahme:** Entwickler spielt gegen stehenden/blockenden Partner in Web (Unity nach Bündel); Overlay-Daten = Regeldaten (Test); öffentliche Wege unverändert.
- **Prüfungen:** `test:rules`, `test:screens`, Build + Playwright-Kampffälle; Unity-Bündel; manuell am Handy.
- **Nutzerentscheidungen:** F1; öffentliches Üben später (C8).
- **DoD:** gemergt; Kurzanleitung in UnityGames.md bzw. Gerätetest; `VERIFIED`.
- **Stand:** `IMPLEMENTED_UNVERIFIED`. Umgesetzt ohne C#-Port und ohne neuen Unity-Build:
  - Trainingsoption `training` im Match-Zustand (F1). Ist sie gesetzt, gilt: kein Lebensverlust und keine Gegenstände im Schulterkampf; in Golden Kombat kein Rundenende nach Zeit, und bei K.o. wird die Energie wieder aufgefüllt. Der Partner verhält sich deterministisch.
  - Debugdaten liefern `fightDebug`/`kombatDebug` aus denselben Funktionen wie die Trefferprüfung (`bodyBox`, `activeHits`, `circleTouchesBox`).
  - Lokale Schleife ohne Raum in `src/screens/FightTrainingScreen.tsx`, nur für `canDevelop`; Einstieg in der [Kurzanleitung](geraetetest.md#schwerpunkte). Darstellung wählbar: **Unity** zeichnet wie im Raum (`UnityMatchHost`, Unitys HUD steuert, Figuren für beide Seiten wählbar), darüber das Datenfeld aus `combatDebugLines`; **Web** mit Trefferbild. Statt Schritt 2 (C#-Training in der Unity-Testansicht) rechnen dieselben TS-Regeln wie im Raum, Unity zeigt nur.
  - Prüfungen: `scripts/fight-training-test.ts` (in `test:rules`; normale Partien ohne Trainingsfeld, Partnerverhalten, Overlay gleich Regeldaten, Determinismus) und `tests/browser/fight-training.spec.ts`. `accounts.spec.ts` prüft, dass Spieler und Gäste keinen Einstieg sehen. Digests und C#-Abgleich sind unverändert.
  - Trefferbild in Unity mit U2c: Die App schickt die Formen aus `fightDebug`/`kombatDebug` mit der Brückennachricht `debug`, Unity zeichnet sie nur (`HitView.cs`); ein URL-Schalter käme im dauerhaft geladenen Unity-Rahmen nicht an. Nachweis: `fight-training.spec.ts` (Formen kommen an, Aus und An).
  - Offen: Prüfung am Handy. Der Rundenzähler von Golden Kombat läuft im Training sichtbar weiter, beendet die Runde aber nicht.

### K05 — Touch-Eingabeschicht (Super Schulterkampf zuerst)

- **Ziel/Motivation:** Eine Eingabesemantik und ein Bediengefühl für Web und Unity; heute fester Web-Stick ohne Totzone gegen schwebenden Unity-Stick.
- **Abhängigkeiten:** K03 (Richtungsauflöser), K04; A5, B1.
- **Schritte:**
  1. Spezifikation (ins Konzept): Taste → Transport (Abschnitt 2.3), Sektoren/Totzone (Start 0,18) und Hysterese (0,12, nur Anzeige/Client), Halten/Loslassen, **Reihenfolge gleichzeitiger Drücke mit gleichem Zeitstempel** (heute fest a → b → n aus dem Rahmenwerk; Vorschlag J vor A, damit Sprung + Angriff Luftangriff ergibt; Umsetzung in der Modul-Warteschlange, nicht im Rahmenwerk), Neutralisieren.
  2. Web `controls.tsx`: Stick schwebend (B1), Totzone sichtbar, Daumenbogen A/S/J/D, X zustandsabhängig an fester Position; Mehrfinger; `pointercancel`, `blur`, Drehung, Menü, Darstellungswechsel neutralisieren.
  3. Unity `Hud.cs`/`FightGame.cs`: gleiche Anordnung und Beschriftung; Mindestgröße 44 CSS-px äquivalent nachweisen.
  4. Regeln: Richtungsauflöser im Schulterkampf aktiv; Abweichungen vom Bestand nur bewusst (Digest-Update).
  5. Einstellungsgerüst: Web `localStorage`, Unity per URL-Parameter beim Laden (kein neuer Bridge-Typ); Inhalte in K08.
  6. UI mit `game-ui-frontend` und `frontend-design:frontend-design`; Screenshots in mehreren Handyproportionen, Hochformat gedreht.
- **Dateien:** `src/matches/controls.tsx`, `src/matches/games/schulterkampf.tsx`, `src/matches/MatchStage.tsx`, zugehöriges CSS, `shared/matches/schulterkampf.ts`, `FightSim.cs`, Unity `Common/Hud.cs`, `Fight/FightGame.cs`, `tests/browser/match-games.spec.ts`, `unity-match.spec.ts`.
- **Wiederverwendung:** Unity-Stick-Logik als Vorbild, `ActionButton`, Designtokens.
- **Technische Anforderungen:** ≥ 44 CSS-px, keine Überdeckung von Figuren/Kanten/Status, Farbe nie einzige Information, Reduced Motion, keine Tastatur.
- **Risiken:** Gewohnheitsbruch; Hysterese verschluckt schnelle Wechsel → nur Anzeige; Abweichung Web/Unity → gemeinsame Szenarien.
- **Abnahme:** gleiche logische Eingabe → gleiche Move-IDs in Web, Unity und Bots (Szenario); keine Doppel-/Phantomdrücke (Tests für cancel/blur/Mehrfinger); Handyprotokoll: je Richtung 10 Versuche, Fehlwahlquote nicht schlechter als mit der alten Steuerung.
- **Prüfungen:** `test:rules`, `test:screens`, Build + Playwright (neue Fälle Mehrfinger/cancel), U2a/U2c + Unity-Fall; manuell alt/neu am Handy.
- **Nutzerentscheidungen:** A5, B1, B8.
- **DoD:** reine Web-HUD-Änderungen vorab mergebar, Regeländerungen (Richtungsauflöser) erst mit U2c; Konzept nachgeführt; `VERIFIED` mit Handyprotokoll.
- **Stand:** `IMPLEMENTED_UNVERIFIED`. Auf Wunsch vorgezogen und ohne Regeländerung umgesetzt:
  - Joystick (schwebend, Totzone 0,18, Ring für neutrale Angriffe 0,35) oder Richtungstasten (acht Richtungen, Gleiten) nach Wahl der Person; kompakter Daumenbogen am Rand (Haupttaste 66 px, Ring 50 px, Randtasten 44 px); Größen Klein/Mittel/Groß. Damit sind B1/B2 entschieden und Teile von K08 vorgezogen.
  - Einstellung pro Handy im Profil und im Spielmenü ⋯. Unity erhält sie mit `setup` und live mit der Brückennachricht `controls`: Der Unity-Rahmen im Raum bleibt dauerhaft geladen, ein URL-Parameter allein käme dort nie an (Testspiele: `?steuerung`, `?tasten`).
  - Web und Unity gleich (Teilbuild U2a: Unity-HUD); Loslassen bei Menü, Fenster- und App-Wechsel sowie bei geänderter Einstellung.
  - Nachweise: `fight-controls.spec.ts` (Maße, Abstände, Ecke, Totzone, Richtungen, Drehung im Hochformat, Größen, Speicherung, Profil), Kampffälle in `match-games.spec.ts`, `unity-match.spec.ts` und `fight-training.spec.ts` (Richtungstasten in Unity), `test:screens` (Richtungen, Totzone, Mindestgröße).
  - Regeländerung mit U2c: Richtungsauflöser im Profil „Plattform“ mit runder Totzone (0,35) und hohem Kick nur im Schrägbereich 35°–55° ab halbem Ausschlag (`platformDir`, `platformHigh`); Sprung vor Angriff bei gleichem Zeitstempel in der Modul-Warteschlange; Angriffsbelegung B9 mit Schlag mit Schritt (`jabRun`) und Abschlüssen je Richtung (`finish`), Bots setzen die Kette fort. Nachweise: neue Szenarien der Familien „angriff“, „kette“ und „eingabe“, Stickfälle in `fight-combat-test.ts`, C#-Abgleich mit erweitertem Stickraster.
  - Offen: Hysterese-Anzeige, Handyprotokoll alt/neu.

### K06 — Vertical Slice Trefferqualität (Super Schulterkampf)

- **Ziel/Motivation:** Ein überzeugender Ausschnitt (Jab-Kette, Seitentritt, Aufwärtshaken, Block, Trefferreaktion, Sprung) als Muster für alle Moves; heute Trefferstopp nur offline und Rückmeldung nur aus autoritativen Ereignissen.
- **Abhängigkeiten:** K04, K05; F1.
- **Schritte:**
  1. Ereignisse additiv anreichern: Angreifer, Ziel (einheitliche Reihenfolge), Move-ID, Kontaktpunkt, Stärkeklasse (leicht/mittel/schwer/Block/Parade/K.o.).
  2. Stärkeklasse als Move-Datum (über Generator nach C#).
  3. Unity: Darstellungs-Trefferstopp je Figur (Pose 40–90 ms je Klasse einfrieren, Simulation läuft weiter, danach aufholen) statt `Time.timeScale`; Funken/Spuren mit Pooling; Kamera-Impuls nur bei schweren Treffern; offline und online gleich.
  4. Web: Posen-Stopp in `fightWorld.ts`, Funken im Canvas, Ton je Klasse; Vibration unverändert.
  5. B3 vergleichen: nur autoritativ vs. vorhergesagter Kontaktfunke für eigene Angriffe (Schaden, Treffergeräusch, K.o. bleiben autoritativ, keine Doppeltöne); Messung mit Harness-Latenzen und Handy.
  6. B4 optional: mechanischer Trefferstopp als Regel-Experiment (TS + C#, Schalter im Training).
  7. Kontaktposen (vorhandener Test), Überblendung 30–80 ms, kein Fußgleiten.
  8. Reduced Motion: ohne Wackeln/Stauchen, Spielzustand identisch (Test mit/ohne).
  9. Aufnahmen alt/neu für den Spieltest.
- **Dateien:** `shared/matches/types.ts` (optionale Ereignisfelder), beide Module (Ereignisse, Daten), `src/matches/games/schulterkampf.tsx`, `fightWorld.ts`, `fightMotion.ts`, Unity `Common/Fx.cs`, `Sfx.cs`, `CameraRig.cs`, `Fight/FightGame*.cs`.
- **Wiederverwendung:** `Fx`, `Sfx`, `CameraRig`, `Palette`, `FightMotion.json`, vorhandene Klänge.
- **Technische Anforderungen:** Rückmeldung rein darstellend (außer bewusstem B4); Ereignis-Dedupe über `seq`; Ereignispuffer (12, je Sicht 6) bei 6 Spielern prüfen; Pooling.
- **Risiken:** online „nachgezogener“ Trefferstopp; Fehlrückmeldung bei Vorhersage; Überladung bei 6 Spielern.
- **Abnahme:** in einem Spieltest erkennen mindestens 4 von 5 Personen getroffen/geblockt/verfehlt ohne Erklärung; Eingabe→sichtbarer Schwung lokal Median ≤ 50 ms (gemessen); Treffer→Effekt online gemessen und dokumentiert; Reduced Motion identisch; Digests unverändert außer bewusstem B4.
- **Prüfungen:** `test:rules`, Spuren + `dotnet`, Build + Playwright, U2b + Unity-Fall; manuell Spieltest 1, Geräte.
- **Nutzerentscheidungen:** F1, B3, B4.
- **DoD:** mit U2b gemergt; Muster in Kampfanimationen (Klassen) und UnityGames.md (Trefferstopp) beschrieben; `VERIFIED` inkl. Spieltestnotiz.
- **Stand:** `IMPLEMENTED_UNVERIFIED`, ohne Regel- und Wertungsänderung (Digests ohne das neue Feld `hit` unverändert):
  - Trefferklassen als Zug- und Geschossdatum (`weight`), Katalogtest und Generator nach C#; Rückmeldewerte je Klasse einmal in `HIT_FEEL` ([Trefferklassen](kampfanimationen.md#treffer-und-darstellung)).
  - Ereignisse `hit`, `bighit`, `block` und `break` tragen in `hit` Angreifer, Zug, Kontaktpunkt und Klasse (TS und C# gleich, über die Brücke als `OnlineHit`); das Ziel bleibt allein in `ids`, damit nur das getroffene Handy vibriert.
  - Web: Posen-Stopp in `fightWorld.ts`, Funken am Kontaktpunkt im Canvas, Ton je Klasse (`hitFeedback.ts`). Unity (U2b): Trefferstopp je Figur statt `Time.timeScale`, offline und online, Funken und Ton je Klasse, Kamerastoß nur bei schweren Treffern.
  - Nachweise: `fight-feedback-test.ts` (Klassen, Angreifer, Kontaktpunkte, Werte), zwei neue Fehler im Datentest, `test:screens` (Posen-Stopp, Ton, Funken), `fight-training.spec.ts` (Posen-Stopp im Web), C#-Abgleich, Unity-Fälle.
  - Offen: Spieltest 1 und Aufnahmen alt/neu, Messungen am Handy (Eingabe→Schwung, Treffer→Effekt online), B3 (vorhergesagter Kontaktfunke) nach Messung, Fußgleiten beim Laufschlag, Überladung bei 6 Spielern im Spieltest.

### K07 — Super Schulterkampf vollständig

- **Ziel/Motivation:** Zielsteuerung und Trefferqualität auf alle Moves, Waffen, Specials, Kanten und beide Fassungen.
- **Abhängigkeiten:** K06.
- **Schritte:** Klassen/Effekte für alle Moves, Waffen, Projektile, Bombe; Ladeanzeige und Release-Richtung sichtbar (B5); ↓ + A/D auf Plattformen ohne ungewolltes Durchfallen; Kamera bei 2/4/6 mit Hinweisen außerhalb des Bilds; Ereignisbudget; Kombozähler aus Ereignissen; Hilfe/Komboliste aus Daten; Bots nur bei geänderter Semantik; Pool-Fassung in der Inselparty.
- **Dateien:** wie K06, zusätzlich `src/matches/games/schulterkampf.tsx` (Hilfe), Unity `FightGame.Arena.cs`, `CameraRig.cs`, Tests `tests/browser/party-session.ts`-Helfer (`toArenaMini`, `participate`).
- **Wiederverwendung:** K06-Muster, vorhandene Waffen-/Projektilmodelle.
- **Technische Anforderungen:** Voll/Pool, 2–6 Spieler, Leistung bei 6 Spielern, Sichtgröße ≤ 5 KiB.
- **Risiken:** Effekt-Überladung bei 6 Spielern; Inselparty-Regressionen.
- **Abnahme:** Voll/Pool, 2/4/6, Gegenstände, Ring-outs, Gleichstände, Wiederbeitritt, Wechsel Unity→Web; keine Block-/Angriffskonflikte bei ↓ auf Plattformen.
- **Prüfungen:** `test:rules`, `test:online`, Spuren, Build + Playwright (`match-games`, `unity-match`, `room-session`, Inselparty-Kampffall), U3; manuell 2 Handys + Bots, möglichst 6 Geräte.
- **Nutzerentscheidungen:** keine neuen.
- **DoD:** mit U3 gemergt; Konzept, Backlog, Kampfanimationen nachgeführt; `VERIFIED`.

**Umsetzungsstand U3**
- Beide Fassungen zeigen [Ladung, Auslöserichtung und Kombos](kampfanimationen.md#ladeanzeige-und-kombos). B5 behält die Richtung beim Auslösen bei. Die Regeln, Bots, Kontaktfenster und Referenzprüfsummen bleiben gleich. Die [Animationsauswahl](kampfanimationen-pilot.md#integrationshinweise-für-das-kampfsystem) stammt aus U2d. Vier eigene Choreografien bleiben zurückgestellt.
- Die Unity-Kamera lässt unter den Schadenskarten Platz für die obere Plattform, zoomt bei Rückstoß schneller heraus und trennt gleichzeitige Randhinweise. Waffen, Geschosse und Explosionen verwenden die vorhandenen Effekte.
- In der Sechserpartie kamen in einem Takt sieben Ereignisse zusammen. Die Schulterkampf-Sicht behält für 100 ms bis zu zwölf Ereignisse, danach die letzten sechs. Keine Änderungen an Nachrichtentyp, Senderate oder Sitzungen.
- `npx tsx scripts/fight-measure.ts` misst UTF-8-Bytes pro Empfänger mit 36-stelligen IDs. Bei 20 Hz gingen in den Testläufen mit zwei, vier und sechs Spielern keine Ereignisse verloren. Mit sechs Spielern blieben 506 von 506 Ereignissen im Pool und 687 von 687 im Vollspiel erhalten. Das Maximum lag bei 6.231 bzw. 6.341 Byte (Ø je 5,7 KiB). Zwei und vier Spieler blieben unter 5 KiB. Für sechs bleibt das Ziel offen, Kompression nur mit ADR und F4 in K14.
- Automatisch geprüft sind unter anderem tiefer Block und tiefer Angriff nach 150 ms auf allen drei Plattformen, Richtungswechsel beim Laden, Mehrfachtreffer sowie die TS-/C#-Spuren. Die manuelle Abnahme mit zwei Handys und Bots sowie möglichst sechs Geräten steht aus.

### K08 — Steuerungsoptionen (D-Pad, Spiegelung, Größe)

- **Ziel** – Auf jedem Handy sollen beide Kampfspiele dieselben Züge mit Joystick oder Richtungstasten auslösen. Eingaben müssen mit beiden Händen und auf kleinen Bildschirmen gut erreichbar sein.
- **Entscheidung B2** – Beide Eingabearten bleiben wählbar. Der Joystick ist Standard. Damit entfällt der geplante A/B-Entscheid über den Verbleib der Richtungstasten.
- **Umsetzung** – K05 lieferte die Eingabearten und drei Größen. K08 ergänzt die [Seitenwahl und Deckkraft](konzept.md#kampfsteuerung), neutrale Gegenrichtungen bei mehreren Fingern und das Loslassen beim Wechsel. Änderung über das Profil oder das Spielmenü gemäß B2. Die Auswahl bleibt auf dem Gerät. Der Unity-Build U3a verwendet die vorhandenen Nachrichten zwischen App und Spieler. Die Belegung von Golden Kombat bleibt bis K09/K10 bestehen.
- **Prüfung** – `scripts/fight-training-test.ts` vergleicht 540 Fälle mit den erwarteten Zugkennungen bzw. der Deckung. Zehn Aktionen aus beiden Spielen einschließlich beider Fraktionen, drei Größen, beide Eingabearten und acht Richtungen plus Neutralstellung. `test:screens` prüft die Voreinstellungen, alte Speicherstände und die Übergabe an Unity-Testspiele. Die Smartphone-Fälle in `fight-controls.spec.ts` und `fight-training.spec.ts` prüfen Lage, Richtungen und Wechsel in Web und Unity.
- **Offen** – [Gerätetest](geraetetest.md) für Erreichbarkeit, sichere Ränder, Lesbarkeit und Spielgefühl auf echten Handys.

### K09 — Golden Kombat: Migrationsmatrix und Design Freeze

- **Ziel/Motivation:** Jede Golden-Kombat-Aktion vollständig und freigegeben auf die Zielsteuerung abbilden, bevor Code geändert wird (Schlag/Tritt-Trennung, Strings, Fatalities, Super/Wurf/Ausbrecher).
- **Abhängigkeiten:** A2; Spezifikation aus K05. Kann parallel zu K06–K08 entstehen.
- **Schritte:** Inventar aus `ACT`, `MOVE_LIST`, `FATALITIES`, `GK_CMD`, `BOT_STRINGS`, Web-HUD/Move-Panel, `KombatGame.Hud.cs`; Zielabbildung je Fraktion (Anhang B); Einstufung erhalten/umgehängt/entfällt mit Begründung; Strings als A-Folgen mit Richtungswechsel; Fatality-Eingaben; Sprung/Ducken; Wurf- und Super-Platz; Ausbrecher; Versionsmischung (alte Werte bleiben gültig oder neue Werte disjunkt); Testliste je Eintrag; Darstellungslücken (Trittclips, Kontaktmarker).
- **Dateien:** Anhang B dieses Plans (Arbeitsstand); nach Freigabe gültige Regeln ins Konzept.
- **Wiederverwendung:** Konfliktprüfung über den Richtungsauflöser (zwei Moves für dieselbe Situation = Fehler).
- **Technische Anforderungen:** keine stille Funktionsstreichung.
- **Risiken:** Identitätsverlust des Duells → Spieltest mit Legacy-Option.
- **Abnahme:** jede alte Aktion erreichbar oder ausdrücklich als entfallen freigegeben; automatische Konfliktprüfung ohne Treffer; Nutzerfreigabe.
- **Prüfungen:** Konfliktprüfung als Skript; Review.
- **Stand** – Der Auftrag für K10 übernimmt die [Matrix](#anhang-b--golden-kombat) einschließlich der diagonalen Tritte, →A als Abzweigung und S für den Schattenabschluss. Die [Konfliktprüfung](../../scripts/kombat-matrix-test.ts) vergleicht beide Belegungen. Die praktische Abnahme bleibt offen.
- **DoD:** Freigabe dokumentiert; Status `VERIFIED`.

### K10 — Golden Kombat: Steuerung und Move-Daten

- **Ziel/Motivation:** Golden Kombat auf die Zielsteuerung nach K09 umstellen, ohne Regelverlust.
- **Abhängigkeiten:** K09, K03, K05; Ereignisse aus K06.
- **Schritte:** Eingabeauflösung über gemeinsamen Auflöser (Profil Duell); J-Sprung; Strings und Fatalities nach Matrix; Ausbrecher über D; Wurf- und Super-Platz; C#-Port und Generat; Bots (`BOT_STRINGS` → neue Folgen, Fatality, Ausbrecher); Web-HUD und Move-Panel aus Daten; Unity `KombatGame.Hud.cs`; Legacy-Belegung als Option bis C4; Bridge-Wertebereich (`unityWorld.ts`, heute 0–11) nur mit F6 erweitern.
- **Dateien:** `shared/matches/goldenKombat.ts`, `src/matches/games/goldenKombat.tsx`, `src/matches/unityWorld.ts` (F6), `src/unityMatch.ts`, `KombatSim.cs`, `KombatGame*.cs`, Tests, Fixtures, Konzept.
- **Wiederverwendung:** Regeln für HP, Runden, Skalierung, Block/Wurf, Super, Ausbrecher, Fatality bleiben (D10).
- **Technische Anforderungen:** Versionsmischung sicher; JSON-Neustart alter Zustände; Parität.
- **Risiken:** Bot-Qualität sinkt; Fatality unter Latenz schwerer; Spieler verwechseln alte Belegung.
- **Abnahme:** jeder K09-Eintrag per Szenario; beide Fraktionen, Runden-/Gleichstandsfälle, Wurf/Ausbrecher/Super, beide Fatalities; Bots kämpfen, blocken, setzen Fatality; TS = C#; Playwright-Fälle angepasst, nicht gelockert.
- **Prüfungen:** `test:rules`, Spuren + `dotnet`, Build + Playwright (`match-games`, `unity-match`), U4; manuell Spieltest 3 (zwei Handys).
- **Stand** – Die einheitliche Belegung ist in beiden Darstellungen, Training und Botspiel verfügbar. Die klassische Belegung bleibt im Profil. Die Spielberechnung kennzeichnet neue Duelle mit `controlsVersion: 2`. Die Eingaben wurden mit PR #126 ausgeliefert.
- **Regeländerung** – Die 53 bisherigen Golden-Kombat-Szenarien ergeben ohne das zusätzliche Zustandsfeld weiterhin dieselben Prüfsummen. Mit dem Feld wurden nur die Golden-Kombat-Prüfsummen erneuert und sechs Szenarien ergänzt. Für Super Schulterkampf bleiben sie unverändert.
- **DoD:** gemergt mit U4; Konzept, Backlog nachgeführt; `VERIFIED`.

### K11 — Golden Kombat: Darstellung und Trefferqualität

- **Ziel/Motivation:** Golden Kombat erhält das K06-Muster; die seit U2d vorhandenen Tritte und Kontaktmarken im Spiel prüfen.
- **Abhängigkeiten:** K06, K10.
- **Schritte:** Bestehende Zuordnung in `KombatMotion.cs` und `KombatGame.Views.cs` samt [offenen Posen](#darstellung-und-nachweis) prüfen, `MotionTests.cs` fortführen. Stärkeklassen, Trefferstopp und Funken abstimmen. Ansagen (Los, Runde, K.o., FINISH IT) kurz halten und außerhalb der Trefferzone anzeigen. Fatality-Szenen und Endbild bei reduzierter Bewegung beibehalten. Web gemäß B7 in 2D anpassen oder in 3D über `fightWorld.ts` darstellen.
- **Dateien:** Unity `Kombat/KombatGame.Views.cs`, Ressourcen-JSON, `src/matches/games/goldenKombat.tsx` bzw. `fightWorld.ts`, Tests.
- **Wiederverwendung:** Controller-Zustände `k_kick*`, K06-Klassen, Web-3D des Schulterkampfs.
- **Technische Anforderungen:** keine prozeduralen Ersatzposen für zentrale Angriffe; gleiche Ereignisse in Web und Unity.
- **Risiken:** Kontaktpose passt nicht zum Fenster → Marker/Frame-Daten anpassen, nicht Hitbox an Animation koppeln.
- **Abnahme:** Kontaktpose im aktiven Fenster (Test); Reduced Motion identisch; UnityGames.md ohne Widerspruch.
- **Prüfungen:** `test:rules`, Build + Playwright, U4; manuell Duell am Handy.
- **Stand** – Unity und die 2D-Ansicht (B7) nutzen die [Trefferklassen](kampfanimationen.md) aus K06. Die Ansagen stehen unter den Lebensleisten. „Los!“ erscheint in den letzten 400 ms des Rundenvorlaufs. Der Sieger sieht die Abschlussfolge mit Reichweite, der Gegner kurz „FINISH IT!“.
- **Prüfsummen** – Das optionale Feld `hit` ergänzt die vorhandenen Ereignisse. Ohne dieses Feld ergeben alle 59 Duellszenarien die bisherigen Prüfsummen. Mit dem Feld ändern sich 45 davon. Schadenswerte, Fenster und Komboregeln bleiben gleich.
- **Vertical Slice Golden Kombat** – Paket A: Eingabetoleranz und Wurf lösen mit Griff ([Anhang B](#kombos-und-eingabepuffer)), U4b. Paket B: Spezialangriffe in allen Richtungen und in der Luft (B11, Belegung in [Anhang B](#anhang-b--golden-kombat)), U4c. Vorstoß und Ausweichschritt per Doppeltipp (B12), U4d. Eigene Clips und Effekte der sechs Spezialangriffe und beider Schritte, U4e. Paket C: verstärkte Spezialangriffe (B13) und Comeback (B14), U4f. Eigene Effekte auch für die sechs ersten Spezialangriffe, U4g. Eingabeanzeige im Training (letzte Eingaben mit erkanntem Zug) und Pfeile der Komboliste, die in Web und Unity immer zum Gegner zeigen, U4h.
- **DoD:** gemergt mit U4; Doku; `VERIFIED`.

### K12 — Figuren, Animationen, Charakterprofile

- **Ziel/Motivation:** Vollständige Clip-Matrix je freigegebenem Rig; Charaktereigenschaften (D07) erst nach Spieltest-Entscheidung.
- **Abhängigkeiten:** Inventar jederzeit; Integration nach K07/K11; C2, C3, F5.
- **Schritte:** Inventar (Clip, Rig, Pfad, Länge, Kontaktmarker, Root Motion, Lizenz) aus `src/figures/combatAnimations.json` und Controllern; Lücken je Rig (Max-Rig 27 Knochen, Mili-Entwürfe nur Admin); fehlende Clips nur bei belegter Lücke über `build-fight-anims.mjs`/`build-combat-library.mjs`; Charakterprofil-Schema (Gewicht, Specials) erst nach C3; Größenbudget.
- **Dateien:** `docs/minigames/kampfanimationen.md`, Generatoren, GLBs (Web/Unity), Controller.
- **Wiederverwendung:** 42 Clips je Skelett, Figurengalerie.
- **Technische Anforderungen:** nur freigegebene Figuren; keine doppelten großen GLBs; Hitboxen nie aus Körpergröße.
- **Risiken:** Asset-Größe, Retargeting-Aufwand.
- **Abnahme:** Matrix ohne stille Idle-Ersatzposen für zentrale Angriffe; Budget eingehalten.
- **Prüfungen:** `figure-gallery.spec.ts`, Kontaktposen-Tests, Unity-Bündel.
- **Nutzerentscheidungen:** C2, C3, F5.
- **DoD:** Kampfanimationen aktualisiert; `VERIFIED`.

**Paketstand K12.** Das Inventar steht in [Kampfanimationen](kampfanimationen.md#ersatzanimationen-in-unity) und im [Pilot](kampfanimationen-pilot.md). Die Lücken ohne Waffe und ohne figurbezogene Freigabe sind als [Pilot Stufe 3](kampfanimationen-pilot.md#stufe-3-bisher-geliehene-züge) abgenommen und mit U4a im Spiel: Laufschlag, Luft-Kinnhaken, Hammerfaust (Überkopf), Fußfeger, beide Würfe und die Reaktion des Geworfenen. Die Spielpakete wachsen dadurch um 248 und 138 KB. Eigene Clips und Effekte für die sechs Spezialangriffe aus Paket B und die beiden Schritte per Doppeltipp sind als [Pilot Stufe 6](kampfanimationen-pilot.md#stufe-6-spezialangriffe-von-golden-kombat) abgenommen und mit U4e im Spiel; die Spielpakete wachsen dadurch um 253 und 164 KB. Eigene Clips für die acht Spezialangriffe mit geliehener Bewegung sind als [Pilot Stufe 8](kampfanimationen-pilot.md#stufe-8-spezialangriffe-mit-bisher-geliehener-bewegung) abgenommen und in Web und Unity im Spiel; die Spielpakete wachsen dadurch um 207 und 192 KB. Die neu inszenierten Fatalities für Schattenklan (Galgen) und Goldene Garde (Goldene Statue) sind als [Pilot Stufe 9](kampfanimationen-pilot.md#stufe-9-galgen-und-goldene-statue) abgenommen und in Web und Unity im Spiel; die Spielpakete wachsen dadurch um 127 und 130 KB. Offen: Schwerthiebe in der Luft (Vorschau braucht eine Schwert-Requisite), Charakterprofile nach C2, C3 und F5.

### K13 — Bots und Balance-Grundlage

- **Ziel/Motivation:** Bots als faire, einstellbare Gegner; reproduzierbare Balance-Kennzahlen statt Gefühl.
- **Abhängigkeiten:** K07, K10.
- **Schritte:** Schwierigkeitsparameter (Reaktionszeit, Fehlerrate, Abwehrquote, Kombolänge, Rückkehrqualität), weiterhin nur öffentliche Sicht; Kennzahlen-Skript über gesäte Bot-Partien (Move-Verteilung, Zeit bis K.o., Kombolängen, Kantentode, Fraktionsquoten, Suche nach Endlosketten); Spieltest-Protokoll; Änderungen klein und einzeln.
- **Dateien:** beide Module + Ports, `scripts/fight-balance.ts` (neu).
- **Wiederverwendung:** `botMatchInput`, Szenario-Harness.
- **Technische Anforderungen:** Bots ignorieren nie Stun/Abklingzeiten; keine privaten Eingaben.
- **Risiken:** Balance nur nach Bot-Quoten → immer mit Menschen gegenprüfen.
- **Abnahme:** Bots kämpfen, verteidigen, kehren zurück; kein Dauerblock/Spam; Kennzahlen reproduzierbar.
- **Prüfungen:** `test:rules`, Spuren, Spieltests.
- **Nutzerentscheidungen:** C1, C5, C7.
- **DoD:** Konzept (Bots) aktualisiert; `VERIFIED`.

### K14 — Netz- und Fehlerrobustheit

- **Ziel/Motivation:** Online-Qualität belegen: Latenz, Verlust, Wiederbeitritt, Darstellungswechsel, Versionsmischung, Datenmenge.
- **Abhängigkeiten:** K01; K07/K10 für den Endstand.
- **Schritte:** Harness-Matrix (0/50/100/150/250 ms, Jitter 0–50 ms, Verlust 0/1/3 % auf dem unzuverlässigen Kanal); Wiederbeitritt (`room-session.spec.ts`), Handy-Hosting (`nearby.spec.ts`), Unity→Web während der Partie, gemischte Darstellungen; älterer Client im Raum; Sichtgröße und Ereignisverlust bei 6 Spielern; Web-Vorhersage mit demselben TS-Modul (für Golden Kombat umgesetzt, [Golden Kombat im Web](kampfanimationen.md#golden-kombat-im-web); Schulterkampf offen); Protokoll-/`roomCore`-Änderungen (Ereignisse sofort senden, Kompression, Befehlsliste, Versionsprüfung) nur per ADR mit F4.
- **Dateien:** Harness, Playwright-Specs, ggf. `src/matches/*`; geschützte Dateien nur mit F4.
- **Wiederverwendung:** Unity-Vorhersage als Vorbild, `usedA/B/N`-Bestätigung.
- **Technische Anforderungen:** gleiches Ergebnis auf allen Geräten; Sicherheitsprüfungen nicht lockern.
- **Risiken:** Grenzen ohne Rollback-Netcode → Erwartungen dokumentieren.
- **Abnahme:** keine Geister-/Doppelaktionen; kein hängendes Laden/Blocken; Wiederbeitritt und Wechsel behalten den Zustand; Budgets eingehalten.
- **Prüfungen:** `test:online`, Harness, Playwright `room-session`, `nearby`, `unity-match`; Geräte.
- **Nutzerentscheidungen:** F4 nur bei Bedarf; C10.
- **DoD:** Ergebnisse im Gerätetest/UnityGames.md; `VERIFIED`.

### K15 — Geräte, Leistung, Spieltest-Abnahme

- **Ziel/Motivation:** Belege auf echten Handys; Balance-Iteration mit Freunden.
- **Abhängigkeiten:** K07–K14 (teilweise parallel).
- **Schritte:** Gerätematrix (Android/iPhone, klein/groß), 2 und 6 Kämpfer, Web und Unity, Bildrate/Frame-Zeit, Eingabe→Bild (Video), Autoritätstakt auf dem Host-Handy, Laden und Buildgröße, 10–15-min-Dauertest; Spieltest (Aufgaben ohne Anleitung, Kombo-Aufgabe); kleine Balance-Schritte.
- **Dateien:** `docs/minigames/geraetetest.md`, Konzept.
- **Wiederverwendung:** `?messung`, Gerätetest-Protokoll.
- **Technische Anforderungen:** Ziele aus Abschnitt 6.2.
- **Risiken:** Geräte fehlen → offen ausweisen.
- **Abnahme:** Ziele belegt oder als Blocker dokumentiert.
- **Prüfungen:** manuell; Protokoll.
- **Nutzerentscheidungen:** C-Fragen nach Ergebnis.
- **DoD:** Protokoll vollständig; `VERIFIED`.

### K16 — Umstellung, Doku, Aufräumen

- **Ziel/Motivation:** Kontrollierter Wechsel der Standards; Altpfade erst nach Freigabe entfernen.
- **Abhängigkeiten:** K15, C4, Nutzerfreigabe.
- **Schritte:** Standardsteuerung setzen; Legacy-Layout entfernen; Rückweg = Revert-PR; Skill `documentation-audit`; Konzept, UnityGames.md, Kampfanimationen, Backlog, ggf. `designregeln.md` (Freigabe); Plan-Status abschließen; kein Merge während eines Spielabends.
- **Dateien:** Doku, Altpfade.
- **Wiederverwendung:** –
- **Technische Anforderungen:** CI grün, Parität grün.
- **Risiken:** Verlust alter Funktionen → nur freigegeben.
- **Abnahme:** keine kritischen Regressionen; Geräte-/Spieltests ehrlich ausgewiesen; Freigabe.
- **Prüfungen:** volle schnelle CI, Kampf-Playwright, Parität, Gerätetest.
- **Nutzerentscheidungen:** C4, Merge-Freigabe.
- **DoD:** Plan auf `VERIFIED`, Doku-Audit ohne offene Widersprüche.

## 5. Entscheidungen und Rückfragen

### 5.1 Zwingend vor der Implementierung

Alle sechs Punkte sind entschieden; jeweils wurde die Empfehlung übernommen.

**A1 – PR #106 (Solo offline, Web-Standard, GLB-Pfade)**
- *V1 zuerst fertigstellen und mergen:* + keine Dauerkonflikte in `shared/party.ts`, GLB-Pfaden und Doku; Offline-Solo verfügbar. − Wartezeit, der Branch-Besitzer muss Konflikte lösen.
- *V2 schließen/zurückstellen:* + Kampfplan startet sofort. − Offline-Solo fehlt; späterer Rebase größer.
- *V3 parallel weiterführen:* − Konflikte in fast jedem Paket, unklare Baseline.
- **Entschieden: V1, umgesetzt:** #106 ist mit gelösten Konflikten in `main` (`43a8424`).

**A2 – Grundsatz Golden-Kombat-Steuerung**
- *V1 Duell-Layout bleibt (Schlag, Tritt, Block, Spezial, Super, Wurf), nur gemeinsame Eingabeschicht:* + kaum Risiko, Strings/Fatalities unverändert. − zwei Bedienkonzepte, D02/D13 für Golden Kombat verfehlt, Einstieg bleibt schwer.
- *V2 Vier Haupttasten + zwei zustandsabhängige Plätze (Wurf, Super):* Tritte über Richtungen, Ausbrecher über D in Trefferstarre, Strings als A-Folgen, Sprung über J. + eine Steuerung für beide Spiele, Kontext eindeutig, weniger Tasten. − Strings, Move-Liste, Bots und Tests neu; Schlag/Tritt als getrennte Tasten entfällt.
- *V3 Vier Haupttasten + eine X-Taste für Wurf/Super/Ausbrecher:* + am einfachsten. − mehrdeutig (Wurf oder Super bei voller Leiste in Reichweite), Taste wechselt Bedeutung.
- **Entschieden: V2**, Legacy-Layout als Option bis zum Spieltest (C4); Sprung nur über J, damit ↑ + A zuverlässig der Aufwärtshaken bleibt (Stick hoch allein ohne Aktion). Details in K09 (Anhang B).

**A3 – Regel für gleichzeitige Treffer**
- *V1 echter Trade:* beide Treffer gelten gleichzeitig. + einfach, symmetrisch, genretypisch. − Doppel-K.o. braucht Regel.
- *V2 stärkerer Treffer gewinnt, gleich stark = Trade:* + belohnt schwere Angriffe. − weniger durchschaubar.
- *V3 Klirren (beide prallen ab, kein Schaden) bei Nahkampf-Gleichstand:* + lesbar, wie Projektil-Zusammenstoß. − neue Effekte, kann Spam belohnen.
- **Entschieden: V1** in beiden Spielen; Doppel-K.o.: Schulterkampf beide verlieren ein Leben (gleichzeitiges Ausscheiden über die vorhandene Gleichstandsregel), Golden Kombat Runde ohne Sieger nach vorhandener Unentschieden-Logik. Der Projektil-Zusammenstoß bleibt.

**A4 – Parität in der CI**
- *V1 `dotnet`-Job in `ci.yml`, nur bei Änderungen an Kampfregeln/C# (Pfadfilter):* + Drift fällt sofort auf. − Workflow-Freigabe (F2), zusätzliche Actions-Minuten je betroffenem PR (geschätzt ≈ 1–2 min, nicht gemessen).
- *V2 Pflicht lokal, Nachweis im PR:* + keine CI-Änderung. − hängt an Disziplin und `dotnet` in der Sitzung.
- *V3 Generator-/Datenprüfung in `test:rules` (ohne `dotnet`) + V2:* + fängt Datendrift ohne Workflow-Änderung. − Logikdrift bleibt lokal.
- **Entschieden: V3 sofort, V1 erst nach Freigabe F2.**

**A5 – Rollen von Unity und Web**
- *V1 Unity führt beim Spielgefühl, Web funktionsgleich mit einfacher Umsetzung:* + Aufwand gebündelt, Unity hat Vorhersage und 3D. − Web (Standard für Solo offline) wirkt schwächer; jede Iteration braucht eine Unity-Sitzung.
- *V2 gleichwertig:* + überall gleiches Erlebnis. − doppelter Aufwand für jedes Detail.
- *V3 Hybrid:* Regeln, Ereignisse und Feel-Daten gemeinsam; Eingabe/HUD zuerst im Web iterieren (schnell, testbar ohne Unity-Sitzung), 3D-Trefferqualität in Unity in Bündeln; Web erhält dieselben Ereignisse mit einfacher Umsetzung; Web-Vorhersage optional nach Messung (K14).
- **Entschieden: V3.**

**A6 – Unity-Arbeitsweise**
- *V1 Bündel U1–U4 an Meilensteinen, Regeländerungen erst mit passendem Build mergen:* + wenige Sitzungen/Anmeldungen, wenige 15-MiB-Builds im Repo. − Regeländerungen warten.
- *V2 Unity nach jedem Paket:* + sofort konsistent. − viele Sitzungen, Repo wächst schnell.
- *V3 Regeln ohne Unity-Build mergen:* − falsche Unity-Vorhersage online, Unity-Test mit alten Regeln.
- **Entschieden: V1**; je Bündel ist die Person für den Unity-Anmeldelink (≈ 10 min gültig) erreichbar.

### 5.2 Während der Prototypentwicklung

| ID | Frage | Varianten | Empfehlung |
|---|---|---|---|
| B1 | Stickart (K05) | schwebend wie Unity / fest wie Web | **entschieden:** schwebend in der linken unteren Fläche, Ruheposition sichtbar am Rand |
| B2 | D-Pad weiterführen (K08) | behalten als Option / verwerfen | **entschieden:** Joystick oder Richtungstasten nach Wahl der Person (Profil, Spielmenü); Joystick ist Standard |
| B3 | Online-Trefferrückmeldung (K06) | nur autoritativ / vorhergesagter Kontaktfunke für eigene Angriffe | Funke + Schwung vorhergesagt, Schaden/Ton/K.o. autoritativ – nach Messung; bis dahin nur autoritativ (K06) |
| B4 | Trefferstopp (K06) | nur Darstellung / mechanisch in den Regeln (synchron, verlängert Kombofenster) | **entschieden:** nur Darstellung (Empfehlung übernommen); mechanisch erst, wenn der Spieltest Treffer-Bestätigung als zu schwer zeigt |
| B5 | Laderichtung Spezial (K07) | beim Loslassen (heute) / beim Drücken | heute beibehalten, Richtung anzeigen |
| B6 | Golden-Kombat-Matrix (K09) | Anhang B | als Grundlage für K10 übernommen, Spieltest offen |
| B7 | Golden-Kombat-Web (K11) | 2D behalten / 3D über `fightWorld.ts` | Entschieden für 2D mit verbesserten Trefferposen und Ansagen. Unity bleibt die 3D-Standardansicht. |
| B8 | Lage der Plätze X/Ulti (K05/K10) | Daumenbogen-Varianten | nach Handytest |
| B9 | Angriffsbelegung Super Schulterkampf (K05) | A: Faust zuerst, Richtung wählt den Abschluss / B: Tritt nur im Stand / C: eigene Tritttaste | **entschieden: A.** Seitlich und im Laufen Schlag mit Schritt statt Frontkick; im Kettenfenster ↑ Kinnhaken, ↓ tiefer Kick, seitlich nach der Geraden Frontkick; hoher Kick nur im Schrägbereich 35°–55°. Kombos bleiben im Schulterkampf einfach; die Tiefe gehört zu Golden Kombat, das ebenfalls ohne Tritttaste auskommt (Anhang B). Stand: [Kampfanimationen](kampfanimationen.md#steuerung-ohne-gegenstand) |
| B10 | Kampf-Pilot Stufe 1 und 2 übernehmen (K07/K12) | übernehmen / einzeln nachbessern | **entschieden:** als abgenommen übernehmen, Nacharbeit einzelner Clips danach möglich; eigener Unity-Build nach U2c |
| B11 | Spezialangriffe Golden Kombat in alle Richtungen (K11) | eigene Belegung nach Vorbild gängiger Kampfspiele / nur drei Richtungen | **entschieden:** neutral Geschoss, → Kombo-Eröffner (Goldbann bzw. Schattenkette), ← und ↓ wie bisher, ↑ Goldstatue bzw. Schattenfontäne, in der Luft Goldsturz bzw. Schattensprung; schräg zählt die nähere Hauptrichtung. Vorerst Ersatzclips, eigene Animationen offen |
| B12 | Vorstoß und Ausweichen Golden Kombat (K11) | Doppeltipp zur Seite / eigene Taste / Block + Richtung wie in Super Schulterkampf | **entschieden:** Doppeltipp in Bewegungsrichtung, für Joystick und Richtungstasten. Super Schulterkampf behält Rolle und Luftausweichen auf Block + Richtung |
| B13 | Verstärkte Spezialangriffe Golden Kombat (K11) | Block + Spezial für ein Drittel der Leiste / eigene Taste / nur bei voller Leiste | **entschieden:** Block halten und Spezial, alle zwölf Angriffe, ein Drittel der Leiste. Block kurz davor loszulassen genügt, damit ein Daumen reicht. Schaden und Preis im Spieltest prüfen |
| B14 | Leiste und Comeback Golden Kombat (K11) | Leiste lädt bei allem / nur bei eigenen guten Aktionen | **entschieden:** nur Treffen, Blocken und Ausweichen laden die Leiste; unter 30 % Energie anderthalbmal so schnell. Eine Ulti ohne volle Leiste war zu stark |
| B15 | Fassung der 17 Clips mit Codex-Variante (U2d) | Pilot / Codex-Variante, je Clip wählbar | Im Spiel ist die Codex-Variante ausgewählt, soweit [Stufe 5](kampfanimationen-pilot.md#stufe-5-haltung-schläge-und-würfe-des-spiels) den Clip nicht ersetzt (`GAME` in `combat-pilot5-poses.mjs`); eine Spielfreigabe ist nicht dokumentiert. Im Spieltest bestätigen, dazu im Kampf-Pilot unter **Fassung → Daneben zeigen** vergleichen; ein Wechsel einzelner Clips braucht einen neuen Unity-Build |

### 5.3 Später anhand von Spieltests

C1 Balance (Schaden, Rückstoß, Frame-Daten, Schild/Ausweichen) · C2 Fraktionen vs. Figuren mit Profil („Figuren statt Fraktionskostümen“) · C3 Charakter-Archetypen und welche Figuren eigene Specials erhalten · C4 Standardsteuerung und Abschaltung des Legacy-Layouts · C5 Bot-Schwierigkeit und Standard · C6 Kamera/HUD-Dichte bei 6 Spielern · C7 Kombo-Skalierung, Jonglier-Grenzen, Ausbrecher-Kosten · C8 öffentlicher Übungsmodus · C9 Puffer- und Cancel-Fenster · C10 Ausgleich des Host-Vorteils im Handy-Hosting (z. B. Eingabeverzögerung für den Host), nur bei Bedarf.

### 5.4 Durch den Agenten entscheidbar (im PR begründen)

Datei- und Modulstruktur, Szenario- und Digestformat, Generatorformat, Overlay-Gestaltung, Startwerte Totzone/Hysterese/Überblendung innerhalb der genannten Bereiche, Reihenfolge gleichzeitiger Drücke (mit Test), Ankunftszeit-Platzierung (K02, nach Messung), Ereignisform innerhalb von F1, Pooling, Testaufteilung, Doku-Ort gemäß Zuständigkeit, Entfernen toten Codes nach bestandener Parität.

### 5.5 Freigaben für geschützte Bereiche

| ID | Was | Wann | Status |
|---|---|---|---|
| F1 | Additive, optionale Felder im Match-Zustand der Kampfspiele (Ereignisse: Angreifer, Ziel, Move, Kontaktpunkt, Stärke; Trainingsoption) – Inhalt von `party:match`, kein neuer Nachrichtentyp | vor K04/K06 | erteilt |
| F2 | `.github/workflows/ci.yml`: `dotnet`-Paritätsjob mit Pfadfilter | K01 (A4) | erteilt |
| F3 | `designregeln.md`: Golden Kombat als Querformat-Ausnahme nachtragen | K00 | erteilt, umgesetzt |
| F4 | Protokoll/`roomCore`/Sitzung (z. B. Ereignisse sofort senden, Befehlsliste je Paket, Versionsprüfung) – nur per ADR | bei Bedarf, K14 | offen |
| F5 | Figurenfreigabe für figurbezogene Specials/Clips | K12 | offen |
| F6 | Unity-Bridge: Befehlswerte außerhalb 0–11 für Golden Kombat | K10 bei Bedarf | nicht benötigt, K10 verwendet 5 und 6 |

Eine erteilte Freigabe deckt genau den beschriebenen Umfang; was darüber hinausgeht, braucht eine neue Freigabe.

Keine neuen Abhängigkeiten geplant (D12).

## 6. Prüf- und Abnahmesystem

### 6.1 Prüfungen je Änderungsart

| Änderung | Pflicht |
|---|---|
| Regeln, Daten, Bots | `npm run test:rules` (inkl. Digests, Datenprüfung, Generator `--check`); Spuren + `dotnet` beider Spiele |
| Client-Senden, Raum | `npm run test:online`; Netz-Harness; bei Sitzung `room-session.spec.ts`, Handy-Host `nearby.spec.ts` |
| Web-Ansicht/Bedienung | `npm run build`, `npm run test:screens`, `npm run test:browser -- tests/browser/match-games.spec.ts -g "<Spiel>"` |
| Unity | Bündel: Kompilierung, Build gemäß UnityGames.md, `unity-match.spec.ts`-Kampffälle, Testansicht am Handy |
| Inselparty-Pool | Inselparty-Kampffall über `toArenaMini`/`participate` |
| Darstellung | Reduced Motion mit identischem Zustand, Ton aus, Querformat-Drehung, Safe Areas |

Ausführliche Browser-CI nur auf ausdrücklichen Wunsch; sonst betroffene Fälle lokal.

### 6.2 Zielwerte (Arbeitshypothesen, in K00/K15 kalibrieren)

| Kennzahl | Ziel | Baseline/Quelle |
|---|---|---|
| Bildrate, Frame-Zeit, Rundlauf | gemäß [Gerätetest](geraetetest.md) (≥ 50 FPS, P95 ≤ 25 ms, RTT ≤ 150 ms) | Protokoll leer |
| Eingabe → sichtbarer Schwung | Median ≤ 50 ms, P95 ≤ 100 ms | offen (Geräte-Baseline zurückgestellt) |
| Autorität je 50-ms-Takt | Container P95 ≤ 2 ms bei 6 Spielern; Host-Handy P95 ≤ 10 ms | P95 0,97–1,43 ms Container (4 Läufe) |
| Sicht je Gerät und Takt | Schulterkampf 6 Spieler ≤ 5 KiB, Golden Kombat ≤ 2 KiB | 4,2 / 1,5 KiB |
| Unity-Build | + ≤ 0,5 MiB je Bündel ohne Freigabe | ≈ 15,2 MiB |
| Parität | 100 % diskret, Toleranzen unverändert | bestanden (Bot-Spuren) |
| Fairness | Ergebnis unabhängig von der Spielerreihenfolge in allen Szenarien | BF1 behoben ([K02](#k02--fairness-und-eingabetransport)) |
| Befehle | kein verfälschter Wert; Verlust nur verzögert | BF2 behoben ([K02](#k02--fairness-und-eingabetransport)) |
| Eingabequalität | ≥ 95 % gewollte Richtungsaktionen in der Übungsfolge, Stick und D-Pad getrennt | – |

Jede Messung nennt Gerät, Build, Darstellung, Spielerzahl, Stichprobe und Methode. Fehlender Zugang wird als offen ausgewiesen, nie als bestanden.

## 7. Risiken (priorisiert)

| Rang | Risiko | W | A | Frühindikator | Gegenmaßnahme | Paket |
|---|---|---|---|---|---|---|
| 1 | TS/C# driften (Tabellen doppelt, Parität nicht in CI, nur Bot-Spuren) | hoch | hoch | Korrekturen der Unity-Vorhersage, Spuren-Fehler | Szenario-Parität, Generator, CI-Job, Kopplungsregel | K01, K03, A4 |
| 2 | Golden-Kombat-Umstellung verliert Funktionen/Identität; ältere Clients senden alte Belegung | mittel–hoch | hoch | Matrix-Lücken, Bot-Fehlverhalten | Matrix mit Freigabe, disjunkte Werte, Legacy-Option, Tests je Eintrag | K09, K10 |
| 3 | Unity-Engpass: Sitzungen mit Anmeldung, 15-MiB-Builds, veraltete Builds | hoch | mittel–hoch | Regel-PRs warten, Repo-Größe | Bündel U1–U4, Web-first-Iteration | A6, D18 |
| 4 | Online-Timing (50-ms-Takt, Zusammenlegen, Verwerfen < 25 ms, unzuverlässiger Kanal, späte Rückmeldung) begrenzt „präzises Timing“ | hoch | mittel–hoch | Spieler melden „verschluckte“ Eingaben | K02, Harness, Messung; Grenzen ohne Rollback dokumentieren | K02, K14 |
| 5 | Keine Gerätedaten → Layout/Feel nach Emulator entschieden | hoch | mittel | leeres Protokoll | Geräte-Baseline aus K00 nachholen, spätestens vor Spieltest 1 (M2); Spieltests je Meilenstein | K06, K15 |
| 6 | Fairness-Korrektur ändert Spielgefühl/Balance | mittel | mittel | mehr Doppeltreffer | Charakterisierung, Regel im Konzept, Spieltest | K02 |
| 7 | Gemeinsamer Kern wird überkomplex | mittel | mittel | Bausteine mit Sonderfällen je Modul | nur Bestandsverhalten, keine Engine, YAGNI | K03 |
| 8 | Datenmenge: Handy-Host mit 6 Spielern ≈ 425 KiB/s Upload, neue Felder kommen hinzu | mittel | mittel | Sicht > 5 KiB, Ruckler am Host | Budget je PR messen, Kompression/Delta nur per F4 | K06, K14 |
| 9 | Parallelarbeit kollidiert (parallele PRs, gemeinsame Einstiegsdateien) | mittel | mittel | Merge-Konflikte | kleine PRs, `origin/main` früh einmischen | alle |
| 10 | Neue Zustandsfelder brechen Prüfpunkt/Neustart laufender Partien | niedrig–mittel | mittel | JSON-Neustart-Test rot | Standardwerte für fehlende Felder, Neustart-Tests | K02–K10 |
| 11 | Clip-/Rig-Lücken, Kontaktpose passt nicht | mittel | niedrig–mittel | Idle-Ersatzposen | Clip-Matrix, Kontakt-Tests | K11, K12 |
| 12 | Ereignisse gehen bei 6 Spielern verloren (Puffer 12, Sicht 6) | niedrig–mittel | niedrig–mittel | fehlende Töne/Effekte | Messung, Puffer im Rahmenwerk anpassen | K07 |
| 13 | Effekte stören Reduced Motion oder Leistung | niedrig | mittel | Frame-Spitzen | Pooling, Reduced-Motion-Tests | K06 |
| 14 | Mehr CI-Minuten | niedrig | niedrig | Laufzeit | Pfadfilter | A4 |
| 15 | Host-Vorteil im Handy-Hosting | hoch (strukturell) | niedrig–mittel | Duell-Ergebnisse | dokumentieren, ggf. C10 | K14 |
| 16 | Die Kampf-Animationspakete liegen im PWA-Vorabspeicher (23,4 MiB gesamt, davon 7,5 MiB Kampfpakete); jede Clip-Änderung lädt beim App-Update 1,2–3,2 MB je Paket neu; über 3,5 MiB (`vite.config.ts`) passt eine Datei nicht mehr in den Offline-Cache | hoch | niedrig | lange App-Updates | Clip-Änderungen je Bündel sammeln, Paketgröße je PR messen | K06, K11, K12 |

## 8. Empfohlene Reihenfolge

| Meilenstein | Pakete | Unity | Ergebnis | Richtwert |
|---|---|---|---|---|
| M0 Klärung | K00 | – | Entscheidungen, Baseline, Geräte-Baseline | 1 Sitzung + Gerätetermin |
| M1 Fundament | K01 → K02, K03 | U1 | faire Trades, sichere Befehle, eine Datenquelle | 4–6 Sitzungen |
| M2 Gefühl Schulterkampf | K04 → K05 → K06 | U2a, U2b, U2c | Training, neue Eingabeschicht, Vertical Slice; **Spieltest 1** | 4–6 Sitzungen |
| M3 Schulterkampf fertig | K07, K08 (parallel) | U3, U3a | vollständiges Spiel, Steuerungswahl gemäß B2, **Spieltest 2** | 3–5 Sitzungen |
| M4 Golden Kombat | K09 (ab M2 parallel) → K10 → K11 | U4 | neue Duellsteuerung, Trefferqualität, **Spieltest 3** | 5–7 Sitzungen |
| M5 Breite und Abnahme | K12, K13, K14, K15 → K16 | bei Bedarf | Figuren, Bots, Netz, Geräte, Umstellung | 6–9 Sitzungen |

- Parallel möglich: K09 (Entwurf und Prüfskript) ab M2; Clip-Inventar aus K12 jederzeit; Harness-Messungen aus K14 ab K01.
- Kritischer Pfad: K00 → K01 → K02 → K03 → K05 → K06 → K07; Golden Kombat hängt zusätzlich an A2/K09.
- Unity-Bündel: **U1** = K02 + K03 (gebaut), **U2a** = K05-Steuerung (gebaut), **U2b** = K06 (Trefferklassen, Trefferstopp, Effekte; gebaut), **U2c** = Richtungsauflöser und Angriffsbelegung B9 aus K05 + Trefferbild in Unity aus K04, **U2d** = beide Stufen des Kampfpiloten (gebaut), **U3** = K07 (gebaut), **U3a** = K08 (gebaut), **U4** = K10 + K11. Weitere Clips gehören zu K12.
- Kein Merge während eines Spielabends; nach jedem Meilenstein Kurzbericht und Statusupdate.

## 9. Arbeitsprotokoll für Agenten

1. **Start:** `origin/main` holen, Statustabelle lesen, nächstes freies Paket mit erfüllten Abhängigkeiten und Freigaben wählen; geänderte Nutzerentscheidungen oder Repo-Stände gegen den Plan prüfen, Konflikte melden.
2. **Branch:** `claude/<thema>` bzw. `codex/<thema>` vom aktuellen `origin/main`; getrennte Worktrees bei parallelen Sitzungen; nie fremde Branches umschreiben.
3. **Ablauf:** betroffene Dateien lesen → Charakterisierung/Digests → Änderung TS + C# → Generator/Tests → Diff prüfen → Doku im zuständigen Dokument → Statuszeile hier.
4. **Unity:** C#-Quellen dürfen ohne Unity geändert und per `dotnet` geprüft werden; Merge von Regeländerungen erst im Bündel mit Build (Kopplungsregel).
5. **Stopp:** vor geschützten Änderungen ohne Freigabe, vor Nutzerentscheidungen; dann unabhängige freigegebene Arbeit fortsetzen.
6. **Übergabe:** Ziel/Ergebnis, Branch/Commit/PR, geänderte Dateien, Prüfungen mit Ergebnis (ausgeführt/nicht ausgeführt), Messwerte, offene Punkte, nötige Entscheidung, nächstes Paket. Keine erfundenen Tests, keine angeblich laufende Hintergrundarbeit.

**Startauftrag für die nächste Sitzung (nach Freigabe):**

```text
Lies AGENTS.md, UnityGames.md, docs/minigames/kampfsystem-plan.md und
docs/minigames/kampfsystem-audit.md vollständig. Arbeite das nächste freie Paket der
Statustabelle ab (zuerst K00), beachte die dort eingetragenen Entscheidungen und
Freigaben, ändere TS und C# gemeinsam, halte die Kopplungsregel für Unity ein und
aktualisiere am Ende die Statuszeile mit Nachweisen. Geschützte Bereiche nur mit
eingetragener Freigabe; bei offenen Entscheidungen stoppen und berichten.
```

## Anhang A – Änderungen gegenüber v0.1

| Bereich | v0.1 | v0.2 | Grund |
|---|---|---|---|
| Ausgangslage | Teilinspektion | vollständige Ist-Analyse mit Messungen und Testläufen | Auftrag P00 vorgezogen |
| Neue Pakete | – | K02 Fairness/Transport | belegte Fehler BF1–BF3 betreffen beide Spiele sofort |
| Paketschnitt | P01 Design Freeze für alles | Schulterkampf-Spezifikation in K05; Golden-Kombat-Matrix als eigenes K09 | Schulterkampf ist schon fast Zielsteuerung |
| Combat Core (P03) | gemeinsame Funktionen, Schema, Contracts, Profile | Generator TS→C# + kleine Bausteine, keine Engine | größter Hebel ist Datendrift; Überkomplexität vermeiden |
| Playground (P04) | eigene Dev-Arena | Trainingsmodus im bestehenden Spiel über Entwicklerwege | keine dritte Simulation |
| Vertical Slice (P05) | beide Regelprofile im Playground | im echten Schulterkampf, Web + Unity | weniger Doppelarbeit |
| P06 Movefamilien | eigenes Paket | in K07 (Schulterkampf) und K10 (Golden Kombat) | Familien hängen am Spiel |
| Bots (P11) | spät | Bots wandern mit jeder Belegungsänderung; K13 nur Schwierigkeit/Balance | Pool-Spiele brauchen jederzeit Bots |
| Netz (P12) | spät | Harness in K01, Korrekturen in K02, Abnahme K14 | Fehler früh belegt |
| Geräte (P13) | spät | Baseline in K00, Spieltests je Meilenstein | Entscheidungen brauchen Daten |
| Eingabevertrag | neues semantisches Frame-/Eventmodell | `MatchInput` bleibt (D15), Sendelogik korrigiert | keine Protokolländerung nötig; Versionsmischung |
| Parität | Traces erweitern | Szenario-Parität, Generator-Check in `test:rules`, CI-Job zur Freigabe | Parität lief nur lokal und nur mit Bots |
| Unity | nicht berücksichtigt | Bündel U1–U4, Kopplungsregel | Unity braucht Sitzung mit Anmeldung, Build ≈ 15 MiB |
| Zielwerte | 60 FPS, P95 ≤ 33 ms, Host-Takt ≤ 15 ms | Zielwerte des Gerätetests; Host-Takt nach Messung enger; Datenbudget neu | eine Quelle; Autorität gemessen unkritisch, Datenmenge relevanter |
| Neue Anforderungen | – | Versionsmischung, Prüfpunkt/Neustart, Ereignisanreicherung, Host-Vorteil, Golden Kombat quer in Designregeln | im Audit gefunden |
| Entscheidungen | E1–E4 | A1–A6, B1–B8, C1–C10, Agent-Liste, Freigaben F1–F6 | Vorgabe des Auftrags |
| Beibehalten | Leitplanken, Statuswerte, Charakterisierung zuerst, SK vor GK, kein Big Bang, keine Haptik/Zeitlupe | unverändert | bewährt |

## Anhang B – Golden Kombat

**K09/K10 · Belegung B6.** Die vier Haupttasten aus A2 decken zusammen mit Wurf und Ulti alle Aktionen und Kettenübergänge ab. Die [Spielregeln](konzept.md#kampfsteuerung) behalten die bisherigen Zeiten. Die klassische Belegung mit separater Tritttaste bleibt bis zum Spieltest C4 wählbar.

### Belegung im Duell

**A** Angriff, **S** Spezial, **J** Sprung, **D** Deckung. Die Faust in der Ecke wird zu A, die bisherige Tritttaste zu J. S liegt diagonal, D darüber. **X** wirft am seitlichen Rand, **Ulti** bleibt am unteren Rand. Beide Plätze bleiben auch bei voller Leiste und in Griffweite getrennt. Seitenwahl spiegelt nur die Positionen. „Kombos“ und die Trainingshilfe zeigen die aktive Belegung, die Finisher-Hilfe zusätzlich Abstand und Eingabefortschritt.

Alle Pfeile gelten aus Sicht des Kämpfers. **→** heißt zum Gegner, **←** von ihm weg. Auf der anderen Seite kehren sich die horizontalen Pfeile um. Ein Pfeil direkt vor einer Taste bedeutet gleichzeitig. In der Starttabelle sind mehrere Einträge pro Feld **Alternativen**, in den Kombos und Abschlussfolgen werden die Eingaben **nacheinander** ausgeführt. **F** und **T** bezeichnen nur die bisherige Faust- und Tritttaste.

| Slot | Bisher | V2 | Garde | Schatten | Flammen | Prüfziel je Fraktion |
|---|---|---|---|---|---|---|
| S1 | F | A | gS1 | sS1 | fS1 | Neutraler Kettenstart |
| T1 | T | ↘A | gT1 | sT1 | fT1 | Direkter mittlerer Tritt, kein Duckangriff |
| FS | →F | →A | gFS | sFS | fFS | Vorwärtsschlag, bei der Garde Überkopf |
| FT | →T | ↗A | gFT | sFT | fFT | Vorwärtstritt, beim Klan Überkopf |
| BS | ←F | ←A | gBS | sBS | fBS | Rückwärtsschlag beider Fraktionen |
| BT | ←T | ↖A | gBT | sBT | fBT | Rückwärtstritt, beim Klan Start der Nachtsichel |
| DS | ↓F | ↑A | gDS | sDS | fDS | Aufwärtshaken, Gegner fliegt hoch, eigener Kämpfer springt nicht |
| DT | ↓T | ↓A ↙A | gDT | sDT | fDT | Tief, Fußfeger der Garde bzw. Schienbeintritt des Klans |
| JS | Luft F | A →A ←A ↑A ↗A ↖A | gJS | sJS | fJS | Sprungschlag, auch bei weiter gehaltenem Vorwärtsstick |
| JT | Luft T | ↓A ↘A ↙A | gJT | sJT | fJT | Sprungtritt, zweiter Luftangriff gesperrt |
| Shot | Spezial | S | gTaler | sKlinge | fBall | Goldtaler, Schattenklinge bzw. Feuerball, maximal ein eigenes Geschoss |
| Fwd | →Spezial | →S | gBann | sKette | fGift | Goldbann hält fest, Schattenkette zieht heran, Giftwolke wirft um und benebelt; alle eröffnen eine Kombo |
| Down | ↓Spezial | ↓S | gSturz | sSchritt | fSprung | Kronensturz bzw. Schattenschritt oder Glutsprung hinter den Gegner |
| Back | ←Spezial | ←S | gSchild | sRutsch | fPuls | Goldschild, Sichelrutsch bzw. Sonnenpuls |
| Up | ↑Spezial | ↑S | gStatue | sFontaene | fHaken | Goldstatue fängt Geschosse und hält fest bzw. Schattenfontäne unter dem Gegner nach Vorwarnung oder Flammenhaken nach oben |
| Air | Luft Spezial | S →S ←S ↑S | gDive | sPort | fDive | Goldsturz schräg nach unten bzw. Schattensprung über den Gegner; ersetzt den Sprungangriff |
| AirDown | Luft ↓Spezial | ↓S | gMeteor | sMond | fMeteor | Meteorhammer und Meteorschlag: ein schwerer Überkopfschlag 500 ms nach dem Druck; Sichelmond: nach 400 ms Überkopf, danach tiefe Klingen zu beiden Seiten |
| Throw | Wurf | X | gThrow | sThrow | fThrow | Wurf durch Deckung, Garde nach hinten, Klan und Flammenteufel nach vorn |
| Super | Ulti | Ulti →Ulti ←Ulti ↓Ulti ↑Ulti | gSuper | sSuper | fSuper | Eröffnungsschlag, der die [Ulti](konzept.md#ultis-in-golden-kombat) der Fraktion auslöst; nur bei voller Leiste, in jede Richtung derselbe |
| Dash | – | →→ | gDash | sDash | fDash | Zweimal tippen; ab 150 bzw. 120 ms in Angriff, Spezial, Wurf oder Block |
| Evade | – | ←← | gEvade | sEvade | fEvade | Zweimal tippen; 150 bzw. 170 ms unverwundbar |

**Warum die Diagonalen?** ↘ und ↖ sichern den direkten Tritt und den zweiten Rückwärtsangriff. So bleiben Fäuste und Tritte bei beiden Fraktionen auf derselben Richtung. ↙ ist beim Zurückweichen ebenfalls ein tiefer Angriff. →S und ↑S bleiben wie heute Geschossvarianten, solange es keine neuen Figurenspezialzüge gibt. X und Ulti behalten ihre Wirkung.

- **Richtungen.** Stickwerte aus dem Tastendruck speichern, Blickrichtung wie bisher bei der Auswertung anwenden. Für A gilt zuerst das Profil `duelDir` aus [input.ts](../../shared/matches/combat/input.ts). Beide Achsen bis einschließlich 0,5 bleiben neutral. Außerhalb davon trennt der vorhandene Winkeltest `platformHigh(x, -abs(y))` die vier Diagonalen ab (35–55°, Vorzeichen von x relativ zum Blick und y für oben/unten). Für S und die Abschlussfolge bleibt allein `duelDir` maßgeblich, bei Gleichstand die vertikale Achse. Bei A am Boden die bisherige Haltung von DS/DT erhalten, auch wenn ↑ statt ↓ den Haken wählt.
- **Bewegung.** Gehen vor/zurück und Ducken mit y > 0,5 bleiben. Hoch allein löst keinen Sprung aus. J nur frei am Boden ohne Block, mit |x| > 0,3 in Stickrichtung, sonst senkrecht. Gedrückt halten löst nach der Landung keinen weiteren Sprung aus. In der Luft bleibt ein Angriff pro Sprung. J, S, X und Ulti starten dort keine weiteren Bewegungen. Landung und Aufstehen prüfen.
- **Deckung.** D halten schützt stehend gegen hohe, mittlere und Überkopftreffer. ↓D schützt gegen mittlere und tiefe Treffer, Überkopfangriffe treffen. Hohe Schläge gehen über geduckte Figuren. D neu drücken in Treffer- oder Luftstarre während der Kampfphase löst ab 50 Punkten den Ausbrecher aus, auch in der Luft; nach einem Treffer der Ulti-Taste und in der Ulti nicht. Bei 49, in Blockstarre oder am Boden liegend kein Ausbruch. Halten allein wiederholt ihn nicht.
- **Spezial (B11).** S wertet die vier Hauptrichtungen wie bisher mit `duelDir` aus; schräg zählt die nähere, bei genau 45° die senkrechte. Neutral wirft das Geschoss, → eröffnet eine Kombo (Goldbann: langsame Münze, 950 ms Starre ohne Rückstoß; Schattenkette: reicht 320 ms, zieht den Getroffenen auf 0,95 m heran). ↑ ruft die Goldstatue 1,1 m vor die Garde (1,2 s, fängt ein Geschoss, hält Hineinlaufende 900 ms fest) bzw. markiert 280 ms den Boden unter dem Gegner, bevor die Schattenfontäne hochschleudert; Springen, Blocken oder schnelles Vorgehen weicht aus. In der Luft ersetzt S den Sprungangriff: Goldsturz schräg nach unten, Schattensprung erscheint nach 150 ms über dem Gegner. ↓S in der Luft ist der Schlag von oben (`slam`): Er dreht sich zum Gegner, landet aus jeder Höhe gleich lange nach dem Druck und höchstens vor dem Gegner, nie hinter ihm. Höchstens ein eigenes Geschoss; die Statue zählt dazu.
- **Verstärken (B13).** S mit gehaltenem oder höchstens `GK.boostGrace` = 200 ms vorher losgelassenem D verstärkt jeden Spezialangriff für 33 Punkte der Leiste (`GK.boostCost`); reicht sie nicht, kommt der gewöhnliche. Die Entscheidung fällt mit dem Druck, bezahlt wird beim Start. Dauer und Anlauf bleiben gleich, damit Clips und Kombos passen; die Werte stehen in `BOOST_MOVES` und `BOOST_SHOTS`. Verstärkter Goldtaler, Schattenklinge und Goldstatue räumen ein gewöhnliches Geschoss weg und bleiben, zwei verstärkte heben sich auf. Was die Leiste bezahlt, füllt sie nicht wieder auf (Treffer, Block, Konter). Nur neue Belegung.
- **Leiste und Comeback (B14).** Was die Leiste lädt, steht im [Konzept](konzept.md#ultis-in-golden-kombat) und in `GK.gain`. Ein Ausweichen zählt erst, wenn das Trefferfenster vorbei ist, ohne doch zu treffen (`dodge`). Unter 30 Energie (`GK.comebackHp`) gilt der Faktor `GK.comebackGain` = 1,5; `comeback` sagt das einmal pro Kampf an, im Training nach jedem Auffüllen der Energie erneut. Prüfung: Szenarien `gk-leiste-*`, `gk-comeback*`.
- **Schritte (B12).** Das Gerät erkennt den [Doppeltipp](konzept.md#kampfsteuerung) und schickt den Befehl 7 mit der Richtung; die Regeln wenden ihn relativ zum Gegner an. Vorstoß → 320 ms (Klan 280), ab 150 (120) ms durch Angriff, Spezial, Wurf, Ulti, Sprung oder gehaltenen Block abbrechbar. Ausweichschritt ← 360 ms (320), davon 150 (170) ms unverwundbar, der Rest ist die Strafe für schlechtes Timing. Am Gegner hält der Vorstoß an, statt ihn zu schieben. Ein wartender Doppeltipp macht jeder späteren Taste Platz, damit Kombos und Ausbrecher nicht stocken. Im Finish ohne Wirkung, weil die Goldene Statue mit doppeltem → beginnt. Bots stoßen aus der Distanz vor, schließen mit Schlag oder Wurf an und weichen gelegentlich aus, statt zu blocken.
- **Wurf und Ulti.** X in Griffweite hervorheben. Die Regeln entscheiden bei 110 ms über Abstand ≤ 1,3 m, Gegner am Boden, Höhenunterschied < 0,3 m, verwundbar und frei von Starre außer Blockstarre. Ein Fehlschlag bleibt möglich. Ein Treffer greift zuerst: Beide sind `GK.grabMs` = 300 ms unverwundbar, die Uhr des Werfers steht, dann landet der Wurf. Der Gegriffene (Starre `held`) löst mit X; beide gleiten in Blockstarre auseinander (`escape`, Klasse `break`). Greifen beide im selben Teilschritt, steckt der Gegriffene im eigenen Wurfanlauf oder wartet bei ihm schon X, lösen sie sich sofort. Bots lösen nach 150 ms Reaktionszeit etwa zwei von fünf Griffen und werfen aus der Nähe auch ohne gegnerische Deckung; der Trainingspartner „Greift an“ wirft jede dritte Eröffnung und löst nie. Ulti nur bei 100 Punkten, verbraucht alle. Bei 99, leerer Leiste und gleichzeitig verfügbarer Wurfoption getrennt prüfen.

### Verstärkte Spezialangriffe

Schaden des ersten Treffers ohne Skalierung, beim Goldschild der Konter. Die letzte Spalte ist der Kurztext unter „Kombos“.

| Verstärkt | Aktion | Schaden | Dazu |
|---|---|---|---|
| Goldtaler | gTaler | 8 → 12 | mehr Schaden, räumt Geschosse weg |
| Goldbann | gBann | 5 → 7 | schneller, hält länger fest |
| Goldschild | gSchild | 12 → 18 | fängt länger, kontert härter |
| Kronensturz | gSturz | 12 → 17 | mehr Schaden, länger unverwundbar |
| Goldstatue | gStatue | 4 → 8 | steht länger, übersteht Geschosse |
| Goldsturz | gDive | 9 → 13 | mehr Schaden, schleudert hoch |
| Meteorhammer | gMeteor | 13 → 18 | größer, mehr Schaden, kurz unverwundbar |
| Schattenklinge | sKlinge | 6 → 9 | mehr Schaden, räumt Geschosse weg |
| Schattenkette | sKette | 6 → 9 | mehr Reichweite, hält länger fest |
| Sichelrutsch | sRutsch | 8 → 12 | mehr Schaden, schleudert hoch |
| Schattenschritt | sSchritt | 9 → 13 | länger unverwundbar, schleudert hoch |
| Schattenfontäne | sFontaene | 9 → 13 | breiter, bricht früher aus |
| Schattensprung | sPort | 10 → 14 | mehr Schaden, schleudert hoch |
| Sichelmond | sMond | 7 → 9 | Klingen reichen weiter, schleudern hoch |
| Feuerball | fBall | 8 → 12 | mehr Schaden, räumt Geschosse weg |
| Giftwolke | fGift | 4 → 6 | größer und schneller, benebelt länger |
| Sonnenpuls | fPuls | 9 → 13 | größer, kurz unverwundbar |
| Glutsprung | fSprung | 9 → 13 | länger unverwundbar, schleudert hoch |
| Flammenhaken | fHaken | 11 → 16 | mehr Schaden, länger unverwundbar |
| Sternschnuppe | fDive | 9 → 13 | mehr Schaden, schleudert hoch |
| Meteorschlag | fMeteor | 12 → 17 | größer, mehr Schaden, kurz unverwundbar |

### Kombos und Eingabepuffer

Die folgenden Eingaben sind zugleich die Kurztexte für „Kombos“. Nach dem ersten neutralen Schlag wechselt **→A** in den Trittzweig. Bei eindeutiger Fortsetzung genügt A, auch wenn der Daumen die vorige Richtung hält. „Kronenbrecher gemischt“ ist ein zusätzlicher, bisher unbeschrifteter Einstieg, kein siebter Bot-Plan.

| Kette | Bisher | V2 | Folge der Aktionskennungen |
|---|---|---|---|
| Goldkette | F F T | A A A | gS1 gS2 gK3 |
| Kronenbrecher | T T F | ↘A A A | gT1 gT2 gS3 |
| Kronenbrecher gemischt | F T F | A →A A | gS1 gT2 gS3 |
| Hammerfaust | →F F | →A A | gFS gFS2 |
| Schattenwirbel | F T F T | A →A A A | sS1 sK2 sS4 sK5 |
| Rauchstoß | F F F | A A A | sS1 sS2 sS3 |
| Nachtsichel | ←T T | ↖A A | sBT sBT2 |
| Feuerrad | F T F T | A →A A A | fS1 fK2 fH3 fR4 |
| Stichflamme | F F F | A A A | fS1 fS2 fS3 |
| Glutkeule | →F F | →A A | fFS fFS2 |

Jede Zeile unten ist ein Testfall. Das Fenster läuft in ms seit Beginn des jeweiligen Glieds, einschließlich Start und ausschließlich Ende. „Rest“ umfasst alle A-Richtungen außer genau vor, „alle“ auch neutral und gehaltene Richtungen. Der bisherige Trittabschluss der Goldkette ist **gK3**, nicht der freie Tritt gT1.

| Von | Bisher | A-Richtung | Nach | Fenster in ms |
|---|---|---|---|---|
| gS1 | F | Rest | gS2 | 110–300 |
| gS1 | T | → | gT2 | 110–300 |
| gS2 | T | alle | gK3 | 120–340 |
| gT1 | T | alle | gT2 | 160–400 |
| gT2 | F | alle | gS3 | 170–430 |
| gFS | F | alle | gFS2 | 300–620 |
| sS1 | F | Rest | sS2 | 100–260 |
| sS1 | T | → | sK2 | 100–260 |
| sS2 | F | alle | sS3 | 110–280 |
| sK2 | F | alle | sS4 | 120–330 |
| sS4 | T | alle | sK5 | 120–320 |
| sBT | T | alle | sBT2 | 170–420 |
| fS1 | F | Rest | fS2 | 105–280 |
| fS1 | T | → | fK2 | 105–280 |
| fS2 | F | alle | fS3 | 115–310 |
| fK2 | F | alle | fH3 | 145–380 |
| fH3 | T | alle | fR4 | 145–390 |
| fFS | F | alle | fFS2 | 220–520 |

**Reihenfolge in K10.** Wie bisher bis zu drei Eingaben in Reihenfolge, höchstens 200 ms alt. Die Taste am Anfang der Warteschlange entscheidet. D dort zuerst auf Ausbruch prüfen. Andere Eingaben warten bei Starre. Im Kettenfenster hat die Fortsetzung Vorrang vor einem freien Angriff, auch nach Fehlschlag oder Block. S oder Ulti können einen verbundenen normalen Bodenangriff nach Treffer oder Block abbrechen, keinen Wurf, Luftangriff, Spezialzug oder Fehlschlag. Sonst bis zum Ende warten, danach als freie Eingabe auswerten, sofern noch frisch. Prüfen bei Fensterbeginn −1, Beginn, Ende −1 und Ende sowie 200/201 ms Pufferalter. J bricht keinen laufenden Zug ab.

**Eingabetoleranz.** Zwei Daumen treffen selten genau gleichzeitig. Ein Tipp ohne Richtung trägt die Richtung, die höchstens 100 ms vorher losgelassen wurde (`AIM_MEMORY`, App und Unity-Vorhersage, C# `CombatKit.AimMemory`); eine leichte Berührung unter der Totzone zählt als losgelassen. In den Regeln wird ein neutraler Eröffner (Bodenschlag `S1`, Luftschlag `JS`) mit der Angriffstaste (`hb`) noch zum Angriff einer Richtung, die bis `GK.lateAim` = 50 ms nach seinem Start kommt und solange er nichts getroffen hat; der Start bleibt gleich, für tiefe Angriffe duckt sich die Figur. Belege: `gk-spaet-vorwaerts`, `gk-spaet-zu-spaet`, `gk-spaet-tief`.

### Abschluss, automatische Aktionen und Bots

| Finisher | Bisher | V2 | Abstand |
|---|---|---|---|
| Goldene Statue | → → ↓ F | → → ↓ A | ≤ 1,9 m |
| Nägel mit Köpfen | ↓ → ↓ F | ↓ → ↓ A | ≤ 1,9 m |
| Galgen | ← ↓ ← T | ← ↓ ← S | ≥ 3 m |
| Brennender Luftkuss | ← → ← T | ← → ← S | ≥ 1,8 m |

Nur der Sieger im aktiven „FINISH IT!“ hat 6,5 s Zeit. Die letzten drei Richtungswechsel innerhalb von 2,2 s zählen. Für zweimal vor dazwischen kurz neutral stellen. Die Taste kann zusammen mit der letzten Richtung kommen. Bei einer freien Eingabe zuerst die vollständige Folge und die Entfernung prüfen. Nur bei Erfolg verdrängt der Abschluss den normalen Angriff oder Spezialzug. Andernfalls gilt die normale Belegung der gedrückten Taste. Der Klan behält eine eigene Abschlusstaste über S, weil T wegfällt. Prüfen jeweils gespiegelt, genau an der Grenze, knapp außerhalb, mit falscher Taste, veralteter Folge, Verlierer und nach Ablauf.

| Automatik | Auslöser | Prüfziel |
|---|---|---|
| gKonter | Goldschild fängt einen Kontakt ab 70 bis vor 520 ms | Auch gegen Geschoss, kein Konter gegen Griff |
| gUlti | Erster Schlag von gSuper sitzt | Gegner bis zum letzten Schlag gefangen, kein Ausbrecher, Rundenzeit steht |
| sUlti | Erster Schlag von sSuper sitzt | Wie gUlti |
| fUlti | Erster Schlag von fSuper sitzt | Wie gUlti |
| land | Landung nach Luftangriff oder Kronensturz | Landepause 80 ms |
| getup | Ende der Bodenstarre | 320 ms unverwundbar |
| breaker | D in gültiger Starre | 50 Punkte abziehen, gegnerische Kette und Warteschlange leeren |
| fatality | Gültige Schlussfolge | Alle vier Folgen, Länge je Szene (4,6–7,5 s) und Endbild bei reduzierter Bewegung |

**Bots und Training.** Die sechs bisherigen Pläne aus `BOT_STRINGS` folgen der entsprechenden Zeile der Kombotabelle. Richtungen je Glied setzen, beim Verzweigen insbesondere den Vorwärtsimpuls senden. Tiefangriff und Haken unterscheiden, J zum Überspringen, S zum Abbruch, D zum Ausbrechen. Bei beiden Finishern Abstand einstellen und die Pausen zwischen Richtungen behalten. Trainingspartner in allen sechs Modi einschließlich Springen prüfen. Keine Änderung an Stärke oder Entscheidungsrhythmus vorgesehen. Seit B11 brechen Bots einen getroffenen Normalangriff meist ins Geschoss, sonst in den Kombo-Eröffner ab, setzen ihn auch aus der Ferne ein, rufen auf mittlere Distanz Statue bzw. Fontäne und nutzen im Sprung nahe am Gegner das Luft-Spezial; in 40 Botkämpfen bleibt das Verhältnis der Siege beider Fraktionen wie zuvor. Seit B13 und B14 verstärken sie bei genug Leiste zwei von fünf Spezialangriffen, nutzen das Comeback und greifen als Garde öfter zum Meteorhammer; in 100 Botkämpfen sind das gut fünf Verstärkungen und rund zweieinhalb Super je Kampf.

### Alte und neue Steuerung im selben Raum

K10 verwendet weiter `MatchInput`. Die Befehle 5, 6 und 7 stehen in `GK_CMD` für Spezial, Sprung und Schritt und liegen im bestehenden Bereich 0–11 von `unityWorld.ts`. Die übrigen Spiele haben eigene Belegungen. **F6** wäre nur bei einer Erweiterung dieses Bereichs nötig.

| Schlüssel | Bisher | V2 | Test für beide Darstellungen |
|---|---|---|---|
| garde | 10 | 10 | Nur bei offener Fraktionswahl, erste Wahl bleibt |
| schatten | 11 | 11 | Wie Garde, auch bei erneutem Tippen |
| flammen | 12 | 12 | Gehört fest zu The Hot Mili; für freie Figuren ohne Wirkung |
| special | 1 | 5 | Alter Spezialbefehl bleibt gültig, S sofort ohne Aufladen |
| jump | – | 6 | Nur V2, ein Sprung pro Druck |
| dash | – | 7 | Doppeltipp zur Seite, Richtung aus dem Paket; nur am Boden und im laufenden Kampf |
| super | 2 | 2 | Verfügbarkeit und Kosten unverändert |
| throw | 3 | 3 | Kein Wechsel zur Ulti bei voller Leiste |
| block | 4 | 4 | Tastendruck getrennt von gehaltenem Block über ha |

#### Technische Entscheidung (ADR) zur Versionserkennung

**Status** – Für Golden Kombat umgesetzt. Keine allgemeine Freigabe F4.

**Problem.** Bei einem alten Host löst ↑ einen Sprung aus. Ein neuer Client würde beim Versuch, einen Aufwärtshaken auszuführen, möglicherweise schon in der Luft sein. Eine Änderung der Bedeutung von `ca` für alle würde umgekehrt alten Clients Angriffe wegnehmen. Getrennte Befehle für S und J allein lösen beides nicht.

**Umsetzung.** Nur die Spielberechnung legt bei neuen Partien `controlsVersion: 2` im optional erweiterten `KombatGame` an. `publicGame` reicht den Wert mit dem Spielzustand weiter. Er zeigt die Unterstützung an, die Wahl des Layouts bleibt je Handy lokal. Ohne genau diesen Wert bleibt die bisherige Belegung aktiv, auch bei unbekannter Version oder nach dem Laden älterer Spielstände. Alte Clients ignorieren das zusätzliche Feld. Keine Änderung an Raumkern, Server, Sitzungen oder Nachrichtentypen.

- **Eingabe.** Nur bei aktivem V2 das im Duell ungenutzte `hb` als Modifikator setzen, wenn die Sticklänge > 0,08 ist oder A noch nicht bestätigt wurde (`ca > usedA`). Damit bedeuten `ca` ohne Modifikator und `cb` weiter Faust und Tritt. `ca` mit Modifikator ist A. Nur ohne Modifikator springt der Stick allein. In Ruhe ohne offenen Druck bleibt `hb` falsch, damit Leerlauf nicht als Teilnahme zählt. Das Merkmal beim Puffern mit dem Druck speichern. Es darf sich beim Loslassen oder durch den anderen Spieler nicht nachträglich ändern.
- **Alternative.** Ein eigener Befehlswert auch für A würde bei einem offenen S, J oder D auf dessen Bestätigung warten. Der eigene Zähler `ca` lässt die schnelle Angriffsfolge unabhängig davon. Die lokale App-Version allein sagt nichts über die Unterstützung durch einen anderen Host aus.
- **Grenzen.** Das Kennzeichen ist keine Berechtigung. Auch bei V2 bleiben Zustand, Reichweite, Kosten, Fenster und zulässige Befehle in der Spielberechnung verbindlich. Ohne V2-Unterstützung dürfen neue Eingaben nicht als andere Spezialzüge ausgelegt werden. Eine neue Partie kann ohne das Merkmal wieder auf Legacy zurückfallen. Laufende Partien nie mitten in einer Kette umstellen.
- **Versand.** [kombatPackets.ts](../../src/matches/kombatPackets.ts) speichert die Richtung jedes Tastendrucks bis zum Versand. Ein anderer Befehl wartet auf `usedN`. Ein A kann währenddessen über den eigenen Zähler gesendet werden. Beim nächsten Start lädt das Gerät die Belegung aus dem Profil. Alte Spielstände verwenden weiter die bisherige Belegung.

### Darstellung und Nachweis

**Vorhanden seit U2d.** [KombatMotion.cs](../../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Kombat/KombatMotion.cs) bindet alle Aktionen, dazu kommt die eigene Finisher-Szene. Die Tritte nutzen bereits `kickFront`, `kickHigh`, `kickLow`, `roundhouseKick` und `jumpKick`. Kontakte folgen der Fenstermitte, bei Ketten spätestens dem frühesten Übergang. Geschossfreigabe bei 260/180 ms (Garde/Klan), Wurf bei 110 ms. Jeder Schlag einer Ulti hat sein eigenes Kontaktbild. Die [C#-Prüfung](../../scripts/unity-kombat-sim-test/MotionTests.cs) deckt Zeitabbildung und Übergänge ab.

**Sichtprüfung K11.** Im eingebetteten Unity-Player zeigt die [Hammerfaust](kampfanimationen.md) bei 300 ms den nach vorn geneigten Oberkörper und die ausgestreckte Faust. Der Fußfeger liegt bei 240 ms tief. Beide Würfe zeigen bei 110 ms denselben Griff. Der Ausbrecher beginnt mit nach vorn gestreckten Armen. Die Abschlussfolge sitzt unter den Lebensleisten. Mit reduzierter Bewegung waren beide Endbilder sichtbar. Der C#-Test prüft 41 Nahkampfkontakte und zwölf Übergänge. Ob das Gewicht der Treffer und die Wurfrichtungen im laufenden Duell klar erkennbar sind, gehört zum Spieltest auf zwei Handys.

**Prüfbefehl** `npx tsx scripts/kombat-matrix-test.ts` liest die Tabellen aus diesem Anhang, vergleicht beide Blickrichtungen, Bot-Pläne, Tasten, Zuglisten und Finisher und spielt die Startbelegungen und alle Ketten im Training. Grenzfälle umfassen alle Anschlussfenster, das Pufferalter, Ausbruch und Ulti. Die Spuren aus `scripts/unity-kombat-trace.ts` vergleichen die Ausführung in TypeScript und C#.

**Offen** – Eingabegefühl, Mischbetrieb und Wiederbeitritt mit zwei echten Handys einschließlich Funklatenz prüfen. Die fünf Sichtprüfungen gehören zu K11.

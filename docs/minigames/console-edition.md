# GSG Console Edition 0.4

Drei spielbare Spiele: Golden Kombat, Kart Adventure und Tricky Tracks. Die Rennspiele beschreibt der [Rennspiel-Plan](rennspiele-plan.md); Arbeitsplan und Abnahme unten gelten für Golden Kombat, die Rennspiele stehen in einem [eigenen Abschnitt](#rennspiele).

## Arbeitsplan und Abnahme

| Paket | Ziel | Nachweis |
| --- | --- | --- |
| C0 | Isolierter Branch von `origin/main`, Windows-Werkzeuge und Bestand prüfen | Basis `e5762d1` statt `acbcde5`. R0 ändert die Größenprüfung und ignoriert Player. Unity-Quellen und die beiden Rigs sind unverändert. Node 24, .NET 8, Unity 6000.6.10f1, Input System 1.20.1. |
| C1 | Eigene Startszene und Windows x64 | EXE aus dem entpackten ZIP gestartet. Beide Rigs bestehen die Prüfung von je 70 Kampfzuständen. |
| C2 | Solo und zwei Plätze ab dem ersten spielbaren Stand | Prototyp `0c175bb` separat gesichert. Fünf Duelle mit virtuellen Gamepads, beide Figuren je Platz und beide Abschlüsse. |
| C3 | TV-Menüs, Kampf-HUD und Wiederaufnahme | Alle fünf Titel gemeinsam sichtbar, vier reine Ankündigungen. V2, Fraktionswahl, Pause, Revanche und Rückweg mit Gamepads bedienbar. |
| C4 | Regression, Abnahme und Übergabe | Automatisierte Prüfungen und offene Hardwaretests siehe unten. |
| C5 | Figurenwahl mit fünf Figuren, The Hot Mili nur im Admin-Paket | Sitzungslogik A12/A13 und Duelle im gebauten Player, siehe [Abnahme](#abnahme-von-golden-kombat). |
| C6 | Tastatur, Vollbild und Fenster, automatischer Windows-Build | A14, zwei Tastaturduelle im gebauten Player, echtes Fenster unter Linux. Der [automatische Build](#automatischer-build-auf-github) wartet auf den Unity-Zugang. |

## Entscheidungen und Risiken

- Das gemeinsame Projekt behält WebGL-Startszene, globale Szenenliste, Smartphone-Steuerung und Online-Brücke. Nur der Einstieg über ConsoleStart aktiviert das lokale Duell. Keine Änderung an D12 für Web/Mobile.
- Plätze, Figuren und Fraktionen sind getrennte Zuordnungen. Die automatische Botsteuerung für jedes Gegenüber wäre für zwei Menschen falsch. Nur der explizite Botplatz darf die bestehende KI aufrufen.
- Die Simulation übernimmt Richtung beim Druck. Eingabeereignisse müssen daher schon zwischen den 50-ms-Schritten an ihren begrenzten Puffer gehen. Ein Menüwechsel darf keinen Sprung oder Wurf auslösen.
- **Figurenwahl:** Zu zweit wählen beide gleichzeitig, allein wählt P1 erst die eigene Figur, dann den Gegner. Erst eine bestätigte Figur ist vergeben; steht der andere Zeiger darauf, rückt er weiter. Doppelte Figuren bleiben ausgeschlossen. Die beiden Kämpfer stehen als echte Modelle in Kampfhaltung neben den Porträts (`ConsoleStage.cs`).
- **Schmiede-Figuren** stecken nicht im Unity-Build. Das Paket enthält die Dateien der App unter `StreamingAssets/Console/models/`, `LabFigures` liest sie hinter dem Startbild ein. Das Duell beginnt erst, wenn beide Figuren vollständig sind.
- **The Hot Mili nur für Admins:** Die Konsole kennt keine Konten. Deshalb fehlen ihre Dateien im normalen Paket ganz, nur `--admin` legt sie bei. Das Admin-Paket nicht weitergeben. Der Bot bekommt sie nie.
- Figur und Animator vor dem Start streng prüfen, da die mobile Darstellung Ersatzmodelle zulässt. Das gemeinsame Rig, die Clips, Kampfdaten, Trefferberechnung, Arena, Kamera und HUD-Bausteine bleiben im Unity-Projekt. Die Konsolenansicht erhält ein eigenes TV-Panel und nutzt die Inselweltgrafiken der App.
- **Tastatur** (`KeyMap.cs`): Jede Hälfte ist ein eigenes Gerät mit eigenem Platz. Solange nur eine Hälfte einen Platz hat, spielen alle Tasten für ihn; erst beim Beitritt des zweiten trennen sie sich. Die Tasten sind nach Lage gebunden, ohne Y und Z, damit deutsche und englische Tastaturen gleich funktionieren. Menüs, Hilfe und Fatality-Eingabe nennen die Tasten des jeweiligen Platzes. Die [Startanleitung](console-start.txt) enthält die Belegung.
- **Fenster** (`ConsoleWindow.cs`): Das Spiel startet im Vollbild, auch wenn Unity sich ein Fenster aus einem früheren Testlauf gemerkt hat. F11 oder Alt+Eingabe wechselt zum frei ziehbaren Fenster, diese Wahl bleibt gespeichert. Startargumente mit `-screen-` gehen vor.
- Verbindungsabbruch und Fokusverlust müssen auch Auswahl und VS anhalten. Zwei virtuelle Geräte belegen keine USB-/Bluetooth-Erkennung, HDMI-Latenz oder TV-Lesbarkeit.
- Alle Figuren behalten Helm, Gesicht und Kleidung ihres Modells. Die zusätzlichen Fraktionsaufsätze entfallen auf der Konsole, damit sie sich nicht mit Helm oder Gewand überschneiden. Farben, Symbole und Fraktionsnamen bleiben sichtbar.
- Die Windows-Standardumwandlung auf CRLF störte drei bytegenaue Vergleiche schon im Ausgangsstand. Nur für diese Dateien legt `.gitattributes` LF fest. Die generierten Daten bleiben gleich.

## Windows-Build

Voraussetzungen sind ein kurzer lokaler Pfad, ein lizenzierter Unity-Editor gemäß `ProjectVersion.txt` mit dem Modul Windows Build Support (Mono), Node ab 22 und der Windows-WebP-Decoder. Das Projekt muss im Editor geschlossen sein. Bei abweichendem Installationsort `$env:UNITY_EDITOR` auf die passende `Unity.exe` setzen. Lange Installationspfade können schon beim Entpacken Dateien unter `BuiltInPackages` verlieren.

Im Repo-Stamm in PowerShell ausführen.

```powershell
node scripts/unity-console-build.mjs --check
node scripts/unity-console-build.mjs
node scripts/unity-console-build.mjs --admin   # zusätzlich The Hot Mili, nur für Admins
```

Das Paket entsteht auch unter Linux: `unity install-modules --editor-version 6000.6.10f1 -m windows-mono`, dann `xvfb-run -a node scripts/unity-console-build.mjs`. Dort übernimmt `scripts/console-package.py` (Python mit Pillow) die Paketierung.

Die Vorprüfung kontrolliert Dateien, Editorversion und Windows-Modul. Erst der Build prüft Prefabs, Animator-Zustände, Materialien und Knochenpfade im Editor. Er verwendet nur `ConsoleStart`, `GoldenKombat`, `KartAdventure` und `TrickyTracks`. Danach kommen Porträts und Figurendateien aus `public/` ins Paket. Der Paketierungsschritt konvertiert die vorhandenen WebP-Grafiken ohne Änderung der Quellen in PNG für den lokalen Player. Die [Startanleitung](console-start.txt) liegt als `START.txt` im ZIP. Reduzierte Bewegung ist über das Startargument `-gsgReduced` verfügbar.

### Automatischer Build auf GitHub

[`konsole-windows.yml`](../../.github/workflows/konsole-windows.yml) baut nach jedem gemergten Pull Request, der die Konsole betrifft, das normale Windows-Paket. Es liegt 30 Tage unter **Actions → GSG Console (Windows) → Lauf → Artifacts**. Mit **Run workflow** startet der Build von Hand, auch für einen Aufgabenbranch.

- **Unity-Zugang:** Der Betreiber hinterlegt `UNITY_EMAIL` und `UNITY_PASSWORD` unter Settings → Secrets and variables → Actions. Ein eigenes kostenloses Unity-Konto nur für den Build verwenden: Wer Schreibzugriff auf das Repository hat, kann Secrets über einen eigenen Workflow auslesen. Das Konto braucht ein Passwort (keine reine Google- oder Apple-Anmeldung) und darf keine Zwei-Faktor-Abfrage haben. Ohne Zugang endet der Lauf grün mit einer Warnung.
- **Noch nicht belegt** ist die Aktivierung von Unity Personal mit Passwort. Unity dokumentiert für Personal nur die Anmeldung über den Hub; der mitgelieferte Lizenz-Client bietet `--include-personal` an.
- **Render** wartet auf alle Prüfungen eines Commits auf `main`. Deshalb startet der Build beim geschlossenen Pull Request und nicht beim Push; sein Ergebnis steht am Aufgabenbranch und hält keine Auslieferung auf.
- **Admin-Paket:** entsteht dort nie, weil Artefakte eines öffentlichen Repositorys jedes GitHub-Konto laden kann. Weiterhin lokal mit `--admin` bauen.

## Wiederholbare Prüfungen

```powershell
dotnet build scripts/unity-console-test --artifacts-path .artifacts/console-test
dotnet .artifacts/console-test/bin/Console.Tests/debug/Console.Tests.dll
node scripts/unity-console-build.mjs --web-check
```

Die [gemeinsamen Kampftests](../../UnityGames.md#prüfungen) bleiben maßgeblich für die Regeltreue. Die Konsolentests nutzen dieselben C#-Dateien ohne Editor; die ersten beiden Befehle laufen auch in der CI, sobald sich Kampf- oder Konsolencode ändert. Der isolierte WebGL-Prüfbuild benötigt das Web-Modul und schreibt ausschließlich unter `Builds/Console/web-*`.

Der Editor-Test öffnet die ursprüngliche Szene ohne ConsoleStart, prüft die Touch-Elemente, startet lokal eine Runde und speist anschließend Raum-Setup und Schnappschuss ein. Der Test beendet den Editor selbst.

```powershell
& $env:UNITY_EDITOR -batchmode -projectPath "$PWD/unity/GoldenSchmidtUnity" -buildTarget Win64 -executeMethod GSG.EditorTools.GSGConsoleRegression.Run -logFile "$PWD/.artifacts/mobile.log" | Out-Host
```

Der Player-Test entpackt das ZIP in einen frischen Pfad mit Leerzeichen. Zwei virtuelle Unity-Gamepads und danach eine virtuelle Tastatur liefern Eingaben über das Input System; am Ende jedes Teils fahren sie auch Rennen. Der Test beschleunigt die Spielzeit, speichert Kamera und UI-Toolkit-Panel als gemeinsame PNGs und prüft Bildmaße und Inhalt. Die Anzeigefläche eines ausgeblendeten Windows-Fensters bleibt schwarz, daher nutzt der Test eigene Renderziele. Der separate Lauf mit `-Measure` misst Echtzeit zwischen gerenderten Bildern ohne Screenshot-Aufwand. Beide Verfahren erfassen keine Ausgabe am HDMI-Anschluss.

```powershell
$zip = (Get-ChildItem unity/GoldenSchmidtUnity/Builds/Console/win-*/GSGConsole-0.4-Win64.zip | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 1080
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 720 -Reduced
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 1080 -Measure
```

Ohne Windows-PC läuft derselbe Ablauf mit einem Linux-Player, der nur der Prüfung dient. Ohne Grafikkarte zeichnet er zwischen den Aufnahmen nur jedes achte Bild; Leistung lässt sich so nicht messen.

```bash
xvfb-run -a node scripts/unity-console-build.mjs --linux-check          # mit --admin neun statt acht Duelle
xvfb-run -a python3 scripts/unity-console-test/player.py unity/GoldenSchmidtUnity/Builds/Console/linux-…/GSGConsole-0.4-Linux64.zip --height 720 --reduced
```

### Abnahme von Golden Kombat

**Fassung 0.4:** Der Linux-Prüf-Player hat acht vollständige Duelle im normalen Paket (1280 × 720, reduzierte Bewegung) und neun im Admin-Paket (1920 × 1080) bestanden, je zwei davon mit der Tastatur. Zwei Soloduelle mit Gamepad liefen mit KI, die Duelle zu zweit ohne KI-Aufruf. Alle wählbaren Figuren haben gekämpft. Die Aufnahmen zeigen Figurenwahl, Bewegung, Block, Schlag, Tritt, Meteorhammer, K. o., alle drei Abschlüsse und das Ergebnis. Das Windows-Paket entsteht aus demselben Quellstand, ist aber noch nicht auf einem PC gestartet worden; zuletzt hat die Fassung 0.1 den Windows-Durchlauf in beiden Auflösungen bestanden. Messwerte und Beobachtungen stehen in der [Übergabe](console-uebergabe.md).

- **A1–A7 und A9** decken Gerätebindung, Richtungen beim Druck, Trigger, Sperren, Fraktionswahl, Timeout, beide Sieger, ungenutzte und erfolgreiche Abschlüsse, Neustart, Fokuswechsel und Rückkehr ab. Nach einem abgebrochenen Ausstieg bestätigt der zuletzt wieder beigetretene Platz die Fortsetzung.
- **A8** prüft die gemeinsame Simulation über acht vollständige Partien und 86 Szenarien mit 9.262 Schritten. Der PlayMode-Test bestätigt lokalen Touch-Einstieg und Raumansicht. Der separate WebGL-Build mit 16 Szenen hat die Golden-Kombat-Prüfungen im Browserprofil `phone` bestanden.
- **A10 und A11** prüfen unbekannte und doppelte IDs, fehlende Komponenten mit Dummys, die drei Startziele und die unveränderten Namen. Der Unity-Build kontrolliert zusätzlich die echten Assets.

- **A12 und A13** prüfen die Figurenwahl: gleichzeitige und nacheinander getroffene Wahl, keine doppelte Figur, Zurücknehmen, Figuren ändern, Verbindungsabbruch sowie The Hot Mili nur im Admin-Paket und nie als Bot.

- **A14** prüft die Tastatur: allein mit beiden Hälften, zu zweit mit getrennten Hälften, gegen einen Controller, Esc, Übernahme eines getrennten Platzes und die angezeigten Tasten.

Insgesamt 162 erfolgreiche Prüfungen im separaten .NET-Test, einschließlich der Rennspiele.

### Rennspiele

- **Ablauf:** Beide beginnen mit der Streckenwahl: drei feste Strecken und eine Zufallsstrecke (Quadrat würfelt, Dreieck stellt die Nummer ein). Kart Adventure fragt danach nach „Allein gegen fünf Bots“ oder „Zu zweit“ (geteilter Bildschirm, vier Bots). Tricky Tracks startet direkt und fährt gegen die eigene Bestzeit. „Andere Strecke“ in Pause und Ergebnis behält Plätze und Modus. Menüs, Pause, Steuerungsseite, Ergebnis, Revanche und Rückweg nutzt der vorhandene Konsolenablauf (`ConsoleFlow`, `ConsoleView`); `ConsoleStart` reicht nur `RacePad`-Eingaben weiter.
- **Figuren:** Vor dem Kart-Rennen dieselbe Figurenwahl wie in Golden Kombat. Allein wählt P1 nur die eigene Figur; ein Bot fährt mit einer der übrigen, nie mit The Hot Mili. Tricky Tracks fährt immer TheGoldenSchmidt.
- **Tastatur:** Hoch ist Gas, runter die Bremse. Damit die Bremse kein Item nach hinten wirft, hat das eine eigene Taste (`KeyMap.ReadRace`).
- **Geprüft:** Eingabe, Menüwege, Pause bei Verbindungsverlust und Neustart im .NET-Test. Im Editor bei 1920 × 1080 mit zwei virtuellen Gamepads: Menüs, Streckenwahl samt Zufallsstrecke, Einzelrennen, geteilter Bildschirm, Pause, Steuerung, Ergebnis, Revanche und „Andere Strecke“ sowie Fahrten in Tricky Tracks.
- **Prüf-Player:** `ConsoleCheck.cs` fährt Kart Adventure zu zweit mit Gamepads sowie beide Spiele allein mit der Tastatur an, prüft Pause und Steuerungsseite. Ganze Rennen bis zum Ergebnis von Hand prüfen.

### Offene Hardwaretests

Für die manuelle Abnahme den PC bei getrenntem Internet am TV starten. USB und Bluetooth einzeln, dann zwei DualSense gleichzeitig prüfen. Alle fünf Figuren in beiden Modi spielen. In den Rennspielen Lenkgefühl am Stick, analoge Trigger, Drift und die Bildrate im geteilten Bildschirm beurteilen. Revanche, Fokuswechsel, Geräteverlust und Rückweg über fünf Partien beobachten. Bei 720p und 1080p Lesbarkeit, Randabstand, beide Abschlüsse und Eingabeverzögerung beurteilen. Für das Leistungsziel 60 FPS mindestens eine Minute mit Bewegung und Effekten messen und PC, GPU, Hz und Verbindungsart festhalten.

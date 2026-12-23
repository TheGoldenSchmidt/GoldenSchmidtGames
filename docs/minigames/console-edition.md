# GSG Console Edition 0.1

Drei spielbare Spiele: Golden Kombat, Kart Adventure und Tricky Tracks. Die Rennspiele beschreibt der [Rennspiel-Plan](rennspiele-plan.md); Arbeitsplan und Abnahme unten gelten für Golden Kombat, die Rennspiele stehen in einem [eigenen Abschnitt](#rennspiele).

## Arbeitsplan und Abnahme

| Paket | Ziel | Nachweis |
| --- | --- | --- |
| C0 | Isolierter Branch von `origin/main`, Windows-Werkzeuge und Bestand prüfen | Basis `e5762d1` statt `acbcde5`. R0 ändert die Größenprüfung und ignoriert Player. Unity-Quellen und die beiden Rigs sind unverändert. Node 24, .NET 8, Unity 6000.6.10f1, Input System 1.20.1. |
| C1 | Eigene Startszene und Windows x64 | EXE aus dem entpackten ZIP gestartet. Beide Rigs bestehen die Prüfung von je 70 Kampfzuständen. |
| C2 | Solo und zwei Plätze ab dem ersten spielbaren Stand | Prototyp `0c175bb` separat gesichert. Fünf Duelle mit virtuellen Gamepads, beide Figuren je Platz und beide Abschlüsse. |
| C3 | TV-Menüs, Kampf-HUD und Wiederaufnahme | Alle fünf Titel gemeinsam sichtbar, vier reine Ankündigungen. V2, Fraktionswahl, Pause, Revanche und Rückweg mit Gamepads bedienbar. |
| C4 | Regression, Abnahme und Übergabe | Automatisierte Prüfungen und offene Hardwaretests siehe unten. |

## Entscheidungen und Risiken

- Das gemeinsame Projekt behält WebGL-Startszene, globale Szenenliste, Smartphone-Steuerung und Online-Brücke. Nur der Einstieg über ConsoleStart aktiviert das lokale Duell. Keine Änderung an D12 für Web/Mobile.
- Plätze, Figuren und Fraktionen sind getrennte Zuordnungen. Die automatische Botsteuerung für jedes Gegenüber wäre für zwei Menschen falsch. Nur der explizite Botplatz darf die bestehende KI aufrufen.
- Die Simulation übernimmt Richtung beim Druck. Eingabeereignisse müssen daher schon zwischen den 50-ms-Schritten an ihren begrenzten Puffer gehen. Ein Menüwechsel darf keinen Sprung oder Wurf auslösen.
- Figur und Animator vor dem Start streng prüfen, da die mobile Darstellung Ersatzmodelle zulässt. Das gemeinsame Rig, die Clips, Kampfdaten, Trefferberechnung, Arena, Kamera und HUD-Bausteine bleiben im Unity-Projekt. Die Konsolenansicht erhält ein eigenes TV-Panel und nutzt die Inselweltgrafiken der App.
- Verbindungsabbruch und Fokusverlust müssen auch Auswahl und VS anhalten. Zwei virtuelle Geräte belegen keine USB-/Bluetooth-Erkennung, HDMI-Latenz oder TV-Lesbarkeit.
- Beide Figuren behalten Helm, Gesicht und Kleidung des Originalmodells. Die zusätzlichen Fraktionsaufsätze entfallen auf der Konsole, damit sie sich nicht mit Helm oder Gewand überschneiden. Farben, Symbole und Fraktionsnamen bleiben sichtbar.
- Die Windows-Standardumwandlung auf CRLF störte drei bytegenaue Vergleiche schon im Ausgangsstand. Nur für diese Dateien legt `.gitattributes` LF fest. Die generierten Daten bleiben gleich.

## Windows-Build

Voraussetzungen sind ein kurzer lokaler Pfad, ein lizenzierter Unity-Editor gemäß `ProjectVersion.txt` mit Windows x64, Node ab 22 und der Windows-WebP-Decoder. Das Projekt muss im Editor geschlossen sein. Bei abweichendem Installationsort `$env:UNITY_EDITOR` auf die passende `Unity.exe` setzen. Lange Installationspfade können schon beim Entpacken Dateien unter `BuiltInPackages` verlieren.

Im Repo-Stamm in PowerShell ausführen.

```powershell
node scripts/unity-console-build.mjs --check
node scripts/unity-console-build.mjs
```

Die Vorprüfung kontrolliert Dateien, Editorversion und Windows-Modul. Erst der Build prüft Prefabs, Animator-Zustände, Materialien und Knochenpfade im Editor. Er verwendet nur `ConsoleStart`, `GoldenKombat`, `KartAdventure` und `TrickyTracks`. Der Paketierungsschritt konvertiert die vorhandenen WebP-Grafiken ohne Änderung der Quellen in PNG für den lokalen Player. Die [Startanleitung](console-start.txt) liegt als `START.txt` im ZIP. Reduzierte Bewegung ist über das Startargument `-gsgReduced` verfügbar.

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

Der Player-Test entpackt das ZIP in einen frischen Pfad mit Leerzeichen. Zwei virtuelle Unity-Gamepads liefern Eingaben über das Input System. Der Test beschleunigt die Spielzeit, speichert Kamera und UI-Toolkit-Panel als gemeinsame PNGs und prüft Bildmaße und Inhalt. Die Anzeigefläche eines ausgeblendeten Windows-Fensters bleibt schwarz, daher nutzt der Test eigene Renderziele. Der separate Lauf mit `-Measure` misst Echtzeit zwischen gerenderten Bildern ohne Screenshot-Aufwand. Beide Verfahren erfassen keine Ausgabe am HDMI-Anschluss.

```powershell
$zip = (Get-ChildItem unity/GoldenSchmidtUnity/Builds/Console/win-*/GSGConsole-0.1-Win64.zip | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 1080
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 720 -Reduced
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 1080 -Measure
```

### Abnahme von Golden Kombat

Der entpackte Windows-Player hat jeweils sechs vollständige Duelle in 1920 × 1080 und in 1280 × 720 mit reduzierter Bewegung bestanden. Vier Zweispielerduelle liefen ohne KI-Aufruf, zwei Soloduelle mit KI. Beide Figuren waren auf beiden Seiten spielbar. Die Aufnahmen zeigen beide Fraktionen pro Figur, Bewegung, Block, Treffer, K. o., beide Abschlüsse und das Ergebnis. Messwerte und Beobachtungen stehen in der [Übergabe](console-uebergabe.md).

- **A1–A7 und A9** decken Gerätebindung, Richtungen beim Druck, Trigger, Sperren, Fraktionswahl, Timeout, beide Sieger, ungenutzte und erfolgreiche Abschlüsse, Neustart, Fokuswechsel und Rückkehr ab. Nach einem abgebrochenen Ausstieg bestätigt der zuletzt wieder beigetretene Platz die Fortsetzung.
- **A8** prüft die gemeinsame Simulation über acht vollständige Partien und 86 Szenarien mit 9.262 Schritten. Der PlayMode-Test bestätigt lokalen Touch-Einstieg und Raumansicht. Der separate WebGL-Build mit 16 Szenen hat die Golden-Kombat-Prüfungen im Browserprofil `phone` bestanden.
- **A10 und A11** prüfen unbekannte und doppelte IDs, fehlende Komponenten mit Dummys, die drei Startziele und die unveränderten Namen im separaten .NET-Test. Der Unity-Build kontrolliert zusätzlich die echten Assets.

### Rennspiele

- **Ablauf:** Beide beginnen mit der Streckenwahl: drei feste Strecken und eine Zufallsstrecke (Quadrat würfelt, Dreieck stellt die Nummer ein). Kart Adventure fragt danach nach „Allein gegen fünf Bots“ oder „Zu zweit“ (geteilter Bildschirm, vier Bots). Tricky Tracks startet direkt und fährt gegen die eigene Bestzeit. „Andere Strecke“ in Pause und Ergebnis behält Plätze und Modus. Menüs, Pause, Steuerungsseite, Ergebnis, Revanche und Rückweg nutzt der vorhandene Konsolenablauf (`ConsoleFlow`, `ConsoleView`); `ConsoleStart` reicht nur `RacePad`-Eingaben weiter.
- **Figuren:** wie in Golden Kombat Wikinger Max und TheGoldenSchmidt, tauschbar vor dem Kart-Rennen. Allein fährt die nicht gewählte Figur als Bot mit.
- **Geprüft:** Eingabe, Menüwege, Pause bei Verbindungsverlust und Neustart im .NET-Test. Im Editor bei 1920 × 1080 mit zwei virtuellen Gamepads: Menüs, Streckenwahl samt Zufallsstrecke, Einzelrennen, geteilter Bildschirm, Pause, Steuerung, Ergebnis, Revanche und „Andere Strecke“ sowie Fahrten in Tricky Tracks.
- **Offen:** Der Windows-Player mit allen vier Szenen ist gebaut, aber noch nicht gestartet. `ConsoleCheck.cs` fährt darin nur Golden Kombat; Rennen von Hand prüfen.

### Offene Hardwaretests

Für die manuelle Abnahme den PC bei getrenntem Internet am TV starten. USB und Bluetooth einzeln, dann zwei DualSense gleichzeitig prüfen. Beide Figurenbelegungen in beiden Modi spielen. In den Rennspielen Lenkgefühl am Stick, analoge Trigger, Drift und die Bildrate im geteilten Bildschirm beurteilen. Revanche, Fokuswechsel, Geräteverlust und Rückweg über fünf Partien beobachten. Bei 720p und 1080p Lesbarkeit, Randabstand, beide Abschlüsse und Eingabeverzögerung beurteilen. Für das Leistungsziel 60 FPS mindestens eine Minute mit Bewegung und Effekten messen und PC, GPU, Hz und Verbindungsart festhalten.

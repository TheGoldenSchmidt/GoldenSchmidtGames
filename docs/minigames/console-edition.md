# GSG Console Edition 0.1 · Golden Kombat

## Arbeitsplan und Abnahme

| Paket | Ziel | Nachweis |
| --- | --- | --- |
| C0 | Isolierter Branch von `origin/main`, Windows-Werkzeuge und Bestand prüfen | Basis `e5762d1` statt `acbcde5`. R0 ändert die Größenprüfung und ignoriert Player. Unity-Quellen und die beiden Rigs sind unverändert. Node 24, .NET 8, Unity 6000.6.10f1, Input System 1.20.1. |
| C1 | Eigene Startszene, Windows x64, Paket aus frischem Ordner | Editor prüft beide Rigs und baut nur Start und Duell. Start nach Entpacken prüfen. |
| C2 | Spielbares Duell, Solo und zwei Pads, beide Figurenbelegungen | Geräte an Plätze binden, V2-Eingaben an die bestehende Simulation geben, Auswahl bis Revanche prüfen. Ersten Player separat sichern. |
| C3 | TV-Menüs, Kampf-HUD und Wiederaufnahme | Alle Titel gleichzeitig, vier reine Vorschauen. Pause, Fokusverlust, Wiederbeitritt, Sieg und Rückweg prüfen. |
| C4 | Regression, Abnahme und Übergabe | Windows und WebGL getrennt bauen. Entpackten Player prüfen. Hardwareprüfung getrennt protokollieren. |

## Entscheidungen und Risiken

- Das gemeinsame Projekt behält WebGL-Startszene, globale Szenenliste, Smartphone-Steuerung und Online-Brücke. Nur der Einstieg über ConsoleStart aktiviert das lokale Duell. Keine Änderung an D12 für Web/Mobile.
- Plätze, Figuren und Fraktionen sind getrennte Zuordnungen. Die automatische Botsteuerung für jedes Gegenüber wäre für zwei Menschen falsch. Nur der explizite Botplatz darf die bestehende KI aufrufen.
- Die Simulation übernimmt Richtung beim Druck. Eingabeereignisse müssen daher schon zwischen den 50-ms-Schritten an ihren begrenzten Puffer gehen. Ein Menüwechsel darf keinen Sprung oder Wurf auslösen.
- Figur und Animator vor dem Start streng prüfen, da die mobile Darstellung Ersatzmodelle zulässt. Das gemeinsame Rig, die Clips, Kampfdaten, Trefferberechnung, Arena, Kamera und HUD-Bausteine bleiben im Unity-Projekt. Die Konsolenansicht erhält ein eigenes TV-Panel und nutzt die Inselweltgrafiken der App.
- Verbindungsabbruch und Fokusverlust müssen auch Auswahl und VS anhalten. Zwei virtuelle Geräte belegen keine USB-/Bluetooth-Erkennung, HDMI-Latenz oder TV-Lesbarkeit.

## Windows-Build

Voraussetzungen sind ein kurzer lokaler Pfad, ein lizenzierter Unity-Editor gemäß `ProjectVersion.txt` mit Windows x64, Node ab 22 und der Windows-WebP-Decoder. Das Projekt muss im Editor geschlossen sein. Bei abweichendem Installationsort `$env:UNITY_EDITOR` auf die passende `Unity.exe` setzen. Lange Installationspfade können schon beim Entpacken Dateien unter `BuiltInPackages` verlieren.

Im Repo-Stamm in PowerShell ausführen.

```powershell
node scripts/unity-console-build.mjs --check
node scripts/unity-console-build.mjs
```

Die Vorprüfung kontrolliert Dateien, Editorversion und Windows-Modul. Erst der Build prüft Prefabs, Animator-Zustände, Materialien und Knochenpfade im Editor. Er verwendet nur `ConsoleStart` und `GoldenKombat`. Der Paketierungsschritt konvertiert die vorhandenen WebP-Grafiken ohne Änderung der Quellen in PNG für den lokalen Player. Die [Startanleitung](console-start.txt) liegt als `START.txt` im ZIP. Reduzierte Bewegung ist über das Startargument `-gsgReduced` verfügbar.

## Wiederholbare Prüfungen

```powershell
dotnet build scripts/unity-console-test --artifacts-path .artifacts/console-test
dotnet .artifacts/console-test/bin/Console.Tests/debug/Console.Tests.dll
node scripts/unity-console-build.mjs --web-check
```

Die [gemeinsamen Kampftests](../../UnityGames.md#prüfungen) bleiben maßgeblich für die Regeltreue. Die Konsolentests nutzen dieselben C#-Dateien ohne Editor. Der isolierte WebGL-Prüfbuild benötigt das Web-Modul und schreibt ausschließlich unter `Builds/Console/web-*`.

Der Player-Test entpackt ein angegebenes ZIP in einen frischen Pfad mit Leerzeichen, verwendet zwei virtuelle Unity-Gamepads und schreibt Bilder und Log neben den entpackten Ordner. Er beschleunigt die Spielzeit für die Funktionsprüfung. Seine Laufzeit ist keine FPS-Messung.

```powershell
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 1080
./scripts/unity-console-test/Player.ps1 -Zip $zip -Height 720 -Reduced
```

Für die manuelle Abnahme den PC bei getrenntem Internet am TV starten. USB und Bluetooth einzeln, dann zwei DualSense gleichzeitig prüfen. Beide Figurenbelegungen in beiden Modi spielen. Revanche, Fokuswechsel, Geräteverlust und Rückweg über fünf Partien beobachten. Bei 720p und 1080p Lesbarkeit, Randabstand, beide Abschlüsse und Eingabeverzögerung beurteilen. Für das Leistungsziel 60 FPS mindestens eine Minute mit Bewegung und Effekten messen und PC, GPU, Hz und Verbindungsart festhalten.

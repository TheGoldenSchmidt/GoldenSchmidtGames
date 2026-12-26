# Übergabe an Claude · GSG Console Edition 0.6

## Wo du weiterarbeitest

Der Stand umfasst C0 bis C6 für **Golden Kombat** sowie die [Rennspiele](console-edition.md#rennspiele) GoldenSchmidts Kart Adventure und GoldenSchmidts Tricky Tracks als Prototyp. Vor dem nächsten Auftrag `origin/main` aktualisieren und einen eigenen Branch gemäß [AGENTS.md](../../AGENTS.md) verwenden. Der PR enthält Quellcode, Tests und Anleitung. Das private Windows-Paket bleibt außerhalb von Git.

Auf dem Entwicklungs-PC liegt unter `.artifacts/GSGConsole-0.1/` des ursprünglichen Projektordners das ZIP der Fassung 0.1 zusammen mit der entpackten Kopie und den Prüfnachweisen. In einem anderen Checkout den Player über die [Build- und Testanleitung](console-edition.md) erzeugen. Das Paket ist ohne Entwicklungswerkzeuge spielbar. Die [Kurzbedienung](console-start.txt) liegt darin als `START.txt`.

## Einstieg in den Code

Die Pfade beziehen sich auf `unity/GoldenSchmidtUnity/Assets/GSG/Scripts/`.

| Bereich | Einstieg und wichtige Grenze |
| --- | --- |
| Start und Build | `Editor/GSGConsoleBuild.cs` prüft die Rigs und baut nur `ConsoleStart`, `GoldenKombat`, `KartAdventure` und `TrickyTracks`. Die globale WebGL-Liste bleibt erhalten. `scripts/unity-console-build.mjs` legt Porträts und Figurendateien bei, `scripts/console-package.ps1` (unter Linux `.py`) die Inselgrafiken der App. |
| Eingabe | `Runtime/ConsoleEdition/ConsoleStart.cs` lebt über Szenenwechsel hinweg. `PadMap.cs` bindet Gamepad-Aktionen und filtert Trigger, `KeyMap.cs` verteilt die Tastatur auf einen oder zwei Plätze und nennt die Taste für jede Aktion, `ButtonSigns.cs` zeichnet sie. `ConsoleWindow.cs` steuert Vollbild und Fenster. Richtung beim Druck erfassen. Kurze Eingaben dürfen zwischen zwei Simulationsschritten nicht verloren gehen. |
| Sitzung | `ConsoleFlow.cs` hält Geräte-ID, Platz, Figurenbelegung, Fraktion und Pausenbesitz auseinander. `Figures` nennt die wählbaren Figuren. Bei „Figuren ändern“ bleiben Spieler und Geräte gleich. Nach Verbindungsverlust muss der zuletzt zurückgekehrte Platz die Fortsetzung bestätigen. |
| Kampf | `Runtime/Kombat/KombatGame.cs` nutzt den Konsoleneinstieg nur bei aktivem `ConsoleStart`. `KombatSim`, V2-Daten und KI bleiben gemeinsam. Im Zweispielermodus muss der Botzähler null bleiben. Web, Touch und Online behalten ihren bisherigen Einstieg. |
| Rennen | `Runtime/Racing/KartGame.cs` und `TrickyGame.cs` lesen bei aktivem `ConsoleStart` `ConsoleFlow.Race` statt der Touch-Tasten und melden Ergebniszeilen über `ConsoleFlow`. Regeln und Bots in `Racing/Core/` bleiben gemeinsam mit der App. |
| Darstellung | `ConsoleView.cs` enthält den TV-Ablauf, `ConsoleStage.cs` die beiden 3D-Figuren der Wahlseite. `KombatGame.Hud.cs` und `KombatGame.Views.cs` teilen sich Kampfanzeige und Arena mit Mobile. Eigene Kameraausschnitte und Markierungen sind an `OnTV` gebunden. Die Vorschauen haben kein Startziel. |
| Tests | `scripts/unity-console-test/Program.cs` prüft die Sitzungslogik. `ConsoleCheck.cs` steuert den fertigen Player mit virtuellen Gamepads und Tastatur. `Editor/GSGConsoleRegression.cs` prüft die ursprüngliche Szene lokal und mit simuliertem Raum. |

## Nächster sinnvoller Schritt

1. Das Windows-Paket 0.6 auf dem PC starten und `Player.ps1` in beiden Auflösungen durchlaufen lassen.
2. Die [offene Hardwareabnahme](console-edition.md#offene-hardwaretests) durchführen. Zuerst ein echtes Pad, dann zwei. Bei doppelten Eingaben Windows-Geräte und aktive Mapper dokumentieren. P1 und P2 in umgekehrter Reihenfolge wieder verbinden.
3. 1080p am TV messen, vor allem mit den Schmiede-Figuren (3 bis 4 MB je Modell). Der lokale Echtzeittest der Fassung 0.1 auf AMD Radeon Graphics mit Direct3D 11 erreichte über 60,01 s im Mittel 59,64 FPS. 95 % der Bildintervalle lagen bei höchstens 17,08 ms. Zwei Intervalle überschritten 33,4 ms, das längste dauerte 290,88 ms. Bei Wiederholung des Ausreißers die betroffene Spielphase und das Frame-Timing im Profiler untersuchen. Die Messung erfolgt ohne Ausgabe an den Fernseher.
4. Die Modelle bei Nahkontakt, Seitenwechsel und K. o. in Bewegung prüfen. In einzelnen K.-o.-Bildern überdecken sich die Figuren kurz. Die Trefferberechnung unverändert lassen. Für optische Korrekturen zuerst `CombatPose`, Animationszeit und Kamera prüfen.
5. Nach Änderungen den entpackten Player und den Smartphone-Pfad erneut prüfen. Ein WebGL-Prüfbuild gehört unter `Builds/Console`. Die Veröffentlichung unter `public/unity/` ist ein separater Vorgang.

## Hinweise zur Umgebung

Unity 6000.6.10f1 mit kurzen Pfaden verwenden. Auf diesem PC liegt der Editor unter `.artifacts/gsg-editor/6000.6.10f1/Editor/Unity.exe` im ursprünglichen Projektordner. Die temporären Laufwerksbuchstaben sind keine Voraussetzung auf anderen PCs. Bei einem neuen Setup die Vollständigkeit von `BuiltInPackages` prüfen. Der lange Installationspfad hatte hier beim Entpacken Dateien ausgelassen. Im PlayMode-Protokoll meldete Unitys Suchindex eine `ArgumentOutOfRangeException`. Beide fachlichen Prüfungen meldeten Erfolg, der Editor beendete sich mit Code 0.

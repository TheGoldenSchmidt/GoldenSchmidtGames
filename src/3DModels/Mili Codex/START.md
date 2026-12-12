# Mili Mobile für GoldenSchmidtGames

Die vollständige Spielfigur mit Kopf, Körper, Outfit, Rig, elf eingebetteten Texturen und fünf Animationen liegt in `Game/Mili_Character_Mobile.glb`.

## Auftrag für Codex

Integriere die mobile Mili als auswählbare Figur in `unity/GoldenSchmidtUnity`. Importiere die GLB mit dem glTFast-Importer des Projekts. Verwende das bestehende Spieler-Prefab mit seinen Eingaben, Kollisionen und Trefferregeln. Binde `Idle`, `Walk` und `Run` als Schleifen ein, `Jump` und `Punch` als einmalige Aktionen. Gleiche die vertikale Bewegung im Sprungclip mit der Spielphysik ab. Übernimm den Haar-Credit aus `CREDITS.md` in den Spielabspann.

Prüfe die Bindung der fünf Clips, die Transparenz der Haare und Wimpern in URP sowie Blinzeln und Lächeln. Die Zuordnung der Gesichtsknochen und Blendshapes steht in `RIG.md`. Teste die Figur im Android-Build.

## Prüfergebnisse vor der Übergabe

Die GLB umfasst 41.121 Dreiecke, 61 Gelenke und 26 Gesichtsformen am Kopf. Die Gesichtsgeometrie und die fünf Körperanimationen wurden mit der v4-Ausgangsdatei verglichen. Blender konnte die mobile GLB erneut importieren. Der Khronos glTF Validator meldete 0 Fehler und 0 Warnungen. Der Import im Unity-Projekt und der Gerätetest auf Android stehen aus.

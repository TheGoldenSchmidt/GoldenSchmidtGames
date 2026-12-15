# TheGoldenSchmidt · Der Sonnenschmied

Die bearbeitbare `TheGoldenSchmidt_Sonnenschmied.blend` enthält das gebundene Modell, gepackte Bilder, Shape Keys und die 14 importierten Aktionen auf NLA-Spuren. Die portable Spieldatei liegt unter `public/models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb`. Blickrichtung in glTF ist +Z, die Einheit ist Meter.

## Export aus der Modellbeschreibung

Im Repository-Stamm mit den Abhängigkeiten aus `npm ci` ausführen. Die Gesichtstextur ist bereits gebacken. Für den normalen Export werden die privaten Referenzfotos nicht benötigt.

```powershell
node scripts/assets/build-sonnenschmied.mjs
Copy-Item public/models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb unity/GoldenSchmidtUnity/Assets/GSG/Models/
node scripts/assets/package-sonnenschmied.mjs .artifacts/sonnenschmied-vorschau
```

Die HTML-Vorschau enthält Renderer und GLB. Im Browser öffnen, durch Ziehen drehen und mit zwei Fingern zoomen. Mit **Gesicht** folgt die Kamera dem Kopf. **Brille** schaltet Rahmen und Gläser. Über die Animationsauswahl lassen sich auch die drei Sprungphasen einzeln betrachten.

Mit Blender 4.5 LTS lässt sich die GLB in einer leeren Szene prüfen und eine frische bearbeitbare Kopie erzeugen. Einen eigenen Ausgabepfad für die Kopie wählen, damit Änderungen an der Quelldatei erhalten bleiben.

```powershell
blender -b --python-exit-code 1 -P scripts/assets/sonnenschmied-blender.py -- public/models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb .artifacts/Sonnenschmied-Reimport.blend
```

Die Armatur enthält Max’ 27 Grundknochen sowie zwei Gelenke für das Tuch und zwei für die Blickrichtung. Das Gesicht bietet `Blink_L`, `Blink_R`, `Smile_L`, `Smile_R` und `JawOpen`. Die Zahnreihe folgt der Würfelpose über einen weiteren Shape Key. Den Würfel trägt `SunGrip` an `HandL`. Im Spiel steuert `present` seine Skalierung. Er besitzt keine Trefferlogik.

Der wadenlange Umhang trägt ein Sonnenmotiv und folgt mit `DrapeUpper` und `DrapeHem` der Körperdrehung. `CastGold` umfasst die Arme bis zu den Fingerspitzen.

Das Skript `scripts/assets/sonnenschmied-motion.mjs` erzeugt den eigenen Schlag `punch` mit Ausfallschritt, Hüftdrehung und Faustschluss über `Fist_R`. `shared/partyArena.ts` wertet Treffer im ersten Simulationsschritt des Schlags. Durch das Ausholen erreicht die Faust nach 0,21 Sekunden den sichtbaren Streckpunkt. Nach 0,60 Sekunden endet der Clip.

`scripts/assets/sonnenschmied-actions.mjs` beschreibt Sonnenjubel, Schmiedetanz, Stemmen, Abfangen und Vorstoß. Die Posen enthalten die Tuchbewegung, beim Jubel und Tanz auch das Lächeln. Die Beinstellung wird beim Export berechnet. Tanz und Stemmen laufen als Schleifen. [Zuordnung im Spiel](../../../docs/minigames/figuren-rigged.md#sonnenschmied).

## Unity

Projektversion 6000.6.10f1 mit glTFast 6.21.0 und URP 17.6.0. Der [gemeinsame WebGL-Build](../../../UnityGames.md#sonnenschmied-in-den-gemeinsamen-build-aufnehmen) erzeugt Prefab und Animator für diese Figur. Im geöffneten Editor baut **GSG → 4b Eigene Figuren** beide Eigenfiguren neu. Die opaken Skinned Meshes bekommen den Konturpass. Im Schulterkampf kommen nur Jubel und Tanz aus der eigenen Datei, die übrigen Sonderzustände aus `max_fight.glb`.

## Herkunft

Körper und Kopf verwenden **Universal Base Characters** von Quaternius (CC0), mit Bearbeitungen aus dem Q-Kopf des Projekts. Das Skelett und die Grundbewegungen stammen von Wikinger Max aus GoldenSchmidtGames. Kostüm, Ausrüstung, Gesichtsbearbeitung und Würfelpose wurden für den Sonnenschmied nach den drei lokal bereitgestellten Vorlagen erstellt. Profil, Rückseite und verdeckte Kostümpartien sind Rekonstruktionen.

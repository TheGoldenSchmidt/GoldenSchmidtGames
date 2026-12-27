# Animierte Figuren (Rigged Characters)

Skelettfiguren in der vorhandenen Three.js-Architektur. Register/Freigabe: [Figuren](../approved-character-design.md). Gerätetest offen.

Die [Kampfanimationen](kampfanimationen.md) umfassen 42 Bewegungen je Skelett. Super Schulterkampf nutzt die Kampfposen in Web und Unity.

## Quellen (Quaternius, CC0)

In `src/3DModels/` liegen die benötigten Quaternius-Quelldaten. Für die Körper und Frisuren
verwenden die Generatoren glTF mit den zugehörigen Binärdateien, für die Texturen
`Base Characters/Textures` und für die Animationen die beiden GLBs ohne Root Motion
(`UAL1_Standard.glb`, `UAL2_Standard.glb`). Der Webserver braucht diese Rohdaten
nicht im Docker-Build. Die fertigen Web- und Unity-Modelle bleiben im Projekt.

Weitere Exportvarianten wie die UAL-FBX, Root-Motion-Dateien, die Beispielpuppe
und Frisuren ohne Kopfbindung sind im [vollständigen Quellstand](https://github.com/TheGoldenSchmidt/GoldenSchmidtGames/tree/acbcde5c7f9cd124212d1c1c406ffe15ef74f665/src/3DModels)
wiederzufinden. Bei Bedarf aus einem vollständigen Klon in ein separates Archiv
exportieren. Vor einer späteren Bereinigung der Git-Historie dieses Archiv extern sichern.

```sh
git archive --format=zip --output=../GSG-Quaternius-acbcde5.zip acbcde5c7f9cd124212d1c1c406ffe15ef74f665 -- "src/3DModels/Universal*"
```

| Paket | genutzt |
| --- | --- |
| Universal Base Characters [Standard] | Superhero Male/Female (Körper, Augen, Brauen), Frisuren *Rigged to Head Bone* |
| Universal Animation Library [Standard] (UAL 1) | Stehen, Joggen, Sprinten, Schieben, Sprung (Start/Schleife/Landung), Treffer, Tanz, Rolle |
| Universal Animation Library 2 [Standard] | Dash, Rückstoß, Rutschen, Jubel |

Alle teilen dasselbe 65-Knochen-Skelett; jede Animation passt auf jede Figur.

## Erzeugen

```bash
python3 scripts/assets/build-character-textures.py
node scripts/assets/build-characters.mjs
npm run build && node scripts/assets/render-rigged-portraits.mjs   # Vorschaubilder public/characters/rig_*.png
python3 scripts/assets/portraits-webp.py   # daraus die WebP-Fassungen, die die App lädt
```

Ergebnis in `public/models/` (im PWA-Cache):

| Datei | Inhalt |
| --- | --- |
| `body_m.glb`, `body_f.glb` | gehäutete Körper ohne Texturen, mit Kleidungsbereichen je Eckpunkt (≈ 720 KB je Körper) |
| `hair_*.glb` | zwei Frisuren und ein Bart am selben Skelett |
| `anims.glb` | benötigte Animationen auf einem nackten Skelett (≈ 290 KB): dazu Klettern (`ClimbUp_1m`, daraus beim Laden auch die Hängepose), Hocken (stehend und gehend), Fahren (`Driving_Loop` für Bumper Mayhem) und „Hintern zeigen“ (`taunt`, kein Bibliotheksclip: von Claude als Posen gesetzt, `kitTaunt` in `scripts/assets/max-animation-styles.mjs`) |
| `tex/body_<m|f>_<light|dark>.jpg` | Haut/Kleidung 512 px |
| `tex/outfit_<m|f>.png` | Maske der Kleidung (grau, ungesättigt) |
| `tex/hair_1.jpg`, `hair_2.jpg`, `eye.jpg` | Haar (graustufig) und Augen |

Optimierung: nur benötigte Clips; Finger-, Blatt- und Skalierungsspuren
entfernt; Schlüsselbilder auf ≈ 20/s ausgedünnt; doppelte Eckpunkte
zusammengefasst; Normal- und Rauheitskarten weggelassen (bei dieser
Kameradistanz ohne sichtbaren Gewinn). Getrennte Dateien halten die
Knochennamen eindeutig.

`compactGlb` (`scripts/assets/compact-glb.mjs`) speichert Clip-Pakete, Max, den
Sonnenschmied und The Hot Mili beim Erzeugen kompakt: gleiche Zeitreihen nur einmal,
Drehungen als 16-Bit-Zahlen, bei Figuren mit `mesh: true` auch Normalen, Farben und
Gewichte (`KHR_mesh_quantization`, ohne Decoder). Gemessen bleibt jede Ecke in Ruhe und
Bewegung innerhalb von 0,05 % der Figurgröße. Eckpositionen bleiben exakt: schon
0,02 mm Rundung lassen den Körperlöser anders greifen (`combat-solid-test.ts`).
Nicht für `body_*` und `hair_*`: `riggedFigure.ts` verschmilzt sie mit erzeugten Teilen.

## Laufzeit (`src/three/riggedFigure.ts`)

- `loadCharacterKit()` lädt alles einmal; `riggedFigure(kit, gewählt, platz, farbe, höhe)`
  baut die gewählte Figur (`RIGGED_SPECS`) oder – bei klassischer Wahl – einen
  der sechs Menschen nach Farbplatz.
- **Menschen:** Körper, Hautton, Frisur und Haarfarbe (das Haar ist graustufig
  und wird wie in den Quell-Engines eingefärbt). Ohne Outfit nimmt die Unterwäsche
  die Spielerfarbe an (Maskentextur).
- **Outfits ohne neue Texturen:** Der Build schreibt je Eckpunkt Kleidungsbereiche
  aus den Knochengewichten (`_ga`: Shirt, Ärmel, Shorts, Hosenbeine; `_gb`: Schuhe,
  Handschuhe). Der Shader färbt sie ein (fest oder Spielerfarbe), kann sie weiten
  und den Hautschatten ausblenden.
- **Stoff/Ketten** (`src/three/garments.ts`): Hoodie/Hose aus zugeschnittenem, geweitetem Körpernetz mit denselben Skelettgewichten; je Körpertyp teilen. Saum an Hüfte, Zubehör auf gemessener Stoffoberfläche. Kette als gebundenes Netz mit Gewichten der Stoffstelle darunter, G/£ gemäß Freigabe. Verdeckte Füße nicht doppelt zeichnen.
- **Starres Zubehör** ist je ein eigenes Teil, im Ruhezustand platziert und an
  einen Knochen gehängt: Cap, Beanie, Sonnenbrille, Sneaker, Stern-Emblem,
  Heldenmaske.
- **Comic-Look:** gestufte Schattierung (`MeshToonMaterial`), dunkle Kontur als
  umgestülpte Hülle, Knochen-Skalierung für großen Kopf, Hände und Füße (die
  Animationen enthalten keine Skalierung, sie bleibt erhalten).
- **Zeichenaufwand:** starre Teile mit gleichem Material am selben Knochen werden
  zu einem Netz zusammengefasst (gemischte Sechsergruppe in der klassischen Arena:
  257 statt 393 Zeichenaufrufe).
- `AnimationMixer` mit weichen Übergängen: Dauerzustände (stehen, joggen,
  sprinten, schieben, Luft, rutschen, tanzen, klettern, hängen, hocken, fahren) und Einmal-Aktionen (Dash,
  Treffer, Schlag, Absprung, Landung, Rutschbeginn, Jubel, Niederlage). Einmal-Aktionen
  lassen sich schneller und ab einem Versatz abspielen und vorzeitig beenden (`stopShot`,
  z. B. bei der Landung: `Jump_Start` dauert 1,33 s, ein Sprung nur ≈ 0,7 s).
  Körperanimationen laufen auch bei reduzierter Bewegung, weil sie Aktionen
  erklären; Wackeln, Funken und Wippen entfallen dort.
- Größe aus der Stehpose (ohne Antennen, Hörner, Kontur); Figuren blicken
  entlang +Z (über die Zehenknochen geprüft).
- **Alle übrigen 3D-Szenen** (Insel, Intros, klassische Arenen, Bomb Arena, Tank
  Trouble, Floor is Lava, Vorschau-Bühne) erhalten animierte Figuren über einen
  Adapter in `src/figures/character.ts` hinter derselben Schnittstelle wie die
  klassischen Figuren; `loadFigure`/`preloadFigures` laden dafür das Kit. Der
  Adapter spielt beim Absprung `jumpStart`, in der Luft `air`, beim Aufsetzen
  `land`; Höhenwechsel unter 150 ms (eigene Vorhersage trifft auf den Raumzustand)
  lösen nichts aus. In der Arena steht der laufende Zustand als `anim` in `data-actors`.

## Eigene Modelle (Wikinger Max)

Eigene Figuren mit eigenem Skelett, eigenen Clips und Farbpalette, z. B. aus Blender als FBX. Quelle `src/3DModels/Max Hornhelm/` (FBX mit 21 Knochen, 32 976 Dreiecken, Clips Idle, Run, Jump, Punch; Palette 256 px).

```bash
node scripts/assets/build-own-figures.mjs            # --inspect zeigt Maße, Hierarchie und Hüftverlauf
npm run build && node scripts/assets/render-rigged-portraits.mjs rig_max
```

- Ergebnis: `public/models/max_hornhelm.glb` (≈ 1,1 MB: gemeinsame Eckpunkte, Knochenindizes als Byte, Gewichte 16 Bit, nur Rotationen plus Hüftposition) und `tex/max_hornhelm.png`. Das Skript prüft Blickrichtung +Z und bricht bei unbekannten Materialien oder bewegten Spuren außer der Hüfte ab.
- Unity bekommt dieselbe Figur mit 11.944 Dreiecken (`unityError` in `OWN_FIGURES`): Es entfallen nur Dreiecke, ohne die sich die Oberfläche um höchstens 2 mm verschiebt (Figur 2 m groß). Knochen, Gewichte, Palette und Clips bleiben gleich. Ab 3 mm bekommt der Helmrand sichtbare Flecken.
- Prototyp-Skelett (27 Knochen, `rig` in `OWN_FIGURES`, `upgradeRig`): Das Skript ergänzt das 21-Knochen-Skelett der Quelle um
  - `Root`: Bodenknochen unter der Hüfte, erstes Gelenk der Haut; ruht im Ursprung des Rigs, daher bleiben die Hüftpositionen der Clips gültig.
  - `UpperChest`: dritter Rückenknochen zwischen `Chest` und `Neck` (Namen wie Unitys Humanoid), trägt Hals und Schultern; die Brustgewichte gehen oberhalb von 1,22–1,38 m weich auf ihn über.
  - `ThumbL/R` und `FingersL/R`: Daumen und Fingergruppe. Die Fäuste der Quelle bestehen aus getrennten Teilen (Handfläche, Daumen, vier Finger); jedes Teil folgt starr seinem Knochen, der Drehpunkt liegt am Ansatz (Daumenwurzel, Knöchel). Damit gehen Daumen hoch, festere oder lockere Faust und Greifen; eine flache, offene Hand braucht ein neues Handmodell mit gestreckten Fingern.
  Neue Knochen ruhen ohne Drehung: Clips ohne Spuren für sie bewegen die Figur wie vorher (geprüft: alle Clips, Abweichung < 0,001 mm).
  Unity: Nach einem Skelettwechsel erneuert `GSG → 4b` Prefab und Controller von `rig_max`. Der WebGL-Build braucht erst dann einen Neubau, wenn die Spiel-Clips die neuen Knochen bewegen.
- Clips: `idle`, `run` (auf der Stelle), `jump` (ganzer Sprung mit ≈ 0,2 m Hüfthub), `punch` und für die Spiele die Sprungteile `jumpStart`, `air` (gehaltene Gipfelpose) und `land`. In den Sprungteilen ist die Hüfte auf Standhöhe begrenzt, weil die Spielphysik die ganze Figur hebt; sonst wäre der Sprung doppelt so hoch.
- Laufzeit: `RIGGED_SPECS` mit `kind: "own"`. `OWN_LOOPS`/`OWN_SHOTS` legen die Spielzustände auf die eigenen Clips: Stehen → `idle`, Joggen und Sprinten → `run` (Sprinten schneller), Luft → `air`, Absprung, Landung und Schlag auf ihre Clips, „Hintern zeigen“ auf `taunt` (nur im Stil Claude; das Modell selbst hat keinen, dort steht Max). Alles, wofür das Modell keine Animation hat, steht: Dauerzustände (Klettern, Hängen, Rutschen, Schieben, Hocken, Tanzen, Fahren) nutzen `idle`, Einmal-Aktionen (Treffer, Hechten, Rolle, Jubeln, Ausscheiden) eine kurze Stehpose (0,6 s), danach läuft der Dauerzustand weiter. Materialien `fabric` (matt) und `hardware` (leicht glänzend) teilen sich die Palette; keine Spielerfarbe.
- Laden: nur wenn die Figur gewählt ist (`loadCharacterKit(ids)` über `loadFigure`/`preloadFigures`). Fehlt das Modell trotzdem, erscheint eine Ersatzfigur nach Farbplatz.
- Unity: Das Skript legt dieselbe Figur zusätzlich nach `unity/GoldenSchmidtUnity/Assets/GSG/Models/` (ein Material `palette` für die Kontur als zweites Material, V-Koordinate auf glTF-Ursprung gespiegelt). `GSGSetup.OwnFigures` (Menü GSG → 4b) baut daraus `Resources/GSG/Figures/rig_max.prefab` mit eigenem Animator: dieselben Zustandsnamen wie bei den Basismenschen, Laufen/Sprint, Sprungteile und Schlag auf Max' Clips, alles andere auf `idle`. `Figure.OwnIds` lässt die Wahl aus der App (`?figur=`, online `figure`) zu; Bots bleiben Basismenschen. Für den Super Schulterkampf kommen die Kampfzustände `k_*` (`GSGSetup.FightStates`) dazu: Basismenschen aus `fight_anims.glb` (weitere Clips der Universal Animation Library, z. B. Schwertschläge, Pistole schießen/nachladen, Zauber, Schild, Wurf, Trank), Max und TheGoldenSchmidt aus `max_fight.glb` mit denselben Clips, nach dem Quaternius-Stil (unten) auf sein Skelett übertragen; das Modell bleibt unverändert. Erzeugung: `node scripts/assets/build-fight-anims.mjs`. Nach Modelländerungen Skript, GSG → 4b und einen neuen WebGL-Build ausführen ([UnityGames](../../UnityGames.md)).

### Animationsstile (Prototyp Max)

Max ist der Prototyp für weitere Menschen auf einem eigenen Skelett. Die Galerie vergleicht dafür drei Stile (`src/three/animationStyles.ts`); die Spiele nutzen weiter nur die Clips des Modells (Ausnahme: die Kampfzustände in Super Schulterkampf, siehe oben).

| Stil | Herkunft | Clips |
| --- | --- | --- |
| Codex | mit dem Modell geliefert (`max_hornhelm.glb`) | idle, run, jump, jumpStart, air, land, punch |
| Claude | als Posen im Figurenraum gesetzt, Beine per Zwei-Knochen-IK (Füße bleiben stehen), Catmull-Rom zwischen den Schlüsseln; nutzt `UpperChest`, Daumen und Finger | dieselben Namen und Rollen, dazu `taunt` (Hintern zeigen, 2,8 s) |
| Quaternius | alle 23 Spielzustände aus `anims.glb`, übertragen | Namen wie die Spielzustände |

```bash
node scripts/assets/build-max-styles.mjs   # schreibt public/models/lab/max_hornhelm.{claude,quaternius}.glb
```

- Quelle der Bewegungen: `scripts/assets/max-animation-styles.mjs`. Die Übertragung nimmt je Max-Knochen die Weltdrehung seines Quaternius-Knochens gegenüber dessen T-Pose (drei Rückenknochen je Skelett), richtet vorher die Knochenrichtungen beider T-Posen aufeinander aus und verschiebt die Hüfte im Verhältnis der Beinlängen. Daumen und Fingergruppe folgen `thumb_02`/`middle_01` als Änderung gegenüber einer Quaternius-Faust (erstes Bild von `idle`), weil Max' Hände als Fäuste modelliert sind; höchstens 45°. So zeigt Jubeln den Daumen hoch.
- Die Dateien enthalten nur Knochen und Clips (Spuren nach Knochennamen) und liegen nicht im PWA-Cache; die Galerie lädt sie beim ersten Antippen des Stils. Die Größe der Figur richtet sich in jedem Stil nach Max' eigener Stehpose.
- In der Galerie bleibt der laufende Zustand beim Stilwechsel erhalten, wenn der Stil ihn hat; sonst steht Max.

### Nachgeladene Figuren und Entwürfe

Varianten zum Vergleich, z. B. wie gut ein Modell nach Foto gelingt. Sie stehen in `LAB_FIGURES`/`FIGURE_SPECS` (`src/three/riggedFigure.ts`). The Hot Mili und die fünf [Schmiede-Figuren](#schmiede-figuren) stehen in `CHARACTERS` (`shared/characters.ts`): Alle können sie wählen, und Spiele laden ihre Datei beim ersten Bedarf wie die eines eigenen Modells (`loadFigure`, `figureCharacter`). Die übrigen Entwürfe sind nicht wählbar und nicht in Unity; `loadCharacterKit` lädt sie nur mit `{ lab: true }` (Galerie). Ohne geladene Datei zeigt `riggedFigure` einen Basismenschen. Unity lädt die wählbaren zur Laufzeit aus derselben Datei (`LabFigures.cs`, [UnityGames](../../UnityGames.md#regeln)). Dateien in `models/lab/`, `models/tex/lab/` und `characters/lab/`, nicht im PWA-Cache; die Galerie lädt sie beim ersten Antippen.

- `lab_max_claude` – Wikinger Max (Claude): unabhängig vom Codex-Modell von Claude nach einem Foto modelliert, auf Max' Skelett (27 Knochen, gleiche Eltern) mit seinen Clips und allen drei Stilen. Formen als Abstandsfelder in `scripts/assets/build-max-claude.mjs` (Werkzeuge `scripts/assets/sdf-model.mjs`: Glättung, Netz, verdeckte Flächen entfernen, Vereinfachen), Gewichte nach Körperzonen, Hände mit offenen Fingern. Das Gesicht ist gemalt: Bartstoppeln, Brauen, Lidstriche, Lippen, Zähne und Iris liegen in einer 512-px-Textur (oben die Farbfelder à 16 px, darunter Augen- und Gesichtsbereich), die das Skript beim Bauen auf die Kopfform projiziert. Ergebnis ≈ 42 000 Dreiecke, 1,3 MB plus 111 KB Textur. Die Fotos liegen nicht im Repo.
- `lab_max_q` – Wikinger Max (Q-Kopf): derselbe Entwurf (Körper, Kleidung, Brille), aber mit dem Kopf der Quaternius-Grundfigur *Superhero Male* (Universal Base Characters, CC0) aus `public/models/body_m.glb`, damit Wangen, Kinn, Nase und Lider natürlicher wirken. `scripts/assets/max-quaternius-head.mjs` setzt ihn an den Augen auf Max' Kopf, formt ihn nach den Fotos um (volleres Untergesicht, breitere Nasenspitze, Lächeln mit geöffneten Lippen, entspanntere Lider) und malt die Haut neu: hellerer Teint, Bartstoppeln mit Schnurrbart, gerade Brauen (statt des Brauennetzes der Vorlage), graublaue Iris. Grundlage ist die Farbtextur der Vorlage aus `src/3DModels/Universal Base Characters[Standard]/`, halb aufgelöst in einer 1024 × 512-Textur (links Gesicht, rechts Farbfelder und Iris). Zähne als eigene Teile, der Hals unter dem Kinn entfällt (Kapuze und Hoodie verdecken ihn). Ergebnis ≈ 42 000 Dreiecke, 1,3 MB plus 342 KB Textur.

- **Größe klein halten:** Formen ohne Rauschen (das verhindert Vereinfachung), Vereinfachungsfehler je Teil nach Sichtbarkeit (Kleidung 1,2–2 mm, Gesicht 0,3 mm, Hände 0,3 mm), Details als Farbe statt Geometrie, UV und Gewichte als 16-Bit-, Knochenindizes als 8-Bit-Werte. Der Baubereich (`box`) jedes Teils muss die Form ganz umschließen, sonst werden Spitzen abgeschnitten.
- **Filterung:** `paintedTexture` in den Modell-Extras schaltet in `ownModel` weiche Filterung mit Mipmaps ein; reine Farbpaletten (Codex-Max) bleiben scharf (`Nearest`).

- `lab_mili` – The Hot Mili, wählbar für alle, nie Bot oder Zufallswahl: nach Codex' ursprünglicher v4 (Körper, Kopftopologie und Zähne aus MakeHuman, CC0) von Claude in `scripts/assets/build-mili.mjs` gebaut. Haut, Hände, Nägel, Kleid mit eingefassten Kanten und Falten, Halskette und Tattoos entstehen in `scripts/assets/mili-body.mjs` neu: Codex' Körper und Kleid werden nach den Maßänderungen zu geglätteten Abstandsfeldern (`sdf-model.mjs`), bekommen Einzelheiten (Schlüsselbeine, Knie, Knöchel, Fingerknöchel) und ein neues Netz mit Schattierung in den Eckpunktfarben; von seinen Netzen bleiben nur die Zähne. Codex' Figur stand in Absatzschuhen; Milis Füße stehen flach in Latschen, deren Farbe dem Kleid folgt (`scripts/assets/mili-feet.mjs`), und die ganze Figur steht um den Absatz tiefer. Zwischen den Brüsten bleibt die Haut eine scharfe Kante, der Stoff überspannt sie. Skelett: Max' Prototyp-Skelett mit der Ruhelage an Codex' Gelenken plus `BreastL`/`BreastR` am `UpperChest` und `GluteL`/`GluteR` an der Hüfte (31 Knochen, Codex' Gewichte darauf umgelegt). Die Brustknochen tragen nach Lage um eine Achse durch jede Brust die ganze Wölbung voll (nur zum Brustkorb hin auslaufend, weicher Übergang in jede Richtung), sodass die Brust als Ganzes schwingt, statt sich zu verbiegen; das Kleid übernimmt den Anteil der Haut darunter, damit die Haut nirgends durch den Stoff drückt. Aus demselben Grund folgt der Stoff an Ausschnitt, Armausschnitten und Saum den Gewichten der Haut darunter. Brüste runder und weniger weit vorn (die Haut rückt zu einer Kuppel auf dem Brustkorb, was darauf liegt folgt ihr), danach samt Stoff um rund ein Achtel verkleinert (`BREAST.size`). Po größer und runder als bei Codex (`BOTTOM`); die Pobacken hängen an `GluteL`/`GluteR`, die zwei Drittel der Oberschenkeldrehung mitgehen (`follow`-Extras, `followers` in `riggedFigure.ts`), und die Hüftgewichte laufen über ein breites, geglättetes Band vom Becken zum Bein, damit beim Laufen keine Falten reißen. Haut, die ganz unter dem Kleid läge, fehlt in der Datei, weil ihre großen Dreiecke durch den Stoff drückten. Lippen um rund ein Achtel kleiner als geformt (`smallerLips`). Am Halsansatz liegen Kopf und Körper auf derselben Fläche und die Körperhaut geht in den Gesichtston über. Silberner Ring durch den linken Nasenflügel. Materialien und Texturen aus Codex' Datei stecken in `lab/mili.glb` (`textured` im Spec, eingebettet mit `scripts/assets/glb-embed.mjs`; `embeddedImages` dekodiert die Bilder direkt aus den Bytes, weil die CSP `blob:`-Adressen sperrt). Clips: Stehen von Codex, alle übrigen Claudes Posen (wie bei Max, mit „Hintern zeigen“), auf Codex' lockerere Standhöhe abgesenkt (`claudeClips` mit `standHips`; die Knie beugen sich per IK), dazu der Quaternius-Stil `lab/mili.quaternius.glb`. Aussehen (`looks` in den Extras der Wurzel; `looksOf` und `setLook` in `riggedFigure.ts`, in der Galerie unter „Aussehen“): sieben Farben des Kleids (Kopien von Codex' Kleidzellen in freien Zeilen seiner Palette, die Farbe verschiebt die Textur); die erste, Mandarine, ist der Standard in Galerie, App und Unity. Gesicht nach einem Foto geformt (`scripts/assets/mili-photo.mjs`) und bemalt (`mili-photo-paint.mjs`), mit eigenen Augen, Wimpern und Nasenring. Brauner, kinnlanger Bob mit durchscheinendem Pony nach demselben Foto (`scripts/assets/mili-bob.mjs`): ein gemeinsamer Schnitt, darauf dunkle Unterlage, überlappende Strähnen und Pony, alles deckend; er hängt am Kopf, der Verlauf vom Ansatz zur Spitze mit hellen Strähnen liegt in der Textur. 44 917 Dreiecke; 2,0 MB plus 880 KB Stil. Die Referenzbilder liegen nicht im Repo.
- **Brustfeder:** `breastSprings` (`riggedFigure.ts`) gibt jedem Knochen `Breast[LR]` eine gedämpfte Feder (`BREAST_SPRING`: 3 Hz, Dämpfung 0,38, höchstens 0,38 rad, weich begrenzt). Sie folgt der Bewegung des Brustkorbs mit Verzögerung. Die Knochen-Extras legen die Spitze fest (`spring.tip`). Ein Ortswechsel der Figur startet die Feder neu. Bei reduzierter Bewegung bleibt die Feder aus und die Körperanimation läuft unverändert weiter.

```bash
node scripts/assets/build-max-claude.mjs                    # public/models/lab/max_claude.glb und tex/lab/max_claude.png
node scripts/assets/build-max-claude.mjs --quaternius-kopf  # public/models/lab/max_claude_q.glb und tex/lab/max_claude_q.png
node scripts/assets/build-mili.mjs                          # public/models/lab/mili.glb und mili.quaternius.glb
```

#### Schmiede-Figuren

Fünf Figuren von Claude (`FORGE_FIGURES` in `riggedFigure.ts`), alle in den Spielen wählbar:

| Kennung | Figur | Dreiecke | Datei | Knochen |
| --- | --- | ---: | ---: | ---: |
| `lab_schmidt_forge` | TheGoldenSchmidt: Sonnenschmied mit Lederschürze, Schulterplatte, glühendem Schmiedearm und Umhang | 43.673 | 3,1 MB | 40 |
| `lab_max_forge` | Wikinger Max: gesteppte Jacke mit Fellkragen, Kapuze unter dem Hornhelm, Wadenwickel | 41.221 | 3,1 MB | 27 |
| `lab_lil_forge` | Lil Schmidt: Strickmütze, Kapuzenpullover, Goldkette; Mütze und Hose in Spielerfarbe | 43.407 | 2,9 MB | 27 |
| `lab_kroesus` | Krösus, neue Figur: König aus erkaltender Lava, dessen Berührung zu Gold wird; glühende Risse, Krone, versengter Umhang | 44.251 | 4,3 MB | 40 |
| `lab_goldie_forge` | MC Goldie: offene Collegejacke mit Lederärmeln, Schirmmütze, Goldrandbrille, Gliederkette mit G-Medaillon und goldenes Mikrofon; Jacke und Mützenschirm in Spielerfarbe | 43.825 | 3,0 MB | 27 |

- **MC Goldie** entsteht ohne Python und Blender mit `node scripts/assets/build-goldie.mjs` (rund 80 Sekunden, `--grob` für eine schnelle Vorschau): Formen als Abstandsfelder (`sdf-model.mjs`), Farbe, Relief und Material malt `atlas-paint.mjs` auf eine Textur. Kopf und Fäuste stammen von `lil_forge`, umgeformt und neu bemalt.
- **Entstehung der übrigen:** `scripts/assets/forge/` baut jede Figur in Python: Formen als Abstandsfelder und Flächen (`shapes.py`, `anatomy.py`, `garments.py`), ein feines Modell mit bis zu 1,5 Mio. Dreiecken, daraus ein vereinfachtes mit gebackener Normal- und Verdeckungskarte (`forge.py`, Blender als `bpy`), Farbe, Rauheit und Metall gemalt auf die gebackenen Karten (`paint.py`). Der Kopf geht auf die CC0-Grundfigur von Quaternius zurück und ist je Figur umgeformt.
- **Skelett:** Max' 27 Knochen, dadurch passen seine Clips, Stile und Kampfpakete. Schmidt und Krösus haben zusätzlich `PauldronR` und zwölf `Cape`-Knochen in vier Ketten am oberen Rückenknochen.
- **Umhang:** `clothChains.ts` bewegt die Ketten mit Trägheit, Schwerkraft, Körper- und Bodenkontakt. In Standbildern und bei reduzierter Bewegung hängt er ruhig, in Unity folgt er starr dem Rücken.
- **Materialien:** eine Textur je Karte für die ganze Figur (`main`), Brillengläser (`glass`) und bei Lil ein Material `tint`, das die Spielerfarbe annimmt. Nur die Farbkarte hat 2048 Pixel, Relief, Material und Glut 1024. Normalen liegen als Bytes vor (`KHR_mesh_quantization`); three.js und glTFast lesen das ohne Zusatz.

```bash
python3 -m venv /tmp/forge-venv && /tmp/forge-venv/bin/pip install bpy numpy scipy scikit-image pillow   # nicht im Projekt
/tmp/forge-venv/bin/python -B scripts/assets/forge/build.py schmidt   # auch wikinger, lil, kroesus; je knapp 2 Minuten
```

Die Porträts `public/characters/lab/<id>.webp` (Vorlage daneben als PNG) zeigen die Figuren auf derselben Bühne wie die Auswahlporträts (`CharacterPreview`); `render-rigged-portraits.mjs` erreicht sie nicht; die Figurenwahl nutzt dieselben Porträts (`characterPortrait`).

## Sonnenschmied

**TheGoldenSchmidt** ist mit `rig_sonnenschmied` eigenständig wählbar. Galerie und Spiel laden dieselbe portable GLB mit eingebetteten Gesichts- und Stofftexturen. Joggen verwendet `walk`, Sprinten `run`. Im Spiel verwenden `jumpStart`, `air` und `land` die bestehende Sprungphysik. Neben dem Heldenschlag (`punch`) hat er eigene Clips für Schieben (`push`), Hechten (`dash`), Treffer (`hit`), Jubeln (`cheer`) und Tanzen (`dance`). Die Galerie bietet zusätzlich den ganzen Sprung und die Würfelpose mit Lächeln. Alle anderen Spielaktionen folgen den Fallbacks der Eigenfiguren.

[Blender-Quelle, Export und Herkunft](../../src/3DModels/Sonnenschmied/README.md). Der [gemeinsame WebGL-Build](../../UnityGames.md#sonnenschmied-in-den-gemeinsamen-build-aufnehmen) enthält das Prefab und den Animator des Sonnenschmieds. Sumo Smash nutzt `dash` für den Vorstoß und `hit` für Treffer. Auf dem Unity-Brett von Roll It Up! jubelt er beim Münzgewinn und tanzt beim Sieg. Der Gerätetest mit einer und sechs Figuren steht noch aus.

## Figurengalerie

Entwickler und Admins öffnen sie über die Schatztruhe im Startbild (`HomeScreen.tsx`, Tippfläche `.expedition-chest` folgt der gemalten Truhe bei jeder Bildschirmgröße). Für Spieler und Gäste ist die Truhe nur Bild. Ansicht `src/screens/FigureGalleryScreen.tsx`, Bühne `src/three/figureGallery.ts` (eine WebGL-Fläche, Figur auf kleiner schwebender Insel).

- Alle Skelettfiguren als Portraitleiste: zuerst die Figuren der Spiele, dann Ersatzfiguren und Entwürfe. Klassische `alpha_*`-Figuren fehlen, weil sie kein Skelett haben.
- Die Clips der Figur mit deutschem Namen, Kennung und Länge: aus `anims.glb` alle 23, bei eigenen Modellen deren eigene (Max: Stehen, Laufen, In der Luft, Springen, Absprung, Landung, Schlagen; „Hintern zeigen“ ist ausgegraut, solange der Stil keinen Clip dafür hat). Bei Max und seinen Entwürfen wählt „Animationsstil“ zwischen Codex, Claude und Quaternius (siehe oben), bei The Hot Mili zwischen Claude und Quaternius. Dauerzustände wechseln die Schleife, Einmal-Aktionen laufen einmal und kehren zurück. Die Namen stehen in `src/figures/riggedAnimations.ts`; neue Clips in `LoopState`/`OneShot` kompilieren erst mit Namen.
- Bei Figuren mit Kampfpaket und bei The Hot Mili öffnet **Kampf-Pilot öffnen** alle Kampfanimationen nach Themen, mit Effekten, Gegner und älteren Fassungen zum Vergleich ([Kampfanimationen-Pilot](kampfanimationen-pilot.md)).
- Pause, Tempo 1×/½×/¼×, Drehen (auch durch seitliches Ziehen), Spielerfarbe. Die Kamera hebt sich mit der Hüfte, damit Hochziehen im Bild bleibt.
- Zoom bis 6× mit zwei Fingern oder +/−: Die Kamera geht dabei von der ganzen Figur zum Gesicht und folgt dem Kopfknochen durch jede Animation (Quaternius-Kopfknochen am Kiefer, Max' Prototyp-Skelett an der Nase; große Köpfe halten mehr Abstand). Vergrößert verschiebt Ziehen nach oben/unten den Ausschnitt. Der Zoom bleibt beim Figurwechsel, damit Gesichter gleich groß vergleichbar sind.
- „Aussehen“ bei Figuren, die es mitbringen (The Hot Mili mit der Farbe des Kleids): wechselt ohne Neustart der Animation und bleibt je Figur beim Figurwechsel erhalten.
- „Aufbau“ nennt Grundkörper, Haar, Kleidung, Zubehör, Herkunft, Knochen (bei eigenen Modellen mit Namen) sowie die sichtbaren Netze und Dreiecke als Maß für neue Modelle.
- Ohne WebGL steht das Portrait auf der Bühne; Auswahl und Angaben bleiben nutzbar.

## Szenen

Sumo: Dohyo/Kamera für alle, Kontakt-, Stoß- und Ring-Out-Animation. Chaos Run: getrennte Spuren/Verfolgerkamera, Hindernisse zeitlich an Regeln koppeln, Brücken je Läufer. Bumper: Fahreranimation. Parcours: Klettern/Hängen/Sprung/Hechten/Ducken. Eigene Figur markieren; reduzierte Bewegung entfernt Dekoration.

## Prüfungen

Playwright `phone`: betroffene Spiele mit Figuren, Bedienung, beiden
Bewegungseinstellungen, sechs Spielern und Rückfall ohne WebGL; Galerie und Truhenzugang
in `tests/browser/figure-gallery.spec.ts`; Wikinger Max mit Touch-Steuerung (Stehen,
Laufen, Sprung mit Landung, ein Schlag) in `approved-characters.spec.ts`, im Proberaum in
`practice-world.spec.ts`. `scripts/party-characters-test.ts` prüft eigene Modelle (Clips,
Materialien, Größe, Blickrichtung, Sprungteile ohne Hüfthub) und ihre Animationsstile (Spuren
treffen Knochen, vollständige Clips, gleiche Größe, fehlende Zustände stehen), bei Entwürfen
zusätzlich die Einschränkungen für Unity und die Figurenwahl, bei Schmiede-Figuren Max' Skelett samt Umhangknochen und ihre Materialien; für Mili, dass Unity dieselbe Datei lädt und eine gespeicherte Wahl der früheren zweiten Fassung (`lab_mili_codex`) zu ihr wird. Die Tests prüfen
höchstens 45 000 sichtbare Dreiecke und die Brustfedern beim Joggen, im Stand und mit
reduzierter Bewegung. Sie vergleichen die Gewichte von Haut und Stoff sowie die Gesäßkontur, dazu das
Prototyp-Skelett, die Netze und die Farben des Kleids.
`hot-mili.spec.ts` prüft, dass alle Mili in Figurenwahl, Vorschau und Lobby wählen können,
Mitspieler sie im Spiel sehen und sie im Schulterkampf ihre eigenen Clips spielt;
`party-test-online-test.ts`, dass Räume sie annehmen und Bots sie nie bekommen; `unity-games.spec.ts`, dass Unity sie unter der CSP lädt.
Produktionsprüfung: Figurendateien im PWA-Cache und ausgeliefert, Labordateien ausgeliefert, aber nicht im Cache.

## Leichtere Fassung für Bretter und Arenen

Wo Figuren klein und zu mehreren stehen (Bretter, Intros, Arenen, Match-Spiele außer Golden Kombat), zeichnet `riggedFigure(…, light)` die acht wählbaren Figuren mit rund einem Viertel ihrer Dreiecke (8.000 bis 12.600). Neben jedem Modell liegt dafür `<Datei>.light.bin` (rund 60 KB): eine kürzere Dreiecksliste über denselben Eckpunkten, deshalb passen Texturen, Knochen und Clips unverändert. Fehlt die Liste oder gehört sie zu einem anderen Stand des Modells, erscheint die volle Fassung. Golden Kombat, Vorschau und Galerie zeigen immer die volle. Unity lädt dieselben Listen für die Figuren aus Dateien der App (`LabFigures`), ebenfalls außer in Golden Kombat.

Nach jeder Änderung an einem wählbaren Modell neu erzeugen, sonst schlägt `scripts/light-figures-test.ts` fehl:

```bash
npx tsx scripts/assets/build-light-figures.ts
```

Werte auf echten Handys fehlen noch.

## Offen

- Gerätetest: Bildrate mit sechs gehäuteten Figuren, Ladezeit beim ersten Mal, Lesbarkeit der Hindernisse in Chaos Run.
- Umstellung der übrigen Minispiele auf eigene Skelett-Szenen (Animationen
  über den Adapter laufen dort bereits).

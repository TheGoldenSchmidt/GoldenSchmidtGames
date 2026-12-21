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
```

Ergebnis in `public/models/` (im PWA-Cache):

| Datei | Inhalt |
| --- | --- |
| `body_m.glb`, `body_f.glb` | gehäutete Körper ohne Texturen, mit Kleidungsbereichen je Eckpunkt (≈ 720 KB je Körper) |
| `hair_*.glb` | sechs Frisuren/Bart am selben Skelett (55–224 KB) |
| `anims.glb` | benötigte Animationen auf einem nackten Skelett (≈ 780 KB): dazu Klettern (`ClimbUp_1m`, daraus beim Laden auch die Hängepose), Hocken (stehend und gehend), Fahren (`Driving_Loop` für Bumper Mayhem) und „Hintern zeigen“ (`taunt`, kein Bibliotheksclip: von Claude als Posen gesetzt, `kitTaunt` in `scripts/assets/max-animation-styles.mjs`); das Skelett trägt auch Bolt und Glubschi |
| `tex/body_<m|f>_<light|dark>.jpg` | Haut/Kleidung 512 px |
| `tex/outfit_<m|f>.png` | Maske der Kleidung (grau, ungesättigt) |
| `tex/hair_1.jpg`, `hair_2.jpg`, `eye.jpg` | Haar (graustufig) und Augen |

Optimierung: nur benötigte Clips; Finger-, Blatt- und Skalierungsspuren
entfernt; Schlüsselbilder auf ≈ 20/s ausgedünnt; doppelte Eckpunkte
zusammengefasst; Normal- und Rauheitskarten weggelassen (bei dieser
Kameradistanz ohne sichtbaren Gewinn). Getrennte Dateien halten die
Knochennamen eindeutig.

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
- **Eigene Entwürfe (Bolt, Glubschi):** Grundformen auf dem nackten Skelett.
  Kürzere Beine und Arme entstehen durch skalierte Ruheabstände der Knochen; die
  Hüfthöhe der Animationen wird im selben Verhältnis skaliert.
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
- Prototyp-Skelett (27 Knochen, `rig` in `OWN_FIGURES`, `upgradeRig`): Das Skript ergänzt das 21-Knochen-Skelett der Quelle um
  - `Root`: Bodenknochen unter der Hüfte, erstes Gelenk der Haut; ruht im Ursprung des Rigs, daher bleiben die Hüftpositionen der Clips gültig.
  - `UpperChest`: dritter Rückenknochen zwischen `Chest` und `Neck` (Namen wie Unitys Humanoid), trägt Hals und Schultern; die Brustgewichte gehen oberhalb von 1,22–1,38 m weich auf ihn über.
  - `ThumbL/R` und `FingersL/R`: Daumen und Fingergruppe. Die Fäuste der Quelle bestehen aus getrennten Teilen (Handfläche, Daumen, vier Finger); jedes Teil folgt starr seinem Knochen, der Drehpunkt liegt am Ansatz (Daumenwurzel, Knöchel). Damit gehen Daumen hoch, festere oder lockere Faust und Greifen; eine flache, offene Hand braucht ein neues Handmodell mit gestreckten Fingern.
  Neue Knochen ruhen ohne Drehung: Clips ohne Spuren für sie bewegen die Figur wie vorher (geprüft: alle Clips, Abweichung < 0,001 mm).
  Unity: Nach einem Skelettwechsel erneuert `GSG → 4b` Prefab und Controller von `rig_max`. Der WebGL-Build braucht erst dann einen Neubau, wenn die Spiel-Clips die neuen Knochen bewegen.
- Clips: `idle`, `run` (auf der Stelle), `jump` (ganzer Sprung mit ≈ 0,2 m Hüfthub), `punch` und für die Spiele die Sprungteile `jumpStart`, `air` (gehaltene Gipfelpose) und `land`. In den Sprungteilen ist die Hüfte auf Standhöhe begrenzt, weil die Spielphysik die ganze Figur hebt; sonst wäre der Sprung doppelt so hoch.
- Laufzeit: `RIGGED_SPECS` mit `kind: "own"`. `OWN_LOOPS`/`OWN_SHOTS` legen die Spielzustände auf die eigenen Clips: Stehen → `idle`, Joggen und Sprinten → `run` (Sprinten schneller), Luft → `air`, Absprung, Landung und Schlag auf ihre Clips, „Hintern zeigen“ auf `taunt` (nur im Stil Claude; das Modell selbst hat keinen, dort steht Max). Alles, wofür das Modell keine Animation hat, steht: Dauerzustände (Klettern, Hängen, Rutschen, Schieben, Hocken, Tanzen, Fahren) nutzen `idle`, Einmal-Aktionen (Treffer, Hechten, Rolle, Jubeln, Ausscheiden) eine kurze Stehpose (0,6 s), danach läuft der Dauerzustand weiter. Materialien `fabric` (matt) und `hardware` (leicht glänzend) teilen sich die Palette; keine Spielerfarbe.
- Laden: nur wenn die Figur gewählt ist (`loadCharacterKit(ids)` über `loadFigure`/`preloadFigures`). Fehlt das Modell trotzdem, erscheint ein Basismensch nach Farbplatz.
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

### Entwürfe (Galerie; hot Mili auch im Spiel für Admins)

Varianten zum Vergleich, z. B. wie gut ein Modell nach Foto gelingt. Sie stehen in `LAB_FIGURES`/`FIGURE_SPECS` (`src/three/riggedFigure.ts`). Die Max-Entwürfe sind nicht wählbar und nicht in Unity; `loadCharacterKit` lädt sie nur mit `{ lab: true }` (Galerie). hot Mili (beide Fassungen) steht zusätzlich in `ADMIN_CHARACTERS` (`shared/characters.ts`, nicht in `CHARACTERS`): Admins wählen sie in jeder Figurenwahl (`AdminFigures` aus `App.tsx`, `selectableCharacters`), Räume nehmen sie an, und Spiele laden ihre Datei wie die eines eigenen Modells (`loadFigure`, `figureCharacter`). Ohne geladene Datei zeigt `riggedFigure` einen Basismenschen. Unity lädt dieselbe Datei zur Laufzeit (`LabFigures.cs`, [UnityGames](../../UnityGames.md#regeln)). Dateien in `models/lab/`, `models/tex/lab/` und `characters/lab/`, nicht im PWA-Cache; die Galerie lädt sie beim ersten Antippen.

- `lab_max_claude` – Wikinger Max (Claude): unabhängig vom Codex-Modell von Claude nach einem Foto modelliert, auf Max' Skelett (27 Knochen, gleiche Eltern) mit seinen Clips und allen drei Stilen. Formen als Abstandsfelder in `scripts/assets/build-max-claude.mjs` (Werkzeuge `scripts/assets/sdf-model.mjs`: Glättung, Netz, verdeckte Flächen entfernen, Vereinfachen), Gewichte nach Körperzonen, Hände mit offenen Fingern. Das Gesicht ist gemalt: Bartstoppeln, Brauen, Lidstriche, Lippen, Zähne und Iris liegen in einer 512-px-Textur (oben die Farbfelder à 16 px, darunter Augen- und Gesichtsbereich), die das Skript beim Bauen auf die Kopfform projiziert. Ergebnis ≈ 42 000 Dreiecke, 1,3 MB plus 111 KB Textur. Die Fotos liegen nicht im Repo.
- `lab_max_q` – Wikinger Max (Q-Kopf): derselbe Entwurf (Körper, Kleidung, Brille), aber mit dem Kopf der Quaternius-Grundfigur *Superhero Male* (Universal Base Characters, CC0) aus `public/models/body_m.glb`, damit Wangen, Kinn, Nase und Lider natürlicher wirken. `scripts/assets/max-quaternius-head.mjs` setzt ihn an den Augen auf Max' Kopf, formt ihn nach den Fotos um (volleres Untergesicht, breitere Nasenspitze, Lächeln mit geöffneten Lippen, entspanntere Lider) und malt die Haut neu: hellerer Teint, Bartstoppeln mit Schnurrbart, gerade Brauen (statt des Brauennetzes der Vorlage), graublaue Iris. Grundlage ist die Farbtextur der Vorlage aus `src/3DModels/Universal Base Characters[Standard]/`, halb aufgelöst in einer 1024 × 512-Textur (links Gesicht, rechts Farbfelder und Iris). Zähne als eigene Teile, der Hals unter dem Kinn entfällt (Kapuze und Hoodie verdecken ihn). Ergebnis ≈ 42 000 Dreiecke, 1,3 MB plus 342 KB Textur.

- **Größe klein halten:** Formen ohne Rauschen (das verhindert Vereinfachung), Vereinfachungsfehler je Teil nach Sichtbarkeit (Kleidung 1,2–2 mm, Gesicht 0,3 mm, Hände 0,3 mm), Details als Farbe statt Geometrie, UV und Gewichte als 16-Bit-, Knochenindizes als 8-Bit-Werte. Der Baubereich (`box`) jedes Teils muss die Form ganz umschließen, sonst werden Spitzen abgeschnitten.
- **Filterung:** `paintedTexture` in den Modell-Extras schaltet in `ownModel` weiche Filterung mit Mipmaps ein; reine Farbpaletten (Codex-Max) bleiben scharf (`Nearest`).

- `lab_mili` – hot Mili (Claude), **nur für Admins** (`ADMIN_ONLY`; die Galerie bekommt `admin` aus `App.tsx`, Entwickler sehen sie nicht): Codex' ursprüngliche v4 (Körper, Gesicht, Augen und Zähne aus MakeHuman, CC0; Kleid, Schmuck und Haar), von Claude in `scripts/assets/build-mili.mjs` überarbeitet. Skelett: Max' Prototyp-Skelett mit der Ruhelage an Codex' Gelenken plus `BreastL`/`BreastR` am `UpperChest` und `GluteL`/`GluteR` an der Hüfte (31 Knochen, Codex' Gewichte darauf umgelegt). Die Brustknochen tragen nach Lage um eine Achse durch jede Brust die ganze Wölbung voll (nur zum Brustkorb hin auslaufend, weicher Übergang in jede Richtung), sodass die Brust als Ganzes schwingt, statt sich zu verbiegen; Kleid und Bikini übernehmen den Anteil der Haut unter ihnen, damit die Haut nirgends durch den Stoff drückt (Codex' Brustgewichte waren auf der Haut schwach, sodass nur das Kleid schwang). Brüste runder und weniger weit vorn (die Haut rückt zu einer Kuppel auf dem Brustkorb, was darauf liegt folgt ihr). Po deutlich größer und runder; die Pobacken hängen an `GluteL`/`GluteR`, die zwei Drittel der Oberschenkeldrehung mitgehen (`follow`-Extras, `followers` in `riggedFigure.ts`), und die Hüftgewichte laufen über ein breites, geglättetes Band vom Becken zum Bein, damit beim Laufen keine Falten reißen. Unter dem Kleid liegt ein eigener, glatter Rumpf ohne anatomische Details (`scripts/assets/mili-body.mjs`), aus dem der Bikini geschnitten ist (`scripts/assets/mili-bikini.mjs`, Säume mit den Gewichten der Stoffkante); Codex' Hautstück im Schlitz an der rechten Hüfte ist ein eigenes Netz (`Slit`), das nur mit dem Kleid erscheint. Oberlippe voller, Codex' Lächeln eingebacken (keine Gesichtsformen). Am Halsansatz teilen Kopf und Körper ihre Normalen und die Körperhaut geht in den Gesichtston über; Codex' Normal-Map ist dort flach, weil sie Streifen um den Hals zeigte. Silberner Ring durch den linken Nasenflügel wie bei Codex, etwas näher an der Spitze und weiter außen. Codex' Haar bleibt mit seinen Materialien und folgt dem Kopf, unterhalb des Kiefers zunehmend der Wirbelsäule (seine Haarknochen entfallen). Materialien und Texturen aus Codex' Datei stecken in `lab/mili.glb` (`textured` im Spec, eingebettet mit `scripts/assets/glb-embed.mjs`); der Haar-Credit (*Hazel Hair* von Elvaerwyn, CC BY 4.0) steht im `copyright` der Datei und in der Galerie. Clips: Stehen von Codex, alle übrigen Claudes Posen (wie bei Max, mit „Hintern zeigen“), auf Codex' lockerere Standhöhe abgesenkt (`claudeClips` mit `standHips`; die Knie beugen sich per IK), dazu der Quaternius-Stil `lab/mili.quaternius.glb`. Aussehen (`looks` in den Extras der Wurzel; `looksOf` und `setLook` in `riggedFigure.ts`, in der Galerie unter „Aussehen“): Kleidung Kleid oder Bikini (blendet Netze ein und aus), sieben Farben für beide (Kopien von Codex' Kleidzellen in freien Zeilen seiner Palette, die Farbe verschiebt die Textur), dazu getrennt Gesicht, Frisur und Haarfarbe, jede mit jeder kombinierbar; die erste Option jeder Gruppe ist der Standard in Galerie, App und Unity: Kleid in Mandarine, „Foto“, „Bob“, Braun. Gesicht „Foto“ (nach einem Foto geformt in `scripts/assets/mili-photo.mjs`, bemalt in `mili-photo-paint.mjs`, mit eigenen Augen, Wimpern, Zähnen und Nasenring), „Claude“ oder „Codex“ (Codex' Porträt mit Augen, Brauen, Wimpern und Lippen aus `scripts/assets/mili-face.mjs`, das beide Builds nutzen; am Hals gilt Claudes Form, und sein leichtes Leuchten läuft über eigene UVs zum Körper hin aus). Frisur „Bob“ (kinnlang mit durchscheinendem Pony nach demselben Foto, `scripts/assets/mili-bob.mjs`: ein gemeinsamer Schnitt, darauf dunkle Unterlage, überlappende Strähnen und Pony, alles deckend; hängt am Kopf und blendet die Kreolen aus), „Offen“ oder „Zopf“ (Codex' Pferdeschwanz, etwas gröber unterteilt). Haarfarbe Braun, Blond oder Honigblond (Codex' Zopffarbe) für jede Frisur: umgefärbte Kopien der Haartexturen nebeneinander, per `KHR_texture_transform`; bei Zopf und Bob liegt der Verlauf vom Ansatz zur Spitze in der Textur (der Bob mit hellen Strähnen und eigenem Braunton). Die Datei enthält alle Varianten (≈ 86 300 Dreiecke); zu sehen sind höchstens 44 666 (Bikini mit Zopf). 6,8 MB plus 880 KB Stil. Die Referenzbilder liegen nicht im Repo.
- `lab_mili_codex` – hot Mili (Codex), ebenfalls **nur für Admins**. `scripts/assets/build-mili-codex.mjs` baut `public/models/lab/mili_codex.glb` (5,0 MB) aus der unveränderten [mobilen v4](../../src/3DModels/Mili%20Codex/RIG.md). `mili-codex-body.mjs` liest zusätzlich die eingecheckte `public/models/lab/mili.glb` für die rundere Brust, das größere Gesäß und die dazu passende Form des Kleids. Beim Neubau beider Modelle zuerst `build-mili.mjs` ausführen. Nur die Codex-Fassung erhält die neue Gesichtsform, Brauen, Wimpern, Augen und Lippen. Unter „Aussehen“ wechselt „Frisur“ zwischen „Braun offen“ (41.121 sichtbare Dreiecke) und „Blonder Zopf“ (44.881). In der Figurenwahl und im Spiel bleibt die erste Frisur aktiv. Das offene Haar beruht auf *Hazel Hair* von Elvaerwyn (**CC BY 4.0**, Namensnennung in Galerie, Figurenvorschau, Datei und `CREDITS.md`). Der Pferdeschwanz ist selbst modelliert.
  `delivered` behält die eingebetteten Materialien und Texturen bei. `embeddedImages` dekodiert die Bilder direkt aus den Bytes, weil die CSP `blob:`-Adressen sperrt. Die Spielfigur hat 61 Knochen, 26 Gesichtsformen und 26 Clips. Zwei Federknochen am `Chest` übernehmen die Brustbewegung. `face` setzt ein leichtes asymmetrisches Lächeln. Beim Laden beginnen Clipnamen klein (`Idle` → `idle`).
  Die Galerie bietet alle zwölf Dauerzustände und 13 Einzelaktionen an. Der Lauf aus v4 bleibt für `jog`, Sprinten hat einen eigenen Clip. Gehen bleibt als zusätzlicher Clip in der Datei. „Handkuss“ mit Zwinkern und „Hintern zeigen“ mit Hüftschwung und Schulterblick sind in Galerie und Proberaum manuell abrufbar. Die Spiele lösen beide Gesten nicht automatisch aus. Die [Bauanleitung](../../src/3DModels/Mili%20Codex/RIG.md#spielbewegungen) beschreibt die Übertragung aus `lab/mili.quaternius.glb`, die Sprungphasen und die Kletterbewegung.
- **Brustfeder:** `breastSprings` (`riggedFigure.ts`) gibt jedem Knochen `Breast[LR]` eine gedämpfte Feder (`BREAST_SPRING`: 3 Hz, Dämpfung 0,38, höchstens 0,38 rad, weich begrenzt). Sie folgt der Bewegung des Brustkorbs mit Verzögerung. Die Knochen-Extras legen die Spitze (`spring.tip`) und die Stärke der Reaktion vor der Winkelbegrenzung (`spring.gain`, Standard 1) fest. Der ruhigere Laufschritt von Codex nutzt den Faktor 4. Ein Ortswechsel der Figur startet die Feder neu. Bei reduzierter Bewegung bleibt die Feder aus und die Körperanimation läuft unverändert weiter.

```bash
node scripts/assets/build-max-claude.mjs                    # public/models/lab/max_claude.glb und tex/lab/max_claude.png
node scripts/assets/build-max-claude.mjs --quaternius-kopf  # public/models/lab/max_claude_q.glb und tex/lab/max_claude_q.png
node scripts/assets/build-mili.mjs                          # public/models/lab/mili.glb und mili.quaternius.glb
node scripts/assets/build-mili-codex.mjs                    # public/models/lab/mili_codex.glb
```

Die Porträts `public/characters/lab/<id>.png` zeigen die Figuren auf derselben Bühne wie die Auswahlporträts (`CharacterPreview`); `render-rigged-portraits.mjs` erreicht Entwürfe nicht; Admin-Entwürfe nutzen dieselben Porträts auch in der Figurenwahl (`characterPortrait`).

## Sonnenschmied

**TheGoldenSchmidt** ist mit `rig_sonnenschmied` eigenständig wählbar. Galerie und Spiel laden dieselbe portable GLB mit eingebetteten Gesichts- und Stofftexturen. Joggen verwendet `walk`, Sprinten `run`. Im Spiel verwenden `jumpStart`, `air` und `land` die bestehende Sprungphysik. Neben dem Heldenschlag (`punch`) hat er eigene Clips für Schieben (`push`), Hechten (`dash`), Treffer (`hit`), Jubeln (`cheer`) und Tanzen (`dance`). Die Galerie bietet zusätzlich den ganzen Sprung und die Würfelpose mit Lächeln. Alle anderen Spielaktionen folgen den Fallbacks der Eigenfiguren.

[Blender-Quelle, Export und Herkunft](../../src/3DModels/Sonnenschmied/README.md). Der [gemeinsame WebGL-Build](../../UnityGames.md#sonnenschmied-in-den-gemeinsamen-build-aufnehmen) enthält das Prefab und den Animator des Sonnenschmieds. Sumo Smash nutzt `dash` für den Vorstoß und `hit` für Treffer. Auf dem Unity-Brett von Roll It Up! jubelt er beim Münzgewinn und tanzt beim Sieg. Der Gerätetest mit einer und sechs Figuren steht noch aus.

## Figurengalerie

Entwickler und Admins öffnen sie über die Schatztruhe im Startbild (`HomeScreen.tsx`, Tippfläche `.expedition-chest` folgt der gemalten Truhe bei jeder Bildschirmgröße). Für Spieler und Gäste ist die Truhe nur Bild. Ansicht `src/screens/FigureGalleryScreen.tsx`, Bühne `src/three/figureGallery.ts` (eine WebGL-Fläche, Figur auf kleiner schwebender Insel).

- Alle zwölf Skelettfiguren als Portraitleiste: eigene Figuren zuerst (MC Goldie, Lil Schmidt, Kiki Komet, Bolt, Glubschi, Wikinger Max), dann die Entwürfe (siehe oben; `ADMIN_ONLY` nur für Admins), dann die sechs Basismenschen. Klassische `alpha_*`-Figuren fehlen, weil sie kein Skelett haben.
- Die Clips der Figur mit deutschem Namen, Kennung und Länge: aus `anims.glb` alle 23, bei eigenen Modellen deren eigene (Max: Stehen, Laufen, In der Luft, Springen, Absprung, Landung, Schlagen; „Hintern zeigen“ ist ausgegraut, solange der Stil keinen Clip dafür hat). Bei Max und seinen Entwürfen wählt „Animationsstil“ zwischen Codex, Claude und Quaternius (siehe oben), bei Mili (Claude) zwischen Claude und Quaternius. Dauerzustände wechseln die Schleife, Einmal-Aktionen laufen einmal und kehren zurück. Die Namen stehen in `src/figures/riggedAnimations.ts`; neue Clips in `LoopState`/`OneShot` kompilieren erst mit Namen.
- Bei Figuren mit Kampfpaket öffnet **Kampf-Pilot öffnen** die Abnahmeansicht der überarbeiteten Kampfclips mit Alt/Neu-Vergleich ([Kampfanimationen-Pilot](kampfanimationen-pilot.md)).
- Pause, Tempo 1×/½×/¼×, Drehen (auch durch seitliches Ziehen), Spielerfarbe. Die Kamera hebt sich mit der Hüfte, damit Hochziehen im Bild bleibt.
- Zoom bis 6× mit zwei Fingern oder +/−: Die Kamera geht dabei von der ganzen Figur zum Gesicht und folgt dem Kopfknochen durch jede Animation (Quaternius-Kopfknochen am Kiefer, Max' Prototyp-Skelett an der Nase; Bolt und Glubschi nach Mitte und Höhe ihres Kopfs, große Köpfe halten mehr Abstand). Vergrößert verschiebt Ziehen nach oben/unten den Ausschnitt. Der Zoom bleibt beim Figurwechsel, damit Gesichter gleich groß vergleichbar sind.
- „Aussehen“ bei Figuren, die es mitbringen (Mili von Claude mit Kleidung, Farbe, Gesicht, Frisur und Haarfarbe, Mili von Codex mit Frisur): wechselt ohne Neustart der Animation und bleibt je Figur beim Figurwechsel erhalten.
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
zusätzlich die Einschränkungen für Unity und die Figurenwahl; für Mili, dass Unity dieselbe Datei mit demselben Gesicht lädt. Die Tests für beide Mili-Fassungen prüfen Admin-Zugang,
Haar-Credit, höchstens 45 000 sichtbare Dreiecke pro Variante und die Brustfedern beim Joggen, im Stand und mit
reduzierter Bewegung. Sie vergleichen die Gewichte von Haut und Stoff sowie die Gesäßkontur. Bei Claude kommen das
Prototyp-Skelett, Kleid, Bikini, Farben und die freie Wahl von Gesicht, Frisur und Haarfarbe hinzu, bei Codex beide Frisuren, Nasenring, Kreolen, Spielbewegungen und Gesten.
Die Galerie-Spec prüft auch, dass Entwickler Mili nicht sehen; `admin-figures.spec.ts`, dass Admins sie in Figurenwahl,
Vorschau (mit Haar-Credit), Lobby und Proberaum wählen, Mitspieler ohne Rolle sie im Spiel sehen und sie in deren Wahl fehlt;
`party-test-online-test.ts`, dass Räume sie annehmen und Bots sie nie bekommen; `unity-games.spec.ts`, dass Unity beide Fassungen unter der CSP lädt.
Produktionsprüfung: Figurendateien im PWA-Cache und ausgeliefert, Labordateien ausgeliefert, aber nicht im Cache.

## Gewählte klassische Figuren in Skelett-Szenen

Sumo Smash, Bumper Mayhem, Chaos Run und der Hindernis-Parcours brauchen
Körperaktionen (Schieben, Klettern, Hechten, Fahren), die es nur als
Skelettanimationen gibt. Die 13 klassischen Figuren (`alpha_*`) sind starre
Einzelteil-Modelle ohne Skelett mit wenigen eigenen Clips (Angriff, Treffer,
Niederlage, Sprung) und berechneter Beinbewegung. Wer eine klassische Figur
gewählt hat, erscheint dort deshalb als einer der sechs Basis-Menschen in der
Spielerfarbe. Die übrigen 3D-Szenen zeigen klassische Figuren über den Adapter.

## Offen

- Gerätetest: Bildrate mit sechs gehäuteten Figuren, Ladezeit beim ersten Mal, Lesbarkeit der Hindernisse in Chaos Run; Wikinger Max (33 000 Dreiecke) mit mehreren Spielern.
- Die sechs Basis-Menschen tragen nur Unterwäsche in Spielerfarbe; Outfits
  wären mit den Kleidungsbereichen schnell ergänzt.
- Umstellung der übrigen Minispiele auf eigene Skelett-Szenen (Animationen
  über den Adapter laufen dort bereits).

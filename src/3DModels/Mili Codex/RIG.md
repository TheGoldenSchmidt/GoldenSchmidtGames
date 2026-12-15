# Gesichtsrig und Bezug zum Porträt

Das neutrale Gesicht ist ein zusammenhängendes anatomisches Mesh mit Augen-, Mund- und Nasenschleifen. Der Ausgangspunkt war die HM08-Topologie von MakeHuman. Eine erwachsene feminine Form wurde über modellierte Proportionsziele und eine regularisierte Oberflächenverformung an 17 gesetzte Bildlandmarken angepasst. Dabei wurden weiche Wangen, Kinnbreite, angehobene äußere Augenwinkel und insbesondere die Ober- und Unterlippen berücksichtigt. Alle Seitenansichten, Ohren, Hinterkopf und Mundtiefe sind Rekonstruktionen. Das geneigte, lächelnde Einzelporträt liefert dafür keine vermessene zweite Ansicht. Im Präsentationsrender erzeugen zwei leicht unterschiedliche Smile-Gewichte das Lächeln.

Der Bildursprung für die Landmarken liegt oben links im gespiegelten 691 × 1536-Pixel-Bild. Für die Anpassung wurde die horizontale Koordinate gespiegelt. **Der silberne Ring sitzt anatomisch links**, in Blender in positiver X-Richtung und bei ungespiegelter Frontalansicht für den Betrachter rechts. Der Außendurchmesser liegt näherungsweise bei 10 mm, der Drahtdurchmesser bei 1,12 mm. Beide Kreolen und der Nasenring lassen sich einzeln deaktivieren. In der v4-Quelle sind beide Kreolen rund 5,7 cm hoch. Die Haare können Teile der Ringe verdecken.

## Spielfassung von Codex

`Game/Mili_Character_Mobile.glb` ist die unveränderte gemeinsame Quelle. Das Skript `scripts/assets/build-mili-codex.mjs` prüft die Quelldatei vor dem Umbau. `mili-portrait.mjs` formt Gesicht und Wimpern einschließlich der Lidschluss- und Kneifziele. Im Spiel liegen `Smile_L` bei 0,325 und `Smile_R` bei 0,43. Die beiden neuen Porträtreferenzen werden für den Build nicht benötigt.

`mili-codex-body.mjs` übernimmt Brust und Gesäß samt Kleid aus `public/models/lab/mili.glb`. Das Skript prüft die Dreiecksreihenfolge und überträgt die Gewichte für Haut und Stoff auf das Codex-Skelett. Es verschiebt den Nasenring um 2,5 mm zur Spitze, 0,8 mm nach außen und 0,2 mm nach oben. Die Kreolen wachsen um ihren Aufhängepunkt am Ohr auf rund 6,5 cm Höhe.

`mili-ponytail.mjs` erzeugt einen eigenen hohen Pferdeschwanz mit zwei losen Strähnen. Die Galerie liest die Gruppe `haar` aus `Mili_Rig.extras.looks`. Beim Import der Spielfassung in andere Werkzeuge genau eine der beiden Frisuren einblenden, da beide Netze in derselben Datei liegen.

## Spielbewegungen

`node scripts/assets/build-mili-codex.mjs` im Projektstamm baut die Spielfassung. Zusätzlich zur v4-Quelle benötigt der Build `public/models/lab/mili.glb` und `public/models/lab/mili.quaternius.glb`. Beide sind eingecheckt. Bei einer Neuerstellung zuerst `node scripts/assets/build-mili.mjs` ausführen.

`mili-codex-animations.mjs` überträgt die benötigten Quaternius-Bewegungen (CC0) in die lokalen Knochenachsen von v4. `Chest` übernimmt auch die Drehung von `UpperChest`. Stand, Gehen, Laufen, ganzer Sprung und Schlag stammen aus v4. Der Build korrigiert den Bodenkontakt der Schuhe und trennt Absprung, Luftpose und Landung vom Höhengewinn der Spielphysik. Beim Hängen greifen beide Hände an die Parcours-Kante. Hochziehen beginnt in derselben Pose.

Für `taunt` bleiben die beiden Drehungen aus der gemeinsamen Geste erhalten. Dazwischen schwingt Mili die Hüfte und blickt über die Schulter. Für `kiss` führt der rechte Arm die Fingerspitzen zu den Lippen. Lippen, Brauen, linkes Lid und Wimpern sind über die Gesichtsformen animiert. Die Armbewegungen werden beim Modellbau berechnet. Zur Laufzeit spielt der normale Animationsmischer die fertigen Clips ab.

## Bindungen

| Geometrie | Steuerung |
|---|---|
| `Head_Skin` | `Neck`, `Head` und `Jaw`, dazu 26 morphologische Ziele |
| `Eye_L_Mesh` und `Eye_R_Mesh` | Unabhängig über `Eye_L` bzw. `Eye_R` |
| `Teeth_Upper` | Starr an `Head` |
| `Teeth_Lower` und `Tongue` | Starr an `Jaw` |
| `Eyebrows` | Kopf und vier passende Brauenformen |
| `Eyelashes` | Kopf, Blinzeln und Zusammenkneifen links/rechts |
| `Hair_Scalp`, `Hair_Waves_Cards`, `Hair_Flyaways` | Kopf sowie `Hair.L`, `Hair.R`, `Hair.Back` entlang der Längen |
| `Hair_Ponytail` (nur Spielfassung von Codex) | `Head`, in den Längen zusätzlich `Hair.R` und `Chest` |
| `NosePiercing_L`, `Hoop_L`, `Hoop_R` | Kopf bzw. `Hoop.L` und `Hoop.R` |
| Brust und Kleid der v4-Quelle | `Bust.L` und `Bust.R` in den fünf Clips |
| Brust und Kleid der Spielfassung | `BreastL` und `BreastR` unter `Chest` mit `breastSprings` im Spiel. Die bisherigen Animationsspuren der beiden Knochen entfallen. |

## Blendshapes

| Bereich | Exakte Namen |
|---|---|
| Lider | `Blink_L`, `Blink_R`, `EyeSquint_L`, `EyeSquint_R` |
| Brauen | `BrowRaise_L`, `BrowRaise_R`, `BrowLower_L`, `BrowLower_R` |
| Mundwinkel | `Smile_L`, `Smile_R`, `Frown_L`, `Frown_R` |
| Lippen und Wangen | `MouthPucker`, `MouthFunnel`, `MouthWide`, `LipPress`, `CheekPuff` |
| Sprache | `viseme_AA`, `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`, `viseme_MBP`, `viseme_FV`, `viseme_L`, `viseme_S` |

**Beispielwerte in Blender.** Für ein kleines Lächeln `Smile_L` 0,50 und `Smile_R` 0,66. Für einen Lidschluss `Blink_L` und `Blink_R` am Kopf und an den Wimpern auf 1 setzen. Für ein gesprochenes O `viseme_O` 0,8 mit etwa 10° Kieferöffnung kombinieren. Die Prüfpose für den Kiefer verwendet 20°. Die lokale Scharnierachse aus der Bindematrix ableiten. Das AA-Visem formt zusätzlich etwas Weichteilgewebe. In dieser Pose die Kieferrotation nach Gehör und Ansicht dosieren. Die Quelle besitzt keine separate Zungenartikulation, automatische Phonemerkennung oder Audio-Lippensynchronisation.

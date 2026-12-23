# Gesichtsrig und Bezug zum Porträt

Das neutrale Gesicht ist ein zusammenhängendes anatomisches Mesh mit Augen-, Mund- und Nasenschleifen. Der Ausgangspunkt war die HM08-Topologie von MakeHuman. Eine erwachsene feminine Form wurde über modellierte Proportionsziele und eine regularisierte Oberflächenverformung an 17 gesetzte Bildlandmarken angepasst. Dabei wurden weiche Wangen, Kinnbreite, angehobene äußere Augenwinkel und insbesondere die Ober- und Unterlippen berücksichtigt. Alle Seitenansichten, Ohren, Hinterkopf und Mundtiefe sind Rekonstruktionen. Das geneigte, lächelnde Einzelporträt liefert dafür keine vermessene zweite Ansicht. Im Präsentationsrender erzeugen zwei leicht unterschiedliche Smile-Gewichte das Lächeln.

Der Bildursprung für die Landmarken liegt oben links im gespiegelten 691 × 1536-Pixel-Bild. Für die Anpassung wurde die horizontale Koordinate gespiegelt. **Der silberne Ring sitzt anatomisch links**, in Blender in positiver X-Richtung und bei ungespiegelter Frontalansicht für den Betrachter rechts. Der Außendurchmesser liegt näherungsweise bei 10 mm, der Drahtdurchmesser bei 1,12 mm. Beide Kreolen und der Nasenring lassen sich einzeln deaktivieren. In der v4-Quelle sind beide Kreolen rund 5,7 cm hoch. Die Haare können Teile der Ringe verdecken.

## Verwendung im Spiel

`Game/Mili_Character_Mobile.glb` ist die unveränderte Quelle für The Hot Mili. `scripts/assets/build-mili.mjs` baut daraus die Spielfigur ([Figuren mit Skelett](../../../docs/minigames/figuren-rigged.md)). Verwendet werden die oberen Zähne und die Kopftopologie, dazu Körper und Kleid als Maßvorlage; Haut, Hände, Füße, Latschen, Kleid, Halskette, Tattoos, Gesicht und Bob entstehen in den Skripten neu, das Haar der Quelle kommt in der Spielfigur nicht vor. Die beiden Porträtreferenzen werden für den Build nicht benötigt.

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
| `NosePiercing_L`, `Hoop_L`, `Hoop_R` | Kopf bzw. `Hoop.L` und `Hoop.R` |
| Brust und Kleid der v4-Quelle | `Bust.L` und `Bust.R` in den fünf Clips |

## Blendshapes

| Bereich | Exakte Namen |
|---|---|
| Lider | `Blink_L`, `Blink_R`, `EyeSquint_L`, `EyeSquint_R` |
| Brauen | `BrowRaise_L`, `BrowRaise_R`, `BrowLower_L`, `BrowLower_R` |
| Mundwinkel | `Smile_L`, `Smile_R`, `Frown_L`, `Frown_R` |
| Lippen und Wangen | `MouthPucker`, `MouthFunnel`, `MouthWide`, `LipPress`, `CheekPuff` |
| Sprache | `viseme_AA`, `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`, `viseme_MBP`, `viseme_FV`, `viseme_L`, `viseme_S` |

**Beispielwerte in Blender.** Für ein kleines Lächeln `Smile_L` 0,50 und `Smile_R` 0,66. Für einen Lidschluss `Blink_L` und `Blink_R` am Kopf und an den Wimpern auf 1 setzen. Für ein gesprochenes O `viseme_O` 0,8 mit etwa 10° Kieferöffnung kombinieren. Die Prüfpose für den Kiefer verwendet 20°. Die lokale Scharnierachse aus der Bindematrix ableiten. Das AA-Visem formt zusätzlich etwas Weichteilgewebe. In dieser Pose die Kieferrotation nach Gehör und Ansicht dosieren. Die Quelle besitzt keine separate Zungenartikulation, automatische Phonemerkennung oder Audio-Lippensynchronisation.

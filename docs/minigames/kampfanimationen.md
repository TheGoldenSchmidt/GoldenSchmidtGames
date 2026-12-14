# Bewegungen für Kampfspiele

**42 Clips pro Skelett**, davon 20 aus den CC0-Bibliotheken von Quaternius und 22 selbst animiert. In der Entwickleransicht **Schatztruhe → Figurengalerie → Animationen → Kampf** wählen. Beim Wechsel der Figur bleibt die Bewegung erhalten. Seitlich drehen, pausieren oder mit ¼× abspielen, um Höhe, Reichweite und Rückkehr in die Deckung zu vergleichen.

Die Galerie wiederholt auch Einzelaktionen und Teilstücke. Im Spiel werden etwa Absprung, Flug und Landung vom Spielzustand getrennt angesteuert. Die Galerie ändert weder die aktuellen Kämpfe noch die Figurenfreigabe. Die Webfassung von Super Schulterkampf zeichnet vereinfachte 2D-Figuren. Die Unity-Fassung verwendet weiterhin die bestehenden Zustände aus [FightGame.Views.cs](../../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Fight/FightGame.Views.cs).

## Bewegungsbedarf und Bestand

| Situation | Vorhandene CC0-Clips im Set | Neue Clips im Set |
| --- | --- | --- |
| Kampfhaltung, Abstand halten und aufschließen | — | `fightIdle`, `advance`, `retreat` |
| Laufen, Antritt und tiefe Bewegung | `jog`, `dash`, `crouch`, `crouchWalk` | — |
| Sprung, Flug, Landung und Kante | `jumpStart`, `air`, `land`, `climb` | — |
| Ausweichen, Parade und Block | `roll` | `evade`, `parry`, `blockHigh`, `blockLow`, `blockHit` |
| Schlagfolge, Aufwärtshaken, Aufladen und Superschlag | `punch`, `cross`, `hook` | `uppercut`, `charge`, `superPunch` |
| Tritte nach Höhe und aus dem Sprung | — | `kickLow`, `kickFront`, `kickHigh`, `jumpKick` |
| Rempler, vertikale Rettung, Luftschlag und Stampfer | — | `shoulder`, `rocket`, `airSlam`, `stomp`, `stompLand` |
| Spezialattacke und Ultimate | — | `sunPulse` (Sonnenpuls), `sunQuake` (Sonnenbeben) |
| Reaktion, Blockbruch, Benommenheit | `hitLight`, `hit`, `hitHead`, `shieldBreak`, `dizzy` | — |
| K. o., Aufstehen und Sieg | `death`, `getUp`, `cheer` | — |

**Schon außerhalb des Pakets vorhanden.** Sprint, Rutschen, Doppelsprung, Kantenhang, Aufheben, Werfen, Trinken und Gegenstandsaktionen kommen aus dem bisherigen Spielbestand. Die Spiele steuern Flugbahn, Sturzrotation, Durchfallen durch Plattformen, Rückstoß, Wiedererscheinen und Unverwundbarkeit. Bei Sumo sind vor allem Spurt, Rempler, Rückstoß und Ausscheiden relevant. Für kurze Partyaktionen genügen häufig Schubsen, Faustschlag, Treffer und Jubel.

**Für einen späteren Zweikampf.** Als Grundumfang bieten sich Vor- und Rückschritt mit Blick zum Gegner, Ducken, hohe und tiefe Deckung, Abfedern, Parade, Ausweichen, Schlagfolge, Kickhöhen, Sprungangriff, Aufladen, Spezial, Ultimate, Blockbruch, Aufstehen und Rundenende an. Gegenangriffe lassen sich aus Parade und Einzelaktion zusammensetzen. Falls das Spiel später Griffe und Würfe erhält, braucht es synchronisierte Clips beider Figuren samt Befreiung. Weitere mögliche Lücken sind Wandkontakt, Rückwärtsrolle beim Aufstehen, eine eigene Taumelpose in der Luft und individuelle Einläufe. Diese hängen von Arena und Regeln ab.

## Super Schulterkampf

Zeiten in Millisekunden ab Aktionsbeginn nach [schulterkampf.ts](../../shared/matches/schulterkampf.ts). Die rechte Spalte schlägt die visuelle Zuordnung vor. Beim Einbau Ausholen, Kontakt und Erholung auf die vorhandenen Phasen legen. Die Quelllänge eines Clips bestimmt weder Schaden noch Trefferfenster.

| Aktion | Dauer | Trefferfenster | Passende Darstellung |
| --- | ---: | --- | --- |
| `jab1`, `jab2` | je 300 | 100–175 | `punch`, `cross`, ab 125 ms verkettbar |
| `jab3` | 450 | 125–225 | `hook` |
| `side` | 450 | 150–250 | Gerade oder `kickFront` |
| `up` | 450 | 125–250 | `uppercut` |
| `down` | 550 | 50–300 | Rutschen oder `kickLow` |
| `air`, `airUp` | je 400 | 100–250 | Flugphase von `jumpKick` bzw. Aufwärtsbewegung von `uppercut` |
| `airDown` | 500 | 150–300 | `airSlam` |
| `rempler` | 550 | 50–300 | `shoulder` |
| `rakete` | 600 | 50–350 | `rocket` |
| `stampfer` | bis 1.500 | 100–1.500 | `stomp` abstrecken und bis zum Bodenkontakt halten |
| `stampfLand` | 350 | 0–100 | `stompLand` direkt ab Kontakt |

Weitere Übergänge sind Aufladen bis 800 ms, Block 450 ms, Blockbruch 1.400 ms, Rolle 400 ms, Ausweichen in der Luft 350 ms, Hochziehen 400 ms, Landeverzögerung 120 ms und Aufstehen 500 ms. Der aktuelle Block kennt eine Höhe. Zwei Blockhöhen, Parade, Superschlag und Ultimate sind Optionen für neue Regeln.

## Zeitmarken für die neuen Bewegungen

| Clip | Länge | Sichtbarer Akzent im Rohclip |
| --- | ---: | --- |
| `kickLow`, `kickFront`, `kickHigh` | 580 / 700 / 870 ms | Bein bei 56 % gestreckt, danach zurück in die Haltung |
| `jumpKick` | 1.090 ms | 470–560 ms in der Luft, bei 820 ms abfedern |
| `uppercut`, `shoulder` | 780 / 650 ms | 360 / 230 ms |
| `charge`, `superPunch` | 800 / 1.100 ms | Aufladen als Schleife, beim Superschlag 410 ms Spannung und 620 ms Streckung |
| `parry`, `blockHit` | 520 / 360 ms | 200 ms zur Seite führen bzw. bei 80 ms zurückfedern |
| `rocket`, `airSlam`, `stomp`, `stompLand` | 600 / 500 / 500 / 350 ms | Aufsteigen bei 230 ms, Luftschlag bei 230 ms, Stampfer bei 130 ms, Aufprall bei 80 ms |
| `sunPulse` | 1.440 ms | Energie sammeln, bei 890 ms beide Arme vorstrecken |
| `sunQuake` | 2.640 ms | Hände über den Kopf, bei 1.510 ms in die Hocke, bei 2.260 ms aufrichten |

Die Spezialbewegungen sind eigenständige Körperanimationen. Licht, Druckwelle, Kamera, Kosten und Wirkung gehören zur jeweiligen Spielumsetzung. Die Schritte und die übrigen eigenen Clips bewegen die Hüfte relativ zur Wurzel. Beim Sprungkick für ein Spiel mit eigener Sprungphysik nur die Flugpose verwenden oder den Höhenversatz ausgleichen.

## Quellen und Nutzung

- [Quaternius Animation Viewer](https://quaternius.com/animviewer.html) und die beiden im Projekt vorliegenden Standardpakete der Universal Animation Library. Die [Lizenz für UAL 1](../../src/3DModels/Universal%20Animation%20Library%5BStandard%5D/License.txt) und [Lizenz für UAL 2](../../src/3DModels/Universal%20Animation%20Library%202%5BStandard%5D/License.txt) weisen [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) aus. Die Dateien ohne Root Motion passen zum gemeinsamen Skelett. Die Quellen der 20 übernommenen Bewegungen sind in [CLIPS](../../scripts/assets/build-characters.mjs) und [FIGHT_CLIPS](../../scripts/assets/build-fight-anims.mjs) zugeordnet.
- Das geprüfte [KinemIQ-Paket mit 35 freien Bewegungen](https://github.com/Kinemiq/free-game-animations) basiert ebenfalls auf Quaternius. Es bietet unter anderem die gleichen Faustschläge. Der größere Onlinekatalog nennt auch Tritte und Blocks unter unterschiedlichen Lizenzen. Aus diesem Katalog wurde nichts übernommen.
- In den beiden lokalen Standardpaketen fehlen passende Tritte und eine hohe und tiefe Deckung ohne Requisit. Die 22 neuen Bewegungsabläufe sind im Projekt gesetzt, mit Bein-IK und der geschlossenen Fingerhaltung aus `Punch_Cross` für das Basisskelett. Die CC0-Angabe zu den Quellbibliotheken ist keine gesonderte Freigabe der eigenen Figuren oder Choreografien.

## Dateien und Reproduktion

| Datei | Figuren |
| --- | --- |
| [combat.kit.glb](../../public/models/lab/combat.kit.glb) | Sechs Basismenschen, MC Goldie, Lil Schmidt, Kiki Komet, Bolt und Glubschi |
| [combat.max.glb](../../public/models/lab/combat.max.glb) | Wikinger Max, TheGoldenSchmidt und die beiden Max-Entwürfe |

Beide GLBs enthalten das Skelett und benannte Animationen ohne Figur, Materialien oder Texturen. Die Galerie lädt die passende Datei erst bei Auswahl von **Kampf**. Für TheGoldenSchmidt schließt die Galerie zusätzlich die rechte Hand über seine Modellform `Fist_R`. Die beiden Mili-Entwürfe haben abweichende Ruheposen und benötigen eine eigene Übertragung. Die klassischen Figuren haben kein passendes Skelett.

Die [Galerieliste](../../src/figures/combatAnimations.json) legt Namen und Reihenfolge fest. Die [Posen](../../scripts/assets/combat-poses.mjs) werden mit etwa 30 Bildern pro Sekunde für beide Skelette einzeln gelöst. Der Generator übernimmt die vorhandenen CC0-Clips aus `anims.glb` und `fight_anims.glb` und überträgt sie auf Max. Die Knotenhierarchien folgen den bisherigen Unity-Dateien. Der Import in die Unity-Animatoren und ein neuer WebGL-Build sind separate Schritte gemäß [UnityGames.md](../../UnityGames.md).

```sh
node scripts/assets/build-combat-library.mjs
npm run test:rules
npm run build
npm run test:screens
npm run test:browser -- tests/browser/figure-gallery.spec.ts --timeout=240000
```

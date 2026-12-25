# Klänge: Quellen und Lizenzen

`klaenge.bin` (Web-Minispiele) und `unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/Klaenge.bytes` (Unity-Spiele) entstehen mit `scripts/assets/build-sounds.mjs`. Das Skript schneidet, filtert und mischt freie Aufnahmen und nennt je Klang seine Zutaten. Die Quelldateien liegen nicht im Repo. `menu-click.wav` und die Musik der Unity-Spiele gehören nicht dazu.

| Quelle | Lizenz | Verwendet für |
| --- | --- | --- |
| Kenney, OpenGameArt und Freesound aus `npm pack game-sound-effects@0.2.5` | CC0 | Schläge, Klatschen, Metall, Holz, Wasser, Feuer, Donner, Blechschaden, Publikum |
| SFX Kit by Wyzowl aus `npm pack @fastmotion/sfx@0.7.0` | CC0 | Schwünge, Druckstöße, Menüs, Tonfolgen, Fanfare |
| `nitro.ogg` aus dem Debian-Paket `supertuxkart-data` | CC0 | Turbo |
| [Car Tire Squeal Skid Loop](https://opengameart.org/content/car-tire-squeal-skid-loop) von Tom „audible-edge“ Haigh und Iwan „qubodup“ Gabovitch | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Reifenquietschen, Dreher |
| [Car Engine Loop](https://opengameart.org/content/car-engine-loop-96khz-4s) von Iwan „qubodup“ Gabovitch | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Motoren beider Rennspiele |

Reifen- und Motorklänge sind bearbeitet (geschnitten, gefiltert, verzerrt). Die Motorschleifen `engineCar`, `engineCarOff`, `engineKart` und `engineKartOff` stehen deshalb ebenfalls unter CC BY-SA 3.0. Die Nennung steht auch in der Startanleitung der Console Edition.

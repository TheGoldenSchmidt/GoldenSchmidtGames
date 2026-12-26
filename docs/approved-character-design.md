# Freigegebene Figuren

Register: `shared/characters.ts`. Neue Modelle nur nach ausdrücklicher Freigabe.

| Gruppe | Freigabe |
| --- | --- |
| Wählbar (`CHARACTERS`) | TheGoldenSchmidt, TheGoldenSchmidt (neu), Wikinger Max, Wikinger Max (neu), MC Goldie, Lil Schmidt, Krösus und The Hot Mili. In App, Räumen und Konsole dieselben acht für alle. The Hot Mili trägt immer das Kleid in Mandarine und ist nie Bot oder Zufallswahl. |
| Fraktionen der Kampfspiele | Goldene Garde: TheGoldenSchmidt und Wikinger Max, je alt und neu. Schattenklan: MC Goldie und Lil Schmidt. Flammenteufel: Krösus und The Hot Mili (`FIGURE_FACTION` in `shared/matches/goldenKombat.ts`). |
| Nicht wählbar | Malik, Kiki Komet und die früheren Fassungen von MC Goldie und Lil Schmidt: Ersatzfiguren, bis eine Datei geladen ist oder wenn sie fehlt, und in der Figurengalerie. Die klassischen `alpha_*`-Modelle liegen noch im Repo. |

Der Basismensch Malik bleibt in Unterwäsche in Spielerfarbe. MC Goldie: Oversize-Hoodie in Spielerfarbe, dunkle weite Jeans, Sneaker, Cap, Sonnenbrille, schwere Goldkette mit G. Lil Schmidt: heller Oversize-Hoodie, weite Trainingshose in Spielerfarbe, Beanie, Sneaker, feine Goldkette mit £. Kleidung als Stoffschicht. Kiki Komet: Comic-Proportionen, Kontur, Stern/Maske. Wikinger Max: eigenes Modell mit eigenem Skelett, Hornhelm, lila Jacke, Gürteltasche und festen Farben (keine Spielerfarbe). Quellen CC0 bzw. eigene Gestaltung; keine neuen Nachbildungen geschützter Figuren.

Eine gespeicherte Wahl früherer Fassungen wird zur heutigen Figur (`savedCharacter`), alle anderen früheren Figuren wählt man neu.

## Auswahl und Darstellung

Vor Raumzugang/Solo-Test Figur wählen, ohne Wahl Aktionen sperren. In Lobby vor Start wechselbar, lokale Plätze im Setup. Eine gemeinsame drehbare 3D-Vorschau, statische Portraits in Listen; keine weiteren WebGL-Kontexte. Name, Auswahlrahmen, Häkchen und Modell stimmen überein. Lobby-Galerie zunächst zu, Bereitschaft erreichbar.

Menüs nach [Designregeln](../designregeln.md); bestehende Spiele behalten Palette/Schrift bis beauftragter Umstellung. Portraits unverzerrt, auf Handybreite unterscheidbar; Spielerfarbe zusätzlich markieren.

Identische Physik. Oberflächen nur innerhalb beweglicher Gruppen bündeln, Hierarchie/Animationsziele erhalten; Qualität ausschließlich grafisch anpassen. Reduzierte Bewegung ändert keine Regeln.

Technik/Herkunft: [klassische Modelle](party-characters-and-testing.md), [Skelettfiguren](minigames/figuren-rigged.md). Smartphone-Prüfung: Auswahl, sechs unterschiedliche Modelle auf Insel/Arena, automatisierte Fälle plus Sichtkontrolle.

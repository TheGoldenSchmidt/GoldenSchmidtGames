# Freigegebene Figuren

Register: `shared/characters.ts`. Neue Modelle nur nach ausdrücklicher Freigabe.

| Gruppe | Freigabe |
| --- | --- |
| Animiert | Jonas, Amara, Malik, Lena, Erik, Zoe; MC Goldie, Lil Schmidt, Kiki Komet; Bolt, Glubschi; Wikinger Max; TheGoldenSchmidt (Sonnenschmied) |
| Klassisch | Die 13 ausgewählten `alpha_*`-Modelle; The Coon einmal. Originale aus PC_Fighters unverändert, Kopien mit Herkunfts-Hashes. |
| Nur Admins | The Hot Mili, TheGoldenSchmidt (neu), Wikinger Max (neu) und Krösus: Entwürfe aus der Figurengalerie (`ADMIN_CHARACTERS`). Nur Admins sehen sie in der Figurenwahl; Mitspieler sehen sie im Raum. Nie Bot, Zufallswahl oder Ersatzfigur. Unity lädt sie aus der Datei der App, Mili immer im Kleid in Mandarine. |
| GSG Console | Für alle: Wikinger Max, TheGoldenSchmidt, TheGoldenSchmidt (neu), Wikinger Max (neu) und Krösus, auch als Bot. The Hot Mili bleibt Admins vorbehalten: nur im [Admin-Paket](minigames/console-edition.md#windows-build) und nie als Bot. |

Sechs Basismenschen bleiben in Unterwäsche in Spielerfarbe. MC Goldie: Oversize-Hoodie in Spielerfarbe, dunkle weite Jeans, Sneaker, Cap, Sonnenbrille, schwere Goldkette mit G. Lil Schmidt: heller Oversize-Hoodie, weite Trainingshose in Spielerfarbe, Beanie, Sneaker, feine Goldkette mit £. Kleidung als Stoffschicht. Kiki Komet: Comic-Proportionen, Kontur, Stern/Maske. Bolt: Roboter; Glubschi: einäugiges Monster aus eigenen Grundformen. Wikinger Max: eigenes Modell mit eigenem Skelett, Hornhelm, lila Jacke, Gürteltasche und festen Farben (keine Spielerfarbe). Quellen CC0 bzw. eigene Gestaltung; keine neuen Nachbildungen geschützter Figuren.

Langfristig nur animierte Figuren; neue ergänzen die sechs Basismenschen. Klassische bleiben bis Umstellung aller Spiele wählbar. In Sumo, Bumper Mayhem, Chaos Run und Parcours verwenden klassische Wahlen einen Basismenschen nach Farbplatz, weil Skelettaktionen erforderlich sind. Andere Szenen zeigen die gewählte klassische Figur.

## Auswahl und Darstellung

Vor Raumzugang/Solo-Test Figur wählen, ohne Wahl Aktionen sperren. Admin-Entwürfe stehen hinter allen freigegebenen Figuren. Der Server prüft die Rolle nicht: Räume nehmen die Entwürfe von jedem Gerät an, nur die Wahl zeigt sie allein Admins. In Lobby vor Start wechselbar, lokale Plätze im Setup. Animierte Gruppe zuerst. Eine gemeinsame drehbare 3D-Vorschau, statische Portraits in Listen; keine weiteren WebGL-Kontexte. Name, Auswahlrahmen, Häkchen und Modell stimmen überein. Lobby-Galerie zunächst zu, Bereitschaft erreichbar.

Menüs nach [Designregeln](../designregeln.md); bestehende Spiele behalten Palette/Schrift bis beauftragter Umstellung. Portraits unverzerrt, auf Handybreite unterscheidbar; Spielerfarbe zusätzlich markieren.

Identische Physik. Oberflächen nur innerhalb beweglicher Gruppen bündeln, Hierarchie/Animationsziele erhalten; Qualität ausschließlich grafisch anpassen. Reduzierte Bewegung ändert keine Regeln.

Technik/Herkunft: [klassische Modelle](party-characters-and-testing.md), [Skelettfiguren](minigames/figuren-rigged.md). Smartphone-Prüfung: Auswahl, sechs unterschiedliche Modelle auf Insel/Arena, automatisierte Fälle plus Sichtkontrolle.

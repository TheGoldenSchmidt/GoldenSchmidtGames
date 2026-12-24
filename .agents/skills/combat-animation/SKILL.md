---
name: combat-animation
description: Kampfanimationen für Kit- und Max-Skelett erstellen, überarbeiten, sichtprüfen und zur Abnahme vorlegen (Kampf-Pilot, Posen, Zeitverlauf, Generator, Vorschau, Prüfungen). Nicht für Kampfregeln, Steuerung oder Netzwerk.
---

# Kampfanimationen

## Zuerst lesen

[AGENTS.md](../../../AGENTS.md), dann [Kampfanimationen-Pilot](../../../docs/minigames/kampfanimationen-pilot.md): Stand, Clips, Marken, Übergangsposen, Folgen, Prüfungen, Einschränkungen, Integrationshinweise. Den bisherigen Bestand und die Trefferklassen beschreibt [Kampfanimationen](../../../docs/minigames/kampfanimationen.md). Den [Kampfsystem-Plan](../../../docs/minigames/kampfsystem-plan.md) nur lesen.

## Grenzen

- Kampfregeln, Steuerung, Netzwerk, `shared/matches/`, Move-Tabellen, Trefferfenster, `FightMotion.json` und Unity-Kampfcode gehören der Kampfsystem-Arbeit. Trefferfenster nur lesen; Abweichungen in den Integrationshinweisen melden.
- `combat.kit.glb` und `combat.max.glb` bleiben bis zur Freigabe unverändert; sie sind die Fassung *Vorher*. Neue Fassungen liegen als Lab-Pakete in `public/models/lab/`, außerhalb des PWA-Vorabspeichers.
- Integration ins Spiel (Web und Unity) erst nach ausdrücklicher visueller Freigabe durch TheGoldenSchmidt, abgestimmt mit der Kampfsystem-Arbeit.
- Clip-Kennungen nicht umbenennen. Keine neuen Abhängigkeiten, kein Motion Capture ohne Absprache.

## Bausteine

| Datei | Aufgabe |
| --- | --- |
| `scripts/assets/max-animation-styles.mjs` | Posenlöser: +X links, +Y oben, +Z vorn, Grad, Euler YXZ; `Hips.p` in m; Bein-IK `ikL`/`ikR` mit `footL`/`footR` und `kneeOut`. Auch von anderen Generatoren genutzt. |
| `scripts/assets/combat-pilot-timeline.mjs` | Schlüssel auf 1/30 s, Easing (`strike`, `snap`, `brake`, `settle` …), Verzögerung `lag` je Kanal |
| `scripts/assets/combat-pilot-poses.mjs`, `combat-pilot2-poses.mjs` bis `combat-pilot6-poses.mjs` | Posen, Übergangsposen, Katalogeinträge, Kombos und Folgen je Stufe; neue Clips in der `GUARD` der Stufe 5 |
| `scripts/assets/build-combat-pilot.mjs` | Generator je Stufe: GLBs und `src/figures/combatPilot*.json` (generiert, nie von Hand ändern) |
| `src/figures/pilotThemes.ts`, `src/screens/CombatPilotView.tsx`, `src/three/combatPilot.ts`, `src/three/bodyContact.ts` | Themen und Fassungen der Vorschau, Ansicht, Kombo-Ablauf, Körpermodell, Abstand und Rückstoß |
| `scripts/combat-pilot-test.ts`, `scripts/combat-pilot2-test.ts` bis `scripts/combat-pilot6-test.ts` | Prüfung je Stufe, dazu `scripts/pilot-themes-test.ts` für Themen und Fassungen; laufen in `npm run test:rules` |
| `scripts/assets/render-combat-sheets.mjs` | Kontaktbögen für die Sichtprüfung |

## Ablauf je Änderung

1. Prüfsummen der Pakete und Kataloge notieren (`sha1sum public/models/lab/combat-pilot*.glb src/figures/combatPilot*.json`).
2. Posen oder Schlüssel im Posenmodul ändern, dann `node scripts/assets/build-combat-pilot.mjs --stage=N`. `--only=id` baut nur diese Clips zur Kontrolle und schreibt nichts; `--probe` gibt die Gelenkpositionen an den Marken aus, `GROUND_LOG=id` die Bodenanhebung je Bild.
3. Nicht betroffene Stufen und Clips müssen bytegleich bleiben; Abweichungen erklären.
4. Sichtprüfung zuerst von der Seite (Spielperspektive), dann `front` oder `angle`, mit `--old` gegen die bisherige Fassung. Figuren: `rig_malik`, `rig_kiki_komet`, `rig_max`, `rig_sonnenschmied`. Bilder wirklich ansehen; Zahlen ersetzen das nicht.
   `node scripts/assets/render-combat-sheets.mjs --stage=2 --clips=getUp --figures=rig_malik,rig_max --views=side,front --old`
5. Schnelle Prüfung: `npx tsx scripts/combat-pilot2-test.ts` (Stufe 1: `combat-pilot-test.ts`, Stufe 3: `combat-pilot3-test.ts`); `PILOT_DEBUG=1` gibt Messwerte aus. Grenzen der Tests nie lockern, um grün zu werden.
6. Vor dem PR: `npm run test:rules`, `npm run build`, `npm run test:screens`, dann `npm run test:browser -- tests/browser/figure-gallery.spec.ts --timeout=240000`.
7. Pilot-Doku nachführen: Tabelle, Marken, Korrekturen, Einschränkungen, Integrationshinweise.

## Qualitätsmaßstab

Ziel sind kräftige, explosive Ganzkörperbewegungen auf dem Niveau stilisierter Kampfspiele, ohne fremde Animationen zu kopieren. Sie sollen ohne Ton, Effekte, Trefferstopp und Kamerabewegung überzeugen; Qualität geht vor Menge.

- **Kraft:** Fußdruck, Hüfte, Rumpf, Schulter und Endglied arbeiten zusammen; schwere Angriffe zeigen sichtbar mehr Einsatz als leichte. Nur schneller ist nicht kräftiger.
- **Lesbarkeit:** Ausholen, Beschleunigen, Kontakt, Durchziehen und Erholung sind unterscheidbar, Angriffe auch im schnellen Spiel klar verschieden.
- **Stabilität:** Standfuß fest, kein Fußgleiten, kein Eindringen in Boden, eigenen Körper oder Ziel.
- **Übergänge:** gemeinsame Kampfhaltung, keine Sprünge oder Stopps zwischen Clips.
- **Figuren:** überzeugend auf Basismensch, Kiki Komet, Wikinger Max und Sonnenschmied.

Der Nutzer bewertet 1–5. Freigabe in der Regel ab 4 bei Kraft, Lesbarkeit und Übergängen und ohne gravierende Fehler; im Zweifel entscheidet TheGoldenSchmidt. Keine weitere Stufe beginnen, bevor die vorige bestätigt oder ausdrücklich beauftragt ist.

## Gestaltungsregeln

- Ausholen gegen die Schlagrichtung; Hüfte und Schulter drehen vor dem Arm; Gewicht nach vorn, hinterer Fuß dreht auf dem Ballen.
- Kontakt im Bild der größten Streckung, höchstens zwei Bilder Durchziehen, gedeckte Rückkehr.
- `lag` nur für nicht schlagende Glieder, sonst kommt der Kontakt zu spät.
- Jeder Clip trifft seine Übergangsposen exakt (Pose per Spread übernehmen); Schleifen schließen nahtlos.
- Am Platz animieren, ohne Root Motion; Weg, Sprunghöhe und Liegen am Boden steuert das Spiel.
- Keine Durchdringung von eigenem Körper oder Ziel; Treffer stoppen nicht an der Oberfläche, der Abstand kommt aus Rückstoß und Pushbox.
- Kontakte in den Trefferfenstern von Super Schulterkampf, Dauern nahe an den Zügen. Marken sind Animationsdaten, keine Trefferfenster; Trefferstopp und Effekte gehören nicht in die Clips.
- Generierte GLBs und Kataloge nie von Hand ändern; Paketgrößen vorher und nachher in der Doku nennen.

## Bekannte Fallstricke

- IK entartet, wenn die Hüfte zu nah am Fußziel steht (Knie klappt, Fuß kippt): echte Hüfthöhe setzen statt auf die Bodenanhebung zu bauen.
- Wechsel FK→IK über mehrere Bilder drückt Zehen in den Boden: IK-Schlüssel mit angehobenem Fuß ein Bild neben den FK-Schlüssel legen.
- Angehobene Ferse: Neigung mit `onBall(lift)` berechnen, damit der Ballen am Boden bleibt.
- Hinterer Arm auf die Kampflinie: deutlich negatives `inward` (Gerade etwa −42 bei 34° Brustdrehung).
- Der Selbsttest misst Unterarm gegen eigenen Rumpf nicht: dort nur im Bild prüfen.
- Sonnenschmied: Faust per Morph (`withFist`), Tuch ohne Physik.

## Abnahme

Vorschau: Schatztruhe → Figurengalerie → Figur → Animationen → Kampf-Pilot öffnen → Thema. Neue Clips dafür in `src/figures/pilotThemes.ts` einordnen, eine wartende Stufe mit `waiting: true`. Der Nutzer bewertet je Clip 1–5 und schickt die kopierte Tabelle. Jede Note bis 3 mit einem Kontaktbogen vorher/nachher beantworten. Übergabe nach AGENTS.md; Bilder, die der Nutzer sehen soll, als Datei mitschicken.

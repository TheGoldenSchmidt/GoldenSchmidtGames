# Goldwissen

Quiz für 2–6 Personen, jede am eigenen Handy. **Spoilerregel: Fragen und Lösungen nie im Wortlaut nennen**, weder in Doku, Commits und PRs noch im Chat oder in Testausgaben. Nur Anzahlen und Kennungen sind erlaubt, denn auch der Betreiber spielt mit.

## Regeln

- Der Host wählt 8, 12 (Vorgabe) oder 16 Fragen und die Fragenart: **Wissen** (Vorgabe), **Logik** oder **Beides**. Beides mischt 2, 2 oder 3 Logikrätsel unter die Wissensfragen.
- Jede dritte Wissensfrage ist eine Schätzfrage. Alle anderen Fragen und die Rätsel haben vier Antworten.
- Alle antworten gleichzeitig und verdeckt; eine festgelegte Antwort steht fest. Aufgelöst wird mit der letzten Antwort oder früher durch den Host. Nur der Host startet die nächste Frage. Ein Zeitlimit gibt es nicht.
- Auswahlfrage und Rätsel: richtig 2 Punkte. Schätzfrage: nächste Schätzung 2, Volltreffer 3; ab drei Schätzungen bekommt die zweitnächste 1 Punkt. Gleich nahe Schätzungen zählen gleich.
- Höchste Summe gewinnt; bei Gleichstand teilen sich mehrere den Sieg.
- Fragen wiederholen sich in einem Raum erst, wenn das Paket keine neuen mehr hergibt. Über Räume hinweg merkt sich das Spiel nichts.

Regeln: [`shared/quiz.ts`](../shared/quiz.ts), Ansicht: `src/screens/QuizGameScreen.tsx`. Vor der Auflösung schickt der Raumkern weder Lösung, Kennung und Quelle noch fremde Antworten oder kommende Fragen (`publicQuiz`). Das Paket steckt nur im Server und im Host-Worker, nicht im übrigen App-Code. Wer gezielt die Dateien der App durchsucht, kann es trotzdem finden.

## Bluffbande

**Online spielen → Raum erstellen → Partyspiele → Bluffbande**. Für 2–6 Personen auf getrennten Handys. Die Regeln gelten für Internet- und Handy-Räume.

1. Der Host wählt 3, 6 (Vorgabe) oder 9 Runden. Alle schreiben auf dem eigenen Handy eine kurze, glaubhafte Antwort mit höchstens 80 Zeichen.
2. Sobald alle abgegeben haben, mischt der Raum die Antworten mit der Lösung. Alle sehen dieselben Tafeln ohne Namen. Wähle eine fremde Antwort und bestätige mit **Tipp abgeben**. Abgegebene Antworten und Tipps stehen fest. Bei einer Unterbrechung wartet das Spiel auf den Wiederbeitritt.
3. Der letzte Tipp deckt die Lösung, die Urheber und die Tipps auf. Ein Treffer bringt 2 Punkte, jeder fremde Tipp auf den eigenen Bluff 1 Punkt. Beides zählt zusammen. Der Host startet die nächste Runde. Die höchste Summe gewinnt, bei Gleichstand gemeinsam.

Gleiche Bluffs teilen sich eine Tafel. Jeder Urheber bekommt den Punkt pro fremdem Tipp und kann diese Tafel selbst nicht wählen. Wer die Lösung selbst eingibt, erhält 2 Punkte ohne Tipp. Dabei ignoriert das Spiel Groß- und Kleinschreibung, zusätzliche Leerzeichen sowie Punkt, Frage- und Ausrufezeichen am Ende. Synonyme erkennt es nicht.

[Spielregeln und verdeckte Sicht](../shared/bluff.ts) und [Handyansicht](../src/screens/BluffGameScreen.tsx). Bluffbande nutzt die Wissensfragen aus dem [Fragenpaket](#fragenpaket) mit einem Filter für freie Antworten. Vergleichsfragen mit vorgegebenen Optionen, Schätzfragen und Logikrätsel entfallen. Gleiche Fragetexte zählen einmal und entfallen bei abweichenden Lösungen. Beide Spiele merken sich im selben Raum gemeinsam die gezogenen Fragen.

## Fragenpaket

Fragen werden nie frei erfunden, auch nicht von Agenten.

| Datei in `shared/quizPack/` | Inhalt |
| --- | --- |
| `wikidata.json` | Erzeugt aus festen Satzmustern und Fakten von [Wikidata](https://www.wikidata.org) (CC0) |
| `uebersetzt.json` | Übersetzte Fragen von [The Trivia API](https://the-trivia-api.com) ([CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.de), nur nicht kommerziell) |
| `logik.json` | Übersetzte Logikrätsel in acht Arten aus [Udgam Logic Puzzles](https://huggingface.co/datasets/udgamlabs/logic-puzzles) von Udgam Labs ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de)), um falsche Antworten ergänzt |
| `ungeeignet.json` | Kennungen von Trivia-Fragen, die sich nicht übersetzen lassen oder nicht passen |
| `gesperrt.json` | Kennungen gemeldeter, falscher Fragen; sie werden nie gezogen |

Alle Quellen und Lizenzen nennt das Spiel im Endergebnis, jede Auflösung verlinkt den Beleg, bei Rätseln die Sammlung.

**Gemeldete Frage:** Das Endergebnis zeigt die Kennungen. Beleg prüfen, dann Kennung in `gesperrt.json` eintragen. Bei Wikidata-Fragen zuerst schauen, ob das Satzmuster oder der Filter schuld ist.

**Wikidata neu erzeugen:** `npx tsx scripts/quiz/wikidata.ts` nutzt den Zwischenspeicher `.gsg-data/quiz/`, `--neu` lädt alles frisch. Aufgenommen werden nur bekannte Einträge mit eindeutigem Wert. Messwerte, Einwohnerzahlen, Geburts- und Eröffnungsjahre brauchen dort zusätzlich einen Beleg, Filmjahre müssen zur Kurzbeschreibung passen. Umstrittene Hauptstädte, Orte und Berge mit mehrdeutigem Namen sowie überlieferte Texte ohne gesicherten Verfasser fehlen absichtlich.

**Weitere Fragen übersetzen:** `npx tsx scripts/quiz/uebersetzen.ts holen 400` legt neue Vorlagen in `.gsg-data/quiz/offen.json` ab, `… einbauen <Datei>` prüft und übernimmt die Übersetzungen (Zeilenformat im Skriptkopf). Nur übersetzen: Fakten, Antworten und Quelle bleiben die der Vorlage. Unklares, Veraltetes und Wortspiele als ungeeignet markieren.

**Logikrätsel neu erzeugen:** Vorlage in fester Version laden, umwandeln (einmalig `pip install pyarrow`), übersetzen:

```bash
curl -fL https://huggingface.co/datasets/udgamlabs/logic-puzzles/resolve/aa35d6936f4a0f4a31f9c857a8b8829b2929966b/data/train.parquet -o .gsg-data/quiz/udgam.parquet
python3 -c "import json, pyarrow.parquet as p; open('.gsg-data/quiz/udgam.jsonl', 'w').write('\n'.join(map(json.dumps, p.read_table('.gsg-data/quiz/udgam.parquet').to_pylist())))"
npx tsx scripts/quiz/logik.ts
```

Übersetzt ist nur das feste Satzmuster jeder Rätselart; Namen, Zahlen und Lösung kommen aus der Vorlage. `scripts/quiz/logik-loeser.ts` löst jedes Rätsel allein aus dem deutschen Wortlaut. Weicht die Lösung ab oder ist sie nicht eindeutig, kommt das Rätsel nicht ins Paket. Neue Rätselarten brauchen Satzmuster und Löser.

Alle Skripte geben nur Anzahlen aus. Hinter einem Proxy `NODE_USE_ENV_PROXY=1` setzen. Die Pakete sind in `.gitattributes` vom Diff ausgenommen.

## Prüfungen

`tsx scripts/quiz-rules-test.ts` (Regeln, Ziehung, Paketaufbau, jedes Logikrätsel neu gelöst), `tsx scripts/quiz-online-test.ts` (Verdeckung, Host-Tempo, Wiederbeitritt), Ansichten in `npm run test:screens`, zwei Handys in `tests/browser/quiz.spec.ts`. Ob ein Fakt einer Wissensfrage stimmt, prüft kein Test.

Bluffbande wird über `scripts/bluff-rules-test.ts`, `scripts/bluff-online-test.ts`, die Ansichtstests und die Browserfälle in `bluff.spec.ts` und `nearby.spec.ts` geprüft.

## Offen

- Sortierfragen und ein Finale mit verdecktem Einsatz.
- Test auf echten Handys.

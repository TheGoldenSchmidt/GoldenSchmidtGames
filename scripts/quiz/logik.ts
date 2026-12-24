/**
 * Übersetzt Logikrätsel aus „Udgam Logic Puzzles“ von Udgam Labs (https://huggingface.co/datasets/udgamlabs/logic-puzzles,
 * CC BY 4.0) und schreibt shared/quizPack/logik.json:
 *   npx tsx scripts/quiz/logik.ts
 * Vorlage ist .gsg-data/quiz/udgam.jsonl; wie sie entsteht, steht in docs/quiz.md. Je Rätselart ist nur das feste
 * Satzmuster übersetzt; Namen, Zahlen und Lösung stammen aus der Vorlage. Aufgenommen wird ein Rätsel erst, wenn
 * logik-loeser.ts aus dem deutschen Wortlaut dieselbe Lösung findet. Ausgegeben werden nur Anzahlen.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { QuizChoiceQuestion } from "../../shared/quizPack/types";
import { COLOURS, DRINKS, FRUITS, number, people, PETS, solve } from "./logik-loeser";

const OUT = "shared/quizPack/logik.json", PER_FAMILY = 75;
interface Source { id: string; family: string; question: string; answer: string }
/** `wrong` liefert falsche Antworten; `pick` ist ein aus der ID abgeleiteter, fester Zufall. */
interface Draft { text: string; clues: string[]; answer: string; wrong: (pick: Pick) => string[] }
type Pick = <T>(items: readonly T[]) => T;

const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(found => found.slice(1));
const one = (text: string, pattern: RegExp) => { const found = text.match(pattern); if (!found) throw new Error("Vorlage nicht lesbar"); return found.slice(1); };

/** Drei Zahlen in der Nähe. Wie viele davon kleiner sind, wechselt, damit die Lösung nicht an ihrer Lage auffällt. */
const around = (value: number, steps: number[], min: number, max: number, format: (value: number) => string) => (pick: Pick) => {
  const usable = (sign: number) => [...new Set(steps.filter(step => step > 0))].map(step => value + sign * step).filter(other => other >= min && other <= max);
  const smaller = usable(-1), larger = usable(1), result: number[] = [];
  const take = (from: number[]) => { const chosen = pick(from); from.splice(from.indexOf(chosen), 1); result.push(chosen); };
  const below = pick([0, 1, 2, 3]);
  while (result.length < 3 && smaller.length + larger.length) take(result.length < below && smaller.length || !larger.length ? smaller : larger);
  return result.map(format);
};
/** Falsche Antworten entstehen durch kleine Änderungen, auch an schon falschen; so ist die Lösung nicht die „mittlere“. */
const altered = <T>(start: T, change: (value: T, pick: Pick) => T, format: (value: T) => string) => (pick: Pick) => {
  const found = [start], texts = new Set([format(start)]);
  for (let round = 0; round < 200 && found.length < 4; round++) {
    const next = change(pick(found), pick), text = format(next);
    if (!texts.has(text)) { texts.add(text); found.push(next); }
  }
  return found.slice(1).map(format);
};

const families: Record<string, { key: string; draft: (question: string, answer: string) => Draft | undefined }> = {
  knights_knaves: { key: "luegner", draft(question, answer) {
    const said = all(question, /(\w+) says: "(\w+) (is a knight|and I are the same kind|and I are different kinds)\."/g), names = said.map(([speaker]) => speaker).sort();
    if (names.length > 4) return;
    const claims: Record<string, string> = { "is a knight": "ist ein Ritter", "and I are the same kind": "und ich gehören zur selben Sorte", "and I are different kinds": "und ich gehören zu verschiedenen Sorten" };
    const knights = answer === "none" ? [] : answer.split(", ");
    return { text: "Wer sind die Ritter?", answer: people(knights),
      clues: ["Ritter sagen immer die Wahrheit, Schurken lügen immer. Jede Person ist entweder Ritter oder Schurke.", ...said.map(([speaker, about, claim]) => `${speaker} sagt: „${about} ${claims[claim]}.“`)],
      wrong: altered(knights, (current, pick) => { const name = pick(names); return names.filter(entry => (entry === name) !== current.includes(entry)); }, people) };
  } },
  height_order: { key: "groesse", draft(question, answer) {
    const pairs = all(question, /(\w+) is taller than (\w+)\./g), order = answer.split(", ");
    if (order.length > 5 || pairs.length > 6) return;
    return { text: "Wie lautet die Reihenfolge von groß nach klein?", answer: order.join(", "), clues: pairs.map(([tall, small]) => `${tall} ist größer als ${small}.`),
      wrong: altered(order, (current, pick) => { const i = pick([...current.keys()].slice(1)), next = [...current]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; return next; }, entry => entry.join(", ")) };
  } },
  zebra: { key: "haeuser", draft(question, answer) {
    if (!question.startsWith("4 people")) return;
    const [names, sets, hints, asked] = one(question, /^4 people \((.+?)\) live in .+ property: (.+?)\. Clues: (.+)\. Who (.+)\? Answer/), clues = hints.split(". ");
    if (clues.length > 8) return;
    /** Nominativ am Satzanfang, Nominativ am Ende oder Dativ. */
    const thing = (phrase: string, form: "start" | "end" | "dative") => {
      const article = form === "start" ? "Die" : form === "end" ? "die" : "der";
      const pet = phrase.match(/^the (\w+) owner$/i), drink = phrase.match(/^the person who drinks (\w+)$/i), colour = phrase.match(/^the person in the (\w+) house$/i);
      return pet ? `${article} Person mit ${PETS[pet[1]][1]}` : drink ? `${article} Person, die ${DRINKS[drink[1]]} trinkt${form === "start" ? "," : ""}` : colour ? `${article} Person im ${COLOURS[colour[1]][1]} Haus` : one(phrase, /^(\w+)$/)[0];
    };
    const translated = clues.map(clue => {
      const place = clue.match(/^(.+) lives in house (\d)$/);
      if (place) return `${thing(place[1], "start")} wohnt in Haus ${place[2]}.`;
      const [first, relation, second] = one(clue, /^(.+?) (lives directly to the left of|lives next to|is not|is) (.+)$/);
      const word = { "lives directly to the left of": "wohnt direkt links neben", "lives next to": "wohnt direkt neben", "is not": "ist nicht", is: "ist" }[relation]!;
      return `${thing(first, "start")} ${word} ${thing(second, relation.startsWith("is") ? "end" : "dative")}.`;
    });
    const values = (key: string) => sets.split("; ").find(entry => entry.startsWith(`the ${key}s are `))?.slice(key.length + 10).split(", ");
    const pets = values("pet"), drinks = values("drink"), colours = values("colour");
    const pet = asked.match(/^owns the (\w+)$/), drink = asked.match(/^drinks (\w+)$/), colour = asked.match(/^lives in the (\w+) house$/);
    return { answer, text: pet ? `Wem gehört ${PETS[pet[1]][2]}?` : drink ? `Wer trinkt ${DRINKS[drink[1]]}?` : `Wer wohnt im ${COLOURS[colour![1]][1]} Haus?`,
      clues: ["Vier Häuser stehen in einer Reihe, von links nach rechts nummeriert von 1 bis 4.", `Darin wohnen ${people(names.split(", "))}.`,
        ...(pets ? [`Jede Person hat ein anderes Tier: ${pets.map(value => PETS[value][0]).join(", ")}.`] : []), ...(drinks ? [`Jede Person trinkt etwas anderes: ${drinks.map(value => DRINKS[value]).join(", ")}.`] : []),
        ...(colours ? [`Jedes Haus hat eine andere Farbe: ${colours.map(value => COLOURS[value][0]).join(", ")}.`] : []), ...translated],
      wrong: () => names.split(", ").filter(name => name !== answer) };
  } },
  number_sequence: { key: "zahlenreihe", draft(question, answer) {
    const shown = one(question, /sequence\? (.+), \.\.\. Answer/)[0].split(", ").map(Number), value = Number(answer), step = Math.abs(value - shown.at(-1)!);
    if (Math.max(...shown.map(Math.abs), Math.abs(value)) > 1500) return;
    return { text: "Welche Zahl kommt als Nächstes?", clues: [`${shown.map(number).join(", ")}, …`], answer: number(value),
      wrong: around(value, step > 12 ? [2, 4, Math.round(step / 4), Math.round(step / 2), step] : [1, 2, 3, 4, 5], -Infinity, Infinity, number) };
  } },
  balance_scale: { key: "waage", draft(question, answer) {
    const [a, first, b, second, c, , d, third] = one(question, /scale, (\d+) (\w+) weighs? the same as (\d+) (\w+), and (\d+) (\w+) weighs? the same as (\d+) (\w+)\./), [wanted, count, given] = one(question, /How many (\w+) weigh the same as (\d+) (\w+)\?/);
    // Die Vorlage nennt einzelne Früchte in der Einzahl; der Anfang des Wortes genügt zum Zuordnen.
    const fruit = (word: string) => Object.entries(FRUITS).find(([many]) => many === word || many === `${word}s` || many === `${word}es`)![1];
    const amount = (value: string, word: string) => `${value} ${fruit(word)[value === "1" ? 0 : 1]}`, equal = (left: string, leftWord: string, right: string, rightWord: string) => `${amount(left, leftWord)} ${left === "1" ? "wiegt" : "wiegen"} so viel wie ${amount(right, rightWord)}.`;
    return { text: `Wie viele ${fruit(wanted)[1]} wiegen so viel wie ${amount(count, given)}?`, clues: [equal(a, first, b, second), equal(c, second, d, third), "Früchte derselben Sorte sind immer gleich schwer."], answer,
      wrong: around(Number(answer), [1, 2, 3, 4], 1, Infinity, number) };
  } },
  ages: { key: "alter", draft(question, answer) {
    const [first, second, sum] = one(question, /^(\w+) and (\w+) have ages that add up to (\d+) years\./), past = question.match(/(\d+) years ago, \w+ was (\d) times/), [years, factor] = past?.slice(1) ?? one(question, /In (\d+) years, \w+ will be (\d) times/);
    const times = factor === "2" ? "doppelt" : "dreimal";
    return { text: `Wie alt ist ${first} heute?`, clues: [`${first} und ${second} sind zusammen ${sum} Jahre alt.`, past ? `Vor ${years} Jahren war ${first} ${times} so alt wie ${second} damals.` : `In ${years} Jahren ist ${first} ${times} so alt wie ${second} dann.`],
      answer: `${answer} Jahre`, wrong: around(Number(answer), [1, 2, 3, 4, 5, 6, 8], 4, Number(sum) - 1, value => `${value} Jahre`) };
  } },
  water_jugs: { key: "umfuellen", draft(question, answer) {
    const [a, b, goal] = one(question, /an empty (\d+)-litre jug and an empty (\d+)-litre jug.+ exactly (\d+) litres/);
    if (Number(answer) > 8) return;
    return { text: `Wie viele Schritte brauchst du mindestens, damit genau ${goal} Liter in einem der Krüge sind?`, answer: `${answer} Schritte`,
      clues: [`Du hast einen Wasserhahn und zwei leere Krüge: einen für ${a} Liter und einen für ${b} Liter.`, "Ein Schritt heißt: einen Krug ganz füllen, einen Krug ganz leeren oder umgießen, bis der eine leer oder der andere voll ist."],
      // Die kürzeste Lösung hat hier fast immer eine gerade Schrittzahl; ungerade Angebote wären sofort als falsch erkennbar.
      wrong: around(Number(answer), [2, 4, 6], 2, 14, value => `${value} Schritte`) };
  } },
  clock_angle: { key: "uhr", draft(question, answer) {
    const [hour, minute] = one(question, /clock at (\d+):(\d\d)\?/), value = Number(answer);
    if (Number(minute) % 5 || value < 10 || value > 170) return;
    return { text: `Wie groß ist der kleinere Winkel zwischen den beiden Zeigern um ${hour}:${minute} Uhr?`, clues: ["Der Stundenzeiger wandert gleichmäßig weiter, auch zwischen den vollen Stunden."], answer: `${number(value)} Grad`,
      wrong: around(value, [5, 10, 15, 20, 7.5, 30], 2.5, 180, entry => `${number(entry)} Grad`) };
  } },
};
/** Fast gleiche Namen im selben Rätsel führen nur zu Lesefehlern. */
const alike = [["Ana", "Anna"], ["Noa", "Noah"], ["Lukas", "Lucas"], ["Thiago", "Tiago"], ["Maria", "Mariam"], ["Elena", "Eleni"]];

const rows = readFileSync(".gsg-data/quiz/udgam.jsonl", "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line) as Source);
const questions: QuizChoiceQuestion[] = [], rejected: Record<string, number> = {};
for (const [family, { key, draft }] of Object.entries(families)) {
  let count = 0;
  // Die Prüfsumme in der ID ist zufällig verteilt; ihre Reihenfolge ergibt eine feste, bunte Auswahl.
  for (const row of rows.filter(entry => entry.family === family).sort((a, b) => a.id < b.id ? -1 : 1)) {
    if (count === PER_FAMILY) break;
    if (alike.some(pair => pair.every(name => new RegExp(`\\b${name}\\b`).test(row.question)))) continue;
    const made = draft(row.question, row.answer);
    if (!made) continue;
    const id = `lg-${key}-${row.id.split("-").at(-1)}`;
    let turn = 0;
    const pick: Pick = items => items[createHash("sha256").update(`${id}/${turn++}`).digest().readUInt32BE(0) % items.length];
    const answers = [made.answer, ...made.wrong(pick)];
    let solution = "";
    try { solution = solve({ id, text: made.text, clues: made.clues }); } catch { /* zählt als abgelehnt */ }
    if (solution !== made.answer || answers.length !== 4 || new Set(answers).size !== 4) { rejected[key] = (rejected[key] ?? 0) + 1; continue; }
    questions.push({ id, category: "Logik", kind: "choice", text: made.text, clues: made.clues, answers, source: "udgam", url: "https://huggingface.co/datasets/udgamlabs/logic-puzzles" });
    count++;
  }
  console.log(`${key}: ${count}`);
}
writeFileSync(OUT, "[\n" + questions.map(question => JSON.stringify(question)).join(",\n") + "\n]\n");
console.log(`\n${questions.length} Rätsel in ${OUT}, abgelehnt: ${JSON.stringify(rejected)}`);

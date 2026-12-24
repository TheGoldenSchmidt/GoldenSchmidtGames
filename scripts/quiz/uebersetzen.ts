/**
 * Englische Fragen der Trivia API (https://the-trivia-api.com, CC BY-NC 4.0) für die Übersetzung vorbereiten:
 *   npx tsx scripts/quiz/uebersetzen.ts holen [Anzahl]     neue Fragen nach .gsg-data/quiz/offen.json
 *   npx tsx scripts/quiz/uebersetzen.ts einbauen <Datei…>  Übersetzungen prüfen und ins Paket übernehmen
 * Übersetzungsdatei je Zeile: Nr|Frage|richtige Antwort|falsch|falsch|falsch – oder Nr|- für „ungeeignet“.
 * Nr ist die Stelle in offen.json (ab 0); neue Fragen werden dort nur angehängt.
 * Übersetzt wird nur; Fakten, Antworten und Quelle bleiben die der Vorlage. Ausgegeben werden nur Anzahlen.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { QuizCategory, QuizQuestion } from "../../shared/quizPack/types";

const CACHE = ".gsg-data/quiz/", OPEN = `${CACHE}offen.json`, SKIPPED = "shared/quizPack/ungeeignet.json", OUT = "shared/quizPack/uebersetzt.json";
const categories: Record<string, QuizCategory> = { geography: "Geografie", history: "Geschichte", science: "Wissenschaft", arts_and_literature: "Kunst & Literatur", film_and_tv: "Film & Serien",
  music: "Musik", sport_and_leisure: "Sport & Freizeit", food_and_drink: "Essen & Trinken", society_and_culture: "Gesellschaft", general_knowledge: "Allgemeinwissen" };
interface ApiQuestion { id: string; category: string; question: { text: string }; correctAnswer: string; incorrectAnswers: string[]; type: string; regions: string[]; isNiche: boolean; difficulty: string; sources?: { urls: string[]; checkedAt: string } }

const read = <T>(file: string, fallback: T): T => existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as T : fallback;
const lines = (entries: unknown[]) => "[\n" + entries.map(entry => JSON.stringify(entry)).join(",\n") + "\n]\n";
const pack = read<QuizQuestion[]>(OUT, []), skipped = new Set(read<string[]>(SKIPPED, []));
const open = new Map(read<ApiQuestion[]>(OPEN, []).map(entry => [entry.id, entry]));
const done = new Set([...pack.map(entry => entry.id.slice(3)), ...skipped]);
const [command, ...rest] = process.argv.slice(2);

if (command === "holen") {
  const wanted = Number(rest[0] ?? 300);
  const share = Math.ceil(wanted / Object.keys(categories).length);
  for (const category of Object.keys(categories)) {
    const count = () => [...open.values()].filter(entry => entry.category === category && !done.has(entry.id)).length;
    for (let round = 0; round < 6 && count() < share; round++) {
      const response = await fetch(`https://the-trivia-api.com/v2/questions?limit=50&difficulties=easy,medium&categories=${category}`, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "quiz-pack-builder/1.0" } });
      if (!response.ok) throw new Error(`Trivia API: HTTP ${response.status}`);
      for (const entry of await response.json() as ApiQuestion[]) {
        // Nur belegte, allgemein verständliche Auswahlfragen ohne Landesbezug.
        const usable = entry.type === "text_choice" && entry.incorrectAnswers.length === 3 && entry.sources?.urls.length && !entry.isNiche && !entry.regions.length;
        if (usable && !done.has(entry.id) && count() < share) open.set(entry.id, entry);
      }
      await new Promise(resolve => setTimeout(resolve, 400));
    }
    console.log(`${category}: ${count()} offen`);
  }
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(OPEN, JSON.stringify([...open.values()]));
} else if (command === "einbauen" && rest.length) {
  const problems: string[] = [], numbered = [...open.keys()];
  let added = 0;
  for (const file of rest) for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    const [number, text, ...answers] = line.split("|").map(part => part.trim());
    const id = numbered[Number(number)], original = open.get(id);
    if (!original) { problems.push(`Nr ${number}: unbekannte Vorlage`); continue; }
    if (text === "-") {
      skipped.add(id);
      const previous = pack.findIndex(other => other.id === `tt-${id}`);
      if (previous >= 0) pack.splice(previous, 1);
      continue;
    }
    if (!text || answers.length !== 4 || answers.some(answer => !answer) || new Set(answers).size !== 4) { problems.push(`Nr ${number}: Frage und vier verschiedene Antworten erwartet`); continue; }
    // Zahlen dürfen beim Übersetzen nicht verloren gehen oder sich ändern.
    const digits = (value: string) => (value.replace(/(\d)[.,](?=\d{3})/g, "$1").match(/\d+/g) ?? []).join();
    if ([original.correctAnswer, ...original.incorrectAnswers].some((answer, index) => /^\D*\d[\d.,]*\D*$/.test(answer) && digits(answer) !== digits(answers[index]))) { problems.push(`Nr ${number}: Zahl in einer Antwort weicht ab`); continue; }
    const entry: QuizQuestion = { id: `tt-${id}`, category: categories[original.category], kind: "choice", text, answers, source: "trivia-api", url: original.sources!.urls[0].split("#")[0] };
    const previous = pack.findIndex(other => other.id === entry.id);
    if (previous >= 0) pack[previous] = entry; else { pack.push(entry); added++; }
  }
  if (problems.length) console.error(problems.join("\n"));
  writeFileSync(OUT, lines(pack.sort((a, b) => a.id < b.id ? -1 : 1)));
  writeFileSync(SKIPPED, lines([...skipped].sort()));
  console.log(`${added} neu, ${pack.length} übersetzt, ${skipped.size} als ungeeignet markiert, ${problems.length} Fehler`);
  if (problems.length) process.exit(1);
} else {
  console.error("Aufruf: uebersetzen.ts holen [Anzahl] | einbauen <Datei…>");
  process.exit(1);
}

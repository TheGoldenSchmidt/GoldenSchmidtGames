/**
 * Das Fragenpaket. Nur der Raumkern lädt dieses Modul (Server oder Host-Worker); die Oberfläche
 * erhält Fragen ausschließlich über `publicQuiz`, damit die Lösungen nicht im App-Code der Gäste stehen.
 */
import type { QuizQuestion } from "./types";
import blocked from "./gesperrt.json";
import translated from "./uebersetzt.json";
import wikidata from "./wikidata.json";

const hidden = new Set<string>(blocked);
export const QUIZ_PACK: readonly QuizQuestion[] = ([...wikidata, ...translated] as QuizQuestion[]).filter(question => !hidden.has(question.id));

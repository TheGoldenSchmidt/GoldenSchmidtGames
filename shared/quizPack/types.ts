/** Aufbau des Fragenpakets. Herkunft und Regeln: docs/quiz.md. Fragen dort nie im Wortlaut nennen (Spoiler). */
export const QUIZ_CATEGORIES = ["Geografie", "Geschichte", "Wissenschaft", "Kunst & Literatur", "Film & Serien", "Musik", "Sport & Freizeit", "Essen & Trinken", "Gesellschaft", "Allgemeinwissen", "Logik"] as const;
export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];
export type QuizSource = "wikidata" | "trivia-api" | "udgam";

interface QuizQuestionBase {
  /** Stabil über neue Pakete hinweg, z. B. „wd-hauptstadt-Q142“, „tt-<Fragen-ID>“ oder „lg-luegner-<Prüfsumme>“. */
  id: string;
  category: QuizCategory;
  text: string;
  source: QuizSource;
  /** Beleg zum Nachlesen: Wikidata-Eintrag, Quelle der Trivia API oder Rätselsammlung. */
  url: string;
}
export interface QuizChoiceQuestion extends QuizQuestionBase {
  kind: "choice";
  /** Vier Antworten; im Paket steht die richtige immer zuerst, gemischt wird beim Ziehen. */
  answers: string[];
  /** Logikrätsel: Angaben und Hinweise, je Eintrag eine Zeile. */
  clues?: string[];
}
export interface QuizEstimateQuestion extends QuizQuestionBase {
  kind: "estimate";
  solution: number;
  /** Leer bei Jahreszahlen. */
  unit: string;
}
export type QuizQuestion = QuizChoiceQuestion | QuizEstimateQuestion;

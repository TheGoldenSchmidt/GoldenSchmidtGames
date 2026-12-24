/**
 * Erzeugt Quizfragen aus Wikidata nach festen Satzmustern: `npx tsx scripts/quiz/wikidata.ts [--neu]`.
 * Gibt nur Anzahlen aus, niemals Fragen oder Antworten. `--neu` lädt die Fakten erneut, sonst gilt der
 * Zwischenspeicher in `.gsg-data/quiz/`. Hinter einem Proxy zusätzlich `NODE_USE_ENV_PROXY=1` setzen.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { QuizCategory, QuizQuestion } from "../../shared/quizPack/types";

const CACHE = ".gsg-data/quiz/", OUT = "shared/quizPack/wikidata.json";
const refresh = process.argv.includes("--neu");
type Row = Record<string, string>;

/** Nur Angaben mit bestem Rang und einer echten Quelle (Werk oder Adresse), nicht bloß „importiert aus Wikipedia“. */
const sourced = (statement: string) => `${statement} a wikibase:BestRank. FILTER EXISTS { ${statement} prov:wasDerivedFrom/(pr:P248|pr:P854) [] }`;
const known = (item: string, links: number) => `${item} wikibase:sitelinks ?s. hint:Prior hint:rangeSafe true. FILTER(?s>=${links})`;
const de = (item: string, name: string) => `${item} rdfs:label ${name}. FILTER(LANG(${name})="de")`;
/** Eigennamen führt Wikidata teils nur sprachübergreifend („mul“). Fehlt beides, bleibt die Zeile ohne Namen erhalten und zählt bei der Eindeutigkeit mit. */
const named = (item: string, name: string) => `OPTIONAL { ${item} rdfs:label ${name}De. FILTER(LANG(${name}De)="de") } OPTIONAL { ${item} rdfs:label ${name}Mul. FILTER(LANG(${name}Mul)="mul") } BIND(COALESCE(${name}De, ${name}Mul) AS ${name})`;
/** Alle nicht verworfenen Angaben in Metern samt Rang und Beleg; `steady` verlangt später, dass sie sich einig sind. */
const metres = (property: string) => `?i p:${property} ?st. ?st wikibase:rank ?r; psn:${property}/wikibase:quantityAmount ?v. FILTER(?r!=wikibase:DeprecatedRank) BIND(EXISTS { ?st prov:wasDerivedFrom/(pr:P248|pr:P854) [] } AS ?q)`;
/** Heutige Staaten: Mitglieder der Vereinten Nationen, nicht aufgelöst. */
const state = (item: string) => `${item} wdt:P31 wd:Q3624078; wdt:P463 wd:Q1065. FILTER NOT EXISTS { ${item} wdt:P576 [] }`;
/** Kein zweiter bekannter Eintrag derselben Art mit gleichem deutschen Namen (z. B. mehrere Berge namens Feldberg). */
const alone = (type: string) => `FILTER NOT EXISTS { ?o rdfs:label ?l; wdt:P31 ${type}; wikibase:sitelinks ?os. FILTER(?o!=?i && ?os>=4) }`;

const stepwise = 'hint:Query hint:optimizer "None".';
/** Werk → Urheber: alle eingetragenen Urheber laden; `unique` behält später nur Werke mit genau einem. */
const maker = (where: string, property: string, type: string) => `SELECT ?i ?l ?s ?a ?al WHERE { ${where} ?i p:${property}/ps:${property} ?a. ${de("?i", "?l")} ${named("?a", "?al")} ${alone(type)} }`;

const queries: Record<string, string> = {
  hauptstaedte: `SELECT ?i ?l ?s ?a ?al WHERE { ${state("?i")} ?i p:P36 ?st; wikibase:sitelinks ?s. ?st a wikibase:BestRank; ps:P36 ?a. FILTER NOT EXISTS { ?st pq:P582 [] }
    FILTER NOT EXISTS { ?i p:P36 ?o. ?o ps:P36 ?b. FILTER(?b!=?a) FILTER NOT EXISTS { ?o pq:P582 [] } FILTER NOT EXISTS { ?o wikibase:rank wikibase:DeprecatedRank } } ${de("?i", "?l")} ${de("?a", "?al")} }`,
  kontinente: `SELECT ?i ?a WHERE { ?i wdt:P31 wd:Q3624078; wdt:P30 ?a. }`,
  einwohner: `SELECT ?i ?l ?s ?v ?y WHERE { ${state("?i")} ?i wikibase:sitelinks ?s; p:P1082 ?st. ${sourced("?st")} ?st ps:P1082 ?v; pq:P585 ?t. BIND(YEAR(?t) AS ?y) FILTER(?y>=2022) ${de("?i", "?l")} }`,
  flaechen: `SELECT ?i ?l ?s ?v WHERE { ${state("?i")} ?i wikibase:sitelinks ?s; p:P2046 ?st. ?st a wikibase:BestRank; psn:P2046/wikibase:quantityAmount ?v. ${de("?i", "?l")} }`,
  staedte: `SELECT ?i ?l ?s ?a ?al WHERE { ?i wdt:P31 wd:Q1549591. ${known("?i", 90)} ?i p:P17 ?st. ?st ps:P17 ?a. FILTER NOT EXISTS { ?st pq:P582 [] } ${de("?i", "?l")} ${de("?a", "?al")} ${alone("wd:Q515")} }`,
  orte: `SELECT ?i ?l ?s ?lat ?lon ?a WHERE { ?i wdt:P31 wd:Q1549591; wdt:P17 wd:Q183. ${known("?i", 125)} BIND("de" AS ?a) ?i p:P625 ?st. ?st a wikibase:BestRank; psv:P625 ?g. ?g wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon. ${de("?i", "?l")} }`,
  ziele: `SELECT ?i ?l ?s ?lat ?lon ?a WHERE { ?c wdt:P31 wd:Q3624078; wdt:P30 wd:Q46; wdt:P36 ?i. ?i wikibase:sitelinks ?s. BIND("eu" AS ?a) ?i p:P625 ?st. ?st a wikibase:BestRank; psv:P625 ?g. ?g wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon. ${de("?i", "?l")} }`,
  berge: `SELECT ?i ?l ?s ?v ?r ?q WHERE { ?i wdt:P31 wd:Q8502. ${known("?i", 35)} ${metres("P2044")} ${de("?i", "?l")} ${alone("wd:Q8502")} }`,
  fluesse: `SELECT ?i ?l ?s ?v ?r ?q WHERE { ?i wdt:P31 wd:Q4022. ${known("?i", 65)} ${metres("P2043")} ${de("?i", "?l")} ${alone("wd:Q4022")} }`,
  eroeffnungen: `SELECT ?i ?l ?s ?v WHERE { VALUES ?t { wd:Q12518 wd:Q11303 wd:Q12280 wd:Q1440300 wd:Q483110 wd:Q33506 } ?i wdt:P31 ?t. ${known("?i", 35)} ?i p:P1619 ?st. ${sourced("?st")} ?st psv:P1619 ?x. ?x wikibase:timePrecision ?p; wikibase:timeValue ?t2. FILTER(?p>=9) BIND(YEAR(?t2) AS ?v) ${de("?i", "?l")} }`,
  geburten: `SELECT ?i ?l ?s ?v WHERE { ${known("?i", 140)} ?i wdt:P31 wd:Q5; p:P569 ?st. ${sourced("?st")} ?st psv:P569 ?x. ?x wikibase:timePrecision ?p; wikibase:timeValue ?t. FILTER(?p>=9) BIND(YEAR(?t) AS ?v) ${de("?i", "?l")} }`,
  filme: maker(`?i wdt:P31 wd:Q11424. ${known("?i", 55)}`, "P57", "wd:Q11424"),
  // Frühestes Datum aller Angaben; die deutsche Kurzbeschreibung dient als unabhängige Gegenprobe.
  filmjahre: `SELECT ?i ?l ?s ?d (MIN(YEAR(?t)) AS ?v) WHERE { ?i wdt:P31 wd:Q11424. ${known("?i", 65)} ?i p:P577 ?st. ?st ps:P577 ?t. FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank } ${de("?i", "?l")} ?i schema:description ?d. FILTER(LANG(?d)="de") ${alone("wd:Q11424")} } GROUP BY ?i ?l ?s ?d`,
  buecher: maker(`VALUES ?t { wd:Q7725634 wd:Q8261 } ?i wdt:P31 ?t. ${known("?i", 35)}`, "P50", "wd:Q7725634"),
  gemaelde: maker(`${stepwise} ?m wdt:P106 wd:Q1028181; wikibase:sitelinks ?ms. FILTER(?ms>=100) ?i wdt:P170 ?m; wdt:P31 wd:Q3305213; wikibase:sitelinks ?s. FILTER(?s>=14)`, "P170", "wd:Q3305213"),
  opern: maker(`${stepwise} ?i wdt:P7937 wd:Q1344; wikibase:sitelinks ?s. FILTER(?s>=18)`, "P86", "wd:Q58483083"),
  alben: maker(`${stepwise} ?i wdt:P31 wd:Q482994; wikibase:sitelinks ?s. FILTER(?s>=28)`, "P175", "wd:Q482994"),
  bands: `SELECT DISTINCT ?i ?a WHERE { ${stepwise} ?w wdt:P31 wd:Q482994; wikibase:sitelinks ?s. FILTER(?s>=28) ?w wdt:P175 ?i. ?i wdt:P527|^wdt:P463 ?a. }`,
  elemente: `SELECT ?i ?l ?s ?a ?v WHERE { ?i wdt:P31 wd:Q11344; wdt:P246 ?a; wdt:P1086 ?v; wikibase:sitelinks ?s. ${de("?i", "?l")} }`
};

async function load(name: string): Promise<Row[]> {
  const file = `${CACHE}${name}.json`;
  if (!refresh && existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Row[];
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch("https://query.wikidata.org/sparql", { method: "POST", signal: AbortSignal.timeout(65000),
        headers: { "User-Agent": "quiz-pack-builder/1.0", Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ query: queries[name] }) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json() as { results: { bindings: Record<string, { value: string }>[] } };
      const rows = data.results.bindings.map(binding => Object.fromEntries(Object.entries(binding).map(([key, cell]) => [key, cell.value.replace("http://www.wikidata.org/entity/", "")])));
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, JSON.stringify(rows));
      return rows;
    } catch (error) {
      if (attempt >= 1) throw new Error(`${name}: ${error instanceof Error ? error.message : error}`);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}

/** Gleiche Fakten ergeben immer dasselbe Paket: Auswahl und falsche Antworten hängen nur an den IDs. */
const rank = (...parts: string[]) => createHash("sha256").update(parts.join("|")).digest("hex");
const ordered = <T>(rows: T[], key: (row: T) => string) => [...rows].sort((a, b) => key(a) < key(b) ? -1 : 1);
const words = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\d]{4,}/gu) ?? [];
/** Die Antwort darf nicht schon im Namen stecken (ganz oder als Wortanfang). */
const leaks = (question: string, answer: string) => words(answer).some(a => words(question).some(q => q.startsWith(a.slice(0, 5)) || a.startsWith(q.slice(0, 5))));
/** Eindeutiger Wert je Eintrag: widersprüchliche oder mehrfache Angaben fallen ganz heraus. */
function unique(rows: Row[], field: string): Row[] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.i, [...groups.get(row.i) ?? [], row]);
  const names = new Map<string, Set<string>>();
  for (const row of rows) names.set(row.l, (names.get(row.l) ?? new Set()).add(row.i));
  return [...groups.values()].filter(group => new Set(group.map(row => row[field])).size === 1).map(group => group[0])
    .filter(row => row.l && !/^Q\d+$/.test(row.l) && row.l.length <= 48 && names.get(row.l)!.size === 1);
}
/** Messwerte: Alle Angaben liegen höchstens `tolerance` auseinander und mindestens eine ist belegt; es gilt die bevorzugte. */
function steady(rows: Row[], tolerance: number): Row[] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.i, [...groups.get(row.i) ?? [], row]);
  return unique([...groups.values()].flatMap(group => {
    const chosen = group.find(row => row.r.endsWith("PreferredRank")) ?? group[0], value = Number(chosen.v);
    return group.some(row => row.q === "true") && group.every(row => Math.abs(Number(row.v) - value) <= value * tolerance) ? [chosen] : [];
  }), "v");
}
const wiki = (id: string) => `https://www.wikidata.org/wiki/${id}`;
const best = (rows: Row[], limit: number) => [...rows].sort((a, b) => Number(b.s) - Number(a.s) || (a.i < b.i ? -1 : 1)).slice(0, limit);

const questions: QuizQuestion[] = [], counts: Record<string, number> = {};
function add(question: QuizQuestion) {
  questions.push(question);
  const template = question.id.split("-")[1];
  counts[template] = (counts[template] ?? 0) + 1;
}
/** Auswahlfrage „Eintrag → zugehöriger Name“; falsche Antworten stammen aus denselben belegten Daten. */
function pick(template: string, category: QuizCategory, rows: Row[], limit: number, text: (row: Row) => string, pool: (row: Row) => Row[] = () => rows, perAnswer = 3) {
  const uses = new Map<string, number>();
  const varied = best(rows, rows.length).filter(entry => {
    if (!entry.al || leaks(entry.l, entry.al)) return false;
    uses.set(entry.a, (uses.get(entry.a) ?? 0) + 1);
    return uses.get(entry.a)! <= perAnswer;
  });
  for (const row of varied.slice(0, limit)) {
    const wrong = [...new Map(ordered(pool(row), other => rank(row.i, other.a)).filter(other => other.al && other.a !== row.a && other.al !== row.al && !leaks(row.l, other.al)).map(other => [other.al, other.al])).values()].slice(0, 3);
    if (wrong.length === 3) add({ id: `wd-${template}-${row.i}`, category, kind: "choice", text: text(row), answers: [row.al, ...wrong], source: "wikidata", url: wiki(row.i) });
  }
}
/** Vergleich von vier Einträgen; der Abstand zum Zweitbesten ist so groß, dass Messunterschiede nichts ändern. */
function compare(template: string, category: QuizCategory, rows: Row[], limit: number, text: string, clear: (best: number, next: number) => boolean) {
  let made = 0;
  for (const row of ordered(rows, entry => rank(template, entry.i))) {
    if (made >= limit) return;
    // Drei der zwölf nächstliegenden eindeutigen Werte: knapp genug zum Rätseln, weit genug für eine sichere Lösung.
    const close = rows.filter(other => other.i !== row.i && clear(Number(row.v), Number(other.v)))
      .sort((a, b) => Math.abs(Number(a.v) - Number(row.v)) - Math.abs(Number(b.v) - Number(row.v)) || (a.i < b.i ? -1 : 1)).slice(0, 12);
    const wrong = ordered(close, entry => rank(template, row.i, entry.i)).slice(0, 3);
    if (wrong.length < 3) continue;
    add({ id: `wd-${template}-${row.i}`, category, kind: "choice", text, answers: [row.l, ...wrong.map(entry => entry.l)], source: "wikidata", url: wiki(row.i) });
    made++;
  }
}
function estimate(template: string, category: QuizCategory, rows: Row[], limit: number, text: (row: Row) => string, unit: string, value: (row: Row) => number = row => Math.round(Number(row.v))) {
  for (const row of best(rows, limit)) {
    const solution = value(row);
    if (Number.isSafeInteger(solution) && solution > 0) add({ id: `wd-${template}-${row.i}`, category, kind: "estimate", text: text(row), solution, unit, source: "wikidata", url: wiki(row.i) });
  }
}

const names = Object.keys(queries), data: Record<string, Row[]> = {}, failed: string[] = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    try { data[name] = await load(name); console.log(`${name}: ${data[name].length} Fakten`); }
    catch (error) { failed.push(error instanceof Error ? error.message : String(error)); }
  }
}));
if (failed.length) { console.error("Nicht geladen – Paket bleibt unverändert:\n" + failed.join("\n")); process.exit(1); }

// Regierungssitz, Verlegung oder Streit um den Status: Diese Hauptstädte sind keine eindeutigen Quizfragen.
const disputed = new Set(["Q801", "Q219060", "Q865", "Q750", "Q258", "Q55", "Q29999", "Q854", "Q962", "Q1008", "Q924", "Q967", "Q983", "Q252", "Q1050", "Q833", "Q236", "Q1246", "Q842", "Q805", "Q836"]);
const home = new Set(["Q183", "Q40", "Q39"]); // Für uns zu leicht: Deutschland, Österreich, Schweiz.
const continents = new Map<string, Set<string>>();
for (const row of data.kontinente) continents.set(row.i, (continents.get(row.i) ?? new Set()).add(row.a));
const near = (a: string, b: string) => [...continents.get(a) ?? []].some(entry => continents.get(b)?.has(entry));
const capitals = unique(data.hauptstaedte, "a").filter(row => !disputed.has(row.i));
const abroad = capitals.filter(row => !home.has(row.i));
const bandmates = new Set(data.bands.flatMap(row => [`${row.i}|${row.a}`, `${row.a}|${row.i}`]));
const capitalIds = new Set(data.hauptstaedte.map(row => row.a));
const millions = (row: Row) => Math.round(Number(row.v) / 1e6);
const people = unique(data.geburten, "v").filter(row => Number(row.v) >= 1400 && !/^(Adolf Hitler|Corbin Bleu|Basshunter)$/.test(row.l));
const inhabitants = unique(data.einwohner, "v"), areas = unique(data.flaechen, "v").filter(row => Number(row.v) >= 5e9 && row.i !== "Q29999");
const mountains = steady(data.berge, 0.01).filter(row => Number(row.v) >= 200), rivers = steady(data.fluesse, 0.04).filter(row => Number(row.v) >= 1e5);
const films = unique(data.filmjahre, "v").filter(row => Number(row.v) >= 1920 && row.d.match(/\b(19|20)\d\d\b/g)?.join() === row.v);

pick("hauptstadt", "Geografie", abroad, 70, row => `Wie heißt die Hauptstadt dieses Landes: ${row.l}?`, row => capitals.filter(other => near(row.i, other.i)));
const reversed = abroad.map(row => ({ ...row, i: row.a, l: row.al, a: row.i, al: row.l }));
pick("land", "Geografie", unique(reversed, "a"), 60, row => `Welches Land hat die Hauptstadt ${row.l}?`, row => reversed.filter(other => near(row.a, other.a)));
const cities = unique(data.staedte, "a").filter(row => !capitalIds.has(row.i) && !home.has(row.a));
pick("stadt", "Geografie", cities, 90, row => `In welchem Land liegt die Stadt ${row.l}?`, row => cities.filter(other => near(row.a, other.a)), 7);
compare("einwohner", "Geografie", inhabitants.filter(row => Number(row.v) >= 3e6), 40, "Welches dieser Länder hat die meisten Einwohner?", (a, b) => a >= b * 1.5);
compare("flaeche", "Geografie", areas, 40, "Welches dieser Länder hat die größte Fläche?", (a, b) => a >= b * 1.4);
compare("berg", "Geografie", best(mountains, 120), 35, "Welcher dieser Berge ist am höchsten?", (a, b) => a >= b + 400);
compare("fluss", "Geografie", best(rivers, 100), 35, "Welcher dieser Flüsse ist am längsten?", (a, b) => a >= b * 1.4);
compare("frueher", "Geschichte", best(people, 260), 70, "Wer von diesen Personen wurde zuerst geboren?", (a, b) => a <= b - 25);
compare("filmalter", "Film & Serien", best(films, 200), 45, "Welcher dieser Filme kam zuerst heraus?", (a, b) => a <= b - 5);
// Religiöse und überlieferte Texte haben keine gesicherten Verfasser; Hetzschriften gehören in kein Partyspiel.
const unsure = new Set(["Paulus von Tarsus", "Mose", "Salomo", "Johannes von Patmos", "Lukas der Evangelist", "verschiedene Autoren", "Anonymus", "Fu Xi", "Vyasa", "Walmiki", "Laozi", "Turold", "Vatsyayana Mallanaga", "Hitler", "Adolf Hitler",
  // In sehr vielen Sprachen beschrieben, hier aber kaum bekannt.
  "Lordi", "Basshunter", "Corbin Bleu", "Burzum"]);
const makers = (name: string) => unique(data[name], "a").filter(row => !unsure.has(row.al));
pick("regie", "Film & Serien", makers("filme"), 90, row => `Wer führte beim Film „${row.l}“ Regie?`);
pick("buch", "Kunst & Literatur", makers("buecher"), 90, row => `Wer schrieb „${row.l}“?`);
pick("gemaelde", "Kunst & Literatur", makers("gemaelde"), 45, row => `Wer malte „${row.l}“?`);
pick("oper", "Musik", makers("opern"), 40, row => `Wer komponierte „${row.l}“?`);
pick("album", "Musik", makers("alben"), 70, row => `Von wem stammt das Album „${row.l}“?`, row => makers("alben").filter(other => !bandmates.has(`${row.a}|${other.a}`)));
const elements = unique(data.elemente, "a").filter(row => Number(row.v) >= 1 && Number(row.v) <= 118).map((row): Row => ({ ...row, al: row.l, a: row.i, l: row.a }));
pick("element", "Wissenschaft", elements.filter(row => Number(row.v) <= 94 && !row.al.toLowerCase().startsWith(row.l.toLowerCase())), 40, row => `Welches chemische Element hat das Symbol ${row.l}?`, row => elements.filter(other => Number(other.v) <= 94 && other.al[0] !== row.al[0]));

estimate("mio", "Geografie", inhabitants.filter(row => millions(row) >= 5), 60, row => `Wie viele Millionen Menschen lebten ${row.y} in diesem Land: ${row.l}?`, "Millionen", millions);
estimate("hoehe", "Geografie", mountains, 60, row => `Wie hoch ist dieser Berg: ${row.l}?`, "Meter");
estimate("laenge", "Geografie", rivers, 45, row => `Wie lang ist dieser Fluss: ${row.l}?`, "Kilometer", row => Math.round(Number(row.v) / 1000));
estimate("eroeffnet", "Geschichte", unique(data.eroeffnungen, "v").filter(row => Number(row.v) >= 1600 && !/\d{4}|^Freiheitsturm$/.test(row.l)), 45, row => `In welchem Jahr wurde eröffnet: ${row.l}?`, "");
estimate("geboren", "Geschichte", people, 90, row => `In welchem Jahr wurde ${row.l} geboren?`, "");
estimate("filmjahr", "Film & Serien", films.filter(row => !/\d{4}/.test(row.l)), 80, row => `In welchem Jahr kam der Film „${row.l}“ heraus?`, "");

const places = unique([...data.orte, ...data.ziele.filter(row => !data.orte.some(other => other.i === row.i))], "lat"), german = places.filter(row => row.a === "de"), radians = Math.PI / 180;
const distance = (a: Row, b: Row) => {
  const [p, q] = [Number(a.lat) * radians, Number(b.lat) * radians], turn = (Number(b.lon) - Number(a.lon)) * radians;
  return 6371 * Math.acos(Math.min(1, Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(turn)));
};
const pairs = german.flatMap(from => places.filter(to => to.i !== from.i && (to.a === "eu" || to.i > from.i)).map(to => ({ from, to, km: Math.round(distance(from, to)) }))).filter(pair => pair.km >= 80);
for (const { from, to, km } of ordered(pairs, pair => rank("luftlinie", pair.from.i, pair.to.i)).slice(0, 60)) {
  add({ id: `wd-luftlinie-${from.i}_${to.i}`, category: "Geografie", kind: "estimate", text: `Wie viele Kilometer Luftlinie liegen zwischen ${from.l} und ${to.l}?`, solution: km, unit: "Kilometer", source: "wikidata", url: wiki(from.i) });
}

questions.sort((a, b) => a.id < b.id ? -1 : 1);
writeFileSync(OUT, "[\n" + questions.map(question => JSON.stringify(question)).join(",\n") + "\n]\n");
console.log(`\n${questions.length} Fragen in ${OUT}`);
console.log(Object.entries(counts).map(([template, count]) => `  ${template}: ${count}`).join("\n"));

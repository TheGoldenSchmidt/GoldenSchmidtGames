/**
 * Löst ein Logikrätsel allein aus seinem deutschen Wortlaut, ohne Vorlage und Lösung zu kennen. So fallen auch
 * Übersetzungsfehler auf. Genutzt von logik.ts vor der Aufnahme und von quiz-rules-test.ts für das fertige Paket.
 * Rückgabe ist der Wortlaut der richtigen Antwort; ohne eindeutige Lösung gibt es einen Fehler.
 */
export interface Puzzle { id: string; text: string; clues?: string[] }

export const PETS: Record<string, [name: string, dative: string, question: string]> = { cat: ["Katze", "der Katze", "die Katze"], dog: ["Hund", "dem Hund", "der Hund"], parrot: ["Papagei", "dem Papagei", "der Papagei"],
  fish: ["Fisch", "dem Fisch", "der Fisch"], rabbit: ["Kaninchen", "dem Kaninchen", "das Kaninchen"], turtle: ["Schildkröte", "der Schildkröte", "die Schildkröte"] };
export const DRINKS: Record<string, string> = { tea: "Tee", coffee: "Kaffee", milk: "Milch", juice: "Saft", water: "Wasser", lassi: "Lassi" };
export const COLOURS: Record<string, [name: string, inflected: string]> = { red: ["Rot", "roten"], blue: ["Blau", "blauen"], green: ["Grün", "grünen"], yellow: ["Gelb", "gelben"], white: ["Weiß", "weißen"], orange: ["Orange", "orangefarbenen"] };
export const FRUITS: Record<string, [one: string, many: string]> = { apples: ["Apfel", "Äpfel"], pears: ["Birne", "Birnen"], plums: ["Pflaume", "Pflaumen"], melons: ["Melone", "Melonen"],
  lemons: ["Zitrone", "Zitronen"], mangoes: ["Mango", "Mangos"], coconuts: ["Kokosnuss", "Kokosnüsse"], oranges: ["Orange", "Orangen"] };

export const number = (value: number) => String(value).replace("-", "−").replace(".", ",");
const parse = (value: string) => Number(value.replace("−", "-").replace(",", "."));
export const people = (names: string[]) => names.length === 0 ? "Niemand" : names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;
export const permutations = <T>(items: T[]): T[][] => items.length < 2 ? [items] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [item, ...rest]));

function match(line: string | undefined, pattern: RegExp): string[] {
  const found = line?.match(pattern);
  if (!found) throw new Error("Wortlaut nicht lesbar");
  return found.slice(1);
}
function only<T>(solutions: T[]): T {
  if (solutions.length !== 1) throw new Error(`${solutions.length} Lösungen statt einer`);
  return solutions[0];
}

const solvers: Record<string, (text: string, clues: string[]) => string> = {
  luegner(_text, clues) {
    const said = clues.slice(1).map(clue => match(clue, /^(\S+) sagt: „(\S+) (ist ein Ritter|und ich gehören zur selben Sorte|und ich gehören zu verschiedenen Sorten)\.“$/));
    const names = said.map(([speaker]) => speaker).sort();
    if (new Set(names).size !== names.length || said.some(([, about]) => !names.includes(about))) throw new Error("Personen unklar");
    const fits = Array.from({ length: 2 ** names.length }, (_, mask) => names.filter((_, i) => mask >> i & 1)).filter(knights => said.every(([speaker, about, claim]) => {
      const same = knights.includes(speaker) === knights.includes(about);
      return knights.includes(speaker) === (claim.startsWith("ist") ? knights.includes(about) : claim.includes("selben") ? same : !same);
    }));
    return people(only(fits));
  },
  groesse(_text, clues) {
    const pairs = clues.map(clue => match(clue, /^(\S+) ist größer als (\S+)\.$/));
    return only(permutations([...new Set(pairs.flat())]).filter(order => pairs.every(([tall, small]) => order.indexOf(tall) < order.indexOf(small)))).join(", ");
  },
  haeuser(text, clues) {
    const groups: Record<string, string[]> = { person: match(clues[1], /^Darin wohnen (.+)\.$/)[0].split(/, | und /) };
    let next = 2;
    for (const [key, intro] of [["tier", "Jede Person hat ein anderes Tier: "], ["getraenk", "Jede Person trinkt etwas anderes: "], ["farbe", "Jedes Haus hat eine andere Farbe: "]]) {
      if (clues[next].startsWith(intro)) groups[key] = clues[next++].slice(intro.length, -1).split(", ");
    }
    const thing = (words: string): [string, string] => {
      const phrase = words.replace(/^(Die|die|der) Person/, "Person").replace(/,$/, "");
      const pet = Object.values(PETS).find(entry => phrase === `Person mit ${entry[1]}`), colour = Object.values(COLOURS).find(entry => phrase === `Person im ${entry[1]} Haus`), drink = phrase.match(/^Person, die (\S+) trinkt$/);
      const found: [string, string] = pet ? ["tier", pet[0]] : colour ? ["farbe", colour[0]] : drink ? ["getraenk", drink[1]] : ["person", phrase];
      if (!groups[found[0]]?.includes(found[1])) throw new Error("Hinweis nennt Unbekanntes");
      return found;
    };
    const rules = clues.slice(next).map(clue => {
      const place = clue.match(/^(.+) wohnt in Haus (\d)\.$/);
      if (place) { const a = thing(place[1]); return (at: (entry: [string, string]) => number) => at(a) === Number(place[2]) - 1; }
      const [first, relation, second] = match(clue, /^(.+?) (wohnt direkt links neben|wohnt direkt neben|ist nicht|ist) (.+)\.$/), a = thing(first), b = thing(second);
      return (at: (entry: [string, string]) => number) => relation === "ist" ? at(a) === at(b) : relation === "ist nicht" ? at(a) !== at(b) : relation.includes("links") ? at(a) + 1 === at(b) : Math.abs(at(a) - at(b)) === 1;
    });
    let layouts: Record<string, string[]>[] = [{}];
    for (const [key, values] of Object.entries(groups)) layouts = layouts.flatMap(layout => permutations(values).map(order => ({ ...layout, [key]: order })));
    const layout = only(layouts.filter(entry => rules.every(rule => rule(([key, value]) => entry[key].indexOf(value)))));
    const pet = Object.values(PETS).find(entry => text === `Wem gehört ${entry[2]}?`), colour = Object.values(COLOURS).find(entry => text === `Wer wohnt im ${entry[1]} Haus?`);
    const house = pet ? layout.tier.indexOf(pet[0]) : colour ? layout.farbe.indexOf(colour[0]) : layout.getraenk.indexOf(match(text, /^Wer trinkt (\S+)\?$/)[0]);
    return layout.person[house];
  },
  /** Alle einfachen Regeln, die zu den gezeigten Zahlen passen, müssen dieselbe nächste Zahl ergeben. */
  zahlenreihe(_text, clues) {
    const s = clues[0].replace(/, …$/, "").split(", ").map(parse), n = s.length, next = new Set<number>();
    const diff = (values: number[]) => values.slice(1).map((value, i) => value - values[i]), constant = (values: number[]) => values.every(value => value === values[0]);
    const step = diff(s), bend = diff(step);
    if (constant(bend)) next.add(s[n - 1] + step[n - 2] + bend[0]);
    if (s.slice(2).every((value, i) => value === s[i] + s[i + 1])) next.add(s[n - 1] + s[n - 2]);
    for (let factor = -5; factor <= 5; factor++) if (constant(s.slice(1).map((value, i) => value - factor * s[i]))) next.add(factor * s[n - 1] + s[1] - factor * s[0]);
    const even = diff(s.filter((_, i) => i % 2 === 0)), odd = diff(s.filter((_, i) => i % 2 === 1));
    if (n >= 7 && constant(even) && constant(odd)) next.add(s[n - 2] + (n % 2 ? odd[0] : even[0]));
    return number(only([...next]));
  },
  waage(text, clues) {
    const kind = (word: string) => Object.values(FRUITS).findIndex(names => names.includes(word));
    const [a, b] = clues.slice(0, 2).map(clue => match(clue, /^(\d+) (\S+) wieg(?:t|en) so viel wie (\d+) (\S+)\.$/));
    const [wanted, count, given] = match(text, /^Wie viele (\S+) wiegen so viel wie (\d+) (\S+)\?$/);
    if (kind(a[1]) !== kind(given) || kind(a[3]) !== kind(b[1]) || kind(b[3]) !== kind(wanted) || new Set([given, a[3], wanted].map(kind)).size !== 3) throw new Error("Früchte unklar");
    const top = Number(count) * Number(a[2]) * Number(b[2]), bottom = Number(a[0]) * Number(b[0]);
    if (top % bottom) throw new Error("Keine ganze Zahl");
    return number(top / bottom);
  },
  alter(text, clues) {
    const [first, second, sum] = match(clues[0], /^(\S+) und (\S+) sind zusammen (\d+) Jahre alt\.$/), past = clues[1].startsWith("Vor");
    const [years, older, times, younger] = match(clues[1], past ? /^Vor (\d+) Jahren war (\S+) (doppelt|dreimal) so alt wie (\S+) damals\.$/ : /^In (\d+) Jahren ist (\S+) (doppelt|dreimal) so alt wie (\S+) dann\.$/);
    const asked = match(text, /^Wie alt ist (\S+) heute\?$/)[0], shift = past ? -Number(years) : Number(years), factor = times === "doppelt" ? 2 : 3;
    if (older !== first || younger !== second || asked !== first) throw new Error("Personen unklar");
    return `${only(Array.from({ length: Number(sum) + 1 }, (_, age) => age).filter(age => Number(sum) - age + shift >= 1 && age + shift === factor * (Number(sum) - age + shift)))} Jahre`;
  },
  umfuellen(text, clues) {
    const [a, b] = match(clues[0], /einen für (\d+) Liter und einen für (\d+) Liter\.$/).map(Number), goal = Number(match(text, /damit genau (\d+) Liter? in/)[0]);
    let level: [number, number][] = [[0, 0]];
    const seen = new Set(["0,0"]);
    for (let steps = 0; level.length; steps++) {
      if (level.some(state => state.includes(goal))) return `${steps} Schritte`;
      level = level.flatMap(([x, y]): [number, number][] => { const right = Math.min(x, b - y), left = Math.min(y, a - x); return [[a, y], [x, b], [0, y], [x, 0], [x - right, y + right], [x + left, y - left]]; })
        .filter(state => !seen.has(state.join()) && seen.add(state.join()));
    }
    throw new Error("Nicht lösbar");
  },
  uhr(text) {
    const [hour, minute] = match(text, /um (\d+):(\d\d) Uhr\?$/).map(Number), gap = Math.abs((hour % 12) * 30 + minute / 2 - minute * 6);
    return `${number(Math.min(gap, 360 - gap))} Grad`;
  },
};

export const solve = (puzzle: Puzzle) => solvers[puzzle.id.split("-")[1]](puzzle.text, puzzle.clues ?? []);

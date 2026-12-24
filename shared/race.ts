/**
 * Online-Rennen (Kart Adventure, Tricky Tracks): Jedes Handy fährt sein eigenes Fahrzeug im Unity-Build und meldet Ort und
 * Ereignisse. Der Raum lost Strecken aus, gibt Start und Ende, prüft Meldungen und Zielzeiten und führt die Punkte.
 */
import { RACE_NUMBERS, RACE_SIZES, RACE_TRACKS, type RaceKind, type RaceSize, type RaceStop } from "./raceTracks";

export const RACE_COUNTS = [1, 3, 5] as const;
export const RACE_POOLS = ["gemischt", "fest", "zufall"] as const;
export interface RaceOptions {
  /** Ein einzelnes Rennen oder ein Grand Prix über drei oder fünf Strecken. */
  races: (typeof RACE_COUNTS)[number];
  pool: (typeof RACE_POOLS)[number];
  size: RaceSize | "alle";
  /** Kart: Bots füllen das Feld auf sechs. */
  bots: boolean;
}
export const RACE_DEFAULTS: RaceOptions = { races: 3, pool: "gemischt", size: "alle", bots: true };

export const RACE_FIELD = 6;
/** Punkte nach Platz. */
export const RACE_POINTS = [10, 7, 5, 3, 2, 1] as const;
/** Zeiten der Raumuhr in Millisekunden. */
export const RACE_TIMES = {
  /** So lange wartet der Raum auf Handys, die noch laden. */
  loading: 60_000,
  /** Vom letzten „bereit“ bis zum Start. */
  countdown: 4_000,
  /** Restzeit, sobald die erste Person im Ziel ist. */
  closing: 45_000,
  /** Nach der letzten Zieleinfahrt bleibt die Strecke kurz stehen. */
  cheering: 2_500,
  limit: 480_000,
  results: 25_000,
  /** Ohne Meldung übergibt der Raum die Bots an ein anderes Handy. */
  silent: 2_500
} as const;
/** Schneller ist keine Strecke zu schaffen (Sekunden). */
export const RACE_MIN_TIME: Record<RaceKind, number> = { kart: 40, tricky: 12 };
/** Zahlen je Fahrzeugmeldung und je Ereignis (`RaceGuest.Fields`, `KartSim.EventFields`). */
export const RACE_ROW = 18, RACE_EVENT = 8;
const ROW_WAY = 13, MAX_EVENTS = 40;

const BOTS = [
  { name: "Malik", characterId: "rig_malik" }, { name: "Wikinger Max", characterId: "rig_max" }, { name: "The Hot Mili", characterId: "lab_mili" },
  { name: "Krösus", characterId: "lab_kroesus" }, { name: "TheGoldenSchmidt", characterId: "rig_sonnenschmied" }
] as const;

export interface RaceSeat { id: string; name: string; bot?: boolean; characterId?: string }
export interface RaceResult {
  /** Plätze in der Reihenfolge des Ziels; Zeit in Sekunden, `null` = nicht im Ziel. */
  order: number[];
  times: Array<number | null>;
}
export interface RaceGame {
  kind: RaceKind;
  /** Menschen zuerst, dann Bots; die Stelle ist Startplatz und Farbe. */
  seats: RaceSeat[];
  stops: RaceStop[];
  race: number;
  seed: number;
  phase: "loading" | "racing" | "results" | "finished";
  phaseAt: number;
  startAt: number;
  /** Ende des laufenden Rennens, sobald es feststeht. */
  endsAt: number;
  ready: Record<string, boolean>;
  times: Array<number | null>;
  /** Handy, das die Bots fährt. */
  pilot: string;
  /** Letzte Meldung je Platz, für Wertung und Wiederbeitritt. */
  rows: Array<number[] | null>;
  heard: Record<string, number>;
  results: RaceResult[];
  totals: number[];
  winners: string[];
  /** In der Sicht eines Handys: Restzeiten in Millisekunden statt Raumuhr. */
  startIn?: number;
  endsIn?: number;
  nextIn?: number;
}

export function raceOptions(value: Partial<Record<keyof RaceOptions, unknown>> = {}): RaceOptions {
  const next = { ...RACE_DEFAULTS, ...value } as RaceOptions;
  if (!RACE_COUNTS.includes(next.races) || !RACE_POOLS.includes(next.pool) || (next.size !== "alle" && !RACE_SIZES.includes(next.size)) || typeof next.bots !== "boolean") throw new Error("Ungültige Rennen-Einstellungen.");
  return { races: next.races, pool: next.pool, size: next.size, bots: next.bots };
}

const pick = (limit: number, random: () => number) => Math.min(limit - 1, Math.floor(random() * limit));

/** Strecken eines Grand Prix ohne Wiederholung; fehlen feste Strecken der Länge, füllt der Zufall auf. */
export function drawRaceStops(kind: RaceKind, options: RaceOptions, random: () => number): RaceStop[] {
  const tracks = RACE_TRACKS[kind], fixed: RaceStop[] = tracks.flatMap((entry, track) => options.size === "alle" || entry.size === options.size ? [{ track, number: 0 }] : []);
  const [from, to] = options.size === "alle" ? [0, RACE_NUMBERS.lang[1]] : RACE_NUMBERS[options.size];
  const wanted = options.pool === "fest" ? options.races : options.pool === "zufall" ? 0 : options.races === 1 ? pick(2, random) : Math.ceil(options.races / 2);
  const stops: RaceStop[] = [];
  while (stops.length < wanted && fixed.length) stops.push(...fixed.splice(pick(fixed.length, random), 1));
  while (stops.length < options.races) {
    const number = from + pick(to - from, random);
    if (!stops.some(stop => stop.track === tracks.length && stop.number === number)) stops.push({ track: tracks.length, number });
  }
  for (let i = stops.length - 1; i > 0; i--) { const j = pick(i + 1, random); [stops[i], stops[j]] = [stops[j], stops[i]]; }
  return stops;
}

const people = (game: RaceGame) => game.seats.filter(seat => !seat.bot);
const seatOf = (game: RaceGame, playerId: string) => game.seats.findIndex(seat => !seat.bot && seat.id === playerId);

export function createRaceGame(players: RaceSeat[], kind: RaceKind, options: RaceOptions, random: () => number, now: number): RaceGame {
  if (players.length < 2 || players.length > RACE_FIELD) throw new Error("Ein Online-Rennen braucht zwei bis sechs Personen.");
  const seats: RaceSeat[] = players.map(({ id, name, characterId }) => ({ id, name, characterId }));
  if (kind === "kart" && options.bots) {
    const free = [...BOTS].sort((a, b) => Number(players.some(p => p.characterId === a.characterId)) - Number(players.some(p => p.characterId === b.characterId)));
    while (seats.length < RACE_FIELD) { const bot = free.shift()!; seats.push({ id: `bot-${seats.length}`, bot: true, ...bot }); }
  }
  const game: RaceGame = { kind, seats, stops: drawRaceStops(kind, options, random), race: 0, seed: pick(1_000_000, random), phase: "loading", phaseAt: now, startAt: 0, endsAt: 0,
    ready: {}, times: [], pilot: players[0].id, rows: [], heard: {}, results: [], totals: seats.map(() => 0), winners: [] };
  return prepare(game, 0, now);
}

function prepare(game: RaceGame, race: number, now: number): RaceGame {
  return { ...game, race, phase: "loading", phaseAt: now, startAt: 0, endsAt: 0, ready: {}, heard: {}, times: game.seats.map(() => null), rows: game.seats.map(() => null) };
}

function running(game: RaceGame, race: unknown) {
  if (race !== game.race) throw new Error("Dieses Rennen ist vorbei.");
}

/** Das Handy hat die Strecke gebaut. */
export function readyRace(game: RaceGame, playerId: string, race: unknown): RaceGame {
  if (seatOf(game, playerId) < 0) throw new Error("Du fährst in diesem Rennen nicht mit.");
  running(game, race);
  return game.ready[playerId] ? game : { ...game, ready: { ...game.ready, [playerId]: true } };
}

export interface RaceReport { race: number; clock: number; rows: number[]; events: number[] }
const numbers = (value: unknown, stride: number, most: number): value is number[] =>
  Array.isArray(value) && value.length % stride === 0 && value.length <= stride * most && value.every(entry => typeof entry === "number" && Number.isFinite(entry) && Math.abs(entry) < 1e7);

/** Prüft eine Fahrmeldung: nur eigene Plätze, Bots nur vom zuständigen Handy. Wirft nicht, damit eine verspätete Meldung nichts stört. */
export function checkRaceReport(game: RaceGame, playerId: string, report: Partial<Record<keyof RaceReport, unknown>>): RaceReport | undefined {
  const own = seatOf(game, playerId);
  if (own < 0 || game.phase !== "racing" || report.race !== game.race) return undefined;
  if (typeof report.clock !== "number" || !Number.isFinite(report.clock) || !numbers(report.rows, RACE_ROW, game.seats.length) || !numbers(report.events, RACE_EVENT, MAX_EVENTS)) return undefined;
  const mine = (seat: number) => seat === own || (game.pilot === playerId && !!game.seats[seat]?.bot);
  const rows = report.rows, events = report.events;
  for (let at = 0; at < rows.length; at += RACE_ROW) if (!mine(rows[at])) return undefined;
  for (let at = 0; at < events.length; at += RACE_EVENT) if (!mine(events[at + 1])) return undefined;
  return { race: game.race, clock: report.clock, rows, events };
}

/** Merkt sich die letzte Meldung (ohne neuen Spielstand für alle). */
export function noteRaceReport(game: RaceGame, playerId: string, report: RaceReport, now: number) {
  game.heard[playerId] = now;
  for (let at = 0; at < report.rows.length; at += RACE_ROW) game.rows[report.rows[at]] = report.rows.slice(at, at + RACE_ROW);
}

/** Zieleinfahrt des eigenen Fahrzeugs oder, vom zuständigen Handy, eines Bots. */
export function goalRace(game: RaceGame, playerId: string, race: unknown, seat: unknown, time: unknown, now: number): RaceGame {
  const own = seatOf(game, playerId);
  if (own < 0) throw new Error("Du fährst in diesem Rennen nicht mit.");
  running(game, race);
  if (!Number.isInteger(seat) || !(seat === own || (game.pilot === playerId && game.seats[seat as number]?.bot))) throw new Error("Dieses Fahrzeug fährt ein anderes Handy.");
  const index = seat as number;
  if (game.times[index] !== null) return game;
  if (game.phase !== "racing") throw new Error("Dieses Rennen ist vorbei.");
  if (typeof time !== "number" || !Number.isFinite(time) || time < RACE_MIN_TIME[game.kind] || time > (now - game.startAt) / 1000 + 2) throw new Error("Ungültige Zielzeit.");
  const times = [...game.times]; times[index] = Math.round(time * 1000) / 1000;
  const closes = now + RACE_TIMES.closing;
  return { ...game, times, endsAt: game.seats[index].bot || (game.endsAt && game.endsAt < closes) ? game.endsAt : closes };
}

const way = (game: RaceGame, seat: number) => game.rows[seat]?.[ROW_WAY] ?? -1000 - seat;

function score(game: RaceGame, now: number): RaceGame {
  const order = game.seats.map((_, seat) => seat).sort((a, b) => (game.times[a] ?? Infinity) - (game.times[b] ?? Infinity) || (game.times[a] === null ? way(game, b) - way(game, a) : a - b) || a - b);
  const totals = game.totals.map((total, seat) => total + RACE_POINTS[order.indexOf(seat)]);
  const results = [...game.results, { order, times: game.times }], last = game.race === game.stops.length - 1, best = Math.max(...totals);
  return { ...game, results, totals, phase: last ? "finished" : "results", phaseAt: now, endsAt: 0, winners: last ? people(game).filter(seat => totals[game.seats.indexOf(seat)] === best).map(seat => seat.id) : [] };
}

/** Plätze nach Punkten; gleich viele Punkte teilen sich den Platz. */
export function raceStandings(game: Pick<RaceGame, "seats" | "totals">) {
  return game.seats.map((_, seat) => ({ seat, total: game.totals[seat], place: 1 + game.totals.filter(total => total > game.totals[seat]).length })).sort((a, b) => a.place - b.place || a.seat - b.seat);
}

export function nextRace(game: RaceGame, race: unknown, now: number): RaceGame {
  running(game, race);
  if (game.phase !== "results") throw new Error("Das nächste Rennen kommt erst nach dem Ergebnis.");
  return prepare(game, game.race + 1, now);
}

/** Der Host beendet den Grand Prix; das laufende Rennen zählt nicht mehr. */
export function endRace(game: RaceGame, now: number): RaceGame {
  if (game.phase === "finished") return game;
  const best = Math.max(...game.totals);
  return { ...game, phase: "finished", phaseAt: now, endsAt: 0, winners: best > 0 ? people(game).filter(seat => game.totals[game.seats.indexOf(seat)] === best).map(seat => seat.id) : [] };
}

/** Ein Schritt der Raumuhr; gibt dasselbe Objekt zurück, wenn sich nichts ändert. */
export function tickRace(game: RaceGame, connected: ReadonlySet<string>, now: number): RaceGame {
  const here = people(game).filter(seat => connected.has(seat.id));
  if (!here.length) return game;
  if (game.phase === "loading") {
    const ready = here.filter(seat => game.ready[seat.id]);
    if (!ready.length || (ready.length < here.length && now - game.phaseAt < RACE_TIMES.loading)) return game;
    const startAt = now + RACE_TIMES.countdown;
    return { ...game, phase: "racing", phaseAt: now, startAt, endsAt: 0, pilot: ready.some(seat => seat.id === game.pilot) ? game.pilot : ready[0].id };
  }
  if (game.phase === "racing") {
    if (now >= (game.endsAt || game.startAt + RACE_TIMES.limit)) return score(game, now);
    const done = here.every(seat => game.times[game.seats.indexOf(seat)] !== null);
    if (done && (!game.endsAt || game.endsAt > now + RACE_TIMES.cheering)) return { ...game, endsAt: now + RACE_TIMES.cheering };
    const silent = (id: string) => now - (game.heard[id] ?? game.startAt) > RACE_TIMES.silent;
    if (now > game.startAt + RACE_TIMES.silent && game.seats.some(seat => seat.bot) && (!connected.has(game.pilot) || silent(game.pilot))) {
      const other = here.find(seat => seat.id !== game.pilot && now - (game.heard[seat.id] ?? 0) < RACE_TIMES.silent);
      if (other) return { ...game, pilot: other.id };
    }
    return game;
  }
  return game.phase === "results" && now - game.phaseAt >= RACE_TIMES.results ? prepare(game, game.race + 1, now) : game;
}

/** Sicht für die Handys: Restzeiten statt Raumuhr, damit abweichende Uhren nichts verschieben. */
export function publicRace(game: RaceGame, now: number): RaceGame {
  const racing = game.phase === "racing";
  return { ...game, heard: {}, rows: racing && now > game.startAt ? game.rows : [], phaseAt: 0, startAt: 0, endsAt: 0,
    ...(racing ? { startIn: game.startAt - now, ...(game.endsAt ? { endsIn: game.endsAt - now } : {}) } : {}),
    ...(game.phase === "results" ? { nextIn: game.phaseAt + RACE_TIMES.results - now } : {}) };
}

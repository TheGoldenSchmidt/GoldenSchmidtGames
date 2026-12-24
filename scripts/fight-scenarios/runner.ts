/**
 * Fight scenarios: a start set-up plus a script of inputs, played through the real framework
 * (createMatch, setMatchControl, advanceMatch) the way the room does it: every step one control
 * packet per player with the held stick and buttons and the new taps, then one 50-ms step. Commands
 * follow the device rule (releaseCommands): one of another value waits for the next step's snapshot.
 * The same run feeds the semantic checks and golden digests (scripts/fight-golden-test.ts) and the
 * reference traces for the C# ports (scripts/unity-fight-trace.ts, scripts/unity-kombat-trace.ts).
 */
import type { CharacterId } from "../../shared/characters";
import { createHash } from "node:crypto";
import { advanceMatch, createMatch, setMatchControl } from "../../shared/matches/framework";
import { releaseCommands } from "../../src/matches/controlSend";
import { GK_CMD, type Faction } from "../../shared/matches/goldenKombat";
import { SK } from "../../shared/matches/schulterkampf";
import { NEUTRAL_MATCH_INPUT, type MatchEvent, type MatchState } from "../../shared/matches/types";

export type FightId = "schulterkampf" | "schulterkampfvoll" | "goldenkombat";
export type Value = number | string | boolean;
/** A put value, or one computed from the simulation time at the script start (e.g. a round that ran almost 60 s). */
export type PutValue = Value | ((start: number) => Value);
export interface Held { x: number; y: number; ha: boolean; hb: boolean }
export interface Taps { a?: number; b?: number; cmd?: number[] }
/**
 * One entry of the script at `t` ms after the start (a multiple of 50) for player `p`.
 * `hold` changes the held stick and buttons from then on; `dir` holds only for this packet.
 * Taps of one player at the same `t` share one packet, unless `own` sends them in a packet of their own.
 */
export interface Cue { t: number; p: number; hold?: Partial<Held>; dir?: Partial<Held>; tap?: Taps; own?: boolean }
/** Field overrides when the script starts: per player index, for the game, items on the stage (Schulterkampf). */
export interface Put { step: number; players: Record<string, Value>[]; game: Record<string, Value>; items: Record<string, Value>[] }

export interface Scenario {
  id: string; game: FightId; family: string; title: string;
  players?: number; seed?: number;
  /** Golden Kombat: picked at the first step; the script then starts with the first fight. Without it the script starts in the faction pick. */
  factions?: [Faction, Faction];
  put?: Record<number, Record<string, PutValue>>;
  putGame?: Record<string, PutValue>;
  items?: { kind: string; x: number; y: number; ammo: number; mags: number }[];
  /** Super Schulterkampf: random items fall as in a match (otherwise only the listed ones exist). */
  randomItems?: boolean;
  cues: Cue[];
  /** Script length in ms. */
  ms: number;
  check(run: Run): void;
}

export interface StepRecord { index: number; s: MatchState<any>; inputs: Held[]; presses: [number, string, number][]; events: MatchEvent[] }
export interface Run {
  s: MatchState<any>; ids: string[];
  /** Simulation time of the script start; all events of the run with their absolute time. */
  start: number; events: MatchEvent[]; puts: Put[];
  /** Copies of the game's fighters after every script step (index 0 = after the first step). */
  frames: Record<string, any>[];
}

/** Figure of a scenario player: only the Flammenteufel need theirs, everybody may pick the other factions. */
export const figureOf = (sc: Scenario, i: number): CharacterId | undefined => sc.factions?.[i] === "flammen" ? "lab_mili" : undefined;

/**
 * `order`: the player list in another order after the start (same seats, positions and ids) – the
 * rules must give the same result, since they process fighters by id (permutation test).
 */
export function runScenario(sc: Scenario, onStep?: (step: StepRecord) => void, order?: (ids: string[]) => string[]): Run {
  const n = sc.players ?? 2, ids = Array.from({ length: n }, (_, i) => `p${i}`);
  for (const c of sc.cues) {
    if (c.t % 50 || c.t < 0 || c.t >= sc.ms || c.p < 0 || c.p >= n) throw new Error(`${sc.id}: ungültiger Eintrag ${JSON.stringify(c)}`);
    if (c.own && (c.dir || c.hold)) throw new Error(`${sc.id}: ein eigenes Paket trägt nur Tipps`);
  }
  const s: MatchState<any> = createMatch(sc.game, ids.map((id, i) => ({ id, style: i, ...(figureOf(sc, i) ? { characterId: figureOf(sc, i) } : {}) })), sc.seed ?? 1);
  if (order) {
    const want = order(ids), fighters = (s.game as { players: Record<string, unknown> }).players, entries = want.map(id => [id, fighters[id]] as const);
    s.players.sort((a, b) => want.indexOf(a.id) - want.indexOf(b.id));
    for (const id of ids) delete fighters[id];
    for (const [id, fighter] of entries) fighters[id] = fighter;
  }
  const held: Held[] = ids.map(() => ({ x: 0, y: 0, ha: false, hb: false })), seq = ids.map(() => 0);
  // Per device: its command counter and latest value, commands held back, the count its last snapshot confirmed.
  const device = ids.map(() => ({ cn: 0, n: 0 })), waiting: number[][] = ids.map(() => []), confirmed = ids.map(() => 0);
  const player = (i: number) => s.players.find(p => p.id === ids[i])!;
  const events: MatchEvent[] = [], frames: Record<string, any>[] = [], puts: Put[] = [];
  let index = 0, lastEvent = s.eventSeq, scripted = false;

  // One packet as a device sends it: held values plus the counters raised by the new taps.
  const packet = (i: number, h: Held, taps: Taps, presses: [number, string, number][]) => {
    const p = player(i), from = device[i].cn;
    waiting[i].push(...taps.cmd ?? []);
    releaseCommands(device[i], waiting[i], confirmed[i]);
    const input = { ...NEUTRAL_MATCH_INPUT, ...h, ca: p.usedA + (taps.a ?? 0), cb: p.usedB + (taps.b ?? 0), cn: device[i].cn, n: device[i].n };
    if (!setMatchControl(s, ids[i], input, ++seq[i], s.time)) return;
    // Exactly the module presses setMatchControl makes: at most three per kind, every command with the packet's latest value.
    for (const [kind, count, value] of [["a", taps.a ?? 0, 0], ["b", taps.b ?? 0, 0], ["n", device[i].cn - from, input.n]] as const)
      for (let k = 0; k < Math.min(3, count); k++) presses.push([i, kind, value]);
  };
  const step = (cues: Cue[]) => {
    const inputs: Held[] = [], presses: [number, string, number][] = [];
    // The snapshot of the last step is what the devices know.
    for (let i = 0; i < n; i++) confirmed[i] = player(i).usedN;
    for (let i = 0; i < n; i++) {
      const mine = cues.filter(c => c.p === i), shared = mine.filter(c => !c.own);
      for (const c of mine) if (c.hold) Object.assign(held[i], c.hold);
      const h = { ...held[i], ...Object.assign({}, ...shared.map(c => c.dir ?? {})) } as Held;
      const taps: Taps = { a: 0, b: 0, cmd: [] };
      for (const c of shared) { taps.a! += c.tap?.a ?? 0; taps.b! += c.tap?.b ?? 0; taps.cmd!.push(...c.tap?.cmd ?? []); }
      packet(i, h, taps, presses);
      for (const c of mine.filter(c => c.own)) packet(i, h, c.tap ?? {}, presses);
      inputs.push(h);
    }
    advanceMatch(s, s.time + 50);
    const fresh = s.events.filter(e => e.seq > lastEvent).map(e => ({ ...e, ids: [...e.ids] }));
    lastEvent = s.eventSeq; events.push(...fresh);
    index++;
    if (scripted) frames.push(structuredClone(s.game.players));
    onStep?.({ index, s, inputs, presses, events: fresh });
  };

  // Golden Kombat: both pick at the first step, then the script waits for the first fight.
  if (sc.game === "goldenkombat" && sc.factions) {
    step(sc.factions.flatMap((f, p) => f === "flammen" ? [] : [{ t: 0, p, tap: { cmd: [GK_CMD[f]] } }]));
    while (s.game.phase !== "fight" && !s.done) step([]);
  }
  // Overrides: Super Schulterkampf without random items unless asked for.
  const g = s.game, resolve = (values: Record<string, PutValue> = {}) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "function" ? v(s.time) : v]));
  const put: Put = { step: index, players: ids.map((_, i) => resolve(sc.put?.[i])), game: { ...(sc.game !== "goldenkombat" && !sc.randomItems ? { nextItem: 1e9 } : {}), ...resolve(sc.putGame) }, items: [] };
  for (const item of sc.items ?? []) put.items.push({ id: g.nextId++, kind: item.kind, x: item.x, y: item.y, vy: 0, ground: true, until: s.time + SK.itemLife, ammo: item.ammo, mags: item.mags });
  if (put.items.length) put.game.nextId = g.nextId;
  ids.forEach((id, i) => Object.assign(g.players[id], put.players[i]));
  Object.assign(g, put.game);
  for (const item of put.items) g.items.push({ ...item });
  if (put.players.some(p => Object.keys(p).length) || Object.keys(put.game).length || put.items.length) puts.push(put);

  const start = s.time;
  scripted = true;
  while (s.time < start + sc.ms && !s.done) step(sc.cues.filter(c => c.t === s.time - start));
  return { s, ids, start, events, puts, frames };
}

/** Rounded copy with sorted keys: insensitive to the last float bits, sensitive to every rule change. */
function canonical(v: unknown): unknown {
  if (typeof v === "number") return Number.isInteger(v) || !Number.isFinite(v) ? v : Math.round(v * 1e6) / 1e6 || 0;
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical((v as Record<string, unknown>)[k])]));
  return v;
}

/** End state and all events of a run, independent of the order of the player list. */
export function fingerprint(run: Run) {
  const { s, events } = run;
  return JSON.stringify(canonical({ state: { ...s, players: [...s.players].sort((a, b) => a.id < b.id ? -1 : 1) }, events }));
}

/** Rolling hash of the whole match state after every step; one checkpoint every `every` steps and at the end. */
export interface Digest { steps: number; every: number; hashes: string[] }
export function digestOf(sc: Scenario): { digest: Digest; run: Run } {
  let rolling = "", count = 0;
  const states: string[] = [];
  const run = runScenario(sc, ({ s, events }) => {
    rolling = createHash("sha256").update(rolling).update(JSON.stringify(canonical({ state: s, events }))).digest("hex");
    count++; states.push(rolling);
  });
  const every = Math.max(10, Math.ceil(count / 20));
  const hashes = states.filter((_, i) => (i + 1) % every === 0 || i === states.length - 1).map(h => h.slice(0, 12));
  return { digest: { steps: count, every, hashes }, run };
}

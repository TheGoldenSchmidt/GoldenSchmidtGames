/**
 * Both fighting games' move tables in the common schema (`moves.ts`) and the data checks that
 * `npm run test:rules` and the C# generator (`scripts/gen-fight-data.ts`) run. Only scripts and tools
 * import this file; the modules do not depend on it.
 */
import * as gkRules from "../goldenKombat";
import * as skRules from "../schulterkampf";
import { HIT_CLASSES } from "./feedback";
import type { CombatHit, CombatMove, MoveId } from "./moves";

/** The tables as the modules define them. Tests pass broken copies to prove that the checks find faults. */
export interface FightTables {
  sk: Pick<typeof skRules, "SK" | "MOVES" | "ACTS" | "SHOTS" | "ITEM_KINDS" | "ITEM_NAMES" | "ITEM_AMMO" | "ITEM_WEIGHT">;
  gk: Pick<typeof gkRules, "GK" | "MOVES" | "SHOTS" | "FACTIONS" | "ACT" | "FATALITIES" | "MOVE_LIST">;
}
export const FIGHT_TABLES: FightTables = {
  sk: { SK: skRules.SK, MOVES: skRules.MOVES, ACTS: skRules.ACTS, SHOTS: skRules.SHOTS, ITEM_KINDS: skRules.ITEM_KINDS, ITEM_NAMES: skRules.ITEM_NAMES, ITEM_AMMO: skRules.ITEM_AMMO, ITEM_WEIGHT: skRules.ITEM_WEIGHT },
  gk: { GK: gkRules.GK, MOVES: gkRules.MOVES, SHOTS: gkRules.SHOTS, FACTIONS: gkRules.FACTIONS, ACT: gkRules.ACT, FATALITIES: gkRules.FATALITIES, MOVE_LIST: gkRules.MOVE_LIST }
};

/** Fields the common schema takes over; a new field in a module table is reported until it is added there. */
const SK_FIELDS = ["ms", "hits", "air", "charged", "chain", "chainFrom", "finish", "step", "inv", "weight", "guard", "dash", "rise", "fall", "shot"];
const SK_HIT_FIELDS = ["from", "to", "x", "y", "r", "dmg", "base", "grow", "angle", "radial"];
const GK_FIELDS = ["ms", "hits", "next", "name", "step", "inv", "low", "air", "special", "shot", "rise", "dive", "slam", "port", "cancel", "ulti"];
const GK_HIT_FIELDS = ["from", "to", "x", "y", "r", "dmg", "level", "stun", "block", "push", "launch", "chip", "link", "daze", "seize"];

/** Super Schulterkampf moves in the common schema (a chain continues on `a`). */
export function schulterkampfMoves(moves: FightTables["sk"]["MOVES"] = skRules.MOVES): Record<MoveId, CombatMove> {
  return Object.fromEntries(Object.entries(moves).map(([id, d]): [MoveId, CombatMove] => [id, {
    id, ms: d.ms, hits: d.hits ?? [],
    ...(d.chain ? { next: { a: d.chain, from: d.chainFrom ?? NaN } } : {}),
    ...(d.finish ? { finish: d.finish } : {}),
    ...(d.step ? { step: d.step } : {}),
    ...(d.inv ? { inv: d.inv } : {}),
    ...(d.air ? { air: true } : {}),
    ...(d.charged ? { charged: true } : {}),
    ...(d.weight ? { weight: d.weight } : {}),
    ...(d.guard ? { guard: d.guard } : {}),
    ...(d.dash ? { dash: d.dash } : {}),
    ...(d.rise ? { rise: { at: 0, vy: d.rise.vy } } : {}),
    ...(d.fall ? { fall: { vy: d.fall.vy, land: d.fall.land } } : {}),
    ...(d.shot ? { shot: { at: skRules.SHOTS[d.shot].at, kind: d.shot } } : {})
  }]));
}

/** Golden Kombat moves in the common schema. */
export function goldenKombatMoves(moves: FightTables["gk"]["MOVES"] = gkRules.MOVES): Record<MoveId, CombatMove> {
  return Object.fromEntries(Object.entries(moves as Record<string, gkRules.Move>).map(([id, d]): [MoveId, CombatMove] => [id, {
    id, ms: d.ms, hits: (d.hits ?? []) as CombatHit[],
    ...(d.next ? { next: d.next } : {}),
    ...(d.step ? { step: { from: d.step[0], to: d.step[1], vx: d.step[2] } } : {}),
    ...(d.inv ? { inv: d.inv } : {}),
    ...(d.rise ? { rise: { at: d.rise[0], vy: d.rise[1] } } : {}),
    ...(d.dive ? { dive: { vx: d.dive[0], vy: d.dive[1] } } : {}),
    ...(d.slam ? { slam: { vx: d.slam[0], lands: d.slam[1] } } : {}),
    ...(d.cancel !== undefined ? { cancel: d.cancel } : {}),
    ...(d.port !== undefined ? { port: d.port } : {}),
    ...(d.shot ? { shot: d.shot } : {}),
    ...(d.air ? { air: true } : {}),
    ...(d.low ? { low: true } : {}),
    ...(d.special ? { special: true } : {}),
    ...(d.name ? { name: d.name } : {})
  }]));
}

const finite = (where: string, value: unknown, out: string[]) => {
  if (typeof value === "number") { if (!Number.isFinite(value)) out.push(`${where} ist nicht endlich`); }
  else if (Array.isArray(value)) value.forEach((v, i) => finite(`${where}[${i}]`, v, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) finite(`${where}.${k}`, v, out);
};

/** Checks that hold for every move: windows inside the move, radii, angles, follow-ups, link hits. */
function moveProblems(game: string, moves: Record<MoveId, CombatMove>, out: string[]) {
  const check = (ok: unknown, text: string) => { if (!ok) out.push(`${game} ${text}`); };
  const span = (where: string, from: number, to: number, ms: number) =>
    check(from >= 0 && from < to && to <= ms, `${where}: Fenster ${from}–${to} ms liegt nicht in 0–${ms} ms`);
  for (const m of Object.values(moves)) {
    check(/^[A-Za-z][A-Za-z0-9]*$/.test(m.id), `${m.id}: Name nur aus Buchstaben und Ziffern`);
    check(m.ms > 0, `${m.id}: Dauer`);
    m.hits.forEach((h, i) => {
      span(`${m.id} Treffer ${i}`, h.from, h.to, m.ms);
      check(h.r > 0 && h.dmg >= 0, `${m.id} Treffer ${i}: Radius und Schaden`);
      if (h.angle !== undefined) check(h.angle >= -180 && h.angle <= 180, `${m.id} Treffer ${i}: Winkel`);
      if (h.link) {
        check(m.hits.slice(0, i).some(x => !x.link), `${m.id} Treffer ${i}: Folgetreffer braucht einen Eröffner`);
        // Hits count after a sub-step's contacts are collected: an overlapping link hit would land a sub-step late.
        check(m.hits.slice(0, i).every(x => x.to <= h.from), `${m.id} Treffer ${i}: Folgetreffer beginnt vor dem Ende eines früheren Fensters`);
      }
    });
    if (m.next) {
      for (const next of [m.next.a, m.next.b]) if (next !== undefined) check(next in moves, `${m.id} → ${next}: Folgezug fehlt`);
      check(m.next.from >= 0 && m.next.from < m.ms, `${m.id}: Kettenfenster`);
    }
    if (m.finish) {
      check(m.next, `${m.id}: Abschluss ohne Kettenfenster`);
      for (const [dir, next] of Object.entries(m.finish)) check(next in moves && !moves[next].air, `${m.id} → ${next} (${dir}): Abschluss fehlt oder ist ein Luftzug`);
    }
    if (m.step) span(`${m.id} Schritt`, m.step.from, m.step.to, m.ms);
    if (m.inv) span(`${m.id} Unverwundbarkeit`, m.inv[0], m.inv[1], m.ms);
    if (m.rise) check(m.rise.at >= 0 && m.rise.at < m.ms, `${m.id}: Steigen`);
    if (m.port !== undefined) check(m.air && m.port >= 0 && m.port < m.ms, `${m.id}: Teleport in der Luft innerhalb des Zugs`);
    if (m.dive) check(m.air && m.dive.vy < 0, `${m.id}: Sturzflug in der Luft nach unten`);
    // It lands inside its first window and goes on from there, so it is not an air move (landing would end it).
    if (m.slam) check(!m.air && m.slam.vx > 0 && m.hits.length && m.slam.lands >= m.hits[0].from && m.slam.lands < m.hits[0].to, `${m.id}: Schlag von oben landet im ersten Trefferfenster`);
    if (m.shot) check(m.shot.at >= 0 && m.shot.at < m.ms, `${m.id}: Geschoss`);
    if (m.dash) span(`${m.id} Vorstoß`, m.dash.from, m.dash.to, m.ms);
    if (m.fall) check(m.fall.vy < 0 && m.fall.land in moves && moves[m.fall.land].hits.length, `${m.id}: Sturz nach unten mit Aufprall`);
  }
}

const unknownFields = (game: string, where: string, value: object, known: string[], out: string[]) => {
  for (const key of Object.keys(value)) if (!known.includes(key)) out.push(`${game} ${where}: Feld ${key} fehlt im gemeinsamen Schema`);
};

/** All data checks of both games; empty when the tables are consistent. */
export function fightDataProblems(tables: FightTables = FIGHT_TABLES): string[] {
  const out: string[] = [];
  const { sk, gk } = tables;

  // Super Schulterkampf: values, schema fields, moves, items.
  finite("SK", sk.SK, out); finite("SK.MOVES", sk.MOVES, out); finite("SK.SHOTS", sk.SHOTS, out);
  for (const [act, d] of Object.entries(sk.MOVES)) {
    unknownFields("Schulterkampf", act, d, SK_FIELDS, out);
    d.hits?.forEach((h, i) => unknownFields("Schulterkampf", `${act} Treffer ${i}`, h, SK_HIT_FIELDS, out));
  }
  moveProblems("Schulterkampf", schulterkampfMoves(sk.MOVES), out);
  // Feedback classes: every move with hits and every projectile names a weight the views know.
  const weight = (where: string, w: string | undefined) => { if (!w || !HIT_CLASSES.slice(0, 3).includes(w as never)) out.push(`Schulterkampf ${where}: Trefferklasse (light, medium, heavy) fehlt`); };
  for (const [act, d] of Object.entries(sk.MOVES)) if (d.hits?.length || d.weight) weight(act, d.weight);
  for (const [kind, d] of Object.entries(sk.SHOTS)) weight(`Geschoss ${kind}`, (d as { weight?: string }).weight);
  // Every faction answers the same inputs with moves of its own.
  const inputs = Object.keys(sk.ACTS.garde).join(), used = new Set<string>();
  for (const [faction, acts] of Object.entries(sk.ACTS)) {
    if (Object.keys(acts).join() !== inputs) out.push(`Schulterkampf ${faction}: belegt andere Eingaben als die Garde`);
    for (const [slot, act] of Object.entries(acts)) {
      if (!(act in sk.MOVES)) out.push(`Schulterkampf ${faction} ${slot} → ${act}: Zug fehlt`);
      if (used.has(act)) out.push(`Schulterkampf ${faction} ${slot} → ${act}: Zug doppelt vergeben`);
      used.add(act);
    }
  }
  const kinds = [...sk.ITEM_KINDS].sort().join();
  for (const [name, table] of [["Namen", sk.ITEM_NAMES], ["Munition", sk.ITEM_AMMO], ["Häufigkeit", sk.ITEM_WEIGHT]] as const)
    if (Object.keys(table).sort().join() !== kinds) out.push(`Schulterkampf Gegenstände: ${name} passen nicht zu ITEM_KINDS`);

  // Golden Kombat: values, schema fields, moves, inputs of all factions, reachability, enders, fatalities.
  finite("GK", gk.GK, out); finite("GK.MOVES", gk.MOVES, out); finite("GK.SHOTS", gk.SHOTS, out);
  const moves = gk.MOVES as Record<string, gkRules.Move>;
  for (const [act, d] of Object.entries(moves)) {
    unknownFields("Golden Kombat", act, d, GK_FIELDS, out);
    d.hits?.forEach((h, i) => unknownFields("Golden Kombat", `${act} Treffer ${i}`, h, GK_HIT_FIELDS, out));
  }
  const common = goldenKombatMoves(gk.MOVES);
  moveProblems("Golden Kombat", common, out);
  // Entered by the rules themselves: landing, getting up, breaker, fatality, Goldschild counter.
  const reachable = new Set<string>(["land", "getup", "breaker", "fatality", "gKonter"]);
  const slots = Object.keys(gk.ACT[gk.FACTIONS[0]]).join();
  for (const faction of gk.FACTIONS) {
    if (Object.keys(gk.ACT[faction]).join() !== slots) out.push(`Golden Kombat ${faction}: belegt andere Eingaben als ${gk.FACTIONS[0]}`);
    for (const [slot, act] of Object.entries(gk.ACT[faction])) {
      if (!(act in moves)) out.push(`Golden Kombat ${faction} ${slot} → ${act}: Zug fehlt`);
      reachable.add(act);
    }
  }
  // An ulti begins where its first blow lands (`seize`): one per faction, its blows in order, only the last one launches.
  for (const [act, d] of Object.entries(moves)) if (d.ulti) {
    if (moves[`${act[0]}Super`]?.hits?.some(h => h.seize)) reachable.add(act);
    if (!d.hits?.length || d.hits.some((h, i, all) => (i > 0 && h.from <= all[i - 1].from) || !h.launch === (i === all.length - 1))) out.push(`Golden Kombat ${act}: Schläge der Ulti`);
  }
  const names = new Set(gk.FACTIONS.flatMap(f => gk.MOVE_LIST[f].strings.map(e => e.name)));
  for (const m of Object.values(common)) {
    for (const next of [m.next?.a, m.next?.b]) if (next) reachable.add(next);
    m.hits.forEach((h, i) => { if (!(h.dmg > 0)) out.push(`Golden Kombat ${m.id} Treffer ${i}: Schaden`); });
    if (m.shot && !(m.shot.kind in gk.SHOTS)) out.push(`Golden Kombat ${m.id}: Geschoss ${m.shot.kind} fehlt`);
    if (m.name) {
      if (m.next) out.push(`Golden Kombat ${m.id}: Kettenende ohne Fortsetzung`);
      if (!names.has(m.name)) out.push(`Golden Kombat ${m.name} fehlt in der Zugliste`);
    }
  }
  const orphans = Object.keys(moves).filter(act => !reachable.has(act));
  if (orphans.length) out.push(`Golden Kombat nicht erreichbar: ${orphans.join(", ")}`);
  for (const faction of gk.FACTIONS) {
    const list = gk.FATALITIES[faction], inputs = list.map(f => `${f.seq.join()}${f.button}`);
    if (!list.length || new Set(inputs).size < list.length) out.push(`Golden Kombat ${faction}: Fatality fehlt oder doppelte Eingabe`);
    for (const f of list) if (!(f.seq.length >= 3 && f.min < f.max)) out.push(`Golden Kombat ${faction}: Fatality ${f.id}`);
  }
  return out;
}

export interface ContactMarker { act: string; peak?: number; start?: number }

/**
 * Contact markers (`FightMotion.json`): the web view and Unity put the hit pose on the same mark.
 * Returns invalid markers and, per game, the attacks still without a marker.
 */
export function contactGaps(markers: readonly ContactMarker[], tables: FightTables = FIGHT_TABLES) {
  const unit = (v: number | undefined) => v === undefined || (v >= 0 && v <= 1);
  const marked = new Set(markers.map(m => m.act));
  return {
    problems: markers.filter(m => !(m.act in tables.sk.MOVES) || !unit(m.peak) || !unit(m.start)).map(m => `Marke ${m.act}`),
    schulterkampf: Object.entries(tables.sk.MOVES).filter(([act, d]) => d.hits && !marked.has(act)).map(([act]) => act),
    goldenkombat: Object.entries(tables.gk.MOVES as Record<string, gkRules.Move>).filter(([act, d]) => d.hits && !marked.has(act)).map(([act]) => act)
  };
}

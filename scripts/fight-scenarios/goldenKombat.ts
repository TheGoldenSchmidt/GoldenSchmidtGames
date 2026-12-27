/** Golden Kombat scenarios: one family per rule area. */
import assert from "node:assert/strict";
import { GK, GK_CMD, MOVES, type Faction } from "../../shared/matches/goldenKombat";
import { DOWN, LEFT, NEUTRAL, RIGHT, UP, actsOf, command, eventsOf, final, hold, least, most, series, tapA, tapB } from "./helpers";
import type { PutValue, Scenario } from "./runner";

const { special: SPECIAL, specialV2: SPECIAL_V2, super: SUPER, throw: THROW, block: BLOCK, dash: DASH, garde: GARDE, schatten: SCHATTEN } = GK_CMD;
/** Both on the floor: p0 at x0 looking right, p1 at x1 looking left. */
const at = (x0: number, x1: number, a: Record<string, PutValue> = {}, b: Record<string, PutValue> = {}) => ({ 0: { x: x0, face: 1, ...a }, 1: { x: x1, face: -1, ...b } });
const GG: [Faction, Faction] = ["garde", "garde"], GS: [Faction, Faction] = ["garde", "schatten"], SG: [Faction, Faction] = ["schatten", "garde"], FG: [Faction, Faction] = ["flammen", "garde"], FS: [Faction, Faction] = ["flammen", "schatten"];
const gk = (sc: Omit<Scenario, "game" | "factions"> & { factions?: [Faction, Faction] | null }): Scenario =>
  ({ game: "goldenkombat", ...sc, factions: sc.factions === null ? undefined : sc.factions ?? GS });
const hp = (r: Parameters<Scenario["check"]>[0], i: number) => final(r, i).hp as number;
/** The neutral opener became `act` from the same start (late direction). */
const corrected = (r: Parameters<Scenario["check"]>[0], act: string) => {
  const steps = series(r, 0), opener = steps.find(me => me.act === "gS1"), late = steps.find(me => me.act === act);
  assert.deepEqual(actsOf(r, 0), ["gS1", act]); assert.equal(late!.actAt, opener!.actAt, "gleicher Start");
};
/** Damage of a whole ulti on a fighter who was not in a combo. */
const ULTI_DAMAGE = Object.fromEntries((["garde", "schatten", "flammen"] as const).map(f => [f, [MOVES[`${f[0]}Super` as "gSuper"], MOVES[`${f[0]}Ulti` as "gUlti"]].flatMap(m => m.hits).reduce((sum, h) => sum + h.dmg, 0)])) as Record<Faction, number>;
/** The deciding round is won: p0 needs one more round, p1 falls to the next hit. */
const decider = (x1 = 1, a: Record<string, PutValue> = {}) => at(0, x1, { rounds: 1, ...a }, { hp: 3 });

export const GOLDEN_KOMBAT_SCENARIOS: Scenario[] = [
  // V2 inputs alongside the original layout. The C# port replays the same packets.
  gk({ id: "gk-v2-haken", family: "kette", title: "Hoch halten und A schlägt, der Gegner darf klassisch springen", put: at(0, 4),
    cues: [hold(0, 0, { ...UP, hb: true }), hold(0, 1, UP), tapA(100, 0)], ms: 500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gDS"]); assert.equal(most(r, 0, "y"), 0); assert.ok(most(r, 1, "y") > 0); } }),
  gk({ id: "gk-v2-sprung", family: "kette", title: "Sprungtaste und tiefer Luftangriff", put: at(0, 4),
    cues: [command(0, 0, GK_CMD.jump, RIGHT), tapA(100, 0, { ...DOWN, hb: true }), tapA(200, 0, { hb: true })], ms: 400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gJT"]); assert.ok(most(r, 0, "y") > 0); } }),
  gk({ id: "gk-v2-mischung", family: "kette", title: "Garde wechselt nach dem ersten A in den Trittzweig", put: at(0, 1),
    cues: [tapA(0, 0, { hb: true }), tapA(150, 0, { ...RIGHT, hb: true }), tapA(350, 0, { hb: true })], ms: 800,
    check: r => assert.deepEqual(actsOf(r, 0), ["gS1", "gT2", "gS3"]) }),
  gk({ id: "gk-v2-nachtsichel", family: "kette", title: "Gespiegelte Nachtsichel und Anschluss", put: at(0, 1),
    cues: [tapA(0, 1, { x: .7, y: -.7, hb: true }), tapA(200, 1, { hb: true })], ms: 600,
    check: r => assert.deepEqual(actsOf(r, 1), ["sBT", "sBT2"]) }),
  gk({ id: "gk-v2-finale-garde", family: "finish", title: "Garde schließt mit Angriff ab", put: decider(),
    cues: [tapA(0, 0, { hb: true }), hold(600, 0, RIGHT), hold(650, 0, NEUTRAL), hold(700, 0, RIGHT), hold(750, 0, DOWN), tapA(800, 0, { hb: true })], ms: 11000,
    check: r => { assert.ok(final(r, 0).fatality); assert.ok(r.s.done); } }),
  gk({ id: "gk-v2-finale-nagel", family: "finish", title: "Garde treibt mit runter, vor, runter + Angriff den Nagel ein", put: decider(),
    cues: [tapA(0, 0, { hb: true }), hold(600, 0, DOWN), hold(650, 0, RIGHT), hold(700, 0, DOWN), tapA(750, 0, { hb: true })], ms: 8000,
    check: r => { assert.ok(final(r, 0).fatality); assert.equal(r.s.game.fatality, "nagel"); assert.ok(r.s.done); } }),
  gk({ id: "gk-v2-finale-schatten", family: "finish", title: "Schatten schließt mit Spezial ab", factions: SG, put: decider(),
    cues: [tapA(0, 0, { hb: true }), hold(500, 0, LEFT), hold(1600, 0, DOWN), hold(1700, 0, LEFT), command(1800, 0, GK_CMD.specialV2)], ms: 9500,
    check: r => { assert.ok(final(r, 0).fatality); assert.equal(r.s.game.fatality, "galgen"); assert.equal(eventsOf(r, "win", 0)[0].at - eventsOf(r, "fatality", 0)[0].at, 7200); } }),

  // ---- Doppeltipp: Vorstoß und Ausweichschritt
  gk({ id: "gk-dash", family: "schritt", title: "Beide Fraktionen stoßen vor, der Klan weiter und schneller", put: at(-3, 3),
    cues: [command(0, 0, DASH, RIGHT), hold(50, 0, NEUTRAL), command(0, 1, DASH, LEFT), hold(50, 1, NEUTRAL)], ms: 700,
    check: r => {
      assert.deepEqual([actsOf(r, 0), actsOf(r, 1)], [["gDash"], ["sDash"]]);
      const garde = final(r, 0).x + 3, klan = 3 - final(r, 1).x;
      assert.ok(garde > 1.5 && garde < 2 && klan > garde && klan < 2.3, `${garde}/${klan}`);
    } }),
  gk({ id: "gk-dash-schlag", family: "schritt", title: "Ein Angriff bricht den Vorstoß ab, früh gedrückt wartet er auf das Fenster", put: at(0, 2.6),
    cues: [command(0, 0, DASH, RIGHT), tapA(50, 0, { hb: true })], ms: 700,
    check: r => {
      assert.deepEqual(actsOf(r, 0), ["gDash", "gS1"]);
      const steps = series(r, 0), dash = steps.find(me => me.act === "gDash")!.actAt as number, punch = steps.find(me => me.act === "gS1")!.actAt as number;
      assert.equal(punch - dash, MOVES.gDash.cancel); assert.ok(hp(r, 1) < 100, "Vorstoß bringt den Schlag in Reichweite");
    } }),
  gk({ id: "gk-dash-block", family: "schritt", title: "Gehaltener Block beendet den Vorstoß und wehrt ab", put: at(0, 2.4),
    cues: [command(0, 0, DASH, { ...RIGHT, ha: true }), hold(50, 0, { ha: true }), tapA(150, 1, { ...LEFT })], ms: 700,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gDash"]); assert.equal(eventsOf(r, "block", 0).length, 1); assert.equal(eventsOf(r, "hit").length, 0); } }),
  gk({ id: "gk-dash-halt", family: "schritt", title: "Der Vorstoß hält am Gegner und schiebt ihn nicht", factions: SG, put: at(0, 1),
    cues: [command(0, 0, DASH, RIGHT), hold(50, 0, NEUTRAL)], ms: 500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sDash"]); assert.ok(final(r, 1).x < 1.06, `${final(r, 1).x}`); } }),
  gk({ id: "gk-ausweichen", family: "schritt", title: "Der Ausweichschritt entgeht einem Schlag, der im Stehen trifft", put: at(0, 1),
    cues: [tapA(0, 1, { hb: true }), command(50, 0, DASH, LEFT), hold(100, 0, NEUTRAL)], ms: 700,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gEvade"]); assert.equal(hp(r, 0), 100); assert.ok(final(r, 0).x < -1.2); } }),
  gk({ id: "gk-ausweichen-strafe", family: "schritt", title: "Der Sichelrutsch holt einen Ausweichschritt nach dessen Schutz ein", put: at(0, 1.5),
    cues: [command(0, 0, DASH, LEFT), hold(50, 0, NEUTRAL), command(0, 1, SPECIAL_V2, RIGHT)], ms: 600,
    check: r => {
      assert.deepEqual([actsOf(r, 0), actsOf(r, 1)], [["gEvade"], ["sRutsch"]]); assert.ok(hp(r, 0) < 100);
      const start = series(r, 0).find(me => me.act === "gEvade")!.actAt as number;
      assert.ok((final(r, 0).hurtAt as number) - start >= MOVES.gEvade.inv[1]);
    } }),
  gk({ id: "gk-dash-spaeter", family: "schritt", title: "Ein wartender Doppeltipp hält den nächsten Schlag der Kette nicht auf", put: at(0, 1),
    cues: [tapA(0, 0, { ...RIGHT, hb: true }), command(200, 0, DASH, RIGHT), tapA(250, 0, { ...RIGHT, hb: true })], ms: 900,
    check: r => assert.deepEqual(actsOf(r, 0), ["gFS", "gFS2"]) }),
  gk({ id: "gk-dash-luft", family: "schritt", title: "Kein Vorstoß in der Luft", put: at(0, 4),
    cues: [command(0, 0, GK_CMD.jump), command(150, 0, DASH, RIGHT)], ms: 500,
    check: r => assert.deepEqual(actsOf(r, 0), []) }),
  gk({ id: "gk-dash-finale", family: "finish", title: "Im Finale bleibt die doppelte Richtung der Fatality", put: decider(),
    cues: [tapA(0, 0, { hb: true }), hold(600, 0, RIGHT), hold(650, 0, NEUTRAL), command(700, 0, DASH, RIGHT), hold(750, 0, DOWN), tapA(800, 0, { hb: true })], ms: 1500,
    check: r => { assert.ok(!actsOf(r, 0).includes("gDash")); assert.ok(final(r, 0).fatality); } }),

  // ---- Fraktionswahl
  gk({ id: "gk-wahl-zufall", family: "wahl", title: "Ohne Wahl entscheidet nach 15 s der Zufall", factions: null, cues: [], ms: GK.selectMs + GK.vsMs + 500,
    check: r => { assert.ok(final(r, 0).faction && final(r, 1).faction); assert.equal(r.s.game.phase, "intro"); assert.equal(eventsOf(r, "vs").length, 1); } }),
  gk({ id: "gk-wahl-fest", family: "wahl", title: "Die erste Wahl gilt; Angriffe in der Wahl verpuffen", factions: null,
    cues: [command(0, 0, SCHATTEN), command(100, 0, GARDE), tapA(200, 0), command(300, 1, GARDE)], ms: 600,
    check: r => { assert.equal(final(r, 0).faction, "schatten"); assert.equal(final(r, 1).faction, "garde"); assert.equal(r.s.game.phase, "vs"); assert.deepEqual(actsOf(r, 0), []); } }),

  // ---- Ketten beider Fraktionen
  gk({ id: "gk-goldkette", family: "kette", title: "Garde: Schlag, Schlag, Tritt (Goldkette)", put: at(0, 1), cues: [tapA(0, 0), tapA(150, 0), tapB(300, 0)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gS1", "gS2", "gK3"]); assert.equal(hp(r, 1), 83); assert.deepEqual(eventsOf(r, "combo", 0).map(e => e.text), ["Goldkette"]); } }),
  gk({ id: "gk-kronenbrecher", family: "kette", title: "Garde: Tritt, Tritt, Schlag (Kronenbrecher) schleudert hoch", put: at(0, 1), cues: [tapB(0, 0), tapB(150, 0), tapA(350, 0)], ms: 1500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gT1", "gT2", "gS3"]); assert.ok(series(r, 1).some(me => me.stun === "air")); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Kronenbrecher"); } }),
  gk({ id: "gk-hammerfaust", family: "kette", title: "Garde: vor + Schlag, Schlag (Hammerfaust)", put: at(0, 1.2), cues: [tapA(0, 0, RIGHT), tapA(350, 0)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gFS", "gFS2"]); assert.equal(hp(r, 1), 83); } }),
  gk({ id: "gk-schattenwirbel", family: "kette", title: "Schatten: Schlag, Tritt, Schlag, Tritt (Schattenwirbel)", factions: SG, put: at(0, 1),
    cues: [tapA(0, 0), tapB(100, 0), tapA(250, 0), tapB(400, 0)], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sS1", "sK2", "sS4", "sK5"]); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Schattenwirbel"); } }),
  gk({ id: "gk-rauchstoss", family: "kette", title: "Schatten: Schlag, Schlag, Schlag (Rauchstoß)", factions: SG, put: at(0, 1), cues: [tapA(0, 0), tapA(100, 0), tapA(250, 0)], ms: 1000,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sS1", "sS2", "sS3"]); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Rauchstoß"); } }),
  gk({ id: "gk-nachtsichel", family: "kette", title: "Schatten: zurück + Tritt, Tritt (Nachtsichel)", factions: SG, put: at(0, 1.1), cues: [tapB(0, 0, LEFT), tapB(200, 0)], ms: 1200,
    check: r => assert.deepEqual(actsOf(r, 0), ["sBT", "sBT2"]) }),
  gk({ id: "gk-aufwaertshaken", family: "kette", title: "Runter + Schlag: Aufwärtshaken schleudert hoch", put: at(0, 1), cues: [tapA(0, 0, DOWN)], ms: 1500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gDS"]); assert.equal(hp(r, 1), 87); assert.ok(most(r, 1, "y") > 2); } }),
  gk({ id: "gk-fussfeger", family: "kette", title: "Runter + Tritt: Fußfeger wirft um", put: at(0, 1), cues: [tapB(0, 0, DOWN)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gDT"]); assert.equal(hp(r, 1), 92); assert.equal(eventsOf(r, "down", 1).length, 1); } }),

  // ---- Deckungshöhen
  gk({ id: "gk-block-hoch", family: "deckung", title: "Stehender Block hält hohe Schläge", put: at(0, 1), cues: [hold(0, 1, { ha: true }), tapA(0, 0)], ms: 500,
    check: r => { assert.equal(hp(r, 1), 100); assert.equal(eventsOf(r, "block", 1).length, 1); } }),
  gk({ id: "gk-tief-gegen-stehend", family: "deckung", title: "Tiefer Tritt trifft den stehenden Block", put: at(0, 1), cues: [hold(0, 1, { ha: true }), tapB(0, 0, DOWN)], ms: 900,
    check: r => assert.equal(hp(r, 1), 92) }),
  gk({ id: "gk-tief-gegen-geduckt", family: "deckung", title: "Geduckter Block hält tiefe Tritte", put: at(0, 1), cues: [hold(0, 1, { ha: true, y: 1 }), tapB(0, 0, DOWN)], ms: 900,
    check: r => { assert.equal(hp(r, 1), 100); assert.equal(eventsOf(r, "block", 1).length, 1); } }),
  gk({ id: "gk-ueberkopf-gegen-geduckt", family: "deckung", title: "Überkopf trifft den geduckten Block", put: at(0, 1.2), cues: [hold(0, 1, { ha: true, y: 1 }), tapA(0, 0, RIGHT)], ms: 800,
    check: r => assert.equal(hp(r, 1), 91) }),
  gk({ id: "gk-ueberkopf-gegen-stehend", family: "deckung", title: "Stehender Block hält Überkopf", put: at(0, 1.2), cues: [hold(0, 1, { ha: true }), tapA(0, 0, RIGHT)], ms: 800,
    check: r => assert.equal(hp(r, 1), 100) }),
  gk({ id: "gk-hoch-ueber-geduckt", family: "deckung", title: "Hoher Schlag geht über den Geduckten", put: at(0, 1), cues: [hold(0, 1, { y: 1 }), tapA(0, 0)], ms: 500,
    check: r => { assert.equal(hp(r, 1), 100); assert.equal(eventsOf(r, "hit").length, 0); } }),
  gk({ id: "gk-chip", family: "deckung", title: "Geblockter Kronensturz kostet etwas Energie", put: at(0, 1), cues: [hold(0, 1, { ha: true }), command(0, 0, SPECIAL, DOWN)], ms: 1200,
    check: r => { assert.equal(hp(r, 1), 98); assert.equal(eventsOf(r, "block", 1).length, 1); } }),

  // ---- Würfe
  gk({ id: "gk-wurf-gegen-block", family: "wurf", title: "Wurf packt den Blockenden", put: at(0, 1), cues: [hold(0, 1, { ha: true }), command(0, 0, THROW)], ms: 1500,
    check: r => { assert.equal(hp(r, 1), 88); assert.equal(eventsOf(r, "throw", 1).length, 1); } }),
  gk({ id: "gk-wurf-ausser-reichweite", family: "wurf", title: "Wurf aus 2 m geht ins Leere", put: at(0, 2), cues: [command(0, 0, THROW)], ms: 800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gThrow"]); assert.equal(hp(r, 1), 100); } }),
  gk({ id: "gk-wurf-gegen-schild", family: "wurf", title: "Wurf schlägt den Goldschild", factions: GG, put: at(0, 1), cues: [command(0, 1, SPECIAL, RIGHT), command(50, 0, THROW)], ms: 1500,
    check: r => { assert.equal(actsOf(r, 1)[0], "gSchild"); assert.equal(hp(r, 1), 88); assert.equal(eventsOf(r, "parry").length, 0); } }),

  // ---- Super, Ausbrecher, Jonglage
  gk({ id: "gk-super", family: "super", title: "Ulti bei voller Leiste: sitzt der erste Schlag, folgen alle", put: at(0, 1, { meter: 100 }), cues: [command(0, 0, SUPER)], ms: 4600,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gSuper", "gUlti"]); assert.equal(eventsOf(r, "super", 0).length, 1); assert.equal(eventsOf(r, "ulti", 0).length, 1); assert.equal(final(r, 0).meter, 0); assert.equal(hp(r, 1), 100 - ULTI_DAMAGE.garde); } }),
  gk({ id: "gk-ulti-kein-ausweg", family: "super", title: "In der Ulti hilft nichts: weder Ausbrecher noch Wurf, Angriff oder Spezial", put: at(0, 1, { meter: 100 }, { meter: 100 }),
    cues: [command(0, 0, SUPER), ...Array.from({ length: 24 }, (_, i) => command(300 + i * 150, 1, [BLOCK, THROW, SPECIAL_V2, SUPER][i % 4], { ha: i % 2 === 0, hb: true })), tapA(3000, 1)], ms: 4500,
    check: r => { assert.equal(eventsOf(r, "breaker").length + eventsOf(r, "escape").length, 0); assert.deepEqual(actsOf(r, 1).filter(a => a !== "getup"), []); assert.equal(hp(r, 1), 100 - ULTI_DAMAGE.garde); assert.equal(hp(r, 0), 100); } }),
  gk({ id: "gk-ulti-schatten", family: "super", title: "Die Ulti des Schattenklans läuft bis zum letzten Schlag", factions: SG, put: at(0, 1.5, { meter: 100 }, { meter: 60 }), cues: [command(0, 0, SUPER), command(3400, 1, BLOCK)], ms: 4600,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sSuper", "sUlti"]); assert.equal(eventsOf(r, "breaker").length, 0); assert.equal(hp(r, 1), 100 - ULTI_DAMAGE.schatten); assert.ok(most(r, 1, "y") > .5); } }),
  ...(["garde", "schatten", "flammen"] as const).map(f => gk({ id: `gk-ulti-geblockt${f === "garde" ? "" : `-${f}`}`, family: "super", title: `Geblockt bricht die Ulti sofort ab, der Angreifer taumelt und ist offen (${f})`, factions: [f, "schatten"], put: at(0, 1.4, { meter: 100 }),
    cues: [hold(0, 1, { ha: true }), command(0, 0, SUPER), hold(600, 1, NEUTRAL), command(700, 1, SPECIAL_V2, LEFT)], ms: 1400,
    check: r => {
      const steps = series(r, 0), blocked = steps.findIndex(me => me.stun === "hit"), stop = eventsOf(r, "ultistop", 0);
      assert.deepEqual(actsOf(r, 0), [`${f[0]}Super`]); assert.equal(eventsOf(r, "ulti").length, 0); assert.deepEqual(stop.map(e => e.text), ["Ulti geblockt"]);
      assert.ok(steps.slice(blocked).every(me => me.act !== `${f[0]}Super`), "nach dem Block läuft nichts weiter"); assert.equal(eventsOf(r, "block", 1)[0].at, stop[0].at);
      assert.ok(hp(r, 1) >= 98); assert.ok(hp(r, 0) < 100, "der Konter kommt durch"); assert.equal(final(r, 0).meter, 0);
    } })),
  gk({ id: "gk-ulti-pariert", family: "super", title: "Der Goldschild fängt den ersten Schlag der Ulti", factions: SG, put: at(0, 1.4, { meter: 100 }), cues: [command(0, 1, SPECIAL_V2, { ...RIGHT, hb: true }), command(0, 0, SUPER)], ms: 1400,
    check: r => { assert.equal(eventsOf(r, "parry", 1).length, 1); assert.equal(eventsOf(r, "ulti").length, 0); assert.equal(hp(r, 1), 100); assert.equal(hp(r, 0), 88); } }),
  gk({ id: "gk-ulti-wand", family: "super", title: "An der Wand macht der Angreifer Platz", put: at(5.6, 6.6, { meter: 100 }), cues: [command(0, 0, SUPER)], ms: 2000,
    check: r => { assert.equal(final(r, 1).stun, "ulti"); assert.ok(Math.abs((final(r, 1).x as number) - (final(r, 0).x as number) - GK.ultiGap) < 1e-6); assert.ok((final(r, 1).x as number) <= GK.arena.x1 - GK.halfW + 1e-6); } }),
  gk({ id: "gk-ulti-aus-der-luft", family: "super", title: "Auch wer durch die Luft fliegt, wird gepackt", put: at(0, 1, { meter: 100 }, { stun: "air", ground: false, y: .9, vy: 3, juggle: 1, combo: 1 }), cues: [command(0, 0, SUPER)], ms: 1000,
    check: r => { assert.equal(final(r, 1).stun, "ulti"); assert.equal(final(r, 1).y, 0); } }),
  gk({ id: "gk-ulti-ko", family: "super", title: "Auch wer kaum noch Energie hat, erlebt den letzten Schlag", put: at(0, 1, { meter: 100 }, { hp: 9 }), cues: [command(0, 0, SUPER)], ms: 3600,
    check: r => { const hps = series(r, 1).map(p => p.hp as number); assert.ok(hps.includes(1)); assert.equal(hps.at(-1), 0); assert.equal(eventsOf(r, "ko", 1).length, 1); assert.equal(eventsOf(r, "hit", 1).length, 3); assert.equal(r.s.game.phase, "ko"); } }),
  gk({ id: "gk-ulti-uhr", family: "super", title: "Die Rundenzeit steht während der Ulti still", put: at(0, 1, { meter: 100 }), putGame: { roundStart: start => start - GK.roundMs + 1000 }, cues: [command(0, 0, SUPER)], ms: 3600,
    check: r => { assert.equal(r.s.game.phase, "fight"); assert.equal(hp(r, 1), 100 - ULTI_DAMAGE.garde); } }),
  gk({ id: "gk-ulti-gleichzeitig", family: "super", title: "Treffen sich zwei erste Schläge, nimmt keiner den anderen gefangen", factions: GG, put: at(0, 1, { meter: 100 }, { meter: 100 }), cues: [command(0, 0, SUPER), command(0, 1, SUPER)], ms: 1200,
    check: r => { assert.equal(eventsOf(r, "ulti").length, 0); assert.equal(hp(r, 0), hp(r, 1)); } }),
  gk({ id: "gk-ulti-richtung", family: "super", title: "Eine Richtung ändert die Ulti nicht", put: at(0, 1, { meter: 100 }), cues: [command(0, 0, SUPER, { ...UP, hb: true })], ms: 600,
    check: r => assert.deepEqual(actsOf(r, 0), ["gSuper", "gUlti"]) }),
  gk({ id: "gk-super-ohne-leiste", family: "super", title: "Ohne volle Leiste kein Super", put: at(0, 1, { meter: 99 }), cues: [command(0, 0, SUPER)], ms: 400,
    check: r => { assert.deepEqual(actsOf(r, 0), []); assert.equal(final(r, 0).meter, 99); } }),
  gk({ id: "gk-ausbrecher", family: "super", title: "Block-Tipp in der Kombo bricht aus und kostet die halbe Leiste", put: at(0, 1, {}, { meter: 60 }),
    cues: [tapA(0, 0), tapA(150, 0), command(200, 1, BLOCK), tapB(300, 0)], ms: 1200,
    check: r => { assert.equal(eventsOf(r, "breaker", 1).length, 1); assert.ok(!actsOf(r, 0).includes("gK3"), "Kette abgebrochen"); assert.ok(final(r, 1).meter < 60 - GK.breakerCost + 10); } }),
  gk({ id: "gk-ausbrecher-ohne-leiste", family: "super", title: "Ohne halbe Leiste kein Ausbrecher", put: at(0, 1, {}, { meter: 40 }),
    cues: [tapA(0, 0), tapA(150, 0), command(200, 1, BLOCK), tapB(300, 0)], ms: 1200,
    check: r => { assert.equal(eventsOf(r, "breaker").length, 0); assert.deepEqual(actsOf(r, 0), ["gS1", "gS2", "gK3"]); } }),
  gk({ id: "gk-jonglage", family: "super", title: "Jonglage: jeder Treffer in der Luft hebt weniger, Kombos skalieren", put: at(0, 1, {}, { stun: "air", ground: false, y: .8, vy: 4, juggle: 1, combo: 1 }),
    cues: [tapA(0, 0), tapA(150, 0)], ms: 1200,
    check: r => { assert.equal(most(r, 1, "juggle"), 3); assert.equal(hp(r, 1), 91); } }),

  // ---- Verstärkte Spezialangriffe (Block + Spezial, ein Drittel der Leiste) und das Comeback
  gk({ id: "gk-verstaerkt-taler", family: "verstaerkt", title: "Mit Block: der Goldtaler trifft härter, kostet ein Drittel und füllt die Leiste nicht", put: at(-2, 2, { meter: 50 }),
    cues: [hold(0, 0, { ha: true }), command(50, 0, SPECIAL_V2, { ha: true }), hold(100, 0, { ha: false })], ms: 1000,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gTaler"]); assert.equal(eventsOf(r, "boost", 0).length, 1); assert.equal(hp(r, 1), 88); assert.equal(final(r, 0).meter, 50 - GK.boostCost); } }),
  gk({ id: "gk-verstaerkt-leer", family: "verstaerkt", title: "Reicht die Leiste nicht, kommt der gewöhnliche Spezialangriff", put: at(-2, 2, { meter: 32 }),
    cues: [command(0, 0, SPECIAL_V2, { ha: true })], ms: 1000,
    check: r => { assert.equal(eventsOf(r, "boost").length, 0); assert.equal(hp(r, 1), 92); assert.ok(final(r, 0).meter > 32); } }),
  gk({ id: "gk-verstaerkt-daumen", family: "verstaerkt", title: "Ein Daumen: Block kurz vorher losgelassen verstärkt noch, später nicht mehr", factions: SG, put: at(-3, 3, { meter: 100 }, { meter: 100 }),
    cues: [hold(0, 0, { ha: true }), hold(50, 0, { ha: false }), command(200, 0, SPECIAL_V2), hold(0, 1, { ha: true }), hold(50, 1, { ha: false }), command(350, 1, SPECIAL_V2)], ms: 450,
    check: r => { assert.equal(eventsOf(r, "boost", 0).length, 1); assert.equal(eventsOf(r, "boost", 1).length, 0); assert.equal(final(r, 1).meter, 100); } }),
  gk({ id: "gk-verstaerkt-raeumt", family: "verstaerkt", title: "Der verstärkte Taler räumt die Klinge weg und fliegt weiter", put: at(-3, 3, { meter: 40 }),
    cues: [command(0, 0, SPECIAL_V2, { ha: true }), command(0, 1, SPECIAL_V2)], ms: 1400,
    check: r => { assert.equal(eventsOf(r, "clash").length, 1); assert.equal(hp(r, 0), 100); assert.equal(hp(r, 1), 88); } }),
  gk({ id: "gk-verstaerkt-gleich", family: "verstaerkt", title: "Zwei verstärkte Geschosse heben sich auf", put: at(-3, 3, { meter: 40 }, { meter: 40 }),
    cues: [command(0, 0, SPECIAL_V2, { ha: true }), command(0, 1, SPECIAL_V2, { ha: true })], ms: 1400,
    check: r => { assert.equal(eventsOf(r, "clash").length, 1); assert.equal(hp(r, 0) + hp(r, 1), 200); } }),
  gk({ id: "gk-verstaerkt-statue", family: "verstaerkt", title: "Die verstärkte Statue übersteht ein Geschoss und steht danach noch", put: at(-1, 5, { meter: 40 }),
    cues: [command(0, 0, SPECIAL_V2, { ...UP, ha: true }), command(300, 1, SPECIAL_V2)], ms: 1600,
    check: r => { assert.equal(eventsOf(r, "clash").length, 1); assert.deepEqual(r.s.game.shots.map((shot: { kind: string }) => shot.kind), ["statue"]); assert.equal(hp(r, 0), 100); } }),
  gk({ id: "gk-verstaerkt-schild", family: "verstaerkt", title: "Der verstärkte Goldschild fängt früher und kontert härter", put: at(0, 1, { meter: 40 }),
    cues: [tapA(0, 1, { hb: true }), command(0, 0, SPECIAL_V2, { ...LEFT, ha: true })], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gSchild", "gKonter"]); assert.equal(hp(r, 1), 82); assert.equal(hp(r, 0), 100); assert.equal(final(r, 0).meter, 40 - GK.boostCost); } }),
  gk({ id: "gk-verstaerkt-kette", family: "verstaerkt", title: "Die verstärkte Schattenkette reicht weiter und hält länger", factions: SG, put: at(-3, 4, { meter: 40 }),
    cues: [command(0, 0, SPECIAL_V2, { ...RIGHT, ha: true })], ms: 900,
    check: r => { assert.equal(hp(r, 1), 91); assert.ok(Math.abs((final(r, 1).x as number) - (final(r, 0).x as number)) < 1.2); } }),
  gk({ id: "gk-verstaerkt-rutsch", family: "verstaerkt", title: "Der verstärkte Sichelrutsch schleudert hoch genug für eine Kombo", factions: SG, put: at(0, 2.5, { meter: 40 }),
    cues: [command(0, 0, SPECIAL_V2, { ...LEFT, ha: true })], ms: 1200,
    check: r => { assert.equal(hp(r, 1), 88); assert.ok(most(r, 1, "y") > 1.4); } }),
  gk({ id: "gk-verstaerkt-luft", family: "verstaerkt", title: "Auch in der Luft: der verstärkte Goldsturz schleudert hoch", put: at(-1.2, .8, { meter: 40 }),
    cues: [command(0, 0, GK_CMD.jump), command(250, 0, SPECIAL_V2, { ha: true })], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gDive", "land"]); assert.equal(hp(r, 1), 87); assert.ok(most(r, 1, "y") > .9); } }),
  gk({ id: "gk-verstaerkt-meteor", family: "verstaerkt", title: "Der verstärkte Meteorhammer: am Anfang unverwundbar, trifft härter und weiter", put: at(0, 2.2, { meter: 40 }),
    cues: [command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, { ...DOWN, ha: true }), command(200, 1, SPECIAL_V2)], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gMeteor"]); assert.equal(hp(r, 0), 100); assert.equal(hp(r, 1), 82); assert.equal(final(r, 0).meter, 40 - GK.boostCost); } }),
  gk({ id: "gk-verstaerkt-mond", family: "verstaerkt", title: "Der verstärkte Sichelmond schleudert mit den Klingen hoch genug für eine Kombo", factions: SG, put: at(0, 1.4, { meter: 40 }),
    cues: [command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, { ...DOWN, ha: true })], ms: 1900,
    check: r => { assert.equal(hp(r, 1), 83); assert.ok(most(r, 1, "y") > 1); } }),
  gk({ id: "gk-verstaerkt-kombo", family: "verstaerkt", title: "Ein getroffener Schlag geht in den verstärkten Spezialangriff über", put: at(0, 1, { meter: 40 }),
    cues: [tapA(0, 0, { hb: true }), command(150, 0, SPECIAL_V2, { ...DOWN, ha: true })], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gS1", "gSturz", "land"]); assert.equal(hp(r, 1), 100 - 4 - 17); } }),
  gk({ id: "gk-verstaerkt-klassisch", family: "verstaerkt", title: "Die klassische Belegung verstärkt nicht", put: at(-2, 2, { meter: 80 }),
    cues: [command(0, 0, SPECIAL, { ha: true })], ms: 1000,
    check: r => { assert.equal(eventsOf(r, "boost").length, 0); assert.equal(hp(r, 1), 92); } }),
  gk({ id: "gk-comeback", family: "comeback", title: "Unter 30 % Energie füllen eigene Treffer die Leiste anderthalbmal so schnell, einstecken gibt nichts", put: at(0, 1, { hp: 32, meter: 20 }),
    cues: [tapA(0, 1), tapA(900, 0)], ms: 1500,
    check: r => { const events = eventsOf(r, "comeback", 0); assert.deepEqual(events.map(e => e.text), ["Comeback"]); assert.ok(hp(r, 0) < GK.comebackHp); assert.equal(final(r, 0).comeback, true);
      assert.deepEqual([...new Set(series(r, 0).map(me => me.meter))], [20, 20 + (100 - hp(r, 1)) * GK.comebackGain]); assert.equal(final(r, 1).meter, 32 - hp(r, 0)); } }),
  gk({ id: "gk-comeback-grenze", family: "comeback", title: "Bei genau 30 % noch nicht", put: at(0, 1, { hp: 30, meter: 20 }), cues: [tapA(0, 0)], ms: 500,
    check: r => { assert.equal(eventsOf(r, "comeback").length, 0); assert.equal(final(r, 0).meter, 20 + 100 - hp(r, 1)); } }),
  gk({ id: "gk-comeback-runde", family: "comeback", title: "Angesagt wird das Comeback einmal pro Kampf, in der nächsten Runde nicht noch einmal", put: at(0, 1, { hp: 10 }, { hp: 4 }),
    cues: [tapA(0, 0), tapA(6500, 1)], ms: 7200,
    check: r => { assert.equal(r.s.game.round, 2); assert.equal(eventsOf(r, "comeback", 0).length, 1); assert.equal(final(r, 0).comeback, true); } }),

  // ---- Die Leiste füllen nur eigene gute Aktionen: treffen, blocken, ausweichen
  gk({ id: "gk-leiste-treffer", family: "leiste", title: "Ein Treffer füllt die Leiste des Angreifers um seinen Schaden, die des Getroffenen nicht", put: at(0, 1), cues: [tapA(0, 0)], ms: 700,
    check: r => { assert.ok(hp(r, 1) < 100); assert.equal(final(r, 0).meter, 100 - hp(r, 1)); assert.equal(final(r, 1).meter, 0); } }),
  gk({ id: "gk-leiste-block", family: "leiste", title: "Ein Block füllt die Leiste des Blockenden, die des Angreifers nicht", put: at(0, 1), cues: [hold(0, 1, { ha: true }), tapA(100, 0)], ms: 700,
    check: r => { assert.equal(eventsOf(r, "block", 1).length, 1); assert.equal(final(r, 1).meter, GK.gain.block); assert.equal(final(r, 0).meter, 0); } }),
  gk({ id: "gk-leiste-luftschlag", family: "leiste", title: "Schläge ins Leere füllen nichts", put: at(-3, 3), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0)], ms: 1200,
    check: r => { assert.deepEqual([final(r, 0).meter, final(r, 1).meter], [0, 0]); assert.equal(eventsOf(r, "dodge").length, 0); } }),
  gk({ id: "gk-leiste-schritt", family: "leiste", title: "Der Ausweichschritt durch einen Schlag füllt die Leiste, einmal", put: at(0, 1),
    cues: [tapA(0, 1, { hb: true }), command(50, 0, DASH, LEFT), hold(100, 0, NEUTRAL)], ms: 900,
    check: r => { assert.equal(hp(r, 0), 100); assert.deepEqual(eventsOf(r, "dodge", 0).map(e => e.text), ["Ausgewichen"]); assert.equal(final(r, 0).meter, GK.gain.dodge); assert.equal(final(r, 1).meter, 0); } }),
  gk({ id: "gk-leiste-ohne-angriff", family: "leiste", title: "Ausweichen, springen und ducken ohne Angriff füllen nichts", put: at(0, 1),
    cues: [command(0, 0, DASH, LEFT), hold(50, 0, NEUTRAL), command(500, 0, GK_CMD.jump), hold(1400, 0, DOWN)], ms: 1800,
    check: r => { assert.equal(eventsOf(r, "dodge").length, 0); assert.equal(final(r, 0).meter, 0); } }),
  gk({ id: "gk-leiste-sprung", family: "leiste", title: "Über ein Geschoss gesprungen zählt als ausgewichen", put: at(-2.5, 2.5),
    cues: [command(0, 0, SPECIAL_V2), command(450, 1, GK_CMD.jump)], ms: 1600,
    check: r => { assert.equal(hp(r, 1), 100); assert.equal(eventsOf(r, "dodge", 1).length, 1); assert.equal(final(r, 1).meter, GK.gain.dodge); } }),
  gk({ id: "gk-leiste-wurf", family: "leiste", title: "Wer sich aus einem Wurf löst, füllt seine Leiste", put: at(0, 1), cues: [command(0, 0, THROW), command(200, 1, THROW)], ms: 900,
    check: r => { assert.equal(eventsOf(r, "escape", 1).length, 1); assert.deepEqual([final(r, 0).meter, final(r, 1).meter], [0, GK.gain.dodge]); } }),

  // ---- Runden und Zeit
  gk({ id: "gk-runde-ko", family: "runde", title: "K.o. beendet die Runde, danach Runde 2", put: at(0, 1, {}, { hp: 4 }), cues: [tapA(0, 0)], ms: 3500,
    check: r => { assert.equal(final(r, 0).rounds, 1); assert.equal(r.s.game.round, 2); assert.equal(r.s.game.phase, "intro"); assert.equal(hp(r, 1), 100); assert.equal(eventsOf(r, "ko", 1).length, 1); } }),
  gk({ id: "gk-zeit", family: "runde", title: "Zeitablauf: mehr Energie gewinnt die Runde", put: at(-2, 2, { hp: 80 }, { hp: 90 }), putGame: { roundStart: start => start - GK.roundMs + 1000 }, cues: [], ms: 1500,
    check: r => { assert.equal(r.s.game.roundWinner, "p1"); assert.equal(r.s.game.roundEnd, "time"); assert.equal(final(r, 1).rounds, 1); } }),
  gk({ id: "gk-zeit-unentschieden", family: "runde", title: "Zeitablauf bei Gleichstand: Runde ohne Sieger", put: at(-2, 2, { hp: 70 }, { hp: 70 }), putGame: { roundStart: start => start - GK.roundMs + 1000 }, cues: [], ms: 1500,
    check: r => { assert.equal(r.s.game.roundWinner, ""); assert.equal(final(r, 0).rounds + final(r, 1).rounds, 0); } }),
  gk({ id: "gk-punkte-nach-runde-5", family: "runde", title: "Nach Runde 5 ohne Sieger entscheiden Runden, Energie, Schaden", put: at(-2, 2, { rounds: 1, hp: 60, dealt: 30 }, { rounds: 1, hp: 60, dealt: 20 }),
    putGame: { round: 5, roundStart: start => start - GK.roundMs + 500 }, cues: [], ms: 6000,
    check: r => { assert.equal(r.s.game.winner, "p0"); assert.equal(r.s.game.finisher, ""); assert.ok(r.s.done); } }),

  // ---- FINISH IT und Fatality
  gk({ id: "gk-fatality-garde", family: "finish", title: "Garde: vor, vor, runter + Schlag aus der Nähe", put: decider(),
    cues: [tapA(0, 0), hold(600, 0, RIGHT), hold(650, 0, NEUTRAL), hold(700, 0, RIGHT), hold(750, 0, DOWN), tapA(800, 0)], ms: 11000,
    check: r => { assert.equal(eventsOf(r, "finish", 0).length, 1); assert.ok(final(r, 0).fatality); assert.equal(r.s.game.finisher, "fatality"); assert.equal(eventsOf(r, "win", 0)[0].at - eventsOf(r, "fatality", 0)[0].at, 7500); assert.ok(r.s.done); } }),
  gk({ id: "gk-fatality-falsche-folge", family: "finish", title: "Falsche Folge: normaler Schlag beendet den Kampf", put: decider(),
    cues: [tapA(0, 0), hold(600, 0, RIGHT), hold(650, 0, DOWN), hold(700, 0, RIGHT), hold(750, 0, NEUTRAL), tapA(800, 0)], ms: 2000,
    check: r => { assert.ok(!final(r, 0).fatality); assert.equal(r.s.game.finisher, "hit"); assert.equal(eventsOf(r, "finished").length, 1); } }),
  gk({ id: "gk-fatality-falscher-abstand", family: "finish", title: "Richtige Folge im falschen Abstand: keine Fatality, die Zeit läuft ab", put: decider(),
    cues: [tapA(0, 0), hold(500, 0, LEFT), hold(1500, 0, RIGHT), hold(1550, 0, NEUTRAL), hold(1600, 0, RIGHT), hold(1650, 0, DOWN), tapA(1700, 0)], ms: GK.finishMs + 1000,
    check: r => { assert.ok(!final(r, 0).fatality); assert.equal(r.s.game.finisher, ""); assert.equal(r.s.game.phase, "end"); } }),
  gk({ id: "gk-fatality-schatten", family: "finish", title: "Schatten: zurück, runter, zurück + Tritt aus der Ferne", factions: SG, put: decider(),
    cues: [tapA(0, 0), hold(500, 0, LEFT), hold(1600, 0, DOWN), hold(1700, 0, LEFT), tapB(1800, 0)], ms: 2500,
    check: r => { assert.ok(final(r, 0).fatality); assert.equal(r.s.game.phase, "fatality"); } }),

  // ---- Spezialangriffe
  gk({ id: "gk-taler", family: "spezial", title: "Goldtaler trifft auf Distanz", put: at(-2, 2), cues: [command(0, 0, SPECIAL)], ms: 1000,
    check: r => { assert.equal(eventsOf(r, "shot", 0).length, 1); assert.equal(hp(r, 1), 92); assert.equal(r.s.game.shots.length, 0); } }),
  gk({ id: "gk-taler-nur-einer", family: "spezial", title: "Nur ein eigenes Geschoss gleichzeitig", put: at(-2, 6), cues: [command(0, 0, SPECIAL), command(700, 0, SPECIAL)], ms: 1000,
    check: r => assert.equal(actsOf(r, 0).filter(a => a === "gTaler").length, 1) }),
  gk({ id: "gk-klinge", family: "spezial", title: "Schattenklinge trifft auf Distanz", factions: SG, put: at(-2, 2), cues: [command(0, 0, SPECIAL)], ms: 900,
    check: r => assert.equal(hp(r, 1), 94) }),
  gk({ id: "gk-clash", family: "spezial", title: "Zwei Geschosse heben sich auf", put: at(-3, 3), cues: [command(0, 0, SPECIAL), command(0, 1, SPECIAL)], ms: 1200,
    check: r => { assert.equal(eventsOf(r, "clash").length, 1); assert.equal(hp(r, 0), 100); assert.equal(hp(r, 1), 100); } }),
  gk({ id: "gk-sturz", family: "spezial", title: "Kronensturz steigt und schleudert hoch", put: at(0, 1), cues: [command(0, 0, SPECIAL, DOWN)], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gSturz", "land"]); assert.equal(hp(r, 1), 88); } }),
  gk({ id: "gk-schild-konter", family: "spezial", title: "Goldschild fängt den Schlag und kontert", put: at(0, 1), cues: [command(0, 0, SPECIAL, LEFT), tapA(100, 1)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gSchild", "gKonter"]); assert.equal(eventsOf(r, "parry", 0).length, 1); assert.equal(hp(r, 1), 88); assert.equal(hp(r, 0), 100); } }),
  gk({ id: "gk-schild-gegen-klinge", family: "spezial", title: "Goldschild fängt ein Geschoss ohne Konter", put: at(0, 2.5), cues: [command(0, 0, SPECIAL, LEFT), command(0, 1, SPECIAL)], ms: 1000,
    check: r => { assert.equal(eventsOf(r, "parry", 0).length, 1); assert.equal(hp(r, 0), 100); assert.equal(hp(r, 1), 100); } }),
  gk({ id: "gk-schritt", family: "spezial", title: "Schattenschritt: Teleport hinter den Gegner, dann Treffer", factions: SG, put: at(0, 2), cues: [command(0, 0, SPECIAL, DOWN)], ms: 1000,
    check: r => { assert.equal(eventsOf(r, "teleport", 0).length, 1); assert.ok(series(r, 0).some((me, i) => me.x > series(r, 1)[i].x)); assert.equal(hp(r, 1), 91); } }),
  gk({ id: "gk-rutsch", family: "spezial", title: "Sichelrutsch: tiefer Rutschtritt", factions: SG, put: at(0, 2.5), cues: [command(0, 0, SPECIAL, LEFT)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sRutsch"]); assert.equal(hp(r, 1), 92); } }),
  // Spezial in jede Richtung (V2: Stick und Spezialtaste); schräg zählt die nächste Hauptrichtung.
  gk({ id: "gk-bann", family: "spezial", title: "Goldbann hält fest, die Goldkette folgt", put: at(-1, 1.2),
    cues: [command(0, 0, SPECIAL_V2, { ...RIGHT, hb: true }), hold(700, 0, RIGHT), hold(1000, 0, NEUTRAL), tapA(1050, 0), tapA(1200, 0), tapB(1350, 0)], ms: 2200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gBann", "gS1", "gS2", "gK3"]); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Goldkette"); assert.ok(most(r, 1, "combo") >= 4); } }),
  gk({ id: "gk-kette", family: "spezial", title: "Schattenkette zieht heran, der Rauchstoß folgt", factions: SG, put: at(-3, 2),
    cues: [command(0, 0, SPECIAL_V2, { ...RIGHT, hb: true }), tapA(800, 0), tapA(900, 0), tapA(1050, 0)], ms: 1800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sKette", "sS1", "sS2", "sS3"]); assert.ok(least(r, 1, "x") < -1.5); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Rauchstoß"); } }),
  gk({ id: "gk-kette-reichweite", family: "spezial", title: "Die Schattenkette reicht nicht über die ganze Arena", factions: SG, put: at(-6, 5),
    cues: [command(0, 0, SPECIAL_V2, { ...RIGHT, hb: true })], ms: 1200,
    check: r => { assert.equal(hp(r, 1), 100); assert.equal(r.s.game.shots.length, 0); } }),
  gk({ id: "gk-statue-faengt", family: "spezial", title: "Goldstatue fängt die Schattenklinge", factions: GS, put: at(0, 4),
    cues: [command(0, 0, SPECIAL_V2, { ...UP, hb: true }), command(0, 1, SPECIAL)], ms: 1000,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gStatue"]); assert.equal(eventsOf(r, "clash").length, 1); assert.equal(hp(r, 0), 100); assert.equal(hp(r, 1), 100); assert.equal(most(r, 0, "y"), 0); } }),
  gk({ id: "gk-statue-haelt", family: "spezial", title: "Wer in die Goldstatue läuft, wird festgehalten", factions: GS, put: at(0, 2.3),
    cues: [command(0, 0, SPECIAL_V2, { ...UP, hb: true }), hold(300, 1, LEFT)], ms: 900,
    check: r => { assert.equal(hp(r, 1), 96); assert.ok(series(r, 1).some(me => me.stun === "hit")); } }),
  gk({ id: "gk-statue-verfaellt", family: "spezial", title: "Die Goldstatue vergeht nach 1,2 s", put: at(0, 5), cues: [command(0, 0, SPECIAL_V2, { ...UP, hb: true })], ms: 1600,
    check: r => { assert.equal(r.s.game.shots.length, 0); assert.equal(hp(r, 1), 100); } }),
  gk({ id: "gk-fontaene", family: "spezial", title: "Schattenfontäne steigt unter dem Gegner auf und schleudert hoch", factions: SG, put: at(-2, 2),
    cues: [command(0, 0, SPECIAL_V2, { ...UP, hb: true })], ms: 1300,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sFontaene"]); assert.equal(hp(r, 1), 91); assert.ok(most(r, 1, "y") > 1.2); } }),
  gk({ id: "gk-fontaene-sprung", family: "spezial", title: "Über die Vorwarnung der Fontäne springt man hinweg", factions: SG, put: at(-2, 2),
    cues: [command(0, 0, SPECIAL_V2, { ...UP, hb: true }), command(300, 1, GK_CMD.jump, NEUTRAL)], ms: 1300,
    check: r => assert.equal(hp(r, 1), 100) }),
  gk({ id: "gk-fontaene-block", family: "spezial", title: "Die Fontäne lässt sich blocken", factions: SG, put: at(-2, 2),
    cues: [command(0, 0, SPECIAL_V2, { ...UP, hb: true }), hold(0, 1, { ha: true })], ms: 1300,
    check: r => { assert.equal(eventsOf(r, "block", 1).length, 1); assert.ok(hp(r, 1) >= 98); assert.equal(most(r, 1, "y"), 0); } }),
  gk({ id: "gk-goldsturz", family: "spezial", title: "Goldsturz: Spezial in der Luft stürzt schräg auf den Gegner", put: at(0, 2.6),
    cues: [command(0, 0, GK_CMD.jump, RIGHT), command(250, 0, SPECIAL_V2, { hb: true })], ms: 1300,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gDive", "land"]); assert.equal(hp(r, 1), 91); } }),
  gk({ id: "gk-schattensprung", family: "spezial", title: "Schattensprung: Teleport über den Gegner, Tritt von oben", factions: SG, put: at(-1, 3),
    cues: [command(0, 0, GK_CMD.jump, NEUTRAL), command(100, 0, SPECIAL_V2, { hb: true })], ms: 1500,
    check: r => { assert.equal(eventsOf(r, "teleport", 0).length, 1); assert.deepEqual(actsOf(r, 0), ["sPort", "land"]); assert.equal(hp(r, 1), 90); } }),
  gk({ id: "gk-meteor", family: "spezial", title: "Meteorhammer: in der Luft runter + Spezial, ein schwerer Überkopfschlag ohne Leiste", put: at(0, 2.2),
    cues: [command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, { ...DOWN, hb: true })], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gMeteor"]); assert.equal(hp(r, 1), 87); assert.ok(final(r, 0).meter > 0); assert.ok(most(r, 0, "y") > 2); assert.ok(most(r, 1, "y") > .8); } }),
  gk({ id: "gk-meteor-klassisch", family: "spezial", title: "Auch die klassische Belegung schlägt in der Luft mit runter + Spezial als Meteor zu", put: at(0, 2.2),
    cues: [hold(0, 0, UP), command(200, 0, SPECIAL, DOWN)], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gMeteor"]); assert.equal(hp(r, 1), 87); } }),
  gk({ id: "gk-meteor-block", family: "spezial", title: "Der Meteorhammer ist Überkopf: stehender Block hält, danach ist die Garde offen", put: at(0, 2.2),
    cues: [hold(0, 1, { ha: true }), command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, { ...DOWN, hb: true }), hold(1050, 1, { ha: false }), tapA(1100, 1)], ms: 1900,
    check: r => { assert.equal(eventsOf(r, "block", 1).length, 1); assert.equal(hp(r, 1), 97); assert.ok(hp(r, 0) < 100, "Konter gelingt"); } }),
  gk({ id: "gk-meteor-seitenwechsel", family: "spezial", title: "Über den Gegner gesprungen dreht sich der Meteorhammer zu ihm um", put: at(0, 1),
    cues: [command(0, 0, GK_CMD.jump, RIGHT), command(500, 0, SPECIAL_V2, { ...DOWN, hb: true })], ms: 1900,
    check: r => { assert.ok(least(r, 0, "face") < 0); assert.equal(hp(r, 1), 87); } }),
  gk({ id: "gk-sichelmond", family: "spezial", title: "Sichelmond: schlägt ein, dann laufen Klingen über den Boden", factions: SG, put: at(0, 1.4),
    cues: [command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, { ...DOWN, hb: true })], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sMond"]); assert.equal(eventsOf(r, "hit", 1).length, 2); assert.equal(hp(r, 1), 88); } }),
  gk({ id: "gk-sichelmond-wechsel", family: "spezial", title: "Den Sichelmond wehrt ab, wer erst stehend, dann geduckt blockt", factions: SG, put: at(0, 1.4),
    cues: [hold(0, 1, { ha: true }), command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, { ...DOWN, hb: true }), hold(650, 1, { ...DOWN, ha: true })], ms: 1900,
    check: r => { assert.equal(eventsOf(r, "block", 1).length, 2); assert.equal(eventsOf(r, "hit", 1).length, 0); assert.equal(hp(r, 1), 98); } }),
  gk({ id: "gk-sichelmond-hinten", family: "spezial", title: "Die Klingen laufen auch nach hinten", factions: SG, put: at(3, 1.8, { face: -1 }, { face: 1, stun: "hit", stunUntil: 1e9 }),
    cues: [command(0, 0, GK_CMD.jump, LEFT), command(450, 0, SPECIAL_V2, { ...DOWN, hb: true })], ms: 1900,
    check: r => assert.ok(hp(r, 1) < 100) }),
  gk({ id: "gk-spezial-schraeg", family: "spezial", title: "Schräg zählt die nähere Hauptrichtung", factions: GG, put: at(-2, 4),
    cues: [command(0, 0, SPECIAL_V2, { x: .6, y: -.8, hb: true }), command(0, 1, SPECIAL_V2, { x: -.8, y: .6, hb: true })], ms: 300,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gStatue"]); assert.deepEqual(actsOf(r, 1), ["gBann"]); } }),
  gk({ id: "gk-abbruch", family: "spezial", title: "Getroffener Schlag lässt sich in den Taler abbrechen", put: at(0, 1), cues: [tapA(0, 0), command(100, 0, SPECIAL)], ms: 1000,
    check: r => assert.deepEqual(actsOf(r, 0), ["gS1", "gTaler"]) }),
  gk({ id: "gk-kein-abbruch-ins-leere", family: "spezial", title: "Ins Leere: der Taler wartet auf das Ende des Schlags", put: at(0, 3), cues: [tapA(0, 0), command(100, 0, SPECIAL)], ms: 1000,
    check: r => assert.deepEqual(actsOf(r, 0), ["gS1"]) }),

  // ---- Eingaben: wann eine Eingabe greift, wartet oder verfällt (Tabelle in docs/minigames/kampfanimationen.md)
  gk({ id: "gk-kette-ins-leere", family: "eingabe", title: "Die Kette läuft auch ins Leere weiter", put: at(0, 3), cues: [tapA(0, 0), tapA(150, 0), tapB(300, 0)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gS1", "gS2", "gK3"]); assert.equal(hp(r, 1), GK.hp); } }),
  gk({ id: "gk-starre-wartet", family: "eingabe", title: "In der Trefferstarre wartet ein Angriff und folgt danach", put: at(0, 1), cues: [tapA(0, 0), tapA(250, 1)], ms: 900,
    check: r => {
      const own = series(r, 1).find(me => me.act === "sS1");
      assert.ok(own, "Angriff nach der Starre"); assert.ok(own.actAt >= own.stunUntil && own.actAt - r.start > 250, "wartet auf das Ende der Starre");
    } }),
  gk({ id: "gk-kein-abbruch-aus-spezial", family: "eingabe", title: "Eine getroffene Spezialattacke lässt sich nicht in den Super abbrechen", factions: SG, put: at(0, 1.5, { meter: GK.meterMax }),
    cues: [command(0, 0, SPECIAL, LEFT), command(200, 0, SUPER)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sRutsch"]); assert.ok(hp(r, 1) < GK.hp, "der Rutsch trifft"); assert.equal(eventsOf(r, "super").length, 0); assert.equal(final(r, 0).meter, GK.meterMax); } }),
  gk({ id: "gk-sprungangriff", family: "eingabe", title: "In der Luft: eine Luftaktion je Sprung, danach verfallen Angriff und Spezial", put: at(0, 3),
    cues: [hold(0, 0, UP), hold(50, 0, NEUTRAL), tapA(100, 0), command(200, 0, SPECIAL), tapA(300, 0)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gJS", "land"]); assert.equal(eventsOf(r, "shot").length, 0); } }),

  // ---- Gleichzeitigkeit: alle Kontakte eines Teilschritts gegen den Zustand davor, dann zusammen
  gk({ id: "gk-trade-spiegel", family: "gleichzeitig", title: "Gespiegelte gleichzeitige Schläge treffen beide", factions: GG, put: at(-.5, .5), cues: [tapA(0, 0), tapA(0, 1)], ms: 500,
    check: r => { assert.equal(hp(r, 0), 96); assert.equal(hp(r, 1), 96); assert.equal(eventsOf(r, "hit").length, 2); } }),
  gk({ id: "gk-doppel-ko", family: "gleichzeitig", title: "Doppel-K.o.: die Runde endet unentschieden", factions: GG, put: at(-.5, .5, { hp: 3 }, { hp: 3 }), cues: [tapA(0, 0), tapA(0, 1)], ms: 600,
    check: r => {
      assert.equal(r.s.game.roundWinner, ""); assert.equal(r.s.game.roundEnd, "ko"); assert.equal(r.s.game.phase, "ko");
      assert.equal(final(r, 0).rounds, 0); assert.equal(final(r, 1).rounds, 0); assert.deepEqual(eventsOf(r, "ko").map(e => e.ids), [[]]);
    } }),
  gk({ id: "gk-wurf-gegenseitig", family: "gleichzeitig", title: "Gleichzeitige Würfe lösen sich gegenseitig", factions: GG, put: at(-.5, .5), cues: [command(0, 0, THROW), command(0, 1, THROW)], ms: 900,
    check: r => {
      assert.equal(eventsOf(r, "throw").length, 0); assert.equal(eventsOf(r, "escape").length, 1); assert.equal(eventsOf(r, "grab").length, 0);
      assert.equal(hp(r, 0), GK.hp); assert.equal(hp(r, 1), GK.hp); assert.ok(final(r, 1).x - final(r, 0).x > 1.2, "beide weichen auseinander");
    } }),
  gk({ id: "gk-wurf-vor-schlag", family: "gleichzeitig", title: "Wurf und Schlag im selben Moment (beide nach 110 ms): der Wurf beendet den Schlag", factions: GG, put: at(-.5, .5),
    cues: [tapA(0, 0, LEFT), command(0, 1, THROW)], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0)[0], "gBS"); assert.equal(eventsOf(r, "throw", 0).length, 1); assert.equal(hp(r, 0), 88); assert.equal(hp(r, 1), 100); } }),
  // ---- Wurf: Griff, Wurf lösen
  gk({ id: "gk-wurf-griff", family: "wurf", title: "Der Griff hält beide, dann landet der Wurf", factions: GG, put: at(0, 1), cues: [command(0, 0, THROW)], ms: 900,
    check: r => {
      const grab = eventsOf(r, "grab")[0], thrown = eventsOf(r, "throw")[0];
      assert.ok(grab && thrown, "Griff und Wurf"); assert.equal(thrown.at - grab.at, GK.grabMs);
      assert.ok(series(r, 1).some(me => me.stun === "held"), "im Griff"); assert.equal(hp(r, 1), GK.hp - 12); assert.equal(hp(r, 0), GK.hp);
    } }),
  gk({ id: "gk-wurf-loesen", family: "wurf", title: "Wurftaste im Griff löst den Wurf", factions: GS, put: at(0, 1), cues: [command(0, 0, THROW), command(250, 1, THROW)], ms: 900,
    check: r => {
      assert.equal(eventsOf(r, "grab").length, 1); assert.equal(eventsOf(r, "escape").length, 1); assert.equal(eventsOf(r, "throw").length, 0);
      assert.equal(hp(r, 1), GK.hp); assert.deepEqual(actsOf(r, 1), []);
    } }),
  gk({ id: "gk-wurf-loesen-gemischt", family: "wurf", title: "Im Griff erst Angriff, dann Wurf: der Wurf löst trotzdem", factions: GS, put: at(0, 1),
    cues: [command(0, 0, THROW), tapA(200, 1, { hb: true }), command(250, 1, THROW)], ms: 900,
    check: r => { assert.equal(eventsOf(r, "escape").length, 1); assert.equal(eventsOf(r, "throw").length, 0); assert.equal(hp(r, 1), GK.hp); } }),
  gk({ id: "gk-wurf-zu-spaet", family: "wurf", title: "Nach dem Griff kommt die Wurftaste zu spät", factions: GS, put: at(0, 1), cues: [command(0, 0, THROW), command(450, 1, THROW)], ms: 900,
    check: r => { assert.equal(eventsOf(r, "throw").length, 1); assert.equal(eventsOf(r, "escape").length, 0); assert.equal(hp(r, 1), GK.hp - 12); } }),
  gk({ id: "gk-wurf-gegen-anlauf", family: "wurf", title: "Ein Griff im eigenen Wurfanlauf wird sofort gelöst", factions: GS, put: at(0, 1), cues: [command(0, 0, THROW), command(50, 1, THROW)], ms: 900,
    check: r => { assert.equal(eventsOf(r, "escape").length, 1); assert.equal(eventsOf(r, "throw").length, 0); assert.equal(hp(r, 0), GK.hp); assert.equal(hp(r, 1), GK.hp); } }),

  // ---- Spätkorrektur: die Richtung darf kurz nach dem Tippen kommen
  gk({ id: "gk-spaet-vorwaerts", family: "eingabe", title: "A, 50 ms später → ergibt die Hammerfaust", put: at(0, 3), cues: [tapA(0, 0, { hb: true }), hold(50, 0, { ...RIGHT, hb: true }), hold(200, 0, NEUTRAL)], ms: 800,
    check: r => corrected(r, "gFS") }),
  gk({ id: "gk-spaet-zu-spaet", family: "eingabe", title: "A, 100 ms später → bleibt der Eröffner", put: at(0, 3), cues: [tapA(0, 0, { hb: true }), hold(100, 0, { ...RIGHT, hb: true }), hold(200, 0, NEUTRAL)], ms: 800,
    check: r => assert.deepEqual(actsOf(r, 0), ["gS1"]) }),
  gk({ id: "gk-spaet-tief", family: "eingabe", title: "A, dann ↓ im Fenster: tiefer Schlag in der Hocke", put: at(0, 3), cues: [tapA(0, 0, { hb: true }), hold(50, 0, { ...DOWN, hb: true }), hold(300, 0, NEUTRAL)], ms: 800,
    check: r => { corrected(r, "gDT"); assert.ok(series(r, 0).some(me => me.act === "gDT" && me.crouch)); } }),

  gk({ id: "gk-befehle-nacheinander", family: "gleichzeitig", title: "Spezial und Wurf im selben Moment: der Taler fliegt, der Wurf kommt danach und verfällt", put: at(0, 1), cues: [command(0, 0, [SPECIAL, THROW])], ms: 800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["gTaler"]); assert.equal(eventsOf(r, "shot", 0).length, 1); } }),

  // ---- Flammenteufel
  gk({ id: "gk-f-feuerrad", family: "flammen", title: "Schlag, Tritt, Schlag, Tritt (Feuerrad)", factions: FG, put: at(0, 1), cues: [tapA(0, 0), tapB(150, 0), tapA(300, 0), tapB(450, 0)], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fS1", "fK2", "fH3", "fR4"]); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Feuerrad"); } }),
  gk({ id: "gk-f-stichflamme", family: "flammen", title: "Dreimal Schlag (Stichflamme) schleudert hoch", factions: FG, put: at(0, 1), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0)], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fS1", "fS2", "fS3"]); assert.equal(eventsOf(r, "combo", 0)[0]?.text, "Stichflamme"); assert.ok(most(r, 1, "y") > 1); } }),
  gk({ id: "gk-f-glutkeule", family: "flammen", title: "Vorwärtsschlag, dann Überkopf (Glutkeule)", factions: FG, put: at(0, 1.1), cues: [tapA(0, 0, RIGHT), tapA(250, 0)], ms: 1200,
    check: r => assert.deepEqual(actsOf(r, 0), ["fFS", "fFS2"]) }),
  gk({ id: "gk-f-feuerball", family: "flammen", title: "Der Feuerball fliegt durch die ganze Arena", factions: FG, put: at(-4, 4), cues: [command(0, 0, SPECIAL)], ms: 1500,
    check: r => assert.equal(hp(r, 1), GK.hp - 8) }),
  gk({ id: "gk-f-feuerball-stark", family: "flammen", title: "Der verstärkte Feuerball räumt den Goldtaler weg", factions: FG, put: at(-3, 3, { meter: 40 }), cues: [command(0, 0, SPECIAL_V2, { hb: true, ha: true }), command(0, 1, SPECIAL)], ms: 1500,
    check: r => { assert.equal(hp(r, 1), GK.hp - 12); assert.equal(hp(r, 0), GK.hp); } }),
  gk({ id: "gk-f-gift", family: "flammen", title: "Die Giftwolke wirft um, danach steht der Gegner benebelt", factions: FG, put: at(0, 2.5), cues: [command(0, 0, SPECIAL, RIGHT)], ms: 3000,
    check: r => {
      const steps = series(r, 1);
      assert.equal(hp(r, 1), GK.hp - 4); assert.ok(steps.some(me => me.stun === "down"), "liegt"); assert.equal(eventsOf(r, "dazed", 1).length, 1);
      const up = steps.findIndex(me => me.act === "getup"), dazed = steps.findIndex((me, i) => i > up && me.stun === "hit");
      assert.ok(up > 0 && dazed > up, "erst auf, dann benebelt"); assert.equal(steps.filter((me, i) => i > up && me.stun === "hit").length, 13, "650 ms"); assert.equal(final(r, 1).stun, "");
    } }),
  gk({ id: "gk-f-gift-einmal", family: "flammen", title: "Wer gerade benebelt war, fällt nicht gleich noch einmal um", factions: FG, put: at(0, 2.5), cues: [command(0, 0, SPECIAL, RIGHT), command(2900, 0, SPECIAL, RIGHT)], ms: 5000,
    check: r => { assert.equal(eventsOf(r, "dazed", 1).length, 1); assert.equal(eventsOf(r, "down", 1).length, 1); assert.equal(hp(r, 1), GK.hp - 8); } }),
  gk({ id: "gk-f-gift-block", family: "flammen", title: "Die Giftwolke lässt sich blocken", factions: FG, put: at(0, 2.5), cues: [command(0, 0, SPECIAL, RIGHT), hold(0, 1, { ha: true })], ms: 2000,
    check: r => { assert.equal(hp(r, 1), GK.hp); assert.equal(eventsOf(r, "block", 1).length, 1); assert.equal(eventsOf(r, "dazed").length, 0); } }),
  gk({ id: "gk-f-gift-weit", family: "flammen", title: "Die Giftwolke verfliegt nach gut vier Metern", factions: FG, put: at(-4, 2), cues: [command(0, 0, SPECIAL, RIGHT)], ms: 2000,
    check: r => { assert.equal(hp(r, 1), GK.hp); assert.equal(r.s.game.shots.length, 0); } }),
  gk({ id: "gk-f-sprung", family: "flammen", title: "Glutsprung: Teleport hinter den Gegner, dann Treffer", factions: FS, put: at(0, 3), cues: [command(0, 0, SPECIAL, DOWN)], ms: 1000,
    check: r => { assert.equal(eventsOf(r, "teleport", 0).length, 1); assert.ok(series(r, 0).some((me, i) => me.x > series(r, 1)[i].x)); assert.equal(hp(r, 1), GK.hp - 9); } }),
  gk({ id: "gk-f-puls", family: "flammen", title: "Der Sonnenpuls wirft auch einen Gegner im Rücken weg", factions: FG, put: at(0, -1.2, { act: "", face: 1 }, { face: 1 }), cues: [command(0, 0, SPECIAL, LEFT)], ms: 1200,
    check: r => assert.ok(actsOf(r, 0).length > 0) }),
  gk({ id: "gk-f-haken", family: "flammen", title: "Der Flammenhaken holt einen Springer herunter und landet", factions: FS, put: at(0, 1.6), cues: [command(0, 1, GK_CMD.jump, LEFT), command(150, 0, SPECIAL_V2, { ...UP, hb: true })], ms: 1500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fHaken", "land"]); assert.equal(hp(r, 1), GK.hp - 11); } }),
  gk({ id: "gk-f-schnuppe", family: "flammen", title: "Sternschnuppe aus dem Sprung", factions: FG, put: at(-1, 1.2), cues: [command(0, 0, GK_CMD.jump), command(250, 0, SPECIAL_V2, { hb: true })], ms: 1300,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fDive", "land"]); assert.equal(hp(r, 1), GK.hp - 9); } }),
  gk({ id: "gk-f-wurf", family: "flammen", title: "Glutwurf: Griff, dann stößt die Explosion den Gegner nach vorn weg", factions: FG, put: at(0, 1), cues: [command(0, 0, THROW)], ms: 1200,
    check: r => { assert.equal(eventsOf(r, "throw", 1).length, 1); assert.equal(hp(r, 1), GK.hp - 12); assert.ok(final(r, 1).x > 2.5); } }),
  gk({ id: "gk-f-super", family: "flammen", title: "Umarmung der Hölle: gepackt, zu Boden geschlagen, hinausgeschleudert", factions: FG, put: at(0, 2, { meter: 100 }), cues: [command(0, 0, SUPER)], ms: 4800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fSuper", "fUlti"]); assert.equal(most(r, 1, "combo"), 5); assert.equal(hp(r, 1), 100 - ULTI_DAMAGE.flammen); assert.ok(most(r, 1, "y") > 1.8); } }),
  gk({ id: "gk-f-meteor", family: "flammen", title: "Meteorschlag: in der Luft runter + Spezial, dann schlagen beide Fäuste auf", factions: FG, put: at(0, 1.6), cues: [command(0, 0, GK_CMD.jump), command(200, 0, SPECIAL_V2, DOWN)], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fMeteor"]); assert.equal(hp(r, 1), GK.hp - 12); assert.ok(final(r, 0).meter > 0); } }),
  gk({ id: "gk-f-schritte", family: "flammen", title: "Vorstoß und Ausweichen", factions: FG, put: at(0, 5), cues: [command(0, 0, DASH, RIGHT), command(700, 0, DASH, LEFT)], ms: 1400,
    check: r => assert.deepEqual(actsOf(r, 0), ["fDash", "fEvade"]) }),
  gk({ id: "gk-f-fatality", family: "finish", title: "Flammenteufel: zurück, vor, zurück + Tritt (Brennender Luftkuss)", factions: FG, put: decider(),
    cues: [tapA(0, 0), hold(1800, 0, LEFT), hold(2600, 0, NEUTRAL), hold(2700, 0, LEFT), hold(2800, 0, NEUTRAL), hold(2900, 0, RIGHT), hold(3000, 0, NEUTRAL), hold(3100, 0, LEFT), hold(3200, 0, NEUTRAL), tapB(3300, 0)], ms: 11000,
    check: r => { assert.equal(r.s.game.fatality, "luftkuss"); assert.equal(eventsOf(r, "fatality", 0).length, 1); assert.equal(eventsOf(r, "win", 0)[0].at - eventsOf(r, "fatality", 0)[0].at, 6800); } })
];

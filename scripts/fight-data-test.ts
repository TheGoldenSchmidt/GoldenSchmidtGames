/**
 * Data checks of both fighting games (`fightDataProblems` in shared/matches/combat/catalog.ts): frame
 * windows inside their move, finite values, radii, angles, chains and slots that lead to existing moves,
 * link hits after their openers, items, fatalities, and the common move schema. Each check must also find
 * a planted fault. Then the contact markers the animations use (gaps listed for K11).
 */
import assert from "node:assert/strict";
import { clips } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { moves as fightMotion, items } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";
import { FIGHT_TABLES, contactGaps, fightDataProblems, goldenKombatMoves, schulterkampfMoves, type FightTables } from "../shared/matches/combat/catalog";
import { MOVES as GK_MOVES } from "../shared/matches/goldenKombat";
import { MOVES as SK_MOVES } from "../shared/matches/schulterkampf";

assert.deepEqual(fightDataProblems(), [], "Kampfdaten fehlerhaft");

// Each check finds its fault: one planted change per row.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const planted: [string, (t: Loose) => void, RegExp][] = [
  ["Fenster nach Zugende", t => { t.sk.MOVES.jab1.hits[0].to = 400; }, /Schulterkampf jab1 Treffer 0: Fenster/],
  ["Kette ins Leere", t => { t.sk.MOVES.jab1.chain = "jab9"; }, /Schulterkampf jab1 → jab9/],
  ["Kettenfenster", t => { t.sk.MOVES.jab2.chainFrom = 300; }, /Schulterkampf jab2: Kettenfenster/],
  ["Winkel", t => { t.sk.MOVES.up.hits[0].angle = 270; }, /Schulterkampf up Treffer 0: Winkel/],
  ["Unverwundbarkeit", t => { t.sk.MOVES.roll.inv = [300, 50]; }, /Schulterkampf roll Unverwundbarkeit/],
  ["nicht endlich", t => { t.sk.SK.gravity = NaN; }, /SK\.gravity ist nicht endlich/],
  ["Gegenstand ohne Namen", t => { delete t.sk.ITEM_NAMES.potion; }, /Gegenstände: Namen/],
  ["neues Feld", t => { t.sk.MOVES.jab3.armor = 1; }, /jab3: Feld armor fehlt im gemeinsamen Schema/],
  ["Zug ohne Trefferklasse", t => { delete t.sk.MOVES.jab3.weight; }, /Schulterkampf jab3: Trefferklasse/],
  ["unbekannte Trefferklasse", t => { t.sk.SHOTS.bullet.weight = "mega"; }, /Schulterkampf Geschoss bullet: Trefferklasse/],
  ["Radius", t => { t.gk.MOVES.gS1.hits[0].r = 0; }, /Golden Kombat gS1 Treffer 0: Radius/],
  ["Schaden", t => { t.gk.MOVES.sT1.hits[0].dmg = 0; }, /Golden Kombat sT1 Treffer 0: Schaden/],
  ["Folgetreffer überlappt", t => { const { hits } = t.gk.MOVES.gSuper; hits.push({ ...hits[0], from: 250, link: true }); }, /gSuper Treffer 1: Folgetreffer beginnt/],
  ["Folgetreffer ohne Eröffner", t => { t.gk.MOVES.sSuper.hits[0].link = true; }, /sSuper Treffer 0: Folgetreffer braucht/],
  ["Ulti ohne Auslöser", t => { delete t.gk.MOVES.fSuper.hits[0].seize; }, /nicht erreichbar: fUlti/],
  ["Ulti mit vertauschten Schlägen", t => { t.gk.MOVES.gUlti.hits[1].from = 700; }, /gUlti: Schläge der Ulti/],
  ["Ulti ohne Abschluss", t => { delete t.gk.MOVES.sUlti.hits.at(-1).launch; }, /sUlti: Schläge der Ulti/],
  ["Eingabe ohne Zug", t => { t.gk.ACT.schatten.S1 = "sX"; }, /schatten S1 → sX: Zug fehlt/],
  ["Zug nicht erreichbar", t => { t.gk.MOVES.gExtra = { ms: 100 }; }, /nicht erreichbar: gExtra/],
  ["Kettenende mit Fortsetzung", t => { t.gk.MOVES.gK3.next = { a: "gS1", from: 100 }; }, /gK3: Kettenende ohne Fortsetzung/],
  ["Kettenende fehlt in der Zugliste", t => { t.gk.MOVES.sS3.name = "Nebelstoß"; }, /Nebelstoß fehlt in der Zugliste/],
  ["Geschoss", t => { t.gk.MOVES.gTaler.shot = { at: 260, kind: "stein" }; }, /gTaler: Geschoss stein fehlt/],
  ["Schlag von oben landet zu spät", t => { t.gk.MOVES.gMeteor.slam = [3.2, 600]; }, /gMeteor: Schlag von oben landet/],
  ["Fatality", t => { t.gk.FATALITIES.garde[0].seq = [1]; }, /garde: Fatality statue/],
  ["Fatality mit gleicher Eingabe", t => { t.gk.FATALITIES.garde[1].seq = [...t.gk.FATALITIES.garde[0].seq]; }, /garde: Fatality fehlt oder doppelte Eingabe/]
];
for (const [what, plant, expected] of planted) {
  const tables = structuredClone(FIGHT_TABLES) as FightTables;
  plant(tables);
  const found = fightDataProblems(tables);
  assert.ok(found.some(p => expected.test(p)), `${what}: nicht erkannt (${found.join("; ") || "keine Meldung"})`);
}

// The common schema keeps every move and its follow-ups.
const sk = schulterkampfMoves(), gk = goldenKombatMoves();
assert.deepEqual(Object.keys(sk), Object.keys(SK_MOVES));
assert.deepEqual(Object.keys(gk), Object.keys(GK_MOVES));
assert.deepEqual(sk.jab1.next, { a: "jab2", from: 125 });
assert.deepEqual(gk.gS1.next, { a: "gS2", b: "gT2", from: 110 });
assert.deepEqual(gk.gSturz.rise, { at: 110, vy: 10 });
assert.deepEqual(gk.sMond.slam, { vx: 2.4, lands: 400 });
assert.deepEqual(gk.gK3.step, { from: 40, to: 200, vx: 2 });

// Contact markers: web view and Unity put the hit pose on the same mark (FightMotion.json).
const gaps = contactGaps(fightMotion.map(m => ({ ...m, ...clips.find(c => c.id === m.clip) })));
assert.deepEqual(gaps.problems, [], "ungültige Kontaktmarken");
// The web renderer still uses the original item animations. Unity samples explicit weapon excerpts.
const unity = contactGaps([
  ...fightMotion.map(m => ({ ...m, ...clips.find(c => c.id === m.clip) })),
  ...items.filter(m => m.frames && m.contact != null).map(m => ({ act: m.act, start: m.first! / m.frames!, peak: m.contact! / m.frames! }))
]);
assert.deepEqual(unity.problems, [], "ungültige Waffenmarken");
assert.deepEqual(unity.schulterkampf, [], "Kontaktmarken in Unity");
assert.deepEqual(gaps.schulterkampf, ["sword1", "sword2", "sword3", "swordUp", "swordDash", "swordAir", "swordAirDown"], "Lückenliste Schulterkampf geändert: Marken ergänzen oder Liste nachführen");

console.log(`Kampfdaten erfolgreich: ${Object.keys(sk).length} Schulterkampf- und ${Object.keys(gk).length} Golden-Kombat-Züge im gemeinsamen Schema (Fenster, Ketten, Folgetreffer, Belegung, Fatalitys, Zugliste); ${planted.length} eingebaute Fehler erkannt; Unity mit allen Schulterkampf-Marken. In der bisherigen Web-Zuordnung fehlen Marken für ${gaps.schulterkampf.length} Schulterkampf-Angriffe (Schwert) und alle ${gaps.goldenkombat.length} Golden-Kombat-Angriffe (K11).`);

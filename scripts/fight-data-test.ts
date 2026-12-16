/**
 * Data checks of both fighting games: frame windows inside their move, finite values, chains and slots
 * that lead to existing moves, link hits after their openers, and the contact markers the animations use
 * (gaps listed for K11).
 */
import assert from "node:assert/strict";
import { moves as fightMotion } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";
import { FACTIONS, FATALITIES, MOVE_LIST, MOVES as GK_MOVES, SHOTS as GK_SHOTS, actFor, type Move } from "../shared/matches/goldenKombat";
import { ITEM_KINDS, ITEM_NAMES, MOVES as SK_MOVES, SHOTS as SK_SHOTS, SK, type MoveDef } from "../shared/matches/schulterkampf";

const finite = (where: string, value: unknown): void => {
  if (typeof value === "number") assert.ok(Number.isFinite(value), `${where} ist nicht endlich`);
  else if (Array.isArray(value)) value.forEach((v, i) => finite(`${where}[${i}]`, v));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) finite(`${where}.${k}`, v);
};
const inside = (where: string, from: number, to: number, ms: number) =>
  assert.ok(from >= 0 && from < to && to <= ms, `${where}: Fenster ${from}–${to} ms liegt nicht in 0–${ms} ms`);

// Super Schulterkampf: Fenster, Ketten, Schritte, Unverwundbarkeit, Geschosse, Gegenstände.
{
  finite("SK", SK); finite("SK.MOVES", SK_MOVES); finite("SK.SHOTS", SK_SHOTS);
  for (const [act, def] of Object.entries(SK_MOVES) as [string, MoveDef][]) {
    assert.ok(def.ms > 0, `${act}: Dauer`);
    def.hits?.forEach((h, i) => { inside(`${act} Treffer ${i}`, h.from, h.to, def.ms); assert.ok(h.r > 0 && h.dmg >= 0, `${act} Treffer ${i}: Radius und Schaden`); });
    if (def.chain) { assert.ok(def.chain in SK_MOVES, `${act} → ${def.chain}`); assert.ok(def.chainFrom! < def.ms, `${act}: Kettenfenster`); }
    if (def.step) inside(`${act} Schritt`, def.step.from, def.step.to, def.ms);
    if (def.inv) inside(`${act} Unverwundbarkeit`, def.inv[0], def.inv[1], def.ms);
  }
  assert.deepEqual([...ITEM_KINDS].sort(), Object.keys(ITEM_NAMES).sort(), "jeder Gegenstand hat einen Namen");
}

// Golden Kombat: Fenster, Ketten, Belegung beider Fraktionen, Fatalitys, Ketten-Namen in der Zugliste.
{
  finite("GK.MOVES", GK_MOVES); finite("GK.SHOTS", GK_SHOTS);
  const slots = ["S1", "T1", "FS", "FT", "BS", "BT", "DS", "DT", "JS", "JT", "Throw", "Shot", "Down", "Back", "Super"] as const;
  const reachable = new Set<string>(["land", "getup", "breaker", "fatality", "gKonter"]);
  for (const faction of FACTIONS) for (const slot of slots) {
    const act = actFor(faction, slot as Parameters<typeof actFor>[1]);
    assert.ok(act && act in GK_MOVES, `${faction} ${slot} → ${act}`);
    reachable.add(act);
  }
  const names = new Set(FACTIONS.flatMap(f => MOVE_LIST[f].strings.map(e => e.name)));
  for (const [act, def] of Object.entries(GK_MOVES) as [string, Move][]) {
    assert.ok(def.ms > 0, `${act}: Dauer`);
    def.hits?.forEach((h, i) => {
      inside(`${act} Treffer ${i}`, h.from, h.to, def.ms);
      assert.ok(h.r > 0 && h.dmg > 0, `${act} Treffer ${i}: Radius und Schaden`);
      if (h.link) {
        assert.ok(def.hits!.slice(0, i).some(x => !x.link), `${act} Treffer ${i}: Folgetreffer braucht einen Eröffner`);
        // Treffer zählen erst nach dem Sammeln eines Teilschritts: ein überlappender Folgetreffer käme einen Teilschritt zu spät.
        assert.ok(def.hits!.slice(0, i).every(x => x.to <= h.from), `${act} Treffer ${i}: Folgetreffer beginnt vor dem Ende eines früheren Fensters`);
      }
    });
    for (const next of [def.next?.a, def.next?.b]) if (next) { assert.ok(next in GK_MOVES, `${act} → ${next}`); reachable.add(next); }
    if (def.next) assert.ok(def.next.from < def.ms, `${act}: Kettenfenster`);
    if (def.step) inside(`${act} Schritt`, def.step[0], def.step[1], def.ms);
    if (def.inv) inside(`${act} Unverwundbarkeit`, def.inv[0], def.inv[1], def.ms);
    if (def.shot) assert.ok(def.shot.at < def.ms && def.shot.kind in GK_SHOTS, `${act}: Geschoss`);
    if (def.name) { assert.ok(!def.next, `${act}: Kettenende ohne Fortsetzung`); assert.ok(names.has(def.name), `${def.name} fehlt in der Zugliste`); }
  }
  const orphans = Object.keys(GK_MOVES).filter(act => !reachable.has(act));
  assert.deepEqual(orphans, [], "jeder Zug ist erreichbar");
  for (const faction of FACTIONS) {
    const f = FATALITIES[faction];
    assert.ok(f.seq.length >= 3 && f.min < f.max, `${faction}: Fatality`);
  }
}

// Kontaktmarken: Web-Ansicht und Unity setzen die Trefferpose auf dieselbe Marke (FightMotion.json).
const marked = new Set(fightMotion.map(m => m.act));
const unit = (v: number | undefined) => v === undefined || (v >= 0 && v <= 1);
for (const m of fightMotion as { act: string; peak?: number; start?: number }[]) assert.ok(m.act in SK_MOVES && unit(m.peak) && unit(m.start), `Marke ${m.act}`);
const skGap = Object.entries(SK_MOVES).filter(([act, def]) => def.hits && !marked.has(act)).map(([act]) => act);
// Bekannte Lücke (K11): die Schwertangriffe zeigen ihre Trefferpose ohne eigene Marke.
assert.deepEqual(skGap, ["sword1", "sword2", "sword3", "swordUp", "swordDash", "swordAir", "swordAirDown"], "Lückenliste Schulterkampf geändert: Marken ergänzen oder Liste nachführen");
// Golden Kombat hat noch keine Kontaktmarken: alle Angriffe sind Lücke für K11.
const gkGap = Object.entries(GK_MOVES).filter(([, def]) => (def as Move).hits).map(([act]) => act);

console.log(`Kampfdaten erfolgreich: ${Object.keys(SK_MOVES).length} Schulterkampf- und ${Object.keys(GK_MOVES).length} Golden-Kombat-Züge (Fenster, Ketten, Belegung, Fatalitys, Zugliste); Kontaktmarken fehlen für ${skGap.length} Schulterkampf-Angriffe (Schwert) und alle ${gkGap.length} Golden-Kombat-Angriffe (K11).`);

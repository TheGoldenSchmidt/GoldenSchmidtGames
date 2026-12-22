/**
 * Hit feedback of Super Schulterkampf (K06) and Golden Kombat (K11): every contact event names attacker, move, contact point and
 * strength class, the classes follow the move data and launches, and the feedback table stays in its
 * bounds. The rules never read the table; the golden digests prove that the matches did not change.
 *
 * Run: npx tsx scripts/fight-feedback-test.ts
 */
import assert from "node:assert/strict";
import { HIT_CLASSES, HIT_FEEL, contactPoint } from "../shared/matches/combat/feedback";
import { SK } from "../shared/matches/schulterkampf";
import { runScenario, type Run } from "./fight-scenarios/runner";
import { SCHULTERKAMPF_SCENARIOS } from "./fight-scenarios/schulterkampf";
import { GOLDEN_KOMBAT_SCENARIOS } from "./fight-scenarios/goldenKombat";
import { eventsOf } from "./fight-scenarios/helpers";

const run = (id: string) => {
  const sc = SCHULTERKAMPF_SCENARIOS.find(s => s.id === id);
  assert.ok(sc, `Szenario ${id} fehlt`);
  return runScenario(sc);
};
/** The one contact event of `kind` on fighter `target`, with its details. */
function contact(r: Run, kind: string, target: number) {
  const list = eventsOf(r, kind, target);
  assert.equal(list.length, 1, `${kind} auf Spieler ${target}: ${list.length} Ereignisse`);
  const e = list[0];
  assert.ok(e.hit, `${kind} ohne Trefferdetails`);
  assert.deepEqual(e.ids, [r.ids[target]], "Ziel bleibt allein in ids (nur das getroffene Handy vibriert)");
  return e.hit;
}
/** Inside the target's body box at the time of the contact (it has not moved yet within the sub-step). */
const nearBody = (hit: { x: number; y: number }, r: Run, target: number) => {
  assert.ok(hit.y >= -.01 && hit.y <= SK.height + .01, `Kontakthöhe ${hit.y}`);
  assert.ok(Number.isFinite(hit.x) && Math.abs(hit.x) < 20, `Kontakt x ${hit.x}`);
  assert.ok(r.ids[target]);
};

// Jab: light, by the attacker, where its circle (centre 0.7 m ahead) meets the target's body box.
{
  const r = run("sk-jab"), hit = contact(r, "hit", 1);
  assert.deepEqual({ by: hit.by, move: hit.move, cls: hit.cls }, { by: r.ids[0], move: "jab1", cls: "light" });
  assert.equal(hit.x, Math.round(Math.max(.9 - SK.halfW, .7) * 100) / 100, "Kontakt am Körper des Ziels");
  assert.equal(hit.y, 1.2, "Kontakt in Höhe des Trefferkreises");
}
// Chain: two light jabs, then the medium finisher.
{
  const r = run("sk-jab-kette");
  assert.deepEqual(eventsOf(r, "hit", 1).map(e => `${e.hit?.move}:${e.hit?.cls}`), ["jab1:light", "jab2:light", "jab3:medium"]);
}
// Uppercut launches: a knockback of 15 or more counts as heavy whatever the move's weight.
{
  const r = run("sk-kinnhaken"), list = [...eventsOf(r, "hit", 1), ...eventsOf(r, "bighit", 1)];
  assert.equal(list.length, 1);
  assert.equal(list[0].hit?.cls, list[0].kind === "bighit" ? "heavy" : "medium");
}
// Caught contacts: block, parry, broken shield name the attacker too.
{
  const r = run("sk-block"), hit = contact(r, "block", 1);
  assert.deepEqual({ by: hit.by, cls: hit.cls }, { by: r.ids[0], cls: "block" });
  nearBody(hit, r, 1);
}
{
  const r = run("sk-parade"), list = eventsOf(r, "block", 1);
  assert.equal(list.length, 1);
  assert.equal(list[0].hit?.cls, "parry");
}
{
  const r = run("sk-schildbruch"), hit = contact(r, "break", 1);
  assert.equal(hit.cls, "break");
}
// Projectiles name their kind; the bomb blast is heavy.
{
  const r = run("sk-bombe"), list = [...eventsOf(r, "hit", 1), ...eventsOf(r, "bighit", 1)];
  assert.ok(list.length >= 1);
  assert.ok(list.every(e => e.hit?.move === "bomb" && e.hit.cls === "heavy" && e.hit.by === r.ids[0]), JSON.stringify(list.map(e => e.hit)));
}
{
  const r = run("sk-zauberstab"), list = [...eventsOf(r, "hit", 1), ...eventsOf(r, "bighit", 1)];
  assert.equal(list.length, 1);
  assert.deepEqual({ move: list[0].hit?.move, cls: list[0].hit?.cls }, { move: "fireball", cls: "medium" });
}
// A trade: both hits in one sub-step, each names its own attacker.
{
  const r = run("sk-trade-spiegel"), a = contact(r, "hit", 1), b = contact(r, "hit", 0);
  assert.deepEqual([a.by, b.by], [r.ids[0], r.ids[1]]);
}

// Contact point: nearest point of the box, rounded to cm.
assert.deepEqual(contactPoint(2, 1, { x0: 0, x1: 1, y0: 0, y1: 2 }), { x: 1, y: 1 });
assert.deepEqual(contactPoint(.5, 3, { x0: 0, x1: 1, y0: 0, y1: 2 }), { x: .5, y: 2 });
assert.deepEqual(contactPoint(.123456, .5, { x0: 0, x1: 1, y0: 0, y1: 2 }), { x: .12, y: .5 });

// Duel contacts use the same presentation table, even when damage is scaled during a combo.
const seen = new Set<string>();
for (const sc of GOLDEN_KOMBAT_SCENARIOS) {
  const { events, ids } = runScenario(sc);
  for (const e of events) {
    if (!["hit", "bighit", "throw", "block", "parry", "breaker", "finished"].includes(e.kind)) continue;
    assert.ok(e.hit, sc.id + ": " + e.kind);
    const { by, x, y, cls, move } = e.hit;
    assert.ok(ids.includes(by) && move && Object.hasOwn(HIT_FEEL, cls));
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && y >= 0);
    assert.equal(+x.toFixed(2), x);
    assert.equal(+y.toFixed(2), y);
    if (e.kind === "hit" || e.kind === "bighit") assert.ok(!e.ids.includes(by));
    seen.add([e.kind, move, cls].join("/"));
  }
}
for (const entry of ["hit/gS1/light", "hit/gT2/medium", "hit/gDT/heavy", "block/gDT/block",
  "throw/gThrow/heavy", "breaker/breaker/break", "hit/taler/medium", "parry/klinge/parry",
  "hit/gKonter/heavy", "finished/gS1/heavy"]) assert.ok(seen.has(entry), entry);

// Feedback table: every class, pose stop 40–90 ms, a camera impulse only for heavy hits.
assert.deepEqual(Object.keys(HIT_FEEL).sort(), [...HIT_CLASSES].sort());
for (const c of HIT_CLASSES) {
  const f = HIT_FEEL[c];
  assert.ok(f.stop >= 40 && f.stop <= 90, `${c}: Trefferstopp ${f.stop} ms`);
  assert.ok(Number.isInteger(f.sparks) && f.sparks > 0, `${c}: Funken`);
  assert.equal(f.shake > 0, c === "heavy", `${c}: Kamera-Impuls nur bei schweren Treffern`);
}
assert.ok(HIT_FEEL.light.stop < HIT_FEEL.medium.stop && HIT_FEEL.medium.stop < HIT_FEEL.heavy.stop, "schwerer = länger");

console.log("Trefferrückmeldung erfolgreich: Ereignisse nennen Angreifer, Zug, Kontaktpunkt und Klasse (leicht/mittel/schwer, Block, Parade, Schildbruch), Wurf und Geschosse, Gleichzeitigkeit, Klassentabelle.");

/**
 * Shared building blocks of both fighting games (shared/matches/combat) and the transition tables
 * „Wann eine Eingabe greift“ in docs/minigames/kampfanimationen.md: every row names at least one
 * existing scenario of its game, and every scenario of the family „eingabe“ is named there.
 * The same building blocks in C# (Runtime/Common/CombatKit.cs) are compared on a grid by the parity
 * programs (scripts/unity-fight-trace.ts → scripts/unity-fight-sim-test).
 * Run: npx tsx scripts/fight-combat-test.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { byId, inWindow } from "../shared/matches/combat/contact";
import { AIM_MEMORY, PRESS_MAX, TAP_GAP, TAP_HOLD, aimAtTap, clearSideTap, duelDir, freshPresses, newAim, newSideTap, platformDir, platformHigh, queuePress, trackAim, trackSideTap } from "../shared/matches/combat/input";
import { GOLDEN_KOMBAT_SCENARIOS } from "./fight-scenarios/goldenKombat";
import type { Scenario } from "./fight-scenarios/runner";
import { SCHULTERKAMPF_SCENARIOS } from "./fight-scenarios/schulterkampf";

// ---- Profile „Plattform“ (Super Schulterkampf): y points down as on the devices.
// Below 0.35 deflection neutral, otherwise the dominant axis (a tie counts as up or down).
const platform: [number, number, number][] = [
  [0, 0, 0], [.24, -.24, 0], [-.24, .24, 0], [.34, 0, 0],
  [.35, 0, 1], [-.35, -.34, 1], [1, 0, 1], [-1, 0, 1],
  [0, -.51, 2], [.6, -.6, 2], [0, -1, 2],
  [0, .51, 3], [-.6, .6, 3], [0, 1, 3],
  [.7, -.6, 1], [-.7, .6, 1],
  // A short push straight up or down is up or down, never side (it would turn the fighter).
  [0, -.36, 2], [0, -.45, 2], [0, .45, 3]
];
for (const [x, y, dir] of platform) assert.equal(platformDir(x, y), dir, `platformDir(${x}, ${y})`);
// The upward diagonal (high kick): 35°–55° above the horizontal from 0.5 deflection; drifting up while running is not.
const high: [number, number, boolean][] = [
  [.7, -.7, true], [-.7, -.7, true], [.6, -.6, true], [.82, -.58, true], [.58, -.82, true],
  [.866, -.5, false], [.82, -.57, false], [.57, -.82, false], [.3, -.3, false], [.7, .7, false], [1, 0, false], [0, -1, false]
];
for (const [x, y, on] of high) assert.equal(platformHigh(x, y), on, `platformHigh(${x}, ${y})`);

// ---- Profile „Duell“ (Golden Kombat): relative to the facing, a light touch up to 0.5 is neutral.
const duel: [number, number, 1 | -1, number][] = [
  [0, 0, 1, 0], [.5, 0, 1, 0], [0, .5, 1, 0], [0, -.5, 1, 0],
  [.51, 0, 1, 1], [.51, 0, -1, 2], [-.51, 0, 1, 2], [-.51, 0, -1, 1],
  [0, .51, 1, 3], [0, -.51, -1, 4],
  // Diagonals: the vertical axis wins a tie.
  [.7, .7, 1, 3], [.7, -.7, -1, 4], [.71, .7, 1, 1], [-.71, -.7, 1, 2]
];
for (const [x, y, face, dir] of duel) assert.equal(duelDir(x, y, face), dir, `duelDir(${x}, ${y}, ${face})`);

// Direction memory: a tap without direction carries one let go at most AIM_MEMORY ms before; a light touch counts as let go.
{
  const aim = newAim(), at = (x: number, y: number, t: number) => { trackAim(aim, x, y, t); return aimAtTap(aim, x, y, t); };
  assert.deepEqual(at(0, 0, 0), { x: 0, y: 0 }, "ohne vorherige Richtung neutral");
  trackAim(aim, 1, 0, 10); trackAim(aim, 0, 0, 40);
  assert.deepEqual(at(0, 0, 40 + AIM_MEMORY), { x: 1, y: 0 }, "losgelassen, noch im Gedächtnis");
  assert.deepEqual(at(0, 0, 41 + AIM_MEMORY), { x: 0, y: 0 }, "zu lange her");
  trackAim(aim, .7, .7, 200);
  assert.deepEqual(at(.3, .2, 230), { x: .7, y: .7 }, "leichte Berührung zählt als losgelassen");
  assert.deepEqual(at(-1, 0, 240), { x: -1, y: 0 }, "eine gehaltene Richtung gilt selbst");
}

// Double tap: two short taps to the same side; the second counts the moment it starts.
{
  const run = (rows: [number, number, number][], button = -1) => {
    const tap = newSideTap();
    return rows.map(([x, y, t], i) => { if (i === button) clearSideTap(tap); return trackSideTap(tap, x, y, t); });
  };
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [1, 0, 200]]), [0, 0, 1], "zweimal rechts");
  assert.deepEqual(run([[-1, 0, 0], [0, 0, TAP_HOLD], [-1, 0, TAP_HOLD + TAP_GAP]]), [0, 0, -1], "genau an beiden Grenzen");
  assert.deepEqual(run([[1, 0, 0], [0, 0, TAP_HOLD + 1], [1, 0, 300]]), [0, 0, 0], "erster Tipp zu lang: gelaufen");
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [1, 0, 81 + TAP_GAP]]), [0, 0, 0], "zweiter Tipp zu spät");
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [-1, 0, 150]]), [0, 0, 0], "andere Seite");
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [0, 1, 120], [0, 0, 160], [1, 0, 200]]), [0, 0, 0, 0, 0], "runter dazwischen");
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [1, 0, 160], [0, 0, 220], [1, 0, 300], [0, 0, 360], [1, 0, 440]]), [0, 0, 1, 0, 0, 0, 1], "vier Tipps sind zwei Schritte");
  assert.deepEqual(run([[.6, 0, 0], [.45, 0, 20], [.6, 0, 40], [.36, 0, 60], [.6, 0, 80]]), [0, 0, 0, 0, 0], "Zittern an der Schwelle ist ein Tipp");
  assert.deepEqual(run([[1, 0, 0], [.2, 0, 60], [1, 0, 120]]), [0, 0, 1], "Daumen schiebt zurück, ohne abzuheben");
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [1, 0, 200]], 2), [0, 0, 0], "Taste dazwischen");
  assert.deepEqual(run([[1, 0, 0], [0, 0, 80], [1, 0, 200]], 1), [0, 0, 0], "Taste während des ersten Tipps");
}

// ---- Press buffer: at most PRESS_MAX wait, a press expires after `buffer` ms.
const queue: { k: string; at: number }[] = [];
for (let i = 0; i < PRESS_MAX; i++) assert.equal(queuePress(queue, { k: `t${i}`, at: i * 10 }), true);
assert.equal(queuePress(queue, { k: "zu viel", at: 30 }), false, "die vierte Taste wird ignoriert");
assert.deepEqual(queue.map(q => q.k), ["t0", "t1", "t2"]);
assert.deepEqual(freshPresses(queue, 200, 200).map(q => q.k), ["t0", "t1", "t2"], "genau 200 ms alt wartet noch");
assert.deepEqual(freshPresses(queue, 210, 200).map(q => q.k), ["t1", "t2"], "älter als 200 ms verfällt");
assert.equal(queue.length, PRESS_MAX, "freshPresses lässt die Liste unverändert");

// ---- Half-open frame windows and the order by id (ordinal, never by joining order).
assert.deepEqual([99, 100, 174, 175].map(t => inWindow(t, 100, 175)), [false, true, true, false]);
const order = (ids: string[]) => byId(ids.map(id => ({ id }))).map(o => o.id);
assert.deepEqual(order(["p2", "p10", "p1"]), ["p1", "p10", "p2"]);
assert.deepEqual(order(["b", "B", "a", "A", "_", "0"]), ["0", "A", "B", "_", "a", "b"]);
assert.deepEqual(order(["z", "Ä", "ä"]), ["z", "Ä", "ä"]);
const list = [{ id: "b" }, { id: "a" }];
assert.notEqual(byId(list), list); assert.deepEqual(list.map(o => o.id), ["b", "a"], "byId sortiert eine Kopie");

// ---- Transition tables in the documentation.
const doc = readFileSync(new URL("../docs/minigames/kampfanimationen.md", import.meta.url), "utf8");
const section = doc.split(/^## /m).find(part => part.startsWith("Wann eine Eingabe greift\n"));
assert.ok(section, "Abschnitt „Wann eine Eingabe greift“ fehlt in docs/minigames/kampfanimationen.md");
const HEADER = "| Zustand | Taste | Ergebnis | Belege |";
const tables: [string, Scenario[]][] = [["Super Schulterkampf", SCHULTERKAMPF_SCENARIOS], ["Golden Kombat", GOLDEN_KOMBAT_SCENARIOS]];
let rows = 0;
for (const [game, scenarios] of tables) {
  const part: string | undefined = section.split(/^### /m).find(p => p.startsWith(`${game}\n`));
  assert.ok(part, `Tabelle „${game}“ fehlt`);
  const lines: string[] = part.split("\n").filter((l: string) => l.startsWith("|"));
  assert.equal(lines[0], HEADER, `${game}: Tabellenkopf`);
  const known = new Set(scenarios.map(sc => sc.id)), named = new Set<string>();
  // Ids named anywhere in the part (also in the sentence above the table) must exist.
  for (const [, id] of part.matchAll(/`((?:sk|gk)-[a-z0-9-]+)`/g)) {
    assert.ok(known.has(id), `${game}: Beleg \`${id}\` ist kein Szenario dieses Spiels`);
    named.add(id);
  }
  for (const line of lines.slice(2)) {
    const cells: string[] = line.split("|").slice(1, -1).map((c: string) => c.trim());
    assert.equal(cells.length, 4, `${game}: Zeile mit ${cells.length} Spalten: ${line}`);
    assert.ok(/`(?:sk|gk)-[a-z0-9-]+`/.test(cells[3]), `${game}: Zeile ohne Beleg: ${line}`);
    rows++;
  }
  const missing = scenarios.filter(sc => sc.family === "eingabe" && !named.has(sc.id)).map(sc => sc.id);
  assert.deepEqual(missing, [], `${game}: Szenarien der Familie „eingabe“ ohne Tabellenzeile`);
}

console.log(`Kampfbausteine erfolgreich: ${platform.length + high.length + duel.length} Stickrichtungen, Puffer (${PRESS_MAX} Tasten, 200 ms), Fenster und Reihenfolge; ${rows} Tabellenzeilen „Wann eine Eingabe greift“ mit gültigen Belegen.`);

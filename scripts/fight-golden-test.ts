/**
 * Fight scenarios of both fighting games: every scenario's semantic check, the same end state with the
 * player list in another order (the rules process fighters by id, never by join order), then the golden
 * digest of its whole run against scripts/fight-scenarios/digests.json. A changed digest means changed
 * rules or data: renew the fixture only on purpose and mark the pull request as „Regeländerung“.
 *
 * Run: npx tsx scripts/fight-golden-test.ts            (check)
 *      npx tsx scripts/fight-golden-test.ts --update   (rewrite the fixture after an intended rule change)
 *      npx tsx scripts/fight-golden-test.ts --only sk-jab
 */
import { readFileSync, writeFileSync } from "node:fs";
import { GOLDEN_KOMBAT_SCENARIOS } from "./fight-scenarios/goldenKombat";
import { digestOf, fingerprint, runScenario, type Digest, type Scenario } from "./fight-scenarios/runner";
import { SCHULTERKAMPF_SCENARIOS } from "./fight-scenarios/schulterkampf";

const FIXTURE = new URL("./fight-scenarios/digests.json", import.meta.url);
const update = process.argv.includes("--update");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : undefined;

export const FIGHT_SCENARIOS: Scenario[] = [...SCHULTERKAMPF_SCENARIOS, ...GOLDEN_KOMBAT_SCENARIOS];

interface Fixture { format: 1; scenarios: Record<string, Digest> }
const ids = FIGHT_SCENARIOS.map(sc => sc.id);
const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
if (twice.length) throw new Error(`Szenario-IDs doppelt: ${twice.join(", ")}`);

const stored: Fixture = (() => {
  try { return JSON.parse(readFileSync(FIXTURE, "utf8")) as Fixture; }
  catch { return { format: 1, scenarios: {} }; }
})();
const fresh: Record<string, Digest> = {}, failures: string[] = [], changed: string[] = [];
for (const sc of FIGHT_SCENARIOS) {
  if (only && sc.id !== only) continue;
  const { digest, run } = digestOf(sc);
  fresh[sc.id] = digest;
  try { sc.check(run); }
  catch (e) { failures.push(`${sc.id} (${sc.title}): ${(e as Error).message.split("\n")[0]}`); }
  // Permutation: reversed, and with three or more players also rotated.
  const orders: ((ids: string[]) => string[])[] = [ids => [...ids].reverse(), ...run.ids.length > 2 ? [(ids: string[]) => [...ids.slice(1), ids[0]]] : []];
  for (const order of orders) if (fingerprint(runScenario(sc, undefined, order)) !== fingerprint(run)) failures.push(`${sc.id} (${sc.title}): anderes Ergebnis mit ${order(run.ids).join(", ")}`);
  const before = stored.scenarios[sc.id];
  if (!before) { changed.push(`${sc.id}: neu`); continue; }
  if (JSON.stringify(before) === JSON.stringify(digest)) continue;
  const first = digest.hashes.findIndex((h, i) => h !== before.hashes[i]);
  changed.push(`${sc.id}: ${before.steps !== digest.steps ? `${before.steps} → ${digest.steps} Schritte` : `ab Schritt ${Math.min(digest.steps, (first + 1) * digest.every)}`}`);
}
const stale = only ? [] : Object.keys(stored.scenarios).filter(id => !ids.includes(id));

if (failures.length) {
  console.error(`Kampfszenarien: ${failures.length} Prüfung(en) fehlgeschlagen:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
if (update) {
  if (only) throw new Error("--update schreibt immer alle Szenarien; ohne --only aufrufen");
  // One line per scenario keeps the diff of a rule change readable.
  writeFileSync(FIXTURE, `{"format": 1, "scenarios": {\n${ids.map(id => ` ${JSON.stringify(id)}: ${JSON.stringify(fresh[id])}`).join(",\n")}\n}}\n`);
  console.log(`Kampfszenarien: Digests neu geschrieben (${changed.length} geändert, ${stale.length} entfernt).${changed.length ? `\n  ${changed.join("\n  ")}` : ""}`);
} else if (changed.length || stale.length) {
  console.error(`Kampfszenarien: Digest weicht ab – Regeln oder Daten verhalten sich anders.\n  ${[...changed, ...stale.map(id => `${id}: nicht mehr vorhanden`)].join("\n  ")}\n` +
    "Nur bei beabsichtigter Regeländerung: npx tsx scripts/fight-golden-test.ts --update, im PR als „Regeländerung“ kennzeichnen und den passenden Unity-Build mitliefern.");
  process.exit(1);
} else {
  const count = (game: string) => FIGHT_SCENARIOS.filter(sc => (game === "gk" ? sc.game === "goldenkombat" : sc.game !== "goldenkombat") && (!only || sc.id === only)).length;
  console.log(`Kampfszenarien erfolgreich: ${count("sk")} Super Schulterkampf, ${count("gk")} Golden Kombat, Prüfungen und Digests unverändert.`);
}

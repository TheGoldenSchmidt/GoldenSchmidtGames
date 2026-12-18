/** K09 design check only. The proposed layout lives in Appendix B, never in the running game. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { duelDir, platformHigh } from "../shared/matches/combat/input";
import {
  ACT, BOT_STRINGS, FACTIONS, FATALITIES, GK_CMD, MOVES, MOVE_LIST, type Move, type Slot
} from "../shared/matches/goldenKombat";
import { dpadVector, stickVector } from "../src/matches/fightControls";

const plan = readFileSync(new URL("../docs/minigames/kampfsystem-plan.md", import.meta.url), "utf8");
const appendix = plan.slice(plan.indexOf("## Anhang B –")).split(/\r?\n/);
function table(first: string) {
  const start = appendix.findIndex(line => line.startsWith(`| ${first} |`));
  assert.ok(start >= 0, `Tabelle fehlt: ${first}`);
  const cells = (line: string) => line.slice(1, -1).split("|").map(s => s.trim());
  const width = cells(appendix[start]).length;
  const rows: string[][] = [];
  for (let i = start + 2; appendix[i]?.startsWith("|"); i++) {
    const row = cells(appendix[i]);
    assert.ok(row.length === width && row.every(Boolean), appendix[i]);
    rows.push(row);
  }
  assert.ok(rows.length, first);
  return rows;
}
function same(actual: string[], expected: string[], label: string) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), label);
}
function bind(map: Map<string, string>, key: string, value: string) {
  assert.ok(!map.has(key), `Konflikt bei ${key}: ${map.get(key)} / ${value}`);
  map.set(key, value);
}

// Keep the legacy four-way profile for specials and finishers. Only A needs eight sectors.
const cardinal = ["", "→", "←", "↓", "↑"];
const arrows = [...cardinal, "↗", "↖", "↘", "↙"];
function attackDir(x: number, y: number, face: 1 | -1) {
  const d = duelDir(x, y, face);
  if (!d || !platformHigh(x, -Math.abs(y))) return cardinal[d];
  return y < 0 ? (x * face > 0 ? "↗" : "↖") : (x * face > 0 ? "↘" : "↙");
}
// Read rows top to bottom and columns back to front in the fighter's frame.
const expected = [["↖", "↑", "↗"], ["←", "", "→"], ["↙", "↓", "↘"]];
for (const face of [1, -1] as const) {
  for (const pad of [stickVector, dpadVector]) {
    const found = new Set<string>();
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const v = pad(x, y, 1);
      const dir = attackDir(v.x, v.y, face);
      assert.equal(dir, expected[y + 1][x * face + 1], `Blick ${face}, Stick ${x}/${y}`);
      found.add(dir);
    }
    same([...found], arrows, "Acht Richtungen und Neutralstellung");
  }
  assert.equal(attackDir(.5 * face, -.5, face), "");
  assert.equal(attackDir(.8 * face, -.5, face), "→");
  assert.equal(attackDir(.7 * face, -.7, face), "↗");
  assert.equal(attackDir(.5 * face, -.8, face), "↑");
  assert.equal(duelDir(.7 * face, -.7, face), 4, "Legacy bleibt vertikal");
}

const moves: Record<string, Move> = MOVES;
const slots = table("Slot"), links = table("Von"), routes = table("Kette");
const automatic = table("Automatik").map(([act]) => act);
same(automatic, ["gKonter", "land", "getup", "breaker", "fatality"], "Ausgelöste Aktionen");
const covered = new Set(automatic);
const follow = new Map<string, string>();
const edges: string[] = [];
for (const [from, old, direction, to, window] of links) {
  const move = moves[from], next = move?.next;
  assert.ok(next && (old === "F" || old === "T"), from);
  assert.equal(next[old === "F" ? "a" : "b"], to, from);
  assert.equal(window, `${next.from}–${move.ms}`, from);
  assert.ok(next.from < move.ms && moves[to], from);
  edges.push(`${from}/${to}`);
  for (const d of arrows) {
    if (direction === "alle" || (direction === "Rest" ? d !== "→" : d === direction))
      bind(follow, `${from}/${d}A`, to);
  }
}
const expectedEdges: string[] = [];
for (const [act, { next }] of Object.entries(moves)) {
  if (!next) continue;
  for (const target of [next.a, next.b]) if (target) expectedEdges.push(`${act}/${target}`);
  for (const d of arrows) assert.ok(follow.has(`${act}/${d}A`), `Keine Fortsetzung: ${act} / ${d}A`);
}
same(edges, expectedEdges, "Alle Kettenübergänge");

const air = (slot: string) => slot === "JS" || slot === "JT";
const key = (slot: string, button: string) => (air(slot) ? "Luft/" : "Boden/") + button;
const legacy: Record<Slot, string> = {
  S1: "F", T1: "T", FS: "→F", FT: "→T", BS: "←F", BT: "←T", DS: "↓F", DT: "↓T",
  JS: "Luft F", JT: "Luft T", Shot: "Spezial", Down: "↓Spezial", Back: "←Spezial", Throw: "Wurf", Super: "Super"
};
const visited = new Set<string>();
for (const faction of FACTIONS) {
  const start = new Map<string, string>(), original = new Map<string, string>();
  same(slots.map(row => row[0]), Object.keys(ACT[faction]), faction);
  for (const [name, old, input, garde, schatten] of slots) {
    const slot = name as Slot, act = faction === "garde" ? garde : schatten;
    assert.equal(act, ACT[faction][slot], slot);
    assert.equal(old, legacy[slot], slot);
    bind(original, old, act);
    for (const token of input.split(" ")) bind(start, key(slot, token), act);
    covered.add(act);
  }
  same([...start.keys()], [
    ...arrows.flatMap(d => [`Boden/${d}A`, `Luft/${d}A`]),
    ...cardinal.map(d => `Boden/${d}S`), "Boden/X", "Boden/Super"
  ], `${faction} Startbelegung`);

  const help = MOVE_LIST[faction];
  const factionRoutes = routes.filter(row => row[3].startsWith(faction[0]));
  const botInputs = BOT_STRINGS[faction].map(bot => cardinal[bot.dir ?? 0] +
    [bot.open, ...bot.rest].map(k => k === "a" ? "F" : "T").join(" "));
  same(factionRoutes.filter(([name]) => !name.endsWith(" gemischt")).map(row => row[1]), botInputs, "Bot-Pläne");
  for (const [name, old, input, ids] of factionRoutes) {
    const previous = old.split(" "), proposed = input.split(" "), acts = ids.split(" ");
    assert.equal(previous.length, acts.length, name);
    assert.equal(proposed.length, acts.length, name);
    assert.equal(original.get(previous[0]), acts[0], old);
    assert.equal(start.get("Boden/" + proposed[0]), acts[0], input);
    for (let i = 1; i < acts.length; i++) {
      const from = acts[i - 1], to = acts[i];
      assert.ok(previous[i] === "F" || previous[i] === "T", name);
      assert.equal(moves[from].next?.[previous[i] === "F" ? "a" : "b"], to, old);
      assert.equal(follow.get(`${from}/${proposed[i]}`), to, input);
      visited.add(`${from}/${to}`);
      covered.add(to);
    }
    assert.equal(moves[acts.at(-1)!].name, name.replace(/ gemischt$/, ""), name);
  }
  for (const item of [...help.strings, ...help.specials]) {
    const old = item.input.replace(" (volle Leiste)", "").replaceAll(" · ", " ")
      .replace(/([→←↓]) /g, "$1").replaceAll("Schlag", "F").replaceAll("Tritt", "T");
    assert.ok(original.has(old) || factionRoutes.some(row => row[0] === item.name && row[1] === old), item.name);
  }
}
same([...visited], expectedEdges, "Jede Kante in einer spielbaren Folge");
same([...covered], Object.keys(moves), "Aktionsbestand");

const finish = table("Finisher");
same(finish.map(row => row[0]), FACTIONS.map(f => FATALITIES[f].name), "Finisher");
for (const f of FACTIONS) {
  const def = FATALITIES[f], seq = def.seq.map(d => cardinal[d]).join(" ");
  const [, old, input, distance] = finish.find(row => row[0] === def.name)!;
  assert.equal(old, seq + (def.button === "a" ? " F" : " T"));
  assert.equal(input, seq + (f === "garde" ? " A" : " S"));
  const limit = def.range === "nah" ? "≤ " + def.max : "≥ " + def.min;
  assert.equal(distance, limit.replace(".", ",") + " m");
}
const commands = table("Schlüssel"), wire = new Map<string, string>();
same(commands.map(row => row[0]), [...Object.keys(GK_CMD), "jump"], "Befehle");
for (const [name, old, current] of commands) {
  assert.equal(old, name === "jump" ? "–" : String(GK_CMD[name as keyof typeof GK_CMD]), name);
  if (old !== "–") bind(wire, old, name);
  if (name !== "jump" && name !== "special") assert.equal(current, old, name);
}
for (const [name, old, current] of commands) {
  assert.match(current, /^(?:[1-9]|10|11)$/);
  if (name === "jump" || name === "special") {
    assert.notEqual(current, old, name);
    bind(wire, current, name);
  }
}
console.log(`K09 konfliktfrei. ${covered.size} Aktionen, ${edges.length} Übergänge, ${routes.length} Kombowege, ${finish.length} Finisher. Beide Blickrichtungen mit Stick und Richtungstasten geprüft.`);

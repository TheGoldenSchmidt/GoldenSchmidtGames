/** K09/K10: check Appendix B against both layouts and replay the new inputs in training. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { duelDir } from "../shared/matches/combat/input";
import {
  attackDirection, V2_MOVE_LIST, METER_LIST, STEP_LIST, BOOST_MOVES, GK, shotDef, type KombatGame, type Faction, ACT, BOT_STRINGS, FACTIONS, FATALITIES, GK_CMD, MOVES, MOVE_LIST, type Move, type Slot
} from "../shared/matches/goldenKombat";
import { NEUTRAL_MATCH_INPUT, type MatchInput } from "../shared/matches/types";
import { advanceMatch } from "../shared/matches/framework";
import { PARTNER, createTraining, trainingControl, trainingDirName, trainingStep, trainingView } from "../src/matches/fightTraining";
import { kombatPackets } from "../src/matches/kombatPackets";
import { dpadVector, stickVector, usesKombatV2 } from "../src/matches/fightControls";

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
  return arrows[attackDirection(x, y, face)];
}

function training(faction: Faction) {
  const state = createTraining({ game: "goldenkombat", mode: "stehen", me: "me", factions: [faction, "garde"] });
  const game = state.game as KombatGame, fighter = game.players.me;
  const input = { ...NEUTRAL_MATCH_INPUT };
  let seq = 0;
  function send(values: Partial<MatchInput>) {
    Object.assign(input, { x: 0, y: 0, hb: false }, values);
    assert.ok(trainingControl(state, "me", input, ++seq));
    trainingStep(state);
  }
  function press(token: string) {
    const x = /[→↗↘]/.test(token) ? 1 : /[←↖↙]/.test(token) ? -1 : 0;
    const y = /[↓↘↙]/.test(token) ? 1 : /[↑↗↖]/.test(token) ? -1 : 0;
    const direction = dpadVector(x, y, 1);
    if (token === "→→" || token === "←←") send({ x, cn: input.cn + 1, n: GK_CMD.dash });
    else if (token.endsWith("A")) send({ ...direction, ca: input.ca + 1, hb: true });
    else send({ ...direction, cn: input.cn + 1, n: token === "X" ? GK_CMD.throw : token.endsWith("Ulti") ? GK_CMD.super : token === "J" ? GK_CMD.jump : GK_CMD.specialV2 });
  }
  return { state, game, fighter, send, press };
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
same(automatic, ["gKonter", "gUlti", "sUlti", "fUlti", "land", "getup", "breaker", "fatality"], "Ausgelöste Aktionen");
const covered = new Set(automatic);
const follow = new Map<string, string>();
const edges: string[] = [];
for (const [from, old, direction, to, window] of links) {
  const move = moves[from], next = move?.next;
  assert.ok(next && (old === "F" || old === "T"), from);
  assert.equal(next[old === "F" ? "a" : "b"], to, from);
  assert.equal(window, `${next.from}–${move.ms}`, from);
  assert.ok(next.from < move.ms && moves[to], from);
  // The first physics substep is 10 ms after the packet. One millisecond early
  // must wait a substep. Exactly at the end it is a fresh attack again.
  for (const elapsed of [next.from - 1, next.from, move.ms - 1, move.ms]) {
    const run = training(FACTIONS.find(f => from.startsWith(f[0]))!);
    const first = run.state.time + 10;
    Object.assign(run.fighter, { act: from, actAt: first - elapsed });
    run.press(direction === "→" ? "→A" : "A");
    if (elapsed === move.ms) assert.notEqual(run.fighter.act, to, from);
    else {
      assert.equal(run.fighter.act, to, from);
      assert.equal(run.fighter.actAt, first + (elapsed < next.from ? 10 : 0), from);
    }
  }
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

const air = (slot: string) => slot === "JS" || slot === "JT" || slot === "Air" || slot === "AirDown";
const key = (slot: string, button: string) => (air(slot) ? "Luft/" : "Boden/") + button;
const legacy: Record<Slot, string> = {
  S1: "F", T1: "T", FS: "→F", FT: "→T", BS: "←F", BT: "←T", DS: "↓F", DT: "↓T",
  JS: "Luft F", JT: "Luft T", Shot: "Spezial", Fwd: "→Spezial", Down: "↓Spezial", Back: "←Spezial", Up: "↑Spezial",
  Air: "Luft Spezial", AirDown: "Luft ↓Spezial", Throw: "Wurf", Super: "Ulti", Dash: "–", Evade: "–"
};
const visited = new Set<string>();
for (const faction of FACTIONS) {
  const start = new Map<string, string>(), original = new Map<string, string>();
  same(slots.map(row => row[0]), Object.keys(ACT[faction]), faction);
  for (const [name, old, input, garde, schatten, flammen] of slots) {
    const slot = name as Slot, act = { garde, schatten, flammen }[faction];
    assert.equal(act, ACT[faction][slot], slot);
    assert.equal(old, legacy[slot], slot);
    if (old !== "–") bind(original, old, act);
    for (const token of input.split(" ")) {
      bind(start, key(slot, token), act);
      const run = training(faction);
      run.fighter.meter = 100;
      if (air(slot)) run.press("J");
      run.press(token);
      assert.equal(run.fighter.act, act, key(slot, token));
    }
    covered.add(act);
  }
  same([...start.keys()], [
    ...arrows.flatMap(d => [`Boden/${d}A`, `Luft/${d}A`]),
    ...cardinal.flatMap(d => [`Boden/${d}S`, `Luft/${d}S`, `Boden/${d}Ulti`]), "Boden/X", "Boden/→→", "Boden/←←"
  ], `${faction} Startbelegung`);

  const help = MOVE_LIST[faction];
  const factionRoutes = routes.filter(row => row[3].startsWith(faction[0]));
  const botInputs = BOT_STRINGS[faction].map(bot => cardinal[bot.dir ?? 0] +
    [bot.open, ...bot.rest].map(k => k === "a" ? "F" : "T").join(" "));
  same(factionRoutes.filter(([name]) => !name.endsWith(" gemischt")).map(row => row[1]), botInputs, "Bot-Pläne");
  for (const [name, old, input, ids] of factionRoutes) {
    const previous = old.split(" "), proposed = input.split(" "), acts = ids.split(" ");
    const run = training(faction);
    assert.ok(V2_MOVE_LIST[faction].strings.some(e => e.input === proposed.join(" · ")), name);
    for (const [i, token] of proposed.entries()) {
      if (i) {
        const from = moves[acts[i - 1]].next!.from;
        for (let elapsed = 50; elapsed < from; elapsed += 50) run.send({});
      }
      run.press(token);
      assert.equal(run.fighter.act, acts[i], name);
    }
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
  for (const item of [...help.strings, ...help.specials, ...help.ultis]) {
    const old = item.input.replace(" (volle Leiste)", "").replace(/^(.+) in der Luft$/, "Luft $1").replaceAll(" · ", " ")
      .replace(/([→←↓↑]) /g, "$1").replaceAll("Schlag", "F").replaceAll("Tritt", "T");
    assert.ok(original.has(old) || factionRoutes.some(row => row[0] === item.name && row[1] === old), item.name);
  }
}
same([...visited], expectedEdges, "Jede Kante in einer spielbaren Folge");
same([...covered], Object.keys(moves), "Aktionsbestand");

const finish = table("Finisher");
same(finish.map(row => row[0]), FACTIONS.flatMap(f => FATALITIES[f].map(def => def.name)), "Finisher");
for (const f of FACTIONS) for (const def of FATALITIES[f]) {
  const seq = def.seq.map(d => cardinal[d]).join(" ");
  const [, old, input, distance] = finish.find(row => row[0] === def.name)!;
  assert.equal(old, seq + (def.button === "a" ? " F" : " T"));
  assert.equal(input, seq + (f === "garde" ? " A" : " S"));
  const limit = def.range === "nah" ? "≤ " + def.max : "≥ " + def.min;
  assert.equal(distance, limit.replace(".", ",") + " m");
}
same(STEP_LIST.map(e => e.input), slots.filter(row => row[0] === "Dash" || row[0] === "Evade").map(row => row[2]), "Doppeltipp in der Hilfe");
// Boosted specials: damage and help text of the table are those of the rules, for all twenty-one.
{
  const rows = table("Verstärkt"), specials = FACTIONS.flatMap(f => MOVE_LIST[f].specials.filter(e => e.boost));
  assert.equal(specials.length, 21);
  same(rows.map(row => row[0]), specials.map(e => e.name), "Verstärkte Spezialangriffe");
  const damage = (act: string, boost: boolean) => {
    if (act === "gSchild") return boost ? GK.boostCounterDmg : GK.counterDmg;
    const def = (boost && (BOOST_MOVES as Record<string, Move>)[act]) || moves[act];
    return def.shot ? shotDef(def.shot.kind, boost).hit.dmg : def.hits![0].dmg;
  };
  for (const [name, act, dmg, more] of rows) {
    assert.ok(slots.some(row => row.includes(act)), act);
    assert.equal(dmg, `${damage(act, false)} → ${damage(act, true)}`, name);
    assert.ok(damage(act, true) > damage(act, false), `${name}: verstärkt trifft härter`);
    assert.equal(more, specials.find(e => e.name === name)!.boost, name);
  }
  assert.equal(METER_LIST.length, 2);
}
const commands = table("Schlüssel"), wire = new Map<string, string>();
same(commands.map(row => row[0]), Object.keys(GK_CMD).filter(name => name !== "specialV2"), "Befehle");
for (const [name, old, current] of commands) {
  assert.equal(old, name === "jump" || name === "dash" ? "–" : String(GK_CMD[name as keyof typeof GK_CMD]), name);
  assert.equal(current, String(GK_CMD[name === "special" ? "specialV2" : name as keyof typeof GK_CMD]), name);
  if (old !== "–") bind(wire, old, name);
  if (name !== "jump" && name !== "dash" && name !== "special") assert.equal(current, old, name);
}
for (const [name, old, current] of commands) {
  assert.match(current, /^(?:[1-9]|1[0-2])$/);
  if (name === "jump" || name === "dash" || name === "special") {
    assert.notEqual(current, old, name);
    bind(wire, current, name);
  }
}
{
  const { state, game, send, fighter } = training("garde");
  assert.ok(usesKombatV2(trainingView(state, "me")));
  delete game.controlsVersion;
  assert.ok(!usesKombatV2(JSON.parse(JSON.stringify(trainingView(state, "me")))));
  send({ n: GK_CMD.specialV2, cn: 1 });
  send({ n: GK_CMD.jump, cn: 2 });
  send({ x: 1, n: GK_CMD.dash, cn: 3 });
  assert.equal(fighter.act, "");
  assert.ok(fighter.ground);
  send({ y: -1 });
  assert.ok(!fighter.ground);
}
{
  for (const age of [200, 201]) {
    const run = training("garde");
    run.fighter.queue.push({ k: "attack", x: 0, y: -1, at: run.state.time + 10 - age });
    trainingStep(run.state);
    assert.equal(run.fighter.act, age === 200 ? "gDS" : "");
  }
  for (const meter of [49, 50]) {
    const run = training("schatten");
    Object.assign(run.fighter, { stun: "hit", stunUntil: 1000, meter });
    run.send({ ha: true, cn: 1, n: GK_CMD.block });
    assert.equal(run.fighter.meter, meter === 50 ? 0 : meter);
  }
  for (const meter of [99, 100]) {
    const run = training("garde");
    run.fighter.meter = meter;
    run.press("Ulti");
    assert.equal(run.fighter.act, meter === 100 ? "gSuper" : "");
    assert.equal(run.fighter.meter, meter === 100 ? 0 : meter);
  }
}
{
  // Both player orders, including a restart while a counter and a move are pending.
  for (const classic of ["me", PARTNER]) {
    const modern = classic === "me" ? PARTNER : "me";
    const run = training("garde");
    const state = run.state;
    const tap = { ...NEUTRAL_MATCH_INPUT, ca: 1, y: -1, hb: true };
    assert.ok(trainingControl(state, modern, tap, 1));
    assert.ok(trainingControl(state, classic, { ...NEUTRAL_MATCH_INPUT, cb: 1 }, 1));
    const resumed = JSON.parse(JSON.stringify(state)) as typeof state;
    assert.ok(usesKombatV2(trainingView(resumed, modern)));
    assert.ok(!trainingControl(resumed, modern, tap, 1));
    advanceMatch(resumed, resumed.time + 50);
    const fighters = (resumed.game as KombatGame).players;
    assert.equal(fighters[modern].act, "gDS");
    assert.equal(fighters[modern].queue.length, 0);
    assert.equal(fighters[classic].act, "gT1");
    assert.ok(fighters[modern].ground);
  }
  for (const n of [8, 9]) {
    const run = training("schatten");
    run.send({ cn: 1, n });
    assert.equal(run.fighter.act, "");
  }
}
{
  const diagonal = training("garde");
  diagonal.send({ x: .7, y: .7, hb: true });
  assert.equal(trainingDirName(diagonal.state, "me"), "runter-vor");
  diagonal.send({ x: .7, y: .7 });
  assert.equal(trainingDirName(diagonal.state, "me"), "runter");
  const wire = kombatPackets(), input = { ...NEUTRAL_MATCH_INPUT };
  wire.tap(input, GK_CMD.jump);
  wire.tap({ ...input, x: -1 }, GK_CMD.specialV2);
  wire.tap({ ...input, y: -1 });
  assert.equal(wire.take(input, 0, 0).packet.n, GK_CMD.jump);
  const a = wire.take(input, 0, 0).packet;
  assert.ok(a.hb && a.y === -1 && a.ca === 1 && a.cn === 1);
  assert.ok(wire.take(input, 0, 0).packet.hb);
  const sp = wire.take(input, 1, 1).packet;
  assert.ok(sp.n === GK_CMD.specialV2 && sp.x === -1 && sp.cn === 2);
  assert.ok(!wire.take(input, 1, 2).packet.hb);
}
console.log(`K09/K10 konfliktfrei. ${covered.size} Aktionen, ${edges.length} Übergänge, ${routes.length} Kombowege, ${finish.length} Finisher. Beide Blickrichtungen mit Stick und Richtungstasten geprüft.`);

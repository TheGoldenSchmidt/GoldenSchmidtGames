import assert from "node:assert/strict";
import {
  defaultSpecials,
  specialists,
  FIGURES,
  isValidArmy,
  emptyArmy,
  resolveCompleteWays,
  reveal,
  unitPoints,
  validRoster,
  ways,
  createWegeGame,
  placeWege,
  finishWegeTactic,
  publicWege,
  army,
  type Round,
  type Piece,
} from "../shared/fuenfWege";

function field(left: (Piece | null)[], right: (Piece | null)[]): Round {
  const players = [left, right].map((figs) => {
    const p = emptyArmy();
    p.cells.splice(0, figs.length, ...figs);
    p.open.fill(true, 0, 5);
    return p;
  });
  return { players, step: 5, events: [] };
}
for (const [rear, random, expected] of [
  [["N", "captain"], 0, 3],
  [["N", "captain"], 0.999, 4],
  [[null, "guard"], 0, 4],
  [["N", null], 1, 3],
  [[null, null], 0, 4],
] as const) {
  const g = field(["bow"], [null, null, null, ...rear]);
  resolveCompleteWays(g, () => random);
  const shot = g.resolutions![0].shots[0];
  assert.equal(shot.to, expected);
  assert.equal(shot.victim, rear[expected - 3]);
  assert.equal(g.players[1].cells[expected], shot.blocked ? "guard" : null);
}
const mutual = field([null, null, null, "bow"], [null, null, null, "bow"]);
resolveCompleteWays(mutual);
assert.equal(mutual.resolutions![0].shots.length, 2);
assert.ok(mutual.players.every((p) => !p.cells.some(Boolean)));
const saved = structuredClone(mutual);
resolveCompleteWays(mutual);
assert.deepEqual(saved, mutual);
const volley = field(
  ["assassin", "bolt", "bow"],
  [null, null, null, null, "N"],
);
resolveCompleteWays(volley);
assert.deepEqual(
  volley.resolutions![0].shots.map((s) => s.to),
  [4, 4, 4],
);
assert.ok(volley.resolutions![0].shots.every((s) => s.victim === "N"));
const protectedWay = field(
  ["assassin", "bolt", "bow"],
  [null, null, null, null, "guard"],
);
resolveCompleteWays(protectedWay);
assert.ok(protectedWay.resolutions![0].shots.every((s) => s.blocked));
assert.equal(protectedWay.players[1].cells[4], "guard");
const miss = field(["bolt", "assassin"], []);
resolveCompleteWays(miss);
assert.ok(miss.resolutions![0].shots.every((s) => s.victim === null));
const ranked = field(["assassin"], ["S", "captain", "N", "B", "flag"]);
assert.deepEqual(
  ways.map((i) => unitPoints(ranked.players[1], i, true)),
  [4, 2, 4, 2, 8],
);
resolveCompleteWays(ranked);
assert.equal(ranked.players[1].cells[4], null);
const tie = field(["assassin"], ["S", "N", "captain"]);
resolveCompleteWays(tie);
assert.equal(tie.players[1].cells[0], null);
const buff = field(["bolt"], ["captain", "S", "N", "flag", "S"]);
assert.equal(unitPoints(buff.players[1], 1, true), 2);
assert.equal(unitPoints(buff.players[1], 2, true), 2);
assert.equal(unitPoints(buff.players[1], 3, true), 4);
resolveCompleteWays(buff);
assert.equal(unitPoints(buff.players[1], 1, true), 1);
assert.equal(unitPoints(buff.players[1], 3, true), 3);
const locked = field(["bolt"], ["N"]);
locked.players[0].open[4] = false;
resolveCompleteWays(locked);
assert.equal(locked.players[1].cells[0], "N");
locked.players[0].open[4] = true;
resolveCompleteWays(locked);
assert.equal(locked.players[1].cells[0], null);
for (const counter of ["guard", "A"] as const) {
  const g = field(["I"], [null, null, null, counter]);
  for (const p of g.players) p.open.fill(false);
  g.step = -1;
  reveal(g);
  assert.equal(g.players[1].open[3], counter === "guard");
  assert.equal(g.resolutions?.length, 0);
}
assert.ok(!validRoster(["B", "B", "bolt", "bow"]));
assert.ok(validRoster(["B", "captain", "flag", "bow"], defaultSpecials));
assert.ok(!validRoster(["B", "captain", "flag", "assassin"], defaultSpecials));
let online = createWegeGame(
  [
    { id: "a", name: "Anna" },
    { id: "b", name: "Ben" },
  ],
  5,
);
for (const id of ["a", "b"]) {
  const cells = army(["bow", "bolt", "captain", "flag"]);
  for (const [i, k] of [
    [3, "bow"],
    [4, "captain"],
  ] as const) {
    const j = cells.indexOf(k);
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  online = placeWege(online, id, 1, cells, [1, 2, 3, 4, 5]);
  if (id === "a") {
    const view = publicWege(online, "b");
    assert.ok(!view.round.players[0].roster);
    assert.ok(view.round.players[0].cells.every((k) => k === null));
  }
}
online = finishWegeTactic(finishWegeTactic(online, "a", 1), "b", 1);
assert.ok(online.round.resolutions!.find(e => e.way === 0)!.shots.some((s) => s.kind === "bow"));
const restored = JSON.parse(JSON.stringify(online));
assert.deepEqual(finishWegeTactic(restored, "b", 1), online);
assert.deepEqual(
  publicWege(restored, "a").round,
  publicWege(online, "b").round,
);
console.log(
  "Spezialfiguren, gleichzeitige Treffer, Reserve und synchronisierte Wertung geprüft.",
);

assert.equal(FIGURES, 17);
assert.deepEqual(defaultSpecials, ["B","bow","guard","bolt"]);
for (const fixed of ["I","A","dummyS","dummyN"] as const) {
  assert.ok(!specialists.includes(fixed));
  assert.equal(army().filter(k=>k===fixed).length,1);
  assert.ok(!isValidArmy(army().map(k=>k===fixed ? null : k)));
}
const bait = field(["dummyS","dummyN","captain","B","flag"],[]);
assert.deepEqual([0,1,4].map(i=>unitPoints(bait.players[0],i,true)),[0,0,8]);
const disguised = createWegeGame([{id:"a",name:"Anna"},{id:"b",name:"Ben"}],3);
disguised.phase="tactics";
disguised.round=bait;
bait.resolutions=[{step:3,way:0,shots:[{side:1,from:0,to:0,kind:"bow",blocked:true,victim:"dummyS"}]}];
const other = publicWege(disguised,"b").round;
assert.deepEqual(other.players[0].cells.slice(0,2),["S","N"]);
assert.equal(other.resolutions![0].shots[0].victim,"S");
assert.equal(publicWege(disguised,"a").round.players[0].cells[0],"dummyS");
disguised.phase="result";
assert.deepEqual(publicWege(disguised,"b").round.players[0].cells.slice(0,2),["dummyS","dummyN"]);

{
  const match = createWegeGame([{id:"a", name:"A"},{id:"b",name:"B"}]);
  match.phase = "tactics";
  match.round.step = 4;
  const [a,b] = match.round.players;
  a.cells[10] = b.cells[10] = "springer";
  a.cells[9] = "N";
  a.open[10] = true;
  a.moves = 0;
  a.activated = [false,false,false,true,false];
  for (const to of [0,9,10,15,20,7.5,"7"]) assert.throws(()=>finishWegeTactic(match,"a",1,to));
  const pending = finishWegeTactic(match,"a",1,7);
  assert.equal(pending.round.players[0].cells[10],"springer");
  assert.equal(publicWege(pending,"b").jumps,undefined);
  const done = finishWegeTactic(pending,"b",1,16);
  assert.equal(done.round.players[0].cells[7],"springer");
  assert.equal(done.round.players[1].cells[16],"springer");
  assert.equal(done.round.players[0].cells[10],null);
  const stay = finishWegeTactic(finishWegeTactic(match,"a",1),"b",1);
  assert.equal(stay.round.players[0].cells[10],"springer");
}

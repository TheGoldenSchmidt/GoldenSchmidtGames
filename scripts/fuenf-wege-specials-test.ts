import assert from "node:assert/strict";
import {
  defaultSpecials,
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
assert.ok(!validRoster(["B", "B", "I", "A"]));
assert.ok(validRoster(["B", "captain", "flag", "I"], defaultSpecials));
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
assert.ok(online.round.resolutions![0].shots.some((s) => s.kind === "bow"));
const restored = JSON.parse(JSON.stringify(online));
assert.deepEqual(finishWegeTactic(restored, "b", 1), online);
assert.deepEqual(
  publicWege(restored, "a").round,
  publicWege(online, "b").round,
);
console.log(
  "Spezialfiguren, gleichzeitige Treffer, Reserve und synchronisierte Wertung geprüft.",
);

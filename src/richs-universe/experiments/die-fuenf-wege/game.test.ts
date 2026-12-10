import { test } from "node:test";
import assert from "node:assert/strict";
import { army, botDecision, canMoveTo, canStartMove, currentWay, moveFigure, newRound, pieces, power, result, reveal, swapPriority, types, ways } from "./game";

test("17 Figuren, Adlige zählen doppelt vor dem Bannerbonus", () => {
  const cells = army();
  assert.equal(cells.filter(Boolean).length, 17);
  for (const k of types) assert.equal(cells.filter(v => v === k).length, pieces[k].count);
  assert.equal(pieces.N.count, 3);
  assert.equal(pieces.S.count, 6);
  const p = newRound().players[0];
  p.cells.splice(0, 5, "N", "S", "B", "B", "I");
  p.open[0] = true;
  assert.equal(power(p, 0, true), 2);
  assert.equal(power(p, 0, false), 20);
});

test("beide Abschnitte öffnen reihenweise I bis V; es gibt zehn Schritte", () => {
  const g = newRound(true);
  for (let step = 0; step < 10; step++) {
    reveal(g);
    assert.equal(currentWay(g), step % 5);
    for (const p of g.players) {
      p.open.forEach((v, i) => assert.equal(v, i % 5 < 3 ? step >= Math.floor(i / 5) : step - 5 >= Math.floor(i / 5)));
    }
  }
  reveal(g);
  assert.equal(g.step, 9);
});

test("freies Ziel, belegtes Ziel, Herkunftsweg, Figur und Budget", () => {
  const g = newRound(true);
  const p = g.players[0];
  for (const i of [3, 4, 8, 13, 18]) p.cells[i] = "S";
  p.cells[8] = "N";
  for (const _ of ways) reveal(g);
  assert.equal(canMoveTo(p, 3, 0), false);
  moveFigure(p, 3, 9);
  assert.equal(p.cells[3], null);
  assert.equal(p.cells[9], "S");
  assert.equal(canStartMove(p, 4), false);
  assert.equal(canStartMove(p, 9), false);
  assert.equal(canMoveTo(p, 8, 4), false);
  assert.equal(canMoveTo(p, 8, 13), true);
  moveFigure(p, 8, 13);
  assert.equal(p.cells[8], "S");
  assert.equal(p.cells[13], "N");
  assert.deepEqual(p.used, [true, true, true, false, false]);
  assert.equal(canMoveTo(p, 18, 24), false);
  assert.equal(p.moves, 0);
  swapPriority(p, 0, 4);
  swapPriority(p, 2, 3);
  assert.deepEqual(p.priorities, [5, 2, 3, 4, 1]);
});

test("Spion deckt hinten vorzeitig auf, Späher blockiert und offene Figuren sind gebunden", () => {
  for (const blocked of [true, false]) {
    const g = newRound(true);
    g.players[0].cells[0] = "I";
    g.players[1].cells[3] = blocked ? "A" : "N";
    reveal(g);
    assert.equal(g.players[1].open[3], !blocked);
    assert.equal(canStartMove(g.players[1], 3), blocked);
  }
});

test("Bot erhält denselben Taktikzug, Wertung benutzt die endgültigen Prioritäten", () => {
  const g = newRound();
  for (const _ of ways) reveal(g);
  const bot = g.players[1], old = bot.cells.slice();
  botDecision(g);
  assert.deepEqual(bot.cells.slice().sort(), old.slice().sort());
  bot.open.forEach((v, i) => { if (v) assert.equal(bot.cells[i], old[i]); });
  assert.ok(bot.moves >= 0 && bot.moves <= 2);
  const h = newRound(true);
  h.players[0].cells[0] = "N";
  h.players[1].cells[0] = "S";
  swapPriority(h.players[0], 0, 4);
  assert.deepEqual(result(h).rows[0], [5, 0]);
  assert.deepEqual(result(h).rows[1], [1, 1]);
});

import assert from "node:assert/strict";
import { boardGame, settleMovement } from "./party-fixtures";
import { activePartyPlayer, applyPartyAction as act, createPartyGame, tickParty, type PartyGame } from "../shared/party";
import { miniEligible, type PlayableMiniId } from "../shared/minigameCatalog";

/**
 * People may stop playing after a minigame was drawn (the host continues without them). The start
 * then never fails: a minigame that no longer fits the number of players is drawn anew.
 */
let now = 500000;
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Person ${i + 1}` }));
const drop = (g: PartyGame, ...ids: string[]) => { for (const id of ids) g.players.find(p => p.id === id)!.passive = true; return g; };

// Sumo Smash needs two: one left, the intro deadline draws a game for one instead of failing.
{
  let g = drop(createPartyGame(people(2), undefined, true, 21, now, "free-minigame", { miniId: "sumo" }), "p1");
  const phaseId = g.phaseId;
  g = tickParty(g, g.deadline);
  assert.equal(g.phase, "mini-intro"); assert.ok(g.phaseId > phaseId, "Neue Intro");
  assert.notEqual(g.mini!.id, "sumo"); assert.equal(g.mini!.replaced, "sumo");
  assert.ok(miniEligible(g.mini!.id as PlayableMiniId, 1), `${g.mini!.id} passt zu einer Person`);
  assert.match(g.log.at(-1)!, /Sumo Smash passt nicht mehr zur Zahl der Mitspielenden/);
  assert.ok(Object.values(g.mini!.runs).every(r => !r.ready || r.done), "Bereitschaft neu");
  g = act(g, "p0", { type: "ready" }, now += 100);
  assert.equal(g.phase, "mini-play", "Das neue Minispiel startet");
}

// Neon Pong is for 2 or 4: one of four left, a game for three is drawn when everyone else is ready.
{
  let g = createPartyGame(people(4), undefined, true, 8, now, "free-minigame", { miniId: "pong" });
  g = drop(g, "p3");
  for (const id of ["p0", "p1"]) g = act(g, id, { type: "ready" }, now += 100);
  g = act(g, "p2", { type: "ready" }, now += 100);
  assert.equal(g.phase, "mini-intro"); assert.equal(g.mini!.replaced, "pong");
  assert.ok(miniEligible(g.mini!.id as PlayableMiniId, 3));
  // Not even the host's practice round fails: it also gets the fitting game.
  let h = drop(createPartyGame(people(4), undefined, true, 8, now, "free-minigame", { miniId: "pong" }), "p3");
  h = act(h, "p0", { type: "practice" }, now += 100);
  assert.equal(h.phase, "mini-intro"); assert.equal(h.mini!.replaced, "pong"); assert.equal(h.mini!.practice, undefined);
}

// Without the classic arenas in the pool and only one person left, a classic arena still fits.
{
  let g = createPartyGame(people(2), { rounds: 5, classic: false }, true, 4, now, "goldenschmidt", { rounds: 2, classic: false });
  for (const p of g.players) g = act(g, p.id, { type: "bet", value: 1 }, now += 100);
  assert.equal(g.phase, "mini-intro");
  g = tickParty(drop(g, "p1"), g.deadline);
  assert.equal(g.phase, "mini-intro"); assert.ok(miniEligible(g.mini!.id as PlayableMiniId, 1), g.mini!.id);
  assert.deepEqual(g.competition!.bets, { p0: 1, p1: 1 }, "Einsätze der Runde bleiben");
}

// A duel always has its two duelists, even when one of them stopped playing.
{
  let g = boardGame(people(3), { rounds: 5 }, true, 31, now);
  g.players.forEach(p => p.coins = 10);
  const p = activePartyPlayer(g);
  p.position = 7; g.steps = 1; g.path = [7]; g.phase = "moving"; g.movement = { destination: 8, departAt: now, arriveAt: now + 300 };
  g = settleMovement(tickParty(g, now + 300)); now += 400;
  const target = g.players.find(q => q.id !== p.id)!;
  g = act(g, p.id, { type: "duel", target: target.id, stake: 3 }, now += 100);
  const duelMini = g.mini!.id;
  g = tickParty(drop(g, target.id), g.deadline);
  assert.equal(g.phase, "mini-play"); assert.equal(g.mini!.id, duelMini); assert.equal(g.mini!.match!.players.length, 2);
}

// Nobody left to play: the minigame ends without participants instead of failing.
{
  let g = drop(createPartyGame(people(2), undefined, true, 2, now, "free-minigame", { miniId: "sumo" }), "p0", "p1");
  g = tickParty(g, now += 100);
  assert.equal(g.phase, "finished"); assert.deepEqual(g.winners, []);
}

console.log("Ausfälle vor dem Minispielstart: passendes Minispiel statt Fehler (auch Übungsrunde, Wettbewerb ohne Klassiker), Duell bleibt, ohne Mitspielende ohne Wertung");

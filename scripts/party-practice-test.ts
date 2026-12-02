import assert from "node:assert/strict";
import { boardGame, settleMovement } from "./party-fixtures";
import { activePartyPlayer, applyPartyAction as act, applyPartyControl, applyPartyUnity, createPartyGame, tickParty, type PartyAction, type PartyGame } from "../shared/party";
import { createMatch } from "../shared/matches/framework";
import { createArena } from "../shared/partyArena";
import { partyPaths } from "../shared/partyBoard";
import { NEUTRAL_MATCH_INPUT } from "../shared/matches/types";
import { PartyBotDriver } from "../shared/partyBots";
import type { LavaHostGame } from "../shared/matches/lavaHost";

/**
 * Practice round (started by the host in the intro): the chosen minigame in the chosen look with
 * the room's players, own layout, no coins/points/wins; afterwards everyone is back in the intro.
 */
const people = [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }];
let now = 300000;
const everyoneReady = (g: PartyGame) => { for (const p of g.players.filter(p => !p.passive && !g.mini!.runs[p.id].ready)) if (g.phase === "mini-intro") g = act(g, p.id, { type: "ready" }, now); return g; };

// Same game and look as chosen by the host, with the room's players and no bots; nothing counts.
{
  let g = createPartyGame(people, undefined, true, 9, now, "free-minigame", { miniId: "tanks" });
  g = act(g, "a", { type: "look", renderer: "web", view: "third" }, now);
  const seed = g.mini!.arenaSeed!, before = structuredClone(g);
  assert.throws(() => act(g, "a", { type: "practice", stop: true }, now), /keine Übungsrunde/);
  assert.throws(() => act(g, "a", { type: "practice", stop: "ja" as never }, now), /Ungültig/);
  g = act(g, "a", { type: "ready" }, now);
  g = act(g, "a", { type: "practice" }, now += 100);
  assert.equal(g.phase, "mini-play");
  assert.equal(g.mini!.match!.id, "tankview", "Gewählte Ansicht spielt auch in der Übung (3rd Person = Turmsicht)");
  assert.deepEqual(g.mini!.look, { renderer: "web", view: "third" });
  assert.deepEqual(g.mini!.match!.players.map(p => [p.id, p.bot]), [["a", undefined], ["b", undefined]], "Alle im Raum, keine Bots");
  assert.deepEqual(g.mini!.practice, { active: true, rounds: 1 });
  assert.notEqual(g.mini!.match!.seed, seed, "Eigenes Layout: die Übung verrät nicht die echte Auslosung");
  assert.throws(() => act(g, "a", { type: "practice" }, now), /nur vor dem Minispiel/);
  // Both play; the other gives up, so the practice match ends – back to the intro, nothing counts.
  now = g.mini!.startAt + 100;
  for (const p of people) g = applyPartyControl(g, p.id, { ...NEUTRAL_MATCH_INPUT, x: .2 }, 1, now);
  g = act(g, "b", { type: "finish" }, now += 100);
  assert.equal(g.phase, "mini-intro");
  assert.equal(g.mini!.id, "tanks"); assert.deepEqual(g.mini!.look, { renderer: "web", view: "third" });
  assert.equal(g.mini!.arenaSeed, seed); assert.equal(g.mini!.match, undefined);
  assert.deepEqual(g.mini!.practice, { active: false, rounds: 1, places: { a: 1, b: 2 } });
  assert.ok(Object.values(g.mini!.runs).every(r => !r.ready && !r.done && r.lastInput === 0 && r.score === 0), "Bereitschaft und Läufe neu");
  assert.equal(g.deadline, now + 90000);
  assert.deepEqual(g.competition, before.competition, "Keine Punkte, kein Verlauf");
  assert.deepEqual(g.players, before.players, "Keine Siege oder Münzen");
  assert.equal(g.round, before.round);
  // A second round, ended early by the host; then the real game with the real seed.
  g = act(g, "a", { type: "practice" }, now += 100);
  assert.deepEqual(g.mini!.practice, { active: true, rounds: 2 });
  assert.notEqual(g.mini!.match!.seed, seed);
  g = act(g, "a", { type: "practice", stop: true }, now += 100);
  assert.equal(g.phase, "mini-intro"); assert.deepEqual(g.mini!.practice, { active: false, rounds: 2, places: {} });
  g = everyoneReady(g);
  assert.equal(g.phase, "mini-play"); assert.equal(g.mini!.practice!.active, false);
  assert.equal(JSON.stringify(g.mini!.match), JSON.stringify(createMatch("tankview", g.players.map((p, i) => ({ id: p.id, style: i, characterId: p.characterId, bot: p.bot })), seed)), "Echtes Spiel unverändert");
  for (const p of people) g = applyPartyControl(g, p.id, { ...NEUTRAL_MATCH_INPUT, x: .2 }, 1, g.mini!.startAt + 100);
  g = act(g, "b", { type: "finish" }, g.mini!.startAt + 200);
  assert.equal(g.phase, "finished", "Danach zählt das echte Spiel"); assert.deepEqual(g.winners, ["a"]);
}

// Board game, classic arena: coins and wins stay; the minigame runs until its time is up.
{
  let g = boardGame(people, { rounds: 5, classic: true }, true, 17, now);
  for (let i = 0; i < 40 && g.phase !== "mini-intro"; i++) {
    const p = activePartyPlayer(g), actions: Partial<Record<PartyGame["phase"], PartyAction>> = { turn: { type: "roll" }, path: { type: "path", destination: partyPaths(g, p)[0] }, summary: { type: "next" }, shop: { type: "shop" }, gift: { type: "gift", accept: false }, trophy: { type: "trophy", buy: false }, duel: { type: "duel" } };
    g = settleMovement(act(g, p.id, actions[g.phase]!, now += 100)); now = Math.max(now, g.movement?.arriveAt ?? now);
  }
  assert.equal(g.phase, "mini-intro");
  g.mini!.id = "crates"; delete g.mini!.look;
  const coins = g.players.map(p => [p.coins, p.wins, p.trophies]);
  g = act(g, g.players[1].id, { type: "practice" }, now += 100);
  assert.deepEqual(g.mini!.arena!.actors.map(a => a.id), g.players.map(p => p.id), "Alle Personen in derselben Arena");
  assert.notEqual(g.mini!.arena!.seed, g.mini!.arenaSeed);
  assert.deepEqual(g.mini!.arena, { ...createArena("crates", g.players.map((p, i) => ({ id: p.id, style: i, characterId: p.characterId })), g.mini!.arena!.seed) });
  g = applyPartyControl(g, g.players[0].id, { x: .5, z: 0, jump: false, punch: true }, 1, g.mini!.startAt + 100);
  g = tickParty(g, g.deadline + 1);
  assert.equal(g.phase, "mini-intro");
  assert.deepEqual(Object.keys(g.mini!.practice!.places!), [g.players[0].id], "Nur wer gespielt hat, bekommt einen Übungsplatz");
  assert.deepEqual(g.players.map(p => [p.coins, p.wins, p.trophies]), coins, "Übung bringt keine Münzen");
}

// Alone against bots (test room): the bots take part like in the real game and get ready again afterwards.
{
  let g = createPartyGame([{ id: "a", name: "Ada" }, { id: "bot-1", name: "Inselbot 1", bot: true }], undefined, true, 5, now, "free-minigame", { miniId: "sumo" });
  const bots = new PartyBotDriver();
  g = act(g, "a", { type: "practice" }, now += 100);
  assert.deepEqual(g.mini!.match!.players.map(p => p.id), ["a", "bot-1"]);
  now = g.mini!.startAt + 100;
  g = tickParty(bots.step(g, now), now);
  assert.ok(g.mini!.match!.players.find(p => p.id === "bot-1")!.inputSeq > 0, "Bot steuert in der Übung");
  g = act(g, "a", { type: "practice", stop: true }, now += 100);
  for (let t = 0; t < 3; t++) g = bots.step(g, now += 700);
  assert.equal(g.phase, "mini-intro"); assert.ok(g.mini!.runs["bot-1"].ready && !g.mini!.runs.a.ready, "Bots wieder bereit, Mensch bestätigt selbst");
}

// Duel: only the two duelists practise, the pot stays until the real duel.
{
  const three = [...people, { id: "c", name: "Cleo" }];
  let g = boardGame(three, { rounds: 5 }, true, 31, now);
  g.players.forEach(p => p.coins = 10);
  const p = activePartyPlayer(g);
  p.position = 7; g.steps = 1; g.path = [7]; g.phase = "moving"; g.movement = { destination: 8, departAt: now, arriveAt: now + 300 };
  g = settleMovement(tickParty(g, now + 300)); now += 400;
  const target = g.players.find(q => q.id !== p.id)!;
  g = act(g, p.id, { type: "duel", target: target.id, stake: 3 }, now += 100);
  const coins = g.players.map(q => q.coins);
  g = act(g, "a", { type: "practice" }, now += 100);
  assert.deepEqual(g.mini!.match!.players.map(q => q.id).sort(), [p.id, target.id].sort());
  g = act(g, target.id, { type: "finish" }, g.mini!.startAt + 100);
  assert.equal(g.phase, "mini-intro"); assert.ok(g.duel && g.duel.winner === undefined && !g.duel.draw, "Duell noch offen");
  assert.deepEqual(g.players.map(q => q.coins), coins, "Pott unverändert");
  const watcher = g.players.find(q => q.id !== p.id && q.id !== target.id)!;
  assert.ok(g.mini!.runs[watcher.id].ready && g.mini!.runs[watcher.id].done, "Zuschauer bleibt Zuschauer");
}

// "Unity · Host rechnet": the host's Unity scene also computes the practice; a failure falls back like in the real game.
{
  let g = createPartyGame([{ id: "h", name: "Host" }, { id: "b", name: "Ben" }], undefined, true, 7, now, "free-minigame", { miniId: "lava" });
  g = act(g, "h", { type: "look", renderer: "unity-host", view: "third" }, now);
  g = act(g, "h", { type: "practice" }, now += 100);
  assert.equal(g.mini!.match!.id, "lavahost"); assert.equal((g.mini!.match!.game as LavaHostGame).host, "h");
  g = applyPartyUnity(g, "h", { seq: 1, fail: true }, now += 100);
  assert.equal(g.mini!.match!.id, "lava"); assert.notEqual(g.mini!.match!.seed, g.mini!.arenaSeed);
  g = act(g, "h", { type: "practice", stop: true }, now += 100);
  assert.equal(g.phase, "mini-intro"); assert.deepEqual(g.mini!.look, { renderer: "unity", view: "third" }, "Nach dem Ausfall zeichnet Unity, der Raum rechnet");
}

console.log("Übungsrunden-Tests erfolgreich: gleiche Variante und Ansicht, Raumspieler ohne Bots, Bots nur im Botraum, eigenes Layout, keine Wertung, Duell und Host-Unity");

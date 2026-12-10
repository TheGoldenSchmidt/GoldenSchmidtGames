import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import type { Piece } from "../shared/fuenfWege";
import type { RoomState } from "../shared/types";

/** Die Fünf Wege über echte Sockets: Serienformat, verdeckte Aufstellung, private Taktikzüge, gleichzeitiger Abschluss, Serie, Lobby. */
const server = createSpielraumServer(), port = await server.listen(0), sockets: Socket[] = [];
const request = <T = RoomState>(s: Socket, event: string, payload?: unknown, move?: object) => new Promise<T>((resolve, reject) => {
  const callback = (err: Error | null, r: { ok: boolean; data?: T; error?: string }) => err ? reject(err) : !r.ok ? reject(new Error(r.error)) : resolve(r.data!);
  const args = [payload, move].filter(value => value !== undefined);
  s.timeout(5000).emit(event, ...args, callback);
});
async function connect() {
  const s = io(`http://127.0.0.1:${port}`, { transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(s);
  await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); }); return s;
}
/** Like the client: every move carries the next sequence number of this player. */
const move = (room: RoomState) => ({ code: room.code, moveSequence: (room.moveSequence ?? 0) + 1, id: randomUUID() });
const plan = (placed: Record<number, Piece>) => Array.from({ length: 25 }, (_, i) => placed[i] ?? null);
// Anna: stark auf Weg I und II. Ben: stark auf Weg III und V und gewinnt mit gleichen Prioritäten 10 : 5.
const annaArmy = plan({0: "N", 1: "N", 2: "N", 3: "B", 4: "guard", 5: "dummyN", 6: "S", 7: "S", 10: "S", 11: "S", 12: "S", 15: "S", 16: "dummyS", 18: "I", 20: "A", 23: "flag", 24: "captain"});
const benArmy = plan({0: "S", 1: "S", 2: "S", 5: "S", 6: "S", 10: "S", 11: "B", 14: "flag", 15: "dummyS", 16: "A", 17: "captain", 18: "I", 20: "N", 21: "N", 22: "N", 23: "dummyN", 24: "guard"});
const priorities = [1, 2, 3, 4, 5];

try {
  const host = await connect(), guest = await connect();
  const [anna, ben] = [randomUUID(), randomUUID()];
  let a = await request(host, "room:create", { playerId: anna, name: "Anna", characterId: "alpha_rick_prime", gameId: "fuenf-wege" });
  assert.equal(a.config.gameId, "fuenf-wege");
  assert.equal(a.config.playerCount, 2);
  let b = await request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "alpha_morty_smith" });
  await assert.rejects(request(host, "room:configure", { gameId: "fuenf-wege", wegeFormat: 2 }), /Best of 1, 3 oder 5/);
  await assert.rejects(request(guest, "room:configure", { gameId: "fuenf-wege", wegeFormat: 3 }), /Nur der Host/);
  a = await request(host, "room:configure", { gameId: "fuenf-wege", playerCount: 5, wegeFormat: 3 });
  assert.equal(a.config.playerCount, 2, "Die Fünf Wege bleibt bei zwei Plätzen");
  assert.equal(a.config.wegeFormat, 3);
  a = await request(host, "room:configure", { gameId: "fuenf-wege", playerCount: 2 });
  assert.equal(a.config.wegeFormat, 3, "Andere Einstellungen behalten das Serienformat");

  const guestUpdates: RoomState[] = [];
  guest.on("room:updated", (room: RoomState) => guestUpdates.push(room));
  await request(host, "room:ready");
  b = await request(guest, "room:ready");
  assert.equal(b.phase, "playing");
  assert.equal(b.wegeGame?.format, 3);
  assert.equal(b.wegeGame?.phase, "planning");
  assert.deepEqual(b.wegeGame?.order, [anna, ben], "Der Host spielt Bronze");
  a = await request(host, "qwixx:state");

  // Verdeckte Aufstellung: ungültige Armeen werden abgelehnt, eine wiederholte Zugnummer wirkt einmal.
  await assert.rejects(request(host, "wege:place", { number: 1, cells: annaArmy.slice(0, 24), priorities }, move(a)), /17 Figuren/);
  a = await request(host, "qwixx:state");
  await assert.rejects(request(host, "wege:place", { number: 1, cells: annaArmy, priorities: [1, 1, 2, 3, 4] }, move(a)), /Priorität/);
  a = await request(host, "qwixx:state");
  await assert.rejects(request(host, "wege:move", { number: 1, from: 3, to: 8 }, move(a)), /Taktikpause/);
  a = await request(host, "qwixx:state");
  const placeMove = move(a);
  a = await request(host, "wege:place", { number: 1, cells: annaArmy, priorities }, placeMove);
  assert.deepEqual(a.wegeGame?.round.players[0].cells, annaArmy);
  const retried = await request(host, "wege:place", { number: 1, cells: annaArmy, priorities }, placeMove);
  assert.deepEqual(retried.wegeGame?.ready, [true, false], "Eine wiederholte Zugnummer wirkt nur einmal");
  b = await request(guest, "qwixx:state");
  assert.ok(b.wegeGame?.round.players[0].cells.every(k => k === null), "Ben sieht Annas Aufstellung nicht");
  assert.deepEqual(b.wegeGame?.round.players[0].priorities, [], "Ben sieht Annas Prioritäten nicht");
  assert.deepEqual(b.wegeGame?.ready, [true, false], "Ben sieht, dass Anna fertig ist");
  assert.ok(guestUpdates.every(room => !room.wegeGame || room.wegeGame.round.players[0].cells.every(k => k === null)), "Auch Broadcasts verraten nichts");

  // Sobald beide stehen, öffnen die vorderen Felder aller Wege, und die Taktikpause beginnt.
  b = await request(guest, "wege:place", { number: 1, cells: benArmy, priorities }, move(b));
  assert.equal(b.wegeGame?.phase, "tactics");
  assert.equal(b.wegeGame?.round.step, 4);
  assert.deepEqual(b.wegeGame?.round.players[0].cells.slice(0, 5), ["N", "N", "N", null, null], "Annas Weg I ist vorne offen");
  assert.deepEqual(b.wegeGame?.round.players[0].open.slice(0, 5), [true, true, true, false, false]);
  assert.ok([3, 4, 8, 9, 13, 14, 18, 19, 23, 24].every(i => b.wegeGame?.round.players[0].cells[i] === null), "Hinten bleibt alles verdeckt");
  assert.deepEqual(b.wegeGame?.publicPriorities, [priorities, priorities], "In der Taktikpause sind beide Prioritäten sichtbar");
  assert.deepEqual(b.wegeGame?.openedAt[0].slice(20, 25), [4, 4, 4, -1, -1], "Jedes Handy kann das Aufdecken nachspielen");

  // Taktikzug: Bewegung und Prioritätentausch bleiben privat; Ben erhält dafür nicht einmal ein Update.
  a = await request(host, "qwixx:state");
  const before = guestUpdates.length;
  await assert.rejects(request(host, "wege:move", { number: 1, from: 0, to: 8 }, move(a)), /eigene verdeckte Figur/, "Offene Figuren bleiben stehen");
  a = await request(host, "qwixx:state");
  a = await request(host, "wege:move", { number: 1, from: 3, to: 8 }, move(a));
  assert.deepEqual(a.wegeGame?.round.players[0].cells.slice(5, 10), ["dummyN", "S", "S", "B", null]);
  assert.equal(a.wegeGame?.round.players[0].moves, 1);
  await assert.rejects(request(host, "wege:move", { number: 1, from: 4, to: 9 }, move(a)), /eigene verdeckte Figur/, "Aus Weg I wurde schon bewegt");
  a = await request(host, "qwixx:state");
  a = await request(host, "wege:priority", { number: 1, a: 2, b: 3 }, move(a));
  assert.deepEqual(a.wegeGame?.round.players[0].priorities, [1, 2, 4, 3, 5]);
  await assert.rejects(request(host, "wege:priority", { number: 1, a: 0, b: 1 }, move(a)), /schon genutzt/);
  b = await request(guest, "qwixx:state");
  assert.equal(guestUpdates.length, before, "Ben erfährt nichts von Annas Taktikzug");
  assert.equal(b.wegeGame?.round.players[0].moves, 2);
  assert.equal(b.wegeGame?.round.players[0].cells[8], null);
  assert.deepEqual(b.wegeGame?.round.players[0].priorities, []);
  assert.deepEqual(b.wegeGame?.publicPriorities[0], priorities, "Der Tausch bleibt bis zur Auswertung verdeckt");

  // Beide schließen gleichzeitig ab: die hinteren Felder öffnen genau einmal, dann folgt die Wertung.
  a = await request(host, "qwixx:state");
  await assert.rejects(request(guest, "room:lobby"), /läuft noch/);
  const [first, second] = await Promise.all([
    request(host, "wege:done", { number: 1 }, move(a)),
    request(guest, "wege:done", { number: 1 }, move(b))
  ]);
  assert.equal(Math.max(first.wegeGame!.round.step, second.wegeGame!.round.step), 9);
  b = await request(guest, "qwixx:state");
  assert.equal(b.wegeGame?.phase, "result", "Nach der ersten Partie läuft die Serie weiter");
  assert.equal(b.wegeGame?.outcome?.winner, 1, "Ben gewinnt die erste Partie");
  assert.deepEqual(b.wegeGame?.outcome?.total, [3, 12]);
  assert.deepEqual(b.wegeGame?.wins, [0, 1]);
  assert.ok(b.wegeGame?.round.players[0].open.every(Boolean), "Nach der Partie liegt alles offen");
  assert.deepEqual(b.wegeGame?.round.players[0].priorities, [1, 2, 4, 3, 5], "Jetzt sieht Ben Annas Tausch");
  assert.match(b.wegeGame?.reports.flat().join(" ") ?? "", /Späher blockiert den Spion auf Weg 4/);
  a = await request(host, "qwixx:state");
  a = await request(host, "wege:done", { number: 1 }, move(a));
  assert.equal(a.wegeGame?.round.step, 9, "Ein veralteter Abschluss ändert nichts");
  await assert.rejects(request(guest, "room:lobby"), /läuft noch/, "Die Serie ist noch nicht entschieden");

  a = await request(host, "wege:next", { number: 1 }, move(a));
  assert.equal(a.wegeGame?.phase, "result");
  b = await request(guest, "wege:next", { number: 1 }, move(b));
  assert.equal(b.wegeGame?.phase, "planning");
  assert.equal(b.wegeGame?.number, 2);

  a = await request(host, "qwixx:state");
  a = await request(host, "wege:place", { number: 2, cells: annaArmy, priorities }, move(a));
  b = await request(guest, "wege:place", { number: 2, cells: benArmy, priorities }, move(b));
  a = await request(host, "wege:done", { number: 2 }, move(a));
  b = await request(guest, "wege:done", { number: 2 }, move(b));
  assert.equal(b.wegeGame?.phase, "finished");
  assert.equal(b.wegeGame?.seriesWinner, ben);
  assert.deepEqual(b.wegeGame?.wins, [0, 2]);

  // Nach dem Seriensieg zurück in die Lobby; eine neue Serie startet frisch.
  const back = await request(host, "room:lobby");
  assert.equal(back.phase, "lobby");
  assert.equal(back.wegeGame, undefined);
  await request(host, "room:ready");
  b = await request(guest, "room:ready");
  assert.equal(b.wegeGame?.number, 1);
  assert.deepEqual(b.wegeGame?.wins, [0, 0]);

  // Beide Sichtweisen und ein erneuter Abruf erhalten exakt den vom Raum gewürfelten Schuss.
  const duell = annaArmy.map((piece,i) => i===3 ? "bow" : piece);
  a = await request(host,"qwixx:state");
  a = await request(host,"wege:place",{number:1,cells:duell,priorities},move(a));
  b = await request(guest,"qwixx:state");
  assert.ok(!b.wegeGame?.round.players[0].roster);
  b = await request(guest,"wege:place",{number:1,cells:duell,priorities},move(b));
  a = await request(host,"qwixx:state");
  a = await request(host,"wege:done",{number:1},move(a));
  b = await request(guest,"wege:done",{number:1},move(b));
  a = await request(host,"qwixx:state");
  const shots = a.wegeGame!.round.resolutions!.flatMap(e=>e.shots);
  assert.equal(shots.filter(s=>s.kind==="bow").length,2);
  assert.deepEqual(a.wegeGame!.round,b.wegeGame!.round);
  const resumed = await request(guest,"qwixx:state");
  assert.deepEqual(resumed.wegeGame!.round,b.wegeGame!.round);
  assert.deepEqual(resumed.wegeGame!.outcome,b.wegeGame!.outcome);

  console.log("Die Fünf Wege online erfolgreich: zwei Plätze, Serienformat, verdeckte Aufstellung, private Taktikzüge, gleichzeitiger Abschluss, Serie, Lobby");
} finally {
  for (const s of sockets) s.disconnect();
  await server.close();
}

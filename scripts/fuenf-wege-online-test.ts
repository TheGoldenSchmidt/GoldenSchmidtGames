import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import type { Piece } from "../shared/fuenfWege";
import type { RoomState } from "../shared/types";

/** Die Fünf Wege über echte Sockets: Serienformat, verdeckte Aufstellung, private Tausche, gleichzeitige Taktikzüge, Serie, Lobby. */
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
function plan(soldiers: number[], extra: Array<[number, Piece]>) {
  const cells = Array<Piece | null>(25).fill(null);
  for (const i of soldiers) cells[i] = "S";
  for (const [i, k] of extra) cells[i] = k;
  return cells;
}
// Anna: stark auf Weg I und II. Ben: stark auf Weg III bis V und gewinnt mit gleichen Prioritäten 12 : 3.
const annaArmy = plan([0, 1, 2, 3, 5, 6, 7, 10, 11, 15, 16], [[4, "B"], [8, "B"], [12, "I"], [13, "A"]]);
const benArmy = plan([20, 21, 22, 23, 24, 15, 16, 17, 18, 19, 10], [[11, "B"], [12, "B"], [5, "I"], [6, "A"]]);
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
  await assert.rejects(request(host, "wege:place", { number: 1, cells: annaArmy.slice(0, 24), priorities }, move(a)), /15 Figuren/);
  a = await request(host, "qwixx:state");
  await assert.rejects(request(host, "wege:place", { number: 1, cells: annaArmy, priorities: [1, 1, 2, 3, 4] }, move(a)), /Priorität/);
  a = await request(host, "qwixx:state");
  const placeMove = move(a);
  a = await request(host, "wege:place", { number: 1, cells: annaArmy, priorities: [5, 4, 3, 2, 1] }, placeMove);
  assert.deepEqual(a.wegeGame?.round.players[0].cells, annaArmy);
  const retried = await request(host, "wege:place", { number: 1, cells: annaArmy, priorities: [5, 4, 3, 2, 1] }, placeMove);
  assert.deepEqual(retried.wegeGame?.ready, [true, false], "Eine wiederholte Zugnummer wirkt nur einmal");
  b = await request(guest, "qwixx:state");
  assert.ok(b.wegeGame?.round.players[0].cells.every(k => k === null), "Ben sieht Annas Aufstellung nicht");
  assert.deepEqual(b.wegeGame?.round.players[0].priorities, [], "Ben sieht Annas Prioritäten nicht");
  assert.deepEqual(b.wegeGame?.ready, [true, false], "Ben sieht, dass Anna fertig ist");
  assert.ok(guestUpdates.every(room => !room.wegeGame || room.wegeGame.round.players[0].cells.every(k => k === null)), "Auch Broadcasts verraten nichts");

  b = await request(guest, "wege:place", { number: 1, cells: benArmy, priorities }, move(b));
  assert.equal(b.wegeGame?.phase, "tactic");
  assert.equal(b.wegeGame?.round.step, 0, "Weg V öffnet vorne");
  assert.deepEqual(b.wegeGame?.round.players[0].cells.slice(20, 25), [null, null, null, null, null], "Annas Weg V ist vorne leer");
  assert.deepEqual(b.wegeGame?.round.players[0].open.slice(20, 25), [true, true, true, false, false]);
  assert.ok(b.wegeGame?.round.players[0].cells.slice(0, 20).every(k => k === null), "Der Rest bleibt verdeckt");

  // Tausche bleiben privat: Ben erhält dafür nicht einmal ein Update.
  a = await request(host, "qwixx:state");
  const before = guestUpdates.length;
  a = await request(host, "wege:swap", { number: 1, step: 0, a: 0, b: 4 }, move(a));
  assert.deepEqual(a.wegeGame?.round.players[0].cells.slice(0, 5), ["B", "S", "S", "S", "S"]);
  assert.equal(a.wegeGame?.round.players[0].swaps, 1);
  a = await request(host, "wege:priority", { number: 1, step: 0, a: 0, b: 1 }, move(a));
  assert.deepEqual(a.wegeGame?.round.players[0].priorities, [4, 5, 3, 2, 1]);
  await assert.rejects(request(host, "wege:swap", { number: 1, step: 0, a: 1, b: 10 }, move(a)), /verdeckte Figuren/, "Weg I ist für Figurentausche gesperrt");
  b = await request(guest, "qwixx:state");
  assert.equal(guestUpdates.length, before, "Ben erfährt nichts von Annas Tauschen");
  assert.equal(b.wegeGame?.round.players[0].swaps, 2);
  assert.deepEqual(b.wegeGame?.round.players[0].priorities, []);

  // Beide schließen gleichzeitig ab: der Abschnitt öffnet genau einmal.
  a = await request(host, "qwixx:state");
  const [first, second] = await Promise.all([
    request(host, "wege:done", { number: 1, step: 0 }, move(a)),
    request(guest, "wege:done", { number: 1, step: 0 }, move(b))
  ]);
  const step = Math.max(first.wegeGame!.round.step, second.wegeGame!.round.step);
  assert.equal(step, 1, "Weg IV öffnet vorne");
  a = await request(host, "qwixx:state");
  a = await request(host, "wege:done", { number: 1, step: 0 }, move(a));
  assert.equal(a.wegeGame?.round.step, 1, "Ein veralteter Abschluss ändert nichts");
  await assert.rejects(request(guest, "room:lobby"), /läuft noch/);

  async function finishGame(annaPriorities: number[]) {
    for (let guard = 0; guard < 20; guard++) {
      a = await request(host, "qwixx:state");
      if (a.wegeGame?.phase !== "tactic") return;
      const current = { number: a.wegeGame.number, step: a.wegeGame.round.step };
      if (!a.wegeGame.ready[0]) a = await request(host, "wege:done", current, move(a));
      b = await request(guest, "qwixx:state");
      if (b.wegeGame?.phase === "tactic" && !b.wegeGame.ready[1]) b = await request(guest, "wege:done", current, move(b));
      if (a.wegeGame?.round.step === 4) {
        b = await request(guest, "qwixx:state");
        assert.deepEqual(b.wegeGame?.round.players[0].priorities, annaPriorities, "Ab dem fünften Abschnitt sind Annas Prioritäten öffentlich");
      }
    }
    throw new Error("Die Partie endet nicht.");
  }
  await finishGame([4, 5, 3, 2, 1]);
  b = await request(guest, "qwixx:state");
  assert.equal(b.wegeGame?.phase, "result", "Nach der ersten Partie läuft die Serie weiter");
  assert.equal(b.wegeGame?.outcome?.winner, 1, "Ben gewinnt die erste Partie");
  assert.deepEqual(b.wegeGame?.wins, [0, 1]);
  assert.ok(b.wegeGame?.round.players[0].open.every(Boolean), "Nach der Partie liegt alles offen");
  await assert.rejects(request(guest, "room:lobby"), /läuft noch/, "Die Serie ist noch nicht entschieden");

  a = await request(host, "wege:next", { number: 1 }, move(a));
  assert.equal(a.wegeGame?.phase, "result");
  b = await request(guest, "wege:next", { number: 1 }, move(b));
  assert.equal(b.wegeGame?.phase, "planning");
  assert.equal(b.wegeGame?.number, 2);

  a = await request(host, "qwixx:state");
  a = await request(host, "wege:place", { number: 2, cells: annaArmy, priorities }, move(a));
  b = await request(guest, "wege:place", { number: 2, cells: benArmy, priorities }, move(b));
  await finishGame(priorities);
  b = await request(guest, "qwixx:state");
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

  console.log("Die Fünf Wege online erfolgreich: zwei Plätze, Serienformat, verdeckte Aufstellung, private Tausche, gleichzeitige Taktikzüge, Serie, Lobby");
} finally {
  for (const s of sockets) s.disconnect();
  await server.close();
}

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import type { RoomState } from "../shared/types";

/** Das Reihen Spiel über echte Sockets: Stufe, verdeckte Aufstellung je Gerät, Enthüllung, Zugnummern, Lobby. */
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

try {
  const host = await connect(), guest = await connect(), outsider = await connect();
  const [anna, ben] = [randomUUID(), randomUUID()];
  let a = await request(host, "room:create", { playerId: anna, name: "Anna", characterId: "alpha_rick_prime", gameId: "reihen-spiel" });
  assert.equal(a.config.gameId, "reihen-spiel");
  assert.equal(a.config.playerCount, 2);
  let b = await request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "alpha_morty_smith" });
  await assert.rejects(request(outsider, "room:join", { code: a.code, playerId: randomUUID(), name: "Cleo", characterId: "alpha_rick_prime" })
    .then(() => request(outsider, "room:ready")).then(() => request(host, "room:start")), /genau 2/, "Ein dritter Platz startet keine Partie");
  await request(outsider, "room:leave");
  await assert.rejects(request(host, "room:configure", { gameId: "reihen-spiel", reihenLevel: 3 }), /Stufe 1 oder 2/);
  await assert.rejects(request(guest, "room:configure", { gameId: "reihen-spiel", reihenLevel: 2 }), /Nur der Host/);
  a = await request(host, "room:configure", { gameId: "reihen-spiel", playerCount: 5, reihenLevel: 2 });
  assert.equal(a.config.playerCount, 2, "Das Reihen Spiel bleibt bei zwei Plätzen");
  assert.equal(a.config.reihenLevel, 2);
  a = await request(host, "room:configure", { gameId: "reihen-spiel", playerCount: 2 });
  assert.equal(a.config.reihenLevel, 2, "Andere Einstellungen behalten die Stufe");

  const guestUpdates: RoomState[] = [];
  guest.on("room:updated", (room: RoomState) => guestUpdates.push(room));
  await request(host, "room:ready");
  b = await request(guest, "room:ready");
  assert.equal(b.phase, "playing");
  assert.equal(b.reihenGame?.level, 2);
  assert.equal(b.reihenGame?.phase, "setup");
  a = await request(host, "qwixx:state");

  // Stufe 2: Anna setzt 8 Figuren im ersten Durchgang ein.
  await assert.rejects(request(host, "reihen:place", { lines: [5, 5, 3] }, move(a)), /1 bis 12/);
  a = await request(host, "qwixx:state");
  const placeMove = move(a);
  a = await request(host, "reihen:place", { lines: [4, 0, 4] }, placeMove);
  assert.deepEqual(a.reihenGame?.placements[0][anna], [4, 0, 4]);
  const retried = await request(host, "reihen:place", { lines: [4, 0, 4] }, placeMove);
  assert.deepEqual(retried.reihenGame?.ready, { [anna]: true, [ben]: false }, "Eine wiederholte Zugnummer wirkt nur einmal");
  b = await request(guest, "qwixx:state");
  assert.equal(b.reihenGame?.placements[0][anna], null, "Ben sieht Annas Aufstellung nicht");
  assert.equal(b.reihenGame?.ready[anna], true, "Ben sieht, dass Anna fertig ist");
  assert.ok(guestUpdates.every(room => !JSON.stringify(room.reihenGame?.placements ?? []).includes("[4,0,4]")), "Auch Broadcasts verraten nichts");

  b = await request(guest, "reihen:place", { lines: [1, 1, 1] }, move(b));
  assert.equal(b.reihenGame?.phase, "reveal");
  assert.deepEqual(b.reihenGame?.placements[0][anna], [], "Vor dem Enthüllen bleibt alles verdeckt");

  // Beide tippen gleichzeitig auf „Linie 1 enthüllen“: gezählt wird einmal.
  a = await request(host, "qwixx:state");
  const [first, second] = await Promise.all([
    request(host, "reihen:reveal", { round: 1, line: 0 }, move(a)),
    request(guest, "reihen:reveal", { round: 1, line: 0 }, move(b))
  ]);
  assert.equal(first.reihenGame?.revealed, 1);
  assert.equal(second.reihenGame?.revealed, 1);
  assert.deepEqual(second.reihenGame?.scores, { [anna]: 1, [ben]: 0 });
  assert.deepEqual(second.reihenGame?.placements[0][anna], [4]);
  a = first; b = second;
  a = await request(host, "reihen:reveal", { round: 1, line: 1 }, move(a));
  b = await request(guest, "qwixx:state");
  b = await request(guest, "reihen:reveal", { round: 1, line: 2 }, move(b));
  assert.deepEqual(b.reihenGame?.scores, { [anna]: 2, [ben]: 1 });
  b = await request(guest, "reihen:continue", { round: 1 }, move(b));
  assert.equal(b.reihenGame?.round, 2);
  assert.equal(b.reihenGame?.phase, "setup");

  // Durchgang 2: Rest einsetzen; Anna hat noch 5, Ben noch 10 Figuren.
  a = await request(host, "qwixx:state");
  await assert.rejects(request(host, "reihen:place", { lines: [10, 0, 0] }, move(a)), /genau 5/);
  a = await request(host, "qwixx:state");
  a = await request(host, "reihen:place", { lines: [0, 5, 0] }, move(a));
  b = await request(guest, "qwixx:state");
  assert.equal(b.reihenGame?.placements[1][anna], null, "Der zweite Durchgang ist wieder verdeckt");
  assert.deepEqual(b.reihenGame?.placements[0][anna], [4, 0, 4], "Der erste Durchgang bleibt aufgedeckt");
  b = await request(guest, "reihen:place", { lines: [10, 0, 0] }, move(b));
  for (let line = 0; line < 3; line++) b = await request(guest, "reihen:reveal", { round: 2, line }, move(b));
  await assert.rejects(request(guest, "room:lobby"), /läuft noch/);
  b = await request(guest, "reihen:continue", { round: 2 }, move(b));
  assert.equal(b.reihenGame?.phase, "finished");
  assert.equal(b.reihenGame?.winner, anna);
  assert.deepEqual(b.reihenGame?.scores, { [anna]: 3, [ben]: 2 });

  // Nach dem Ende zurück in die Lobby; eine neue Partie startet frisch.
  const back = await request(host, "room:lobby");
  assert.equal(back.phase, "lobby");
  assert.equal(back.reihenGame, undefined);
  await request(host, "room:ready");
  b = await request(guest, "room:ready");
  assert.equal(b.reihenGame?.round, 1);
  assert.deepEqual(b.reihenGame?.scores, { [anna]: 0, [ben]: 0 });

  console.log("Das Reihen Spiel online erfolgreich: zwei Plätze, Stufenwahl, verdeckte Aufstellung je Gerät, gleichzeitiges Enthüllen, zwei Durchgänge, Lobby");
} finally {
  for (const s of sockets) s.disconnect();
  await server.close();
}

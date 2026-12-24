import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import { RACE_ROW } from "../shared/race";
import type { RoomState } from "../shared/types";

/** Online-Rennen über echte Sockets: Einstellungen, gemeinsamer Start, Weitergabe der Fahrmeldungen, Wiederbeitritt, Ende und Lobby. */
const server = createSpielraumServer(), port = await server.listen(0), sockets: Socket[] = [];
const request = <T = RoomState>(s: Socket, event: string, payload?: unknown) => new Promise<T>((resolve, reject) => {
  const callback = (err: Error | null, r: { ok: boolean; data?: T; error?: string }) => err ? reject(err) : !r.ok ? reject(new Error(r.error)) : resolve(r.data!);
  s.timeout(5000).emit(event, ...(payload === undefined ? [] : [payload]), callback);
});
async function connect() {
  const s = io(`http://127.0.0.1:${port}`, { transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(s);
  await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); }); return s;
}
const state = (s: Socket) => request(s, "qwixx:state");
const next = <T>(s: Socket, event: string, fits: (value: T) => boolean = () => true) => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => { s.off(event, hear); reject(new Error(`${event} blieb aus`)); }, 6000);
  function hear(value: T) { if (!fits(value)) return; clearTimeout(timer); s.off(event, hear); resolve(value); }
  s.on(event, hear);
});
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const row = (seat: number, way: number) => { const values = Array<number>(RACE_ROW).fill(0); values[0] = seat; values[13] = way; return values; };

try {
  const host = await connect(); let guest = await connect();
  const [anna, ben] = [randomUUID(), randomUUID()];
  let a = await request(host, "room:create", { playerId: anna, name: "Anna", characterId: "rig_malik", gameId: "kart" });
  await assert.rejects(request(host, "room:configure", { gameId: "kart", race: { races: 4 } }), /Ungültige Rennen/);
  a = await request(host, "room:configure", { gameId: "kart", playerCount: 2, race: { size: "kurz" } });
  a = await request(host, "room:configure", { gameId: "kart", playerCount: 2, race: { races: 3 } });
  assert.deepEqual(a.config.race, { races: 3, pool: "gemischt", size: "kurz", bots: true }, "Einzelne Einstellungen ändern nur sich");
  let b = await request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "rig_max" });
  const token = b.sessionToken;
  await request(host, "room:ready"); b = await request(guest, "room:ready");
  assert.deepEqual([b.phase, b.raceGame?.phase, b.raceGame?.stops.length, b.raceGame?.seats.length], ["playing", "loading", 3, 6]);

  // Start erst, wenn beide aufgebaut haben.
  await request(host, "race:ready", { race: 0 });
  await pause(250);
  assert.equal((await state(host)).raceGame?.phase, "loading");
  const started = next<RoomState>(host, "room:updated", room => room.raceGame?.phase === "racing");
  await request(guest, "race:ready", { race: 0 });
  a = await started;
  assert.ok(a.raceGame!.startIn! > 3000 && a.raceGame!.startIn! <= 4000);
  assert.equal(a.raceGame!.pilot, anna);

  // Fahrmeldungen gehen sofort an die anderen, nie zurück; fremde Plätze verwirft der Raum.
  let echoed = 0; host.on("race:state", () => echoed++);
  const heard = next<{ rows: number[]; clock: number }>(guest, "race:state");
  host.emit("race:state", { race: 0, clock: 1.5, rows: [...row(0, 12), ...row(2, 30)], events: [] });
  assert.deepEqual((await heard).rows.slice(0, RACE_ROW), row(0, 12));
  const news = next<{ events: number[] }>(host, "race:news");
  guest.emit("race:news", { race: 0, clock: 1.6, rows: row(1, 9), events: [100, 1, 24, -1, 100001, 5, 1, 0] });
  assert.equal((await news).events[4], 100001);
  let wrong = 0; host.on("race:news", () => wrong++);
  guest.emit("race:news", { race: 0, clock: 1.7, rows: row(0, 999), events: [] });
  guest.emit("race:news", { race: 0, clock: 1.8, rows: row(2, 999), events: [] });
  await state(guest); await pause(60);
  assert.deepEqual([wrong, echoed], [0, 0]);
  await assert.rejects(request(guest, "race:goal", { race: 0, seat: 1, time: 50 }), /Ungültige Zielzeit/);
  for (const event of ["race:next", "race:end"]) await assert.rejects(request(guest, event, event === "race:next" ? { race: 0 } : undefined), /Host/);

  // Bens Handy lädt neu: Mit seinem Schlüssel bekommt er Ort und Uhr des laufenden Rennens zurück.
  await pause(Math.max(0, a.raceGame!.startIn! + 200));
  guest.disconnect(); guest = await connect();
  await assert.rejects(request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "rig_max", sessionToken: randomUUID() }), /ursprüngliche Sitzung/);
  b = await request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "rig_max", sessionToken: token });
  assert.ok(b.raceGame!.startIn! < 0);
  assert.equal(b.raceGame!.rows[1]?.[13], 9);
  await assert.rejects(request(host, "room:lobby"), /läuft noch/);

  // Der Host beendet den Grand Prix, danach geht es zurück in die Lobby.
  await request(host, "race:end");
  b = await state(guest);
  assert.deepEqual([b.raceGame?.phase, b.raceGame?.winners], ["finished", []]);
  a = await request(host, "room:lobby");
  assert.deepEqual([a.phase, a.raceGame, a.config.race?.size], ["lobby", undefined, "kurz"]);
  await request(host, "room:configure", { gameId: "tricky-tracks", playerCount: 2, race: { races: 1, pool: "fest", size: "lang" } });
  await request(host, "room:ready"); b = await request(guest, "room:ready");
  assert.deepEqual([b.raceGame?.kind, b.raceGame?.seats.length, b.raceGame?.stops], ["tricky", 2, [{ track: 3, number: 0 }]]);
  console.log("Online-Rennen geprüft");
} finally {
  sockets.forEach(s => s.disconnect());
  await server.close();
}

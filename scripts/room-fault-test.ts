import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import { RoomStore } from "../server/roomStore";
import type { PartyAction } from "../shared/party";
import type { Ack, RoomState } from "../shared/types";

/**
 * A game step that keeps failing (here: a stored minigame state a rules error could leave behind)
 * stays in its room: other rooms keep their connections, the store stays available, and the broken
 * game ends for its own players after a short while instead of dropping everybody again and again.
 */
// One shared in-memory database for both server starts; `keeper` holds it open in between.
const config = { url: "file::memory:?cache=shared" }, keeper = new RoomStore(config);
const sockets: Socket[] = [];
let server = createSpielraumServer(new RoomStore(config)), origin = `http://127.0.0.1:${await server.listen(0)}`;
async function connect() {
  const socket = io(origin, { transports: ["websocket"], forceNew: true, reconnection: false });
  sockets.push(socket);
  await new Promise<void>((ok, fail) => { socket.once("connect", ok); socket.once("connect_error", fail); });
  return socket;
}
async function request(s: Socket, event: string, payload?: object) {
  const response: Ack<RoomState> = payload === undefined ? await s.timeout(3000).emitWithAck(event) : await s.timeout(3000).emitWithAck(event, payload);
  assert.ok(response.ok, response.error); return response.data!;
}
async function act(s: Socket, room: RoomState, id: string, action: PartyAction) {
  const current = await request(s, "qwixx:state");
  return request(s, "party:action", { token: room.partyToken, seq: (current.partyGame!.seq[id] ?? 0) + 1, phaseId: current.partyGame!.phaseId, action });
}
/** A free Sumo Smash for two, already running. */
async function sumoRoom(prefix: string) {
  const a = await connect(), b = await connect();
  const host = await request(a, "room:create", { playerId: `${prefix}-host`, name: "Ada", characterId: "alpha_rick_prime" });
  const guest = await request(b, "room:join", { code: host.code, playerId: `${prefix}-guest`, name: "Ben", characterId: "alpha_korvo" });
  await request(a, "room:configure", { gameId: "free-minigame", playerCount: 2, minigames: { rounds: 1, miniId: "sumo" } });
  await request(a, "room:ready"); const started = await request(b, "room:ready");
  const seats = { a, b, code: host.code, host: { ...host, partyToken: (await request(a, "qwixx:state")).partyToken }, guest: { ...guest, partyToken: started.partyToken } };
  // Web look: nothing to load; both ready, the match runs.
  await act(a, seats.host, `${prefix}-host`, { type: "look", renderer: "web", view: "top" });
  await act(a, seats.host, `${prefix}-host`, { type: "ready" });
  const playing = await act(b, seats.guest, `${prefix}-guest`, { type: "ready" });
  assert.equal(playing.partyGame!.phase, "mini-play");
  return seats;
}

try {
  const broken = await sumoRoom("broken");
  broken.a.disconnect(); broken.b.disconnect();
  await server.close();
  // Damage the stored match the way a rules error could leave it: its step throws from now on.
  const store = new RoomStore(config);
  const saved = (await store.load(true)).find(r => r.room.code === broken.code)!;
  (saved.room.partyGame!.mini!.match!.game as { fighters: object }).fighters = {};
  await store.save(new Map([[broken.code, saved]]));
  store.close();

  server = createSpielraumServer(new RoomStore(config)); origin = `http://127.0.0.1:${await server.listen(0)}`;
  const healthy = await sumoRoom("healthy");
  let dropped = 0;
  for (const s of [healthy.a, healthy.b]) s.on("disconnect", () => dropped++);
  // The broken room's players come back: their game resumes and its step fails on every tick.
  const ba = await connect(), bb = await connect();
  let aborted: RoomState | undefined;
  ba.on("room:updated", (room: RoomState) => { if (room.code === broken.code && room.partyGame?.phase === "aborted") aborted = room; });
  await request(ba, "room:join", { code: broken.code, playerId: "broken-host", sessionToken: broken.host.sessionToken });
  await request(bb, "room:join", { code: broken.code, playerId: "broken-guest", sessionToken: broken.guest.sessionToken });
  const deadline = Date.now() + 8000;
  while (!aborted) { assert.ok(Date.now() < deadline, "Die kaputte Partie wurde nicht beendet"); await delay(100); }
  assert.equal(aborted.partyGame!.mini, undefined, "Ohne das kaputte Minispiel lässt sich die Ansicht wieder bauen");
  // Meanwhile the healthy room keeps its connections and keeps playing.
  assert.equal(dropped, 0, "Andere Räume bleiben verbunden");
  assert.ok((await fetch(origin + "/api/health")).ok, "Speicher bleibt verfügbar");
  const state = await request(healthy.a, "qwixx:state");
  assert.equal(state.partyGame!.phase, "mini-play"); assert.ok(state.partyGame!.mini!.match!.time > 0, "Der gesunde Raum läuft weiter");
  await act(healthy.b, healthy.guest, "healthy-guest", { type: "finish" });
  assert.equal((await request(healthy.a, "qwixx:state")).partyGame!.phase, "finished");
  console.log("Raumfehler isoliert: kaputter Spielschritt beendet nur seine Partie, andere Räume bleiben verbunden, Speicher verfügbar.");
} finally {
  sockets.forEach(s => s.disconnect());
  await server.close();
  keeper.close();
}

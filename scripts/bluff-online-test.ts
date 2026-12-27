import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import type { Ack, RoomState } from "../shared/types";

const server = createSpielraumServer(), port = await server.listen(0);
const sockets: Socket[] = [];
async function connect() {
  const socket = io(`http://127.0.0.1:${port}`, { transports: ["websocket"], forceNew: true, reconnection: false });
  sockets.push(socket);
  await new Promise<void>((ok, fail) => { socket.once("connect", ok); socket.once("connect_error", fail); });
  return socket;
}
async function request(socket: Socket, event: string, ...args: unknown[]) {
  const result: Ack<RoomState> = await socket.timeout(5000).emitWithAck(event, ...args);
  if (!result.ok || !result.data) throw new Error(result.error);
  return result.data;
}
const state = (s: Socket) => request(s, "qwixx:state");
const move = (r: RoomState) => ({ code: r.code, moveSequence: r.moveSequence! + 1, id: randomUUID() });
const act = async (s: Socket, action: string, index: number, value?: unknown) =>
  request(s, "bluff:move", { action, index, value }, move(await state(s)));

try {
  const team = await Promise.all(Array.from({ length: 6 }, connect));
  const [host, guest] = team;
  const ids = team.map(() => randomUUID());
  const profile = (i: number) => ({ playerId: ids[i], name: `Spieler ${i + 1}`, characterId: "rig_max" });
  const { code } = await request(host, "room:create", { ...profile(0), gameId: "bluff" });
  await assert.rejects(request(host, "room:configure", { bluffLength: 4 }), /Runden/);
  await request(host, "room:configure", { bluffLength: 3 });
  let token: string | undefined;
  for (let i = 1; i < team.length; i++) token = (await request(team[i], "room:join", { ...profile(i), code })).sessionToken;
  await assert.rejects(request(guest, "room:configure", { bluffLength: 6 }), /Nur der Host/);
  const seen: RoomState[] = [];
  guest.on("room:updated", room => seen.push(room));
  for (const phone of team) await request(phone, "room:ready");
  const start = await state(host);
  assert.deepEqual([start.config.playerCount, start.bluffGame?.length, start.bluffGame?.rounds.length], [6, 3, 1]);
  await assert.rejects(act(host, "next", 0), /Spielphase/);
  await assert.rejects(act(guest, "next", 0), /Nur der Host/);
  await assert.rejects(act(guest, "other", 0), /Unbekannte Aktion/);
  const written = { action: "write", index: 0, value: "Fantasie 0" }, meta = move(start);
  for (let i = 0; i < 2; i++) {
    const reply = await request(host, "bluff:move", written, meta);
    assert.equal(reply.bluffGame?.answers[ids[0]], written.value);
  }
  await assert.rejects(act(host, "write", 0, "Anders"), /bereits/);
  assert.equal((await state(guest)).bluffGame!.answers[ids[0]], "");
  const used = new Set<string>();
  for (let index = 0; index < 3; index++) {
    for (let i = index === 0 ? 1 : 0; i < team.length; i++) await act(team[i], "write", index, `Fantasie ${i}`);
    const ballot = (await state(host)).bluffGame!;
    used.add(ballot.rounds[index].text);
    assert.equal(ballot.phase, "vote");
    assert.equal(ballot.choices.length, 7);
    const own = ballot.choices.indexOf(written.value), truth = ballot.choices.findIndex(text => !text.startsWith("Fantasie "));
    await assert.rejects(act(host, "vote", index, own), /eigene/);
    await act(host, "vote", index, truth);
    await assert.rejects(act(host, "vote", index, truth), /bereits/);
    if (!index) {
      team[5].disconnect();
      team[5] = await connect();
      const resumed = await request(team[5], "room:join", { code, ...profile(5), sessionToken: token });
      assert.equal(resumed.bluffGame!.answers[ids[5]], "Fantasie 5");
      assert.ok(resumed.bluffGame!.choices.every((text, i) => text === ballot.choices[i]));
      assert.equal(resumed.bluffGame!.votes[ids[0]], null);
    }
    await Promise.all(team.slice(1).map(phone => act(phone, "vote", index, own)));
    const result = (await state(guest)).bluffGame!;
    assert.equal(result.phase, "reveal");
    assert.equal(result.scores[ids[0]], (index + 1) * 7);
    assert.ok(result.rounds[index].solution === ballot.choices[truth]);
    await assert.rejects(act(guest, "next", index), /Nur der Host/);
    await act(host, "next", index);
  }
  assert.ok(seen.some(r => r.bluffGame?.phase === "vote"));
  for (const room of seen) {
    assert.equal(room.quizSeen, undefined);
    const game = room.bluffGame;
    if (!game || game.phase === "reveal" || game.phase === "finished") continue;
    const round = game.rounds[game.index];
    assert.deepEqual([round.id, round.url, round.solution, game.answers[ids[0]], game.votes[ids[0]]], ["", "", "", "", null]);
    assert.equal(game.rounds.length, game.index + 1);
    if (game.phase === "write") assert.equal(game.choices.length, 0);
  }
  assert.deepEqual((await state(guest)).bluffGame!.winners, [ids[0]]);
  assert.equal((await request(guest, "room:lobby")).bluffGame, undefined);
  for (const phone of team) await request(phone, "room:ready");
  const again = (await state(guest)).bluffGame!;
  assert.ok(!used.has(again.rounds[0].text));
  assert.equal(again.scores[ids[0]], 0);
  console.log("Bluffbande online erfolgreich: sechs Handys, Verdeckung, Doppelzug, Wiederbeitritt, Ergebnis und neue Partie");
} finally {
  for (const socket of sockets) socket.disconnect();
  await server.close();
}

import assert from "node:assert/strict";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import type { GameId, RoomState } from "../shared/types";

/** Plätze und Host über echte Sockets: überzählige Personen, Aussetzen, Getrennte beim Start, Ausfall aller Handys. */
const server = createSpielraumServer(), port = await server.listen(0), sockets: Socket[] = [];
const request = <T = RoomState>(s: Socket, event: string, payload?: object) => new Promise<T>((resolve, reject) =>
  s.timeout(5000).emit(event, ...(payload ? [payload] : []), (err: Error | null, r: { ok: boolean; data?: T; error?: string }) =>
    err ? reject(err) : !r.ok ? reject(new Error(r.error)) : resolve(r.data!)));
async function connect() {
  const s = io(`http://127.0.0.1:${port}`, { transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(s);
  await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); }); return s;
}
const look = (s: Socket) => request(s, "qwixx:state");
interface Phone { id: string; s: Socket; token: string; code: string }
/** Ein Raum mit `names`; die erste Person ist Host. */
async function lobby(names: string[], gameId: GameId): Promise<Phone[]> {
  const phones: Phone[] = [];
  for (const id of names) {
    const s = await connect(), who = { playerId: id, name: id, characterId: "alpha_korvo" };
    const room = phones.length ? await request(s, "room:join", { ...who, code: phones[0].code }) : await request(s, "room:create", { ...who, gameId });
    phones.push({ id, s, token: room.sessionToken!, code: room.code });
  }
  return phones;
}
async function drop(phone: Phone, witness?: Phone) {
  phone.s.disconnect();
  for (let i = 0; i < 100; i++) {
    if (!witness) { await new Promise(done => setTimeout(done, 60)); return; }
    if ((await look(witness.s)).players.find(p => p.id === phone.id)?.connected === false) return;
    await new Promise(done => setTimeout(done, 10));
  }
  assert.fail(`${phone.id} gilt noch als verbunden`);
}
async function back(phone: Phone) {
  phone.s = await connect();
  return request(phone.s, "room:join", { code: phone.code, playerId: phone.id, sessionToken: phone.token, resumeOnly: true });
}
const ready = (phone: Phone) => request(phone.s, "room:ready");

try {
  // Wer dazukommt, bekommt einen Platz, solange das Spiel es zulässt.
  let [ada, ben, cleo] = await lobby(["ada", "ben", "cleo"], "qwixx");
  let room = await look(ada.s);
  assert.equal(room.config.playerCount, 3, "Die dritte Person erhöht die Spielerzahl von selbst");
  room = await request(ada.s, "room:configure", { gameId: "golden-kombat" });
  assert.equal(room.config.playerCount, 2);
  room = await request(ada.s, "room:configure", { gameId: "qwixx" });
  assert.equal(room.config.playerCount, 3, "Nach dem Wechsel zu einem größeren Spiel haben wieder alle Platz");

  // Mehr Personen als Plätze: Der Host und die zuerst Bereiten spielen, die übrigen setzen aus.
  await request(ada.s, "room:configure", { gameId: "golden-kombat" });
  room = await ready(cleo);
  assert.equal(room.phase, "lobby");
  await assert.rejects(ready(ben), /Plätze sind vergeben/, "Der Platz des Hosts bleibt frei");
  room = await ready(ada);
  assert.equal(room.phase, "playing", "Eine überzählige Person blockiert den Start nicht");
  assert.deepEqual(room.partyGame!.players.map(p => p.id), ["ada", "cleo"]);
  room = await look(ben.s);
  assert.deepEqual(room.sittingOut, ["ben"]);
  assert.equal(room.partyGame, undefined, "Wer aussetzt, bekommt keinen Spielstand");
  assert.equal(room.gameOver, false);
  await assert.rejects(request(ben.s, "party:action", { token: ben.token, phaseId: 1, seq: 1, action: { type: "ready" } }));

  // Geht jemand, der aussetzt, läuft die Partie weiter; der Platz im Raum bleibt.
  await drop(ben, ada);
  assert.equal((await look(ada.s)).partyGame!.pausedAt, 0, "Aussetzende halten die Partie nicht an");
  room = await back(ben);
  assert.equal(room.phase, "playing");
  // Der Host verlässt die Partie: Die Rolle geht an jemanden, der mitspielt.
  await drop(ada, ben);
  assert.equal((await look(ben.s)).hostId, "cleo");
  room = await back(ada);
  assert.equal(room.hostId, "ada", "Kommt der Host kurz darauf zurück, hat er seine Rolle wieder");
  const game = room.partyGame!;
  await request(ada.s, "party:action", { token: ada.token, phaseId: game.phaseId, seq: (game.seq.ada ?? 0) + 1, action: { type: "abort" } });
  assert.equal((await look(ben.s)).gameOver, true);
  room = await request(ben.s, "room:lobby");
  assert.equal(room.phase, "lobby");
  assert.equal(room.sittingOut, undefined);

  // Beim Start getrennt: Der Platz bleibt, die Rückkehr führt während der Partie zum Zuschauerplatz und danach in die Lobby.
  await request(ada.s, "room:configure", { gameId: "qwixx" });
  await drop(cleo, ada);
  await request(ada.s, "room:configure", { playerCount: 2 });
  await ready(ada); room = await ready(ben);
  assert.equal(room.phase, "playing");
  assert.deepEqual(room.sittingOut, ["cleo"]);
  room = await back(cleo);
  assert.equal(room.phase, "playing");
  assert.equal(room.game, undefined);

  const [dora, emil, finn] = await lobby(["dora", "emil", "finn"], "quiz");
  // Alle Handys fallen aus: Wer zuerst zurück ist, kann weitermachen; der alte Host bekommt die Rolle zurück.
  await drop(dora, emil); await drop(finn, emil); await drop(emil);
  room = await back(finn);
  assert.equal(room.hostId, "finn", "Nach dem Ausfall aller Handys fehlt kein Host");
  await request(finn.s, "room:configure", { quizLength: 8 });
  room = await back(emil);
  assert.equal(room.hostId, "finn");
  room = await back(dora);
  assert.equal(room.hostId, "dora");
  assert.equal(room.config.playerCount, 3);

  // Host-Rolle bewusst weitergeben: nur der Host, nur in der Lobby, nur an Verbundene; die Rückkehr holt sie nicht zurück.
  const [gina, hugo, ines] = await lobby(["gina", "hugo", "ines"], "qwixx");
  const hand = (from: Phone, playerId: unknown) => request(from.s, "room:host", { playerId });
  await assert.rejects(hand(hugo, "hugo"), /Nur der Host/, "Niemand nimmt sich die Rolle selbst");
  for (const nobody of ["gina", "fremd", undefined, { id: "hugo" }]) await assert.rejects(hand(gina, nobody), /nicht verbunden/);
  await drop(ines, gina);
  await assert.rejects(hand(gina, "ines"), /nicht verbunden/);
  await back(ines);
  // Fällt der Host aus und gibt die Vertretung die Rolle weiter, gilt diese Entscheidung.
  await drop(gina, hugo);
  assert.equal((await look(hugo.s)).hostId, "hugo");
  assert.equal((await hand(hugo, "ines")).hostId, "ines");
  assert.equal((await back(gina)).hostId, "ines");
  await assert.rejects(request(hugo.s, "room:configure", { gameId: "durak" }), "Mit der Rolle gehen auch die Rechte");
  assert.equal((await request(ines.s, "room:configure", { gameId: "durak" })).config.gameId, "durak");
  for (const phone of [gina, hugo, ines]) room = await ready(phone);
  assert.equal(room.phase, "playing");
  await assert.rejects(hand(ines, "gina"), /nur in der Lobby/);

  // Zu siebt an einem Sechsertisch: sechs spielen, eine Person setzt aus.
  const seven = await lobby(["s1", "s2", "s3", "s4", "s5", "s6", "s7"], "party");
  assert.equal((await look(seven[0].s)).config.playerCount, 6);
  for (const phone of seven.slice(1, 6)) await ready(phone);
  await assert.rejects(ready(seven[6]), /Plätze sind vergeben/);
  room = await ready(seven[0]);
  assert.equal(room.phase, "playing");
  assert.equal(room.partyGame!.players.length, 6);
  assert.deepEqual(room.sittingOut, ["s7"]);
  console.log("Lobby: Plätze wachsen mit, Überzählige setzen aus, Getrennte kommen zurück, der Host fehlt nie und gibt seine Rolle weiter.");
} finally { sockets.forEach(s => s.disconnect()); await server.close(); }

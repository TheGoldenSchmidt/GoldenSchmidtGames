import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createSpielraumServer } from "../server/index";
import { QUIZ_PACK } from "../shared/quizPack";
import type { RoomState } from "../shared/types";

/** Goldwissen über echte Sockets: Länge, verdeckte Antworten je Gerät, Host-Tempo, Zugnummern, Wiederbeitritt, neue Fragen nach der Lobby. */
const server = createSpielraumServer(), port = await server.listen(0), sockets: Socket[] = [];
const request = <T = RoomState>(s: Socket, event: string, payload?: unknown, move?: object) => new Promise<T>((resolve, reject) => {
  const callback = (err: Error | null, r: { ok: boolean; data?: T; error?: string }) => err ? reject(err) : !r.ok ? reject(new Error(r.error)) : resolve(r.data!);
  s.timeout(5000).emit(event, ...[payload, move].filter(value => value !== undefined), callback);
});
async function connect() {
  const s = io(`http://127.0.0.1:${port}`, { transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(s);
  await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); }); return s;
}
const move = (room: RoomState) => ({ code: room.code, moveSequence: (room.moveSequence ?? 0) + 1, id: randomUUID() });
const state = (s: Socket) => request(s, "qwixx:state");
const act = async (s: Socket, event: string, payload: object) => request(s, event, payload, move(await state(s)));
/** Die Lösung kennt nur der Test: Er sucht die Frage im Paket. */
const solve = (room: RoomState) => {
  const round = room.quizGame!.rounds.at(-1)!;
  const question = QUIZ_PACK.find(q => q.text === round.text && (q.kind === "estimate" || q.answers.every(answer => round.answers.includes(answer)) && q.clues?.join() === round.clues?.join()))!;
  return question.kind === "estimate" ? question.solution : round.answers.indexOf(question.answers[0]);
};

try {
  const host = await connect(); let guest = await connect();
  const [anna, ben] = [randomUUID(), randomUUID()];
  let a = await request(host, "room:create", { playerId: anna, name: "Anna", characterId: "alpha_rick_prime", gameId: "quiz" });
  assert.equal(a.config.gameId, "quiz");
  await assert.rejects(request(host, "room:configure", { gameId: "quiz", quizLength: 10 }), /8, 12 oder 16/);
  a = await request(host, "room:configure", { gameId: "quiz", playerCount: 2, quizLength: 8 });
  assert.equal(a.config.quizLength, 8);
  a = await request(host, "room:configure", { gameId: "quiz", playerCount: 2 });
  assert.equal(a.config.quizLength, 8, "Andere Einstellungen behalten die Länge");
  await assert.rejects(request(host, "room:configure", { gameId: "quiz", quizTopics: "raten" }), /Wissen, Logik oder beides/);
  a = await request(host, "room:configure", { gameId: "quiz", playerCount: 2, quizTopics: "beides" });
  assert.deepEqual([a.config.quizTopics, a.config.quizLength], ["beides", 8]);
  let b = await request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "alpha_morty_smith" });
  await assert.rejects(request(guest, "room:configure", { gameId: "quiz", quizLength: 16 }), /Nur der Host/);
  const token = b.sessionToken, seen: RoomState[] = [];
  guest.on("room:updated", (room: RoomState) => seen.push(room));
  await request(host, "room:ready");
  b = await request(guest, "room:ready");
  assert.equal(b.phase, "playing");
  assert.equal(b.quizGame?.length, 8);
  assert.equal(b.quizGame?.rounds.length, 1);
  assert.equal(b.quizSeen, undefined);

  // Verdeckte Antwort, wiederholte Zugnummer, kein Ändern.
  const right = solve(b), answer = move(await state(host));
  a = await request(host, "quiz:answer", { index: 0, value: right }, answer);
  assert.equal(a.quizGame?.answers[anna], right);
  a = await request(host, "quiz:answer", { index: 0, value: right }, answer);
  assert.equal(a.quizGame?.phase, "question", "Eine wiederholte Zugnummer wirkt nur einmal");
  await assert.rejects(act(host, "quiz:answer", { index: 0, value: 0 }), /steht bereits fest/);
  b = await state(guest);
  assert.deepEqual([b.quizGame?.answers[anna], b.quizGame?.answered[anna], b.quizGame?.rounds[0].solution, b.quizGame?.rounds[0].id], [null, true, null, ""]);
  assert.ok(seen.filter(room => room.quizGame?.phase === "question").every(room => room.quizGame!.answers[anna] === null && room.quizGame!.rounds.at(-1)!.solution === null && !room.quizSeen), "Auch Broadcasts verraten nichts");
  for (const event of ["quiz:reveal", "quiz:next"]) await assert.rejects(act(guest, event, { index: 0 }), /Nur der Host/);

  // Ben verliert die Verbindung; Anna löst auf, Ben kehrt mit seinem Sitzungsschlüssel zurück.
  guest.disconnect();
  a = await act(host, "quiz:reveal", { index: 0 });
  assert.deepEqual(a.quizGame?.scores, { [anna]: 2, [ben]: 0 });
  guest = await connect();
  b = await request(guest, "room:join", { code: a.code, playerId: ben, name: "Ben", characterId: "alpha_morty_smith", sessionToken: token });
  assert.equal(b.quizGame?.phase, "reveal");
  b = await act(guest, "quiz:report", { index: 0 });
  assert.equal(b.quizGame?.reported.length, 1);
  await assert.rejects(request(host, "room:lobby"), /läuft noch/);

  const played = new Set([b.quizGame!.rounds[0].text + b.quizGame!.rounds[0].answers.toSorted()]);
  for (let index = 1; index < 8; index++) {
    a = await act(host, "quiz:next", { index: index - 1 });
    assert.equal(a.quizGame?.index, index);
    const value = solve(a);
    await act(host, "quiz:answer", { index, value });
    b = await act(guest, "quiz:answer", { index, value });
    assert.equal(b.quizGame?.phase, "reveal", "Haben alle geantwortet, löst sich die Frage auf");
    played.add(b.quizGame!.rounds[index].text + b.quizGame!.rounds[index].answers.toSorted());
  }
  a = await act(host, "quiz:next", { index: 7 });
  assert.equal(a.quizGame?.phase, "finished");
  assert.deepEqual(a.quizGame?.winners, [anna]);

  assert.equal(a.quizGame?.rounds.filter(round => round.category === "Logik").length, 2, "Beides: zwei Rätsel in acht Fragen");

  const back = await request(host, "room:lobby");
  await request(host, "room:configure", { gameId: "quiz", playerCount: 2, quizTopics: "logik" });
  assert.equal(back.quizGame, undefined);
  await request(host, "room:ready");
  b = await request(guest, "room:ready");
  assert.deepEqual(b.quizGame?.scores, { [anna]: 0, [ben]: 0 });
  assert.ok(!played.has(b.quizGame!.rounds[0].text + b.quizGame!.rounds[0].answers.toSorted()), "Die nächste Partie bringt neue Fragen");
  assert.ok(b.quizGame?.rounds[0].category === "Logik" && b.quizGame.rounds[0].clues?.length, "Nur Logik: gleich die erste Frage ist ein Rätsel");

  console.log("Goldwissen online erfolgreich: Länge, Fragenart, verdeckte Antworten, Host-Tempo, Zugnummern, Wiederbeitritt, Meldung, neue Fragen nach der Lobby");
} finally {
  for (const s of sockets) s.disconnect();
  await server.close();
}

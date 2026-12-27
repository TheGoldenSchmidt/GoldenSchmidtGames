import assert from "node:assert/strict";
import { advanceMatch, botMatchInput, createMatch, matchStandings, publicMatch, removeMatchPlayer, setMatchControl } from "../shared/matches/framework";
import { DG, freeSpot, routeTo, STALLS, targetOf, type DoppelGame } from "../shared/matches/doppelgaenger";
import { NEUTRAL_MATCH_INPUT, type MatchInput, type MatchState } from "../shared/matches/types";
import { createPartyGame, partyMiniResults, publicParty, tickParty } from "../shared/party";
import { PartyBotDriver } from "../shared/partyBots";
import { isPlayableMini, isWorkshopMini, miniPool } from "../shared/minigameCatalog";

type S = MatchState<DoppelGame>;
const make = (count = 3, seed = 5) => createMatch("doppelgaenger", Array.from({ length: count }, (_, i) => ({ id: `p${i}`, style: i })), seed) as S;
const seqs = new WeakMap<S, number>();
/** One packet of a device; `strike` unmasks that figure. */
function send(s: S, id: string, values: Partial<MatchInput> = {}, strike?: number) {
  const p = s.players.find(q => q.id === id)!, n = Math.max(seqs.get(s) ?? 0, p.inputSeq) + 1; seqs.set(s, n);
  setMatchControl(s, id, { ...NEUTRAL_MATCH_INPUT, ...values, ca: p.usedA, cb: p.usedB, cn: p.usedN + (strike === undefined ? 0 : 1), n: strike ?? 0 }, n, s.time);
}
const tick = (s: S) => { advanceMatch(s, s.time + 50); };
const run = (s: S, ms: number, each?: () => void) => { const end = s.time + ms; while (s.time < end && !s.done) { each?.(); tick(s); } };
const me = (s: S, id: string) => s.game.people[id];
const fig = (s: S, id: string) => s.game.figures[me(s, id).figure];
const owned = (s: S) => new Set(Object.values(s.game.people).map(p => p.figure));
const extraIndex = (s: S, skip = 0) => s.game.figures.map((_, i) => i).filter(i => !owned(s).has(i))[skip];
const points = (s: S, id: string) => matchStandings(s).find(r => r.id === id)!.score;
/** Quiet square: all extras stand in the bottom row, the coins lie in the far corner. */
function calm(s: S) {
  let n = 0;
  s.game.figures.forEach((f, i) => { s.game.extras![i].standUntil = 1e9; if (!owned(s).has(i)) Object.assign(f, { x: .6 + n++ * .8, y: 23.4, a: 0 }); });
  s.game.coins.forEach((c, i) => Object.assign(c, { x: 15.3, y: .8 + i * 1.3 }));
  Object.keys(s.game.people).forEach((id, i) => { if (me(s, id).figure >= 0) Object.assign(fig(s, id), { x: 1 + i * 2.6, y: 21, a: 0 }); });
  return s;
}
const put = (s: S, i: number, x: number, y: number, a = 0) => Object.assign(s.game.figures[i], { x, y, a });

// Katalog: spielbar, aber nur unter „Noch in Bearbeitung“.
{
  assert.ok(isPlayableMini("doppelgaenger") && isWorkshopMini("doppelgaenger"));
  for (const n of [2, 3, 4, 5, 6]) assert.ok(!miniPool(n).includes("doppelgaenger"));
}

// Aufbau: 20 Figuren, 3 Münzen, jede Person genau eine Figur, jede Runde neu gemischt.
for (const count of [2, 4, 6]) {
  let changed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = make(count, seed), g = s.game, before = Object.values(g.people).map(p => p.figure);
    assert.equal(g.figures.length, 20); assert.equal(g.coins.length, 3); assert.equal(new Set(before).size, count); assert.equal(g.open, count);
    assert.ok(g.figures.every(f => freeSpot(f.x, f.y, DG.radius)), "Niemand steht im Stand");
    assert.ok(g.coins.every(c => freeSpot(c.x, c.y, .9)), "Münzen liegen frei");
    g.until = s.time + 50; tick(s); assert.equal(g.phase, "reveal");
    g.until = s.time + 50; tick(s); assert.equal(g.phase, "play"); assert.equal(g.round, 2);
    const after = Object.values(g.people).map(p => p.figure);
    assert.equal(new Set(after).size, count);
    if (after.some((f, i) => f !== before[i])) changed++;
  }
  assert.ok(changed >= 11, `Zuordnung wechselt je Runde (${changed}/12)`);
}

// Bewegung: ein Tempo, egal wie weit der Stick ausschlägt; Wände und Stände halten auf.
{
  const s = calm(make(2)); put(s, me(s, "p0").figure, 2, 8);
  run(s, 1000, () => send(s, "p0", { x: 1 }));
  assert.ok(Math.abs(fig(s, "p0").x - 2 - DG.speed) < .01, "2,2 Einheiten je Sekunde");
  const t = calm(make(2)); put(t, me(t, "p0").figure, 2, 8);
  run(t, 1000, () => send(t, "p0", { x: .45 }));
  assert.equal(fig(t, "p0").x, fig(s, "p0").x, "Halber Ausschlag geht nicht langsamer");
  send(t, "p0", { x: .2 }); tick(t); assert.equal(fig(t, "p0").go, false, "Stick fast in der Mitte = stehen");
  run(t, 400, () => send(t, "p0", { x: -1 })); assert.ok(Math.abs(Math.abs(fig(t, "p0").a) - Math.PI) < .01, "umgedreht");
  const u = calm(make(2)), stall = STALLS[0]; put(u, me(u, "p0").figure, 3.5, stall.y1 + 2, -Math.PI / 2);
  run(u, 3000, () => send(u, "p0", { y: -1 }));
  assert.ok(fig(u, "p0").y >= stall.y1 + DG.radius - 1e-9, "Stand hält auf");
  assert.equal(routeTo(3.7, 3, 3.7, 8).length > 2, true, "Wegsuche führt um den Stand");
}

// Münzen: je 1 Punkt, sofort eine neue, Ereignis ohne Text und ohne Spieler. Statisten sammeln ohne Punkte.
{
  const s = calm(make(2)), coin = s.game.coins[0], f = fig(s, "p0");
  Object.assign(coin, { x: f.x + .8, y: f.y });
  run(s, 300, () => send(s, "p0", { x: 1 }));
  assert.equal(me(s, "p0").coins, 1); assert.equal(points(s, "p0"), 1); assert.equal(s.game.coins.length, 3); assert.ok(!s.game.coins.some(c => c.id === coin.id));
  const event = s.events.find(e => e.kind === "coin")!; assert.deepEqual([event.ids, event.text], [[], ""]);
  const i = extraIndex(s), next = s.game.coins[0]; Object.assign(next, { x: s.game.figures[i].x, y: s.game.figures[i].y }); tick(s);
  assert.ok(!s.game.coins.some(c => c.id === next.id), "Statist sammelt"); assert.equal(points(s, "p0") + points(s, "p1"), 1);
}

// Ziel: die nächste Figur bis 1,5 vor mir; niemand dahinter, zu weit weg, hinter einem Stand oder am Boden.
{
  const s = calm(make(2)), mine = me(s, "p0").figure, g = s.game, [a, b] = [extraIndex(s), extraIndex(s, 1)];
  put(s, mine, 8, 8, 0); assert.equal(targetOf(g.figures, mine), -1);
  put(s, a, 9.4, 8); put(s, b, 9.1, 8.3); assert.equal(targetOf(g.figures, mine), b, "die nähere");
  put(s, b, 7, 8); assert.equal(targetOf(g.figures, mine), a, "nicht hinter mir");
  g.figures[a].state = 1; assert.equal(targetOf(g.figures, mine), -1, "Liegende nicht"); g.figures[a].state = 0;
  put(s, a, 9.6, 8); assert.equal(targetOf(g.figures, mine), -1, "zu weit");
  const r = STALLS[3]; put(s, mine, (r.x0 + r.x1) / 2, r.y0 - .45, Math.PI / 2); put(s, a, (r.x0 + r.x1) / 2, r.y0 + .6); assert.equal(targetOf(g.figures, mine), -1, "nicht durch den Stand");
  // Ein Tipp ins Leere kostet nichts.
  put(s, mine, 8, 8, 0); put(s, a, 12, 8); send(s, "p0", {}, a); tick(s); assert.equal(me(s, "p0").readyAt <= s.time, true); assert.equal(g.blows.length, 0);
}

// Statist getroffen: −2, 1,5 s Stillstand, 8 s Abklingzeit; der Statist steht nach 2 s auf.
{
  const s = calm(make(3)), mine = me(s, "p0").figure, a = extraIndex(s); put(s, mine, 8, 8, 0); put(s, a, 9.2, 8);
  send(s, "p0", { x: 1 }, a); tick(s); const at = s.time;
  assert.equal(points(s, "p0"), -2); assert.equal(s.game.figures[a].state, 1); assert.equal(s.game.open, 3);
  assert.deepEqual(s.game.blows, [{ at, by: mine, to: a, person: false }]);
  const x = fig(s, "p0").x; run(s, 1400, () => send(s, "p0", { x: 1 })); assert.equal(fig(s, "p0").x, x, "steht 1,5 s still");
  run(s, 300, () => send(s, "p0", { x: 1 })); assert.ok(fig(s, "p0").x > x, "läuft wieder");
  run(s, 400); assert.equal(s.game.figures[a].state, 0, "Statist steht wieder");
  const b = extraIndex(s, 1); put(s, mine, 8, 8, 0); put(s, b, 9.2, 8);
  send(s, "p0", {}, b); run(s, 300); assert.equal(me(s, "p0").misses, 1, "Abklingzeit");
  run(s, at + DG.cooldownMs - s.time - 100); put(s, mine, 8, 8, 0); send(s, "p0", {}, b); run(s, 200);
  assert.equal(me(s, "p0").misses, 2, "Tipp kurz vor dem Ende der Abklingzeit zählt noch");
}

// Mensch getroffen: +5, raus bis Rundenende, halbe Rundenmünzen (aufgerundet), eigene Treffer bleiben.
{
  const s = calm(make(3)); me(s, "p1").coins = 5; me(s, "p1").catches = 1; put(s, me(s, "p0").figure, 8, 8, 0); put(s, me(s, "p1").figure, 9.2, 8);
  send(s, "p0", {}, me(s, "p1").figure); tick(s);
  assert.equal(points(s, "p0"), 5); assert.equal(points(s, "p1"), 3 + 5); assert.equal(me(s, "p1").out, true); assert.equal(fig(s, "p1").state, 2);
  assert.equal(s.game.phase, "play"); assert.equal(s.game.open, 2); assert.equal(me(s, "p0").stunUntil, 0, "kein Stillstand nach einem Treffer");
  const where = { ...fig(s, "p1") }; run(s, 3000, () => send(s, "p1", { x: 1 }, me(s, "p2").figure)); assert.deepEqual(fig(s, "p1"), where, "wer raus ist, bewegt nichts mehr");
}

// Gleichzeitige Treffer gelten beide, auch zwei auf dieselbe Figur und unabhängig von der Reihenfolge der Pakete.
for (const order of [["p0", "p1"], ["p1", "p0"]]) {
  const s = calm(make(4)); put(s, me(s, "p0").figure, 8, 8, 0); put(s, me(s, "p1").figure, 9.2, 8, Math.PI);
  for (const id of order) send(s, id, {}, me(s, id === "p0" ? "p1" : "p0").figure);
  tick(s);
  assert.deepEqual([points(s, "p0"), points(s, "p1"), me(s, "p0").out, me(s, "p1").out, s.game.open], [5, 5, true, true, 2]);
  const t = calm(make(4)); put(t, me(t, "p0").figure, 8, 8, 0); put(t, me(t, "p1").figure, 10.4, 8, Math.PI); put(t, me(t, "p2").figure, 9.2, 8);
  for (const id of order) send(t, id, {}, me(t, "p2").figure);
  tick(t); assert.deepEqual([points(t, "p0"), points(t, "p1"), t.game.open], [5, 5, 3]);
}

// Rundenende: höchstens ein Mensch unerkannt oder Zeit um; Bonus nur unerkannt und mit 3 Münzen.
{
  const s = calm(make(2)); me(s, "p0").coins = 3; put(s, me(s, "p0").figure, 8, 8, 0); put(s, me(s, "p1").figure, 9.2, 8);
  send(s, "p0", {}, me(s, "p1").figure); tick(s);
  assert.equal(s.game.phase, "reveal", "ein Unerkannter: Runde vorbei");
  assert.deepEqual(s.game.totals, { p0: 3 + 5 + 3, p1: 0 });
  assert.deepEqual(s.game.result!.map(r => [r.id, r.points, r.bonus, r.out]), [["p0", 11, 3, false], ["p1", 0, 0, true]]);
  const still = JSON.stringify(s.game.figures); run(s, DG.revealMs - 50, () => send(s, "p0", { x: 1 })); assert.equal(JSON.stringify(s.game.figures), still, "Auflösung steht still"); assert.equal(s.game.round, 1);
  tick(s); assert.equal(s.game.round, 2); assert.equal(s.game.result, undefined);
  const t = calm(make(3)); me(t, "p0").coins = 2; me(t, "p1").coins = 3; run(t, DG.roundMs);
  assert.equal(t.game.phase, "reveal"); assert.equal(t.time, DG.roundMs); assert.deepEqual(t.game.totals, { p0: 2, p1: 6, p2: 0 });
}

// Gleichstand teilt den Platz.
{
  const s = make(4); s.game.phase = "reveal"; s.game.totals = { p0: 7, p1: 12, p2: 7, p3: 1 };
  assert.deepEqual(matchStandings(s).map(r => [r.id, r.place]), [["p1", 1], ["p0", 2], ["p2", 2], ["p3", 4]]);
}

// Verlassen: die Figur läuft als Statist weiter, Punkte bleiben, Platz hinter allen Aktiven; ohne Gegner ist Schluss.
{
  const s = make(4, 9); run(s, 2000); me(s, "p1").coins = 4; const index = me(s, "p1").figure, before = { ...s.game.figures[index] };
  removeMatchPlayer(s, "p1");
  assert.deepEqual(s.game.figures[index], before, "nichts verrät den Wechsel"); assert.equal(s.game.open, 3); assert.equal(s.game.phase, "play");
  let way = 0, last = { ...before }; run(s, 15000, () => { const f = s.game.figures[index]; way += Math.hypot(f.x - last.x, f.y - last.y); last = { ...f }; });
  assert.ok(way > 6, `Figur läuft weiter (${way.toFixed(1)})`);
  assert.equal(matchStandings(s).at(-1)!.id, "p1"); assert.equal(points(s, "p1"), 4);
  s.game.until = s.time + 50; tick(s); assert.equal(s.game.result!.find(r => r.id === "p1")!.figure, -1, "die Auflösung nennt die Figur nicht mehr"); run(s, DG.revealMs + 100);
  assert.equal(me(s, "p1").figure, -1); assert.equal(s.game.open, 3);
  removeMatchPlayer(s, "p0"); removeMatchPlayer(s, "p2"); assert.equal(s.done, true); assert.equal(matchStandings(s)[0].id, "p3");
}

/* ---------- Geheimhaltung ---------- */

const botsStep = (s: S, seen?: (id: string, input: MatchInput) => void) => { for (const p of s.players) if (!p.gone) { const input = botMatchInput(s, p.id); seen?.(p.id, input); setMatchControl(s, p.id, input, p.inputSeq + 1, s.time); } };

// Pflichttest: Tauscht man die Figuren von A und B samt ihren Eingaben, bleibt die Sicht von C die ganze Runde identisch.
let struck = 0;
for (const seed of [3, 21, 77]) {
  const a = make(4, seed), b = structuredClone(a); [b.game.people.p0.figure, b.game.people.p1.figure] = [b.game.people.p1.figure, b.game.people.p0.figure];
  const other: Record<string, string> = { p0: "p1", p1: "p0" };
  assert.deepEqual(publicMatch(b, "p2"), publicMatch(a, "p2"), "Sicht von C zum Start");
  let strikes = 0;
  for (let i = 0; i < 1700 && a.game.phase === "play"; i++) {
    // Same hands on the same figures, only the people behind them are swapped (and their packets arrive in another order).
    const inputs: Record<string, MatchInput> = {}; for (const p of a.players) inputs[p.id] = botMatchInput(a, p.id);
    for (const p of a.players) setMatchControl(a, p.id, inputs[p.id], i + 1, a.time);
    for (const p of b.players) setMatchControl(b, p.id, inputs[other[p.id] ?? p.id], i + 1, b.time);
    tick(a); tick(b); strikes = Math.max(strikes, a.game.blows.length);
    if (a.game.phase === "play") assert.deepEqual(publicMatch(b, "p2"), publicMatch(a, "p2"), `Sicht von C bei ${a.time} ms`);
  }
  assert.ok(a.time > 5000); struck += strikes;
}
assert.ok(struck > 0, "auch Schläge verraten nichts");

// Auch zwei Schläge im selben Takt: Die Reihenfolge in der Sicht folgt den Figuren, nicht den Personen.
{
  const a = calm(make(4)), b = structuredClone(a), [m, n] = [me(a, "p0").figure, me(a, "p1").figure], [x, y] = [extraIndex(a), extraIndex(a, 1)];
  [b.game.people.p0.figure, b.game.people.p1.figure] = [n, m];
  for (const s of [a, b]) {
    put(s, m, 6, 7.5); put(s, x, 7.1, 7.5); put(s, n, 11, 7.5); put(s, y, 12.1, 7.5);
    for (const id of ["p0", "p1"]) send(s, id, {}, me(s, id).figure === m ? x : y);
    tick(s); assert.equal(s.game.blows.length, 2);
  }
  assert.deepEqual(publicMatch(b, "p2"), publicMatch(a, "p2"));
}

// Die Sicht enthält nur die eigene Figur, keine Ziele der Statisten, keine fremden Rundenpunkte; Ereignisse nennen niemanden.
for (const count of [2, 4, 6]) {
  const s = make(count, 40 + count); const ids = s.players.map(p => p.id);
  let totals = JSON.stringify(s.game.totals), own = 0;
  while (!s.done) {
    botsStep(s); tick(s);
    assert.ok(s.events.every(e => e.ids.length === 0 && !ids.some(id => e.text.includes(id))), "Ereignisse ohne Spieler");
    if (s.time % 250) continue;
    const views = Object.fromEntries(ids.map(id => [id, publicMatch(s, id) as S]));
    for (const id of ids) {
      const { game } = views[id];
      assert.deepEqual(Object.keys(game.people), [id]); assert.equal(game.extras, undefined); assert.equal(views[id].seed + views[id].rng + game.coinId, 0);
      assert.equal(new Set(game.figures.map(f => Object.keys(f).join())).size, 1, "Menschen und Statisten haben dieselben Felder");
      for (const p of views[id].players) if (p.id !== id) assert.ok(Object.keys(p).every(k => ["id", "style", "team", "gone", "left"].includes(k)));
      if (game.phase === "play") {
        assert.equal(game.result, undefined);
        for (const row of matchStandings(views[id])) if (row.id !== id) assert.equal(row.score, s.game.totals[row.id], "fremder Zwischenstand steht");
        if (matchStandings(views[id]).find(r => r.id === id)!.score !== s.game.totals[id]) own++;
      } else assert.equal(game.result!.length, count);
      // Wer raus ist, sieht dasselbe wie alle anderen.
      const { people: _a, ...mine } = game, { people: _b, ...theirs } = views[ids[0]].game; assert.deepEqual(mine, theirs);
      assert.deepEqual(views[id].events, views[ids[0]].events);
    }
    const now = JSON.stringify(s.game.totals); if (now !== totals) { assert.equal(s.game.phase, "reveal", "Punkte nur mit der Auflösung"); totals = now; }
  }
  assert.ok(own > 0); assert.equal(s.game.round, 3); assert.ok(s.time <= 3 * (DG.roundMs + DG.revealMs)); assert.equal(s.game.phase, "reveal");
}

/* ---------- Statisten ---------- */

// Ein Viertel der Wege zu Münzen, Pausen 0,5–3 s, Umentscheiden unterwegs, nie an Wänden oder Ständen hängen.
{
  let ways = 0, toCoin = 0, changed = 0, picked = 0, ms = 0, longest = 0; const pauses: number[] = [], speeds = new Set<string>();
  for (const seed of [2, 8, 15, 33]) {
    const s = make(2, seed), own = owned(s), still = s.game.figures.map(() => 0), stuck = s.game.figures.map(() => 0), before = s.game.figures.map(f => ({ ...f, way: "", coin: 0 }));
    let seq = 0;
    while (s.game.phase === "play") {
      tick(s); ms += 50; if (s.game.phase !== "play") break;
      picked += s.events.filter(e => e.seq > seq && e.kind === "coin").length; seq = s.eventSeq;
      s.game.figures.forEach((f, i) => {
        if (own.has(i)) return;
        const e = s.game.extras![i], old = before[i], end = e.path.slice(-2).join(), moved = Math.hypot(f.x - old.x, f.y - old.y);
        if (end && end !== old.way) { ways++; if (e.coin) toCoin++; if (old.go && old.way) changed++; }
        if (f.go) { if (still[i] && still[i] < s.time - 50) pauses.push(still[i]); still[i] = 0; speeds.add(moved.toFixed(3)); } else still[i] += 50;
        const edge = f.x < DG.radius + .02 || f.y < DG.radius + .02 || f.x > DG.w - DG.radius - .02 || f.y > DG.h - DG.radius - .02 || !freeSpot(f.x, f.y, DG.radius - .01);
        stuck[i] = f.go && edge && moved < DG.speed * .05 * .5 ? stuck[i] + 50 : 0; longest = Math.max(longest, stuck[i]);
        before[i] = { ...f, way: end, coin: e.coin };
      });
    }
  }
  const share = toCoin / ways, rate = picked / ms * 60000, sorted = pauses.sort((a, b) => a - b);
  assert.ok(share > .18 && share < .36, `Anteil Münzwege ${share.toFixed(2)}`);
  assert.ok(changed / ways > .1, `Umentscheiden ${(changed / ways).toFixed(2)}`);
  assert.ok(sorted[Math.floor(sorted.length * .05)] >= 450 && sorted[Math.floor(sorted.length * .95)] <= 3100, "Pausen 0,5–3 s");
  assert.ok(longest <= 400, `höchstens kurz an einer Kante (${longest} ms)`);
  assert.ok(rate > 10 && rate < 45, `Münzen der Statisten je Minute ${rate.toFixed(1)}`);
  assert.ok(speeds.has((DG.speed * .05).toFixed(3)), "gleiches Tempo wie Menschen");
}

/* ---------- Ablauf ---------- */

// Gleicher Seed = gleicher Ablauf, Neustart aus JSON mitten in der Runde setzt exakt fort.
for (const count of [2, 4, 6]) {
  const play = (restartAt?: number) => { let s = make(count, 60 + count); while (!s.done && s.time < 100000) { if (s.time === restartAt) s = JSON.parse(JSON.stringify(s)); botsStep(s); tick(s); } return s; };
  const a = play(), b = play(), c = play(20050);
  assert.deepEqual(b, a, "gleicher Ablauf"); assert.deepEqual(c, a, "Neustart mitten in der Runde");
}
// Ganze Partie mit Bots im Raumablauf: Wertung, Teilnahme und Schutz fremder Punkte in der Partie-Sicht.
{
  let g = createPartyGame(Array.from({ length: 4 }, (_, i) => ({ id: `b${i}`, name: `Bot ${i}`, bot: true })), undefined, true, 34, 0, "free-minigame", { miniId: "doppelgaenger" });
  const driver = new PartyBotDriver(); let now = 0;
  for (let i = 0; i < 6200 && g.phase !== "finished"; i++) {
    now += 50; g = tickParty(driver.step(g, now), now);
    if (g.phase === "mini-play" && i % 200 === 0) for (const [id, r] of Object.entries(publicParty(g, "b0", now).mini!.runs)) if (id !== "b0") assert.equal(r.score, 0);
  }
  assert.equal(g.phase, "finished"); assert.ok(partyMiniResults(g).every(r => r.participated)); assert.ok(g.winners.length >= 1);
}
console.log("Doppelgänger erfolgreich: Aufbau und neue Zuordnung je Runde, ein Tempo für alle, Münzen, Ziel und Schlag, Abklingzeit und Stillstand, halbe Münzen, gleichzeitige Treffer, Rundenende und Bonus, geteilter Platz, Verlassen, Geheimhaltung (Tausch von A und B unsichtbar für C, nur eigene Figur und Punkte, Ereignisse ohne Namen), Statisten, Determinismus und JSON-Neustart mit 2/4/6 Personen, Partie mit Bots.");

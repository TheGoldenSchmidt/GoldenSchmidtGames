import assert from "node:assert/strict";
import { advanceMatch, botMatchInput, createMatch, MATCH_MODULES, matchStandings, publicMatch, removeMatchPlayer, setMatchControl } from "../shared/matches/framework";
import { AM, aimTimeOf, arrowsOf, clearnessAt, pointsFor, shoot, sightPitch, solveAim, swayAt, WEATHERS, windAt, type ArrowGame, type Conditions, type WeatherId } from "../shared/matches/arrowMasters";
import { NEUTRAL_MATCH_INPUT, type MatchState } from "../shared/matches/types";
import { createPartyGame, partyMiniResults, tickParty } from "../shared/party";
import { PartyBotDriver } from "../shared/partyBots";

type AS = MatchState<ArrowGame>;
const make = (count = 2, seed = 3) => createMatch("arrows", Array.from({ length: count }, (_, i) => ({ id: `p${i}`, style: i, bot: true })), seed) as AS;
const seqs = new WeakMap<AS, Map<string, number>>();
const calm = (distance: number, weather: WeatherId = "sun"): Conditions => ({ distance, weather, wind: 0, gustAt: 0 });
const player = (s: AS, id: string) => s.players.find(p => p.id === id)!;
/** One packet of a device: aim angles (radians), bow held or not, optionally the release with its draw in percent. */
function send(s: AS, id: string, yaw: number, pitch: number, held: boolean, release?: number) {
  const own = seqs.get(s) ?? new Map<string, number>(); seqs.set(s, own);
  const n = (own.get(id) ?? 0) + 1; own.set(id, n);
  setMatchControl(s, id, { ...NEUTRAL_MATCH_INPUT, ax: yaw / AM.aimRange, ay: pitch / AM.aimRange, ha: held, cn: player(s, id).usedN + (release === undefined ? 0 : 1), n: release ?? 0 }, n, s.time);
}
const toAim = (s: AS) => { while (s.game.phase !== "aim" && !s.done) advanceMatch(s, s.time + 50); };
/** Shoots at a point of the target (metres from its centre) with a full draw. */
function hit(s: AS, id: string, x = 0, y = 0) {
  const c = s.game.conditions, aim = solveAim(c, windAt(c, s.time));
  send(s, id, aim.yaw + x / c.distance, aim.pitch + y / c.distance, false, 100);
}
const pause = (s: AS, ms: number) => advanceMatch(s, s.time + ms);
/** Everyone shoots all arrows of the round at the given distance from the centre; ends in the evaluation. */
function round(s: AS, offsets: Record<string, number>) {
  toAim(s);
  for (let k = 0; k < arrowsOf(s.game); k++) { for (const [id, y] of Object.entries(offsets)) hit(s, id, 0, y); pause(s, 500); }
  while (s.game.phase === "aim") pause(s, 50);
}

// Ringe: je näher an der Mitte, desto mehr Punkte; Linientreffer zählen für den besseren Ring, daneben 0.
{
  assert.equal(pointsFor(0, 0), 10);
  const ring = AM.radius / AM.rings;
  for (let i = 0; i < AM.rings; i++) assert.equal(pointsFor(0, ring * (i + .5)), 10 - i);
  assert.equal(pointsFor(ring + AM.shaft / 2, 0), 10, "Die Linie zählt für den besseren Ring");
  assert.equal(pointsFor(AM.radius + .05, 0), 0); assert.equal(pointsFor(0, -5), 0);
  let last = 11; for (let r = 0; r < 1.2; r += .01) { const p = pointsFor(r, 0); assert.ok(p <= last); last = p; }
}

// Flugbahn: Die Marken stimmen für trockene, voll gespannte Pfeile; Wind drückt zur Seite, Regen und schwacher Zug lassen den Pfeil tiefer ankommen.
for (const distance of [20, 45, 70]) {
  const c = calm(distance), straight = shoot(c, 0, sightPitch(distance), 1, 0);
  assert.ok(Math.hypot(straight.x, straight.y) < .01, `Marke ${distance} trifft die Mitte`); assert.equal(straight.points, 10);
  assert.ok(shoot(c, 0, sightPitch(distance), 1, 6).x > .05 && shoot(c, 0, sightPitch(distance), 1, -6).x < -.05, "Wind drückt in seine Richtung");
  assert.ok(shoot(calm(distance, "rain"), 0, sightPitch(distance), 1, 0).y < straight.y - .05, "Nasse Pfeile fallen schneller");
  assert.ok(shoot(c, 0, sightPitch(distance), .5, 0).y < straight.y - .05, "Schwacher Zug kommt tiefer an");
  for (const weather of Object.keys(WEATHERS) as WeatherId[]) for (const wind of [-8, 0, 8]) {
    const w = calm(distance, weather), aim = solveAim(w, wind);
    assert.equal(shoot(w, aim.yaw, aim.pitch, 1, wind).points, 10, `${weather} auf ${distance} m ist zu treffen`);
    assert.ok(Math.hypot(aim.yaw, aim.pitch) < AM.aimRange * .9, "Das Ziel liegt im Zielbereich");
  }
  assert.ok(shoot(c, .05, 0, AM.minDraw, 0).flightMs <= AM.maxFlightMs);
}
// Weiter weg streut dieselbe Unruhe mehr.
assert.ok(shoot(calm(70), .004, sightPitch(70), 1, 0).points < shoot(calm(20), .004, sightPitch(20), 1, 0).points);

// Fünf Durchgänge mit fünf verschiedenen Wetterlagen und wechselnden Entfernungen; für alle gleich, gleicher Startwert → gleicher Plan.
{
  const orders = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const s = make(2, seed), plan = [s.game.conditions, ...s.game.plan!];
    assert.equal(plan.length, AM.rounds); assert.equal(new Set(plan.map(c => c.weather)).size, AM.rounds, "Jedes Wetter höchstens einmal"); assert.equal(new Set(plan.map(c => c.distance)).size, AM.rounds);
    assert.equal(plan[0].weather, "sun"); assert.ok(plan[0].distance <= 25 && plan[4].distance >= 60, "Kurz beginnen, weit aufhören");
    for (const c of plan) { const [low, high] = WEATHERS[c.weather].wind; assert.ok(Math.abs(c.wind) >= low && Math.abs(c.wind) <= high && c.distance % 5 === 0 && c.distance >= 20 && c.distance <= 70); }
    assert.deepEqual(plan, [make(2, seed).game.conditions, ...make(2, seed).game.plan!]);
    orders.add(plan.map(c => `${c.weather}${c.distance}`).join());
  }
  assert.ok(orders.size > 30, "Der Ablauf wechselt von Partie zu Partie");
  assert.equal((publicMatch(make(), "p0").game as ArrowGame).plan, undefined, "Kommende Durchgänge bleiben beim Raum");
}

// Böen kommen und gehen, Nebel lässt regelmäßig Sicht, die Hand zittert mit der Zeit stärker.
{
  const storm: Conditions = { distance: 40, weather: "storm", wind: 6, gustAt: .3 }, winds = Array.from({ length: 100 }, (_, i) => windAt(storm, i * 100));
  assert.ok(Math.min(...winds) < 3 && Math.max(...winds) > 9);
  const fog = Array.from({ length: 104 }, (_, i) => clearnessAt({ ...storm, weather: "fog" }, i * 50));
  assert.ok(Math.min(...fog) > 0 && Math.min(...fog) < .15 && fog.filter(v => v > .6).length > 25);
  const size = (held: number) => Math.max(...Array.from({ length: 200 }, (_, i) => Math.hypot(...swayAt(calm(40), i * 50, held))));
  assert.ok(size(6000) > 2 * size(500) && size(60000) < .02);
  assert.ok(Math.hypot(...swayAt(calm(40, "snow"), 700, 500)) > Math.hypot(...swayAt(calm(40), 700, 500)), "Bei Schnee zittert die Hand stärker");
}

// Ein Durchgang: erst Ansage, dann schießen; zu kurz gespannt zählt nicht, Nachladen, höchstens drei Pfeile; fremde Treffer erst nach dem eigenen letzten Pfeil.
{
  const s = make();
  hit(s, "p0"); assert.equal(s.game.archers.p0.shots, 0, "Während der Ansage schießt niemand");
  toAim(s); assert.ok(s.time >= AM.announceMs);
  send(s, "p0", 0, .02, false, AM.minDraw * 100 - 1); assert.equal(s.game.archers.p0.shots, 0, "Zu kurz gespannt: kein Schuss");
  hit(s, "p0"); assert.equal(s.game.archers.p0.shots, 1);
  hit(s, "p0"); pause(s, 200); assert.equal(s.game.archers.p0.shots, 1, "Nachladen");
  assert.equal(matchStandings(s).find(r => r.id === "p0")!.score, 0, "Punkte erst beim Einschlag");
  pause(s, 700); assert.equal(s.game.arrows[0].points, 10); assert.equal(matchStandings(s).find(r => r.id === "p0")!.score, 10);
  hit(s, "p1", 0, .5); pause(s, 1000);
  const mine = publicMatch(s, "p0") as AS, theirs = publicMatch(s, "p1") as AS;
  assert.ok(mine.game.arrows.every(a => a.owner === "p0") && theirs.game.arrows.every(a => a.owner === "p1"), "Fremde Pfeile bleiben verdeckt");
  assert.equal(matchStandings(mine).find(r => r.id === "p1")!.score, 0); assert.equal(mine.game.archers.p1.shots, 1, "Nur die Zahl der Schüsse ist sichtbar");
  assert.ok(!mine.events.some(e => ["loose", "land", "lost"].includes(e.kind) && e.ids[0] === "p1"));
  hit(s, "p0"); pause(s, 500); hit(s, "p0"); pause(s, 500); hit(s, "p0"); pause(s, 500);
  assert.equal(s.game.archers.p0.shots, AM.arrows, "Drei Pfeile je Durchgang");
  assert.ok((publicMatch(s, "p0") as AS).game.arrows.some(a => a.owner === "p1"), "Nach dem letzten Pfeil sind die anderen zu sehen");
  assert.equal(s.game.phase, "aim", "Der Durchgang wartet auf die anderen");
  hit(s, "p1", 0, .5); pause(s, 500); hit(s, "p1", 0, .5); pause(s, 2500);
  assert.equal(s.game.phase, "result", "Alle fertig: Der Durchgang endet vor der Zeit");
  assert.equal(s.game.points.p0, 30); assert.equal(s.game.points.p1, 3 * pointsFor(0, .5)); assert.equal(s.game.golds.p0, 3);
  assert.equal(matchStandings(s).find(r => r.id === "p0")!.score, 30, "Der Durchgang zählt nur einmal");
  assert.equal((publicMatch(s, "p1") as AS).game.arrows.length, 6);
  pause(s, AM.resultMs); assert.equal(s.game.round, 2); assert.equal(s.game.phase, "announce"); assert.equal(s.game.arrows.length, 0);
}

// Zeit um: Wer den Bogen noch gespannt hält, schießt; ohne Schuss 0 Punkte. Wind beim Loslassen zählt.
{
  const s = make(); toAim(s);
  const aim = solveAim(s.game.conditions, windAt(s.game.conditions, s.game.phaseStart + aimTimeOf(s.game)));
  while (s.game.phase === "aim" && s.time < s.game.phaseStart + AM.aimMs) { if (s.time > s.game.phaseStart + AM.aimMs - 3000) send(s, "p0", aim.yaw, aim.pitch, true); pause(s, 50); }
  assert.equal(s.game.archers.p0.shots, 1, "Gespannter Bogen schießt am Ende"); assert.equal(s.game.archers.p1.shots, 0);
  hit(s, "p1"); assert.equal(s.game.archers.p1.shots, 0, "Nach der Zeit nicht mehr");
  while (s.game.phase === "aim") pause(s, 50);
  assert.equal(s.game.points.p0, 10); assert.equal(s.game.points.p1, 0);
  const human = make(); delete player(human, "p0").bot; player(human, "p0").rtt = 300; toAim(human); pause(human, 1000);
  human.game.conditions = { distance: 60, weather: "storm", wind: 7, gustAt: .1 };
  hit(human, "p0"); assert.ok(Math.abs(human.game.arrows[0].wind - windAt(human.game.conditions, human.time - 300)) < 1e-9, "Es zählt der Wind, den das Gerät gezeigt hat");
}

// Summe aus fünf Durchgängen gewinnt; ein Durchgang mit Bestwert allein reicht nicht.
{
  const s = make(3, 8);
  for (let r = 0; r < AM.rounds; r++) round(s, { p0: r === 0 ? 0 : .84, p1: .3, p2: .62 });
  pause(s, AM.resultMs); assert.ok(s.done); assert.equal(s.game.winner, "p1");
  assert.deepEqual(matchStandings(s).map(r => [r.id, r.place]), [["p1", 1], ["p2", 2], ["p0", 3]], "Die Summe zählt, nicht der beste Durchgang");
  assert.equal(matchStandings(s)[0].score, 15 * pointsFor(0, .3));
}

// Gleichstand an der Spitze: Stechen mit einem Pfeil nur der Punktgleichen, der nähere gewinnt; ohne Schuss geteilter Platz.
{
  const s = make(3, 21), all = { p0: .2, p1: .2, p2: .6 };
  for (let r = 0; r < AM.rounds; r++) round(s, all);
  pause(s, AM.resultMs); assert.deepEqual(s.game.tiebreak, ["p0", "p1"]); assert.equal(s.game.conditions.distance, AM.tieDistance); assert.equal(s.game.round, AM.rounds);
  toAim(s); const before = { ...s.game.points };
  hit(s, "p2"); assert.equal(s.game.archers.p2.shots, 0, "Nur die Punktgleichen schießen");
  hit(s, "p0", .12); assert.equal((publicMatch(s, "p1") as AS).game.arrows.length, 0); assert.equal((publicMatch(s, "p2") as AS).game.arrows.length, 1, "Wer zuschaut, sieht alles");
  hit(s, "p1", .05); while (!s.done) pause(s, 50);
  assert.equal(s.game.winner, "p1"); assert.deepEqual(s.game.points, before, "Das Stechen bringt keine Punkte");
  const table = matchStandings(s); assert.deepEqual(table.map(r => [r.id, r.place]), [["p1", 1], ["p0", 2], ["p2", 3]]); assert.equal(table[0].detail, "Stechen gewonnen");
  const idle = make(); while (!idle.done) pause(idle, 1000);
  assert.deepEqual(matchStandings(idle).map(r => r.place), [1, 1], "Niemand schießt: geteilter Platz"); assert.ok(idle.time < MATCH_MODULES.arrows.meta.seconds * 1000, "Endet vor der Zeitgrenze");
}

// Aufgeben mitten im Durchgang: Punkte zählen, die übrige Person steht vorn.
{
  const s = make(); toAim(s); hit(s, "p1"); pause(s, 1000); removeMatchPlayer(s, "p1");
  assert.ok(s.done); assert.equal(s.game.points.p1, 10); assert.equal(matchStandings(s)[0].id, "p0");
}

// Komplette Partien mit Bots über die Party (2, 4, 6), Neustart aus JSON, Determinismus; Bots treffen ordentlich, aber nicht perfekt.
for (const count of [2, 4, 6]) {
  const players = Array.from({ length: count }, (_, i) => ({ id: `b${i}`, name: `Bot ${i}`, bot: true }));
  let g = createPartyGame(players, undefined, true, 30 + count, 0, "free-minigame", { miniId: "arrows" });
  const driver = new PartyBotDriver(); let now = 0, last = g.mini?.match as AS | undefined;
  for (let i = 0; i < 5000 && g.phase !== "finished"; i++) { now += 50; if (i === 250) g = JSON.parse(JSON.stringify(g)); g = tickParty(driver.step(g, now), now); last = (g.mini?.match as AS | undefined) ?? last; }
  assert.equal(g.phase, "finished", `${count} Bots`);
  assert.ok(partyMiniResults(g).every(r => r.participated));
  const mean = Object.values(last!.game.points).reduce((a, b) => a + b, 0) / count / (AM.rounds * AM.arrows);
  assert.ok(mean > 5.5 && mean < 9.3, `Bots im Mittel ${mean.toFixed(1)} je Pfeil`);
}
{
  const play = () => { const s = make(4, 41); for (let t = 50, n = 0; !s.done && t < 240000; t += 50) { for (const p of s.players) setMatchControl(s, p.id, botMatchInput(s, p.id), ++n, t); advanceMatch(s, t); } return s; };
  const a = play(), b = play();
  assert.deepEqual(a.game.points, b.game.points); assert.equal(a.time, b.time);
  assert.ok(Object.values(a.game.archers).every(x => x.shots >= 0) && a.game.round === AM.rounds);
}
console.log("Arrow Masters erfolgreich: Ringe, Flugbahn mit Wind und Regen, fünf Wetterlagen und Entfernungen, Böen, Nebel, Zittern, Spannen und Nachladen, verdeckte Treffer, Zeitablauf, Summe aus fünf Durchgängen, Stechen, Aufgeben, Bots, Neustart und Determinismus.");

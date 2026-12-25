/**
 * Prediction of Golden Kombat's web view (src/matches/kombatPredict.ts) on a virtual clock: one device with the
 * real send pacing and command hold-back (as MatchStage) plays against the bot in a room 0–250 ms away, with
 * jitter and loss. Every 60th of a second the picture is compared with what the room computed for that moment.
 * Run: npx tsx scripts/kombat-predict-test.ts
 */
import assert from "node:assert/strict";
import { createPacer, keepReliable, type PacerTimers } from "../src/matches/controlSend";
import { kombatPackets } from "../src/matches/kombatPackets";
import { kombatPredict } from "../src/matches/kombatPredict";
import { advanceMatch, botMatchInput, createMatch, publicMatch, setMatchControl } from "../shared/matches/framework";
import { GK_CMD, type KombatGame, type Kombatant } from "../shared/matches/goldenKombat";
import { LIVE_SCENES, trackSpecials, type LiveId } from "../src/matches/games/kombatSpecials";
import { NEUTRAL_MATCH_INPUT, type MatchInput, type MatchState } from "../shared/matches/types";

class Clock implements PacerTimers {
  time = 0; private next = 1; private timers: { at: number; id: number; run: () => void }[] = [];
  now() { return this.time; }
  set(run: () => void, ms: number) { const id = this.next++; this.timers.push({ at: this.time + Math.max(0, ms), id, run }); return id; }
  clear(id: number | undefined) { this.timers = this.timers.filter(t => t.id !== id); }
  every(ms: number, run: () => void) { const tick = () => { run(); this.set(tick, ms); }; this.set(tick, ms); }
  runUntil(end: number) {
    for (;;) {
      let first: (typeof this.timers)[number] | undefined;
      for (const t of this.timers) if (!first || t.at < first.at || (t.at === first.at && t.id < first.id)) first = t;
      if (!first || first.at > end) break;
      this.timers.splice(this.timers.indexOf(first), 1);
      this.time = first.at; first.run();
    }
    this.time = end;
  }
}
function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pct = (values: number[], p: number) => { const v = [...values].sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : NaN; };

const START = 1000, ME = "p0", FOE = "p1";
interface Link { /** One way, ms. */ delay: number; jitter: number; loss: number }
interface Device { io: { set(v: Partial<MatchInput>, now?: boolean): void; attack(): void; command(v: number): void }; clear(): void; shown(): ReturnType<ReturnType<typeof kombatPredict>["view"]>; snapshot(): MatchState; predict: ReturnType<typeof kombatPredict> }

/** A room, the way there and back, and one device; `foe` plays the other fighter. */
function table(clock: Clock, link: Link, seed: number, foe: (s: MatchState) => MatchInput | undefined) {
  const random = rng(seed), room = createMatch("goldenkombat", [{ id: ME, style: 0, characterId: "garde" }, { id: FOE, style: 1 }], seed) as MatchState<KombatGame>;
  room.game.players[ME].faction = "garde"; room.game.players[FOE].faction = "schatten";
  const truth = new Map<number, KombatGame>(), predict = kombatPredict(ME), duel = kombatPackets();
  let snap = { state: publicMatch(room, ME), at: 0, echo: 0 }, input: MatchInput = { ...NEUTRAL_MATCH_INPUT }, seq = 0, foeSeq = 0, accepted = -1e9, up = 0, down = 0;
  const own = () => snap.state.players.find(p => p.id === ME)!, way = () => link.delay + random() * link.jitter;
  const active = () => clock.time >= START && !snap.state.done;
  const advance = () => { while (!room.done && room.time + 50 <= clock.time - START) { advanceMatch(room, room.time + 50); truth.set(room.time, structuredClone(room.game)); } };
  clock.every(50, () => {
    if (clock.time < START) return;
    advance();
    const played = foe(publicMatch(room, FOE)); if (played) setMatchControl(room, FOE, played, ++foeSeq, clock.time - START);
    const state = structuredClone(publicMatch(room, ME)), echo = clock.time;
    down = Math.max(down, clock.time + way());
    clock.set(() => { if (state.time > snap.state.time) snap = { state, at: clock.time, echo }; if (duel.waiting()) pacer.send(true); }, down - clock.time);
  });
  const pacer = createPacer<[boolean]>(clock, active, reliable => {
    const out = duel.take(input, own().usedA, own().usedN), packet = { ...out.packet, echo: snap.echo, held: clock.time - snap.at }, safe = reliable || out.pressed;
    if (safe || random() >= link.loss) {
      up = Math.max(up, clock.time + way()); const number = ++seq;
      clock.set(() => {
        if (clock.time - accepted < 25) return;
        accepted = clock.time; advance(); setMatchControl(room, ME, packet, number, clock.time - START, clock.time);
      }, up - clock.time);
    }
    if (out.more) pacer.send(true);
  }, false, keepReliable);
  clock.every(100, () => pacer.send(false));
  const tap = (command?: number) => { if (!active()) return; predict.tap(input, duel.tap(input, command, clock.time), command, clock.time); pacer.send(true); };
  const device: Device = {
    io: {
      set(v, now) { Object.assign(input, v); duel.track(input, clock.time); predict.stick(input, clock.time); if (now) pacer.send(false); },
      attack: () => tap(), command: tap
    },
    clear() { duel.clear(); predict.clear(input, clock.time); input = { ...input, x: 0, y: 0, ha: false }; },
    shown: () => predict.view(snap.state, snap.at, clock.time, active()), snapshot: () => snap.state, predict
  };
  return { room, truth, device };
}
const fighter = (s: MatchState, id: string) => (s.game as KombatGame).players[id];
/** Runs until the room fights and a little on, drawing on the way as the device does. */
const fight = (clock: Clock, t: ReturnType<typeof table>) => { while (t.room.game.phase !== "fight" || clock.time - START - t.room.game.roundStart < 600) { clock.runUntil(clock.time + 1000 / 60); t.device.shown(); } };
const lerp = (a: Kombatant, b: Kombatant, k: number, axis: "x" | "y") => Math.abs(b.x - a.x) > 1.5 ? b[axis] : a[axis] + (b[axis] - a[axis]) * k;

const lines: string[] = [];

// ---- The special attacks' effects (kombatSpecials.ts) read the predicted picture: each runs once, straight on, and meets the opponent if the room says so.
const special = new Set<string>(); let thrown = 0;
for (const faction of ["garde", "schatten"] as const) for (const delay of [0, 50, 100]) for (const blocks of [false, true]) {
  const clock = new Clock(), t = table(clock, { delay, jitter: 15, loss: 0 }, 5, () => ({ ...NEUTRAL_MATCH_INPUT, ha: blocks })), { device } = t;
  t.room.game.players[ME].faction = faction;
  fight(clock, t);
  for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const track = trackSpecials(), side = t.room.game.players[FOE].x > t.room.game.players[ME].x ? 1 : -1, before = t.room.eventSeq;
    const starts = new Set<number>(), blows: { move: string; blocked: boolean }[] = []; let id: LiveId | undefined, last = -1, back = 0, burst = 0, on = false, seq = before;
    device.io.set({ x: x * side, y }, true); device.io.command(GK_CMD.specialV2); device.io.set({ x: 0, y: 0 }, true);
    for (let i = 0; i < 170; i++) {
      clock.runUntil(clock.time + 1000 / 60);
      for (const e of t.room.events) if (e.seq > seq) { seq = e.seq; if (e.hit?.by === ME) blows.push({ move: e.hit.move, blocked: e.hit.cls === "block" }); }
      const v = device.shown(), g = v.cur.game as KombatGame, run = track.update({ game: g, time: v.cur.time, now: v.simTime, events: v.cur.events, at: who => g.players[who] }).find(o => o.by === ME);
      if (!run) { on = false; continue; }
      id ??= run.id; starts.add(run.key); if (run.t < last - .05) back++; last = run.t;
      const past = run.t >= LIVE_SCENES[id].hit; if (past && !on) burst++; on = past;
    }
    const name = `${2 * delay} ms${blocks ? ", geblockt" : ""}: ${id ?? `${faction} ${x},${y}`}`;
    assert.ok(id, `${name} zeigt keinen Effekt`);
    assert.equal(starts.size, 1, `${name} beginnt ${starts.size}-mal`); assert.equal(back, 0, `${name} springt zurück`);
    if (["goldCoin", "goldBind", "shadowBlade", "chainHook"].includes(id) && blows.length) assert.equal(burst, 1, `${name} schlägt ${burst}-mal ein`);
    special.add(id); thrown++;
  }
}
lines.push(`Spezialangriffe bei 0, 100 und 200 ms, offen und geblockt: ${thrown} Effekte, jeder läuft ein Mal durch (${[...special].join(", ")})`);

// ---- A tap, a step and a block show within two frames, whatever the delay; without a prediction after the round trip.
for (const delay of [0, 50, 75, 125]) {
  const clock = new Clock(), t = table(clock, { delay, jitter: 10, loss: 0 }, 7, () => undefined), { device } = t, late: number[] = [], room: number[] = [];
  fight(clock, t);
  const wait = (seen: (me: Kombatant) => boolean, what: string) => {
    const from = clock.time; let shown = NaN;
    while (Number.isNaN(shown) || !seen(fighter(device.snapshot(), ME))) {
      clock.runUntil(clock.time + 1000 / 60);
      const view = device.shown();
      if (Number.isNaN(shown) && seen(fighter(view.cur, ME))) shown = clock.time - from;
      assert.ok(clock.time - from < 1500, `${delay} ms: ${what} kommt nicht an`);
    }
    late.push(shown); room.push(clock.time - from);
    for (let i = 0; i < 60; i++) { clock.runUntil(clock.time + 1000 / 60); device.shown(); }
  };
  for (let i = 0; i < 4; i++) {
    device.io.attack(); wait(me => me.act === "gS1", "Angriff");
    device.io.command(GK_CMD.jump); wait(me => !me.ground, "Sprung");
    const x = fighter(device.shown().cur, ME).x, side = i % 2 ? 1 : -1;
    device.io.set({ x: side, y: 0 }, true); clock.set(() => device.io.set({ x: 0 }, true), 300); wait(me => (me.x - x) * side > .05, "Schritt");
    device.io.set({ ha: true }, true); clock.set(() => device.io.set({ ha: false }, true), 300); wait(me => me.guard, "Block");
  }
  assert.ok(Math.max(...late) <= 51, `${delay} ms: ${Math.max(...late).toFixed(0)} ms bis zum Bild`);
  // Standing still, both pictures agree.
  const me = fighter(device.shown().cur, ME), real = t.room.game.players[ME];
  assert.ok(Math.abs(me.x - real.x) < .02 && me.act === real.act, `${delay} ms: am Ende gleicher Stand`);
  lines.push(`Hin und zurück ${2 * delay} ms: eigene Eingabe sichtbar nach ${pct(late, .5).toFixed(0)} ms (max ${Math.max(...late).toFixed(0)}), ohne Vorausberechnung ${pct(room, .5).toFixed(0)} ms (max ${Math.max(...room).toFixed(0)})`);
}

// ---- A whole fight against the bot: the picture stays with the room, and only the room decides.
for (const link of [{ delay: 0, jitter: 0, loss: 0 }, { delay: 50, jitter: 20, loss: .01 }, { delay: 75, jitter: 40, loss: .03 }, { delay: 125, jitter: 50, loss: .03 }]) {
  const clock = new Clock(), random = rng(link.delay + 3), t = table(clock, link, 11 + link.delay, s => botMatchInput(s, FOE)), { device, truth } = t, name = `${2 * link.delay} ms`;
  const play = () => {
    const roll = random(), g = t.room.game;
    if (roll < .35) device.io.attack();
    else if (roll < .6) device.io.command([GK_CMD.jump, GK_CMD.specialV2, GK_CMD.throw, GK_CMD.super, GK_CMD.block][Math.floor(random() * 5)]);
    else if (roll < .7) { device.io.set({ ha: true }, true); clock.set(() => device.io.set({ ha: false }, true), 250); }
    else if (roll < .72) device.clear();
    else { const to = g.players[FOE].x > g.players[ME].x ? 1 : -1; device.io.set({ x: random() < .7 ? to : random() < .5 ? -to : 0, y: random() < .2 ? 1 : 0 }, true); }
    clock.set(play, 90 + random() * 260);
  };
  clock.set(play, START + 200);
  const off: number[] = [], place = { own: [] as number[], foe: [] as number[] }, seen = new Map<number, number>(), pending: { at: number; x: number; foe: number; act: string; alpha: number; step: number }[] = [], step: number[] = [];
  let last = -Infinity, ghosts = 0, struck = 0, moves = 0, act = "", actAt = 0, cost = 0, frames = 0, before: { x: number; act: string } | undefined; const phases = new Set<string>(), fresh: number[] = []; let hits = 0, apart = 0;
  while (!t.room.done && clock.time < START + 150000) {
    clock.runUntil(clock.time + 1000 / 60);
    const snap = device.snapshot(), copy = frames % 50 ? undefined : JSON.stringify(snap), from = performance.now(), v = device.shown(); cost += performance.now() - from; frames++;
    if (copy) assert.equal(JSON.stringify(snap), copy, "der Snapshot bleibt unberührt");
    // The countdown before the start signal has no clock of the room yet.
    if (clock.time > START + 400) assert.ok(v.simTime >= last, `${name}: Uhr läuft rückwärts`); last = v.simTime;
    assert.ok(v.alpha >= 0 && v.alpha <= 1 && v.cur.time - v.prev.time <= 50);
    const g = v.cur.game as KombatGame, r = snap.game as KombatGame; phases.add(g.phase);
    for (const id of [ME, FOE]) { const a = g.players[id], b = r.players[id]; assert.ok(a.hp === b.hp && a.meter === b.meter && a.rounds >= b.rounds, `${name}: Energie nur vom Raum`); }
    if (r.phase === "fight") assert.ok(g.phase === "fight", `${name}: kein vorhergesagtes Rundenende (${g.phase})`);
    if (r.phase === "finish") assert.ok(g.phase === "finish" || g.phase === "end", `${name}: ${g.phase}`);
    if (!snap.done) assert.equal(v.cur.done, false);
    // Every event of the room is there and keeps its moment; what comes on top is newer than the snapshot.
    assert.deepEqual(v.cur.events.slice(0, snap.events.length).map(e => e.seq), snap.events.map(e => e.seq), `${name}: Ereignisse des Raums`);
    v.cur.events.forEach((e, i) => {
      assert.ok(e.at <= v.simTime, `${name}: Ereignis aus der Zukunft`);
      if (i >= snap.events.length) return;
      const old = seen.get(e.seq); if (old === undefined) seen.set(e.seq, e.at); else assert.equal(e.at, old, `${name}: Ereignis springt`);
      if (e.hit && old === undefined && clock.time > START + 400) fresh.push(v.simTime - e.at);
    });
    // The last hit of a fighter and its event belong together, or bands and chains let go (sameHit in kombatSpecials.ts).
    for (const id of [ME, FOE]) { const hit = v.cur.events.findLast(e => (e.kind === "hit" || e.kind === "bighit") && e.ids[0] === id), late = hit && hit.at - g.players[id].hurtAt; if (late !== undefined && late > -200) { hits++; if (late < -1 || late > 51) apart++; } }
    const mine = g.players[ME], foe = g.players[FOE];
    if (g.phase === "fight") {
      off.push(v.ahead);
      pending.push({ at: v.cur.time, step: v.prev.time, alpha: v.alpha, x: lerp(fighter(v.prev, ME), mine, v.alpha, "x"), foe: lerp(fighter(v.prev, FOE), foe, v.alpha, "x"), act: mine.act });
      if (mine.act && (mine.act !== act || mine.actAt - actAt > 120)) { moves++; actAt = mine.actAt; const shown = { act: mine.act, at: mine.actAt }; clock.set(() => { for (const [at, s] of truth) if (Math.abs(at - shown.at) <= 200 && s.players[ME].act === shown.act) return; if ([...truth].some(([at, s]) => at >= shown.at - 100 && at <= shown.at + 100 && s.players[ME].stun)) struck++; else ghosts++; }, 1200); }
      act = mine.act;
      if (before && before.act === mine.act && !mine.stun) step.push(Math.abs(pending.at(-1)!.x - before.x));
      before = { x: pending.at(-1)!.x, act: mine.act };
    } else { act = ""; before = undefined; }
  }
  for (const p of pending) { const a = truth.get(p.step), b = truth.get(p.at); if (!a || !b || a.phase !== "fight" || b.phase !== "fight") continue;
    place.own.push(Math.abs(lerp(a.players[ME], b.players[ME], p.alpha, "x") - p.x)); place.foe.push(Math.abs(lerp(a.players[FOE], b.players[FOE], p.alpha, "x") - p.foe)); }
  assert.ok(phases.has("fight") && moves > 15, `${name}: ${moves} Züge`);
  assert.ok(apart / hits < .02, `${name}: Treffer und Trefferzeit passen in ${apart} von ${hits} Bildern nicht zusammen`);
  assert.ok(pct(place.own, .5) < .05 && pct(place.own, .9) < .6, `${name}: eigene Figur ${pct(place.own, .5).toFixed(2)}/${pct(place.own, .9).toFixed(2)} m daneben`);
  // A hit of the opponent that is still on its way takes a move back; anything else would be a wrong guess.
  assert.ok(ghosts / moves <= .08, `${name}: ${ghosts} von ${moves} Zügen ohne Grund vorhergesagt`);
  assert.ok(device.predict.lead <= 400);
  lines.push(`Kampf bei ${name}, Jitter ${link.jitter} ms, Verlust ${link.loss * 100} %: Vorlauf Median ${pct(off, .5).toFixed(0)} ms, eigene Figur Median/P90 ${pct(place.own, .5).toFixed(2)}/${pct(place.own, .9).toFixed(2)} m neben dem Raum, Gegner ${pct(place.foe, .5).toFixed(2)}/${pct(place.foe, .9).toFixed(2)} m, von ${moves} Zügen ${struck} durch Treffer des Gegners und ${ghosts} aus anderem Grund zurückgenommen, ${(cost / frames).toFixed(2)} ms je Bild`);
}
console.log(`Vorausberechnung Golden Kombat erfolgreich: Eingaben sofort im Bild, Energie und Runden nur vom Raum, Treffer und Effekte passen zusammen.\n  ${lines.join("\n  ")}`);

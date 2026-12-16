/**
 * Network harness for the fighting games: the real send pacing of the devices (src/matches/controlSend.ts,
 * once as in MatchStage and once as in the room screen) on a virtual clock, a modelled uplink with delay,
 * jitter and loss of volatile packets, the authority's 25-ms gap per device (shared/roomCore.ts) and the
 * match path of applyPartyControl (advance to the arrival, then setMatchControl), plus the 50-ms room tick.
 * Measures how long a tap takes to reach the authority and what gets lost or changed on the way.
 * Run: npx tsx scripts/fight-netsim-test.ts
 */
import assert from "node:assert/strict";
import { CONTROL_GAP, createPacer, type PacerTimers } from "../src/matches/controlSend";
import { advanceMatch, createMatch, setMatchControl } from "../shared/matches/framework";
import { NEUTRAL_MATCH_INPUT, type MatchInput } from "../shared/matches/types";

/** Virtual clock: timers run in time order, equal times in the order they were set. */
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

// ---- The pacing itself (behaviour of MatchStage and the room screen, kept by the extraction).
{
  const clock = new Clock(), sent: [number, string][] = [];
  const pace = (clearFirst: boolean, ready = () => true) => createPacer<[string]>(clock, ready, v => sent.push([clock.time, v]), clearFirst);
  // At most one packet per 30 ms; the latest waiting packet wins.
  const a = pace(false);
  clock.time = 100; a.send("1"); clock.time = 110; a.send("2"); clock.time = 120; a.send("3"); clock.runUntil(200);
  assert.deepEqual(sent, [[100, "1"], [130, "3"]]);
  // Not ready: nothing goes out, a waiting packet stays.
  sent.length = 0; let ready = true;
  const b = pace(true, () => ready);
  clock.time = 300; b.send("x"); clock.time = 310; b.send("y"); ready = false; b.send("z"); ready = true; clock.runUntil(400);
  assert.deepEqual(sent, [[300, "x"], [330, "y"]]);
  // Match view: an immediate send keeps a waiting one, which then follows 30 ms later; the room screen drops it.
  for (const clearFirst of [false, true]) {
    sent.length = 0;
    const c = pace(clearFirst);
    clock.time = 500; c.send("first"); clock.time = 510; c.send("waiting");
    clock.time = 530; c.send("now"); clock.runUntil(600);
    assert.deepEqual(sent.map(e => e[1]), clearFirst ? ["first", "now"] : ["first", "now", "waiting"]);
  }
  // Known for K02: a reliable tap that has to wait is replaced by a later volatile packet of the same gap.
  sent.length = 0;
  const d = createPacer<[boolean]>(clock, () => true, reliable => sent.push([clock.time, String(reliable)]), false);
  clock.time = 700; d.send(false); clock.time = 710; d.send(true); clock.time = 720; d.send(false); clock.runUntil(800);
  assert.deepEqual(sent, [[700, "false"], [730, "false"]], "der Tipp geht ungesichert hinaus");
}

// ---- Network model.
interface Uplink { delay: number; jitter: number; loss: number }
interface Setup { name: string; players: number; uplinks: Uplink[]; seconds: number; seed: number }
interface Tap { player: number; kind: "a" | "b" | "n"; value: number; count: number; at: number; applied?: number; dropped?: boolean; value2?: number }

function simulate(setup: Setup) {
  const clock = new Clock(), random = rng(setup.seed), ids = Array.from({ length: setup.players }, (_, i) => `p${i}`);
  const match = createMatch("schulterkampfvoll", ids.map((id, style) => ({ id, style })), setup.seed);
  const startAt = 1000, taps: Tap[] = [];
  let sent = 0, lost = 0, rejected = 0, volatileTaps = 0, ties = 0;
  const lastAccepted = ids.map(() => -1e9), lastDelivery = ids.map(() => 0), seq = ids.map(() => 0);
  const appliedAt = new Map<number, string[]>();

  // Authority: room tick and arriving packets (match path of applyPartyControl, 25-ms gap of roomCore).
  clock.every(50, () => { if (clock.time >= startAt) advanceMatch(match, clock.time - startAt); });
  const arrive = (i: number, input: MatchInput, n: number) => {
    const now = clock.time;
    if (now - lastAccepted[i] < 25) { rejected++; return; }
    const p = match.players[i], before = { a: p.usedA, b: p.usedB, n: p.usedN };
    advanceMatch(match, now - startAt);
    if (!setMatchControl(match, ids[i], input, n, now - startAt, now)) return;
    lastAccepted[i] = now;
    const tick = Math.floor((now - startAt) / 50), here = appliedAt.get(tick) ?? [];
    for (const kind of ["a", "b", "n"] as const) {
      const from = before[kind], to = kind === "a" ? input.ca : kind === "b" ? input.cb : input.cn;
      for (const tap of taps.filter(t => t.player === i && t.kind === kind && t.count > from && t.count <= to)) {
        // setMatchControl runs at most three taps of a kind per packet; every command gets the packet's value.
        tap.applied = now; tap.dropped = tap.count > from + 3; tap.value2 = input.n;
        if (!tap.dropped && !here.includes(ids[i])) here.push(ids[i]);
      }
    }
    appliedAt.set(tick, here);
  };

  ids.forEach((_, i) => {
    const link = setup.uplinks[i], input: MatchInput = { ...NEUTRAL_MATCH_INPUT };
    // Room screen: 30-ms gap, then the socket (reliable or volatile) to the authority.
    const room = createPacer<[MatchInput, boolean]>(clock, () => clock.time >= startAt, (packet, reliable) => {
      sent++; seq[i]++;
      if (!reliable && random() < link.loss) { lost++; return; }
      const at = Math.max(lastDelivery[i], clock.time + link.delay + random() * link.jitter);
      lastDelivery[i] = at;
      const n = seq[i], copy = { ...packet };
      clock.set(() => arrive(i, copy, n), at - clock.time);
    }, true);
    // Match view: 30-ms gap, the held values and counters of this device.
    let carried = { ca: 0, cb: 0, cn: 0 };
    const view = createPacer<[boolean]>(clock, () => clock.time >= startAt, reliable => {
      if (!reliable && (input.ca > carried.ca || input.cb > carried.cb || input.cn > carried.cn)) volatileTaps++;
      carried = { ca: input.ca, cb: input.cb, cn: input.cn };
      room.send({ ...input }, reliable);
    }, false);
    clock.every(100, () => view.send(false));
    // The player: taps every 80–400 ms (sometimes two commands within 40 ms), stick changes in between.
    const play = () => {
      const roll = random();
      if (roll < .35) { input.ca++; taps.push({ player: i, kind: "a", value: 0, count: input.ca, at: clock.time }); view.send(true); }
      else if (roll < .55) { input.cb++; taps.push({ player: i, kind: "b", value: 0, count: input.cb, at: clock.time }); view.send(true); }
      else if (roll < .85) {
        const value = 1 + Math.floor(random() * 3);
        input.cn++; input.n = value; taps.push({ player: i, kind: "n", value, count: input.cn, at: clock.time }); view.send(true);
        if (random() < .3) clock.set(() => { const v = 1 + Math.floor(random() * 3); input.cn++; input.n = v; taps.push({ player: i, kind: "n", value: v, count: input.cn, at: clock.time }); view.send(true); }, 20 + random() * 20);
      } else { Object.assign(input, { x: Math.round(random() * 2 - 1), y: Math.round(random() * 2 - 1) }); view.send(false); }
      if (clock.time < startAt + setup.seconds * 1000) clock.set(play, 80 + random() * 320);
    };
    clock.set(play, startAt + random() * 100);
  });
  clock.runUntil(startAt + setup.seconds * 1000 + 1000);
  for (const here of appliedAt.values()) if (here.length > 1) ties++;

  const per = (i: number) => taps.filter(t => t.player === i && t.applied !== undefined).map(t => t.applied! - t.at);
  return {
    taps: taps.length, missing: taps.filter(t => t.applied === undefined).length, dropped: taps.filter(t => t.dropped).length,
    changed: taps.filter(t => t.kind === "n" && !t.dropped && t.applied !== undefined && t.value2 !== t.value).length,
    latency: taps.filter(t => t.applied !== undefined).map(t => t.applied! - t.at), per, sent, lost, rejected, volatileTaps, ties
  };
}

const WLAN: Uplink = { delay: 20, jitter: 10, loss: 0 }, MOBILE: Uplink = { delay: 60, jitter: 60, loss: .02 }, HOST: Uplink = { delay: 0, jitter: 0, loss: 0 };
const setups: Setup[] = [
  { name: "WLAN, 4 Geräte", players: 4, uplinks: [WLAN, WLAN, WLAN, WLAN], seconds: 20, seed: 1 },
  { name: "Mobilfunk, 4 Geräte", players: 4, uplinks: [MOBILE, MOBILE, MOBILE, MOBILE], seconds: 20, seed: 2 },
  { name: "Handy-Host + 3 Mobilfunk", players: 4, uplinks: [HOST, MOBILE, MOBILE, MOBILE], seconds: 20, seed: 3 }
];
const lines: string[] = [];
for (const setup of setups) {
  const r = simulate(setup), again = simulate(setup);
  assert.deepEqual({ ...again, per: [0, 1, 2, 3].map(again.per) }, { ...r, per: [0, 1, 2, 3].map(r.per) }, `${setup.name}: deterministisch`);
  // Cumulative counters: every tap reaches the authority, also after lost or refused packets.
  assert.equal(r.missing, 0, `${setup.name}: Tipps verloren`);
  const host = setup.uplinks[0] === HOST ? ` · Host ${pct(r.per(0), .5).toFixed(0)} ms, übrige ${pct(r.per(1).concat(r.per(2), r.per(3)), .5).toFixed(0)} ms (Median)` : "";
  lines.push(`${setup.name}: ${r.taps} Tipps, Ankunft Median ${pct(r.latency, .5).toFixed(0)} ms / P95 ${pct(r.latency, .95).toFixed(0)} ms / max ${Math.max(...r.latency).toFixed(0)} ms; ` +
    `${r.sent} Pakete, ${r.lost} verloren, ${r.rejected} unter 25 ms abgewiesen; ${r.volatileTaps} Tipps ungesichert, ${r.changed} Befehle mit fremdem Wert (BF2), ${r.dropped} über drei je Paket verworfen; ${r.ties} Takte mit Tipps mehrerer Spieler${host}`);
}
assert.equal(CONTROL_GAP, 30);
console.log(`Netz-Harness erfolgreich: Taktung wie Kampfansicht und Raum, deterministisch, kein Tipp verloren.\n  ${lines.join("\n  ")}`);

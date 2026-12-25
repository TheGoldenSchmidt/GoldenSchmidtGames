import { goldenKombat, isThrow, type KombatState } from "../../shared/matches/goldenKombat";
import { MATCH_STEP } from "../../shared/matches/framework";
import { NEUTRAL_MATCH_INPUT, type MatchEvent, type MatchInput, type MatchState } from "../../shared/matches/types";

/**
 * Prediction of the web view of Golden Kombat (as `KombatGame.Online.cs` in Unity, but with the rules
 * themselves). The room decides; this device only draws ahead of it: it takes the latest snapshot and runs
 * the rules on by the measured delay, with the own recent stick and the taps the room has not counted yet,
 * while the opponent keeps guard, crouch and walking direction. So the own fighter answers at once.
 *
 * The picture is one moment of one run of the rules: figures, shots and contacts fit together, as the effects
 * need it (kombatSpecials.ts). So an own hit shows its sparks at once. Energy, meter, rounds and results come from
 * the room alone (sound and texts too, see MatchStage), and so do K.o., the finisher and a caught ulti. A wrong
 * guess disappears with the next snapshot; the difference in place fades out. Nothing here reaches the room.
 */

/** A tap to the room counts later than this device sees it; the delay stays within these bounds (ms). */
const LEAD_MAX = 400;
/** Taps the room never counted are forgotten. */
const TAP_LIFE = 1500;
/** Without snapshots the picture stops this long after the last one, as in the other games. */
const STALL = 250;
/** Time constants (ms): the clock towards the measured delay, a corrected place towards the predicted one. */
const CLOCK_EASE = 300, PLACE_EASE = 70;
/** From this distance (m) on a correction is a jump (teleport, new round), not a slip. */
const JUMP = 1.5;
/** A move whose start the room dates slightly differently goes on from the shown start. */
const SAME_ACT = 120;
/** The same contact in two runs, or in a run and in the room, lies at most this far apart. */
const SAME_EVENT = 100;

interface Tap { kind: "a" | "n"; value: number; x: number; y: number; ha: boolean; number: number; at: number; /** Held back behind a command of another value; never measured. */ waits: boolean; late: boolean }
interface Shown { x: number; y: number }
/** An event on screen: `at` when it began there, `real` when the latest run or the room dates it. */
interface Mark { key: string; at: number; real: number }

export interface KombatView { prev: MatchState; cur: MatchState; alpha: number; simTime: number; ahead: number }

export function kombatPredict(id: string) {
  const sticks: { at: number; x: number; y: number; ha: boolean }[] = [], slip = new Map<string, Shown>(), acts = new Map<string, { act: string; at: number }>();
  let taps: Tap[] = [], count = { a: 0, n: 0 };
  let snap: { state: KombatState; at: number } | undefined, base: KombatState | undefined;
  /** `offset`: display time in the room's clock minus the device's; `lead`: ms from a tap until the room counts it. */
  let offset = 0, lead = 0, measured = false, last = 0, clock = -Infinity, dirty = true;
  let prev: KombatState | undefined, cur: KombatState | undefined, target = NaN, marks: Mark[] | undefined;

  /** The own stick and block as sent. */
  function stick(input: MatchInput, now: number) {
    const old = sticks.at(-1);
    if (old && old.x === input.x && old.y === input.y && old.ha === input.ha) return;
    sticks.push({ at: now, x: input.x, y: input.y, ha: input.ha });
    while (sticks.length > 2 && now - sticks[1].at > TAP_LIFE) sticks.shift();
    dirty = true;
  }

  /** A tap with the direction it carries (`kombatPackets`), before it is sent. */
  function tap(input: MatchInput, aim: { x: number; y: number }, command: number | undefined, now: number) {
    const kind = command === undefined ? "a" : "n", number = Math.max(count[kind], kind === "a" ? input.ca : input.cn) + 1;
    count[kind] = number;
    const t: Tap = { kind, value: command ?? 0, x: aim.x, y: aim.y, ha: input.ha, number, at: now, waits: false, late: false };
    t.waits = t.late = held(t);
    taps.push(t); dirty = true;
  }
  /** A packet carries one command value: another one waits until the room has counted the earlier ones. */
  const held = (t: Tap) => t.kind === "n" && taps.some(o => o.kind === "n" && o.number < t.number && o.value !== t.value);

  /** Input lost (menu, background): taps not sent yet are dropped there as well. */
  function clear(input: MatchInput, now: number) {
    taps = taps.filter(t => t.number <= (t.kind === "a" ? input.ca : input.cn));
    count = { a: input.ca, n: input.cn };
    stick({ ...input, x: 0, y: 0, ha: false }, now);
    dirty = true;
  }

  /** Counted taps leave the list; how long they took is the delay. */
  function acknowledge(state: MatchState, now: number) {
    const own = state.players.find(p => p.id === id);
    if (!own) return;
    taps = taps.filter(t => {
      if (t.number > (t.kind === "a" ? own.usedA : own.usedN)) return now - t.at <= TAP_LIFE;
      // Counted somewhere in the last step, on average half of it before the snapshot.
      const took = Math.max(0, Math.min(LEAD_MAX, now - t.at - MATCH_STEP / 2));
      if (!t.late) { lead = measured ? lead + (took - lead) * .3 : took; measured = true; }
      return false;
    });
    if (!measured) lead = Math.min(LEAD_MAX, own.rtt + MATCH_STEP / 2);
    for (const t of taps) if (t.waits && !held(t)) { t.waits = false; t.at = now; }
  }

  /** The snapshot as a match this device can run: the opponent holds what it does. */
  function runnable(state: KombatState): KombatState {
    const s = structuredClone({ ...state, events: [] }) as KombatState;
    for (const p of s.players) {
      const me = s.game.players[p.id], runs = me?.ground && !me.act && !me.stun && Math.abs(me.vx) > .5 ? Math.sign(me.vx) : 0;
      if (p.id !== id && me) p.input = { ...NEUTRAL_MATCH_INPUT, x: runs, y: me.crouch ? 1 : 0, ha: me.guard };
      p.inputUntil = Infinity;
    }
    return s;
  }

  /** One rules step of the prediction. What only the room may decide cannot happen in it. */
  function step(s: KombatState) {
    const g = s.game;
    s.time += MATCH_STEP;
    // The room draws a faction for whoever does not pick; a finished match stands still.
    if (g.phase === "select" || s.done) return;
    const fight = g.phase === "fight", list = Object.values(g.players), kept = list.map(me => ({ me, hp: me.hp, inv: me.invUntil }));
    // No K.o. and no end by time …
    if (fight) { g.training = { mode: "stehen" }; for (const me of list) if (me.hp > 0) me.hp = 1e6; }
    // … and nothing that starts a scene: neither the first blow of an ulti nor the finishing hit.
    const staged = g.phase === "finish" ? list : list.filter(me => me.act.endsWith("Ulti") || me.act.endsWith("Super")).flatMap(me => list.filter(o => o !== me && o.stun !== "ulti"));
    for (const me of staged) me.invUntil = Infinity;
    goldenKombat.step(s, MATCH_STEP / 1000);
    delete g.training;
    for (const { me, hp, inv } of kept) { if (fight) me.hp = hp; if (me.invUntil === Infinity) me.invUntil = inv; }
  }

  /**
   * When the events of this run show. One already on screen keeps its moment, whatever the new run or the room dates it.
   * One the prediction could not know (a hit of the opponent) begins when it arrives, `late` ms after it happened.
   * A fighter's last hit moves along with its event: effects tell by the two what belongs together.
   */
  function settle(s: KombatState, room: readonly MatchEvent[], late: number) {
    const old = marks ?? [], first = !marks, next: Mark[] = [], moved: { ids: string[]; real: number; by: number }[] = [];
    const show = (e: MatchEvent, delay: number): MatchEvent => {
      const key = [e.kind, ...e.ids, e.hit?.by, e.hit?.move].join(" ");
      let best = -1;
      old.forEach((m, i) => { if (m.key === key && Math.abs(m.real - e.at) <= SAME_EVENT && (best < 0 || Math.abs(m.real - e.at) < Math.abs(old[best].real - e.at))) best = i; });
      const at = best < 0 ? e.at + delay : old.splice(best, 1)[0].at;
      next.push({ key, at, real: e.at });
      if (e.hit && at !== e.at) moved.push({ ids: e.ids, real: e.at, by: at - e.at });
      return { ...e, at };
    };
    // The run starts without events: whatever it holds is newer than the snapshot.
    s.events = [...room.map(e => show(e, first ? 0 : late)), ...s.events.map(e => show(e, 0))];
    marks = next;
    for (const me of Object.values(s.game.players)) {
      const hit = moved.findLast(m => m.ids[0] === me.id && m.real - me.hurtAt >= -1 && m.real - me.hurtAt <= MATCH_STEP);
      if (hit) me.hurtAt += hit.by;
    }
  }

  /** Runs the snapshot on to `until`; keeps the last two steps. `late`: how far the picture is past the snapshot. */
  function run(until: number, late: number) {
    const s = structuredClone(base!), own = s.players.find(p => p.id === id)!;
    let waiting = taps.filter(t => !t.waits);
    prev = undefined;
    while (s.time < until) {
      if (s.time + MATCH_STEP >= until) prev = structuredClone(s);
      const end = s.time + MATCH_STEP;
      const due = waiting.filter(t => t.at + offset < end);
      waiting = waiting.filter(t => !due.includes(t));
      if (s.game.phase === "fight") for (const t of due) {
        own.input = { ...own.input, x: t.x, y: t.y, ha: t.ha, hb: t.kind === "a" || Math.hypot(t.x, t.y) > .08 };
        goldenKombat.press!(s, own, t.kind, s.time, t.value);
      }
      const now = sticks.findLast(e => e.at + offset < end) ?? sticks[0];
      if (now) own.input = { ...own.input, x: now.x, y: now.y, ha: now.ha, hb: Math.hypot(now.x, now.y) > .08 };
      step(s);
    }
    settle(s, snap!.state.events, late);
    cur = s; prev ??= s;
    const room = snap!.state.game.players;
    for (const state of new Set([prev, cur])) {
      state.done = snap!.state.done;
      for (const me of Object.values(state.game.players)) { const { hp, meter, dealt, combo } = room[me.id]; Object.assign(me, { hp, meter, dealt, combo }); }
    }
    // A move that goes on keeps the start it was shown with (the grip of a throw moves it on purpose).
    for (const me of Object.values(cur.game.players)) {
      const old = acts.get(me.id), same = old && me.act && old.act === me.act && !isThrow(me.act) && Math.abs(old.at - me.actAt) < SAME_ACT;
      if (same) me.actAt = old.at; else acts.set(me.id, { act: me.act, at: me.actAt });
    }
  }

  const place = (key: string, alpha: number): Shown | undefined => {
    const a = prev?.game.players[key], b = cur?.game.players[key];
    if (!a || !b) return;
    const k = Math.hypot(b.x - a.x, b.y - a.y) > JUMP ? 1 : alpha;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };

  /**
   * The picture at `now`. `state` arrived at `at`; `active`: this device may act. A match without the own
   * fighter, or one that stands still, is shown without a lead.
   */
  function view(state: MatchState, at: number, now: number, active: boolean): KombatView {
    const fresh = snap?.state !== state;
    const drawn = new Map<string, Shown>();
    if (fresh) {
      if (snap && state.time < snap.state.time) { acts.clear(); slip.clear(); marks = undefined; clock = -Infinity; }
      snap = { state: state as KombatState, at };
      acknowledge(state, now);
      base = runnable(snap.state); dirty = true;
    }
    const goal = state.time - at + (active ? lead : 0), off = goal - offset;
    const jump = clock === -Infinity || Math.abs(off) > LEAD_MAX + STALL;
    offset = jump ? goal : offset + off * (1 - Math.exp(-(now - last) / CLOCK_EASE));
    // Never back in time, never before the snapshot, and no longer than STALL without one.
    const until = Math.max(state.time, Math.min(now + offset, state.time + lead + STALL)), time = jump ? until : Math.max(clock, until);
    const along = () => Math.min(1, Math.max(0, (time - target) / MATCH_STEP + 1));
    const elapsed = Math.max(0, now - last), next = state.time + Math.max(0, Math.ceil((time - state.time) / MATCH_STEP - 1e-6)) * MATCH_STEP;
    if (dirty || next !== target) {
      // Where everyone stood in the last picture's prediction, at the moment of this one.
      if (cur && !jump) for (const key of Object.keys(cur.game.players)) { const p = place(key, along()); if (p) drawn.set(key, p); }
      run(next, Math.max(0, time + MATCH_STEP - state.time)); target = next; dirty = false;
    }
    last = now; clock = time;
    const alpha = prev === cur ? 1 : along();
    for (const [key, old] of drawn) {
      const p = place(key, alpha); if (!p) continue;
      const s = slip.get(key) ?? { x: 0, y: 0 }, x = s.x + old.x - p.x, y = s.y + old.y - p.y;
      slip.set(key, Math.hypot(x, y) < JUMP ? { x, y } : { x: 0, y: 0 });
    }
    const simTime = Math.max(state.time, time + MATCH_STEP);
    const fade = Math.exp(-elapsed / PLACE_EASE);
    for (const s of slip.values()) { s.x *= fade; s.y *= fade; }
    const moved = (s: KombatState): MatchState => {
      const players = { ...s.game.players };
      for (const [key, d] of slip) if (players[key] && (Math.abs(d.x) > .002 || Math.abs(d.y) > .002)) players[key] = { ...players[key], x: players[key].x + d.x, y: Math.max(0, players[key].y + d.y) };
      return { ...s, game: { ...s.game, players } };
    };
    return { prev: moved(prev!), cur: moved(cur!), alpha, simTime, ahead: Math.max(0, time - state.time - (now - at)) };
  }

  return { stick, tap, clear, view, get lead() { return lead; } };
}

import { emit, hash, presence, random, randomInt, rank, shuffled, type MatchModule, type MatchPlayer, type MatchState } from "./types";

/**
 * Arrow Masters – target archery in first person. Everyone shoots at the same time at a target of their own in the
 * same conditions: five rounds with three arrows each, every round at another distance and in other weather. The closer
 * to the middle, the more points (10 … 1). The device sends the aim it shows (sway included) and the draw; flight,
 * wind and points are computed here.
 *
 * Space: metres, the eye is the origin, x right, y up, z towards the target, whose centre is at (0, 0, distance).
 */
export const AM = {
  rounds: 5, arrows: 3,
  announceMs: 2600, aimMs: 25000, settleMs: 800, resultMs: 5200,
  /** Shoot-off among the leaders: one arrow each, no wind. */
  tieAimMs: 12000, tieDistance: 50,
  gravity: 9.8, speed: 58,
  /** Full draw after this time; a draw below `minDraw` is put down again without a shot. */
  drawMs: 850, minDraw: .4, reloadMs: 450,
  /** Radius of the target face, number of rings, half the arrow shaft (touching a line counts as the better ring). */
  radius: .9, rings: 10, shaft: .008, eyeHeight: 1.6,
  /** Aim input 1 = this angle (radians). */
  aimRange: .2,
  /** Sideways acceleration per m/s of wind. */
  windPush: .32,
  /** Shortest and longest distances of the five rounds; the first and the last keep their place, the middle is shuffled. */
  distances: [[20, 25], [30, 35], [40, 45], [50, 55], [60, 70]],
  /** Longest time an arrow can be in the air (weak draw, longest distance). */
  maxFlightMs: 2200
} as const;

export type WeatherId = "sun" | "wind" | "rain" | "fog" | "snow" | "storm";
export interface Weather {
  name: string;
  /** What it changes and what to do about it. */
  hint: string;
  /** Wind strength in m/s (the side is drawn). */
  wind: readonly [number, number];
  /** Share of the wind that comes and goes, and the length of one gust. */
  gust: number; gustMs: number;
  /** Arrows fall this much faster. */
  drop: number;
  /** The hand trembles this much more. */
  sway: number;
}
export const WEATHERS: Readonly<Record<WeatherId, Weather>> = {
  sun: { name: "Sonne", hint: "Kaum Wind. Hier zählt nur die Entfernung.", wind: [0, 1], gust: 0, gustMs: 6000, drop: 1, sway: 1 },
  wind: { name: "Wind", hint: "Starker Seitenwind: Ziel gegen die Windrichtung.", wind: [4, 6.5], gust: .15, gustMs: 5200, drop: 1, sway: 1.1 },
  rain: { name: "Regen", hint: "Nasse Pfeile fallen schneller: Ziel etwas höher.", wind: [1, 3], gust: .1, gustMs: 5600, drop: 1.22, sway: 1 },
  fog: { name: "Nebel", hint: "Schwaden verdecken die Scheibe: Warte auf eine Lücke.", wind: [0, 1.5], gust: 0, gustMs: 6000, drop: 1, sway: 1 },
  snow: { name: "Schnee", hint: "Kalte Finger zittern: Spann den Bogen nicht zu lange.", wind: [1.5, 3.5], gust: .2, gustMs: 6400, drop: 1.06, sway: 1.7 },
  storm: { name: "Gewitter", hint: "Heftige Böen: Schieß, wenn der Wind nachlässt.", wind: [5, 7.5], gust: .55, gustMs: 4200, drop: 1.12, sway: 1.35 }
};
export interface Conditions {
  distance: number; weather: WeatherId;
  /** Mean wind in m/s, positive = to the right. */
  wind: number;
  /** Start of the gusts within their period (0 … 1). */
  gustAt: number;
}

/** One arrow of the running round. `x`/`y`: where it crosses the plane of the target, measured from its centre. */
export interface Arrow { owner: string; at: number; landAt: number; wind: number; x: number; y: number; points: number; landed: boolean }
export interface Archer { id: string; shots: number; readyAt: number; drawAt?: number }
export interface ArrowGame {
  round: number;
  phase: "announce" | "aim" | "result" | "done";
  phaseStart: number;
  conditions: Conditions;
  /** Coming rounds; stays with the authority. */
  plan?: Conditions[];
  archers: Record<string, Archer>;
  arrows: Arrow[];
  /** Points of the finished rounds. */
  points: Record<string, number>;
  /** Arrows in the gold (9 and 10). */
  golds: Record<string, number>;
  tiebreak?: string[];
  winner?: string;
}

export const arrowsOf = (g: ArrowGame) => g.tiebreak ? 1 : AM.arrows;
export const aimTimeOf = (g: ArrowGame) => g.tiebreak ? AM.tieAimMs : AM.aimMs;
export const shootsIn = (g: ArrowGame, id: string) => !!g.archers[id] && (!g.tiebreak || g.tiebreak.includes(id));

/** Wind in m/s at a time of the match. It is the same for everyone; the wind at the release counts for the whole flight. */
export function windAt(c: Conditions, time: number) {
  const w = WEATHERS[c.weather];
  return c.wind * (1 + w.gust * Math.sin((time / w.gustMs + c.gustAt) * Math.PI * 2));
}
/** Fog: how clearly the target shows (0 … 1), the same on every device. */
export function clearnessAt(c: Conditions, time: number) {
  if (c.weather !== "fog") return 1;
  const wave = .5 + .5 * Math.sin((time / 5200 + c.gustAt) * Math.PI * 2);
  return .06 + .94 * Math.min(1, wave * 1.25) ** 2;
}
/** Elevation at which a fully drawn, dry arrow meets the centre of a target at this distance: the pins of the sight. */
export const sightPitch = (distance: number) => Math.asin(AM.gravity * distance / AM.speed ** 2) / 2;
/** Trembling of the aim (radians) while the bow is held; after about two and a half seconds the arm tires. */
export function swayAt(c: Conditions, time: number, heldMs: number): [number, number] {
  const t = time / 1000, tired = Math.max(0, heldMs - 2500) / 1000, size = Math.min(.0085, .0019 + tired * .0016) * WEATHERS[c.weather].sway;
  return [size * (.7 * Math.sin(t * 1.9 + 1) + .3 * Math.sin(t * 4.3)), size * (.7 * Math.sin(t * 1.5) + .3 * Math.cos(t * 3.7))];
}

export const pointsFor = (x: number, y: number) => Math.max(0, AM.rings - Math.floor(Math.max(0, Math.hypot(x, y) - AM.shaft) / (AM.radius / AM.rings)));
/** Flight of one arrow: time to the plane of the target and where it gets there. `power` 0 … 1 is the draw. */
export function shoot(c: Conditions, yaw: number, pitch: number, power: number, wind: number) {
  const v = AM.speed * (.55 + .45 * power), t = c.distance / (v * Math.cos(pitch) * Math.cos(yaw));
  const x = v * Math.cos(pitch) * Math.sin(yaw) * t + wind * AM.windPush * t * t / 2, y = v * Math.sin(pitch) * t - AM.gravity * WEATHERS[c.weather].drop * t * t / 2;
  return { flightMs: t * 1000, x, y, points: pointsFor(x, y) };
}
/** Aim that hits the centre with a full draw in this wind (bots, tests). */
export function solveAim(c: Conditions, wind: number) {
  const pitch = Math.asin(AM.gravity * WEATHERS[c.weather].drop * c.distance / AM.speed ** 2) / 2, t = c.distance / (AM.speed * Math.cos(pitch));
  return { yaw: Math.atan(-wind * AM.windPush * t * t / 2 / c.distance), pitch };
}

/** Five distances (growing at both ends of the match) in five different kinds of weather; the first round is sunny. */
function planRounds(s: MatchState): Conditions[] {
  const [first, ...rest] = AM.distances, last = rest.pop()!;
  const weathers: WeatherId[] = ["sun", ...shuffled(s, (Object.keys(WEATHERS) as WeatherId[]).filter(id => id !== "sun")).slice(0, AM.rounds - 1)];
  return [first, ...shuffled(s, rest), last].map(([from, to], i) => {
    const weather = weathers[i], [low, high] = WEATHERS[weather].wind;
    const strength = Math.round((low + random(s) * (high - low)) * 10) / 10;
    return { distance: from + 5 * randomInt(s, 0, (to - from) / 5), weather, wind: random(s) < .5 ? -strength : strength, gustAt: Math.round(random(s) * 100) / 100 };
  });
}

function startRound(s: MatchState<ArrowGame>, tiebreak?: string[]) {
  const g = s.game;
  g.phase = "announce"; g.phaseStart = s.time; g.arrows = [];
  if (tiebreak) { g.tiebreak = tiebreak; g.conditions = { distance: AM.tieDistance, weather: "sun", wind: 0, gustAt: 0 }; }
  else { g.round++; g.conditions = g.plan!.shift()!; }
  for (const a of Object.values(g.archers)) { a.shots = 0; a.readyAt = 0; delete a.drawAt; }
  emit(s, "round", "", []);
}

function loose(s: MatchState<ArrowGame>, p: MatchPlayer, power: number) {
  const g = s.game, a = g.archers[p.id];
  // The shooter saw the wind of one round trip ago.
  const wind = windAt(g.conditions, Math.max(g.phaseStart, s.time - (p.bot ? 0 : p.rtt)));
  const { flightMs, x, y, points } = shoot(g.conditions, p.input.ax * AM.aimRange, p.input.ay * AM.aimRange, Math.min(1, power), wind);
  a.shots++; a.readyAt = s.time + AM.reloadMs; delete a.drawAt;
  g.arrows.push({ owner: p.id, at: s.time, landAt: s.time + Math.min(AM.maxFlightMs, flightMs), wind, x, y, points, landed: false });
  emit(s, "loose", "", [p.id]);
}

/** Moves the round's points to the totals; the arrows of everyone show from now on. */
function score(g: ArrowGame) {
  if (g.tiebreak) {
    const miss = (id: string) => { const a = g.arrows.find(q => q.owner === id); return a ? Math.hypot(a.x, a.y) : Infinity; };
    const best = Math.min(...g.tiebreak.map(miss)), closest = g.tiebreak.filter(id => miss(id) === best);
    if (closest.length === 1) g.winner = closest[0];
    return;
  }
  for (const a of g.arrows) { g.points[a.owner] += a.points; if (a.points >= 9) g.golds[a.owner]++; }
}

function nextRound(s: MatchState<ArrowGame>) {
  const g = s.game;
  if (!g.tiebreak) {
    if (g.round < AM.rounds) { startRound(s); return; }
    const active = s.players.filter(p => !p.gone).map(p => p.id), top = Math.max(...active.map(id => g.points[id])), tied = active.filter(id => g.points[id] === top);
    if (tied.length > 1) { startRound(s, tied); return; }
    g.winner = tied[0];
  }
  g.phase = "done"; s.done = true;
}

export const arrowMasters: MatchModule<ArrowGame> = {
  id: "arrows",
  meta: {
    name: "Arrow Masters", players: [2, 3, 4, 5, 6], hz: 10,
    seconds: Math.ceil(((AM.rounds + 1) * (AM.announceMs + AM.maxFlightMs + AM.settleMs + AM.resultMs) + AM.rounds * AM.aimMs + AM.tieAimMs) / 1000) + 2,
    instruction: "Bogenschießen aus deiner Sicht: fünf Durchgänge auf die Zielscheibe, jeder bei anderem Wetter und aus anderer Entfernung. Die meisten Punkte gewinnen.",
    rules: "Alle schießen gleichzeitig, jeder drei Pfeile je Durchgang, und alle haben dieselbe Entfernung (20 bis 70 Meter) und dasselbe Wetter. Je näher an der Mitte, desto mehr Punkte: 10 im innersten Ring, 1 im äußersten, daneben 0. Berührt der Pfeil eine Linie, zählt der bessere Ring. Leg die Marke mit der Entfernung auf die Mitte der Scheibe; bei 45 Metern liegt der richtige Punkt zwischen 40 und 50. Seitenwind drückt den Pfeil weg, es zählt der Wind beim Loslassen. Im Regen fallen Pfeile schneller, im Nebel verschwindet die Scheibe zeitweise, bei Schnee zittert die Hand stärker, im Gewitter kommen Böen. Wer den Bogen zu lange spannt, zittert immer mehr. Die Treffer der anderen siehst du, sobald deine Pfeile verschossen sind. Bei Gleichstand an der Spitze gibt es ein Stechen: ein Pfeil auf 50 Meter, der nähere an der Mitte gewinnt.",
    controls: "Halten = spannen · Ziehen = zielen · Loslassen = schießen",
    look: { icon: "◎", action: "Spannen, zielen, ins Gold treffen", hint: "Halten, ziehen, loslassen", goal: "Die meisten Punkte nach 5 Durchgängen" }
  },
  // A release a moment before the next arrow is on the string still counts.
  pressBuffer: 160,
  create(s) {
    const each = <T>(value: () => T) => Object.fromEntries(s.players.map(p => [p.id, value()]));
    const plan = planRounds(s);
    s.game = { round: 0, phase: "announce", phaseStart: 0, conditions: plan[0], plan, archers: Object.fromEntries(s.players.map(p => [p.id, { id: p.id, shots: 0, readyAt: 0 }])), arrows: [], points: each(() => 0), golds: each(() => 0) };
    startRound(s);
    return s.game;
  },
  step(s) {
    const g = s.game, since = s.time - g.phaseStart;
    if (g.phase === "announce") {
      if (since >= AM.announceMs) { g.phase = "aim"; g.phaseStart = s.time; emit(s, "aim", "", []); }
      return;
    }
    if (g.phase === "result") { if (since >= AM.resultMs) nextRound(s); return; }
    if (g.phase !== "aim") return;
    const over = since >= aimTimeOf(g);
    for (const p of s.players) {
      const a = g.archers[p.id];
      if (p.gone || !shootsIn(g, p.id) || a.shots >= arrowsOf(g) || s.time < a.readyAt || s.time > p.inputUntil || !p.input.ha) { delete a.drawAt; continue; }
      a.drawAt ??= s.time;
      // Whoever still holds a drawn bow when the time is up shoots.
      const power = (s.time - a.drawAt) / AM.drawMs;
      if (over && power >= AM.minDraw) loose(s, p, power);
    }
    for (const a of g.arrows) if (!a.landed && s.time >= a.landAt) {
      a.landed = true;
      emit(s, a.points ? "land" : "lost", a.points === 10 ? "10 Punkte! Mitten ins Gold" : a.points ? `${a.points} ${a.points === 1 ? "Punkt" : "Punkte"}` : "Daneben", [a.owner]);
    }
    const last = Math.max(g.phaseStart, ...g.arrows.map(a => a.landAt));
    if ((over || s.players.every(p => p.gone || !shootsIn(g, p.id) || g.archers[p.id].shots >= arrowsOf(g))) && g.arrows.every(a => a.landed) && s.time >= last + AM.settleMs) {
      score(g); g.phase = "result"; g.phaseStart = s.time;
      emit(s, "reveal", "", []);
    }
  },
  // Release: the command carries the draw in percent, the same packet the aim.
  press(s, p, kind, _at, value) {
    const g = s.game, a = g.archers[p.id], power = Math.max(0, Math.min(1, value / 100));
    if (kind !== "n" || g.phase !== "aim" || s.time - g.phaseStart >= aimTimeOf(g) || !shootsIn(g, p.id) || a.shots >= arrowsOf(g) || power < AM.minDraw) return;
    if (s.time < a.readyAt) return false;
    loose(s, p, power);
  },
  remove(s, id) { const a = s.game.archers[id]; if (a) delete a.drawAt; },
  standings(s) {
    const g = s.game;
    return rank(s.players.map(p => {
      const running = g.phase === "aim" && !g.tiebreak ? g.arrows.reduce((sum, a) => sum + (a.owner === p.id && a.landed ? a.points : 0), 0) : 0, score = g.points[p.id] + running;
      return { id: p.id, score, detail: g.winner === p.id && g.tiebreak ? "Stechen gewonnen" : `${g.golds[p.id]}× ins Gold`, keys: [presence(p), score, g.winner === p.id ? 1 : 0] };
    }));
  },
  finish(s) { if (s.game.phase === "aim" && !s.game.tiebreak) score(s.game); s.game.phase = "done"; },
  view(s, viewer) {
    const g = s.game;
    delete g.plan;
    for (const a of Object.values(g.archers)) if (a.id !== viewer) delete a.drawAt;
    // Nobody can wait for the arrows of others to learn the wind: they show after the own last arrow.
    if (g.phase === "aim" && shootsIn(g, viewer) && !s.players.find(p => p.id === viewer)?.gone && g.archers[viewer].shots < arrowsOf(g)) g.arrows = g.arrows.filter(a => a.owner === viewer);
    s.events = s.events.filter(e => !["loose", "land", "lost"].includes(e.kind) || e.ids[0] === viewer);
  },
  bot(s, id) {
    const g = s.game, me = g.archers[id];
    if (g.phase !== "aim" || !shootsIn(g, id) || me.shots >= arrowsOf(g)) return {};
    const chance = (salt: string) => (hash(`${id}:${g.round}:${me.shots}:${g.conditions.distance}:${g.conditions.wind}:${salt}`) % 1000) / 1000;
    if (s.time < Math.max(g.phaseStart + 900, me.readyAt) + chance("wait") * 1800) return {};
    // Knows the right aim and misses it by a hand's breadth, more on the first arrow and in bad weather.
    const aim = solveAim(g.conditions, windAt(g.conditions, s.time)), skill = .7 + (hash(id) % 100) / 160;
    const angle = chance("side") * Math.PI * 2, error = (.0016 + .0105 * chance("miss") ** 2) * skill * (me.shots ? 1 : 1.3) * Math.sqrt(WEATHERS[g.conditions.weather].sway);
    const ax = (aim.yaw + Math.cos(angle) * error) / AM.aimRange, ay = (aim.pitch + Math.sin(angle) * error) / AM.aimRange;
    const held = me.drawAt === undefined ? 0 : s.time - me.drawAt;
    return held > AM.drawMs + 200 + chance("hold") * 1500 ? { ax, ay, command: 100 } : { ax, ay, ha: true };
  }
};

import { clamp, dist, pointInRect, pushCircleOut, segmentHitsRect, separateCircles, wrapAngle, type Rect } from "./geometry";
import { emit, hash, inputOfPlayer, presence, random, randomInt, rank, shuffled, PRESS_BUFFER, type MatchModule, type MatchState } from "./types";

/**
 * Doppelgänger – twenty identical figures stroll over a market square, two to six of them are people.
 * Collect coins without standing out, behave like an extra and unmask the others.
 *
 * Secrecy is the game: who steers which figure never leaves the authority before the reveal
 * (`publicGame`). People and extras therefore share one movement function (`walkFigure`) and one set of
 * public fields (`DoppelFigure`), every figure picks up coins it touches, and all loops that could show
 * an order run over figures, never over players.
 */
export const DG = {
  rounds: 3, roundMs: 90_000, revealMs: 5_000,
  w: 16, h: 24, figures: 20,
  /** Every figure stands or walks at this speed (units/s) and turns at this rate (rad/s). */
  speed: 2.2, turn: 9, radius: .42, stick: .3,
  coins: 3, coinReach: .6, coinClear: 2.5,
  /** Unmask: nearest figure up to `reach` ahead (±60°); `slack` covers the way a phone's picture lags behind. */
  reach: 1.5, cone: .5, slack: .6,
  cooldownMs: 8_000, stunMs: 1_500, downMs: 2_000,
  catchPoints: 5, missPoints: -2, bonus: 3, bonusCoins: 3,
  /** Extras: share of ways that lead to a coin, to a stall and to somebody standing around; the rest goes anywhere. */
  toCoin: .25, toStall: .3, toGroup: .2, standMin: 500, standMax: 3_000
} as const;

export interface Stall extends Rect { kind: "stall" | "fountain" | "crates"; tone: number }
/** Obstacles of the square (footprints). */
export const STALLS: readonly Stall[] = [
  { x0: 2.1, y0: 4.4, x1: 5.3, y1: 5.9, kind: "stall", tone: 0 },
  { x0: 10.3, y0: 3.6, x1: 13.5, y1: 5.1, kind: "stall", tone: 1 },
  { x0: 6.8, y0: 10.4, x1: 9.2, y1: 12.6, kind: "fountain", tone: 0 },
  { x0: 12.2, y0: 11.9, x1: 13.8, y1: 13.2, kind: "crates", tone: 0 },
  { x0: 2.2, y0: 17.2, x1: 5.4, y1: 18.7, kind: "stall", tone: 2 },
  { x0: 10.2, y0: 18.2, x1: 13.4, y1: 19.7, kind: "stall", tone: 3 }
];

/** `state`: 0 upright, 1 knocked over (gets up again), 2 unmasked (out until the round ends); `at`: when it fell. */
export interface DoppelFigure { x: number; y: number; a: number; go: boolean; state: 0 | 1 | 2; at: number }
export interface DoppelCoin { id: number; x: number; y: number }
/** A strike everybody could see: striking figure, struck figure, and whether a person was behind it. */
export interface DoppelBlow { at: number; by: number; to: number; person: boolean }
/** One person's round. A device only ever gets its own entry. `figure` is -1 after leaving, `strike` -1 while none waits. */
export interface DoppelPerson { figure: number; coins: number; catches: number; misses: number; out: boolean; left: boolean; readyAt: number; stunUntil: number; strike: number }
export interface DoppelRow { id: string; figure: number; coins: number; kept: number; catches: number; misses: number; bonus: number; points: number; out: boolean; left: boolean }
/** The mind of an extra; stays with the authority. */
interface Extra {
  standUntil: number; path: number[]; coin: number; stall: number; rethinkAt: number;
  want: number; aimAt: number; sway: number; beat: number; phase: number;
  checkAt: number; lx: number; ly: number;
}
export interface DoppelGame {
  round: number; phase: "play" | "reveal"; until: number;
  figures: DoppelFigure[]; coins: DoppelCoin[]; coinId: number; blows: DoppelBlow[];
  /** People still undetected. */
  open: number;
  /** Points of finished rounds. */
  totals: Record<string, number>;
  people: Record<string, DoppelPerson>;
  /** Set from the reveal of a round until the next one starts: names, figures and points. */
  result?: DoppelRow[];
  /** Authority only. */
  extras?: Extra[];
}
type S = MatchState<DoppelGame>;

/* ---------- Square and ways ---------- */

/** Clearance of long ways, and of the first and last leg (figures may stand right at a stall). */
const PAD = .5, GRAZE = .28, CORNER = .62;
export const freeSpot = (x: number, y: number, pad: number) =>
  x >= pad && x <= DG.w - pad && y >= pad && y <= DG.h - pad && !STALLS.some(r => pointInRect(x, y, r, pad));
const clear = (ax: number, ay: number, bx: number, by: number, pad: number) => !STALLS.some(r => segmentHitsRect(ax, ay, bx, by, r, pad));
const NODES: readonly (readonly [number, number])[] = STALLS.flatMap(r =>
  [[r.x0 - CORNER, r.y0 - CORNER], [r.x1 + CORNER, r.y0 - CORNER], [r.x0 - CORNER, r.y1 + CORNER], [r.x1 + CORNER, r.y1 + CORNER]] as const)
  .filter(([x, y]) => freeSpot(x, y, PAD));
const LINKS = NODES.map(a => NODES.map(b => a !== b && clear(a[0], a[1], b[0], b[1], PAD) ? dist(a[0], a[1], b[0], b[1]) : Infinity));

/** Shortest way around the stalls as flat waypoints (x, y, x, y …), ending at the target. */
export function routeTo(x: number, y: number, tx: number, ty: number): number[] {
  if (clear(x, y, tx, ty, GRAZE)) return [tx, ty];
  const cost = NODES.map(([nx, ny]) => clear(x, y, nx, ny, GRAZE) ? dist(x, y, nx, ny) : Infinity);
  const from = NODES.map(() => -1), done = NODES.map(() => false);
  for (;;) {
    let best = -1;
    for (let i = 0; i < NODES.length; i++) if (!done[i] && cost[i] < Infinity && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) break;
    done[best] = true;
    for (let i = 0; i < NODES.length; i++) if (cost[best] + LINKS[best][i] < cost[i]) { cost[i] = cost[best] + LINKS[best][i]; from[i] = best; }
  }
  let end = -1, total = Infinity;
  NODES.forEach(([nx, ny], i) => { const sum = cost[i] + (clear(nx, ny, tx, ty, GRAZE) ? dist(nx, ny, tx, ty) : Infinity); if (sum < total) { total = sum; end = i; } });
  const path = [tx, ty];
  for (; end >= 0; end = from[end]) path.unshift(NODES[end][0], NODES[end][1]);
  return path;
}

/** Keeps a figure on the square and out of the stalls. */
function settle(f: DoppelFigure) {
  for (const r of STALLS) pushCircleOut(f, DG.radius, r);
  f.x = clamp(f.x, DG.radius, DG.w - DG.radius); f.y = clamp(f.y, DG.radius, DG.h - DG.radius);
}

/** The only way any figure moves, person or extra: stand still, or turn towards `want` and walk. */
export function walkFigure(f: DoppelFigure, want: number | undefined, dt: number) {
  f.go = want !== undefined;
  if (want === undefined) return;
  const turn = DG.turn * dt;
  f.a = wrapAngle(f.a + clamp(wrapAngle(want - f.a), -turn, turn));
  f.x += Math.cos(f.a) * DG.speed * dt; f.y += Math.sin(f.a) * DG.speed * dt;
  settle(f);
}

/* ---------- Unmasking ---------- */

/** Can `from` strike `to`? The authority allows `slack`, so the figure a phone marked is the figure that gets hit. */
export function inReach(figures: readonly DoppelFigure[], from: number, to: number, slack = 0) {
  const a = figures[from], b = figures[to];
  if (!a || !b || from === to || a.state || b.state) return false;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d > DG.reach + slack) return false;
  return dx * Math.cos(a.a) + dy * Math.sin(a.a) >= d * (slack ? 0 : DG.cone) && clear(a.x, a.y, b.x, b.y, 0);
}
/** The figure "Enttarnen" would hit: the nearest one ahead, or -1. Phones mark it, bots use it too. */
export function targetOf(figures: readonly DoppelFigure[], from: number) {
  let best = -1, near = Infinity;
  figures.forEach((f, i) => { if (!inReach(figures, from, i)) return; const d = dist(f.x, f.y, figures[from].x, figures[from].y); if (d < near) { near = d; best = i; } });
  return best;
}

/** Points of the running round; the bonus only comes at its end. */
export const roundPoints = (p: DoppelPerson) => (p.out ? Math.ceil(p.coins / 2) : p.coins) + p.catches * DG.catchPoints + p.misses * DG.missPoints;
const undetected = (p: DoppelPerson) => !p.out && !p.left;
const countOpen = (g: DoppelGame) => Object.values(g.people).filter(undetected).length;
/** Owner of each figure: undefined for extras (also after somebody left). */
function owners(g: DoppelGame) {
  const out: (string | undefined)[] = g.figures.map(() => undefined);
  for (const [id, p] of Object.entries(g.people)) if (p.figure >= 0) out[p.figure] = id;
  return out;
}

/* ---------- Extras ---------- */

const between = (s: S, min: number, max: number) => min + random(s) * (max - min);
function newExtra(s: S): Extra {
  return { standUntil: s.time + randomInt(s, DG.standMin, DG.standMax), path: [], coin: 0, stall: -1, rethinkAt: 0, want: 0, aimAt: 0, sway: 0, beat: 400, phase: 0, checkAt: 0, lx: 0, ly: 0 };
}
function rest(s: S, e: Extra, min: number = DG.standMin, max: number = DG.standMax) { e.path = []; e.coin = 0; e.standUntil = s.time + randomInt(s, min, max); }
function randomSpot(s: S, pad: number): [number, number] {
  for (let i = 0; i < 40; i++) { const x = between(s, pad, DG.w - pad), y = between(s, pad, DG.h - pad); if (freeSpot(x, y, pad)) return [x, y]; }
  return [DG.w / 2, DG.h / 2 + 3];
}
/** A place at the counter: walked up to straight, so the figure ends facing the stall like a person would. */
function stallSpot(s: S, index: number): [number, number, number, number] | undefined {
  const r = STALLS[index], side = randomInt(s, 0, 3), u = random(s), gap = between(s, .5, .75), far = gap + .8;
  const x = r.x0 + (r.x1 - r.x0) * u, y = r.y0 + (r.y1 - r.y0) * u;
  const at = (d: number): [number, number] => side === 0 ? [x, r.y1 + d] : side === 1 ? [x, r.y0 - d] : side === 2 ? [r.x0 - d, y] : [r.x1 + d, y];
  const [ax, ay] = at(far), [bx, by] = at(gap);
  return freeSpot(ax, ay, .45) && freeSpot(bx, by, .45) ? [ax, ay, bx, by] : undefined;
}

const NEVER = 1e9;
/** Chooses the next way of an extra. */
function plan(s: S, g: DoppelGame, i: number, afterCoin = false) {
  const f = g.figures[i], e = g.extras![i], last = e.stall;
  e.coin = 0; e.stall = -1; e.path = []; e.aimAt = 0; e.checkAt = 0;
  // About every fourth way is given up on the go.
  e.rethinkAt = random(s) < .25 ? s.time + randomInt(s, 600, 2600) : NEVER;
  // How this way is walked: a thumb never holds an exact line.
  e.sway = between(s, .06, .38); e.beat = between(s, 260, 700); e.phase = between(s, 0, Math.PI * 2);
  let pick = random(s);
  // Whoever just missed or got a coin often looks for the next one.
  if (afterCoin && random(s) < .35) pick = 0;
  if (pick < DG.toCoin && g.coins.length) {
    // Usually a near coin, not always the nearest.
    const coin = g.coins.map(c => ({ c, d: dist(f.x, f.y, c.x, c.y) * between(s, .6, 1.4) })).sort((a, b) => a.d - b.d || a.c.id - b.c.id)[0].c;
    e.coin = coin.id; e.path = routeTo(f.x, f.y, coin.x, coin.y);
    return;
  }
  if (pick < DG.toCoin + DG.toStall) {
    // Strolling along the same stall, or over to another one.
    const index = last >= 0 && random(s) < .45 ? last : randomInt(s, 0, STALLS.length - 1), spot = stallSpot(s, index);
    if (spot) { e.stall = index; e.path = [...routeTo(f.x, f.y, spot[0], spot[1]), spot[2], spot[3]]; return; }
  } else if (pick < DG.toCoin + DG.toStall + DG.toGroup) {
    const standing = g.figures.flatMap((o, j) => j !== i && !o.go && !o.state && dist(o.x, o.y, f.x, f.y) < 10 && dist(o.x, o.y, f.x, f.y) > 1.6 ? [j] : []);
    if (standing.length) {
      const o = g.figures[standing[randomInt(s, 0, standing.length - 1)]], way = routeTo(f.x, f.y, o.x, o.y);
      const [px, py] = way.length > 2 ? way.slice(-4, -2) : [f.x, f.y], d = dist(px, py, o.x, o.y), gap = between(s, .95, 1.3);
      if (d > gap) { const x = o.x + (px - o.x) / d * gap, y = o.y + (py - o.y) / d * gap; if (freeSpot(x, y, .42)) { e.path = [...way.slice(0, -2), x, y]; return; } }
    }
  }
  for (let n = 0; n < 6; n++) { const [x, y] = randomSpot(s, .9); if (n === 5 || dist(x, y, f.x, f.y) > 2.5) { e.path = routeTo(f.x, f.y, x, y); return; } }
}

/** How often an extra looks whether it still gets ahead. */
const CHECK_MS = 300;
/** Direction an extra walks right now, undefined while it stands. */
function steerExtra(s: S, g: DoppelGame, i: number): number | undefined {
  const f = g.figures[i], e = g.extras![i], t = s.time;
  if (t < e.standUntil) return undefined;
  if (!e.path.length) plan(s, g, i);
  // The coin it was after is gone: it notices a moment later, like everyone else.
  const lost = e.coin > 0 && !g.coins.some(c => c.id === e.coin);
  if (lost && e.rethinkAt > t + 500) e.rethinkAt = t + randomInt(s, 150, 500);
  if (t >= e.rethinkAt) { if (random(s) < .3) { rest(s, e); return undefined; } plan(s, g, i, lost); }
  for (;;) {
    const final = e.path.length <= 2;
    if (dist(f.x, f.y, e.path[0], e.path[1]) > (final ? .16 : .4)) break;
    e.path.splice(0, 2);
    if (!e.path.length) { if (random(s) < .12) plan(s, g, i); else { rest(s, e); return undefined; } }
  }
  if (t >= e.checkAt) {
    // Blocked by others or a corner: turn to something else instead of pushing on.
    if (e.checkAt && dist(f.x, f.y, e.lx, e.ly) < DG.speed * CHECK_MS / 1000 * .5) {
      if (random(s) < .5) { rest(s, e); return undefined; }
      plan(s, g, i);
    }
    e.checkAt = t + CHECK_MS; e.lx = f.x; e.ly = f.y;
  }
  if (t >= e.aimAt) {
    // The pace of a thumb: the direction changes a few times per second, not every step.
    e.aimAt = t + randomInt(s, 80, 240);
    const dx = e.path[0] - f.x, dy = e.path[1] - f.y, d = Math.hypot(dx, dy);
    let want = Math.atan2(dy, dx) + e.sway * Math.min(1, d / 2.5) * Math.sin(t / e.beat + e.phase);
    // Walk around whoever is in the way.
    let side = 0, near = 1.15;
    g.figures.forEach((o, j) => {
      if (j === i || o.state) return;
      const ox = o.x - f.x, oy = o.y - f.y, od = Math.hypot(ox, oy);
      if (od >= near || od >= d || ox * Math.cos(want) + oy * Math.sin(want) < od * .6) return;
      near = od; side = Math.cos(want) * oy - Math.sin(want) * ox > 0 ? -1 : 1;
    });
    if (side) want += side * .75;
    e.want = wrapAngle(want);
  }
  return e.want;
}

/* ---------- Rounds ---------- */

/** Lays out a coin away from every figure, so nobody gets it for free. */
function dropCoin(s: S, g: DoppelGame) {
  let best: [number, number] = [DG.w / 2, DG.h / 2 + 3], room = -1;
  for (let i = 0; i < 24 && room < DG.coinClear; i++) {
    const [x, y] = randomSpot(s, .95);
    const near = Math.min(...g.figures.map(f => f.state ? 99 : dist(f.x, f.y, x, y)), ...g.coins.map(c => dist(c.x, c.y, x, y) * .8));
    if (near > room) { room = near; best = [x, y]; }
  }
  g.coins.push({ id: ++g.coinId, x: best[0], y: best[1] });
}

function startRound(s: S, g: DoppelGame) {
  g.phase = "play"; g.until = s.time + DG.roundMs; g.blows = []; g.coins = []; g.figures = []; delete g.result;
  while (g.figures.length < DG.figures) {
    let spot = randomSpot(s, .6);
    for (let i = 0; i < 30 && g.figures.some(f => dist(f.x, f.y, spot[0], spot[1]) < 1.4); i++) spot = randomSpot(s, .6);
    g.figures.push({ x: spot[0], y: spot[1], a: between(s, -Math.PI, Math.PI), go: false, state: 0, at: 0 });
  }
  // A fresh, secret draw every round. Every figure gets a mind, also those of people: it takes over when somebody leaves.
  const draw = shuffled(s, g.figures.map((_, i) => i));
  s.players.forEach((p, i) => { g.people[p.id] = { figure: p.gone ? -1 : draw[i], coins: 0, catches: 0, misses: 0, out: false, left: p.gone, readyAt: s.time, stunUntil: 0, strike: -1 }; });
  g.extras = g.figures.map(() => newExtra(s));
  while (g.coins.length < DG.coins) dropCoin(s, g);
  g.open = countOpen(g);
}

/** Closes the round: bonus, points and who was who. */
function reveal(s: S, g: DoppelGame) {
  g.phase = "reveal"; g.until = s.time + DG.revealMs;
  g.result = s.players.map(p => {
    const r = g.people[p.id], bonus = undetected(r) && r.coins >= DG.bonusCoins ? DG.bonus : 0, points = roundPoints(r) + bonus;
    g.totals[p.id] += points;
    return { id: p.id, figure: r.figure, coins: r.coins, kept: r.out ? Math.ceil(r.coins / 2) : r.coins, catches: r.catches, misses: r.misses, bonus, points, out: r.out, left: r.left };
  }).sort((a, b) => b.points - a.points);
  for (const f of g.figures) f.go = false;
  emit(s, "reveal", "");
}

/** All strikes of one step count against the state before it: two people can unmask each other. */
function resolveStrikes(s: S, g: DoppelGame) {
  const owner = owners(g), strikers = owner.flatMap((id, i) => id !== undefined && g.people[id].strike >= 0 ? [i] : []);
  const fallen = new Set<number>(); let caught = 0, missed = 0;
  for (const by of strikers) {
    const me = g.people[owner[by]!], to = me.strike, victim = owner[to];
    me.strike = -1; me.readyAt = s.time + DG.cooldownMs;
    if (victim !== undefined) { me.catches++; caught++; } else { me.misses++; me.stunUntil = s.time + DG.stunMs; missed++; }
    fallen.add(to); g.blows.push({ at: s.time, by, to, person: victim !== undefined });
  }
  for (const i of fallen) {
    const f = g.figures[i], id = owner[i];
    f.go = false; f.at = s.time; f.state = id !== undefined ? 2 : 1;
    if (id !== undefined) g.people[id].out = true;
  }
  if (!fallen.size) return;
  g.open = countOpen(g);
  // No player ids: every phone gets the same text and sound, and none vibrates.
  if (caught) emit(s, "caught", g.open > 1 ? `Enttarnt! Noch ${g.open} unerkannt.` : "Enttarnt!");
  if (missed) emit(s, "decoy", "Daneben, das war ein Statist!");
}

export const doppelgaenger: MatchModule<DoppelGame> = {
  id: "doppelgaenger",
  pressBuffer: PRESS_BUFFER,
  eventBurstMs: 500,
  meta: {
    name: "Doppelgänger", seconds: 300, players: [2, 3, 4, 5, 6], hz: 20,
    instruction: "Zwanzig gleiche Figuren auf dem Markt, ein paar davon seid ihr. Sammle unauffällig Münzen und enttarne die anderen.",
    controls: "Links laufen · rechts die markierte Figur enttarnen",
    rules: "3 Runden à 90 Sekunden, danach wird jeweils aufgelöst, wer wer war. Nur dein Handy zeigt dir deine Figur, in jeder Runde eine neue. Jede Münze zählt 1 Punkt, auch Statisten sammeln welche. „Enttarnen“ trifft die nächste Figur vor dir und ist für alle zu sehen, danach 8 Sekunden Pause. Mensch getroffen: 5 Punkte, die Person ist bis zum Rundenende raus und behält die Hälfte ihrer Rundenmünzen (aufgerundet). Statist getroffen: 2 Punkte Abzug und du stehst 1,5 Sekunden still. Wer unerkannt bleibt und mindestens 3 Münzen gesammelt hat, bekommt 3 Punkte dazu. Die Runde endet früher, wenn höchstens ein Mensch unerkannt ist. Bei Gleichstand teilt ihr euch den Platz.",
    look: { icon: "☻", action: "Bleib unerkannt", hint: "Lauf wie ein Statist und achte auf die anderen", goal: "Münzen sammeln, Menschen enttarnen" }
  },
  create(s) {
    const g: DoppelGame = { round: 1, phase: "play", until: 0, figures: [], coins: [], coinId: 0, blows: [], open: 0, totals: Object.fromEntries(s.players.map(p => [p.id, 0])), people: {} };
    startRound(s, g);
    return g;
  },
  press(s, p, kind, _at, value) {
    if (kind !== "n") return;
    const g = s.game, me = g.people[p.id], to = Math.trunc(value);
    if (g.phase !== "play" || !me || !undetected(me) || me.strike >= 0 || s.time < me.readyAt || s.time < me.stunUntil) return false;
    if (!inReach(g.figures, me.figure, to, DG.slack)) return false;
    // Resolved together at the next step, so the order of packets never decides.
    me.strike = to;
  },
  step(s, dt) {
    const g = s.game, t = s.time;
    if (g.phase === "reveal") {
      if (t < g.until) return;
      if (g.round >= DG.rounds) { s.done = true; return; }
      g.round++; startRound(s, g); emit(s, "round", `Runde ${g.round}: neue Figur!`);
      return;
    }
    resolveStrikes(s, g);
    g.blows = g.blows.filter(b => t - b.at < DG.cooldownMs);
    const owner = owners(g);
    g.figures.forEach((f, i) => {
      if (f.state === 1 && t - f.at >= DG.downMs) { f.state = 0; rest(s, g.extras![i], 300, 1200); }
      if (f.state) return;
      const id = owner[i];
      if (id === undefined) { walkFigure(f, steerExtra(s, g, i), dt); return; }
      const input = inputOfPlayer(s, s.players.find(p => p.id === id)!);
      walkFigure(f, t >= g.people[id].stunUntil && Math.hypot(input.x, input.y) > DG.stick ? Math.atan2(input.y, input.x) : undefined, dt);
    });
    // Bodies make room for each other, all in the same way.
    for (let i = 0; i < g.figures.length; i++) for (let j = i + 1; j < g.figures.length; j++) {
      const a = g.figures[i], b = g.figures[j];
      if (!a.state && !b.state && separateCircles(a, b, DG.radius * .85, DG.radius * .85, i)) { settle(a); settle(b); }
    }
    // Whoever touches a coin takes it, extras included: walking over one without taking it would give them away.
    for (const coin of [...g.coins]) {
      let taker = -1, near: number = DG.coinReach;
      g.figures.forEach((f, i) => { const d = dist(f.x, f.y, coin.x, coin.y); if (!f.state && d < near) { near = d; taker = i; } });
      if (taker < 0) continue;
      g.coins = g.coins.filter(c => c !== coin);
      const id = owner[taker], extra = g.extras![taker];
      if (id !== undefined) g.people[id].coins++;
      else if (extra.coin === coin.id) { if (random(s) < .45) plan(s, g, taker, true); else rest(s, extra); }
      dropCoin(s, g);
      emit(s, "coin", "");
    }
    if (g.open <= 1 || t >= g.until) reveal(s, g);
  },
  remove(s, id) {
    const g = s.game, me = g.people[id];
    if (!me || me.left) return;
    // The figure strolls on as an extra; the points gathered so far stay with the person.
    if (me.figure >= 0 && !me.out && g.phase === "play") { rest(s, g.extras![me.figure], 300, 1500); me.figure = -1; }
    me.left = true; me.strike = -1; g.open = countOpen(g);
  },
  finish(s) { if (s.game.phase === "play") reveal(s, s.game); },
  standings(s) {
    const g = s.game;
    // On a device only the own running points are known; everybody else's change with the reveal.
    return rank(s.players.map(p => {
      const score = g.totals[p.id] + (g.phase === "play" && g.people[p.id] ? roundPoints(g.people[p.id]) : 0);
      return { id: p.id, score, keys: [presence(p), score] };
    }));
  },
  publicGame(s, viewer) {
    const g = s.game, me = g.people[viewer];
    return {
      round: g.round, phase: g.phase, until: g.until, open: g.open, coinId: 0,
      figures: g.figures.map(f => ({ x: f.x, y: f.y, a: f.a, go: f.go, state: f.state, at: f.at })),
      coins: g.coins.map(c => ({ ...c })), blows: g.blows.map(b => ({ ...b })),
      totals: { ...g.totals }, people: me ? { [viewer]: { ...me } } : {},
      ...(g.result ? { result: g.result.map(r => ({ ...r })) } : {})
    };
  },
  bot(s, id) {
    const g = s.game, me = g.people[id];
    if (g.phase !== "play" || !me || !undetected(me)) return {};
    const f = g.figures[me.figure], t = s.time, seed = hash(`${id}:${g.round}`), ready = t >= me.readyAt && t >= me.stunUntil;
    // Whoever struck is a person: everyone saw it. Bots notice with a delay and remember it as long as the strike is in the public view.
    const known = new Set(g.blows.filter(b => b.by !== me.figure && !g.figures[b.by].state && t - b.at > 700 + seed % 1300).map(b => b.by));
    if (ready) {
      const mark = targetOf(g.figures, me.figure);
      if (mark >= 0) {
        if (known.has(mark)) return { command: mark };
        // Otherwise a rare guess, mostly at somebody walking straight to a coin.
        const o = g.figures[mark], keen = o.go && g.coins.some(c => { const d = dist(o.x, o.y, c.x, c.y); return d < 4 && Math.cos(Math.atan2(c.y - o.y, c.x - o.x) - o.a) > .97; });
        if (hash(`${id}:${g.round}:${mark}:${Math.floor(t / 1000)}`) % 100 < (keen ? 9 : 1)) return { command: mark };
      }
    }
    // Only some go after them: if everybody did, one strike would end the round in a chain.
    const prey = ready && seed % 3 === 0 ? [...known].map(i => g.figures[i]).filter(o => dist(o.x, o.y, f.x, f.y) < 6).sort((a, b) => dist(a.x, a.y, f.x, f.y) - dist(b.x, b.y, f.x, f.y))[0] : undefined;
    // Without memory of its own: every few seconds a new goal drawn from id and time, a short stop first.
    const span = 4200 + seed % 1600, shift = t + seed % span, q = hash(`${id}:${g.round}:${Math.floor(shift / span)}`);
    let goal: { x: number; y: number };
    if (prey) goal = prey;
    else {
      if (shift % span < 500 + q % 1500) return {};
      let x = 1 + (q >>> 4) % 1000 / 1000 * (DG.w - 2), y = 1 + (q >>> 14) % 1000 / 1000 * (DG.h - 2);
      if (!freeSpot(x, y, .6)) { x = 8; y = 8; }
      goal = { x, y };
      if (q % 10 < 6) goal = g.coins.reduce((a, b) => dist(a.x, a.y, f.x, f.y) <= dist(b.x, b.y, f.x, f.y) ? a : b, g.coins[0] ?? goal);
    }
    if (dist(goal.x, goal.y, f.x, f.y) < .25) return {};
    const way = routeTo(f.x, f.y, goal.x, goal.y), angle = Math.atan2(way[1] - f.y, way[0] - f.x) + Math.sin(t / 430 + seed % 7) * .16;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }
};

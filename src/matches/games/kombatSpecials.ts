import type { SpecialScene } from "../../three/specialScene";
import { GK, MOVES, SHOTS, shotDef, type Act, type Kombatant, type KombatGame, type KombatShot, type ShotKind } from "../../../shared/matches/goldenKombat";
import type { MatchEvent } from "../../../shared/matches/types";

/**
 * Where the effects of the Garde's and the Schattenklan's special attacks stand at a moment of a running fight. The
 * effects are laid out on a timeline of their own, as in the pilot's preview (specialEffects.ts, specialEffectsBase.ts,
 * slamEffects.ts); this module reads the rules' state and says how far each one is and where its frame lies, so it can be
 * tested without a picture (scripts/kombat-specials-test.ts). liveSpecial.ts draws them.
 *
 * A frame looks along the attack: `far` counts from where it began towards the opponent, up is up.
 */
export type LiveId = "goldCoin" | "goldBind" | "goldStatue" | "goldShield" | "goldCrown" | "goldDive" | "goldHammer"
  | "shadowBlade" | "chainHook" | "shadowGeyser" | "shadowStep" | "shadowSlide" | "portKick" | "shadowMoon";
export const LIVE_SPECIALS: Readonly<Record<"garde" | "schatten", readonly LiveId[]>> = {
  garde: ["goldCoin", "goldBind", "goldStatue", "goldShield", "goldCrown", "goldDive", "goldHammer"],
  schatten: ["shadowBlade", "chainHook", "shadowGeyser", "shadowStep", "shadowSlide", "portKick", "shadowMoon"]
};
/** The attack an effect belongs to. */
export const ACT_OF: Readonly<Record<LiveId, Exclude<Act, "">>> = {
  goldCoin: "gTaler", goldBind: "gBann", goldStatue: "gStatue", goldShield: "gSchild", goldCrown: "gSturz", goldDive: "gDive", goldHammer: "gMeteor",
  shadowBlade: "sKlinge", chainHook: "sKette", shadowGeyser: "sFontaene", shadowStep: "sSchritt", shadowSlide: "sRutsch", portKick: "sPort", shadowMoon: "sMond"
};
const OF_ACT = Object.fromEntries(Object.entries(ACT_OF).map(([id, act]) => [act, id])) as Partial<Record<Act, LiveId>>;
const OF_SHOT: Partial<Record<ShotKind, LiveId>> = { taler: "goldCoin", bann: "goldBind", statue: "goldStatue", klinge: "shadowBlade", kette: "chainHook", fontaene: "shadowGeyser" };
export const specialOf = (act: Act) => act === "gKonter" ? "goldShield" as const : OF_ACT[act];
export const shotSpecial = (kind: ShotKind) => OF_SHOT[kind];
/** These burst on their own where they meet the opponent; the others need a burst of their own there. */
const BURSTS: readonly LiveId[] = ["goldCoin", "goldBind", "goldShield", "shadowBlade", "chainHook", "shadowStep"];
/** The last blow of a fighter's special that needs a burst at the opponent. */
export const bareHit = (events: readonly MatchEvent[], by: string, now: number) => events.reduce<MatchEvent | undefined>((last, e) => {
  const id = e.hit?.by === by && e.at <= now && landed(e) && e.hit.cls !== "break" ? specialOf(e.hit.move as Act) ?? shotSpecial(e.hit.move as ShotKind) : undefined;
  return id && !BURSTS.includes(id) && (!last || e.seq > last.seq) ? e : last;
}, undefined);

const clamp = (x: number) => Math.min(1, Math.max(0, x)), smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); }, ms = (x: number) => x / 1000;

// ---- Schattenschritt and Schattenkette: what moves the bodies ------------------------------------

/** Schattenschritt: the figure is gone, and comes out of the floor again (s after the start). */
export const STEP_AWAY = .20, STEP_BACK = .30;
/** How deep the figure is drawn in the floor meanwhile (KombatGame.SpecialsBase.cs). */
export const sunk = (t: number) => t < STEP_AWAY ? 1.9 * clamp((t - .08) / .12) ** 1.6 : t < STEP_BACK ? 1.25 : 1.25 * (1 - clamp((t - STEP_BACK) / .07)) ** 3;
/** The hook sits for a moment, then the chain hauls (s after the hit). */
const HAUL = [.06, .27] as const;
/** The rules stamp an event with the end of its step of 50 ms, a hit with its moment in it. */
export const sameHit = (e: MatchEvent, hurtAt: number) => e.at - hurtAt >= 0 && e.at - hurtAt <= 50;
const landed = (e: MatchEvent) => e.hit && e.hit.cls !== "block" && e.hit.cls !== "parry";
/** Schattenkette: the rules put the hooked fighter in front of the thrower at once; the eye needs the way. Where it is drawn, if it is on the chain. */
export function hauled(me: Kombatant, foe: Kombatant | undefined, events: readonly MatchEvent[], now: number, x: number) {
  if (!foe || me.stun !== "hit") return x;
  const hook = events.find(e => e.hit?.move === "kette" && e.ids[0] === me.id && landed(e) && now - e.at < HAUL[1] * 1000 && sameHit(e, me.hurtAt)); if (!hook?.hit) return x;
  const side = hook.hit.x < foe.x ? -1 : 1, from = hook.hit.x + side * GK.halfW;
  return from + (x - from) * smooth((ms(now - hook.at) - HAUL[0]) / (HAUL[1] - HAUL[0]));
}

// ---- timelines -----------------------------------------------------------------------------------

/** Longer than any shot can fly. */
const FAR = 14.5, STILL = (): [number, number] => [0, 0];
const { taler, klinge, bann, kette, fontaene } = SHOTS, { gSturz, gDive, gMeteor, sPort, sRutsch, sMond } = MOVES;
/** Pace of a thrown shot along the line its effect draws, from in front of the hand (.7 m) to just before the opponent's middle. */
const thrown = (at: number, speed: number, more: number): SpecialScene => { const cast = ms(at), hit = cast + (FAR - .94) / speed; return { cast, hit, end: hit, length: hit + more, from: 0, to: FAR, foe: { at: FAR, way: STILL, clips: [] } }; };
const fall = (from: number, vy: number, t: number) => Math.max(0, from + vy * t - GK.gravity / 2 * t * t);
/** Time until a body at `y` with speed `vy` is on the ground. */
const untilGround = (y: number, vy: number) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GK.gravity * Math.max(0, y)))) / GK.gravity;
/** Way of a slam from `high` metres: it lands exactly when the rules say. */
const slam = ([, time]: readonly [number, number], high: number) => { const t1 = ms(time), vy = GK.gravity * t1 / 2 - high / t1; return (t: number): [number, number] => [0, fall(high, vy, Math.min(t, t1))]; };
const DIVE = 1.9, PORT = 2.6, dives = untilGround(DIVE, gDive.dive[1]), ported = ms(sPort.port), falls = untilGround(PORT, -1);
/**
 * The timelines of the effects in a fight. What the pilot shows at a fixed distance is laid out for the longest way here:
 * where a shot meets somebody, its effect jumps on to `hit` and its frame moves to the contact.
 */
export const LIVE_SCENES: Readonly<Record<LiveId, SpecialScene>> = {
  goldCoin: thrown(MOVES.gTaler.shot.at, taler.speed, .9), shadowBlade: thrown(MOVES.sKlinge.shot.at, klinge.speed, .7),
  goldBind: (() => { const cast = ms(MOVES.gBann.shot.at), hit = cast + (FAR - .7) / bann.speed - .05, end = hit + 1.6; return { cast, hit, end, length: end + .6, from: 0, to: FAR, foe: { at: FAR, way: STILL, clips: [] } }; })(),
  goldStatue: (() => { const cast = ms(MOVES.gStatue.shot.at), end = cast + ms(shotDef("statue", true).life!); return { cast, hit: cast, end, length: end + .9, from: 0, to: 2 }; })(),
  goldShield: { cast: ms(GK.parry[0]), hit: 1, end: 1 + ms(MOVES.gKonter.ms), length: 1.65, from: 0, to: 2 },
  goldCrown: { cast: ms(gSturz.rise[0]), hit: .15, end: ms(gSturz.hits[0].to), length: 1.3, from: 0, to: 2, way: t => { const u = t - ms(gSturz.rise[0]); return [u > 0 ? .3 : 0, u > 0 ? fall(0, gSturz.rise[1], u) : 0]; } },
  goldDive: { cast: 0, hit: dives, end: dives, lands: dives, length: dives + 1, from: 0, to: 2, way: t => [gDive.dive[0] * Math.min(t, dives), fall(DIVE, gDive.dive[1], t)] },
  goldHammer: { cast: 0, hit: ms(gMeteor.slam[1]), end: ms(gMeteor.ms), lands: ms(gMeteor.slam[1]), length: 1.5, from: 0, to: 2, way: slam(gMeteor.slam, 2) },
  // `far` says where the hook is.
  chainHook: (() => { const cast = ms(MOVES.sKette.shot.at), hit = cast + ms(shotDef("kette", true).life!) + .03, end = hit + HAUL[1]; return { cast, hit, end, length: end + .6, from: 0, to: 3, foe: { at: 2.2, way: STILL, clips: [] } }; })(),
  shadowGeyser: (() => { const cast = ms(MOVES.sFontaene.shot.at), end = cast + ms(fontaene.life!); return { cast, hit: cast + ms(fontaene.arm!), end, length: end + .9, from: 0, to: 3, foe: { at: 1.9, way: STILL, clips: [] } }; })(),
  shadowStep: { cast: STEP_AWAY, hit: .42, end: ms(MOVES.sSchritt.ms), length: 1.1, from: 0, to: 4, hidden: [STEP_AWAY, STEP_BACK], way: t => [t < ms(GK.warpAt) ? 0 : 2.7, -sunk(t)] },
  shadowSlide: { cast: ms(sRutsch.step[0]), hit: .25, end: ms(sRutsch.step[1]), length: 1.2, from: 0, to: 4, way: t => [sRutsch.step[2] * Math.min(Math.max(0, t - ms(sRutsch.step[0])), ms(sRutsch.step[1] - sRutsch.step[0])), 0] },
  portKick: { cast: ported - .05, hit: ported + falls, end: ported + falls, lands: ported + falls, length: ported + falls + .7, from: 0, to: 3, hidden: [ported - .05, ported + .017], way: t => t < ported ? [0, 0] : [1.55, fall(PORT, -1, t - ported)] },
  shadowMoon: { cast: 0, hit: ms(sMond.slam[1]), end: ms(sMond.hits[1].to), lands: ms(sMond.slam[1]), length: 1.5, from: 0, to: 2, way: slam(sMond.slam, 2), blows: [ms(sMond.hits[0].from), ms(sMond.hits[1].from)], reach: sMond.hits[1].x + sMond.hits[1].r }
};

// ---- running attacks -----------------------------------------------------------------------------

/** One attack whose effect is on screen. */
export interface SpecialRun {
  id: LiveId; by: string;
  /** Tells two attacks of the same kind apart. */
  key: number;
  /** Where its timeline stands (s). */
  t: number;
  /** The frame: the point `along`, `up` of the effect lies at (x, y) of the arena; it looks to `face` and is drawn `scale` times as large. */
  x: number; y: number; along: number; up: number; face: 1 | -1; scale: number;
  /** Places along the frame: where the attack is or ends, where it met the opponent. */
  far: number; mark: number;
  /** It hit, more than a block. */
  caught: boolean;
  /** Height the attack began at (m in the frame). */
  lift: number;
  /** Before this moment of the timeline nothing flew yet. */
  flown: number;
}
interface Run extends SpecialRun { act: Exclude<Act, "">; boost: boolean; startX: number; startY: number; shot?: number; born: number; hitAt?: number; hitX: number; goneAt?: number; freedAt?: number; landedAt?: number }
/** What the picture knows beside the rules: where everybody is drawn. */
export interface SpecialNow { game: KombatGame; /** Time of the state (ms) and of the picture, a little later. */ time: number; now: number; events: readonly MatchEvent[]; at(id: string): { x: number; y: number } | undefined }
/** How much larger a boosted special is drawn. */
const BIG: Readonly<Record<LiveId, number>> = { goldCoin: 1.3, goldBind: 1.25, goldStatue: 1.15, goldShield: 1.25, goldCrown: 1.25, goldDive: 1.2, goldHammer: 1.3, shadowBlade: 1.3, chainHook: 1.2, shadowGeyser: 1.25, shadowStep: 1.2, shadowSlide: 1.2, portKick: 1, shadowMoon: 1.22 };
/** The picture runs ahead of the state by less than this (ms): what flies on evenly is drawn further until then. */
const AHEAD = 100;

export function trackSpecials() {
  const runs = new Map<string, Run>(); let last = -1;
  const start = (me: Kombatant, id: LiveId, key: number, at: { x: number; y: number }): Run => ({ id, by: me.id, key, t: 0, act: ACT_OF[id], boost: Boolean(me.boost), face: me.face, scale: me.boost ? BIG[id] : 1, x: at.x, y: 0, along: 0, up: 0, far: LIVE_SCENES[id].foe?.at ?? 1, mark: 0, caught: false, lift: 0, flown: 0, startX: at.x, startY: at.y, born: 0, hitX: 0 });
  /** Place of the arena on the line of the frame. */
  const along = (r: Run, x: number) => r.face * (x - r.x) / r.scale + r.along;
  const set = (r: Run, x: number, y: number, z: number, up: number) => { r.x = x; r.y = y; r.along = z; r.up = up; };

  /** Moves one attack on; false when nothing of it is left. */
  function step(r: Run, me: Kombatant, foe: Kombatant | undefined, s: SpecialNow): boolean {
    const { now, game: g } = s, scene = LIVE_SCENES[r.id], { cast, hit, end } = scene, at = s.at(me.id) ?? me, them = foe && (s.at(foe.id) ?? foe), age = ms(now - r.key);
    const acting = me.act === r.act && me.actAt === r.key, shot = r.shot === undefined ? undefined : g.shots.find(o => o.id === r.shot);
    const contact = (move: string) => s.events.find(e => e.hit?.move === move && e.hit.by === me.id && e.at >= r.born - 10 && e.at <= now);
    /** Where a flying shot is, and how long it has been on its way (s). */
    const flight = (o: KombatShot) => Math.max(0, ms(Math.min(now, s.time + AHEAD) - o.born)), from = (o: KombatShot) => o.x - o.vx * ms(s.time - o.born);

    // Thrown at somebody right in front: it hit within the same step, no state ever showed it flying.
    if (r.shot === undefined) { const e = s.events.find(e => e.hit?.by === me.id && e.at > r.key && e.at <= now && OF_SHOT[e.hit.move as ShotKind] === r.id); if (e) { r.shot = -1; r.born = e.at; } }
    if (r.id === "goldCoin" || r.id === "shadowBlade" || r.id === "goldBind") {
      const bind = r.id === "goldBind", kind = bind ? "bann" : r.id === "goldCoin" ? "taler" : "klinge", up = bind ? 1.2 : 1.3;
      if (r.shot === undefined) { if (!acting) return false; r.t = Math.max(r.t, Math.min(age, cast + .08)); set(r, at.x + r.face * .7, up, .7, up); return true; }
      if (shot) { r.t = Math.max(r.t, cast + Math.abs(shot.vx) * flight(shot) / (SHOTS[kind].speed * r.scale)); r.flown = cast; set(r, from(shot), shot.y, .7, up); return true; }
      if (r.hitAt === undefined) {
        // Gone without a contact: two shots cancelled each other, it left the arena or the round is over.
        const e = contact(kind); if (!e?.hit) return false;
        r.hitAt = e.at; r.hitX = e.hit.x; r.caught = !bind ? Boolean(landed(e)) : Boolean(landed(e)) && foe?.stun === "hit"; r.flown = hit - (r.t - cast);
      }
      const since = ms(now - r.hitAt);
      if (!bind) { r.t = hit + since; set(r, r.hitX + r.face * (GK.halfW - .24), up, FAR - .24, up); return r.t < scene.length; }
      // The bands hold as long as the opponent does.
      if (r.freedAt === undefined && r.caught && !(foe?.stun === "hit" && r.hitAt >= foe.hurtAt && r.hitAt - foe.hurtAt <= 50)) r.freedAt = Math.min(now, r.hitAt + 1300);
      if (r.caught && r.freedAt === undefined && them) r.hitX = them.x; else if (!r.caught) { r.t = hit + since; set(r, r.hitX + r.face * GK.halfW, up, FAR, up); return since < .5; }
      r.t = r.freedAt === undefined ? Math.min(end - .001, hit + since) : end + ms(now - r.freedAt); set(r, r.hitX, 0, FAR, 0); return r.t < scene.length;
    }
    if (r.id === "goldStatue") {
      const spot = SHOTS.statue.spawn!;
      if (r.shot === undefined) { if (!acting) return false; r.t = Math.max(r.t, Math.min(age, cast + .08)); set(r, Math.max(GK.arena.x0 + .3, Math.min(GK.arena.x1 - .3, at.x + r.face * spot)), 0, spot, 0); return true; }
      const life = ms(shotDef("statue", r.boost).life!);
      if (shot) { const stood = Math.min(life - .001, ms(now - shot.born)), left = life - stood; r.t = Math.max(r.t, left < .25 ? end - left : cast + stood); set(r, shot.x, 0, spot, 0); return true; }
      r.goneAt ??= Math.min(now, contact("statue")?.at ?? r.born + life * 1000); r.t = end + ms(now - r.goneAt); return r.t < scene.length;
    }
    if (r.id === "chainHook") {
      set(r, r.startX, 1.22, 0, 1.22);
      if (r.shot === undefined) { if (!acting) return false; r.t = Math.max(r.t, Math.min(age, cast)); r.far = .8; return true; }
      if (shot) { r.t = Math.max(r.t, Math.min(hit - .001, cast + flight(shot))); r.far = Math.max(.3, along(r, from(shot) + shot.vx * flight(shot))) + .13; return true; }
      const e = r.hitAt === undefined && r.goneAt === undefined ? contact("kette") : undefined;
      if (e?.hit && landed(e)) { r.hitAt = e.at; r.caught = true; r.mark = along(r, e.hit.x + r.face * .1); } else if (r.hitAt === undefined) r.goneAt ??= now;
      if (r.hitAt !== undefined && r.goneAt === undefined) {
        const since = ms(now - r.hitAt); if (since < HAUL[1] && foe?.stun === "hit" && them) { r.far = along(r, them.x); r.t = hit + since; return true; }
        // Hooked in the air the opponent falls out of the chain; the blow still burns out.
        if (since < .15) { r.far = r.mark; r.t = hit + since; return true; }
        r.goneAt = now;
      }
      if (me.stun) return false;
      r.t = end + ms(now - r.goneAt!); return r.t < scene.length;
    }
    if (r.id === "shadowGeyser") {
      if (r.shot === undefined) { if (!acting) return false; r.t = Math.max(r.t, Math.min(age, cast + .08)); set(r, at.x, 0, 0, 0); if (them) r.far = Math.max(.3, along(r, them.x)); r.startX = at.x; return true; }
      const arm = ms(shotDef("fontaene", r.boost).arm!), since = ms(now - r.born);
      // Whatever broke out goes on when it has hit; only a new round ends it before.
      if (!shot && since < arm - .06) return false;
      if (shot) { set(r, r.startX, 0, 0, 0); r.far = Math.max(.3, along(r, shot.x)); }
      r.t = Math.max(r.t, since < arm ? cast + since / arm * (hit - cast) : hit + since - arm); return r.t < scene.length;
    }
    if (r.id === "goldShield") {
      const window = r.boost ? GK.boostParry : GK.parry; set(r, at.x + r.face * .5, at.y + 1.06, .5, 1.06);
      if (me.act === "gKonter") { r.hitAt = me.actAt; r.face = me.face; r.t = hit + ms(now - me.actAt); r.scale = r.boost ? BIG.goldShield : 1; return true; }
      if (r.hitAt !== undefined) { r.t = hit + ms(now - r.hitAt); return !me.stun && r.t < scene.length; }
      if (!acting) return false;
      // Full as long as it catches a hit, then it folds up.
      r.t = Math.min(hit - .001, r.boost ? age + ms(GK.parry[0] - GK.boostParry[0]) : age); r.scale = (r.boost ? BIG.goldShield : 1) * (1 - smooth((age - ms(window[1])) / .14)); return r.scale > .02;
    }

    // ---- the body is the attack ----
    const moves = acting || r.landedAt === undefined && me.act === "land", over = (settled: number) => !moves && Boolean(me.stun) && r.t < settled;
    if (r.id === "goldDive" || r.id === "portKick") {
      const falling = acting && !me.ground, port = r.id === "portKick";
      if (over(scene.lands!)) return false;
      if (port && age < ported) { r.t = age; r.lift = r.startY; set(r, r.startX, 0, 0, 0); if (them && foe) r.far = along(r, them.x - Math.sign(foe.x - me.x || r.face) * .35); return true; }
      if (r.landedAt === undefined && !falling) { if (port && acting && !me.fired) { r.t = Math.max(r.t, Math.min(age, ported + .03)); return true; } r.landedAt = Math.min(now, me.act === "land" ? me.actAt : now); if (!port) r.x = me.x; }
      if (r.landedAt !== undefined) { r.t = scene.lands! + ms(now - r.landedAt); return r.t < scene.length; }
      if (!me.fired) return true;
      // The timeline ends with the landing, from whatever height the fall began.
      const rest = untilGround(me.y, me.vy), left = Math.max(.001, rest - ms(Math.min(AHEAD, now - s.time))); r.t = Math.max(r.t || -1, scene.lands! - left);
      if (port) { r.t = Math.max(r.t, ported); r.far = along(r, at.x); return true; }
      // Straight on: the place of the landing stays where it is.
      set(r, me.x + me.vx * rest, 0, scene.way!(scene.lands!)[0], 0); return true;
    }
    if (r.id === "goldHammer" || r.id === "shadowMoon") {
      if (over(hit)) return false; r.t = age;
      const left = hit - ms(s.time - r.key); if (r.landedAt === undefined && acting) { r.face = me.face; r.lift = r.startY; set(r, me.x + me.vx * Math.max(0, left), 0, 0, 0); if (left <= 0) r.landedAt = now; }
      return r.t < scene.length;
    }
    // Kronensturz, Schattenschritt and Sichelrutsch: from where they began.
    if (over(r.id === "shadowSlide" ? end : r.id === "shadowStep" ? hit + .08 : end)) return false;
    r.t = age; set(r, r.startX, 0, 0, 0);
    if (r.id === "shadowStep") { if (acting && me.fired) r.far = along(r, at.x); else if (acting && foe && them) { const side = Math.sign(them.x - at.x) || r.face, x = them.x + side * 1.1, inside = x >= GK.arena.x0 + GK.halfW && x <= GK.arena.x1 - GK.halfW; r.far = along(r, inside ? x : them.x - side * 1.1); } }
    else if (r.t < end) r.far = Math.max(r.t < .05 ? 0 : r.far, along(r, at.x));
    return r.t < scene.length;
  }

  return {
    /** Every attack with something on screen; the same object for as long as it runs. */
    update(s: SpecialNow): readonly SpecialRun[] {
      const { game: g } = s; if (s.time < last || g.phase === "select" || g.phase === "vs") runs.clear(); last = s.time;
      for (const me of Object.values(g.players)) {
        const id = specialOf(me.act), at = s.at(me.id) ?? me; if (!id) continue;
        const name = `${me.id}:${id}`, run = runs.get(name);
        if (me.act === "gKonter") { if (!run) runs.set(name, start(me, id, me.actAt, at)); } else if (run?.key !== me.actAt) runs.set(name, start(me, id, me.actAt, at));
      }
      for (const shot of g.shots) {
        const id = OF_SHOT[shot.kind], me = g.players[shot.owner]; if (!id || !me) continue;
        const name = `${me.id}:${id}`; let run = runs.get(name); if (run?.shot === shot.id) continue;
        // Joined while it flies: the throw itself was never seen.
        if (!run || run.shot !== undefined) runs.set(name, run = start(me, id, shot.born - (MOVES[ACT_OF[id]] as { shot: { at: number } }).shot.at, s.at(me.id) ?? me));
        run.shot = shot.id; run.born = shot.born; run.boost = Boolean(shot.boost); run.scale = shot.boost ? BIG[id] : 1; if (shot.vx) run.face = shot.vx < 0 ? -1 : 1;
      }
      const list: Run[] = [];
      for (const [name, run] of runs) {
        const me = g.players[run.by], foe = me && Object.values(g.players).find(o => o !== me);
        if (me && step(run, me, foe, s)) list.push(run); else if (!me || me.act !== run.act || me.actAt !== run.key) runs.delete(name);
      }
      return list;
    },
    clear() { runs.clear(); }
  };
}

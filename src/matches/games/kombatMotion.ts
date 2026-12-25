import { GK, MOVES, isRiser, isThrow, isUlti, isWarp, type Act, type Kombatant, type KombatGame, type Move } from "../../../shared/matches/goldenKombat";
import { clips as DATA } from "../../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import MILI from "../../figures/combatPilotMili.json";
import { ultiPose, type UltiAct } from "./kombatUlti";

/**
 * Which clip a Golden Kombat fighter shows at a moment, and how far it is: the web twin of the Unity KombatMotion.cs
 * and KombatGame.Views.cs. Pure functions of the rules' state plus a small memory per fighter, so a match can be
 * joined at any time. Contacts of the clips fall on the hit windows of the rules.
 */
export interface ClipInfo { id: string; ms: number; peak?: number; linkIn?: number; linkOut?: number; release?: number; ground?: number; grip?: number; path?: number[] }
interface OwnClip { id: string; ms: number; markers: Record<string, { ms: number } | { ms: number }[]>; chain?: { in: { phase: number }; out: { phase: number } } }
const first = (m: { ms: number } | { ms: number }[] | undefined) => Array.isArray(m) ? m[0] : m;
/** Clips only the Flammenteufel have; the shared ones keep the marks of the shared list. */
const OWN: ClipInfo[] = (MILI.clips as unknown as OwnClip[]).filter(c => !DATA.some(d => d.id === c.id)).map(c => ({ id: c.id, ms: c.ms, peak: first(c.markers.contact)!.ms / c.ms, linkIn: c.chain?.in.phase, linkOut: c.chain?.out.phase }));
export const CLIPS: ReadonlyMap<string, ClipInfo> = new Map([...(DATA as ClipInfo[]), ...OWN].map(c => [c.id, c]));
const clipOf = (id: string) => CLIPS.get(id)!;

/** One clip per contact; the rules own the hit windows and the recovery. */
const STRIKES: Partial<Record<Act, readonly string[]>> = {
  gS1: ["punch"], gS2: ["cross"], gK3: ["kickFront"], gT1: ["kickFront"], gT2: ["kickHigh"], gS3: ["uppercut"], gFS: ["hammerFist"], gFS2: ["cross"], gFT: ["kickFront"], gBS: ["hook"],
  gBT: ["roundhouseKick"], gDS: ["uppercut"], gDT: ["sweep"], gJS: ["airPunch"], gJT: ["jumpKick"], gSturz: ["uppercut"], gDive: ["goldDive"], gSuper: ["cross"], gMeteor: ["meteorHammer"],
  sS1: ["punch"], sS2: ["cross"], sS3: ["bodyCheck"], sK2: ["kickFront"], sS4: ["punch"], sK5: ["roundhouseKick"], sT1: ["kickFront"], sFS: ["cross"], sFT: ["kickHigh"], sBS: ["hook"], sBT: ["kickFront"], sBT2: ["roundhouseKick"],
  sDS: ["uppercut"], sDT: ["kickLow"], sJS: ["airPunch"], sJT: ["jumpKick"], sSchritt: ["cross"], sRutsch: ["slideStart"], sSuper: ["cross"], sPort: ["portKick"], sMond: ["shadowMoon"],
  fS1: ["punch"], fS2: ["cross"], fS3: ["uppercut"], fK2: ["kickFront"], fH3: ["hook"], fR4: ["roundhouseKick"], fT1: ["kickFront"], fFS: ["shoulder"], fFS2: ["hammerFist"], fFT: ["kickHigh"], fBS: ["hook"], fBT: ["roundhouseKick"],
  fDS: ["uppercut"], fDT: ["sweep"], fJS: ["airPunch"], fJT: ["jumpKick"], fPuls: ["sunPulse"], fSprung: ["fireLeap"], fHaken: ["uppercut"], fDive: ["goldDive"], fSuper: ["cross"], fMeteor: ["meteorHammer"]
};
/** Shots with a clip of their own; the others throw. */
const CASTS: Partial<Record<Act, string>> = { gBann: "goldBind", gStatue: "goldStatue", sKette: "chainHook", sFontaene: "shadowGeyser", fBall: "fireBall", fGift: "gasThrow" };
/** What a figure without the clips of the Flammenteufel shows instead. */
export const STAND_IN: Readonly<Record<string, string>> = { fireLeap: "cross", fireBall: "throw", gasThrow: "throw", kissStrike: "spellShoot", kissVictim: "dizzy", gassed: "knockdown" };

/** An interval of an attack, in ms since its start and phases of its clip. */
export interface Step { clip: string; start: number; contact: number; end: number; first: number; entry: number; peak: number; last: number; /** From then on it hangs in the air. */ airAt: number; /** The clip is over, its last pose holds. */ played: number; hold?: number }
const step = (clip: string, o: Partial<Step>): Step => ({ clip, start: 0, contact: -1, end: 0, first: 0, entry: 0, peak: 0, last: 1, airAt: Infinity, played: Infinity, ...o });
const DIVES: readonly Act[] = ["gDive", "sPort", "fDive"], STEPS: readonly Act[] = ["gDash", "sDash", "fDash"], BACK: readonly Act[] = ["gEvade", "sEvade", "fEvade"];
/** Slams start in the air: a clip that jumps itself begins where its feet leave the ground (ms), the others at once. */
const LEAPS: Readonly<Record<string, number>> = { meteorHammer: 233 };
/** Clips that hold the whole teleport; for the others the blow starts where the fighter appears. */
const WHOLE = "fireLeap", APPEAR = 280;

function bind(act: Exclude<Act, "">): Step[] {
  const move = MOVES[act] as Move, end = move.ms, strikes = STRIKES[act], next = move.next?.from ?? 0;
  if (move.slam) { const clip = clipOf(strikes![0]), off = (LEAPS[clip.id] ?? 0) / clip.ms; return [step(clip.id, { contact: move.slam[1], end, first: off, entry: off, peak: clip.peak! })]; }
  if (move.hits && strikes) return move.hits.map((hit, i, hits) => {
    const id = strikes[i], clip = clipOf(id), whole = id === WHOLE, from = i ? (hits[i - 1].to + hit.from) / 2 : isWarp(act) && !whole ? APPEAR : 0, to = i + 1 < hits.length ? (hit.to + hits[i + 1].from) / 2 : end;
    let contact = (hit.from + hit.to) / 2; if (next) contact = Math.min(next, contact);
    if (id === "slideStart") return step(id, { start: from, contact, end: to, peak: 13 / 25 });
    const o: Partial<Step> = { start: from, end: to, entry: clip.linkIn ?? 0, peak: clip.peak!, last: i + 1 < hits.length ? clip.linkOut ?? 1 : 1 };
    // The guard rises forwards: up to the high point of the uppercut, then the flight, before the feet settle.
    if (isRiser(act)) { o.peak = 8 / 20; o.last = 10 / 20; o.airAt = hit.to; }
    // Falls hit until they land: the clip runs in real time, its last pose holds on the way down.
    if (DIVES.includes(act)) { contact = clip.peak! * clip.ms; o.played = clip.ms; }
    return step(id, { ...o, contact });
  });
  if (isThrow(act)) { const clip = clipOf(act === "gThrow" ? "throwOver" : "throwPush"); return [step(clip.id, { contact: GK.throwAt, end, peak: clip.peak! })]; }
  if (STEPS.includes(act)) return [step("dashStep", { end })];
  if (BACK.includes(act)) return [step("backStep", { end })];
  if (move.shot) {
    const own = CASTS[act], contact = move.shot.at;
    return [own ? step(own, { contact, end, peak: clipOf(own).peak! }) : step("throw", { contact, end, first: 4 / 40, entry: 4 / 40, peak: 11 / 40, last: 30 / 40 })];
  }
  switch (act) {
    case "land": { const c = clipOf("land"); return [step("land", { end, first: c.linkIn ?? 0, last: c.linkOut ?? 1 })]; }
    case "getup": return [step("getUp", { end })];
    case "breaker": return [step("sunPulse", { contact: 0, end, peak: clipOf("sunPulse").peak! })];
    case "gSchild": return [step("parry", { contact: GK.parry[0], end, peak: clipOf("parry").peak!, hold: GK.parry[1] })];
    case "gKonter": return [step("hook", { contact: 0, end, peak: clipOf("hook").peak! })];
    default: return [];
  }
}
/** Every action of the rules but those with a scene of their own: the fatality and the ultis (kombatUlti.ts). */
export const MOTIONS = Object.fromEntries(Object.keys(MOVES).filter(a => a !== "fatality" && !isUlti(a as Act)).map(a => [a, bind(a as Exclude<Act, "">)])) as Partial<Record<Act, Step[]>>;

const clamp = (x: number) => Math.min(1, Math.max(0, x)), between = (a: number, b: number, u: number) => a + (b - a) * clamp(u);
/** Phase of a step's clip `t` ms after the start of the action; `landed`: the blow connected. */
export function phaseOf(m: Step, t: number, linked: boolean, landed: boolean) {
  const from = linked ? m.entry : m.first;
  if (m.contact < 0) return between(from, m.last, (t - m.start) / (m.end - m.start));
  if (t < m.contact) return landed ? m.peak : between(from, m.peak, (t - m.start) / (m.contact - m.start));
  const release = m.hold ?? m.contact;
  return between(m.peak, m.last, (t - release) / (Math.min(m.played, m.airAt, m.end) - release));
}

/** What a fighter shows: a clip at a phase (0 … 1), or running freely without one. */
export interface KombatPose { clip: string; phase: number; /** Which part of an attack it is, for the effects. */ step?: Step; /** ms the figure takes to get there from its last pose. */ blend: number; hidden?: boolean; /** Tells two parts of a scene apart that use the same clip. */ part?: string }
/** Memory of a fighter between two frames. */
export interface KombatMemory { act: Act; actAt: number; linked: boolean; stun: string; stunUntil: number; stunAt: number; ground: boolean; takeOff: number; hurtAt: number; thrown?: ClipInfo; face: number; gripped: boolean; wonAt: number }
export const newMemory = (me: Kombatant): KombatMemory => ({ act: "", actAt: -1, linked: false, stun: "", stunUntil: 0, stunAt: me.hurtAt, ground: me.ground, takeOff: -1e6, hurtAt: me.hurtAt, face: me.face, gripped: false, wonAt: -1 });

const thrownBy = (act: Act) => clipOf(act === "gThrow" ? "thrown" : "thrownPush");
const throwOf = (act: Act) => clipOf(act === "gThrow" ? "throwOver" : "throwPush");
/** How much of the grip has passed. */
const gripAt = (held: Kombatant, now: number) => clamp(1 - (held.stunUntil - now) / GK.grabMs);
/** Time in the air after a throw, as the rules launch it (vy about 6–7 m/s). */
const FLIGHT = 420, STILL = .14;
/** Poisoned: stiff as a board from here to there over backwards (phases of `gassed`). */
const TIPS = 34 / 55, TIPPED = 46 / 55;
const loop = (now: number, id: string, ms = clipOf(id)?.ms ?? 1000) => (((now % ms) + ms) % ms) / ms;
const LOOPS: Readonly<Record<string, number>> = { air: 800, dizzy: 1200 };

/** Updates the memory and picks the clip. `bound`: the Goldbann holds the fighter in the flinch. */
export function kombatPose(me: Kombatant, foe: Kombatant | undefined, g: KombatGame, now: number, m: KombatMemory, bound = false): KombatPose {
  const t = now - me.actAt;
  if (me.act && (me.act !== m.act || me.actAt !== m.actAt)) {
    // The rules stop a throw's clock while the grip lasts.
    const holds = m.gripped && me.act === m.act && isThrow(me.act) && me.actAt - m.actAt >= 0 && me.actAt - m.actAt <= GK.grabMs;
    if (!holds) {
      const before = m.act ? MOVES[m.act] as Move : undefined, age = me.actAt - m.actAt, next = before?.next;
      m.gripped = false; m.linked = Boolean(next && age >= next.from && age < before!.ms && (me.act === next.a || me.act === next.b));
    }
  }
  m.act = me.act; m.actAt = me.actAt;
  if (m.stun !== me.stun || (me.stun === "block" && me.stunUntil > m.stunUntil)) m.stunAt = Math.max(me.stun === "ko" ? me.hurtAt : 0, now - 1);
  m.stun = me.stun; m.stunUntil = me.stunUntil;
  if (me.ground || me.stun || me.act) m.takeOff = -1e6; else if (m.ground) m.takeOff = now;
  m.ground = me.ground;
  if (me.hurtAt !== m.hurtAt) { m.hurtAt = me.hurtAt; m.thrown = foe && isThrow(foe.act) && me.stun === "air" ? thrownBy(foe.act) : undefined; if (foe) m.face = -foe.face; }
  const won = (g.phase === "end" || g.phase === "fatality") && g.winner === me.id && me.act === "";
  if (!won) m.wonAt = -1; else if (m.wonAt < 0) m.wonAt = now;

  const down = clipOf("knockdown"), pose = (clip: string, phase: number, blend = 60): KombatPose => ({ clip, phase: clamp(phase), blend });
  const staged = (act: Act, role: "by" | "on", since: number): KombatPose => { const { cut, ...shown } = ultiPose(act as UltiAct, role, now - since, MOVES[act as UltiAct].ms); return { ...shown, part: `${act}:${since}:${cut}` }; };
  switch (me.stun) {
    // A throw ends flat on the back: the fall goes on where the back hits the ground.
    case "down": if (me.gassed) return pose("gassed", between(TIPPED, 1, 1 - (me.stunUntil - now) / GK.downMs)); return pose("knockdown", between(m.thrown ? down.ground! : 0, 1, 1 - (me.stunUntil - now) / GK.downMs));
    case "ko": return m.thrown ? pose("knockdown", between(down.ground!, 1, (now - m.stunAt) / 470)) : pose("death", (now - m.stunAt) / clipOf("death").ms);
    case "air": if (me.gassed) return pose("gassed", between(TIPS, TIPPED, (now - me.hurtAt) / FLIGHT), 90); return m.thrown ? pose(m.thrown.id, between(m.thrown.release!, 1, (now - me.hurtAt) / FLIGHT), 0) : pose("airHit", (now - me.hurtAt) / clipOf("airHit").ms, 40);
    case "held": if (foe && isThrow(foe.act)) { const c = thrownBy(foe.act); return pose(c.id, gripAt(me, now) * c.release!); } break;
    case "block": case "hit": {
      const block = me.stun === "block", since = block || me.hurtAt < m.stunAt - 100 ? m.stunAt : me.hurtAt, length = Math.max(1, me.stunUntil - since);
      if (bound) return pose("hitLight", STILL, 40);
      if (!block && (me.dazedUntil ?? 0) > now && now - me.hurtAt > 260) return { clip: "dizzy", phase: loop(now, "dizzy", LOOPS.dizzy), blend: 160 };
      return pose(block ? me.crouch ? "blockLowHit" : "blockHit" : length > 350 ? "hit" : "hitLight", (now - since) / length, 35);
    }
    case "ulti": return foe && isUlti(foe.act) ? staged(foe.act, "on", foe.actAt) : pose("hit", STILL);
    case "dizzy": case "fatal": return { clip: "dizzy", phase: loop(now, "dizzy", LOOPS.dizzy), blend: 140 };
  }
  if (won) return pose("cheer", (now - m.wonAt) / clipOf("cheer").ms, 160);
  if (isUlti(me.act)) return staged(me.act, "by", me.actAt);
  if (isThrow(me.act)) {
    // Reach, the whole throw while the grip lasts, then the follow-through. A miss pulls back.
    const c = throwOf(me.act), rest = (MOVES[me.act as "gThrow"] as Move).ms - GK.throwAt, held = foe?.stun === "held", s = MOTIONS[me.act]![0]; if (held) m.gripped = true;
    return { ...pose(c.id, held ? between(c.peak!, c.release!, gripAt(foe!, now)) : m.gripped ? between(c.release!, 1, (t - GK.throwAt) / rest)
      : t < GK.throwAt ? between(0, c.peak!, t / GK.throwAt) : between(c.peak!, 0, (t - GK.throwAt) / (rest * .6)), 50), step: held || m.gripped ? s : undefined };
  }
  const steps = me.act && MOTIONS[me.act];
  if (steps && steps.length) {
    const hidden = (me.act === "sSchritt" && t >= 200 && t < 300) || (me.act === "sPort" && t >= 100 && t < 170) || (me.act === "fSprung" && t >= 235 && t < 275);
    if (t < steps[0].start) return { ...pose("crouch", t / 200), hidden };
    let i = 0; while (i + 1 < steps.length && t >= steps[i].end) i++;
    const s = steps[i];
    if (t >= s.airAt && !me.ground) return { clip: "air", phase: loop(now, "air", LOOPS.air), blend: 110 };
    return { clip: s.clip, phase: phaseOf(s, t, i > 0 || m.linked, me.hitIds.some(h => h.endsWith(`:${i}`))), step: s, hidden, blend: s.contact < 0 ? 45 : Math.min(60, Math.max(0, (s.contact - s.start) * .6)) };
  }
  if (me.guard) return { clip: me.crouch ? "blockLow" : "blockHigh", phase: loop(now, me.crouch ? "blockLow" : "blockHigh"), blend: 50 };
  if (!me.ground) { const start = clipOf("jumpStart"), age = now - m.takeOff; return age < start.ms ? pose("jumpStart", age / start.ms, 50) : { clip: "air", phase: loop(now, "air", LOOPS.air), blend: 110 }; }
  if (me.crouch) return pose("crouch", 1, 90);
  if (Math.abs(me.vx) > .6) { const id = me.face * me.vx > 0 ? "advance" : "retreat"; return { clip: id, phase: loop(now, id), blend: 100 }; }
  return { clip: "fightIdle", phase: loop(now, "fightIdle"), blend: 120 };
}

/** The pose a contact holds: the blow at its peak, or the flinch. */
export function stopPose(me: Kombatant, foe: Kombatant | undefined, m: KombatMemory, attacker: boolean, cls: string): KombatPose {
  const steps = me.act ? MOTIONS[me.act] : undefined, hold = (clip: string, phase: number): KombatPose => ({ clip, phase, blend: 30 });
  if (attacker && !me.stun && steps?.length) {
    if (isThrow(me.act)) return { ...hold(throwOf(me.act).id, throwOf(me.act).release!), step: steps[0] };
    // What breaks out of the ground after a slam hits while the fighter is already getting up.
    const { slam, hits } = MOVES[me.act as keyof typeof MOVES] as Move;
    if (slam && hits && me.hitIds.some(h => !h.endsWith(":0"))) return { ...hold(steps[0].clip, phaseOf(steps[0], hits[1].from, false, false)), step: steps[0] };
    let i = steps.length - 1; while (i > 0 && !me.hitIds.some(h => h.endsWith(`:${i}`))) i--;
    return { ...hold(steps[i].clip, steps[i].peak), step: steps[i] };
  }
  if (cls === "parry") return hold("parry", clipOf("parry").peak!);
  if (cls === "block") return hold(me.crouch ? "blockLowHit" : "blockHit", .16);
  if (me.stun === "air") { const c = m.thrown ?? (foe && isThrow(foe.act) ? thrownBy(foe.act) : undefined); return c ? hold(c.id, c.release!) : hold("airHit", STILL); }
  return hold(cls === "heavy" ? "hit" : "hitLight", STILL);
}

/** Way of a clip at a phase: forward and up (m). */
export function wayOf(c: ClipInfo, phase: number): [number, number] {
  const path = c.path; if (!path) return [0, 0];
  const last = path.length / 2 - 1, f = clamp(phase) * last, i = Math.min(last - 1, Math.floor(f)), u = f - i, k = (o: number) => path[i * 2 + o] + (path[i * 2 + 2 + o] - path[i * 2 + o]) * u;
  return [k(0), k(1)];
}
/** Where a gripped fighter is drawn: pulled to the thrower, then along the way of its clip. */
export function gripPlace(me: Kombatant, thrower: Kombatant, from: { x: number; y: number }, now: number) {
  const c = thrownBy(thrower.act), k = gripAt(me, now), [forward, up] = wayOf(c, k * c.release!), pull = clamp(k * GK.grabMs / 80), u = pull * pull * (3 - 2 * pull);
  const x = thrower.x + thrower.face * (c.grip! - forward), y = thrower.y + up;
  return { x: from.x + (x - from.x) * u, y: from.y + (y - from.y) * u };
}

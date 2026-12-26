import { MOVES, SHOTS, SK, type Brawler, type ShotKind } from "../../../shared/matches/schulterkampf";
import type { MatchEvent } from "../../../shared/matches/types";
import { clips } from "../../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { items, moves } from "../../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";

// The same contact markers as FightGame.Views. Play the wind-up, contact and recovery
// relative to the authority clock, even when the first snapshot arrives mid-attack.
const markers = new Map(clips.map(c => [c.id, c]));
interface Motion { act: string; clip: string; shot?: string; hold?: boolean; end?: number; first?: number; contact?: number; last?: number; frames?: number }
const byAction = new Map((moves as Motion[]).map(m => [m.act, m]));
/** Excerpts of longer clips by source frames, with the moment of their contact as in FightMotion.cs. */
const excerpts = new Map((items as Motion[]).map(m => [m.act, m]));
const CONTACTS: Record<string, number> = { drink: 800, pickup: 85 };
const clamp = (x: number) => Math.min(.999, Math.max(0, x));

export function fightPose(b: Brawler, now: number, blockedAt: number, won: boolean, hitEvent?: MatchEvent) {
  const age = Math.max(0, now - b.actAt);
  if (won) return { clip: "cheer" };
  if (b.hitUntil > now) {
    const elapsed = hitEvent ? Math.max(0, now - hitEvent.at) : 0;
    const airMs = markers.get("airHit")!.ms;
    if (b.ground < 0 && b.tumble && elapsed >= airMs) return { clip: "ninjaAir" };
    const clip = b.ground < 0 ? "airHit" : b.tumble ? "hit" : hitEvent?.hit?.move === "kickHigh" ? "hitHead" : "hitLight";
    return hitEvent ? { clip, phase: clamp(elapsed / (markers.get(clip)?.ms ?? 433)) } : { clip };
  }
  const motion = byAction.get(b.act);
  if (motion && b.act) {
    const { clip, hold, shot, end = 1 } = motion;
    const { start = 0, peak } = markers.get(clip)!;
    const def = MOVES[b.act], hit = def.hits?.[0];
    if (!hit && !shot || peak === undefined) return { clip, phase: clamp(start + (1 - start) * age / def.ms) };
    const contact = shot ? SHOTS[shot as ShotKind].at : hold ? hit!.from : (hit!.from + hit!.to) / 2;
    const phase = age <= contact ? start + (peak - start) * age / contact
      : hold ? peak : peak + (end - peak) * (age - contact) / (def.ms - contact);
    return { clip, phase: clamp(phase) };
  }
  const item = excerpts.get(b.act);
  if (item && b.act) {
    const { clip, frames, first = 0, contact = 0, last = 0, shot } = item, { ms, hits } = MOVES[b.act], hit = hits?.[0];
    if (!frames) return { clip, phase: clamp(age / ms) };
    const at = hit ? (hit.from + hit.to) / 2 : shot ? SHOTS[shot as ShotKind].at : CONTACTS[b.act];
    const frame = at === undefined ? first + (last - first) * age / ms : age <= at ? first + (contact - first) * age / at : contact + (last - contact) * (age - at) / (ms - at);
    return { clip, phase: clamp(frame / frames) };
  }
  switch (b.act) {
    case "block": return blockedAt >= b.actAt && now - blockedAt < 260
      ? { clip: "blockHit", phase: clamp((now - blockedAt) / 260) } : { clip: "blockHigh" };
    case "blockLow": return blockedAt >= b.actAt && now - blockedAt < 260
      ? { clip: "blockLowHit", phase: clamp((now - blockedAt) / 260) } : { clip: "blockLow" };
    case "charge": return { clip: "charge", phase: clamp(age / SK.chargeMax) };
    case "roll": return { clip: "roll", phase: clamp(age / MOVES.roll.ms) };
    case "getup": return { clip: "getUp", phase: clamp(age / MOVES.getup.ms) };
    case "landLag": return { clip: "land", phase: clamp(age / MOVES.landLag.ms) };
    case "broken": {
      const ms = markers.get("shieldBreak")!.ms;
      return age < ms ? { clip: "shieldBreak", phase: age / ms } : { clip: "dizzy" };
    }
  }
  if (b.ledge) return { clip: "climb", phase: 0 };
  if (b.ground < 0) return { clip: "air" };
  if (Math.abs(b.vx) > 5) return { clip: "sprint" };
  if (Math.abs(b.vx) >= 3 || (b.weapon && Math.abs(b.vx) > .6)) return { clip: "jog" };
  if (Math.abs(b.vx) > .6) return { clip: b.face * b.vx > 0 ? "advance" : "retreat" };
  if (b.weapon === "sword") return { clip: "swordIdle" };
  if (b.weapon === "blaster") return { clip: "pistolIdle" };
  if (b.weapon === "wand") return { clip: "spellIdle" };
  return { clip: "fightIdle" };
}

import { MOVES, SK, type Brawler } from "../../../shared/matches/schulterkampf";
import { moves } from "../../../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";

// The same contact markers as FightGame.Views. Play the wind-up, contact and recovery
// relative to the authority clock, even when the first snapshot arrives mid-attack.
const byAction = new Map(moves.map(m => [m.act, m]));
const clamp = (x: number) => Math.min(.999, Math.max(0, x));

export function fightPose(b: Brawler, now: number, blockedAt: number, won: boolean) {
  const age = Math.max(0, now - b.actAt);
  if (won) return { clip: "cheer" };
  if (b.hitUntil > now) return { clip: b.tumble ? "hit" : "hitLight" };
  const motion = byAction.get(b.act);
  if (motion && b.act) {
    const { clip, start = 0, end = 1, peak, hold } = motion;
    const def = MOVES[b.act], hit = def.hits?.[0];
    if (!hit || peak === undefined) return { clip, phase: clamp(start + (end - start) * age / def.ms) };
    const contact = hold ? hit.from : (hit.from + hit.to) / 2;
    const phase = age <= contact ? start + (peak - start) * age / contact
      : hold ? peak : peak + (end - peak) * (age - contact) / (def.ms - contact);
    return { clip, phase: clamp(phase) };
  }
  switch (b.act) {
    case "block": return blockedAt >= b.actAt && now - blockedAt < 260
      ? { clip: "blockHit", phase: clamp((now - blockedAt) / 260) } : { clip: "blockHigh" };
    case "blockLow": return { clip: "blockLow" };
    case "charge": return { clip: "charge", phase: clamp(age / SK.chargeMax) };
    case "roll": return { clip: "roll", phase: clamp(age / MOVES.roll.ms) };
    case "getup": return { clip: "getUp", phase: clamp(age / MOVES.getup.ms) };
    case "climb": return { clip: "climb", phase: clamp(age / MOVES.climb.ms) };
    case "landLag": return { clip: "land", phase: clamp(age / MOVES.landLag.ms) };
    case "broken": return age < 400 ? { clip: "shieldBreak", phase: age / 400 } : { clip: "dizzy" };
    case "pickup": return { clip: "crouch" };
  }
  if (b.ledge) return { clip: "climb", phase: 0 };
  if (b.ground < 0) return { clip: "air" };
  if (Math.abs(b.vx) >= 3) return { clip: "jog" };
  if (Math.abs(b.vx) > .6) return { clip: b.face * b.vx > 0 ? "advance" : "retreat" };
  return { clip: "fightIdle" };
}

import { HIT_FEEL, type HitClass } from "../../../shared/matches/combat/feedback";
import { SHOTS } from "../../../shared/matches/goldenKombat";
import type { MatchEvent } from "../../../shared/matches/types";
import type { Sfx } from "../sfx";

/**
 * Hit feedback of the web view (K06), from the contact events alone: the poses of attacker and target hold
 * for the class's stop, sparks burst at the contact point, a sound per class. Purely presentational; timed
 * on the simulation clock, so a late snapshot shortens the stop instead of replaying it.
 */
export const SPARK_MS = 220;
/** After a pose stop, the figure catches up with the simulation over this many ms. */
export const CATCH_UP_MS = 80;

export const HIT_COLORS: Record<HitClass, string> = {
  light: "#fff9ed", medium: "#ffd777", heavy: "#ff86c8", block: "#57e4cb", parry: "#b8fff3", break: "#57e4cb"
};

export const hitClassOf = (e: MatchEvent): HitClass | undefined => e.hit && e.hit.cls in HIT_FEEL ? e.hit.cls as HitClass : undefined;

/** Confirmed streaks per target, as in Unity FightCombo. A blast can hit several rivals at once. */
export function fightCombo(events: readonly MatchEvent[], player: string, now: number) {
  const streaks = new Map<string, { count: number; at: number }>();
  for (const e of events) {
    const target = e.ids[0], damage = e.kind === "hit" || e.kind === "bighit";
    if (!target || (!damage && !["block", "break", "lost", "out"].includes(e.kind))) continue;
    if (target === player) {
      if (e.kind !== "block") streaks.clear();
      continue;
    }
    if (!damage || e.hit?.by !== player) { streaks.delete(target); continue; }
    const last = streaks.get(target);
    if (last && last.at >= e.at) continue;
    streaks.set(target, { count: last && e.at - last.at <= 550 ? last.count + 1 : 1, at: e.at });
  }
  let best = 0;
  for (const { count, at } of streaks.values()) {
    if (count >= 2 && now >= at && now - at <= 750) best = Math.max(best, count);
  }
  return best;
}

/** The pose stop of fighter `id` at `now`: the latest contact naming it as target or attacker, with its end. */
export function poseStop(events: readonly MatchEvent[], id: string, now: number, duel = false): { cls: HitClass; seq: number; until: number } | undefined {
  let out: { cls: HitClass; seq: number; until: number } | undefined;
  for (const e of events) {
    const cls = hitClassOf(e);
    if (!cls) continue;
    // The breaker names the escaping fighter and pushes the opponent away.
    // A projectile can land during its owner's next attack. Only the target stops then.
    const attacker = e.hit!.by === id && !(duel && e.hit!.move in SHOTS);
    if (!attacker && e.ids[0] !== id && !(duel && e.kind === "breaker")) continue;
    const until = e.at + HIT_FEEL[cls].stop;
    if (now >= e.at && (!out || until > out.until)) out = { cls, seq: e.seq, until };
  }
  return out;
}

/**
 * Sparks of the recent contacts: a star of `sparks` rays at the contact point in the class colour, growing
 * and fading over SPARK_MS (with reduced motion it fades in place). `ring`: a ring around a parry, for games whose
 * parry shows no shield.
 */
export function drawHitSparks(ctx: CanvasRenderingContext2D, events: readonly MatchEvent[], now: number,
  X: (x: number) => number, Y: (y: number) => number, scale: number, reduced: boolean, ring = true) {
  for (const e of events) {
    const cls = hitClassOf(e), age = now - e.at;
    if (!cls || age < 0 || age >= SPARK_MS) continue;
    const k = age / SPARK_MS, feel = HIT_FEEL[cls], heavy = cls === "heavy" || cls === "break";
    const x = X(e.hit!.x), y = Y(e.hit!.y), inner = scale * .12, outer = scale * (heavy ? .9 : .55) * (reduced ? .8 : .45 + .55 * k);
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = HIT_COLORS[cls]; ctx.lineCap = "round"; ctx.lineWidth = Math.max(2, scale * (heavy ? .09 : .06));
    ctx.beginPath();
    for (let i = 0; i < feel.sparks; i++) {
      // Fixed directions per event: the star does not flicker between frames.
      const a = (i / feel.sparks + (e.seq % 7) * .037) * Math.PI * 2, r = outer * (i % 2 ? .65 : 1);
      ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.stroke();
    if (cls === "parry" && ring) { ctx.lineWidth = Math.max(2, scale * .05); ctx.beginPath(); ctx.arc(x, y, outer * .7, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
}

/** Sound of a contact for this device: the hit fighter hears its own fail tone; the others hear the class. */
export function hitSound(e: MatchEvent, viewer: string): Sfx | undefined {
  const cls = hitClassOf(e);
  if (!cls) return undefined;
  const mine = e.ids[0] === viewer, involved = mine || e.hit!.by === viewer;
  switch (cls) {
    case "light": case "medium": return mine ? "fail" : "hit";
    case "heavy": return mine ? "fail" : "boom";
    case "block": case "parry": return involved ? "bounce" : undefined;
    case "break": return "fail";
  }
}

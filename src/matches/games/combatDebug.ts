import type { Box, Circle, CombatDebug } from "../../../shared/matches/combat/training";

/**
 * Developer overlay of both fighting games (training view): body boxes, active hit circles, the last
 * contact and a small panel with move, phase and window per fighter, the own queue, stick direction and
 * step. All values come from the rules' own functions (`fightDebug`, `kombatDebug`) at the snapshot's
 * time; the figures may be up to one step ahead between snapshots.
 */
export interface DebugView { X(x: number): number; Y(y: number): number; s: number }
/** The last contact stays visible this long (ms of simulation time). */
const LAST_MS = 1500;

export function drawCombatDebug(ctx: CanvasRenderingContext2D, d: CombatDebug, v: DebugView, panel: { x: number; y: number; names: Record<string, string>; dir: string }) {
  ctx.save();
  ctx.lineWidth = 2;
  for (const f of d.fighters) {
    const { body } = f;
    ctx.setLineDash(f.inv ? [5, 4] : []);
    ctx.strokeStyle = f.guard ? "#57e4cb" : "#9fd7ff";
    ctx.strokeRect(v.X(body.x0), v.Y(body.y1), (body.x1 - body.x0) * v.s, (body.y1 - body.y0) * v.s);
    ctx.setLineDash([]);
    for (const c of f.hits) {
      ctx.fillStyle = "#ff3b5c55"; ctx.strokeStyle = "#ff3b5c";
      ctx.beginPath(); ctx.arc(v.X(c.x), v.Y(c.y), c.r * v.s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  const last = d.last && d.time - d.last.at < LAST_MS ? d.last : undefined;
  if (last) {
    ctx.strokeStyle = "#ffe44e"; ctx.lineWidth = 3;
    if (last.hit) { ctx.beginPath(); ctx.arc(v.X(last.hit.x), v.Y(last.hit.y), last.hit.r * v.s, 0, Math.PI * 2); ctx.stroke(); }
    const b = last.body;
    ctx.strokeRect(v.X(b.x0), v.Y(b.y1), (b.x1 - b.x0) * v.s, (b.y1 - b.y0) * v.s);
  }
  const lines = combatDebugLines(d, panel.names, panel.dir);
  ctx.font = "600 11px ui-monospace, Menlo, monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  const width = Math.max(...lines.map(l => ctx.measureText(l).width)) + 12;
  ctx.fillStyle = "#120a22d9"; ctx.beginPath(); ctx.roundRect(panel.x, panel.y, width, lines.length * 15 + 8, 8); ctx.fill();
  ctx.fillStyle = "#fff9ed";
  lines.forEach((line, i) => ctx.fillText(line, panel.x + 6, panel.y + 5 + i * 15));
  ctx.restore();
}

/** One shape of Unity's hit view: a body box or a hit circle, flat for Unity's `JsonUtility`. */
export interface UnityHitBox { fighter?: string; x0: number; y0: number; x1: number; y1: number; kind: "body" | "guard" | "inv" | "last" }
export interface UnityHitCircle { fighter?: string; x: number; y: number; r: number; kind: "hit" | "last" }

/**
 * The same shapes for the Unity rendering of the training (bridge message "debug"): Unity draws
 * them in front of its figures and computes nothing itself. A box is "guard" while the fighter guards,
 * otherwise "inv" while invulnerable; the last contact stays as long as in the web overlay.
 */
export function unityHitView(d: CombatDebug) {
  const boxes: UnityHitBox[] = [], circles: UnityHitCircle[] = [];
  const box = (b: Box, kind: UnityHitBox["kind"], fighter?: string) => boxes.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind, fighter });
  const circle = (c: Circle, kind: UnityHitCircle["kind"], fighter?: string) => circles.push({ x: c.x, y: c.y, r: c.r, kind, fighter });
  for (const f of d.fighters) {
    box(f.body, f.guard ? "guard" : f.inv ? "inv" : "body", f.id);
    for (const c of f.hits) circle(c, "hit", f.id);
  }
  const last = d.last && d.time - d.last.at < LAST_MS ? d.last : undefined;
  if (last) { box(last.body, "last"); if (last.hit) circle(last.hit, "last"); }
  return { type: "debug", boxes, circles };
}

/**
 * Text of the panel: one line per fighter, then queue, stick direction, last contact and step. The
 * training view also shows it above the Unity rendering, which draws the fighters itself.
 */
export function combatDebugLines(d: CombatDebug, names: Record<string, string>, dir: string) {
  const name = (id: string) => (names[id] ?? id).slice(0, 10);
  const lines = d.fighters.map(f => `${name(f.id)}: ${f.act || "frei"}${f.act ? ` ${Math.round(f.t)} ms` : ""}${f.phase ? ` · ${f.phase}` : ""}${f.window ? ` [${f.window[0]}–${f.window[1]})` : ""}${f.guard ? ` · Deckung ${f.guard}` : ""}${f.inv ? " · unverwundbar" : ""}`);
  lines.push(`Warteschlange: ${d.queue.length ? d.queue.join(", ") : "leer"} · Richtung: ${dir}`);
  if (d.last) lines.push(`Letzter Kontakt: ${name(d.last.by)} → ${name(d.last.o)}, ${d.last.act || "Geschoss"}, ${d.last.outcome}${d.last.dmg ? ` ${d.last.dmg}` : ""} (vor ${Math.round(d.time - d.last.at)} ms)`);
  lines.push(`Schritt ${Math.round(d.time / 50)} · ${(d.time / 1000).toFixed(2)} s · Takt 50 ms`);
  return lines;
}

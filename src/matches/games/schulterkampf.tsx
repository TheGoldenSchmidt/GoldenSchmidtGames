import { useState } from "react";
import { chargedMove, FIGHT_COMBOS, FIGHT_SPECIALS, fightDebug, isGuard, stickDir, ITEM_NAMES, MOVE_NAMES, MOVES, schulterkampf, schulterkampfVoll, SHOTS, SK, type Brawler, type FightGame, type FightState, type ItemKind } from "../../../shared/matches/schulterkampf";
import type { CharacterId } from "../../../shared/characters";
import { FACTION_INFO, figureFaction, type Faction } from "../../../shared/matches/goldenKombat";
import { drawCombatDebug } from "./combatDebug";
import { drawHitSparks, fightCombo, hitSound } from "./hitFeedback";
import type { MatchState } from "../../../shared/matches/types";
import { ActionButton } from "../controls";
import { FightControlSettings, FightControlsFrame } from "../fightPad";
import { lerp, playerColor, type MatchClient, type MatchControlsProps, type MatchFrame } from "../client";

/**
 * Super Schulterkampf in the web view (fallback when Unity does not load): the arena from
 * the side on a canvas, damage and lives of everyone on top, controls for landscape.
 */
export const ITEM_ICON: Record<ItemKind, string> = { sword: "🗡", blaster: "🔫", wand: "🪄", bomb: "💣", potion: "🧪" };
const VIEW = { x0: -12.5, x1: 12.5, y0: -4.6, y1: 10.8 };
/** Light of a faction, as in Golden Kombat: gold, violet shadow, embers. */
const FACTION_LIGHT: Record<Faction, string> = { garde: "#fff9ed", schatten: "#a98bff", flammen: "#ff8a2a" };
/** Through the shadow or the flame: the fighter is out of sight between two puffs (invulnerable dash or rise). */
export const vanished = (me: Brawler, now: number) => {
  const def = me.act ? MOVES[me.act] : undefined, t = now - me.actAt;
  return !!def?.inv && !!(def.dash || def.rise) && t >= def.inv[0] && t < def.inv[1];
};
const inPlay = (me: Brawler) => me.outAt < 0 && me.respawnAt < 0;

/** Colour of a damage number: white at 0 %, through yellow to deep red at 150 %. */
export function damageColor(dmg: number) {
  const k = Math.min(1, dmg / 150);
  const r = 255, gch = Math.round(255 - 200 * k), b = Math.round(255 - 255 * Math.min(1, k * 2));
  return `rgb(${r},${gch},${b})`;
}

/** The Schattenkette: links from the hand to the sickle at its end. */
function drawChain(ctx: CanvasRenderingContext2D, x: number, y: number, reach: number, scale: number) {
  const links = Math.max(1, Math.round(Math.abs(reach) / (scale * .22)));
  ctx.strokeStyle = "#c9b8ff"; ctx.lineWidth = Math.max(1.5, scale * .06);
  for (let i = 0; i < links; i++) { ctx.beginPath(); ctx.ellipse(x + reach * (i + .5) / links, y, scale * .13, scale * (i % 2 ? .05 : .09), 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = "#f2ecff"; ctx.lineWidth = Math.max(2, scale * .11);
  const side = Math.sign(reach); ctx.beginPath(); ctx.arc(x + reach, y, scale * .26, side > 0 ? -1.9 : Math.PI + 1.9, side > 0 ? 1.1 : Math.PI - 1.1, side < 0); ctx.stroke();
}

function render(ctx: CanvasRenderingContext2D, f: MatchFrame, fighters?: (scale: number, center: number, floor: number) => void) {
  const s = f.cur, g = s.game as FightGame, prev = f.prev.game as FightGame, { w, h } = f, top = f.top;
  const scale = Math.min(w / (VIEW.x1 - VIEW.x0), (h - top) / (VIEW.y1 - VIEW.y0));
  const midY = (VIEW.y0 + VIEW.y1) / 2, cx = w / 2, cy = top + (h - top) / 2;
  const X = (x: number) => cx + x * scale, Y = (y: number) => cy - (y - midY) * scale;
  // Sky, sun and sea.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#5fb7e8"); sky.addColorStop(.62, "#bfe7f2"); sky.addColorStop(.63, "#2a7fb8"); sky.addColorStop(1, "#174b7a");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fff4c2"; ctx.beginPath(); ctx.arc(X(8), Y(8.5), scale * 1.4, 0, Math.PI * 2); ctx.fill();
  const sea = Y(-3.4);
  ctx.fillStyle = "#2a7fb8"; ctx.fillRect(0, sea, w, h - sea);
  ctx.strokeStyle = "#ffffff55"; ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const y = sea + 8 + i * 14, o = ((f.t / 40) + i * 37) % 60; ctx.beginPath(); for (let x = -60 + o; x < w; x += 60) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 15, y - 5, x + 30, y); } ctx.stroke(); }
  // Main stage: rock island with a grass top.
  const st = SK.stage;
  ctx.fillStyle = "#7a5a3e";
  ctx.beginPath(); ctx.moveTo(X(st.x0), Y(st.top)); ctx.lineTo(X(st.x1), Y(st.top)); ctx.lineTo(X(st.x1 - .6), Y(st.bottom)); ctx.quadraticCurveTo(X(0), Y(st.bottom - 2.2), X(st.x0 + .6), Y(st.bottom)); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#5b4330"; for (let i = 0; i < 7; i++) { ctx.fillRect(X(st.x0 + 1 + i * 2.1), Y(-1 - (i % 3) * .6), scale * .9, scale * .35); }
  ctx.fillStyle = "#67b94b"; ctx.fillRect(X(st.x0), Y(st.top), (st.x1 - st.x0) * scale, scale * .35);
  ctx.fillStyle = "#8fd468"; ctx.fillRect(X(st.x0), Y(st.top), (st.x1 - st.x0) * scale, scale * .1);
  // Thin platforms: wooden planks.
  for (const pl of SK.platforms) {
    ctx.fillStyle = "#b98a52"; ctx.fillRect(X(pl.x0), Y(pl.y), (pl.x1 - pl.x0) * scale, scale * .28);
    ctx.fillStyle = "#8a6238"; for (let x = pl.x0 + .6; x < pl.x1; x += .9) ctx.fillRect(X(x), Y(pl.y), 2, scale * .28);
  }
  // Items lying or falling.
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const item of g.items) {
    const before = prev.items?.find(i => i.id === item.id), y = before ? lerp(before.y, item.y, f.alpha) : item.y;
    ctx.fillStyle = "#fff4c288"; ctx.beginPath(); ctx.arc(X(item.x), Y(y + .35), scale * .45 + Math.sin(f.t / 200) * 2, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${Math.round(scale * .7)}px system-ui`; ctx.fillText(ITEM_ICON[item.kind], X(item.x), Y(y + .35));
  }
  // Projectiles.
  for (const shot of g.shots) {
    const before = prev.shots?.find(x => x.id === shot.id), x = before ? lerp(before.x, shot.x, f.alpha) : shot.x, y = before ? lerp(before.y, shot.y, f.alpha) : shot.y;
    if (shot.kind === "bullet") { ctx.strokeStyle = "#ffe44e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x - Math.sign(shot.vx) * .5), Y(y)); ctx.stroke(); }
    else if (shot.kind === "glut" || shot.kind === "walze") {
      const size = SHOTS[shot.kind].r * scale, back = Math.sign(shot.vx) * size;
      ctx.fillStyle = "#ff4a1c88"; ctx.beginPath(); ctx.ellipse(X(x) - back * .8, Y(y), size * 1.5, size * .7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff8a2a"; ctx.beginPath(); ctx.arc(X(x), Y(y), size, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffe44e"; ctx.beginPath(); ctx.arc(X(x) + back * .15, Y(y), size * .55, 0, Math.PI * 2); ctx.fill();
    }
    else if (shot.kind === "fireball") { ctx.fillStyle = "#ff8a2a"; ctx.beginPath(); ctx.arc(X(x), Y(y), SHOTS.fireball.r * scale, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#ffe44e"; ctx.beginPath(); ctx.arc(X(x), Y(y), SHOTS.fireball.r * scale * .5, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.font = `${Math.round(scale * .6)}px system-ui`; ctx.fillText(shot.kind === "bomb" ? "💣" : ITEM_ICON[shot.item || "sword"], X(x), Y(y)); }
  }
  // Fighters.
  fighters?.(scale, X(0), Y(0));
  const players = s.players.filter(p => g.players[p.id]);
  for (const p of players) {
    const me = g.players[p.id], before = prev.players?.[p.id];
    if (!inPlay(me)) continue;
    const jump = !before || Math.hypot(before.x - me.x, before.y - me.y) > 3;
    const x = jump ? me.x : lerp(before.x, me.x, f.alpha), y = jump ? me.y : lerp(before.y, me.y, f.alpha);
    const color = playerColor(p.style), blink = f.simTime < me.invUntil && Math.floor(f.t / 90) % 2 === 0;
    const gone = vanished(me, f.simTime);
    if (gone) {
      ctx.fillStyle = `${FACTION_LIGHT[me.faction]}66`;
      for (const [dx, dy, r] of [[-.3, .5, .42], [.25, .9, .5], [-.1, 1.4, .36]]) { ctx.beginPath(); ctx.arc(X(x + dx), Y(y + dy), scale * r, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = gone ? .15 : blink ? .45 : 1;
    if (!fighters) {
      const bw = SK.halfW * 2 * scale, bh = SK.height * scale * (me.act === "roll" || me.act === "down" || me.act === "blockLow" || me.act === "getup" ? .6 : 1);
      ctx.fillStyle = color; ctx.strokeStyle = p.id === f.viewer ? "#ffe44e" : "#24133f"; ctx.lineWidth = p.id === f.viewer ? 3 : 2;
      ctx.beginPath(); ctx.roundRect(X(x) - bw / 2, Y(y) - bh, bw, bh * .72, bw / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(X(x), Y(y) - bh * .82, bw * .48, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#24133f"; ctx.beginPath(); ctx.arc(X(x + me.face * .14), Y(y) - bh * .84, Math.max(2, bw * .09), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = p.id === f.viewer ? "#ffe44e" : color;
      ctx.strokeStyle = "#24133f"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(X(x), Y(y), scale * .39, scale * .09, 0, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
    if (me.weapon) { ctx.font = `${Math.round(scale * .5)}px system-ui`; ctx.fillText(ITEM_ICON[me.weapon], X(x + me.face * .55), Y(y + 1)); }
    // Active hit: a swoosh where the move strikes; charge and block glow.
    const def = me.act ? MOVES[me.act] : undefined, t = f.simTime - me.actAt;
    if (me.act === "sKette" && t >= 100 && t < 420) drawChain(ctx, X(x + me.face * .4), Y(y + 1.15), me.face * scale * 3 * (t < 210 ? (t - 100) / 110 : (420 - t) / 210), scale);
    else for (const box of def?.hits ?? []) if (t >= box.from && t < box.to) {
      const light = FACTION_LIGHT[me.faction];
      if (me.faction !== "garde") { ctx.fillStyle = `${light}33`; ctx.beginPath(); ctx.arc(X(x + me.face * box.x), Y(y + box.y), box.r * scale, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = `${light}cc`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(x + me.face * box.x), Y(y + box.y), box.r * scale, 0, Math.PI * 2); ctx.stroke();
    }
    if (me.act === "charge") { const k = Math.min(1, t / SK.chargeMax); ctx.strokeStyle = "#ff86c8"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(X(x), Y(y + .9), scale * (.6 + k * .5), 0, Math.PI * 2 * Math.max(.05, k)); ctx.stroke(); }
    if (isGuard(me.act) || (me.act === "parry" && t < 160)) { ctx.fillStyle = `rgba(87,228,203,${.2 + .3 * me.shield / SK.shieldMax})`; ctx.beginPath(); ctx.arc(X(x), Y(y + (me.act === "blockLow" ? .54 : 1.22)), scale * .73, 0, Math.PI * 2); ctx.fill(); }
    if (me.act === "broken") { ctx.font = `${Math.round(scale * .5)}px system-ui`; ctx.fillText("💫", X(x), Y(y + 2.1)); }
    ctx.globalAlpha = 1;
    // Damage above the head.
    ctx.font = `900 ${Math.max(11, Math.round(scale * .42))}px system-ui`; ctx.lineWidth = 3; ctx.strokeStyle = "#24133f";
    const label = `${Math.round(me.dmg)}%`; ctx.strokeText(label, X(x), Y(y + SK.height + .45)); ctx.fillStyle = damageColor(me.dmg); ctx.fillText(label, X(x), Y(y + SK.height + .45));
    // Off-screen: keep the marker below the cards and above the thumb controls.
    const sx = X(x), sy = Y(y + 1);
    if (sx < 0 || sx > w || sy < top || sy > h) {
      const ex = Math.max(20, Math.min(w - 20, sx)), ey = Math.max(top + 64, Math.min(h * (sx < 0 || sx > w ? .48 : .7), sy));
      ctx.fillStyle = "#24133f"; ctx.beginPath(); ctx.arc(ex, ey, 16, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = color; ctx.stroke();
      ctx.fillStyle = "#fff9ed"; ctx.font = "900 10px system-ui"; ctx.fillText(label, ex, ey);
    }
  }
  // Contacts: sparks at the contact point in the class colour (K06).
  drawHitSparks(ctx, s.events, f.simTime, X, Y, scale, f.reduced);
  // Damage cards for everyone along the top.
  const cardW = Math.min(96, (w - 16) / Math.max(1, players.length));
  players.forEach((p, i) => {
    const me = g.players[p.id], x0 = w / 2 - cardW * players.length / 2 + i * cardW + 4, y0 = top + 4;
    ctx.fillStyle = "#24133fd1"; ctx.beginPath(); ctx.roundRect(x0, y0, cardW - 8, 40, 10); ctx.fill();
    ctx.fillStyle = playerColor(p.style); ctx.fillRect(x0 + 6, y0 + 6, 6, 28);
    ctx.textAlign = "left"; ctx.font = "900 17px system-ui"; ctx.fillStyle = me.outAt >= 0 ? "#fff9ed66" : damageColor(me.dmg);
    ctx.fillText(me.outAt >= 0 ? "raus" : `${Math.round(me.dmg)}%`, x0 + 18, y0 + 16);
    ctx.font = "700 10px system-ui"; ctx.fillStyle = "#fff9ed"; ctx.fillText(`${(f.names[p.id] ?? "").slice(0, 9)} ${"●".repeat(Math.max(0, me.lives))}`, x0 + 18, y0 + 31);
    ctx.textAlign = "center";
  });
  if (f.debug) drawCombatDebug(ctx, fightDebug(s as FightState, f.viewer), { X, Y, s: scale },
    { x: 8, y: top + 52, names: f.names, dir: ["neutral", "seitlich", "oben", "unten"][stickDir(f.input.x, f.input.y)] });
  if (g.endAt >= 0) {
    ctx.font = `400 ${Math.round(scale * 1.6)}px "Lilita One", system-ui`; ctx.lineWidth = 6; ctx.strokeStyle = "#24133f"; ctx.fillStyle = "#ffe44e";
    ctx.strokeText("Spiel!", w / 2, cy); ctx.fillText("Spiel!", w / 2, cy);
  }
}

/**
 * Landscape controls: joystick or direction keys at the left edge, the thumb arc in the lower right
 * corner (Angriff in the corner; Sprung, Spezial and Block around it; Aufheben/Werfen on the right edge).
 */
function FightControls({ io, view, viewer, active }: MatchControlsProps) {
  const g = view.game as FightGame, me = g.players[viewer];
  const off = !active || !me || me.outAt >= 0 || me.respawnAt >= 0;
  const nearItem = !!me && !me.weapon && g.items.some(item => Math.hypot(item.x - me.x, item.y - me.y - .4) <= SK.pickRange);
  return <FightControlsFrame disabled={off} onMove={(x, y) => io.set({ x, y }, true)}>
    <ActionButton className="fight-slot--main" icon={me?.weapon ? ITEM_ICON[me.weapon] : "👊"} label={me?.weapon === "blaster" ? `Schuss ${me.ammo}` : "Angriff"} disabled={off} onPress={() => io.press("a")} />
    <ActionButton className="fight-slot--left" icon="⤒" label="Sprung" tone="cyan" disabled={off} onPress={() => io.command(1)} />
    <ActionButton className="fight-slot--diag" icon="💥" label="Spezial" tone="pink" disabled={off}
      charge={me?.act === "charge" ? Math.min(1, (view.time - me.actAt) / SK.chargeMax) : 1}
      onPress={() => { io.set({ hb: true }); io.press("b"); }} onRelease={() => io.set({ hb: false }, true)} />
    <ActionButton className="fight-slot--up" icon="🛡" label="Block" tone="cyan" disabled={off} onPress={() => io.command(2)} />
    <ActionButton className="fight-slot--edge-up" icon={me?.weapon ? "↗" : "✋"} label={me?.weapon ? "Werfen" : "Aufheben"} tone="cyan" disabled={off || (!me?.weapon && !nearItem)} onPress={() => io.command(3)} />
  </FightControlsFrame>;
}

function status(view: MatchState, viewer: string) {
  const g = view.game as FightGame, me = g.players[viewer];
  const limit = (view.id === "schulterkampfvoll" ? schulterkampfVoll : schulterkampf).meta.seconds - 2, left = Math.max(0, Math.ceil(limit - view.time / 1000));
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  if (!me) return `Zuschauen · ${clock}`;
  if (me.outAt >= 0) return "Ausgeschieden – schau den anderen zu";
  if (me.respawnAt >= 0) return `K.o.! Gleich geht's weiter · noch ${me.lives} Leben`;
  if (me.act === "charge") {
    const input = view.players.find(p => p.id === viewer)?.input;
    const dir = input ? stickDir(input.x, input.y) : 0;
    const power = Math.min(1, (view.time - me.actAt) / SK.chargeMax);
    const left = dir === 1 && input ? input.x < 0 : me.face < 0;
    const move = chargedMove(me, dir, power), where = !move || MOVES[move].dash ? (left ? "Links · " : "Rechts · ") : MOVES[move].rise ? "Oben · " : MOVES[move].fall ? "Unten · " : "";
    const name = move ? where + MOVE_NAMES[move] : "In der Luft schon verbraucht";
    return `${name} · ${Math.round(power * 100)} %`;
  }
  const hits = fightCombo(view.events, viewer, view.time);
  if (hits) return `${hits}er-Kombo · ${clock}`;
  return `${me.lives} Leben · ${Math.round(me.dmg)} %${me.weapon ? ` · ${ITEM_NAMES[me.weapon]}${me.weapon === "blaster" ? ` ${me.ammo}/${me.mags}` : ""}` : ""} · ${clock}`;
}

function FightSettings({ characterId }: { characterId?: CharacterId }) {
  const faction = figureFaction(characterId) ?? "garde";
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="is-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Kombos</button>
    {open && <section className="fight-combos" aria-label={`Kombos und Spezials: ${FACTION_INFO[faction].name}`}>
      <p><strong>{FACTION_INFO[faction].name}</strong>Deine Figur bestimmt deine Angriffe.</p>
      {FIGHT_COMBOS[faction].map(row => <p key={row.name}><strong>{row.name}</strong>{row.input}</p>)}
      {FIGHT_SPECIALS[faction].map(row => <p key={row.name}><strong>{row.name}</strong>{row.input}</p>)}
    </section>}
    <FightControlSettings compact />
  </>;
}

export const schulterkampfClient: MatchClient = {
  render,
  world: () => import("./fightWorld").then(m => m.fightWorld(render)),
  fullBleed: true,
  backdrop: "#5fb7e8",
  unit: "K.o.",
  quiet: ["hit", "bighit", "block", "spawn", "boom", "airjump", "ledge", "shot", "spell", "throw", "reload"],
  Controls: FightControls,
  Settings: FightSettings,
  status,
  sound(event, viewer) {
    if (event.hit) return hitSound(event, viewer);
    if (event.kind === "hit") return "punch";
    if (event.kind === "bighit") return "smash";
    if (event.kind === "out" || event.kind === "lost") return event.ids[0] === viewer ? "fail" : "boom";
    if (event.kind === "boom") return "boom";
    if (event.kind === "break") return "shatter";
    if (event.kind === "pickup" || event.kind === "heal" || event.kind === "reload") return event.ids.includes(viewer) ? "power" : undefined;
    if (event.kind === "shot" || event.kind === "spell" || event.kind === "throw") return event.ids.includes(viewer) ? "shot" : undefined;
    if (event.kind === "win") return event.ids.includes(viewer) ? "win" : "score";
    return undefined;
  }
};

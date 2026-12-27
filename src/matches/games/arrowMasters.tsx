import { useEffect, useRef, useState } from "react";
import { AM, aimTimeOf, arrowsOf, clearnessAt, shoot, shootsIn, sightPitch, WEATHERS, windAt, type ArrowGame } from "../../../shared/matches/arrowMasters";
import { hash } from "../../../shared/matches/types";
import { pacedFrames } from "../../pacedFrames";
import { playerColor, type MatchClient, type MatchControlsProps, type MatchFrame } from "../client";
import { playSfx, prepareSfx } from "../sfx";
import { BANK, drawOf, FACE, flightPoint, lightning, MOODS, paintFace, PINS, poseOf, roundKey, shownAim, shownArrows, SIGHT_MID, sightFocal, watches, WIDE, type BowLocal } from "./archeryView";

/** Canvas fallback without WebGL: the same camera, flight and weather as the 3D world, drawn flat. */
function render(ctx: CanvasRenderingContext2D, f: MatchFrame) {
  const g = f.cur.game as ArrowGame, c = g.conditions, { w, h } = f, local = f.local as BowLocal, mood = MOODS[c.weather], pose = poseOf({ ...f, local }, w, h);
  const cosY = Math.cos(pose.yaw), sinY = Math.sin(pose.yaw), cosP = Math.cos(pose.pitch), sinP = Math.sin(pose.pitch);
  /** Point in metres → screen and size of one metre there; undefined behind the camera. */
  const at = (x: number, y: number, z: number) => {
    const dx = x - pose.x, dy = y - pose.y, dz = z - pose.z, side = dx * cosY - dz * sinY, ahead = dx * sinY + dz * cosY, depth = ahead * cosP + dy * sinP, up = dy * cosP - ahead * sinP;
    return depth < .3 ? undefined : { x: w / 2 + side / depth * pose.focal, y: h / 2 - up / depth * pose.focal, s: pose.focal / depth };
  };
  const horizon = h / 2 + Math.tan(pose.pitch) * pose.focal, ground = -AM.eyeHeight, flash = lightning(c, f.simTime, f.reduced);
  const sky = ctx.createLinearGradient(0, horizon - h * .8, 0, horizon); sky.addColorStop(0, mood.sky); sky.addColorStop(1, mood.horizon);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = mood.leaves;
  for (let i = -9; i <= 9; i++) { const p = at(i * 13, ground, 130 + (i * 7 % 5) * 6); if (p) { ctx.beginPath(); ctx.ellipse(p.x, p.y, 9 * p.s, (6 + (i * i) % 4) * p.s, 0, Math.PI, 0); ctx.fill(); } }
  ctx.fillStyle = mood.ground; ctx.fillRect(0, horizon, w, Math.max(0, h - horizon));
  // The mown lane with a crossbar every ten metres, so the distance can be seen.
  const lane = (z0: number, z1: number, half: number) => { const a = at(-half, ground, z0), b = at(half, ground, z0), d = at(half, ground, z1), e = at(-half, ground, z1); if (!a || !b || !d || !e) return; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.fill(); };
  for (let z = Math.max(0, Math.ceil(pose.z / 5) * 5); z < c.distance + BANK; z += 5) { ctx.fillStyle = (z / 5) % 2 ? mood.lane : mood.ground; lane(Math.max(pose.z + 1, z), z + 5, 3); }
  const bank = at(0, ground, c.distance + BANK); if (bank) { ctx.fillStyle = mood.bank; ctx.beginPath(); ctx.ellipse(bank.x, bank.y, 7 * bank.s, 3.4 * bank.s, 0, Math.PI, 0); ctx.fill(); }
  const face = at(0, 0, c.distance), foot = at(0, ground, c.distance);
  if (face && foot) {
    ctx.strokeStyle = "#6d4526"; ctx.lineWidth = Math.max(1.5, .09 * face.s);
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(face.x, face.y - 1.1 * face.s); ctx.lineTo(foot.x + side * .8 * foot.s, foot.y); ctx.stroke(); }
    ctx.save(); ctx.translate(face.x, face.y); ctx.scale(Math.cos(pose.yaw), 1);
    ctx.fillStyle = "#d9b566"; ctx.beginPath(); ctx.arc(0, 0, 1.03 * face.s, 0, Math.PI * 2); ctx.fill();
    paintFace(ctx, AM.radius * face.s); ctx.restore();
    // Pennants beside the target show the wind.
    const wind = windAt(c, f.simTime), lift = Math.min(1, Math.abs(wind) / 5), s = face.s;
    for (const side of [-1.7, 1.7]) {
      const x = face.x + side * s, top = face.y - 1.5 * s;
      ctx.strokeStyle = "#e9dcc0"; ctx.lineWidth = Math.max(1, .05 * s); ctx.beginPath(); ctx.moveTo(x, foot.y); ctx.lineTo(x, top); ctx.stroke();
      ctx.fillStyle = "#e0453c"; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + Math.sign(wind || 1) * lift * 1.3 * s, top + (.25 + (1 - lift) * 1.1) * s); ctx.lineTo(x, top + .5 * s); ctx.fill();
    }
  }
  const blur = 1 - clearnessAt(c, f.simTime) * (1 - pose.watch) - pose.watch;
  if (c.weather === "fog") { ctx.globalAlpha = Math.min(.96, .15 + blur * .85); ctx.fillStyle = mood.horizon; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  for (const a of shownArrows(g, f.viewer, local, f.simTime, f.t)) {
    const p = flightPoint(a, c), tip = at(p.x, p.y, p.z), speed = Math.hypot(p.vx, p.vy, p.vz), tail = at(p.x - p.vx / speed * .8, p.y - p.vy / speed * .8, p.z - p.vz / speed * .8);
    if (!tip || !tail) continue;
    ctx.strokeStyle = "#3b2a1a"; ctx.lineWidth = Math.max(1.5, .022 * tip.s); ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tail.x, tail.y); ctx.stroke();
    ctx.fillStyle = playerColor(f.cur.players.find(q => q.id === a.owner)?.style ?? 0); ctx.strokeStyle = "#fff9ed"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(tail.x, tail.y, Math.max(2.5, .05 * tail.s), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if ((c.weather === "rain" || c.weather === "storm" || c.weather === "snow") && !f.reduced) {
    const snow = c.weather === "snow", wind = windAt(c, f.simTime), t = f.t / 1000;
    ctx.strokeStyle = "#dcebf5"; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = snow ? .85 : .4; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const v = snow ? 60 + i % 5 * 14 : 700 + i % 7 * 60, y = (i * 97 + t * v) % (h + 40) - 20, x = ((i * 61 + t * wind * (snow ? 14 : 40)) % (w + 40) + w + 40) % (w + 40) - 20;
      if (snow) ctx.fillRect(x, y, 3, 3); else { ctx.moveTo(x, y); ctx.lineTo(x - wind * 1.2, y - 16); }
    }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (flash) { ctx.globalAlpha = flash * .45; ctx.fillStyle = "#eef2ff"; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  // The own bow: a stave left of the sight and the string back to the hand.
  const draw = drawOf(local, f.t), low = (1 - (local.zoom ?? 0)) * h * .22 + pose.watch * h;
  if (low < h * .9) {
    const x = w / 2 - Math.min(w * .27, 120), mid = h * .55 + low, half = h * .36, hand = { x: w / 2 + 6, y: h * .86 + low - draw * 14 };
    ctx.lineCap = "round"; ctx.strokeStyle = "#6b3f22"; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(x + 26 + draw * 12, mid - half); ctx.quadraticCurveTo(x - 34, mid, x + 26 + draw * 12, mid + half); ctx.stroke();
    ctx.strokeStyle = "#fff9ed"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 26 + draw * 12, mid - half);
    if (draw) ctx.lineTo(hand.x, hand.y);
    ctx.lineTo(x + 26 + draw * 12, mid + half); ctx.stroke(); ctx.lineCap = "butt";
  }
}

/** The target as the archer sees it through a spotting scope: own hits of the round, misses at the rim. `close`: the camera stands at the target, only the points remain. */
function Scope({ g, viewer, color, landed, close }: { g: ArrowGame; viewer: string; color: string; landed: number; close: boolean }) {
  const own = g.arrows.filter(a => a.owner === viewer).slice(0, landed), R = AM.radius;
  return <div className={`bow-scope${close ? " is-close" : ""}`} role="img" aria-label={own.length ? `Deine Treffer: ${own.map(a => a.points).join(", ")}` : "Noch kein Treffer"}>
    <svg viewBox="-1.12 -1.12 2.24 2.24" aria-hidden="true">
      {FACE.map(([fill], i) => <circle key={fill} r={R * (1 - i / 5)} fill={fill} />)}
      {Array.from({ length: AM.rings }, (_, i) => <circle key={i} r={R * (1 - i / AM.rings)} fill="none" stroke={i === 2 || i === 3 ? "#f7f4ea" : "#24133f"} strokeWidth=".012" />)}
      {own.map((a, i) => {
        const r = Math.hypot(a.x, a.y), k = r > 1 ? 1 / r : 1, last = i === own.length - 1;
        return a.points ? <circle key={i} cx={a.x} cy={-a.y} r={last ? .1 : .07} fill={color} stroke={last ? "#ffffff" : "#24133f"} strokeWidth=".04" />
          : <path key={i} d="M.12 0L-.08 -.1V.1Z" fill={color} stroke="#ffffff" strokeWidth=".03" transform={`translate(${a.x * k} ${-a.y * k}) rotate(${Math.atan2(-a.y, a.x) * 180 / Math.PI})`} />;
      })}
    </svg>
    <ol aria-hidden="true">{Array.from({ length: arrowsOf(g) }, (_, i) => <li key={i} className={own[i] ? own[i].points >= 9 ? "is-gold" : "is-shot" : ""}>{own[i] ? own[i].points : ""}</li>)}</ol>
  </div>;
}

/** Hits of everyone after a round, best first; in the shoot-off the distance from the centre. */
function RoundBoard({ g, viewer, players, names }: { g: ArrowGame; viewer: string; players: MatchControlsProps["view"]["players"]; names: Record<string, string> }) {
  const rows = players.filter(p => shootsIn(g, p.id)).map(p => {
    const arrows = g.arrows.filter(a => a.owner === p.id);
    return { p, arrows, sum: arrows.reduce((n, a) => n + a.points, 0), off: arrows[0] ? Math.hypot(arrows[0].x, arrows[0].y) : Infinity };
  }).sort((a, b) => g.tiebreak ? a.off - b.off : b.sum - a.sum);
  return <div className="bow-board" role="status">
    <h3>{g.tiebreak ? "Stechen" : `Durchgang ${g.round}`}<small>{g.conditions.distance} m · {WEATHERS[g.conditions.weather].name}</small></h3>
    <ol>{rows.map(({ p, arrows, sum, off }) => <li key={p.id} className={p.id === viewer ? "is-you" : ""} style={{ ["--player" as string]: playerColor(p.style) }}>
      <i aria-hidden="true" /><span>{names[p.id] ?? "?"}</span>
      {g.tiebreak ? <b>{arrows.length ? off < 10 ? `${Math.round(off * 100)} cm` : "daneben" : "kein Schuss"}</b> : <><small>{arrows.map(a => a.points).join("  ") || "kein Schuss"}</small><b>+{sum}</b></>}
    </li>)}</ol>
  </div>;
}

function Controls({ io, view, viewer, active, names = {} }: MatchControlsProps) {
  const g = view.game as ArrowGame, me = g.archers[viewer], own = view.players.find(p => p.id === viewer), local = io.local as BowLocal;
  const left = me && shootsIn(g, viewer) ? arrowsOf(g) - me.shots : 0, can = active && g.phase === "aim" && left > 0 && view.time - g.phaseStart < aimTimeOf(g);
  const area = useRef<HTMLDivElement>(null), sight = useRef<HTMLDivElement>(null), gauge = useRef<HTMLDivElement>(null);
  const finger = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const [height, setHeight] = useState(0), [hint, setHint] = useState("");
  const live = useRef({ g, can, active, shots: me?.shots ?? 0, time: view.time, at: 0 });
  if (live.current.time !== view.time || !live.current.at) live.current.at = performance.now();
  live.current = { ...live.current, g, can, active, shots: me?.shots ?? 0, time: view.time };
  const focal = sightFocal(height || 800), now = performance.now();
  const simTime = (t: number) => live.current.time + Math.min(250, t - live.current.at);

  // A new round starts with the sight somewhere beside the target, never where the last arrow flew.
  const key = roundKey(g);
  if (local.aimRound !== key) {
    const side = hash(`${key}:${g.conditions.distance}:${g.conditions.wind}`) % 2 ? 1 : -1;
    Object.assign(local, { aimRound: key, yaw: side * .024, pitch: .035, drawAt: 0, reloadAt: 0 } satisfies BowLocal);
  }
  const drop = () => { finger.current = undefined; if (!local.drawAt) return; local.drawAt = 0; io.set({ ha: false }, true); };
  // The time ran out (the room looses a drawn bow itself), the menu opened or the page went to the background.
  useEffect(() => { if (!can) { finger.current = undefined; local.drawAt = 0; } }, [can]);
  useEffect(() => {
    const away = () => drop();
    window.addEventListener("blur", away); document.addEventListener("visibilitychange", away);
    return () => { window.removeEventListener("blur", away); document.removeEventListener("visibilitychange", away); };
  }, []);
  useEffect(() => {
    const element = area.current!;
    const measure = () => setHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure); observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Sight, draw and wind follow every frame without rendering React again.
  useEffect(() => {
    const frames = pacedFrames(), reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now();
    const tick = () => {
      const t = performance.now(), dt = Math.min(100, t - last), { g: game, can: may } = live.current; last = t;
      const drawing = !!local.drawAt && t >= local.drawAt, follow = local.shotRound === roundKey(game) && t - local.shotAt! < local.shotMs! + 500, goal = drawing || (follow && game.phase === "aim") ? 1 : 0;
      local.zoom = reduced ? goal : Math.max(0, Math.min(1, (local.zoom ?? 0) + (goal ? dt / 260 : -dt / 340)));
      if (local.drawAt && may) { const [yaw, pitch] = shownAim(local, game.conditions, simTime(t), t); Object.assign(io.input, { ax: yaw / AM.aimRange, ay: pitch / AM.aimRange }); }
      if (sight.current) {
        const s = sight.current.style, draw = drawOf(local, t);
        s.setProperty("--zoom", (WIDE ** (1 - local.zoom)).toFixed(4)); s.opacity = String(local.zoom * (local.watch ? Math.max(0, 1 - local.watch * 3) : 1)); s.setProperty("--draw", draw.toFixed(3));
        sight.current.classList.toggle("is-full", draw >= 1);
      }
      if (gauge.current) {
        const wind = windAt(game.conditions, Math.max(0, simTime(t))), strength = Math.abs(wind);
        gauge.current.style.setProperty("--wind", String(Math.sign(wind) * (.3 + Math.min(1, strength / 10) * .7)));
        const text = strength < .3 ? "windstill" : `${strength.toFixed(1).replace(".", ",")} m/s`, label = gauge.current.lastElementChild!;
        if (label.textContent !== text) label.textContent = text;
        gauge.current.classList.toggle("is-calm", strength < .3);
      }
      frames.request(tick);
    };
    frames.request(tick);
    return () => frames.cancel();
  }, []);

  const release = (shot: boolean) => {
    if (!finger.current) return;
    finger.current = undefined;
    const t = performance.now(), draw = drawOf(local, t);
    if (!local.drawAt || !live.current.can || !shot) { drop(); return; }
    if (draw < AM.minDraw) { setHint("Länger halten, bis der Bogen gespannt ist"); drop(); return; }
    // What the sight shows is what flies; the room computes the flight, this device only shows it at once.
    const c = g.conditions, [yaw, pitch] = shownAim(local, c, simTime(t), t), wind = windAt(c, simTime(t)), power = Math.round(draw * 100);
    const flight = shoot(c, yaw, pitch, power / 100, wind);
    Object.assign(local, { drawAt: 0, reloadAt: t + AM.reloadMs + 80, shotAt: t, shotRound: key, shotNo: live.current.shots, shotX: flight.x, shotY: flight.y, shotMs: flight.flightMs, shotWind: wind, shotPoints: flight.points } satisfies BowLocal);
    setHint("");
    io.set({ ax: yaw / AM.aimRange, ay: pitch / AM.aimRange, ha: false });
    io.command(power); playSfx("swing");
  };
  // Own arrows that have reached the target on this device.
  const landed = g.arrows.filter(a => a.owner === viewer).filter((a, i) => local.shotRound === key && local.shotNo === i ? now >= local.shotAt! + local.shotMs! : a.landed).length;
  const middle = Math.min(...PINS.map(d => Math.abs(d - g.conditions.distance))), near = PINS.filter(d => Math.abs(d - g.conditions.distance) === middle), weather = WEATHERS[g.conditions.weather];
  const others = view.players.filter(p => p.id !== viewer && !p.gone && shootsIn(g, p.id) && g.archers[p.id].shots < arrowsOf(g));
  return <>
    <div ref={area} className="bow-area" role="group" aria-label="Bogen spannen und zielen"
      onPointerDown={event => {
        prepareSfx();
        if (finger.current || !can) return;
        finger.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId);
        local.drawAt = Math.max(performance.now(), local.reloadAt ?? 0); setHint("");
        io.set({ ax: (local.yaw ?? 0) / AM.aimRange, ay: (local.pitch ?? 0) / AM.aimRange, ha: true }, true);
      }}
      onPointerMove={event => {
        const f = finger.current;
        if (!f || f.id !== event.pointerId) return;
        // Slow fingers aim finely, quick ones turn further.
        const dx = event.clientX - f.x, dy = event.clientY - f.y, gain = (.5 + Math.min(.9, Math.hypot(dx, dy) / 16)) / focal;
        f.x = event.clientX; f.y = event.clientY;
        const yaw = (local.yaw ?? 0) + dx * gain, pitch = (local.pitch ?? 0) - dy * gain, k = Math.min(1, AM.aimRange * .93 / Math.hypot(yaw, pitch));
        local.yaw = yaw * k; local.pitch = pitch * k;
      }}
      onPointerUp={event => { if (finger.current?.id === event.pointerId) release(true); }}
      onPointerCancel={event => { if (finger.current?.id === event.pointerId) release(false); }}
      onLostPointerCapture={event => { if (finger.current?.id === event.pointerId) release(false); }} />
    <div ref={sight} className="bow-sight" aria-hidden="true" style={{ ["--half" as string]: `${Math.round(focal * (sightPitch(70) - SIGHT_MID)) + 26}px` }}>
      <svg><rect className="bow-sight__frame" x="3" y="3" rx="27" /><rect className="bow-sight__draw" x="3" y="3" rx="27" pathLength={1} /></svg>
      {PINS.map(d => <span key={d} className={near.includes(d) ? "is-near" : ""} style={{ top: `calc(50% + ${(focal * Math.tan(sightPitch(d) - SIGHT_MID)).toFixed(1)}px)` }}><i /><b>{d}</b></span>)}
    </div>
    {g.phase === "aim" && <div className="bow-info">
      <p><strong>{g.conditions.distance} m</strong><span>{weather.name}</span></p>
      <div ref={gauge} className="bow-wind"><svg viewBox="-24 -8 48 16" aria-hidden="true"><path d="M-22 -2.5H8V-8L23 0L8 8V2.5H-22Z" /></svg><span>windstill</span></div>
    </div>}
    {g.phase === "aim" && me && shootsIn(g, viewer) && <Scope g={g} viewer={viewer} color={playerColor(own?.style ?? 0)} landed={landed} close={watches(g, viewer, view.time)} />}
    {g.phase === "announce" && <div className="bow-card" role="status"><span>{g.tiebreak ? "Stechen: ein Pfeil, der nähere an der Mitte gewinnt" : `Durchgang ${g.round} von ${AM.rounds}`}</span><strong>{g.conditions.distance} Meter</strong><b>{weather.name}</b>{!g.tiebreak && <p>{weather.hint}</p>}</div>}
    {g.phase === "aim" && (can
      ? (hint || (g.round === 1 && !g.tiebreak && me.shots === 0)) && <p className="bow-hint">{hint || `${near.length > 1 ? `Punkt zwischen ${near.join(" und ")}` : `Marke ${near[0]}`} auf die Mitte legen: halten, ziehen, loslassen`}</p>
      : active && others.length > 0 && (landed >= arrowsOf(g) || !shootsIn(g, viewer)) && <p className="bow-hint">{others.length === 1 ? `${names[others[0].id] ?? "Eine Person"} zielt noch` : `${others.length} zielen noch`}</p>)}
    {g.phase === "result" && <RoundBoard g={g} viewer={viewer} players={view.players} names={names} />}
  </>;
}

export const arrowMastersClient: MatchClient = {
  backdrop: "#cfeaf6", fullBleed: true,
  world: () => import("../../three/archeryWorld").then(m => m.createArcheryWorld),
  render,
  Controls,
  status(view, viewer) {
    const g = view.game as ArrowGame, title = g.tiebreak ? "Stechen" : `Durchgang ${g.round}/${AM.rounds}`;
    if (g.phase !== "aim") return title;
    const time = Math.max(0, Math.ceil((aimTimeOf(g) - (view.time - g.phaseStart)) / 1000));
    return !shootsIn(g, viewer) ? `${title} · du schaust zu` : `${title} · ${time} s`;
  },
  sound(event, viewer) {
    if (event.kind === "land") return event.text.startsWith("10") || event.text.startsWith("9") ? "score" : "bump";
    if (event.kind === "lost") return event.ids[0] === viewer ? "bounce" : undefined;
    if (event.kind === "aim") return "go";
    if (event.kind === "reveal") return "gong";
    return undefined;
  }
};

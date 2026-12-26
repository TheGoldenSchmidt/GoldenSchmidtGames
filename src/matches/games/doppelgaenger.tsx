import { DG, STALLS, targetOf, type DoppelFigure, type DoppelGame } from "../../../shared/matches/doppelgaenger";
import { clamp, wrapAngle } from "../../../shared/matches/geometry";
import { ActionButton, Stick } from "../controls";
import { lerp, playerColor, type MatchClient, type MatchControlsProps, type MatchFrame } from "../client";
import { PROP_CELL, PROPS, SHEET } from "./doppelSheet";

/**
 * Doppelgänger on the canvas: a market square seen from above at an angle, always whole and still. Every phone
 * draws the same picture; only the ring under the own figure and the mark of its target belong to one device.
 */

/** Space for stick and button below the square (px) and for the heads of the back row (field units). */
const CONTROLS = 136, HEADROOM = 1.3;
interface Square { s: number; k: number; ox: number; oy: number }
/** The whole square always fits: full width first, then a flatter angle, then a smaller scale. */
function squareOf(w: number, h: number): Square {
  const room = Math.max(120, h - CONTROLS), s = Math.min((w - 10) / DG.w, room / (DG.h * .6 + HEADROOM + .3)), k = clamp((room / s - HEADROOM - .3) / DG.h, .6, .92);
  return { s, k, ox: (w - DG.w * s) / 2, oy: (room - (DG.h * k + HEADROOM + .3) * s) / 2 + HEADROOM * s };
}

/* Pictures: loaded with the first frame, simple bodies stand in until then. */
let sheets: { figures: HTMLImageElement; market: HTMLImageElement } | undefined;
function pictures() {
  const load = (href: string) => { const image = new Image(); image.src = href; return image; };
  return sheets ??= { figures: load(new URL("../../assets/doppelgaenger/figuren.webp", import.meta.url).href), market: load(new URL("../../assets/doppelgaenger/markt.webp", import.meta.url).href) };
}
const usable = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;

/* ---------- Ground ---------- */

const PAVING = ["#c99a7d", "#c39275", "#cfa286", "#bd8b6f"], JOINT = "#a9775f", KERB = "#ecd3b4";
const vary = (i: number) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
let ground: { key: string; canvas: HTMLCanvasElement } | undefined;
/** Paving, arcade and kerb never change: painted once per screen size. */
function groundOf(w: number, h: number, dpr: number, q: Square) {
  const key = `${w}x${h}x${dpr}`;
  if (ground?.key === key) return ground.canvas;
  const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
  const ctx = canvas.getContext("2d")!, { s, k, ox, oy } = q; ctx.scale(dpr, dpr);
  const Y = (y: number) => oy + y * k * s, X = (x: number) => ox + x * s;
  ctx.fillStyle = JOINT; ctx.fillRect(0, 0, w, h);
  // Bricks in running bond, over the kerb and down behind the controls.
  const rowH = .8, brick = 1.35, rows = Math.ceil((h - oy) / (rowH * k * s)) + 1;
  for (let row = 0; row < rows; row++) for (let col = -2; col < DG.w / brick + 2; col++) {
    const x = (col + (row % 2 ? .5 : 0)) * brick; ctx.fillStyle = PAVING[Math.floor(vary(row * 37 + col) * PAVING.length)];
    ctx.beginPath(); ctx.roundRect(X(x) + .7, Y(row * rowH) + .7, brick * s - 1.4, rowH * k * s - 1.4, 2); ctx.fill();
  }
  // Light rings of stone around the fountain lead the eye to the middle.
  const f = STALLS.find(r => r.kind === "fountain")!;
  ctx.strokeStyle = "#ecd3b4aa"; ctx.lineWidth = .3 * s;
  ctx.beginPath(); ctx.ellipse(X((f.x0 + f.x1) / 2), Y((f.y0 + f.y1) / 2), 2.35 * s, 2.35 * s * k, 0, 0, Math.PI * 2); ctx.stroke();
  // Arcade behind the square.
  ctx.fillStyle = "#5d3f66"; ctx.fillRect(0, 0, w, oy);
  ctx.fillStyle = "#3c2850";
  for (let x = -1; x < DG.w + 1; x += 2) { const left = X(x) + .3 * s, wide = 1.4 * s, top = Math.max(4, oy - 1.5 * s); ctx.beginPath(); ctx.moveTo(left, oy); ctx.lineTo(left, top + wide / 2); ctx.arc(left + wide / 2, top + wide / 2, wide / 2, Math.PI, 0); ctx.lineTo(left + wide, oy); ctx.fill(); }
  ctx.fillStyle = "#1c1a2e40"; ctx.fillRect(0, oy, w, .35 * k * s);
  // Below the kerb the square falls into shade: stick and button stand out there.
  const low = Y(DG.h), shade = ctx.createLinearGradient(0, low, 0, low + .9 * s);
  shade.addColorStop(0, "#3c285099"); shade.addColorStop(1, "#2c1d3fe6"); ctx.fillStyle = shade; ctx.fillRect(0, low, w, h - low);
  ctx.strokeStyle = KERB; ctx.lineWidth = Math.max(3, .16 * s); ctx.strokeRect(X(0) - 1, oy, DG.w * s + 2, DG.h * k * s);
  for (const r of STALLS) {
    ctx.fillStyle = "#1c1a2e40"; ctx.beginPath();
    if (r.kind === "fountain") ctx.ellipse(X((r.x0 + r.x1) / 2) + .12 * s, Y((r.y0 + r.y1) / 2) + .1 * s, (r.x1 - r.x0) / 2 * 1.12 * s, (r.y1 - r.y0) / 2 * 1.2 * k * s, 0, 0, Math.PI * 2);
    else ctx.roundRect(X(r.x0) - .05 * s, Y(r.y0) + .1 * s, (r.x1 - r.x0 + .25) * s, (r.y1 - r.y0 + .1) * k * s, 5);
    ctx.fill();
  }
  ground = { key, canvas };
  return canvas;
}

/* ---------- Figures ---------- */

/** How each figure walks on this screen: distance for its steps, direction with a little inertia. All alike. */
interface Stride { x: number; y: number; way: number; dir: number }
/** Drawing memory of one round; rules never see it. */
let memory: { round: number; strides: Stride[]; coins: Map<number, { x: number; y: number }>; pops: { x: number; y: number; at: number }[] } = { round: -1, strides: [], coins: new Map(), pops: [] };
const STEP_WAY = 2, QUARTER = Math.PI / 4;
function strideOf(i: number, x: number, y: number, a: number) {
  const m = memory.strides[i] ??= { x, y, way: i * .37, dir: Math.round(a / QUARTER) & 7 };
  const moved = Math.hypot(x - m.x, y - m.y); m.way += moved < 1.5 ? moved : 0; m.x = x; m.y = y;
  // A new row only once the figure clearly turned: no flicker between two directions.
  if (Math.abs(wrapAngle(a - m.dir * QUARTER)) > QUARTER * .68) m.dir = Math.round(a / QUARTER) & 7;
  return m;
}
function pictureOf(f: DoppelFigure, stride: Stride, now: number, struckAt: number | undefined) {
  if (f.state) {
    const age = now - f.at, left = f.state === 1 ? DG.downMs - age : Infinity, { from } = SHEET.fall;
    return Math.min(age, left) < 110 ? from : Math.min(age, left) < 240 ? from + 1 : from + 2;
  }
  if (struckAt !== undefined && now - struckAt < 420) return SHEET.strike.from + (now - struckAt < 80 ? 0 : now - struckAt < 280 ? 1 : 2);
  return f.go ? SHEET.walk.from + Math.floor(stride.way / STEP_WAY * SHEET.walk.count) % SHEET.walk.count : SHEET.stand;
}
function drawFigure(ctx: CanvasRenderingContext2D, q: Square, x: number, y: number, dir: number, picture: number) {
  const px = q.ox + x * q.s, py = q.oy + y * q.k * q.s, size = SHEET.span * q.s, image = pictures().figures;
  ctx.fillStyle = "#1c1a2e4d"; ctx.beginPath(); ctx.ellipse(px, py, .46 * q.s, .34 * q.s * q.k, 0, 0, Math.PI * 2); ctx.fill();
  if (usable(image)) { ctx.drawImage(image, picture * SHEET.cell, dir * SHEET.cell, SHEET.cell, SHEET.cell, px - size / 2, py - SHEET.foot * size, size, size); return; }
  ctx.fillStyle = "#1f7a5f"; ctx.strokeStyle = "#1c1a2e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(px - .35 * q.s, py - 1.3 * q.s, .7 * q.s, 1.35 * q.s, .35 * q.s); ctx.fill(); ctx.stroke();
}
function drawStall(ctx: CanvasRenderingContext2D, q: Square, index: number) {
  const r = STALLS[index], image = pictures().market, cell = r.kind === "stall" ? r.tone : PROPS.kinds.indexOf(r.kind);
  const px = q.ox + (r.x0 + r.x1) / 2 * q.s, py = q.oy + (r.y0 + r.y1) / 2 * q.k * q.s, size = PROPS.span * q.s, tall = size * clamp(q.k / Math.SQRT1_2, .85, 1.25);
  if (usable(image)) { ctx.drawImage(image, cell * PROP_CELL, 0, PROP_CELL, PROP_CELL, px - size / 2, py - PROPS.foot * tall, size, tall); return; }
  ctx.fillStyle = "#8a5cc0"; ctx.fillRect(q.ox + r.x0 * q.s, q.oy + r.y0 * q.k * q.s - .4 * q.s, (r.x1 - r.x0) * q.s, (r.y1 - r.y0) * q.k * q.s + .4 * q.s);
}
function drawCoin(ctx: CanvasRenderingContext2D, q: Square, x: number, y: number) {
  const px = q.ox + x * q.s, py = q.oy + y * q.k * q.s, r = .36 * q.s;
  ctx.fillStyle = "#1c1a2e55"; ctx.beginPath(); ctx.ellipse(px + 1, py + r * .55, r, r * .5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8f4f14"; ctx.beginPath(); ctx.ellipse(px, py + r * .2, r, r * .86, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd777"; ctx.strokeStyle = "#5a2f12"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(px, py, r, r * .86, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#d98a2b"; ctx.lineWidth = Math.max(1.2, r * .2); ctx.beginPath(); ctx.ellipse(px, py, r * .58, r * .48, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#fffdf0"; ctx.beginPath(); ctx.ellipse(px - r * .4, py - r * .38, r * .2, r * .13, -.6, 0, Math.PI * 2); ctx.fill();
}
interface Box { x: number; y: number; w: number; h: number }
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Name tags of the reveal: above the person, or wherever they cover neither another tag nor another person. */
function drawTags(ctx: CanvasRenderingContext2D, tags: { body: Box; name: string; color: string }[], w: number, h: number) {
  ctx.font = "800 13px 'Trebuchet MS', sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  const placed: Box[] = [], tall = 22;
  for (const { body, name: full, color } of tags) {
    let name = full; while (name.length > 2 && ctx.measureText(name).width > 104) name = `${name.replace(/…$/, "").slice(0, -1)}…`;
    const wide = ctx.measureText(name).width + 26, mid = body.x + (body.w - wide) / 2, up = body.y - tall - 2, down = body.y + body.h + 2, side = body.y + (body.h - tall) / 2;
    const spots = [[mid, up], [mid, down], [body.x + body.w + 2, side], [body.x - wide - 2, side], [body.x + body.w * .6, up], [body.x + body.w * .4 - wide, up], [body.x + body.w * .6, down], [body.x + body.w * .4 - wide, down]];
    let best: Box | undefined, least = Infinity;
    spots.forEach(([x, y], i) => {
      const box = { x: clamp(x, 4, w - wide - 4), y: clamp(y, 3, h - tall - 3), w: wide, h: tall };
      const cost = i * 12 + placed.reduce((sum, o) => sum + overlap(box, o) * 6, 0) + tags.reduce((sum, o) => sum + overlap(box, o.body), 0);
      if (cost < least) { least = cost; best = box; }
    });
    const { x, y } = best!; placed.push(best!);
    ctx.fillStyle = "#1c1a2ef2"; ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(x, y, wide, tall, 11); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + 12, y + 11, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff9ed"; ctx.fillText(name, x + 21, y + 11.5);
  }
}

function render(ctx: CanvasRenderingContext2D, f: MatchFrame) {
  const g = f.cur.game as DoppelGame, before = f.prev.game as DoppelGame, q = squareOf(f.w, f.h), now = f.simTime;
  if (memory.round !== g.round) memory = { round: g.round, strides: [], coins: new Map(), pops: [] };
  const X = (x: number) => q.ox + x * q.s, Y = (y: number) => q.oy + y * q.k * q.s;
  ctx.drawImage(groundOf(f.w, f.h, ctx.getTransform().a || 1, q), 0, 0, f.w, f.h);

  const me = g.people[f.viewer], mine = me && !me.out && !me.left ? me.figure : -1, playing = g.phase === "play" && !f.cur.done;
  const at = g.figures.map((o, i) => { const b = before.round === g.round ? before.figures[i] : undefined; return b ? { x: lerp(b.x, o.x, f.alpha), y: lerp(b.y, o.y, f.alpha) } : { x: o.x, y: o.y }; });

  for (const c of g.coins) memory.coins.set(c.id, c);
  for (const [id, c] of memory.coins) if (!g.coins.some(o => o.id === id)) { memory.coins.delete(id); memory.pops.push({ x: c.x, y: c.y, at: f.t }); }
  for (const c of g.coins) drawCoin(ctx, q, c.x, c.y);

  // Own device only: a quiet ring under the own figure, and the mark of the one it would unmask.
  if (playing && mine >= 0 && !g.figures[mine].state) {
    const into = DG.roundMs - (g.until - now), wide = f.reduced ? 1 : 1 + 2.4 * (1 - clamp(into / 700, 0, 1)) ** 2, { x, y } = at[mine];
    for (const [style, width] of [["#1c1a2e99", 4], ["#fff3b0", 2]] as const) { ctx.strokeStyle = style; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(X(x), Y(y), .6 * wide * q.s, .5 * wide * q.s * q.k, 0, 0, Math.PI * 2); ctx.stroke(); }
    const target = now >= me.readyAt && now >= me.stunUntil ? targetOf(g.figures, mine) : -1;
    if (target >= 0) {
      const t = at[target], rx = .74 * q.s, ry = .62 * q.s * q.k; ctx.lineCap = "round";
      for (const [style, width] of [["#1c1a2e", 6], ["#ff86c8", 3]] as const) { ctx.strokeStyle = style; ctx.lineWidth = width; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), rx, ry, 0, i * Math.PI / 2 + .35, i * Math.PI / 2 + 1.22); ctx.stroke(); } }
      ctx.lineCap = "butt";
    }
  }

  // Back to front: figures and stalls together.
  const struck = new Map(g.blows.map(b => [b.by, b.at])), people = new Set(g.result?.map(r => r.figure) ?? []);
  const figure = (i: number) => { const o = g.figures[i], stride = strideOf(i, at[i].x, at[i].y, o.a); drawFigure(ctx, q, at[i].x, at[i].y, stride.dir, pictureOf(o, stride, now, struck.get(i))); };
  const order = [...at.map((p, i) => ({ y: p.y, draw: () => {
    if (people.has(i)) return;
    // Unmasked people leave the square; the reveal brings them back.
    const o = g.figures[i], fade = o.state === 2 ? 1 - clamp((now - o.at - DG.downMs) / (f.reduced ? 1 : 500), 0, 1) : 1;
    if (fade <= 0) return;
    ctx.globalAlpha = fade; figure(i); ctx.globalAlpha = 1;
  } })), ...STALLS.map((r, i) => ({ y: r.y1, draw: () => drawStall(ctx, q, i) }))].sort((a, b) => a.y - b.y);
  for (const item of order) item.draw();

  // First moments of a round: this one is you.
  if (playing && mine >= 0 && DG.roundMs - (g.until - now) < 2200) {
    const x = X(at[mine].x), y = Y(at[mine].y) - 1.62 * q.s;
    ctx.fillStyle = "#fff3b0"; ctx.strokeStyle = "#1c1a2e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 8, y - 9); ctx.lineTo(x + 8, y - 9); ctx.lineTo(x, y + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // A strike is there for everyone to see.
  for (const b of g.blows) {
    const age = now - b.at; if (age < 0 || age > 380 || g.phase !== "play") continue;
    const p = f.reduced ? .6 : age / 380, { x, y } = at[b.to], cy = Y(y) - .75 * q.s; ctx.lineCap = "round"; ctx.globalAlpha = f.reduced ? 1 : 1 - p * p;
    for (const [style, width] of [["#1c1a2e", 6], [b.person ? "#ffe44e" : "#fff9ed", 3]] as const) { ctx.strokeStyle = style; ctx.lineWidth = width; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2, r0 = (.5 + p * .6) * q.s, r1 = r0 + (.45 - p * .2) * q.s; ctx.beginPath(); ctx.moveTo(X(x) + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(X(x) + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke(); } }
    ctx.globalAlpha = 1; ctx.lineCap = "butt";
  }
  memory.pops = memory.pops.filter(p => f.t - p.at < 320);
  if (!f.reduced) for (const p of memory.pops) { const k = (f.t - p.at) / 320; ctx.globalAlpha = 1 - k; ctx.strokeStyle = "#fff3b0"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(X(p.x), Y(p.y), (.4 + k * .6) * q.s, (.35 + k * .5) * q.s * q.k, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }

  // The reveal: dusk falls over the crowd, only the people stay in the light.
  if (g.result) {
    const p = f.reduced ? 1 : clamp((now - (g.until - DG.revealMs)) / 450, 0, 1), low = Y(DG.h);
    ctx.fillStyle = `rgba(28,18,46,${.7 * p})`; ctx.fillRect(0, 0, f.w, low);
    const shown = g.result.filter(r => r.figure >= 0).sort((a, b) => at[a.figure].y - at[b.figure].y);
    const color = (id: string) => playerColor(f.cur.players.find(o => o.id === id)?.style ?? 0);
    for (const r of shown) {
      const { x, y } = at[r.figure], light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.7 * q.s);
      light.addColorStop(0, "#fff3c8cc"); light.addColorStop(.55, "#fff3c866"); light.addColorStop(1, "#fff3c800");
      ctx.save(); ctx.globalAlpha = p; ctx.translate(X(x), Y(y)); ctx.scale(1, q.k); ctx.fillStyle = light; ctx.fillRect(-2 * q.s, -2 * q.s, 4 * q.s, 4 * q.s);
      ctx.strokeStyle = color(r.id); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, 0, .75 * q.s, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    for (const r of shown) figure(r.figure);
    const body = (r: { figure: number; out: boolean }): Box => { const x = X(at[r.figure].x), y = Y(at[r.figure].y), half = (r.out ? 1.05 : .6) * q.s, over = (r.out ? .95 : 1.6) * q.s; return { x: x - half, y: y - over, w: half * 2, h: over + .45 * q.s }; };
    // The table may reach into the square on short phones: tags stay above it.
    ctx.globalAlpha = p; drawTags(ctx, shown.map(r => ({ body: body(r), name: f.names[r.id] ?? "?", color: color(r.id) })), f.w, Math.min(low, f.h - 44 - g.result.length * 23)); ctx.globalAlpha = 1;
  }
}

/* ---------- Controls ---------- */

const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
/** Who was who, in numbers that add up to the points of the round. */
function Reveal({ view, names }: Pick<MatchControlsProps, "view" | "names">) {
  const g = view.game as DoppelGame;
  return <table className="doppel-reveal"><caption>Auflösung Runde {g.round} von {DG.rounds}</caption>
    <thead><tr><th scope="col">Name</th><th scope="col">Münzen</th><th scope="col">Schläge</th><th scope="col">Bonus</th><th scope="col">Punkte</th></tr></thead>
    <tbody>{g.result!.map(r => <tr key={r.id} style={{ ["--player" as string]: playerColor(view.players.find(p => p.id === r.id)?.style ?? 0) }}>
      <th scope="row"><i aria-hidden="true" /><span>{names?.[r.id] ?? "?"}</span></th>
      <td>{r.kept}{r.kept !== r.coins && <small> von {r.coins}</small>}</td><td>{signed(r.catches * DG.catchPoints + r.misses * DG.missPoints)}</td><td>{r.out || r.left ? <small>{r.out ? "enttarnt" : "gegangen"}</small> : signed(r.bonus)}</td><td><b>{signed(r.points)}</b></td>
    </tr>)}</tbody></table>;
}
function DoppelControls({ io, view, viewer, active, names }: MatchControlsProps) {
  const g = view.game as DoppelGame, me = g.people[viewer];
  if (g.result) return <Reveal view={view} names={names} />;
  if (!me) return null;
  if (me.out) return <p className="doppel-note" role="status"><b>Du bist enttarnt</b><span>Ab jetzt nur zuschauen, bitte nichts verraten.</span></p>;
  const cooling = Math.max(0, me.readyAt - view.time), target = active && !cooling && view.time >= me.stunUntil ? targetOf(g.figures, me.figure) : -1;
  return <>
    <Stick disabled={!active} onMove={(x, y) => io.set({ x, y }, true)} />
    <p className={`doppel-purse ${me.coins >= DG.bonusCoins ? "is-full" : ""}`}><b>{me.coins} {me.coins === 1 ? "Münze" : "Münzen"}</b><span>{me.coins >= DG.bonusCoins ? `+${DG.bonus}, wenn dich keiner erkennt` : `Bonus ab ${DG.bonusCoins}`}</span></p>
    {/* The marked figure goes with the tap: the room strikes exactly that one. */}
    <ActionButton icon="◎" label="Enttarnen" tone="pink" className={target < 0 ? "is-idle" : ""} disabled={!active} charge={cooling ? 1 - cooling / DG.cooldownMs : 1} onPress={() => { if (target >= 0) io.command(target); }} />
  </>;
}

export const doppelgaengerClient: MatchClient = {
  backdrop: "#5d3f66",
  render,
  Controls: DoppelControls,
  status(view, viewer) {
    const g = view.game as DoppelGame, round = `Runde ${g.round}/${DG.rounds}`;
    if (g.phase === "reveal") { const own = g.result?.find(r => r.id === viewer); return own ? `Auflösung · ${signed(own.points)} für dich` : `${round} · Auflösung`; }
    return `${round} · ${Math.max(0, Math.ceil((g.until - view.time) / 1000))} s · ${g.open} unerkannt`;
  },
  // The same sound on every phone at the same time: people sit next to each other.
  sound(event) {
    return ({ coin: "tap", caught: "gong", decoy: "slap", reveal: "score", round: "go" } as const)[event.kind as "coin"];
  }
};

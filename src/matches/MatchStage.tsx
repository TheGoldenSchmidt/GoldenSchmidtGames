import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PartyGame, PartyUnityReport } from "../../shared/party";
import { MATCH_MODULES, matchStandings, type MatchId } from "../../shared/matches/framework";
import { NEUTRAL_MATCH_INPUT, type MatchInput, type MatchState } from "../../shared/matches/types";
import { MATCH_CLIENTS } from "./registry";
import { kombatPackets } from "./kombatPackets";
import { kombatPredict } from "./kombatPredict";
import { onFightControls, usesKombatV2 } from "./fightControls";
import { playerColor, type MatchIO, type MatchWorld } from "./client";
import { browserTimers, createPacer, keepReliable, releaseCommands, type Pacer } from "./controlSend";
import { preloadFigures } from "../figures/catalog";
import { playSfx, prepareSfx, setSoundEnabled, soundEnabled, unlockSound, vibrate } from "./sfx";
import { measureEnabled, MeasurePanel } from "./MeasurePanel";
import { hasUnityMatch, isUnityHost, unityStage } from "../unityMatch";
import { useLiveClock } from "../lib/steadyClock";
import { webglAvailable } from "../lib/webgl";
import { pacedFrames } from "../pacedFrames";

/**
 * `menu`: actions for the HUD menu (give up, leave or end a practice round); `doneActions`:
 * buttons on the result overlay; `note`: a small tag next to the title (duel, practice round).
 */
export interface MatchUi { menu?: ReactNode; doneActions?: ReactNode; note?: string }
interface Props extends MatchUi {
  game: PartyGame; id: string; now: number; control: (input: MatchInput, reliable: boolean) => void; busy?: boolean;
  /** Developer overlay of the fighting games (training view only). */
  debug?: boolean;
  /** Shown above the Unity rendering only (the training view's data panel); the web views draw their own overlay. */
  unityOverlay?: ReactNode;
  /** Something small along the lower edge, over the web view as over Unity (input display of the fight training). */
  strip?: ReactNode;
  /** "Unity · Host rechnet": reports of this device's Unity simulation to the room. */
  unityReport?: (report: PartyUnityReport) => void;
}

/**
 * Shared stage for all match games: canvas with interpolation, HUD,
 * countdown, touch controls and input sending. Game rules stay in `shared/`.
 */
export function MatchStage({ game, id, now, control, busy = false, menu, doneActions, note, unityReport, debug = false, unityOverlay, strip }: Props) {
  const match = game.mini!.match!, matchId = match.id as MatchId, meta = MATCH_MODULES[matchId].meta, client = MATCH_CLIENTS[matchId];
  // A view may use another rules module (Tank Trouble in 3rd person = Turmsicht rules); the title stays the minigame's.
  const title = (MATCH_MODULES as Record<string, { meta: { name: string } } | undefined>)[game.mini!.id]?.meta.name ?? meta.name;
  const own = match.players.find(p => p.id === id);
  const startAt = game.mini!.startAt;
  const active = game.phase === "mini-play" && now >= startAt && !busy && !match.done && !game.pausedAt && !!own && !own.gone;
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = useRef<HTMLCanvasElement>(null);
  const snapshots = useRef<{ prev: MatchState; cur: MatchState; at: number; echo: number }>({ prev: match, cur: match, at: performance.now(), echo: game.serverTime ?? Date.now() });
  const input = useRef<MatchInput>({ ...NEUTRAL_MATCH_INPUT, ca: own?.usedA ?? 0, cb: own?.usedB ?? 0, cn: own?.usedN ?? 0 });
  // Commands that wait until the room has confirmed the earlier ones (a packet carries only one command value).
  const [duel] = useState(() => usesKombatV2(match) ? kombatPackets() : null);
  // The web view runs Golden Kombat ahead of the room; the local training has no delay to bridge.
  const [ahead] = useState(() => duel && own && !(match.game as { training?: unknown }).training ? kombatPredict(id) : null);
  const usedA = useRef(0);
  usedA.current = own?.usedA ?? 0;
  const held = useRef<number[]>([]), confirmed = useRef(own?.usedN ?? 0);
  const local = useRef<Record<string, number>>({});
  const activeRef = useRef(active), controlRef = useRef(control);
  const lastEvent = useRef(match.eventSeq);
  // Test mode only: arrival times of snapshots for the measurement panel.
  const [measuring] = useState(measureEnabled), arrivals = useRef<number[]>([]);
  const [feedback, setFeedback] = useState({ text: "", key: 0, good: true });
  const [sound, setSound] = useState(soundEnabled());
  activeRef.current = active; controlRef.current = control;

  // Keep the latest two snapshots for interpolation; ignore stale ones. A re-render with the same
  // simulation time (a new projection object) keeps the clock: resetting it made fast objects jump back.
  if (match !== snapshots.current.cur && match.time === snapshots.current.cur.time) snapshots.current = { ...snapshots.current, cur: match };
  else if (match !== snapshots.current.cur && match.time > snapshots.current.cur.time) {
    snapshots.current = { prev: snapshots.current.cur, cur: match, at: performance.now(), echo: game.serverTime ?? Date.now() };
    if (measuring) { arrivals.current.push(snapshots.current.at); if (arrivals.current.length > 200) arrivals.current.shift(); }
  }
  // A reloaded device continues its tap counters from the authority's state.
  if (own) { input.current.ca = Math.max(input.current.ca, own.usedA); input.current.cb = Math.max(input.current.cb, own.usedB); input.current.cn = Math.max(input.current.cn, own.usedN); confirmed.current = own.usedN; }

  // One pacer per mounted stage, so taps and the periodic packet share the 30-ms gap.
  const pacer = useRef<Pacer<[boolean]>>(undefined);
  pacer.current ??= createPacer<[boolean]>(browserTimers, () => activeRef.current, reliable => {
    const snap = snapshots.current;
    const outgoing = duel?.take(input.current, usedA.current, confirmed.current);
    controlRef.current({ ...(outgoing?.packet ?? input.current), echo: snap.echo, held: Math.min(60000, Math.round(performance.now() - snap.at)) }, reliable || !!outgoing?.pressed);
    if (outgoing?.more) pacer.current!.send(true);
  }, false, keepReliable);
  const io = useMemo<MatchIO>(() => {
    const send = pacer.current!.send;
    // Unity brings its own sounds; the bank of the web view is only fetched where it is heard.
    const wake = () => unityUiRef.current ? unlockSound() : prepareSfx();
    const tap = (command?: number) => { const now = performance.now(), aim = duel!.tap(input.current, command, now); ahead?.tap(input.current, aim, command, now); };
    return {
      get input() { return input.current; },
      local: local.current,
      set(values, now = false) { Object.assign(input.current, values); duel?.track(input.current); ahead?.stick(input.current, performance.now()); if (now) send(false); },
      press(kind) {
        wake();
        if (!activeRef.current) return;
        if (duel && kind === "a") tap();
        else if (kind === "a") input.current.ca++;
        else input.current.cb++;
        send(true);
      },
      command(value) {
        wake();
        if (!activeRef.current) return;
        if (duel) { tap(value); send(true); return; }
        held.current.push(value);
        if (releaseCommands(input.current, held.current, confirmed.current)) send(true);
      }
    };
  }, []);

  useEffect(() => {
    // Periodic packets keep held inputs alive (they expire after 400 ms) and refresh the round-trip estimate.
    const timer = window.setInterval(() => pacer.current!.send(false), 100);
    return () => { window.clearInterval(timer); pacer.current!.cancel(); };
  }, [io]);
  // The room confirmed commands: a held one of another value may follow now.
  useEffect(() => { if (duel?.waiting() || releaseCommands(input.current, held.current, confirmed.current)) pacer.current!.send(true); }, [own?.usedN, duel]);
  useEffect(() => { if (!active) { duel?.clear(); ahead?.clear(input.current, performance.now()); input.current = { ...input.current, x: 0, y: 0, ax: 0, ay: 0, ha: false, hb: false }; } }, [active]);
  // Held directions and buttons end when the page goes to the background, loses focus or the menu opens.
  const neutral = () => { duel?.clear(); ahead?.clear(input.current, performance.now()); input.current = { ...input.current, x: 0, y: 0, ax: 0, ay: 0, ha: false, hb: false }; };
  useEffect(() => {
    const hidden = () => { if (document.hidden) neutral(); };
    document.addEventListener("visibilitychange", hidden); window.addEventListener("blur", neutral);
    return () => { document.removeEventListener("visibilitychange", hidden); window.removeEventListener("blur", neutral); };
  }, []);

  // Remapping while a thumb is still down must not keep walking, blocking or charging.
  useEffect(() => {
    if (matchId !== "schulterkampf" && matchId !== "schulterkampfvoll" && matchId !== "goldenkombat") return;
    return onFightControls(() => { neutral(); pacer.current!.send(false); });
  }, [matchId]);

  // Sound, vibration and a short text for new authoritative events.
  useEffect(() => {
    const fresh = match.events.filter(e => e.seq > lastEvent.current);
    if (!fresh.length) return;
    lastEvent.current = match.eventSeq;
    for (const event of fresh) {
      // Unity plays its own sounds and toasts while its HUD runs; vibration stays with the app.
      const sfx = unityUiRef.current ? undefined : client.sound?.(event, id);
      if (sfx) playSfx(sfx);
      if (event.ids.includes(id) && /false|hit|out|dead|lost/.test(event.kind)) vibrate(60);
    }
    const visible = fresh.filter(e => e.text && !client.quiet?.includes(e.kind));
    const mine = [...visible].reverse().find(e => e.ids.includes(id)) ?? visible.at(-1);
    if (mine && !unityUiRef.current) setFeedback({ text: mine.text, key: mine.seq, good: !/false|hit|out|dead|lost/.test(mine.kind) || !mine.ids.includes(id) });
  }, [match.eventSeq]);

  // The HUD floats over the full-screen stage; its height keeps canvas fields and overview cameras clear of it.
  const hud = useRef<HTMLDivElement>(null), [top, setTop] = useState(0), topRef = useRef(0);
  topRef.current = top;
  useLayoutEffect(() => {
    const element = hud.current;
    if (!element) return;
    const measure = () => setTop(Math.round(element.offsetTop + element.offsetHeight));
    measure();
    const observer = new ResizeObserver(measure); observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Interpolation data for one drawn frame (canvas and 3D world alike).
  const frameData = (t: number) => {
    const snap = snapshots.current, interval = 1000 / meta.hz;
    const alpha = reduced ? 1 : Math.max(0, Math.min(1, (performance.now() - snap.at) / interval));
    const simTime = snap.cur.time + Math.min(250, performance.now() - snap.at);
    const frame = { prev: snap.prev, cur: snap.cur, alpha, viewer: id, reduced, local: local.current, input: input.current, t, simTime, debug };
    // Unity predicts on its own from the room's snapshots.
    if (!ahead || unity) return frame;
    const view = ahead.view(snap.cur, snap.at, performance.now(), activeRef.current);
    return { ...frame, ...view, ...(reduced && { alpha: 1 }) };
  };
  const frameRef = useRef(frameData); frameRef.current = frameData;

  // Unity rendering (chosen by the host): the persistent Unity frame draws the snapshots; if it fails, the web view takes over.
  const look = game.mini!.look, [unityFailed, setUnityFailed] = useState(false), [unityUi, setUnityUi] = useState(false);
  const unity = (look?.renderer === "unity" || look?.renderer === "unity-host") && hasUnityMatch(matchId) && !unityFailed && !unityStage.broken && webglAvailable();
  const reportRef = useRef(unityReport); reportRef.current = unityReport;
  // "Unity · Host rechnet" needs Unity on the host: without it the room computes with the web rules at once.
  const hostWithoutUnity = isUnityHost(match, id) && !unity && game.phase === "mini-play";
  useEffect(() => { if (hostWithoutUnity) reportRef.current?.({ seq: (match.game as { seq?: number }).seq! + 1, fail: true }); }, [hostWithoutUnity]);
  const unityUiRef = useRef(false); unityUiRef.current = unity && unityUi;
  const live = useLiveClock(now, Boolean(game.pausedAt)), startsAt = useRef(startAt); startsAt.current = startAt;
  const soundRef = useRef(sound); soundRef.current = sound;
  const loadWorld = unity
    ? () => import("./unityWorld").then(m => (host: HTMLElement, read: Parameters<typeof m.createUnityWorld>[2], onError: () => void) => m.createUnityWorld(look!.view, host, read, onError, {
      io, startIn: () => startsAt.current - live(), sound: () => soundRef.current, onControls: setUnityUi, report: r => reportRef.current?.(r)
    }))
    : client.world;
  // 2.5D/3D world: loaded on demand; without WebGL or on any error the canvas takes over.
  const [world, setWorld] = useState<"loading" | "ready" | "off">(() => loadWorld && webglAvailable() ? "loading" : "off");
  const worldHost = useRef<HTMLDivElement>(null), worldScene = useRef<MatchWorld | undefined>(undefined);
  // Hand a new snapshot over at once instead of on the world's next animation frame (Unity: less delay and less
  // arrival jitter for its playback buffer).
  useLayoutEffect(() => { worldScene.current?.push?.(); }, [match]);
  useEffect(() => {
    if (world === "off" || !loadWorld || !worldHost.current) return;
    let cancelled = false, scene: MatchWorld | undefined;
    const names = Object.fromEntries(game.players.map(p => [p.id, p.name]));
    const characters = Object.fromEntries(game.players.map(p => [p.id, p.characterId]));
    const fail = () => {
      if (cancelled) return;
      if (unity) { setUnityFailed(true); setWorld(client.world ? "loading" : "off"); } else setWorld("off");
    };
    void Promise.all([loadWorld(), unity ? Promise.resolve() : preloadFigures(match.players.map(p => characters[p.id]))]).then(([factory]) => {
      if (cancelled || !worldHost.current) return;
      try { scene = worldScene.current = factory(worldHost.current, () => ({ ...frameRef.current(performance.now()), names, characters }), fail); setWorld("ready"); }
      catch { fail(); }
    }).catch(fail);
    return () => { cancelled = true; if (worldScene.current === scene) worldScene.current = undefined; scene?.dispose(); };
  }, [matchId, id, startAt, world === "off", unity]);

  // Canvas loop: draws continuously, independent of the 10/20 Hz snapshots.
  useEffect(() => {
    const element = canvas.current;
    if (!element || world !== "off") return;
    const ctx = element.getContext("2d");
    if (!ctx) return;
    const names = Object.fromEntries(game.players.map(p => [p.id, p.name]));
    const frames = pacedFrames();
    let width = 0, height = 0;
    const resize = () => {
      // Layout size (not the bounding box), so a rotated stage keeps its own width and height.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = element.clientWidth; height = element.clientHeight;
      element.width = Math.max(1, Math.round(width * dpr)); element.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    const draw = (t: number) => {
      // Full-bleed games draw under the HUD themselves; the others get the area below it on their own backdrop.
      const inset = client.fullBleed ? 0 : topRef.current;
      ctx.fillStyle = client.backdrop ?? "#120a22"; ctx.fillRect(0, 0, width, height);
      ctx.save(); ctx.translate(0, inset);
      client.render(ctx, { ...frameRef.current(t), names, w: width, h: Math.max(1, height - inset), top: client.fullBleed ? topRef.current : 0 });
      ctx.restore();
      frames.request(draw);
    };
    frames.request(draw);
    return () => { frames.cancel(); observer.disconnect(); };
  }, [matchId, id, startAt, world === "off"]);

  const standings = matchStandings(match), score = standings.find(s => s.id === id)?.score ?? 0;
  const count = Math.ceil((startAt - now) / 1000);
  const Controls = client.Controls, playerNames = useMemo(() => Object.fromEntries(game.players.map(p => [p.id, p.name])), [game.players.map(p => p.name).join("\n")]);
  const status = client.status?.(match, id) ?? meta.look.hint;
  const unityHud = unity && unityUi && world === "ready";
  return <section className={`match-game match-game--${matchId}${unity && world !== "off" ? " is-unity" : ""}${unityHud ? " is-unity-hud" : ""}`} aria-label={title} style={{ ["--match-top" as string]: `${top}px` }}>
    <div className="match-stage">
      {world === "off"
        ? <canvas ref={canvas} className="match-canvas" role="img" aria-label={`Spielfeld: ${title}`} />
        : <div ref={worldHost} className="match-world" role="img" aria-label={`3D-Spielfeld: ${title}`} />}
      {world === "loading" && <div className="match-world-loading" role="status">{unity ? "Unity wird geladen …" : "Arena wird gebaut …"}</div>}
      {world !== "off" && !unityHud && (() => { const banner = client.banner?.(match, id); return banner && <div className="match-banner" role="status"><b>{banner.title}</b><span>{banner.text}</span></div>; })()}
      {unityOverlay && unity && world === "ready" && <div className="match-unity-overlay">{unityOverlay}</div>}
      {strip && world !== "loading" && strip}
      {!unityHud && <div className="match-controls"><Controls io={io} view={match} viewer={id} active={active} world={world === "ready"} names={playerNames} /></div>}
      {count > 0 && !unityHud && <div className="match-countdown" role="status"><b key={count}>{count}</b><span>{client.controls?.(match) ?? meta.controls}</span></div>}
      {measuring && <MeasurePanel gameId={matchId} name={meta.name} local={local.current} arrivals={arrivals} rtt={own?.rtt} chase={!!client.chase && world === "ready"} />}
      {match.done && <div className="match-countdown match-done"><div className="match-done__note" role="status"><b>✓</b><span>Das Ergebnis steht fest!</span></div>{doneActions && <div className="match-done__actions">{doneActions}</div>}</div>}
      {!own && <div className="match-countdown" role="status"><span>Du schaust zu.</span></div>}
      {feedback.text && count <= 0 && !match.done && !unityHud && <p className={`match-feedback ${feedback.good ? "is-good" : "is-bad"}`} key={feedback.key} role="status">{feedback.text}</p>}
    </div>
    {/* Floating HUD: title, status and players on the left, own score, sound and menu on the right. */}
    <div className="match-hud" ref={hud}>
      <header className="match-hud__info">
        <h2>{title}{note && <small>{note}</small>}</h2>
        <p role="status">{status}</p>
        <ol className="match-standings" aria-label="Zwischenstand">
          {standings.map(s => { const p = match.players.find(q => q.id === s.id)!; return <li key={s.id} className={`${s.id === id ? "is-you" : ""} ${p.gone ? "is-gone" : ""}`} style={{ ["--player" as string]: playerColor(p.style) }}>
            <i aria-hidden="true" /><span>{game.players.find(q => q.id === s.id)?.name ?? "?"}</span><b>{s.score}</b>
          </li>; })}
        </ol>
      </header>
      <div className="match-hud__side">
        <strong className="match-score"><b>{score}</b><small>{client.unit ?? "Punkte"}</small></strong>
        <button type="button" className="match-sound" aria-pressed={sound} aria-label={sound ? "Ton ausschalten" : "Ton einschalten"} onClick={() => { const next = !sound; setSound(next); setSoundEnabled(next); if (next) unlockSound(); }}>{sound ? "♪" : "×"}</button>
        {(menu || client.Settings) && <details className="match-menu" onToggle={event => { if (event.currentTarget.open) { neutral(); pacer.current!.send(false); } }}>
          <summary aria-label="Minispielmenü">⋯</summary><div className="match-menu__panel">{client.Settings && <client.Settings characterId={match.players.find(p => p.id === id)?.characterId} />}{menu}</div></details>}
      </div>
    </div>
  </section>;
}

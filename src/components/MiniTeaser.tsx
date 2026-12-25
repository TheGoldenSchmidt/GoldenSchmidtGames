import { useEffect, useRef, useState } from "react";
import { advanceMatch, botMatchInput, createMatch, MATCH_STEP, publicMatch, setMatchControl, type MatchId } from "../../shared/matches/framework";
import { NEUTRAL_MATCH_INPUT } from "../../shared/matches/types";
import type { MatchWorld } from "../matches/client";
import { MATCH_CLIENTS } from "../matches/registry";
import { preloadFigures } from "../figures/catalog";
import { webglAvailable } from "../lib/webgl";
import { MiniPreview } from "./PartyArt";

/**
 * Minigames whose intro plays a short sequence of the level (for now three): bots play the first
 * seconds with the same rules and web world as the minigame. It runs only on this device and never
 * touches the room.
 */
export const MINI_TEASERS: Readonly<Partial<Record<MatchId, { bots: number; ms: number }>>> = {
  lava: { bots: 4, ms: 10000 },
  tuerenlotto: { bots: 4, ms: 12000 },
  bombs: { bots: 4, ms: 9000 }
};
/** Fixed layout of the sequence, never the room's seed: it shows the level, not the coming draw. */
const TEASER_SEED = 0x5eed7ea5;
/** The two figures every phone already has: the sequence starts without a download. */
const cast = (style: number) => style % 2 ? "rig_sonnenschmied" : "rig_max";
/** Watches like a spectator: overview or the leading figure, no own marker. */
const SPECTATOR = "intro-teaser";

export const hasMiniTeaser = (id: string): id is MatchId => id in MINI_TEASERS && webglAvailable();

/**
 * Intro sequence in place of the preview picture. It plays once by itself (with reduced motion only
 * on request) and then hands back to the picture with a button to watch it again.
 */
export function MiniTeaser({ id, name }: { id: MatchId; name: string }) {
  const reduced = typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const [playing, setPlaying] = useState(!reduced), [shown, setShown] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!playing || !host.current) return;
    const config = MINI_TEASERS[id]!, element = host.current;
    const match = createMatch(id, Array.from({ length: config.bots }, (_, i) => ({ id: `bot-${i + 1}`, style: i, bot: true })), TEASER_SEED);
    let prev = publicMatch(match, SPECTATOR), cur = prev, at = performance.now(), since = at, timer = 0, cancelled = false, world: MatchWorld | undefined;
    const characters = Object.fromEntries(match.players.map(p => [p.id, cast(p.style)]));
    const local: Record<string, number> = {}, seq: Record<string, number> = {};
    const stop = () => { window.clearInterval(timer); if (!cancelled) setPlaying(false); };
    // Bots send normal inputs like in a room; one step every 50 ms. It ends after `ms` in real time,
    // so a slow phone shows less of the level but never plays longer.
    const step = () => {
      for (const p of match.players) if (!p.gone) setMatchControl(match, p.id, botMatchInput(match, p.id), seq[p.id] = (seq[p.id] ?? 0) + 1, match.time);
      advanceMatch(match, match.time + MATCH_STEP);
      prev = cur; cur = publicMatch(match, SPECTATOR); at = performance.now();
      if (match.done || at - since >= config.ms) stop();
    };
    const read = () => {
      const now = performance.now();
      return { prev, cur, alpha: reduced ? 1 : Math.min(1, (now - at) / MATCH_STEP), viewer: SPECTATOR, reduced, names: {}, characters, local, input: NEUTRAL_MATCH_INPUT, t: now, simTime: cur.time + Math.min(250, now - at) };
    };
    void Promise.all([MATCH_CLIENTS[id].world!(), preloadFigures(Object.values(characters))]).then(([factory]) => {
      if (cancelled) return;
      world = factory(element, read, stop);
      setShown(true);
      since = performance.now();
      timer = window.setInterval(step, MATCH_STEP);
    }).catch(stop);
    return () => { cancelled = true; window.clearInterval(timer); world?.dispose(); setShown(false); };
  }, [playing, id]);
  return <div className={`mini-teaser${playing ? " is-playing" : ""}`} data-state={playing ? (shown ? "playing" : "loading") : "done"}>
    {playing ? <div ref={host} className="mini-teaser__world" role="img" aria-label={`Spielszene: ${name}`} /> : <MiniPreview id={id} />}
    {playing && !shown && <p className="mini-teaser__note" role="status">Spielszene wird geladen …</p>}
    {!playing && <button type="button" className="mini-teaser__replay" onClick={() => setPlaying(true)}><span aria-hidden="true">▶</span> Spielszene ansehen</button>}
  </div>;
}

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import * as T from "three";
import { RIGGED_CHARACTERS, characterPortrait, type RiggedCharacterId } from "../../shared/characters";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { useBackStep } from "../lib/backNavigation";
import catalog from "../figures/combatPilot.json";
import { combatFile, loadClips } from "../three/animationStyles";
import { BASE_HUMANS, loadCharacterKit, type ClipSet, type FigureId } from "../three/riggedFigure";
import { PLAYER_COLORS } from "../three/sceneKit";
import { bakeSequence, createCombatPilotStage, pilotFile, withFist, type PilotCamera, type PilotFigure, type PilotLayout, type PilotScene, type PilotView } from "../three/combatPilot";
import "../styles/combatPilot.css";

/**
 * Combat animation pilot (docs/minigames/kampfanimationen-pilot.md): every pilot clip on the figures
 * of both skeletons, against its predecessor, frame by frame, with markers and two combos. A
 * developer preview inside the figure gallery; ratings stay on this device until copied.
 */
interface Marker { ms: number; phase: number }
interface Entry {
  id: string; name: string; category: string; status: string; old: string | null; ms: number; loop: boolean;
  start: string; end: string; source: string; note: string; markers: Record<string, Marker | Marker[]>; chain?: { out: Marker; in: Marker };
}
interface Combo { id: string; name: string; steps: string[]; reactions: string[]; blend: number }
const ENTRIES = catalog.clips as unknown as Entry[], COMBOS = catalog.combos as Combo[], FPS = catalog.fps;
const entryOf = (id: string) => ENTRIES.find(e => e.id === id)!;

/** Figures with a combat pack: the shared kit skeleton and Max' skeleton. */
const FIGURES: RiggedCharacterId[] = RIGGED_CHARACTERS.filter(c => combatFile(c.id)).map(c => c.id);
const nameOf = (id: FigureId) => RIGGED_CHARACTERS.find(c => c.id === id)?.name ?? id;
const familyOf = (id: FigureId) => combatFile(id) === "combat.max.glb" ? "Max-Skelett (27 Knochen)" : "Kit-Skelett (Quaternius)";
const KIT_PILOT = "lab/combat-pilot.kit.glb";

const MARKERS: Record<string, string> = {
  anticipation: "Ausholen endet", contact: "Kontakt", follow: "Durchziehen endet", recovery: "Erholung beginnt", footDown: "Fuß setzt auf",
  peak: "Höhepunkt", stable: "Stabil", pushOff: "Absprung", beat: "Takt", footUp: "Fuß oben"
};
const STATUS: Record<string, string> = { neu: "Neu", verbessert: "Verbessert", behalten: "Behalten" };
const POSES: Record<string, string> = { GUARD: "Kampfhaltung", SHIELD: "Deckung", AIR: "Luft (gehockt)", Schrittstellung: "Schrittstellung" };
const SPEEDS = [{ value: 1, text: "1×", label: "Normales Tempo" }, { value: .25, text: "¼×", label: "Viertel Tempo" }];
const CAMERAS: { id: PilotCamera; name: string }[] = [{ id: "side", name: "Seite" }, { id: "mirror", name: "Gegenseite" }, { id: "angle", name: "Schräg" }, { id: "front", name: "Vorne" }];
/** After a clip ends the last pose stays this long before the loop starts again. */
const HOLD = .35, COMBO_HOLD = .6;
/** Distance of the combo target: the jab lands on its chin. */
const TARGET_Z = .86;
const RATINGS_KEY = "gsg-combat-pilot-ratings";

const sec = (t: number) => `${t.toFixed(3).replace(".", ",")} s`;
const short = (t: number) => `${t.toFixed(2).replace(".", ",")} s`;
const list = (m: Marker | Marker[]) => Array.isArray(m) ? m : [m];
type Selection = { kind: "clip" | "combo"; id: string };
type Compare = "neu" | "alt" | "beide";
interface Rating { score?: number; note?: string }

/** A renamed copy so the old and the new clip of one id never share a mixer action; the Sonnenschmied closes his fist. */
function newClip(set: ClipSet | undefined, id: string, figure: FigureId) {
  const clip = set?.clips.find(c => c.name === id);
  return clip && withFist(figure, new T.AnimationClip(`neu:${id}`, clip.duration, clip.tracks));
}

/** Steps start at the previous step's chain.out and enter at their own chain.in; the target reacts at each contact. */
function comboPlan(combo: Combo, attacker: ClipSet, target: ClipSet | undefined, figure: FigureId, withTarget: boolean) {
  let start = 0;
  const contacts: { t: number; step: number }[] = [], segments = combo.steps.map((step, i) => {
    const entry = entryOf(step), clip = attacker.clips.find(c => c.name === step)!, from = i ? entry.chain?.in.ms ?? 0 : 0;
    const segment = { clip, start, from: from / 1000, blend: i ? combo.blend : 0 };
    for (const c of list(entry.markers.contact ?? [])) contacts.push({ t: start + (c.ms - from) / 1000, step: i });
    if (i < combo.steps.length - 1) start += ((entry.chain?.out.ms ?? entry.ms) - from) / 1000;
    return segment;
  });
  const lastStep = segments.at(-1)!, length = lastStep.start + lastStep.clip.duration - lastStep.from + COMBO_HOLD;
  const figures: PilotFigure[] = [{ id: figure, color: PLAYER_COLORS[0], clip: withFist(figure, bakeSequence(`kombo:${combo.id}`, segments, length)) }];
  if (withTarget && target) {
    const idle = target.clips.find(c => c.name === "fightIdle")!, hits: { clip: T.AnimationClip; start: number; from: number; loop?: boolean; blend: number }[] = [{ clip: idle, start: 0, from: 0, loop: true, blend: 0 }];
    contacts.forEach((c, i) => hits.push({ clip: target.clips.find(x => x.name === combo.reactions[Math.min(i, combo.reactions.length - 1)])!, start: c.t, from: 0, blend: .04 }));
    const lastHit = hits.at(-1)!;
    if (lastHit.start + lastHit.clip.duration < length) hits.push({ clip: idle, start: lastHit.start + lastHit.clip.duration, from: 0, loop: true, blend: .15 });
    const targetId = figure === "rig_jonas" ? "rig_malik" : "rig_jonas";
    figures.push({ id: targetId, color: PLAYER_COLORS[1], z: TARGET_Z, facing: -1, clip: bakeSequence(`ziel:${combo.id}`, hits, length) });
  }
  return { figures, length, contacts, starts: segments.map(s => s.start) };
}

/** A one-colour symbol for the transport buttons; their names are the buttons' labels. */
function Icon({ d, stroke = false }: { d: string; stroke?: boolean }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"
    {...(stroke ? { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : { fill: "currentColor", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const })}><path d={d}/></svg>;
}

function readRatings(): Record<string, Rating> {
  try { return JSON.parse(localStorage.getItem(RATINGS_KEY) ?? "{}"); } catch { return {}; }
}

export function CombatPilotView({ onBack, initial }: { onBack: () => void; initial?: FigureId }) {
  useBackStep(onBack);
  const [figure, setFigure] = useState<RiggedCharacterId>(() => FIGURES.find(f => f === initial) ?? "rig_jonas");
  const [selection, setSelection] = useState<Selection>({ kind: "clip", id: "punch" });
  const [compare, setCompare] = useState<Compare>("beide");
  const [phaseSync, setPhaseSync] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [repeat, setRepeat] = useState(true);
  const [camera, setCamera] = useState<PilotCamera>("side");
  const [grid, setGrid] = useState(false);
  const [markersOn, setMarkersOn] = useState(true);
  const [target, setTarget] = useState(true);
  const [sets, setSets] = useState<Record<string, ClipSet>>({});
  const [failed, setFailed] = useState<string>();
  const [mode, setMode] = useState<"loading" | "ready" | "flat">("loading");
  const [clock, setClock] = useState({ t: 0, ended: false });
  const [layout, setLayout] = useState<PilotLayout>("single");
  const [ratings, setRatings] = useState<Record<string, Rating>>(readRatings);
  const [copied, setCopied] = useState<"ok" | "failed">();
  const host = useRef<HTMLDivElement>(null), stage = useRef<ReturnType<typeof createCombatPilotStage>>(undefined);
  const view = useRef<PilotView>({ paused, speed, repeat, camera, grid });
  view.current = { paused, speed, repeat, camera, grid };

  const entry = selection.kind === "clip" ? entryOf(selection.id) : undefined, combo = selection.kind === "combo" ? COMBOS.find(c => c.id === selection.id) : undefined;
  const shown: Compare = entry && !entry.old ? "neu" : combo ? "neu" : compare;
  const newFile = pilotFile(figure)!, oldFile = combatFile(figure)!;
  const files = [newFile, ...(entry && shown !== "neu" ? [oldFile] : []), ...(combo && target ? [KIT_PILOT] : [])];
  const missing = files.filter(f => !sets[f]);

  useEffect(() => {
    let cancelled = false;
    for (const file of missing) loadClips(file).then(set => { if (!cancelled) setSets(all => ({ ...all, [file]: set })); }, () => { if (!cancelled) setFailed(file); });
    return () => { cancelled = true; };
  }, [missing.join(" ")]);

  useEffect(() => {
    let cancelled = false;
    const fail = () => { if (!cancelled) setMode("flat"); };
    void loadCharacterKit(FIGURES).then(() => {
      if (cancelled || !host.current) return;
      try {
        stage.current = createCombatPilotStage(host.current, () => view.current, { onTime: (t, ended) => setClock({ t, ended }), onLayout: setLayout, onError: fail });
        setMode("ready");
      } catch { fail(); }
    }).catch(fail);
    return () => { cancelled = true; stage.current?.dispose(); stage.current = undefined; };
  }, []);

  // The scene: one clip (new, old or both in two views) or a combo with its target.
  const scene = useMemo(() => {
    const fresh = sets[newFile];
    if (!fresh) return undefined;
    if (combo) {
      if (target && !sets[KIT_PILOT]) return undefined;
      const plan = comboPlan(combo, fresh, sets[KIT_PILOT], figure, target);
      return { scene: { figures: plan.figures, length: plan.length, loops: false, split: false, center: target ? TARGET_Z / 2 : .3, width: target ? 2.7 : 2.1 } as PilotScene, plan, duration: plan.length };
    }
    if (!entry) return undefined;
    const clip = newClip(fresh, entry.id, figure), old = entry.old ? sets[oldFile]?.clips.find(c => c.name === entry.old) : undefined;
    if (!clip || (shown !== "neu" && !old)) return undefined;
    const figures: PilotFigure[] = [], d = clip.duration, o = old?.duration ?? d;
    if (shown !== "neu") figures.push({ id: figure, color: PLAYER_COLORS[0], clip: old!, loop: entry.loop, rate: phaseSync && shown === "beide" ? o / d : 1, pane: 0 });
    if (shown !== "alt") figures.push({ id: figure, color: PLAYER_COLORS[0], clip, loop: entry.loop, pane: shown === "beide" ? 1 : 0 });
    const length = shown === "alt" ? o + HOLD : (phaseSync || shown === "neu" ? d : Math.max(d, o)) + HOLD;
    return { scene: { figures, length, loops: entry.loop, split: shown === "beide", center: .3, width: 2.1 } as PilotScene, duration: entry.loop ? d : length, oldDuration: o, clip };
  }, [sets, newFile, oldFile, combo, entry, shown, phaseSync, figure, target]);

  useEffect(() => {
    if (mode === "ready" && scene && stage.current) { stage.current.show(scene.scene); setPaused(false); }
  }, [mode, scene]);

  const live = mode === "ready" && Boolean(scene);
  const length = scene?.duration ?? 1, t = entry?.loop ? clock.t % length : Math.min(clock.t, length);
  const seek = (to: number) => { setPaused(true); stage.current?.seek(Math.max(0, Math.min(length, to))); };
  const step = (frames: number) => seek(Math.round((t + frames / FPS) * FPS) / FPS);
  const toggle = () => {
    if (paused && clock.ended) stage.current?.seek(0);
    setPaused(p => !p);
  };

  // Marker ticks on the timeline: of the new clip (also in the comparison), of every combo step otherwise.
  const ticks = useMemo(() => {
    if (combo && scene && "plan" in scene && scene.plan) return scene.plan.contacts.map((c, i) => ({ t: c.t, kind: "contact", label: `Kontakt ${i + 1}` }));
    if (!entry || shown === "alt") return [];
    return Object.entries(entry.markers).flatMap(([kind, m]) => list(m).map(x => ({ t: x.ms / 1000, kind, label: MARKERS[kind] ?? kind })));
  }, [entry, combo, scene, shown]);
  const near = ticks.find(k => Math.abs(k.t - t) <= .5 / FPS + 1e-6);
  const phaseName = (() => {
    if (!entry || shown === "alt") return near?.label;
    if (near) return near.label;
    const m = entry.markers, at = (k: string) => m[k] ? list(m[k])[0].ms / 1000 : undefined;
    const ant = at("anticipation"), con = at("contact"), fol = at("follow"), rec = at("recovery"), peak = at("peak"), stable = at("stable");
    if (con !== undefined && fol !== undefined) {
      if (ant !== undefined && t < ant) return "Ausholen";
      if (t < con) return "Beschleunigen";
      if (t < fol) return "Durchziehen";
      if (rec !== undefined && t < rec) return "Halten";
      return "Erholung";
    }
    if (peak !== undefined && stable !== undefined) return t < peak ? "Wucht" : t < stable ? "Abfangen" : "Stabil";
    return undefined;
  })();

  const ratingKey = combo ? `kombo:${combo.id}` : entry?.id ?? "";
  const rating = ratings[ratingKey] ?? {};
  const rate = (patch: Rating) => setRatings(all => {
    const next = { ...all, [ratingKey]: { ...all[ratingKey], ...patch } };
    try { localStorage.setItem(RATINGS_KEY, JSON.stringify(next)); } catch { /* private mode: keeps them for this visit */ }
    return next;
  });
  const rated = [...ENTRIES.map(e => e.id), ...COMBOS.map(c => `kombo:${c.id}`)].filter(k => ratings[k]?.score).length;
  const copy = () => {
    const rows = [...ENTRIES.map(e => [e.id, e.name] as const), ...COMBOS.map(c => [`kombo:${c.id}`, c.name] as const)]
      .map(([key, name]) => `| ${name} | \`${key}\` | ${ratings[key]?.score ?? "–"} | ${(ratings[key]?.note ?? "").replace(/\s+/g, " ").replace(/\|/g, "/")} |`);
    const text = ["Bewertung Kampfanimationen-Pilot", "", "| Animation | Kennung | Note | Anmerkung |", "| --- | --- | --- | --- |", ...rows].join("\n");
    navigator.clipboard?.writeText(text).then(() => setCopied("ok"), () => setCopied("failed")) ?? setCopied("failed");
  };

  const title = combo?.name ?? entry?.name ?? "";
  const frames = Math.floor(length * FPS + 1e-6), frameNow = Math.min(frames, Math.round(t * FPS));
  const categories = catalog.categories.map(name => ({ name, entries: ENTRIES.filter(e => e.category === name) })).filter(c => c.entries.length);

  return <main className="page iw-menu figure-gallery combat-pilot" data-mode={mode} data-compare={shown}>
    <IslandWorld/>
    <ScreenHeader title="Kampf-Pilot" onBack={onBack}/>
    <div className="figure-gallery__layout">
      <section className="figure-stage combat-pilot__stage" aria-label="Bühne">
        <div className="figure-stage__canvas combat-pilot__canvas" ref={host} role="img" aria-label={`3D-Ansicht: ${title}, ${nameOf(figure)}`} hidden={mode === "flat"}
          data-clip={combo ? `kombo:${combo.id}` : entry?.id} data-shown={shown}/>
        {mode === "flat" && <p className="combat-pilot__flat" role="alert">3D-Ansicht auf diesem Gerät nicht verfügbar.</p>}
        <p className="figure-stage__now" role="status"><strong>{title}</strong><span>{mode === "loading" ? "Figuren werden geladen …"
          : failed ? "Animationen ließen sich nicht laden. Verbindung prüfen und die Ansicht neu öffnen."
          : !scene ? "Animationen laden …" : `${nameOf(figure)}${shown === "alt" ? ", bisherige Fassung" : shown === "neu" && entry?.old ? ", neue Fassung" : ""}`}</span></p>
        {markersOn && live && phaseName && <p className="combat-pilot__phase" data-kind={near?.kind ?? ""} aria-live="off">{phaseName}</p>}
        {live && shown === "beide" && <div className="combat-pilot__panes" data-layout={layout} aria-hidden="true"><span>Bisher</span><span>Neu</span></div>}
      </section>

      <div className="combat-pilot__transport">
        <div className="combat-pilot__timeline">
          <input type="range" min={0} max={frames} step={1} value={frameNow} disabled={!live} aria-label="Zeitpunkt in Bildern"
            aria-valuetext={`${sec(t)}, Bild ${frameNow} von ${frames}`} onChange={(event: ChangeEvent<HTMLInputElement>) => seek(Number(event.target.value) / FPS)}/>
          {markersOn && <ol className="combat-pilot__ticks" aria-label="Marken">
            {ticks.map((k, i) => <li key={i} data-kind={k.kind} style={{ left: `${k.t * FPS / frames * 100}%` }} title={`${k.label} ${sec(k.t)}`}><span className="combat-pilot__hidden">{k.label} bei {sec(k.t)}</span></li>)}
          </ol>}
        </div>
        <p className="combat-pilot__clock"><span>{sec(t)}</span><span>Bild {frameNow} / {frames}</span><span>Phase {(t / length).toFixed(2).replace(".", ",")}</span></p>
        <div className="combat-pilot__buttons">
          <button className="figure-tool" disabled={!live} aria-label="Neustart" title="Neustart" onClick={() => { stage.current?.seek(0); setPaused(false); }}><Icon d="M6 5v14M19 5 9 12l10 7z"/></button>
          <button className="figure-tool" disabled={!live} aria-label="Ein Bild zurück" title="Ein Bild zurück" onClick={() => step(-1)}><Icon d="M17 5 7 12l10 7zM6 5v14"/></button>
          <button className="figure-tool combat-pilot__play" disabled={!live} aria-label={paused ? "Abspielen" : "Pause"} onClick={toggle}>{paused ? <Icon d="M8 5v14l11-7z"/> : <Icon d="M7 5h4v14H7zM13 5h4v14h-4z"/>}</button>
          <button className="figure-tool" disabled={!live} aria-label="Ein Bild vor" title="Ein Bild vor" onClick={() => step(1)}><Icon d="M7 5l10 7-10 7zM18 5v14"/></button>
          <div className="figure-tempo" role="group" aria-label="Tempo">
            {SPEEDS.map(s => <button key={s.value} className="figure-tool" disabled={!live} aria-label={s.label} aria-pressed={speed === s.value} onClick={() => setSpeed(s.value)}>{s.text}</button>)}
          </div>
          <button className="figure-tool" disabled={!live} aria-label="Schleife" title="Schleife" aria-pressed={repeat} onClick={() => setRepeat(r => !r)}><Icon d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4" stroke/></button>
        </div>
      </div>

      <div className="figure-strip" role="group" aria-label="Figur wählen">
        {[{ name: "Kit-Skelett", ids: FIGURES.filter(id => combatFile(id) !== "combat.max.glb") }, { name: "Max-Skelett", ids: FIGURES.filter(id => combatFile(id) === "combat.max.glb") }].map(group =>
          <div key={group.name} className="figure-strip__group" role="group" aria-label={group.name}>
            {[...group.ids].sort((a, b) => Number(BASE_HUMANS.includes(a)) - Number(BASE_HUMANS.includes(b))).map(id =>
              <button key={id} className="figure-pick" aria-pressed={id === figure} onClick={() => setFigure(id)}>
                <img src={characterPortrait(id)} alt="" width="52" height="56" draggable={false}/><span>{nameOf(id)}</span>
              </button>)}
          </div>)}
      </div>

      <div className="figure-gallery__panels">
        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Ansicht</h2>
          <h3 id="pilot-compare">Vergleich</h3>
          <div className="figure-styles" role="group" aria-labelledby="pilot-compare">
            {(["neu", "alt", "beide"] as const).map(c => <button key={c} className="figure-style" disabled={Boolean(combo) || (c !== "neu" && !entry?.old)} aria-pressed={shown === c} onClick={() => setCompare(c)}>
              {c === "neu" ? "Neu" : c === "alt" ? "Bisher" : "Beide"}
            </button>)}
          </div>
          <p className="figure-style__note">{combo ? "Kombos zeigen nur die neuen Clips." : entry && !entry.old ? "Neu, ohne Vorgänger: nichts zum Vergleichen." : "Beide: dieselbe Figur, Kamera und Tempo, oben oder links die bisherige Fassung."}</p>
          {shown === "beide" && <>
            <h3 id="pilot-sync">Abgleich</h3>
            <div className="figure-styles figure-styles--mode" role="group" aria-labelledby="pilot-sync">
              <button className="figure-style" aria-pressed={!phaseSync} onClick={() => setPhaseSync(false)}>Gleicher Start<small>echte Dauer</small></button>
              <button className="figure-style" aria-pressed={phaseSync} onClick={() => setPhaseSync(true)}>Gleiche Phase<small>auf neue Dauer gestreckt</small></button>
            </div>
          </>}
          <h3 id="pilot-camera">Kamera</h3>
          <div className="figure-styles combat-pilot__cameras" role="group" aria-labelledby="pilot-camera">
            {CAMERAS.map(c => <button key={c.id} className="figure-style" aria-pressed={camera === c.id} onClick={() => setCamera(c.id)}>{c.name}</button>)}
          </div>
          <h3 id="pilot-help">Hilfen</h3>
          <div className="figure-styles" role="group" aria-labelledby="pilot-help">
            <button className="figure-style" aria-pressed={markersOn} onClick={() => setMarkersOn(m => !m)}>Marken</button>
            <button className="figure-style" aria-pressed={grid} onClick={() => setGrid(g => !g)}>Bodenraster</button>
            <button className="figure-style" disabled={!combo} aria-pressed={Boolean(combo) && target} onClick={() => setTarget(v => !v)}>Ziel</button>
          </div>
          <p className="figure-style__note">Marken auf der Zeitleiste: Gold Kontakt, Violett Ausholen endet, Grau Erholung beginnt, Weiß Fuß- und Trefferereignisse.</p>
        </section>

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Animationen</h2>
          <p className="iw-card__lead">{ENTRIES.length} Clips für beide Skelette, im Stand: die Spiellogik bewegt die Figur.</p>
          {categories.map(c => <div className="figure-combat" key={c.name}>
            <h3>{c.name}</h3>
            <ul className="figure-clips">
              {c.entries.map(e => <li key={e.id}><button className="figure-clip combat-pilot__clip" aria-pressed={selection.kind === "clip" && selection.id === e.id} onClick={() => setSelection({ kind: "clip", id: e.id })}>
                <strong>{e.name}</strong><code>{e.id}</code><small>{short(e.ms / 1000)}</small>
                <em data-status={e.status}>{STATUS[e.status] ?? e.status}{!e.old && ", ohne Vorgänger"}{ratings[e.id]?.score ? `, Note ${ratings[e.id].score}` : ""}</em>
              </button></li>)}
            </ul>
          </div>)}
        </section>

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Kombos</h2>
          <p className="iw-card__lead">Jeder Schritt übernimmt ab dem Kettenpunkt des vorigen; das Ziel reagiert bei jedem Kontakt.</p>
          <ul className="figure-clips combat-pilot__combos">
            {COMBOS.map(c => <li key={c.id}><button className="figure-clip combat-pilot__clip" aria-pressed={selection.kind === "combo" && selection.id === c.id} onClick={() => setSelection({ kind: "combo", id: c.id })}>
              <strong>{c.name}</strong><code>{c.steps.join(" › ")}</code>
              <em data-status="kombo">Kombo{ratings[`kombo:${c.id}`]?.score ? `, Note ${ratings[`kombo:${c.id}`].score}` : ""}</em>
            </button></li>)}
          </ul>
        </section>

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Daten</h2>
          {entry ? <dl className="figure-facts">
            <div><dt>Kennung</dt><dd><code>{entry.id}</code>, {STATUS[entry.status]}</dd></div>
            <div><dt>Dauer</dt><dd>{entry.ms} ms ({Math.round(entry.ms / 1000 * FPS)} Bilder){entry.loop ? ", Dauerschleife" : ""}{scene?.oldDuration && entry.old ? `; bisher ${Math.round(scene.oldDuration * 1000)} ms` : ""}</dd></div>
            <div><dt>Übergang</dt><dd>{POSES[entry.start] ?? entry.start} → {POSES[entry.end] ?? entry.end}</dd></div>
            {entry.chain && <div><dt>Kette</dt><dd>Nächster Clip ab {entry.chain.out.ms} ms, Einstieg bei {entry.chain.in.ms} ms</dd></div>}
            {Object.entries(entry.markers).map(([kind, m]) => <div key={kind}><dt>{MARKERS[kind] ?? kind}</dt><dd>{list(m).map(x => `${x.ms} ms (Phase ${x.phase.toFixed(2).replace(".", ",")})`).join(", ")}</dd></div>)}
            <div><dt>Bisher</dt><dd>{entry.old ? <code>{entry.old}</code> : "kein Vorgänger"}</dd></div>
            <div><dt>Skelett</dt><dd>{familyOf(figure)}</dd></div>
            <div><dt>Quelle</dt><dd>{entry.source}{entry.note ? `. ${entry.note}` : ""}</dd></div>
          </dl> : combo && scene && "plan" in scene && scene.plan ? <dl className="figure-facts">
            <div><dt>Schritte</dt><dd>{combo.steps.map((s, i) => `${entryOf(s).name} ab ${Math.round(scene.plan!.starts[i] * 1000)} ms`).join(", ")}</dd></div>
            <div><dt>Kontakte</dt><dd>{scene.plan.contacts.map(c => `${Math.round(c.t * 1000)} ms`).join(", ")}</dd></div>
            <div><dt>Überblendung</dt><dd>{Math.round(combo.blend * 1000)} ms je Übergang</dd></div>
            <div><dt>Ziel</dt><dd>{target ? `Reagiert mit ${combo.reactions.map(r => entryOf(r).name).join(", ")}` : "ausgeblendet"}</dd></div>
          </dl> : null}
        </section>

        <section className="iw-card figure-card combat-pilot__rating">
          <h2 className="iw-plank iw-card__title">Bewertung</h2>
          <h3 id="pilot-score">{title}: Note</h3>
          <div className="combat-pilot__scores" role="group" aria-labelledby="pilot-score">
            {[1, 2, 3, 4, 5].map(n => <button key={n} className="figure-style" aria-label={`Note ${n} von 5`} aria-pressed={rating.score === n} onClick={() => rate({ score: rating.score === n ? undefined : n })}>{n}</button>)}
          </div>
          <p className="figure-style__note">5 = abnahmereif, 1 = neu machen.</p>
          <label className="combat-pilot__label" htmlFor="pilot-note">Anmerkung</label>
          <textarea id="pilot-note" className="combat-pilot__note" rows={2} value={rating.note ?? ""} onChange={event => rate({ note: event.target.value })}/>
          <div className="combat-pilot__copy">
            <span>{rated} von {ENTRIES.length + COMBOS.length} bewertet, nur auf diesem Gerät gespeichert.</span>
            <button className="figure-style" onClick={copy}>Bewertungen kopieren</button>
          </div>
          {copied && <p className="figure-style__note" role={copied === "failed" ? "alert" : "status"}>{copied === "ok" ? "Als Tabelle kopiert." : "Kopieren nicht möglich. Bitte die Noten abschreiben."}</p>}
        </section>
      </div>
    </div>
  </main>;
}

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import * as T from "three";
import { RIGGED_CHARACTERS, characterPortrait } from "../../shared/characters";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { useBackStep } from "../lib/backNavigation";
import { FPS, MILI_THEMES, THEMES, VERSION_NAMES, gameEntry, isBurn, isGrip, itemsOf, type Entry, type Grade, type Item, type Marker, type Pack, type Version, type VersionId } from "../figures/pilotThemes";
import { combatFile, loadClips } from "../three/animationStyles";
import { fightPack, loadFightClips } from "../three/fightPacks";
import { FORGE_FIGURES, LAB_FIGURES, OWN_FIGURES, isLabFigure, loadCharacterKit, type ClipSet, type FigureId } from "../three/riggedFigure";
import { PLAYER_COLORS } from "../three/sceneKit";
import { miliScene } from "../three/miliScene";
import { framesOf, specialScene } from "../three/specialScene";
import { acting, bakeSequence, burnScene, codexFile, comboSequence, createCombatPilotStage, finishScene, gripScene, miliStage, pilotFile, specialFoe, withFist, withVariants, type FinishSpec, type PilotCamera, type PilotFigure, type PilotLayout, type PilotScene, type PilotView } from "../three/combatPilot";
import "../styles/combatPilot.css";

/**
 * Combat animation pilot (docs/minigames/kampfanimationen-pilot.md): every fight animation of the games on the figures
 * of all skeletons, ordered by theme (src/figures/pilotThemes.ts), frame by frame and with markers, against its older
 * versions; special attacks with effects and an opponent, sequences, throws and fatalities for two, The Hot Mili with
 * her fire. A developer preview inside the figure gallery; grades stay on this device until copied.
 */

/** Figures with a combat pack: the shared kit skeleton and Max' skeleton. */
const FIGURES = OWN_FIGURES.filter(id => combatFile(id));
/** The forge figures load when picked, like in the gallery. */
const DRAFTS: readonly FigureId[] = FORGE_FIGURES;
/** Her skeleton plays no other pack, no other skeleton plays hers. */
const MILI: FigureId = "lab_mili";
const nameOf = (id: FigureId) => (RIGGED_CHARACTERS.find(c => c.id === id) ?? LAB_FIGURES.find(f => f.id === id))?.name ?? id;
/** The one long name breaks between its words. */
const longName = (name: string) => name.startsWith("TheGolden") ? <>TheGolden<wbr/>{name.slice(9)}</> : name;
const portraitOf = (id: FigureId) => isLabFigure(id) ? `/characters/lab/${id}.webp` : characterPortrait(id);
/** Who falls to a fatality, a throw or The Hot Mili's fire. */
const VICTIMS: readonly FigureId[] = ["rig_malik", ...DRAFTS];
const familyOf = (id: FigureId) => id === MILI ? "Eigenes Skelett (31 Knochen)" : combatFile(id) === "combat.max.glb" ? "Max-Skelett (27 Knochen)" : "Kit-Skelett (Quaternius)";

const MARKERS: Record<string, string> = {
  anticipation: "Ausholen endet", contact: "Kontakt", follow: "Durchziehen endet", recovery: "Erholung beginnt", footDown: "Fuß setzt auf",
  peak: "Höhepunkt", stable: "Stabil", pushOff: "Absprung", beat: "Takt", footUp: "Fuß oben", ground: "Bodenkontakt", pull: "Zug", vanish: "Verschwindet",
  puff: "Pups", gone: "Verschwindet", knee: "Knie", release: "Losgelassen"
};
const POSES: Record<string, string> = {
  GUARD: "Kampfhaltung", SHIELD: "Deckung", AIR: "Luft (gehockt)", Schrittstellung: "Schrittstellung", DUCK: "Ducken", SHIELD_LOW: "Tiefe Deckung",
  DOWN: "Am Boden", TUMBLE: "Taumel in der Luft", FALL: "Fallen", CROWNFALL: "Fallen, Faust oben", HOOKFALL: "Fallen nach dem Salto", STARFALL: "Fallen als Stern", SCHILD: "Schildhaltung", DIZZY: "Benommen", CHARGE: "Ladepose", GRIP: "Im Griff", BACKFALL: "Rückenlage", STOMP: "Stampfhaltung", VICTORY: "Siegerpose", TROPHY: "Siegerpose", HANGED: "Am Galgen", STATUE: "Erstarrt", DIVE: "Sturzflug", KICKFALL: "Trittflug"
};
const TABS = [["list", "Auswahl"], ["version", "Fassung"], ["figure", "Figur"], ["view", "Ansicht"], ["rate", "Bewerten"]] as const;
type Tab = typeof TABS[number][0];
const SPEEDS = [{ value: 1, text: "1×", label: "Normales Tempo" }, { value: .8, text: "80 %", label: "80 % Tempo" }, { value: .25, text: "¼×", label: "Viertel Tempo" }];
const CAMERAS: { id: PilotCamera; name: string }[] = [{ id: "side", name: "Seite" }, { id: "mirror", name: "Gegenseite" }, { id: "angle", name: "Schräg" }, { id: "front", name: "Vorne" }];
/** After a clip ends the last pose stays this long before the loop starts again. */
const HOLD = .35, COMBO_HOLD = .6, PAIR_HOLD = .9;
/** Fallback distance of the combo target (figures without limb chains); otherwise the stage spaces it per hit. */
const TARGET_Z = .86;

/** Marks of a big fatality on the timeline. */
const FINISH_MARKS: Record<string, [kind: string, label: string]> = {
  stand: ["footDown", "Galgen steht"], noose: ["pull", "Schlinge zu"], emerge: ["vanish", "Taucht wieder auf"], club: ["anticipation", "Keule"],
  knees: ["knee", "Auf den Knien"], pour: ["pull", "Gold fließt"], still: ["stable", "Erstarrt"], call: ["anticipation", "Hammer"]
};
const finishMarks = (f: FinishSpec): [string, number, string][] => [...Object.entries(f.moments).flatMap(([k, ms]): [string, number, string][] => FINISH_MARKS[k] ? [[FINISH_MARKS[k][0], ms, FINISH_MARKS[k][1]]] : []),
  ...f.blows.map((ms, i): [string, number, string] => ["contact", ms, ms === f.moments.burst ? "Zerplatzt" : ms === f.moments.stomp ? "Kopf zertreten" : `Schlag ${i + 1}`])].sort((a, b) => a[1] - b[1]);
const sec = (t: number) => `${t.toFixed(3).replace(".", ",")} s`;
const list = (m: Marker | Marker[]) => Array.isArray(m) ? m : [m];
interface Rating { score?: number; note?: string; speed?: number }
type Tick = { t: number; kind: string; label: string };

/** A pack to load, by the name under which its clips are kept. */
interface Source { key: string; load: () => Promise<ClipSet> }
const inFile = (file: string): Source => ({ key: file, load: () => loadClips(file) });
/** The packs a version needs on this figure; Codex sequences take their other steps from the stage. */
function sourcesOf(pack: Pack, figure: FigureId, whole = false): Source[] {
  if (pack.from === "spiel") return [{ key: `spiel:${fightPack(figure)}`, load: () => loadFightClips(figure) }];
  if (pack.from === "alt") return [inFile(combatFile(figure)!)];
  const stage = pilotFile(figure, pack.tier)!;
  return pack.from === "stage" ? [inFile(stage)] : whole ? [inFile(codexFile(stage)), inFile(stage)] : [inFile(codexFile(stage))];
}
/** What the games play: every opponent of a special attack answers with it. */
const PLAYED: Pack = { from: "spiel" };
/** What her opponents play when her fire hits them. */
const BURNT: Pack = { from: "stage", tier: "mili" };
/** A renamed copy so that two versions of one clip never share a mixer action; the Sonnenschmied closes his fist. */
function named(clip: T.AnimationClip | undefined, figure: FigureId, name: string) {
  return clip && withFist(figure, new T.AnimationClip(name, clip.duration, clip.tracks));
}
const other = (figure: FigureId): FigureId => figure === "rig_malik" ? "rig_kiki_komet" : "rig_malik";

/** The combo's attacker and, when enabled, its reacting target, spaced by the stage. */
function comboPlan(version: Version, attacker: T.AnimationClip[], target: T.AnimationClip[] | undefined, figure: FigureId) {
  const combo = version.combo!, plan = comboSequence(combo, version.step!, attacker, target, COMBO_HOLD);
  const figures: PilotFigure[] = [{ id: figure, color: PLAYER_COLORS[0], clip: withFist(figure, bakeSequence(`${version.id}:${combo.id}`, plan.steps, plan.length)) }];
  if (plan.reactions) figures.push({ id: other(figure), color: PLAYER_COLORS[1], z: TARGET_Z, facing: -1, clip: bakeSequence(`${version.id}:ziel:${combo.id}`, plan.reactions, plan.length) });
  const spacing = plan.reactions && plan.hits ? { attacker: 0, target: 1, hits: plan.hits } : undefined;
  return { figures, length: plan.length, contacts: plan.contacts, spacing, starts: plan.steps.map(s => s.start), entries: plan.steps.map(s => s.from) };
}

/** A one-colour symbol for the transport buttons; their names are the buttons' labels. */
function Icon({ d, stroke = false }: { d: string; stroke?: boolean }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"
    {...(stroke ? { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : { fill: "currentColor", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const })}><path d={d}/></svg>;
}

/** One option of a row; the chosen one is framed. */
function Choice({ on, set, disabled, children }: { on: boolean; set: () => void; disabled?: boolean; children: ReactNode }) {
  return <button className="figure-style" aria-pressed={on} disabled={disabled} onClick={set}>{children}</button>;
}

function readRatings(key: string): Record<string, Rating> {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { return {}; }
}
const STORES = [...new Set([...itemsOf(THEMES), ...itemsOf(MILI_THEMES)].flatMap(i => i.versions.flatMap(v => v.grade?.store ?? [])))];

export function CombatPilotView({ onBack, initial }: { onBack: () => void; initial?: FigureId }) {
  useBackStep(onBack);
  // Opened from a draft, the pilot starts with it (loaded already).
  const [figure, setFigure] = useState<FigureId>(() => [...FIGURES, ...DRAFTS, MILI].find(f => f === initial) ?? FIGURES[0]);
  const [rival, setRival] = useState<FigureId>("rig_malik");
  // Drafts load on first pick (not precached); until then the previous figure stays.
  const [draft, setDraft] = useState<{ id: FigureId; failed: boolean }>();
  const wantedFigure = useRef<Record<"figure" | "rival", FigureId | undefined>>({ figure: undefined, rival: undefined });
  const [tab, setTab] = useState<Tab>("list");
  const [first] = figure === MILI ? MILI_THEMES : THEMES, [themeId, setThemeId] = useState(first.id), [itemKey, setItemKey] = useState(first.groups[0].items[0].key);
  // `against` stays while one steps through a theme; the version starts anew with the first one (what the games play, unless a new one waits).
  const [versionId, setVersionId] = useState<VersionId>(), [againstId, setAgainstId] = useState<VersionId>(), [ratedId, setRatedId] = useState<VersionId>();
  const [phaseSync, setPhaseSync] = useState(false);
  const [effects, setEffects] = useState(true), [solid, setSolid] = useState(true), [target, setTarget] = useState(true);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [repeat, setRepeat] = useState(true);
  const [camera, setCamera] = useState<PilotCamera>("side");
  const [grid, setGrid] = useState(false);
  const [markersOn, setMarkersOn] = useState(true);
  const [sets, setSets] = useState<Record<string, ClipSet>>({});
  const [failed, setFailed] = useState<string>();
  const [mode, setMode] = useState<"loading" | "ready" | "flat">("loading");
  const [clock, setClock] = useState({ t: 0, ended: false });
  const [layout, setLayout] = useState<PilotLayout>("single");
  const [ratings, setRatings] = useState<Record<string, Record<string, Rating>>>(() => Object.fromEntries(STORES.map(s => [s, readRatings(s)])));
  const [copied, setCopied] = useState<"ok" | "failed">();
  const host = useRef<HTMLDivElement>(null), stage = useRef<ReturnType<typeof createCombatPilotStage>>(undefined), panel = useRef<HTMLDivElement>(null);
  const view = useRef<PilotView>({ paused, speed, repeat, camera, grid, effects, solid });
  view.current = { paused, speed, repeat, camera, grid, effects, solid };

  const themes = figure === MILI ? MILI_THEMES : THEMES, items = itemsOf(themes), theme = themes.find(t => t.id === themeId) ?? themes[0];
  // Mili has her own theme and sequences: where an item does not exist, the first one of its theme takes its place.
  const item: Item = items.find(i => i.key === itemKey) ?? theme.groups[0].items[0], position = items.indexOf(item);
  const version = item.versions.find(v => v.id === versionId) ?? item.versions[0], { combo, finish } = version;
  const { pair } = item, special = finish ? undefined : specialScene(item.special), title = version.name ?? item.name;
  const against = item.kind === "clip" ? item.versions.find(v => v.id === againstId && v !== version) : undefined;
  // In comparison the older version stands above or to the left; marks, effects and the opponent belong to the newer one.
  const [now, before] = against ? [version, against].sort((a, b) => item.versions.indexOf(a) - item.versions.indexOf(b)) : [version];
  // The version the item opens with stands on stage with effects and an opponent: what the games play, or a new clip that waits. So do the borrowed moves beside it.
  const entry = now.entry, staged = now === item.versions[0] || Boolean(now.acts), stagedSpecial = staged ? special : undefined;
  // The Hot Mili plays her own clips with her fire; some of them have an opponent who answers. Her two specials with scenes of the rules play those.
  const fire = figure === MILI && item.kind === "clip" && !special ? miliScene(item.key) : undefined, burns = isBurn(pair) || Boolean(fire?.foe && target);
  const rivalOf = pair || fire || finish ? rival : other(figure);
  const needed = [...sourcesOf(now.pack, figure, Boolean(combo)), ...(before ? sourcesOf(before.pack, figure) : []),
    ...(burns ? sourcesOf(BURNT, rival) : pair || finish ? sourcesOf(now.pack, rival) : stagedSpecial ? sourcesOf(PLAYED, rivalOf) : combo && target ? sourcesOf(now.pack, rivalOf, true) : [])];
  const missing = needed.filter(s => !sets[s.key]);

  useEffect(() => {
    let cancelled = false;
    for (const { key, load } of missing) load().then(set => { if (!cancelled) setSets(all => ({ ...all, [key]: set })); }, () => { if (!cancelled) setFailed(key); });
    return () => { cancelled = true; };
  }, [missing.map(s => s.key).join(" ")]);

  useEffect(() => {
    let cancelled = false;
    const fail = () => { if (!cancelled) setMode("flat"); };
    void loadCharacterKit([...FIGURES, figure], { lab: true }).then(() => {
      if (cancelled || !host.current) return;
      try {
        stage.current = createCombatPilotStage(host.current, () => view.current, { onTime: (t, ended) => setClock({ t, ended }), onLayout: setLayout, onError: fail });
        setMode("ready");
      } catch { fail(); }
    }).catch(fail);
    return () => { cancelled = true; stage.current?.dispose(); stage.current = undefined; };
  }, []);

  // The scene: one clip (or two versions in two views), a special attack, a sequence with its target, or two figures.
  const scene = useMemo(() => {
    if (mode !== "ready" || missing.length) return undefined;
    const clipsOf = (v: Version, id: FigureId) => {
      const [first, base] = sourcesOf(v.pack, id, Boolean(v.combo)).map(s => sets[s.key].clips);
      return base ? withVariants(base, first) : first;
    };
    const color = PLAYER_COLORS[0], own = clipsOf(now, figure), her = { id: figure, color, clips: own }, burnt = burns ? { id: rival, color: PLAYER_COLORS[1], clips: sets[sourcesOf(BURNT, rival)[0].key].clips } : undefined;
    if (combo) {
      const plan = comboPlan(now, own, target ? clipsOf(now, rivalOf) : undefined, figure);
      return { scene: { figures: plan.figures, length: plan.length, loops: false, split: false, center: target ? TARGET_Z / 2 : .3, width: target ? 2.7 : 2.1, spacing: plan.spacing,
        effects: figure === MILI ? { mili: combo.steps.flatMap((id, i) => { const own = miliScene(id); return own ? [{ id, scene: own, start: plan.starts[i], from: plan.entries[i] }] : []; }), foe: target ? 1 : undefined } : undefined } as PilotScene, plan, duration: plan.length };
    }
    if (finish) {
      const next = finishScene(finish, { ...her, path: gameEntry(finish.attacker).path }, { id: rival, color: PLAYER_COLORS[1], clips: clipsOf(now, rival), path: gameEntry(finish.victim).path });
      return { scene: next, duration: next.length };
    }
    if (isBurn(pair)) { const next = burnScene(pair, her, burnt!); return { scene: next, duration: next.length }; }
    if (fire) { const next = miliStage(item.key, `spiel:${item.key}`, her, burnt)!; return { scene: next, duration: next.length }; }
    if (isGrip(pair)) {
      const next = gripScene(pair, gameEntry, her, { id: rival, color: PLAYER_COLORS[1], clips: clipsOf(now, rival) });
      return { scene: next, duration: next.length };
    }
    if (pair) {
      const attack = named(own.find(c => c.name === pair.attacker), figure, `spiel:${pair.attacker}`)!, fall = named(clipsOf(now, rival).find(c => c.name === pair.victim), rival, `spiel:${pair.victim}`)!;
      return { scene: { figures: [{ id: figure, color, clip: attack, path: gameEntry(pair.attacker).path }, { id: rival, color: PLAYER_COLORS[1], clip: fall, path: gameEntry(pair.victim).path, z: pair.distance, facing: -1 }],
        length: attack.duration + PAIR_HOLD, loops: false, split: false, center: pair.distance / 2 + .05, width: 2.3, top: [[pair.headOff / 1000 - .5, 2.05], [pair.headOff / 1000 + .15, 2.62]], effects: { pair } } as PilotScene, duration: attack.duration + PAIR_HOLD };
    }
    // A special attack plays the clips of its scene, led through the moments of the rules.
    const played = (v: Version, clips: T.AnimationClip[]) => v.acts ? withFist(figure, acting(`${v.id}:${item.key}`, special![v.acts]!, clips, special!.length)) : named(clips.find(c => c.name === v.clip), figure, `${v.id}:${v.clip}`);
    const clip = played(now, own), old = before && played(before, clipsOf(before, figure));
    const figures: PilotFigure[] = [], pane = old ? 1 : 0;
    if (special) {
      const length = special.length, path = special.way && framesOf(special.way, length), turn = special.turned === undefined ? undefined : [special.turned, special.turned + .01] as const, way = { path, hidden: special.hidden, turn };
      // After its clip the figure stands in its guard again; the air clips give way to it as soon as they land.
      const d = clip?.duration ?? length, back = special.lands === undefined ? d : special.lands + .06;
      const act = now.acts || !staged ? clip! : bakeSequence(clip!.name, [{ clip: clip!, start: 0, from: 0, blend: 0 }, { clip: own.find(c => c.name === "fightIdle")!, start: back, from: 0, loop: true, blend: .22 }], length);
      if (old) figures.push({ id: figure, color, clip: old, rate: phaseSync ? old.duration / d : 1, pane: 0, ...way });
      figures.push({ id: figure, color, clip: !now.acts && staged ? withFist(figure, act) : act, pane, ...way });
      const foes = stagedSpecial && sets[sourcesOf(PLAYED, rivalOf)[0].key].clips;
      // An ulti takes two.
      const duel = foes && (target || special.ulti);
      if (duel) figures.push(...specialFoe(special, { id: rivalOf, color: PLAYER_COLORS[1], clips: foes }, pane));
      return { scene: { figures, length, loops: false, split: Boolean(old), center: (special.from + special.to) / 2, width: special.to - special.from, view: special.view, top: special.top,
        effects: foes && (figure === MILI && now.acts === "act" && special.fire ? { mili: [{ id: special.fire.id, scene: { ...special, cast: special.fire.cast, clip: length } }], foe: duel ? figures.length - 1 : undefined } : { special: { id: item.special!, scene: special, of: pane, foe: duel ? figures.length - 1 : undefined, guard: foes.find(c => c.name === "fightIdle"), clips: own } }) } as PilotScene, duration: length };
    }
    const loop = Boolean(item.versions[0].entry?.loop), d = clip!.duration, o = old?.duration ?? d, path = entry?.path;
    if (old) figures.push({ id: figure, color, clip: old, loop, rate: phaseSync ? o / d : 1, pane: 0, path: before!.entry?.path });
    figures.push({ id: figure, color, clip: clip!, loop, pane, path });
    const length = (phaseSync ? d : Math.max(d, o)) + HOLD, far = path?.at(-1)![0] ?? 0;
    return { scene: { figures, length, loops: loop, split: Boolean(old), center: .3 + far / 2, width: 2.1 + Math.abs(far), top: path ? 1.75 + Math.max(...path.map(p => p[1])) : undefined, effects: entry?.ground ? { slam: list(entry.markers.contact)[0].ms / 1000 } : undefined } as PilotScene, duration: loop ? d : length };
  }, [mode, sets, item, now, before, figure, rival, target, phaseSync]);

  useEffect(() => {
    if (scene && stage.current) { stage.current.show(scene.scene); setPaused(false); }
  }, [scene, effects, solid]);

  const pick = (id: FigureId, role: "figure" | "rival") => {
    const show = role === "rival" ? setRival : setFigure;
    wantedFigure.current[role] = id;
    if (!isLabFigure(id)) { show(id); setDraft(undefined); return; }
    setDraft({ id, failed: false });
    loadCharacterKit([id], { lab: true }).then(() => { if (wantedFigure.current[role] === id) { show(id); setDraft(undefined); } }, () => { if (wantedFigure.current[role] === id) setDraft({ id, failed: true }); });
  };
  const choose = (next: Item) => { setItemKey(next.key); setVersionId(undefined); setThemeId(themes.find(t => itemsOf([t]).includes(next))!.id); };
  // Stepping through keeps the chosen tile in sight.
  useEffect(() => {
    const box = panel.current, tile = box?.querySelector<HTMLElement>(".combat-pilot__clip[aria-pressed=true]"); if (!box || !tile) return;
    const { top, bottom } = tile.getBoundingClientRect(), frame = box.getBoundingClientRect();
    if (bottom > frame.bottom - 12) box.scrollTop += bottom - frame.bottom + 12; else if (top < frame.top + 8) box.scrollTop -= frame.top + 8 - top;
  }, [item, tab]);

  const shows = Boolean(pair || entry?.ground || special || finish || fire || (combo && figure === MILI));
  const live = Boolean(scene), loops = Boolean(scene?.scene.loops);
  const length = scene?.duration ?? 1, t = loops ? clock.t % length : Math.min(clock.t, length);
  const seek = (to: number) => { setPaused(true); stage.current?.seek(Math.max(0, Math.min(length, to))); };
  const step = (frames: number) => seek(Math.round((t + frames / FPS) * FPS) / FPS);
  const toggle = () => {
    if (paused && clock.ended) stage.current?.seek(0);
    setPaused(p => !p);
  };

  // Marks on the timeline: contacts of a sequence, the moments of a special attack or of two figures, otherwise the clip's own.
  const ticks = useMemo((): Tick[] => {
    const at = (kind: string, ms: number, label: string) => ({ t: ms / 1000, kind, label });
    if (combo) return scene && "plan" in scene && scene.plan ? scene.plan.contacts.map((c, i) => ({ t: c.t, kind: "contact", label: `Kontakt ${i + 1}` })) : [];
    if (finish) return finishMarks(finish).map(([kind, ms, label]) => at(kind, ms, label));
    if (isBurn(pair)) return [at("puff", pair.puff[0], "Pups"), at("anticipation", pair.kiss, "Luftkuss"), at("contact", pair.ignite, "Explosion"), at("stable", pair.bones, "Nur noch Knochen"), at("footDown", pair.collapse, "Fällt zusammen")];
    if (isGrip(pair)) return [at("contact", pair.from, "Griff"), at("footDown", pair.release, "Losgelassen")];
    if (pair) return [...list(gameEntry(pair.attacker).markers.contact).map((m, i) => at("contact", m.ms, `Kontakt ${i + 1}`)), at("footDown", pair.headCaught, "Gefangen")];
    if (special?.marks) return special.marks;
    return entry ? Object.entries(entry.markers).flatMap(([kind, m]) => list(m).map(x => at(kind, x.ms, MARKERS[kind] ?? kind))) : [];
  }, [entry, combo, pair, scene, special, finish]);
  const frames = Math.floor(length * FPS + 1e-6), frameNow = Math.min(frames, Math.round(t * FPS));
  // By frame, like the slider: marks are whole milliseconds and lie a hair beside their frame.
  const near = ticks.find(k => Math.min(frames, Math.round(k.t * FPS)) === frameNow);
  const phaseName = (() => {
    if (near || !entry || combo || pair) return near?.label;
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

  // Grades: every version keeps its own under the key it has had since its stage was new.
  const ratingOf = (g: Grade | undefined): Rating => g && ratings[g.store]?.[g.key] || {};
  const gradable = [now, before].filter((v): v is Version & { grade: Grade } => Boolean(v?.grade)), rated = gradable.find(v => v.id === ratedId) ?? gradable[0], rating = ratingOf(rated?.grade);
  const rate = (patch: Rating) => {
    setCopied(undefined);
    const { store, key } = rated.grade, next = { ...ratings[store], [key]: { ...rating, ...patch, speed: "score" in patch ? speed : rating.speed } };
    try { localStorage.setItem(store, JSON.stringify(next)); } catch { /* private mode: keeps them for this visit */ }
    setRatings(all => ({ ...all, [store]: next }));
  };
  const graded = items.flatMap(i => i.versions.flatMap(v => { const r = ratingOf(v.grade); return r.score || r.note?.trim() ? [{ i, v, r }] : []; }));
  const copy = () => {
    const rows = graded.map(({ i, v, r }) => `| ${i.name} | \`${i.key}\` | ${VERSION_NAMES[v.id]} | ${r.score ?? "–"} | ${r.score && r.speed ? `${100 * r.speed} %` : "–"} | ${(r.note ?? "").replace(/\s+/g, " ").replace(/\|/g, "/")} |`);
    const text = [`Bewertung Kampfanimationen${figure === MILI ? `, ${nameOf(MILI)}` : ""}`, "", "| Animation | Kennung | Fassung | Note | Tempo | Anmerkung |", "| --- | --- | --- | --- | --- | --- |", ...rows].join("\n");
    navigator.clipboard?.writeText(text).then(() => setCopied("ok"), () => setCopied("failed")) ?? setCopied("failed");
  };

  const lengthOf = (v: Version) => v.finish ? `${gameEntry(v.finish.attacker).ms} ms` : v.entry ? `${v.entry.ms} ms` : v.acts === "act" ? "geliehene Bewegung" : v.id === "vorher" ? "vor dem Pilot" : "";
  const status = mode === "loading" ? "Figuren werden geladen …" : failed ? "Animationen ließen sich nicht laden. Verbindung prüfen und die Ansicht neu öffnen."
    : draft ? draft.failed ? `${nameOf(draft.id)} ließ sich nicht laden. Verbindung prüfen und erneut tippen.` : `${nameOf(draft.id)} wird geladen …`
    : !scene ? "Animationen laden …" : pair || finish ? `${nameOf(figure)} gegen ${nameOf(rival)}` : `${nameOf(figure)}${!before && now.id !== "spiel" ? `, ${VERSION_NAMES[now.id]}` : ""}`;

  return <main className="page iw-menu figure-gallery combat-pilot" data-mode={mode} data-theme={theme.id} data-item={item.key} data-version={now.id} data-against={before?.id ?? ""}>
    <IslandWorld/>
    <ScreenHeader title="Kampf-Pilot" onBack={onBack}/>
    <div className="figure-gallery__layout">
      <section className="figure-stage combat-pilot__stage" aria-label="Bühne">
        <div className="figure-stage__canvas combat-pilot__canvas" ref={host} role="img" aria-label={`3D-Ansicht: ${title}, ${nameOf(figure)}`} hidden={mode === "flat"}/>
        {mode === "flat" && <p className="combat-pilot__flat" role="alert">3D-Ansicht auf diesem Gerät nicht verfügbar.</p>}
        <div className="combat-pilot__bar">
          <button className="figure-tool" aria-label="Vorige Animation" onClick={() => choose(items[(position + items.length - 1) % items.length])}><Icon d="M15 5l-7 7 7 7" stroke/></button>
          <p role="status" data-loading={!live || Boolean(failed)}><strong>{title}</strong><span>{status}</span></p>
          <button className="figure-tool" aria-label="Nächste Animation" onClick={() => choose(items[(position + 1) % items.length])}><Icon d="M9 5l7 7-7 7" stroke/></button>
        </div>
        {live && before && <div className="combat-pilot__panes" data-layout={layout} aria-hidden="true"><span>{VERSION_NAMES[before.id]}</span><span>{VERSION_NAMES[now.id]}</span></div>}
      </section>

      <div className="combat-pilot__transport">
        <div className="combat-pilot__timeline">
          <input type="range" min={0} max={frames} step={1} value={frameNow} disabled={!live} aria-label="Zeitpunkt in Bildern"
            aria-valuetext={`${sec(t)}, Bild ${frameNow} von ${frames}`} onChange={(event: ChangeEvent<HTMLInputElement>) => seek(Number(event.target.value) / FPS)}/>
          {markersOn && <ol className="combat-pilot__ticks" aria-label="Marken">
            {ticks.map((k, i) => <li key={i} data-kind={k.kind} style={{ left: `${k.t * FPS / frames * 100}%` }} title={`${k.label} ${sec(k.t)}`}><span className="combat-pilot__hidden">{k.label} bei {sec(k.t)}</span></li>)}
          </ol>}
        </div>
        <p className="combat-pilot__clock"><span>{sec(t)}</span>{markersOn && live && phaseName && <strong className="combat-pilot__phase" data-kind={near?.kind ?? ""}>{phaseName}</strong>}<span>Bild {frameNow} / {frames}</span></p>
        <div className="combat-pilot__buttons">
          <button className="figure-tool" disabled={!live} aria-label="Neustart" title="Neustart" onClick={() => { stage.current?.seek(0); setPaused(false); }}><Icon d="M6 5v14M19 5 9 12l10 7z"/></button>
          <button className="figure-tool" disabled={!live} aria-label="Ein Bild zurück" title="Ein Bild zurück" onClick={() => step(-1)}><Icon d="M17 5 7 12l10 7zM6 5v14"/></button>
          <button className="figure-tool combat-pilot__play" disabled={!live} aria-label={paused ? "Abspielen" : "Pause"} onClick={toggle}>{paused ? <Icon d="M8 5v14l11-7z"/> : <Icon d="M7 5h4v14H7zM13 5h4v14h-4z"/>}</button>
          <button className="figure-tool" disabled={!live} aria-label="Ein Bild vor" title="Ein Bild vor" onClick={() => step(1)}><Icon d="M7 5l10 7-10 7zM18 5v14"/></button>
          <div className="figure-tempo" role="group" aria-label="Tempo">
            {SPEEDS.map(s => <button key={s.value} className="figure-tool" disabled={!live} aria-label={s.label} aria-pressed={speed === s.value} onClick={() => setSpeed(s.value)}>{s.text}</button>)}
          </div>
        </div>
      </div>

      <div className="combat-pilot__tabs" role="tablist" aria-label="Kampf-Pilot">
        {TABS.map(([id, name]) => <button key={id} role="tab" id={`pilot-tab-${id}`} aria-selected={tab === id} aria-controls="pilot-panel" onClick={() => { setTab(id); panel.current?.scrollTo(0, 0); }}>{name}</button>)}
      </div>
      <div className="combat-pilot__panel figure-card" id="pilot-panel" role="tabpanel" aria-labelledby={`pilot-tab-${tab}`} ref={panel}>
        {tab === "list" && <>
          <div className="combat-pilot__themes" role="group" aria-label="Thema">
            {themes.map(x => <button key={x.id} aria-pressed={x === theme} onClick={() => setThemeId(x.id)}>{x.name}</button>)}
          </div>
          {theme.groups.map(g => <section key={g.name}>
            <h3>{g.name}</h3>
            <ul className="combat-pilot__clips">
              {g.items.map(i => { const { score } = ratingOf(i.versions[0].grade); return <li key={i.key}><button className="combat-pilot__clip" aria-pressed={i === item} onClick={() => choose(i)}><span>{i.name}</span>{score && <small>Note {score}</small>}</button></li>; })}
            </ul>
          </section>)}
        </>}

        {tab === "version" && <>
          <h3 id="pilot-version">Fassung</h3>
          <div className="figure-styles" role="group" aria-labelledby="pilot-version">
            {item.versions.map(v => <Choice key={v.id} on={v === version} set={() => { setVersionId(v.id); if (v.id === againstId) setAgainstId(undefined); }}>{VERSION_NAMES[v.id]}{v.name && v.name !== item.name ? `: ${v.name}` : ""}<small>{lengthOf(v)}</small></Choice>)}
          </div>
          {item.versions[0].id !== "spiel" && <p className="figure-style__note">Die neue Fassung wartet auf Abnahme. Im Spiel läuft noch die bisherige.</p>}
          {item.versions.length < 2 ? <p className="figure-style__note">{item.name} gibt es nur in dieser Fassung.</p> : combo ? <p className="figure-style__note">Eine Folge läuft ganz in der gewählten Fassung, auch das Ziel.</p>
            : item.versions[0].finish ? <p className="figure-style__note">Zum Vergleich oben zwischen beiden wechseln. Nebeneinander laufen sie nicht.</p> : <>
            <h3 id="pilot-against">Daneben zeigen</h3>
            <div className="figure-styles" role="group" aria-labelledby="pilot-against">
              <Choice on={!against} set={() => setAgainstId(undefined)}>Nichts</Choice>
              {item.versions.filter(v => v !== version).map(v => <Choice key={v.id} on={v === against} set={() => setAgainstId(v.id)}>{VERSION_NAMES[v.id]}<small>{lengthOf(v)}</small></Choice>)}
            </div>
            {against && <>
              <h3 id="pilot-sync">Abgleich</h3>
              <div className="figure-styles figure-styles--mode" role="group" aria-labelledby="pilot-sync">
                <Choice on={!phaseSync} set={() => setPhaseSync(false)}>Gleicher Start<small>echte Dauer</small></Choice>
                <Choice on={phaseSync} set={() => setPhaseSync(true)}>Gleiche Phase<small>auf die Dauer der neueren gestreckt</small></Choice>
              </div>
            </>}
          </>}
        </>}

        {tab === "figure" && <>
          {(pair || finish || fire?.foe) && <>
            <h3 id="pilot-rival">Gegner</h3>
            <div className="figure-styles" role="group" aria-labelledby="pilot-rival">
              {VICTIMS.map(id => <Choice key={id} on={rival === id} set={() => pick(id, "rival")}>{nameOf(id)}</Choice>)}
            </div>
          </>}
          {[{ name: "Eigene Figuren", ids: FIGURES }, { name: "Entwürfe", ids: [...DRAFTS, MILI] }].map(group => <section key={group.name}>
            <h3 id={`pilot-${group.name}`}>{group.name}</h3>
            <div className="combat-pilot__figures" role="group" aria-labelledby={`pilot-${group.name}`}>
              {group.ids.map(id => <button key={id} className="figure-pick" aria-pressed={id === figure} aria-busy={draft?.id === id && !draft.failed} onClick={() => pick(id, "figure")}>
                <img src={portraitOf(id)} alt="" width="40" height="42" draggable={false}/><span>{longName(nameOf(id))}</span>
              </button>)}
            </div>
          </section>)}
        </>}

        {tab === "view" && <>
          <h3 id="pilot-camera">Kamera</h3>
          <div className="figure-styles combat-pilot__cameras" role="group" aria-labelledby="pilot-camera">
            {CAMERAS.map(c => <Choice key={c.id} on={camera === c.id} set={() => setCamera(c.id)}>{c.name}</Choice>)}
          </div>
          <h3 id="pilot-help">Einblenden</h3>
          <div className="figure-styles" role="group" aria-labelledby="pilot-help">
            <Choice on={target && Boolean(combo || special?.foe || fire?.foe)} disabled={!combo && !special?.foe && !fire?.foe} set={() => setTarget(v => !v)}>Gegner</Choice>
            <Choice on={effects && shows} disabled={!shows} set={() => setEffects(v => !v)}>Effekte</Choice>
            <Choice on={markersOn} set={() => setMarkersOn(v => !v)}>Marken</Choice>
            <Choice on={grid} set={() => setGrid(v => !v)}>Bodenraster</Choice>
            <Choice on={solid} set={() => setSolid(v => !v)}>Feste Körper</Choice>
            <Choice on={repeat} set={() => setRepeat(v => !v)}>Schleife</Choice>
          </div>
          <p className="figure-style__note">Marken auf der Zeitleiste: Gold Kontakt, Violett Ausholen endet, Grau Erholung beginnt, Weiß Fuß- und Trefferereignisse.</p>
        </>}

        {tab === "rate" && <>
          {gradable.length > 1 && <div className="figure-styles figure-styles--mode" role="group" aria-label="Fassung bewerten">
            {gradable.map(v => <Choice key={v.id} on={v === rated} set={() => setRatedId(v.id)}>{VERSION_NAMES[v.id]}<small>Note {ratingOf(v.grade).score ?? "–"}</small></Choice>)}
          </div>}
          {rated ? <>
            <h3 id="pilot-score">{item.name}{rated.id === "spiel" ? "" : `, ${VERSION_NAMES[rated.id]}`}: Note</h3>
            <div className="combat-pilot__scores" role="group" aria-labelledby="pilot-score">
              {[1, 2, 3, 4, 5].map(n => <button key={n} className="figure-style" aria-label={`Note ${n} von 5`} aria-pressed={rating.score === n} onClick={() => rate({ score: rating.score === n ? undefined : n })}>{n}</button>)}
            </div>
            <p className="figure-style__note">5 = abnahmereif, 1 = neu machen.{rating.score && rating.speed ? ` Bei ${rating.speed * 100} % bewertet.` : ""}</p>
            <label className="combat-pilot__label" htmlFor="pilot-note">Anmerkung</label>
            <textarea id="pilot-note" className="combat-pilot__note" rows={2} value={rating.note ?? ""} onChange={event => rate({ note: event.target.value })}/>
          </> : <p className="figure-style__note">Die Fassung vor dem Pilot wird nicht bewertet.</p>}
          <div className="combat-pilot__copy">
            <span>{graded.length === 1 ? "1 Bewertung" : `${graded.length} Bewertungen`}, nur auf diesem Gerät gespeichert.</span>
            <button className="figure-style" disabled={!graded.length} onClick={copy}>Bewertungen kopieren</button>
          </div>
          {copied && <p className="figure-style__note" role={copied === "failed" ? "alert" : "status"}>{copied === "ok" ? "Als Tabelle kopiert." : "Kopieren nicht möglich. Bitte die Noten abschreiben."}</p>}
          <h3>Daten</h3>
          <dl className="figure-facts">{facts({ item, now, entry, figure, ticks, combo: scene && "plan" in scene ? scene.plan : undefined, target }).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        </>}
      </div>
    </div>
  </main>;
}

const ms = (t: number) => `${Math.round(t * 1000)} ms`;
/** What a developer reads off an animation: names, times and where it comes from. */
function facts({ item, now, entry, figure, ticks, combo: plan, target }: { item: Item; now: Version; entry?: Entry; figure: FigureId; ticks: Tick[]; combo?: { starts: number[]; contacts: { t: number }[] }; target: boolean }): [string, ReactNode][] {
  const { pair, move } = item, { combo } = now, clipName = (id: string) => gameEntry(id).name, moments = (): [string, string][] => ticks.map(k => [k.label, ms(k.t)]);
  const skeleton: [string, string] = ["Skelett", familyOf(figure)];
  if (now.finish) return [["Kennung", <span key="id"><code>{now.finish.attacker}</code> und <code>{now.finish.victim}</code></span>], ["Dauer", `${gameEntry(now.finish.attacker).ms} ms`], ["Abstand", `${now.finish.distance.toFixed(2).replace(".", ",")} m am Anfang`], ...moments(), skeleton, ["Quelle", `${gameEntry(now.finish.attacker).source}. ${gameEntry(now.finish.attacker).note}`]];
  if (move && now.acts !== "own") return [["Kennung", <code key="id">{item.key}</code>], ["Dauer", `${move.ms} ms`], ...moments(), skeleton, ["Quelle", `Ablauf nach den Spielregeln von Golden Kombat. ${move.note}`]];
  if (pair) return [["Kennung", <span key="id"><code>{pair.attacker}</code> und <code>{pair.victim}</code></span>], ["Abstand", `${pair.distance.toFixed(2).replace(".", ",")} m`], ...moments(),
    ...(isGrip(pair) ? [] : isBurn(pair) ? [["Gaswolke", `von ${pair.puff[0]} bis ${pair.puff[1]} ms`]] as [string, string][] : [["Boden bricht", pair.holes.map(x => `${x} ms`).join(", ")], ["Kopf", `löst sich bei ${pair.headOff} ms, gefangen bei ${pair.headCaught} ms`]] as [string, string][]), skeleton];
  if (combo) return [["Schritte", combo.steps.map((s, i) => `${clipName(s)}${plan ? ` ab ${ms(plan.starts[i])}` : ""}`).join(", ")], ["Kontakte", plan ? plan.contacts.map(c => ms(c.t)).join(", ") : "–"], ["Überblendung", `${ms(combo.blend)} je Übergang`],
    ["Ziel", target ? `Reagiert mit ${combo.reactions.map(clipName).join(", ")}` : "ausgeblendet"], ...(target && combo.idle ? [["Ausgang", `${clipName(combo.idle)}${combo.between ? `, zwischen den Treffern ${clipName(combo.between)}` : ""}`]] as [string, string][] : []),
    ...(target && combo.after ? [["Danach", combo.after.map(clipName).join(", dann ")]] as [string, string][] : []), ...(combo.pause ? [["Pause", `${ms(combo.pause)} zwischen den Schritten`]] as [string, string][] : []), skeleton];
  if (!entry) return [["Kennung", <code key="id">{now.clip}</code>], ["Quelle", "Clip der Spiele vor dem Pilot, ohne Marken"], skeleton];
  return [["Kennung", <code key="id">{entry.id}</code>], ["Dauer", `${entry.ms} ms (${Math.round(entry.ms / 1000 * FPS)} Bilder)${entry.loop ? ", Dauerschleife" : ""}`], ["Übergang", `${POSES[entry.start] ?? entry.start} → ${POSES[entry.end] ?? entry.end}`],
    ...(entry.chain ? [["Kette", `Nächster Clip ab ${entry.chain.out.ms} ms, Einstieg bei ${entry.chain.in.ms} ms`]] as [string, string][] : []),
    ...Object.entries(entry.markers).map(([kind, m]): [string, string] => [MARKERS[kind] ?? kind, list(m).map(x => `${x.ms} ms (Phase ${x.phase.toFixed(2).replace(".", ",")})`).join(", ")]),
    skeleton, ["Quelle", `${entry.source}${entry.note ? `. ${entry.note}` : ""}`]];
}

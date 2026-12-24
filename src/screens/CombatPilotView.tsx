import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import * as T from "three";
import { RIGGED_CHARACTERS, characterPortrait, type RiggedCharacterId } from "../../shared/characters";
import { IslandWorld } from "../components/IslandWorld";
import { ScreenHeader } from "../components/ScreenHeader";
import { useBackStep } from "../lib/backNavigation";
import codex1 from "../figures/combatPilotCodex.json";
import codex2 from "../figures/combatPilot2Codex.json";
import catalog1 from "../figures/combatPilot.json";
import catalog2 from "../figures/combatPilot2.json";
import catalog3 from "../figures/combatPilot3.json";
import catalog4 from "../figures/combatPilot4.json";
import catalog5 from "../figures/combatPilot5.json";
import catalog6 from "../figures/combatPilot6.json";
import catalogMili from "../figures/combatPilotMili.json";
import { combatFile, loadClips } from "../three/animationStyles";
import { BASE_HUMANS, FORGE_FIGURES, LAB_FIGURES, isLabFigure, loadCharacterKit, type ClipSet, type FigureId } from "../three/riggedFigure";
import { PLAYER_COLORS } from "../three/sceneKit";
import type { Limb } from "../three/bodyContact";
import type { PairSpec } from "../three/fatality";
import { miliScene, type BurnSpec } from "../three/miliScene";
import { framesOf, specialScene, type SpecialId } from "../three/specialScene";
import { bakeSequence, burnScene, codexFile, comboSequence, createCombatPilotStage, gripScene, miliStage, pilotFile, specialFoe, withFist, withVariants, type ComboSpec, type GripSpec, type PilotCamera, type PilotFigure, type PilotLayout, type PilotScene, type PilotTier, type PilotView } from "../three/combatPilot";
import "../styles/combatPilot.css";

/**
 * Combat animation pilot (docs/minigames/kampfanimationen-pilot.md): every pilot clip of all
 * stages on the figures of both skeletons, against its predecessor, frame by frame, with markers,
 * the combos of stage 1, the sequences of the later stages, the fatality of stage 4 and The Hot Mili's fire. A developer preview inside the figure
 * gallery; ratings stay on this device until copied.
 */
interface Marker { ms: number; phase: number }
interface Entry {
  id: string; name: string; category: string; status: string; old: string | null; ms: number; loop: boolean;
  start: string; end: string; source: string; note: string; markers: Record<string, Marker | Marker[]>; chain?: { out: Marker; in: Marker };
  /** Striking forearm or shin (L lead, R rear). */
  limb?: Limb;
  /** Stage whose pilot clip is the predecessor (default: the game's old combat pack). */
  oldStage?: PilotTier;
  /** Way of the figure (forward, up) per frame; the blow breaks the ground. */
  path?: number[][]; ground?: boolean;
}
interface Combo extends ComboSpec { id: string; name: string }
/** Two figures on one timeline: a fatality, a throw (the victim is held until its release) or The Hot Mili's fatality. */
type DuoSpec = PairSpec | GripSpec | BurnSpec;
const isBurn = (pair: DuoSpec | undefined): pair is BurnSpec => Boolean(pair && "ignite" in pair);
const isGrip = (pair: DuoSpec | undefined): pair is GripSpec => Boolean(pair && "release" in pair);
interface Tier { entries: Entry[]; combos: Combo[]; categories: string[]; ratingsKey: string; pairs?: DuoSpec[] }
/** Stage 1: the attacks with their combos; stage 2: movement, defence, reactions and round end with test sequences; stage 3: the moves the games still borrow a clip for; stage 4: three attacks anew, a special attack and a fatality for two; stage 5: guard, charging, blows and throws as the games play them; stage 6: the specials of Golden Kombat that still borrow a clip; 7: The Hot Mili's own clips with her fire, her opponents and her fatality. */
const TIERS: Record<PilotTier, Tier> = {
  1: { entries: catalog1.clips as unknown as Entry[], combos: catalog1.combos as Combo[], categories: catalog1.categories, ratingsKey: "gsg-combat-pilot-ratings" },
  2: { entries: catalog2.clips as unknown as Entry[], combos: catalog2.combos as Combo[], categories: catalog2.categories, ratingsKey: "gsg-combat-pilot2-ratings" },
  3: { entries: catalog3.clips as unknown as Entry[], combos: catalog3.combos as Combo[], categories: catalog3.categories, ratingsKey: "gsg-combat-pilot3-ratings" },
  4: { entries: catalog4.clips as unknown as Entry[], combos: catalog4.combos as Combo[], categories: catalog4.categories, ratingsKey: "gsg-combat-pilot4-ratings", pairs: catalog4.pairs as PairSpec[] },
  5: { entries: catalog5.clips as unknown as Entry[], combos: catalog5.combos as Combo[], categories: catalog5.categories, ratingsKey: "gsg-combat-pilot5-ratings", pairs: catalog5.pairs as GripSpec[] },
  6: { entries: catalog6.clips as unknown as Entry[], combos: catalog6.combos as Combo[], categories: catalog6.categories, ratingsKey: "gsg-combat-pilot6-ratings" },
  7: { entries: catalogMili.clips as unknown as Entry[], combos: catalogMili.combos as Combo[], categories: catalogMili.categories, ratingsKey: "gsg-combat-pilot-mili-ratings", pairs: catalogMili.pairs as unknown as BurnSpec[] }
};
const TIER_IDS = [1, 2, 3, 4, 5, 6, 7] as const, TIER_NOTES: Record<PilotTier, string> = { 1: "Angriffe und Kombos", 2: "Bewegung, Abwehr, Reaktionen", 3: "Bisher geliehene Züge", 4: "Neue Fassungen, Spezial, Fatality", 5: "Haltung, Schläge, Würfe im Spiel", 6: "Spezialangriffe Golden Kombat", 7: "Eigene Schläge, Feuer, Fatality" };
const byTier = <V,>(make: (tier: PilotTier) => V) => Object.fromEntries(TIER_IDS.map(t => [t, make(t)])) as Record<PilotTier, V>;
const CODEX: Record<PilotTier, Entry[]> = { 1: codex1.clips as unknown as Entry[], 2: codex2.clips as unknown as Entry[], 3: [], 4: [], 5: [], 6: [], 7: [] };
const FPS = catalog1.fps;
/** Clips a sequence's target plays that are not pilot entries themselves. */
const SUPPORT_NAMES: Record<string, string> = { fightIdle: "Kampfhaltung", blockHigh: "Deckung oben", jumpStart: "Absprung" };

/** Figures with a combat pack: the shared kit skeleton and Max' skeleton. */
const FIGURES: RiggedCharacterId[] = RIGGED_CHARACTERS.filter(c => combatFile(c.id)).map(c => c.id);
/** The forge figures load when picked, like in the gallery. */
const DRAFTS: readonly FigureId[] = FORGE_FIGURES;
/** The last stage is hers alone: her skeleton plays no other pack, no other skeleton plays hers. Admins only, like in the gallery. */
const MILI: FigureId = "lab_mili", MILI_TIER: PilotTier = 7;
const nameOf = (id: FigureId) => (RIGGED_CHARACTERS.find(c => c.id === id) ?? LAB_FIGURES.find(f => f.id === id))?.name ?? id;
const portraitOf = (id: FigureId) => isLabFigure(id) ? `/characters/lab/${id}.png` : characterPortrait(id);
/** Who falls to a fatality: a base human (another one than the winner) or a draft. */
const VICTIMS: readonly FigureId[] = ["rig_malik", ...DRAFTS];
const familyOf = (id: FigureId) => id === MILI ? "Eigenes Skelett (31 Knochen)" : combatFile(id) === "combat.max.glb" ? "Max-Skelett (27 Knochen)" : "Kit-Skelett (Quaternius)";

const MARKERS: Record<string, string> = {
  anticipation: "Ausholen endet", contact: "Kontakt", follow: "Durchziehen endet", recovery: "Erholung beginnt", footDown: "Fuß setzt auf",
  peak: "Höhepunkt", stable: "Stabil", pushOff: "Absprung", beat: "Takt", footUp: "Fuß oben", ground: "Bodenkontakt", pull: "Zug", vanish: "Verschwindet", puff: "Pups"
};
const STATUS: Record<string, string> = { neu: "Neu", verbessert: "Verbessert", behalten: "Behalten" };
const POSES: Record<string, string> = {
  GUARD: "Kampfhaltung", SHIELD: "Deckung", AIR: "Luft (gehockt)", Schrittstellung: "Schrittstellung", DUCK: "Ducken", SHIELD_LOW: "Tiefe Deckung",
  DOWN: "Am Boden", TUMBLE: "Taumel in der Luft", DIZZY: "Benommen", CHARGE: "Ladepose", GRIP: "Im Griff", BACKFALL: "Rückenlage", STOMP: "Stampfhaltung", VICTORY: "Siegerpose", DIVE: "Sturzflug", KICKFALL: "Trittflug"
};
const SPEEDS = [{ value: 1, text: "1×", label: "Normales Tempo" }, { value: .8, text: "80 %", label: "80 % Tempo" }, { value: .25, text: "¼×", label: "Viertel Tempo" }];
const CAMERAS: { id: PilotCamera; name: string }[] = [{ id: "side", name: "Seite" }, { id: "mirror", name: "Gegenseite" }, { id: "angle", name: "Schräg" }, { id: "front", name: "Vorne" }];
/** After a clip ends the last pose stays this long before the loop starts again. */
const HOLD = .35, COMBO_HOLD = .6, PAIR_HOLD = .9;
/** Fallback distance of the combo target (figures without limb chains); otherwise the stage spaces it per hit. */
const TARGET_Z = .86;

const sec = (t: number) => `${t.toFixed(3).replace(".", ",")} s`;
const short = (t: number) => `${t.toFixed(2).replace(".", ",")} s`;
const list = (m: Marker | Marker[]) => Array.isArray(m) ? m : [m];
type Selection = { kind: "clip" | "combo" | "pair"; id: string };
type Compare = "neu" | "alt" | "beide";
interface Rating { score?: number; note?: string; speed?: number }

/** A renamed copy so the old and the new clip of one id never share a mixer action; the Sonnenschmied closes his fist. */
function newClip(set: ClipSet | undefined, id: string, figure: FigureId, version = "neu") {
  const clip = set?.clips.find(c => c.name === id);
  return clip && withFist(figure, new T.AnimationClip(`${version}:${id}`, clip.duration, clip.tracks));
}

/** The combo's attacker and, when enabled, its reacting target, spaced by the stage. */
function comboPlan(combo: Combo, entryOf: (id: string) => Entry, attacker: ClipSet, target: ClipSet | undefined, figure: FigureId, codex: boolean) {
  const prefix = codex ? "codex:" : "";
  const plan = comboSequence(combo, entryOf, attacker.clips, target?.clips, COMBO_HOLD);
  const figures: PilotFigure[] = [{ id: figure, color: PLAYER_COLORS[0], clip: withFist(figure, bakeSequence(`${prefix}kombo:${combo.id}`, plan.steps, plan.length)) }];
  if (plan.reactions) {
    const targetId = figure === "rig_jonas" ? "rig_malik" : "rig_jonas";
    figures.push({ id: targetId, color: PLAYER_COLORS[1], z: TARGET_Z, facing: -1, clip: bakeSequence(`${prefix}ziel:${combo.id}`, plan.reactions, plan.length) });
  }
  const spacing = plan.reactions && plan.hits ? { attacker: 0, target: 1, hits: plan.hits } : undefined;
  return { figures, length: plan.length, contacts: plan.contacts, spacing, starts: plan.steps.map(s => s.start), entries: plan.steps.map(s => s.from) };
}

/** A one-colour symbol for the transport buttons; their names are the buttons' labels. */
function Icon({ d, stroke = false }: { d: string; stroke?: boolean }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"
    {...(stroke ? { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : { fill: "currentColor", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const })}><path d={d}/></svg>;
}

function readRatings(key: string): Record<string, Rating> {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { return {}; }
}

export function CombatPilotView({ onBack, initial, admin = false }: { onBack: () => void; initial?: FigureId; admin?: boolean }) {
  useBackStep(onBack);
  // Opened from a draft, the pilot starts with it (loaded already); her stage is part of the choice.
  const [figure, setFigure] = useState<FigureId>(() => [...FIGURES, ...DRAFTS, ...(admin ? [MILI] : [])].find(f => f === initial) ?? "rig_jonas");
  const [rival, setRival] = useState<FigureId>("rig_malik");
  // Drafts load on first pick (not precached); until then the previous figure stays.
  const [draft, setDraft] = useState<{ id: FigureId; failed: boolean }>();
  const wantedFigure = useRef<Record<"figure" | "rival", FigureId | undefined>>({ figure: undefined, rival: undefined });
  const [effects, setEffects] = useState(true), [solid, setSolid] = useState(true);
  const [tier, setTier] = useState<PilotTier>(figure === MILI ? MILI_TIER : 1);
  // Each stage keeps its own selection while the other is shown.
  const [selections, setSelections] = useState<Record<PilotTier, Selection>>(() => byTier(t => ({ kind: "clip", id: t === 1 ? "punch" : TIERS[t].entries[0].id })));
  const [codex, setCodex] = useState(false);
  const [ratePilot, setRatePilot] = useState(false);
  const picked = selections[tier], setSelection = (next: Selection) => setSelections(all => ({ ...all, [tier]: next }));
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
  const [allRatings, setAllRatings] = useState<Record<PilotTier, Record<string, Rating>>>(() => byTier(t => readRatings(TIERS[t].ratingsKey)));
  const [copied, setCopied] = useState<"ok" | "failed">();
  const host = useRef<HTMLDivElement>(null), stage = useRef<ReturnType<typeof createCombatPilotStage>>(undefined);
  const view = useRef<PilotView>({ paused, speed, repeat, camera, grid, effects, solid });
  view.current = { paused, speed, repeat, camera, grid, effects, solid };

  const { entries: pilotEntries, combos: COMBOS, categories: CATEGORIES, ratingsKey, pairs: PAIRS = [] } = TIERS[tier], ratings = allRatings[tier];
  const ENTRIES = codex ? CODEX[tier] : pilotEntries;
  const clipName = (id: string) => pilotEntries.find(e => e.id === id)?.name ?? SUPPORT_NAMES[id] ?? id;
  const selection = picked.kind === "clip" && !ENTRIES.some(e => e.id === picked.id) ? { kind: "clip", id: ENTRIES[0].id } : picked;
  const combo = selection.kind === "combo" ? COMBOS.find(c => c.id === selection.id) : undefined;
  const pair = selection.kind === "pair" ? PAIRS.find(c => c.id === selection.id) : undefined;
  const selected = !combo && !pair ? ENTRIES.find(e => e.id === selection.id) : undefined;
  const pilot = !combo && !pair ? pilotEntries.find(e => e.id === selection.id) : undefined;
  const shown: Compare = combo ? (codex && compare === "alt" ? "alt" : "neu") : !codex && (pair || !pilot?.old) ? "neu" : compare;
  const useVariant = codex && shown !== "alt";
  const entry = useVariant ? selected : pilot;
  const labels = codex ? { neu: "Codex", alt: "Pilot", beide: "Beide" } : { neu: "Neu", alt: "Bisher", beide: "Beide" };
  // Only combinations need the full pilot alongside the separate alternatives (support clips).
  const baseFile = pilotFile(figure, tier)!, kitPilot = pilotFile("rig_jonas", tier)!;
  const newFile = useVariant ? codexFile(baseFile) : baseFile, oldFile = codex ? baseFile : entry?.oldStage ? pilotFile(figure, entry.oldStage)! : combatFile(figure)!;
  const rivalFile = pilotFile(rival, tier)!;
  // The Hot Mili plays with her fire; some of her attacks have an opponent who answers them.
  const fire = !combo && !pair && tier === MILI_TIER ? miliScene(entry?.id) : undefined, opponent = target && fire?.foe ? rivalFile : undefined;
  // The specials of Golden Kombat play with their effects and an opponent who answers them.
  const special = !combo && !pair && tier === 6 ? specialScene(entry?.id) : undefined, foeFile = special ? pilotFile("rig_jonas", special.foe?.tier ?? 5)! : undefined;
  const comboFiles = [...new Set([baseFile, ...(target ? [kitPilot] : [])])];
  const files = combo ? [...comboFiles, ...(useVariant ? comboFiles.map(codexFile) : [])]
    : pair ? [...new Set([baseFile, rivalFile])] : [newFile, ...(shown === "beide" || (!codex && shown === "alt") ? [oldFile] : []), ...(foeFile ? [foeFile] : []), ...(opponent ? [opponent] : [])];
  const missing = files.filter(f => !sets[f]);

  useEffect(() => {
    let cancelled = false;
    for (const file of missing) loadClips(file).then(set => { if (!cancelled) setSets(all => ({ ...all, [file]: set })); }, () => { if (!cancelled) setFailed(file); });
    return () => { cancelled = true; };
  }, [missing.join(" ")]);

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

  // The scene: one clip (new, old or both in two views) or a combo with its target.
  const scene = useMemo(() => {
    const fresh = sets[newFile];
    if (!fresh || missing.length) return undefined;
    if (combo) {
      // Stage-3 sequences continue with stage-1 clips the games play there.
      const entryOf = (id: string) => (useVariant && CODEX[tier].find(e => e.id === id)) || pilotEntries.find(e => e.id === id) || TIERS[1].entries.find(e => e.id === id)!;
      const pack = (file: string) => useVariant
        ? { ...sets[file], clips: withVariants(sets[file].clips, sets[codexFile(file)].clips) } : sets[file];
      const plan = comboPlan(combo, entryOf, pack(baseFile), target ? pack(kitPilot) : undefined, figure, useVariant);
      return { scene: { figures: plan.figures, length: plan.length, loops: false, split: false, center: target ? TARGET_Z / 2 : .3, width: target ? 2.7 : 2.1, spacing: plan.spacing,
        effects: tier === MILI_TIER ? { mili: combo.steps.flatMap((id, i) => { const own = miliScene(id); return own ? [{ id, scene: own, start: plan.starts[i], from: plan.entries[i] }] : []; }), foe: target ? 1 : undefined } : undefined } as PilotScene, plan, duration: plan.length };
    }
    if (isBurn(pair)) {
      const next = burnScene(pair, { id: figure, color: PLAYER_COLORS[0], clips: sets[baseFile].clips }, { id: rival, color: PLAYER_COLORS[1], clips: sets[rivalFile].clips });
      return { scene: next, duration: next.length };
    }
    if (isGrip(pair)) {
      const next = gripScene(pair, id => pilotEntries.find(e => e.id === id) ?? {}, { id: figure, color: PLAYER_COLORS[0], clips: sets[baseFile].clips }, { id: rival, color: PLAYER_COLORS[1], clips: sets[rivalFile].clips });
      return { scene: next, duration: next.length };
    }
    if (pair) {
      const attack = newClip(sets[baseFile], pair.attacker, figure), fall = newClip(sets[rivalFile], pair.victim, rival), way = (id: string) => pilotEntries.find(e => e.id === id)?.path;
      if (!attack || !fall) return undefined;
      return { scene: { figures: [{ id: figure, color: PLAYER_COLORS[0], clip: attack, path: way(pair.attacker) }, { id: rival, color: PLAYER_COLORS[1], clip: fall, path: way(pair.victim), z: pair.distance, facing: -1 }],
        length: attack.duration + PAIR_HOLD, loops: false, split: false, center: pair.distance / 2 + .05, width: 2.3, top: [[pair.headOff / 1000 - .5, 2.05], [pair.headOff / 1000 + .15, 2.62]], effects: { pair } } as PilotScene, duration: attack.duration + PAIR_HOLD };
    }
    if (!entry) return undefined;
    const clip = newClip(fresh, entry.id, figure, useVariant ? "codex" : "neu");
    const old = codex ? newClip(sets[oldFile], entry.id, figure)
      : entry.old ? sets[oldFile]?.clips.find(c => c.name === entry.old) : undefined;
    if (!clip || (shown !== "neu" && !old)) return undefined;
    if (fire) {
      const next = miliStage(entry.id, clip.name, { id: figure, color: PLAYER_COLORS[0], clips: fresh.clips }, opponent ? { id: rival, color: PLAYER_COLORS[1], clips: sets[opponent].clips } : undefined);
      return next && { scene: next, duration: next.length, oldDuration: undefined, clip };
    }
    const figures: PilotFigure[] = [], d = clip.duration, o = old?.duration ?? d;
    if (special) {
      // After its clip the figure stands in its guard again; the air clips give way to it as soon as they land.
      const idle = fresh.clips.find(c => c.name === "fightIdle")!, back = special.lands === undefined ? d : special.lands + .06, length = special.length, path = special.way && framesOf(special.way, length), pane = shown === "beide" ? 1 : 0;
      const act = bakeSequence(clip.name, [{ clip, start: 0, from: 0, blend: 0 }, { clip: withFist(figure, idle), start: back, from: 0, loop: true, blend: .22 }], length);
      if (shown !== "neu") figures.push({ id: figure, color: PLAYER_COLORS[0], clip: old!, rate: phaseSync && shown === "beide" ? o / d : 1, pane: 0, path, hidden: special.hidden });
      if (shown !== "alt") figures.push({ id: figure, color: PLAYER_COLORS[0], clip: act, pane, path, hidden: special.hidden }, ...(target ? specialFoe(special, sets[foeFile!].clips, figure === "rig_jonas" ? "rig_malik" : "rig_jonas", PLAYER_COLORS[1], pane) : []));
      return { scene: { figures, length, loops: false, split: shown === "beide", center: (special.from + special.to) / 2, width: special.to - special.from, top: special.top,
        effects: shown === "alt" ? undefined : { special: { id: entry.id as SpecialId, scene: special, of: shown === "beide" ? 1 : 0, guard: sets[foeFile!].clips.find(c => c.name === "fightIdle") } } } as PilotScene, duration: length, oldDuration: o, clip };
    }
    const high = entry.path ? 1.75 + Math.max(...entry.path.map(p => p[1])) : undefined, blow = entry.ground ? list(entry.markers.contact)[0].ms / 1000 : undefined;
    if (shown !== "neu") figures.push({ id: figure, color: PLAYER_COLORS[0], clip: old!, loop: entry.loop, rate: phaseSync && shown === "beide" ? o / d : 1, pane: 0 });
    if (shown !== "alt") figures.push({ id: figure, color: PLAYER_COLORS[0], clip, loop: entry.loop, pane: shown === "beide" ? 1 : 0, path: entry.path });
    const length = shown === "alt" ? o + HOLD : (phaseSync || shown === "neu" ? d : Math.max(d, o)) + HOLD;
    return { scene: { figures, length, loops: entry.loop, split: shown === "beide", center: .3 + (entry.path?.at(-1)![0] ?? 0) / 2, width: 2.1 + (entry.path?.at(-1)![0] ?? 0), top: high, effects: blow === undefined ? undefined : { slam: blow } } as PilotScene, duration: entry.loop ? d : length, oldDuration: o, clip };
  }, [sets, newFile, oldFile, baseFile, kitPilot, opponent, fire, tier, codex, useVariant, combo, pair, entry, shown, phaseSync, figure, rival, rivalFile, target]);

  useEffect(() => {
    if (mode === "ready" && scene && stage.current) { stage.current.show(scene.scene); setPaused(false); }
  }, [mode, scene, effects, solid]);

  const pick = (id: FigureId, role: "figure" | "rival") => {
    const show = role === "rival" ? setRival : (next: FigureId) => {
      setFigure(next);
      if (next === MILI) chooseTier(MILI_TIER); else if (tier === MILI_TIER) chooseTier(5);
    };
    wantedFigure.current[role] = id;
    if (!isLabFigure(id)) { show(id); setDraft(undefined); return; }
    setDraft({ id, failed: false });
    loadCharacterKit([id], { lab: true }).then(() => { if (wantedFigure.current[role] === id) { show(id); setDraft(undefined); } }, () => { if (wantedFigure.current[role] === id) setDraft({ id, failed: true }); });
  };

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
    if (isBurn(pair)) return [{ t: pair.puff[0] / 1000, kind: "puff", label: "Pups" }, { t: pair.kiss / 1000, kind: "anticipation", label: "Luftkuss" }, { t: pair.ignite / 1000, kind: "contact", label: "Explosion" }, { t: pair.bones / 1000, kind: "stable", label: "Nur noch Knochen" }, { t: pair.collapse / 1000, kind: "footDown", label: "Fällt zusammen" }];
    if (isGrip(pair)) return [{ t: pair.from / 1000, kind: "contact", label: "Griff" }, { t: pair.release / 1000, kind: "footDown", label: "Losgelassen" }];
    if (pair) return [...pilotEntries.find(e => e.id === pair.attacker)!.markers.contact as Marker[]].map((m, i) => ({ t: m.ms / 1000, kind: "contact", label: `Kontakt ${i + 1}` })).concat({ t: pair.headCaught / 1000, kind: "footDown", label: "Gefangen" });
    if (!entry || (!codex && shown === "alt")) return [];
    return Object.entries(entry.markers).flatMap(([kind, m]) => list(m).map(x => ({ t: x.ms / 1000, kind, label: MARKERS[kind] ?? kind })));
  }, [entry, combo, pair, scene, shown, codex]);
  const frames = Math.floor(length * FPS + 1e-6), frameNow = Math.min(frames, Math.round(t * FPS));
  // By frame, like the slider: marks are whole milliseconds and lie a hair beside their frame.
  const near = ticks.find(k => Math.min(frames, Math.round(k.t * FPS)) === frameNow);
  const phaseName = (() => {
    if (!entry || (!codex && shown === "alt")) return near?.label;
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

  // Keep the original rating keys, also when the pilot is the reference in a Codex comparison.
  const key = combo ? `kombo:${combo.id}` : pair ? `paar:${pair.id}` : entry?.id ?? "";
  const ratingCodex = useVariant && (shown !== "beide" || !ratePilot);
  const ratingKey = ratingCodex ? `codex:${key}` : key;
  const rating = ratings[ratingKey] ?? {};
  const rate = (patch: Rating) => {
    setCopied(undefined);
    const next = { ...ratings, [ratingKey]: { ...rating, ...patch, speed: "score" in patch ? speed : rating.speed } };
    try { localStorage.setItem(ratingsKey, JSON.stringify(next)); } catch { /* private mode: keeps them for this visit */ }
    setAllRatings(all => ({ ...all, [tier]: next }));
  };
  const items = [...ENTRIES.map(e => [e.id, e.name] as const), ...PAIRS.map(c => [`paar:${c.id}`, c.name] as const), ...COMBOS.map(c => [`kombo:${c.id}`, c.name] as const)];
  const score = (id: string, variant = false) => ratings[variant ? `codex:${id}` : id]?.score;
  const rated = (variant: boolean) => items.filter(([id]) => score(id, variant)).length;
  const grade = (id: string) => codex ? `Pilot ${score(id) ?? "–"} · Codex ${score(id, true) ?? "–"}` : score(id) ? `, Note ${score(id)}` : "";
  const copy = () => {
    const rows = items.flatMap(([id, name]) => (codex ? ["Pilot", "Codex"] : ["Pilot"]).map(version => {
      const r = ratings[version === "Codex" ? `codex:${id}` : id];
      const note = (r?.note ?? "").replace(/\s+/g, " ").replace(/\|/g, "/");
      const tempo = r?.score && r.speed ? `${100 * r.speed} %` : "–";
      return `| ${name} | \`${id}\` | ${version} | ${r?.score ?? "–"} | ${tempo} | ${note} |`;
    }));
    const text = [`Bewertung Kampfanimationen-Pilot, ${tier === MILI_TIER ? nameOf(MILI) : `Stufe ${tier}`}`, "", "| Animation | Kennung | Fassung | Note | Tempo | Anmerkung |",
      "| --- | --- | --- | --- | --- | --- |", ...rows].join("\n");
    navigator.clipboard?.writeText(text).then(() => setCopied("ok"), () => setCopied("failed")) ?? setCopied("failed");
  };

  const title = combo?.name ?? pair?.name ?? entry?.name ?? "";
  const categories = CATEGORIES.map(name => ({ name, entries: ENTRIES.filter(e => e.category === name) })).filter(c => c.entries.length);
  const sequences = tier !== 1;
  const chooseTier = (next: PilotTier) => {
    if (next === tier) return;
    // Stage 3 has no alternatives: its comparison is the clip the games borrow today.
    if (!CODEX[next].length) setCodex(false);
    // The specials need the room for their effects; the clip they replace is one tap away.
    if (next === 6) setCompare("neu");
    setTier(next); setCopied(undefined);
  };

  return <main className="page iw-menu figure-gallery combat-pilot" data-mode={mode} data-compare={shown} data-tier={tier} data-codex={codex}>
    <IslandWorld/>
    <ScreenHeader title="Kampf-Pilot" onBack={onBack}/>
    <div className="figure-gallery__layout">
      <section className="figure-stage combat-pilot__stage" aria-label="Bühne">
        <div className="figure-stage__canvas combat-pilot__canvas" ref={host} role="img" aria-label={`3D-Ansicht: ${title}, ${nameOf(figure)}`} hidden={mode === "flat"}
          data-clip={key} data-shown={shown}/>
        {mode === "flat" && <p className="combat-pilot__flat" role="alert">3D-Ansicht auf diesem Gerät nicht verfügbar.</p>}
        <p className="figure-stage__now" role="status" data-loading={!live || Boolean(failed)}><strong>{title}</strong><span>{mode === "loading" ? "Figuren werden geladen …"
          : failed ? "Animationen ließen sich nicht laden. Verbindung prüfen und die Ansicht neu öffnen."
          : !scene ? "Animationen laden …" : draft ? draft.failed ? `${nameOf(draft.id)} ließ sich nicht laden. Verbindung prüfen und erneut tippen.` : `${nameOf(draft.id)} wird geladen …`
          : pair ? `${nameOf(figure)} gegen ${nameOf(rival)}` : `${nameOf(figure)}${codex ? (shown === "beide" ? "" : `, ${labels[shown]}`) : shown === "alt" ? ", bisherige Fassung" : shown === "neu" && entry?.old ? ", neue Fassung" : ""}`}</span></p>
        {markersOn && live && phaseName && <p className="combat-pilot__phase" data-kind={near?.kind ?? ""} aria-live="off">{phaseName}</p>}
        {live && shown === "beide" && <div className="combat-pilot__panes" data-layout={layout} aria-hidden="true"><span>{labels.alt}</span><span>{labels.neu}</span></div>}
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
        {[{ name: "Entwürfe", ids: admin ? [...DRAFTS, MILI] : DRAFTS }, { name: "Kit-Skelett", ids: FIGURES.filter(id => combatFile(id) !== "combat.max.glb") }, { name: "Max-Skelett", ids: FIGURES.filter(id => combatFile(id) === "combat.max.glb") }].map(group =>
          <div key={group.name} className="figure-strip__group" role="group" aria-label={group.name}>
            {[...group.ids].sort((a, b) => Number((BASE_HUMANS as readonly FigureId[]).includes(a)) - Number((BASE_HUMANS as readonly FigureId[]).includes(b))).map(id =>
              <button key={id} className="figure-pick" aria-pressed={id === figure} onClick={() => pick(id, "figure")}>
                <img src={portraitOf(id)} alt="" width="52" height="56" draggable={false}/><span>{nameOf(id)}</span>
              </button>)}
          </div>)}
      </div>

      <div className="figure-gallery__panels">
        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Ansicht</h2>
          <h3 id="pilot-versions">Fassungen</h3>
          <div className="figure-styles figure-styles--mode" role="group" aria-labelledby="pilot-versions">
            {[false, true].map(v => <button key={String(v)} className="figure-style" disabled={v && !CODEX[tier].length} aria-pressed={codex === v} onClick={() => {
              if (v !== codex) { setCodex(v); setCompare("beide"); setRatePilot(false); setCopied(undefined); }
            }}>{v ? "Codex-Varianten" : "Spiel & Pilot"}<small>{v ? `${CODEX[tier].length} im Vergleich zum Pilot` : "Alle Pilotclips"}</small></button>)}
          </div>
          <h3 id="pilot-compare">Vergleich</h3>
          <div className="figure-styles" role="group" aria-labelledby="pilot-compare">
            {(["neu", "alt", "beide"] as const).map(c => <button key={c} className="figure-style" disabled={codex ? Boolean(combo) && c === "beide" : Boolean(combo || pair) || (c !== "neu" && !entry?.old)} aria-pressed={shown === c} onClick={() => setCompare(c)}>
              {labels[c]}
            </button>)}
          </div>
          <p className="figure-style__note">{codex ? combo
            ? "Wechsle die ganze Folge samt Ziel zwischen Pilot und Codex. Gemeinsame Clips bleiben gleich."
            : `Pilot ${pilot!.ms} ms · Codex ${selected!.ms} ms.${shown === "beide" ? " Pilot oben oder links. Die Marken gehören zu Codex." : ""}`
            : pair ? "Zwei Clips auf einer Zeitleiste, ohne Vorgänger." : combo ? `${sequences ? "Folgen" : "Kombos"} zeigen nur die neuen Clips.` : entry && !entry.old ? "Neu, ohne Vorgänger: nichts zum Vergleichen." : "Beide: dieselbe Figur, Kamera und Tempo, oben oder links die bisherige Fassung."}</p>
          {shown === "beide" && <>
            <h3 id="pilot-sync">Abgleich</h3>
            <div className="figure-styles figure-styles--mode" role="group" aria-labelledby="pilot-sync">
              <button className="figure-style" aria-pressed={!phaseSync} onClick={() => setPhaseSync(false)}>Gleicher Start<small>echte Dauer</small></button>
              <button className="figure-style" aria-pressed={phaseSync} onClick={() => setPhaseSync(true)}>Gleiche Phase<small>{codex ? "auf Codex-Dauer" : "auf neue Dauer gestreckt"}</small></button>
            </div>
          </>}
          {(pair || fire?.foe) && <>
            <h3 id="pilot-rival">Gegner</h3>
            <div className="figure-styles figure-styles--mode" role="group" aria-labelledby="pilot-rival">
              {VICTIMS.map(id => <button key={id} className="figure-style" aria-pressed={rival === id} onClick={() => pick(id, "rival")}>{nameOf(id)}</button>)}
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
            <button className="figure-style" aria-pressed={solid} onClick={() => setSolid(v => !v)}>Feste Körper</button>
            <button className="figure-style" disabled={!combo && !special?.foe && !fire?.foe} aria-pressed={Boolean(combo || special?.foe || fire?.foe) && target} onClick={() => setTarget(v => !v)}>Ziel</button>
            {(tier === 4 || tier === 6 || tier === MILI_TIER) && <button className="figure-style" disabled={tier !== MILI_TIER && !pair && !entry?.ground && !special} aria-pressed={effects && Boolean(tier === MILI_TIER || pair || entry?.ground || special)} onClick={() => setEffects(e => !e)}>Effekte</button>}
          </div>
          <p className="figure-style__note">Marken auf der Zeitleiste: Gold Kontakt, Violett Ausholen endet, Grau Erholung beginnt, Weiß Fuß- und Trefferereignisse.</p>
        </section>

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Animationen</h2>
          <h3 id="pilot-tier">Stufe</h3>
          <div className="figure-styles figure-styles--mode combat-pilot__tiers" role="group" aria-labelledby="pilot-tier">
            {TIER_IDS.filter(n => (n === MILI_TIER) === (figure === MILI)).map(n => <button key={n} className="figure-style" aria-pressed={tier === n} onClick={() => chooseTier(n)}>{n === MILI_TIER ? nameOf(MILI) : `Stufe ${n}`}<small>{TIER_NOTES[n]}</small></button>)}
          </div>
          <p className="iw-card__lead">{ENTRIES.length} {codex ? "Codex-Varianten" : "Clips"} {tier === MILI_TIER ? "für Milis eigenes Skelett; alle übrigen Kampfclips spielt sie in ihrer Haltung." : "für beide Skelette."} Die Spiellogik übernimmt die Fortbewegung.</p>
          {categories.map(c => <div className="figure-combat" key={c.name}>
            <h3>{c.name}</h3>
            <ul className="figure-clips">
              {c.entries.map(e => <li key={e.id}><button className="figure-clip combat-pilot__clip" aria-pressed={selection.kind === "clip" && selection.id === e.id} onClick={() => setSelection({ kind: "clip", id: e.id })}>
                <strong>{e.name}</strong><code>{e.id}</code><small>{short(e.ms / 1000)}</small>
                <em data-status={e.status}>{!codex && (STATUS[e.status] ?? e.status)}{!codex && !e.old && ", ohne Vorgänger"}{grade(e.id)}</em>
              </button></li>)}
            </ul>
          </div>)}
        </section>

        {COMBOS.length + PAIRS.length > 0 && <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">{sequences ? "Folgen" : "Kombos"}</h2>
          <p className="iw-card__lead">{sequences
            ? "Angriff und Reaktion im Zusammenspiel: Das Ziel blockt oder wird getroffen, erholt sich und spielt seine Folgeclips bis zum Ende."
            : "Jeder Schritt übernimmt ab dem Kettenpunkt des vorigen. Das Ziel steht so, dass jeder Treffer gerade ankommt, reagiert und rutscht danach zurück."}</p>
          <ul className="figure-clips combat-pilot__combos">
            {!codex && PAIRS.map(c => <li key={c.id}><button className="figure-clip combat-pilot__clip" aria-pressed={selection.kind === "pair" && selection.id === c.id} onClick={() => setSelection({ kind: "pair", id: c.id })}>
              <strong>{c.name}</strong><code>{c.attacker} + {c.victim}</code>
              <em data-status="kombo">{isGrip(c) ? "Wurf" : "Fatality"}{grade(`paar:${c.id}`)}</em>
            </button></li>)}
            {COMBOS.map(c => <li key={c.id}><button className="figure-clip combat-pilot__clip" aria-pressed={selection.kind === "combo" && selection.id === c.id} onClick={() => setSelection({ kind: "combo", id: c.id })}>
              <strong>{c.name}</strong><code>{c.steps.join(" › ")}</code>
              <em data-status="kombo">{!codex && (sequences ? "Folge" : "Kombo")}{grade(`kombo:${c.id}`)}</em>
            </button></li>)}
          </ul>
        </section>}

        <section className="iw-card figure-card">
          <h2 className="iw-plank iw-card__title">Daten</h2>
          {entry ? <dl className="figure-facts">
            <div><dt>Kennung</dt><dd><code>{entry.id}</code>, {codex ? (useVariant ? "Codex" : "Pilot") : STATUS[entry.status]}</dd></div>
            <div><dt>Dauer</dt><dd>{entry.ms} ms ({Math.round(entry.ms / 1000 * FPS)} Bilder){entry.loop ? ", Dauerschleife" : ""}{!codex && scene?.oldDuration && entry.old ? `; bisher ${Math.round(scene.oldDuration * 1000)} ms` : ""}</dd></div>
            <div><dt>Übergang</dt><dd>{POSES[entry.start] ?? entry.start} → {POSES[entry.end] ?? entry.end}</dd></div>
            {entry.chain && <div><dt>Kette</dt><dd>Nächster Clip ab {entry.chain.out.ms} ms, Einstieg bei {entry.chain.in.ms} ms</dd></div>}
            {Object.entries(entry.markers).map(([kind, m]) => <div key={kind}><dt>{MARKERS[kind] ?? kind}</dt><dd>{list(m).map(x => `${x.ms} ms (Phase ${x.phase.toFixed(2).replace(".", ",")})`).join(", ")}</dd></div>)}
            {!codex && <div><dt>Bisher</dt><dd>{entry.old ? <code>{entry.old}</code> : "kein Vorgänger"}</dd></div>}
            <div><dt>Skelett</dt><dd>{familyOf(figure)}</dd></div>
            <div><dt>Quelle</dt><dd>{entry.source}{entry.note ? `. ${entry.note}` : ""}</dd></div>
          </dl> : isBurn(pair) ? <dl className="figure-facts">
            <div><dt>Kennung</dt><dd><code>{pair.attacker}</code> und <code>{pair.victim}</code></dd></div>
            <div><dt>Dauer</dt><dd>{Math.round(length * 1000)} ms</dd></div>
            <div><dt>Abstand</dt><dd>{pair.distance.toFixed(2).replace(".", ",")} m</dd></div>
            <div><dt>Gaswolke</dt><dd>von {pair.puff[0]} bis {pair.puff[1]} ms</dd></div>
            <div><dt>Luftkuss</dt><dd>fliegt ab {pair.kiss} ms, Explosion bei {pair.ignite} ms</dd></div>
            <div><dt>Skelett</dt><dd>frei bei {pair.bones} ms, fällt zusammen bei {pair.collapse} ms</dd></div>
          </dl> : isGrip(pair) ? <dl className="figure-facts">
            <div><dt>Kennung</dt><dd><code>{pair.attacker}</code> und <code>{pair.victim}</code></dd></div>
            <div><dt>Abstand</dt><dd>{pair.distance.toFixed(2).replace(".", ",")} m im Griff</dd></div>
            <div><dt>Griff</dt><dd>ab {pair.from} ms, losgelassen bei {pair.release} ms</dd></div>
            <div><dt>Danach</dt><dd>{clipName(pair.victim)}, Landung auf dem Rücken</dd></div>
          </dl> : pair ? <dl className="figure-facts">
            <div><dt>Kennung</dt><dd><code>{pair.attacker}</code> und <code>{pair.victim}</code></dd></div>
            <div><dt>Dauer</dt><dd>{Math.round((length - PAIR_HOLD) * 1000)} ms</dd></div>
            <div><dt>Abstand</dt><dd>{pair.distance.toFixed(2).replace(".", ",")} m</dd></div>
            <div><dt>Boden bricht</dt><dd>{pair.holes.map(ms => `${ms} ms`).join(", ")}</dd></div>
            <div><dt>Kopf</dt><dd>löst sich bei {pair.headOff} ms, gefangen bei {pair.headCaught} ms</dd></div>
          </dl> : combo && scene && "plan" in scene && scene.plan ? <dl className="figure-facts">
            <div><dt>Schritte</dt><dd>{combo.steps.map((s, i) => `${clipName(s)} ab ${Math.round(scene.plan!.starts[i] * 1000)} ms`).join(", ")}</dd></div>
            <div><dt>Kontakte</dt><dd>{scene.plan.contacts.map(c => `${Math.round(c.t * 1000)} ms`).join(", ")}</dd></div>
            <div><dt>Überblendung</dt><dd>{Math.round(combo.blend * 1000)} ms je Übergang</dd></div>
            <div><dt>Ziel</dt><dd>{target ? `Reagiert mit ${combo.reactions.map(clipName).join(", ")}` : "ausgeblendet"}</dd></div>
            {target && combo.idle && <div><dt>Ausgang</dt><dd>{clipName(combo.idle)}{combo.between ? `, zwischen den Treffern ${clipName(combo.between)}` : ""}</dd></div>}
            {target && combo.after && <div><dt>Danach</dt><dd>{combo.after.map(clipName).join(", dann ")}</dd></div>}
            {combo.pause ? <div><dt>Pause</dt><dd>{Math.round(combo.pause * 1000)} ms zwischen den Schritten</dd></div> : null}
          </dl> : null}
        </section>

        <section className="iw-card figure-card combat-pilot__rating">
          <h2 className="iw-plank iw-card__title">Bewertung</h2>
          {codex && shown === "beide" && <div className="figure-styles figure-styles--mode" role="group" aria-label="Fassung bewerten">
            {[true, false].map(p => <button key={String(p)} className="figure-style" aria-pressed={ratePilot === p}
              onClick={() => setRatePilot(p)}>{p ? "Pilot" : "Codex"}<small>Note {score(key, !p) ?? "–"}</small></button>)}
          </div>}
          <h3 id="pilot-score">{title}{codex && (ratingCodex ? " · Codex" : " · Pilot")} · Note</h3>
          <div className="combat-pilot__scores" role="group" aria-labelledby="pilot-score">
            {[1, 2, 3, 4, 5].map(n => <button key={n} className="figure-style" aria-label={`Note ${n} von 5`} aria-pressed={rating.score === n} onClick={() => rate({ score: rating.score === n ? undefined : n })}>{n}</button>)}
          </div>
          <p className="figure-style__note">5 = abnahmereif, 1 = neu machen.{rating.score && rating.speed ? ` Bei ${rating.speed * 100} % bewertet.` : ""}</p>
          <label className="combat-pilot__label" htmlFor="pilot-note">Anmerkung</label>
          <textarea id="pilot-note" className="combat-pilot__note" rows={2} value={rating.note ?? ""} onChange={event => rate({ note: event.target.value })}/>
          <div className="combat-pilot__copy">
            <span>{codex ? `Pilot ${rated(false)}, Codex ${rated(true)}` : rated(false)} von {items.length} bewertet, nur auf diesem Gerät gespeichert.</span>
            <button className="figure-style" onClick={copy}>Bewertungen kopieren</button>
          </div>
          {copied && <p className="figure-style__note" role={copied === "failed" ? "alert" : "status"}>{copied === "ok" ? "Als Tabelle kopiert." : "Kopieren nicht möglich. Bitte die Noten abschreiben."}</p>}
        </section>
      </div>
    </div>
  </main>;
}

import { GK, MOVES } from "../../shared/matches/goldenKombat";
import type { ComboSpec, FinishSpec, GripSpec, PilotStage, PilotTier } from "../three/combatPilot";
import type { Limb } from "../three/bodyContact";
import type { PairSpec } from "../three/fatality";
import type { BurnSpec } from "../three/miliScene";
import { FORMER_SUPERS, SPECIAL_SCENES, specialScene, type SpecialId } from "../three/specialScene";
import catalog1 from "./combatPilot.json";
import codex1 from "./combatPilotCodex.json";
import catalog2 from "./combatPilot2.json";
import codex2 from "./combatPilot2Codex.json";
import catalog3 from "./combatPilot3.json";
import catalog4 from "./combatPilot4.json";
import catalog5 from "./combatPilot5.json";
import catalog6 from "./combatPilot6.json";
import catalog7 from "./combatPilot7.json";
import catalog8 from "./combatPilot8.json";
import catalog9 from "./combatPilot9.json";
import catalogMili from "./combatPilotMili.json";

/**
 * What the Kampf-Pilot shows, ordered by theme (docs/minigames/kampfanimationen-pilot.md). The generated catalogues
 * know the stages in which the clips came into being; here every animation is one item with all its versions, first the
 * one the games play. The order below is written by hand: a new clip needs a place in THEMES (scripts/pilot-themes-test.ts
 * names the ones without), a new stage a line in SOURCES.
 */
export interface Marker { ms: number; phase: number }
export interface Entry {
  id: string; name: string; category: string; status: string; old: string | null; ms: number; loop: boolean;
  start: string; end: string; source: string; note: string; markers: Record<string, Marker | Marker[]>; chain?: { out: Marker; in: Marker };
  /** Striking forearm or shin (L lead, R rear). */
  limb?: Limb;
  /** Stage whose pilot clip is the predecessor (default: the games' old combat pack). */
  oldStage?: PilotTier;
  /** Way of the figure (forward, up) per frame; the blow breaks the ground. */
  path?: number[][]; ground?: boolean;
}
export interface Combo extends ComboSpec { id: string; name: string }
/** Two figures on one timeline: a fatality, a throw (the victim is held until its release) or the fatality of The Hot Mili. */
export type DuoSpec = PairSpec | GripSpec | BurnSpec;
export const isGrip = (pair: DuoSpec | undefined): pair is GripSpec => Boolean(pair && "release" in pair);
export const isBurn = (pair: DuoSpec | undefined): pair is BurnSpec => Boolean(pair && "ignite" in pair);

const STAGES = [catalog1, catalog2, catalog3, catalog4, catalog5, catalog6, catalog7, catalog8, catalog9] as unknown as { fps: number; clips: Entry[]; combos: Combo[]; pairs?: DuoSpec[]; scenes?: FinishSpec[] }[];
export const FPS = catalog1.fps;
const MILI = catalogMili as unknown as { clips: Entry[]; combos: Combo[]; pairs: BurnSpec[] };

export type VersionId = "spiel" | "neu" | "zweite" | "codex" | "erste" | "vorher";
export const VERSION_NAMES: Record<VersionId, string> = { spiel: "Im Spiel", neu: "Neu", zweite: "Zweite Fassung", codex: "Codex", erste: "Erste Fassung", vorher: "Vorher" };
/** Where the clips of a version lie: the games' packs, a stage of the pilot, its Codex alternatives, or the games' first combat pack. */
export type Pack = { from: "spiel" } | { from: "stage"; tier: PilotTier } | { from: "codex"; tier: PilotTier } | { from: "alt" };
/**
 * From the oldest to the newest; the games play the last one that has a clip (scripts/assets/combat-pilot8-poses.mjs, GAME).
 * A stage that waits for approval gets `version: "neu"` and `waiting: true`: it opens first, beside what the games play.
 */
const SOURCES: { version: VersionId; pack: Pack & { tier: PilotStage }; clips: Entry[]; combos: Combo[]; waiting?: boolean }[] = [
  ...([1, 2, 3] as const).map(tier => ({ version: "erste" as const, pack: { from: "stage" as const, tier }, clips: STAGES[tier - 1].clips, combos: STAGES[tier - 1].combos })),
  ...([[1, codex1], [2, codex2]] as const).map(([tier, c]) => ({ version: "codex" as const, pack: { from: "codex" as const, tier }, clips: c.clips as unknown as Entry[], combos: STAGES[tier - 1].combos })),
  { version: "zweite", pack: { from: "stage", tier: 4 }, clips: STAGES[3].clips, combos: STAGES[3].combos },
  ...([5, 6, 7, 8] as const).map(tier => ({ version: "neu" as const, pack: { from: "stage" as const, tier }, clips: STAGES[tier - 1].clips, combos: STAGES[tier - 1].combos })),
  { version: "neu", pack: { from: "stage", tier: 9 }, clips: STAGES[8].clips, combos: STAGES[8].combos, waiting: true }
];
/** Clips that only show something together with another one: they have no place of their own in the list. */
export const PARTS: Readonly<Record<string, string>> = { goldCounter: "goldShield", gallowsStrike: "shadowMaw", gallowsVictim: "shadowMaw", pourStrike: "statueFinish", pourVictim: "statueFinish" };

/** Where the grade of a version is kept on this device; the first pilots had a store per stage. */
export interface Grade { store: string; key: string }
const GAME_STORE = "gsg-combat-pilot-spiel-ratings", MILI_STORE = "gsg-combat-pilot-mili-ratings";
const gradeOf = (pack: Pack, key: string): Grade | undefined => pack.from === "alt" ? undefined : pack.from === "spiel" ? { store: GAME_STORE, key }
  : { store: `gsg-combat-pilot${pack.tier === 1 ? "" : pack.tier}-ratings`, key: pack.from === "codex" ? `codex:${key}` : key };

export interface Version {
  id: VersionId; pack: Pack; grade?: Grade;
  /** Where a version has another name than its item. */
  name?: string;
  /** A big fatality for two (src/three/finishers.ts) with the winner's and the loser's clip from this pack. */
  finish?: FinishSpec;
  /** Name of the clip in the pack, its data; without data it is an old clip that never had marks. */
  clip?: string; entry?: Entry;
  /** A special attack: the scene plays its clips, borrowed ones (`act`) or those of its own (`own`, src/three/specialScene.ts). */
  acts?: "act" | "own";
  /** Sequence of clips from this pack and the data of its steps. */
  combo?: Combo; step?: (id: string) => Entry;
}
export interface Item {
  /** Unique: the clip's id, `kombo:` or `paar:` and the id, or the id of a scene. */
  key: string; name: string; kind: "clip" | "scene" | "combo" | "pair";
  /** From the newest to the oldest; the first is what the games play, unless a new one waits. */
  versions: Version[];
  pair?: DuoSpec;
  /** A special attack of Golden Kombat with its effects and an opponent (src/three/specialScene.ts). */
  special?: SpecialId;
  /** What the games do with this item, for the data. */
  move?: { ms: number; note: string };
}
export interface Theme { id: string; name: string; groups: { name: string; items: Item[] }[] }

const sourcesOf = (id: string) => SOURCES.filter(s => s.clips.some(c => c.id === id)), clipOf = (s: { clips: Entry[] }, id: string) => s.clips.find(c => c.id === id)!;
/** Only in the pilot so far: every version of the clip waits for approval. */
export const isWaiting = (id: string) => { const all = sourcesOf(id); return all.length > 0 && all.every(s => s.waiting); };
/** The data of a clip as the games play it; a new one that waits brings its own. */
export function gameEntry(id: string): Entry {
  const all = sourcesOf(id), source = all.findLast(s => !s.waiting) ?? all.at(-1); if (!source) throw new Error(`Kein Kampfclip: ${id}`);
  return clipOf(source, id);
}
const comboOf = (id: string) => SOURCES.findLast(s => s.pack.from === "stage" && s.combos.some(c => c.id === id))!.combos.find(c => c.id === id)!;
const PAIRS = STAGES.flatMap(s => s.pairs ?? []);

/** Specials, ultis and fatalities put on stage by the rules with moves of other clips: some because the games play them so, some as they looked before they got a clip of their own. */
const MOVE_SCENES: Partial<Record<SpecialId, { name: string; ms: number; note: string }>> = {
  goldCoin: { name: "Goldtaler", ms: MOVES.gTaler.ms, note: "Vor der eigenen Bewegung war es der Wurf (throw)." },
  goldShield: { name: "Goldschild mit Konter", ms: MOVES.gSchild.ms, note: `Vor den eigenen Bewegungen waren es Parade (parry) und Haken (hook). Der Schild fängt von ${GK.parry[0]} bis ${GK.parry[1]} ms.` },
  goldCrown: { name: "Kronensturz", ms: MOVES.gSturz.ms, note: "Vor der eigenen Bewegung war es der Aufwärtshaken (uppercut), danach Fallen und Landung." },
  shadowBlade: { name: "Schattenklinge", ms: MOVES.sKlinge.ms, note: "Vor der eigenen Bewegung war es der Wurf (throw)." },
  shadowStep: { name: "Schattenschritt", ms: MOVES.sSchritt.ms, note: "Vor der eigenen Bewegung war es die Gerade (cross) hinter dem Gegner." },
  shadowSlide: { name: "Sichelrutsch", ms: MOVES.sRutsch.ms, note: "Vor der eigenen Bewegung war es das Rutschen der Sprungspiele (slideStart)." },
  fireHook: { name: "Flammenhaken", ms: MOVES.fHaken.ms, note: "Vor der eigenen Bewegung war es der Aufwärtshaken (uppercut), danach Fallen und Landung." },
  fireStar: { name: "Sternschnuppe", ms: MOVES.fDive.ms, note: "Vor der eigenen Bewegung war es der Goldsturz (goldDive). Der Zug endet mit der Landung." },
  goldFist: { name: "Goldene Faust", ms: FORMER_SUPERS.gSuper.ms, note: "Nicht im Spiel: frühere Ulti der Garde, drei Treffer. An ihrer Stelle steht Amboss der Sonne. Die Bewegungen sind Schlag, Gerade und Aufwärtshaken." },
  sunAnvil: { name: "Amboss der Sonne", ms: MOVES.gUlti.ms, note: "Ulti der Garde, Ablauf und Effekte wie im Spiel: nur mit voller Leiste, lässt sich blocken. Trifft der erste Schlag, gibt es kein Entkommen." },
  thousandShadows: { name: "Tausend Schatten", ms: FORMER_SUPERS.sSuper.ms, note: "Nicht im Spiel: frühere Ulti des Schattenklans, vier Treffer. An ihrer Stelle steht Nacht der tausend Klingen. Die Bewegungen sind Schlag, Gerade, Haken und hoher Kick." },
  thousandBlades: { name: "Nacht der tausend Klingen", ms: MOVES.sUlti.ms, note: "Ulti des Schattenklans, Ablauf und Effekte wie im Spiel: nur mit voller Leiste, lässt sich blocken. Trifft der erste Schlag, gibt es kein Entkommen." },
  hellEmbrace: { name: "Umarmung der Hölle", ms: MOVES.fUlti.ms, note: "Ulti der Flammenteufel, Ablauf und Effekte wie im Spiel: nur mit voller Leiste, lässt sich blocken. Trifft der erste Schlag, gibt es kein Entkommen." },
  statueFinish: { name: "Goldene Statue", ms: GK.fatalityMs, note: "Wie im Spiel: Das Gold wächst mit dem Ring, die Statue reißt und zerspringt in Münzen." },
  shadowMaw: { name: "Schattenschlund", ms: GK.fatalityMs, note: "Wie im Spiel: Fangarme ziehen den Verlierer hinab, dann schnappt der Schlund zu." }
};
/** Fatalities that got a new scene: it waits beside the one the games play. */
const FINISHES: Partial<Record<SpecialId, string>> = { statueFinish: "goldPour", shadowMaw: "gallows" };
/** Names where the catalogue's repeats the item for two or tells the version. */
const NAMES: Record<string, string> = { throwOver: "Werfer, über die Schulter", throwPush: "Werfer, nach vorn", nailStrike: "Sieger allein", nailVictim: "Verlierer allein" };

/** What the games play with borrowed clips, and what they played with them before. */
const borrowed = (key: string): Version => ({ id: "spiel", pack: { from: "spiel" }, acts: "act", grade: { store: GAME_STORE, key } });
const formerly: Version = { id: "vorher", pack: { from: "spiel" }, acts: "act" };
const versionsOf = (id: string): Version[] => {
  const all = sourcesOf(id), first = clipOf(all[0], id), game = all.findLast(s => !s.waiting), waiting = all.filter(s => s.waiting).reverse();
  const make = (s: typeof SOURCES[number], version: VersionId): Version => ({ id: version, pack: version === "spiel" ? { from: "spiel" } : s.pack, clip: id, entry: clipOf(s, id), grade: gradeOf(s.pack, id), ...(specialScene(id)?.own && { acts: "own" as const }) });
  const before: Version[] = first.old ? [{ id: "vorher", clip: first.old, pack: first.oldStage ? { from: "stage", tier: first.oldStage } : { from: "alt" } }] : id in MOVE_SCENES ? [formerly] : [];
  return [...waiting.map(s => make(s, s.version)), ...(game ? [make(game, "spiel")] : []), ...all.filter(s => s !== game && !s.waiting).reverse().map(s => make(s, s.version)), ...before];
};
const comboVersions = (id: string): Version[] => {
  const key = `kombo:${id}`, from = SOURCES.filter(s => s.combos.some(c => c.id === id));
  // Steps a later stage takes over from the first one keep its data; the last stage with sequences is what the games play.
  const step = (s: typeof SOURCES[number]) => (x: string) => [...s.clips, ...STAGES[(s.pack.tier) - 1].clips, ...STAGES[0].clips].find(e => e.id === x)!;
  const game = from.find(s => s.pack.tier === 5), rest = from.filter(s => s !== game).reverse();
  return [{ id: "spiel", pack: { from: "spiel" }, combo: comboOf(id), step: gameEntry, grade: gradeOf(game?.pack ?? { from: "spiel" }, key) },
    ...rest.map(s => ({ id: s.version, pack: s.pack, combo: s.combos.find(c => c.id === id)!, step: step(s), grade: gradeOf(s.pack, key) }))];
};
function finished(key: string, move: NonNullable<typeof MOVE_SCENES[SpecialId]>): Item {
  const special = key as SpecialId, played = { ...borrowed(key), name: move.name }, scene = STAGES[8].scenes!.find(s => s.id === FINISHES[special]), pack: Pack = { from: "stage", tier: 9 };
  return { key, name: scene?.name ?? move.name, kind: "scene", special, move, versions: scene ? [{ id: "neu", pack, finish: scene, grade: gradeOf(pack, `paar:${scene.id}`) }, played] : [played] };
}
function item(key: string): Item {
  const [kind, id] = key.includes(":") ? key.split(":") : ["", key];
  if (kind === "kombo") return { key, name: comboOf(id).name, kind: "combo", versions: comboVersions(id) };
  if (kind === "paar") { const pair = PAIRS.find(p => p.id === id)!; return { key, name: pair.name, kind: "pair", pair, versions: [{ id: "spiel", pack: { from: "spiel" }, grade: gradeOf({ from: "stage", tier: isGrip(pair) ? 5 : 4 }, key) }] }; }
  const move = MOVE_SCENES[key as SpecialId], special = key in SPECIAL_SCENES ? key as SpecialId : undefined;
  // Beside a clip of its own the borrowed moves are the old version of the item; otherwise they are all there is.
  if (move) return sourcesOf(key).length ? { key, name: move.name, kind: "clip", special, move, versions: versionsOf(key) } : finished(key, move);
  return { key, name: NAMES[key] ?? gameEntry(key).name, kind: "clip", special, versions: versionsOf(key) };
}

/** Ten themes, each with its items in small groups; the factions keep specials, ulti and fatality apart. */
const ORDER: [id: string, name: string, groups: [name: string, keys: string[]][]][] = [
  ["garde", "Garde", [["Spezialangriffe der Goldenen Garde", ["goldCoin", "goldBind", "goldShield", "goldCrown", "goldDive", "goldStatue", "meteorHammer"]], ["Ulti", ["sunAnvil"]], ["Fatality", ["statueFinish", "paar:nail", "nailStrike", "nailVictim"]], ["Nicht im Spiel", ["goldFist"]]]],
  ["schatten", "Schatten", [["Spezialangriffe des Schattenklans", ["shadowBlade", "chainHook", "shadowStep", "portKick", "shadowSlide", "shadowGeyser", "shadowMoon"]], ["Ulti", ["thousandBlades"]], ["Fatality", ["shadowMaw"]], ["Nicht im Spiel", ["thousandShadows"]]]],
  ["schlaege", "Schläge", [["Fäuste", ["punch", "cross", "hook", "uppercut", "jabRun", "hammerFist"]], ["Aufladen", ["charge", "superPunch"]], ["Mit dem Körper", ["shoulder", "bodyCheck"]], ["Mit der Sonne", ["sunPulse", "sunQuake"]]]],
  ["tritte", "Tritte", [["Tritte am Boden", ["kickFront", "kickHigh", "roundhouseKick", "kickLow", "sweep"]]]],
  ["luft", "Luft", [["Angriffe in der Luft", ["airPunch", "airUp", "jumpKick", "airSlam"]], ["Mit Wucht", ["rocket", "stomp", "stompLand"]]]],
  ["kombos", "Kombos", [["Schlagfolgen", ["kombo:jabCrossHook", "kombo:jabCrossUppercut", "kombo:jabCrossRoundhouse", "kombo:crossUppercut", "kombo:hookUppercut", "kombo:hookCheck", "kombo:runJabCross"]], ["Treffer und Deckung", ["kombo:hammerHit", "kombo:lowHigh", "kombo:chargeBreak"]]]],
  ["wuerfe", "Würfe", [["Zu zweit", ["paar:throwOver", "paar:throwPush"]], ["Einzeln", ["throwOver", "thrown", "throwPush", "thrownPush"]]]],
  ["bewegung", "Bewegung", [["Haltung", ["fightIdle", "cheer"]], ["Schritte", ["advance", "retreat", "dashStep", "backStep"]], ["Ducken und Sprung", ["crouch", "roll", "jumpStart", "land", "evade"]]]],
  ["abwehr", "Abwehr", [["Decken", ["blockHigh", "blockHit", "blockLow", "blockLowHit"]], ["Kontern", ["parry"]]]],
  ["treffer", "Treffer", [["Getroffen", ["hitLight", "hit", "airHit", "shieldBreak", "dizzy"]], ["Am Boden", ["knockdown", "getUp", "death"]]]]
];
export const THEMES: Theme[] = ORDER.map(([id, name, groups]) => ({ id, name, groups: groups.map(([label, keys]) => ({ name: label, items: keys.map(item) })) }));

/** What the Flammenteufel fight with; where the other themes have it too, it stands here. */
const FLAMES: typeof ORDER[number] = ["flammen", "Flammen", [["Spezialangriffe der Flammenteufel", ["fireBall", "gasThrow", "gasCloud", "fireLeap", "sunPulse", "fireHook", "fireStar", "meteorHammer"]], ["Ulti", ["hellEmbrace"]], ["Fatality", ["paar:fireKiss"]]]];
/** Her throw has its opponent with it, so it takes the place of the throw for two. */
const THROWS: typeof ORDER[number] = ["wuerfe", "Würfe", [["Zu zweit", ["paar:throwOver", "throwPush"]], ["Einzeln", ["throwOver", "thrown", "thrownPush"]]]];
/** The Hot Mili plays every clip of the games on her own skeleton, first her own faction's; her own clips and sequences have their own names. One version each; her own two specials also show the moves they had before. */
export const MILI_THEMES: Theme[] = [FLAMES, ...ORDER].map(([id, name, groups]) => {
  const spiel = { id: "spiel" as const, pack: { from: "spiel" as const } }, grade = (key: string): Grade => ({ store: MILI_STORE, key });
  const hers = (key: string): Item => {
    const entry = MILI.clips.find(c => c.id === key), pair = MILI.pairs.find(p => key === `paar:${p.id}`), move = MOVE_SCENES[key as SpecialId];
    // Her two specials came with the eighth stage and keep its grades.
    if (entry && move) return { key, name: move.name, kind: "clip", special: key as SpecialId, move, versions: [{ ...spiel, clip: key, entry, acts: "own", grade: gradeOf({ from: "stage", tier: 8 }, key) }, formerly] };
    if (entry) return { key, name: entry.name, kind: "clip", versions: [{ ...spiel, clip: key, entry, grade: grade(key) }] };
    if (pair) return { key, name: pair.name, kind: "pair", pair, versions: [{ ...spiel, grade: grade(key) }] };
    const i = item(key), played = i.versions.find(v => v.id === "spiel")!; return { ...i, name: played.name ?? i.name, kind: played.acts === "act" ? "scene" : i.kind, versions: [{ ...played, grade: grade(key) }] };
  };
  const step = (x: string) => MILI.clips.find(c => c.id === x) ?? gameEntry(x);
  if (id === "kombos") return { id, name, groups: [{ name: "Milis Schlagfolgen", items: MILI.combos.map(combo => ({ key: `kombo:${combo.id}`, name: combo.name, kind: "combo" as const, versions: [{ ...spiel, combo, step, grade: grade(`kombo:${combo.id}`) }] })) }] };
  const flames = FLAMES[2].flatMap(g => g[1]), own = id === "flammen" ? groups : id === "wuerfe" ? THROWS[2] : groups.map(([label, keys]) => [label, keys.filter(k => !flames.includes(k) && !isWaiting(k))] as [string, string[]]).filter(g => g[1].length);
  return { id, name, groups: own.map(([label, keys]) => ({ name: label, items: keys.map(hers) })) };
});
export const itemsOf = (themes: Theme[]) => themes.flatMap(t => t.groups.flatMap(g => g.items));

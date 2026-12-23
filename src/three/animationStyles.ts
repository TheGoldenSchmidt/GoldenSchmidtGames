import { AnimationClip } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FIGURE_SPECS, FORGE_FIGURES, withStand, type ClipSet, type FigureId } from "./riggedFigure";

/**
 * Animation styles of a prototype figure, compared in the developer gallery. The first one is
 * the model's own clips (what the games play); the others are animation-only files in
 * public/models/lab/ whose tracks bind to the model's bones by name, built by
 * scripts/assets/build-max-styles.mjs. They load on demand and are not precached.
 */
export interface AnimationStyle {
  id: string; name: string;
  /** Where the clips come from, in one line. */
  note: string;
  /** File under models/; absent for the model's own clips. */
  file?: string;
  /** Clips named after the game states (like the shared kit) instead of the model's clip names. */
  byState: boolean;
}

const CLAUDE_STYLE: AnimationStyle = { id: "claude", name: "Claude", note: "Dieselben Clips, von Claude als Posen gesetzt; Füße per IK am Boden.", file: "lab/max_hornhelm.claude.glb", byState: false };
const QUATERNIUS_STYLE: AnimationStyle = { id: "quaternius", name: "Quaternius", note: "Alle Spielbewegungen der Universal Animation Library (CC0), auf Max’ Skelett übertragen.", file: "lab/max_hornhelm.quaternius.glb", byState: true };

const LAB_MAX_STYLES: readonly AnimationStyle[] = [{ id: "codex", name: "Codex", note: "Die Clips von Wikinger Max, von Codex erstellt.", byState: false }, CLAUDE_STYLE, QUATERNIUS_STYLE];

// Variants on Max' skeleton share his styles: the clips bind to the bones by name. Mili's rig rests
// differently (and has breast bones), so her styles are her own, built by scripts/assets/build-mili.mjs.
export const ANIMATION_STYLES: Partial<Record<FigureId, readonly AnimationStyle[]>> = {
  rig_max: [{ id: "codex", name: "Codex", note: "Mit dem Modell geliefert, von Codex erstellt. Läuft so im Spiel.", byState: false }, CLAUDE_STYLE, QUATERNIUS_STYLE],
  lab_max_claude: LAB_MAX_STYLES,
  lab_max_q: LAB_MAX_STYLES,
  lab_mili: [
    { id: "claude", name: "Claude", note: "Mit dem Modell gebaut: Stehen von Codex, alle übrigen Bewegungen als Claudes Posen; Füße per IK am Boden.", byState: false },
    { id: "quaternius", name: "Quaternius", note: "Alle Spielbewegungen der Universal Animation Library (CC0), auf Milis Skelett übertragen.", file: "lab/mili.quaternius.glb", byState: true }
  ]
};

/** The styles of a figure; none for figures without alternatives. */
export const stylesOf = (id: FigureId): readonly AnimationStyle[] => ANIMATION_STYLES[id] ?? [];

const loaded = new Map<string, Promise<ClipSet>>();
/** The clips of a style that comes from a file (with the standing one-shot added); cached. */
export function loadAnimationStyle(style: AnimationStyle & { file: string }): Promise<ClipSet> {
  return loadClips(style.file, style);
}

export function loadClips(file: string, style?: AnimationStyle): Promise<ClipSet> {
  return loadClipUrl(`${import.meta.env.BASE_URL}models/${file}`, style);
}

export function loadClipUrl(file: string, style?: AnimationStyle): Promise<ClipSet> {
  let request = loaded.get(file);
  if (!request) {
    request = new GLTFLoader().loadAsync(file).then(gltf => ({ clips: style ? withStand(gltf.animations) : gltf.animations, byState: style?.byState ?? false }));
    loaded.set(file, request);
    request.catch(() => loaded.delete(file));
  }
  return request;
}

/** The Hot Mili's fight clips on her own skeleton: every clip of the games, twelve of them her own (scripts/assets/build-mili-fight.mjs). */
export const MILI_PACK = "lab/mili.fight.glb";
/**
 * Broader than the bodies the kit pack is cleared for: their own arm and leg tracks on top of it
 * (scripts/assets/build-broad-fight.mjs), so that no hand stands in the trunk.
 */
export const BROAD_PACKS: Partial<Record<FigureId, string>> = {
  rig_lil_schmidt: "lab/lil_schmidt.fight.glb", rig_mc_goldie: "lab/mc_goldie.fight.glb", rig_bolt: "lab/bolt.fight.glb", rig_glubschi: "lab/glubschi.fight.glb"
};
/** The clips of a pack with the tracks of `own` in place of those of the same bone. */
export function withTracks(clips: readonly AnimationClip[], own: readonly AnimationClip[]): AnimationClip[] {
  return clips.map(clip => {
    const tracks = new Map(own.find(c => c.name === clip.name)?.tracks.map(t => [t.name, t]));
    return tracks.size ? new AnimationClip(clip.name, clip.duration, [...clip.tracks.filter(t => !tracks.has(t.name)), ...tracks.values()]) : clip;
  });
}
/** Only rigs for which we have a combat pack. Never bind Max tracks to an A-pose draft. */
export function combatFile(id: FigureId) {
  if (FIGURE_SPECS[id].kind !== "own") return "combat.kit.glb";
  if (id === "rig_max" || id === "rig_sonnenschmied" || id === "lab_max_claude" || id === "lab_max_q" || (FORGE_FIGURES as readonly FigureId[]).includes(id)) return "combat.max.glb";
}

import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { withStand, type ClipSet, type FigureId } from "./riggedFigure";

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
  let request = loaded.get(style.file);
  if (!request) {
    request = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${style.file}`).then(gltf => ({ clips: withStand(gltf.animations), byState: style.byState }));
    loaded.set(style.file, request);
    request.catch(() => loaded.delete(style.file));
  }
  return request;
}

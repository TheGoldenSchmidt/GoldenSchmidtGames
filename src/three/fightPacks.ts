import { BROAD_PACKS, MILI_PACK, loadClipUrl, loadClips, withTracks } from "./animationStyles";
import { FIGURE_SPECS, type ClipSet, type FigureId } from "./riggedFigure";

// Vite fingerprints the very same GLBs as the Unity build.
const kitUrl = new URL("../../unity/GoldenSchmidtUnity/Assets/GSG/Models/fight_anims.glb", import.meta.url).href;
const maxUrl = new URL("../../unity/GoldenSchmidtUnity/Assets/GSG/Models/max_fight.glb", import.meta.url).href;

/** Which pack the games play a figure's fight clips from; figures with the same answer share their clips. */
export const fightPack = (id: FigureId) => id === "lab_mili" ? "mili" : BROAD_PACKS[id] ?? (FIGURE_SPECS[id].kind === "own" ? "max" : "kit");

/** The fight clips of a figure as the games play them. */
export async function loadFightClips(id: FigureId): Promise<ClipSet> {
  const pack = fightPack(id); if (pack === "mili") return loadClips(MILI_PACK).catch(() => loadClipUrl(maxUrl)); // offline before the first download: see loadCharacterKit
  const [set, broad] = await Promise.all([loadClipUrl(FIGURE_SPECS[id].kind === "own" ? maxUrl : kitUrl),
    // Without its corrections a broad figure still fights: the arms only stand closer to the body.
    BROAD_PACKS[id] ? loadClips(BROAD_PACKS[id]!).catch(() => undefined) : undefined]);
  return broad ? { ...set, clips: withTracks(set.clips, broad.clips) } : set;
}

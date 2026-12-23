/**
 * Bakes the solid bodies (src/three/bodySolver.ts) into the fight packs of the games: phones play plain
 * clips there, without a solver. Every clip runs over each body of the list in turn; where an arm or a
 * leg stands in the own body, its bones get new keys at 30 Hz (one key in a held pose). Everything else stays as it was.
 * Used by build-fight-anims.mjs, build-mili-fight.mjs and build-broad-fight.mjs (run with tsx).
 */
import * as T from "three";
import { Body, solveTrack } from "../../src/three/bodySolver";
import { withFist } from "../../src/three/combatPilot";
import type { FigureId } from "../../src/three/riggedFigure";
import { nodeFigure } from "../figure-kit";

const FPS = 30;
/** Corrections below this (m) are left out: skin may touch skin. */
const LEAST = .004;

export async function solidClips(clips: T.AnimationClip[], figures: readonly FigureId[], loops: ReadonlySet<string>, skin?: number) {
  let changed = 0;
  for (const id of figures) {
    const fig = await nodeFigure(id), body = Body.of(fig.group)!, before = clips.map(c => c.clone());
    if (skin) body.skin = skin;
    for (const [k, clip] of clips.entries()) {
      const d = clip.duration, pose = (t: number) => { body.restore(); fig.pose(0, d && Math.min(t, d - 1e-4) / d); };
      body.restore(); fig.preview(withFist(id, before[k]));
      const track = solveTrack([body], d, loops.has(clip.name), pose);
      if (track.most < LEAST) continue;
      const n = Math.max(1, Math.round(d * FPS)), times = d ? Array.from({ length: n + 1 }, (_, i) => i / n * d) : [0], bones = body.limbs.flatMap(l => l.bones), values = bones.map(() => [] as number[]), off = bones.map(() => 0), plain: T.Quaternion[][] = [];
      for (const t of times) { pose(t); plain.push(bones.map(b => b.quaternion.clone())); }
      times.forEach((t, i) => { pose(t); track.apply(Math.max(0, Math.min(t, d - 1e-4))); bones.forEach((b, j) => { b.quaternion.toArray(values[j], i * 4); off[j] = Math.max(off[j], b.quaternion.angleTo(plain[i][j])); }); });
      bones.forEach((bone, j) => {
        if (off[j] < .004) return;
        const name = `${bone.name}.quaternion`, at = clip.tracks.findIndex(t => t.name === name), next = new T.QuaternionKeyframeTrack(name, times, values[j]);
        if (at < 0) clip.tracks.push(next); else clip.tracks[at] = next;
        changed++;
      });
    }
    fig.dispose();
  }
  console.log(`Feste Körper: ${changed} Gliederspuren an ${figures.length} Figuren nachgeführt`);
  return clips;
}

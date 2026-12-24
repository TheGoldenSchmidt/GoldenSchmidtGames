import * as T from "three";
import { GK, MOVES } from "../../shared/matches/goldenKombat";
import { ULTIS } from "../matches/games/kombatUlti";
import type { Effect } from "./impactEffects";
import type { SpecialScene } from "./specialScene";
import { createUltiEffects, type UltiBody, type UltiDouble } from "./ultiEffects";

/**
 * An ulti of Golden Kombat in the pilot's preview: the same props, light and limbs as in the game (ultiEffects.ts), set down
 * where the first blow of `plan` lands. The stage poses both bodies before every picture, so limbs and hold start anew each time.
 */
export function createUltiPreview(parent: T.Object3D, { act, start, base }: NonNullable<SpecialScene["ulti"]>, by: UltiBody, on: UltiBody, double: () => UltiDouble, calm: boolean): Effect {
  const { faction, last, length } = ULTIS[act], made = createUltiEffects(faction, parent, by, on, GK.ultiGap, double, calm), { frame } = made; let was = 0;
  // The pilot's figures face +Z, as the ulti's own frame does; its lights are not shared with other effects here.
  frame.position.set(0, 0, base); frame.add(...made.lights); frame.updateMatrixWorld(true);
  return {
    object: frame,
    update(now) {
      const t = now - start, dt = Math.min(.1, Math.max(0, t - was)); was = t;
      if (t < 0 || t * 1000 > length) { made.rest(); return; }
      if (t * 1000 < MOVES[act].ms) made.limbs("by", t);
      if (t * 1000 < last) { made.limbs("on", t); made.hold(t); }
      made.update(t, dt);
    },
    dispose() { made.dispose(); }
  };
}

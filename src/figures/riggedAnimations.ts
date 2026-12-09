import type { LoopState, OneShot } from "../three/riggedFigure";

/**
 * Every clip of the rigged characters (`public/models/anims.glb`, built by
 * scripts/assets/build-characters.mjs; "hang" is cut from "climb" at load time)
 * with a German name. Typed as records, so a new loop or one-shot fails to
 * compile until it has a name here. The keys are the clip names in the file;
 * Unity uses the same names.
 */
const LOOPS: Record<LoopState, string> = {
  idle: "Stehen", jog: "Joggen", sprint: "Sprinten", push: "Schieben", air: "In der Luft", slide: "Rutschen",
  dance: "Tanzen", hang: "Hängen", climb: "Hochziehen", crouch: "Hocken", crouchWalk: "Hockend gehen", drive: "Fahren"
};
const SHOTS: Record<OneShot, string> = {
  dash: "Hechten", hit: "Treffer", hitLight: "Leichter Treffer", jumpStart: "Absprung", land: "Landung",
  slideStart: "Rutschbeginn", cheer: "Jubeln", roll: "Rollen", punch: "Schlagen", death: "Ausscheiden"
};
export const RIGGED_LOOPS = Object.entries(LOOPS).map(([clip, name]) => ({ clip: clip as LoopState, name }));
export const RIGGED_SHOTS = Object.entries(SHOTS).map(([clip, name]) => ({ clip: clip as OneShot, name }));

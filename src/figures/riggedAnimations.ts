import type { LoopState, OneShot } from "../three/riggedFigure";

/**
 * Every clip of the rigged characters (`public/models/anims.glb`, built by
 * scripts/assets/build-characters.mjs; "hang" is cut from "climb" at load time, "taunt"
 * is keyed by Claude in scripts/assets/max-animation-styles.mjs)
 * with a German name. Typed as records, so a new loop or one-shot fails to
 * compile until it has a name here. The keys are the clip names in the file;
 * Unity uses the same names. Own models (scripts/assets/build-own-figures.mjs)
 * name their clips by game state too, except `run` and the whole `jump`.
 */
const LOOPS: Record<LoopState, string> = {
  idle: "Stehen", jog: "Joggen", sprint: "Sprinten", push: "Schieben", air: "In der Luft", slide: "Rutschen",
  dance: "Tanzen", hang: "Hängen", climb: "Hochziehen", crouch: "Hocken", crouchWalk: "Hockend gehen", drive: "Fahren"
};
const SHOTS: Record<OneShot, string> = {
  dash: "Hechten", hit: "Treffer", hitLight: "Leichter Treffer", jumpStart: "Absprung", land: "Landung",
  slideStart: "Rutschbeginn", cheer: "Jubeln", roll: "Rollen", punch: "Schlagen", death: "Ausscheiden", jump: "Springen",
  taunt: "Hintern zeigen", present: "Sonnenwürfel zeigen", kiss: "Handkuss"
};
const OWN_CLIPS: Record<string, string> = { run: "Laufen", walk: "Gehen" };
export const RIGGED_LOOPS = Object.entries(LOOPS).map(([clip, name]) => ({ clip: clip as LoopState, name }));
export const RIGGED_SHOTS = Object.entries(SHOTS).filter(([clip]) => clip !== "present" && clip !== "kiss").map(([clip, name]) => ({ clip: clip as OneShot, name }));
/** German name of a game state, by the clip that plays it (own models run on `run`). */
export const animationName = (state: LoopState | OneShot, clip: string = state) => OWN_CLIPS[clip] ?? (LOOPS as Record<string, string>)[state] ?? (SHOTS as Record<string, string>)[state];

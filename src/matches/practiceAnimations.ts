import { animationName } from "../figures/riggedAnimations";
import type { LoopState, OneShot } from "../three/riggedFigure";
export const PRACTICE_LOOPS: {name:string;clip:LoopState}[]=[{name:"Stehen",clip:"idle"},{name:"Gehen",clip:"jog"},{name:"Laufen",clip:"sprint"},{name:"Festhalten",clip:"push"},{name:"In der Luft",clip:"air"},{name:"Rutschen",clip:"slide"},{name:"Tanzen",clip:"dance"},{name:"An der Kante",clip:"hang"},{name:"Hochziehen",clip:"climb"},{name:"Ducken",clip:"crouch"},{name:"Geduckt gehen",clip:"crouchWalk"}];
export const PRACTICE_SHOTS: {name:string;clip:OneShot}[]=[{name:"Hechten",clip:"dash"},{name:"Treffer",clip:"hit"},{name:"Leichter Treffer",clip:"hitLight"},{name:"Absprung",clip:"jumpStart"},{name:"Landung",clip:"land"},{name:"Rutschbeginn",clip:"slideStart"},{name:"Jubeln",clip:"cheer"},{name:"Rollen",clip:"roll"},{name:"Schlagen",clip:"punch"},{name:"Ausscheiden",clip:"death"}];

const gestures: OneShot[] = ["taunt", "kiss"];
const miliShots = [...PRACTICE_SHOTS, ...gestures.map(clip => ({ clip, name: animationName(clip) }))];
export const practiceShotsFor = (character?: string) => character === "lab_mili_codex" ? miliShots : PRACTICE_SHOTS;

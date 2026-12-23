/**
 * Combat animation pilot, stage 5: the set the games play. Seven clips are made anew (guard, cross,
 * shoulder charge, charged punch, charging, both throws with their victim) and the stage-4 uppercut,
 * hook and body check are taken over. Every other clip keeps its keys and gets the new guard.
 *
 * The old guard held the rear forearm inside the chest of ten of twelve figures, and every clip
 * starts and ends in it. The new one carries the rear fist beside the chin with the elbow in front
 * of the ribs. `reguard` moves the arms of every pose that is near the old guard by the same step,
 * fading out with the distance, so all clips still chain without a jump.
 *
 * Same rules as before (combat-pilot-poses.mjs): in place, 1/30 s, +X the figure's left, +Y up,
 * +Z forward, degrees, hips in metres. Contacts stay in the hit windows of both games.
 */
import { AIR, GUARD as OLD_GUARD, PILOT } from "./combat-pilot-poses.mjs";
import { CHARGE as OLD_CHARGE, STAGE2, TUMBLE } from "./combat-pilot2-poses.mjs";
import { STAGE3 } from "./combat-pilot3-poses.mjs";
import { STAGE4 } from "./combat-pilot4-poses.mjs";
import { variants } from "./combat-codex-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
const BALL = .14;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });
const legL = (thigh, out, knee, foot = 0) => ({ ikL: 0, "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// ---- The guard, and how it reaches every other clip ----------------------------------------------

export const GUARD = { ...OLD_GUARD, ...L(60, 90, 82, 9), ...R(81, 86, 84, 19) };
const ARMS = { L: ["UpperArmL.r", "LowerArmL.r"], R: ["UpperArmR.r", "LowerArmR.r"] };
/** Reach of the step in degrees: a pose this far from the old guard moves by a third of it. */
const REACH = 26;
/** A pose of the older stages with its arms moved from the old guard towards the new one. */
export function rearm(pose) {
  const out = { ...pose };
  for (const names of Object.values(ARMS)) {
    const far = Math.hypot(...names.flatMap(n => (pose[n] ?? [0, 0, 0]).map((v, i) => v - OLD_GUARD[n][i]))), by = Math.exp(-((far / REACH) ** 2));
    if (by > .004) for (const n of names) out[n] = pose[n].map((v, i) => Math.round((v + (GUARD[n][i] - OLD_GUARD[n][i]) * by) * 100) / 100);
  }
  return out;
}
/** A clip of the older stages in the new guard. */
export const reguard = entry => entry.keys ? { ...entry, keys: entry.keys.map(([t, pose, ...rest]) => [t, rearm(pose), ...rest]) } : entry;

// ---- 1 Guard --------------------------------------------------------------------------------------

// Alive on the balls of the feet: two small bounces per second, the weight goes from the rear to the
// lead leg and back, the fists breathe against the body and the lead hand feels its way forward.
const giDown = { ...GUARD, "Hips.p": [.02, -.135, .026], "Hips.r": [1, -6, 1], "Spine.r": [11, -4, 0], "Head.r": [4, 11, 0], kneeOut: 19, ...rear(-.2, { heel: .014 }), ...L(57, 86, 82, 7), ...R(78, 89, 84, 18) };
const giUp = { ...GUARD, "Hips.p": [-.002, -.072, .004], "Hips.r": [0, -10, 0], "Spine.r": [4, -6, 0], "Head.r": [1, 16, 0], ...lead(.185, { heel: .012 }), ...rear(-.2, { heel: .022 }), ...L(64, 88, 82, 10), ...R(84, 85, 84, 20) };
const giBack = { ...GUARD, "Hips.p": [-.024, -.128, -.026], "Hips.r": [0, -14, -1], "Spine.r": [7, -9, -1], "Head.r": [3, 22, 0], kneeOut: 19, ...L(56, 95, 82, 10), ...R(80, 90, 84, 19) };

// ---- 2 Cross ----------------------------------------------------------------------------------------

// The rear hip starts, then the trunk, then the fist: it leaves the chin last and goes straight
// through the centre line. The rear heel turns out, the lead fist comes home to the cheek, the chin
// disappears behind the striking shoulder. The body rides over the lead knee.
const crLoad = { ...GUARD, "Hips.p": [-.036, -.158, -.06], "Hips.r": [0, -24, 0], "Spine.r": [11, -14, 0], "Chest.r": [2, -3, 0], "Head.r": [1, 36, 0], kneeOut: 20, ...L(66, 84, 84, 6), ...R(64, 98, 86, 18) };
const crHip = { ...GUARD, "Hips.p": [.004, -.16, .012], "Hips.r": [0, 8, 0], "Spine.r": [12, -18, -2], "Chest.r": [3, -4, 0], "Head.r": [2, 12, 0], kneeOut: 16, ...rear(-.2, { heel: .036, yaw: 4 }), ...L(62, 92, 83, 8), ...R(62, 100, 84, 12) };
const crWhip = { ...GUARD, "Hips.p": [.028, -.142, .064], "Hips.r": [0, 22, 0], "Spine.r": [12, 4, -3], "Chest.r": [3, 4, 0], "Head.r": [4, -26, 0], kneeOut: 13, ...rear(-.2, { heel: .055, yaw: 20 }), "ShoulderR.r": [0, 4, -4],
  ...L(60, 100, 82, 6), ...R(82, 62, 87, -14) };
const crHit = { ...GUARD, "Hips.p": [.04, -.138, .1], "Hips.r": [0, 28, 0], "Spine.r": [13, 16, -4], "Chest.r": [3, 8, -1], "Head.r": [6, -50, 2], kneeOut: 12, ...rear(-.2, { heel: .066, yaw: 32 }), "ShoulderR.r": [0, 16, -9],
  ...L(60, 104, 82, 4), ...R(102, 3, 90, -52) };
const crSnap = { ...crHit, "Hips.p": [.045, -.142, .112], "Hips.r": [0, 31, 0], "Spine.r": [14, 18, -5], "Head.r": [6, -55, 3], "ShoulderR.r": [0, 19, -10], ...R(103, 1, 90, -55) };
const crPull = { ...GUARD, "Hips.p": [.038, -.146, .07], "Hips.r": [0, 20, 0], "Spine.r": [12, 9, -3], "Head.r": [4, -30, 1], kneeOut: 13, ...rear(-.2, { heel: .05, yaw: 18 }), ...L(60, 98, 82, 6), ...R(90, 44, 88, -18) };
const crBack = { ...GUARD, "Hips.p": [.018, -.122, .03], "Hips.r": [0, 4, 0], "Spine.r": [9, 1, 0], "Head.r": [3, -5, 0], ...rear(-.2, { heel: .024, yaw: -4 }), ...R(82, 70, 87, 14) };

// ---- 3 Shoulder charge ------------------------------------------------------------------------------

// The old one pushed a chest with crossed arms. Now the body winds over the rear leg, then drops and
// turns side-on: the folded lead arm is the ram, elbow and shoulder first, the rear fist is torn
// back. The head stays behind the shoulder, the rear leg drives until it is long.
const rmWind = { ...GUARD, "Hips.p": [-.07, -.2, -.13], "Hips.r": [2, 12, 3], "Spine.r": [18, 10, 5], "Chest.r": [4, 4, 0], "Head.r": [-4, -24, -4], kneeOut: 26, ...lead(.185, { heel: .03 }), ...L(58, 108, 70, 24), ...R(76, 90, 82, 23) };
const rmDive = { ...GUARD, "Hips.p": [-.01, -.26, .08], "Hips.r": [4, -30, -8], "Spine.r": [18, -8, -8], "Chest.r": [4, -3, -2], "Head.r": [-8, 34, 10], kneeOut: 18, ...lead(.29, { up: .05, pitch: -10, yaw: -10 }), ...rear(-.22, { heel: .06, yaw: -30 }),
  ...L(50, 130, 34, 18), ...R(24, 92, 66, 6) };
const rmHit = { ...GUARD, "Hips.p": [-.01, -.27, .26], "Hips.r": [6, -62, -16], "Spine.r": [8, -18, -18], "Chest.r": [2, -6, -8], "Head.r": [-8, 72, 22], kneeOut: 6, ...lead(.4, { x: .02, yaw: -26 }), ...rear(-.24, { heel: .08, yaw: -50 }),
  "ShoulderL.r": [0, -4, 12], ...L(44, 138, 4, 14), ...R(-26, 88, 46, -6) };
const rmDrive = { ...rmHit, "Hips.p": [-.012, -.28, .295], "Hips.r": [6, -66, -18], "Spine.r": [9, -20, -21], "Head.r": [-8, 77, 26], ...L(44, 139, 0, 12), ...R(-32, 84, 44, -10) };
const rmHold = { ...rmHit, "Hips.p": [-.006, -.25, .23], "Hips.r": [4, -52, -9], "Spine.r": [10, -15, -10], "Head.r": [-4, 60, 12], kneeOut: 10, ...L(48, 132, 24, 16), ...R(-4, 90, 56, 0) };
const rmBack = { ...GUARD, "Hips.p": [.004, -.18, .09], "Hips.r": [2, -28, -2], "Spine.r": [10, -10, -2], "Head.r": [2, 34, 2], kneeOut: 18, ...lead(.28, { up: .035, yaw: -8 }), ...L(54, 108, 60, 14), ...R(48, 90, 74, 14) };

// ---- 5 Charging, 4 the charged punch ----------------------------------------------------------------

// The old figure stood still with the fist beside the hip. Now it draws itself like a bow: weight
// deep on the rear leg, the lead arm aims at the opponent, the rear fist is cocked high behind the
// ear. While it charges the body screws in further, stops, and trembles with the load.
export const CHARGE = { ...GUARD, "Hips.p": [-.09, -.2, -.14], "Hips.r": [0, -36, 3], "Spine.r": [2, -26, 8], "Chest.r": [0, -8, 3], "Head.r": [2, 66, -8], kneeOut: 26, ...lead(.24, { yaw: 4 }), ...rear(-.22, { yaw: -46 }),
  ...L(14, 18, 8, 10), ...R(62, 104, 22, -6) };
const caDeep = { ...CHARGE, "Hips.p": [-.105, -.285, -.2], "Hips.r": [1, -46, 5], "Spine.r": [-1, -32, 12], "Chest.r": [-2, -10, 4], "Head.r": [4, 82, -13], kneeOut: 30, ...lead(.24, { heel: .03, yaw: 4 }), ...L(20, 10, 2, 4), ...R(58, 112, 16, -16) };
const caPeak = { ...caDeep, "Hips.p": [-.108, -.3, -.212], "Hips.r": [1, -49, 5], "Spine.r": [-2, -34, 13], "Head.r": [4, 86, -14], ...R(56, 115, 14, -20) };
const shake = (side) => ({ ...caPeak, "Hips.p": [-.108 + side * .004, -.297, -.21], "Spine.r": [-2 + side * 1.6, -34 + side * 1.4, 13 - side], "Head.r": [4 - side * 1.5, 86 - side * 2, -14 + side], ...L(20 + side * 2, 11, 2, 4), ...R(56 + side * 4, 115 - side * 3, 14, -20) });
// The bow is let go: first the hips, the fist still behind the ear, then trunk and shoulder, last the
// arm. The rear leg pushes the body over the lead knee, the lead fist is torn back as counterweight.
const suGather = { ...GUARD, "Hips.p": [-.05, -.15, -.07], "Hips.r": [0, -20, 2], "Spine.r": [6, -14, 4], "Chest.r": [0, -4, 0], "Head.r": [2, 38, -4], kneeOut: 22, ...L(40, 60, 46, 8), ...R(70, 94, 56, 8) };
const suHip = { ...GUARD, "Hips.p": [-.03, -.27, -.02], "Hips.r": [2, 6, 0], "Spine.r": [6, -36, 6], "Chest.r": [0, -12, 2], "Head.r": [0, 40, -4], kneeOut: 24, ...lead(.24), ...rear(-.22, { heel: .05, yaw: -4 }), ...L(18, 40, 22, 6), ...R(60, 114, 20, -14) };
const suWhip = { ...GUARD, "Hips.p": [.03, -.24, .2], "Hips.r": [4, 34, 4], "Spine.r": [12, -4, 2], "Chest.r": [2, 0, 0], "Head.r": [0, -26, -4], kneeOut: 12, ...lead(.24), ...rear(-.22, { heel: .085, yaw: 24 }), ...L(0, 84, 46, -8), ...R(74, 74, 60, -34) };
const suHit = { ...GUARD, "Hips.p": [.05, -.22, .31], "Hips.r": [5, 50, 9], "Spine.r": [11, 20, 9], "Chest.r": [3, 9, 3], "Head.r": [-2, -76, -14], kneeOut: 8, ...lead(.24), ...rear(-.22, { heel: .11, yaw: 40 }), "ShoulderR.r": [0, 20, -10], ...L(-16, 92, 52, -14), ...R(98, 2, 84, -72) };
const suThrough = { ...suHit, "Hips.p": [.052, -.235, .335], "Hips.r": [5, 55, 11], "Spine.r": [13, 25, 11], "Chest.r": [3, 11, 4], "Head.r": [-2, -87, -17], "ShoulderR.r": [0, 24, -10], ...L(-22, 90, 50, -18), ...R(97, 2, 84, -84) };
const suHeavy = { ...GUARD, "Hips.p": [.05, -.25, .28], "Hips.r": [5, 38, 4], "Spine.r": [15, 14, 3], "Chest.r": [3, 5, 0], "Head.r": [-4, -52, -4], kneeOut: 14, ...lead(.24), ...rear(-.2, { heel: .075, yaw: 26 }), ...L(14, 98, 60, 0), ...R(86, 40, 86, -40) };
const suBack = { ...GUARD, "Hips.p": [.02, -.17, .1], "Hips.r": [2, 8, 0], "Spine.r": [11, 3, 0], "Head.r": [2, -8, 0], kneeOut: 18, ...lead(.22, { up: .02 }), ...rear(-.2, { heel: .03, yaw: 0 }), ...L(48, 92, 76, 8), ...R(80, 74, 86, 12) };

// ---- 6 Throws ---------------------------------------------------------------------------------------

// Both hands grip the upper arms of the opponent, whose hands clutch the gripping wrists: thrower and
// thrown are drawn for one distance (see GRIP), the game brings them there while the grip lasts.
const gpReach = { ...GUARD, "Hips.p": [.01, -.14, .07], "Hips.r": [2, -4, 0], "Spine.r": [13, -2, 0], "Head.r": [2, 6, 0], kneeOut: 18, ...lead(.24), ...rear(-.2, { heel: .03 }), ...L(80, 34, 72, -4), ...R(80, 38, 72, -6) };
const gpGrab = { ...gpReach, "Hips.p": [.012, -.15, .09], "Spine.r": [15, -2, 0], ...L(84, 24, 74, 0), ...R(84, 26, 74, 0) };
// Garde, over the shoulder: turn in and load the opponent onto the back, then the legs explode and the
// whole trunk folds forward and round, the arms finish down in front.
const gpTug = { ...GUARD, "Hips.p": [-.01, -.24, .0], "Hips.r": [2, -8, 0], "Spine.r": [8, -4, 0], "Chest.r": [0, 0, 0], "Head.r": [-8, 10, 0], kneeOut: 26, ...lead(.24), ...rear(-.2), ...L(66, 78, 70, 0), ...R(66, 82, 70, 0) };
const ovSink = { ...gpTug, "Hips.p": [.05, -.33, .1], "Hips.r": [8, -6, -4], "Spine.r": [22, -4, -10], "Chest.r": [4, 0, -4], "Head.r": [-10, 8, -20], kneeOut: 30, ...L(88, 58, 68, 0), ...R(88, 60, 68, 0) };
const ovHeave = { ...GUARD, "Hips.p": [.05, -.09, .04], "Hips.r": [-4, -4, -4], "Spine.r": [-6, -2, -10], "Chest.r": [-4, 0, -4], "Head.r": [-6, 6, -20], ...lead(.24, { heel: .03 }), ...rear(-.2, { heel: .06 }), ...L(158, 34, 74, 0), ...R(156, 36, 74, 0) };
const ovOver = { ...ovHeave, "Hips.p": [.04, -.1, .02], "Hips.r": [-8, -4, -4], "Spine.r": [-14, -2, -10], "Chest.r": [-8, 0, -4], "Head.r": [-8, 6, -18], ...rear(-.24, { heel: .03 }), ...L(196, 24, 76, 0), ...R(194, 26, 76, 0) };
const ovLook = { ...GUARD, "Hips.p": [-.02, -.18, -.03], "Hips.r": [2, -14, 0], "Spine.r": [8, -10, 0], "Head.r": [-4, 22, 0], kneeOut: 22, ...L(58, 60, 66, 2), ...R(56, 66, 66, 4) };
// Schattenklan, away: pull the opponent onto the lead knee, then both palms and the whole rear leg
// shove them off.
const awTug = { ...gpTug, "Hips.p": [-.03, -.2, -.07], "Hips.r": [0, -14, 0], "Spine.r": [4, -8, 0], "Head.r": [2, 20, 0], ...L(70, 98, 74, -4), ...R(66, 102, 74, -4) };
const awKnee = { ...awTug, "Hips.p": [-.02, -.1, .05], "Hips.r": [-8, -12, 0], "Spine.r": [18, -6, 0], "Head.r": [2, 16, 0], ...lead(.3, { up: .46, pitch: 30 }), ...rear(-.2, { heel: .06, yaw: -20 }), ...L(66, 44, 72, 0), ...R(64, 48, 72, 0) };
const awPlant = { ...awTug, "Hips.p": [0, -.2, .05], "Hips.r": [2, -10, 0], "Spine.r": [10, -6, 0], "Head.r": [2, 14, 0], ...lead(.34, { up: .06, pitch: -8 }), ...rear(-.2, { heel: .06, yaw: -20 }), ...L(62, 62, 74, -2), ...R(60, 66, 74, -2) };
const awShove = { ...GUARD, "Hips.p": [.02, -.2, .24], "Hips.r": [4, 0, 0], "Spine.r": [16, 0, 0], "Chest.r": [4, 0, 0], "Head.r": [2, 0, 0], kneeOut: 14, ...lead(.36), ...rear(-.22, { heel: .1, yaw: -8 }), "ShoulderL.r": [0, -14, 8], "ShoulderR.r": [0, 14, -8], ...L(94, 4, 82, -6), ...R(94, 4, 82, -6) };
const awThrough = { ...awShove, "Hips.p": [.02, -.205, .265], "Spine.r": [19, 0, 0], ...L(96, 2, 82, -6), ...R(96, 2, 82, -6) };
const awBack = { ...GUARD, "Hips.p": [.014, -.15, .1], "Hips.r": [2, -6, 0], "Spine.r": [11, -4, 0], "Head.r": [2, 10, 0], ...lead(.24, { up: .03 }), ...rear(-.2, { heel: .03 }), ...L(66, 70, 80, 8), ...R(74, 74, 84, 18) };
// The gripped one: caught upright, clutching at the arms that hold them, dragged off their feet …
const hdGrip = { ...GUARD, "Hips.p": [.01, -.1, .04], "Hips.r": [6, -4, 0], "Spine.r": [8, -4, 2], "Chest.r": [0, 0, 0], "Head.r": [-10, 8, 6], ...lead(.24), ...rear(-.2, { heel: .06 }), ...L(68, 74, 46, 4), ...R(68, 78, 46, 4) };
const hdTug = { ...hdGrip, "Hips.p": [.02, -.06, .1], "Hips.r": [14, -2, 2], "Spine.r": [14, -2, 4], "Head.r": [18, 4, 8], ...lead(.24, { heel: .06 }), ...rear(-.2, { heel: .11, yaw: -14 }), ...L(74, 66, 44, 0), ...R(74, 70, 44, 0) };
// … over the shoulder: legs swing up behind, the body turns upside down over the right one, beside the head …
const hdLoad = { ...hdTug, "Hips.p": [.28, .02, .04], "Hips.r": [34, 0, 3], "Spine.r": [20, 0, 3], "Head.r": [6, 4, 8], ...lead(.16, { heel: .12 }), ...rear(-.3, { heel: .13, yaw: -10 }), ...L(80, 50, 44, 0), ...R(80, 54, 44, 0) };
const hdRise = { ...TUMBLE, "Hips.p": [.3, .06, .02], "Hips.r": [70, 0, 4], "Spine.r": [6, 2, 2], "Chest.r": [0, 0, 0], "Head.r": [-24, 6, 6], ...legL(24, 10, 46, 20), ...legR(-10, 12, 60, 24), ...L(84, 56, 44, 0), ...R(84, 60, 44, 0) }
const hdOver = { ...hdRise, "Hips.r": [152, 4, 6], "Spine.r": [-14, 4, 4], "Chest.r": [-6, 0, 0], "Head.r": [-18, 8, 8], ...legL(10, 14, 50, 16), ...legR(-14, 14, 74, 20), ...L(120, 30, 40, -10), ...R(112, 34, 40, -12) };
/** Flat on the back in the air, limbs trailing, already near the floor its root stands on: both throws end in it and the fall takes over. */
const backFall = turn => ({ ...TUMBLE, "Hips.p": [0, -.5, 0], "Hips.r": [turn, 4, 3], "Spine.r": [14, 4, 4], "Chest.r": [6, 0, 0], "Head.r": [26, 8, 6], ...legL(58, 16, 44, 10), ...legR(40, 14, 58, 16), ...L(70, 30, 34, -10), ...R(62, 36, 30, -12) });
// … or away: folded over the knee, then shot backwards.
const hdFold = { ...hdGrip, "Hips.p": [.0, .0, -.05], "Hips.r": [24, 0, 0], "Spine.r": [34, 0, 2], "Chest.r": [8, 0, 0], "Head.r": [30, 0, 6], ...lead(.12, { heel: .1 }), ...rear(-.2, { heel: .12, yaw: -10 }), ...L(60, 50, 40, -6), ...R(56, 54, 40, -6) };
const hdShot = { ...TUMBLE, "Hips.p": [0, .02, -.05], "Hips.r": [-34, 4, 4], "Spine.r": [16, 4, 4], "Chest.r": [6, 0, 0], "Head.r": [24, 6, 6], ...legL(64, 14, 40, 10), ...legR(44, 14, 30, 14), ...L(88, 18, 40, -4), ...R(84, 22, 40, -4) };

// ---- 7 Uppercut, and the other stage-4 strikes ---------------------------------------------------------------------------
/** A stage-4 clip with single key poses (by frame) changed. */
const four = (id, changes = {}) => { const e = STAGE4.find(x => x.id === id); return { ...e, keys: e.keys.map(([t, pose, ...rest]) => [t, { ...pose, ...changes[Math.round(t / F)] }, ...rest]) }; };
// The loading fist hangs outside the thigh instead of in it, and comes home beside the head.
const uppercut = four("uppercut", { 2: R(12, 86, 62, -6), 4: R(-14, 62, 58, -12), 6: R(38, 84, 80, -14), 13: R(100, 78, 82, 2), 15: R(78, 92, 86, 18) });
// Folded arms cross one above the other.
const bodyCheck = four("bodyCheck", { 4: { ...L(84, 92, 74, 26), ...R(60, 88, 70, 26) }, 7: { ...L(60, 96, 60, 30), ...R(58, 88, 78, 8) } });

// ---- Catalogue --------------------------------------------------------------------------------------

/** Where the opponent stands in a grip, in metres in front of the thrower at a figure height of 1.65 m. */
export const GRIP = .78;

export const STAGE5 = [
  { id: "fightIdle", name: "Kampfhaltung", category: "Haltung und Aufladen", status: "verbessert", old: "fightIdle", oldStage: 1, start: "GUARD", end: "GUARD", loop: true,
    keys: [[0, GUARD], [7 * F, giDown], [14 * F, giUp], [22 * F, giBack], [30 * F, GUARD]],
    note: "Hintere Faust neben dem Kinn, Ellenbogen vor den Rippen, Gewicht wandert auf den Ballen." },
  { id: "charge", name: "Aufladen", category: "Haltung und Aufladen", status: "verbessert", old: "charge", oldStage: 2, start: "CHARGE", end: "CHARGE", loop: true,
    keys: [[0, CHARGE], [7 * F, caDeep, "out"], [10 * F, caPeak, "inout"], [11 * F, shake(1), "linear"], [12 * F, shake(-1), "linear"], [13 * F, shake(1.2), "linear"], [14 * F, shake(-1.2), "linear"], [15 * F, shake(1.4), "linear"], [16 * F, shake(-1.4), "linear"], [17 * F, caPeak, "linear"], [24 * F, CHARGE, "inout"]],
    note: "Wie ein gespannter Bogen: Zielarm vorn, Faust hinter dem Ohr, der Körper schraubt sich ein und zittert." },
  { id: "cross", name: "Gerade", category: "Schläge", status: "verbessert", old: "cross", oldStage: 1, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [2 * F, crLoad, "out"], [3 * F, crHip, "linear"], [4 * F, crWhip, "linear"], [5 * F, crHit, "linear"], [6 * F, crSnap, "out"], [8 * F, crPull, "out"], [11 * F, crBack, "inout"], [17 * F, GUARD, "brake"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 2 * F, contact: [5 * F], follow: 6 * F, recovery: 11 * F }, chain: { out: 7 * F, in: F },
    note: "Hüfte, Rumpf, Faust nacheinander; die Deckungshand bleibt an der Wange statt in den Rippen." },
  { id: "shoulder", name: "Rempler", category: "Schläge", status: "verbessert", old: "shoulder", oldStage: 1, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [4 * F, rmWind, "inout"], [6 * F, rmDive, "in"], [8 * F, rmHit, "linear"], [10 * F, rmDrive, "out"], [13 * F, rmHold, "inout"], [16 * F, rmBack, "inout"], [20 * F, GUARD, "inout"]],
    markers: { anticipation: 4 * F, footDown: 8 * F, contact: [8 * F], follow: 10 * F, recovery: 13 * F }, chain: { out: 15 * F, in: F },
    note: "Ellenbogen und Schulter als Rammbock, der Körper dreht sich quer und lehnt sich in den Gegner." },
  { id: "superPunch", name: "Superschlag", category: "Schläge", status: "verbessert", old: "superPunch", oldStage: 2, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [3 * F, suGather, "inout"], [6 * F, CHARGE, "inout"], [8 * F, suHip, "in"], [10 * F, suWhip, "linear"], [11 * F, suHit, "linear"], [12 * F, suThrough, "out"], [15 * F, suHeavy, "inout"], [19 * F, suBack, "inout"], [23 * F, GUARD, "inout"]],
    markers: { anticipation: 6 * F, contact: [11 * F], follow: 12 * F, recovery: 15 * F }, chain: { out: 19 * F, in: 6 * F },
    note: "Der gespannte Bogen schnellt los; die vordere Faust reißt als Gegengewicht nach hinten, statt im Rumpf zu stecken." },
  { ...uppercut, name: "Aufwärtshaken", category: "Schläge" },
  { ...four("hook"), name: "Haken", category: "Schläge" },
  { ...bodyCheck, name: "Körpercheck", category: "Schläge" },
  { id: "throwOver", name: "Wurf über die Schulter", category: "Würfe", status: "verbessert", old: "throwOver", oldStage: 3, start: "GUARD", end: "GUARD", openHands: true,
    keys: [[0, GUARD], [2 * F, gpReach, "in"], [3 * F, gpGrab, "out"], [6 * F, gpTug, "inout"], [8 * F, ovSink, "inout"], [10 * F, ovHeave, "strike"], [12 * F, ovOver, "out"], [16 * F, ovLook, "inout"], [22 * F, GUARD, "inout"]],
    markers: { contact: [3 * F], release: 12 * F, recovery: 16 * F }, chain: { out: 16 * F, in: 0 },
    note: "Griff an beiden Oberarmen, tief unterlaufen, dann hebt der ganze Körper den Gegner über den Kopf." },
  { id: "throwPush", name: "Wurf nach vorn", category: "Würfe", status: "verbessert", old: "throwPush", oldStage: 3, start: "GUARD", end: "GUARD", openHands: true,
    keys: [[0, GUARD], [2 * F, gpReach, "in"], [3 * F, gpGrab, "out"], [5 * F, awTug, "inout"], [7 * F, awKnee, "strike"], [9 * F, awPlant, "inout"], [11 * F, awShove, "strike"], [12 * F, awThrough, "out"], [16 * F, awBack, "inout"], [21 * F, GUARD, "inout"]],
    markers: { contact: [3 * F], knee: 7 * F, release: 11 * F, recovery: 16 * F }, chain: { out: 16 * F, in: 0 },
    note: "Heranziehen, Knie in den Bauch, dann mit beiden Händen und dem ganzen hinteren Bein wegstoßen." },
  { id: "thrown", name: "Geworfen, über die Schulter", category: "Würfe", status: "verbessert", old: "thrown", oldStage: 3, start: "GRIP", end: "BACKFALL", openHands: true,
    keys: [[0, hdGrip], [3 * F, { ...hdTug, "Hips.p": [.15, -.06, .06], "Spine.r": [10, -2, -6], "Head.r": [4, 4, -12] }, "inout"], [5 * F, hdLoad, "linear"], [7 * F, hdRise, "in"], [9 * F, hdOver, "linear"], [13 * F, { ...backFall(238), "Hips.p": [.28, -.12, 0] }, "linear"], [18 * F, backFall(284), "in"]],
    path: [[0, 0, 0], [3 * F, .06, 0], [5 * F, .14, .1, "inout"], [7 * F, .62, .7, "in"], [9 * F, 1.04, 1.02, "out"], [12 * F, 1.68, .86, "in"], [18 * F, 2.4, 0, "in"]],
    markers: { contact: [0], release: 9 * F }, chain: { out: 18 * F, in: 0 },
    note: "Gehört zu throwOver: klammert sich an die greifenden Arme, dann kopfüber über den Werfer." },
  { id: "thrownPush", name: "Geworfen, nach vorn", category: "Würfe", status: "neu", old: null, start: "GRIP", end: "BACKFALL", openHands: true,
    keys: [[0, hdGrip], [2 * F, hdTug, "inout"], [4 * F, hdFold, "linear"], [7 * F, hdFold, "linear"], [8 * F, hdShot, "linear"], [12 * F, { ...backFall(-60), "Hips.p": [0, -.1, 0], "Spine.r": [26, 4, 4], ...L(88, 18, 40, -4), ...R(84, 22, 40, -4) }, "linear"], [17 * F, backFall(-76), "in"]],
    path: [[0, 0, 0], [2 * F, .06, 0], [4 * F, -.01, .08, "out"], [6 * F, -.05, 0, "in"], [8 * F, -.14, .06], [12 * F, -.72, .3, "out"], [17 * F, -1.3, 0, "in"]],
    markers: { contact: [0], knee: 4 * F, release: 8 * F }, chain: { out: 17 * F, in: 0 },
    note: "Gehört zu throwPush: klappt über dem Knie zusammen und fliegt rückwärts davon." }
].map(e => e.id.startsWith("throw") || ["fightIdle", "charge", "cross", "shoulder", "superPunch"].includes(e.id) ? e : reguard(e));

export const SUPPORT = ["punch", "hitLight", "hit", "knockdown"];
export const CATEGORIES = ["Haltung und Aufladen", "Schläge", "Würfe"];
export const SEQUENCES = [
  { id: "jabCrossHook", name: "Jab → Gerade → Haken", steps: ["punch", "cross", "hook"], reactions: ["hitLight", "hitLight", "hit"], blend: .07 },
  { id: "crossUppercut", name: "Gerade → Aufwärtshaken", steps: ["cross", "uppercut"], reactions: ["hitLight", "hit"], blend: .07 },
  { id: "hookCheck", name: "Haken → Rempler", steps: ["hook", "shoulder"], reactions: ["hitLight", "hit"], blend: .07 }
];

/** Both throws with their victim, whose clip starts with the grip (`from`). */
export const PAIRS = [
  { id: "throwOver", name: "Wurf über die Schulter", attacker: "throwOver", victim: "thrown", distance: GRIP, from: 3 * F, release: 12 * F, contacts: [[3 * F, "both", "torso", "touch"]] },
  { id: "throwPush", name: "Wurf nach vorn", attacker: "throwPush", victim: "thrownPush", distance: GRIP, from: 3 * F, release: 11 * F, contacts: [[3 * F, "both", "torso", "touch"]] }
];

/** Everything the fight packs of the games hold, in the order of the older stages; the older poses in the new guard. The super and the fatality of stage 4 come last. */
const alternatives = [...variants[1], ...variants[2]];
export const GAME = [...[...PILOT, ...STAGE2].map(e => alternatives.find(v => v.id === e.id) ?? e), ...STAGE3]
  .map(e => STAGE5.find(n => n.id === e.id) ?? reguard(e))
  .concat(STAGE5.find(e => e.id === "thrownPush"), ...["meteorHammer", "nailStrike", "nailVictim"].map(id => reguard(STAGE4.find(e => e.id === id))));
export { AIR, OLD_CHARGE };

/**
 * Combat animation pilot, stage 2 (docs/minigames/kampfanimationen-pilot.md): 21 further clips
 * the fighting games play, and two test sequences. Same pose space, timing and rules as stage 1
 * (combat-pilot-poses.mjs): +X the figure's left, +Y up, +Z forward, degrees, hips in metres,
 * orthodox stance, every clip in place, times on 1/30 s frames.
 *
 * New shared transition poses: DUCK (crouch with guard), SHIELD_LOW (low guard), DOWN (on the
 * back, feet to the opponent), TUMBLE (thrown through the air), DIZZY (stunned stand), CHARGE (coiled
 * for the super punch), STOMP (legs driven down in the air) and VICTORY (end pose of the cheer).
 * `ground`: the generator lifts every frame so that no part of the reference bodies sinks below
 * the floor of the guard (falls, rolls and lying on the back).
 */
import { AIR, GUARD, SHIELD } from "./combat-pilot-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
/** Heel raised by `lift` metres on the ball of the foot: the pitch that keeps the ball on the floor (at most `max`°). */
const BALL = .14;
const onBall = (lift, max) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const rearBall = (lift, yaw, tilt = 30) => ({ footR: [-.05, lift, -.2], "FootR.r": [onBall(lift, tilt), yaw, 0] });
/** Lead foot pivoting on its ball (see combat-pilot-poses.mjs); the toes stay on the floor. */
function leadPivot(yaw, lift = 0, hipsYaw = 0) {
  const d = .11, a = yaw * Math.PI / 180;
  return { footL: [.047 - d * Math.sin(a), lift, .185 + d - d * Math.cos(a)], "FootL.r": [onBall(lift, 14), yaw - hipsYaw * .35, 0] };
}
/** Rear foot pivoting on its ball by `yaw` degrees (heel turns towards the opponent for negative yaw). */
function rearPivot(yaw, lift = 0, hipsYaw = 0) {
  const d = .11, a = yaw * Math.PI / 180;
  return { footR: [-.05 - d * Math.sin(a), lift, -.2 + d - d * Math.cos(a)], "FootR.r": [onBall(lift, 14), yaw - hipsYaw * .35, 0] };
}
/** Free legs (no IK), as rotations: thigh forward (−x) and out, knee bend, ankle. */
const legL = (thigh, out, knee, foot = 0) => ({ "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// ---- Transition poses ---------------------------------------------------------------------------

export const DUCK = { ...GUARD, "Hips.p": [-.012, -.37, -.07], "Hips.r": [6, -14, 0], "Spine.r": [18, -6, 0], "Chest.r": [4, 0, 0], "Head.r": [-16, 18, 0],
  kneeOut: 26, ...L(72, 104, 74, 24), ...R(68, 110, 80, 26), ...rearBall(.035, -26) };
export const SHIELD_LOW = { ...GUARD, "Hips.p": [-.03, -.3, -.08], "Hips.r": [4, -20, 0], "Spine.r": [24, -10, 0], "Chest.r": [4, -2, 0], "Head.r": [-20, 24, 0],
  kneeOut: 24, ...L(28, 44, 66, 12, 10), ...R(70, 108, 80, 26), ...rearBall(.02, -26) };
export const DOWN = { ...GUARD, ikL: 0, ikR: 0, kneeOut: 0, "Hips.p": [0, -1.2, -.04], "Hips.r": [-86, 0, 0], "Spine.r": [-2, 0, 0], "Chest.r": [0, 0, 0],
  "Head.r": [16, 8, 0], ...legL(34, 10, 64, -18), ...legR(8, 8, 12, -4), ...L(3, 14, 52, 4, 30), ...R(2, 16, 56, 6, 30) };
export const TUMBLE = { ...AIR, "Hips.p": [0, .04, -.04], "Hips.r": [-26, 8, 6], "Spine.r": [-16, 6, 4], "Chest.r": [-6, 0, 0], "Head.r": [-22, 10, 8],
  ...legL(40, 20, 76, 10), ...legR(8, 16, 52, 14), ...L(116, 40, 40, -20), ...R(74, 30, 30, -24) };
export const DIZZY = { ...GUARD, "Hips.p": [-.02, -.13, -.04], "Hips.r": [4, -10, 4], "Spine.r": [18, -4, 6], "Chest.r": [6, 0, 2], "Head.r": [22, 18, 14],
  kneeOut: 22, ...L(28, 72, 72, 6), ...R(24, 82, 74, 12) };
export const CHARGE = { ...GUARD, "Hips.p": [-.09, -.2, -.13], "Hips.r": [0, -28, 0], "Spine.r": [12, -22, -8], "Chest.r": [2, -6, 0], "Head.r": [-6, 40, 8],
  kneeOut: 24, ...L(64, 88, 74, -6), ...R(-34, 118, 58, 46), ...rearBall(.02, -28) };
export const STOMP = { ...AIR, "Hips.p": [0, .1, 0], "Hips.r": [4, -4, 0], "Spine.r": [10, -4, 0], "Head.r": [16, 4, 0],
  ...legL(8, 10, 10, 10), ...legR(-4, 8, 8, 10), ...L(118, 60, 44, -10), ...R(118, 58, 48, -12) };
export const VICTORY = { ...GUARD, "Hips.p": [.01, -.05, .01], "Hips.r": [0, -6, 0], "Spine.r": [-6, -4, 0], "Chest.r": [-4, 0, 0], "Head.r": [-14, 10, 0],
  kneeOut: 10, ...L(172, 14, 70, 10, 0), ...R(50, 118, 80, 28) };

// ---- Ground movement ----------------------------------------------------------------------------

// Duck: the knees drop the body fast under a high attack, the guard stays at the face; a small
// overshoot below the hold.
const duckDrop = { ...DUCK, "Hips.p": [-.014, -.4, -.075], "Spine.r": [20, -6, 0], "Head.r": [-18, 18, 0] };

// Forward roll in place: drop, tuck into a ball, one turn over the shoulders, open into the guard.
// The game moves the root; ground keeps the rolling back on the floor.
const rlDip = { ...GUARD, "Hips.p": [.02, -.34, .06], "Hips.r": [24, -6, 0], "Spine.r": [30, -4, 0], "Head.r": [20, 6, 0], kneeOut: 24, ...L(70, 70, 60, 10), ...R(66, 76, 62, 14) };
const tuck = (turn) => ({ ...GUARD, ikL: 0, ikR: 0, kneeOut: 0, "Hips.p": [0, -.75, .02], "Hips.r": [turn, 0, 0], "Spine.r": [34, 0, 0], "Chest.r": [10, 0, 0], "Head.r": [30, 0, 0],
  ...legL(104, 10, 132, 30), ...legR(98, 10, 136, 30), ...L(40, 110, 58, 12), ...R(36, 114, 60, 12) });
const rlOpen = { ...GUARD, "Hips.p": [-.01, -.36, -.03], "Hips.r": [18, -10, 0], "Spine.r": [26, -6, 0], "Head.r": [-6, 12, 0], kneeOut: 26, ...L(62, 104, 74, 22), ...R(56, 116, 78, 30) };

// ---- Defence ------------------------------------------------------------------------------------

const slBreath = { ...SHIELD_LOW, "Hips.p": [-.034, -.31, -.084], "Spine.r": [25, -10, 0], "Head.r": [-21, 24, 0], ...L(30, 46, 66, 12, 10) };
// Low block impact: the lead forearm is driven into the thigh, the body jolts back and lower, chin tucks.
const blImpact = { ...SHIELD_LOW, "Hips.p": [-.06, -.34, -.12], "Hips.r": [2, -16, 0], "Spine.r": [28, -6, -2], "Head.r": [-8, 20, 0], kneeOut: 28,
  ...L(18, 56, 64, 16, 10), "ShoulderL.r": [0, 6, 8] };
const blAbsorb = { ...blImpact, "Hips.p": [-.065, -.345, -.125], "Spine.r": [27, -7, -2] };

// Air dodge: tuck tight, one fast turn about the vertical axis, open into AIR.
const evTight = { ...AIR, "Hips.p": [0, .06, 0], "Spine.r": [22, -4, 0], "Head.r": [16, 0, 0], ...legL(96, 10, 136, 20), ...legR(110, 10, 132, 20),
  ...L(76, 108, 64, 22), ...R(74, 106, 66, 20) };
const spin = (pose, yaw) => ({ ...pose, "Hips.r": [pose["Hips.r"]?.[0] ?? 0, yaw, pose["Hips.r"]?.[2] ?? 0] });

// ---- Kicks --------------------------------------------------------------------------------------

// Low kick with the rear leg: the weight moves over the lead foot as it turns out, the hips swing
// round about 70°, the shin chops the opponent's calf below the knee; guard high, the rear arm
// swings back as a counterweight, then the leg re-chambers and steps back.
const klLoad = { ...GUARD, ...leadPivot(18, 0, 6), "Hips.p": [.03, -.13, .05], "Hips.r": [0, 6, 0], "Spine.r": [8, -8, 0], "Head.r": [3, 12, 0],
  ...rearBall(.05, -10), ...L(60, 100, 78, 18), ...R(44, 112, 80, 26) };
const klLift = { ...klLoad, ...leadPivot(30, .01, 14), "Hips.r": [0, 16, -2], "Head.r": [3, 0, 2], footR: [-.07, .12, -.12], "FootR.r": [34, -6, 0] };
const klChamber = { ...GUARD, ...leadPivot(50, .012, 36), "Hips.p": [.04, -.12, .06], "Hips.r": [0, 36, -6], "Spine.r": [6, -6, -4], "Head.r": [4, -20, 4],
  ikR: 0, ...legR(34, 46, 84, 26), ...L(66, 104, 76, 24), ...R(22, 70, 66, 4) };
const klHit = { ...GUARD, ...leadPivot(78, .015, 72), "Hips.p": [.03, -.16, .05], "Hips.r": [0, 72, -10], "Spine.r": [2, -4, -10], "Chest.r": [0, -4, -2],
  "Head.r": [10, -56, 8], ikR: 0, ...legR(8, 50, 8, 36), ...L(70, 108, 74, 28), ...R(-30, 30, 54, -8) };
const klThrough = { ...klHit, ...leadPivot(86, .015, 80), "Hips.r": [0, 80, -10], "Head.r": [10, -62, 8], ...legR(4, 52, 12, 36) };
const klRecoil = { ...klChamber, ...leadPivot(56, .012, 44), "Hips.r": [0, 44, -6], "Head.r": [5, -28, 4], ...legR(30, 40, 96, 24), ...R(34, 90, 72, 14) };
const klStep = { ...GUARD, ...leadPivot(16, 0, 6), "Hips.p": [.012, -.11, .02], "Hips.r": [0, 2, -2], "Spine.r": [7, -4, 0], "Head.r": [3, 6, 0],
  ikR: 1, footR: [-.05, .03, -.18], "FootR.r": [onBall(.03, 30), -24, 0], ...L(58, 100, 78, 16), ...R(44, 112, 80, 28) };
// The kicking foot is caught by IK above its spot, so it sets down without scraping through the floor.
const klDrop = { ...klStep, ...leadPivot(30, .01, 14), "Hips.p": [.02, -.115, .03], "Hips.r": [0, 14, -3], "Head.r": [4, -4, 2], footR: [-.06, .1, -.15], "FootR.r": [24, -14, 0] };

// High kick with the lead leg: a short weight shift back onto the rear leg, the lead knee lifts
// high and outside, the support foot turns its heel to the opponent and the hips roll over; the
// shin snaps through at head height while the torso leans away. Re-chamber, set the foot down.
const khLoad = { ...GUARD, "Hips.p": [-.04, -.12, -.06], "Hips.r": [0, -16, 2], "Spine.r": [6, -8, 2], "Head.r": [4, 20, 0],
  footL: [.047, .03, .17], "FootL.r": [onBall(.03, 20), 0, 0], ...L(60, 100, 78, 18), ...R(52, 116, 80, 30) };
const khLift = { ...khLoad, ...rearPivot(-26, .008, -28), "Hips.p": [-.05, -.1, -.05], "Hips.r": [0, -32, 8], "Spine.r": [3, -8, 7], "Head.r": [4, 28, -4],
  footL: [.06, .16, .12], "FootL.r": [30, 0, 0] };
const khChamber = { ...GUARD, ...rearPivot(-40, .01, -40), "Hips.p": [-.05, -.08, -.04], "Hips.r": [0, -46, 14], "Spine.r": [0, -8, 12], "Head.r": [4, 34, -10],
  ikL: 0, ...legL(64, 52, 118, 30), ...L(56, 104, 72, 30), ...R(60, 116, 78, 34) };
const khHit = { ...GUARD, ...rearPivot(-88, .02, -90), "Hips.p": [-.06, -.05, -.05], "Hips.r": [0, -90, 26], "Spine.r": [-4, -8, 18], "Chest.r": [0, -2, 6],
  "Head.r": [8, 72, -18], ikL: 0, ...legL(14, 86, 8, 38), ...L(-20, 40, 56, -4), ...R(58, 118, 76, 36) };
const khThrough = { ...khHit, ...rearPivot(-98, .02, -100), "Hips.r": [0, -100, 26], "Head.r": [8, 80, -18], ...legL(16, 88, 16, 38) };
const khRecoil = { ...khChamber, ...rearPivot(-70, .015, -66), "Hips.r": [0, -66, 14], "Head.r": [6, 54, -10], ...legL(60, 50, 120, 30) };
const khStep = { ...GUARD, ...rearPivot(-20, 0, -14), "Hips.p": [-.02, -.11, -.02], "Hips.r": [0, -14, 2], "Spine.r": [7, -6, 2], "Head.r": [3, 18, 0],
  ikL: 1, footL: [.047, .03, .16], "FootL.r": [onBall(.03, 30), 0, 0], ...L(60, 98, 78, 16), ...R(48, 114, 80, 30) };
const khDrop = { ...khStep, ...rearPivot(-30, .008, -30), "Hips.p": [-.03, -.1, -.03], "Hips.r": [0, -30, 6], "Head.r": [4, 26, -4], footL: [.06, .12, .13], "FootL.r": [22, 0, 0] };

// ---- Charge and super punch ---------------------------------------------------------------------

// Charge (loop): the coiled body sinks, trembles with tension and gathers again.
const chDeep = { ...CHARGE, "Hips.p": [-.1, -.24, -.14], "Spine.r": [15, -24, -9], "Head.r": [-8, 42, 8], ...R(-38, 122, 56, 48), ...L(66, 84, 74, -8) };
const chShake = { ...chDeep, "Hips.p": [-.097, -.235, -.138], "Spine.r": [14, -23, -7], "Head.r": [-7, 39, 9], ...R(-37, 120, 57, 47) };
const chShake2 = { ...chDeep, "Hips.p": [-.103, -.245, -.142], "Spine.r": [16, -25, -10], "Head.r": [-9, 43, 7], ...R(-39, 123, 55, 48) };

// Super punch: a quick load into the coil (= CHARGE), then the rear leg throws the whole body
// into a long lunge behind the rear fist; a short hold, then back into the guard.
const supWind = { ...GUARD, "Hips.p": [-.04, -.15, -.06], "Hips.r": [0, -18, 0], "Spine.r": [9, -12, -4], "Head.r": [-2, 28, 4], ...L(60, 92, 76, 6), ...R(10, 118, 68, 40) };
const supDrive = { ...GUARD, ...leadPivot(-10, 0, 10), "Hips.p": [.05, -.2, .27], "Hips.r": [0, 20, 0], "Spine.r": [18, 14, -6], "Chest.r": [4, 6, 0],
  "Head.r": [-8, -36, 4], "ShoulderR.r": [0, 18, -10], ...R(104, 2, 90, -58, 0), ...L(14, 118, 70, 52), "ShoulderL.r": [0, 0, 10],
  ...rearBall(.08, 30), kneeOut: 20 };
const supFollow = { ...supDrive, "Hips.p": [.055, -.205, .285], "Spine.r": [19, 15, -7], "ShoulderR.r": [0, 20, -11], ...R(105, 1, 90, -59, 0) };
const supHold = { ...supFollow, "Hips.p": [.052, -.2, .28], "Spine.r": [18, 14, -6], ...R(100, 6, 88, -54, 0) };
const supBack = { ...GUARD, "Hips.p": [.03, -.13, .06], "Hips.r": [0, 6, 0], "Spine.r": [9, 4, 0], "Head.r": [3, -4, 0], ...R(70, 84, 82, 12), ...rearBall(.03, 4) };

// ---- Air and platform attacks -------------------------------------------------------------------

// Air slam: both fists swing overhead with the body arching back, then the torso crunches and the
// clasped fists hammer down in front; the legs kick back for balance.
const asWind = { ...AIR, "Hips.r": [-10, 0, 0], "Spine.r": [-18, -2, 0], "Chest.r": [-6, 0, 0], "Head.r": [-6, 0, 0], ...legL(40, 14, 60, 20), ...legR(30, 12, 70, 20),
  ...L(166, 50, 66, 8), ...R(166, 50, 66, 8) };
const asHit = { ...AIR, "Hips.p": [0, .06, .04], "Hips.r": [22, 0, 0], "Spine.r": [34, 0, 0], "Chest.r": [8, 0, 0], "Head.r": [8, 0, 0], ...legL(20, 14, 110, 30), ...legR(6, 12, 120, 30),
  ...L(56, 12, 80, 12), ...R(56, 12, 80, 12) };
const asThrough = { ...asHit, "Hips.r": [26, 0, 0], "Spine.r": [38, 0, 0], ...L(40, 14, 80, 10), ...R(40, 14, 80, 10) };
const asBack = { ...AIR, "Spine.r": [20, -4, 0], ...L(70, 80, 64, 12), ...R(70, 76, 66, 16) };

// Shoulder rocket: a deep coil, then the legs fire the body straight up behind the lead shoulder
// and the rising rear fist; the body stretches and tucks into AIR at the top.
const rkCoil = { ...GUARD, "Hips.p": [-.02, -.3, -.04], "Hips.r": [10, -24, 0], "Spine.r": [26, -16, -6], "Head.r": [-14, 30, 4], kneeOut: 28,
  ...L(40, 120, 70, 30), ...R(-10, 110, 74, 34), ...rearBall(.02, -24) };
const rkPush = { ...rkCoil, "Hips.p": [0, -.04, -.01], "Hips.r": [2, -22, 0], "Spine.r": [4, -15, 4], "Head.r": [-18, 28, -2], kneeOut: 10,
  footL: [.047, .07, .185], "FootL.r": [onBall(.07, 40), 0, 0], ...rearBall(.07, -24, 40), ...L(52, 122, 64, 36), ...R(110, 60, 76, 10) };
const rkLaunch = { ...GUARD, ikL: 0, ikR: 0, kneeOut: 0, "Hips.p": [.01, .1, .02], "Hips.r": [-4, -20, 0], "Spine.r": [-8, -14, 10], "Chest.r": [-2, -6, 4], "Head.r": [-20, 26, -6],
  "ShoulderL.r": [0, 0, 14], ...legL(4, 6, 8, 40), ...legR(-6, 4, 16, 44), ...L(52, 112, 66, 30), ...R(174, 2, 64, -4) };
const rkRise = { ...rkLaunch, "Hips.p": [.01, .12, .02], "Spine.r": [-8, -12, 10], ...R(156, 22, 64, -4), ...legL(30, 8, 70, 30) };

// Stomp: the knees pull up for a frame, then both legs drive straight down; held until the floor.
const stPull = { ...AIR, "Hips.p": [0, .06, 0], "Spine.r": [18, -4, 0], "Head.r": [10, 0, 0], ...legL(100, 10, 130, 20), ...legR(108, 10, 128, 20),
  ...L(90, 90, 60, 0), ...R(90, 86, 62, 0) };
const stHold = { ...STOMP, "Hips.p": [0, .095, 0], "Spine.r": [11, -4, 0], ...L(120, 62, 44, -10), ...R(120, 60, 48, -12) };

// Stomp landing: the feet hit, the knees absorb deep with the arms thrown down, then up into the guard.
const slImpact = { ...GUARD, "Hips.p": [-.02, -.16, -.01], "Spine.r": [14, -4, 0], "Head.r": [6, 6, 0], ...L(40, 40, 56, -6), ...R(40, 40, 58, -6) };
const slAbsorb = { ...GUARD, "Hips.p": [-.04, -.42, -.06], "Hips.r": [6, -6, 0], "Spine.r": [34, -4, 0], "Head.r": [-22, 8, 0], kneeOut: 30,
  ...L(-14, 40, 60, 6), ...R(-12, 46, 62, 10) };
const slRise = { ...GUARD, "Hips.p": [0, -.17, 0], "Spine.r": [12, -4, 0], "Head.r": [0, 12, 0], ...L(48, 92, 76, 12), ...R(44, 108, 80, 28) };

// ---- Reactions ----------------------------------------------------------------------------------

// Knockdown: the blow snaps the head back and throws the arms open, the feet leave the floor, the
// body falls on its back, the legs bounce once and settle.
const kdImpact = { ...GUARD, "Hips.p": [-.08, -.1, -.12], "Hips.r": [-8, 4, 4], "Spine.r": [-16, 8, 6], "Chest.r": [-6, 4, 2], "Head.r": [-30, 6, 12],
  ...L(70, 40, 40, -30), ...R(40, 50, 52, -14) };
const kdFly = { ...GUARD, ikL: 0, ikR: 0, kneeOut: 0, "Hips.p": [-.18, -.2, -.3], "Hips.r": [-40, 4, 4], "Spine.r": [-10, 6, 4], "Chest.r": [-4, 2, 0], "Head.r": [-6, 6, 8],
  ...legL(40, 10, 40, 10), ...legR(20, 8, 30, 10), ...L(110, 30, 36, -30), ...R(80, 40, 40, -24) };
const kdLand = { ...DOWN, "Hips.p": [-.02, -1.2, -.12], "Hips.r": [-80, 2, 2], "Head.r": [-6, 6, 4], ...legL(54, 12, 60, 10), ...legR(40, 10, 40, 10), ...L(40, 30, 40, -10), ...R(30, 36, 44, -6) };
const kdBounce = { ...DOWN, "Hips.r": [-84, 0, 0], "Head.r": [24, 6, 0], ...legL(40, 10, 70, -10), ...legR(16, 8, 20, 0), ...L(20, 34, 54, 2), ...R(16, 40, 58, 4) };

// Get up: crunch up onto the elbows, pull both feet under the hips, rise through a low crouch and
// close the guard on the way up.
const guSit = { ...GUARD, ikL: 0, ikR: 0, kneeOut: 0, "Hips.p": [0, -.74, -.02], "Hips.r": [-56, 0, 0], "Spine.r": [20, -4, 0], "Chest.r": [6, 0, 0], "Head.r": [8, 10, 0],
  ...legL(84, 14, 110, 10), ...legR(78, 12, 112, 8), ...L(66, 18, 72, 10), ...R(62, 20, 74, 8) };
// Sitting up, the feet are planted (IK) so that the rock forward keeps them on the floor.
const guSitIk = { ...guSit, ikL: 1, ikR: 1, kneeOut: 14, footL: [.05, 0, .46], footR: [-.06, 0, .38], "FootL.r": [0, 0, 0], "FootR.r": [0, -6, 0] };
// Rock: both feet pulled in under the knees, the chest folds over them and the arms reach forward,
// so the weight is over the feet before the butt leaves the floor (no sitting on an air chair).
const guRock = { ...guSitIk, ikL: 1, ikR: 1, kneeOut: 34, "Hips.p": [0, -.62, -.1], "Hips.r": [-10, -4, 0], "Spine.r": [44, -4, 0], "Chest.r": [10, 0, 0], "Head.r": [-20, 10, 0],
  ...legL(110, 14, 150, 12), ...legR(108, 10, 148, 12), footL: [.03, 0, .09], footR: [-.04, 0, .06], "FootL.r": [0, 0, 0], "FootR.r": [0, -10, 0],
  ...L(80, 36, 76, 12), ...R(76, 40, 76, 12) };
const guTuck = { ...GUARD, kneeOut: 30, ikL: 1, ikR: 1, "Hips.p": [-.04, -.56, -.08], "Hips.r": [18, -8, 0], "Spine.r": [30, -6, 0], "Chest.r": [6, 0, 0], "Head.r": [-24, 12, 0],
  footL: [.03, 0, .12], footR: [-.04, 0, .02], "FootR.r": [0, -10, 0], ...L(50, 110, 70, 22), ...R(44, 120, 76, 30) };
// Rise: the rear foot steps back into the stance while the legs extend.
const guRise = { ...GUARD, "Hips.p": [-.02, -.26, -.05], "Hips.r": [8, -10, 0], "Spine.r": [16, -6, 0], "Head.r": [-6, 14, 0], kneeOut: 24,
  footR: [-.05, .05, -.13], "FootR.r": [14, -20, 0], ...L(56, 100, 76, 16), ...R(48, 116, 80, 30) };

// Hit in the air: the blow jolts the head back and flings the limbs, the body opens into TUMBLE.
const ahJolt = { ...AIR, "Hips.p": [0, .04, -.02], "Hips.r": [-12, 6, 4], "Spine.r": [-12, 4, 2], "Head.r": [-26, 8, 6], ...legL(60, 14, 100, 14), ...legR(40, 12, 90, 14),
  ...L(96, 50, 46, -14), ...R(80, 46, 40, -18) };

// Shield break: the guard is blown open wide and high, the body reels back on its heels, stumbles
// forward one beat and sags into DIZZY.
const sbBlow = { ...SHIELD, "Hips.p": [-.08, -.1, -.13], "Hips.r": [-8, 0, 0], "Spine.r": [-14, 0, 0], "Chest.r": [-6, 0, 0], "Head.r": [-24, 0, 0],
  footL: [.047, .04, .16], ...L(130, 30, 30, -30), ...R(126, 30, 30, -30) };
const sbReel = { ...sbBlow, "Hips.p": [-.12, -.12, -.17], "Spine.r": [-18, 2, 2], "Head.r": [-26, 4, 4], ...L(120, 40, 24, -40), ...R(112, 44, 26, -36) };
const sbStumble = { ...DIZZY, footL: [.047, 0, .22], "Hips.p": [.02, -.17, .03], "Spine.r": [24, -4, 4], "Head.r": [26, 14, 8], ...L(10, 50, 70, -4), ...R(8, 56, 72, 0) };

// Dizzy (loop): the upper body circles slowly over the feet, the head lolls, the guard hangs.
const dzLeft = { ...DIZZY, "Hips.p": [.02, -.12, -.03], "Hips.r": [4, -14, -2], "Spine.r": [14, -6, -4], "Head.r": [16, 24, -10], ...L(30, 74, 70, 8), ...R(22, 80, 76, 10) };
const dzBack = { ...DIZZY, "Hips.p": [0, -.11, -.06], "Hips.r": [0, -10, 0], "Spine.r": [10, -4, 2], "Head.r": [8, 16, 4], ...L(24, 68, 74, 4), ...R(20, 76, 76, 8) };
const dzRight = { ...DIZZY, "Hips.p": [-.03, -.14, -.03], "Hips.r": [4, -6, 6], "Spine.r": [20, -2, 8], "Head.r": [26, 10, 18], ...L(26, 70, 74, 6), ...R(26, 84, 72, 14) };

// K.o.: the lights go out, the arms drop, the knees buckle, the body tips back and lands limp.
const koOut = { ...GUARD, "Hips.p": [-.01, -.12, -.02], "Spine.r": [10, -4, 2], "Head.r": [26, 10, 8], ...L(20, 60, 74, 4), ...R(16, 66, 76, 8) };
const koBuckle = { ...GUARD, "Hips.p": [-.04, -.42, -.08], "Hips.r": [6, -6, 4], "Spine.r": [26, -2, 6], "Head.r": [34, 8, 12], kneeOut: 28, ...L(-8, 22, 68, -4), ...R(-10, 26, 70, -2) };
const koTip = { ...GUARD, ikL: 0, ikR: 0, kneeOut: 0, "Hips.p": [-.06, -.7, -.14], "Hips.r": [-40, -4, 6], "Spine.r": [4, 0, 4], "Head.r": [-10, 6, 10],
  ...legL(70, 14, 110, 10), ...legR(60, 12, 120, 10), ...L(30, 24, 50, -6), ...R(24, 30, 54, -4) };
const koLand = { ...DOWN, "Hips.p": [-.04, -1.2, -.08], "Hips.r": [-84, -2, 4], "Head.r": [-4, 14, 6], ...legL(50, 12, 80, -6), ...legR(30, 10, 50, -4), ...L(40, 20, 40, -4), ...R(30, 26, 44, -2) };

// Cheer: a dip, then the lead fist shoots up and the body stretches, a second pump, the pose holds.
const chDip = { ...GUARD, "Hips.p": [0, -.2, -.02], "Spine.r": [18, -4, 0], "Head.r": [10, 10, 0], kneeOut: 24, ...L(24, 112, 74, 10), ...R(24, 112, 76, 10) };
const chUp = { ...VICTORY, "Hips.p": [.01, -.02, .01], "Spine.r": [-10, -4, 0], "Head.r": [-20, 10, 0], ...L(178, 6, 70, 8), ...R(42, 122, 74, 28), ...rearBall(.04, -20) };
const chPump = { ...VICTORY, "Hips.p": [.01, -.09, .01], "Spine.r": [-2, -4, 0], ...L(160, 40, 70, 10), ...R(50, 124, 78, 34) };

const loopKeys = (poses, frames) => poses.map((p, i) => [frames[i] * F, p]);

/**
 * Stage 2 entries; fields as in combat-pilot-poses.mjs. `old`: clip of the existing set to compare
 * with. `ground`: the generator keeps the reference bodies above the floor in every frame.
 */
export const STAGE2 = [
  // Bodenbewegung
  { id: "retreat", name: "Rückschritt", category: "Bodenbewegung", status: "behalten", old: "retreat", start: "Schrittstellung", end: "Schrittstellung", loop: true,
    keep: "retreat", source: "combat-poses.mjs (unverändert)", note: "Spiegel des behaltenen Vorrückens; die Wurzel bewegt das Spiel.",
    markers: { footUp: [.19, .57], footDown: [.38, .76] } },
  { id: "crouch", name: "Ducken", category: "Bodenbewegung", status: "neu", old: "crouch", start: "GUARD", end: "DUCK",
    keys: [[0, GUARD], [3 * F, duckDrop, "strike"], [7 * F, DUCK, "settle"]],
    lag: { "Head.r": .02, "UpperArmL.r": .02, "UpperArmR.r": .02 },
    markers: { peak: 3 * F, stable: 6 * F }, chain: { out: 5 * F, in: 0 },
    note: "Das Spiel hält das letzte Bild; zum Aufstehen 100 ms zurück in die Kampfhaltung überblenden." },
  { id: "roll", name: "Rolle", category: "Bodenbewegung", status: "neu", old: "roll", start: "GUARD", end: "GUARD", ground: true,
    keys: [[0, GUARD], [2 * F, rlDip, "in"], [4 * F, tuck(70), "linear"], [6 * F, tuck(180), "linear"], [8 * F, tuck(290), "linear"], [10 * F, { ...rlOpen, "Hips.r": [378, -10, 0] }, "out"],
      [13 * F, { ...GUARD, "Hips.r": [360, -9, 0] }, "inout"]],
    markers: { footUp: 2 * F, footDown: 10 * F, stable: 13 * F }, chain: { out: 11 * F, in: 0 },
    note: "Rolle vorwärts am Platz; Weg und Richtung bewegt das Spiel, rückwärts rückwärts abspielen." },
  // Verteidigung
  { id: "blockLow", name: "Tiefe Deckung", category: "Verteidigung", status: "verbessert", old: "blockLow", start: "SHIELD_LOW", end: "SHIELD_LOW", loop: true,
    keys: [[0, SHIELD_LOW], [15 * F, slBreath], [30 * F, SHIELD_LOW]], markers: {} },
  { id: "blockLowHit", name: "Tiefer Block-Aufprall", category: "Verteidigung", status: "neu", old: null, start: "SHIELD_LOW", end: "SHIELD_LOW",
    keys: [[0, SHIELD_LOW], [2 * F, blImpact, "brake"], [5 * F, blAbsorb, "out"], [12 * F, SHIELD_LOW, "settle"]],
    lag: { "Head.r": .02, "UpperArmR.r": .02 },
    markers: { contact: [0], peak: 2 * F, stable: 10 * F }, chain: { out: 8 * F, in: 0 } },
  { id: "evade", name: "Luftausweichen", category: "Verteidigung", status: "neu", old: "evade", start: "AIR", end: "AIR",
    keys: [[0, AIR], [2 * F, spin(evTight, -20), "inout"], [5 * F, spin(evTight, 150), "linear"], [8 * F, spin(evTight, 330), "linear"], [11 * F, spin(AIR, 364), "brake"]],
    markers: { peak: 5 * F, stable: 9 * F }, chain: { out: 9 * F, in: 0 },
    note: "Eine Drehung um die Hochachse; bisher ein Ausweichen am Boden." },
  // Tritte
  { id: "kickLow", name: "Tiefer Tritt", category: "Tritte", status: "neu", old: "kickLow", start: "GUARD", end: "GUARD", limb: "legR",
    keys: [[0, GUARD], [3 * F, klLoad, "inout"], [4 * F, klLift, "in"], [5 * F, klChamber, "in"], [7 * F, klHit, "snap"], [8 * F, klThrough, "out"], [11 * F, klRecoil, "inout"],
      [12 * F, klDrop, "inout"], [14 * F, klStep, "inout"], [17 * F, GUARD, "brake"]],
    lag: { "Head.r": .02, "UpperArmL.r": .03, "UpperArmR.r": .04, "LowerArmR.r": .04 },
    markers: { anticipation: 3 * F, contact: [7 * F], follow: 8 * F, recovery: 11 * F, footDown: 14 * F }, chain: { out: 13 * F, in: F } },
  { id: "kickHigh", name: "Hoher Tritt", category: "Tritte", status: "neu", old: "kickHigh", start: "GUARD", end: "GUARD", limb: "legL",
    keys: [[0, GUARD], [3 * F, khLoad, "inout"], [5 * F, khLift, "in"], [6 * F, khChamber, "in"], [8 * F, khHit, "snap"], [9 * F, khThrough, "out"], [12 * F, khRecoil, "inout"],
      [13 * F, khDrop, "inout"], [15 * F, khStep, "inout"], [18 * F, GUARD, "brake"]],
    lag: { "Head.r": .02, "UpperArmL.r": .03, "LowerArmL.r": .04, "UpperArmR.r": .03 },
    markers: { anticipation: 3 * F, contact: [8 * F], follow: 9 * F, recovery: 12 * F, footDown: 15 * F }, chain: { out: 15 * F, in: F } },
  // Aufladen und Superschlag
  { id: "charge", name: "Aufladen", category: "Aufladen und Superschlag", status: "verbessert", old: "charge", start: "CHARGE", end: "CHARGE", loop: true,
    keys: loopKeys([CHARGE, chDeep, chShake, chShake2, chShake, chDeep, CHARGE], [0, 8, 10, 12, 14, 16, 24]),
    markers: { beat: [8 * F, 16 * F] }, chain: { out: 24 * F, in: 0 },
    note: "Schleife; das Spiel blendet aus der Kampfhaltung ein. Der Superschlag steigt bei seinem Kettenpunkt (= Ladepose) ein." },
  { id: "superPunch", name: "Superschlag", category: "Aufladen und Superschlag", status: "verbessert", old: "superPunch", start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [3 * F, supWind, "inout"], [6 * F, CHARGE, "inout"], [10 * F, supDrive, "strike"], [11 * F, supFollow, "out"], [14 * F, supHold],
      [17 * F, supBack, "inout"], [21 * F, GUARD, "brake"]],
    lag: { "Head.r": .03, "UpperArmL.r": .03, "LowerArmL.r": .03 },
    markers: { anticipation: 6 * F, contact: [10 * F], follow: 11 * F, recovery: 14 * F }, chain: { out: 17 * F, in: 6 * F } },
  // Luft- und Plattformangriffe
  { id: "airSlam", name: "Luftschlag abwärts", category: "Luft- und Plattformangriffe", status: "verbessert", old: "airSlam", start: "AIR", end: "AIR", limb: "armR",
    keys: [[0, AIR], [4 * F, asWind, "inout"], [7 * F, asHit, "strike"], [8 * F, asThrough, "out"], [11 * F, asBack, "inout"], [15 * F, AIR, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 4 * F, contact: [7 * F], follow: 8 * F, recovery: 11 * F }, chain: { out: 11 * F, in: 0 } },
  { id: "rocket", name: "Schulterrakete", category: "Luft- und Plattformangriffe", status: "verbessert", old: "rocket", start: "GUARD", end: "AIR", limb: "armR",
    keys: [[0, GUARD], [3 * F, rkCoil, "inout"], [5 * F, rkPush, "in"], [6 * F, rkLaunch, "strike"], [7 * F, rkRise, "out"], [11 * F, { ...rkRise, ...R(118, 72, 70, 12) }, "inout"], [18 * F, AIR, "inout"]],
    lag: { "Head.r": .02, "UpperArmL.r": .02 },
    markers: { anticipation: 3 * F, pushOff: 5 * F, contact: [6 * F], follow: 7 * F, recovery: 11 * F }, chain: { out: 11 * F, in: 0 },
    note: "Das Spiel hebt die Wurzel ab pushOff an." },
  { id: "stomp", name: "Stampfer", category: "Luft- und Plattformangriffe", status: "verbessert", old: "stomp", start: "AIR", end: "STOMP",
    keys: [[0, AIR], [2 * F, stPull, "inout"], [4 * F, STOMP, "snap"], [6 * F, stHold, "out"], [10 * F, STOMP, "inout"]],
    markers: { anticipation: 2 * F, contact: [4 * F] }, chain: { out: 10 * F, in: 0 },
    note: "Das Spiel hält das letzte Bild bis zum Bodenkontakt und spielt dann den Stampfer-Aufprall." },
  { id: "stompLand", name: "Stampfer-Aufprall", category: "Luft- und Plattformangriffe", status: "verbessert", old: "stompLand", start: "STOMP", end: "GUARD",
    keys: [[0, STOMP], [1 * F, slImpact, "in"], [3 * F, slAbsorb, "brake"], [7 * F, slRise, "inout"], [11 * F, GUARD, "settle"]],
    lag: { "Head.r": .02, "UpperArmL.r": .03, "UpperArmR.r": .03 },
    markers: { contact: [0], footDown: 1 * F, peak: 3 * F, stable: 9 * F }, chain: { out: 8 * F, in: 0 } },
  // Trefferreaktionen
  { id: "knockdown", name: "Niederschlag", category: "Trefferreaktionen", status: "neu", old: "hit", start: "GUARD", end: "DOWN", ground: true,
    keys: [[0, GUARD], [2 * F, kdImpact, "brake"], [7 * F, kdFly, "out"], [13 * F, kdLand, "in"], [17 * F, kdBounce, "out"], [24 * F, DOWN, "inout"]],
    lag: { "Head.r": .03, "UpperArmL.r": .04, "UpperArmR.r": .05, "LowerArmL.r": .05, "LowerArmR.r": .05 },
    markers: { contact: [0], peak: 7 * F, ground: 13 * F, stable: 22 * F }, chain: { out: 22 * F, in: 0 },
    note: "Vergleich mit dem bisherigen Starken Treffer, der zu Boden ging." },
  { id: "getUp", name: "Aufstehen", category: "Trefferreaktionen", status: "neu", old: "getUp", start: "DOWN", end: "GUARD", ground: true,
    keys: [[0, DOWN], [4 * F, guSitIk, "inout"], [7 * F, guRock, "inout"], [10 * F, guTuck, "out"], [12 * F, guRise, "inout"], [15 * F, GUARD, "settle"]],
    lag: { "Head.r": .02 },
    markers: { footDown: 7 * F, stable: 14 * F }, chain: { out: 12 * F, in: 0 } },
  { id: "airHit", name: "Treffer in der Luft", category: "Trefferreaktionen", status: "neu", old: null, start: "AIR", end: "TUMBLE",
    keys: [[0, AIR], [2 * F, ahJolt, "brake"], [6 * F, { ...TUMBLE, "Spine.r": [-20, 6, 4], "Head.r": [-26, 10, 8] }, "out"], [12 * F, TUMBLE, "inout"]],
    lag: { "Head.r": .03, "UpperArmL.r": .04, "UpperArmR.r": .04, "LowerArmL.r": .05, "LowerArmR.r": .05 },
    markers: { contact: [0], peak: 6 * F, stable: 11 * F }, chain: { out: 10 * F, in: 0 },
    note: "Das Spiel hält TUMBLE während des Flugs und dreht die Figur selbst." },
  { id: "shieldBreak", name: "Blockbruch", category: "Trefferreaktionen", status: "neu", old: "shieldBreak", start: "SHIELD", end: "DIZZY",
    keys: [[0, SHIELD], [2 * F, sbBlow, "brake"], [6 * F, sbReel, "out"], [12 * F, sbStumble, "inout"], [21 * F, DIZZY, "inout"]],
    lag: { "Head.r": .03, "UpperArmL.r": .04, "UpperArmR.r": .04, "LowerArmL.r": .05, "LowerArmR.r": .05 },
    markers: { contact: [0], peak: 6 * F, footDown: 12 * F, stable: 19 * F }, chain: { out: 19 * F, in: 0 },
    note: "Danach die Benommenheit als Schleife." },
  { id: "dizzy", name: "Benommen", category: "Trefferreaktionen", status: "neu", old: "dizzy", start: "DIZZY", end: "DIZZY", loop: true,
    keys: loopKeys([DIZZY, dzLeft, dzBack, dzRight, DIZZY], [0, 9, 18, 27, 36]),
    lag: { "Head.r": .1, "UpperArmL.r": .06, "UpperArmR.r": .06, "LowerArmL.r": .08, "LowerArmR.r": .08 },
    markers: { beat: [9 * F, 27 * F] } },
  // Rundenende
  { id: "death", name: "K.o.", category: "Rundenende", status: "neu", old: "death", start: "GUARD", end: "DOWN", ground: true,
    keys: [[0, GUARD], [4 * F, koOut, "out"], [11 * F, koBuckle, "in"], [17 * F, koTip, "in"], [22 * F, koLand, "in"], [26 * F, { ...DOWN, ...legL(40, 12, 74, -12) }, "out"], [36 * F, DOWN, "inout"]],
    lag: { "Head.r": .05, "UpperArmL.r": .06, "UpperArmR.r": .07, "LowerArmL.r": .08, "LowerArmR.r": .08 },
    markers: { contact: [0], ground: 22 * F, stable: 32 * F } },
  { id: "cheer", name: "Sieg", category: "Rundenende", status: "neu", old: "cheer", start: "GUARD", end: "VICTORY",
    keys: [[0, GUARD], [5 * F, chDip, "inout"], [9 * F, chUp, "strike"], [12 * F, VICTORY, "out"], [17 * F, chPump, "inout"], [21 * F, chUp, "out"], [30 * F, VICTORY, "inout"]],
    lag: { "Head.r": .03, "UpperArmR.r": .03, "LowerArmR.r": .04 },
    markers: { anticipation: 5 * F, peak: 9 * F, beat: [17 * F, 21 * F], stable: 28 * F } }
];

/** Stage 1 clips the stage-2 pack carries for references and the sequences' target; not shown as entries. */
export const SUPPORT = ["fightIdle", "blockHigh", "jumpStart"];

/** Category order of the gallery. */
export const CATEGORIES = ["Bodenbewegung", "Verteidigung", "Tritte", "Aufladen und Superschlag", "Luft- und Plattformangriffe", "Trefferreaktionen", "Rundenende"];

/**
 * Test sequences: steps chain as in the stage-1 combos. The target waits in `idle`, reacts at every
 * contact and plays `after` once the last reaction ends (the last of them loops).
 */
export const SEQUENCES = [
  { id: "lowHigh", name: "Tief, dann hoch", steps: ["kickLow", "kickHigh"], reactions: ["blockLowHit", "knockdown"], idle: "blockLow", between: "fightIdle", after: ["getUp", "fightIdle"], pause: .25, blend: .07 },
  { id: "chargeBreak", name: "Aufladen gegen Deckung", steps: ["charge", "superPunch"], reactions: ["shieldBreak"], idle: "blockHigh", after: ["dizzy"], blend: .1 }
];

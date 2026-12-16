/**
 * Combat animation pilot (docs/minigames/kampfanimationen-pilot.md): 21 clips and two combos as a
 * quality reference. Poses are in the character space of max-animation-styles.mjs (+X the figure's
 * left, +Y up, +Z forward, degrees, hips in metres) and are solved for both skeletons. Every clip
 * is in place: the game owns the root, jump arcs and knockback.
 *
 * Shared transition poses: GUARD (= fightIdle of the existing set, so old and new clips chain),
 * SHIELD (= blockHigh) and AIR (= the tuck the platform clips start from). Orthodox stance: left
 * foot and fist lead, right side back. Times are multiples of 1/30 s so contacts land on a frame.
 */
import { combatPoses } from "./combat-poses.mjs";

const F = 1 / 30;
export const GUARD = combatPoses.fightIdle[0][1];
export const SHIELD = combatPoses.blockHigh[0][1];
export const AIR = combatPoses.airSlam[0][1];

/** Arms as in combat-poses.mjs: swing forward, elbow bend, lowered from the T-pose, turned in; twist turns the forearm. */
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
/** Rear foot on the ball with the heel `lift` metres up and turned by `yaw`. */
const rearBall = (lift, yaw, tilt = 30) => ({ footR: [-.05, lift, -.2], "FootR.r": [tilt * Math.min(1, lift / .04), yaw, 0] });
/**
 * Lead foot pivoting on its ball by `yaw` degrees (toes turn to the figure's left); the ankle
 * travels round the ball (≈ 11 cm in front of it), the heel lifts by `lift`.
 */
function leadPivot(yaw, lift = 0, hipsYaw = 0) {
  const d = .11, a = yaw * Math.PI / 180;
  return { footL: [.047 - d * Math.sin(a), lift, .185 + d - d * Math.cos(a)], "FootL.r": [lift ? 14 : 0, yaw - hipsYaw * .35, 0] };
}

// ---- A03 reference clips ------------------------------------------------------------------

// Jab: lead fist straight to the chin line. Weight rolls onto the lead leg, the lead shoulder turns
// in and comes up to cover the chin, the rear fist stays home. Fast out, a short snap past the
// contact pose, then the fist comes back along the same line.
const jabLoad = { ...GUARD, "Hips.p": [.004, -.106, -.012], "Hips.r": [0, -6, 0], "Spine.r": [8, -3, 0],
  "Head.r": [3, 10, 0], ...L(50, 104, 80, 14), ...R(52, 118, 80, 33) };
const jabHit = { ...GUARD, "Hips.p": [.012, -.112, .07], "Hips.r": [0, -17, 0], "Spine.r": [9, -9, 0], "Chest.r": [2, -4, 0],
  "Head.r": [6, 25, 0], "ShoulderL.r": [0, -16, 10], ...L(100, 4, 90, -30, 0), ...R(55, 114, 80, 36), ...rearBall(.012, -20) };
const jabSnap = { ...jabHit, "Hips.p": [.014, -.114, .078], "Hips.r": [0, -17, 0], "Spine.r": [10, -9, 0], "ShoulderL.r": [0, -18, 11], ...L(101, 2, 90, -29, 0) };
const jabBack = { ...GUARD, "Hips.p": [.006, -.104, .02], "Hips.r": [0, -11, 0], "Spine.r": [7, -6, 0], "Head.r": [3, 16, 0], ...L(62, 82, 82, 10) };

// Cross: the rear fist travels from the chin through the centre line. Rear foot drives and pivots
// onto its ball, hips and shoulders turn about 40° past the guard, weight ends over the lead knee.
const crossLoad = { ...GUARD, "Hips.p": [-.022, -.124, -.035], "Hips.r": [0, -17, 0], "Spine.r": [8, -8, 0], "Head.r": [4, 22, 0],
  ...L(58, 100, 79, 15), ...R(42, 122, 80, 30) };
const crossHit = { ...GUARD, "Hips.p": [.035, -.128, .085], "Hips.r": [0, 16, 0], "Spine.r": [12, 12, -2], "Chest.r": [3, 6, 0],
  "Head.r": [8, -30, 0], "ShoulderR.r": [0, 14, -8], ...R(103, 3, 90, -42, 0), ...L(14, 124, 70, 68), "ShoulderL.r": [0, 0, 8],
  ...rearBall(.05, 24), kneeOut: 12 };
const crossSnap = { ...crossHit, "Hips.p": [.04, -.13, .094], "Hips.r": [0, 17, 0], "Spine.r": [13, 12, -3], "ShoulderR.r": [0, 16, -9], ...R(104, 1, 90, -43, 0) };
const crossBack = { ...GUARD, "Hips.p": [.015, -.112, .035], "Hips.r": [0, 2, 0], "Spine.r": [8, 2, 0], "Head.r": [4, -4, 0],
  ...R(70, 80, 82, 10), ...rearBall(.025, 0) };

// Roundhouse with the rear leg: the lead foot pivots on its ball until the heel points at the
// target, hips open by about 100°, the knee chambers sideways and the shin whips through at head
// height. The torso leans away as a counterweight, the rear arm swings down and back, the lead arm
// keeps the guard. The kick re-chambers and steps back into the guard.
const rhLoad = { ...GUARD, "Hips.p": [.02, -.13, .03], "Hips.r": [0, -2, 0], "Spine.r": [10, -8, 0], "Head.r": [4, 12, 0],
  ...rearBall(.04, -10), ...L(60, 100, 78, 14), ...R(40, 110, 80, 26) };
const rhChamber = { ...GUARD, ...leadPivot(70, .015, 60), "Hips.p": [.03, -.07, .07], "Hips.r": [0, 60, -14], "Spine.r": [4, 6, -6],
  "Head.r": [4, -52, 8], ikR: 0, "UpperLegR.r": [-35, 0, -70], "LowerLegR.r": [118, 0, 0], "FootR.r": [30, 0, 0],
  ...L(70, 104, 76, 24), ...R(10, 60, 60, -10) };
const rhHit = { ...GUARD, ...leadPivot(105, .02, 98), "Hips.p": [.02, -.05, .06], "Hips.r": [0, 98, -24], "Spine.r": [-4, 8, -10],
  "Chest.r": [0, 2, -4], "Head.r": [6, -88, 16], ikR: 0, "UpperLegR.r": [-6, 0, -88], "LowerLegR.r": [8, 0, 0], "FootR.r": [40, 0, 0],
  ...L(78, 110, 74, 30), ...R(-28, 30, 50, -6) };
const rhThrough = { ...rhHit, ...leadPivot(118, .02, 112), "Hips.r": [0, 112, -22], "Head.r": [6, -98, 14], "UpperLegR.r": [-12, 0, -84], "LowerLegR.r": [20, 0, 0] };
const rhRechamber = { ...rhChamber, ...leadPivot(95, .015, 80), "Hips.r": [0, 80, -12], "Head.r": [5, -70, 8], "UpperLegR.r": [-40, 0, -58], "LowerLegR.r": [112, 0, 0] };
const rhStep = { ...GUARD, ...leadPivot(25, 0, 10), "Hips.p": [.01, -.1, .02], "Hips.r": [0, 10, -4], "Spine.r": [8, -2, -2], "Head.r": [3, -4, 2],
  ikR: .6, footR: [-.05, .05, -.18], "UpperLegR.r": [-20, 0, -10], "LowerLegR.r": [50, 0, 0], ...L(62, 100, 78, 16), ...R(46, 112, 80, 28) };

// Heavy hit (standing): the blow snaps head and chest back, the guard flies open, the lead foot
// is knocked back and catches the weight, the body sags forward dazed, then collects into the guard.
const heavyImpact = { ...GUARD, "Hips.p": [-.06, -.12, -.1], "Hips.r": [-5, 2, 4], "Spine.r": [-13, 10, 6], "Chest.r": [-5, 6, 2],
  "Head.r": [-26, 4, 12], ...L(52, 50, 48, -24), ...R(34, 60, 60, -10) };
const heavyFly = { ...heavyImpact, "Hips.p": [-.1, -.12, -.15], "Spine.r": [-17, 14, 8], "Chest.r": [-6, 8, 3], "Head.r": [-28, 6, 14],
  ...leadPivot(0, .07), ...L(70, 38, 30, -34), ...R(18, 46, 46, -26) };
const heavyCatch = { ...GUARD, footL: [.047, 0, .06], "Hips.p": [-.09, -.17, -.12], "Hips.r": [6, -6, -3], "Spine.r": [18, -4, -4], "Chest.r": [6, 0, 0],
  "Head.r": [18, 10, -4], ...L(12, 40, 70, 0), ...R(8, 50, 72, 4), kneeOut: 20 };
const heavySag = { ...heavyCatch, "Hips.p": [-.07, -.16, -.09], "Spine.r": [22, -6, 3], "Head.r": [24, 14, 4], ...L(20, 60, 74, 6), ...R(16, 70, 74, 10) };
const heavyStep = { ...GUARD, footL: [.047, .05, .13], "Hips.p": [-.03, -.12, -.03], "Hips.r": [0, -7, 0], "Spine.r": [10, -4, 0], "Head.r": [6, 14, 0],
  ...L(48, 90, 78, 12), ...R(44, 108, 80, 28) };

// ---- A04: the other entries -----------------------------------------------------------------

// Fight idle: a boxer's bounce in place, two bobs per second. Weight rocks forward-down and
// back-up, the lead hand pumps slightly, the rear heel lifts on the up-beat. Loops on GUARD.
const idleDown = { ...GUARD, "Hips.p": [.014, -.128, .02], "Hips.r": [0, -7, 0], "Spine.r": [10, -4, 0], "Head.r": [5, 12, 0],
  ...L(50, 101, 78, 14), ...R(46, 117, 80, 31) };
const idleUp = { ...GUARD, "Hips.p": [-.016, -.074, -.016], "Hips.r": [0, -12, 0], "Spine.r": [4, -7, -1], "Head.r": [0, 17, 1],
  ...L(62, 90, 78, 12), ...R(52, 111, 80, 31), ...rearBall(.022, -24) };
const idleDown2 = { ...idleDown, "Hips.p": [.008, -.122, .012], "Spine.r": [9, -3, 1], ...L(56, 96, 78, 13), ...R(44, 119, 80, 32) };

// Jump start: a quick dip with the arms swinging down, then the legs extend explosively, the arms
// throw up and the knees tuck into AIR. Short, because the game launches the root at the push-off.
const jsDip = { ...GUARD, "Hips.p": [-.01, -.215, -.02], "Hips.r": [0, -6, 0], "Spine.r": [20, -4, 0], "Head.r": [-12, 10, 0], kneeOut: 24,
  ...L(-12, 40, 78, 6), ...R(-18, 46, 80, 10) };
const jsPush = { ...GUARD, "Hips.p": [.01, .03, .03], "Hips.r": [0, -4, 0], "Spine.r": [-6, -2, 0], "Head.r": [-4, 6, 0],
  footL: [.047, .03, .185], "FootL.r": [40, 0, 0], footR: [-.05, .07, -.2], "FootR.r": [50, -20, 0],
  ...L(150, 40, 66, 6), ...R(138, 46, 68, 8) };

// Landing: the feet reach for the floor, the knees absorb deep and fast, the arms swing down and
// out for balance, then the body rises into the guard.
const ldTouch = { ...GUARD, "Hips.p": [0, -.04, 0], "Spine.r": [8, -4, 0], "Head.r": [2, 10, 0], ...L(84, 70, 56, 6), ...R(80, 74, 58, 10) };
const ldAbsorb = { ...GUARD, "Hips.p": [-.01, -.25, -.04], "Hips.r": [0, -6, 0], "Spine.r": [26, -4, 0], "Head.r": [-16, 10, 0], kneeOut: 26,
  ...L(30, 60, 50, 0), ...R(26, 66, 54, 6) };
const ldRise = { ...GUARD, "Hips.p": [0, -.13, .01], "Spine.r": [10, -5, 0], "Head.r": [0, 14, 0], ...L(50, 96, 76, 12), ...R(45, 112, 80, 30) };

// Lead hook: weight loads onto the lead leg, then hips and shoulders whip round about 40°, the lead
// heel turns out, the elbow comes up to shoulder height and the bent arm sweeps across the chin
// line. The rear fist stays at the chin, the follow-through carries past the centre.
const hookLoad = { ...GUARD, "Hips.p": [.03, -.13, .01], "Hips.r": [0, 2, -4], "Spine.r": [9, 4, -4], "Head.r": [5, -6, 3],
  ...L(48, 104, 66, 4), ...R(46, 118, 80, 34) };
const hookHit = { ...GUARD, ...leadPivot(-46, .025, -32), "Hips.p": [.02, -.16, .2], "Hips.r": [0, -27, 0], "Spine.r": [21, -19, 1], "Chest.r": [3, -8, 0],
  "Head.r": [-6, 52, -2], "ShoulderL.r": [0, -14, 12], ...L(12, 104, 0, -24), ...R(54, 98, 78, 28), ...rearBall(.045, -14), kneeOut: 12 };
const hookThrough = { ...hookHit, ...leadPivot(-52, .025, -38), "Hips.p": [.022, -.162, .205], "Hips.r": [0, -38, 1], "Spine.r": [22, -26, 2], "Chest.r": [3, -11, 0], "Head.r": [-6, 68, -2], ...L(10, 100, 2, -20) };
const hookBack = { ...GUARD, ...leadPivot(-12, 0, -14), "Hips.p": [.012, -.11, .015], "Hips.r": [0, -14, 0], "Spine.r": [7, -8, 0], "Head.r": [3, 22, 0],
  ...L(42, 100, 62, 10) };

// Rear uppercut: the body dips to the rear side and the rear fist drops, then the legs drive up,
// hips turn in and the fist rises close in front of the body to above the chin; the rear heel
// leaves the floor. The lead hand covers the face throughout.
const ucDip = { ...GUARD, "Hips.p": [-.03, -.2, -.03], "Hips.r": [0, -16, 4], "Spine.r": [16, -8, 4], "Head.r": [-4, 24, -4], kneeOut: 24,
  ...L(62, 108, 76, 18), ...R(14, 104, 84, 22) };
const ucHit = { ...GUARD, "Hips.p": [.02, -.07, .05], "Hips.r": [0, 12, 0], "Spine.r": [-2, 10, -2], "Chest.r": [0, 4, 0], "Head.r": [2, -26, 2],
  "ShoulderR.r": [0, 10, -10], ...R(74, 72, 86, -20), ...L(70, 112, 62, 42), ...rearBall(.06, 16) };
const ucThrough = { ...ucHit, "Hips.p": [.025, -.06, .055], "Spine.r": [-5, 11, -2], ...R(84, 66, 86, -20) };
const ucBack = { ...GUARD, "Hips.p": [.012, -.105, .02], "Hips.r": [0, 2, 0], "Spine.r": [6, 0, 0], "Head.r": [3, -2, 0], ...R(62, 104, 82, 20), ...rearBall(.02, 0) };

// Front kick with the rear leg: a fast, high chamber, then the hips push through and the leg
// extends at belly height while the torso leans back; the rear arm swings down as counterweight,
// the support foot turns out. Re-chamber, the foot comes down behind and the guard is back.
const fkChamber = { ...GUARD, ...leadPivot(24, 0, 8), "Hips.p": [.045, -.08, .07], "Hips.r": [0, 8, 0], "Spine.r": [-4, -10, 6], "Head.r": [6, 10, -4],
  ikR: 0, "UpperLegR.r": [-104, 0, -4], "LowerLegR.r": [126, 0, 0], "FootR.r": [6, 0, 0], ...L(58, 106, 76, 22), ...R(28, 92, 70, 24) };
const fkHit = { ...fkChamber, ...leadPivot(36, 0, 12), "Hips.p": [.05, -.05, .14], "Hips.r": [0, 12, 0], "Spine.r": [-22, -12, 8], "Chest.r": [-4, -4, 0],
  "Head.r": [20, 8, -6], "UpperLegR.r": [-94, -4, -4], "LowerLegR.r": [4, 0, 0], "FootR.r": [-12, 0, 0], ...L(46, 110, 76, 28), ...R(-30, 40, 64, 14) };
const fkThrough = { ...fkHit, "Hips.p": [.052, -.05, .152], "Spine.r": [-25, -12, 8], "UpperLegR.r": [-97, -4, -4], "LowerLegR.r": [2, 0, 0] };
const fkRechamber = { ...fkChamber, "Hips.p": [.04, -.08, .06], "Spine.r": [-6, -10, 6], "UpperLegR.r": [-96, 0, -4], "LowerLegR.r": [118, 0, 0], ...R(18, 80, 68, 20) };
const fkDown = { ...GUARD, ...leadPivot(10, 0, 4), "Hips.p": [.02, -.13, .03], "Hips.r": [0, -4, 0], "Spine.r": [10, -6, 0], "Head.r": [2, 12, 0],
  ...rearBall(.03, -20), ...L(56, 100, 78, 14), ...R(46, 112, 80, 30) };

// Shoulder ram ("Rempler"): coil low and bladed, then the rear leg drives the lead shoulder
// forward with the arms tucked, the rear hand bracing the lead forearm and the head behind the
// shoulder; a short hold on contact, then back to the guard.
const shLoad = { ...GUARD, "Hips.p": [-.05, -.17, -.07], "Hips.r": [0, -28, 0], "Spine.r": [16, -16, -4], "Head.r": [6, 36, 2], kneeOut: 24,
  ...L(44, 150, 63, 10), ...R(40, 96, 75, 44), ...rearBall(.02, -24) };
const shHit = { ...GUARD, "Hips.p": [.05, -.2, .19], "Hips.r": [0, -40, -6], "Spine.r": [24, -26, -10], "Chest.r": [6, -6, -2], "Head.r": [-14, 52, 8],
  "ShoulderL.r": [0, -16, 14], ...L(26, 128, 94, 37), ...R(48, 93, 64, 44), ...rearBall(.07, -30), kneeOut: 18 };
const shHold = { ...shHit, "Hips.p": [.058, -.205, .205], "Spine.r": [26, -28, -11] };
const shBack = { ...GUARD, "Hips.p": [.012, -.13, .03], "Hips.r": [0, -14, 0], "Spine.r": [10, -8, 0], "Head.r": [4, 20, 0],
  ...L(52, 130, 78, 16), ...R(48, 112, 80, 18), ...rearBall(.02, -24) };

// Body check: square and chest first. The arms gather in front while the body sways back, then
// the legs throw the chest forward, shoulders and arms fling back and the chin comes up.
const bcLoad = { ...GUARD, "Hips.p": [-.05, -.15, -.08], "Hips.r": [-4, -4, 0], "Spine.r": [-8, -2, 0], "Chest.r": [-2, 0, 0], "Head.r": [8, 6, 0], kneeOut: 22,
  ...L(46, 126, 82, 10), ...R(46, 126, 82, 10) };
const bcHit = { ...GUARD, "Hips.p": [.05, -.15, .21], "Hips.r": [16, 2, 0], "Spine.r": [8, 2, 0], "Chest.r": [-8, 0, 0], "Head.r": [-18, 0, 0],
  "ShoulderL.r": [0, 14, 0], "ShoulderR.r": [0, -14, 0], ...L(-34, 34, 62, -22), ...R(-34, 34, 62, -22), ...rearBall(.07, -10), kneeOut: 14 };
const bcHold = { ...bcHit, "Hips.p": [.056, -.155, .22], "Chest.r": [-12, 0, 0], ...L(-40, 30, 60, -24), ...R(-40, 30, 60, -24) };
const bcBack = { ...GUARD, "Hips.p": [.01, -.11, .03], "Hips.r": [0, -6, 0], "Spine.r": [7, -3, 0], "Head.r": [2, 10, 0],
  ...L(40, 90, 78, 10), ...R(36, 100, 80, 26) };

// Flying kick (air only, from AIR to AIR): the rear knee chambers, the leg spears forward and a
// little down while the torso leans back and the rear arm swings back; the lead leg stays tucked.
const jkChamber = { ...AIR, "Hips.r": [0, 10, 0], "Spine.r": [4, -10, 4], "Head.r": [2, 8, -2], "UpperLegR.r": [-102, 0, -6], "LowerLegR.r": [130, 0, 0],
  "FootR.r": [10, 0, 0], ...L(68, 100, 76, 24), ...R(28, 80, 64, 20) };
const jkHit = { ...AIR, "Hips.p": [0, .05, .06], "Hips.r": [0, 14, 0], "Spine.r": [-24, -14, 8], "Head.r": [22, 8, -6],
  "UpperLegR.r": [-76, -4, -6], "LowerLegR.r": [4, 0, 0], "FootR.r": [-8, 0, 0], "UpperLegL.r": [-62, 6, 17], "LowerLegL.r": [132, 0, 0],
  ...L(48, 108, 76, 28), ...R(-42, 30, 52, 20) };
const jkHold = { ...jkHit, "Spine.r": [-26, -14, 8], "UpperLegR.r": [-78, -4, -6] };

// Air punch (air only): the rear fist cocks back while the lead arm reaches, then the torso
// crunches and turns and the rear fist drives forward-down; the rear leg kicks back to balance.
const apWind = { ...AIR, "Hips.r": [0, -22, 0], "Spine.r": [8, -16, -4], "Head.r": [2, 28, 0], ...R(-12, 118, 70, 40), ...L(84, 60, 72, 14) };
const apHit = { ...AIR, "Hips.p": [0, .05, .04], "Hips.r": [0, 20, 0], "Spine.r": [22, 18, 0], "Head.r": [-14, -30, 0], "ShoulderR.r": [0, 14, -8],
  ...R(72, 4, 90, -38), ...L(22, 124, 70, 40), "UpperLegR.r": [-8, 0, -6], "LowerLegR.r": [70, 0, 0], "UpperLegL.r": [-92, 6, 17], "LowerLegL.r": [122, 0, 0] };
const apThrough = { ...apHit, "Hips.r": [0, 24, 0], "Spine.r": [25, 20, 0], ...R(68, 2, 90, -40) };

// Sun pulse: the arms open high as the body rises, then everything gathers low and in, a held
// charge, and both palms thrust forward with the legs driving the hips in.
const spFlare = { ...GUARD, "Hips.p": [0, -.05, -.02], "Hips.r": [0, -4, 0], "Spine.r": [-14, 0, 0], "Head.r": [-10, 6, 0], ...L(124, 20, 30, -10), ...R(124, 20, 30, -10) };
const spGather = { ...GUARD, "Hips.p": [-.03, -.26, -.1], "Hips.r": [0, -6, 0], "Spine.r": [18, 2, 0], "Head.r": [-14, 4, 0], kneeOut: 30,
  ...L(-8, 102, 34, 44), ...R(-8, 102, 34, 44) };
const spCharge = { ...spGather, "Hips.p": [-.035, -.275, -.11], "Spine.r": [20, 2, 0], ...L(-20, 98, 32, 54), ...R(-20, 98, 32, 54) };
const spBurst = { ...GUARD, "Hips.p": [.04, -.14, .14], "Hips.r": [0, -4, 0], "Spine.r": [12, 2, 0], "Head.r": [-6, 2, 0],
  "ShoulderL.r": [0, -10, 6], "ShoulderR.r": [0, 10, -6], ...L(96, 8, 80, 6), ...R(96, 8, 80, 6), ...rearBall(.06, -10) };
const spHold = { ...spBurst, "Hips.p": [.05, -.145, .155], "Spine.r": [14, 2, 0], ...L(98, 4, 80, 6), ...R(98, 4, 80, 6) };
const spRecover = { ...GUARD, "Hips.p": [0, -.13, .02], "Spine.r": [8, -3, 0], "Head.r": [2, 10, 0], ...L(60, 90, 76, 14), ...R(55, 104, 80, 28) };

// Sun quake: a crouch, then the body rises onto the toes with the arms overhead, hangs for a
// beat and slams both fists down into a deep lunge; it holds the impact and rises.
const sqCrouch = { ...GUARD, "Hips.p": [-.02, -.24, -.06], "Spine.r": [22, 0, 0], "Head.r": [-16, 6, 0], kneeOut: 28, ...L(10, 60, 60, 24), ...R(10, 60, 60, 24) };
const sqCrown = { ...GUARD, "Hips.p": [0, .02, 0], "Hips.r": [0, -4, 0], "Spine.r": [-14, 2, 0], "Chest.r": [-4, 0, 0], "Head.r": [-14, 4, 0],
  footL: [.047, .04, .185], "FootL.r": [40, 0, 0], ...rearBall(.07, -10), ...L(160, 40, 84, 26), ...R(160, 40, 84, 26) };
const sqHang = { ...sqCrown, "Hips.p": [0, .03, -.01], "Spine.r": [-17, 2, 0], ...L(166, 46, 80, 28), ...R(166, 46, 80, 28) };
const sqSlam = { ...GUARD, "Hips.p": [.03, -.46, .05], "Hips.r": [0, -4, 0], "Spine.r": [56, 2, 0], "Chest.r": [6, 0, 0], "Head.r": [-28, 4, 0], kneeOut: 32,
  ...L(74, 2, 76, 16), ...R(74, 2, 76, 16), ...rearBall(.05, -10) };
const sqRebound = { ...sqSlam, "Hips.p": [.025, -.43, .04], "Spine.r": [52, 2, 0] };
const sqHold = { ...sqSlam, "Hips.p": [.02, -.44, .035], "Spine.r": [52, 2, 0], "Head.r": [-32, 4, 0], ...L(74, 14, 76, 18), ...R(74, 14, 76, 18) };
const sqRise = { ...GUARD, "Hips.p": [0, -.16, -.01], "Spine.r": [14, -2, 0], "Head.r": [-2, 10, 0], ...L(40, 90, 78, 14), ...R(38, 104, 80, 26) };

// Block impact (from and back to SHIELD): the hit jams the arms into the face, the shoulders
// shrug, the chin tucks and the knees give, then the guard pushes back out.
const bkImpact = { ...SHIELD, "Hips.p": [-.03, -.17, -.05], "Hips.r": [-3, -2, 0], "Spine.r": [1, 4, -2], "Chest.r": [-5, 0, 0], "Head.r": [16, 0, 2], kneeOut: 22,
  "ShoulderL.r": [0, 6, 10], "ShoulderR.r": [0, -6, -10], ...L(80, 98, 70, 30), ...R(78, 104, 70, 22) };
const bkAbsorb = { ...bkImpact, "Hips.p": [-.034, -.18, -.06], "Spine.r": [3, 4, -2], "Head.r": [14, 0, 2] };

// Parry, readable from the side: the lead forearm meets the attack in front of the face and lifts
// it up and over while the body sways back; the rear fist cocks for the counter, then the guard.
const pySet = { ...GUARD, "Hips.p": [0, -.1, -.01], "Hips.r": [0, -12, 0], "Head.r": [3, 16, 0], ...L(82, 92, 74, 30) };
const pyHit = { ...GUARD, "Hips.p": [-.03, -.12, -.05], "Hips.r": [0, -14, 0], "Spine.r": [-6, -6, -2], "Head.r": [8, 20, 2], "ShoulderL.r": [0, -8, 10],
  ...L(90, 36, 84, 0), ...R(50, 122, 80, 34) };
const pyThrough = { ...pyHit, "Hips.p": [-.04, -.125, -.07], "Spine.r": [-9, -6, -3], "Head.r": [10, 20, 2], ...L(150, 70, 68, 14), ...R(44, 110, 76, 28) };
const pyCounter = { ...GUARD, "Hips.p": [.01, -.12, .01], "Hips.r": [0, -10, 0], "Spine.r": [9, -7, 0], "Head.r": [3, 18, 0], ...L(70, 98, 76, 14), ...R(44, 126, 80, 34) };

// Light hit: the head snaps back and sideways, the chest flinches and the guard opens a little,
// then the body comes back over the feet; the guard closes last.
const hlImpact = { ...GUARD, "Hips.p": [-.04, -.11, -.065], "Hips.r": [-3, -5, 0], "Spine.r": [-7, -1, 4], "Chest.r": [-4, 2, 0], "Head.r": [-18, 26, 8],
  ...L(48, 84, 70, 4), ...R(42, 104, 76, 22) };
const hlPeak = { ...hlImpact, "Hips.p": [-.05, -.115, -.08], "Spine.r": [-9, 0, 5], "Head.r": [-21, 29, 10] };
const hlBack = { ...GUARD, "Hips.p": [.006, -.11, .01], "Spine.r": [9, -6, 0], "Head.r": [5, 14, 0], ...L(50, 88, 72, 6), ...R(44, 106, 77, 24) };

/**
 * The pilot entries. `old`: clip of the existing set to compare with (null for a clip without a
 * predecessor); status: kept (unchanged source), improved or new. Markers in seconds of the clip:
 * attacks anticipation (end of wind-up), contact (one or more), follow (end of follow-through),
 * recovery (start of the return); movement foot events; reactions peak and stable. `chain`: from
 * when a following clip may take over, and where a clip starts when chained into. Markers are
 * animation data for previews and later integration, not frame windows of the fight rules.
 * `limb`: the striking forearm or shin (L lead, R rear) for the contact checks and combo spacing.
 */
export const PILOT = [
  // Bodenbewegung
  { id: "fightIdle", name: "Kampfhaltung", category: "Bodenbewegung", status: "verbessert", old: "fightIdle", start: "GUARD", end: "GUARD", loop: true,
    keys: [[0, GUARD], [8 * F, idleDown], [15 * F, idleUp], [23 * F, idleDown2], [30 * F, GUARD]],
    lag: { "Head.r": .03, "UpperArmL.r": .03, "LowerArmL.r": .04, "UpperArmR.r": .03, "LowerArmR.r": .04 },
    markers: { beat: [8 * F, 23 * F] } },
  { id: "advance", name: "Vorrücken", category: "Bodenbewegung", status: "behalten", old: "advance", start: "Schrittstellung", end: "Schrittstellung", loop: true,
    keep: "advance", source: "combat-poses.mjs (unverändert)", note: "Gedeckter Nachstellschritt am Platz; die Wurzel bewegt das Spiel.",
    markers: { footUp: [.19, .57], footDown: [.38, .76] } },
  // Sprung und Luft
  { id: "jumpStart", name: "Absprung", category: "Sprung und Luft", status: "neu", old: "jumpStart", start: "GUARD", end: "AIR",
    keys: [[0, GUARD], [4 * F, jsDip, "inout"], [7 * F, jsPush, "strike"], [10 * F, AIR, "out"]],
    lag: { "Head.r": .02, "UpperArmL.r": .03, "UpperArmR.r": .03, "LowerArmL.r": .04, "LowerArmR.r": .04 },
    markers: { anticipation: 4 * F, pushOff: 7 * F }, chain: { out: 7 * F, in: 0 },
    note: "Das Spiel hebt die Wurzel ab pushOff an." },
  { id: "land", name: "Landung", category: "Sprung und Luft", status: "neu", old: "land", start: "AIR", end: "GUARD",
    keys: [[0, AIR], [2 * F, ldTouch, "in"], [5 * F, ldAbsorb, "brake"], [9 * F, ldRise, "inout"], [13 * F, GUARD, "settle"]],
    lag: { "Head.r": .03, "UpperArmL.r": .04, "UpperArmR.r": .04, "LowerArmL.r": .05, "LowerArmR.r": .05 },
    markers: { footDown: 2 * F, peak: 5 * F, stable: 13 * F }, chain: { out: 9 * F, in: 2 * F },
    note: "Bei Bodenkontakt ab chain.in (footDown) einsteigen; davor reichen die Beine aus AIR zum Boden." },
  // Faustangriffe
  { id: "punch", name: "Jab", category: "Faustangriffe", status: "neu", old: "punch", start: "GUARD", end: "GUARD", limb: "armL",
    keys: [[0, GUARD], [2 * F, jabLoad, "inout"], [4 * F, jabHit, "strike"], [5 * F, jabSnap, "out"], [7 * F, jabBack, "inout"], [12 * F, GUARD, "brake"]],
    lag: { "Head.r": .02, "UpperArmR.r": .025, "LowerArmR.r": .025 },
    markers: { anticipation: 2 * F, contact: [4 * F], follow: 5 * F, recovery: 7 * F }, chain: { out: 6 * F, in: 0 } },
  { id: "cross", name: "Gerade", category: "Faustangriffe", status: "neu", old: "cross", start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [3 * F, crossLoad, "inout"], [6 * F, crossHit, "strike"], [7 * F, crossSnap, "out"], [10 * F, crossBack, "inout"], [16 * F, GUARD, "brake"]],
    lag: { "Head.r": .025, "UpperArmL.r": .03, "LowerArmL.r": .03 },
    markers: { anticipation: 3 * F, contact: [6 * F], follow: 7 * F, recovery: 10 * F }, chain: { out: 8 * F, in: F } },
  { id: "hook", name: "Haken", category: "Faustangriffe", status: "neu", old: "hook", start: "GUARD", end: "GUARD", limb: "armL",
    keys: [[0, GUARD], [3 * F, hookLoad, "inout"], [6 * F, hookHit, "strike"], [7 * F, hookThrough, "out"], [10 * F, hookBack, "inout"], [17 * F, GUARD, "brake"]],
    lag: { "Head.r": .02, "UpperArmR.r": .025, "LowerArmR.r": .025 },
    markers: { anticipation: 3 * F, contact: [6 * F], follow: 7 * F, recovery: 10 * F }, chain: { out: 9 * F, in: F } },
  { id: "uppercut", name: "Aufwärtshaken", category: "Faustangriffe", status: "neu", old: "uppercut", start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [4 * F, ucDip, "inout"], [8 * F, ucHit, "strike"], [9 * F, ucThrough, "out"], [13 * F, ucBack, "inout"], [20 * F, GUARD, "brake"]],
    lag: { "Head.r": .025, "UpperArmL.r": .025, "LowerArmL.r": .025 },
    markers: { anticipation: 4 * F, contact: [8 * F], follow: 9 * F, recovery: 13 * F }, chain: { out: 12 * F, in: F } },
  // Tritte
  { id: "kickFront", name: "Frontkick", category: "Tritte", status: "verbessert", old: "kickFront", start: "GUARD", end: "GUARD", limb: "legR",
    keys: [[0, GUARD], [3 * F, fkChamber, "inout"], [5 * F, fkHit, "snap"], [6 * F, fkThrough, "out"], [10 * F, fkRechamber, "inout"],
      [14 * F, fkDown, "inout"], [19 * F, GUARD, "brake"]],
    lag: { "Head.r": .03, "UpperArmL.r": .03, "UpperArmR.r": .04, "LowerArmR.r": .05 },
    markers: { anticipation: 3 * F, contact: [5 * F], follow: 6 * F, recovery: 10 * F, footDown: 14 * F }, chain: { out: 14 * F, in: F } },
  { id: "roundhouseKick", name: "Rundtritt", category: "Tritte", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "legR",
    keys: [[0, GUARD], [4 * F, rhLoad, "inout"], [7 * F, rhChamber, "in"], [9 * F, rhHit, "snap"], [10 * F, rhThrough, "out"],
      [14 * F, rhRechamber, "inout"], [19 * F, rhStep, "inout"], [25 * F, GUARD, "brake"]],
    lag: { "Head.r": .03, "UpperArmL.r": .03, "UpperArmR.r": .05, "LowerArmR.r": .05 },
    markers: { anticipation: 4 * F, contact: [9 * F], follow: 10 * F, recovery: 14 * F, footDown: 19 * F }, chain: { out: 19 * F, in: 2 * F } },
  // Körperangriffe
  { id: "shoulder", name: "Rempler", category: "Körperangriffe", status: "verbessert", old: "shoulder", start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [4 * F, shLoad, "inout"], [7 * F, shHit, "strike"], [9 * F, shHold, "out"], [13 * F, shBack, "inout"], [18 * F, GUARD, "brake"]],
    lag: { "Head.r": .03, "UpperArmR.r": .03, "LowerArmR.r": .03 },
    markers: { anticipation: 4 * F, contact: [7 * F], follow: 9 * F, recovery: 13 * F }, chain: { out: 13 * F, in: F } },
  { id: "bodyCheck", name: "Körpercheck", category: "Körperangriffe", status: "neu", old: null, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [5 * F, bcLoad, "inout"], [9 * F, bcHit, "strike"], [11 * F, bcHold, "out"], [14 * F, bcBack, "inout"], [19 * F, GUARD, "brake"]],
    lag: { "Head.r": .03 },
    markers: { anticipation: 5 * F, contact: [9 * F], follow: 11 * F, recovery: 14 * F }, chain: { out: 14 * F, in: F } },
  // Luftangriffe
  { id: "jumpKick", name: "Sprungkick", category: "Luftangriffe", status: "verbessert", old: "jumpKick", start: "AIR", end: "AIR", limb: "legR",
    keys: [[0, AIR], [3 * F, jkChamber, "inout"], [5 * F, jkHit, "snap"], [7 * F, jkHold, "out"], [10 * F, jkChamber, "inout"], [14 * F, AIR, "inout"]],
    lag: { "Head.r": .03, "UpperArmR.r": .04, "LowerArmR.r": .05 },
    markers: { anticipation: 3 * F, contact: [5 * F], follow: 7 * F, recovery: 10 * F }, chain: { out: 10 * F, in: 0 },
    note: "Nur die Luftphase (AIR → AIR); v1 enthält Absprung und Landung." },
  { id: "airPunch", name: "Luftfaust", category: "Luftangriffe", status: "neu", old: null, start: "AIR", end: "AIR", limb: "armR",
    keys: [[0, AIR], [3 * F, apWind, "inout"], [5 * F, apHit, "strike"], [6 * F, apThrough, "out"],
      [9 * F, { ...AIR, "Hips.r": [0, 6, 0], "Spine.r": [14, 4, 0], ...R(50, 80, 74, 10) }, "inout"], [12 * F, AIR, "inout"]],
    lag: { "Head.r": .02, "UpperArmL.r": .03, "LowerArmL.r": .03 },
    markers: { anticipation: 3 * F, contact: [5 * F], follow: 6 * F, recovery: 9 * F }, chain: { out: 9 * F, in: 0 } },
  // Universelle Specials
  { id: "sunPulse", name: "Sonnenpuls", category: "Universelle Specials", status: "verbessert", old: "sunPulse", start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [6 * F, spFlare, "inout"], [13 * F, spGather, "inout"], [18 * F, spCharge, "inout"], [21 * F, spBurst, "strike"], [23 * F, spHold, "out"],
      [26 * F, { ...spHold, "Spine.r": [13, 2, 0] }], [30 * F, spRecover, "inout"], [36 * F, GUARD, "brake"]],
    lag: { "Head.r": .03 },
    markers: { anticipation: 18 * F, contact: [21 * F], follow: 23 * F, recovery: 26 * F }, chain: { out: 30 * F, in: 0 } },
  { id: "sunQuake", name: "Sonnenbeben", category: "Universelle Specials", status: "verbessert", old: "sunQuake", start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [8 * F, sqCrouch, "inout"], [20 * F, sqCrown, "out"], [28 * F, sqHang], [34 * F, sqSlam, "snap"], [37 * F, sqRebound, "out"],
      [46 * F, sqHold], [54 * F, sqRise, "inout"], [62 * F, GUARD, "brake"]],
    lag: { "Head.r": .04 },
    markers: { anticipation: 28 * F, contact: [34 * F], follow: 37 * F, recovery: 46 * F }, chain: { out: 54 * F, in: 0 } },
  // Verteidigung
  { id: "blockHigh", name: "Block oben", category: "Verteidigung", status: "behalten", old: "blockHigh", start: "SHIELD", end: "SHIELD", loop: true,
    keep: "blockHigh", source: "combat-poses.mjs (unverändert)", note: "Ruhige Deckung; Treffer darauf zeigt Block-Aufprall.", markers: {} },
  { id: "blockHit", name: "Block-Aufprall", category: "Verteidigung", status: "verbessert", old: "blockHit", start: "SHIELD", end: "SHIELD",
    keys: [[0, SHIELD], [2 * F, bkImpact, "brake"], [5 * F, bkAbsorb, "out"], [12 * F, SHIELD, "settle"]],
    lag: { "Head.r": .02, "UpperArmL.r": .02, "UpperArmR.r": .02 },
    markers: { contact: [0], peak: 2 * F, stable: 10 * F }, chain: { out: 8 * F, in: 0 } },
  { id: "parry", name: "Parade", category: "Verteidigung", status: "verbessert", old: "parry", start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [2 * F, pySet, "inout"], [4 * F, pyHit, "strike"], [6 * F, pyThrough, "out"], [9 * F, pyCounter, "inout"], [14 * F, GUARD, "brake"]],
    lag: { "Head.r": .02, "UpperArmR.r": .03, "LowerArmR.r": .03 },
    markers: { anticipation: 2 * F, contact: [4 * F], follow: 6 * F, recovery: 9 * F }, chain: { out: 9 * F, in: 0 } },
  // Trefferreaktionen
  { id: "hitLight", name: "Leichter Treffer", category: "Trefferreaktionen", status: "neu", old: "hitLight", start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [2 * F, hlImpact, "brake"], [4 * F, hlPeak, "out"], [8 * F, hlBack, "inout"], [11 * F, GUARD, "inout"]],
    lag: { "Head.r": .02, "UpperArmL.r": .03, "UpperArmR.r": .03, "LowerArmL.r": .04, "LowerArmR.r": .04 },
    markers: { contact: [0], peak: 4 * F, stable: 8 * F }, chain: { out: 8 * F, in: 0 } },
  { id: "hit", name: "Starker Treffer", category: "Trefferreaktionen", status: "neu", old: "hit", start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [2 * F, heavyImpact, "brake"], [5 * F, heavyFly, "out"], [8 * F, heavyCatch, "in"], [12 * F, heavySag, "smooth"],
      [17 * F, heavyStep, "inout"], [23 * F, GUARD, "brake"]],
    lag: { "Head.r": .04, "UpperArmL.r": .04, "UpperArmR.r": .05, "LowerArmL.r": .05, "LowerArmR.r": .06 },
    markers: { contact: [0], peak: 5 * F, footDown: 8 * F, stable: 17 * F }, chain: { out: 20 * F, in: 0 },
    note: "Stehender Taumel; v1 (Niederschlag zu Boden) passt weiter zum Umfallen im Plattformkampf." }
];

/** Category order of the gallery. */
export const CATEGORIES = ["Bodenbewegung", "Sprung und Luft", "Faustangriffe", "Tritte", "Körperangriffe", "Luftangriffe", "Universelle Specials", "Verteidigung", "Trefferreaktionen"];

/**
 * Two combos of single clips: each step starts at the previous step's chain.out (blend `blend` s)
 * and enters the next clip at its chain.in. The target reacts at every contact. A choreography
 * preview, not a combo rule of the games.
 */
export const COMBOS = [
  { id: "jabCrossHook", name: "Jab → Gerade → Haken", steps: ["punch", "cross", "hook"], reactions: ["hitLight", "hitLight", "hit"], blend: .07 },
  { id: "jabCrossRoundhouse", name: "Jab → Gerade → Rundtritt", steps: ["punch", "cross", "roundhouseKick"], reactions: ["hitLight", "hitLight", "hit"], blend: .07 }
];

/**
 * Combat animation pilot, stage 4 (docs/minigames/kampfanimationen-pilot.md): a second version of
 * the three weakest stage-1 clips, a new special and a two-figure fatality. Same pose space, timing
 * and rules as stage 1 to 3: +X the figure's left, +Y up, +Z forward, degrees, hips in metres,
 * orthodox stance, every clip in place, times on 1/30 s frames.
 *
 * The three reworked clips keep id, duration and chain points of stage 1, so they drop in; the
 * uppercut lands one frame earlier, inside the hit window of Super Schulterkampf (125–250 ms).
 * Moves that leave the spot carry their root as `path`: keys [t, z, y, ease] in metres of a figure
 * 1.65 m tall (z forward, y up). The generator writes it per frame into the catalogue; the stage and
 * later the game move the root with it.
 */
import { GUARD } from "./combat-pilot-poses.mjs";
import { DIZZY } from "./combat-pilot2-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
const BALL = .14;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
/** Feet by IK: ankle offset from the rest pose; `heel` metres of a lifted heel keep the ball on the floor. */
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });
/** Lead foot turning on its ball (11 cm in front of the ankle) by `yaw`; the hips' turn is taken out. */
function leadPivot(yaw, heel = 0, hipsYaw = 0) {
  const d = .11, a = yaw * Math.PI / 180;
  return { footL: [.047 - d * Math.sin(a), heel, .185 + d - d * Math.cos(a)], "FootL.r": [onBall(heel), yaw - hipsYaw * .35, 0] };
}
const legL = (thigh, out, knee, foot = 0) => ({ ikL: 0, "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });
/** Both fists joined to one hammer: the arms converge, the right fist sits on top. */
const hammer = (swing, bend = 8, close = 110) => ({ ...L(swing - 3, bend, close, 0), ...R(swing + 5, bend, close, 0) });

// ---- Uppercut, second version -------------------------------------------------------------------

// The old one stops at the chin with the arm still bent and both feet on the floor. Now the body
// sinks onto the rear leg until the fist hangs at the knee, the legs explode, the fist climbs the
// centre line close to the body and goes through the chin until the arm is straight above the head:
// lead foot on its toes, rear knee driven up, chest open. Only then does the weight fall back.
const ucSink = { ...GUARD, "Hips.p": [-.05, -.27, -.05], "Hips.r": [4, -28, 5], "Spine.r": [20, -16, 8], "Chest.r": [6, -4, 2], "Head.r": [-14, 42, -10], kneeOut: 28,
  ...rear(-.2, { heel: .02 }), ...L(70, 112, 76, 24), ...R(-8, 92, 82, 14) };
const ucCoil = { ...ucSink, "Hips.p": [-.055, -.33, -.045], "Hips.r": [5, -33, 6], "Spine.r": [24, -20, 9], "Head.r": [-17, 49, -11], kneeOut: 30, ...R(-24, 70, 80, 14) };
const ucDrive = { ...GUARD, "Hips.p": [.02, -.13, .03], "Hips.r": [0, 6, 0], "Spine.r": [8, 4, 0], "Chest.r": [2, 2, 0], "Head.r": [-8, -8, 0], kneeOut: 18,
  ...rear(-.2, { heel: .08, yaw: 4 }), ...L(66, 112, 72, 30), ...R(38, 88, 88, -4) };
const ucHit = { ...GUARD, "Hips.p": [.045, -.02, .08], "Hips.r": [4, 30, -2], "Spine.r": [-4, 16, -5], "Chest.r": [-3, 6, -3], "Head.r": [-8, -44, 6], kneeOut: 10,
  ...lead(.185, { heel: .05, yaw: 8 }), ...rear(-.12, { up: .14, pitch: 40, yaw: 10 }), "ShoulderR.r": [0, 10, -16], ...L(44, 116, 66, 26), ...R(104, 58, 90, -14) };
const ucThrough = { ...ucHit, "Hips.p": [.05, .055, .12], "Hips.r": [4, 44, -3], "Spine.r": [-9, 20, -7], "Chest.r": [-6, 7, -4], "Head.r": [-20, -52, 15],
  ...lead(.185, { heel: .095, yaw: 12 }), ...rear(.04, { up: .33, pitch: 34, yaw: 10 }), "ShoulderR.r": [0, 10, -22], ...L(16, 112, 58, 14), ...R(154, 15, 86, -12) };
const ucHang = { ...ucThrough, "Hips.p": [.045, .04, .11], "Hips.r": [4, 47, -3], ...lead(.185, { heel: .085, yaw: 12 }), ...rear(.03, { up: .3, pitch: 32, yaw: 8 }), ...R(151, 21, 86, -11) };
const ucFall = { ...GUARD, "Hips.p": [.02, -.1, .02], "Hips.r": [0, 16, 0], "Spine.r": [4, 6, -2], "Head.r": [-2, -14, 2], ...rear(-.12, { up: .08, pitch: 20 }), ...L(40, 104, 68, 14), ...R(104, 92, 84, 8) };
const ucLand = { ...GUARD, "Hips.p": [-.004, -.17, -.005], "Hips.r": [0, -2, 0], "Spine.r": [11, -2, 0], "Head.r": [0, 8, 0], kneeOut: 20, ...L(52, 98, 76, 12), ...R(62, 112, 80, 28) };

// ---- Lead hook, second version ------------------------------------------------------------------

// The old one turns the trunk while the fist stays in front of the face. Now the lead elbow is drawn
// back behind the ribs against the turn, the lead heel spins out, hips and trunk whip round by over
// 100° and the bent arm sweeps through at jaw height until the figure shows its back.
const hkSink = { ...GUARD, ...leadPivot(10, 0, 14), "Hips.p": [.05, -.17, .05], "Hips.r": [2, 14, -5], "Spine.r": [13, 12, -6], "Chest.r": [3, 5, -2], "Head.r": [2, -28, 8], kneeOut: 24,
  ...L(12, 100, 52, -20), ...R(58, 113, 80, 33) };
const hkCoil = { ...hkSink, ...leadPivot(14, 0, 20), "Hips.p": [.06, -.2, .055], "Hips.r": [3, 20, -7], "Spine.r": [15, 18, -7], "Chest.r": [3, 8, -2], "Head.r": [2, -42, 9], ...L(-14, 96, 40, -34), ...R(60, 114, 85, 30) };
const hkWhip = { ...GUARD, ...leadPivot(-34, .03, -16), "Hips.p": [.03, -.17, .09], "Hips.r": [1, -16, -2], "Spine.r": [11, -4, -2], "Head.r": [0, 20, 2], ...L(8, 92, 6, -36), ...R(57, 114, 80, 35), ...rear(-.2, { heel: .03, yaw: -20 }) };
const hkHit = { ...GUARD, ...leadPivot(-66, .05, -46), "Hips.p": [0, -.15, .13], "Hips.r": [0, -46, 3], "Spine.r": [9, -22, 4], "Chest.r": [2, -9, 2], "Head.r": [-2, 66, -4], kneeOut: 14,
  "ShoulderL.r": [0, -18, 10], ...L(2, 74, -4, -20), ...R(56, 110, 74, 26), ...rear(-.2, { heel: .02, yaw: -30 }) };
const hkThrough = { ...hkHit, ...leadPivot(-82, .05, -64), "Hips.p": [-.02, -.155, .12], "Hips.r": [0, -64, 5], "Spine.r": [11, -36, 6], "Chest.r": [3, -14, 3], "Head.r": [-2, 82, -6],
  "ShoulderL.r": [0, -24, 8], ...L(8, 84, 2, 6), ...R(44, 104, 66, 14) };
const hkBack = { ...GUARD, ...leadPivot(-34, .02, -30), "Hips.p": [.0, -.13, .04], "Hips.r": [0, -30, 2], "Spine.r": [8, -16, 2], "Head.r": [2, 48, -2], ...L(36, 108, 52, 14), ...R(50, 112, 78, 28) };
const hkSet = { ...GUARD, "Hips.p": [.004, -.115, .01], "Hips.r": [0, -14, 0], "Spine.r": [7, -7, 0], "Head.r": [2, 20, 0], ...L(54, 98, 76, 12) };

// ---- Body check, second version -----------------------------------------------------------------

// The old one throws chest and chin forward with the arms behind the back, open for every counter.
// Now an iron-back check: the body winds away over the rear leg with the arms crossed, stamps the
// lead foot far forward and turns side-on, so shoulder and back slam in from a deep, wide stance
// while the rear arm whips out behind as a counterweight.
const bcWind = { ...GUARD, ...lead(.19, { up: .07, pitch: -6 }), "Hips.p": [-.04, -.19, -.09], "Hips.r": [2, 20, 3], "Spine.r": [12, 16, 4], "Chest.r": [4, 6, 0], "Head.r": [2, -34, -4], kneeOut: 22,
  ...L(72, 84, 74, 36), ...R(66, 100, 74, 46) };
const bcStep = { ...GUARD, ...lead(.42, { up: .1, pitch: -14, yaw: -14 }), "Hips.p": [-.02, -.2, .1], "Hips.r": [0, -14, 0], "Spine.r": [10, 2, -2], "Chest.r": [2, 0, 0], "Head.r": [2, 14, 0], kneeOut: 18,
  ...rear(-.2, { heel: .04, yaw: -34 }), ...L(54, 92, 60, 40), ...R(64, 105, 88, 30) };
const bcHit = { ...GUARD, ...lead(.52, { x: -.02, yaw: -34 }), "Hips.p": [-.03, -.31, .31], "Hips.r": [4, -94, -13], "Spine.r": [8, -14, -11], "Chest.r": [2, -4, -7], "Head.r": [-6, 80, 14], kneeOut: 4,
  ...rear(-.24, { x: 0, yaw: -52 }), "ShoulderL.r": [0, -6, 10], ...L(6, 10, 50, 6), ...R(12, 14, 6, 4) };
const bcHold = { ...bcHit, "Hips.p": [-.03, -.325, .335], "Hips.r": [4, -98, -15], "Spine.r": [9, -16, -13], ...L(0, 6, 46, 2), ...R(8, 10, -2, 2) };
const bcRise = { ...GUARD, ...lead(.4, { up: .05, yaw: -14 }), "Hips.p": [-.01, -.2, .12], "Hips.r": [2, -48, -4], "Spine.r": [8, -12, -3], "Head.r": [4, 44, 2], ...L(48, 78, 72, 8), ...R(44, 84, 66, 14), ...rear(-.2, { yaw: -30 }) };

// ---- Special: Meteorhammer ----------------------------------------------------------------------

// Crouch and leap, a full forward somersault as a tight ball, out of it the body opens with both
// fists behind the head, hangs for two frames and comes down as a hammer: one knee and both fists
// hit the floor together. The figure holds the impact, looks up over its fists and rises.
const mhCrouch = { ...GUARD, "Hips.p": [0, -.36, -.06], "Hips.r": [14, -4, 0], "Spine.r": [30, 0, 0], "Chest.r": [6, 0, 0], "Head.r": [-26, 4, 0], kneeOut: 26, ...lead(.185, { heel: .03 }), ...rear(-.2, { heel: .05 }),
  ...L(-58, 14, 74, 0), ...R(-58, 14, 74, 0) };
const mhLaunch = { ...GUARD, "Hips.p": [0, .07, .03], "Hips.r": [12, -2, 0], "Spine.r": [-6, 0, 0], "Head.r": [-6, 2, 0], ...legL(6, 4, 14, 44), ...legR(-22, 4, 20, 46), ...L(150, 26, 84, 0), ...R(150, 26, 84, 0) };
const ball = turn => ({ ...GUARD, "Hips.p": [0, .02, 0], "Hips.r": [turn, 0, 0], "Spine.r": [38, 0, 0], "Chest.r": [14, 0, 0], "Head.r": [30, 0, 0], ...legL(104, 9, 134, 24), ...legR(98, 9, 138, 24), ...L(46, 140, 81, 11), ...R(60, 124, 81, 9) });
const mhOpen = { ...GUARD, "Hips.p": [0, .04, 0], "Hips.r": [336, 0, 0], "Spine.r": [-16, 0, 0], "Chest.r": [-10, 0, 0], "Head.r": [6, 0, 0], ...legL(44, 8, 92, 30), ...legR(-14, 8, 74, 34), ...L(217, 13, 102, 6), ...R(225, 13, 102, 0) };
const mhUnroll = { ...mhOpen, "Hips.r": [312, 0, 0], "Spine.r": [8, 0, 0], "Chest.r": [0, 0, 0], "Head.r": [10, 0, 0], ...legL(74, 8, 114, 28), ...legR(44, 8, 106, 28), ...L(153, 9, 121, -39), ...R(130, 44, 87, 20) };
const mhHang = { ...mhOpen, "Hips.r": [350, 0, 0], "Spine.r": [-20, 0, 0], "Chest.r": [-13, 0, 0], "Head.r": [10, 0, 0], ...legL(52, 8, 80, 20), ...legR(-24, 8, 78, 36), ...L(208, 55, 89, -4), ...R(220, 47, 92, -12) };
const mhDrop = { ...GUARD, "Hips.p": [.01, -.2, .02], "Hips.r": [372, 0, 0], "Spine.r": [26, 0, 0], "Chest.r": [8, 0, 0], "Head.r": [-6, 0, 0], ikL: 1, ikR: 1, ...lead(.22, { up: .08, pitch: 4 }), ...rear(-.3, { x: -.03, up: .12, pitch: 50, yaw: -6 }), ...hammer(112, 6) };
const mhSlam = { ...GUARD, "Hips.p": [.02, -.53, .02], "Hips.r": [380, 0, 0], "Spine.r": [50, 0, 0], "Chest.r": [14, 0, 0], "Head.r": [-34, 0, 0], kneeOut: 30, ...lead(.22), ...rear(-.36, { x: -.03, heel: .1, pitch: 62, yaw: -4 }), ...hammer(74, 2) };
const mhSink = { ...mhSlam, "Hips.p": [.02, -.555, .025], "Spine.r": [53, 0, 0], "Head.r": [-20, 0, 0], ...hammer(70, 10) };
const mhLook = { ...mhSlam, "Hips.p": [.02, -.52, .0], "Spine.r": [34, 0, 0], "Chest.r": [8, 0, 0], "Head.r": [-48, 0, 0], ...hammer(72, 14) };
const mhRise = { ...GUARD, "Hips.p": [.0, -.26, -.01], "Hips.r": [364, -4, 0], "Spine.r": [20, -2, 0], "Head.r": [-16, 8, 0], kneeOut: 24, ...rear(-.22, { heel: .05, yaw: -18 }), ...L(38, 74, 78, 20), ...R(34, 84, 80, 26) };
/** The guard after a whole turn: the same pose, reached without turning back. */
const GUARD_TURNED = { ...GUARD, "Hips.r": [360 + GUARD["Hips.r"][0], GUARD["Hips.r"][1], GUARD["Hips.r"][2]] };

// ---- Fatality: Nägel mit Köpfen -----------------------------------------------------------------

// The winner. A gut punch folds the dizzy opponent, then the joined fists hammer them into the floor
// like a nail, first knee deep, then waist deep. He steps back, measures the distance with one fist,
// winds up and drives the head off with a full swing, watches it fly, turns to the audience and
// catches it as a trophy.
const nsLoad = { ...ucCoil, "Head.r": [-10, 46, -8] };
const nsGut = { ...GUARD, "Hips.p": [.09, -.27, .12], "Hips.r": [2, 38, -4], "Spine.r": [8, 24, -12], "Chest.r": [0, 8, -4], "Head.r": [6, -62, 6], kneeOut: 24, "ShoulderR.r": [0, 16, -4],
  ...rear(-.18, { heel: .09, yaw: 18 }), ...L(30, 118, 66, 26), ...R(40, 30, 92, -104) };
const nsLift = { ...nsGut, "Hips.p": [.09, -.17, .13], "Hips.r": [-2, 42, -4], "Spine.r": [2, 26, -11], ...lead(.185, { heel: .03 }), ...rear(-.16, { heel: .12, yaw: 20 }), ...R(56, 38, 92, -100) };
const nsAway = { ...GUARD, "Hips.p": [0, -.13, -.02], "Hips.r": [0, 0, 0], "Spine.r": [6, 0, 0], "Head.r": [6, 0, 0], ...L(52, 70, 70, 20), ...R(40, 74, 72, 24) };
const nsGather = { ...GUARD, "Hips.p": [0, -.2, -.05], "Hips.r": [4, 0, 0], "Spine.r": [18, 0, 0], "Head.r": [-12, 0, 0], kneeOut: 22, ...hammer(44, 20, 106) };
const nsCrown = { ...GUARD, "Hips.p": [0, .034, .0], "Hips.r": [-6, 0, 0], "Spine.r": [-14, 0, 0], "Chest.r": [-9, 0, 0], "Head.r": [14, 0, 0], kneeOut: 12, ...lead(.185, { heel: .085, pitch: onBall(.08) }), ...rear(-.2, { heel: .107, pitch: onBall(.1), yaw: -10 }), ...L(211, 45, 100, 3), ...R(219, 42, 100, 0) };
// On their way up and down the joined fists pass in front of the face, not through it.
const nsRaise = { ...nsCrown, "Hips.p": [0, -.09, -.02], "Spine.r": [0, 0, 0], "Chest.r": [-3, 0, 0], "Head.r": [-8, 0, 0], ...lead(.185, { heel: .03 }), ...rear(-.2, { heel: .06, yaw: -8 }), ...L(150, 22, 106, -12), ...R(150, 40, 103, -15) };
const nsDrop = { ...nsCrown, "Hips.p": [0, .02, .03], "Hips.r": [-1, 0, 0], "Spine.r": [-6, 0, 0], "Chest.r": [-5, 0, 0], "Head.r": [6, 0, 0], ...L(159, 19, 121, -49), ...R(136, 45, 84, 25) };
const nsOver = { ...nsCrown, "Hips.p": [0, -.03, -.01], "Spine.r": [-7, 0, 0], "Chest.r": [-6, 0, 0], "Head.r": [4, 0, 0], ...L(217, 36, 100, 3), ...R(219, 42, 100, 0) };
const nsHang = { ...nsCrown, "Hips.p": [0, .045, -.015], "Spine.r": [-18, 0, 0], "Chest.r": [-12, 0, 0], "Head.r": [19, 0, 0], ...L(215, 49, 99, 5), ...R(227, 38, 98, -1) };
const nsStrike1 = { ...GUARD, "Hips.p": [0, .0, .06], "Hips.r": [4, 0, 0], "Spine.r": [8, 0, 0], "Chest.r": [2, 0, 0], "Head.r": [12, 0, 0], ...legL(8, 4, 34, 30), ...legR(-10, 4, 40, 34), ...hammer(122, 4) };
const nsPress1 = { ...GUARD, "Hips.p": [.02, -.1, .06], "Hips.r": [4, 0, 0], "Spine.r": [12, 0, 0], "Chest.r": [3, 0, 0], "Head.r": [8, 0, 0], kneeOut: 22, ...rear(-.2, { heel: .06, yaw: -8 }), ...hammer(124, 4) };
const nsRest1 = { ...nsPress1, "Hips.p": [.02, -.09, .05], "Spine.r": [10, 0, 0], ...hammer(124, 10) };
const nsStrike2 = { ...GUARD, "Hips.p": [.02, -.13, .07], "Hips.r": [4, 0, 0], "Spine.r": [10, 0, 0], "Chest.r": [2, 0, 0], "Head.r": [8, 0, 0], kneeOut: 18, ...lead(.185, { heel: .05 }), ...rear(-.2, { heel: .09, yaw: -8 }), ...hammer(119, 4) };
const nsPress2 = { ...GUARD, "Hips.p": [.02, -.4, .03], "Hips.r": [6, 0, 0], "Spine.r": [18, 0, 0], "Chest.r": [4, 0, 0], "Head.r": [2, 0, 0], kneeOut: 34, ...rear(-.24, { heel: .1, yaw: -6 }), ...hammer(124, 5) };
const nsRest2 = { ...nsPress2, "Hips.p": [.02, -.38, .02], "Spine.r": [16, 0, 0], "Head.r": [2, 0, 0], ...hammer(124, 12) };
// One step back: rear foot, then lead foot leave the floor.
const nsStep = { ...GUARD, "Hips.p": [.02, -.2, -.02], "Hips.r": [4, -4, 0], "Spine.r": [14, 0, 0], "Head.r": [2, 4, 0], kneeOut: 20, ...lead(.2, { heel: .03 }), ...rear(-.24, { up: .07, pitch: 20 }), ...L(50, 60, 80, 14), ...R(46, 64, 80, 16) };
const nsStep2 = { ...GUARD, "Hips.p": [-.01, -.12, -.02], "Hips.r": [2, -8, 0], "Spine.r": [4, -2, 0], "Head.r": [10, 8, 0], kneeOut: 16, ...lead(.2, { up: .06, pitch: -4 }), ...L(36, 48, 76, 12), ...R(32, 52, 74, 10) };
// Upright again, chin up; the lead fist measures the distance to the head, the rear hand on the hip.
const nsStand = { ...GUARD, "Hips.p": [-.01, -.06, -.02], "Hips.r": [0, -8, 0], "Spine.r": [-4, -4, 0], "Chest.r": [-3, 0, 0], "Head.r": [16, 10, 0], kneeOut: 12, ...L(24, 40, 74, 12), ...R(20, 44, 70, 6) };
const nsMeasure = { ...GUARD, "Hips.p": [.02, -.16, .06], "Hips.r": [6, -20, 0], "Spine.r": [22, -12, -2], "Chest.r": [4, -4, 0], "Head.r": [2, 34, 6], kneeOut: 16, ...L(94, 4, 86, -10), ...R(-20, 88, 50, 30) };
const nsTap = { ...nsMeasure, "Hips.p": [.02, -.145, .04], "Spine.r": [18, -12, -2], ...L(112, 14, 86, -8) };
// A swing with the joined fists across the body: they circle back over the lead shoulder, the trunk
// wound up; hips first, then the fists sweep low through the head and up on the audience's side.
const swing = (raise, across, bend, close = 104) => ({ "UpperArmL.r": [-raise, across, -close], "LowerArmL.r": [0, -bend[0], 0], "UpperArmR.r": [-raise - 6, across, close], "LowerArmR.r": [0, bend[1], 0] });
const nsBack1 = { ...GUARD, "Hips.p": [.03, -.14, -.02], "Hips.r": [4, 10, 0], "Spine.r": [16, 20, -2], "Chest.r": [3, 8, 0], "Head.r": [6, -34, -2], kneeOut: 18, ...swing(48, 30, [30, 6]) };
const nsBack2 = { ...GUARD, "Hips.p": [.04, -.16, -.05], "Hips.r": [2, 24, -3], "Spine.r": [10, 38, -4], "Chest.r": [2, 16, -2], "Head.r": [8, -72, -2], kneeOut: 20, ...rear(-.2, { heel: .03, yaw: -10 }), ...L(106, 96, 108, -19), ...R(100, 48, 108, 34) };
const nsBack3 = { ...nsBack2, "Hips.p": [.045, -.18, -.06], "Hips.r": [2, 29, -4], "Spine.r": [9, 44, -5], "Chest.r": [2, 20, -2], "Head.r": [8, -84, -2], ...L(101, 94, 116, -11), ...R(115, 39, 109, 21) };
const nsDown = { ...GUARD, "Hips.p": [.02, -.22, .05], "Hips.r": [6, -6, 0], "Spine.r": [30, 16, -3], "Chest.r": [6, 6, 0], "Head.r": [2, -18, 0], kneeOut: 20, ...lead(.185, { yaw: -12 }), ...swing(58, 46, [24, 6], 106) };
const nsClub = { ...GUARD, "Hips.p": [0, -.21, .13], "Hips.r": [6, -34, 0], "Spine.r": [37, 11, -9], "Chest.r": [6, -4, 0], "Head.r": [0, 40, 0], kneeOut: 18, ...lead(.185, { yaw: -24 }), ...rear(-.2, { heel: .05, yaw: -30 }), ...L(60, 29, 106, -28), ...R(67, 11, 106, 37) };
const stance = { ...lead(.185, { yaw: -34 }), ...rear(-.2, { yaw: -46 }) };
const nsFollow = { ...GUARD, ...stance, "Hips.p": [0, -.12, .1], "Hips.r": [0, -64, 0], "Spine.r": [2, -26, 4], "Chest.r": [-4, -10, 2], "Head.r": [-14, 62, -4], kneeOut: 12, ...rear(-.2, { heel: .06, yaw: -40 }), ...L(94, 36, 97, 47), ...R(104, 59, 101, -23) };
const nsFinish = { ...nsFollow, "Hips.p": [0, -.09, .09], "Hips.r": [-2, -78, 0], "Spine.r": [-8, -32, 5], "Chest.r": [-7, -14, 3], "Head.r": [-26, 58, -4], ...rear(-.2, { heel: .08, yaw: -40 }), ...L(92, 62, 70, 75), ...R(99, 107, 142, -48) };
const nsWatch = { ...nsFinish, "Hips.p": [0, -.09, .06], "Hips.r": [-2, -76, 0], "Spine.r": [-6, -24, 4], "Head.r": [-44, 30, -4], ...rear(-.2, { heel: .04, yaw: -42 }), ...L(80, 51, 106, 54), ...R(80, 136, 106, -42) };
// The rear hand opens and goes up for the catch, the body gives with the weight, then the trophy.
const nsTurn = { ...GUARD, ...stance, "Hips.p": [0, -.12, .02], "Hips.r": [0, -72, 0], "Spine.r": [-4, -10, 2], "Head.r": [-46, 4, -8], kneeOut: 12, ...L(30, 60, 66, 14), ...R(120, 84, 72, 6), "FingersR.r": [0, 0, -50] };
const nsReach = { ...GUARD, ...stance, "Hips.p": [0, -.07, 0], "Hips.r": [0, -74, 0], "Spine.r": [-4, -8, 2], "Chest.r": [-3, -2, 1], "Head.r": [-36, -8, -10], kneeOut: 12, ...L(4, 26, 58, -6), ...R(162, 18, 74, 0), "FingersR.r": [0, 0, -50], "ThumbR.r": [0, 0, 20] };
const nsCatch = { ...nsReach, "Hips.p": [0, -.17, 0], "Spine.r": [4, -8, 3], "Head.r": [-20, -12, -10], kneeOut: 20, ...L(14, 40, 58, -6), ...R(146, 34, 60, -2), "FingersR.r": [0, 0, -30] };
const nsTrophy = { ...nsReach, "Hips.p": [0, -.05, 0], "Hips.r": [0, -76, 0], "Spine.r": [-9, -8, 3], "Chest.r": [-6, -2, 2], "Head.r": [-6, -8, -4], kneeOut: 10, "ShoulderR.r": [0, 0, -12], ...L(-8, 104, 40, 44), ...R(168, 8, 72, -4), "FingersR.r": [0, 0, -10], "ThumbR.r": [0, 0, 0] };
const nsProud = { ...nsTrophy, "Hips.p": [0, -.06, 0], "Spine.r": [-7, -8, 3], "Head.r": [-10, -8, -4] };

// The loser. `sink` in the path is the depth in the floor, so the legs hang straight below it.
const nvFold = { ...GUARD, "Hips.p": [0, -.04, -.2], "Hips.r": [10, -4, 0], "Spine.r": [24, 0, -8], "Chest.r": [8, 0, -4], "Head.r": [18, -4, -10], kneeOut: 14, ...lead(.2, { heel: .05 }), ...rear(-.18, { heel: .09 }), ...L(70, 24, 60, -14), ...R(66, 28, 60, -12) };
/** Still upright when the fist arrives, the arms no longer in its way. */
const nvOpen = { ...DIZZY, "Spine.r": [10, -4, -4], "Head.r": [10, 8, -10], ...L(0, 48, 58, 4), ...R(-2, 52, 58, 6) };
const nvHung = { ...nvFold, "Hips.p": [0, -.02, -.24], "Spine.r": [28, 0, -9], "Chest.r": [10, 0, -4], "Head.r": [28, -6, -12], ...lead(.2, { heel: .08 }), ...rear(-.18, { heel: .12 }), ...L(62, 16, 60, -12), ...R(58, 18, 60, -10) };
const nvStagger = { ...DIZZY, "Hips.p": [.02, -.18, -.12], "Hips.r": [6, -4, -4], "Spine.r": [26, 0, -8], "Chest.r": [6, 0, 0], "Head.r": [20, 4, -10], kneeOut: 22, ...L(18, 106, 79, 31), ...R(16, 91, 81, 28) };
const nvLookUp = { ...DIZZY, "Hips.p": [0, -.1, -.03], "Hips.r": [2, -4, 2], "Spine.r": [6, 0, 2], "Chest.r": [-2, 0, 0], "Head.r": [-26, 4, 6], kneeOut: 18, ...L(24, 60, 70, 8), ...R(20, 64, 70, 8) };
/** Straight as a nail: legs together, arms pressed to the body. */
const nail = { ...GUARD, "Hips.p": [0, 0, 0], "Hips.r": [0, 0, 0], "Spine.r": [2, 0, 0], "Chest.r": [0, 0, 0], ...legL(0, -1, 0, 30), ...legR(0, -1, 0, 30) };
const nvHit1 = { ...nail, "Head.r": [22, 0, 0], "ShoulderL.r": [0, 0, 16], "ShoulderR.r": [0, 0, -16], ...L(2, 6, 84, 0), ...R(2, 6, 84, 0) };
const nvStuck1 = { ...nail, "Spine.r": [6, 0, 6], "Head.r": [6, 0, 16], "ShoulderL.r": [0, 0, 12], "ShoulderR.r": [0, 0, -12], ...L(20, 30, 22, 0), ...R(24, 34, 26, 0) };
const nvReel1 = { ...nail, "Spine.r": [-4, 8, -6], "Head.r": [-12, 10, -14], ...L(52, 50, 34, 0), ...R(46, 54, 30, 0) };
const nvPlead = { ...nail, "Spine.r": [-6, 0, 0], "Head.r": [-28, 0, 4], ...L(98, 74, 62, 6), ...R(94, 78, 62, 6) };
const nvHit2 = { ...nvHit1, "Head.r": [26, 0, 0], ...L(70, 40, 10, 0), ...R(70, 40, 10, 0) };
// Waist deep: the forearms lie on the floor, the head rolls.
const nvStuck2 = { ...nail, "Spine.r": [10, 0, -4], "Head.r": [16, 0, -20], "ShoulderL.r": [0, 0, 14], "ShoulderR.r": [0, 0, -14], ...L(56, 30, 46, -14), ...R(56, 30, 46, -14) };
const nvRoll = (pitch, roll, turn = 0) => ({ ...nvStuck2, "Spine.r": [8 + pitch * .2, turn * .4, roll * .25], "Head.r": [pitch, turn, roll] });
const nvPush = { ...nvStuck2, "Hips.p": [0, .03, 0], "Spine.r": [2, 6, 3], "Head.r": [-10, 6, 6], ...L(44, 62, 52, -10), ...R(44, 62, 52, -10) };
const nvOff = { ...nail, "Spine.r": [-18, -12, 8], "Chest.r": [-8, -4, 2], "Head.r": [0, 0, 0], ...L(84, 26, 4, -10), ...R(96, 30, -8, -10) };
const nvSway = { ...nail, "Spine.r": [-8, -6, -4], "Chest.r": [-4, 0, 0], "Head.r": [0, 0, 0], ...L(66, 60, 30, 0), ...R(74, 66, 24, 0) };
const nvSway2 = { ...nail, "Spine.r": [-12, 6, 5], "Chest.r": [-3, 0, 0], "Head.r": [0, 0, 0], ...L(50, 40, 40, 0), ...R(46, 44, 40, 0) };
// The body tips over backwards in its hole; thighs turned back, so the legs stay below the floor.
const nvFall = { ...nail, "Hips.p": [0, .13, -.03], "Hips.r": [-84, 0, 0], ...legL(-82, -1, 0, 30), ...legR(-82, -1, 0, 30), "Spine.r": [-3, 0, 3], "Chest.r": [2, 0, 0], ...L(16, 24, 26, 0, 20), ...R(24, 34, 18, 0, 20) };
const nvBounce = { ...nvFall, "Hips.p": [0, .16, -.03], "Hips.r": [-75, 0, 0], ...legL(-74, -1, 0, 30), ...legR(-74, -1, 0, 30), "Spine.r": [4, 0, 3], ...L(34, 34, 26, 0, 20), ...R(40, 44, 18, 0, 20) };

// ---- Catalogue ----------------------------------------------------------------------------------

export const STAGE4 = [
  { id: "uppercut", name: "Aufwärtshaken, zweite Fassung", category: "Überarbeitet", status: "verbessert", old: "uppercut", oldStage: 1, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [2 * F, ucSink, "inout"], [4 * F, ucCoil, "out"], [6 * F, ucDrive, "in"], [7 * F, ucHit, "linear"], [8 * F, ucThrough, "out"], [10 * F, ucHang, "inout"], [13 * F, ucFall, "in"], [15 * F, ucLand, "out"], [20 * F, GUARD, "inout"]],
    lag: { "Head.r": .02, "UpperArmL.r": .02 },
    markers: { anticipation: 4 * F, contact: [7 * F], follow: 8 * F, recovery: 12 * F }, chain: { out: 12 * F, in: F },
    note: "Faust geht durch das Kinn bis zur vollen Streckung über den Kopf; vorderer Fuß auf den Zehen, hinteres Knie zieht hoch." },
  { id: "hook", name: "Haken, zweite Fassung", category: "Überarbeitet", status: "verbessert", old: "hook", oldStage: 1, start: "GUARD", end: "GUARD", limb: "armL",
    keys: [[0, GUARD], [2 * F, hkSink, "inout"], [4 * F, hkCoil, "out"], [5 * F, hkWhip, "in"], [6 * F, hkHit, "linear"], [7 * F, hkThrough, "out"], [10 * F, hkBack, "inout"], [13 * F, hkSet, "inout"], [17 * F, GUARD, "inout"]],
    markers: { anticipation: 4 * F, contact: [6 * F], follow: 7 * F, recovery: 10 * F }, chain: { out: 9 * F, in: F },
    note: "Ellenbogen lädt hinter dem Körper, Hüfte und Rumpf drehen zusammen über 100°." },
  { id: "bodyCheck", name: "Körpercheck, zweite Fassung", category: "Überarbeitet", status: "verbessert", old: "bodyCheck", oldStage: 1, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [4 * F, bcWind, "inout"], [7 * F, bcStep, "in"], [9 * F, bcHit, "strike"], [11 * F, bcHold, "out"], [14 * F, bcRise, "inout"], [19 * F, GUARD, "inout"]],
    markers: { anticipation: 4 * F, footDown: 9 * F, contact: [9 * F], follow: 11 * F, recovery: 14 * F }, chain: { out: 14 * F, in: F },
    note: "Schulter und Rücken voran aus tiefem, breitem Stand statt Brust voran mit offener Deckung." },
  { id: "meteorHammer", name: "Meteorhammer", category: "Spezialattacke", status: "neu", old: null, start: "GUARD", end: "GUARD", ground: true,
    keys: [[0, GUARD], [5 * F, mhCrouch, "inout"], [7 * F, mhLaunch, "in"], [9 * F, ball(48), "inout"], [16 * F, ball(286), "linear"], [17 * F, mhUnroll, "linear"], [18 * F, mhOpen, "out"], [20 * F, mhHang, "out"], [21 * F, mhDrop, "in"], [22 * F, mhSlam, "linear"], [23 * F, mhSink, "out"],
      [28 * F, mhLook, "inout"], [35 * F, mhRise, "inout"], [42 * F, GUARD_TURNED, "inout"]],
    path: [[0, 0, 0], [6 * F, .02, 0], [14 * F, .52, .74, "out"], [19 * F, .8, .62, "in"], [22 * F, .92, 0, "in"], [42 * F, .92, 0]],
    markers: { anticipation: 5 * F, pushOff: 7 * F, peak: 14 * F, contact: [22 * F], follow: 23 * F, recovery: 28 * F }, chain: { out: 35 * F, in: 0 },
    note: "Sprung, Überschlag vorwärts, beide Fäuste schlagen mit dem Knie am Boden ein. Der Weg der Wurzel steht als path im Katalog." },
  { id: "nailStrike", name: "Nägel mit Köpfen, Sieger", category: "Fatality", status: "neu", old: null, start: "GUARD", end: "TROPHY",
    keys: [[0, GUARD], [5 * F, nsLoad, "inout"], [8 * F, nsGut, "strike"], [11 * F, nsLift, "out"], [17 * F, nsAway, "inout"], [21 * F, nsGather, "inout"], [24 * F, nsRaise, "in"], [25 * F, nsOver, "linear"], [27 * F, nsCrown, "out"], [30 * F, nsHang, "out"],
      [31 * F, nsDrop, "in"], [32 * F, nsStrike1, "linear"], [34 * F, nsPress1, "out"], [39 * F, nsRest1, "inout"], [43 * F, nsRaise, "in"], [44 * F, nsOver, "linear"], [46 * F, nsCrown, "out"], [50 * F, nsHang, "out"], [51 * F, nsDrop, "in"], [52 * F, nsStrike2, "linear"], [54 * F, nsPress2, "out"], [59 * F, nsRest2, "inout"], [62 * F, nsStep, "inout"], [65 * F, nsStep2, "inout"],
      [68 * F, nsStand, "inout"], [73 * F, nsMeasure, "inout"], [76 * F, nsTap, "inout"], [79 * F, nsMeasure, "inout"], [84 * F, nsBack1, "inout"], [90 * F, nsBack2, "inout"], [95 * F, nsBack3, "out"], [97 * F, nsDown, "in"], [99 * F, nsClub, "strike"],
      [101 * F, nsFollow, "linear"], [104 * F, nsFinish, "out"], [112 * F, nsWatch, "inout"], [118 * F, nsTurn, "inout"], [123 * F, nsReach, "inout"], [127 * F, nsCatch, "brake"], [132 * F, nsTrophy, "settle"], [138 * F, nsProud, "inout"]],
    path: [[0, -.52, 0], [2 * F, -.52, 0], [8 * F, -.18, 0, "inout"], [14 * F, -.18, 0], [22 * F, -.2, 0, "inout"], [26 * F, -.14, 0, "inout"], [30 * F, -.06, .32, "out"], [32 * F, 0, .27, "in"], [34 * F, 0, 0, "in"], [45 * F, 0, 0], [49 * F, -.02, .26, "out"], [52 * F, 0, .08, "in"], [53 * F, 0, 0, "linear"], [60 * F, 0, 0], [66 * F, -.2, 0, "inout"], [70 * F, -.22, 0, "inout"], [80 * F, -.22, 0], [92 * F, -.06, 0, "inout"], [138 * F, -.02, 0]],
    markers: { contact: [8 * F, 32 * F, 52 * F, 99 * F], peak: 104 * F, recovery: 127 * F }, chain: { out: 138 * F, in: 0 },
    note: "Zu zweit mit nailVictim; der Kopf löst sich beim vierten Kontakt und landet in der Hand." },
  { id: "nailVictim", name: "Nägel mit Köpfen, Verlierer", category: "Fatality", status: "neu", old: null, start: "DIZZY", end: "NAILED",
    keys: [[0, DIZZY], [6 * F, nvOpen, "inout"], [8 * F, nvOpen, "linear"], [10 * F, nvFold, "linear"], [12 * F, nvHung, "out"], [18 * F, nvStagger, "inout"], [25 * F, nvLookUp, "inout"], [31 * F, nvLookUp, "linear"],
      [32 * F, nvHit1, "linear"], [34 * F, nvHit1, "linear"], [37 * F, nvStuck1, "settle"], [42 * F, nvReel1, "inout"], [48 * F, nvPlead, "inout"], [51 * F, nvPlead, "linear"], [52 * F, nvHit2, "linear"], [54 * F, nvHit2, "linear"], [58 * F, nvStuck2, "settle"],
      [64 * F, nvRoll(22, 16, 8)], [70 * F, nvRoll(-8, 20, 0)], [75 * F, nvPush, "inout"], [80 * F, nvRoll(10, -14, -6), "in"], [86 * F, nvPush, "inout"], [91 * F, nvRoll(14, 10, 4), "in"], [99 * F, nvRoll(-14, 0, 0), "inout"],
      [100 * F, nvOff, "linear"], [102 * F, { ...nvOff, "Spine.r": [-24, -16, 10] }, "out"], [108 * F, nvSway, "inout"], [113 * F, nvSway2, "inout"], [120 * F, nvFall, "in"], [122 * F, nvBounce, "out"], [125 * F, nvFall, "in"], [138 * F, nvFall, "linear"]],
    path: [[0, 0, 0], [8 * F, 0, 0], [12 * F, -.16, .08, "out"], [16 * F, -.2, 0, "in"], [20 * F, -.18, 0], [27 * F, 0, 0, "inout"], [32 * F, 0, 0], [34 * F, 0, -.44, "out"], [52 * F, 0, -.44], [54 * F, 0, -.86, "out"], [138 * F, 0, -.86]],
    markers: { contact: [8 * F, 32 * F, 52 * F, 99 * F], ground: 120 * F }, chain: { out: 138 * F, in: 0 },
    note: "Beginnt benommen; path versenkt die Figur knietief, dann hüfttief im Boden." }
];

/** Stage-1 clips the stage-4 checks and sequences need in the same pack. */
export const SUPPORT = ["fightIdle", "punch", "cross", "hitLight", "hit"];

/** Category order of the gallery. */
export const CATEGORIES = ["Überarbeitet", "Spezialattacke", "Fatality"];

/** Test sequences, as in stage 2 and 3. */
export const SEQUENCES = [
  { id: "jabCrossUppercut", name: "Jab → Gerade → Aufwärtshaken", steps: ["punch", "cross", "uppercut"], reactions: ["hitLight", "hitLight", "hit"], blend: .07 },
  { id: "hookUppercut", name: "Haken → Aufwärtshaken", steps: ["hook", "uppercut"], reactions: ["hitLight", "hit"], blend: .07 }
];

/** Scenes for two figures: both clips run on one clock; metres at a figure height of 1.65 m. */
export const PAIRS = [
  { id: "nail", name: "Nägel mit Köpfen", attacker: "nailStrike", victim: "nailVictim", distance: .66, hipHeight: .83, holes: [32 * F, 52 * F], headOff: 99 * F, headCaught: 126 * F, hand: "R",
    contacts: [[8 * F, "R", "torso", "touch"], [32 * F, "both", "head", "over", true], [52 * F, "both", "head", "over", true], [99 * F, "both", "head", "over"]] }
];

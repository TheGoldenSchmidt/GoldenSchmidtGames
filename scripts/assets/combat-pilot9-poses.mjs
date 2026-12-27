/**
 * Combat animation pilot, stage 9 (docs/minigames/kampfanimationen-pilot.md): two fatalities of Golden Kombat for two
 * figures each. "Galgen" of the Schattenklan (gallowsStrike, gallowsVictim) and the new "Goldene Statue" of the Goldene
 * Garde (pourStrike, pourVictim). Same pose space, timing and rules as the older stages: +X the figure's left, +Y up,
 * +Z forward, degrees, hips in metres, every clip in place, times on 1/30 s frames; `path` moves the root.
 *
 * What is held in the hands follows the keys in SCENES: `pitch` turns the club or hammer in the plane of the fight
 * (0 forward, 90 up, 180 back, -90 down), `yaw` out of it, towards the figure's left. The gallows, the rope with the
 * swinging body, the gold and the parts that come off are drawn by src/three/finishers.ts from the same moments.
 */
import { GAME as GAME5, GUARD } from "./combat-pilot5-poses.mjs";
import { GAME as BEFORE } from "./combat-pilot8-poses.mjs";
import { DIZZY } from "./combat-pilot2-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
const BALL = .14;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });
const legL = (thigh, out, knee, foot = 0) => ({ ikL: 0, "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });
/** Both fists joined on one handle; the right one sits closer to its head. */
const grip = (swing, bend = 14, close = 104) => ({ ...L(swing - 6, bend + 8, close, 4), ...R(swing + 4, bend, close, 2) });
const open = side => ({ [`Fingers${side}.r`]: [0, 0, side === "L" ? 50 : -50], [`Thumb${side}.r`]: [0, 0, side === "L" ? -20 : 20] });
/** Keys of an older clip by their frames. */
const keysOf = (id, ...frames) => { const { keys } = GAME5.find(e => e.id === id); return frames.map(f => keys.find(k => Math.abs(k[0] - f * F) < 1e-6)); };

// ---- Schattenklan: Galgen -------------------------------------------------------------------------

// The winner. Both hands dig into the ground and drag the gallows up behind the opponent; one yank at the rope that
// only he feels and the victim hangs. He sinks into his shadow, comes up beside the victim with the club and beats it
// like a piñata: up, down, up, then he winds up with his whole body until it bursts.
const gaDig = { ...GUARD, "Hips.p": [0, -.3, .02], "Hips.r": [8, -4, 0], "Spine.r": [30, -2, 0], "Chest.r": [6, 0, 0], "Head.r": [-26, 6, 0], kneeOut: 28, ...rear(-.22, { heel: .05 }), ...L(46, 12, 70, 0), ...R(50, 12, 70, 0), ...open("L"), ...open("R") };
const gaClaw = { ...gaDig, "Hips.p": [0, -.34, .02], "Spine.r": [34, -2, 0], "Head.r": [-32, 6, 0], ...L(40, 24, 66, -6), ...R(44, 24, 66, -6), "FingersL.r": [0, 0, 14], "FingersR.r": [0, 0, -14] };
const gaDrag = { ...GUARD, "Hips.p": [0, -.17, -.02], "Hips.r": [2, -4, 0], "Spine.r": [6, 0, 0], "Chest.r": [0, 0, 0], "Head.r": [-10, 6, 0], kneeOut: 22, ...L(78, 62, 58, -10), ...R(82, 62, 58, -10), "FingersL.r": [0, 0, 14], "FingersR.r": [0, 0, -14] };
const gaRaise = { ...GUARD, "Hips.p": [0, -.05, -.03], "Hips.r": [-3, -4, 0], "Spine.r": [-9, 0, 0], "Chest.r": [-6, 0, 0], "Head.r": [-8, 6, 0], kneeOut: 12, ...lead(.185, { heel: .03 }), ...L(146, 40, 52, -14), ...R(150, 40, 52, -14), "FingersL.r": [0, 0, 20], "FingersR.r": [0, 0, -20] };
const gaClose = { ...gaRaise, "Hips.p": [0, -.07, 0], "Hips.r": [0, -10, 0], "Spine.r": [-4, -6, 0], "Head.r": [-4, 16, 0], ...L(66, 70, 74, 10), ...R(142, 30, 72, 8) };
const gaPull = { ...GUARD, "Hips.p": [0, -.3, -.05], "Hips.r": [6, -22, 0], "Spine.r": [22, -18, 6], "Chest.r": [4, -6, 0], "Head.r": [-22, 40, -4], kneeOut: 26, ...rear(-.22, { heel: .02 }), ...L(70, 50, 76, 6), ...R(-6, 104, 76, 10) };
const gaHoldRope = { ...gaPull, "Hips.p": [0, -.24, -.05], "Spine.r": [16, -18, 5], "Head.r": [-24, 40, -4], ...R(-2, 98, 74, 12) };
const gaGaze = { ...GUARD, "Hips.p": [-.01, -.045, -.02], "Hips.r": [0, -8, 0], "Spine.r": [-6, -4, 0], "Chest.r": [-4, 0, 0], "Head.r": [-12, 10, 12], kneeOut: 10, ...L(8, 26, 72, 6), ...R(4, 30, 72, 6) };
const gaSink = { ...gaGaze, "Hips.p": [0, -.12, 0], "Head.r": [4, 10, 0], ...L(16, 14, 60, 0), ...R(14, 14, 60, 0) };
// Up again: the club comes out of the shadow over the shoulder.
const gaRise = { ...GUARD, "Hips.p": [0, -.14, -.02], "Hips.r": [2, -14, 0], "Spine.r": [6, -10, 0], "Head.r": [-8, 24, 0], ...L(20, 40, 70, 8), ...R(58, 128, 60, 6) };
const gaShoulder = { ...GUARD, "Hips.p": [-.01, -.06, -.02], "Hips.r": [0, -14, 0], "Spine.r": [-6, -6, 0], "Chest.r": [-3, 0, 0], "Head.r": [-16, 22, 8], kneeOut: 12, ...L(-14, 96, 50, 34), ...R(62, 132, 62, 6) };
const gaPoke = { ...GUARD, "Hips.p": [.02, -.14, .05], "Hips.r": [4, 8, 0], "Spine.r": [8, 8, 0], "Chest.r": [2, 2, 0], "Head.r": [-16, -8, 4], kneeOut: 16, ...L(-10, 84, 52, 30), ...R(74, 30, 78, 4) };
// Blow from below: the rear arm hangs back with the trunk turned away, the hip drives, the club sweeps up into the body.
const gaLow = { ...GUARD, "Hips.p": [-.04, -.24, -.08], "Hips.r": [6, -30, 4], "Spine.r": [16, -26, 6], "Chest.r": [4, -10, 0], "Head.r": [-18, 58, -6], kneeOut: 26, ...rear(-.24, { yaw: -34 }), ...L(74, 44, 80, 16), ...R(-58, 14, 70, 0) };
const gaLowIn = { ...GUARD, "Hips.p": [.01, -.2, .02], "Hips.r": [4, -4, 0], "Spine.r": [14, -2, 0], "Chest.r": [3, 0, 0], "Head.r": [-16, 8, 0], kneeOut: 20, ...rear(-.2, { heel: .06, yaw: -4 }), ...L(34, 82, 74, 18), ...R(22, 8, 80, 0) };
const gaUp = { ...GUARD, "Hips.p": [.04, -.12, .09], "Hips.r": [0, 22, 0], "Spine.r": [2, 18, -4], "Chest.r": [0, 8, 0], "Head.r": [-14, -36, 0], kneeOut: 16, ...rear(-.2, { heel: .09, yaw: 10 }), ...L(-4, 92, 64, 24), ...R(84, 10, 86, -6) };
const gaUpEnd = { ...gaUp, "Hips.p": [.05, -.05, .1], "Hips.r": [-3, 34, 0], "Spine.r": [-8, 24, -6], "Chest.r": [-4, 10, 0], "Head.r": [-12, -50, 4], ...lead(.185, { heel: .03 }), ...rear(-.18, { heel: .11, yaw: 16 }), ...L(-22, 88, 60, 24), ...R(152, 26, 84, -8) };
// Blow from above: the arm is already up, the weight falls into it.
const gaHigh = { ...GUARD, "Hips.p": [-.02, -.05, -.06], "Hips.r": [-4, -10, 0], "Spine.r": [-14, -14, 4], "Chest.r": [-7, -6, 0], "Head.r": [2, 30, 0], kneeOut: 14, ...lead(.2, { up: .05, pitch: -8 }), ...rear(-.22, { heel: .03 }), ...L(84, 40, 78, 10), ...R(196, 46, 80, 8) };
const gaChop = { ...GUARD, "Hips.p": [.03, -.19, .1], "Hips.r": [6, 16, 0], "Spine.r": [20, 14, -4], "Chest.r": [4, 6, 0], "Head.r": [-22, -26, 0], kneeOut: 22, ...lead(.22), ...rear(-.2, { heel: .09, yaw: 6 }), ...L(-10, 86, 62, 28), ...R(96, 8, 88, -8) };
const gaChopEnd = { ...gaChop, "Hips.p": [.03, -.3, .1], "Hips.r": [8, 24, 0], "Spine.r": [32, 20, -6], "Head.r": [-34, -36, 0], kneeOut: 28, ...R(34, 16, 92, -26) };
// The last one: both hands, the whole body bent back like a bow, the lead knee pulled up; then everything falls forward.
const gaGrip = { ...GUARD, "Hips.p": [0, -.14, -.04], "Hips.r": [2, -10, 0], "Spine.r": [8, -8, 0], "Head.r": [-20, 18, 0], kneeOut: 18, ...grip(48, 40, 100) };
const gaGather = { ...GUARD, "Hips.p": [-.02, -.2, -.1], "Hips.r": [4, -24, 2], "Spine.r": [12, -20, 4], "Chest.r": [2, -8, 0], "Head.r": [-20, 46, -4], kneeOut: 24, ...rear(-.26, { yaw: -34 }), ...grip(40, 60, 96) };
const gaBow = { ...GUARD, "Hips.p": [-.02, -.02, -.12], "Hips.r": [-10, -12, 0], "Spine.r": [-20, -10, 2], "Chest.r": [-12, -4, 0], "Head.r": [14, 22, 0], kneeOut: 14, ...lead(.16, { up: .2, pitch: 16 }), ...rear(-.24, { heel: .02, yaw: -30 }), ...grip(208, 54, 98) };
const gaBowHang = { ...gaBow, "Hips.p": [-.02, .0, -.13], "Hips.r": [-12, -14, 0], "Spine.r": [-24, -12, 2], "Chest.r": [-14, -5, 0], "Head.r": [18, 24, 0], ...lead(.16, { up: .25, pitch: 20 }), ...grip(216, 60, 98) };
const gaFall = { ...GUARD, "Hips.p": [.01, -.06, .02], "Hips.r": [-2, 0, 0], "Spine.r": [-6, 0, 0], "Chest.r": [-6, 0, 0], "Head.r": [4, 4, 0], kneeOut: 16, ...lead(.24, { up: .08, pitch: 4 }), ...rear(-.2, { heel: .07 }), ...grip(166, 22, 104) };
const gaBurst = { ...GUARD, "Hips.p": [.03, -.19, .14], "Hips.r": [6, 10, 0], "Spine.r": [18, 8, 0], "Chest.r": [6, 2, 0], "Head.r": [-22, -16, 0], kneeOut: 22, ...lead(.3), ...rear(-.24, { heel: .11, yaw: 4 }), ...grip(100, 6, 108) };
const gaThrough = { ...gaBurst, "Hips.p": [.03, -.36, .16], "Hips.r": [10, 16, 0], "Spine.r": [38, 12, -2], "Chest.r": [8, 4, 0], "Head.r": [-40, -24, 0], kneeOut: 32, ...grip(30, 10, 106) };
const gaRain = { ...gaThrough, "Hips.p": [.02, -.33, .15], "Spine.r": [32, 10, -2], "Head.r": [-46, -20, 6] };
// Towards the audience, the club on the shoulder, the free hand on the hip.
const stance = { ...lead(.185, { yaw: -34 }), ...rear(-.2, { yaw: -46 }) };
const gaTurn = { ...GUARD, ...stance, "Hips.p": [0, -.13, .04], "Hips.r": [0, -40, 0], "Spine.r": [8, -10, 0], "Head.r": [-16, 26, 0], kneeOut: 14, ...L(20, 60, 60, 14), ...R(50, 70, 78, 6) };
const gaPose = { ...GUARD, ...stance, "Hips.p": [0, -.05, 0], "Hips.r": [0, -72, 0], "Spine.r": [-8, -6, 3], "Chest.r": [-5, -2, 2], "Head.r": [-10, -6, 10], kneeOut: 10, ...L(-10, 100, 44, 42), ...R(60, 134, 60, 0) };
const gaPoseEnd = { ...gaPose, "Hips.p": [0, -.06, 0], "Spine.r": [-6, -6, 3], "Head.r": [-6, -8, 12] };

// The victim. Dizzy, then the rope: hands at the throat, legs kicking for a floor that is gone. Every blow takes
// something out of it until it only hangs there.
const gvSway = { ...DIZZY, "Hips.p": [.01, -.11, -.05], "Spine.r": [12, -4, -4], "Head.r": [12, 10, -10], ...L(26, 68, 74, 4), ...R(22, 76, 76, 8) };
const gvNotice = { ...DIZZY, "Hips.p": [0, -.09, -.03], "Hips.r": [0, 10, 0], "Spine.r": [4, 22, 0], "Chest.r": [0, 10, 0], "Head.r": [-22, 46, -4], kneeOut: 18, ...L(30, 58, 66, 0), ...R(26, 62, 68, 0) };
const throat = (l = 0, r = 0) => ({ ...L(74 + l, 136, 66, 14), ...R(74 + r, 136, 66, 14), "FingersL.r": [0, 0, 10], "FingersR.r": [0, 0, -10] });
const gvCaught = { ...DIZZY, "Hips.p": [0, -.04, -.02], "Hips.r": [-2, 0, 0], "Spine.r": [-6, 0, 0], "Chest.r": [-4, 0, 0], "Head.r": [-20, 0, 8], kneeOut: 12, ...lead(.12, { heel: .05 }), ...rear(-.12, { heel: .05 }), ...throat() };
const hang = { ...GUARD, "Hips.p": [0, 0, 0], "Hips.r": [0, 0, 0], "Spine.r": [-4, 0, 0], "Chest.r": [-3, 0, 0], "Head.r": [-12, 0, 14], ...throat() };
const gvHoist = { ...hang, "Hips.r": [-4, 0, 0], "Spine.r": [-10, 0, 0], ...legL(6, 6, 16, 34), ...legR(-4, 6, 12, 34) };
const gvKick = (l, r, twist = 0, arms = 0) => ({ ...hang, "Hips.r": [0, twist, 0], "Spine.r": [-2, -twist * .7, twist * .3], "Head.r": [-12, 0, 14 - twist * .5], ...legL(l, 8, Math.max(8, 78 - l * .55), 26), ...legR(r, 8, Math.max(8, 78 - r * .55), 26), ...throat(arms, -arms) });
const gvBeg = { ...hang, "Spine.r": [-2, 0, 0], "Head.r": [-6, 0, 12], ...legL(38, 6, 74, 20), ...legR(30, 6, 66, 20), ...L(86, 30, 62, 10), ...R(78, 132, 66, 14), ...open("L") };
const gvFold = { ...hang, "Hips.r": [-22, 6, 0], "Spine.r": [34, 0, -6], "Chest.r": [14, 0, 0], "Head.r": [20, 0, 16], ...legL(76, 8, 40, 20), ...legR(64, 8, 34, 20), ...L(78, 18, 60, -6), ...R(72, 20, 60, -6), ...open("L"), ...open("R") };
const gvGasp = { ...hang, "Hips.r": [-4, 8, 0], "Spine.r": [8, 0, -4], "Head.r": [2, 0, 18], ...legL(26, 6, 44, 26), ...legR(14, 6, 36, 26), ...L(56, 118, 64, 16), ...R(62, 120, 64, 16) };
const gvArch = { ...hang, "Hips.r": [14, -8, 0], "Spine.r": [-26, 0, 8], "Chest.r": [-12, 0, 0], "Head.r": [-24, 0, -8], ...legL(-26, 8, 46, 34), ...legR(-34, 8, 40, 34), ...L(-24, 30, 50, -10), ...R(-30, 34, 48, -10), ...open("L"), ...open("R") };
const gvLimp = { ...hang, "Hips.r": [-9, -4, 0], "Spine.r": [10, 0, 5], "Chest.r": [5, 0, 0], "Head.r": [26, 0, 24], ...legL(6, 3, 16, 36), ...legR(2, 3, 12, 36), ...L(8, 12, 80, 2), ...R(6, 12, 80, 2), ...open("L"), ...open("R") };
const gvThird = { ...gvLimp, "Hips.r": [-18, 8, 0], "Spine.r": [30, 0, -8], "Chest.r": [12, 0, 0], "Head.r": [34, 0, 20], ...legL(58, 6, 30, 30), ...legR(50, 6, 26, 30), ...L(58, 14, 66, -4), ...R(52, 16, 66, -4) };
const gvLast = { ...gvLimp, "Spine.r": [12, 0, 6], "Head.r": [30, 0, 26], ...legL(4, 3, 12, 38), ...legR(6, 3, 14, 38) };

// ---- Goldene Garde: Goldene Statue ---------------------------------------------------------------

// The winner. The gut punch of "Nägel mit Köpfen" brings the opponent to the knees. A crucible of molten gold comes
// into both hands, goes up over the head and is emptied over the face. When the scream has set, he takes the hammer:
// the first swing knocks off the arms, the second one goes through the statue. The head rolls to his boot.
const psOffer = { ...GUARD, "Hips.p": [0, -.13, -.03], "Hips.r": [0, 0, 0], "Spine.r": [4, 0, 0], "Chest.r": [0, 0, 0], "Head.r": [10, 0, 0], kneeOut: 16, ...L(52, 68, 74, 0), ...R(52, 68, 74, 0), ...open("L"), ...open("R") };
const psWeigh = { ...psOffer, "Hips.p": [0, -.18, -.03], "Spine.r": [8, 0, 0], "Head.r": [12, 0, 0], kneeOut: 20, ...L(44, 70, 74, 0), ...R(44, 70, 74, 0) };
const psLift = { ...psOffer, "Hips.p": [0, -.07, .0], "Spine.r": [-6, 0, 0], "Chest.r": [-4, 0, 0], "Head.r": [6, 0, 0], ...L(124, 62, 76, -4), ...R(124, 62, 76, -4) };
const psAbove = { ...psOffer, "Hips.p": [0, -.02, .05], "Hips.r": [2, 0, 0], "Spine.r": [-2, 0, 0], "Chest.r": [-3, 0, 0], "Head.r": [22, 0, 0], kneeOut: 12, ...lead(.185), ...rear(-.2, { heel: .05, yaw: -12 }), ...L(138, 26, 78, -4), ...R(138, 26, 78, -4) };
const psPour = { ...psAbove, "Hips.p": [0, -.03, .07], "Spine.r": [4, 0, 0], "Head.r": [24, 0, 0], ...L(132, 20, 78, -4), ...R(132, 20, 78, -4) };
const psPourOn = { ...psPour, "Hips.p": [.01, -.05, .08], "Spine.r": [8, 0, 2], "Head.r": [22, 0, 6], ...L(128, 22, 78, -4), ...R(128, 22, 78, -4) };
const psShake = { ...psPour, "Hips.p": [0, -.02, .06], "Spine.r": [2, 0, -1], ...L(135, 24, 78, -4), ...R(135, 24, 78, -4) };
const psToss = { ...GUARD, "Hips.p": [-.02, -.1, -.04], "Hips.r": [0, -16, 0], "Spine.r": [0, -14, 0], "Chest.r": [0, -4, 0], "Head.r": [10, 32, 0], kneeOut: 14, ...L(60, 50, 74, 10), ...R(30, 40, 50, -20), ...open("R") };
const psAdmire = { ...GUARD, "Hips.p": [-.01, -.05, -.02], "Hips.r": [0, -8, 0], "Spine.r": [-5, -4, 0], "Chest.r": [-3, 0, 0], "Head.r": [18, 12, 10], kneeOut: 12, ...L(-12, 98, 46, 40), ...R(56, 112, 78, 18) };
const psCall = { ...GUARD, "Hips.p": [0, -.09, -.02], "Hips.r": [0, -12, 0], "Spine.r": [2, -8, 0], "Head.r": [10, 20, 0], kneeOut: 14, ...grip(58, 40, 100) };
// First swing: low past the rear hip, then flat and rising through the raised arms.
const psDraw = { ...GUARD, "Hips.p": [-.04, -.2, -.1], "Hips.r": [4, -34, 3], "Spine.r": [12, -34, 6], "Chest.r": [3, -14, 0], "Head.r": [0, 72, -4], kneeOut: 24, ...rear(-.24, { yaw: -40 }), ...L(38, 26, 110, 50), ...R(-20, 50, 84, 24) };
const psDrawEnd = { ...psDraw, "Hips.p": [-.05, -.22, -.12], "Hips.r": [4, -40, 3], "Spine.r": [12, -40, 6], "Head.r": [0, 80, -4], ...R(-30, 52, 84, 22) };
const psSwing = { ...GUARD, "Hips.p": [.03, -.14, .09], "Hips.r": [2, 14, 0], "Spine.r": [8, 10, 0], "Chest.r": [2, 4, 0], "Head.r": [4, -16, 0], kneeOut: 18, ...rear(-.2, { heel: .08, yaw: 6 }), ...grip(82, 8, 104) };
const psOver = { ...GUARD, "Hips.p": [.05, -.04, .09], "Hips.r": [-3, 40, 0], "Spine.r": [-8, 26, -4], "Chest.r": [-4, 10, 0], "Head.r": [6, -58, 0], kneeOut: 14, ...rear(-.18, { heel: .11, yaw: 18 }), ...grip(150, 34, 100) };
// Second swing: up on the toes with the hammer far behind the head, then down with the knees.
const psHeave = { ...GUARD, "Hips.p": [0, -.1, -.03], "Hips.r": [-2, 6, 0], "Spine.r": [-6, 4, 0], "Chest.r": [-5, 0, 0], "Head.r": [14, -6, 0], kneeOut: 18, ...grip(172, 46, 98) };
const psTop = { ...GUARD, "Hips.p": [0, .03, -.05], "Hips.r": [-8, 0, 0], "Spine.r": [-18, 0, 0], "Chest.r": [-11, 0, 0], "Head.r": [26, 0, 0], kneeOut: 12, ...lead(.185, { heel: .09 }), ...rear(-.2, { heel: .11, yaw: -8 }), ...grip(210, 56, 98) };
const psTopHang = { ...psTop, "Hips.p": [0, .04, -.06], "Spine.r": [-22, 0, 0], "Chest.r": [-13, 0, 0], "Head.r": [30, 0, 0], ...grip(217, 62, 98) };
const psDown = { ...GUARD, "Hips.p": [0, -.04, .04], "Hips.r": [0, 0, 0], "Spine.r": [-4, 0, 0], "Chest.r": [-5, 0, 0], "Head.r": [16, 0, 0], kneeOut: 16, ...lead(.185, { heel: .03 }), ...rear(-.2, { heel: .08, yaw: -8 }), ...grip(158, 18, 104) };
const psSmash = { ...GUARD, "Hips.p": [0, -.3, .06], "Hips.r": [8, 0, 0], "Spine.r": [30, 0, 0], "Chest.r": [8, 0, 0], "Head.r": [-12, 0, 0], kneeOut: 34, ...rear(-.24, { heel: .08, yaw: -8 }), ...grip(78, 8, 106) };
const psBuried = { ...psSmash, "Hips.p": [0, -.42, .04], "Hips.r": [10, 0, 0], "Spine.r": [38, 0, 0], "Head.r": [-20, 0, 0], kneeOut: 40, ...grip(64, 12, 106) };
const psRest = { ...psBuried, "Hips.p": [0, -.39, .03], "Spine.r": [34, 0, 0], "Head.r": [-24, 0, 0] };
// The boot: knee up to the chest, a look down, then the heel.
const psUp = { ...GUARD, "Hips.p": [.0, -.1, -.03], "Hips.r": [0, -6, 0], "Spine.r": [8, -4, 0], "Head.r": [20, 8, 0], kneeOut: 14, ...L(20, 60, 60, 16), ...R(20, 30, 66, 4) };
const psKnee = { ...GUARD, "Hips.p": [.03, -.03, -.05], "Hips.r": [-6, 0, 0], "Spine.r": [6, 0, 0], "Chest.r": [2, 0, 0], "Head.r": [24, 0, 0], ...lead(.05, { x: .02, yaw: 10 }), ...legR(98, 4, 96, 10), ...L(30, 70, 46, 6), ...R(18, 34, 58, -6), kneeOut: 8 };
const psStomp = { ...GUARD, "Hips.p": [.02, -.15, .06], "Hips.r": [4, 4, 0], "Spine.r": [18, 0, 0], "Chest.r": [4, 0, 0], "Head.r": [10, 0, 0], kneeOut: 16, ...lead(-.02, { x: .04 }), ...rear(.26, { x: -.0, up: .03, pitch: 0, yaw: -4 }), ...L(-8, 60, 46, 6), ...R(14, 30, 56, -4) };
const psGrind = { ...psStomp, "Hips.p": [.02, -.17, .07], "Hips.r": [4, -4, 0], "Spine.r": [20, -2, 0], ...rear(.26, { x: 0, up: .01, pitch: 0, yaw: -14 }) };
const psStance = { ...lead(.185, { yaw: -34 }), ...rear(-.2, { yaw: -46 }) };
const psTurn = { ...GUARD, ...psStance, "Hips.p": [0, -.12, .02], "Hips.r": [0, -46, 0], "Spine.r": [4, -8, 0], "Head.r": [2, 22, 0], kneeOut: 14, ...L(16, 56, 60, 12), ...R(46, 80, 76, 6) };
const psPose = { ...GUARD, ...psStance, "Hips.p": [0, -.04, 0], "Hips.r": [0, -72, 0], "Spine.r": [-8, -6, 2], "Chest.r": [-6, -2, 1], "Head.r": [-12, -4, 0], kneeOut: 10, ...L(-10, 100, 44, 42), ...R(60, 134, 60, 0) };
const psPoseEnd = { ...psPose, "Hips.p": [0, -.05, 0], "Spine.r": [-6, -6, 2], "Head.r": [-8, -6, 4] };

// The victim: folds over the fist, drops to the knees and gets the gold into the open face. The arms go up against it,
// the back bends, and in that scream it sets.
const kneel = (lean = 0, thighs = 0) => ({ "Hips.p": [0, -.4, 0], "Hips.r": [lean, 0, 0], ...legL(thighs + lean, 7, 92 + thighs, 34), ...legR(thighs + lean, 7, 92 + thighs, 34) });
const pvDrop = { ...GUARD, ...kneel(14, 6), "Hips.p": [0, -.36, 0], "Spine.r": [30, 0, -4], "Chest.r": [8, 0, 0], "Head.r": [26, 4, -8], ...L(46, 40, 62, -4), ...R(42, 44, 62, -4) };
const pvSag = { ...GUARD, ...kneel(8, 10), "Spine.r": [26, 0, 5], "Chest.r": [8, 0, 0], "Head.r": [30, 0, 10], ...L(16, 26, 78, 4), ...R(14, 28, 78, 4), ...open("L"), ...open("R") };
const pvLook = { ...GUARD, ...kneel(0, 4), "Spine.r": [2, 0, 0], "Chest.r": [-2, 0, 0], "Head.r": [-40, 0, 0], ...L(20, 40, 72, 6), ...R(18, 42, 72, 6), ...open("L"), ...open("R") };
const pvPlea = { ...pvLook, "Spine.r": [-6, 0, 0], "Head.r": [-44, 0, 4], ...L(92, 70, 56, 0), ...R(88, 74, 56, 0) };
const pvHit = { ...GUARD, ...kneel(-4, 4), "Spine.r": [-14, 0, 0], "Chest.r": [-10, 0, 0], "Head.r": [-34, 0, 0], ...L(112, 96, 52, -4), ...R(108, 100, 52, -4), ...open("L"), ...open("R") };
const writhe = (twist, l, r, back = 0) => ({ ...GUARD, ...kneel(-6, 4), "Hips.r": [-6 - back * .3, twist * .3, 0], "Spine.r": [-8 - back, twist, twist * .4], "Chest.r": [-6, twist * .4, 0], "Head.r": [-32, -twist, twist * .6], ...L(l - 26, 84, 50, -8), ...R(r - 26, 84, 50, -8), ...open("L"), ...open("R") });
/** Set: kneeling, bent back, both claws against the sky. */
const pvStatue = { ...GUARD, ...kneel(-8, 4), "Spine.r": [-13, 8, 4], "Chest.r": [-8, 2, 0], "Head.r": [-40, -6, 8], ...L(126, 44, 60, -16), ...R(92, 78, 56, -18), "FingersL.r": [0, 0, 26], "FingersR.r": [0, 0, -26] };
const nearly = (u, pose) => Object.fromEntries(Object.entries(pvStatue).map(([k, v]) => [k, Array.isArray(v) ? v.map((x, i) => x + ((pose[k]?.[i] ?? x) - x) * u) : v]));

// ---- Catalogue ----------------------------------------------------------------------------------

const at = list => list.map(([f, ...rest]) => [f * F, ...rest]);
export const STAGE9 = [
  { id: "gallowsStrike", name: "Galgen, Sieger", category: "Fatality", status: "neu", old: null, start: "GUARD", end: "TROPHY",
    keys: at([[0, GUARD], [6, gaDig, "inout"], [9, gaClaw, "out"], [17, gaDrag, "in"], [25, gaRaise, "out"], [32, gaClose, "inout"], [35, gaClose, "linear"], [39, gaPull, "strike"], [46, gaHoldRope, "inout"], [53, gaGaze, "inout"], [58, gaSink, "in"], [66, gaSink, "linear"],
      [73, gaRise, "inout"], [78, gaShoulder, "out"], [83, gaPoke, "in"], [85, gaShoulder, "out"], [88, gaPoke, "in"], [91, gaShoulder, "inout"], [97, gaLow, "inout"], [99, gaLowIn, "in"], [101, gaUp, "linear"], [104, gaUpEnd, "out"], [110, gaHigh, "inout"], [115, gaHigh, "linear"], [118, gaChop, "strike"], [121, gaChopEnd, "out"],
      [129, gaLow, "inout"], [131, gaLowIn, "in"], [133, gaUp, "linear"], [136, gaUpEnd, "out"], [145, gaGrip, "inout"], [152, gaGather, "inout"], [161, gaBow, "inout"], [167, gaBowHang, "out"], [169, gaFall, "in"], [171, gaBurst, "linear"], [174, gaThrough, "out"],
      [184, gaRain, "inout"], [193, gaTurn, "inout"], [202, gaPose, "inout"], [214, gaPoseEnd, "inout"]]),
    path: at([[0, 0, 0], [57, 0, 0], [63, 0, -2.1, "in"], [64, 1.62, -2.1, "linear"], [73, 1.62, 0, "out"], [91, 1.62, 0], [101, 1.70, 0, "inout"], [110, 1.62, 0, "inout"], [118, 1.70, 0, "in"], [129, 1.62, 0, "inout"], [133, 1.70, 0, "in"], [145, 1.60, 0, "inout"], [161, 1.46, 0, "inout"], [167, 1.44, 0], [171, 1.66, 0, "in"], [214, 1.62, 0, "inout"]]),
    markers: { anticipation: 9 * F, contact: [36, 101, 118, 133, 171].map(f => f * F), recovery: 184 * F }, chain: { out: 214 * F, in: 0 },
    note: "Zu zweit mit gallowsVictim: zieht den Galgen aus dem Boden, versinkt im eigenen Schatten, steigt mit der Keule neben dem Gehängten auf und schlägt viermal zu." },
  { id: "gallowsVictim", name: "Galgen, Verlierer", category: "Fatality", status: "neu", old: null, start: "DIZZY", end: "HANGED",
    keys: at([[0, DIZZY], [12, gvSway, "inout"], [20, gvSway, "inout"], [27, gvNotice, "inout"], [33, gvNotice, "linear"], [36, gvCaught, "in"], [38, gvCaught, "linear"], [43, gvHoist, "in"], [48, gvKick(52, -6, 8), "inout"], [53, gvKick(-4, 58, -8, 6), "inout"], [58, gvKick(60, 0, 10, -6), "inout"], [63, gvKick(2, 54, -8, 6), "inout"], [69, gvKick(44, 8, 6), "inout"],
      [75, gvKick(14, 34, -4), "inout"], [82, gvBeg, "inout"], [86, gvKick(40, 18, 6), "inout"], [90, gvBeg, "inout"], [95, gvKick(12, 44, -8), "inout"], [101, gvKick(24, 34, 0), "in"], [102, gvFold, "linear"], [106, gvFold, "out"], [114, gvGasp, "inout"], [118, gvGasp, "linear"], [119, gvArch, "linear"], [123, gvArch, "out"], [129, gvLimp, "inout"], [133, gvLimp, "linear"],
      [134, gvThird, "linear"], [138, gvThird, "out"], [146, gvLimp, "inout"], [158, gvLast, "inout"], [171, gvLimp, "inout"], [214, gvLimp, "linear"]]),
    path: at([[0, 0, 0], [38, 0, 0], [44, 0, .56, "out"], [49, 0, .40, "inout"], [53, 0, .45, "inout"], [214, 0, .45]]),
    markers: { contact: [36, 101, 118, 133, 171].map(f => f * F), pull: 38 * F }, chain: { out: 214 * F, in: 0 },
    note: "Beginnt benommen; die Schlinge zieht ihn hoch, danach schwingt er am Seil (src/three/finishers.ts)." },
  { id: "pourStrike", name: "Goldene Statue, Sieger", category: "Fatality", status: "neu", old: null, start: "GUARD", end: "TROPHY",
    keys: [...keysOf("nailStrike", 0, 5, 8, 11), ...at([[19, psOffer, "inout"], [27, psWeigh, "inout"], [33, psLift, "in"], [38, psAbove, "out"], [44, psPour, "inout"], [54, psPourOn, "inout"], [60, psShake, "inout"], [66, psPourOn, "inout"], [72, psShake, "inout"], [78, psToss, "in"], [84, psAdmire, "out"], [94, psAdmire, "inout"], [101, psCall, "inout"],
      [108, psDraw, "inout"], [113, psDrawEnd, "out"], [116, psSwing, "strike"], [119, psOver, "out"], [127, psHeave, "inout"], [133, psTop, "inout"], [138, psTopHang, "out"], [140, psDown, "in"], [142, psSmash, "linear"], [145, psBuried, "out"], [153, psRest, "inout"],
      [161, psUp, "inout"], [168, psKnee, "inout"], [172, psKnee, "linear"], [175, psStomp, "strike"], [179, psGrind, "out"], [184, { ...psStomp, "Hips.r": [4, 6, 0] }, "inout"], [192, psTurn, "inout"], [201, psPose, "inout"], [213, psPoseEnd, "inout"]])],
    path: at([[0, -.52, 0], [2, -.52, 0], [8, -.18, 0, "inout"], [14, -.18, 0], [22, -.36, 0, "inout"], [32, -.30, 0, "inout"], [40, -.06, 0, "inout"], [74, -.06, 0], [84, -.44, 0, "inout"], [100, -.50, 0, "inout"], [113, -.52, 0], [116, -.38, 0, "in"], [128, -.40, 0, "inout"], [138, -.42, 0], [142, -.30, 0, "in"], [153, -.30, 0], [161, -.52, 0, "inout"], [213, -.50, 0]]),
    markers: { contact: [8, 44, 116, 142, 175].map(f => f * F), peak: 138 * F, recovery: 184 * F }, chain: { out: 213 * F, in: 0 },
    note: "Zu zweit mit pourVictim: Schlag in den Magen, flüssiges Gold über den Kopf, zwei Hammerschläge, der Kopf zerplatzt unter dem Stiefel." },
  { id: "pourVictim", name: "Goldene Statue, Verlierer", category: "Fatality", status: "neu", old: null, start: "DIZZY", end: "STATUE", ground: true,
    keys: [...keysOf("nailVictim", 0, 6, 8, 10, 12), ...at([[17, pvDrop, "in"], [20, pvSag, "out"], [28, pvSag, "inout"], [35, pvLook, "inout"], [41, pvPlea, "inout"], [44, pvPlea, "linear"], [46, pvHit, "out"], [50, writhe(18, 96, 128), "inout"], [54, writhe(-20, 134, 92, 6), "inout"], [58, writhe(16, 104, 138, 8), "inout"],
      [63, nearly(.55, writhe(-20, 134, 92, 6)), "inout"], [68, nearly(.4, writhe(18, 96, 128)), "inout"], [74, nearly(.2, writhe(-20, 134, 92)), "inout"], [82, pvStatue, "out"], [213, pvStatue, "linear"]])],
    path: at([[0, 0, 0], [8, 0, 0], [12, -.16, .06, "out"], [17, -.2, 0, "in"], [213, -.2, 0]]),
    markers: { contact: [8, 44, 116, 142, 175].map(f => f * F), knee: 17 * F, stable: 82 * F }, chain: { out: 213 * F, in: 0 },
    note: "Fällt auf die Knie, reißt die Arme gegen das Gold hoch und erstarrt im Schrei." }
];
export const SUPPORT = ["fightIdle"];
export const CATEGORIES = ["Fatality"];
export const SEQUENCES = [];
/** Everything the fight packs of the games hold: the set up to stage 8, then these. */
export const GAME = [...BEFORE, ...STAGE9];

/**
 * Both scenes on one clock, frames of 1/30 s; metres at a figure height of 1.65 m. `cuts`: which parts of the loser come
 * off when, `rest` is everything that is left. `weapon`: when it is in the hand and how it is turned.
 */
export const SCENES = [
  { id: "gallows", name: "Galgen", attacker: "gallowsStrike", victim: "gallowsVictim", distance: 2.6, contacts: [],
    moments: { rise: 9, stand: 30, noose: 36, hoist: 38, sink: 57, emerge: 64, club: 66, burst: 171, end: 214 }, blows: [101, 118, 133, 171],
    cuts: [{ at: 118, parts: ["shinR"] }, { at: 133, parts: ["forearmL"] }, { at: 171, parts: ["rest"] }],
    // The body at the rope: degrees away from the winner; "out" are turning points, the others are passed at speed.
    swing: [[43, 0, "out"], [53, 5, "out"], [63, -4, "out"], [73, 4, "out"], [84, -3, "out"], [94, 2, "out"], [101, 0, "out"], [109, 27, "out"], [118, 0], [125, 33, "out"], [133, 0], [142, 40, "out"], [154, -15, "out"], [164, 9, "out"], [171, 0], [178, 46, "out"], [188, -31, "out"], [198, 20, "out"], [207, -11, "out"], [214, 5, "out"]],
    weapon: { both: [[145, 193]], from: 66, to: 999, keys: [[66, 150, 0], [78, 142, 0], [83, 8, 0], [85, 40, 0], [88, 8, 0], [91, 130, 0], [97, 215, 0], [99, 290, 0], [101, 372, 0], [104, 470, 0], [110, 545, 0], [115, 550, 0], [118, 372, 0], [121, 300, 0], [129, 215, 0], [131, 290, 0], [133, 372, 0], [136, 470, 0], [145, 420, 0], [152, 440, 0], [161, 545, 0], [167, 565, 0], [169, 470, 0], [171, 368, 0], [174, 300, 0], [184, 310, 0], [193, 420, 0], [202, 502, 0], [214, 502, 0]] } },
  { id: "goldPour", name: "Goldene Statue", attacker: "pourStrike", victim: "pourVictim", distance: .66, contacts: [[8 * F, "R", "torso", "touch"]],
    moments: { knees: 17, forge: 20, tilt: 40, pour: 44, empty: 74, toss: 78, still: 82, crack: 88, call: 95, burst: 142, stomp: 175, end: 213 }, blows: [116, 142, 175],
    cuts: [{ at: 116, parts: ["forearmL", "forearmR"] }, { at: 142, parts: ["rest"] }],
    weapon: { both: [[95, 162]], from: 97, to: 999, keys: [[97, 90, 0], [101, 84, 0], [108, 205, 0], [113, 212, 0], [116, 375, 0], [119, 470, 0], [127, 520, 0], [133, 560, 0], [138, 575, 0], [140, 470, 0], [142, 350, 0], [145, 338, 0], [153, 340, 0], [161, 440, 0], [168, 500, 0], [213, 502, 0]] } }
];

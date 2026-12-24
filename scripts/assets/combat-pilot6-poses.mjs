/**
 * Combat animation pilot, stage 6 (docs/minigames/kampfanimationen-pilot.md): the six specials of
 * Golden Kombat that still borrow a clip, and the dash and evade step of the double tap. Same pose space, timing and rules as the older stages:
 * +X the figure's left, +Y up, +Z forward, degrees, hips in metres, orthodox stance, every clip in
 * place, times on 1/30 s frames. Every ground clip starts and ends in the guard of stage 5.
 *
 * `contact` is the moment the rules act (shared/matches/goldenKombat.ts, read only): the projectile
 * leaves, the statue or the warning ring appears, or the blow starts to hit. The two air specials
 * end in a pose the game holds until the landing: DIVE and KICKFALL.
 */
import { AIR } from "./combat-pilot-poses.mjs";
import { GAME as BEFORE, GUARD } from "./combat-pilot5-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
const BALL = .14;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });
const legL = (thigh, out, knee, foot = 0) => ({ ikL: 0, "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// ---- Garde ----------------------------------------------------------------------------------------

// Goldbann: a coin too heavy for an overhand throw. The body coils over the rear leg with the arm
// hanging far behind, a long step, the arm swings through under the hip and lets go at chest height;
// it runs on above the head like a bowler's, then the raised hand closes and pulls the spell tight.
const gbLoad = { ...GUARD, "Hips.p": [-.06, -.22, -.12], "Hips.r": [2, -34, 2], "Spine.r": [18, -20, 2], "Chest.r": [2, -6, 0], "Head.r": [-8, 52, -2], kneeOut: 26, ...lead(.185, { heel: .02 }),
  ...L(74, 26, 72, 0), ...R(-52, 14, 66, -4) };
const gbStep = { ...GUARD, "Hips.p": [-.01, -.25, .03], "Hips.r": [4, -12, 0], "Spine.r": [22, -12, 0], "Chest.r": [2, -2, 0], "Head.r": [-12, 22, 0], kneeOut: 22, ...lead(.31, { up: .03, pitch: -8 }), ...rear(-.2, { heel: .04, yaw: -10 }),
  ...L(56, 40, 60, 0), ...R(2, 10, 80, -2) };
const gbThrow = { ...GUARD, "Hips.p": [.04, -.21, .17], "Hips.r": [2, 26, 0], "Spine.r": [10, 14, 0], "Chest.r": [0, 6, 0], "Head.r": [-4, -40, 0], kneeOut: 14, ...lead(.31), ...rear(-.2, { heel: .085, yaw: 20 }),
  "ShoulderR.r": [0, 12, -8], ...L(-14, 62, 50, -6), ...R(92, 6, 86, -36) };
const gbHigh = { ...gbThrow, "Hips.p": [.045, -.17, .19], "Hips.r": [0, 32, 0], "Spine.r": [2, 16, 0], "Head.r": [-6, -46, 0], ...L(-24, 58, 48, -8), ...R(138, 10, 82, -30) };
const gbClench = { ...GUARD, "Hips.p": [.03, -.19, .12], "Hips.r": [2, 14, 0], "Spine.r": [8, 6, 0], "Head.r": [-2, -18, 0], kneeOut: 18, ...lead(.31), ...rear(-.2, { heel: .05, yaw: 4 }), ...L(20, 88, 64, 2), ...R(104, 74, 78, -10) };
const gbBack = { ...GUARD, "Hips.p": [.014, -.15, .06], "Hips.r": [1, -2, 0], "Spine.r": [9, 0, 0], "Head.r": [2, 2, 0], ...lead(.24, { up: .03 }), ...rear(-.2, { heel: .024, yaw: -10 }), ...L(50, 92, 76, 8), ...R(88, 82, 82, 10) };

// Goldstatue: a stamp, both hands dive under something enormous in front of the feet, then legs and
// back heave it out of the floor; the statue rises with the hands (120 ms in the game).
const gsSink = { ...GUARD, "Hips.p": [-.02, -.28, -.07], "Hips.r": [6, -8, 0], "Spine.r": [22, -4, 0], "Chest.r": [4, 0, 0], "Head.r": [-18, 10, 0], kneeOut: 28, ...lead(.26, { up: .07, pitch: -10 }),
  ...L(-18, 34, 58, 4), ...R(-22, 36, 58, 4) };
const gsScoop = { ...GUARD, "Hips.p": [.01, -.4, .03], "Hips.r": [12, -4, 0], "Spine.r": [36, -2, 0], "Chest.r": [8, 0, 0], "Head.r": [-38, 6, 0], kneeOut: 34, ...lead(.28), ...rear(-.2, { heel: .05, yaw: -20 }),
  ...L(66, 26, 74, 2), ...R(66, 28, 74, 2) };
const gsHeave = { ...GUARD, "Hips.p": [.01, -.2, .03], "Hips.r": [2, -4, 0], "Spine.r": [8, -2, 0], "Chest.r": [0, 0, 0], "Head.r": [-12, 6, 0], kneeOut: 24, ...lead(.28), ...rear(-.2, { heel: .04, yaw: -20 }),
  ...L(84, 62, 62, 2), ...R(84, 64, 62, 2) };
const gsRaise = { ...GUARD, "Hips.p": [.01, -.05, .05], "Hips.r": [-2, -4, 0], "Spine.r": [-6, -2, 0], "Chest.r": [-4, 0, 0], "Head.r": [-6, 6, 0], kneeOut: 14, ...lead(.28), ...rear(-.2, { heel: .06, yaw: -20 }),
  ...L(124, 30, 66, 2), ...R(124, 32, 66, 2) };
const gsHold = { ...gsRaise, "Hips.p": [.008, -.075, .045], "Spine.r": [-4, -2, 0], ...rear(-.2, { heel: .03, yaw: -22 }), ...L(118, 40, 66, 4), ...R(118, 42, 66, 4) };
const gsBack = { ...GUARD, "Hips.p": [.004, -.14, .01], "Hips.r": [0, -8, 0], "Spine.r": [6, -4, 0], "Head.r": [0, 12, 0], ...lead(.23, { up: .03 }), ...L(82, 82, 68, 6), ...R(92, 82, 72, 10) };

// Goldsturz: tuck and cock the fist, then the body tips over and becomes one line behind the rear
// fist, down and forward along the flight (6 m/s forward, 9 m/s down); the legs trail.
const gdCoil = { ...AIR, "Hips.p": [0, .04, -.03], "Hips.r": [-8, -22, 2], "Spine.r": [-6, -20, 6], "Chest.r": [-2, -6, 2], "Head.r": [10, 44, -6], ...legL(84, 12, 110, 20), ...legR(48, 10, 118, 24),
  ...L(86, 34, 60, 2), ...R(62, 112, 24, -8) };
const gdTip = { ...AIR, "Hips.p": [0, -.02, .02], "Hips.r": [38, 0, 0], "Spine.r": [10, -4, 2], "Chest.r": [2, 0, 0], "Head.r": [-20, 6, 0], ...legL(46, 10, 100, 30), ...legR(6, 8, 70, 34),
  ...L(64, 74, 62, 4), ...R(112, 70, 60, -20) };
export const DIVE = { ...AIR, "Hips.p": [0, -.12, .0], "Hips.r": [76, 14, 0], "Spine.r": [10, 14, 0], "Chest.r": [2, 8, 0], "Head.r": [-54, -28, 6], "ShoulderR.r": [0, 16, -10], ...legL(34, 8, 88, 34), ...legR(-10, 8, 10, 40),
  ...L(-8, 70, 58, 0), ...R(124, 2, 86, -44) };
const gdStretch = { ...DIVE, "Hips.r": [80, 18, 0], "Spine.r": [11, 17, 0], "ShoulderR.r": [0, 20, -10], ...legL(28, 8, 94, 36), ...legR(-14, 8, 6, 42), ...R(127, 1, 86, -48) };

// ---- Schattenklan ---------------------------------------------------------------------------------

// Schattenkette: the sickle is slung from far behind over the shoulder, the arm stays out while the
// chain runs, the second hand catches it, then the whole body throws itself back and hauls.
const chLoad = { ...GUARD, "Hips.p": [-.07, -.18, -.11], "Hips.r": [0, -34, 2], "Spine.r": [4, -24, 6], "Chest.r": [0, -8, 2], "Head.r": [2, 60, -6], kneeOut: 24, ...lead(.2, { heel: .02 }),
  ...L(86, 12, 74, 0), ...R(-34, 46, 34, 0) };
const chWhip = { ...GUARD, "Hips.p": [.0, -.2, .05], "Hips.r": [2, 0, 0], "Spine.r": [10, -8, 2], "Chest.r": [2, -4, 0], "Head.r": [2, 10, 0], kneeOut: 18, ...lead(.3, { up: .02, pitch: -6 }), ...rear(-.2, { heel: .06, yaw: 2 }),
  ...L(54, 62, 60, 0), ...R(78, 96, 24, -20) };
const chThrow = { ...GUARD, "Hips.p": [.04, -.19, .17], "Hips.r": [3, 30, 0], "Spine.r": [14, 18, 0], "Chest.r": [3, 8, 0], "Head.r": [0, -54, 0], kneeOut: 12, ...lead(.3), ...rear(-.2, { heel: .09, yaw: 28 }),
  "ShoulderR.r": [0, 16, -9], ...L(-6, 84, 56, -6), ...R(98, 2, 88, -56) };
const chRun = { ...chThrow, "Hips.p": [.045, -.2, .19], "Hips.r": [3, 34, 0], "Spine.r": [16, 21, 0], "Head.r": [0, -60, 0], "ShoulderR.r": [0, 20, -10], ...L(24, 82, 66, 0), ...R(94, 1, 88, -62) };
const chCatch = { ...GUARD, "Hips.p": [.03, -.2, .13], "Hips.r": [2, 12, 0], "Spine.r": [13, 8, 0], "Chest.r": [2, 4, 0], "Head.r": [2, -22, 0], kneeOut: 18, ...lead(.3), ...rear(-.2, { heel: .05, yaw: 8 }),
  ...L(86, 24, 82, -8), ...R(80, 40, 86, -26) };
const chHaul = { ...GUARD, "Hips.p": [-.07, -.25, -.17], "Hips.r": [-3, -28, 0], "Spine.r": [-3, -16, 0], "Chest.r": [0, -4, 0], "Head.r": [6, 46, 0], kneeOut: 28, ...lead(.3, { pitch: -12 }), ...rear(-.22, { yaw: -40 }),
  ...L(22, 78, 78, 12), ...R(-26, 98, 70, 6) };
const chLean = { ...chHaul, "Hips.p": [-.075, -.265, -.185], "Hips.r": [-5, -32, 0], "Spine.r": [-5, -18, 0], ...L(14, 84, 78, 14), ...R(-34, 100, 68, 4) };
const chBack = { ...GUARD, "Hips.p": [-.03, -.17, -.05], "Hips.r": [0, -16, 0], "Spine.r": [4, -9, 0], "Head.r": [3, 26, 0], kneeOut: 20, ...lead(.24, { up: .03 }), ...L(54, 92, 80, 14), ...R(44, 98, 80, 16) };

// Schattenfontäne: the claw rises, the body drops into a low lunge and the palm hits the floor (the
// ring appears under the opponent). It presses, trembles, then rips the shadow up: the pillar.
const sgRaise = { ...GUARD, "Hips.p": [-.02, -.07, -.04], "Hips.r": [-4, -16, 0], "Spine.r": [-10, -12, 4], "Chest.r": [-4, -4, 0], "Head.r": [4, 28, -2], ...rear(-.2, { heel: .04 }), ...L(62, 66, 62, 2), ...R(164, 48, 58, 4) };
const sgFall = { ...GUARD, "Hips.p": [.02, -.3, .03], "Hips.r": [6, 0, 0], "Spine.r": [26, 0, 0], "Chest.r": [4, 0, 0], "Head.r": [-20, 2, 0], kneeOut: 28, ...lead(.31, { up: .03, pitch: -6 }), ...rear(-.24, { heel: .08, yaw: -12 }), "HandR.r": [0, 0, -46], ...L(10, 40, 54, -4), ...R(116, 24, 78, -8) };
const sgSlam = { ...GUARD, "Hips.p": [.05, -.52, .06], "Hips.r": [14, 8, 0], "Spine.r": [46, 10, 0], "Chest.r": [8, 6, 0], "Head.r": [-52, -18, 0], kneeOut: 36, ...lead(.31), ...rear(-.28, { heel: .11, yaw: -8 }),
  "ShoulderR.r": [0, 6, 6], "HandR.r": [0, 0, -40], ...L(-58, 12, 52, -8), ...R(74, 4, 84, -10) };
const sgPress = { ...sgSlam, "Hips.p": [.052, -.526, .064], "Spine.r": [47, 12, 0], ...L(-66, 8, 48, -10), ...R(73, 7, 84, -11) };
const sgShake = side => ({ ...sgPress, "Hips.p": [.052 + side * .004, -.523, .064], "Spine.r": [46 + side, 12 + side * 1.2, side], "Head.r": [-52 - side, -18 + side * 2, side], ...L(-66 + side * 3, 10, 48, -10) });
const sgRip = { ...GUARD, "Hips.p": [-.03, -.12, -.03], "Hips.r": [-6, -14, 0], "Spine.r": [-12, -12, 4], "Chest.r": [-6, -4, 0], "Head.r": [2, 28, -2], kneeOut: 16, ...lead(.31), ...rear(-.24, { heel: .05, yaw: -24 }),
  ...L(16, 84, 58, 0), ...R(150, 22, 66, 0) };
const sgTop = { ...sgRip, "Hips.p": [-.032, -.1, -.032], "Spine.r": [-15, -13, 4], ...R(160, 14, 64, 0) };
const sgBack = { ...GUARD, "Hips.p": [-.008, -.13, 0], "Hips.r": [0, -12, 0], "Spine.r": [4, -7, 0], "Head.r": [2, 20, 0], ...lead(.24, { up: .03 }), ...rear(-.21, { heel: .02 }), ...L(50, 90, 76, 8), ...R(98, 78, 78, 14) };

// Schattensprung: the body folds in on itself and is gone (the game hides it from 100 to 170 ms), it
// opens above the opponent with one knee at the chest, then the heel drives down, the arms like wings.
const pkFold = { ...AIR, "Hips.p": [0, .02, 0], "Hips.r": [14, -4, 0], "Spine.r": [30, -2, 0], "Chest.r": [8, 0, 0], "Head.r": [22, 2, 0], ...legL(104, 8, 130, 20), ...legR(110, 8, 128, 20), ...L(70, 112, 62, 26), ...R(56, 104, 66, 12) };
const pkOpen = { ...AIR, "Hips.p": [0, .1, -.02], "Hips.r": [-6, 8, 0], "Spine.r": [6, 4, 0], "Chest.r": [-2, 0, 0], "Head.r": [24, -8, 0], ...legL(78, 10, 116, 24), ...legR(118, 8, 126, -4), ...L(70, 36, 14, -10), ...R(66, 36, 14, -10) };
export const KICKFALL = { ...AIR, "Hips.p": [0, -.04, -.06], "Hips.r": [-16, 20, 0], "Spine.r": [26, 2, 0], "Chest.r": [6, 0, 0], "Head.r": [18, -20, 0], ...legL(84, 12, 126, 24), ...legR(12, 2, 2, -10),
  ...L(-34, 24, 40, -8), ...R(-40, 24, 40, -8) };
const pkDrive = { ...KICKFALL, "Hips.p": [0, -.06, -.06], "Hips.r": [-18, 22, 0], "Spine.r": [30, 2, 0], ...legL(88, 12, 130, 24), ...legR(14, 2, 0, -12), ...L(-42, 20, 36, -10), ...R(-48, 20, 36, -10) };

// ---- Both factions: double tap ----------------------------------------------------------------------

// Vorstoß: the rear leg drives, the body shoots forward low behind the lead shoulder with the front
// foot skimming the floor, lands in a long stance and pulls the rear leg after it. The guard stays up:
// from 120 ms on (sDash) the game may leave the clip for any attack.
const dsPush = { ...GUARD, "Hips.p": [.005, -.2, .07], "Hips.r": [6, -12, 0], "Spine.r": [18, -6, 0], "Chest.r": [3, 0, 0], "Head.r": [-16, 16, 0], kneeOut: 18, ...lead(.22, { up: .05, pitch: -6 }), ...rear(-.24, { heel: .07, yaw: -14 }),
  ...L(66, 82, 78, 6), ...R(52, 104, 80, 22) };
const dsFly = { ...GUARD, "Hips.p": [.01, -.2, .13], "Hips.r": [8, -16, 0], "Spine.r": [22, -8, 0], "Chest.r": [4, 0, 0], "Head.r": [-22, 22, 0], kneeOut: 12, ...lead(.4, { up: .045, pitch: -16 }), ...rear(-.31, { heel: .12, up: .015, yaw: -8 }),
  ...L(76, 72, 78, 4), ...R(30, 110, 78, 20) };
const dsLand = { ...GUARD, "Hips.p": [.008, -.24, .1], "Hips.r": [4, -11, 0], "Spine.r": [17, -6, 0], "Chest.r": [3, 0, 0], "Head.r": [-14, 16, 0], kneeOut: 20, ...lead(.36), ...rear(-.29, { heel: .09, yaw: -12 }),
  ...L(66, 84, 80, 6), ...R(58, 98, 82, 20) };
const dsGather = { ...GUARD, "Hips.p": [.004, -.16, .03], "Hips.r": [1, -9, 0], "Spine.r": [9, -5, 0], "Head.r": [-3, 14, 0], ...lead(.25), ...rear(-.21, { heel: .03, up: .03, yaw: -20 }), ...L(61, 89, 82, 8), ...R(76, 89, 84, 19) };

// Ausweichschritt: the front foot pushes off, the hips fly back first and the chest leans away behind
// a closed guard, the rear foot reaches back and catches the weight in a deep knee, the front foot follows.
const evPush = { ...GUARD, "Hips.p": [-.01, -.2, -.08], "Hips.r": [-2, -14, 0], "Spine.r": [8, -8, 0], "Chest.r": [2, 0, 0], "Head.r": [-2, 22, 0], kneeOut: 8, ...lead(.3, { heel: .06 }), ...rear(-.28, { up: .06, pitch: 16, yaw: -28 }),
  ...L(72, 102, 80, 14), ...R(82, 104, 82, 22) };
const evFly = { ...GUARD, "Hips.p": [-.015, -.2, -.14], "Hips.r": [-10, -20, 0], "Spine.r": [-3, -12, 0], "Chest.r": [-2, -2, 0], "Head.r": [9, 34, 0], kneeOut: 6, ...lead(.4, { heel: .06, up: .01, pitch: 6 }), ...rear(-.42, { up: .055, pitch: 24, yaw: -34 }),
  ...L(66, 100, 78, 14), ...R(72, 104, 82, 22) };
const evLand = { ...GUARD, "Hips.p": [-.03, -.27, -.14], "Hips.r": [2, -18, 0], "Spine.r": [10, -10, 0], "Chest.r": [2, 0, 0], "Head.r": [-3, 28, 0], kneeOut: 18, ...lead(.36, { heel: .02 }), ...rear(-.36, { yaw: -34 }),
  ...L(70, 100, 80, 14), ...R(80, 98, 82, 22) };
const evGather = { ...GUARD, "Hips.p": [-.012, -.15, -.03], "Hips.r": [0, -12, 0], "Spine.r": [7, -7, 0], "Head.r": [0, 19, 0], ...lead(.2, { up: .035 }), ...rear(-.23, { yaw: -28 }), ...L(63, 93, 82, 10), ...R(81, 89, 84, 20) };

// ---- Catalogue --------------------------------------------------------------------------------------

export const STAGE6 = [
  { id: "goldBind", name: "Goldbann", category: "Goldene Garde", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [4 * F, gbLoad, "inout"], [6 * F, gbStep, "in"], [8 * F, gbThrow, "strike"], [10 * F, gbHigh, "out"], [14 * F, gbClench, "inout"], [17 * F, gbBack, "inout"], [21 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 4 * F, contact: [8 * F], follow: 10 * F, recovery: 14 * F }, chain: { out: 14 * F, in: 0 },
    note: "Schwere Münze von unten geschwungen; die Hand läuft über den Kopf aus und schließt sich." },
  { id: "goldStatue", name: "Goldstatue", category: "Goldene Garde", status: "neu", old: "sunPulse", oldStage: 1, start: "GUARD", end: "GUARD", openHands: true,
    keys: [[0, GUARD], [4 * F, gsSink, "inout"], [7 * F, gsScoop, "in"], [9 * F, gsHeave, "in"], [11 * F, gsRaise, "out"], [14 * F, gsHold, "inout"], [16 * F, gsBack, "inout"], [19 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 4 * F, footDown: 7 * F, contact: [7 * F], peak: 11 * F, recovery: 14 * F }, chain: { out: 14 * F, in: 0 },
    note: "Aufstampfen, unter den Koloss greifen, mit Beinen und Rücken aus dem Boden heben." },
  { id: "goldDive", name: "Goldsturz", category: "Goldene Garde", status: "neu", old: "airSlam", oldStage: 2, start: "AIR", end: "DIVE", limb: "armR",
    keys: [[0, AIR], [2 * F, gdCoil, "out"], [3 * F, gdTip, "in"], [4 * F, DIVE, "linear"], [6 * F, gdStretch, "out"], [10 * F, DIVE, "inout"]],
    markers: { anticipation: 2 * F, contact: [4 * F], follow: 6 * F }, chain: { out: 10 * F, in: 0 },
    note: "Das Spiel hält das letzte Bild bis zur Landung." },
  { id: "chainHook", name: "Schattenkette", category: "Schattenklan", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [4 * F, chLoad, "inout"], [6 * F, chWhip, "in"], [7 * F, chThrow, "linear"], [9 * F, chRun, "out"], [11 * F, chCatch, "inout"], [14 * F, chHaul, "strike"], [16 * F, chLean, "out"], [19 * F, chBack, "inout"], [23 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 4 * F, contact: [7 * F], follow: 9 * F, pull: 14 * F, recovery: 16 * F }, chain: { out: 16 * F, in: 0 },
    note: "Sichel schleudern, Kette mit der zweiten Hand fassen, mit dem ganzen Körper heranreißen." },
  { id: "shadowGeyser", name: "Schattenfontäne", category: "Schattenklan", status: "neu", old: "sunQuake", oldStage: 1, start: "GUARD", end: "GUARD", openHands: true,
    keys: [[0, GUARD], [4 * F, sgRaise, "inout"], [6 * F, sgFall, "in"], [8 * F, sgSlam, "linear"], [10 * F, sgPress, "out"], [11 * F, sgShake(1), "linear"], [12 * F, sgShake(-1), "linear"], [13 * F, sgShake(1.3), "linear"], [14 * F, sgPress, "linear"],
      [16 * F, sgRip, "strike"], [18 * F, sgTop, "out"], [21 * F, sgBack, "inout"], [25 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 4 * F, contact: [8 * F], pull: 16 * F, follow: 18 * F, recovery: 18 * F }, chain: { out: 21 * F, in: 0 },
    note: "Handfläche auf den Boden ruft den Ring, das Hochreißen die Säule." },
  { id: "portKick", name: "Schattensprung", category: "Schattenklan", status: "neu", old: "stomp", oldStage: 2, start: "AIR", end: "KICKFALL", limb: "legR",
    keys: [[0, AIR], [3 * F, pkFold, "in"], [5 * F, pkOpen, "linear"], [7 * F, KICKFALL, "strike"], [9 * F, pkDrive, "out"], [13 * F, KICKFALL, "inout"]],
    markers: { vanish: 3 * F, anticipation: 5 * F, contact: [7 * F], follow: 9 * F }, chain: { out: 13 * F, in: 0 },
    note: "Einrollen und verschwinden, über dem Gegner öffnen, Ferse nach unten. Das Spiel hält das letzte Bild bis zur Landung." },
  { id: "dashStep", name: "Vorstoß", category: "Beide Fraktionen", status: "neu", old: "advance", oldStage: 1, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [1 * F, dsPush, "out"], [3 * F, dsFly, "out"], [5 * F, dsLand, "in"], [7 * F, dsGather, "inout"], [9 * F, GUARD, "inout"]],
    lag: { "Head.r": .01 },
    markers: { anticipation: 1 * F, follow: 3 * F, footDown: 5 * F, recovery: 7 * F }, chain: { out: 5 * F, in: 0 },
    note: "Das hintere Bein drückt ab, der Körper schießt flach nach vorn. Den Weg macht das Spiel." },
  { id: "backStep", name: "Ausweichschritt", category: "Beide Fraktionen", status: "neu", old: "retreat", oldStage: 2, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [1 * F, evPush, "out"], [3 * F, evFly, "out"], [5 * F, evLand, "in"], [8 * F, evGather, "inout"], [10 * F, GUARD, "inout"]],
    lag: { "Head.r": .01 },
    markers: { anticipation: 1 * F, follow: 3 * F, footDown: 5 * F, recovery: 8 * F }, chain: { out: 8 * F, in: 0 },
    note: "Der vordere Fuß stößt ab, die Hüfte flieht zuerst, das hintere Bein fängt tief ab." }
];

/** Clip of the games the checks need in the same pack. */
export const SUPPORT = ["fightIdle"];
export const CATEGORIES = ["Goldene Garde", "Schattenklan", "Beide Fraktionen"];
/** Every special against a target stands on its own: projectiles and flight are the game's. */
export const SEQUENCES = [];

/** Everything the fight packs of the games hold: the set up to stage 5, then the specials and steps. */
export const GAME = [...BEFORE, ...STAGE6];

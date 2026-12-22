/**
 * Combat animation pilot, stage 3 (docs/minigames/kampfanimationen-pilot.md): the clips the games
 * still borrow from other moves (docs/minigames/kampfanimationen.md, "Ersatzanimationen"): the
 * running jab and the air uppercut of Super Schulterkampf, the hammer fist, the sweep and both
 * throws of Golden Kombat with the thrown reaction. Same pose space, timing and rules as stage 1
 * and 2: +X the figure's left, +Y up, +Z forward, degrees, hips in metres, orthodox stance, every
 * clip in place, times on 1/30 s frames.
 *
 * Moves with a step: the game moves the root while the clip runs. A planted foot therefore slides
 * back in the clip at the root's speed (in rig metres per frame), so it stays on the floor in the
 * game: Super Schulterkampf moves 4 m/s, Golden Kombat's hammer fist 2.2 m/s, both on figures of
 * 1.7 m. The kit rig is about 1.8 m tall; Max's legs are shorter for his height, and his poses are
 * scaled by leg length, so the slide is set between both rigs (kit about 4 % ahead, Max about 9 %
 * behind the root).
 */
import { AIR, GUARD } from "./combat-pilot-poses.mjs";
import { TUMBLE } from "./combat-pilot2-poses.mjs";

const F = 1 / 30;
/** Rig metres per frame for a root speed in game metres per second (figure 1.7 m, see above). */
const perFrame = speed => speed * 1.95 / 1.7 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
const BALL = .14;
const onBall = (lift, max) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
/** Lead (left) foot at `z` on the floor or lifted by `lift`, pitched by `pitch` (toes down). */
const lead = (z, lift = 0, pitch = 0, yaw = 0) => ({ footL: [.047, lift, z], "FootL.r": [pitch, yaw, 0] });
/** Rear (right) foot at `z`; on the floor its heel lifts onto the ball by `heel`. */
const rear = (z, lift = 0, pitch = 0, yaw = -24) => ({ footR: [-.05, lift, z], "FootR.r": [pitch, yaw, 0] });
function leadPivot(yaw, lift = 0, hipsYaw = 0) {
  const d = .11, a = yaw * Math.PI / 180;
  return { footL: [.047 - d * Math.sin(a), lift, .185 + d - d * Math.cos(a)], "FootL.r": [onBall(lift, 14), yaw - hipsYaw * .35, 0] };
}
const legL = (thigh, out, knee, foot = 0) => ({ "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// ---- Running jab (Super Schulterkampf jabRun) ---------------------------------------------------

// The root covers 70 cm in the first 175 ms. A skipping step: the rear foot pushes off and the lead
// foot reaches far ahead, lands as the jab leaves and slides back under the hips with the root; the
// fist arrives one frame after the landing, the body leans into it, the rear foot catches up.
const run = perFrame(4);
const LAND = .185 + 2.25 * run;
const jrPush = { ...GUARD, "Hips.p": [.006, -.11, .06], "Hips.r": [0, -12, 0], "Spine.r": [13, -7, 0], "Head.r": [2, 16, 0],
  ...lead(.3, .07, -6), footR: [-.05, .03, -.2 - .8 * run], "FootR.r": [onBall(.03, 30), -20, 0], ...L(66, 80, 82, 8), ...R(54, 116, 80, 34) };
const jrFlight = { ...jrPush, "Hips.p": [.008, -.1, .11], "Hips.r": [0, -15, 0], "Spine.r": [14, -8, 0], "Head.r": [3, 20, 0],
  ...lead(LAND - .06, .07, -8), footR: [-.06, .1, -.36], "FootR.r": [44, -16, 0], ...L(84, 46, 86, -10), ...R(55, 116, 80, 35) };
const jrLand = { ...GUARD, "Hips.p": [.01, -.15, .15], "Hips.r": [0, -17, 0], "Spine.r": [12, -9, 0], "Chest.r": [2, -3, 0], "Head.r": [5, 24, 0],
  ...lead(LAND), footR: [-.07, .15, -.3], "FootR.r": [36, -16, 0], kneeOut: 14,
  "ShoulderL.r": [0, -12, 8], ...L(92, 22, 89, -24, 0), ...R(55, 114, 80, 36) };
const jrHit = { ...jrLand, "Hips.p": [.012, -.14, .13], "Hips.r": [0, -20, 0], "Spine.r": [15, -10, 0], "Chest.r": [3, -5, 0], "Head.r": [2, 27, 0],
  ...lead(LAND - run), footR: [-.06, .11, -.25], "FootR.r": [26, -18, 0], "ShoulderL.r": [0, -20, 12], ...L(96, 2, 90, -30, 0) };
const jrSnap = { ...jrHit, "Hips.p": [.012, -.13, .1], "Spine.r": [14, -10, 0], ...lead(LAND - 2 * run), footR: [-.05, .04, -.21], "FootR.r": [10, -22, 0],
  "ShoulderL.r": [0, -20, 12], ...L(96, 2, 90, -29, 0) };
const jrSet = { ...GUARD, "Hips.p": [.008, -.115, .04], "Hips.r": [0, -13, 0], "Spine.r": [8, -7, 0], "Head.r": [3, 18, 0], ...L(70, 70, 84, 4), ...R(54, 116, 80, 34) };

// ---- Air uppercut (Super Schulterkampf airUp) ---------------------------------------------------

// From the tuck the rear fist drops to the hip while the body coils, then the legs kick down, the
// hips turn in and the fist rises close past the face to above the head, the chin follows it up.
const auCoil = { ...AIR, "Hips.p": [0, .03, -.01], "Hips.r": [6, -22, 4], "Spine.r": [20, -16, 6], "Chest.r": [4, -4, 0], "Head.r": [-6, 26, -4],
  ...legL(96, 14, 132, 24), ...legR(112, 10, 128, 24), ...L(72, 108, 72, 24), ...R(4, 106, 84, 20) };
const auDrive = { ...AIR, "Hips.p": [0, .07, .02], "Hips.r": [-4, 6, 0], "Spine.r": [0, 6, -2], "Head.r": [-12, -8, 2],
  ...legL(40, 10, 70, 30), ...legR(20, 8, 60, 30), ...L(70, 108, 74, 22), ...R(110, 70, 84, -14) };
const auHit = { ...AIR, "Hips.p": [0, .1, .03], "Hips.r": [-4, 16, -2], "Spine.r": [-3, 12, -4], "Chest.r": [-2, 4, 0], "Head.r": [-18, -16, 2],
  "ShoulderR.r": [0, 8, -14], ...legL(22, 10, 44, 30), ...legR(8, 8, 34, 32), ...L(66, 108, 74, 22), ...R(150, 34, 84, -12) };
const auThrough = { ...auHit, "Hips.p": [0, .105, .03], "Hips.r": [-5, 18, -2], "Spine.r": [-4, 13, -4], "Head.r": [-20, -18, 2], ...R(156, 30, 84, -10) };
const auBack = { ...AIR, "Hips.p": [0, .07, .01], "Hips.r": [-2, 8, 0], "Spine.r": [6, 2, 0], "Head.r": [-6, -4, 0],
  ...legL(64, 8, 104, 24), ...legR(80, 6, 104, 20), ...L(66, 100, 72, 24), ...R(96, 96, 80, 10) };

// ---- Hammer fist, overhead opener (Golden Kombat gFS; the follow-up gFS2 plays the cross) -----

// A step in (the root moves 0.48 m in 220 ms) while the rear fist swings up behind the head, the
// weight settles over the lead foot, then hips and trunk crunch down and the fist chops over the top
// onto the head; it carries on to the chest and the body rises back into the guard.
const step = perFrame(2.2);
const HF_LAND = .185 + 2.6 * step;
const hfLift = { ...GUARD, "Hips.p": [-.01, -.1, .02], "Hips.r": [0, -16, 0], "Spine.r": [4, -10, 0], "Head.r": [2, 22, 0],
  ...lead(.26, .08, -4), ...rear(-.2 - 2 * step, .03, onBall(.03, 30), -22), ...L(66, 92, 80, 12), ...R(82, 120, 66, 20) };
const hfRaise = { ...GUARD, "Hips.p": [.0, -.1, .06], "Hips.r": [0, -24, 2], "Spine.r": [-4, -14, 4], "Chest.r": [-4, -4, 0], "Head.r": [-2, 30, 0],
  ...lead(HF_LAND - .05, .05, -4), footR: [-.06, .1, -.32], "FootR.r": [24, -18, 0], ...L(78, 70, 82, 4), ...R(160, 104, 52, 10) };
const hfSet = { ...GUARD, "Hips.p": [.01, -.13, .08], "Hips.r": [0, -28, 2], "Spine.r": [-8, -16, 4], "Chest.r": [-6, -4, 0], "Head.r": [-4, 32, 0],
  ...lead(HF_LAND), footR: [-.06, .09, -.28], "FootR.r": [20, -18, 0], kneeOut: 18, ...L(82, 56, 84, 0), ...R(176, 112, 44, 14) };
const hfCock = { ...hfSet, "Hips.p": [.012, -.13, .07], "Hips.r": [0, -30, 2], "Spine.r": [-10, -16, 4], ...lead(HF_LAND - 2 * step),
  footR: [-.05, .03, -.22], "FootR.r": [onBall(.03, 30), -20, 0], ...R(186, 118, 40, 16) };
// The root stops at 6.6 frames: the lead foot reaches the guard's place there and stays.
const hfPlant = { ...hfCock, "Hips.p": [.014, -.14, .075], ...lead(.185), footR: [-.05, 0, -.2], "FootR.r": [0, -24, 0], ...R(184, 110, 44, 14) };
const hfDrive = { ...GUARD, "Hips.p": [.02, -.16, .08], "Hips.r": [0, -6, 0], "Spine.r": [14, -4, 0], "Chest.r": [4, 0, 0], "Head.r": [6, 12, 0],
  kneeOut: 20, ...L(40, 96, 70, 30), "ShoulderR.r": [0, 6, -8], ...R(132, 40, 84, -8) };
const hfHit = { ...hfDrive, "Hips.p": [.02, -.19, .03], "Hips.r": [0, 4, 0], "Spine.r": [16, 4, -2], "Chest.r": [6, 2, 0], "Head.r": [8, -4, 0],
  kneeOut: 22, ...L(30, 104, 68, 36), "ShoulderR.r": [0, 8, -8], ...R(116, 16, 86, -14) };
const hfThrough = { ...hfHit, "Hips.p": [.02, -.2, .03], "Spine.r": [24, 6, -2], "Head.r": [12, -6, 0], ...R(66, 18, 86, -14) };
const hfBack = { ...GUARD, "Hips.p": [.01, -.14, .04], "Hips.r": [0, -4, 0], "Spine.r": [14, -2, 0], "Head.r": [6, 8, 0], kneeOut: 18, ...L(50, 98, 76, 18), ...R(60, 96, 80, 22) };

// ---- Sweep (Golden Kombat gDT) ------------------------------------------------------------------

// The body drops onto the bent lead leg, the lead hand reaches for the floor, the hips turn and
// the straight rear leg sweeps low round the outside to the front, the instep at ankle height of
// the opponent; the turn carries on a little, the leg tucks back and the body stands up.
const swDrop = { ...GUARD, ...leadPivot(30, 0, 10), "Hips.p": [.03, -.36, .02], "Hips.r": [6, 10, 0], "Spine.r": [30, -4, 0], "Chest.r": [6, 0, 0], "Head.r": [-24, 6, 0],
  kneeOut: 30, footR: [-.12, .1, -.28], "FootR.r": [30, -30, 0], ...L(70, 30, 40, 10), ...R(60, 110, 80, 26) };
// IK to free leg: the frame after the lifted IK key the bent leg is already up behind.
const swLift = { ...GUARD, ...leadPivot(45, 0, 22), "Hips.p": [.04, -.39, .03], "Hips.r": [8, 22, -3], "Spine.r": [33, -9, -2], "Chest.r": [6, -2, 0], "Head.r": [-27, -8, 0],
  kneeOut: 32, ikR: 0, ...legR(-6, 44, 80, 24), ...L(74, 20, 34, 4), ...R(56, 108, 78, 26) };
const swOpen = { ...GUARD, ...leadPivot(60, 0, 36), "Hips.p": [.05, -.42, .04], "Hips.r": [10, 40, -6], "Spine.r": [36, -14, -4], "Chest.r": [6, -4, 0], "Head.r": [-30, -24, 0],
  kneeOut: 34, ikR: 0, ...legR(10, 62, 8, 8), ...L(78, 12, 30, 0), ...R(50, 104, 76, 24) };
const swHit = { ...GUARD, ...leadPivot(100, 0, 88), "Hips.p": [.05, -.48, .05], "Hips.r": [12, 88, -4], "Spine.r": [36, -24, -6], "Chest.r": [6, -6, 0], "Head.r": [-30, -60, 0],
  kneeOut: 34, ikR: 0, ...legR(6, 64, 4, -4), ...L(76, 10, 28, 0), ...R(40, 104, 74, 22) };
const swThrough = { ...swHit, ...leadPivot(116, 0, 104), "Hips.r": [12, 104, -4], "Head.r": [-30, -72, 0], ...legR(4, 64, 10, -4) };
// The swept leg rises and folds as the turn runs out, clear of the floor.
const swAfter = { ...swThrough, ...leadPivot(100, 0, 90), "Hips.p": [.05, -.42, .04], "Hips.r": [10, 90, -4], "Head.r": [-28, -56, 0], ...legR(36, 64, 76, -12) };
const swTuck = { ...GUARD, ...leadPivot(70, 0, 50), "Hips.p": [.04, -.36, .03], "Hips.r": [8, 50, -4], "Spine.r": [30, -12, -2], "Head.r": [-24, -34, 0],
  kneeOut: 30, ikR: 0, ...legR(56, 50, 120, -14), ...L(62, 40, 48, 6), ...R(52, 108, 78, 24) };
// Free leg to IK: the frame after the tucked key the rear foot is already placed, lifted, behind.
const swPlace = { ...GUARD, ...leadPivot(55, 0, 36), "Hips.p": [.03, -.33, .02], "Hips.r": [6, 36, -2], "Spine.r": [27, -10, -1], "Head.r": [-20, -24, 0],
  kneeOut: 28, footR: [-.1, .14, -.16], "FootR.r": [24, -28, 0], ...L(58, 60, 60, 10), ...R(50, 110, 78, 26) };
const swRise = { ...GUARD, ...leadPivot(20, 0, 8), "Hips.p": [.01, -.22, .01], "Hips.r": [0, 4, 0], "Spine.r": [18, -6, 0], "Head.r": [-8, 10, 0],
  kneeOut: 24, ikR: 1, footR: [-.06, .05, -.22], "FootR.r": [14, -26, 0], ...L(52, 94, 76, 14), ...R(46, 112, 80, 28) };

// ---- Throws (Golden Kombat gThrow, sThrow) ------------------------------------------------------

// Both hands shoot out and grab at chest height (the rules grab at 110 ms).
const thReach = { ...GUARD, "Hips.p": [.01, -.12, .06], "Hips.r": [0, -4, 0], "Spine.r": [12, -2, 0], "Head.r": [4, 6, 0],
  ...lead(.24), ...rear(-.2, .02, onBall(.02, 30), -22), ...L(86, 40, 76, 6), ...R(84, 44, 78, 8) };
const thGrab = { ...thReach, "Hips.p": [.012, -.13, .08], "Spine.r": [14, -2, 0], ...L(92, 30, 74, 8), ...R(90, 34, 76, 10) };
// Garde: over the shoulder backwards. Pull in and sink, then the legs drive up, the arms carry the
// opponent up over the head and the back arches; the arms finish behind the head, then recover.
const toPull = { ...GUARD, "Hips.p": [0, -.24, .02], "Hips.r": [0, -6, 0], "Spine.r": [18, -4, 0], "Chest.r": [4, 0, 0], "Head.r": [-6, 8, 0],
  kneeOut: 26, ...lead(.24), ...rear(-.2), ...L(70, 104, 70, 18), ...R(68, 108, 72, 20) };
const toHeave = { ...GUARD, "Hips.p": [-.01, -.05, -.02], "Hips.r": [0, -4, 0], "Spine.r": [-14, -2, 0], "Chest.r": [-8, 0, 0], "Head.r": [-24, 6, 0],
  ...lead(.24, .02, onBall(.02, 14)), ...rear(-.2, .04, onBall(.04, 30)), ...L(158, 60, 60, 20), ...R(156, 62, 62, 22) };
const toOver = { ...toHeave, "Hips.p": [-.03, -.07, -.05], "Spine.r": [-20, -2, 0], "Chest.r": [-10, 0, 0], "Head.r": [-26, 4, 0], ...L(174, 40, 58, 14), ...R(172, 42, 60, 16) };
const toLand = { ...GUARD, "Hips.p": [-.02, -.16, -.03], "Hips.r": [0, -8, 0], "Spine.r": [4, -4, 0], "Head.r": [-6, 12, 0], kneeOut: 22, ...L(40, 70, 72, 10), ...R(36, 76, 74, 14) };
// Schattenklan: forwards. Pull the opponent onto the lead knee, then both arms shove from the
// chest, the rear foot drives and the body lunges after them.
const tpLoad = { ...GUARD, "Hips.p": [-.02, -.16, -.04], "Hips.r": [0, -10, 0], "Spine.r": [8, -6, 0], "Head.r": [2, 14, 0],
  kneeOut: 22, ...lead(.24), ...rear(-.2), ...L(62, 118, 74, 16), ...R(60, 120, 76, 18) };
const tpShove = { ...GUARD, "Hips.p": [.03, -.15, .14], "Hips.r": [0, 0, 0], "Spine.r": [16, 0, 0], "Chest.r": [4, 0, 0], "Head.r": [4, 2, 0],
  ...lead(.24), ...rear(-.2, .06, onBall(.06, 30), -10), "ShoulderL.r": [0, -14, 8], "ShoulderR.r": [0, 14, -8], ...L(92, 4, 82, -10), ...R(92, 4, 82, -10) };
const tpThrough = { ...tpShove, "Hips.p": [.035, -.15, .155], "Spine.r": [18, 0, 0], ...L(94, 2, 82, -10), ...R(94, 2, 82, -10) };
const tpBack = { ...GUARD, "Hips.p": [.012, -.12, .05], "Hips.r": [0, -6, 0], "Spine.r": [10, -4, 0], "Head.r": [3, 10, 0], ...L(62, 80, 80, 12), ...R(58, 96, 80, 24) };
// Thrown: jerked forward by the grab, lifted off the floor, one turn backwards, into the tumble.
const tnJerk = { ...GUARD, "Hips.p": [.01, -.12, .05], "Hips.r": [8, -6, 0], "Spine.r": [22, -4, 0], "Chest.r": [6, 0, 0], "Head.r": [18, 8, 0],
  ...lead(.24, .02, onBall(.02, 14)), ...rear(-.2, .05, onBall(.05, 30)), ...L(58, 60, 50, -10), ...R(54, 64, 52, -12) };
const tnLift = { ...TUMBLE, "Hips.p": [0, .02, 0], "Hips.r": [-60, 6, 4], "Spine.r": [-10, 4, 2], "Head.r": [-20, 8, 4], ...L(140, 30, 50, -20), ...R(130, 34, 50, -24) };
const tnFlip = (turn, base) => ({ ...base, "Hips.r": [turn, base["Hips.r"][1], base["Hips.r"][2]] });

// ---- Catalogue ----------------------------------------------------------------------------------

export const STAGE3 = [
  { id: "jabRun", name: "Laufschlag", category: "Super Schulterkampf", status: "neu", old: "punch", start: "GUARD", end: "GUARD", limb: "armL",
    keys: [[0, GUARD], [F, jrPush, "inout"], [2 * F, jrFlight, "linear"], [3 * F, jrLand, "linear"], [4 * F, jrHit, "strike"], [5 * F, jrSnap, "linear"],
      [6 * F, jrSet, "inout"], [9 * F, GUARD, "brake"]],
    lag: { "Head.r": .02, "UpperArmR.r": .02 },
    markers: { pushOff: F, footDown: 3 * F, contact: [4 * F], follow: 5 * F, recovery: 6 * F }, chain: { out: 6 * F, in: 0 },
    note: "Das Spiel schiebt die Wurzel in 175 ms um 70 cm vor; der Standfuß gleitet im Clip mit, damit er im Spiel stehen bleibt." },
  { id: "airUp", name: "Luft-Kinnhaken", category: "Super Schulterkampf", status: "neu", old: "uppercut", start: "AIR", end: "AIR", limb: "armR",
    keys: [[0, AIR], [3 * F, auCoil, "inout"], [4 * F, auDrive, "in"], [5 * F, auHit, "strike"], [6 * F, auThrough, "out"], [8 * F, auBack, "inout"], [12 * F, AIR, "inout"]],
    lag: { "Head.r": .02, "UpperArmL.r": .02 },
    markers: { anticipation: 3 * F, contact: [5 * F], follow: 6 * F, recovery: 8 * F }, chain: { out: 8 * F, in: 0 } },
  { id: "hammerFist", name: "Hammerfaust, Überkopf", category: "Golden Kombat", status: "neu", old: "superPunch", start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [2 * F, hfLift, "inout"], [3 * F, hfRaise, "linear"], [4 * F, hfSet, "linear"], [6 * F, hfCock, "linear"], [7 * F, hfPlant, "linear"], [8 * F, hfDrive, "in"], [9 * F, hfHit, "strike"],
      [10 * F, hfThrough, "out"], [13 * F, hfBack, "inout"], [19 * F, GUARD, "inout"]],
    lag: { "Head.r": .03, "UpperArmL.r": .03 },
    markers: { footDown: 4 * F, anticipation: 6 * F, contact: [9 * F], follow: 10 * F, recovery: 13 * F }, chain: { out: 10 * F, in: 0 },
    note: "Das Spiel schiebt die Wurzel in 220 ms um 48 cm vor; der Standfuß gleitet im Clip mit." },
  { id: "sweep", name: "Fußfeger", category: "Golden Kombat", status: "neu", old: "kickLow", start: "GUARD", end: "GUARD", limb: "legR",
    keys: [[0, GUARD], [3 * F, swDrop, "inout"], [4 * F, swLift, "linear"], [5 * F, swOpen, "linear"], [7 * F, swHit, "snap"], [8 * F, swThrough, "out"], [10 * F, swAfter, "linear"], [12 * F, swTuck, "inout"], [13 * F, swPlace, "linear"], [16 * F, swRise, "inout"],
      [20 * F, GUARD, "inout"]],
    lag: { "Head.r": .02, "UpperArmR.r": .03 },
    markers: { anticipation: 3 * F, contact: [7 * F], follow: 8 * F, recovery: 12 * F, footDown: 16 * F }, chain: { out: 16 * F, in: 0 } },
  { id: "throwOver", name: "Wurf über die Schulter", category: "Golden Kombat", status: "neu", old: null, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [2 * F, thReach, "in"], [3 * F, thGrab, "out"], [6 * F, toPull, "inout"], [9 * F, toHeave, "strike"], [11 * F, toOver, "out"], [15 * F, toLand, "inout"],
      [20 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { contact: [3 * F], peak: 11 * F, recovery: 15 * F }, chain: { out: 15 * F, in: 0 },
    note: "Garde: Griff bei 100 ms, der Gegner fliegt über die Schulter nach hinten; die Flugbahn steuert das Spiel." },
  { id: "throwPush", name: "Wurf nach vorn", category: "Golden Kombat", status: "neu", old: null, start: "GUARD", end: "GUARD",
    keys: [[0, GUARD], [2 * F, thReach, "in"], [3 * F, thGrab, "out"], [6 * F, tpLoad, "inout"], [8 * F, tpShove, "strike"], [9 * F, tpThrough, "out"], [13 * F, tpBack, "inout"],
      [19 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { contact: [3 * F], peak: 8 * F, recovery: 13 * F }, chain: { out: 13 * F, in: 0 },
    note: "Schattenklan: Griff bei 100 ms, Stoß mit beiden Händen; die Flugbahn steuert das Spiel." },
  { id: "thrown", name: "Geworfen", category: "Golden Kombat", status: "neu", old: null, start: "GUARD", end: "TUMBLE",
    keys: [[0, GUARD], [2 * F, tnJerk, "brake"], [5 * F, tnLift, "inout"], [9 * F, tnFlip(-200, TUMBLE), "linear"], [13 * F, tnFlip(-386, TUMBLE), "brake"]],
    lag: { "Head.r": .02 },
    markers: { contact: [0], peak: 9 * F }, chain: { out: 13 * F, in: 0 },
    note: "Reaktion auf beide Würfe: Ruck nach vorn, eine Drehung rückwärts, Ende im Taumel; Flug und Landung steuert das Spiel." }
];

/** Stage-1 clips the stage-3 checks and sequences need in the same pack. */
export const SUPPORT = ["fightIdle", "jumpStart", "cross", "hitLight", "hit"];

/** Category order of the gallery. */
export const CATEGORIES = ["Super Schulterkampf", "Golden Kombat"];

/** Test sequences, as in stage 2; the follow-ups are stage-1 clips the games play there. */
export const SEQUENCES = [
  { id: "runJabCross", name: "Laufschlag → Gerade", steps: ["jabRun", "cross"], reactions: ["hitLight", "hit"], blend: .07 },
  // The overhead lands over the raised guard, from further out than the cross reaches; in the game the
  // follow-up's longer hit circle closes that gap, so the preview shows the opener alone.
  { id: "hammerHit", name: "Hammerfaust gegen Ziel", steps: ["hammerFist"], reactions: ["hit"], blend: .08 }
];

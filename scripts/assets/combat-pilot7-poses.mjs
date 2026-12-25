/**
 * Combat animation pilot, stage 7 (docs/minigames/kampfanimationen-pilot.md): the Sichelmond, the Schattenklan's special
 * from the air (down and Spezial), which borrowed the Meteorhammer before. Same pose space, timing and rules as the older
 * stages: +X the figure's left, +Y up, +Z forward, degrees, hips in metres, every clip in place, times on 1/30 s frames.
 * It starts in the air and ends in the guard; the fall itself belongs to the game (shared/matches/goldenKombat.ts, `slam`).
 */
import { AIR } from "./combat-pilot-poses.mjs";
import { GUARD } from "./combat-pilot5-poses.mjs";
import { GAME as BEFORE } from "./combat-pilot6-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
const BALL = .14;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });
const legL = (thigh, out, knee, foot = 0) => ({ ikL: 0, "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// Sichelmond: the body itself bends into a crescent in the air, belly first, hands and heels far behind, hangs there for a
// blink, then snaps shut like a trap: both hands reap over the head into the ground. From there the arms tear apart along the
// fight line, one to each side, and rise like the horns of the moon: they pull the blades of shadow out of the ground.
const smGather = { ...AIR, "Hips.p": [0, .02, 0], "Hips.r": [6, 0, 0], "Spine.r": [16, 0, 0], "Chest.r": [4, 0, 0], "Head.r": [-8, 0, 0], ...legL(62, 8, 96, 24), ...legR(48, 8, 104, 26), ...L(96, 50, 82, 2), ...R(102, 50, 82, 2) };
const smBow = { ...AIR, "Hips.p": [0, .08, .04], "Hips.r": [-46, 0, 0], "Spine.r": [-22, 0, 0], "Chest.r": [-15, 0, 0], "Head.r": [44, 0, 0], ...legL(-14, 6, 66, 40), ...legR(-26, 6, 84, 42), ...L(196, 24, 80, -4), ...R(202, 22, 80, -6) };
const smHang = { ...smBow, "Hips.p": [0, .07, .05], "Hips.r": [-52, 0, 0], "Spine.r": [-25, 0, 0], "Chest.r": [-17, 0, 0], "Head.r": [50, 0, 0], ...legL(-18, 6, 74, 42), ...legR(-30, 6, 92, 44), ...L(204, 30, 82, -4), ...R(210, 28, 82, -6) };
const smWhip = { ...AIR, "Hips.p": [0, .0, .02], "Hips.r": [-4, 0, 0], "Spine.r": [4, 0, 0], "Chest.r": [-6, 0, 0], "Head.r": [6, 0, 0], ...legL(58, 8, 74, 10), ...legR(-6, 8, 84, 40), ...L(190, 30, 72, -4), ...R(196, 28, 72, -6) };
const smFall = { ...GUARD, "Hips.p": [.01, -.2, -.08], "Hips.r": [16, 0, 0], "Spine.r": [24, 0, 0], "Chest.r": [6, 0, 0], "Head.r": [-10, 0, 0], ikL: 1, ikR: 1, ...lead(.22, { up: .08, pitch: -8 }), ...rear(-.46, { x: -.04, up: .1, pitch: 44, yaw: -8 }), ...L(136, 14, 90, 0), ...R(142, 12, 90, 0) };
const smBite = { ...GUARD, "Hips.p": [.03, -.46, -.07], "Hips.r": [22, 0, 0], "Spine.r": [44, 4, 0], "Chest.r": [12, 2, 0], "Head.r": [-40, -4, 0], kneeOut: 30, ...lead(.22), ...rear(-.52, { x: -.05, heel: .1, yaw: -8 }), ...L(76, 6, 96, 0), ...R(80, 4, 96, 0) };
const smSink = { ...smBite, "Hips.p": [.03, -.49, -.08], "Spine.r": [48, 6, 0], "Head.r": [-36, -6, 0], ...L(70, 18, 98, 0), ...R(74, 16, 98, 0) };
const smTear = { ...GUARD, "Hips.p": [-.03, -.47, -.14], "Hips.r": [6, -44, 0], "Spine.r": [10, -22, 0], "Chest.r": [0, -8, 0], "Head.r": [-6, 66, 0], kneeOut: 34, ...lead(.22), ...rear(-.52, { x: -.05, heel: .04, yaw: -52 }), ...L(10, 10, 34, 4), ...R(-2, 10, 38, 4) };
const smHorns = { ...smTear, "Hips.p": [-.034, -.42, -.165], "Hips.r": [0, -47, 0], "Spine.r": [-6, -24, 0], "Chest.r": [-12, -9, 0], "Head.r": [8, 68, 0], ...L(10, 22, -36, 0), ...R(-6, 22, -32, 0) };
const smCrest = { ...smHorns, "Hips.p": [-.034, -.43, -.165], ...L(10, 26, -42, 0), ...R(-6, 26, -38, 0) };
const smRise = { ...GUARD, "Hips.p": [-.01, -.2, -.07], "Hips.r": [2, -20, 0], "Spine.r": [8, -11, 0], "Chest.r": [0, -2, 0], "Head.r": [0, 34, 0], kneeOut: 22, ...lead(.18, { up: .02 }), ...rear(-.36, { heel: .03, yaw: -32 }), ...L(46, 70, 58, 6), ...R(38, 76, 56, 10) };

export const STAGE7 = [
  { id: "shadowMoon", name: "Sichelmond", category: "Schattenklan", status: "neu", old: "meteorHammer", oldStage: 4, start: "AIR", end: "GUARD", openHands: true,
    keys: [[0, AIR], [2 * F, smGather, "out"], [5 * F, smBow, "inout"], [8 * F, smHang, "out"], [10 * F, smWhip, "in"], [11 * F, smFall, "linear"], [12 * F, smBite, "linear"], [14 * F, smSink, "out"],
      [17 * F, smTear, "strike"], [20 * F, smHorns, "out"], [23 * F, smCrest, "out"], [27 * F, smRise, "inout"], [31 * F, GUARD, "inout"]],
    markers: { anticipation: 8 * F, footDown: 12 * F, contact: [12 * F, 17 * F], recovery: 22 * F }, chain: { out: 24 * F, in: 0 },
    note: "Der Körper spannt sich in der Luft zur Sichel, schnappt zu und reißt die Klingen nach beiden Seiten. Den Fall macht das Spiel." }
];

/** Clip of the games the checks need in the same pack. */
export const SUPPORT = ["fightIdle"];
export const CATEGORIES = ["Schattenklan"];
export const SEQUENCES = [];

/** Everything the fight packs of the games hold: the set up to stage 6, then the Sichelmond. */
export const GAME = [...BEFORE, ...STAGE7];

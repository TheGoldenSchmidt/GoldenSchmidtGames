/**
 * The Hot Mili in a fight: her own stance, twelve clips of her own and every other fight clip of the
 * games in her stance. She fights with open hands like a fire dancer: palms, backhand and heel instead
 * of fists, long lines, turns on the ball of the foot. Heat is the theme: embers are gathered, thrown
 * and blown out.
 *
 * Ids, durations and markers are those of the shared set (combat-pilot5-poses.mjs): the rules of the
 * games and the shared clock of the Unity port (CombatClips.json) apply to her like to everyone.
 * Pose space as there: in place, 1/30 s, +X the figure's left, +Y up, +Z forward, degrees, hips in metres.
 */
import { GUARD as COMMON } from "./combat-pilot5-poses.mjs";
import { GAME } from "./combat-pilot6-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
/** Hands: the wrist bends back (`flex` > 0: palm to the front of a stretched arm), `open` spreads the fingers, negative closes them. */
const handL = (flex, open = 24, side = 0) => ({ "HandL.r": [0, side, flex], "FingersL.r": [0, 0, open], "ThumbL.r": [0, 0, open > 0 ? 14 : 0] });
const handR = (flex, open = 24, side = 0) => ({ "HandR.r": [0, -side, -flex], "FingersR.r": [0, 0, -open], "ThumbR.r": [0, 0, open > 0 ? -14 : 0] });
const BALL = .14;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });

const legR = (thigh, out, knee, foot = 0, turn = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, turn, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// ---- Her stance, and how it reaches every other clip ------------------------------------------------

// Side-on on the ball of the lead foot, long through the spine. The lead palm feels the way like over a
// flame, the rear hand hangs open beside the temple.
const OPEN = { ...handL(30, 22), ...handR(26, 22) };
export const GUARD = { ...COMMON, "Hips.p": [-.012, -.085, -.02], "Hips.r": [0, -20, 2], "Spine.r": [1, -8, -2], "Chest.r": [-2, -2, 0], "Head.r": [2, 27, 0], kneeOut: 12,
  ...lead(.185, { heel: .03 }), ...rear(-.2, { yaw: -34 }), ...L(74, 44, 76, 4, 50), ...R(46, 98, 78, 8, 34), ...OPEN };

const GROUPS = [
  { names: ["UpperArmL.r", "LowerArmL.r"], with: ["HandL.r", "FingersL.r", "ThumbL.r"], reach: 34 },
  { names: ["UpperArmR.r", "LowerArmR.r"], with: ["HandR.r", "FingersR.r", "ThumbR.r"], reach: 34 },
  { names: ["Hips.r", "Spine.r", "Chest.r", "Head.r"], with: ["Hips.p", "kneeOut"], reach: 26 },
  { names: ["footL", "FootL.r"], with: [], reach: .02 }, { names: ["footR", "FootR.r"], with: [], reach: .02 }
];
/** Hands of a clip away from the stance: relaxed and open, the striking one closed to a fist. */
const RELAXED = { ...handL(8, 12), ...handR(8, 12) };
const fist = limb => limb === "armL" ? handL(0, -70) : limb === "armR" ? handR(0, -70) : {};
/** A pose of the shared set taken over into her stance: the nearer it is to the shared guard, the more. */
export function restance(pose, limb) {
  const out = { ...RELAXED, ...pose, ...RELAXED, ...fist(limb) };
  for (const { names, with: along, reach } of GROUPS) {
    const flat = (p, n) => [].concat(p[n] ?? COMMON[n] ?? 0), far = Math.hypot(...names.flatMap(n => { const to = flat(COMMON, n); return flat(pose, n).map((v, i) => v - (to[i] ?? 0)); }));
    const by = Math.exp(-((far / reach) ** 2));
    if (by < .004) continue;
    for (const n of [...names, ...along]) {
      const now = out[n] ?? COMMON[n] ?? [0, 0, 0], hand = /^(Hand|Fingers|Thumb)/.test(n), shift = [].concat(GUARD[n] ?? [0, 0, 0]), from = hand ? [].concat(now) : [].concat(COMMON[n] ?? [0, 0, 0]);
      const next = [].concat(now).map((v, i) => Math.round((v + (shift[i] - (from[i] ?? 0)) * by) * 1000) / 1000);
      out[n] = Array.isArray(now) ? next : next[0];
    }
  }
  return out;
}
const taken = entry => entry.keys ? { ...entry, keys: entry.keys.map(([t, pose, ...rest]) => [t, restance(pose, /^arm/.test(entry.limb ?? "") ? entry.limb : undefined), ...rest]) } : entry;

// ---- 1 Stance: "Glutstand" ---------------------------------------------------------------------------

// The weight flows back and forth, both hands draw slow, opposite arcs as if they felt the heat.
const giFore = { ...GUARD, "Hips.p": [.012, -.1, .02], "Hips.r": [0, -17, 0], "Spine.r": [3, -7, -1], "Head.r": [3, 23, 0], ...lead(.185, { heel: .016 }), ...rear(-.2, { heel: .02, yaw: -32 }), ...L(80, 36, 78, 0, 58), ...handL(40, 26), ...R(40, 108, 78, 12, 30), ...handR(20, 18) };
const giLift = { ...GUARD, "Hips.p": [-.004, -.07, 0], "Hips.r": [0, -20, 2], "Spine.r": [-1, -8, -2], "Head.r": [0, 27, 0], ...lead(.185, { heel: .036 }), ...L(84, 52, 74, 6, 44), ...handL(22, 18), ...R(54, 98, 76, 6, 38), ...handR(30, 26) };
const giBack = { ...GUARD, "Hips.p": [-.03, -.105, -.05], "Hips.r": [0, -24, 3], "Spine.r": [0, -9, -3], "Head.r": [3, 32, 1], ...lead(.185, { heel: .046 }), ...L(66, 50, 74, 8, 44), ...handL(26, 20), ...R(50, 90, 76, 4, 38), ...handR(32, 26) };

// ---- 2 Jab: "Funkenschlag" ----------------------------------------------------------------------------

// A whip, not a punch: the lead hand winds in front of the rear shoulder, the elbow flies first and the
// back of the open hand snaps out last.
const jaWind = { ...GUARD, "Hips.p": [-.02, -.1, -.03], "Hips.r": [0, -30, 1], "Spine.r": [3, -14, 0], "Head.r": [2, 44, 0], ...L(86, 116, 70, 34, 0), ...handL(-40, 4), ...R(80, 104, 70, 18, 20) };
const jaWhip = { ...GUARD, "Hips.p": [.02, -.105, .05], "Hips.r": [0, -34, 0], "Spine.r": [5, -12, 0], "Head.r": [2, 46, 0], ...lead(.185, { heel: .004 }), ...rear(-.2, { heel: .03, yaw: -30 }), ...L(96, 60, 76, 26, 0), ...handL(-52, 0), ...R(70, 100, 66, 14, 20) };
const jaSnap = { ...GUARD, "Hips.p": [.03, -.11, .09], "Hips.r": [0, -38, -2], "Spine.r": [7, -14, -3], "Head.r": [3, 51, 3], ...lead(.185), ...rear(-.2, { heel: .045, yaw: -28 }), "ShoulderL.r": [0, -12, 6], ...L(97, 2, 82, -28, 0), ...handL(18, 30), ...R(44, 94, 54, 4, 20) };
const jaThrough = { ...jaSnap, "Hips.p": [.032, -.112, .098], ...L(98, 0, 78, -42, 0), ...handL(30, 34) };

// ---- 3 Cross: "Glutstoß" ------------------------------------------------------------------------------

// The rear hand scoops an ember from the hip and throws it on with the heel of the hand; the lead arm
// swings up behind as a counterweight.
const glScoop = { ...GUARD, "Hips.p": [-.04, -.19, -.06], "Hips.r": [0, -34, 2], "Spine.r": [12, -16, 2], "Head.r": [-2, 48, -2], kneeOut: 18, ...lead(.185, { heel: .01 }), ...L(84, 40, 80, 8, 50), ...R(8, 104, 74, -6, -50), ...handR(24, 14) };
const glDrive = { ...GUARD, "Hips.p": [.012, -.17, .03], "Hips.r": [0, 8, 0], "Spine.r": [11, -14, -1], "Head.r": [1, 8, 0], kneeOut: 16, ...lead(.185), ...rear(-.2, { heel: .045, yaw: 6 }), ...L(56, 60, 60, -8, 40), ...R(36, 108, 82, -4, 10), ...handR(50, 16) };
const glPalm = { ...GUARD, "Hips.p": [.04, -.135, .11], "Hips.r": [0, 30, 0], "Spine.r": [11, 16, -4], "Chest.r": [3, 8, -1], "Head.r": [5, -50, 2], kneeOut: 11, ...lead(.185), ...rear(-.2, { heel: .075, yaw: 34 }), "ShoulderR.r": [0, 16, -9],
  ...L(-38, 34, 50, -8, 0), ...handL(-30, 20), ...R(102, 3, 90, -52, 84), ...handR(66, 24) };
const glThrough = { ...glPalm, "Hips.p": [.045, -.138, .125], "Hips.r": [0, 33, 0], "Spine.r": [12, 18, -5], "Head.r": [5, -54, 3], ...L(-50, 28, 46, -8, 0), ...R(103, 1, 90, -55, 84), ...handR(74, 30) };
const glPull = { ...GUARD, "Hips.p": [.03, -.13, .06], "Hips.r": [0, 10, 0], "Spine.r": [8, 6, -2], "Head.r": [3, -14, 0], ...lead(.185, { heel: .01 }), ...rear(-.2, { heel: .045, yaw: 10 }), ...L(20, 50, 66, 0, 30), ...R(94, 60, 82, -14, 60), ...handR(40, 24) };

// ---- 4 Hook: "Backpfeife" -----------------------------------------------------------------------------

// A slap with the whole body: the arm trails wide open, hips and trunk turn through, the flat hand
// arrives last and carries the turn on.
const bpOpen = { ...GUARD, "Hips.p": [-.03, -.13, -.03], "Hips.r": [0, 10, -3], "Spine.r": [2, 20, -5], "Chest.r": [-3, 8, 0], "Head.r": [2, -32, 3], kneeOut: 14, ...lead(.185), ...L(40, 24, 14, -46, 0), ...handL(26, 26), ...R(86, 88, 74, 2, 40) };
const bpTurn = { ...GUARD, "Hips.p": [.02, -.12, .04], "Hips.r": [0, -34, 0], "Spine.r": [6, 6, -2], "Chest.r": [0, 6, 0], "Head.r": [2, 20, 0], kneeOut: 14, ...lead(.185, { heel: .03, yaw: -16 }), "ShoulderL.r": [0, 14, 4], ...L(64, 16, 10, -34, 0), ...handL(34, 26), ...R(60, 84, 70, 0, 30) };
const bpSlap = { ...GUARD, "Hips.p": [.03, -.115, .08], "Hips.r": [0, -66, 3], "Spine.r": [8, -20, 3], "Chest.r": [2, -8, 0], "Head.r": [2, 82, -3], kneeOut: 12, ...lead(.185, { heel: .055, yaw: -30 }), ...rear(-.2, { heel: .01, yaw: -30 }), "ShoulderL.r": [0, -10, 6], ...L(90, 8, 14, -8, 0), ...handL(6, 22), ...R(24, 84, 52, -14, 20) };
const bpThrough = { ...bpSlap, "Hips.r": [0, -78, 5], "Spine.r": [9, -28, 5], "Head.r": [2, 100, -5], ...L(92, 12, 18, 22, 0), ...handL(-22, 12), ...R(10, 78, 46, -18, 20) };
const bpEnd = { ...GUARD, "Hips.p": [.016, -.115, .05], "Hips.r": [0, -58, 4], "Spine.r": [6, -22, 3], "Head.r": [2, 78, -4], ...lead(.185, { heel: .05, yaw: -24 }), ...L(88, 66, 56, 30, 10), ...handL(-10, 12), ...R(50, 88, 58, -4, 26) };

// ---- 5 Uppercut: "Stichflamme" ------------------------------------------------------------------------

// Down over the embers, then the flame shoots up: legs, trunk and the open rear hand in one line.
const sfDip = { ...GUARD, "Hips.p": [-.02, -.33, -.05], "Hips.r": [6, -34, 4], "Spine.r": [24, -16, 6], "Chest.r": [4, -4, 0], "Head.r": [-18, 46, -6], kneeOut: 26, ...lead(.185, { heel: .01 }), ...rear(-.2, { heel: .04 }), ...L(70, 56, 68, 0, 40), ...R(14, 34, 84, 10, -70), ...handR(20, 10) };
const sfRise = { ...GUARD, "Hips.p": [.012, -.16, .04], "Hips.r": [2, 4, 0], "Spine.r": [8, 2, -2], "Head.r": [-8, 0, 0], kneeOut: 14, ...lead(.185, { heel: .02 }), ...rear(-.2, { heel: .06, yaw: 0 }), ...L(40, 40, 60, -8, 20), ...R(70, 62, 86, -4, -40), ...handR(28, 12) };
const sfFlame = { ...GUARD, "Hips.p": [.03, .012, .09], "Hips.r": [-3, 22, 0], "Spine.r": [-6, 10, 5], "Chest.r": [-4, 6, 3], "Head.r": [-18, -22, -6], kneeOut: 6, ...lead(.185, { heel: .075 }), ...rear(-.2, { heel: .11, yaw: 22 }), "ShoulderR.r": [0, 6, -20],
  ...L(-22, 20, 58, -6, 0), ...handL(-46, 20), ...R(160, 8, 90, -14, -60), ...handR(18, 20) };
const sfTop = { ...sfFlame, "Hips.p": [.03, .02, .095], "Spine.r": [-8, 10, 6], "Head.r": [-24, -22, -6], "ShoulderR.r": [0, 6, -26], ...L(-30, 14, 56, -6, 0), ...handL(-56, 24), ...R(174, 4, 90, -12, -60), ...handR(36, 34) };
const sfFall = { ...GUARD, "Hips.p": [.02, -.05, .05], "Hips.r": [0, 8, 0], "Spine.r": [-2, 4, 2], "Head.r": [-8, -8, -2], ...lead(.185, { heel: .05 }), ...rear(-.2, { heel: .05, yaw: 4 }), ...L(20, 30, 66, 0, 30), ...handL(-10, 22), ...R(140, 44, 84, 0, -20), ...handR(20, 26) };

// ---- 6 Front kick: "Absatzstoß" -----------------------------------------------------------------------

// The leg of the approved front kick, the heel turned to the target; trunk and arms open like a fan.
const FRONT = GAME.find(e => e.id === "kickFront");
const HEEL = {
  4: { "Spine.r": [-6, -16, 6], "Head.r": [4, 18, -4], ...L(86, 52, 60, 4, 50), ...handL(30, 24), ...R(60, 96, 50, 6, 20), ...handR(20, 20) },
  6: { "Spine.r": [-18, -18, 7], "Head.r": [6, 20, -4], ...L(92, 20, 46, -6, 40), ...handL(20, 26), ...R(30, 70, 34, -20, 10), ...handR(10, 20) },
  7: { "Spine.r": [-25, -18, 8], "Head.r": [20, 18, -6], "FootR.r": [-24, 0, 0], ...L(96, 6, 40, -14, 30), ...handL(10, 30), ...R(20, 24, 12, -40, 0), ...handR(34, 28) },
  8: { "Spine.r": [-28, -18, 8], "Head.r": [21, 18, -6], "FootR.r": [-26, 0, 0], ...L(98, 4, 38, -16, 30), ...handL(6, 32), ...R(16, 16, 8, -44, 0), ...handR(40, 30) },
  12: { "Spine.r": [-8, -14, 6], "Head.r": [6, 16, -4], ...L(88, 36, 60, 0, 44), ...handL(26, 24), ...R(54, 76, 40, -8, 16), ...handR(24, 24) },
  14: { "Spine.r": [-6, -12, 5], "Head.r": [6, 14, -4], ...L(82, 44, 68, 2, 48), ...handL(28, 22), ...R(72, 90, 54, 4, 24), ...handR(26, 22) }
};

// ---- 7 Roundhouse: "Flammenrad" -----------------------------------------------------------------------

// A whole turn on the ball of the lead foot with the knee drawn in; the head overtakes the body and finds
// the target, then the leg opens out of the turn and strikes in front with the heel.
/** Turned by `yaw`: the feet of a pose follow the hips by a third (see the solver), so a planted foot needs the rest. */
const spin = (yaw, foot, pose = {}) => ({ "Hips.r": [0, yaw, 0], ...pose, footL: [.047, .05, .185], "FootL.r": [onBall(.05), foot - .35 * yaw, 0] });
const frWind = { ...GUARD, "Hips.p": [.01, -.14, .02], "Hips.r": [0, 4, 0], "Spine.r": [4, 14, 0], "Head.r": [2, -16, 0], kneeOut: 14, ...lead(.185), ...rear(-.2, { heel: .03, yaw: -14 }), ...L(70, 60, 40, -20, 30), ...R(80, 66, 80, -20, 40) };
const frTurn = { ...GUARD, ...spin(-96, -84), "Hips.p": [.03, -.1, .1], "Spine.r": [2, -28, 0], "Chest.r": [0, -10, 0], "Head.r": [2, -34, 0], kneeOut: 10, ...rear(-.1, { heel: .09, up: .02, yaw: -44 }), ...L(76, 74, 62, 34, 30), ...R(44, 90, 50, 0, 20) };
const frBack = { ...GUARD, ...spin(-236, -218), "Hips.p": [.045, -.065, .165], "Hips.r": [2, -236, -8], "Spine.r": [4, -24, -4], "Chest.r": [0, -8, 0], "Head.r": [4, -52, 0], kneeOut: 6, ...legR(52, 28, 96, 6), ...L(70, 82, 62, 28, 30), ...R(30, 70, 30, -20, 10) };
const frReach = { ...GUARD, ...spin(-286, -268), "Hips.p": [.05, -.05, .165], "Hips.r": [-2, -286, -8], "Spine.r": [-4, -20, -2], "Chest.r": [0, -4, 0], "Head.r": [6, -36, 4], kneeOut: 6, ...legR(76, 46, 60, -8), ...L(74, 40, 40, 0, 20), ...handL(20, 24), ...R(20, 40, 20, -26, 0) };
const frHeel = { ...GUARD, ...spin(-326, -306), "Hips.p": [.05, -.04, .15], "Hips.r": [-6, -326, -4], "Spine.r": [-18, -20, 2], "Chest.r": [-2, -4, 0], "Head.r": [16, 0, 2], kneeOut: 6, ...legR(96, 26, 3, -18), ...L(88, 10, 22, -20, 20), ...handL(14, 30), ...R(18, 14, 6, -40, 0), ...handR(30, 28) };
const frThrough = { ...frHeel, ...spin(-342, -324), "Hips.r": [-6, -342, -2], "Spine.r": [-20, -16, 2], "Head.r": [17, 6, 2], ...legR(98, 12, 6, -18) };
const frFold = { ...GUARD, ...spin(-366, -350), "Hips.p": [.035, -.075, .1], "Hips.r": [0, -366, -2], "Spine.r": [-2, -8, 0], "Head.r": [4, 20, 0], kneeOut: 8, ...legR(66, 8, 92, 6), ...L(74, 46, 62, 0, 40), ...handL(28, 24), ...R(60, 74, 58, 0, 24), ...handR(26, 24) };
const ROUND = -360, turned = (pose, by = ROUND) => ({ ...pose, "Hips.r": [pose["Hips.r"][0], pose["Hips.r"][1] + by, pose["Hips.r"][2]], "FootL.r": [pose["FootL.r"][0], pose["FootL.r"][1] + by * .65, 0], "FootR.r": [pose["FootR.r"][0], pose["FootR.r"][1] + by * .65, 0] });
const frLand = turned({ ...GUARD, "Hips.p": [.0, -.12, -.01], "Hips.r": [0, -14, 0], "Spine.r": [4, -8, -1], kneeOut: 14, ...lead(.185, { heel: .02 }), ...rear(-.2, { heel: .03, yaw: -30 }) });
const frSet = turned({ ...GUARD, "Hips.p": [.025, -.11, .05], "Hips.r": [0, -2, -4], "Spine.r": [3, -8, -3], ...lead(.185, { heel: .03 }), ...rear(-.12, { up: .12, pitch: 26, yaw: -26 }) });

// ---- 8 Shoulder charge: "Hitzewelle" -------------------------------------------------------------------

// Both hands gather the heat at the rear hip, then a long lunge pushes it on with both palms.
const hwGather = { ...GUARD, "Hips.p": [-.05, -.2, -.1], "Hips.r": [2, -34, 2], "Spine.r": [13, -18, 3], "Chest.r": [2, -4, 0], "Head.r": [-4, 52, -3], kneeOut: 12, ...lead(.185, { heel: .04 }), ...L(50, 66, 76, 38, 70), ...handL(14, 16), ...R(2, 96, 80, 18, -70), ...handR(16, 16) };
const hwStride = { ...GUARD, "Hips.p": [-.01, -.22, .08], "Hips.r": [2, -34, 0], "Spine.r": [14, -10, 0], "Head.r": [-4, 42, -1], kneeOut: 18, ...lead(.3, { up: .06, pitch: -14 }), ...rear(-.22, { heel: .06, yaw: -24 }), ...L(54, 96, 78, 24, 40), ...handL(56, 18), ...R(34, 104, 78, 4, 40), ...handR(56, 18) };
const hwWave = { ...GUARD, "Hips.p": [.01, -.25, .27], "Hips.r": [4, -6, 0], "Spine.r": [15, -2, 0], "Chest.r": [4, 0, 0], "Head.r": [-6, 8, 0], kneeOut: 10, ...lead(.42), ...rear(-.24, { heel: .1, yaw: -14 }), "ShoulderL.r": [0, -16, 8], "ShoulderR.r": [0, 16, -8],
  ...L(100, 5, 86, -4, 86), ...handL(68, 24), ...R(100, 5, 86, -4, 86), ...handR(68, 24) };
const hwOn = { ...hwWave, "Hips.p": [.012, -.26, .3], "Spine.r": [18, -2, 0], ...L(101, 2, 86, -10, 86), ...handL(76, 32), ...R(101, 2, 86, -10, 86), ...handR(76, 32) };
const hwHold = { ...hwWave, "Hips.p": [.008, -.235, .22], "Spine.r": [13, -3, 0], ...L(94, 24, 84, -2, 76), ...handL(56, 26), ...R(94, 30, 82, 0, 70), ...handR(52, 26) };
const hwBack = { ...GUARD, "Hips.p": [0, -.15, .08], "Hips.r": [2, -14, 0], "Spine.r": [7, -6, 0], "Head.r": [0, 20, 0], kneeOut: 14, ...lead(.29, { up: .04, pitch: 4 }), ...rear(-.2, { heel: .04, yaw: -28 }), ...L(82, 46, 80, 2, 60), ...R(92, 76, 76, 8, 50) };

// ---- 9 Charging: "Glut sammeln", 10 the charged blow: "Supernova" ----------------------------------------

// Two palms around an ember beside the rear hip. It grows and pushes the hands apart, they turn around it.
export const CHARGE = { ...GUARD, "Hips.p": [-.06, -.2, -.1], "Hips.r": [0, -36, 2], "Spine.r": [10, -20, 3], "Chest.r": [2, -6, 0], "Head.r": [-2, 58, -5], kneeOut: 10, ...lead(.24, { heel: .02, yaw: 4 }), ...rear(-.22, { yaw: -44 }),
  ...L(52, 66, 74, 40, 80), ...handL(10, 16), ...R(6, 92, 80, 22, -80), ...handR(12, 16) };
const chLow = { ...CHARGE, "Hips.p": [-.07, -.25, -.13], "Hips.r": [1, -40, 3], "Spine.r": [11, -23, 5], "Head.r": [-2, 65, -7], ...L(62, 66, 70, 34, 70), ...handL(20, 22), ...R(0, 84, 78, 16, -86), ...handR(22, 22) };
const chTurn = { ...CHARGE, "Hips.p": [-.074, -.255, -.135], "Hips.r": [1, -42, 3], "Spine.r": [10, -25, 5], "Head.r": [-2, 68, -7], ...L(44, 60, 66, 26, 20), ...handL(24, 26), ...R(26, 82, 66, 0, -20), ...handR(26, 26) };
const chHigh = { ...CHARGE, "Hips.p": [-.064, -.215, -.11], "Hips.r": [0, -38, 2], "Spine.r": [9, -21, 4], "Head.r": [-2, 61, -6], ...L(50, 60, 70, 32, 60), ...handL(16, 20), ...R(16, 90, 72, 10, -60), ...handR(18, 20) };
// The ember is carried round the hip and bursts out of both palms.
const snLift = { ...GUARD, "Hips.p": [-.04, -.15, -.06], "Hips.r": [0, -28, 2], "Spine.r": [6, -14, 2], "Head.r": [0, 42, -3], kneeOut: 12, ...L(64, 60, 74, 24, 66), ...handL(18, 18), ...R(26, 92, 78, 14, -20), ...handR(18, 18) };
const snDrive = { ...GUARD, "Hips.p": [-.02, -.27, .0], "Hips.r": [3, -28, 0], "Spine.r": [15, -20, 3], "Chest.r": [2, -4, 0], "Head.r": [-6, 46, -2], kneeOut: 12, ...lead(.24), ...rear(-.22, { heel: .05, yaw: -26 }), ...L(40, 88, 80, 24, 50), ...handL(46, 14), ...R(10, 104, 80, 8, 30), ...handR(50, 14) };
const snBurst = { ...GUARD, "Hips.p": [.02, -.23, .31], "Hips.r": [5, 10, 0], "Spine.r": [16, 4, 0], "Chest.r": [4, 2, 0], "Head.r": [-8, -14, 0], kneeOut: 8, ...lead(.24), ...rear(-.22, { heel: .12, yaw: 6 }), "ShoulderL.r": [0, -18, 10], "ShoulderR.r": [0, 20, -10],
  ...L(102, 4, 84, -6, 86), ...handL(70, 26), ...R(102, 2, 88, -22, 86), ...handR(72, 28) };
const snOut = { ...snBurst, "Hips.p": [.02, -.24, .335], "Spine.r": [18, 4, 0], "Head.r": [-10, -14, 0], ...L(103, 2, 76, -16, 86), ...handL(78, 36), ...R(103, 2, 80, -32, 86), ...handR(78, 36) };
const snWide = { ...GUARD, "Hips.p": [.02, -.22, .25], "Hips.r": [4, 4, 0], "Spine.r": [6, 2, 0], "Chest.r": [0, 0, 0], "Head.r": [-6, -4, 0], kneeOut: 10, ...lead(.24), ...rear(-.2, { heel: .08, yaw: -4 }), ...L(96, 14, 38, -20, 60), ...handL(54, 30), ...R(96, 14, 42, -26, 60), ...handR(54, 30) };
const snBack = { ...GUARD, "Hips.p": [.006, -.14, .08], "Hips.r": [0, -10, 0], "Spine.r": [3, -4, 0], "Head.r": [1, 14, 0], ...lead(.22, { up: .02 }), ...rear(-.2, { heel: .03, yaw: -24 }), ...L(84, 38, 64, -4, 54), ...R(94, 66, 60, 0, 44) };

// ---- 11 Special: "Feuerring" (sunPulse) ------------------------------------------------------------------

// A pirouette winds the ring up over the head, both arms bring it down and drive it out.
const rgLow = { ...GUARD, "Hips.p": [-.03, -.24, -.05], "Hips.r": [2, 10, -2], "Spine.r": [20, 12, 0], "Head.r": [-12, -18, 0], kneeOut: 22, ...lead(.185), ...rear(-.2, { heel: .02, yaw: -20 }), ...L(38, 46, 82, 34, -40), ...handL(10, 12), ...R(38, 46, 82, 34, -40), ...handR(10, 12) };
const rgUp = { ...GUARD, ...spin(-96, -84), "Hips.p": [.04, -.03, .11], "Spine.r": [-4, -14, 0], "Head.r": [-4, -30, 0], kneeOut: 4, ...legR(48, 22, 100, 28, 0), ...L(128, 44, 62, 8, -20), ...handL(16, 22), ...R(128, 44, 62, 8, -20), ...handR(16, 22) };
const rgTop = { ...GUARD, ...spin(-262, -244), "Hips.p": [.045, .0, .165], "Spine.r": [-6, -8, 0], "Head.r": [-6, -24, 0], kneeOut: 4, ...legR(56, 26, 112, 28, 0), ...L(166, 34, 70, 6, -20), ...handL(20, 24), ...R(166, 34, 70, 6, -20), ...handR(20, 24) };
const rgCome = { ...GUARD, ...spin(-340, -326), "Hips.p": [.04, -.01, .14], "Spine.r": [-10, -4, 0], "Head.r": [2, 6, 0], kneeOut: 6, ...legR(50, 16, 90, 20, 0), ...L(172, 22, 72, 4, 0), ...handL(30, 26), ...R(172, 22, 72, 4, 0), ...handR(30, 26) };
const rgSet = turned({ ...GUARD, "Hips.p": [.02, -.15, .06], "Hips.r": [0, -12, 0], "Spine.r": [2, -4, 0], "Head.r": [2, 14, 0], kneeOut: 12, ...lead(.185, { heel: .02 }), ...rear(-.18, { up: .05, pitch: 24, yaw: -20 }), ...L(140, 40, 70, 4, 40), ...handL(40, 24), ...R(140, 40, 70, 4, 40), ...handR(40, 24) });
const rgDrive = turned({ ...GUARD, "Hips.p": [.02, -.25, .14], "Hips.r": [3, -4, 0], "Spine.r": [15, 0, 0], "Chest.r": [3, 0, 0], "Head.r": [-6, 4, 0], kneeOut: 18, ...lead(.185), ...rear(-.2, { heel: .07, yaw: -12 }), "ShoulderL.r": [0, -14, 8], "ShoulderR.r": [0, 14, -8],
  ...L(94, 4, 84, -6, 86), ...handL(70, 28), ...R(94, 4, 84, -6, 86), ...handR(70, 28) });
const rgRing = { ...rgDrive, "Hips.p": [.02, -.265, .15], "Spine.r": [13, 0, 0], ...L(92, 4, 40, -26, 80), ...handL(66, 34), ...R(92, 4, 40, -26, 80), ...handR(66, 34) };
const rgWide = { ...rgDrive, "Hips.p": [.018, -.25, .13], "Spine.r": [6, 0, 0], ...L(88, 10, 14, -36, 70), ...handL(56, 34), ...R(88, 10, 14, -36, 70), ...handR(56, 34) };
const rgBack = turned({ ...GUARD, "Hips.p": [0, -.14, .03], "Spine.r": [4, -6, 0], ...rear(-.2, { heel: .02, yaw: -30 }), ...L(78, 34, 56, -8, 56), ...R(88, 70, 52, -4, 40) });

// ---- 12 Victory: "Streichholz" -----------------------------------------------------------------------------

// The forearm is the box, the finger the match: struck, held up, blown out.
const POINT = { "FingersR.r": [0, 0, 4], "ThumbR.r": [0, 0, 24] };
const stStand = { ...GUARD, "Hips.p": [0, -.035, -.02], "Hips.r": [0, -16, 0], "Spine.r": [-2, -4, 0], "Chest.r": [-2, 0, 0], kneeOut: 6, ...lead(.185, { heel: .012 }), ...rear(-.2, { yaw: -34 }) };
const stSet = { ...stStand, "Hips.p": [-.01, -.09, -.02], "Hips.r": [0, -24, 0], "Spine.r": [8, -10, 0], "Head.r": [14, 16, 4], kneeOut: 10, ...L(40, 74, 80, 44, 60), ...handL(0, 6), ...R(46, 78, 78, 24, 40), ...handR(0, 8) };
const stStrike = { ...stStand, "Hips.r": [0, -6, 0], "Spine.r": [-4, 2, 0], "Chest.r": [-4, 0, 0], "Head.r": [-10, -4, -4], ...L(26, 82, 82, 46, 60), ...handL(0, 10), ...R(150, 26, 72, -8, 10), ...handR(8, 6), ...POINT };
const stLight = { ...stStrike, "Hips.p": [.004, -.03, -.02], "Hips.r": [0, -12, 0], "Spine.r": [-3, -3, 0], "Head.r": [-8, 4, -4], ...L(24, 84, 84, 48, 60), ...handL(0, 10), ...R(112, 58, 78, 2, 10), ...handR(4, 6), ...POINT };
const stDraw = { ...stLight, "Spine.r": [-6, -4, 0], "Chest.r": [-6, 0, 0], "Head.r": [-8, 6, 2], ...R(60, 100, 82, 14, 20), ...handR(-6, 4), ...POINT };
const stBlow = { ...stLight, "Hips.p": [.006, -.05, .0], "Spine.r": [7, -4, 0], "Chest.r": [4, 0, 0], "Head.r": [8, 8, 2], ...R(52, 98, 82, 14, 20), ...handR(-6, 4), ...POINT };
const stOut = { ...stLight, "Spine.r": [-3, -4, 0], "Head.r": [-6, 12, 3], ...R(58, 92, 74, -2, 20), ...handR(24, 26) };
export const VICTORY = { ...stLight, "Hips.p": [-.012, -.035, -.03], "Hips.r": [0, -20, 2], "Spine.r": [-4, -6, -1], "Chest.r": [-3, 0, 0], "Head.r": [-7, 24, 3], ...L(26, 84, 84, 46, 60), ...handL(0, 8), ...R(40, 110, 76, 2, 24), ...handR(36, 24) };

// ---- Entries ------------------------------------------------------------------------------------------------

/** Her own clip in place of the shared one: id, length, markers, chain and limb stay the shared ones. */
const own = (id, name, note, keys, more = {}) => {
  const shared = GAME.find(e => e.id === id), { lag, old, oldStage, status, category, ...rest } = shared;
  const all = keys.map(([f, ...k]) => [f * F, ...k]);
  if (Math.abs(all.at(-1)[0] - shared.keys.at(-1)[0]) > 1e-6) throw new Error(`${id}: Länge weicht ab`);
  return { ...rest, name, note, keys: all, status: "neu", old: null, ...more };
};
export const MILI = [
  own("fightIdle", "Glutstand", "Kampfhaltung: seitlich auf dem Ballen, beide offenen Hände fühlen langsam über die Glut.", [[0, GUARD], [8, giFore, "inout"], [15, giLift, "inout"], [23, giBack, "inout"], [30, GUARD, "inout"]], { category: "Haltung und Aufladen" }),
  own("charge", "Glut sammeln", "Aufladen: zwei Handflächen kreisen um eine Glutkugel an der hinteren Hüfte, die immer größer wird.", [[0, CHARGE], [6, chLow, "inout"], [12, chTurn, "inout"], [18, chHigh, "inout"], [24, CHARGE, "inout"]], { category: "Haltung und Aufladen" }),
  own("cheer", "Streichholz", "Sieg: Finger am Unterarm anreißen, hochhalten, auspusten.", [[0, GUARD], [5, stSet, "inout"], [9, stStrike, "strike"], [13, stLight, "out"], [17, stDraw, "inout"], [21, stBlow, "in"], [25, stOut, "inout"], [30, VICTORY, "inout"]], { category: "Haltung und Aufladen" }),
  own("punch", "Funkenschlag", "Jab: kein Fauststoß, sondern ein Peitschenhieb mit dem Handrücken.", [[0, GUARD], [2, jaWind, "inout"], [3, jaWhip, "in"], [4, jaSnap, "linear"], [5, jaThrough, "out"], [9, { ...GUARD, ...L(86, 58, 76, 10, 40) }, "inout"], [13, GUARD, "inout"]], { category: "Schläge" }),
  own("cross", "Glutstoß", "Gerade: von der Hüfte schöpfen und mit dem Handballen nach vorn schleudern.", [[0, GUARD], [2, glScoop, "inout"], [3.5, glDrive, "in"], [5, glPalm, "linear"], [6, glThrough, "out"], [8, glThrough, "linear"], [11, glPull, "inout"], [17, GUARD, "inout"]], { category: "Schläge" }),
  own("hook", "Backpfeife", "Haken: eine Ohrfeige mit dem ganzen Körper, die Hand kommt zuletzt.", [[0, GUARD], [4, bpOpen, "inout"], [5, bpTurn, "in"], [6, bpSlap, "linear"], [7, bpThrough, "out"], [10, bpEnd, "inout"], [17, GUARD, "inout"]], { category: "Schläge" }),
  own("uppercut", "Stichflamme", "Aufwärtshaken: tief über die Glut, dann in einer Linie nach oben schießen.", [[0, GUARD], [4, sfDip, "inout"], [6, sfRise, "in"], [7, sfFlame, "linear"], [8, sfTop, "out"], [11, sfTop, "linear"], [15, sfFall, "inout"], [20, GUARD, "inout"]], { category: "Schläge" }),
  own("kickFront", "Absatzstoß", "Frontkick: der Absatz voran, Rumpf und Arme öffnen sich wie ein Fächer.", FRONT.keys.map(([t, pose, ease]) => { const f = Math.round(t / F), base = restance(pose); return [f, HEEL[f] ? { ...base, ...HEEL[f] } : base, ease]; }), { category: "Schläge" }),
  own("roundhouseKick", "Flammenrad", "Rundtritt: ganze Drehung auf dem Ballen, aus der das Bein nach vorn peitscht, der Absatz voran.", [[0, GUARD], [3, frWind, "inout"], [6, frTurn, "in"], [7, { ...frTurn, ...spin(-142, -126), ...legR(34, 14, 80, 10), "Hips.p": [.036, -.085, .13], "Hips.r": [2, -142, -4] }, "linear"], [9, frBack, "linear"], [10, frReach, "linear"], [11, frHeel, "linear"], [12, frThrough, "linear"], [17, frFold, "out"], [18, frSet, "linear"], [22, frLand, "out"], [28, turned(GUARD), "inout"]], { category: "Schläge" }),
  own("shoulder", "Hitzewelle", "Rempler: Hitze an der Hüfte sammeln, dann im langen Ausfallschritt mit beiden Handflächen vor sich herschieben.", [[0, GUARD], [4, hwGather, "inout"], [6, hwStride, "in"], [8, hwWave, "strike"], [10, hwOn, "out"], [13, hwHold, "inout"], [16, hwBack, "inout"], [20, GUARD, "inout"]], { category: "Schläge" }),
  own("superPunch", "Supernova", "Superschlag: die gesammelte Glut bricht aus beiden Händen.", [[0, GUARD], [3, snLift, "inout"], [6, CHARGE, "inout"], [8, snDrive, "in"], [11, snBurst, "strike"], [12, snOut, "out"], [15, snWide, "inout"], [19, snBack, "inout"], [23, GUARD, "inout"]], { category: "Spezial" }),
  own("sunPulse", "Feuerring", "Spezial: eine Pirouette wickelt den Feuerring über dem Kopf auf, beide Hände treiben ihn auseinander.", [[0, GUARD], [6, rgLow, "inout"], [9, { ...rgLow, ...spin(-30, -26), "Hips.p": [.0, -.17, .04], "Hips.r": [0, -30, 0], "Spine.r": [8, -6, 0], "Head.r": [-6, 4, 0], ...rear(-.12, { up: .06, pitch: 26, yaw: -26 }), ...L(84, 52, 74, 20, -30), ...R(84, 52, 74, 20, -30) }, "in"], [10, { ...rgUp, ...spin(-58, -48), "Hips.p": [.02, -.09, .08], ...legR(40, 16, 84, 20), ...L(100, 50, 68, 14, -26), ...R(100, 50, 68, 14, -26) }, "linear"], [12, rgUp, "linear"], [15, rgTop, "linear"], [17, rgCome, "linear"], [18, rgSet, "linear"], [21, rgDrive, "strike"], [23, rgRing, "out"], [26, rgWide, "out"], [30, rgBack, "inout"], [36, turned(GUARD), "inout"]], { category: "Spezial" })
];
export const CATEGORIES = ["Haltung und Aufladen", "Schläge", "Spezial"];
export const SEQUENCES = [
  { id: "funken", name: "Funkenschlag → Glutstoß → Backpfeife", steps: ["punch", "cross", "hook"], reactions: ["hitLight", "hitLight", "hit"], blend: .07 },
  { id: "flamme", name: "Glutstoß → Stichflamme", steps: ["cross", "uppercut"], reactions: ["hitLight", "hit"], blend: .07 },
  { id: "rad", name: "Backpfeife → Flammenrad", steps: ["hook", "roundhouseKick"], reactions: ["hitLight", "knockdown"], blend: .07 }
];

/** Everything her pack holds, in the order of the shared packs. */
const set = GAME.map(e => MILI.find(m => m.id === e.id) ?? taken(e));
export { set as GAME };

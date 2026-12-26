/**
 * Combat animation pilot, stage 8 (docs/minigames/kampfanimationen-pilot.md): the six specials both factions of Golden
 * Kombat had from the start and played with borrowed clips before (throw, parry and hook, uppercut, cross, the slide of
 * the jumping games). Same pose space, timing and rules as the older stages: +X the figure's left, +Y up, +Z forward,
 * degrees, hips in metres, orthodox stance, every clip in place, times on 1/30 s frames.
 *
 * `contact` is the moment the rules act (shared/matches/goldenKombat.ts, read only): the shot leaves the hand, the shield
 * stands, the blow lands. The Kronensturz ends in the pose the game holds until the landing (CROWNFALL); the
 * Schattenschritt holds the whole way through the floor. The two moves of the Flammenteufel are The Hot Mili's own
 * (mili-fight-poses.mjs).
 */
import { AIR } from "./combat-pilot-poses.mjs";
import { GUARD } from "./combat-pilot5-poses.mjs";
import { GAME as BEFORE } from "./combat-pilot7-poses.mjs";

const F = 1 / 30;
const L = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [twist, -bend, 0] });
const R = (swing, bend, down = 76, inward = 19, twist = 0) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [twist, bend, 0] });
/** The wrist bends back: the palm of a stretched arm faces forward. */
const palms = flex => ({ "HandL.r": [0, 0, flex], "HandR.r": [0, 0, -flex] });
const BALL = .14, RAD = Math.PI / 180;
const onBall = (lift, max = 40) => Math.min(max, Math.asin(Math.min(1, lift / BALL)) * 180 / Math.PI);
const lead = (z, { x = .047, heel = 0, up = 0, pitch = onBall(heel), yaw = 0 } = {}) => ({ footL: [x, heel + up, z], "FootL.r": [pitch, yaw, 0] });
const rear = (z, { x = -.05, heel = 0, up = 0, pitch = onBall(heel), yaw = -24 } = {}) => ({ footR: [x, heel + up, z], "FootR.r": [pitch, yaw, 0] });
const legL = (thigh, out, knee, foot = 0) => ({ ikL: 0, "UpperLegL.r": [-thigh, 0, out], "LowerLegL.r": [knee, 0, 0], "FootL.r": [foot, 0, 0] });
const legR = (thigh, out, knee, foot = 0) => ({ ikR: 0, "UpperLegR.r": [-thigh, 0, -out], "LowerLegR.r": [knee, 0, 0], "FootR.r": [foot, 0, 0] });

// ---- Garde ----------------------------------------------------------------------------------------

// Goldtaler: a discus. The body turns away over the rear leg with the arm stretched far behind, the front hand aims; then
// the hips open first, the arm swings flat round the body and lets go at chest height, and the turn carries it across.
const gtTurn = { ...GUARD, "Hips.p": [-.05, -.2, -.09], "Hips.r": [2, -44, 3], "Spine.r": [8, -24, 4], "Chest.r": [0, -8, 2], "Head.r": [-2, 70, -6], kneeOut: 26, ...lead(.2, { heel: .03 }), ...rear(-.22, { yaw: -44 }),
  ...L(88, 8, 80, 0), ...R(0, 26, 16, -34) };
const gtDeep = { ...gtTurn, "Hips.p": [-.07, -.3, -.15], "Hips.r": [4, -56, 5], "Spine.r": [15, -32, 7], "Head.r": [-8, 86, -9], ...lead(.24, { heel: .04, up: .02 }), ...L(94, 2, 82, -6), ...R(0, 10, 32, -52) };
const gtOpen = { ...GUARD, "Hips.p": [.0, -.24, .05], "Hips.r": [3, 14, 0], "Spine.r": [11, -18, 2], "Chest.r": [2, -8, 0], "Head.r": [-2, 6, 0], kneeOut: 20, ...lead(.32), ...rear(-.2, { heel: .05, yaw: 0 }),
  ...L(50, 60, 40, -30), ...R(0, 22, 20, -26) };
const gtThrow = { ...GUARD, "Hips.p": [.04, -.2, .16], "Hips.r": [3, 36, 0], "Spine.r": [10, 18, -4], "Chest.r": [2, 8, -2], "Head.r": [0, -56, 4], kneeOut: 14, ...lead(.32), ...rear(-.2, { heel: .09, yaw: 34 }),
  "ShoulderR.r": [0, 14, -4], ...L(-20, 74, 44, -14), ...R(0, 6, -4, 32) };
const gtAcross = { ...gtThrow, "Hips.p": [.045, -.21, .18], "Hips.r": [4, 46, 2], "Spine.r": [13, 26, -8], "Head.r": [0, -70, 6], "ShoulderR.r": [0, 20, -2], ...L(-34, 62, 40, -18), ...R(0, 34, 6, 84) };
const gtStay = { ...GUARD, "Hips.p": [.03, -.19, .12], "Hips.r": [2, 26, 0], "Spine.r": [9, 14, -2], "Chest.r": [2, 4, 0], "Head.r": [0, -40, 2], kneeOut: 18, ...lead(.32), ...rear(-.2, { heel: .05, yaw: 14 }), ...L(24, 84, 60, 0), ...R(40, 78, 50, 58) };
const gtBack = { ...GUARD, "Hips.p": [.012, -.15, .05], "Hips.r": [1, 2, 0], "Spine.r": [8, 2, 0], "Head.r": [2, -2, 0], ...lead(.24, { up: .03 }), ...rear(-.2, { heel: .024, yaw: -10 }), ...L(52, 92, 78, 8), ...R(74, 86, 76, 24) };

// Goldschild: one step, one stamp, and both palms push a sun out of the chest. The whole body stands behind it like
// a wall, wide and low, and leans in against every blow until the shield fades.
const suSet = { ...GUARD, "Hips.p": [0, -.24, .06], "Hips.r": [3, -4, 0], "Spine.r": [12, -2, 0], "Chest.r": [2, 0, 0], "Head.r": [-6, 6, 0], kneeOut: 30, ...lead(.31), ...rear(-.26, { yaw: -34 }), ...palms(66),
  ...L(86, 40, 78, 15), ...R(86, 42, 78, 15) };
const suBrace = { ...suSet, "Hips.p": [0, -.27, .085], "Spine.r": [16, -2, 0], "Head.r": [-9, 6, 0], ...palms(72), ...L(90, 16, 80, 15), ...R(90, 18, 80, 15) };
const suBreathe = { ...suSet, "Hips.p": [0, -.255, .07], "Spine.r": [14, -3, 0], "Head.r": [-8, 7, 0], ...L(88, 26, 79, 15), ...R(88, 28, 79, 15) };
const suFade = { ...GUARD, "Hips.p": [0, -.18, .03], "Hips.r": [1, -6, 0], "Spine.r": [9, -4, 0], "Head.r": [-2, 10, 0], kneeOut: 22, ...lead(.26, { up: .03 }), ...rear(-.22, { heel: .02, yaw: -26 }), ...palms(20), ...L(74, 70, 72, 6), ...R(80, 72, 74, 10) };

// The counter: the caught blow goes back through the front palm. Hips and shoulder ram in behind it, the
// other fist is torn back to the hip.
const coRam = { ...GUARD, "Hips.p": [.03, -.25, .2], "Hips.r": [4, -52, 0], "Spine.r": [12, -20, 4], "Chest.r": [2, -8, 2], "Head.r": [0, 72, -6], kneeOut: 14, ...lead(.38), ...rear(-.26, { heel: .06, yaw: -40 }), "HandL.r": [0, 0, 70],
  "ShoulderL.r": [0, -14, 6], ...L(92, 2, 82, -34), ...R(-34, 104, 72, 2) };
const coThrough = { ...coRam, "Hips.p": [.034, -.26, .23], "Hips.r": [4, -58, 0], "Spine.r": [14, -24, 5], "Head.r": [0, 80, -7], "ShoulderL.r": [0, -20, 6], ...L(94, 0, 82, -42), ...R(-44, 100, 70, 0) };
const coStand = { ...coRam, "Hips.p": [.02, -.23, .14], "Hips.r": [2, -40, 0], "Spine.r": [9, -14, 2], "Head.r": [0, 54, -3], ...L(86, 30, 80, -16), ...R(-8, 104, 76, 8) };
const coBack = { ...GUARD, "Hips.p": [.008, -.16, .05], "Hips.r": [1, -20, 0], "Spine.r": [7, -8, 0], "Head.r": [1, 28, 0], ...lead(.26, { up: .035 }), ...rear(-.21, { heel: .02 }), ...L(66, 80, 80, 6), ...R(54, 98, 82, 16) };

// Kronensturz: down to the floor with the fist at the ankle, then the legs throw the body up behind it. It turns once
// around the raised arm, legs closed, and opens again before the feet reach the floor.
const krDip = { ...GUARD, "Hips.p": [-.02, -.4, -.03], "Hips.r": [12, -36, 4], "Spine.r": [30, -20, 6], "Chest.r": [6, -6, 0], "Head.r": [-30, 54, -8], kneeOut: 32, ...lead(.22, { heel: .02 }), ...rear(-.2, { heel: .06, yaw: -20 }),
  ...L(70, 60, 62, 4), ...R(8, 22, 66, -8) };
const krPush = { ...GUARD, "Hips.p": [.01, -.06, .05], "Hips.r": [0, 2, 0], "Spine.r": [4, 2, 0], "Chest.r": [0, 0, 0], "Head.r": [-14, 0, 0], kneeOut: 10, ...lead(.2, { heel: .1 }), ...rear(-.18, { heel: .12, yaw: -4 }),
  ...L(60, 100, 72, 12), ...R(104, 62, 84, -10) };
const krHit = { ...AIR, "Hips.p": [.01, .135, .04], "Hips.r": [-6, 44, 0], "Spine.r": [-8, 14, 6], "Chest.r": [-4, 6, 2], "Head.r": [-16, -44, 14], "ShoulderR.r": [0, 4, -10], ...legL(74, 6, 104, 30), ...legR(-8, 4, 10, 40),
  ...L(8, 84, 64, 4), ...R(158, 4, 78, -14) };
/** Turned round to the left by `yaw` with the fist held up; `open` lets the legs go for the landing. */
const krTurn = (yaw, y, head, pose = {}) => ({ ...krHit, "Hips.p": [.0, y, .02], "Hips.r": [-3, yaw, 0], "Spine.r": [-4, 10, 4], "Head.r": [-10, head, 12], ...legL(20, 4, 46, 36), ...legR(4, 4, 30, 38), ...L(30, 108, 66, 22), ...R(158, 2, 74, -20), ...pose });
const krSpin = krTurn(150, .12, 30), krRound = krTurn(262, .085, 44, { ...R(150, 20, 70, -14) });
export const CROWNFALL = { ...AIR, "Hips.p": [0, .02, 0], "Hips.r": [4, 346, 0], "Spine.r": [10, -4, 0], "Head.r": [6, 14, 0], ...legL(46, 10, 62, 16), ...legR(30, 10, 58, 22), ...L(58, 66, 46, -4), ...R(104, 58, 48, -6) };

// ---- Schattenklan ---------------------------------------------------------------------------------

// Schattenklinge: drawn from the far hip like a sword. The body winds low towards the opponent with the hand hidden
// behind the front thigh, then the arm whips open with the back of the hand first and stays out like a wing.
const skDraw = { ...GUARD, "Hips.p": [.02, -.28, .02], "Hips.r": [8, 30, 0], "Spine.r": [20, 20, -4], "Chest.r": [4, 8, 0], "Head.r": [-20, -52, 4], kneeOut: 26, ...lead(.3), ...rear(-.24, { heel: .07, yaw: 4 }),
  "ShoulderR.r": [0, 18, 6], ...L(-46, 40, 62, -4), ...R(20, 66, 50, 92) };
const skFlick = { ...GUARD, "Hips.p": [.02, -.22, .1], "Hips.r": [4, 16, 0], "Spine.r": [12, 4, 0], "Chest.r": [2, 0, 0], "Head.r": [-6, -18, 0], kneeOut: 20, ...lead(.3), ...rear(-.24, { heel: .07, yaw: 4 }),
  "ShoulderR.r": [0, 16, 0], ...L(-58, 24, 54, -8), ...R(0, 4, -10, 72) };
const skWing = { ...GUARD, "Hips.p": [.0, -.2, .06], "Hips.r": [2, -26, 0], "Spine.r": [6, -18, 2], "Chest.r": [0, -8, 0], "Head.r": [0, 50, -2], kneeOut: 24, ...lead(.3), ...rear(-.24, { heel: .03, yaw: -26 }),
  ...L(-40, 30, 50, -8), ...R(0, 4, 2, 14) };
const skHold = { ...skWing, "Hips.p": [-.005, -.21, .05], "Hips.r": [2, -30, 0], "Spine.r": [7, -20, 2], "Head.r": [0, 56, -2], ...L(-30, 46, 54, -4), ...R(0, 14, 8, 6) };
const skBack = { ...GUARD, "Hips.p": [0, -.15, .02], "Hips.r": [0, -18, 0], "Spine.r": [6, -10, 0], "Head.r": [2, 28, 0], ...lead(.24, { up: .03 }), ...rear(-.21, { heel: .02 }), ...L(34, 86, 72, 6), ...R(56, 84, 54, 14) };

// Schattenschritt: the body whirls round on itself and is drawn into its own shadow; behind the opponent it shoots up
// out of a crouch and one long line from the rear foot to the finger tips goes into the back.
/** Both feet carried round with the turning body. */
const round = (turn, hips, lift = .03) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), at = (x, z) => [x * c + z * s, lift, z * c - x * s]; return { footL: at(.047, .185), "FootL.r": [onBall(lift), turn - .35 * hips, 0], footR: at(-.05, -.2), "FootR.r": [onBall(lift), turn - 24 - .35 * hips, 0] }; };
const ssWrap = { ...GUARD, "Hips.p": [0, -.26, -.01], "Hips.r": [8, 24, 0], "Spine.r": [22, 14, 0], "Chest.r": [6, 6, 0], "Head.r": [4, -30, 0], kneeOut: 24, ...round(18, 24), ...L(62, 100, 58, 30), ...R(46, 104, 62, 32) };
const ssWhirl = { ...GUARD, "Hips.p": [0, -.42, 0], "Hips.r": [10, -120, 0], "Spine.r": [30, -16, 0], "Chest.r": [8, -4, 0], "Head.r": [16, -14, 0], kneeOut: 30, ...round(-112, -120, .05), ...L(54, 106, 56, 32), ...R(46, 108, 58, 32) };
const ssLurk = { ...GUARD, "Hips.p": [-.02, -.46, -.1], "Hips.r": [14, -40, 0], "Spine.r": [30, -18, 4], "Chest.r": [6, -6, 0], "Head.r": [-34, 60, -6], kneeOut: 34, ...lead(.24, { heel: .02 }), ...rear(-.24, { heel: .06, yaw: -30 }), ...L(80, 40, 74, 4), ...R(-24, 98, 70, 4) };
const ssRise = { ...GUARD, "Hips.p": [.01, -.32, .06], "Hips.r": [8, -4, 0], "Spine.r": [22, -8, 0], "Chest.r": [4, -4, 0], "Head.r": [-18, 14, 0], kneeOut: 22, ...lead(.36, { up: .02, pitch: -4 }), ...rear(-.26, { heel: .09, yaw: 0 }), ...L(40, 50, 60, -4), ...R(30, 92, 82, -10) };
const ssStab = { ...GUARD, "Hips.p": [.05, -.24, .24], "Hips.r": [6, 34, 0], "Spine.r": [18, 20, -6], "Chest.r": [4, 8, -2], "Head.r": [-10, -58, 6], kneeOut: 10, ...lead(.4), ...rear(-.3, { heel: .115, yaw: 32 }), "HandR.r": [0, 0, 0],
  "ShoulderR.r": [0, 18, -10], ...L(-76, 6, 58, -14), ...R(100, 2, 88, -52) };
const ssPierce = { ...ssStab, "Hips.p": [.055, -.25, .265], "Hips.r": [6, 38, 0], "Spine.r": [19, 23, -7], "Head.r": [-10, -64, 7], "ShoulderR.r": [0, 22, -11], ...L(-84, 2, 56, -16), ...R(98, 1, 88, -58) };
const ssStay = { ...ssStab, "Hips.p": [.035, -.24, .17], "Hips.r": [4, 22, 0], "Spine.r": [14, 12, -3], "Head.r": [-7, -36, 3], ...lead(.4), ...rear(-.26, { heel: .07, yaw: 14 }), ...L(-36, 40, 60, -4), ...R(84, 44, 84, -22) };
const ssBack = { ...GUARD, "Hips.p": [.012, -.17, .06], "Hips.r": [1, 0, 0], "Spine.r": [9, 0, 0], "Head.r": [0, 2, 0], ...lead(.26, { up: .035 }), ...rear(-.21, { heel: .024, yaw: -12 }), ...L(38, 88, 76, 8), ...R(78, 84, 82, 8) };

// Sichelrutsch: the hips drop back, one hand goes to the floor and the stretched front leg shoots ahead just above it,
// the other folded beneath; the foot opens outwards and hooks in like a sickle, then the hand pushes the body up over the front foot.
const under = (z, x = .1) => ({ footR: [x, .04, z], "FootR.r": [30, 70, 60] });
const srDrop = { ...GUARD, "Hips.p": [-.03, -.46, -.1], "Hips.r": [-8, -30, 0], "Spine.r": [10, -12, 2], "Chest.r": [2, -4, 0], "Head.r": [-2, 42, 0], kneeOut: 36, footL: [.03, .07, .5], "FootL.r": [-26, 0, 0], ...rear(-.06, { heel: .09, yaw: -40 }), ...L(76, 30, 60, -10), ...R(-30, 24, 50, -14) };
const srRide = { ...GUARD, "Hips.p": [-.03, -.76, -.14], "Hips.r": [-18, -44, 0], "Spine.r": [-8, -6, 6], "Chest.r": [-4, 0, 2], "Head.r": [22, 48, -6], kneeOut: 46, footL: [.02, .02, .76], "FootL.r": [-46, 6, 0], ...under(.2), ...L(74, 14, 50, -20), ...R(-60, 10, 40, -10) };
const srWide = { ...srRide, "Hips.p": [-.03, -.765, -.12], "Hips.r": [-20, -38, 0], "Spine.r": [-10, -8, 8], footL: [.2, .02, .78], "FootL.r": [-40, 26, -14], ...L(86, 8, 40, -34) };
const srHook = { ...srRide, "Hips.p": [-.03, -.76, -.1], "Hips.r": [-16, -56, 0], "Spine.r": [-4, 0, 4], "Head.r": [18, 56, -6], footL: [-.14, .03, .76], "FootL.r": [-52, -30, 20], ...L(52, 40, 46, 0) };
const srCoil = { ...srHook, "Hips.p": [-.02, -.66, -.06], "Hips.r": [-4, -50, 0], "Spine.r": [14, -6, 2], "Head.r": [2, 50, -4], footL: [.03, .05, .5], "FootL.r": [-20, -6, 0], ...under(.0, .02), ...L(60, 60, 54, 0), ...R(-46, 18, 46, -6) };
const srPlant = { ...GUARD, "Hips.p": [0, -.45, -.02], "Hips.r": [6, -34, 0], "Spine.r": [30, -12, 0], "Chest.r": [6, 0, 0], "Head.r": [-24, 44, 0], kneeOut: 32, ...lead(.24, { up: .03 }), ...rear(-.2, { heel: .08, up: .02, yaw: -34 }), ...L(62, 74, 66, 6), ...R(10, 74, 66, 8) };
const srRise = { ...GUARD, "Hips.p": [.002, -.24, .0], "Hips.r": [2, -16, 0], "Spine.r": [16, -8, 0], "Head.r": [-8, 24, 0], kneeOut: 24, ...lead(.2), ...rear(-.2, { heel: .04, yaw: -26 }), ...L(60, 88, 78, 8), ...R(56, 92, 80, 18) };

// ---- Catalogue --------------------------------------------------------------------------------------

export const STAGE8 = [
  { id: "goldCoin", name: "Goldtaler", category: "Goldene Garde", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [3 * F, gtTurn, "inout"], [5 * F, gtDeep, "out"], [7 * F, gtOpen, "in"], [8 * F, gtThrow, "linear"], [10 * F, gtAcross, "out"], [13 * F, gtStay, "inout"], [16 * F, gtBack, "inout"], [19 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 5 * F, contact: [8 * F], follow: 10 * F, recovery: 13 * F }, chain: { out: 13 * F, in: 0 },
    note: "Wie ein Diskus: weit ausgedreht, die Hüfte öffnet zuerst, der Arm schwingt flach um den Körper." },
  { id: "goldShield", name: "Goldschild", category: "Goldene Garde", status: "neu", old: null, start: "GUARD", end: "GUARD", openHands: true,
    keys: [[0, GUARD], [2 * F, suSet, "out"], [5 * F, suBrace, "out"], [9 * F, suBreathe, "inout"], [13 * F, suBrace, "inout"], [16 * F, suBreathe, "inout"], [19 * F, suFade, "inout"], [23 * F, GUARD, "inout"]],
    markers: { contact: [2 * F], stable: 5 * F, recovery: 16 * F }, chain: { out: 16 * F, in: 0 },
    note: "Beide Handflächen drücken die Sonne aus der Brust; der ganze Körper steht breit dahinter." },
  { id: "goldCounter", name: "Goldschild, Konter", category: "Goldene Garde", status: "neu", old: null, start: "SCHILD", end: "GUARD", limb: "armL", openHands: true,
    keys: [[0, suBrace], [2 * F, coRam, "strike"], [4 * F, coThrough, "out"], [8 * F, coStand, "inout"], [12 * F, coBack, "inout"], [17 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { contact: [2 * F], follow: 4 * F, recovery: 8 * F }, chain: { out: 8 * F, in: 0 },
    note: "Der gefangene Schlag geht durch die vordere Handfläche zurück. Das Spiel steigt beim Kontakt ein." },
  { id: "goldCrown", name: "Kronensturz", category: "Goldene Garde", status: "neu", old: null, start: "GUARD", end: "CROWNFALL", limb: "armR",
    keys: [[0, GUARD], [2 * F, krDip, "out"], [3 * F, krPush, "in"], [5 * F, krHit, "linear"], [9 * F, krSpin, "linear"], [13 * F, krRound, "linear"], [17 * F, CROWNFALL, "out"], [20 * F, CROWNFALL, "linear"]],
    markers: { anticipation: 2 * F, pushOff: 3 * F, contact: [5 * F], follow: 11 * F, recovery: 17 * F }, chain: { out: 20 * F, in: 0 },
    note: "Aus der tiefsten Hocke hoch, einmal um den gestreckten Arm gedreht. Das Spiel hält das letzte Bild bis zur Landung." },
  { id: "shadowBlade", name: "Schattenklinge", category: "Schattenklan", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "armR",
    keys: [[0, GUARD], [3 * F, skDraw, "inout"], [5 * F, skFlick, "in"], [8 * F, skWing, "out"], [10 * F, skHold, "inout"], [13 * F, skBack, "inout"], [16 * F, GUARD, "inout"]],
    lag: { "Head.r": .02 },
    markers: { anticipation: 3 * F, contact: [5 * F], follow: 8 * F, recovery: 10 * F }, chain: { out: 10 * F, in: 0 },
    note: "Mit dem Handrücken voran von der anderen Hüfte gezogen; der Arm bleibt offen wie ein Flügel." },
  { id: "shadowStep", name: "Schattenschritt", category: "Schattenklan", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "armR", openHands: true,
    keys: [[0, GUARD], [2 * F, ssWrap, "out"], [6 * F, ssWhirl, "in"], [8 * F, ssLurk, "linear"], [10 * F, ssRise, "in"], [12 * F, ssStab, "strike"], [14 * F, ssPierce, "out"], [18 * F, ssStay, "inout"], [21 * F, ssBack, "inout"], [25 * F, GUARD, "inout"]],
    markers: { vanish: 6 * F, anticipation: 9 * F, contact: [12 * F], follow: 14 * F, recovery: 18 * F }, chain: { out: 18 * F, in: 0 },
    note: "Wirbelt sich in den eigenen Schatten, schießt dahinter aus der Hocke hoch und sticht mit der flachen Hand. Den Weg durch den Boden macht das Spiel." },
  { id: "shadowSlide", name: "Sichelrutsch", category: "Schattenklan", status: "neu", old: null, start: "GUARD", end: "GUARD", limb: "legL", ground: true,
    keys: [[0, GUARD], [2 * F, srDrop, "in"], [4 * F, srRide, "linear"], [6 * F, srWide, "out"], [9 * F, srHook, "strike"], [11 * F, srHook, "linear"], [13 * F, srCoil, "inout"], [16 * F, srPlant, "inout"], [18 * F, srRise, "inout"], [20 * F, GUARD, "inout"]],
    markers: { anticipation: 2 * F, contact: [4 * F], follow: 9 * F, recovery: 13 * F }, chain: { out: 16 * F, in: 0 },
    note: "Flach auf einer Hand, das gestreckte vordere Bein voran; der Fuß öffnet sich und hakt wie eine Sichel ein." }
];

/** Clips of the games the scenes and checks need in the same pack. */
export const SUPPORT = ["fightIdle", "land"];
export const CATEGORIES = ["Goldene Garde", "Schattenklan"];
/** Every special against a target stands on its own: shots and flight are the game's. */
export const SEQUENCES = [];

/** Everything the fight packs of the games hold: the set up to stage 7, then these. */
export const GAME = [...BEFORE, ...STAGE8];

/**
 * Isolated alternatives for the gallery. Use the original guard, chain poses and strike lines
 * as anchors. No source entry or key is mutated. All authoring times below are frames at 30 Hz.
 */
import { AIR, GUARD, PILOT } from "./combat-pilot-poses.mjs";
import { CHARGE, DOWN, SHIELD_LOW, STAGE2 } from "./combat-pilot2-poses.mjs";

const originals = new Map([...PILOT, ...STAGE2].map(e => [e.id, e]));
const at = (id, frame) => {
  const key = originals.get(id).keys.find(([t]) => Math.round(t * 30) === frame);
  if (!key) throw new Error(`Fehlende Referenzpose ${id} / ${frame}`);
  return key[1];
};
const L = (swing, bend, down, inward) => ({ "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [0, -bend, 0] });
const R = (swing, bend, down, inward) => ({ "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [0, bend, 0] });
const onBall = lift => Math.asin(lift / .14) * 180 / Math.PI;
const heel = (lift, yaw) => ({ footR: [-.05, lift, -.2], "FootR.r": [onBall(lift), yaw, 0] });
// Some first-stage anchors used a fixed ankle pitch. Keep the heel height,
// but limit the pitch of a planted foot to its actual rotation around the ball.
function planted(pose) {
  const result = { ...pose };
  for (const side of ["L", "R"]) {
    const lift = pose["foot" + side]?.[1], key = "Foot" + side + ".r";
    if (pose["ik" + side] === 0 || !lift || lift >= .14 || !pose[key]) continue;
    const [pitch, yaw, roll] = pose[key];
    result[key] = [Math.min(pitch, onBall(lift)), yaw, roll];
  }
  return result;
}
const sec = f => f / 30;
function variant(id, note, keys, markers, out, enter = 0, lag = { "Head.r": .02 }) {
  return { ...originals.get(id), source: "Codex (combat-codex-poses.mjs)", note, lag,
    keys: keys.map(([frame, pose, ease]) => [sec(frame), PILOT.includes(originals.get(id)) ? planted(pose) : pose, ease]),
    markers: Object.fromEntries(Object.entries(markers).map(([k, f]) => [k, Array.isArray(f) ? f.map(sec) : sec(f)])),
    chain: { in: sec(enter), out: sec(out) } };
}
const strike = (anticipation, contact, follow, recovery, footDown) =>
  ({ anticipation, contact: [contact], follow, recovery, ...(footDown ? { footDown } : {}) });

// Stage 2. Carry the tuck past vertical instead of opening the knees while upside down.
const roll = variant("roll", "Schulter voran, länger eingerollt und tief abgefangen.", [
  [0, GUARD], [2, { ...at("roll", 2), "Hips.p": [.03, -.39, .03], "Head.r": [28, 8, 0] }, "inout"],
  [4, { ...at("roll", 4), "Hips.r": [65, -7, -9] }, "in"],
  [7, { ...at("roll", 6), "Hips.r": [178, 0, -5] }, "linear"],
  [10, { ...at("roll", 8), "Hips.r": [298, 4, 3] }, "linear"],
  [11, { ...at("roll", 8), "Hips.r": [331, 0, 0], "Spine.r": [41, 0, 0], "Head.r": [4, 0, 0] }, "linear"],
  [12, { ...at("roll", 10), "Hips.p": [0, -.49, -.065], "Hips.r": [372, -9, 0], kneeOut: 30 }, "out"],
  [16, at("roll", 13), "inout"]
], { footUp: 2, footDown: 12, stable: 16 }, 14, 0, {});

// Let the forearm catch first, the hips absorb the hit afterwards. Keep the rear hand high.
const lowHit = variant("blockLowHit", "Der Unterarm fängt den Tritt, das hintere Knie gibt nach.", [
  [0, SHIELD_LOW],
  [2, { ...at("blockLowHit", 2), "Hips.p": [-.055, -.31, -.12], "Spine.r": [13, -2, -6], "Head.r": [2, 20, 2], ...L(25, 55, 53, 14) }, "brake"],
  [5, { ...at("blockLowHit", 5), "Hips.p": [-.086, -.405, -.157], "Hips.r": [6, -12, 3], "Spine.r": [27, -4, -6], kneeOut: 28, ...L(29, 66, 45, 16) }, "out"],
  [9, { ...SHIELD_LOW, "Hips.p": [-.046, -.35, -.115], "Spine.r": [27, -9, 1], ...L(30, 50, 58, 12) }, "inout"], [14, SHIELD_LOW, "out"]
], { contact: [0], peak: 5, stable: 13 }, 10);

// Start the pivot before unfolding the shin. The IK catch is one frame after free recoil.
const low = variant("kickLow", "Tiefes Laden, Hüfte vor dem Schienbein, kurzer Schnitt nach unten.", [
  [0, GUARD], [2, { ...GUARD, "Hips.p": [-.018, -.193, -.034], "Hips.r": [0, -21, 0], "Spine.r": [14, -8, 0], "Head.r": [0, 26, 0], kneeOut: 24 }, "inout"],
  [4, { ...at("kickLow", 3), "Hips.p": [.05, -.158, .058], "Spine.r": [12, -15, 2] }, "in"],
  [5, at("kickLow", 4), "linear"], [6, at("kickLow", 5), "linear"],
  [7, { ...at("kickLow", 5), "Hips.r": [0, 61, -8], "Head.r": [9, -42, 6], "Spine.r": [3, -9, -6],
    "UpperLegR.r": [-22, 0, -52], "LowerLegR.r": [56, 0, 0], ...R(-6, 55, 60, 0) }, "linear"],
  [8, at("kickLow", 7), "linear"], [9, at("kickLow", 8), "out"],
  [13, at("kickLow", 11), "inout"], [14, at("kickLow", 12), "linear"], [16, at("kickLow", 14), "inout"], [19, GUARD, "brake"]
], strike(4, 8, 9, 13, 16), 16, 1);

const high = variant("kickHigh", "Gewicht auf das hintere Bein, hohes Knie, weiter Bogen und kontrolliertes Absetzen.", [
  [0, GUARD], [3, { ...at("kickHigh", 3), "Hips.p": [-.07, -.183, -.098], "Hips.r": [0, -7, 3],
    "Spine.r": [13, -5, 1], "Head.r": [-4, 14, 0], kneeOut: 22 }, "inout"],
  [5, at("kickHigh", 5), "in"], [6, at("kickHigh", 6), "linear"],
  [8, { ...at("kickHigh", 6), "Hips.r": [0, -73, 21], "Spine.r": [-2, -7, 15], "Head.r": [6, 56, -13],
    "UpperLegL.r": [-39, 0, 77], "LowerLegL.r": [68, 0, 0], ...L(18, 68, 63, 12) }, "in"],
  [9, at("kickHigh", 8), "linear"], [10, at("kickHigh", 9), "out"], [14, at("kickHigh", 12), "inout"],
  [15, at("kickHigh", 13), "linear"], [18, at("kickHigh", 15), "inout"], [21, GUARD, "brake"]
], strike(5, 9, 10, 14, 18), 18, 1);

// CHARGE is shared with the loop. The rear leg drives under the still cocked fist,
// then the right shoulder crosses the centre line before the elbow opens.
const superPunch = variant("superPunch", "Tiefer Abdruck aus der Ladepose und ein langer Vorstoß mit gedecktem Rückzug.", [
  [0, GUARD], [3, at("superPunch", 3), "inout"], [6, CHARGE, "inout"],
  [8, { ...CHARGE, "Hips.p": [-.046, -.245, -.045], "Hips.r": [0, -4, 0], "Spine.r": [17, -23, -8], "Head.r": [-5, 32, 6],
    ...heel(.045, -8), ...R(-22, 112, 62, 42) }, "in"],
  [10, { ...at("superPunch", 10), "Hips.p": [.04, -.195, .21], "Hips.r": [0, 18, 0], "Spine.r": [13, 5, -4], "Head.r": [-6, -24, 4],
    ...R(76, 63, 86, -26), ...L(26, 118, 72, 48), ...heel(.068, 22) }, "linear"],
  [11, at("superPunch", 10), "linear"], [12, at("superPunch", 11), "out"],
  [15, { ...at("superPunch", 14), "Hips.p": [.057, -.225, .255], ...R(94, 21, 86, -49) }, "out"],
  [19, at("superPunch", 17), "inout"], [23, GUARD, "brake"]
], strike(6, 11, 12, 15), 19, 6, {});

const slam = variant("airSlam", "Bogen aus dem Rücken, Hüfte klappt vor den Armen ein, Beine schwingen nach.", [
  [0, AIR], [4, { ...at("airSlam", 4), "Spine.r": [-23, -6, 3] }, "inout"],
  [6, { ...at("airSlam", 4), "Hips.r": [14, 2, 0], "Spine.r": [-5, -2, 0], "Head.r": [14, 0, 0],
    ...L(151, 38, 69, 7), ...R(151, 38, 69, 7) }, "in"],
  [7, { ...at("airSlam", 7), "Hips.r": [20, 0, 0], "Spine.r": [18, 0, 0],
    ...L(108, 24, 76, 8), ...R(108, 24, 76, 8) }, "linear"],
  [8, at("airSlam", 7), "linear"], [9, at("airSlam", 8), "out"], [13, at("airSlam", 11), "inout"], [17, AIR, "inout"]
], strike(4, 8, 9, 13), 13);

// Stagger chest, pelvis and legs. The near hip takes the fall, then the back rolls
// onto the floor and the legs rebound once. DOWN stays the exact start of getUp.
const fall = variant("knockdown", "Brustkorb zuerst, Becken sackt nach, die Beine federn nach dem Aufprall aus.", [
  [0, GUARD], [2, { ...at("knockdown", 2), "Hips.p": [-.055, -.12, -.072], "Chest.r": [-12, 12, 5] }, "brake"],
  [5, { ...at("knockdown", 2), "Hips.p": [-.11, -.23, -.15], "Hips.r": [-18, 12, 5],
    "Spine.r": [-21, 7, 7], "Head.r": [-16, -3, 10], footL: [.047, .17, .18], ...L(98, 36, 36, -22), ...R(46, 47, 42, -20) }, "out"],
  [7, { ...at("knockdown", 7), "Hips.p": [-.125, -.26, -.21], "Hips.r": [-35, 9, 7], "Spine.r": [-18, 4, 4],
    "UpperLegL.r": [-63, 0, 14], "LowerLegL.r": [74, 0, 0] }, "linear"],
  [11, { ...at("knockdown", 7), "Hips.p": [-.105, -.59, -.22], "Hips.r": [-56, 6, 8], "Spine.r": [8, 2, 0], "Head.r": [12, 0, 5],
    "UpperLegL.r": [-64, 0, 16], "LowerLegL.r": [84, 0, 0], ...L(88, 30, 48, -22), ...R(46, 32, 46, -16) }, "in"],
  [13, { ...at("knockdown", 13), "Hips.r": [-76, 2, 4], "Spine.r": [9, 4, 0], "Head.r": [14, 4, 2] }, "linear"],
  [15, { ...at("knockdown", 13), "Hips.r": [-88, 0, 0], "UpperLegL.r": [-67, 0, 14], "LowerLegL.r": [54, 0, 0] }, "out"],
  [19, at("knockdown", 17), "out"], [27, DOWN, "inout"]
], { contact: [0], peak: 7, ground: 13, stable: 25 }, 25, 0, { "Head.r": .024, "LowerArmL.r": .033, "LowerArmR.r": .05 });

// Draw feet in while they are still airborne. Pin the lead foot through the rise;
// only the rear foot leaves the floor again to step back. Avoid the singular knee
// solution of an ankle right under a seated pelvis.
const plant = { ...at("getUp", 7), footL: GUARD.footL, footR: [-.05, 0, .08], "Hips.p": [.01, -.62, -.078] };
const rise = variant("getUp", "Erst das linke Bein belasten, über die Knie vorrollen, rechts zurücktreten.", [
  [0, DOWN],
  [3, { ...DOWN, "Hips.r": [-73, -6, 0], "Spine.r": [16, 0, 0], "Head.r": [24, 6, 0],
    "UpperLegL.r": [-85, 0, 14], "LowerLegL.r": [103, 0, 0], "UpperLegR.r": [-51, 0, -12], "LowerLegR.r": [58, 0, 0],
    ...L(50, 26, 62, 4), ...R(32, 32, 60, 6) }, "inout"],
  [4, { ...at("getUp", 4), "Hips.p": [0, -.74, -.045], footL: [.05, .079, .32], footR: [-.065, .135, .405],
    "FootL.r": [3, 0, 0], "FootR.r": [-6, -8, 0], kneeOut: 25 }, "linear"],
  [6, { ...plant, "Hips.p": [.014, -.696, -.077], "Hips.r": [-33, -4, 0], "Spine.r": [28, 0, 0], "Head.r": [-2, 7, 0],
    footR: [-.05, .077, .17], ...L(75, 28, 70, 10), ...R(68, 34, 69, 8) }, "out"],
  [8, plant, "inout"],
  [11, { ...at("getUp", 10), footL: GUARD.footL, footR: plant.footR, "Hips.p": [.036, -.52, .006] }, "inout"],
  [13, { ...at("getUp", 12), footR: [-.05, .1, -.063], "Hips.p": [.035, -.347, .052] }, "in"],
  [15, { ...GUARD, ...heel(.035, -24), "Hips.p": [.012, -.16, .025], "Spine.r": [12, -6, 0] }, "out"], [18, GUARD, "out"]
], { footDown: [6, 8, 15], stable: 17 }, 15);

// Stage 1. A jab leads with the front shoulder, the cross unwinds from the rear foot,
// the hook rotates a bent arm on a wider arc. Contact stays inside each move window.
const jab = variant("punch", "Kurzer Abdruck, die Schulter führt den Jab und schützt das Kinn.", [
  [0, GUARD], [2, { ...at("punch", 2), "Hips.p": [-.01, -.134, -.03], "Hips.r": [0, -2, 0] }, "inout"],
  [3, { ...at("punch", 2), "Hips.p": [.008, -.115, .022], "Hips.r": [0, -13, 0], "Spine.r": [8, -4, 0],
    "ShoulderL.r": [0, -8, 6], ...L(67, 87, 82, 4), ...R(53, 117, 80, 34) }, "linear"],
  [4, at("punch", 4), "linear"], [5, at("punch", 5), "out"], [9, at("punch", 7), "inout"], [13, GUARD, "brake"]
], strike(2, 4, 5, 9), 7, 0, originals.get("punch").lag);

const cross = variant("cross", "Aus der hinteren Hüfte auf das vordere Knie drehen, die Schulter treibt die Faust.", [
  [0, GUARD], [2, { ...at("cross", 3), "Hips.p": [-.041, -.168, -.069], "Hips.r": [0, -23, 0],
    "Spine.r": [12, -12, 0], "Head.r": [1, 30, 0], ...R(32, 122, 76, 35) }, "out"],
  [3, { ...at("cross", 3), "Hips.p": [-.012, -.164, -.012], "Hips.r": [0, 3, 0], "Spine.r": [13, -17, -3],
    "Head.r": [2, 15, 2], ...R(39, 114, 79, 30), ...heel(.03, 0) }, "linear"],
  [4, { ...at("cross", 6), "Hips.p": [.024, -.134, .057], "Spine.r": [11, 3, -3], "Head.r": [7, -21, 0],
    ...R(77, 62, 86, -25), ...L(30, 117, 72, 49), ...heel(.048, 18) }, "linear"],
  [5, at("cross", 6), "linear"], [6, at("cross", 7), "out"],
  [8, { ...at("cross", 6), "Hips.p": [.045, -.157, .08], "Spine.r": [16, 11, -4], ...R(87, 43, 85, -29), ...L(25, 117, 68, 42) }, "out"],
  [11, at("cross", 10), "inout"], [17, GUARD, "brake"]
], strike(2, 5, 6, 11), 7, 1);

const hook = variant("hook", "Auf dem vorderen Bein laden, den angewinkelten Arm quer über die Mitte führen.", [
  [0, GUARD], [3, { ...at("hook", 3), "Hips.p": [.055, -.201, .035], "Hips.r": [0, 13, -6],
    "Spine.r": [14, 8, -6], "Head.r": [0, -18, 5], ...L(40, 98, 54, 2) }, "inout"],
  [4, { ...at("hook", 3), "Hips.p": [.05, -.193, .093], "Hips.r": [0, -9, -3], "Spine.r": [13, 10, -5],
    ...L(30, 103, 37, -8), ...heel(.03, -19) }, "linear"],
  [5, { ...at("hook", 6), "Hips.p": [.034, -.165, .16], "Hips.r": [0, -23, 0], "Spine.r": [18, -6, -2],
    "Chest.r": [2, -3, 0], "Head.r": [0, 28, 1], ...L(18, 102, 14, -20), ...R(49, 108, 78, 31) }, "linear"],
  [6, at("hook", 6), "linear"], [8, at("hook", 7), "out"],
  [11, { ...at("hook", 10), "Hips.p": [.018, -.161, .08], "Hips.r": [0, -24, 0], "Spine.r": [15, -12, 0],
    "Head.r": [2, 32, 0], ...L(28, 115, 49, 8) }, "inout"], [14, at("hook", 10), "out"], [19, GUARD, "inout"]
], strike(3, 6, 8, 11), 10, 1);

const uppercut = variant("uppercut", "Tief unter den Schlag tauchen und aus beiden Knien nach oben treiben.", [
  [0, GUARD], [3, { ...at("uppercut", 4), "Hips.p": [-.058, -.274, -.057], "Hips.r": [0, -23, 6],
    "Spine.r": [19, -10, 3], "Head.r": [-6, 32, -4], ...R(3, 98, 80, 23), kneeOut: 29 }, "inout"],
  [5, { ...at("uppercut", 4), "Hips.p": [-.01, -.215, .015], "Hips.r": [0, 3, 3], "Spine.r": [11, -10, 2],
    "Head.r": [0, 12, 0], ...R(14, 92, 82, 12), ...heel(.038, 0) }, "in"],
  [6, { ...at("uppercut", 8), "Hips.p": [.013, -.11, .049], "Spine.r": [4, 7, -2], ...R(42, 84, 86, -13), ...L(62, 105, 68, 28) }, "linear"],
  [7, { ...at("uppercut", 8), "Hips.p": [.022, -.047, .067], ...R(82, 67, 86, -20) }, "linear"],
  [8, { ...at("uppercut", 9), "Hips.p": [.024, -.042, .07], ...R(88, 65, 86, -22) }, "out"],
  [11, { ...at("uppercut", 8), ...R(74, 95, 84, -8) }, "inout"], [15, at("uppercut", 13), "inout"], [21, GUARD, "brake"]
], strike(3, 7, 8, 11), 14, 1);

// The rear heel peels off before chambering, the hip drives the foot out.
// The knee folds first on recoil, then the ankle returns to IK above its landing spot.
const liftKnee = { ...GUARD, "Hips.p": [.03, -.144, .037], "Hips.r": [0, -4, 0], "Spine.r": [11, -9, 1],
  footR: [-.04, .19, -.04], "FootR.r": [31, -8, 0], ...R(39, 103, 74, 26) };
const front = variant("kickFront", "Knie hochziehen, aus der Hüfte nach vorn drücken und das Bein wieder einfalten.", [
  [0, GUARD], [2, { ...GUARD, "Hips.p": [.028, -.173, .022], "Spine.r": [14, -9, 2], ...heel(.04, -19) }, "inout"],
  [3, liftKnee, "linear"], [4, at("kickFront", 3), "linear"],
  [6, { ...at("kickFront", 3), "Hips.p": [.06, -.056, .135], "Spine.r": [-16, -12, 7],
    "LowerLegR.r": [67, 0, 0], ...R(-12, 62, 66, 14) }, "in"],
  [7, at("kickFront", 5), "linear"], [8, at("kickFront", 6), "out"], [12, at("kickFront", 10), "inout"],
  [14, { ...at("kickFront", 10), "UpperLegR.r": [-62, 0, -6], "LowerLegR.r": [97, 0, 0] }, "in"],
  [15, liftKnee, "linear"], [17, { ...at("kickFront", 14), ...heel(.03, -20) }, "out"], [22, GUARD, "brake"]
], strike(4, 7, 8, 12, 17), 17, 1);

const round = variant("roundhouseKick", "Gegenrotation, Knie führt den Bogen, dann schwingt der Unterschenkel durch.", [
  [0, GUARD], [3, { ...GUARD, "Hips.p": [-.017, -.2, -.052], "Hips.r": [0, -26, 0], "Spine.r": [13, -12, 0],
    "Head.r": [1, 32, 0], ...R(24, 107, 69, 26), kneeOut: 22 }, "inout"],
  [5, { ...at("roundhouseKick", 4), "Spine.r": [12, -18, 0], ...heel(.045, -8) }, "in"],
  [6, at("kickLow", 4), "linear"], [7, at("kickLow", 5), "linear"],
  [8, at("roundhouseKick", 7), "linear"],
  [10, { ...at("roundhouseKick", 7), "Hips.r": [0, 88, -21], "Spine.r": [-1, 6, -9], "Head.r": [6, -75, 12],
    "UpperLegR.r": [-17, 0, -83], "LowerLegR.r": [62, 0, 0], ...R(-25, 45, 54, -10) }, "in"],
  [11, at("roundhouseKick", 9), "linear"], [12, at("roundhouseKick", 10), "out"],
  [17, at("roundhouseKick", 14), "inout"], [19, at("kickLow", 11), "inout"],
  [20, at("kickLow", 12), "linear"], [22, at("kickLow", 14), "out"], [28, GUARD, "brake"]
], strike(5, 11, 12, 17, 22), 22, 2);

const shoulder = variant("shoulder", "Tief vorspannen, den Hinterfuß abdrücken und die Schulter über das vordere Knie schieben.", [
  [0, GUARD], [4, { ...at("shoulder", 4), "Hips.p": [-.073, -.232, -.12], "Hips.r": [0, -20, -3], "Spine.r": [21, -19, -6], kneeOut: 28 }, "inout"],
  [6, { ...at("shoulder", 4), "Hips.p": [.01, -.212, .025], "Hips.r": [0, -37, -5], "Spine.r": [17, -12, -4], ...heel(.046, -24) }, "in"],
  [8, at("shoulder", 7), "linear"], [10, at("shoulder", 9), "out"],
  [13, { ...at("shoulder", 7), "Hips.p": [.048, -.244, .132], kneeOut: 23 }, "out"], [16, at("shoulder", 13), "inout"], [20, GUARD, "out"]
], strike(4, 8, 10, 13), 15, 1);

const jump = variant("jumpKick", "Eng anziehen, Hüfte vorschieben und das Gegenbein zum Ausgleich zurücknehmen.", [
  [0, AIR], [3, { ...at("jumpKick", 3), "Hips.r": [0, -6, 0], "Spine.r": [14, -10, 4], "UpperLegR.r": [-114, 0, -6] }, "inout"],
  [5, { ...at("jumpKick", 3), "Hips.p": [0, .04, .032], "Hips.r": [0, 15, 2], "Spine.r": [-9, -17, 7],
    "UpperLegR.r": [-96, 0, -6], "LowerLegR.r": [83, 0, 0], ...R(-16, 54, 60, 6) }, "in"],
  [7, at("jumpKick", 5), "in"], [8, at("jumpKick", 7), "out"],
  [12, at("jumpKick", 3), "inout"], [16, AIR, "out"]
], strike(3, 7, 8, 12), 12);

const air = variant("airPunch", "Rumpf aufdrehen, mit dem hinteren Bein ausgleichen, dann die Faust diagonal nach unten führen.", [
  [0, AIR], [4, { ...at("airPunch", 3), "Spine.r": [-4, -18, -5], ...R(-22, 111, 63, 43) }, "inout"],
  [6, { ...at("airPunch", 3), "Hips.r": [0, 14, 0], "Spine.r": [9, -11, -2], "Head.r": [0, 5, 0],
    ...R(29, 96, 76, 8), ...L(59, 90, 72, 22), "UpperLegR.r": [-32, 0, -6], "LowerLegR.r": [83, 0, 0] }, "in"],
  [7, { ...at("airPunch", 5), "Spine.r": [16, 9, 0], ...R(58, 56, 83, -23) }, "linear"],
  [8, at("airPunch", 5), "linear"], [9, at("airPunch", 6), "out"], [12, at("airPunch", 9), "inout"], [15, AIR, "out"]
], strike(4, 8, 9, 12), 12);

export const variants = {
  1: [jab, cross, hook, uppercut, front, round, shoulder, jump, air],
  2: [roll, lowHit, low, high, superPunch, slam, fall, rise]
};

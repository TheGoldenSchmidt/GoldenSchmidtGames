/**
 * Original animation keys, in seconds. Facing +Z. All displacement belongs to
 * the hips (the game owns the root). Every attack comes back to the same guard.
 * Angles and ankle offsets are in the space used by poseLibrary.
 */
const left = (swing, bend, down = 76, inward = 19) => ({
  "UpperArmL.r": [-swing, -inward, -down], "LowerArmL.r": [0, -bend, 0]
});
const right = (swing, bend, down = 76, inward = 19) => ({
  "UpperArmR.r": [-swing, inward, down], "LowerArmR.r": [0, bend, 0]
});
const ready = {
  footL: [.047, 0, .185], footR: [-.05, 0, -.2], kneeOut: 16,
  "Hips.p": [0, -.093, 0], "Hips.r": [0, -9, 0], "Spine.r": [6, -5, 0],
  "Chest.r": [2, 0, 0], "Head.r": [1, 14, 0], "FootR.r": [0, -24, 0],
  ...left(56, 95, 78, 13), ...right(49, 114, 80, 31),
  "FingersL.r": [0, 0, -6], "FingersR.r": [0, 0, 6]
};
const breathe = { ...ready, "Hips.p": [-.02, -.068, -.025], "Spine.r": [3, -9, -2], "Head.r": [3, 17, 1],
  ...left(60, 98, 79, 10), ...right(54, 114, 81, 33) };
const dip = { ...ready, "Hips.p": [.021, -.123, .024], "Spine.r": [8, -3, 2], ...left(50, 90, 77, 12) };
const shield = { ...ready, "Hips.r": [0, -4, 0], "Spine.r": [8, 4, 0], "Head.r": [4, 0, 0],
  "Hips.p": [.012, -.131, .04], ...left(77, 99, 72, 32), ...right(76, 100, 72, 32) };
const brace = { ...shield, "Hips.p": [-.012, -.158, -.014], "Spine.r": [5, 4, -2], "Head.r": [8, 0, 2],
  ...left(76, 108, 72, 34), ...right(75, 110, 72, 34) };
const low = { ...shield, "Hips.p": [-.022, -.36, -.095], kneeOut: 28, "Spine.r": [17, 4, 0],
  "Head.r": [-10, 0, 0], ...left(40, 100, 72, 30), ...right(57, 110, 76, 29) };
const parry = { ...dip, "Hips.p": [-.037, -.115, -.067], "Hips.r": [0, 8, 0], "Spine.r": [-6, 9, -6],
  "Head.r": [8, -17, 6], ...left(55, 74, 54, -3), ...right(47, 114, 78, 13) };
const slip = { ...dip, "Hips.p": [-.045, -.155, -.159], "Spine.r": [-21, -9, 9], "Head.r": [19, 16, -6],
  ...left(44, 58, 61, 8), ...right(15, 98, 67, 25) };

// A tucked knee before and after extension keeps the leg clear of the floor.
// Blend out ankle IK as the free leg lifts. The support leg stays solved throughout.
const lift = { ...ready, "Hips.p": [.103, -.108, .104], "Hips.r": [0, -4, 0], "Spine.r": [2, -9, 6],
  "Head.r": [6, 13, -5], ikR: .25, footR: [0, .29, .12], "UpperLegR.r": [-67, 2, -6],
  "LowerLegR.r": [108, 0, 0], "FootR.r": [21, 0, 0], ...left(48, 113), ...right(22, 92, 63, 23) };
const chamber = { ...lift, "Hips.p": [.132, -.048, .135], "Hips.r": [0, 4, 0], "Spine.r": [-10, -13, 8],
  "Head.r": [14, 9, -7], ikR: 0, "UpperLegR.r": [-109, -3, -6], "LowerLegR.r": [119, 0, 0],
  "FootR.r": [15, 0, 0], ...left(55, 106, 79, 25), ...right(5, 81, 56, 21) };
const kick = (angle, lean) => ({
  ...chamber, "Hips.p": [.133, -.039, .187], "Hips.r": [0, 9, 0], "Spine.r": [-lean, -18, 11],
  "Head.r": [lean + 4, 9, -8], "UpperLegR.r": [-angle, -5, -4], "LowerLegR.r": [9, 0, 0],
  "FootR.r": [29, 0, 0], ...left(38, 104, 76, 27), ...right(-37, 42, 63, 18)
});
const snap = (angle, lean, duration) => [
  [0, ready], [.12, { ...dip, footR: [-.05, .047, -.2] }], [.26, lift], [.4, chamber], [.56, kick(angle, lean)],
  [.62, kick(angle - 3, lean + 2)], [.76, chamber], [.87, lift], [1, ready]
].map(([f, p]) => [f * duration, p]);

const hop = { ...chamber, footL: [.047, .13, .185], "Hips.p": [.05, .18, .092], ikL: 0, "UpperLegL.r": [-37, 0, 13],
  "LowerLegL.r": [91, 0, 0], "FootL.r": [21, 0, 0], ...left(90, 88, 59, 0) };
const flying = { ...kick(101, 28), "Hips.p": [.008, .323, .15], ikL: 0, "UpperLegL.r": [-60, 0, 19],
  "LowerLegL.r": [130, 0, 0], "FootL.r": [23, 0, 0], ...left(49, 105, 76, 26), ...right(-48, 23, 40, 24) };
const land = { ...lift, "Hips.p": [.104, -.176, .128], "Spine.r": [18, -10, 2], "Head.r": [-8, 14, 0],
  ...left(15, 70, 53, 12), ...right(-6, 66, 49, 14) };

// Weight shift, opposing shoulder turn and follow-through. The short pose after
// extension makes the accents readable even at reduced frame rates.
const wind = { ...ready, "Hips.p": [-.083, -.148, -.116], "Hips.r": [0, -23, 0],
  "Spine.r": [11, -16, -6], "Head.r": [-4, 36, 7], ...left(51, 91, 76, -5), ...right(-31, 102, 60, 43) };
const coil = { ...wind, "Hips.p": [-.108, -.187, -.14], "Spine.r": [13, -21, -8],
  ...left(62, 69, 74, -12), ...right(-39, 114, 57, 47) };
const drive = { ...ready, "Hips.p": [.071, -.133, .114], "Hips.r": [0, 15, 0], "Spine.r": [13, 14, -4],
  "Head.r": [-9, -28, 4], "ShoulderR.r": [0, 7, 0], ...right(100, 8, 70, -21), ...left(19, 120, 71, 33) };
const follow = { ...drive, "Hips.p": [.088, -.142, .14], "Spine.r": [18, 18, -6],
  "Head.r": [-12, -32, 6], ...right(99, 14, 70, -23), ...left(6, 105, 69, 22) };
const scoop = { ...wind, "Hips.p": [-.063, -.264, -.062], "Spine.r": [17, -4, -12],
  "Head.r": [-9, 23, 9], ...right(-6, 66, 79, 41) };
const rise = { ...drive, "Hips.p": [.043, -.061, .067], "Spine.r": [-7, 10, 8],
  "Head.r": [-3, -22, -9], ...right(107, 56, 79, -10), ...left(20, 92, 70, 20) };
const ram = { ...drive, "Hips.p": [.038, -.198, .189], "Hips.r": [0, 27, 0], "Spine.r": [30, 30, -15],
  "Head.r": [-17, -46, 7], ...right(-31, 121, 67, 37), ...left(-39, 47, 58, 4) };

// Two contrasting silhouettes for the signature moves. Effects, camera shake
// and hitboxes are intentionally outside the skeletal clips.
const gather = { ...low, "Hips.p": [0, -.217, -.086], "Spine.r": [13, 4, 0],
  ...left(2, 107, 48, 58), ...right(2, 107, 48, 58) };
const burst = { ...shield, "Hips.p": [0, -.102, .084], "Spine.r": [10, 4, 0], "Head.r": [-5, 0, 0],
  ...left(97, 13, 80, 18), ...right(97, 13, 80, 18) };
const flare = { ...shield, "Hips.p": [0, -.044, .014], "Spine.r": [-15, 4, 0],
  "Head.r": [-6, 0, 0], ...left(119, 17, 29, -7), ...right(119, 17, 29, -7) };
const crown = { ...flare, "Spine.r": [-8, 4, 0], "Head.r": [-12, 0, 0],
  ...left(156, 35, 83, 24), ...right(156, 35, 83, 24) };
const quake = { ...low, "Hips.p": [.037, -.411, .038], "Spine.r": [54, 4, 0], "Head.r": [-13, 0, 0],
  ...left(65, 12, 77, 21), ...right(65, 12, 77, 21) };

// A guarded shuffle in place. During the support phase the ankle travels
// opposite to the intended root motion. Reverse the sequence to retreat.
const stride = { ...ready, "Hips.p": [-.01, -.117, 0], footL: [.047, 0, .076], footR: [-.05, 0, -.087] };
const wide = { ...ready, "Hips.p": [.01, -.12, .005], footL: [.047, 0, .294], footR: [-.05, 0, -.307] };
const shuffle = [[0, stride],
  [.19, { ...breathe, "Hips.p": [-.036, -.082, 0], footL: [.047, .064, .185], ...left(52, 97) }],
  [.38, wide],
  [.57, { ...ready, "Hips.p": [.035, -.086, .018], footR: [-.05, .059, -.2], ...right(44, 113, 80, 31) }],
  [.76, stride]];

// Airborne poses are in place, to be carried by the platform game's own arc.
const rocket = { ...rise, footL: [.047, .14, .185], footR: [-.05, .18, -.2], "Hips.p": [.013, .105, .032], "Spine.r": [-11, 6, 8],
  ...right(145, 12, 81, -6), ...left(-31, 47, 66, 14), ikR: 0, ikL: 0,
  "UpperLegR.r": [-67, -4, -11], "LowerLegR.r": [100, 0, 0], "FootR.r": [24, 0, 0],
  "UpperLegL.r": [9, 0, 10], "LowerLegL.r": [12, 0, 0], "FootL.r": [13, 0, 0] };
const tuck = { ...hop, "Hips.p": [0, .043, 0], "Spine.r": [13, -4, 0], "Head.r": [1, 0, 0],
  "UpperLegL.r": [-80, 6, 17], "LowerLegL.r": [126, 0, 0], ...left(64, 87), ...right(65, 81) };
const stomp = { ...tuck, footL: [.047, .18, .185], footR: [-.05, .164, -.2], "Spine.r": [8, -4, 1], "Head.r": [19, 0, 0],
  "UpperLegR.r": [-15, -3, -6], "LowerLegR.r": [8, 0, 0], "FootR.r": [6, 0, 0],
  ...left(114, 59, 45, -9), ...right(115, 57, 48, -12) };
const impact = { ...low, "Hips.p": [-.046, -.309, -.044], "Spine.r": [27, 4, -4],
  ...left(-12, 44, 59, 8), ...right(-9, 52, 65, 12) };
const dive = { ...tuck, "Spine.r": [33, 2, 0], "Head.r": [21, 0, 0],
  ...left(8, 16, 77, 42), ...right(8, 16, 77, 42) };

export const combatPoses = {
  advance: shuffle, retreat: [...shuffle].reverse().map(([t, p]) => [.76 - t, p]),
  rocket: [[0, ready], [.07, scoop], [.14, { ...rise, "Hips.p": [.01, -.036, .01], footR: [-.05, .026, -.17] }], [.23, rocket], [.36, { ...rocket, "Spine.r": [-6, 9, 12] }], [.6, tuck]],
  airSlam: [[0, tuck], [.11, { ...tuck, ...left(125, 68), ...right(125, 68) }], [.23, dive],
    [.3, { ...dive, "Spine.r": [42, 0, 0] }], [.5, tuck]],
  stomp: [[0, tuck], [.13, stomp], [.32, { ...stomp, "Spine.r": [6, -7, 4] }], [.5, stomp]],
  stompLand: [[0, stomp], [.06, { ...impact, "Hips.p": [-.01, -.085, 0], footL: [.047, .078, .185], footR: [-.05, .02, -.2] }], [.11, impact], [.15, { ...impact, "Hips.p": [-.028, -.35, -.065] }], [.35, ready]],
  fightIdle: [[0, ready], [.37, breathe], [.79, ready], [1.12, dip], [1.6, ready]],
  blockHigh: [[0, shield], [.48, { ...shield, "Hips.p": [.003, -.116, .03], "Head.r": [2, 0, 0] }], [1, shield]],
  blockLow: [[0, low], [.52, { ...low, "Hips.p": [-.032, -.339, -.104], "Spine.r": [14, 4, 1] }], [1, low]],
  blockHit: [[0, shield], [.08, brace], [.16, { ...brace, "Hips.p": [-.027, -.167, -.042] }], [.36, shield]],
  parry: [[0, ready], [.09, shield], [.2, parry], [.27, { ...parry, "Spine.r": [-7, 12, -8] }], [.52, ready]],
  evade: [[0, ready], [.08, dip], [.21, slip], [.29, { ...slip, "Spine.r": [-18, -15, 11] }], [.51, ready]],
  kickLow: snap(64, 9, .58), kickFront: snap(95, 17, .7), kickHigh: snap(136, 29, .87),
  jumpKick: [[0, ready], [.14, { ...scoop, footR: [-.05, .06, -.2] }], [.23, lift], [.34, hop], [.47, flying],
    [.56, { ...flying, "Hips.p": [0, .293, .162] }], [.69, hop], [.82, land], [1.09, ready]],
  uppercut: [[0, ready], [.16, scoop], [.25, { ...scoop, ...right(38, 84) }], [.36, rise],
    [.43, { ...rise, ...right(115, 52) }], [.61, shield], [.78, ready]],
  charge: [[0, wind], [.42, coil], [.8, wind]],
  superPunch: [[0, ready], [.18, wind], [.41, coil], [.49, wind], [.62, drive], [.7, follow], [.88, brace], [1.1, ready]],
  shoulder: [[0, ready], [.1, dip], [.23, ram], [.32, { ...ram, "Spine.r": [34, 32, -14] }], [.47, brace], [.65, ready]],
  sunPulse: [[0, ready], [.23, flare], [.61, gather], [.74, { ...gather, "Hips.p": [0, -.25, -.1] }],
    [.89, burst], [1, { ...burst, "Spine.r": [14, 4, 0] }], [1.17, brace], [1.44, ready]],
  sunQuake: [[0, ready], [.3, gather], [.66, flare], [1.02, crown], [1.24, { ...crown, "Spine.r": [-13, 4, 0] }],
    [1.38, burst], [1.51, quake], [1.69, { ...quake, "Head.r": [-26, 0, 0] }], [2, gather], [2.26, flare], [2.64, ready]]
};

/** The mobile kit skips distal finger tracks. Complete the fists from the full CC0 clip. */
export function closeFists(clips, fist) {
  for (const clip of clips) {
    for (const track of fist.tracks.filter(t => /^(thumb|index|middle|ring|pinky)_0[123]_[lr]\.quaternion$/.test(t.name))) {
      if (clip.tracks.some(t => t.name === track.name)) continue;
      const value = track.values.slice(0, 4);
      clip.tracks.push(new track.constructor(track.name, [0, clip.duration], [...value, ...value]));
    }
  }
}

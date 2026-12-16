/**
 * Animation styles for the prototype figure "Wikinger Max" (own 21-bone skeleton),
 * compared in the figure gallery next to the clips that come with the model (Codex):
 *
 * - claude:     the same clips (idle, run, jump with its game pieces, punch) plus the taunt, keyed
 *               by hand as poses in character space with two-bone leg IK for planted feet; the taunt
 *               also goes into the shared kit (anims.glb, see kitTaunt)
 * - quaternius: every game clip of the Universal Animation Library (public/models/anims.glb,
 *               65-bone skeleton) transferred onto Max by world rotations per bone
 *
 * Both are pure functions of the loaded skeletons; scripts/assets/build-max-styles.mjs
 * writes them to public/models/lab/ (not precached, developer gallery only).
 */
import * as T from "three";

const FPS = 30;
const DEG = Math.PI / 180;
const FORWARD = new T.Vector3(0, 0, 1);

/** Max's animated bones in parent-first order (the floor bone "Root" stays at rest). */
export const MAX_BONES = ["Hips", "Spine", "Chest", "UpperChest", "Neck", "Head",
  "ShoulderL", "UpperArmL", "LowerArmL", "HandL", "ThumbL", "FingersL", "ShoulderR", "UpperArmR", "LowerArmR", "HandR", "ThumbR", "FingersR",
  "UpperLegL", "LowerLegL", "FootL", "ToesL", "UpperLegR", "LowerLegR", "FootR", "ToesR"];
/** Max bone → Quaternius bone (anims.glb): three spine bones each, thumb and middle finger for Max's thumb and finger group. */
export const QUATERNIUS_MAP = {
  Hips: "pelvis", Spine: "spine_01", Chest: "spine_02", UpperChest: "spine_03", Neck: "neck_01", Head: "Head",
  ShoulderL: "clavicle_l", UpperArmL: "upperarm_l", LowerArmL: "lowerarm_l", HandL: "hand_l", ThumbL: "thumb_02_l", FingersL: "middle_01_l",
  ShoulderR: "clavicle_r", UpperArmR: "upperarm_r", LowerArmR: "lowerarm_r", HandR: "hand_r", ThumbR: "thumb_02_r", FingersR: "middle_01_r",
  UpperLegL: "thigh_l", LowerLegL: "calf_l", FootL: "foot_l", ToesL: "ball_l",
  UpperLegR: "thigh_r", LowerLegR: "calf_r", FootR: "foot_r", ToesR: "ball_r"
};
/**
 * Max's hands are modelled as fists, Quaternius' rest hands are open. Thumb and fingers therefore
 * take the change against a Quaternius fist (idle, first frame: fingers curled, thumb across),
 * turned into Max's hand space and limited, because the fist pieces cannot open into a flat hand.
 */
const HAND_PIECES = ["ThumbL", "FingersL", "ThumbR", "FingersR"];

/** A bare copy of a figure's bone hierarchy from the hips (names and rest transforms), for animation-only files to bind to. */
export function boneScene(root) {
  const copy = node => {
    const out = new T.Object3D(); out.name = node.name;
    out.position.copy(node.position); out.quaternion.copy(node.quaternion); out.scale.copy(node.scale);
    for (const child of node.children) if (child.isBone || child.children.some(c => c.isBone) || MAX_BONES.includes(child.name)) out.add(copy(child));
    return out;
  };
  const scene = new T.Scene();
  scene.add(copy(root.getObjectByName("Hips")));
  return scene;
}
const FIST = { clip: "idle", time: 0 }, PIECE_LIMIT = 45 * Math.PI / 180;

const worldQuat = o => o.getWorldQuaternion(new T.Quaternion());
const worldPos = o => o.getWorldPosition(new T.Vector3());
/** Rotation that turns direction a into b (both unit). */
const arc = (a, b) => new T.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
/** Keyframe times 0, 1/30, … up to and including the duration. */
const frames = duration => { const n = Math.round(duration * FPS); return n < 1 ? [0] : Array.from({ length: n + 1 }, (_, i) => i / n * duration); };

/** Rest data of a skeleton: nodes by name, rest locals and world transforms (scene at rest). */
function restOf(root, names) {
  root.updateMatrixWorld(true);
  const nodes = {}, rest = {};
  for (const name of names) {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`Knochen fehlt: ${name}`);
    nodes[name] = node;
    rest[name] = { local: node.quaternion.clone(), position: node.position.clone(), world: worldQuat(node), at: worldPos(node), parentWorld: worldQuat(node.parent) };
  }
  return { nodes, rest, parentInverse: name => nodes[name].parent.matrixWorld.clone().invert() };
}

/**
 * A skeleton seen through Max's bone names: `map` names its node for each Max bone it has (Max himself:
 * the same names). Parents are the nearest mapped ancestors, so bones in between keep their rest.
 */
function rigOf(root, map) {
  const bones = MAX_BONES.filter(bone => map[bone]), base = restOf(root, bones.map(bone => map[bone]));
  const nodes = {}, rest = {};
  for (const bone of bones) { nodes[bone] = base.nodes[map[bone]]; rest[bone] = base.rest[map[bone]]; }
  const byNode = new Map(bones.map(bone => [nodes[bone], bone]));
  const parentOf = bone => { for (let node = nodes[bone].parent; node; node = node.parent) if (byNode.has(node)) return byNode.get(node); return null; };
  return { bones, nodes, rest, track: map, parentOf, parentInverse: bone => nodes[bone].parent.matrixWorld.clone().invert() };
}
const SAME = Object.fromEntries(MAX_BONES.map(bone => [bone, bone]));

/** Makes consecutive quaternions take the short way (q and -q are the same rotation). */
function continuous(values) {
  for (let i = 4; i < values.length; i += 4) {
    const dot = values[i] * values[i - 4] + values[i + 1] * values[i - 3] + values[i + 2] * values[i - 2] + values[i + 3] * values[i - 1];
    if (dot < 0) for (let k = 0; k < 4; k++) values[i + k] = -values[i + k];
  }
  return values;
}

/** Clip from per-frame local rotations (and hip positions) of Max's bones, or of the rig's nodes for them. */
function clipFrom(name, times, quats, hips, rig = { bones: MAX_BONES, track: SAME }) {
  const tracks = rig.bones.map(bone => new T.QuaternionKeyframeTrack(`${rig.track[bone]}.quaternion`, times, continuous(quats.flatMap(q => q[bone].toArray()))));
  tracks.push(new T.VectorKeyframeTrack(`${rig.track.Hips}.position`, times, hips.flatMap(p => p.toArray())));
  const clip = new T.AnimationClip(name, times[times.length - 1], tracks);
  return clip.optimize();
}

// ---- Quaternius: world rotations per bone --------------------------------------------------

/**
 * Transfers the clips of anims.glb onto Max. Each Max bone takes the world rotation its
 * Quaternius bone has relative to rest, applied to Max's bone after aligning its rest
 * direction with the Quaternius one (both rigs stand in a T-pose facing +Z). The hips move
 * by the Quaternius pelvis offset, scaled by the leg length so the feet stay on the ground.
 */
export function quaterniusClips(maxRoot, animsRoot, clips) {
  const max = restOf(maxRoot, MAX_BONES), source = restOf(animsRoot, Object.values(QUATERNIUS_MAP));
  const child = { Hips: null, Spine: "Chest", Chest: "UpperChest", UpperChest: "Neck", Neck: "Head", Head: null, ShoulderL: "UpperArmL", UpperArmL: "LowerArmL", LowerArmL: "HandL", HandL: null,
    ShoulderR: "UpperArmR", UpperArmR: "LowerArmR", LowerArmR: "HandR", HandR: null, UpperLegL: "LowerLegL", LowerLegL: "FootL", FootL: "ToesL", ToesL: null,
    UpperLegR: "LowerLegR", LowerLegR: "FootR", FootR: "ToesR", ToesR: null };
  // Max's bone in the Quaternius rest direction: aligned world rest rotation per bone.
  const aligned = {};
  for (const bone of MAX_BONES.filter(b => !HAND_PIECES.includes(b))) {
    const next = child[bone], src = QUATERNIUS_MAP[bone], srcNext = next && QUATERNIUS_MAP[next];
    const turn = next ? arc(max.rest[next].at.clone().sub(max.rest[bone].at), source.rest[srcNext].at.clone().sub(source.rest[src].at)) : new T.Quaternion();
    aligned[bone] = turn.multiply(max.rest[bone].world.clone());
  }
  const leg = (r, map = n => n) => r[map("FootL")].at.distanceTo(r[map("LowerLegL")].at) + r[map("LowerLegL")].at.distanceTo(r[map("UpperLegL")].at);
  const scale = leg(max.rest) / leg(source.rest, n => QUATERNIUS_MAP[n]);
  const hipsInverse = max.parentInverse("Hips");

  // Hanging: the held start of the climb, cut as the game cuts it from the kit's climb.
  const climb = clips.find(c => c.name === "climb");
  const all = climb ? [...clips, T.AnimationUtils.subclip(climb, "hang", 10, 11, FPS)] : clips;
  const mixer = new T.AnimationMixer(animsRoot), out = [];
  // Thumb or finger relative to its hand in the source; at the reference fist.
  const handOf = bone => bone.endsWith("L") ? "HandL" : "HandR";
  const inHand = bone => worldQuat(source.nodes[QUATERNIUS_MAP[handOf(bone)]]).invert().multiply(worldQuat(source.nodes[QUATERNIUS_MAP[bone]]));
  mixer.clipAction(clips.find(c => c.name === FIST.clip)).play(); mixer.setTime(FIST.time); animsRoot.updateMatrixWorld(true);
  const fist = Object.fromEntries(HAND_PIECES.map(bone => [bone, inHand(bone).invert()]));
  for (const clip of all) {
    mixer.stopAllAction(); mixer.uncacheRoot(animsRoot);
    const action = mixer.clipAction(clip); action.play();
    const times = frames(clip.duration), quats = [], hips = [];
    for (const t of times) {
      mixer.setTime(Math.max(0, Math.min(t, clip.duration - 1e-4))); animsRoot.updateMatrixWorld(true);
      const world = {}, local = {};
      for (const bone of MAX_BONES) {
        if (HAND_PIECES.includes(bone)) {
          // Change against the fist in the source hand's frame → character axes → Max's hand frame.
          const hand = QUATERNIUS_MAP[handOf(bone)], change = inHand(bone).multiply(fist[bone]);
          const axes = source.rest[hand].world.clone().multiply(change).multiply(source.rest[hand].world.clone().invert());
          const target = max.rest[handOf(bone)].world, turn = target.clone().invert().multiply(axes).multiply(target);
          const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
          const limited = angle > PIECE_LIMIT ? new T.Quaternion().slerp(turn, PIECE_LIMIT / angle) : turn;
          local[bone] = limited.multiply(max.rest[bone].local.clone());
          continue;
        }
        const src = QUATERNIUS_MAP[bone], delta = worldQuat(source.nodes[src]).multiply(source.rest[src].world.clone().invert());
        world[bone] = delta.multiply(aligned[bone].clone());
      }
      for (const bone of MAX_BONES) {
        if (HAND_PIECES.includes(bone)) continue;
        const parent = max.nodes[bone].parent.name;
        const parentWorld = world[parent] ?? max.rest[bone].parentWorld;
        local[bone] = parentWorld.clone().invert().multiply(world[bone]);
      }
      quats.push(local);
      const offset = worldPos(source.nodes.pelvis).sub(source.rest.pelvis.at).multiplyScalar(scale);
      hips.push(max.rest.Hips.at.clone().add(offset).applyMatrix4(hipsInverse));
    }
    out.push(clipFrom(clip.name, times, quats, hips));
  }
  mixer.stopAllAction();
  return out;
}

// ---- Claude: hand-keyed poses ----------------------------------------------------------------

/**
 * A pose names rotations in character space (+X the figure's left, +Y up, +Z forward), in
 * degrees as [x, y, z] applied z, then x, then y, each relative to the bone's rest as if its
 * parent stood in the T-pose: children follow their parents. "Hips.p" moves the hips in metres.
 * Feet: "footL"/"footR" [x, y, z] are ankle targets relative to rest for leg IK, weighted by
 * "ikL"/"ikR" (1 = planted by IK, 0 = the leg rotations given). "kneeOut" turns the knees out.
 */
const ARM_DOWN = 74;
const BASE = {
  "Hips.p": [0, -.012, 0], "Hips.r": [0, 0, 0],
  "Spine.r": [2, 0, 0], "Chest.r": [-1, 0, 0], "UpperChest.r": [0, 0, 0], "Neck.r": [-2, 0, 0], "Head.r": [1, 0, 0],
  "ShoulderL.r": [0, 0, 0], "ShoulderR.r": [0, 0, 0],
  "UpperArmL.r": [-4, -4, -ARM_DOWN], "UpperArmR.r": [-4, 4, ARM_DOWN],
  "LowerArmL.r": [0, -14, 0], "LowerArmR.r": [0, 14, 0],
  "HandL.r": [0, 0, -6], "HandR.r": [0, 0, 6],
  // Max's hands are fists: the finger group opens (+z on the left) or squeezes (-z); the thumb lifts with +z.
  "ThumbL.r": [0, 0, 0], "ThumbR.r": [0, 0, 0], "FingersL.r": [0, 0, 6], "FingersR.r": [0, 0, -6],
  "UpperLegL.r": [0, 0, 0], "UpperLegR.r": [0, 0, 0], "LowerLegL.r": [0, 0, 0], "LowerLegR.r": [0, 0, 0],
  "FootL.r": [0, 0, 0], "FootR.r": [0, 0, 0], "ToesL.r": [0, 0, 0], "ToesR.r": [0, 0, 0],
  footL: [0, 0, 0], footR: [0, 0, 0], ikL: 1, ikR: 1, kneeOut: 4
};
const pose = (over = {}) => ({ ...BASE, ...over });
/** Left/right pair: the right side mirrors y and z rotations (and x offsets of targets). */
const both = (bone, [x, y, z]) => ({ [`${bone}L.r`]: [x, y, z], [`${bone}R.r`]: [x, -y, -z] });
/** Arms: swung forward (degrees), elbows bent, lowered from the T-pose, turned towards the front. */
const arms = (swingL, swingR, elbowL, elbowR, down = ARM_DOWN, front = 4) => ({
  "UpperArmL.r": [-swingL, -front, -down], "UpperArmR.r": [-swingR, front, down],
  "LowerArmL.r": [0, -elbowL, 0], "LowerArmR.r": [0, elbowR, 0]
});

/** Catmull-Rom through keyed values; `loop` wraps around. */
function spline(keys, t, loop, duration) {
  const n = keys.length;
  let i = keys.findIndex((k, j) => j < n - 1 && t >= k.t && t <= keys[j + 1].t);
  if (i < 0) i = t < keys[0].t ? 0 : n - 2;
  const k1 = keys[i], k2 = keys[i + 1], span = Math.max(1e-6, k2.t - k1.t), u = Math.min(1, Math.max(0, (t - k1.t) / span));
  // Neighbours beyond the ends: wrapped by whole cycles for loops, the end key otherwise.
  const at = j => {
    if (!loop) return keys[Math.min(n - 1, Math.max(0, j))];
    const wraps = Math.floor(j / (n - 1)), k = keys[j - wraps * (n - 1)];
    return { t: k.t + wraps * duration, value: k.value };
  };
  const k0 = at(i - 1), k3 = at(i + 2);
  const out = [];
  for (let c = 0; c < k1.value.length; c++) {
    const p0 = k0.value[c], p1 = k1.value[c], p2 = k2.value[c], p3 = k3.value[c];
    // Tangents scaled to the neighbouring spans (non-uniform Catmull-Rom).
    const m1 = (p2 - p0) / Math.max(1e-6, k2.t - k0.t) * span, m2 = (p3 - p1) / Math.max(1e-6, k3.t - k1.t) * span;
    const u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2);
  }
  return out;
}

const euler = ([x, y, z]) => new T.Quaternion().setFromEuler(new T.Euler(x * DEG, y * DEG, z * DEG, "YXZ"));

/** Poses a rig (Max's names) for one set of parameters: local rotations of all bones and the hip position. */
function solve(max, p) {
  const delta = {};
  for (const bone of max.bones) delta[bone] = euler(p[`${bone}.r`] ?? [0, 0, 0]);
  // Cumulative world deltas (a child's delta is relative to its parent's).
  const world = {};
  for (const bone of max.bones) { const parent = max.parentOf(bone); world[bone] = (world[parent] ?? new T.Quaternion()).clone().multiply(delta[bone]); }
  // `lower`: every pose a little lower (claudeClips `standHips`), the planted feet bend the knees for it.
  const hipsAt = max.rest.Hips.at.clone().add(new T.Vector3(...p["Hips.p"])).add(new T.Vector3(0, max.lower ?? 0, 0));
  for (const side of ["L", "R"]) {
    const weight = p[`ik${side}`];
    if (weight <= 0) continue;
    const thigh = `UpperLeg${side}`, shin = `LowerLeg${side}`, foot = `Foot${side}`;
    const hipsWorld = world.Hips, r = max.rest;
    const hip = hipsAt.clone().add(r[thigh].at.clone().sub(r.Hips.at).applyQuaternion(hipsWorld));
    const target = r[foot].at.clone().add(new T.Vector3(...p[`foot${side}`]));
    const l1 = r[shin].at.distanceTo(r[thigh].at), l2 = r[foot].at.distanceTo(r[shin].at);
    const reach = target.clone().sub(hip), d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-3, reach.length())), dir = reach.normalize();
    // Knees bend forward (with the hips' turn) and a little outwards.
    const out = (side === "L" ? 1 : -1) * Math.tan(p.kneeOut * DEG);
    const pole = FORWARD.clone().add(new T.Vector3(out, 0, 0)).applyQuaternion(hipsWorld);
    const side2 = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const angle = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const thighDir = dir.clone().multiplyScalar(Math.cos(angle)).add(side2.multiplyScalar(Math.sin(angle)));
    const knee = hip.clone().add(thighDir.clone().multiplyScalar(l1)), shinDir = target.clone().sub(knee).normalize();
    const rest0 = r[shin].at.clone().sub(r[thigh].at).normalize(), rest1 = r[foot].at.clone().sub(r[shin].at).normalize();
    const gThigh = arc(rest0.clone().applyQuaternion(hipsWorld), thighDir).multiply(hipsWorld.clone());
    const gShin = arc(rest1.clone().applyQuaternion(gThigh), shinDir).multiply(gThigh.clone());
    // The foot keeps its own rotation from the pose in world space (flat on the ground by default).
    const gFoot = euler(p[`${foot}.r`]).premultiply(euler([0, (p["Hips.r"][1]) * .35, 0]));
    const ik = { [thigh]: hipsWorld.clone().invert().multiply(gThigh), [shin]: gThigh.clone().invert().multiply(gShin), [foot]: gShin.clone().invert().multiply(gFoot) };
    for (const bone of [thigh, shin, foot]) {
      delta[bone].slerp(ik[bone], weight);
      world[bone] = world[max.parentOf(bone)].clone().multiply(delta[bone]);
    }
  }
  const local = {};
  for (const bone of max.bones) {
    const parentRest = max.rest[bone].parentWorld;
    local[bone] = parentRest.clone().invert().multiply(delta[bone]).multiply(parentRest).multiply(max.rest[bone].local);
  }
  return { local, hips: hipsAt.applyMatrix4(max.parentInverse("Hips")) };
}

/** A clip from keyed poses: parameters interpolated per frame, then solved (IK per frame). */
function keyed(max, name, duration, keys, loop) {
  const names = Object.keys(BASE);
  const flat = keys.map(k => ({ t: k.t, value: names.flatMap(n => [].concat(k.pose[n])) }));
  const sizes = names.map(n => [].concat(BASE[n]).length);
  const times = frames(duration), quats = [], hips = [];
  for (const t of times) {
    const values = spline(flat, t, loop, duration), p = {};
    let at = 0;
    names.forEach((n, i) => { const v = values.slice(at, at + sizes[i]); p[n] = sizes[i] === 1 ? v[0] : v; at += sizes[i]; });
    p.ikL = Math.min(1, Math.max(0, p.ikL)); p.ikR = Math.min(1, Math.max(0, p.ikR));
    const s = solve(max, p);
    quats.push(s.local); hips.push(s.hips);
  }
  return clipFrom(name, times, quats, hips, max);
}

/** Phase keys of a loop (fractions of `duration`), closed by repeating the first. */
const cycle = (duration, poses) => [...poses.map(([f, q]) => ({ t: f * duration, pose: q })), { t: duration, pose: poses[0][1] }];

function idle(max) {
  // Breathing in 2 s, weight on the left, then the right foot; arms hang loose and lag behind.
  const d = 2;
  return keyed(max, "idle", d, cycle(d, [
    [0, pose({ ...arms(4, 4, 14, 14) })],
    [.25, pose({ "Hips.p": [.014, -.016, 0], "Hips.r": [0, -2, -1.6], "Spine.r": [2, 1, 1.2], "Chest.r": [-2.6, 0, .5], "UpperChest.r": [-1.4, 0, 0], ...both("Fingers", [0, 0, 10]), "Head.r": [1, 3, -.8], "ShoulderL.r": [0, 0, 1.4], "ShoulderR.r": [0, 0, -1.4], ...arms(3, 5, 16, 12) })],
    [.5, pose({ "Chest.r": [-1.5, 0, 0], ...arms(5, 3, 13, 15) })],
    [.75, pose({ "Hips.p": [-.014, -.016, 0], "Hips.r": [0, 2, 1.6], "Spine.r": [2, -1, -1.2], "Chest.r": [-2.6, 0, -.5], "UpperChest.r": [-1.4, 0, 0], ...both("Fingers", [0, 0, 10]), "Head.r": [1, -2, .8], "ShoulderL.r": [0, 0, 1.4], "ShoulderR.r": [0, 0, -1.4], ...arms(5, 3, 12, 16) })]
  ]), true);
}

function run(max) {
  // Running in place, two steps in 0.67 s: contact, down, pass, up for each foot; arms counter-swing.
  const d = 2 / 3, lean = 9;
  // One step with the front leg F; `mirror` swaps the legs (and the turn of hips and chest).
  const step = (q, mirror) => {
    const [F, B] = mirror ? ["R", "L"] : ["L", "R"];
    const sign = mirror ? -1 : 1;
    return pose({
      ikL: 0, ikR: 0, kneeOut: 0,
      "Spine.r": [lean, 0, 0], "Chest.r": [2, q.twist * .55 * sign, 0], "UpperChest.r": [0, q.twist * .6 * sign, 0], ...both("Fingers", [0, 0, -2]), "Hips.r": [0, -q.twist * .7 * sign, q.tilt * sign], "Neck.r": [-lean * .6, 0, 0], "Head.r": [-3, -q.twist * .5 * sign, 0],
      "Hips.p": [0, q.bob, 0],
      [`UpperLeg${F}.r`]: [-q.frontThigh, 0, 0], [`LowerLeg${F}.r`]: [q.frontKnee, 0, 0], [`Foot${F}.r`]: [q.frontFoot, 0, 0],
      [`UpperLeg${B}.r`]: [-q.backThigh, 0, 0], [`LowerLeg${B}.r`]: [q.backKnee, 0, 0], [`Foot${B}.r`]: [q.backFoot, 0, 0],
      // The arm opposite the front leg swings forward, elbows bent at a right angle.
      ...(mirror ? arms(q.armFront, q.armBack, 92, 82, 70, 0) : arms(q.armBack, q.armFront, 82, 92, 70, 0))
    });
  };
  const phases = [
    { bob: -.03, frontThigh: 30, frontKnee: 18, frontFoot: -6, backThigh: -28, backKnee: 62, backFoot: 24, armFront: 42, armBack: -30, twist: 7, tilt: 0 },
    { bob: -.06, frontThigh: 14, frontKnee: 42, frontFoot: 4, backThigh: -12, backKnee: 92, backFoot: 18, armFront: 26, armBack: -18, twist: 4, tilt: -2.5 },
    { bob: -.025, frontThigh: -14, frontKnee: 26, frontFoot: 18, backThigh: 30, backKnee: 100, backFoot: 10, armFront: -4, armBack: 6, twist: 0, tilt: -1.5 },
    { bob: .02, frontThigh: -32, frontKnee: 40, frontFoot: 34, backThigh: 46, backKnee: 70, backFoot: -4, armFront: -26, armBack: 34, twist: -5, tilt: 0 }
  ];
  const keys = [];
  phases.forEach((q, i) => keys.push([i / 8, step(q, false)]));
  phases.forEach((q, i) => keys.push([.5 + i / 8, step(q, true)]));
  return keyed(max, "run", d, cycle(d, keys), true);
}

// Jump poses shared by the whole jump and the game pieces.
const CROUCH = pose({ "Hips.p": [0, -.17, -.03], "Hips.r": [12, 0, 0], "Spine.r": [14, 0, 0], "Chest.r": [4, 0, 0], "Neck.r": [-10, 0, 0], "Head.r": [-6, 0, 0], ...arms(-48, -48, 18, 18, 64, 4) });
// Push-off on the balls of the feet: ankles lifted, feet pointing down, toes bent back flat.
const PUSH = pose({ "Hips.p": [0, .07, .01], "Hips.r": [-3, 0, 0], "Spine.r": [-4, 0, 0], footL: [0, .06, -.02], footR: [0, .06, -.02],
  "FootL.r": [38, 0, 0], "FootR.r": [38, 0, 0], "ToesL.r": [-38, 0, 0], "ToesR.r": [-38, 0, 0], ...arms(118, 118, 24, 24, 52, 12) });
const TUCK = (rise, thigh = 52, knee = 88) => pose({ ikL: 0, ikR: 0, "Hips.p": [0, rise, 0], "Spine.r": [6, 0, 0], ...both("Fingers", [0, 0, 24]), ...both("Thumb", [0, 0, 18]), ...both("UpperLeg", [-thigh, 0, 6]), ...both("LowerLeg", [knee, 0, 0]), ...both("Foot", [22, 0, 0]), ...arms(70, 70, 34, 34, 28, 26) });
const REACH = rise => pose({ ikL: 0, ikR: 0, "Hips.p": [0, rise, 0], "Spine.r": [3, 0, 0], ...both("Fingers", [0, 0, 20]), ...both("Thumb", [0, 0, 12]), ...both("UpperLeg", [-16, 0, 4]), ...both("LowerLeg", [22, 0, 0]), ...both("Foot", [18, 0, 0]), ...arms(36, 36, 26, 26, 40, 22) });
const TOUCH = pose({ "Hips.p": [0, -.04, 0], "Spine.r": [6, 0, 0], ...arms(30, 30, 28, 28, 48, 20) });
const ABSORB = pose({ "Hips.p": [0, -.16, -.02], "Hips.r": [10, 0, 0], "Spine.r": [9, 0, 0], "UpperChest.r": [4, 0, 0], "Neck.r": [-8, 0, 0], ...arms(26, 26, 30, 30, 62, 12) });

function jumps(max) {
  const whole = keyed(max, "jump", 1.1, [
    { t: 0, pose: pose() }, { t: .24, pose: CROUCH }, { t: .36, pose: PUSH }, { t: .5, pose: TUCK(.24, 40, 66) }, { t: .64, pose: TUCK(.3) },
    { t: .8, pose: REACH(.1) }, { t: .87, pose: TOUCH }, { t: .96, pose: ABSORB }, { t: 1.1, pose: pose() }
  ], false);
  // Game pieces: the physics lifts the whole figure, so the hips stay at standing height (BASE).
  // Take-off: legs stretched, feet pointing down, arms thrown up; then the tuck the air loop holds.
  const stand = BASE["Hips.p"][1];
  const launch = pose({ ikL: 0, ikR: 0, "Spine.r": [-3, 0, 0], ...both("UpperLeg", [4, 0, 2]), ...both("LowerLeg", [6, 0, 0]), ...both("Foot", [32, 0, 0]), ...arms(118, 118, 24, 24, 52, 12) });
  const start = keyed(max, "jumpStart", .3, [{ t: 0, pose: pose({ ...arms(60, 60, 20, 20, 60, 8) }) }, { t: .08, pose: launch }, { t: .3, pose: TUCK(stand, 44, 72) }], false);
  const air = keyed(max, "air", .6, cycle(.6, [[0, TUCK(stand, 44, 72)], [.5, TUCK(stand - .008, 40, 66)]]), true);
  const land = keyed(max, "land", .32, [{ t: 0, pose: TOUCH }, { t: .1, pose: ABSORB }, { t: .32, pose: pose() }], false);
  return [whole, start, air, land];
}

function punch(max) {
  // Right straight from a short guard: the left foot steps forward, hips and chest turn into the
  // punch so the right fist reaches straight ahead at shoulder height, then back to standing.
  const stance = { footL: [.02, 0, .09], footR: [-.02, 0, -.05] };
  const guard = { ...arms(56, 56, 118, 118, 60, 12), "HandL.r": [0, 0, 8], "HandR.r": [0, 0, -8], ...both("Fingers", [0, 0, -8]) };
  const wind = pose({ ...stance, ...guard, "Hips.p": [0, -.05, -.01], "Hips.r": [3, -12, 0], "Spine.r": [6, -6, 0], "Chest.r": [0, -5, 0], "UpperChest.r": [0, -5, 0], "Head.r": [-4, 18, 0] });
  // At the hit the right arm points forward: lowered by 0 (horizontal), turned forward by 90.
  const hit = pose({ ...stance, ...guard, "UpperArmR.r": [-6, 88, 6], "LowerArmR.r": [0, 6, 0], "HandR.r": [0, 0, 0], "ShoulderR.r": [0, 10, 0],
    "Hips.p": [0, -.06, .05], "Hips.r": [6, 16, 0], "Spine.r": [8, 9, 0], "Chest.r": [2, 8, 0], "UpperChest.r": [0, 8, 0], "Head.r": [-6, -34, 0] });
  const back = pose({ ...stance, ...guard, "Hips.p": [0, -.045, .01], "Hips.r": [3, -2, 0], "Spine.r": [5, -2, 0], "Head.r": [-3, 2, 0] });
  return keyed(max, "punch", .75, [
    { t: 0, pose: pose() }, { t: .14, pose: wind }, { t: .25, pose: hit }, { t: .36, pose: hit }, { t: .54, pose: back }, { t: .75, pose: pose() }
  ], false);
}

/**
 * Ankle targets for a body turned by `yaw` degrees about the hips, each foot `wide` metres further out
 * (in the body's frame) and lifted by `lift`; the feet turn with the body.
 */
function turnedFeet(max, yaw, { wide = 0, lift = 0 } = {}) {
  const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw * DEG), hips = max.rest.Hips.at, out = {};
  for (const side of ["L", "R"]) {
    const rest = max.rest[`Foot${side}`].at, from = rest.clone().sub(hips).setY(0);
    from.x += (side === "L" ? 1 : -1) * wide;
    out[`foot${side}`] = from.applyQuaternion(turn).add(hips).setY(rest.y + lift).sub(rest).toArray();
    // The IK keeps 35 % of the hips' turn on the feet; the rest comes from here.
    out[`Foot${side}.r`] = [0, yaw * .65, 0];
  }
  return out;
}

function taunt(max) {
  // Hop round to show the back, bend over with the bottom pushed out, a hand on the knee and a look back
  // over the shoulder; wiggle three times with two slaps, straighten and hop round to the front again.
  // The turn goes on to 360°, so both hops spin the same way.
  const at = (yaw, over = {}, feet = {}) => pose({ ...turnedFeet(max, yaw, feet), ...over, "Hips.r": [over.tilt ?? 0, yaw + (over.sway ?? 0), over.roll ?? 0] });
  const dip = (yaw, wide = 0) => at(yaw, { "Hips.p": [0, -.07, 0], tilt: 6, "Spine.r": [8, 0, 0], "Neck.r": [-4, 0, 0], ...arms(-12, -12, 34, 34, 62, 8) }, { wide });
  const hop = yaw => at(yaw, { "Hips.p": [0, .06, 0], tilt: -2, "Spine.r": [-3, 0, 0], ...arms(28, 28, 46, 46, 42, 14) }, { lift: .07, wide: .02 });
  // Bent over: hips tilted forward and pushed back, the torso low, the head turned back to the viewer.
  const leftOnKnee = { "UpperArmL.r": [-58, -6, -80], "LowerArmL.r": [0, -16, 0], "HandL.r": [0, 0, -10], "FingersL.r": [0, 0, 22] };
  const rightOnBottom = (reach, bend, out) => ({ "UpperArmR.r": [reach, 30, 80 - out], "LowerArmR.r": [0, bend, 0], "HandR.r": [0, 0, 18], "FingersR.r": [0, 0, -26], "ThumbR.r": [0, 0, 10] });
  const over = (sway, roll, x, hand) => at(180, {
    "Hips.p": [x, -.12, .1], tilt: 46, sway, roll,
    "Spine.r": [18, -sway * .4, -roll * .55], "Chest.r": [8, 16, -roll * .25], "UpperChest.r": [4, 24, 0],
    "Neck.r": [-14, 34, 0], "Head.r": [-24, 50, 8], ...leftOnKnee, ...hand
  }, { wide: .09 });
  const rest = rightOnBottom(14, 24, 0), wind = rightOnBottom(34, 95, 45), slap = rightOnBottom(22, 10, -6);
  const W = 18, S = 12, X = .035;
  return keyed(max, "taunt", 2.8, [
    { t: 0, pose: pose() }, { t: .14, pose: dip(0) }, { t: .32, pose: hop(90) }, { t: .5, pose: dip(180, .05) },
    { t: .8, pose: over(0, 0, 0, rest) },
    { t: .96, pose: over(-S, W, X, wind) }, { t: 1.1, pose: over(S, -W, -X, slap) }, { t: 1.25, pose: over(-S, W, X, rest) },
    { t: 1.4, pose: over(S, -W, -X, wind) }, { t: 1.54, pose: over(-S, W, X, slap) }, { t: 1.7, pose: over(S, -W, -X, rest) },
    { t: 1.88, pose: over(0, 0, 0, rest) }, { t: 2.12, pose: dip(180, .05) }, { t: 2.3, pose: hop(270) }, { t: 2.48, pose: dip(360) },
    { t: 2.8, pose: at(360) }
  ], false);
}

/**
 * Claude's clips for Max: the same names and roles as the clips that come with the model. `standHips`: the hip
 * height (character space, metres) of another idle they play with (Mili stands in Codex' idle, knees relaxed);
 * every pose then sits as much lower, so standing, punching and the jump pieces start where that idle stands.
 */
export function claudeClips(maxRoot, { standHips } = {}) {
  const max = rigOf(maxRoot, SAME);
  if (standHips !== undefined) max.lower = standHips - (max.rest.Hips.at.y + BASE["Hips.p"][1]);
  return [idle(max), run(max), ...jumps(max), punch(max), taunt(max)];
}

/** Max's bones on the shared kit's skeleton (anims.glb), without thumb and finger group. */
const KIT_BODY = Object.fromEntries(Object.entries(QUATERNIUS_MAP).filter(([bone]) => !HAND_PIECES.includes(bone)));

/**
 * The taunt for the shared kit (anims.glb, also Bolt and Glubschi): Claude's poses on the Quaternius
 * skeleton. Bones the poses do not name (root, the finger roots) keep the first frame of `idle`; the
 * fingers open halfway towards the flat rest hand for the slaps.
 */
export function kitTaunt(animsRoot, clips) {
  const rig = rigOf(animsRoot, KIT_BODY), clip = taunt(rig), idleClip = clips.find(c => c.name === "idle");
  const named = new Set(Object.values(KIT_BODY)), [first, last] = [0, clip.duration];
  for (const track of idleClip.tracks) {
    const [bone, prop] = track.name.split(".");
    if (named.has(bone) && !(bone === KIT_BODY.Hips && prop === "position") || clip.tracks.some(t => t.name === track.name)) continue;
    const size = track.getValueSize(), value = Array.from(track.values.slice(0, size));
    if (prop === "quaternion" && /^(thumb|index|middle|ring|pinky)_/.test(bone)) {
      const node = animsRoot.getObjectByName(bone), open = node.quaternion.clone().slerp(new T.Quaternion().fromArray(value), .5);
      value.splice(0, 4, ...open.toArray());
    }
    clip.tracks.push(new track.constructor(track.name, [first, last], [...value, ...value]));
  }
  return clip;
}

/** Bake a sequence of character-space poses on either production skeleton. */
export function poseLibrary(root, sequences, kit = false) {
  const rig = rigOf(root, kit ? KIT_BODY : SAME);
  return Object.entries(sequences).map(([name, keys]) => {
    const duration = keys.at(-1)[0], loop = keys[0][1] === keys.at(-1)[1];
    return keyed(rig, name, duration, keys.map(([t, p]) => ({ t, pose: pose(p) })), loop);
  });
}

/** The neutral pose parameters every pose starts from (see `pose`). */
export const POSE_BASE = BASE;

/**
 * Bake poses that the caller evaluates itself at every frame (own interpolation, e.g. eased
 * segments) on either production skeleton: `poseAt(t)` returns pose parameters over `POSE_BASE`.
 * The same solver as `poseLibrary` (IK per frame); used by the combat animation pilot.
 */
export function bakePoses(root, name, duration, poseAt, { kit = false, fps = FPS } = {}) {
  const rig = rigOf(root, kit ? KIT_BODY : SAME);
  const n = Math.max(1, Math.round(duration * fps)), times = Array.from({ length: n + 1 }, (_, i) => i / n * duration);
  const quats = [], hips = [];
  for (const t of times) {
    const p = pose(poseAt(t));
    p.ikL = Math.min(1, Math.max(0, p.ikL)); p.ikR = Math.min(1, Math.max(0, p.ikR));
    const s = solve(rig, p);
    quats.push(s.local); hips.push(s.hips);
  }
  return clipFrom(name, times, quats, hips, rig);
}

/**
 * Max's node chain from the file's top node down to the bones (names and rest transforms, no
 * mesh): Unity addresses the clips of max_hornhelm.glb as "max_hornhelm/Node-1/Max_Rig/Root/Hips/…",
 * so the transferred clips must resolve to the same paths. The unnamed node gets that name here.
 */
export function chainOf(root) {
  const copy = node => {
    const out = new T.Object3D(); out.name = node.name || "Node-1";
    out.position.copy(node.position); out.quaternion.copy(node.quaternion); out.scale.copy(node.scale);
    for (const child of node.children) { let bone = false; child.traverse(o => { bone ||= o.isBone; }); if (bone) out.add(copy(child)); }
    return out;
  };
  const scene = new T.Scene();
  for (const top of root.children) scene.add(copy(top));
  return scene;
}

/** Extra clips for the mobile Mili rig. Everything is baked here, including hand IK and foot contact. */
import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { withoutImages } from "./glb-embed.mjs";

const V = (x, y, z) => new T.Vector3(x, y, z);
const world = node => node.getWorldQuaternion(new T.Quaternion());
const at = node => node.getWorldPosition(V());
const turn = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(...[x, y, z].map(T.MathUtils.degToRad), "YXZ"));
const ease = (t, a, b) => T.MathUtils.smoothstep(t, a, b);

export async function addMiliAnimations({ source, json, attribute }) {
  const loader = new GLTFLoader();
  const { scene, animations } = await loader.parseAsync(withoutImages(source), "");
  const reference = await loader.parseAsync(withoutImages(readFileSync("public/models/lab/mili.quaternius.glb")), "");
  const bones = {}, rest = {}, ids = new Map(json.nodes.map((n, i) => [T.PropertyBinding.sanitizeNodeName(n.name), i]));
  scene.updateMatrixWorld(true);
  scene.traverse(b => {
    if (!b.isBone || /^Breast[LR]$/.test(b.name)) return;
    bones[b.name] = b;
    rest[b.name] = { local: b.quaternion.clone(), world: world(b), parent: world(b.parent).invert() };
  });
  const { Hips } = bones;
  const shoes = scene.getObjectByName("Arcade_Mili_|_Costume_2");
  const p = shoes.geometry.attributes.position, sole = [];
  for (let i = 0; i < p.count; i++) if (p.getY(i) < .25) sole.push(i);
  const contacts = ["Arcade_Mili_|_Costume_1", "Arcade_Mili_|_Costume_4", "Head_Skin"].map(n => scene.getObjectByName(n));
  function ground(wholeBody = false) {
    scene.updateMatrixWorld(true);
    let min = Infinity;
    const point = V();
    for (const i of sole) min = Math.min(min, shoes.getVertexPosition(i, point).y);
    if (wholeBody) for (const mesh of contacts) {
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) min = Math.min(min, mesh.getVertexPosition(i, point).y);
    }
    return min;
  }

  // Write one time axis per clip. Skip unchanged bind joints, including the two runtime springs.
  function bake(name, duration, pose, fps = 30) {
    const n = Math.round(duration * fps);
    const times = Float32Array.from({ length: n + 1 }, (_, i) => n ? i * duration / n : 0);
    const input = attribute(times, "SCALAR", 1);
    Object.assign(json.accessors[input], { min: [0], max: [times[n]] });
    const samplers = [], channels = [];
    function track(node, path, values, type, dim) {
      const output = attribute(new Float32Array(values), type, dim);
      const sampler = samplers.push({ input, output }) - 1;
      channels.push({ sampler, target: { node: ids.get(node), path } });
    }
    const position = [], rotation = new Map(), faces = new Map();
    for (const t of times) {
      const expression = pose(t);
      position.push(...Hips.position.toArray());
      for (const [joint, b] of Object.entries(bones)) {
        if (!rotation.has(joint)) rotation.set(joint, []);
        const q = b.quaternion.clone().normalize(), values = rotation.get(joint);
        // Keep the quaternion hemisphere continuous through a turn.
        const sign = values.length && q.dot(new T.Quaternion().fromArray(values, values.length - 4)) < 0 ? -1 : 1;
        values.push(...q.toArray().map(v => sign * v));
      }
      if (expression) for (const mesh of ["Head_Skin", "Eyelashes", "Eyebrows"]) {
        const keys = json.meshes[json.nodes[ids.get(mesh)].mesh].extras.targetNames;
        if (!faces.has(mesh)) faces.set(mesh, []);
        faces.get(mesh).push(...keys.map(k => expression[k] ?? 0));
      }
    }
    track("Hips", "translation", position, "VEC3", 3);
    for (const [joint, values] of rotation) {
      const bind = rest[joint].local.toArray();
      if (values.every((v, i) => Math.abs(v - bind[i % 4]) < 1e-6)) continue;
      track(joint, "rotation", values, "VEC4", 4);
    }
    for (const [mesh, values] of faces) track(mesh, "weights", values, "SCALAR", 1);
    json.animations.push({ name, channels, samplers });
  }

  const mixer = new T.AnimationMixer(scene);
  const play = (m, clip) => {
    m.stopAllAction();
    const a = m.clipAction(clip).setLoop(T.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
  };
  // The v4 jump has a short crouch on both ends. Keep the shoes on the floor for those
  // frames. Only the complete jump in the gallery may include upward root motion.
  const jump = animations.find(a => a.name === "Jump");
  play(mixer, jump);
  const full = json.animations.find(a => a.name === "Jump");
  const hip = full.channels.find(c => c.target.node === ids.get("Hips") && c.target.path === "translation");
  const heights = [];
  for (let frame = 0; frame <= 29; frame++) {
    mixer.setTime(frame / 24);
    if (frame <= 9 || frame >= 24) Hips.position.y -= ground();
    heights.push(...Hips.position.toArray());
  }
  const time = attribute(Float32Array.from({ length: 30 }, (_, i) => i / 24), "SCALAR", 1);
  Object.assign(json.accessors[time], { min: [0], max: [jump.duration] });
  full.samplers[hip.sampler] = { input: time, output: attribute(Float32Array.from(heights), "VEC3", 3) };
  const neutral = Hips.position.y;
  function phase(frame, foot) {
    mixer.setTime(frame / 24);
    if (foot) Hips.position.y -= ground();
    else Hips.position.y = neutral;
  }
  bake("jumpStart", .4, t => phase(t * 25, t <= .36));
  bake("air", .8, t => phase(15.5 - 1.5 * Math.cos(t * Math.PI * 2 / .8), false));
  bake("land", .3, t => phase(23 + t * 20, true));
  mixer.stopAllAction();

  // Hold her own planted idle for the base of the hand kiss and the relaxed arm pose.
  play(mixer, animations.find(a => a.name === "Idle"));
  mixer.setTime(0);
  const base = Object.values(bones).map(b => [b, b.quaternion.clone()]);
  const idleHips = Hips.position.clone();
  scene.updateMatrixWorld(true);
  const scale = new T.Box3().setFromObject(scene, true).getSize(V()).y / 1.6;
  function resetIdle() {
    Hips.position.copy(idleHips);
    for (const [b, q] of base) b.quaternion.copy(q);
  }
  mixer.stopAllAction();

  // The reference has the same joint locations and identity rest axes. Fold UpperChest
  // into Chest, then express each parent-relative turn in the mobile rig's local axes.
  const model = reference.scene, motion = new T.AnimationMixer(model);
  const src = Object.fromEntries(Object.keys(bones).map(k => [k, model.getObjectByName(k)]));
  const upper = model.getObjectByName("UpperChest");
  const targets = Object.keys(bones).filter(k => src[k]);
  const seated = ["slideStart", "slide", "hit", "roll", "death"];
  const standing = ["push", "hitLight", "dance", "cheer", "crouch", "crouchWalk", "drive"];
  for (const clip of reference.animations) {
    if (["idle", "jog", "jumpStart", "air", "land", "punch", "hang", "climb"].includes(clip.name)) continue;
    play(motion, clip);
    bake(clip.name, clip.duration, t => {
      motion.setTime(t);
      Hips.position.copy(src.Hips.position);
      const pose = Object.fromEntries(targets.map(k => [k, src[k].quaternion.clone()]));
      pose.Chest.multiply(upper.quaternion);
      const over = clip.name === "taunt" ? lookBack(pose, t) : 0;
      for (const k of targets) {
        bones[k].quaternion.copy(rest[k].parent).multiply(pose[k]).multiply(rest[k].world);
      }
      if (over) for (const [b, q] of base) {
        if (/Shoulder|Arm|Hand/.test(b.name)) b.quaternion.slerp(q, over);
      }
      // High heels and the longer dress need their own contact surface. Preserve
      // flight, climbing and both hops in the turn.
      if (standing.includes(clip.name)) Hips.position.y -= ground();
      if (seated.includes(clip.name)) Hips.position.y -= ground(true);
      if (["sprint", "dash", "taunt"].includes(clip.name)) {
        const gap = ground();
        Hips.position.y -= clip.name === "taunt" && t > .48 && t < 2.15 ? gap : Math.min(0, gap);
      }
      if (clip.name === "taunt") return { Smile_L: .325 + .28 * over, Smile_R: .43, BrowRaise_L: .55 * over };
    });
  }

  // PC.hangDrop = 1.55 m and PC.radius = .35 m for a 1.60 m racer. Match the first
  // part of the linear ascent in parcours.ts, then release the edge and step up.
  function ledge(k) {
    resetIdle();
    const pull = ease(k, 0, .45) - ease(k, .5, .92);
    const settle = ease(k, .48, .92);
    Hips.position.set(0, .852 - .17 * pull, -.018 + .103 * pull).lerp(idleHips, settle);
    const pose = (name, degrees) => {
      const b = bones[name], q = rest[name].parent.clone().multiply(turn(degrees, 0, 0)).multiply(rest[name].world);
      b.quaternion.slerp(q, 1 - settle);
    };
    pose("Hips", 3 + 25 * pull);
    pose("Spine", 6 + 13 * pull);
    pose("Neck", -15 - 8 * pull);
    pose("Head", -8 + 14 * pull);
    for (const [side, sign] of [["L", 1], ["R", -1]]) {
      const knee = side === "L" ? 1 : .45;
      pose("UpperLeg" + side, -28 - 94 * knee * pull);
      pose("LowerLeg" + side, 52 + 55 * knee * pull);
      pose("Foot" + side, -26 - 3 * pull);
      const release = ease(k, .3, .64);
      if (release >= 1) continue;
      const arm = ["UpperArm", "LowerArm", "Hand"].map(key => bones[key + side]);
      const start = arm.map(b => b.quaternion.clone());
      for (const joint of arm) joint.quaternion.copy(rest[joint.name].local);
      const grip = V((.215 + .12 * release) * sign, (1.55 * (1 - k / .7) + .032) * scale, .35 * scale);
      reach(arm, grip, V(sign * .9, -1.2, -.55));
      const hand = arm[2];
      aim(hand, bones["Middle3" + side], at(hand).add(V(0, -.18, 1)));
      arm.forEach((b, i) => b.quaternion.slerp(start[i], release));
    }
  }
  bake("hang", 1 / 30, () => ledge(0));
  bake("climb", 2 / 3, t => ledge(t / .603));
  bake("kiss", 2.4, t => {
    resetIdle();
    return kiss(bones, t);
  });
}

// Keep the two turning hops. Between them transfer weight from hip to hip,
// looking back over the shoulder. Counter-rotate both legs to preserve the stance.
function lookBack(pose, t) {
  const w = ease(t, .5, .82) - ease(t, 1.86, 2.12);
  const sway = Math.sin((t - .87) * Math.PI * 4);
  const previous = pose.Hips.clone();
  pose.Hips.slerp(turn(13, 199 + 9 * sway, 6 * sway), w);
  const counter = pose.Hips.clone().invert().multiply(previous);
  for (const leg of [pose.UpperLegL, pose.UpperLegR]) leg.premultiply(counter);
  pose.Spine.slerp(turn(3, 17, -5 * sway), w);
  pose.Chest.slerp(turn(-6, 26, 4), w);
  pose.Neck.slerp(turn(1, 31, -5), w);
  pose.Head.slerp(turn(6, 50 - 6 * sway, -8), w);
  return w;
}

// Rotate a joint in world space so its child reaches the target direction.
function aim(joint, child, target) {
  const origin = at(joint);
  const delta = new T.Quaternion().setFromUnitVectors(at(child).sub(origin).normalize(), target.clone().sub(origin).normalize());
  joint.quaternion.copy(world(joint.parent).invert().multiply(delta).multiply(world(joint)));
}

// Two-link arm, elbow on the outer side of the chest. Keep both bone lengths fixed.
function reach([arm, forearm, hand], wrist, pole) {
  const shoulder = at(arm), axis = wrist.clone().sub(shoulder);
  const a = shoulder.distanceTo(at(forearm)), b = at(forearm).distanceTo(at(hand));
  const d = T.MathUtils.clamp(axis.length(), Math.abs(a - b) + .001, a + b - .001);
  axis.normalize();
  const x = (a * a + d * d - b * b) / (2 * d);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const elbow = shoulder.addScaledVector(axis, x).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
  aim(arm, forearm, elbow);
  aim(forearm, hand, wrist);
}

function handBasis(fingers, across) {
  const x = fingers.normalize(), z = V().crossVectors(x, across).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, V().crossVectors(z, x), z));
}

function kiss(b, t) {
  const lift = ease(t, .08, .83) - ease(t, 1.65, 2.35);
  const send = ease(t, .98, 1.55), lean = ease(t, .12, 1) - ease(t, 1.35, 2.32);
  const lips = ease(t, .48, .82) - ease(t, 1.2, 1.58);
  const wink = ease(t, 1.18, 1.31) - ease(t, 1.41, 1.58);
  b.Spine.quaternion.multiply(turn(4 * lean, 0, 0));
  b.Chest.quaternion.multiply(turn(2 * lean, 8 * lean, 0));
  b.Head.quaternion.multiply(turn((-4 - 9 * send) * lift, -13 * lean, -10 * lift));
  const arm = [b.UpperArmR, b.LowerArmR, b.HandR];
  const start = arm.map(joint => joint.quaternion.clone());
  const fingers = V(.73, .67, -.12).lerp(V(.18, .16, 1), send).normalize();
  const thumb = V(-.68, .73, 0).lerp(V(-1, .05, .12), send);
  const mouth = b.Head.localToWorld(V(0, .068, .112));
  const wrist = mouth.addScaledVector(fingers, -.135).lerp(V(-.105, 1.405, .422), send);
  reach(arm, wrist, V(-.82, -1, .3));
  const palm = handBasis(at(b.Middle3R).sub(at(b.HandR)), at(b.Index1R).sub(at(b.Little1R)));
  const target = handBasis(fingers, thumb).multiply(palm.invert()).multiply(world(b.HandR));
  // Share the palm turn with the forearm instead of twisting the wrist alone.
  const roll = target.clone().multiply(world(b.HandR).invert());
  const axis = at(b.HandR).sub(at(b.LowerArmR)).normalize();
  const amount = 2 * Math.atan2(axis.dot(V(roll.x, roll.y, roll.z)) * Math.sign(roll.w), Math.abs(roll.w));
  const localAxis = axis.applyQuaternion(world(b.LowerArmR).invert());
  b.LowerArmR.quaternion.multiply(new T.Quaternion().setFromAxisAngle(localAxis, amount * .72));
  b.HandR.quaternion.copy(world(b.LowerArmR).invert().multiply(target));
  for (const [i, joint] of arm.entries()) joint.quaternion.slerp(start[i], 1 - lift);
  return { Smile_L: .325 * (1 - lips), Smile_R: .43 * (1 - lips) + .18 * wink,
    MouthPucker: .85 * lips, MouthFunnel: .18 * lips, Blink_L: wink, BrowRaise_R: .6 * wink, EyeSquint_R: .24 * lift };
}

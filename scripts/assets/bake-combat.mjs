/** Shared 30 Hz pose solver for the gallery and the Unity fight controllers. */
import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bakePoses, poseLibrary } from "./max-animation-styles.mjs";
import { closeFists, combatPoses } from "./combat-poses.mjs";
import { PILOT } from "./combat-pilot-poses.mjs";
import { timeline } from "./combat-pilot-timeline.mjs";

export const FPS = 30;
const load = path => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, "");

/**
 * Floor contact for falls, rolls and lying (`ground`): per frame the lowest skinned vertex of the
 * rig's reference bodies is measured, and the hips are lifted until none sinks below the floor
 * the feet stand on in the guard. A rigid lift, so the pose itself is unchanged.
 */
async function groundBodies(files) {
  return Promise.all(files.map(async file => {
    const { scene } = typeof file === "string" ? await load(`public/models/${file}`) : file, meshes = [];
    scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    return { scene, meshes, mixer: new T.AnimationMixer(scene) };
  }));
}
function lowest(body, clip, t) {
  body.mixer.stopAllAction();
  const action = body.mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
  action.clampWhenFinished = true; action.play(); body.mixer.setTime(Math.min(t, clip.duration));
  body.scene.updateMatrixWorld(true);
  let min = Infinity;
  const v = new T.Vector3();
  for (const mesh of body.meshes) for (let k = 0, n = mesh.geometry.attributes.position.count; k < n; k += 2) {
    mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrixWorld);
    if (v.y < min) min = v.y;
  }
  body.mixer.uncacheClip(clip);
  return min;
}
function ground(root, isKit, clips, bodies, entries) {
  const guard = bakePoses(root, "guard", 1 / FPS, () => PILOT.find(e => e.id === "fightIdle").keys[0][1], { kit: isKit, fps: FPS });
  const floors = bodies.map(body => lowest(body, guard, 0)), hipsName = isKit ? "pelvis" : "Hips";
  for (const clip of clips.filter(c => entries.find(e => e.id === c.name).ground)) {
    // Every frame gets its own hips key: the baked track may have dropped keys where the hips held still.
    const baked = clip.tracks.find(t => t.name === `${hipsName}.position`), n = Math.round(clip.duration * FPS);
    const times = Float32Array.from({ length: n + 1 }, (_, i) => Math.min(clip.duration, i / FPS)), interpolant = baked.createInterpolant();
    const track = new T.VectorKeyframeTrack(baked.name, times, Float32Array.from([...times].flatMap(t => [...interpolant.evaluate(t)])));
    clip.tracks[clip.tracks.indexOf(baked)] = track;
    const hips = bodies[0].scene.getObjectByName(hipsName), toLocal = new T.Matrix3().setFromMatrix4(hips.parent.matrixWorld.clone().invert());
    const lifts = Array.from(track.times, t => Math.max(0, ...bodies.map((body, i) => floors[i] - lowest(body, clip, t))));
    if (process.env.GROUND_LOG === clip.name) console.log(clip.name, isKit ? "kit" : "max", lifts.map(l => l.toFixed(2)).join(" "));
    lifts.forEach((lift, k) => {
      const d = new T.Vector3(0, lift, 0).applyMatrix3(toLocal);
      for (let c = 0; c < 3; c++) track.values[k * 3 + c] += d.getComponent(c);
    });
  }
}

/** `bodies`: loaded models (or files) the floor contact is measured on; default are the bodies the shared packs are made for. */
export async function bakeCombat(root, isKit, entries, fist, bodies = isKit ? ["body_m.glb", "body_f.glb"] : ["max_hornhelm.glb"]) {
  const clips = entries.map(entry => {
    if (entry.keep) return poseLibrary(root, { [entry.id]: combatPoses[entry.keep] }, isKit)[0];
    const { duration, sample } = timeline(entry.keys, { loop: entry.loop, lag: entry.lag });
    return bakePoses(root, entry.id, duration, sample, { kit: isKit, fps: FPS });
  });
  if (entries.some(e => e.ground)) ground(root, isKit, clips, await groundBodies(bodies), entries);
  if (isKit) closeFists(clips.filter(c => !entries.find(e => e.id === c.name).openHands), fist);
  for (const clip of clips) if (!clip.validate() || clip.tracks.some(t => !t.values.every(Number.isFinite))) throw new Error(`Ungültiger Clip ${clip.name}`);
  return clips;
}

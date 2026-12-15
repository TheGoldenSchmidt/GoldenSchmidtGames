/** Transfer the dressed shape of the Claude model to the original mobile rig in bind space. */
import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { withoutImages } from "./glb-embed.mjs";

// The dress slit has its own mesh in the reference. Only points used exclusively
// by that patch are missing from the main skin. The others retain their v4 order.
function slitOnly(reference) {
  function keys(name) {
    const p = reference.getObjectByName(name).geometry.attributes.position;
    return Array.from({ length: p.count }, (_, i) => pointKey(p, i));
  }
  const cut = new Set(keys("Slit"));
  for (const k of keys("Arcade_Mili_Costume_1")) cut.delete(k);
  return cut;
}
const pointKey = (p, i) => [p.getX(i), p.getY(i), p.getZ(i)].join(",");

export async function fitBody({ json, mesh, typed, bounds }) {
  const bytes = readFileSync("public/models/lab/mili.glb");
  const { scene } = await new GLTFLoader().parseAsync(withoutImages(bytes), "");
  scene.updateMatrixWorld(true);
  const skin = json.skins[0], nodes = skin.joints.map(id => json.nodes[id]);
  const array = (id, Type = Float32Array) => typed(json.accessors[id].bufferView, Type);
  const inverse = array(skin.inverseBindMatrices);
  const bindInverse = name => new T.Matrix4().fromArray(inverse, 16 * nodes.findIndex(n => n.name === name));
  const chest = bindInverse("Chest");
  const springs = new Set();
  for (const side of ["L", "R"]) {
    // Reuse the two old joints. The reference has an extra UpperChest parent.
    const name = "Breast" + side, src = scene.getObjectByName(name);
    const i = nodes.findIndex(n => n.name === "Bust." + side);
    const base = src.getWorldPosition(new T.Vector3()).applyMatrix4(chest);
    const tip = new T.Vector3().fromArray(src.userData.spring.tip).applyMatrix4(src.matrixWorld).applyMatrix4(chest).sub(base);
    const node = skin.joints[i];
    // The gentler Codex stride needs more response for a similar swing with the same damping and limit.
    json.nodes[node] = { name, translation: base.toArray(), extras: { spring: { tip: tip.toArray(), gain: 4 } } };
    new T.Matrix4().makeTranslation(base.clone().negate()).multiply(chest).toArray(inverse, 16 * i);
    springs.add(node);
  }
  // No baked translation, rotation or scale may compete with the spring or move its base.
  for (const clip of json.animations) {
    clip.channels = clip.channels.filter(c => !springs.has(c.target.node));
    clip.samplers = clip.channels.map(c => clip.samplers[c.sampler]);
    clip.channels.forEach((c, i) => { c.sampler = i; });
  }

  const joint = new Map(skin.joints.map((id, i) => [json.nodes[id].name.replaceAll(".", ""), i]));
  joint.set("UpperChest", joint.get("Chest"));
  const cut = slitOnly(scene);
  function transfer(primitive, name, body = false) {
    const ref = scene.getObjectByName(name), src = ref.geometry.attributes, dst = primitive.attributes;
    const position = new T.BufferAttribute(array(dst.POSITION), 3), normal = new T.BufferAttribute(array(dst.NORMAL), 3);
    const indices = array(dst.JOINTS_0, Uint8Array), weights = array(dst.WEIGHTS_0);
    const remap = ref.skeleton.bones.map(b => joint.get(b.name));
    const order = new Int32Array(position.count).fill(-1);
    let j = 0;
    for (let i = 0; i < position.count; i++) {
      if (body && cut.has(pointKey(position, i))) continue;
      const k = j++;
      order[i] = k;
      // Keep the Codex collar, head and hairline. The hip and bust fit is below the collar.
      if (position.getY(i) >= 1.46) continue;
      position.copyAt(i, src.position, k);
      normal.copyAt(i, src.normal, k);
      // Only replace influences touching a spring in either rig. Keep the v4 finger and leg weights.
      let affected = false;
      for (let slot = 0; slot < 4; slot++) {
        const old = indices[4 * i + slot], next = remap[src.skinIndex.getComponent(k, slot)];
        if (springs.has(skin.joints[old]) || springs.has(skin.joints[next])) affected = true;
      }
      if (!affected) continue;
      const mapped = new Map();
      for (let slot = 0; slot < 4; slot++) {
        const w = src.skinWeight.getComponent(k, slot);
        if (!w) continue;
        const b = remap[src.skinIndex.getComponent(k, slot)];
        mapped.set(b, (mapped.get(b) ?? 0) + w);
      }
      if (mapped.has(undefined)) throw new Error("Unbekannter Brustknochen in " + name);
      indices.fill(0, 4 * i, 4 * i + 4);
      weights.fill(0, 4 * i, 4 * i + 4);
      let offset = 4 * i;
      for (const [b, w] of mapped) {
        indices[offset] = b;
        weights[offset++] = w;
      }
    }
    // A re-export can change vertex order without changing counts. Check the entire triangle list.
    const expected = ref.geometry.index.array, original = array(primitive.indices, Uint16Array);
    const mismatch = () => { throw new Error("Abweichende Topologie in " + name); };
    let cursor = 0;
    for (let i = 0; i < original.length; i += 3) {
      const tri = [order[original[i]], order[original[i + 1]], order[original[i + 2]]];
      if (tri.includes(-1)) continue;
      for (const index of tri) if (index !== expected[cursor++]) mismatch();
    }
    if (j !== src.position.count || cursor !== expected.length) mismatch();
    bounds(json.accessors[dst.POSITION], position.array);
  }
  const costume = mesh("Arcade Mili | Costume").primitives;
  transfer(costume[0], "Arcade_Mili_Costume_1", true);
  transfer(costume[3], "Arcade_Mili_Costume_4");
  transfer(costume[2], "Arcade_Mili_Costume_3");
  for (const name of ["Hair_Waves_Cards", "Hair_Flyaways"]) transfer(mesh(name).primitives[0], name);

  // +Z is forward, +X is her left. Enlarge each hoop about its animated earlobe pivot.
  function jewelry(name, move) {
    const id = mesh(name).primitives[0].attributes.POSITION, points = array(id), v = new T.Vector3();
    for (let i = 0; i < points.length; i += 3) move(v.fromArray(points, i)).toArray(points, i);
    bounds(json.accessors[id], points);
  }
  const shift = new T.Vector3(.0008, .0002, .0025);
  jewelry("NosePiercing_L", v => v.add(shift));
  for (const side of ["L", "R"]) {
    const pivot = new T.Vector3().setFromMatrixPosition(bindInverse("Hoop." + side).invert());
    jewelry("Hoop_" + side, v => v.sub(pivot).multiplyScalar(1.14).add(pivot));
  }
}

import * as T from "three";

/**
 * Capes on bone chains (`Cape<column><row>` bones, the forge figures): every chain hangs from the upper back,
 * swings with the body, keeps its width and stays behind torso and legs. Call after the animation pose each frame.
 * With `dt` 0 (a jump on the timeline, a paused frame) or `calm` (reduced motion) the cape takes the shape in
 * which it comes to rest, so the same pose always looks the same.
 */
const STEP = 1 / 120, GRAVITY = 9.81;
/** Body parts the cape slides over: from bone to bone, radius in metres at 1.65 m. */
const BODY: readonly (readonly [string, string, number])[] = [
  ["Hips", "UpperChest", .132], ["UpperChest", "Neck", .120], ["Head", "Head", .125],
  ["UpperLegL", "LowerLegL", .098], ["UpperLegR", "LowerLegR", .098], ["LowerLegL", "FootL", .080], ["LowerLegR", "FootR", .080]
];
/** How strongly a joint keeps the sewn shape: cloth is held at the shoulders and free at the hem. */
const HOLD = [.34, .09, .035, .015];

interface Chain { bones: T.Bone[]; rest: T.Quaternion[]; tips: T.Vector3[]; at: T.Vector3[]; before: T.Vector3[]; guide: T.Vector3[] }

export function clothChains(model: T.Object3D, { calm = false } = {}): ((dt: number) => void) | undefined {
  const named = new Map<string, T.Bone>();
  model.traverse(o => { if ((o as T.Bone).isBone) named.set(o.name, o as T.Bone); });
  const chains: Chain[] = [];
  for (let c = 0; named.has(`Cape${c}0`); c++) {
    const bones: T.Bone[] = [];
    for (let r = 0; named.has(`Cape${c}${r}`); r++) bones.push(named.get(`Cape${c}${r}`)!);
    // Each joint points to the next one; the last one continues the line.
    const tips = bones.map((b, r) => bones[r + 1] ? bones[r + 1].position.clone() : b.position.clone().applyQuaternion(b.quaternion.clone().invert()));
    chains.push({ bones, rest: bones.map(b => b.quaternion.clone()), tips, at: tips.map(() => new T.Vector3()), before: tips.map(() => new T.Vector3()), guide: tips.map(() => new T.Vector3()) });
  }
  const root = chains[0]?.bones[0].parent, hips = named.get("Hips");
  if (!root || !hips) return undefined;
  const body = BODY.flatMap(([a, b, r]) => named.has(a) && named.has(b) ? [{ a: named.get(a)!, b: named.get(b)!, r, from: new T.Vector3(), to: new T.Vector3() }] : []);
  // "Behind" as seen by the upper back and by the hips, from the pose the figure stands in now (facing +Z).
  model.updateWorldMatrix(true, true);
  const turn = new T.Quaternion(), facing = model.getWorldQuaternion(new T.Quaternion());
  const back = [root, hips].map(bone => ({ bone, local: new T.Vector3(0, 0, -1).applyQuaternion(facing).applyQuaternion(bone.getWorldQuaternion(turn).invert()), dir: new T.Vector3(), at: new T.Vector3() }));

  const anchor = new T.Vector3(), last = new T.Vector3(), lastDir = new T.Vector3(), tmp = new T.Vector3(), move = new T.Vector3(), axis = new T.Vector3();
  const parentQ = new T.Quaternion(), swing = new T.Quaternion(), world = new T.Quaternion(), from = new T.Vector3(), joint = new T.Vector3();
  // Along the spine, from the hips to the upper back.
  const up = new T.Vector3(0, 1, 0);
  let ready = false, scale = 1, floor = -Infinity;

  /** Reads the pose: colliders, directions and the sewn shape of the cape on this pose. */
  function read() {
    root!.updateWorldMatrix(true, false);
    scale = root!.matrixWorld.getMaxScaleOnAxis();
    for (const c of body) { c.a.updateWorldMatrix(true, false); c.b.updateWorldMatrix(true, false); c.from.setFromMatrixPosition(c.a.matrixWorld); c.to.setFromMatrixPosition(c.b.matrixWorld); }
    for (const b of back) { b.bone.updateWorldMatrix(true, false); b.at.setFromMatrixPosition(b.bone.matrixWorld); b.dir.copy(b.local).applyQuaternion(b.bone.getWorldQuaternion(turn)).normalize(); }
    up.copy(back[0].at).sub(back[1].at).normalize();
    for (const chain of chains) {
      chain.bones.forEach((b, i) => { b.quaternion.copy(chain.rest[i]); });
      chain.bones[0].updateWorldMatrix(false, true);
      chain.bones.forEach((b, i) => chain.guide[i].copy(chain.tips[i]).applyMatrix4(b.matrixWorld));
    }
    const ground = model.parent?.userData.floor as number | undefined;
    floor = ground === undefined ? -Infinity : ground + .012;
  }
  function step(h: number, damping: number) {
    const fall = -GRAVITY * h * h * scale;
    chains.forEach(chain => {
      chain.at.forEach((p, i) => {
        tmp.copy(p);
        move.copy(p).sub(chain.before[i]).multiplyScalar(damping);
        p.add(move); p.y += fall;
        p.lerp(chain.guide[i], HOLD[Math.min(i, HOLD.length - 1)] * h * 120 * .35);
        chain.before[i].copy(tmp);
      });
    });
    for (let round = 0; round < 3; round++) {
      // Width between neighbouring chains: the cloth may bunch up a little, but not stretch.
      for (let c = 0; c + 1 < chains.length; c++) chains[c].at.forEach((p, i) => {
        const q = chains[c + 1].at[i], want = chains[c].guide[i].distanceTo(chains[c + 1].guide[i]);
        move.copy(q).sub(p); const d = move.length() || 1e-6, off = d > want ? (d - want) / d : d < want * .8 ? (d - want * .8) / d : 0;
        if (off) { p.addScaledVector(move, off * .5); q.addScaledVector(move, -off * .5); }
      });
      for (const chain of chains) chain.at.forEach((p, i) => {
        // Never through the back to the front.
        const plane = back[i < 2 ? 0 : 1], depth = tmp.copy(p).sub(plane.at).dot(plane.dir), least = (i < 2 ? .115 : .05) * scale;
        if (depth < least) p.addScaledVector(plane.dir, least - depth);
        // Flying up, the hem stays behind shoulders and head.
        if (i >= 2) { tmp.copy(p).sub(back[0].at); const high = tmp.dot(up), behind = tmp.dot(back[0].dir), need = .13 * scale * T.MathUtils.smoothstep(high, -.30 * scale, -.05 * scale); if (behind < need) p.addScaledVector(back[0].dir, need - behind); }
        for (const c of body) {
          axis.copy(c.to).sub(c.from); const size = axis.lengthSq();
          const u = size > 1e-9 ? T.MathUtils.clamp(tmp.copy(p).sub(c.from).dot(axis) / size, 0, 1) : 0;
          tmp.copy(c.from).addScaledVector(axis, u); move.copy(p).sub(tmp);
          const d = move.length(), r = c.r * scale;
          if (d < r && d > 1e-6) p.addScaledVector(move, (r - d) / d);
        }
        if (p.y < floor) p.y = floor;
        // Length to the joint above.
        joint.copy(i ? chain.at[i - 1] : tmp.setFromMatrixPosition(chain.bones[0].matrixWorld));
        move.copy(p).sub(joint); const d = move.length() || 1e-6, length = chain.tips[i].length() * scale;
        p.copy(joint).addScaledVector(move, length / d);
      });
    }
  }
  function settle() {
    for (const chain of chains) chain.at.forEach((p, i) => { p.copy(chain.guide[i]); chain.before[i].copy(p); });
    for (let i = 0; i < 70; i++) step(STEP * 1.6, .86);
    for (const chain of chains) chain.at.forEach((p, i) => chain.before[i].copy(p));
  }
  /** Turns every bone towards its simulated tip. */
  function apply() {
    for (const chain of chains) {
      root!.getWorldQuaternion(parentQ);
      joint.setFromMatrixPosition(chain.bones[0].matrixWorld);
      chain.bones.forEach((b, i) => {
        world.copy(parentQ).multiply(chain.rest[i]);
        from.copy(chain.tips[i]).applyQuaternion(world).normalize();
        tmp.copy(chain.at[i]).sub(joint).normalize();
        world.premultiply(swing.setFromUnitVectors(from, tmp));
        b.quaternion.copy(parentQ.invert()).multiply(world);
        parentQ.copy(world);
        joint.addScaledVector(tmp, chain.tips[i].length() * scale);
      });
    }
  }
  return dt => {
    // While a stage only measures the body, the cape waits.
    if (model.parent?.userData.measuring) return;
    read();
    anchor.setFromMatrixPosition(chains[0].bones[0].matrixWorld);
    const moved = anchor.distanceTo(last) + back[0].dir.distanceTo(lastDir) * .2 * scale;
    // A figure placed elsewhere starts anew; a standing timeline keeps the shape it had.
    if (!ready || calm || moved > .45 * scale || (dt <= 0 && moved > 1e-5)) settle();
    else if (dt > 0) { const time = Math.min(dt, .05), n = Math.max(1, Math.ceil(time / STEP - 1e-6)); for (let i = 0; i < n; i++) step(time / n, .985); }
    ready = true; last.copy(anchor); lastDir.copy(back[0].dir);
    apply();
  };
}

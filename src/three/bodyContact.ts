import * as T from "three";

/**
 * Body contact for combat animation: how deep a limb sinks into a body, its own or another one.
 * A striking limb (forearm and fist, shin and foot) is a chain of capsules whose radii come from
 * the figure's own mesh; the body it may touch is the cloud of its skinned vertices in world space.
 * Used by the combat pilot preview (spacing of the combo target) and by scripts/combat-pilot-test.ts.
 */

export type Limb = "armL" | "armR" | "legL" | "legR";
export const LIMBS: readonly Limb[] = ["armL", "armR", "legL", "legR"];

/**
 * Joints of each limb from elbow or knee to the tip (a missing tip extends the last bone by `tip`)
 * and the bones whose vertices give each segment its radius.
 */
interface Chain { joints: string[]; tip?: number; segs: RegExp[] }
const kitArm = (s: "l" | "r"): Chain => ({ joints: [`lowerarm_${s}`, `hand_${s}`, `middle_03_${s}`], segs: [new RegExp(`^lowerarm_${s}$`), new RegExp(`^(hand|(index|middle|pinky|ring|thumb)_0\\d)_${s}$`)] });
const kitLeg = (s: "l" | "r"): Chain => ({ joints: [`calf_${s}`, `foot_${s}`, `ball_leaf_${s}`], segs: [new RegExp(`^calf_${s}$`), new RegExp(`^(foot|ball)_${s}$`)] });
const maxArm = (s: "L" | "R"): Chain => ({ joints: [`LowerArm${s}`, `Hand${s}`, `Fingers${s}`], tip: .6, segs: [new RegExp(`^LowerArm${s}$`), new RegExp(`^(Hand|Fingers|Thumb)${s}$`)] });
const maxLeg = (s: "L" | "R"): Chain => ({ joints: [`LowerLeg${s}`, `Foot${s}`, `Toes${s}`], tip: .8, segs: [new RegExp(`^LowerLeg${s}$`), new RegExp(`^(Foot|Toes)${s}$`)] });
type Rig = "kit" | "max";
const RIGS: Record<Rig, Record<Limb, Chain>> = {
  kit: { armL: kitArm("l"), armR: kitArm("r"), legL: kitLeg("l"), legR: kitLeg("r") },
  max: { armL: maxArm("L"), armR: maxArm("R"), legL: maxLeg("L"), legR: maxLeg("R") }
};

/** Body regions; a limb region runs from shoulder or hip to the tip, extra bones (cape, horns, tools) count as torso. */
export type Region = "head" | "torso" | Limb;
export const REGIONS: readonly Region[] = ["head", "torso", ...LIMBS];
const PARTS: Record<Rig, { head: RegExp; arm: RegExp; leg: RegExp; left: RegExp }> = {
  kit: { head: /^(neck_01|Head)$/, arm: /^(clavicle|upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)_/, leg: /^(thigh|calf|foot|ball)_/, left: /_l$/ },
  max: { head: /^(Neck|Head)$/, arm: /^(Shoulder|UpperArm|LowerArm|Hand|Thumb|Fingers)[LR]$/, leg: /^(UpperLeg|LowerLeg|Foot|Toes)[LR]$/, left: /L$/ }
};
export function regionOf(rig: Rig, bone: string): Region {
  const p = PARTS[rig];
  if (p.head.test(bone)) return "head";
  if (p.arm.test(bone)) return p.left.test(bone) ? "armL" : "armR";
  if (p.leg.test(bone)) return p.left.test(bone) ? "legL" : "legR";
  return "torso";
}

/** Fallback radii in figure heights for limbs without skinned vertices (built robot and monster parts). */
const FALLBACK = { arm: .03, leg: .035 };

/** Tapered capsule: radius `r` at `a`, `rb` at `b`. */
export interface Capsule { a: T.Vector3; b: T.Vector3; r: number; rb: number }
/** Skinned vertices in world space with the region (index into REGIONS) and main bone of each. */
export interface BodyPoints { pos: Float32Array; region: Uint8Array; bone: string[]; count: number }
export interface LimbModel { rig: Rig; bones: Record<Limb, T.Object3D[]>; tip: Record<Limb, number>; radii: Record<Limb, [number, number][]> }

const rigOf = (root: T.Object3D): Rig | undefined => root.getObjectByName("lowerarm_l") ? "kit" : root.getObjectByName("LowerArmL") ? "max" : undefined;

function skinnedMeshes(root: T.Object3D) {
  const meshes: T.SkinnedMesh[] = [];
  root.traverse(o => { if ((o as T.SkinnedMesh).isSkinnedMesh && o.visible) meshes.push(o as T.SkinnedMesh); });
  return meshes;
}

/** World positions of all skinned vertices under `root` in the current pose; pass the last result as `out` to reuse it. */
export function bodyPoints(root: T.Object3D, out?: BodyPoints): BodyPoints {
  root.updateMatrixWorld(true);
  const meshes = skinnedMeshes(root), total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0), rig = rigOf(root) ?? "kit";
  const fresh = !out || out.count !== total;
  const points = fresh ? { pos: new Float32Array(total * 3), region: new Uint8Array(total), bone: [] as string[], count: total } : out!;
  const v = new T.Vector3();
  let i = 0;
  for (const mesh of meshes) {
    const n = mesh.geometry.attributes.position.count, index = mesh.geometry.attributes.skinIndex, weight = mesh.geometry.attributes.skinWeight;
    for (let k = 0; k < n; k++, i++) {
      mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrixWorld);
      points.pos[i * 3] = v.x; points.pos[i * 3 + 1] = v.y; points.pos[i * 3 + 2] = v.z;
      if (fresh) {
        let best = 0;
        for (let w = 1; w < 4; w++) if (weight.getComponent(k, w) > weight.getComponent(k, best)) best = w;
        points.bone[i] = mesh.skeleton.bones[index.getComponent(k, best)]?.name ?? "";
        points.region[i] = REGIONS.indexOf(regionOf(rig, points.bone[i]));
      }
    }
  }
  return points;
}

/** Limb chains of a rigged figure; radii from its own skinned vertices in the current pose (call in a calm pose). */
export function limbModel(root: T.Object3D, height: number, points = bodyPoints(root)): LimbModel | undefined {
  const rig = rigOf(root);
  if (!rig) return undefined;
  const bones = {} as LimbModel["bones"], tip = {} as LimbModel["tip"], radii = {} as LimbModel["radii"];
  for (const limb of LIMBS) {
    const chain = RIGS[rig][limb];
    bones[limb] = chain.joints.map(n => root.getObjectByName(n)!);
    if (bones[limb].some(b => !b)) return undefined;
    tip[limb] = chain.tip ?? 0;
  }
  const model: LimbModel = { rig, bones, tip, radii };
  for (const limb of LIMBS) {
    const caps = capsules(model, limb, true), segs = RIGS[rig][limb].segs;
    radii[limb] = caps.map((c, s) => {
      // Radius near each end of the segment from its own vertices (60th percentile of their distances).
      const owner = segs[s], ends: number[][] = [[], []], all: number[] = [];
      for (let i = 0; i < points.count; i++) {
        if (!owner.test(points.bone[i])) continue;
        const d = segmentDistance(points.pos, i, c.a, c.b);
        all.push(d);
        if (lastT < .4) ends[0].push(d); else if (lastT > .6) ends[1].push(d);
      }
      const pick = (d: number[]) => d.sort((x, y) => x - y)[Math.floor(d.length * .6)];
      if (all.length < 8) { const r = (limb.startsWith("arm") ? FALLBACK.arm : FALLBACK.leg) * height; return [r, r] as [number, number]; }
      return [ends[0].length >= 4 ? pick(ends[0]) : pick(all), ends[1].length >= 4 ? pick(ends[1]) : pick(all)] as [number, number];
    });
  }
  return model;
}

/** Capsules of a limb in the current pose (world space). */
export function capsules(model: LimbModel, limb: Limb, raw = false): Capsule[] {
  const at = model.bones[limb].map(b => b.getWorldPosition(new T.Vector3()));
  if (model.tip[limb]) at[at.length - 1].sub(at[at.length - 2]).multiplyScalar(1 + model.tip[limb]).add(at[at.length - 2]);
  return at.slice(1).map((b, s) => ({ a: at[s], b, r: raw ? 0 : model.radii[limb][s][0], rb: raw ? 0 : model.radii[limb][s][1] }));
}

const seg = new T.Vector3(), rel = new T.Vector3();
let lastT = 0;
/** Distance of point `i` (shifted by `dz` along Z) to segment a–b; leaves the closest segment parameter in `lastT`. */
function segmentDistance(pos: Float32Array, i: number, a: T.Vector3, b: T.Vector3, dz = 0) {
  rel.set(pos[i * 3] - a.x, pos[i * 3 + 1] - a.y, pos[i * 3 + 2] + dz - a.z);
  seg.subVectors(b, a);
  lastT = Math.max(0, Math.min(1, rel.dot(seg) / Math.max(seg.lengthSq(), 1e-9)));
  return rel.addScaledVector(seg, -lastT).length();
}

export interface Reach {
  /** Only points of these regions. */
  regions?: readonly Region[];
  /** Shift of the points along +Z (the other figure standing further away on the fighting line). */
  dz?: number;
}
const mask = (regions?: readonly Region[]) => regions ? REGIONS.map(r => regions.includes(r)) : REGIONS.map(() => true);

/**
 * Deepest penetration of the capsules into the points, per region: `depth` in metres and `share`
 * of the limb's thickness at that point (1 = its axis reaches the surface); 0 when apart.
 */
export function penetration(caps: Capsule[], points: BodyPoints, { regions, dz = 0 }: Reach = {}) {
  const use = mask(regions), depth = new Float32Array(REGIONS.length), share = new Float32Array(REGIONS.length);
  for (const c of caps) {
    const r = Math.max(c.r, c.rb), lo = Math.min(c.a.z, c.b.z) - r - dz, hi = Math.max(c.a.z, c.b.z) + r - dz;
    for (let i = 0; i < points.count; i++) {
      const z = points.pos[i * 3 + 2], g = points.region[i];
      if (z < lo || z > hi || !use[g]) continue;
      const dist = segmentDistance(points.pos, i, c.a, c.b, dz), local = c.r + (c.rb - c.r) * lastT, d = local - dist;
      if (d > depth[g]) { depth[g] = d; share[g] = d / local; }
    }
  }
  let worst = 0;
  for (let g = 1; g < REGIONS.length; g++) if (depth[g] > depth[worst]) worst = g;
  return { depth: depth[worst], share: share[worst], region: REGIONS[worst], byRegion: Object.fromEntries(REGIONS.map((r, g) => [r, share[g]])) as Record<Region, number> };
}

/** How deep a limb sinks into the other regions of its own body (share of its thickness per region). */
export function selfContact(model: LimbModel, limb: Limb, points: BodyPoints) {
  return penetration(capsules(model, limb), points, { regions: REGIONS.filter(r => r !== limb) }).byRegion;
}

/**
 * Distance along +Z at which the points of `regions` just meet the capsules, sinking in no deeper
 * than `contact` metres: scans inwards from `far` and refines the first touch; `undefined` when the
 * limb reaches no further than `near`.
 */
export function touchDistance(caps: Capsule[], target: BodyPoints, contact: number, regions?: readonly Region[], near = 0, far = 3) {
  const touches = (dz: number) => penetration(caps, target, { regions, dz }).depth > contact;
  let out = far;
  for (let dz = far; dz >= near; dz -= .02) {
    if (!touches(dz)) { out = dz; continue; }
    let inside = dz;
    for (let k = 0; k < 12; k++) { const mid = (inside + out) / 2; if (touches(mid)) inside = mid; else out = mid; }
    return out;
  }
  return undefined;
}

/**
 * A hit of a combo: contact time, striking limb and how far the target slides back after it (metres).
 * `ready`: the target has recovered by then and may step back in to meet the next hit.
 */
export interface Hit { t: number; limb: Limb; push: number; ready?: number }
export interface Spacing {
  /** Target and attacker positions along the fighting line at timeline time `t`. */
  target(t: number): number;
  attacker(t: number): number;
  /**
   * Per hit: where target and attacker stand, where the limb just reaches the target's head or
   * torso (`body`) and where it grazes its guard (`guard`), as distances between the two.
   */
  hits: { t: number; target: number; attacker: number; body: number; guard: number }[];
  /** Furthest target position and the attacker's total step-in. */
  far: number; advance: number;
}
const BODY: Region[] = ["head", "torso"], GUARD: Region[] = [...LIMBS];
/** A target's guard may be grazed this deep (m); its head and torso only touched (m). */
const GRAZE = .035, TOUCH = .01;
/** Slide after a hit and step-in before one: at most this long (s), eased. */
const SLIDE = .22, LAST_SLIDE = .4, STEP = .2;

/**
 * Spacing of a combo (attacker from 0 facing +Z, target facing back): at each hit the striking limb
 * just reaches the target's head or torso and grazes its guard at most. Between hits the target
 * slides back as far as the next strike reaches, never forwards; a shorter strike makes the
 * attacker step in. A hit with `ready` lets the target recover instead: it slides back by its
 * `push`, and from `ready` on steps to wherever the next strike lands, forwards too. After the
 * last hit the target slides back by its `push`. `poseAt` poses both
 * figures at a timeline time with both at 0; call in an idle frame (it changes their poses).
 */
export function comboSpacing(hits: Hit[], poseAt: (t: number) => void, attacker: T.Object3D, target: T.Object3D, height: number): Spacing | undefined {
  if (!hits.length) return undefined;
  poseAt(0);
  const model = limbModel(attacker, height);
  if (!model) return undefined;
  let points: BodyPoints | undefined;
  const parts = hits.map(hit => {
    poseAt(hit.t);
    points = bodyPoints(target, points);
    const caps = capsules(model, hit.limb);
    // Scan from just beyond the limb's reach.
    let front = Infinity;
    for (let i = 0; i < points.count; i++) front = Math.min(front, points.pos[i * 3 + 2]);
    const far = Math.max(...caps.map(c => Math.max(c.a.z, c.b.z) + Math.max(c.r, c.rb))) - front + .02;
    return { body: touchDistance(caps, points, TOUCH, BODY, 0, far) ?? 0, guard: touchDistance(caps, points, GRAZE, GUARD, 0, far) ?? 0 };
  });
  const z: number[] = [], a: number[] = [];
  parts.forEach((p, i) => {
    const reach = Math.max(p.body, p.guard);
    z.push(!i ? reach : hits[i - 1].ready !== undefined ? a[i - 1] + reach : Math.max(z[i - 1], a[i - 1] + reach));
    a.push(z[i] - reach);
  });
  const last = hits.length - 1, end = z[last] + hits[last].push;
  const out = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3, inOut = (u: number) => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };
  const segment = (t: number) => { let i = -1; while (i < last && t >= hits[i + 1].t) i++; return i; };
  return {
    hits: hits.map((hit, i) => ({ t: hit.t, target: z[i], attacker: a[i], ...parts[i] })),
    far: end, advance: a[last],
    target(t: number) {
      const i = segment(t);
      if (i < 0) return z[0];
      const ready = hits[i].ready;
      if (i < last && ready !== undefined) {
        const back = z[i] + hits[i].push;
        if (t < ready) return z[i] + (back - z[i]) * out((t - hits[i].t) / SLIDE);
        return back + (z[i + 1] - back) * inOut((t - ready) / Math.max(.05, (hits[i + 1].t - ready) * .85));
      }
      const to = i < last ? z[i + 1] : end, span = i < last ? Math.min(SLIDE, (hits[i + 1].t - hits[i].t) * .85) : LAST_SLIDE;
      return z[i] + (to - z[i]) * out((t - hits[i].t) / span);
    },
    attacker(t: number) {
      // Steps in just before the hit that needs it.
      const i = segment(t);
      if (i >= last) return a[last];
      const next = hits[i + 1].t, span = Math.min(STEP, next - (i < 0 ? 0 : hits[i].t));
      return (i < 0 ? 0 : a[i]) + (a[i + 1] - (i < 0 ? 0 : a[i])) * inOut(1 - (next - t) / span);
    }
  };
}

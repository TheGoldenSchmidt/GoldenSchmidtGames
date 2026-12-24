import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Own } from "./effectParts";
import { randomFrom } from "./impactEffects";
import { partSkeletons } from "./riggedFigure";

/**
 * The bones inside a figure, for either shared skeleton: built once in the model's rest shape from its joints, each bone
 * then hangs on the joint it belongs to and follows every clip. `fall` lets go of them: they drop, turn over and stay
 * lying in a heap, the skull comes last and rests on top. Everything is a function of the time.
 */
export interface SkeletonBody {
  group: T.Group;
  /** Follows the figure's pose as it is now. */
  follow(): void;
  /** Remembers the figure's pose as it is now: from here the bones will fall. The skull ends up looking along `yaw` (rad, 0 is +Z). */
  release(yaw: number): void;
  /** `t` seconds after the bones let go. */
  fall(t: number): void;
  /** Lets no bone show through the skin while there still is some. */
  inside(on: boolean): void;
  /** How far the jaw hangs open (rad). */
  jaw(open: number): void;
  /** Middle of the skull in the world. */
  skull(out: T.Vector3): T.Vector3;
}
type Side = "L" | "R";
const NAMES = {
  hips: ["Hips", "pelvis"], spine: ["Spine", "spine_01"], chest: ["Chest", "spine_02"], upper: ["UpperChest", "spine_03"], neck: ["Neck", "neck_01"], head: ["Head"],
  arm: (s: Side) => [`UpperArm${s}`, `upperarm_${s.toLowerCase()}`], fore: (s: Side) => [`LowerArm${s}`, `lowerarm_${s.toLowerCase()}`], hand: (s: Side) => [`Hand${s}`, `hand_${s.toLowerCase()}`], fingers: (s: Side) => [`Fingers${s}`, `middle_01_${s.toLowerCase()}`],
  thigh: (s: Side) => [`UpperLeg${s}`, `thigh_${s.toLowerCase()}`], shin: (s: Side) => [`LowerLeg${s}`, `calf_${s.toLowerCase()}`], foot: (s: Side) => [`Foot${s}`, `foot_${s.toLowerCase()}`], toes: (s: Side) => [`Toes${s}`, `ball_${s.toLowerCase()}`]
};
const Y = new T.Vector3(0, 1, 0), GRAVITY = 9.81;

/** Stands a rest shape up: some models are drawn lying on their back (Z up), here +Y is up and +Z ahead. */
export function uprightOf(rig: T.Skeleton) {
  const at = (names: readonly string[]) => { const i = rig.bones.findIndex(b => names.includes(b.name)); return i < 0 ? undefined : new T.Vector3().setFromMatrixPosition(rig.boneInverses[i].clone().invert()); };
  const hips = at(NAMES.hips), head = at(NAMES.head), up = hips && head ? head.sub(hips) : undefined;
  return up && up.z > Math.abs(up.y) ? new T.Matrix4().makeRotationX(-Math.PI / 2) : new T.Matrix4();
}

export function skeletonBody(figure: T.Object3D, own: Own, seed = 5): SkeletonBody | undefined {
  figure.updateMatrixWorld(true);
  // The skin with the most bones; figures made of solid parts have none and keep their bones themselves.
  let rig: T.Skeleton | undefined; figure.traverse(o => { const m = o as T.SkinnedMesh, own = m.isSkinnedMesh ? m.skeleton : partSkeletons.get(o); if (own && (!rig || own.bones.length > rig.bones.length)) rig = own; });
  if (!rig) return undefined;
  const { bones } = rig, upright = uprightOf(rig), lying = upright.clone().invert(), boneInverses = rig.boneInverses.map(m => m.clone().multiply(lying)), index = (names: readonly string[]) => bones.findIndex(b => names.includes(b.name));
  const joint = (names: readonly string[]) => { const i = index(names); return i < 0 ? undefined : new T.Vector3().setFromMatrixPosition(new T.Matrix4().copy(boneInverses[i]).invert()); };
  const must = (names: readonly string[]) => joint(names) ?? new T.Vector3();
  const hips = must(NAMES.hips), neck = must(NAMES.neck), head = must(NAMES.head), upper = joint(NAMES.upper) ?? must(NAMES.chest), armL = must(NAMES.arm("L")), armR = must(NAMES.arm("R")), ankle = must(NAMES.foot("L"));
  /** One centimetre of a grown figure in the units of this model. */
  const cm = (neck.y - ankle.y) / 130, wide = Math.abs(armL.x - armR.x), random = randomFrom(seed);
  const size = skullSize(figure, bones[index(NAMES.head)]?.name, upright, head, cm);

  const white = new T.Color(0xeadfc6), burnt = new T.Color(0x4b3d30), dark = new T.Color(0x0d0a08), look = own.keep(new T.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: 0 })), deep = { value: 0 };
  look.onBeforeCompile = shader => { shader.uniforms.uDeep = deep; shader.vertexShader = shader.vertexShader.replace("void main() {", "uniform float uDeep;\nvoid main() {").replace("#include <project_vertex>", "#include <project_vertex>\n  vec4 deeper = projectionMatrix * (mvPosition - vec4(0., 0., uDeep, 0.)); gl_Position.z = deeper.z / deeper.w * gl_Position.w;"); };
  /** Paints a shape; soot sits where the noise says. */
  const paint = (g: T.BufferGeometry, color?: T.Color) => {
    const plain = g.index ? g.toNonIndexed() : g, at = plain.attributes.position, tint = new Float32Array(at.count * 3), c = new T.Color();
    for (let i = 0; i < at.count; i++) { const n = .5 + .5 * Math.sin(at.getX(i) / cm * .31 + 2 * Math.sin(at.getY(i) / cm * .23) + 1.3 * Math.sin(at.getZ(i) / cm * .41)); c.copy(color ?? white); if (!color) c.lerp(burnt, .62 * n ** 3); c.toArray(tint, i * 3); }
    plain.setAttribute("color", new T.BufferAttribute(tint, 3)); plain.deleteAttribute("uv"); return plain;
  };
  const between = (g: T.BufferGeometry, a: T.Vector3, b: T.Vector3) => g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  /** A long bone: slim shaft, two knuckles at either end. */
  const long = (a: T.Vector3, b: T.Vector3, r: number, knob = 1.5) => {
    const h = a.distanceTo(b) * .94, profile = [[-.5, .9], [-.42, 1.15], [-.3, .72], [0, .6], [.3, .72], [.42, 1.15], [.5, .9]].map(([y, w]) => new T.Vector2(w * r, y * h)), shaft = new T.LatheGeometry(profile, 9), parts: T.BufferGeometry[] = [shaft];
    for (const y of [-.47, .47]) for (const x of [-.62, .62]) parts.push(new T.SphereGeometry(r * knob * .72, 9, 7).translate(x * r * knob * .8, y * h, 0));
    return parts.map(p => paint(between(p, a, b)));
  };
  const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color?: T.Color, detail = 12) => paint(new T.SphereGeometry(1, detail, Math.ceil(detail * .75)).scale(sx, sy, sz).translate(x, y, z), color);
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color?: T.Color) => paint(new T.BoxGeometry(sx, sy, sz).translate(x, y, z), color);

  interface Piece { mesh: T.Mesh; bone: number; middle: T.Vector3; lies: number; spin: T.Vector3; drift: T.Vector3; delay: number; turn: number; last?: { at: T.Vector3; q: T.Quaternion; s: T.Vector3 } }
  const group = new T.Group(), pieces: Piece[] = [];
  const add = (names: readonly string[], parts: T.BufferGeometry[], delay = 0, lies = 2.2) => {
    const bone = Math.max(0, index(names)), shape = own.keep(mergeGeometries(parts)!); shape.computeVertexNormals(); shape.computeBoundingBox();
    const mesh = new T.Mesh(shape, look); mesh.matrixAutoUpdate = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
    const piece: Piece = { mesh, bone, middle: shape.boundingBox!.getCenter(new T.Vector3()), lies, spin: new T.Vector3(random() - .5, random() - .5, random() - .5).normalize(), drift: new T.Vector3((random() - .5) * .55, .1 + .3 * random(), (random() - .5) * .75), delay, turn: 1.2 + 1.6 * random() };
    pieces.push(piece); return piece;
  };

  // Limbs.
  for (const s of ["L", "R"] as const) {
    const out = s === "L" ? 1 : -1, arm = must(NAMES.arm(s)), fore = must(NAMES.fore(s)), hand = must(NAMES.hand(s)), fingers = joint(NAMES.fingers(s)) ?? hand.clone().add(new T.Vector3(out * 8 * cm, 0, 0));
    add(NAMES.arm(s), long(arm, fore, 1.55 * cm), .05);
    const across = fore.clone().sub(hand).cross(Y).normalize().multiplyScalar(1.1 * cm); if (across.lengthSq() < 1e-12) across.set(0, 0, 1.1 * cm);
    add(NAMES.fore(s), [...long(fore.clone().add(across), hand.clone().add(across), 1.0 * cm, 1.3), ...long(fore.clone().sub(across), hand.clone().sub(across), .8 * cm, 1.3)], .02);
    const along = fingers.clone().sub(hand).normalize(), side = along.clone().cross(Y).normalize(), tips: T.BufferGeometry[] = [ball(hand.x + along.x * cm, hand.y + along.y * cm, hand.z + along.z * cm, 1.8 * cm, 1.3 * cm, 1.8 * cm)];
    if (side.lengthSq() < .5) side.set(0, 0, 1);
    for (let f = 0; f < 4; f++) { const w = (f - 1.5) * 1.5 * cm, base = hand.clone().addScaledVector(along, 2 * cm).addScaledVector(side, w * .7), mid = hand.clone().addScaledVector(along, 9 * cm).addScaledVector(side, w * 1.1), tip = hand.clone().addScaledVector(along, (15.5 - Math.abs(f - 1.4)) * cm).addScaledVector(side, w * 1.25); tips.push(...long(base, mid, .5 * cm, 1.2), ...long(mid, tip, .42 * cm, 1.2)); }
    tips.push(...long(hand.clone().addScaledVector(side, out * 1.4 * cm), hand.clone().addScaledVector(along, 6 * cm).addScaledVector(side, out * 5 * cm), .55 * cm, 1.2));
    add(NAMES.hand(s), tips, 0, 1.2);
    const thigh = must(NAMES.thigh(s)), shin = must(NAMES.shin(s)), foot = must(NAMES.foot(s)), toes = joint(NAMES.toes(s)) ?? foot.clone().add(new T.Vector3(0, -6 * cm, 12 * cm));
    add(NAMES.thigh(s), long(thigh, shin, 2.0 * cm), .10);
    add(NAMES.shin(s), [...long(shin, foot, 1.45 * cm), ...long(shin.clone().add(new T.Vector3(out * 2.3 * cm, -2 * cm, -cm)), foot.clone().add(new T.Vector3(out * 2 * cm, 1.5 * cm, -cm)), .7 * cm, 1.2), ball(shin.x, shin.y, shin.z + 2.6 * cm, 1.8 * cm, 2 * cm, 1 * cm)], .14);
    const sole = toes.y - .4 * cm, ground: T.BufferGeometry[] = [ball(foot.x, sole + 2.2 * cm, foot.z - 3 * cm, 2.1 * cm, 2.1 * cm, 3 * cm), ball(foot.x, (foot.y + sole) / 2 + cm, foot.z + 1.5 * cm, 2.1 * cm, 2 * cm, 2.6 * cm)];
    for (let f = 0; f < 5; f++) { const x = foot.x + out * (f - 2) * 1.5 * cm; ground.push(...long(new T.Vector3(foot.x + (x - foot.x) * .6, sole + 3 * cm, foot.z + 3 * cm), new T.Vector3(x, sole + .8 * cm, toes.z + (4 - .8 * f) * cm), .62 * cm, 1.2)); }
    add(NAMES.foot(s), ground, .18, 1.6);
  }

  // Pelvis: two blades, the bowl's rim and the sacrum.
  const bowl = Math.max(9 * cm, Math.abs(must(NAMES.thigh("L")).x - hips.x) * 1.05 + 2.5 * cm);
  const rim = new T.TorusGeometry(1, .19, 7, 20).rotateX(Math.PI / 2 - .35).scale(bowl * .78, 5 * cm, bowl * .56).translate(hips.x, hips.y - 1.5 * cm, hips.z);
  add(NAMES.hips, [paint(rim), ...[-1, 1].map(x => { const blade = new T.SphereGeometry(1, 12, 9, 0, Math.PI * 2, 0, Math.PI * .62).scale(1.4 * cm, 7.5 * cm, 6 * cm).rotateZ(-x * .55).translate(hips.x + x * bowl * .72, hips.y + 2.2 * cm, hips.z - .5 * cm); return paint(blade); }), ball(hips.x, hips.y + .5 * cm, hips.z - bowl * .5, 3 * cm, 5 * cm, 1.7 * cm)], .12, 5);

  // Spine: vertebrae from the pelvis to the skull, each on the joint below it.
  const line = [hips.clone().add(new T.Vector3(0, 3 * cm, -bowl * .42)), new T.Vector3(hips.x, T.MathUtils.lerp(hips.y, upper.y, .55), T.MathUtils.lerp(hips.z, upper.z, .55) - 5 * cm), new T.Vector3(neck.x, neck.y - 2 * cm, neck.z - 4 * cm), new T.Vector3(head.x, head.y + 1 * cm, head.z - .5 * cm)], curve = new T.CatmullRomCurve3(line);
  const rows = 17, owners = [NAMES.spine, NAMES.chest, NAMES.upper, NAMES.neck].filter(n => index(n) >= 0), stacks = owners.map(() => [] as T.BufferGeometry[]);
  for (let i = 0; i < rows; i++) {
    const p = curve.getPointAt((i + .5) / rows), k = Math.max(0, owners.findLastIndex(n => must(n).y <= p.y + cm)), r = T.MathUtils.lerp(2.5, 1.7, i / rows) * cm;
    stacks[k].push(paint(new T.CylinderGeometry(r * .9, r, 2.3 * cm, 9).translate(p.x, p.y, p.z)), ball(p.x, p.y - .4 * cm, p.z - r * 1.35, .55 * cm, .8 * cm, 1.5 * cm, undefined, 6), ...[-1, 1].map(x => ball(p.x + x * r * 1.25, p.y, p.z - r * .4, 1.1 * cm, .5 * cm, .6 * cm, undefined, 6)));
  }

  // Ribs around breastbone and spine, with the collar bones, on the upper chest.
  const cage: T.BufferGeometry[] = [], top = neck.y - 5 * cm, low = Math.max(T.MathUtils.lerp(hips.y, neck.y, .38), top - 26 * cm), half = Math.min(wide * .43, 17 * cm), front = neck.z + half * .55, back = neck.z - half * .62;
  for (let i = 0; i < 7; i++) {
    const u = i / 6, y = T.MathUtils.lerp(top, low, u), w = half * (.62 + .42 * Math.sin(Math.min(1, u * 1.25 + .12) * Math.PI * .62)), open = i > 4 ? .62 + .16 * (i - 4) : .12;
    for (const x of [-1, 1]) {
      const points = Array.from({ length: 10 }, (_, k) => { const a = Math.PI * (k / 9) * (1 - open * .32); return new T.Vector3(neck.x + x * (Math.sin(a) * w + .6 * cm), y - (1 - Math.cos(a)) * 2.4 * cm + (k > 6 ? (k - 6) * .8 * cm : 0), (front + back) / 2 - Math.cos(a) * (front - back) / 2); });
      cage.push(paint(new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, .78 * cm, 6)));
    }
  }
  cage.push(box(neck.x, T.MathUtils.lerp(top, low, .32) - 1.5 * cm, front + .2 * cm, 2.8 * cm, (top - low) * .68, 1.3 * cm));
  for (const [x, arm] of [[-1, armR], [1, armL]] as const) cage.push(...long(new T.Vector3(neck.x + x * 1.6 * cm, top + 1.2 * cm, front), new T.Vector3(arm.x - x * 1.5 * cm, arm.y + 2 * cm, arm.z), .85 * cm, 1.3), paint(new T.SphereGeometry(1, 9, 7).scale(4.6 * cm, 6.5 * cm, .8 * cm).rotateY(x * .35).translate(neck.x + x * half * .72, top - 6 * cm, back - .6 * cm)));
  const chestAt = Math.max(0, owners.findIndex(n => n === (index(NAMES.upper) >= 0 ? NAMES.upper : NAMES.chest)));
  stacks[chestAt].push(...cage);
  let chestPiece = pieces[0];
  owners.forEach((n, i) => { if (!stacks[i].length) return; const piece = add(n, stacks[i], .08 + .02 * i, i === chestAt ? half * .75 / cm : 2.6); if (i === chestAt) chestPiece = piece; });

  // Skull: brain case, brow, cheeks, upper teeth; black hollows; the jaw is a piece of its own.
  const { x: sx, y: sy, z: sz } = size, c = new T.Vector3(head.x, head.y + sy * .98, head.z + sz * .10), face = c.z + sz * .80;
  const skullPiece = add(NAMES.head, [ball(c.x, c.y + sy * .18, c.z - sz * .06, sx, sy * .82, sz, undefined, 22), ball(c.x, c.y - sy * .30, c.z + sz * .42, sx * .72, sy * .50, sz * .50, undefined, 16), ...[-1, 1].flatMap(x => [ball(c.x + x * sx * .56, c.y - sy * .28, c.z + sz * .56, sx * .26, sy * .15, sz * .30), ball(c.x + x * sx * .37, c.y + sy * .20, face - sz * .02, sx * .34, sy * .10, sz * .16),
    ball(c.x + x * sx * .37, c.y - sy * .04, face + sz * .02, sx * .265, sy * .225, sz * .17, dark, 14)]), ball(c.x, c.y - sy * .37, face + sz * .10, sx * .10, sy * .13, sz * .08, dark, 8),
    ...Array.from({ length: 6 }, (_, i) => box(c.x + (i - 2.5) * sx * .155, c.y - sy * .70, face + sz * (.06 - .02 * Math.abs(i - 2.5)), sx * .135, sy * .17, sz * .10, new T.Color(0xfff8e4)))], .22, sy / cm * .72);
  const jawParts = [ball(c.x, c.y - sy * .98, c.z + sz * .62, sx * .52, sy * .15, sz * .34), ...[-1, 1].map(x => paint(between(new T.CylinderGeometry(sx * .13, sx * .11, sy * .72, 8), new T.Vector3(c.x + x * sx * .50, c.y - sy * .95, c.z + sz * .48), new T.Vector3(c.x + x * sx * .62, c.y - sy * .38, c.z + sz * .02)))),
    ...Array.from({ length: 6 }, (_, i) => box(c.x + (i - 2.5) * sx * .135, c.y - sy * .85, face + sz * (.03 - .02 * Math.abs(i - 2.5)), sx * .115, sy * .13, sz * .09, new T.Color(0xf6ecd2)))];
  const jawPiece = add(NAMES.head, jawParts, .16, 1.6), hinge = new T.Vector3(c.x, c.y - sy * .38, c.z), swing = new T.Matrix4(), gaze = new T.Quaternion(), /** Height of the ribs the skull comes to lie on (cm). */ heap = half / cm * 1.5; let hangs = 0, towards = 0;

  const m = new T.Matrix4(), q1 = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), shift = new T.Matrix4();
  const matrixOf = (piece: Piece, out: T.Matrix4) => { out.multiplyMatrices(bones[piece.bone].matrixWorld, boneInverses[piece.bone]); if (piece === jawPiece && hangs) out.multiply(swing.makeTranslation(hinge.x, hinge.y, hinge.z)).multiply(swing.makeRotationX(hangs)).multiply(swing.makeTranslation(-hinge.x, -hinge.y, -hinge.z)); return out; };
  return {
    group,
    follow() { for (const piece of pieces) matrixOf(piece, piece.mesh.matrix); },
    release(yaw) { towards = yaw; gaze.setFromEuler(new T.Euler(-.12, yaw, .16)); for (const piece of pieces) { matrixOf(piece, m); const last = { at: piece.middle.clone().applyMatrix4(m), q: new T.Quaternion(), s: new T.Vector3() }; m.decompose(p, last.q, last.s); piece.last = last; } },
    fall(t) {
      for (const piece of pieces) {
        const { at, q: q0, s: s0 } = piece.last!, k = Math.max(0, t - piece.delay), unit = s0.x * cm, rest = Math.min(at.y, piece.lies * unit + (piece === skullPiece ? heap * unit : 0)), v = piece.drift.y;
        // Down in free fall, one small hop, then still.
        const land = (v + Math.sqrt(v * v + 2 * GRAVITY * Math.max(0, at.y - rest))) / GRAVITY, hop = .16, u = Math.min(1, k / land), high = k < land ? at.y + v * k - GRAVITY / 2 * k * k : rest + (k < land + hop ? .035 * Math.sin((k - land) / hop * Math.PI) : 0);
        const way = piece === skullPiece ? .25 : 1, on = Math.min(1, k / (land + hop)); p.set(at.x * (1 - .35 * on) + piece.drift.x * on * land * way, high, at.z + piece.drift.z * on * land * way);
        if (piece === skullPiece) p.set(T.MathUtils.lerp(at.x, chestPiece.last!.at.x * .65 + chestPiece.drift.x * .5 + Math.sin(towards) * 7 * unit, on), high, T.MathUtils.lerp(at.z, chestPiece.last!.at.z + chestPiece.drift.z * .5 + Math.cos(towards) * 7 * unit, on));
        const over = 1 - (1 - u) ** 2; if (piece === skullPiece) q1.copy(q0).slerp(gaze, over); else q1.setFromAxisAngle(piece.spin, piece.turn * over).multiply(q0);
        piece.mesh.matrix.compose(p, q1, s.copy(s0)).multiply(shift.makeTranslation(-piece.middle.x, -piece.middle.y, -piece.middle.z));
      }
    },
    inside(on) { deep.value = on ? .045 : 0; },
    jaw(open) { hangs = open; },
    skull(out) { return out.copy(skullPiece.middle).applyMatrix4(skullPiece.mesh.matrix); }
  };
}

/** Half axes of the skull: from the skin that hangs on the head, without letting hair, horns or a beard blow it up. */
function skullSize(figure: T.Object3D, name: string | undefined, upright: T.Matrix4, head: T.Vector3, cm: number) {
  const widths: number[] = [], heights: number[] = [], p = new T.Vector3();
  figure.traverse(o => {
    const mesh = o as T.SkinnedMesh; if (!mesh.isSkinnedMesh) return;
    const at = mesh.skeleton.bones.findIndex(b => b.name === name), g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (at < 0) return;
    for (let v = 0; v < g.attributes.position.count; v += 2) { let share = 0; for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === at) share += sw.getComponent(v, k); if (share < .7) continue; p.fromBufferAttribute(g.attributes.position, v).applyMatrix4(mesh.bindMatrix).applyMatrix4(upright); widths.push(Math.abs(p.x - head.x)); heights.push(p.y - head.y); }
  });
  const part = (list: number[], share: number, other: number) => list.length ? list.sort((a, b) => a - b)[Math.floor(share * (list.length - 1))] : other;
  const x = T.MathUtils.clamp(part(widths, .88, 7.5 * cm) * .92, 6.4 * cm, 10.5 * cm), y = T.MathUtils.clamp(part(heights, .9, 20 * cm) * .5, 9 * cm, 13 * cm);
  return new T.Vector3(x, y, x * 1.14);
}

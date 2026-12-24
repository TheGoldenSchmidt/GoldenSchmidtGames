import * as T from "three";
import type { Faction } from "../../shared/matches/goldenKombat";
import { coat } from "./coat";
import { flash, glow, shock, smoke, tube, type Own, type Part, type Stage } from "./specialParts";
import { find, fluidOf, place } from "./fatality";
import { FLAME, SMOKE, blaze, embers, palm, puffs, scorch, type Puff, type PuffLook } from "./fireEffects";
import { crater, drops, ease, owner, randomFrom, type Drop } from "./impactEffects";
import { burst, course, ring } from "./miliEffects";
import { crackedLook, middleOf, outline, plate, seedsIn, shatter, sickle } from "./plates";
import type { FigureId } from "./riggedFigure";
import { skeletonBody } from "./skeletonBody";

/**
 * What the ultis of Golden Kombat consist of besides the two bodies (kombatUlti.ts moves those): the anvil and the
 * sun hammer of the Goldene Garde, the shadows, blades and the great sickle of the Schattenklan, the lava claws of the
 * Flammenteufel. Everything sits in a frame with the attacker at the origin looking along +Z and the camera on the -X
 * side, whichever way they face. A function of the time since the first blow (s), so a match can be joined halfway.
 */
export interface UltiBody { figure: FigureId; group: T.Object3D; height: number }
export interface UltiDouble { group: T.Object3D; show(clip: string, phase: number): void }
export interface UltiEffects {
  /** Sets the scene down at the attacker's place. */
  place(x: number, face: 1 | -1): void;
  /** Limbs the clips do not know; after the clip was put on the figure. */
  limbs(role: "by" | "on", t: number): void;
  /** Holds the opponent's trunk where the scene has it, for any body; after the pose is final. */
  hold(t: number): void;
  update(t: number, dt: number): void;
  /** Shows the next moment that brings something new on screen, to be drawn once before the fight; false when all were. */
  warm(): boolean;
  rest(): void; lights: T.PointLight[]; frame: T.Object3D; dispose(): void;
}

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { clamp, lerp, smoothstep: smooth } = T.MathUtils, FORWARD = V(0, 0, 1), HIGH = V(0, 1, 0);
const SUN: PuffLook = { ramp: [0x7a3303, 0xdc7d0c, 0xffa61e, 0xffd35c, 0xfff6cf], tip: 1, cover: .9 }, SUN_BACK: PuffLook = { ...SUN, push: -.6 }, SHADE: PuffLook = { ramp: [0x030207, 0x0a0516, 0x170c2b, 0x2d1a4f, 0x6a45b8], tip: 0, opacity: .9, cover: 1 }, NIGHT: PuffLook = { ramp: [0x12071f, 0x3b1a75, 0x7c3df0, 0xc79bff, 0xf6ecff], tip: 1, cover: .7 };
/** Rises and falls again between four moments. */
const span = (t: number, a: number, b: number, c: number, d: number) => smooth(t, a, b) * (1 - smooth(t, c, d));

/** Blood (or whatever runs in the figure) thrown from one place. */
function spray(t: number, at: T.Vector3, n: number, along: T.Vector3, speed: number, seed: number, wide = .8, size = .02): Drop[] {
  const random = randomFrom(seed);
  return Array.from({ length: n }, () => { const a = random() * 6.283, h = random() * 2 - 1, r = Math.sqrt(1 - h * h); return { t: t + .05 * random(), from: at.clone().add(V((random() - .5) * .16, (random() - .5) * .16, (random() - .5) * .16)), v: V(Math.cos(a) * r, h, Math.sin(a) * r).multiplyScalar(wide).add(along).multiplyScalar(speed * (.35 + .8 * random())), size: size * (.5 + 1.1 * random()) }; });
}
/** Points of a skeleton, whichever of the two it is. */
const LIMBS = {
  arm: (s: "L" | "R") => [[`UpperArm${s}`, `upperarm_${s.toLowerCase()}`], [`LowerArm${s}`, `lowerarm_${s.toLowerCase()}`], [`Hand${s}`, `hand_${s.toLowerCase()}`]],
  leg: (s: "L" | "R") => [[`UpperLeg${s}`, `thigh_${s.toLowerCase()}`], [`LowerLeg${s}`, `calf_${s.toLowerCase()}`], [`Foot${s}`, `foot_${s.toLowerCase()}`]]
};
/** Turns whole limbs towards a direction of the frame, as far as `k` says. */
function limbs(figure: T.Object3D) {
  const of = (names: string[][]) => names.map(n => find(figure, ...n)), sets = { armL: of(LIMBS.arm("L")), armR: of(LIMBS.arm("R")), legL: of(LIMBS.leg("L")), legR: of(LIMBS.leg("R")), head: [find(figure, "Neck", "neck_01"), find(figure, "Head")] };
  const a = V(), b = V(), q = new T.Quaternion(), world = new T.Quaternion(), parent = new T.Quaternion();
  const turn = (bone: T.Object3D | undefined, child: T.Object3D | undefined, dir: T.Vector3, k: number) => {
    if (!bone || !child || k <= 0) return;
    bone.updateWorldMatrix(true, true); place(child, a).sub(place(bone, b)).normalize(); q.setFromUnitVectors(a, dir); if (k < 1) q.slerp(new T.Quaternion(), 1 - k);
    bone.getWorldQuaternion(world).premultiply(q); bone.parent!.getWorldQuaternion(parent).invert(); bone.quaternion.copy(parent.multiply(world)); bone.updateWorldMatrix(false, true);
  };
  return (which: keyof typeof sets, upper: T.Vector3, lower: T.Vector3, k: number) => { const [x, y, z] = sets[which]; turn(x, y, upper, k); if (z) turn(y, z, lower, k); };
}
/** A band of light along the last tenth of a second of a moving point. */
function trailBand(own: Own, parent: T.Object3D, color: number, width: number, keep = .13) {
  const band = tube(own, parent, color, 16, 6), past: { t: number; p: T.Vector3 }[] = [];
  return {
    mark(t: number, p: T.Vector3, on: boolean) {
      if (past.length && (t < past[0].t || t - past[0].t > .2)) past.length = 0;
      if (!on) past.length = 0; else past.unshift({ t, p: p.clone() }); while (past.length && t - past[past.length - 1].t > keep) past.pop();
      band.mesh.visible = past.length > 2; if (!band.mesh.visible) return;
      band.set((s, out) => { const f = s * (past.length - 1), i = Math.min(past.length - 2, Math.floor(f)); out.copy(past[i].p).lerp(past[i + 1].p, f - i); }, s => width * (1 - s) ** .7, s => .85 * (1 - s) ** 1.4);
    }
  };
}
/** A cut through the air, seen from the side: a long thin lens, violet around a white core. */
function slash(own: Own, parent: T.Object3D, at: T.Vector3, angle: number, length: number, wide: number, t: number, stay = 0): Part {
  const n = 24, lens = own.keep(new T.ShapeGeometry(new T.Shape([...Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1; return new T.Vector2(u, 1 - u * u); }), ...Array.from({ length: n - 1 }, (_, i) => { const u = 1 - (i + 1) / n * 2; return new T.Vector2(u, u * u - 1); })]))), group = new T.Group(); parent.add(group);
  const layers = ([[0x7c3df0, 1, .8], [0xffffff, .38, 1]] as const).map(([color, k, o], i) => { const look = glow(own, color), mesh = new T.Mesh(lens, look); mesh.position.z = i * .01; mesh.renderOrder = 5 + i; group.add(mesh); return { look, mesh, k, o }; });
  group.position.copy(at); group.rotation.set(0, -Math.PI / 2, 0); group.rotateZ(angle);
  return now => { const u = (now - t) / .17, open = ease((now - t) / .045), rest = stay ? span(now, t, t + .05, t + stay - .06, t + stay) : 0; group.visible = u >= 0 && (u < 1 || rest > .01); if (!group.visible) return; const k = Math.max(0, 1 - u); for (const l of layers) { l.mesh.scale.set(length * (u < 1 ? .25 + .75 * open : .34), Math.max(.005, wide * l.k * (u < 1 ? k ** .8 : .16)), 1); l.look.opacity = l.o * Math.max(Math.min(1, k * 1.6), rest * .75); } };
}

interface Kit { stage: Stage; own: Own; frame: T.Group; /** In the world, for what hangs on a hand. */ loose: T.Group; by: UltiBody; on: UltiBody; gap: number; calm: boolean; double(): UltiDouble; trunk: T.Vector3; /** Which arm or leg of a figure is on this side of the frame (-1: the camera's). */ side(role: "by" | "on", s: number): "L" | "R" }
interface Made { parts: Part[]; /** When something new appears. */ first: readonly number[]; live?(t: number, dt: number): void; limbs?(role: "by" | "on", t: number): void; /** Where the opponent's trunk is: strength, forward, up. */ trunk(t: number): readonly [number, number, number]; rest?(): void }

/** Something long that is held in both hands and strikes `goal` at the given moments, whatever the arms of the figure are like. */
function weapon(kit: Kit, object: T.Object3D, length: number, goal: T.Vector3, hits: readonly number[], reach = .16) {
  const left = palm(kit.by.group, "L"), right = palm(kit.by.group, "R"), chest = find(kit.by.group, "UpperChest", "spine_03", "Chest"), a = V(), b = V(), c = V(), d = V(), to = V(), face = V(), side = V(), m = new T.Matrix4(), ahead = V(), tip = V();
  return (t: number, size: number) => {
    left(a); right(b); a.lerp(b, .5); place(chest, c); d.copy(a).sub(c).normalize(); let far = length * size;
    const near = Math.max(0, ...hits.map(h => 1 - Math.abs(t - h) / reach)); if (near > 0) { const k = near * near * (3 - 2 * near); kit.frame.localToWorld(to.copy(goal)).sub(a); far = lerp(far, to.length(), k); d.lerp(to.normalize(), k).normalize(); }
    // The striking face: forwards while it is held up, downwards once it lies ahead.
    ahead.set(0, 0, 1).transformDirection(kit.frame.matrixWorld); face.set(0, -1, 0).multiplyScalar(1 - Math.max(0, d.y)).addScaledVector(ahead, Math.max(0, d.y)); face.addScaledVector(d, -face.dot(d)).normalize(); side.crossVectors(d, face);
    object.position.copy(a); object.quaternion.setFromRotationMatrix(m.makeBasis(side, d, face)); object.userData.far = far; return tip.copy(a).addScaledVector(d, far);
  };
}

// ---- Goldene Garde: Amboss der Sonne -----------------------------------------------------------------------------

const ANVIL_TOP = .60;
function garde(kit: Kit): Made {
  const { own, frame, stage, loose, on, gap, calm } = kit, C = V(0, 0, gap), blows = [1.5, 2.06], end = 3.2, top = V(0, ANVIL_TOP + .16, gap), parts: Part[] = [];
  // The anvil, cut into the pieces it bursts into; the joints glow brighter with every blow.
  const iron = crackedLook(own, { color: 0x4a3a2c, glow: 0xff9a1e, scale: 3.4, heat: .15, metal: .35, rough: .5, wide: .2 }), bright = own.keep(new T.MeshStandardMaterial({ color: 0xffc23c, roughness: .28, metalness: .5, emissive: 0xb8690a, emissiveIntensity: .7 }));
  const shape = outline(-.27, 0, .27, 0, .25, .10, .14, .17, .11, .30, .18, .40, .34, .43, .52, .50, .36, .57, -.30, .57, -.32, .42, -.16, .39, -.11, .30, -.14, .17, -.25, .10), anvil = new T.Group(), random = randomFrom(71); anvil.position.copy(C); frame.add(anvil);
  const chunks = shatter(shape, seedsIn(shape, 13, 5), .010).map(p => { const m = middleOf(p), g = plate(own, p.map(q => q.clone().sub(m)), .34, .008), mesh = new T.Mesh(g, iron.look), box = new T.Group(); g.translate(0, 0, -.17); mesh.rotation.y = -Math.PI / 2; box.add(mesh); box.position.set(0, m.y, m.x); anvil.add(box); const a = random() * 6.283; return { box, home: box.position.clone(), v: V(Math.cos(a) * (1.5 + 2 * random()), 2.5 + 3.5 * random(), Math.sin(a) * (1.6 + 2.2 * random())), axis: V(random() - .5, random() - .5, random() - .5).normalize(), spin: 6 + 10 * random() }; });
  // On the side the camera sees: a golden disc with rays, and a golden edge along the face of the anvil.
  const sign = new T.Group(), star: T.Vector2[] = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, r = i % 2 ? .062 : .105; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); }), disc = new T.Mesh(plate(own, star, .02, .006), bright); sign.rotation.y = -Math.PI / 2; sign.position.set(-.18, .47, .04); sign.add(disc); anvil.add(sign);
  const lip = new T.Mesh(own.keep(new T.BoxGeometry(.37, .022, .67)), bright); lip.position.set(0, .578, .02); anvil.add(lip);
  parts.push(t => {
    const up = calm ? 1 : clamp((t - .44) / .30, 0, 1), k = up < 1 ? 1 - (1 - up) ** 3 * (1 - up * 1.6) : 1, out = t - end; anvil.visible = t >= .44 && out < 1.35; if (!anvil.visible) return;
    anvil.position.y = -.68 * (1 - Math.min(1.04, k)) - (out > 1 ? .4 * (out - 1) : 0); sign.visible = lip.visible = out < 0; iron.heat.value = .18 + .5 * smooth(t, 1.5, 1.52) + .7 * smooth(t, 2.06, 2.08) + 1.4 * smooth(t, 2.4, 3.2) - (out > 0 ? 2.2 * smooth(out, .1, 1) : 0);
    for (const h of blows) iron.heat.value += 2 * Math.max(0, 1 - Math.abs(t - h - .02) / .16);
    for (const c of chunks) { if (out <= 0) { c.box.position.copy(c.home); c.box.quaternion.identity(); continue; } const f = Math.min(out, (c.v.y + Math.sqrt(c.v.y ** 2 + 19.6 * c.home.y)) / 9.8); c.box.position.copy(c.home).addScaledVector(c.v, f); c.box.position.y = Math.max(.05, c.home.y + c.v.y * f - 4.9 * f * f); c.box.quaternion.setFromAxisAngle(c.axis, c.spin * f); }
  });
  // The hammer: forged of light, larger for the last blow.
  const hammer = new T.Group(), light = own.keep(new T.MeshStandardMaterial({ color: 0xffd75e, roughness: .25, metalness: .2, emissive: 0xe07d08, emissiveIntensity: .75 })), white = own.keep(new T.MeshBasicMaterial({ color: 0xfffbe2, toneMapped: false })), halo = glow(own, 0xffb52e, .28);
  const head = new T.Group(), square = (w: number, h: number) => outline(-w, -h, w, -h, w, h, -w, h), block = new T.Mesh(plate(own, square(.125, .125), .38, .035), light); block.position.z = -.19; head.add(block);
  for (const z of [-.225, .195]) { const cap = new T.Mesh(plate(own, square(.145, .145), .03, .012), white); cap.position.z = z; head.add(cap); } const shell = new T.Mesh(own.keep(new T.SphereGeometry(1, 24, 16)), halo); shell.scale.set(.30, .30, .40); head.add(shell);
  const shaft = new T.Mesh(own.keep(new T.CylinderGeometry(.026, .032, 1, 12)), light); hammer.add(head, shaft); loose.add(hammer); hammer.visible = false;
  const swing = weapon(kit, hammer, .72, top, [...blows, end]), band = trailBand(own, loose, 0xffc43a, .16), size = (t: number) => course([[1.02, 0], [1.3, 1], [2.24, 1], [2.75, 2.1], [4, 2.1]], t);
  // Light runs together where it forms.
  const gather: Puff[] = Array.from({ length: calm ? 20 : 70 }, (_, i) => { const a = random() * 6.283, h = random() * 2 - .6, late = i % 3 === 0, r = late ? 1.1 : .7, life = .34, from = V(Math.cos(a) * r, h * r, Math.sin(a) * r), t = (late ? 2.3 : .98) + .3 * random(); return { t, life, at: from.add(V(0, late ? 1.5 : 1.95, late ? -.1 : .1)), v: from.clone().sub(V(0, late ? 1.5 : 1.95, late ? -.1 : .1)).multiplyScalar(-2 / life), size: .05, grow: .6, long: 2.6, heat: 1, rise: 0 }; });
  // The bones light up under the blows.
  const skin = own.keep(new T.MeshBasicMaterial({ color: 0x2a0d04, transparent: true, opacity: .5, depthWrite: false, toneMapped: false })), shown = coat(on.group, skin), bones = skeletonBody(on.group, own); shown.show(false); if (bones) { loose.add(bones.group); bones.group.visible = false; bones.group.traverse(o => { const m = (o as T.Mesh).material as T.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.emissive.set(0xffd27a); m.emissiveIntensity = .9; /* Drawn after the dark skin: the bones shine through it. */ m.transparent = true; o.renderOrder = 4; } }); }
  const xray = (on: boolean) => { shown.show(on); shown.alone(on); if (bones) { bones.group.visible = on; if (on) bones.follow(); } };
  const chest = V(-.06, 1.2, gap - .16), rise = V(0, .06, gap);
  parts.push(
    flash(stage, 0, chest, 0xffd23e, 1.9, .2), puffs(stage, burst(0, chest, { n: 30, speed: 3.6, size: .15, life: .28, wide: .8, along: FORWARD, seed: 401 }), SUN),
    puffs(stage, [...burst(.4, V(0, 1.5, gap - .1), { n: 26, speed: 3.4, size: .15, life: .3, wide: .7, along: HIGH, seed: 402 }), ...gather, ...ring(.46, rise, { n: 26, speed: 1.9, size: .13, life: .45, seed: 403 })], SUN),
    smoke(stage, { t: .46, at: V(0, .08, gap), color: 0xb79a72, count: 16, size: .42, out: .8, up: .35, life: .9, opacity: .7, seed: 404 }), flash(stage, .86, V(-.1, ANVIL_TOP, gap), 0xffc24a, 1.7, .16), smoke(stage, { t: .87, at: V(0, ANVIL_TOP, gap), color: 0xd8b98a, count: 10, size: .3, out: .7, up: .2, life: .5, opacity: .6, seed: 405 }), shock(stage, .86, gap, 1.2, 0xffd98a),
    ...blows.flatMap((t, i) => [flash(stage, t, top, 0xffdf7a, 2 + i * .4, .09), puffs(stage, burst(t, top, { n: 46 + 14 * i, speed: 6, size: .17, life: .34, wide: 1, over: .03, from: .25, seed: 410 + i }), SUN_BACK), embers(stage, { t, at: top, count: 90, speed: 3.6, up: 1.9, life: .7, seed: 420 + i }), shock(stage, t, gap, 1.7, 0xffd76a)]),
    flash(stage, end, V(-.1, .8, gap), 0xffdf90, 4.4, .22), puffs(stage, [...burst(end, top, { n: 130, speed: 6.4, size: .34, life: .6, wide: 1, over: .06, rise: .35, seed: 431 }), ...ring(end, rise, { n: 80, speed: 5.6, size: .26, life: .6, r: .3, up: .5, seed: 432 }), ...column(end, V(0, .1, gap), 70, 8, .3, 433)], SUN),
    puffs(stage, burst(end + .2, V(0, .5, gap), { n: 26, speed: 1.6, size: .42, life: 1.1, wide: 1, rise: .8, grow: 2, over: .25, seed: 434 }), SMOKE), embers(stage, { t: end, at: top, count: 170, speed: 5, up: 3.4, life: 1.1, size: .018, seed: 435 }), shock(stage, end, gap, 3.4, 0xffe39a, .5), shock(stage, end + .08, gap, 2.4, 0xffffff, .4), scorch(stage, end, 0, gap, 1.1, 1.6),
    blaze(stage, 0xffb52e, (t, out) => { out.set(-.4, 1.1, gap); return course([[0, 1.6], [.2, 0], [.8, 0], [.86, 1], [1.05, .2], [1.45, .5], [1.5, 2.8], [1.7, .5], [2.0, .6], [2.06, 3.2], [2.3, .6], [3.1, 1.2], [3.2, 6], [3.5, 2], [4.3, 0]], t); })
  );
  for (const c of [crater({ t: .45, x: 0, z: gap, size: .62, bare: true }, 61, calm), crater({ t: end, x: 0, z: gap, size: 1.05, lava: true, bare: true }, 62, calm)]) { frame.add(c.object); own.keep(c); parts.push(t => c.update(t)); }
  const blood = drops([...spray(0, V(0, 1.4, gap - .1), 8, V(0, .5, .8), 1.6, 441), ...spray(.86, V(0, ANVIL_TOP + .1, gap), 10, V(0, .6, 0), 1.7, 442), ...spray(1.5, top, 24, V(0, .9, .1), 2.6, 443), ...spray(2.06, top, 34, V(0, 1, .1), 3, 444, .9, .024), ...spray(end, top, 54, V(0, 1.1, .3), 4.2, 445, 1, .028)], fluidOf(on.figure)); frame.add(blood.object); own.keep(blood); parts.push(t => blood.update(t));
  const droop = limbs(on.group), out = { a: V(), b: V() };
  return {
    parts, first: [.02, .5, .9, 1.25, 1.56, 2.4, 3.23, 3.5], trunk: t => [span(t, .70, .86, end - .01, end), gap, ANVIL_TOP + .13 + .07 * [...blows, .86].reduce((s, h) => s + Math.max(0, Math.sin(clamp((t - h) / .2, 0, 1) * Math.PI)), 0)],
    limbs(role, t) {
      const k = role === "on" ? span(t, .82, .98, end - .02, end) : 0; if (k <= 0) return; const kick = Math.max(0, ...blows.map(h => 1 - Math.abs(t - h - .05) / .11));
      // Over the edges of the anvil the limbs hang down; every blow throws them up.
      for (const s of [-1, 1]) { kit.frame.localToWorld(out.a.set(s * .75, lerp(-.75, .7, kick), .55)).sub(kit.frame.position).normalize(); kit.frame.localToWorld(out.b.set(s * .25, lerp(-1, .9, kick), .2)).sub(kit.frame.position).normalize(); droop(`arm${kit.side("on", s)}`, out.a, out.b, k * .92); kit.frame.localToWorld(out.a.set(s * .22, lerp(-.25, .5, kick), -1)).sub(kit.frame.position).normalize(); kit.frame.localToWorld(out.b.set(s * .1, lerp(-1, -.1, kick), -.35)).sub(kit.frame.position).normalize(); droop(`leg${kit.side("on", s)}`, out.a, out.b, k * .9); }
    },
    live(t) {
      const s = size(t); hammer.visible = s > .02 && t < end + .05; xray(blows.some(h => t >= h + .02 && t < h + (calm ? .14 : .30)));
      if (!hammer.visible) { band.mark(t, V(), false); return; }
      const tip = swing(t, s), far = hammer.userData.far as number; head.position.y = far; head.scale.setScalar(Math.max(.01, s)); shaft.scale.set(.8 + .5 * s, far + .12, .8 + .5 * s); shaft.position.y = far / 2 - .06; light.emissiveIntensity = .75 + .3 * Math.sin(t * 40); halo.opacity = .2 + .08 * Math.sin(t * 31); band.mark(t, tip, !calm);
    },
    rest() { xray(false); hammer.visible = false; shown.show(false); }
  };
}
/** Fire that shoots up out of the ground. */
function column(t: number, at: T.Vector3, n: number, speed: number, wide: number, seed: number, over = .3): Puff[] {
  const random = randomFrom(seed); return Array.from({ length: n }, () => { const a = random() * 6.283, r = wide * Math.sqrt(random()); return { t: t + over * random() ** 1.5, life: .4 + .3 * random(), at: at.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), v: V(Math.cos(a) * .7, speed * (.5 + .7 * random()), Math.sin(a) * .7), size: .22 + .16 * random(), rise: .2, heat: 1, long: 1.8, grow: 1.5 }; });
}

// ---- Schattenklan: Nacht der tausend Klingen ---------------------------------------------------------------------

/** The five shadows: when, from which side, how, at what height, and the line they leave. */
const CUTS = [
  { t: .62, dir: 1, clip: "cross", peak: .29, y: 0, at: 1.30, angle: .42 }, { t: .86, dir: -1, clip: "hook", peak: .35, y: 0, at: 1.05, angle: -.55 }, { t: 1.06, dir: 1, clip: "kickHigh", peak: .43, y: .12, at: 1.45, angle: -.12 },
  { t: 1.22, dir: -1, clip: "airPunch", peak: .53, y: .55, at: 1.25, angle: 1.05 }, { t: 1.36, dir: 1, clip: "roundhouseKick", peak: .39, y: 0, at: .95, angle: .22 }
] as const;
function schatten(kit: Kit): Made {
  const { own, frame, stage, loose, on, gap, calm } = kit, lift = 2.06, end = 3.04, parts: Part[] = [], fluid = fluidOf(on.figure), random = randomFrom(83);
  const steel = own.keep(new T.MeshStandardMaterial({ color: 0x3b2f55, roughness: .3, metalness: .6, emissive: 0x1c0f38, emissiveIntensity: .9 })), edge = own.keep(new T.MeshStandardMaterial({ color: 0xd9bdff, roughness: .3, emissive: 0x9b45ff, emissiveIntensity: 1.7 }));
  /** A curved blade: dark steel with a glowing edge, tips along y. */
  const blade = (half: number, parent: T.Object3D) => { const g = new T.Group(); g.add(new T.Mesh(plate(own, sickle(half, half * .62, half * .34), half * .04, half * .010), steel), new T.Mesh(plate(own, sickle(half, half * .63, half * .56), half * .055, half * .008), edge)); (g.children[1] as T.Mesh).position.z = -half * .008; parent.add(g); return g; };
  // Shadows of the attacker: black, only the outline catches the moon.
  const dark = own.keep(new T.MeshStandardMaterial({ color: 0x07040e, roughness: 1, emissive: 0x8a3dff, transparent: true })); dark.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= .05 + 2.4 * pow(1. - abs(dot(normalize(vViewPosition), normalize(vNormal))), 2.2);"); }; dark.customProgramCacheKey = () => "schatten";
  const ghosts = Array.from({ length: 3 }, () => {
    const made = kit.double(), arm = blade(.34, loose), hand = palm(made.group, "R"); frame.add(made.group); made.group.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { if (!Array.isArray(m.material) && m.material.side === T.BackSide) m.visible = false; m.material = dark; m.castShadow = false; } });
    return { ...made, arm, hand, band: trailBand(own, loose, 0x8a3dff, .13, .1) };
  });
  // Blades out of the ground.
  const spikes = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 6.283 + .3, through = i % 3 === 0, r = through ? .13 : i % 2 ? .30 : .42, tall = through ? 1.02 : i % 2 ? .70 : .52, g = blade(tall, frame), holder = new T.Group(); frame.add(holder); holder.add(g); g.position.y = tall * .9; holder.position.set(Math.cos(a) * r, 0, gap + Math.sin(a) * r); holder.rotation.y = -a + (through ? Math.PI : 0); g.rotation.set(0, 0, through ? .10 : -.30 - .1 * (i % 3)); return { holder, delay: .012 * i, tall }; });
  parts.push(t => { for (const s of spikes) { const k = calm ? 1 : ease((t - lift + .03 - s.delay) / .09); s.holder.visible = t >= lift - .03 + s.delay && t < end + .02; s.holder.position.y = -2 * s.tall * (1 - k); } });
  // The great sickle.
  const great = new T.Group(), shaft = new T.Mesh(own.keep(new T.CylinderGeometry(.022, .028, 1, 10)), steel), crown = new T.Group(), arc = blade(.78, crown); arc.rotation.set(0, Math.PI / 2, 0); arc.rotateZ(-Math.PI / 2 - .25); arc.position.set(0, -.12, .42); great.add(shaft, crown); loose.add(great); great.visible = false;
  const middle = V(0, 1.34, gap), swing = weapon(kit, great, 1.15, middle, [end], .13), band = trailBand(own, loose, 0xa45cff, .24, .16);
  const heart = V(-.1, 1.25, gap), foot = V(0, .06, gap);
  parts.push(
    flash(stage, 0, V(-.1, 1.3, gap - .16), 0xb06bff, 1.8, .2), puffs(stage, burst(0, V(0, 1.3, gap - .16), { n: 26, speed: 3.4, size: .15, life: .3, wide: .8, along: FORWARD, seed: 501 }), NIGHT),
    // The attacker melts away, and comes back out of the dark.
    puffs(stage, [...burst(.14, V(0, .75, 0), { n: 44, speed: 1, size: .34, life: .7, wide: 1, over: .2, from: .4, rise: .3, grow: 1.8, seed: 502 }), ...burst(2.42, V(0, 2.9, -.1), { n: 26, speed: 1.1, size: .34, life: .6, wide: 1, over: .1, from: .3, seed: 503 })], SHADE),
    ...CUTS.flatMap((c, i) => [slash(own, frame, V(-.36, c.at, gap), c.angle, 1.25, .085, c.t, 2.02 - c.t), flash(stage, c.t, V(-.3, c.at, gap), 0xc79bff, 1.1, .12), puffs(stage, burst(c.t, V(-.1, c.at, gap), { n: 12, speed: 2.6, size: .12, life: .26, wide: .7, along: V(0, 0, c.dir), seed: 510 + i }), NIGHT)]),
    puffs(stage, [...ring(lift, foot, { n: 34, speed: 2.4, size: .22, life: .6, r: .2, seed: 521 }), ...burst(lift, foot, { n: 26, speed: 2.2, size: .3, life: .7, wide: .8, along: HIGH, rise: .4, seed: 522 })], SHADE), flash(stage, lift, heart, 0xb06bff, 2.4, .18), shock(stage, lift, gap, 1.6, 0xb98cff),
    slash(own, frame, V(-.5, 1.35, gap), -.62, 5.2, .20, end), flash(stage, end, heart, 0xc9a4ff, 3.4, .2), puffs(stage, [...burst(end, heart, { n: 70, speed: 5.6, size: .24, life: .45, wide: .8, along: V(0, .2, 1), seed: 531 })], NIGHT), puffs(stage, burst(end + .05, V(0, .6, gap), { n: 40, speed: 2.4, size: .42, life: .9, wide: 1, over: .15, rise: .4, grow: 2, seed: 532 }), SHADE), shock(stage, end, gap, 3, 0xc79bff, .45),
    blaze(stage, 0xa05cff, (t, out) => { out.set(-.5, 1.4, gap); return course([[0, 1.4], [.2, .15], [.6, .3], [.62, 1.2], [.8, .4], [.86, 1.3], [1.0, .4], [1.06, 1.4], [1.22, 1.4], [1.36, 1.8], [1.6, .3], [2.04, .3], [2.06, 2.4], [2.4, .7], [3.0, .9], [3.04, 5], [3.4, 1], [4, 0]], t); })
  );
  if (!calm) {
    // The spikes burst into splinters.
    const count = 90, shard = own.keep(new T.InstancedMesh(own.keep(new T.TetrahedronGeometry(1, 0)), steel, count)), m = new T.Matrix4(), q = new T.Quaternion(), p = V(), size = V(), list = Array.from({ length: count }, () => { const a = random() * 6.283, r = .4 * random(); return { from: V(Math.cos(a) * r, .1 + 1.2 * random(), gap + Math.sin(a) * r), v: V(Math.cos(a) * (1 + 2.4 * random()), 1 + 3 * random(), Math.sin(a) * 2 + 2.6 * random()), axis: V(random() - .5, random() - .5, random() - .5).normalize(), spin: 8 + 14 * random(), s: .03 + .05 * random() }; }); shard.frustumCulled = false; frame.add(shard);
    parts.push(t => { const u = t - end; shard.visible = u >= 0 && u < 1.3; if (!shard.visible) return; list.forEach((d, i) => { const land = (d.v.y + Math.sqrt(d.v.y ** 2 + 19.6 * d.from.y)) / 9.8, f = Math.min(u, land); p.copy(d.from).addScaledVector(d.v, f); p.y = Math.max(.01, d.from.y + d.v.y * f - 4.9 * f * f); size.set(d.s * .5, d.s * 1.9, d.s * .3).multiplyScalar(1 - smooth(u, .9, 1.3)); shard.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(d.axis, d.spin * f), size)); }); shard.instanceMatrix.needsUpdate = true; });
  }
  const blood = drops([...CUTS.flatMap((c, i) => spray(c.t, V(-.05, c.at, gap), 11 + i, V(-.15, .35, c.dir * 1.1), 2.6, 541 + i, .5)), ...spray(lift, V(0, 1.2, gap), 34, V(0, 1, 0), 2.8, 551, .8, .024), ...spray(2.35, V(0, 1.35, gap), 16, V(0, -.2, 0), .5, 552, .6), ...spray(2.7, V(0, 1.35, gap), 16, V(0, -.2, 0), .5, 553, .6), ...spray(end, middle, 60, V(0, .5, 1.1), 4.4, 554, .8, .028)], fluid); frame.add(blood.object); own.keep(blood); parts.push(t => blood.update(t));
  const hang = limbs(on.group), a = V(), b = V();
  return {
    parts, first: [.02, .3, .64, .88, 1.08, 2.08, 2.7, 3.06, 3.2], trunk: t => [span(t, lift - .02, lift + .07, end - .01, end), gap, course([[lift, 1.05], [lift + .08, 1.52], [lift + .2, 1.40], [lift + .5, 1.32], [end, 1.26]], t)],
    limbs(role, t) {
      const k = role === "on" ? span(t, lift + .02, lift + .2, end - .02, end) : 0; if (k <= 0) return; const sway = Math.sin(t * 7) * .06;
      for (const s of [-1, 1]) { const way = (o: T.Vector3) => kit.frame.localToWorld(o).sub(kit.frame.position).normalize(); way(a.set(s * .5, -.8, .35 + sway)); way(b.set(s * .1, -1, .1)); hang(`arm${kit.side("on", s)}`, a, b, k * .9); way(a.set(s * .16, -1, -.42 + sway)); way(b.set(s * .1, -1, .3)); hang(`leg${kit.side("on", s)}`, a, b, k * .85); }
    },
    live(t) {
      ghosts.forEach((g, i) => {
        const c = CUTS.find((c, j) => j % 3 === i && Math.abs(t - c.t) < .17); g.group.visible = g.arm.visible = Boolean(c); if (!c) { g.band.mark(t, V(), false); return; }
        const u = (t - c.t) / .17; g.group.position.set(-.10, c.y * (1 - u * u * .4), gap + c.dir * (u * 1.75 - .35)); g.group.rotation.set(.22 * c.dir * c.dir, c.dir > 0 ? 0 : Math.PI, 0, "YXZ"); g.show(c.clip, clamp(c.peak + u * .16, 0, .999)); g.group.updateMatrixWorld(true); dark.opacity = .96;
        g.hand(a); g.arm.position.copy(a); g.arm.rotation.set(0, 0, c.dir * (1.2 - u * 1.6)); g.band.mark(t, a, !calm);
      });
      great.visible = t > 2.46 && t < end + .42; if (!great.visible) { band.mark(t, a, false); return; }
      const tip = swing(t, 1), far = great.userData.far as number; crown.position.y = far; shaft.scale.y = far + .5; shaft.position.y = far / 2 - .2; band.mark(t, tip, !calm);
    },
    rest() { for (const g of ghosts) g.group.visible = g.arm.visible = false; great.visible = false; }
  };
}

// ---- Flammenteufel: Umarmung der Hölle ---------------------------------------------------------------------------

/** A hand of rock and lava, its palm towards +Z, the fingers up; `curl` closes it. */
function claw(own: Own, look: T.Material, hot: T.Material, mirror: 1 | -1) {
  const group = new T.Group(), add = (parent: T.Object3D, g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => { const mesh = new T.Mesh(own.keep(g), m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  // Rock is chipped, not round.
  const chip = (g: T.BufferGeometry, seed: number, k: number) => { const random = randomFrom(seed), p = g.attributes.position, moved = new Map<string, T.Vector3>(); for (let i = 0; i < p.count; i++) { const id = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); let d = moved.get(id); if (!d) { d = V((random() - .5) * k, (random() - .5) * k, (random() - .5) * k); moved.set(id, d); } p.setXYZ(i, p.getX(i) + d.x, p.getY(i) + d.y, p.getZ(i) + d.z); } const flat = g.index ? g.toNonIndexed() : g; flat.computeVertexNormals(); if (flat !== g) g.dispose(); return flat; };
  add(group, chip(new T.CylinderGeometry(.15, .25, 1.5, 9, 6), 3, .05), look, 0, -.82, 0); add(group, chip(new T.IcosahedronGeometry(.30, 2).scale(1.02, .92, .52), 5, .05), look, 0, .12, 0);
  add(group, new T.IcosahedronGeometry(.17, 2).scale(1, 1, .4), hot, 0, .12, .10);
  const finger = (x: number, y: number, z: number, long: number, thick: number, seed: number, turn = 0) => {
    const joints: T.Group[] = []; let parent: T.Object3D = group, at = V(x, y, z);
    for (const [i, k] of [1, .82, .62].entries()) {
      const j = new T.Group(); j.position.copy(at); if (!i) j.rotation.order = "ZYX"; parent.add(j); const l = long * k * .42, r = thick * (1 - .16 * i);
      add(j, chip(new T.CylinderGeometry(r * .82, r, l, 7, 2), seed + i, r * .35), look, 0, l / 2, 0); add(j, chip(new T.IcosahedronGeometry(r * 1.12, 1), seed + 7 + i, r * .2), look, 0, 0, 0); if (i < 2) add(j, new T.TorusGeometry(r * .92, r * .18, 5, 10).rotateX(Math.PI / 2), hot, 0, l * .06, 0);
      if (i === 2) add(j, new T.ConeGeometry(r * .86, l * 1.5, 7).translate(0, l * 1.5, 0), hot, 0, 0, 0);
      joints.push(j); parent = j; at = V(0, l, 0);
    }
    joints[0].userData.turn = turn; return joints;
  };
  const fingers = [-.24, -.08, .08, .24].map((x, i) => finger(x, .33, 0, [.80, .95, .92, .76][i], .092, 11 + 9 * i, -x * .8)), thumb = finger(mirror * .26, .0, .07, .70, .10, 61, -mirror * 1.05);
  return { group, curl(k: number, seed = 0) { fingers.forEach((f, i) => f.forEach((j, n) => { j.rotation.x = k * [.55, .85, .8][n] + .05 * Math.sin(seed * 9 + i * 1.7); if (!n) j.rotation.z = (j.userData.turn as number) * (1 - .6 * k); })); thumb.forEach((j, n) => { j.rotation.x = k * [.6, .6, .7][n]; if (!n) j.rotation.z = j.userData.turn as number; }); } };
}
function flammen(kit: Kit): Made {
  const { own, frame, stage, on, gap, calm, trunk: body } = kit, clap = 1.04, squeeze = 1.48, slam = 2.12, end = 3.32, parts: Part[] = [], foot = V(0, .05, gap), heart = V(-.05, 1.2, gap), random = randomFrom(97);
  // The ground opens: a pool of lava with a crust of broken plates around it.
  const melt = crackedLook(own, { color: 0xc23a08, glow: 0xff7a14, scale: 1.5, heat: 1, wide: 1, rough: .6 }), pool = new T.Mesh(own.keep(new T.CircleGeometry(1, 40)), melt.look); pool.rotation.x = -Math.PI / 2; pool.position.set(0, .012, gap); frame.add(pool);
  const open = (t: number) => course([[.22, 0], [.55, .55], [clap, .62], [slam - .02, .62], [slam + .05, .92], [end - .1, .95], [end, 1.15], [4.1, 1.05], [4.7, 0]], t); parts.push(t => { const k = open(t); pool.visible = k > .01; pool.scale.setScalar(Math.max(.01, k)); melt.heat.value = 1 + .25 * Math.sin(t * 9) + 1.5 * Math.max(0, 1 - Math.abs(t - end) / .3); });
  const crust = own.keep(new T.MeshStandardMaterial({ color: 0x2a1a16, roughness: .95, flatShading: true })), hexa = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 6.283; return new T.Vector2(Math.cos(a), Math.sin(a)); });
  const slabs = shatter(hexa, seedsIn(hexa, 26, 7), .05).map(p => { const m = middleOf(p), mesh = new T.Mesh(plate(own, p.map(q => q.clone().sub(m)), .05, .02), crust); mesh.rotation.x = -Math.PI / 2; frame.add(mesh); return { mesh, m, tilt: .25 + .4 * random(), turn: random() * 6 }; });
  parts.push(t => { const k = open(t), jump = Math.max(0, 1 - Math.abs(t - slam - .05) / .14) * .10 + Math.max(0, 1 - Math.abs(t - end - .06) / .2) * .22; for (const s of slabs) { const far = s.m.length(); s.mesh.visible = k > .02 && far > .3; if (!s.mesh.visible) continue; const r = far * .25 + k * (.42 + .72 * far), d = s.m.clone().normalize(); s.mesh.position.set(d.x * r, .005 + jump * far - .12 * smooth(t, 4.2, 4.7), gap + d.y * r); s.mesh.rotation.set(-Math.PI / 2 + s.tilt * d.y * Math.min(1, k * 1.6), -s.tilt * d.x * Math.min(1, k * 1.6), s.turn * .1); s.mesh.scale.setScalar(.34 + .2 * k); } });
  // The claws.
  const rock = crackedLook(own, { color: 0x4a2a20, glow: 0xff5a0e, scale: 2.1, heat: 1, wide: .42 }), hot = own.keep(new T.MeshBasicMaterial({ color: 0xff8a24, toneMapped: false })), hands = ([-1, 1] as const).map(side => { const c = claw(own, rock.look, hot, side); c.group.rotation.y = side < 0 ? 0 : Math.PI; frame.add(c.group); return { ...c, side }; });
  const height = (t: number) => course([[.44, -1.75], [.80, .98], [.90, .90], [clap, .92], [1.62, .92], [1.95, 1.62], [2.0, 1.62], [slam, .34], [2.24, .22], [2.62, -.35], [3.0, -1.9]], t), apart = (t: number) => course([[.44, .72], [.86, .98], [clap - .02, .33], [clap + .05, .37], [squeeze - .08, .37], [squeeze, .27], [squeeze + .1, .32], [2.24, .33], [2.7, .42]], t);
  parts.push(t => { rock.heat.value = 1 + 1.6 * Math.max(0, 1 - Math.abs(t - clap) / .15) + 1.8 * Math.max(0, 1 - Math.abs(t - squeeze) / .2) + .9 * smooth(t, 1.95, slam); for (const h of hands) { h.group.visible = t > .44 && t < 3.0; if (!h.group.visible) continue; h.group.position.set(.03 * h.side, height(t), gap + h.side * apart(t)); const shut = smooth(t, .84, clap); h.group.scale.setScalar(1.12);
    // Spread they show us their palms, closed the fingers come round to the front.
    h.group.rotation.set(-.34 * (1 - shut), (h.side < 0 ? 0 : Math.PI) + h.side * lerp(.95, .22, shut), -h.side * lerp(.12, .72, shut), "YXZ"); h.curl(course([[.5, -.15], [.84, -.1], [clap, .62], [squeeze - .06, .62], [squeeze, .98], [squeeze + .2, .84], [2.3, .84], [2.7, .5]], t), t); } });
  // Fire on the rim of the pool, on the hands and on whoever is held in it.
  const rim: Puff[] = Array.from({ length: calm ? 90 : 230 }, (_, i) => { const t = .4 + 3 * i / (calm ? 90 : 230), a = random() * 6.283, r = Math.max(.1, open(t)) * (.55 + .45 * random()); return { t, life: .34 + .3 * random(), at: V(Math.cos(a) * r, .02, gap + Math.sin(a) * r), v: V(0, .9 + 1.1 * random(), 0), size: .11 + .10 * random(), rise: .22, heat: .85, long: 1.7, grow: 1.2 }; });
  const torch: Puff[] = Array.from({ length: 150 }, (_, i) => { const t = slam + .05 + 1.12 * i / 150; return { t, life: .3 + .2 * random(), at: V((random() - .5) * .36, (random() - .35) * .62, (random() - .5) * .34), v: V(0, 1.1 + random(), 0), size: .13 + .11 * random(), rise: .25, heat: .92, long: 1.6, on: (_t: number, out: T.Vector3) => out.copy(body) }; });
  parts.push(puffs(stage, rim, { ...FLAME, push: -.3 }), puffs(stage, torch, FLAME),
    flash(stage, 0, V(-.1, 1.3, gap - .16), 0xff9a2e, 1.8, .2), puffs(stage, burst(0, V(0, 1.3, gap - .16), { n: 28, speed: 3.6, size: .15, life: .3, wide: .8, along: FORWARD, seed: 601 }), FLAME),
    puffs(stage, [...ring(.44, foot, { n: 30, speed: 1.8, size: .18, life: .5, seed: 602 }), ...column(.44, V(0, .05, gap - .7), 16, 2.2, .2, 603, .1), ...column(.44, V(0, .05, gap + .7), 16, 2.2, .2, 604, .1)], { ...FLAME, push: -.6 }), embers(stage, { t: .46, at: foot, count: 60, speed: 2, up: 3, life: .9, seed: 605 }),
    ...[clap, squeeze].flatMap((t, i) => [flash(stage, t, heart, 0xffa03c, 2 + i * .6, .12), puffs(stage, burst(t, heart, { n: 40 + 20 * i, speed: 5, size: .17, life: .34, wide: 1, over: .04, from: .3, seed: 610 + i }), { ...FLAME, push: -.6 }), embers(stage, { t, at: heart, count: 70, speed: 3.4, up: 1.4, life: .7, seed: 620 + i })]),
    flash(stage, slam, V(-.1, .4, gap), 0xffc25a, 3.8, .24), shock(stage, slam, gap, 2.6, 0xffa03c, .4), puffs(stage, [...ring(slam, foot, { n: 60, speed: 4.2, size: .24, life: .6, r: .3, up: .8, seed: 631 }), ...column(slam, foot, 34, 4.4, .8, 632, .12)], { ...FLAME, push: -.4 }), embers(stage, { t: slam, at: V(0, .2, gap), count: 130, speed: 3.8, up: 3.4, life: 1, size: .02, seed: 633 }), puffs(stage, burst(slam + .1, V(0, .4, gap), { n: 22, speed: 1.4, size: .4, life: 1.1, wide: 1, over: .4, rise: .9, grow: 2, seed: 634 }), { ...SMOKE, push: -.5 }),
    flash(stage, end, V(-.1, .9, gap), 0xffc26a, 4.4, .22), puffs(stage, [...column(end - .06, foot, 170, 11, .5, 641, .4), ...ring(end, foot, { n: 70, speed: 5, size: .3, life: .65, r: .4, up: .6, seed: 642 }), ...burst(end, V(0, .7, gap), { n: 60, speed: 5, size: .32, life: .6, wide: 1, over: .06, rise: .5, seed: 643 })], FLAME), embers(stage, { t: end, at: foot, count: 220, speed: 3.6, up: 7.5, life: 1.4, size: .022, seed: 644 }), shock(stage, end, gap, 3.4, 0xffb24a, .5), puffs(stage, burst(end + .25, V(0, 1, gap), { n: 30, speed: 1.7, size: .5, life: 1.1, wide: 1, over: .3, rise: 1.2, grow: 2, seed: 645 }), SMOKE), scorch(stage, end, 0, gap, 1.35, 1.2),
    blaze(stage, 0xff7a1e, (t, out) => { out.set(-.5, .9, gap); return course([[0, 1.6], [.2, .3], [.5, 1.2], [1.0, 1.1], [clap, 2.4], [1.2, 1.2], [squeeze, 3], [1.7, 1.2], [slam, 4], [2.4, 1.8], [3.2, 2.2], [end, 7], [3.7, 2.4], [4.6, 0]], t); }));
  const blood = drops([...spray(clap, heart, 16, V(-.3, .6, 0), 2, 651, .9), ...spray(squeeze, V(-.05, 1.45, gap), 46, V(-.25, 1.2, 0), 2.8, 652, .7, .024), ...spray(slam, V(0, .5, gap), 24, V(0, 1, 0), 2.8, 653)], fluidOf(on.figure)); frame.add(blood.object); own.keep(blood); parts.push(t => blood.update(t));
  // Charred, with embers under the skin.
  const char = crackedLook(own, { color: 0x120b08, glow: 0xff5a10, scale: 3, heat: 0, wide: .5, clear: true }); char.cover.value = 0; const burnt = coat(on.group, char.look), rest = restScale(on.group, on.height); char.scale.value = 3 * rest; burnt.show(false);
  const summon = limbs(kit.by.group), held = limbs(on.group), a = V(), b = V(), way = (o: T.Vector3) => kit.frame.localToWorld(o).sub(kit.frame.position).normalize();
  return {
    parts, first: [.02, .5, .9, 1.06, 1.5, 2.14, 2.6, 3.34, 3.6], trunk: t => [span(t, .95, clap, end - .02, end + .02), gap, course([[.95, 1.02], [clap, 1.02], [1.62, 1.04], [1.95, 1.74], [2.0, 1.74], [slam, .55], [2.24, .34], [2.7, .22], [3.2, .12], [end, .5]], t)],
    limbs(role, t) {
      if (role === "by") {
        // Her hands lead the claws: up, together, closed.
        const k = span(t, .18, .4, 1.6, 1.74); if (k <= 0) return; const shut = smooth(t, .86, clap), grip = smooth(t, squeeze - .1, squeeze), up = 1 - smooth(t, .3, .82);
        for (const s of [-1, 1]) { way(a.set(s * lerp(.95, .30, shut), lerp(.25, -.45, up), .55)); way(b.set(s * lerp(.35, -.42 - .12 * grip, shut), lerp(.75, .2, shut) - .9 * up, lerp(.45, .9, shut))); summon(`arm${kit.side("by", s)}`, a, b, k); }
      } else {
        const pressed = span(t, .95, clap, slam - .1, slam), flail = span(t, slam + .02, slam + .22, end - .05, end);
        for (const s of [-1, 1]) {
          if (pressed > 0) { way(a.set(s * .32, -.95, .02)); way(b.set(s * .12, -.95, -.25)); held(`arm${kit.side("on", s)}`, a, b, pressed); way(a.set(s * .07, -1, .06 + .1 * Math.sin(t * 13 + s))); way(b.set(s * .05, -1, .12)); held(`leg${kit.side("on", s)}`, a, b, pressed * .9); }
          if (flail > 0) { const w = Math.sin(t * 15 + s * 1.3); way(a.set(s * .75, .65 + .2 * w, .25 * w)); way(b.set(s * .25 + .2 * w, 1, .3 * w)); held(`arm${kit.side("on", s)}`, a, b, flail); }
        }
        const back = Math.max(pressed * .5, flail * .7); if (back > 0) { way(a.set(0, 1, .62)); held("head", a, a, back); }
      }
    },
    live(t) { const k = smooth(t, slam + .1, 2.95) * (1 - smooth(t, end + .5, end + 1.2)); burnt.show(k > .01); char.cover.value = k; char.heat.value = 1.3 * k; },
    rest() { burnt.show(false); for (const h of hands) h.group.visible = false; }
  };
}
/** Metres per unit of a figure's own mesh. */
function restScale(figure: T.Object3D, height: number) { let tall = 0; const size = V(); figure.traverse(o => { const m = o as T.SkinnedMesh; if (m.isSkinnedMesh) { m.geometry.computeBoundingBox(); m.geometry.boundingBox!.getSize(size); tall = Math.max(tall, size.x, size.y, size.z); } }); return tall ? height / tall : 1; }

const MAKE: Record<Faction, (kit: Kit) => Made> = { garde, schatten, flammen };
export function createUltiEffects(faction: Faction, parent: T.Object3D, by: UltiBody, on: UltiBody, gap: number, double: () => UltiDouble, calm: boolean): UltiEffects {
  const own = owner(), frame = new T.Group(), loose = new T.Group(); frame.name = `Ulti ${faction}`; parent.add(frame, loose);
  const stage: Stage = { own, object: frame, calm, figure: by.group, foe: on.group, sample: () => {}, scene: { cast: 0, hit: 0, end: 0, length: 0, from: 0, to: 0 } }, trunk = V(0, 1.1, gap);
  const made = MAKE[faction]({ stage, own, frame, loose, by, on, gap, calm, double, trunk, side: (role, s) => s * frame.scale.x * (role === "by" ? 1 : -1) < 0 ? "R" : "L" }), lights: T.PointLight[] = []; frame.traverse(o => { if ((o as T.PointLight).isPointLight) lights.push(o as T.PointLight); }); lights.forEach(l => l.removeFromParent());
  const hips = find(on.group, "Hips", "pelvis"), chest = find(on.group, "UpperChest", "spine_03", "Chest"), a = V(), b = V(), goal = V();
  const rest = () => { made.rest?.(); frame.visible = loose.visible = false; }; rest();
  const update = (t: number, dt: number) => { frame.visible = loose.visible = true; for (const p of made.parts) p(t); made.live?.(t, dt); frame.updateMatrixWorld(true); }, waiting = [...made.first];
  return {
    frame, lights,
    place(x, face) { frame.position.set(x, 0, 0); frame.rotation.y = face * Math.PI / 2; frame.scale.x = face; frame.updateMatrixWorld(true); },
    limbs(role, t) { made.limbs?.(role, t); },
    hold(t) {
      place(hips, a).lerp(place(chest, b), .5); const [k, z, y] = made.trunk(t);
      if (k > 0) { frame.localToWorld(goal.set(0, y, z)).sub(a).multiplyScalar(k); on.group.position.add(goal); on.group.updateMatrixWorld(true); place(hips, a).lerp(place(chest, b), .5); }
      frame.worldToLocal(trunk.copy(a));
    },
    update, warm() { const t = waiting.shift(); if (t !== undefined) for (const ahead of [0, .02, .04]) update(t + ahead, .02); /* A trail needs three points. */ return t !== undefined; },
    rest, dispose() { made.rest?.(); frame.removeFromParent(); loose.removeFromParent(); own.dispose(); lights.forEach(l => l.dispose()); }
  };
}

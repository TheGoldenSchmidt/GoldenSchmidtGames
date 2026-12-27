import * as T from "three";
import { find, place } from "./fatality";
import { randomFrom, type Drop } from "./impactEffects";
import { HIDDEN, clamp, lerp, smooth, type Own, type Part } from "./specialParts";

/**
 * What the big fatalities (finishers.ts) share: solid bits that fly, bounce and stay, pools that spread, chains of links,
 * a weapon in the hands that surely lands where it should. Functions of the timeline position like everything else.
 */
const G = 9.81;

/** Solid things thrown from `at` at `t`: they land, hop once and stay. */
export interface Scatter { t: number; at: T.Vector3; box?: number; list: number; shape: T.BufferGeometry; look: T.Material | T.Material[]; speed: number; up: number; along?: T.Vector3; size: number; vary?: number; seed: number; /** Height of the resting middle in sizes. */ lie?: number; /** Turn at rest; default is any. */ flat?: boolean; colors?: readonly number[] }
export function scatter(own: Own, parent: T.Object3D, s: Scatter): Part {
  const random = randomFrom(s.seed), mesh = own.keep(new T.InstancedMesh(s.shape, s.look, s.list)); mesh.castShadow = true; mesh.frustumCulled = false; parent.add(mesh);
  const tint = new T.Color(), way = new T.Vector3(), m = new T.Matrix4(), q = new T.Quaternion(), still = new T.Quaternion(), p = new T.Vector3(), one = new T.Vector3(), e = new T.Euler();
  const all = Array.from({ length: s.list }, (_, i) => {
    const a = random() * Math.PI * 2, h = random() * 2 - 1, r = Math.sqrt(1 - h * h), size = s.size * (1 - (s.vary ?? .5) * random()), low = size * (s.lie ?? .5), box = s.box ?? .1;
    const v = new T.Vector3(Math.cos(a) * r, h * .7, Math.sin(a) * r).multiplyScalar(s.speed * (.4 + .8 * random())); v.y += s.up * (.4 + .9 * random()); if (s.along) v.addScaledVector(s.along, .4 + random());
    const from = s.at.clone().add(way.set((random() - .5) * box, (random() - .5) * box, (random() - .5) * box)); from.y = Math.max(from.y, low);
    const t1 = (v.y + Math.sqrt(v.y * v.y + 2 * G * (from.y - low))) / G, hop = Math.min(1.3, Math.abs(v.y - G * t1) * .26), t2 = 2 * hop / G;
    if (s.colors) mesh.setColorAt(i, tint.setHex(s.colors[i % s.colors.length]));
    return { from, v, size, low, t1, hop, t2, axis: new T.Vector3(random() - .5, random() - .5, random() - .5).normalize(), spin: 7 + 14 * random(), yaw: random() * 6.283, tip: s.flat ? 0 : (random() - .5) * 6 };
  });
  return now => {
    const t = now - s.t; mesh.visible = t >= 0; if (!mesh.visible) return;
    all.forEach((d, i) => {
      const u = Math.min(t, d.t1), k = clamp(t - d.t1, 0, d.t2), along = u + .4 * k; p.copy(d.from); p.x += d.v.x * along; p.z += d.v.z * along; p.y = t < d.t1 ? d.from.y + d.v.y * u - G / 2 * u * u : d.low + d.hop * k - G / 2 * k * k;
      q.setFromAxisAngle(d.axis, d.spin * u); if (t > d.t1) q.slerp(still.setFromEuler(e.set(d.tip, d.yaw, 0, "YXZ")), Math.min(1, k / Math.max(.03, d.t2)));
      mesh.setMatrixAt(i, m.compose(p, q, one.setScalar(d.size)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/** A pool that spreads on the floor from `t` on, over `long` seconds to `size` (m); several times widen it again. */
export function pool(own: Own, parent: T.Object3D, look: T.Material, at: T.Vector3, course: readonly (readonly [t: number, size: number])[], seed: number, height = .007): Part {
  const random = randomFrom(seed), waves = Array.from({ length: 4 }, (_, i) => [2 + i + Math.floor(random() * 2), random() * 6.283, .05 + .07 * random()]);
  const rim = Array.from({ length: 44 }, (_, i) => { const a = i / 44 * Math.PI * 2, r = 1 + waves.reduce((s, [n, o, k]) => s + Math.sin(a * n + o) * k, 0); return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); });
  const mesh = new T.Mesh(own.keep(new T.ShapeGeometry(new T.Shape(rim))), look); mesh.rotation.x = -Math.PI / 2; mesh.position.set(at.x, height, at.z); mesh.receiveShadow = true; parent.add(mesh);
  return t => {
    let size = 0; course.forEach(([from, to], i) => { const next = course[i + 1]?.[0] ?? from + 1.1; size = lerp(size, to, 1 - (1 - clamp((t - from) / Math.max(.05, next - from), 0, 1)) ** 2.4); });
    mesh.visible = size > .004; mesh.scale.set(size, size, 1);
  };
}
/** Wet, dark and shiny. */
export const wet = (own: Own, color: number, glow = 0) => own.keep(new T.MeshStandardMaterial({ color, roughness: .12, metalness: 0, emissive: glow, emissiveIntensity: glow ? .8 : 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));

/** Links along a moving line: `at` gives the place at `s` 0 … 1; every link looks along the line, turned by `twist` against the one before. */
export function links(own: Own, parent: T.Object3D, shape: T.BufferGeometry, look: T.Material | T.Material[], count: number, twist = 0) {
  const mesh = own.keep(new T.InstancedMesh(shape, look, count)); mesh.castShadow = true; mesh.frustumCulled = false; parent.add(mesh);
  const points = Array.from({ length: count + 1 }, () => new T.Vector3()), m = new T.Matrix4(), q = new T.Quaternion(), r = new T.Quaternion(), d = new T.Vector3(), p = new T.Vector3(), s = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  return { mesh, set(at: (s: number, out: T.Vector3) => void, wide: (s: number) => number, long: number | "fit" = "fit") {
    points.forEach((x, i) => at(i / count, x));
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count, w = wide(u); d.copy(points[i + 1]).sub(points[i]); const far = d.length(); if (w <= 0 || far < 1e-6) { mesh.setMatrixAt(i, HIDDEN); continue; }
      q.setFromUnitVectors(up, d.divideScalar(far)).multiply(r.setFromAxisAngle(up, twist * i)); p.copy(points[i]).lerp(points[i + 1], .5);
      mesh.setMatrixAt(i, m.compose(p, q, s.set(w, long === "fit" ? far : long * w, w)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  } };
}

/** Drops that burst out of a place. */
export function splash(random: () => number, t: number, at: T.Vector3, count: number, along: T.Vector3, wide: number, size: number, box = .08): Drop[] {
  return Array.from({ length: Math.round(count) }, () => {
    const a = random() * Math.PI * 2, h = random() * 2 - 1, r = Math.sqrt(1 - h * h), k = .3 + .9 * random();
    return { t: t + .035 * random(), from: at.clone().add(new T.Vector3((random() - .5) * box, (random() - .5) * box, (random() - .5) * box)), v: new T.Vector3(Math.cos(a) * r, h, Math.sin(a) * r).multiplyScalar(wide * k).addScaledVector(along, .35 + .9 * random()), size: size * (.45 + 1.1 * random()) };
  });
}
/** What runs out of a wound that moves: `at` and `along` at every moment, `beat` makes it pulse. */
export function stream(random: () => number, from: number, to: number, count: number, at: (t: number, out: T.Vector3) => void, along: (t: number, out: T.Vector3) => void, wide: number, size: number, beat = 0): Drop[] {
  const spot = new T.Vector3(), way = new T.Vector3();
  return Array.from({ length: Math.round(count) }, (_, i) => {
    const t = lerp(from, to, (i + random()) / count), pulse = beat ? .35 + .65 * Math.max(0, Math.sin((t - from) * beat + 1.2)) : 1; at(t, spot); along(t, way);
    return { t, from: spot.clone(), v: way.clone().multiplyScalar(pulse * (.8 + .4 * random())).add(new T.Vector3((random() - .5) * wide, (random() - .5) * wide, (random() - .5) * wide)), size: size * (.5 + random()) };
  });
}

/** Where bones were during a scene, taken once at 30 pictures a second. */
export function recorder(sample: (t: number) => void, from: number, to: number, points: Record<string, () => T.Vector3>) {
  const n = Math.ceil((to - from) * 30), ways: Record<string, T.Vector3[]> = Object.fromEntries(Object.keys(points).map(k => [k, []]));
  for (let i = 0; i <= n; i++) { sample(from + i / 30); for (const [k, get] of Object.entries(points)) ways[k].push(get().clone()); }
  return (name: string, t: number, out: T.Vector3) => { const f = clamp((t - from) * 30, 0, n), i = Math.min(n - 1, Math.floor(f)); return out.copy(ways[name][i]).lerp(ways[name][i + 1], f - i); };
}
export const bone = (figure: T.Object3D, ...names: string[]) => { const o = find(figure, ...names); return () => place(o, new T.Vector3()); };
/** The grip of a hand: between wrist and knuckles. */
export function palmOf(figure: T.Object3D, side: "L" | "R") {
  const s = side.toLowerCase(), wrist = find(figure, `Hand${side}`, `hand_${s}`), fingers = find(figure, `Fingers${side}`, `middle_01_${s}`), a = new T.Vector3();
  return (out: T.Vector3) => { place(wrist, out); if (fingers) out.lerp(place(fingers, a), .75); return out; };
}

/** Wounds that a blow opens on the skin at `t`: raw patches where a ray from `from` in front of the body meets it, carried by the nearest of `bones`, there until `until`. */
export interface Wound { t: number; at: T.Vector3; size: number; count: number; spread: number }
export function wounds(own: Own, figure: T.Object3D, bones: readonly (T.Object3D | undefined)[], sample: (t: number) => void, list: readonly Wound[], look: T.Material, until: number, seed: number): Part {
  const random = randomFrom(seed), shape = own.keep(new T.IcosahedronGeometry(1, 2)), p = shape.attributes.position, v = new T.Vector3(), ray = new T.Raycaster(), ahead = new T.Vector3(0, 0, 1), made: { t: number; mesh: T.Mesh }[] = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .28 * Math.sin(v.x * 7 + 1) * Math.cos(v.y * 6 + 2); p.setXYZ(i, v.x * k, v.y * k, v.z * .3); } shape.computeVertexNormals();
  const skins: T.Mesh[] = []; figure.traverse(o => { const m = o as T.Mesh; if (m.isMesh && !m.userData.gilding && (Array.isArray(m.material) ? m.material[0] : m.material).side !== T.BackSide) skins.push(m); });
  for (const w of list) {
    sample(w.t - .02); for (const s of skins) (s as T.SkinnedMesh).isSkinnedMesh && (s as T.SkinnedMesh).computeBoundingSphere();
    for (let i = 0; i < w.count; i++) {
      const a = random() * 6.283, r = i ? w.spread * Math.sqrt(random()) : 0, size = w.size * (i ? .3 + .45 * random() : 1);
      ray.set(v.copy(w.at).add(new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, -1)), ahead); const hit = ray.intersectObjects(skins, false)[0]; if (!hit?.face || hit.distance > 1.4) continue;
      const bone = bones.filter(b => b !== undefined).map(b => ({ b, d: place(b, new T.Vector3()).distanceToSquared(hit.point) })).sort((x, y) => x.d - y.d)[0]?.b; if (!bone) continue;
      const mesh = new T.Mesh(shape, look), out = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (out.z > 0) out.negate();
      const world = new T.Matrix4().compose(hit.point, new T.Quaternion().setFromUnitVectors(ahead, out).multiply(new T.Quaternion().setFromAxisAngle(ahead, a)), new T.Vector3(size, size * (.7 + .5 * random()), size));
      mesh.userData.gilding = true; mesh.applyMatrix4(bone.matrixWorld.clone().invert().multiply(world)); bone.add(mesh); made.push({ t: w.t, mesh });
    }
  }
  own.keep({ dispose() { for (const { mesh } of made) mesh.removeFromParent(); } });
  return t => { for (const m of made) m.mesh.visible = t >= m.t && t < until; };
}

/** Course of a weapon in the hands: [ms, pitch, yaw] in degrees, see combat-pilot9-poses.mjs. */
export interface WeaponSpec { from: number; to: number; keys: readonly (readonly number[])[]; /** While both hands hold it (ms). */ both: readonly (readonly number[])[] }
/** Turns `object` (it points along +Y from the grip) in the hands of `figure`; at every blow its head passes through the goal. */
export function heldWeapon(figure: T.Object3D, object: T.Object3D, spec: WeaponSpec, length: number, blows: readonly { t: number; goal: T.Vector3 }[]) {
  const left = palmOf(figure, "L"), right = palmOf(figure, "R"), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), to = new T.Vector3(), side = new T.Vector3(), face = new T.Vector3(), m = new T.Matrix4(), RAD = Math.PI / 180;
  /** Place of the head, with the figure posed for `t`. */
  return (t: number, tip = new T.Vector3()) => {
    const ms = t * 1000, { keys } = spec; let i = 0; while (i + 2 < keys.length && keys[i + 1][0] <= ms) i++;
    const u = clamp((ms - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), 0, 1), pitch = lerp(keys[i][1], keys[i + 1][1], u) * RAD, yaw = lerp(keys[i][2], keys[i + 1][2], u) * RAD;
    const both = Math.max(0, ...spec.both.map(([on, off]) => smooth(ms, on, on + 90) * (1 - smooth(ms, off - 90, off))));
    right(a); left(b); a.lerp(b, .5 * both); d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(figure.quaternion);
    let far = length; for (const blow of blows) { const near = 1 - Math.abs(t - blow.t) / .085; if (near <= 0) continue; const k = near * near * (3 - 2 * near); to.copy(blow.goal).sub(a); far = lerp(far, clamp(to.length(), length * .8, length * 1.25), k); d.lerp(to.normalize(), k).normalize(); }
    // Its face looks the way it is swung: ahead while it points up, down while it points ahead.
    face.set(0, -Math.cos(pitch), Math.sin(pitch)).applyQuaternion(figure.quaternion); face.addScaledVector(d, -face.dot(d)).normalize(); side.crossVectors(d, face);
    object.position.copy(a); object.quaternion.setFromRotationMatrix(m.makeBasis(side, d, face)); object.scale.set(1, far / length, 1); return tip.copy(a).addScaledVector(d, far);
  };
}
/** From the grip to the middle of the head: shadow club, golden hammer (m). */
export const CLUB = .66, HAMMER = .72;

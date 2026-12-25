import * as T from "three";
import { find, place } from "./fatality";
import { cloudTexture, ease, randomFrom, type owner } from "./impactEffects";
import type { SpecialScene } from "./specialScene";

/** Colours and small parts the effects of the special attacks are built from (specialEffects.ts, specialEffectsBase.ts, miliEffects.ts, ultiEffects.ts). Times in seconds of the timeline, lengths in metres. */
export const GOLD = 0xffb52e, GOLD_DEEP = 0xd9860f, GOLD_LIGHT = 0xfff0ae, GOLD_WARM = 0xffd65a, SHADOW = 0x150b26, SHADOW_MID = 0x33204f, VIOLET = 0x9b45ff, VIOLET_LIGHT = 0xdcb0ff;
export const UP = new T.Vector3(0, 1, 0), HIDDEN = new T.Matrix4().makeScale(0, 0, 0), clamp = T.MathUtils.clamp, smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
export type Own = ReturnType<typeof owner>;
/** Draws itself for a time of the timeline; `eye` is where the camera stands (for light that turns to it). */
export type Part = (t: number, eye?: T.Vector3) => void;
/** A second body of the attacker that plays the same scene: `pose` shows it at a time of the timeline. */
export interface Double { group: T.Object3D; pose: (t: number) => void; dispose: () => void }
/** Who plays: the attacker (hands and feet are read from it), its doubles, the opponent if one is shown, and the pose the golden guardian stands in. */
export interface Actors { figure: T.Object3D; double?: () => Double; foe?: T.Object3D; guard?: T.AnimationClip; /** The figure stands in its pose, wherever the fight left it, when the effect moves. */ live?: boolean }
/**
 * What a running fight tells an effect that was laid out for the pilot's scene (liveSpecial.ts). Places in metres along
 * the line of the effect, whose zero is where the attack began.
 */
export interface Fight {
  /** The effect plays; before that it is only being built. */
  on: boolean;
  /** Where the attack is or ends: the shot, the opponent on the chain, the pillar, where the figure comes out again. */
  far: number;
  /** Where it met the opponent, and whether that was more than a block. */
  mark: number; caught: boolean;
  /** Height the attack began at; the moment something first flew. */
  lift: number; flown: number;
  /** Done for every picture before the parts draw. */
  before: ((t: number) => void)[];
  /** A new attack: nothing of the last one counts any more. */
  fresh: (() => void)[];
}
/** Everything one special needs to draw itself; `sample` poses the figures at a time and updates their matrices. */
export interface Stage extends Actors { own: Own; object: T.Group; scene: SpecialScene; sample: (t: number) => void; calm: boolean; fight?: Fight }
/** The part of an effect that stands elsewhere in a fight than in the pilot's scene: `shift` puts its group there. */
export function moved(stage: Stage, shift: (group: T.Group, fight: Fight) => void): Stage {
  const { fight } = stage; if (!fight) return stage;
  const object = new T.Group(); stage.object.add(object); fight.before.push(() => { shift(object, fight); object.updateMatrixWorld(true); });
  return { ...stage, object };
}

// ---- small parts ---------------------------------------------------------------------------------

export const glow = (own: Own, color: number, opacity = 1) => own.keep(new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
export const gold = (own: Own, lit = .32) => own.keep(new T.MeshStandardMaterial({ color: GOLD, roughness: .3, metalness: .42, emissive: GOLD_DEEP, emissiveIntensity: lit }));
/** A round spot of light. */
export function lightTexture() {
  const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = 64, ctx = canvas.getContext("2d")!, fill = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 1], [.25, .8], [.55, .28], [1, 0]]) fill.addColorStop(at, `rgba(255,255,255,${a})`);
  ctx.fillStyle = fill; ctx.fillRect(0, 0, size, size); return new T.CanvasTexture(canvas);
}
/** Slanted wisps that close around a tube; it turns by moving the texture. */
export function swirlTexture(seed: number, wisps = 26) {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256; const ctx = canvas.getContext("2d")!, random = randomFrom(seed);
  ctx.lineCap = "round";
  for (let i = 0; i < wisps; i++) {
    const x = random() * 256, y = random() * 256, long = 70 + 120 * random(), wide = 4 + 16 * random();
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) for (const [w, a] of [[1, .16], [.55, .3], [.22, .75]]) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = wide * w; ctx.beginPath(); ctx.moveTo(x + dx, y + dy);
      ctx.quadraticCurveTo(x + dx + long * .5, y + dy - long * .25, x + dx + long, y + dy - long * .85); ctx.stroke();
    }
  }
  const texture = new T.CanvasTexture(canvas); texture.wrapS = texture.wrapT = T.RepeatWrapping; return texture;
}

/** Light that is strong at the ground and fades upwards, in stripes. */
export function beamTexture() {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 128; const ctx = canvas.getContext("2d")!, random = randomFrom(12);
  for (let i = 0; i < 46; i++) { const x = random() * 256, w = 2 + 12 * random(), high = 128 * (.35 + .65 * random()), fill = ctx.createLinearGradient(0, 128, 0, 128 - high); fill.addColorStop(0, "rgba(255,255,255,.75)"); fill.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = fill; ctx.fillRect(x, 128 - high, w, high); }
  return new T.CanvasTexture(canvas);
}

/** Soft clouds that swell away from `at`. */
export interface Smoke { t: number; at: T.Vector3; color: number; count: number; size: number; out: number; up: number; life: number; tall?: number; opacity?: number; seed: number }
export function smoke({ own, object, calm }: Stage, s: Smoke): Part {
  const random = randomFrom(s.seed), map = own.keep(cloudTexture()), count = calm ? Math.ceil(s.count / 3) : s.count;
  const list = Array.from({ length: count }, (_, i) => {
    const look = own.keep(new T.SpriteMaterial({ map, color: new T.Color(s.color).multiplyScalar(.75 + .6 * random()), transparent: true, depthWrite: false, rotation: random() * 6, toneMapped: false })), sprite = new T.Sprite(look), a = (i + random()) / count * Math.PI * 2;
    object.add(sprite);
    return { sprite, look, from: new T.Vector3(s.at.x + Math.cos(a) * s.size * .3, s.at.y + (s.tall ?? 0) * (random() - .5), s.at.z + Math.sin(a) * s.size * .3), way: new T.Vector3(Math.cos(a) * s.out * (.5 + random()), s.up * (.3 + random()), Math.sin(a) * s.out * (.5 + random())), size: s.size * (.7 + .6 * random()), turn: (random() - .5) * 3, life: s.life * (.65 + .5 * random()), rest: look.rotation };
  });
  return now => {
    for (const p of list) {
      const u = (now - s.t) / p.life; p.sprite.visible = u >= 0 && u < 1; if (!p.sprite.visible) continue;
      const e = calm ? .5 : ease(u); p.sprite.position.copy(p.from).addScaledVector(p.way, e); p.sprite.scale.setScalar(p.size * (.5 + 1.0 * e));
      p.look.rotation = p.rest + p.turn * e; p.look.opacity = (s.opacity ?? .85) * Math.min(1, u * 14) * (1 - u) ** 1.3;
    }
  };
}

/** A flash of light at one place, which may still move. */
export function flash({ own, object, calm }: Pick<Stage, "own" | "object" | "calm">, t: number, at: T.Vector3, color: number, size: number, life = .16): Part {
  const map = own.keep(lightTexture()), make = (c: number, k: number) => { const look = own.keep(new T.SpriteMaterial({ map, color: c, transparent: true, depthWrite: false, toneMapped: false })), s = new T.Sprite(look); s.position.copy(at); object.add(s); return { s, look, k }; };
  const both = [make(color, 1), make(0xffffff, .5)];
  return now => { const u = (now - t) / life; for (const { s, look, k } of both) { s.visible = !calm && u >= 0 && u < 1; if (s.visible) { s.position.copy(at); s.scale.setScalar(size * k * (.6 + .8 * ease(u * 1.5))); look.opacity = (1 - u) ** 1.2; } } };
}

/** Splinters, sparks or coins thrown from `at`: they fly, fall and burn out. `late`: so much later leaves this one. */
export interface Bits { t: number; late?: (i: number) => number; at: T.Vector3 | ((i: number) => T.Vector3); count: number; speed: number; up: number; life: number; size: number; along?: T.Vector3; heavy?: number; shape?: T.BufferGeometry; look: T.Material; long?: number; seed: number }
export function bits({ own, object, calm, fight }: Pick<Stage, "own" | "object" | "calm" | "fight">, b: Bits): Part {
  if (calm) return () => {};
  const random = randomFrom(b.seed), mesh = own.keep(new T.InstancedMesh(b.shape ?? own.keep(new T.OctahedronGeometry(1, 0)), b.look, b.count)); mesh.frustumCulled = false; object.add(mesh);
  const last = b.late?.(b.count - 1) ?? 0, list = Array.from({ length: b.count }, (_, i) => {
    const a = random() * Math.PI * 2, h = random() * 2 - 1, r = Math.sqrt(1 - h * h), v = new T.Vector3(Math.cos(a) * r, h, Math.sin(a) * r).multiplyScalar(b.speed * (.35 + .9 * random())); v.y += b.up * (.4 + .8 * random());
    if (b.along) v.addScaledVector(b.along, .5 + random());
    return { late: b.late?.(i) ?? 0, from: typeof b.at === "function" ? b.at(i) : b.at.clone(), v, life: b.life * (.55 + .6 * random()), size: b.size * (.5 + .9 * random()), axis: new T.Vector3(random() - .5, random() - .5, random() - .5).normalize(), spin: 8 + 14 * random() };
  });
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), v = new T.Vector3(), s = new T.Vector3(), g = 9.81 * (b.heavy ?? .6);
  return now => {
    const since = now - b.t; mesh.visible = since >= 0 && since < last + b.life * 1.2; if (!mesh.visible) return;
    list.forEach((d, i) => {
      const t = since - d.late, u = t / d.life; if (u < 0 || u >= 1 || b.late && fight && b.t + d.late < fight.flown) { mesh.setMatrixAt(i, HIDDEN); return; }
      p.copy(d.from).addScaledVector(d.v, t * (1 - .35 * u)); p.y -= g / 2 * t * t; const k = d.size * (1 - u ** 3);
      if (p.y < k) p.y = k;
      if (b.long) { v.copy(d.v); v.y -= g * t; q.setFromUnitVectors(UP, v.normalize()); s.set(k * .5, k * b.long * (1 - .6 * u), k * .5); } else { q.setFromAxisAngle(d.axis, d.spin * t); s.setScalar(k); }
      mesh.setMatrixAt(i, m.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/** A ring of light that runs over the floor. */
export function shock({ own, object, calm }: Stage, t: number, z: number, size: number, color: number, life = .32): Part {
  const look = glow(own, color), ring = new T.Mesh(own.keep(new T.RingGeometry(.84, 1, 56)), look); ring.rotation.x = -Math.PI / 2; ring.position.set(0, .024, z); object.add(ring);
  return now => { const u = (now - t) / life; ring.visible = !calm && u >= 0 && u < 1; if (ring.visible) { ring.scale.setScalar(size * (.25 + .85 * ease(u))); look.opacity = .9 * (1 - u); } };
}

/** A tube through moving points: `set` places it anew, with the radius and the strength along the way. */
export function tube(own: Own, parent: T.Object3D, color: number, rows: number, sides = 8) {
  const shape = own.keep(new T.BufferGeometry()), position = new T.BufferAttribute(new Float32Array(rows * sides * 3), 3), shade = new T.BufferAttribute(new Float32Array(rows * sides * 4), 4), index: number[] = [], c = new T.Color(color);
  for (let r = 0; r + 1 < rows; r++) for (let k = 0; k < sides; k++) { const a = r * sides + k, b = r * sides + (k + 1) % sides; index.push(a, a + sides, b, b, a + sides, b + sides); }
  shape.setAttribute("position", position); shape.setAttribute("color", shade); shape.setIndex(index);
  const mesh = new T.Mesh(shape, own.keep(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); mesh.frustumCulled = false; parent.add(mesh);
  const points = Array.from({ length: rows }, () => new T.Vector3()), along = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), out = new T.Vector3();
  return {
    mesh,
    set(point: (s: number, out: T.Vector3) => void, radius: (s: number) => number, strength: (s: number) => number) {
      points.forEach((p, i) => point(i / (rows - 1), p));
      points.forEach((p, i) => {
        along.copy(points[Math.min(rows - 1, i + 1)]).sub(points[Math.max(0, i - 1)]); if (along.lengthSq() < 1e-10) along.set(0, 0, 1); along.normalize();
        u.set(1, 0, 0).addScaledVector(along, -along.x).normalize(); v.crossVectors(along, u);
        const s = i / (rows - 1), r = radius(s), a = strength(s);
        for (let k = 0; k < sides; k++) { const w = k / sides * Math.PI * 2, n = i * sides + k; out.copy(p).addScaledVector(u, Math.cos(w) * r).addScaledVector(v, Math.sin(w) * r); position.setXYZ(n, out.x, out.y, out.z); shade.setXYZW(n, c.r, c.g, c.b, a); }
      });
      position.needsUpdate = shade.needsUpdate = true;
    }
  };
}

export const hand = (figure: T.Object3D, side: "L" | "R") => find(figure, `Hand${side}`, `hand_${side.toLowerCase()}`), foot = (figure: T.Object3D, side: "L" | "R") => find(figure, `Foot${side}`, `foot_${side.toLowerCase()}`);
/** Way of a bone between two times: sampled once, or in a fight as the figure really went. */
export function wayOf(stage: Stage, bone: T.Object3D | undefined, from: number, to: number, steps = 40) {
  if (stage.fight) return follow(stage, stage.fight, bone);
  const way = Array.from({ length: steps + 1 }, (_, i) => { stage.sample(from + (to - from) * i / steps); return place(bone, new T.Vector3()).clone(); });
  return (t: number, out: T.Vector3) => { const f = clamp((t - from) / (to - from), 0, 1) * steps, i = Math.min(steps - 1, Math.floor(f)); return out.copy(way[i]).lerp(way[i + 1], f - i); };
}
/** Remembers picture by picture where a bone was in the arena. While the effect is still being built, the figure is posed instead. */
function follow({ object, sample }: Stage, fight: Fight, bone: T.Object3D | undefined) {
  const past = Array.from({ length: 64 }, () => ({ t: 0, at: new T.Vector3() })); let count = 0;
  fight.fresh.push(() => { count = 0; });
  fight.before.push(t => {
    if (count && t <= past[count - 1].t) return;
    if (count === past.length) { past.push(...past.splice(0, 16)); count -= 16; }
    past[count].t = t; place(bone, past[count++].at);
  });
  return (t: number, out: T.Vector3) => {
    if (!fight.on || !count) { sample(t); return place(bone, out); }
    let i = count - 1; while (i > 0 && past[i - 1].t > t) i--;
    const b = past[i], a = past[Math.max(0, i - 1)]; out.copy(b.at); if (i && t < b.t) out.copy(a.at).lerp(b.at, (t - a.t) / (b.t - a.t));
    return object.worldToLocal(out);
  };
}
export const chest = (scene: SpecialScene, t: number, out: T.Vector3) => { const [z, y] = scene.foe?.way(t) ?? [0, 0]; return out.set(0, 1.16 + y, (scene.foe?.at ?? 1) + z); };

/** Outline of a sickle blade: thick in the middle, two points. */
function crescent(r: number, thick: number) {
  const shape = new T.Shape(), a0 = 1.55, a1 = -2.05, n = 26;
  for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  for (let i = n; i >= 0; i--) { const s = i / n, a = lerp(a0, a1, s), k = r - thick * Math.sin(Math.PI * s) ** .75; shape.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
  return shape;
}
export const darkSteel = (own: Own) => own.keep(new T.MeshStandardMaterial({ color: 0x2a2140, roughness: .28, metalness: .5, emissive: 0x3b1470, emissiveIntensity: .35 }));
/** Blade of the Schattenklan: a dark crescent with a violet edge. */
export function blade(own: Own, steel: T.Material) {
  const group = new T.Group(), body = new T.Mesh(own.keep(new T.ExtrudeGeometry(crescent(.215, .095), { depth: .022, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1 })), steel); body.position.z = -.011; body.castShadow = true;
  const edge = new T.Mesh(own.keep(new T.ExtrudeGeometry(crescent(.236, .050), { depth: .010, bevelEnabled: false })), glow(own, VIOLET)); edge.position.z = -.005;
  group.add(edge, body); return group;
}

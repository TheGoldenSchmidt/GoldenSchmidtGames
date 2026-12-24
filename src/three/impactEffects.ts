import * as T from "three";

/**
 * Effects of the pilot's special attack and fatality: craters with flying stone, dust and a shock ring, drops that
 * fall and stay as spots, a comet tail behind the fists. Everything is a function of the timeline position, so
 * scrubbing back and slow motion show the same picture. Decoration only: hits, timing and reach live in the clips.
 */
const GRAVITY = 9.81;
/** Repeatable pseudo random numbers per effect. */
export function randomFrom(seed: number) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ s >>> 15, s | 1); s ^= s + Math.imul(s ^ s >>> 7, s | 61); return ((s ^ s >>> 14) >>> 0) / 4294967296; }; }
export const ease = (u: number) => 1 - (1 - T.MathUtils.clamp(u, 0, 1)) ** 3;
const HIDDEN = new T.Matrix4().makeScale(0, 0, 0);

/** `eye`: place of the camera, for what turns to it. */
export interface Effect { object: T.Object3D; update(t: number, eye?: T.Vector3): void; dispose(): void }

/** Collects what an effect has to free. */
export function owner() {
  const things: { dispose(): void }[] = [];
  return { keep<X extends { dispose(): void }>(x: X) { things.push(x); return x; }, dispose() { for (const x of things) x.dispose(); } };
}

/** Where the ground breaks at `t` (s): `size` is the radius of the broken ground in metres. `hole` leaves the middle dark and open for a body, `lava` lets the cracks glow until they have cooled down. */
export interface CraterAt { t: number; x: number; z: number; size: number; hole?: boolean; lava?: boolean; /** Stone all through, no grass on it. */ bare?: boolean }

export function crater(at: CraterAt, seed: number, calm: boolean): Effect {
  const own = owner(), random = randomFrom(seed), object = new T.Group(); object.position.set(at.x, 0, at.z);
  const dark = own.keep(new T.MeshStandardMaterial({ color: 0x2b2019, roughness: 1 })), stone = own.keep(new T.MeshStandardMaterial({ color: 0x8b7a66, roughness: .95, flatShading: true }));
  const grass = own.keep(new T.MeshStandardMaterial({ color: at.bare ? 0x6b5c55 : 0x4f9a40, roughness: .9, flatShading: true }));
  // Cracks: jagged wedges around a ragged middle.
  const outline: T.Vector2[] = [], arms = 9;
  for (let i = 0; i < arms; i++) {
    const a = (i + .3 * random()) / arms * Math.PI * 2, reach = at.size * (1.25 + .9 * random()), wide = .16 + .08 * random(), low = at.size * (.42 + .12 * random());
    const point = (angle: number, r: number) => outline.push(new T.Vector2(Math.cos(angle) * r, Math.sin(angle) * r));
    point(a - wide, low); point(a - wide * .32, reach * .55); point(a + .1 * (random() - .5), reach); point(a + wide * .30, reach * .5); point(a + wide * 1.1, low);
  }
  const cracks = new T.Mesh(own.keep(new T.ShapeGeometry(new T.Shape(outline))), dark); cracks.rotation.x = -Math.PI / 2; cracks.position.y = .006; cracks.receiveShadow = true;
  object.add(cracks);
  const melt = at.lava ? own.keep(new T.MeshBasicMaterial({ color: 0xff6a10, transparent: true, depthWrite: false, toneMapped: false })) : undefined, hot = melt && new T.Mesh(cracks.geometry, melt);
  if (hot) { hot.rotation.x = -Math.PI / 2; hot.position.y = .009; object.add(hot); }
  // Slabs of ground pushed up around the middle.
  const slabs: { mesh: T.Mesh; rise: number; delay: number }[] = [], count = at.hole ? 9 : 11;
  for (let i = 0; i < count; i++) {
    const a = (i + .35 * random()) / count * Math.PI * 2, r = at.size * (at.hole ? .62 : .78) * (.9 + .25 * random()), w = at.size * (.38 + .2 * random()), h = at.size * (.10 + .08 * random());
    const shape = own.keep(new T.CylinderGeometry(w * .52, w * .62, h, 5, 1)), mesh = new T.Mesh(shape, [stone, grass, stone]);
    mesh.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); mesh.scale.set(1, 1, .72); mesh.castShadow = mesh.receiveShadow = true;
    mesh.rotation.set(0, 0, 0); mesh.rotateY(-a); mesh.rotateZ(.32 + .34 * random()); mesh.rotateY(random() * 6);
    object.add(mesh); slabs.push({ mesh, rise: h * (.1 + .35 * random()), delay: .015 * random() });
  }
  // Stones on their way: up, out and down again; they stay where they fall.
  const n = calm ? 0 : Math.round(26 * Math.min(1.4, at.size / .4)), bits = new T.InstancedMesh(own.keep(new T.DodecahedronGeometry(1, 0)), stone, Math.max(1, n)); bits.castShadow = true; bits.frustumCulled = false; bits.count = n; object.add(bits); own.keep(bits);
  const stones = Array.from({ length: n }, () => { const a = random() * Math.PI * 2, out = .5 + 1.7 * random(); return { v: new T.Vector3(Math.cos(a) * out, 1.4 + 2.9 * random(), Math.sin(a) * out), at: new T.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(at.size * .4), size: .010 + .026 * random() ** 2, turn: new T.Vector3(random() - .5, random() - .5, random() - .5).normalize(), spin: 6 + 14 * random() }; });
  // Dust: soft puffs that swell outwards and thin out.
  const puffs = calm ? 6 : 18, soft = own.keep(cloudTexture());
  const drift = Array.from({ length: puffs }, (_, i) => {
    const look = own.keep(new T.SpriteMaterial({ map: soft, color: new T.Color(0xc9b48f).multiplyScalar(.85 + .3 * random()), transparent: true, depthWrite: false, rotation: random() * 6 }));
    const sprite = new T.Sprite(look); object.add(sprite);
    return { sprite, look, a: (i + random()) / puffs * Math.PI * 2, r: at.size * (.5 + .3 * random()), far: at.size * (.9 + 1.1 * random()), size: at.size * (.65 + .55 * random()), up: .06 + .20 * random(), life: .65 + .55 * random() };
  });
  const ringLook = own.keep(new T.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, depthWrite: false, side: T.DoubleSide })), ring = new T.Mesh(own.keep(new T.RingGeometry(.86, 1, 48)), ringLook);
  ring.rotation.x = -Math.PI / 2; ring.position.y = .02; object.add(ring);
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
  return {
    object,
    update(now) {
      const t = now - at.t; object.visible = t >= 0; if (t < 0) return;
      const open = calm ? 1 : ease(t / .09);
      cracks.scale.setScalar(Math.max(.01, open));
      if (hot && melt) { const cool = Math.max(0, 1 - t / 1.7); hot.visible = cool > 0; hot.scale.setScalar(Math.max(.01, open * (.62 + .24 * cool))); melt.color.setRGB(1, .08 + .55 * cool * cool, .01 + .16 * cool ** 3); melt.opacity = Math.min(1, cool * 1.6); }
      for (const slab of slabs) { const u = calm ? 1 : ease((t - slab.delay) / .10); slab.mesh.position.y = slab.rise * u + (calm ? 0 : .10 * at.size * Math.sin(Math.min(1, Math.max(0, t - slab.delay) / .22) * Math.PI)) - .03 * (1 - u); slab.mesh.scale.set(Math.max(.01, u), Math.max(.01, u), Math.max(.01, .72 * u)); }
      stones.forEach((b, i) => {
        const land = (b.v.y + Math.sqrt(b.v.y ** 2 + 2 * GRAVITY * .02)) / GRAVITY, k = Math.min(t, land);
        p.copy(b.at).addScaledVector(b.v, k); p.y = Math.max(b.size * .5, b.v.y * k - GRAVITY / 2 * k * k);
        bits.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(b.turn, b.spin * k), s.setScalar(b.size)));
      });
      if (n) bits.instanceMatrix.needsUpdate = true;
      for (const d of drift) {
        const u = t / d.life; d.sprite.visible = u < 1; if (u >= 1) continue;
        const e = ease(u), way = d.r + d.far * e;
        d.sprite.position.set(Math.cos(d.a) * way, .05 + d.up * e, Math.sin(d.a) * way);
        d.sprite.scale.setScalar(d.size * (.45 + 1.15 * e)); d.look.opacity = .6 * (1 - u) ** 1.4;
      }
      const w = t / .34; ring.visible = !calm && w < 1; if (ring.visible) { ring.scale.setScalar(at.size * (.6 + 2.6 * ease(w))); ringLook.opacity = .75 * (1 - w); }
    },
    dispose() { object.removeFromParent(); own.dispose(); }
  };
}

/** A soft round cloud, drawn once per effect. */
export function cloudTexture() {
  const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = 64, ctx = canvas.getContext("2d")!, random = randomFrom(3);
  for (let i = 0; i < 9; i++) {
    const a = i * .7, d = i ? 11 * random() + 4 : 0, x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d, r = i ? 9 + 6 * random() : 20;
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r); fill.addColorStop(0, "rgba(255,255,255,.55)"); fill.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fill; ctx.fillRect(0, 0, size, size);
  }
  const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace; return texture;
}

/** A drop: leaves `from` at `t` with `v`, falls, and stays as a spot where it lands. */
export interface Drop { t: number; from: T.Vector3; v: T.Vector3; size: number }
/** What runs in a figure: red for people, molten gold, oil or slime for the others. */
export interface Fluid { color: number; glow?: number }

export function drops(list: Drop[], fluid: Fluid, floor = 0): Effect {
  const own = owner(), look = own.keep(new T.MeshStandardMaterial({ color: fluid.color, roughness: .22, metalness: 0, emissive: fluid.glow ?? 0, emissiveIntensity: fluid.glow ? 1.1 : 0 }));
  const mesh = new T.InstancedMesh(own.keep(new T.SphereGeometry(1, 8, 6)), look, Math.max(1, list.length)); mesh.count = list.length; mesh.frustumCulled = false; mesh.castShadow = true; own.keep(mesh);
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), v = new T.Vector3(), s = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const land = list.map(d => (d.v.y + Math.sqrt(d.v.y ** 2 + 2 * GRAVITY * Math.max(0, d.from.y - floor))) / GRAVITY);
  return {
    object: mesh,
    update(now) {
      list.forEach((d, i) => {
        const t = now - d.t; if (t < 0) { mesh.setMatrixAt(i, HIDDEN); return; }
        const k = Math.min(t, land[i]); p.copy(d.from).addScaledVector(d.v, k); p.y -= GRAVITY / 2 * k * k;
        if (t < land[i]) {
          // Drawn out along the flight.
          v.copy(d.v); v.y -= GRAVITY * k; const pace = v.length(); q.setFromUnitVectors(up, v.divideScalar(pace || 1));
          const long = 1 + Math.min(1.7, pace * .28); s.set(d.size / Math.sqrt(long), d.size * long, d.size / Math.sqrt(long));
        } else { const u = ease((t - land[i]) / .12); p.y = floor + .008 + i * 1e-5; q.identity(); s.set(d.size * (1 + 1.1 * u), .002, d.size * (1 + .9 * u)); }
        mesh.setMatrixAt(i, m.compose(p, q, s));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); own.dispose(); }
  };
}

/** Fire behind a moving point: `path` gives its place at a time; it burns from `from` to `to` (s). `colors`: outside and core; `reach`: how far back it shines (s). */
export function comet(path: (t: number, out: T.Vector3) => void, from: number, to: number, size: number, colors: readonly [number, number] = [0xff6a0c, 0xffd45c], reach = .075): Effect {
  const own = owner(), object = new T.Group(), rows = 34, sides = 12, fade = .09;
  // Two nested tubes along the way, thick and bright at the point, thin and clear at the end.
  const index: number[] = [];
  for (let r = 0; r + 1 < rows; r++) for (let k = 0; k < sides; k++) { const a = r * sides + k, b = r * sides + (k + 1) % sides; index.push(a, a + sides, b, b, a + sides, b + sides); }
  const layers = [{ color: new T.Color(colors[0]), width: 1 }, { color: new T.Color(colors[1]), width: .5 }].map(l => {
    const g = own.keep(new T.BufferGeometry()); g.setAttribute("position", new T.BufferAttribute(new Float32Array(rows * sides * 3), 3)); g.setAttribute("color", new T.BufferAttribute(new Float32Array(rows * sides * 4), 4)); g.setIndex(index);
    const mesh = new T.Mesh(g, own.keep(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))); mesh.frustumCulled = false; object.add(mesh);
    return { ...l, position: g.attributes.position as T.BufferAttribute, shade: g.attributes.color as T.BufferAttribute };
  });
  const points = Array.from({ length: rows }, () => new T.Vector3()), along = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), out = new T.Vector3();
  return {
    object,
    update(now) {
      object.visible = now > from && now < to + fade;
      if (!object.visible) return;
      const tip = Math.min(to, now), tail = Math.max(from, now - reach), out1 = 1 - Math.max(0, now - to) / fade;
      points.forEach((p, i) => path(tip - (tip - Math.min(tip, tail)) * i / (rows - 1), p));
      points.forEach((p, i) => {
        along.copy(points[Math.max(0, i - 1)]).sub(points[Math.min(rows - 1, i + 1)]); if (along.lengthSq() < 1e-10) along.set(0, -1, 0); along.normalize();
        u.set(1, 0, 0).addScaledVector(along, -along.x).normalize(); v.crossVectors(along, u);
        const s = i / (rows - 1), flicker = 1 + .14 * Math.sin(i * .8 + now * 60), round = Math.min(1, Math.sqrt(Math.max(0, i) / 3));
        for (const l of layers) for (let k = 0; k < sides; k++) {
          const a = k / sides * Math.PI * 2, r = size * l.width * (1 - s) ** .8 * round * flicker * (.5 + .5 * out1);
          out.copy(p).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
          const n = i * sides + k, light = Math.min(1, 1.5 * (1 - s) ** 1.1) * out1 * .95;
          l.position.setXYZ(n, out.x, out.y, out.z); l.shade.setXYZW(n, l.color.r, l.color.g, l.color.b, light);
        }
      });
      for (const l of layers) { l.position.needsUpdate = true; l.shade.needsUpdate = true; }
    },
    dispose() { object.removeFromParent(); own.dispose(); }
  };
}

import * as T from "three";
import { bits, glow, type Own, type Part, type Stage } from "./specialParts";
import { find, place } from "./fatality";
import { ease, randomFrom } from "./impactEffects";

/**
 * Fire, gas and smoke made of soft tongues that noise eats away: one draw call per kind, every puff a function of the
 * timeline position (as in impactEffects.ts), so scrubbing back shows the same flames.
 */

/** Colours from the cold rim to the hot core. */
export const FIRE = [0x3a0a04, 0xc42606, 0xff650a, 0xffb52a, 0xfff2c0], GAS = [0x23420d, 0x417a16, 0x78b020, 0xb4da3e, 0xeaf79c], SOOT = [0x100d0b, 0x241f1b, 0x3f3832, 0x5f564e, 0x857b71], KISS = [0x56061f, 0xd01342, 0xff4a62, 0xff9f5a, 0xfff0d2];

/** One tongue: born at `t` in `at`, flies with `v` and comes to rest at the end of its `life`, `rise` lifts it on the way (m). */
export interface Puff {
  t: number; life: number; at: T.Vector3; v: T.Vector3; size: number; rise?: number;
  /** Size at the end against the start (default 1.5) and length along its flight (default 1, round). */
  grow?: number; long?: number;
  /** 0 dull … 1 white hot (default .8). */
  heat?: number;
  /** Rides on this point; `at` then counts from there. */
  on?: (t: number, out: T.Vector3) => T.Vector3;
  /** Stays where it came to rest until this time (s) and only then fades. */
  until?: number;
}
export interface PuffLook { ramp: readonly number[]; /** 1 a flame with a tip, 0 a round cloud. */ tip: number; opacity?: number; /** How much it covers what is behind it: less than 1 shines. */ cover?: number; /** Nearer to the camera, below 0 behind the figure (m). */ push?: number }
export const FLAME: PuffLook = { ramp: FIRE, tip: 1, cover: .82 }, BEHIND: PuffLook = { ...FLAME, push: -.45 }, CLOUD: PuffLook = { ramp: GAS, tip: 0, opacity: .8, cover: 1 }, SMOKE: PuffLook = { ramp: SOOT, tip: 0, opacity: .55, cover: 1 };

let grain: Uint8Array<ArrayBuffer> | undefined;
/** Soft noise that repeats at its edges, 0 … 1. */
export function noiseTexture(size = 128) {
  const texture = new T.DataTexture(grain ??= noise(size), size, size); texture.wrapS = texture.wrapT = T.RepeatWrapping; texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}
function noise(size: number) {
  const random = randomFrom(41), out = new Float32Array(size * size);
  for (const [cells, weight] of [[4, .5], [8, .27], [16, .15], [32, .08]]) {
    const grid = Array.from({ length: cells * cells }, random), at = (x: number, y: number) => grid[(y % cells) * cells + x % cells], smooth = (u: number) => u * u * (3 - 2 * u);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * cells, fy = y / size * cells, ix = Math.floor(fx), iy = Math.floor(fy), u = smooth(fx - ix), v = smooth(fy - iy);
      out[y * size + x] += weight * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v);
    }
  }
  const low = Math.min(...out), span = Math.max(...out) - low, bytes = new Uint8Array(size * size * 4);
  out.forEach((n, i) => { bytes.fill(Math.round((n - low) / span * 255), i * 4, i * 4 + 4); });
  return bytes;
}

const VERTEX = `
attribute vec4 aPlace; attribute vec4 aLook; attribute vec3 aWay;
varying vec2 vAt; varying vec4 vLook; varying float vHigh; uniform float uPush;
void main() {
  vAt = position.xy; vLook = aLook;
  vec4 mv = viewMatrix * modelMatrix * vec4(aPlace.xyz, 1.);
  vec2 way = (viewMatrix * modelMatrix * vec4(aWay, 0.)).xy; float seen = length(way);
  vec2 up = seen > .001 ? way / seen : vec2(0., 1.);
  mv.xy += (vec2(up.y, -up.x) * position.x + up * position.y * mix(1., aLook.z, min(1., seen))) * aPlace.w;
  mv.z += aPlace.w * .3 + uPush;
  // Height above the ground, so that no puff is cut off by it.
  vHigh = cameraPosition.y + dot(viewMatrix[1].xyz, mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FRAGMENT = `
uniform sampler2D uNoise; uniform vec3 uRamp[5]; uniform float uTip; uniform float uOpacity; uniform float uCover; uniform float uFlow;
varying vec2 vAt; varying vec4 vLook; varying float vHigh;
vec3 ramp(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], min(h, 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
void main() {
  float age = vLook.x, seed = vLook.y;
  if (age < 0. || age >= 1.) discard;
  vec2 from = vec2(fract(seed * 7.13), fract(seed * 3.71)), q = vAt * .21 + from;
  float n = texture2D(uNoise, q + vec2(0., -age * .30 * uTip - uFlow * .03)).r * .6 + texture2D(uNoise, q * 2.4 + vec2(uFlow * .02, -age * .7 * uTip)).r * .4;
  float body = 1. - length(vec2(vAt.x * (1. + uTip * (vAt.y * .6 + .22)), vAt.y + uTip * .10));
  float d = body * 1.15 + (n - .5) * 1.5 - age * age * 1.15;
  float a = smoothstep(.02, mix(.55, .26, uTip), d) * smoothstep(0., .22, body) * smoothstep(0., .10, age) * smoothstep(0., .07, vHigh);
  if (a < .004) discard;
  float heat = mix(.42 + vAt.y * .22 + (n - .5) * 1.5 + d * .12, d * 1.35 * vLook.w * (1.25 - age), uTip);
  gl_FragColor = vec4(ramp(heat), a * uOpacity);
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= uCover;
}`;

/** Draws a list of puffs. With `loop` (s) the list repeats. */
export function puffs({ own, object, calm }: Pick<Stage, "own" | "object" | "calm">, all: Puff[], look: PuffLook, loop?: number): Part {
  // Reduced motion keeps the fire and thins it out.
  const list = calm ? all.filter((_, i) => i % 2 === 0) : all, n = list.length;
  if (!n) return () => {};
  const shape = own.keep(new T.InstancedBufferGeometry()); shape.setAttribute("position", new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); shape.setIndex([0, 1, 2, 0, 2, 3]); shape.instanceCount = n;
  const spot = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), state = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), way = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  for (const a of [spot, state, way]) a.setUsage(T.DynamicDrawUsage);
  shape.setAttribute("aPlace", spot); shape.setAttribute("aLook", state); shape.setAttribute("aWay", way);
  const uniforms = { uNoise: { value: own.keep(noiseTexture()) }, uRamp: { value: look.ramp.map(c => new T.Color(c)) }, uTip: { value: look.tip }, uOpacity: { value: look.opacity ?? 1 }, uCover: { value: look.cover ?? 1 }, uFlow: { value: 0 }, uPush: { value: look.push ?? 0 } };
  const paint = own.keep(new T.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, /* Seen in mirrored scenes too. */ side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }));
  const mesh = new T.Mesh(shape, paint); mesh.frustumCulled = false; mesh.renderOrder = look.tip ? 3 : 2; object.add(mesh);
  const random = randomFrom(n * 31 + 7), seeds = list.map(random), p = new T.Vector3(), dir = new T.Vector3();
  return now => {
    uniforms.uFlow.value = now; let any = false;
    list.forEach((f, i) => {
      let t = now - f.t; if (loop) t = ((t % loop) + loop) % loop;
      const move = Math.min(1, t / f.life), rest = .3, held = f.until !== undefined;
      // A held puff swells, waits and fades when its time has come.
      const age = t < 0 ? -1 : !held ? t / f.life : now < f.until! ? .06 + (rest - .06) * move : rest + (1 - rest) * (now - f.until!) / .3;
      if (age < 0 || age >= 1) { state.setX(i, -1); spot.setW(i, 0); return; }
      any = true;
      const k = f.life * (move - move * move / 2); if (f.on) f.on(now, p).add(f.at); else p.copy(f.at); p.addScaledVector(f.v, k); p.y += (f.rise ?? 0) * move * move;
      if (held && move >= .5) { const w = (move - .5) * 2; p.x += Math.sin(now * 1.7 + i) * .03 * w; p.y += Math.sin(now * 1.3 + i * 2.1) * .03 * w; }
      dir.copy(f.v).multiplyScalar(1 - move); dir.y += (f.rise ?? 0) * 2 * move / f.life + .02;
      const pace = dir.length(); dir.divideScalar(pace || 1); if (!look.tip) dir.set(0, 1, 0);
      spot.setXYZW(i, p.x, p.y, p.z, f.size * (.6 + ((f.grow ?? 1.5) - .6) * ease(move))); state.setXYZW(i, age, seeds[i], 1 + ((f.long ?? 1) - 1) * Math.min(1, pace / 2), f.heat ?? .8); way.setXYZ(i, dir.x, dir.y, dir.z);
    });
    mesh.visible = any; if (any) spot.needsUpdate = state.needsUpdate = way.needsUpdate = true;
  };
}

/** Light of a fire on everything around it: strength (1 a good blaze) and place over time. */
export function blaze({ own, object, calm }: Pick<Stage, "own" | "object" | "calm">, color: number, at: (t: number, out: T.Vector3) => number): Part {
  const light = own.keep(new T.PointLight(color, 0, 5, 1.6)); object.add(light);
  // A little beside the flame, so that it lights the body and does not bleach the spot next to it.
  return t => { const strong = Math.max(0, at(t, light.position)); light.position.x -= .5; light.intensity = 3.6 * strong * (calm ? .7 : 1 + .16 * Math.sin(t * 47) + .1 * Math.sin(t * 71 + 1)); };
}

/** Where points of the figures are over a stretch of the timeline, sampled once. */
export function tape<K extends string>(sample: (t: number) => void, points: Record<K, (out: T.Vector3) => void>, from: number, to: number, fps = 48) {
  const names = Object.keys(points) as K[], n = Math.max(1, Math.ceil((to - from) * fps)), out = new T.Vector3(), rows = {} as Record<K, T.Vector3[]>;
  for (const k of names) rows[k] = [];
  for (let i = 0; i <= n; i++) { sample(from + (to - from) * i / n); for (const k of names) { points[k](out); rows[k].push(out.clone()); } }
  return (name: K, t: number, into: T.Vector3) => { const f = T.MathUtils.clamp((t - from) / (to - from), 0, 1) * n, i = Math.min(n - 1, Math.floor(f)); return into.copy(rows[name][i]).lerp(rows[name][i + 1], f - i); };
}
/** The middle of an open hand. */
export const palm = (figure: T.Object3D, side: "L" | "R") => {
  const s = side.toLowerCase(), hand = find(figure, `Hand${side}`, `hand_${s}`), fingers = find(figure, `Fingers${side}`, `middle_01_${s}`), b = new T.Vector3();
  return (out: T.Vector3) => { place(hand, out); if (fingers) out.lerp(place(fingers, b), .8); };
};
/** A bone's place, a little further up (m). */
export const joint = (figure: T.Object3D, names: readonly string[], up = 0) => { const bone = find(figure, ...names); return (out: T.Vector3) => { place(bone, out); out.y += up; }; };

/** Glowing splinters. */
export const embers = (stage: Stage, b: { t: number; at: T.Vector3; count: number; speed: number; up: number; life?: number; along?: T.Vector3; size?: number; color?: number; seed: number }) =>
  bits(stage, { life: .6, size: .014, long: 4, heavy: .5, look: glow(stage.own, b.color ?? 0xffc04a), ...b });

/** Ground burnt black, with a rim that still glows for a while. */
export function scorch({ own, object }: { own: Own; object: T.Object3D }, t: number, x: number, z: number, size: number, cools = 1.4): Part {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128; const ctx = canvas.getContext("2d")!, random = randomFrom(91);
  for (let i = 0; i < 90; i++) { const a = random() * 6.283, r = 46 * Math.sqrt(random()), s = 8 + 14 * random() * (1 - r / 60), fill = ctx.createRadialGradient(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 0, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s); fill.addColorStop(0, "rgba(255,255,255,.42)"); fill.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = fill; ctx.fillRect(0, 0, 128, 128); }
  const map = own.keep(new T.CanvasTexture(canvas)), plane = own.keep(new T.PlaneGeometry(2, 2)), make = (color: number, y: number) => { const look = own.keep(new T.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false })), mesh = new T.Mesh(plane, look); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); mesh.scale.setScalar(size); object.add(mesh); return { mesh, look }; };
  const hot = make(0xff5a0a, .008), black = make(0x17100c, .010);
  return now => { const k = now - t, on = ease(k / .12); black.mesh.visible = hot.mesh.visible = k >= 0; black.look.opacity = .85 * on; hot.look.opacity = Math.max(0, 1 - k / cools); hot.mesh.scale.setScalar(size * 1.13); };
}

import * as T from "three";
import type { Own } from "./specialParts";
import { noiseTexture } from "./fireEffects";
import { randomFrom } from "./impactEffects";

/** Cut plates and glowing rock for shields, anvil, claws and broken ground. Outlines run counterclockwise. */
export type Outline = readonly T.Vector2[];
export const outline = (...xy: number[]): T.Vector2[] => Array.from({ length: xy.length / 2 }, (_, i) => new T.Vector2(xy[2 * i], xy[2 * i + 1]));

/** Cuts an outline into pieces around the seeds, with half a `gap` missing on either side of every cut. */
export function shatter(shape: Outline, seeds: Outline, gap: number): T.Vector2[][] {
  return seeds.map((s, i) => {
    let piece: T.Vector2[] = shape.map(p => p.clone());
    for (let j = 0; j < seeds.length && piece.length; j++) {
      if (j === i) continue;
      const n = seeds[j].clone().sub(s), far = n.length(); n.divideScalar(far); const limit = n.dot(s) + far / 2 - gap / 2, out: T.Vector2[] = [];
      piece.forEach((p, k) => {
        const q = piece[(k + 1) % piece.length], a = n.dot(p) - limit, b = n.dot(q) - limit;
        if (a <= 0) out.push(p); if ((a < 0 && b > 0) || (a > 0 && b < 0)) out.push(p.clone().lerp(q, a / (a - b)));
      });
      piece = out;
    }
    return piece;
  }).filter(p => p.length > 2);
}
/** Seeds spread over an outline, a fixed picture per number. */
export function seedsIn(shape: Outline, count: number, seed: number): T.Vector2[] {
  const random = randomFrom(seed), box = new T.Box2().setFromPoints(shape as T.Vector2[]), size = box.getSize(new T.Vector2()), out: T.Vector2[] = [];
  // Best of a few candidates keeps them apart.
  while (out.length < count) { let best: T.Vector2 | undefined, far = -1; for (let k = 0; k < 12; k++) { const p = new T.Vector2(box.min.x + size.x * random(), box.min.y + size.y * random()), d = Math.min(9, ...out.map(o => o.distanceTo(p))); if (d > far) { far = d; best = p; } } out.push(best!); }
  return out;
}
export const middleOf = (p: Outline) => p.reduce((s, q) => s.add(q), new T.Vector2()).divideScalar(p.length);
/** A plate `depth` thick with bevelled edges, its face towards +Z. */
export function plate(own: Own, shape: Outline, depth: number, bevel: number, holes: Outline[] = []) {
  const s = new T.Shape(shape as T.Vector2[]); for (const h of holes) s.holes.push(new T.Path([...h].reverse()));
  return own.keep(new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 20 }));
}
/** Bends a plate around the upright axis, the edges going back. */
export function bend<G extends T.BufferGeometry>(g: G, k: number, ky = 0): G {
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) ** 2 - ky * p.getY(i) ** 2); g.computeVertexNormals(); return g;
}
/** A sickle between two arcs: tips at ±`half` on the y axis, bulging to +x. */
export function sickle(half: number, outer: number, inner: number, n = 22): T.Vector2[] {
  const arc = (bulge: number) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1; return new T.Vector2(bulge * (1 - u * u), half * u); });
  return [...arc(outer), ...arc(inner).reverse().slice(1, -1)];
}

/** Dark rock with glowing cracks; `heat` 0 … 1 lights them, `scale`: cracks per unit. Works on skins as well. */
export function crackedLook(own: Own, o: { color: number; glow: number; scale: number; heat?: number; metal?: number; rough?: number; /** Share that glows, 0 … 1. */ wide?: number; clear?: boolean }) {
  const heat = { value: o.heat ?? 1 }, cover = { value: 1 }, noise = { value: own.keep(noiseTexture()) }, look = own.keep(new T.MeshStandardMaterial({ color: o.color, roughness: o.rough ?? .85, metalness: o.metal ?? 0, transparent: Boolean(o.clear), polygonOffset: Boolean(o.clear), polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const glow = { value: new T.Color(o.glow) }, scale = { value: o.scale }, wide = { value: o.wide ?? .5 };
  look.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uHeat: heat, uCracks: noise, uGlow: glow, uScale: scale, uWide: wide, uCover: cover });
    shader.vertexShader = shader.vertexShader.replace("void main() {", "uniform float uScale; varying vec3 vRock;\nvoid main() {\n  vRock = position * uScale;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform float uHeat; uniform float uWide; uniform float uCover; uniform vec3 uGlow; uniform sampler2D uCracks; varying vec3 vRock;\nvoid main() {")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  float rockA = texture2D(uCracks, vRock.xy * .5 + vRock.z * .21).r, rockB = texture2D(uCracks, vRock.zy * .5 + vRock.x * .27 + .37).r, rockN = (rockA + rockB) * .5;
  float crack = 1. - smoothstep(0., .02 + .10 * uWide, abs(rockN - .5)), ember = smoothstep(.62, .95, rockN);
  totalEmissiveRadiance += uGlow * uHeat * (crack * crack * 2.4 + crack * .4 + ember * .5 * uWide) + vec3(1., .85, .5) * uHeat * smoothstep(.75, 1., crack) * .8;
  diffuseColor.rgb *= .65 + .7 * rockA; ${o.clear ? "diffuseColor.a *= uCover * (.55 + .45 * smoothstep(.2, .6, rockB) + crack);" : ""}`);
  };
  look.customProgramCacheKey = () => `cracked-${o.clear ? 1 : 0}`;
  return { look, /** How much it glows. */ heat, /** How much of a `clear` look covers what is below. */ cover, scale };
}

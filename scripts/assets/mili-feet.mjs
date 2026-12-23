/**
 * Feet and slides of The Hot Mili for build-mili.mjs. Codex' feet stand in high heels; these stand flat, in slides with
 * a broad strap. Everything is modelled for her left foot in its own frame (mm: outwards to the little toe, up from
 * the footbed, forward) under Codex' ankle, and mirrored to the right by mili-body.mjs.
 */
import { clamp, ellipsoid, gradient, mix, roundCone, simplify, smax, smin, smoothstep, surfaceNets, union } from "./sdf-model.mjs";

const { abs, hypot, max, min, sqrt } = Math;
/** The ankle joint above the footbed, and the footbed above the ground (mm). */
const ANKLE = 74, SOLE = 24;
/** How far the whole figure comes down onto its flat soles (metres), with the ankle at Codex' joint `foot`. */
export const dropOf = foot => foot[1] - (ANKLE + SOLE) / 1000;

/** Toes, big to little: ball, middle joint, tip, and the radii there. */
const TOES = [
  { joints: [[-24, 17, 110], [-24.5, 14.5, 139], [-21.5, 11.8, 160]], r: [16.5, 11.6, 10.4] },
  { joints: [[-6.5, 17, 116], [-4.6, 17.5, 143], [-3.2, 9.6, 161]], r: [13.5, 8, 7.3] },
  { joints: [[8, 15.5, 112], [10.4, 16.3, 136], [11, 9, 152]], r: [13, 7.7, 6.9] },
  { joints: [[21, 14.5, 104], [23.6, 15, 126.5], [23.6, 8.6, 141]], r: [12.4, 7.4, 6.6] },
  { joints: [[32.5, 13, 93], [35, 13, 113], [34.3, 8.2, 125.5]], r: [12.4, 7.3, 6.6] }
];
/** Half width and middle of the sole along the foot: round cones from heel to toes (seen from above). */
const OUTLINE = [[[1, 0, -17], 34], [[4, 0, 45], 37], [[4, 0, 100], 48], [[-1, 0, 136], 44]];
const outline = (() => { const parts = OUTLINE.slice(1).map(([p, r], i) => roundCone(OUTLINE[i][0], p, OUTLINE[i][1], r)); return (x, z) => union(16, ...parts)(x, 0, z); })();

/** The foot up to above the ankle, and its instep without the toes. */
function footShape() {
  const from = [[-13, 43, 36], [-5, 46, 38], [4, 42, 37], [12, 33, 33], [17, 25, 25]];
  const instep = union(13, ...TOES.map(({ joints, r }, k) => roundCone(from[k], joints[0], [20, 20, 19.5, 18.5, 17][k], r[0])));
  const heel = union(16, ellipsoid([0, 25, -21], [27.5, 27, 26]), roundCone([1, 24, -18], [7, 22, 26], 24.5, 19), roundCone([-9, 36, 0], [-13, 38, 34], 19, 18));
  const shank = union(18, roundCone([.5, 76, 1], [.5, 150, -4], 22.4, 24.4), roundCone([-1, 60, 4], [-4, 47, 33], 24.5, 21), roundCone([0, 118, -21], [0, 40, -33], 9, 11));
  const bones = [ellipsoid([-22.5, 78, 4], [7, 11, 9]), ellipsoid([22.5, 69, -6], [6.5, 12, 8])];
  const base = (x, y, z) => {
    let d = smin(smin(instep(x, y, z), heel(x, y, z), 18), shank(x, y, z), 20);
    for (const f of bones) d = smin(d, f(x, y, z), 9);
    return smax(d, -y, 7);
  };
  const toes = TOES.map(({ joints, r }) => { const a = roundCone(joints[0], joints[1], r[0] - 3, r[1]), b = roundCone(joints[1], joints[2], r[1], r[2]); return (x, y, z) => smax(smin(a(x, y, z), b(x, y, z), 4), -y, 4); });
  const shape = (x, y, z) => { const b = base(x, y, z); if (z < 85) return b; let d = b; for (const f of toes) d = min(d, smin(b, f(x, y, z), 8)); return d; };
  return { shape, base };
}

/** Slides: a moulded sole with a raised rim, and one broad strap over the instep (mm). */
function slideShapes(base) {
  const rocker = z => 5 * smoothstep(135, 185, z) + 1.5 * smoothstep(-35, -55, z);
  const sole = (x, y, z) => {
    const d = outline(x, z), top = -.8 + 4.5 * smoothstep(-13, -3, d) + rocker(z) * .6, low = -SOLE + rocker(z);
    // Fuller in the middle of its height, drawn in a little towards the ground.
    return smax(smax(d - 1.5 + 2.2 * smoothstep(-SOLE + 13, -SOLE, y), y - top, 5), low - y, 3.5);
  };
  const cover = (x, y, z) => smin(base(x, y, z), smax(outline(x, z) + 7, y - 9, 6), 26);
  const strap = (x, y, z) => {
    const d = cover(x, y, z), front = z - (103 - .2 * x), back = 40 - .16 * x - z;
    return smax(smax(smax(d - 6.6, 1.6 - d, 2), max(front, back), 3.4), -9 - y, 1);
  };
  return { sole, strap };
}

/** The share of the toes in a place of foot or slide: they bend at the balls. */
const toeShare = ([x, , z]) => smoothstep(92, 128, z + .32 * max(0, x));
const weightsOf = q => { const t = toeShare(q); return new Map(t > 0 ? [["FootL", 1 - t], ["ToesL", t]] : [["FootL", 1]]); };
/** The shin's share above the ankle. */
export const shinShare = up => smoothstep(-.03, .05, up);

/** Toenails: short, rounded, on the back of each toe. */
function toenails(field) {
  const out = { position: [], normal: [], index: [], weights: [] }, rows = 3, cols = 3;
  for (const [k, { joints, r: radii }] of TOES.entries()) {
    const r = radii[2], tip = joints[2], back = joints[1], l = hypot(tip[0] - back[0], tip[1] - back[1], tip[2] - back[2]), t = tip.map((v, i) => (v - back[i]) / l);
    const long = k ? r * 1.25 : r * 1.4, wide = r * (k ? .72 : .8), start = out.position.length / 3;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const v = i / rows, u = 2 * j / cols - 1, s = (v - .3) * long + (i === rows ? -.18 * r * u * u : 0), w = wide * (i ? 1 : .86) * u;
      // Straight down onto the toe from above its back.
      let p = [tip[0] + t[0] * s + w, tip[1] + r * 1.2, tip[2] + max(.2, t[2]) * s];
      for (let n = 0; n < 24; n++) { const d = field(...p); if (abs(d) < .02) break; p[1] -= clamp(d, -1, 1); if (p[1] < tip[1] - r * .2) break; }
      const n = gradient(field, ...p, .8); p = p.map((c, a) => c + n[a] * .4);
      out.position.push(...p); out.normal.push(...n); out.weights.push(new Map([["ToesL", 1]]));
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = start + i * (cols + 1) + j, b = a + cols + 1; out.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  return out;
}

/** Everything for the left foot at the ankle joint `foot` (metres, the figure still at Codex' height). */
export function feet(foot) {
  const to = ([x, y, z]) => [1000 * (x - foot[0]), 1000 * (y - foot[1]) + ANKLE, 1000 * (z - foot[2])], from = ([a, b, c]) => [foot[0] + a / 1000, foot[1] + (b - ANKLE) / 1000, foot[2] + c / 1000];
  const { shape, base } = footShape(), { sole, strap } = slideShapes(base);
  const metres = f => (x, y, z) => f(1000 * (x - foot[0]), 1000 * (y - foot[1]) + ANKLE, 1000 * (z - foot[2])) / 1000;
  /** The leg `f` above the ankle runs into the foot. */
  const joined = f => { const own = metres(shape); return (x, y, z) => { const t = smoothstep(-.004, .056, y - foot[1]); return t >= 1 ? f(x, y, z) : t <= 0 ? own(abs(x), y, z) : mix(own(abs(x), y, z), f(x, y, z), t); }; };
  const placed = mesh => ({ ...mesh, position: Array.from({ length: mesh.position.length / 3 }, (_, i) => from(mesh.position.slice(3 * i, 3 * i + 3))).flat() });
  const solid = (f, box, h, count) => {
    const net = surfaceNets(f, box, h), mesh = simplify(net, f, { maxError: 9, ratio: count / (net.index.length / 3) });
    mesh.normal = []; mesh.weights = [];
    for (let i = 0; i < mesh.position.length; i += 3) { const q = mesh.position.slice(i, i + 3); mesh.normal.push(...gradient(f, ...q, .7)); mesh.weights.push(weightsOf(q)); }
    return placed(mesh);
  };
  return { to, from, joined, weightsOf,
    slide: metres((x, y, z) => min(sole(x, y, z), strap(x, y, z))),
    /** Skin on the footbed or well under the strap never shows. */
    hidden: ([x, y, z]) => y < 2.2 && outline(x, z) < -9,
    sole: solid(sole, [[-56, -30, -62], [62, 12, 192]], 3, 400), strap: solid(strap, [[-56, -14, 14], [62, 82, 128]], 2, 460), nails: placed(toenails(shape)),
    toes: from([0, 13, 112]), warm: TOES.map(({ joints, r }) => [joints[2], r[2]]) };
}

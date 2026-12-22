/**
 * Pictures, lashes and nose ring of Mili's face (its shape: mili-photo.mjs). Everything is painted here from
 * curves and colours: each pixel of the face map knows its place on the head (mm as there) and gets the layers on
 * that place, so the map's layout never shows.
 */
import * as T from "three";
import { PNG } from "pngjs";
import { bell, curve, ease, EYE, EYE_MAP, eyeZ, frontOf, lidLine, MOUTH, toM, toMm } from "./mili-photo.mjs";

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
const lerp = T.MathUtils.lerp;
const random = T.MathUtils.seededRandom;
/** Smooth noise (−1 … 1) over the plane. */
const hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
function noise(x, y, s = 1) {
  const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), u), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v);
}

// ---------- layout of the face map ----------
/** The running share (0 … 1) of a density given by points. */
function share(points) {
  const at = x => { const k = max(1, points.findIndex(([p]) => p >= x)), [a, b] = [points[k - 1], points[k]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); };
  const from = points[0][0], to = points.at(-1)[0], n = 600, sum = [0];
  for (let i = 0; i < n; i++) sum.push(sum[i] + at(from + (i + .5) * (to - from) / n));
  return x => { const t = min(n, max(0, (x - from) / (to - from) * n)), i = min(n - 1, floor(t)); return lerp(sum[i], sum[i + 1], t - i) / sum[n]; };
}
/** Round the head by angle (degrees from the front), up by height (mm): most pixels for eyes, brows and lips. */
const ACROSS = share([[0, 1], [33, 1], [56, .12], [135, .12]]);
const UP = share([[-112, .12], [-80, .14], [-66, .4], [-42, .8], [-34, 1], [-2, 1], [8, .66], [34, .62], [44, 1], [84, 1], [96, .55], [118, .34], [135, .14], [192, .07]]);
const angleOf = (x, z) => atan2(x, z + 10) * 180 / PI;
const faceUv = ([x, y, z]) => { const a = angleOf(x, z); return [.5 + .5 * Math.sign(a) * ACROSS(min(135, abs(a))), 1 - UP(y)]; };

/** Gives the head its new map; triangles across the back of the head (one plain colour there) stay on one side. */
function layOut(head) {
  const n = head.position.length / 3, uv = Array.from({ length: n }, (_, i) => faceUv(toMm(head.position, i))), copies = new Map(), extra = [];
  const index = [];
  for (let t = 0; t < head.index.length; t += 3) {
    const tri = head.index.slice(t, t + 3), us = tri.map(i => uv[i][0]);
    index.push(...(max(...us) - min(...us) < .5 ? tri : tri.map(i => { if (uv[i][0] > .5) return i; if (!copies.has(i)) { copies.set(i, n + extra.length); extra.push(i); } return copies.get(i); })));
  }
  const grown = (arr, size) => arr.constructor.from([...arr, ...extra.flatMap(i => Array.from(arr.subarray(size * i, size * (i + 1))))]);
  Object.assign(head, { index, position: grown(head.position, 3), normal: grown(head.normal, 3), weights: [...head.weights, ...extra.map(i => new Map(head.weights[i]))], uv: Float32Array.from([...uv.flat(), ...extra.flatMap(i => [1, uv[i][1]])]) });
  return extra;
}

// ---------- strokes ----------
/** Fine tapered strokes (`path` of points, width `w` at the root, opacity `a`): how much of a place they cover. */
function strokes(list, cell = 2) {
  const cells = new Map();
  for (const { path, w, a } of list) for (let k = 0; k + 1 < path.length; k++) {
    const [p, q] = [path[k], path[k + 1]], t0 = k / (path.length - 1), t1 = (k + 1) / (path.length - 1), seg = { p, q, t0, t1, w, a };
    for (let i = floor((min(p[0], q[0]) - w) / cell); i <= floor((max(p[0], q[0]) + w) / cell); i++)
      for (let j = floor((min(p[1], q[1]) - w) / cell); j <= floor((max(p[1], q[1]) + w) / cell); j++) { const key = i * 4096 + j; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(seg); }
  }
  return (x, y) => {
    let free = 1;
    for (const { p, q, t0, t1, w, a } of cells.get(floor(x / cell) * 4096 + floor(y / cell)) ?? []) {
      const dx = q[0] - p[0], dy = q[1] - p[1], t = min(1, max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))), d = hypot(x - p[0] - t * dx, y - p[1] - t * dy);
      const half = .5 * w * (1 - .85 * lerp(t0, t1, t)), cover = a * (1 - ease(half - .07, half + .13, d));
      free *= 1 - cover;
    }
    return 1 - free;
  };
}
/** Points of a curved stroke: from `root`, `length` long, starting in direction `angle` (radians) and turning by `bend`. */
const hairPath = ([x, y], length, angle, bend, n = 4) => Array.from({ length: n + 1 }, (_, i) => { const r = i / n; if (i) { const a = angle + bend * (i - .5) / n; x += length / n * cos(a); y += length / n * sin(a); } return [x, y, r]; });

// ---------- brows and lashes (her left side) ----------
/** Brow over x: straight and rising, the highest point far out, then a short tail. */
const BROW = { from: 11.5, to: 60.5,
  low: curve([[11.5, 67], [15, 67.2], [20, 68.3], [26, 69.9], [32, 72], [38, 74.8], [43, 76.5], [48, 76.9], [53, 75.6], [57, 73.8], [60.5, 71.8]]),
  high: curve([[11.5, 71], [15, 73.2], [20, 75.6], [26, 78.3], [32, 80.7], [38, 82.7], [43, 83.5], [48, 82.6], [53, 79.6], [57, 76.2], [60.5, 72.4]]) };
function browHairs(seed) {
  const list = [], r = () => random();
  random(seed);
  for (let k = 0; k < 210; k++) {
    const s = k / 209, x = lerp(BROW.from + .4, BROW.to - 4.5, s) + 1.1 * (r() - .5), lo = BROW.low(x), hi = BROW.high(x), h = r();
    // From nearly upright at the nose to lying along the brow at its tail; hairs rooted high lean down into it.
    const along = atan2(BROW.low(x + 1) - lo + BROW.high(x + 1) - hi, 2), angle = lerp(1.3, along - .02, ease(0, .55, s)) - .42 * h * ease(.1, .5, s) * (1 - ease(.6, .9, s)) + .3 * (r() - .5) * (1 - ease(.1, .5, s));
    const root = [x - 1.2 * cos(angle), lerp(lo + lerp(0, .7, ease(.4, .8, s)), hi - 1.1, h)], length = lerp(4.4, 6.4, r()) * (1 - .3 * ease(.8, 1, s));
    list.push({ path: hairPath(root, min(length, (hi + .3 - root[1]) / max(.2, sin(angle))), angle, lerp(-.3, -.06, ease(.3, .8, s))), w: lerp(.32, .5, r()), a: lerp(.35, .8, r()) * ease(-.12, .25, s) });
  }
  return strokes(list);
}
function lowerLashes(seed) {
  const list = [];
  random(seed);
  for (let k = 0; k < 21; k++) {
    const s = lerp(.2, .97, k / 20) + .012 * (random() - .5), x = lerp(EYE.inner[0], EYE.outer[0], s), y = lidLine(x, false) - 1;
    list.push({ path: hairPath([x, y], lerp(1.6, 3.6, ease(.2, .8, s)) * lerp(.6, 1.15, random()), -PI / 2 + lerp(-.35, .95, s) + .45 * (random() - .5), .4), w: .4, a: lerp(.5, .8, random()) });
  }
  return strokes(list);
}

// ---------- colours ----------
const SKIN = [205, 135, 100], NECK = [175, 118, 89], SCALP = [74, 47, 35];
/** Where the hair starts, over the angle from the front: forehead, temple, sideburn, behind the ear, nape. */
const HAIRLINE = curve([[0, 125], [20, 124], [35, 117], [46, 107], [60, 80], [72, 46], [90, 30], [107, -3], [138, -18], [180, -26]], true);
const CREASE = curve([[14, 49.6], [18, 51.6], [20, 54], [22, 56.2], [25, 58.3], [29, 60.3], [32, 61], [35, 61.5], [39, 61.4], [42, 60.8], [45.5, 60], [49, 58.6], [54, 55.6]]);
/** Ellipse round `c`, turned by `turn`: 1 in its middle, 0.37 on its edge. */
const spot = (x, y, [cx, cy], [rx, ry], turn = 0) => { const c = cos(turn), s = sin(turn), dx = x - cx, dy = y - cy; return exp(-(((dx * c + dy * s) / rx) ** 2) - ((dy * c - dx * s) / ry) ** 2); };

/** The skin's colour at a place of the head; `out` is an rgb array (sRGB 0 … 255). */
function painter() {
  const hairs = [browHairs(11), browHairs(47)], lower = [lowerLashes(5), lowerLashes(83)];
  // The crease round the wing of the nose.
  const around = [[16.2, 20.5], [18, 17], [18.7, 13.5], [17.9, 10], [15.8, 7.3], [13, 5.8], [10, 5.4]];
  const wing = (x, y) => {
    if (x < 5 || x > 24 || y < 0 || y > 26) return 0;
    let best = 99, part = 0;
    for (let k = 0; k + 1 < around.length; k++) { const [p, q] = [around[k], around[k + 1]], dx = q[0] - p[0], dy = q[1] - p[1], t = min(1, max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))), d = hypot(x - p[0] - t * dx, y - p[1] - t * dy); if (d < best) { best = d; part = (k + t) / (around.length - 1); } }
    return bell(best / 1.35) * sin(PI * min(1, .1 + .85 * part));
  };
  return (x0, y, z, out) => {
    const x = abs(x0), side = x0 > 0 ? 0 : 1, c = out;
    const tint = (to, a) => { if (a > 0) { const t = min(1, a); for (let k = 0; k < 3; k++) c[k] += (to[k] - c[k]) * t; } }, light = f => { for (let k = 0; k < 3; k++) c[k] *= f; };
    c[0] = SKIN[0]; c[1] = SKIN[1]; c[2] = SKIN[2];
    const front = ease(20, 60, z), angle = abs(angleOf(x0, z));
    light(1 + .012 * noise(x0 / 7, y / 7, 3) + .008 * noise(x0 / 2.3, y / 2.3, 4));
    // Light and shade of her make-up: contour under the cheekbone and at the temples, glow on top of it.
    tint([166, 100, 70], .34 * spot(x, y, [57, -9], [20, 6.5], .62) * front);
    tint([166, 100, 70], .3 * ease(52, 72, x) * bell((y - 78) / 26) * front);
    tint([168, 102, 72], .26 * spot(x, y, [44, -44], [24, 8], .5) * front);
    tint([224, 130, 96], .2 * bell(x / 34) * bell((y - 96) / 20) * front);
    tint([214, 108, 82], .42 * spot(x, y, [47, 15], [23, 14], .45) * front);
    tint([214, 112, 84], .24 * bell(x / 16) * bell((y - 25) / 13) * front);
    tint([236, 168, 130], .4 * spot(x, y, [50, 26], [12, 5], .5) * front);
    tint([232, 166, 130], .32 * spot(x, y, [33, 37], [13, 4.5], -.1) * front);
    tint([238, 172, 136], .42 * bell(x / 3.2) * ease(14, 20, y) * (1 - ease(46, 58, y)) * front);
    tint([240, 178, 146], .35 * spot(x, y, [0, 19], [4.5, 4.5]));
    tint([160, 94, 66], .34 * bell((x - 9.5) / 3.2) * ease(22, 30, y) * (1 - ease(48, 62, y)) * front);
    tint([168, 98, 70], .22 * spot(x, y, [13.5, 57], [5, 8]) * front);
    tint([140, 74, 54], .5 * wing(x, y) * front);
    tint([128, 62, 46], .6 * spot(x, y, [7.9, 11.5], [5, 3.2], -.12) * (1 - ease(106, 110, z)));
    tint([38, 17, 14], .96 * (1 - ease(.72, 1.12, hypot((x - 7.9) / 3.7, (y - 11.7 + .12 * (x - 7.9)) / 2))) * (z > 90 ? 1 - ease(106, 110, z) : 0));
    tint([234, 164, 132], .34 * spot(x, y, [3.6, .4], [2.2, 3.4]) * front);
    tint([176, 104, 78], .25 * spot(x, y, [0, 1], [1.5, 5]) * front);
    tint([160, 92, 66], .42 * spot(x, y, [0, -41.5], [15, 3.4]) * front);
    tint([226, 152, 116], .25 * spot(x, y, [0, -52], [11, 6]) * front);
    // Ears and the rims of the nostrils are redder.
    tint([196, 104, 80], .34 * bell((angle - 92) / 14) * ease(-6, 4, y) * (1 - ease(60, 74, y)));

    if (z > 55 && x > 8 && x < 72 && y > 34 && y < 90) {
      const u = lidLine(x, true), l = lidLine(x, false), s = (x - EYE.inner[0]) / (EYE.outer[0] - EYE.inner[0]), crease = CREASE(x);
      const wide = ease(13, 21, x) * (1 - ease(55, 66, x)), above = y - u, eyeline = lerp(EYE.inner[1], EYE.outer[1], s);
      // Shadow: bronze on the lid, deeper in the crease and towards the outside, soft up to the brow bone.
      const off = max(0, x - EYE.outer[0]) + max(0, EYE.inner[0] - x), on = ease(eyeline - .4 - 1.1 * off, eyeline + .4 + 1.1 * off, y);
      tint([176, 102, 70], .55 * on * wide * (1 - ease(2, 15, y - crease + 3)));
      tint([118, 66, 46], .5 * on * ease(.2, .85, s) * (1 - ease(1, 10, y - crease + 4.5)) * wide);
      tint([118, 66, 46], .34 * spot(x, y, [53, 55], [7.5, 4], .35));
      tint([216, 150, 116], .3 * on * bell((s - .42) / .2) * bell((above - 2.6) / 1.7));
      tint([84, 44, 31], .58 * bell((y - crease) / .62) * ease(16, 22, x) * (1 - ease(46, 53, x)));
      tint([232, 168, 132], .42 * spot(x, y, [16.4, 50.4], [3, 3.4]));
      tint([236, 172, 136], .34 * spot(x, y, [47, 70], [12, 3.2], .12));
      // Lower lid: a soft brown line outside, the pale rim and the inner corner's pink.
      const below = l - y;
      tint([120, 66, 48], .42 * ease(.15, .75, s) * (1 - ease(48, 56, x)) * ease(-.6, 1, below) * (1 - ease(1.2, 5.5, below)));
      tint([204, 122, 106], .8 * ease(.02, .1, s) * (1 - ease(.9, 1, s)) * ease(-1.4, -.4, below) * (1 - ease(.35, .8, below)));
      tint([40, 24, 20], .72 * ease(.3, .85, s) * (1 - ease(1, 1.06, s)) * bell((below - 1.05) / lerp(.34, .55, s)));
      tint([190, 96, 84], .75 * spot(x, y, [EYE.inner[0] + .8, EYE.inner[1] - .1], [1.6, 1]));
      tint([30, 19, 17], lower[side](x, y) * ease(.5, 1.1, below));
      // Liner: from the inner corner, growing outwards, drawn out into a wing.
      const thick = lerp(.9, 2.5, ease(.05, .95, s)), line = s > -.02 && s < 1.03 ? (1 - ease(thick, thick + .5, above)) * ease(-.02, .05, s) : 0;
      tint([22, 14, 13], .97 * (s > 1 ? on : ease(eyeline - .2, eyeline + .2, y)) * line);
      const w = (x - 45.5) / 12.5, tail = w > 0 && w < 1 ? 1 - ease(0, .5, abs(y - lerp(51.6, 54.6, w ** 1.15)) - lerp(1.5, .05, w)) : 0;
      tint([22, 14, 13], .94 * tail);
      tint([26, 17, 15], .9 * spot(x, y, [EYE.outer[0] + .3, EYE.outer[1] + .2], [2, 1.1], .2));
      // Brow: powder under fine hairs, open at the nose.
      if (x > BROW.from - 2 && x < BROW.to + 1 && y > 63) {
        const lo = BROW.low(x), hi = BROW.high(x), at = (x - BROW.from) / (BROW.to - BROW.from), soft = lerp(1.6, .7, ease(0, .3, at));
        tint([62, 39, 30], .86 * ease(lo - .25 * soft, lo + soft, y) * (1 - ease(hi - 1.3 * soft, hi + .2 * soft, y)) * ease(-.05, .24, at) * (1 - ease(.95, 1.01, at)));
        tint([44, 27, 21], .85 * hairs[side](x, y));
      }
    }

    if (z > 80 && x < MOUTH.corner + 5 && y > -44 && y < 4) {
      const line = MOUTH.line(x), top = MOUTH.top(x), bottom = MOUTH.bottom(x), inside = 1 - ease(MOUTH.corner - .3, MOUTH.corner + .5, x);
      const upper = y > line, h = upper ? (y - line) / max(.6, top - line) : (line - y) / max(.6, line - bottom), edge = (upper ? top - y : y - bottom) + .9 * ease(21, 27, x);
      tint([146, 74, 60], .3 * bell((edge + .6) / 1.1) * inside);
      const lip = ease(-.35, .35, edge) * inside;
      if (lip > 0) {
        const grain = .05 * noise(x0 * 1.25 + 2.2 * noise(x0 / 5, y / 5, 8), y * .12, 9) + .03 * noise(x0 * 2.6, y * .2, 10);
        tint([190, 95, 96], lip);
        tint([150, 64, 66], lip * .62 * (1 - ease(.2, 2.6, edge)));
        tint([128, 48, 52], lip * .55 * (1 - ease(0, .24, h)));
        tint([150, 66, 68], lip * .45 * ease(17, 27, x));
        tint(upper ? [218, 121, 120] : [230, 133, 130], lip * .62 * bell((h - (upper ? .58 : .5)) / .24) * bell(x / 15));
        light(1 + lip * grain * ease(.05, .3, h));
        // The wet gleam.
        const gleam = upper ? .5 * spot(x, y, [6.6, -7.4], [4.4, 1], -.32) : .62 * spot(x, y, [4.5, -26.3], [6.5, 1.15], .1);
        tint([250, 196, 188], lip * gleam * (.72 + .55 * noise(x0 * 1.5, y * .5, 12)));
        // Gloss with fine sparkle: small bright points, densest where the light lies on the lips.
        const lit = upper ? bell((h - .5) / .26) * bell((x - 8) / 8.5) : bell((h - .42) / .2) * bell(x / 13);
        tint([255, 226, 220], lip * lit * .62 * max(ease(.52, .8, noise(x0 * 1.3, y * 1.5, 31)), .75 * ease(.5, .8, noise(x0 * 2.3, y * 2.3, 32))));
      }
      tint([98, 40, 37], .7 * spot(x, y, [MOUTH.corner - .5, MOUTH.line(28) - .2], [2.4, 1.1]));
    }
    // Faint mole on her left cheek.
    tint([112, 64, 46], .5 * (1 - ease(.35, .85, hypot(x0 - 41.3, y + 11.6))));

    // Under the hair the scalp, its edge broken up into fine roots.
    const start = HAIRLINE(angle) + 2.2 * noise(angle * .9, y * .05, 21) + 1.2 * noise(angle * 2.7, y * .08, 22);
    tint([160, 101, 74], .45 * ease(start - 12, start + 2, y));
    tint(SCALP, .9 * ease(start - 3, start + 14, y));
    // Down the neck into the tone that every head has there.
    tint(NECK, 1 - ease(-90, -58, y));
  };
}

/** Roughness: wet lips, a soft shine on lids, nose and cheekbones, matt scalp. */
function roughnessAt(x0, y, z) {
  const x = abs(x0), front = ease(55, 80, z), angle = abs(angleOf(x0, z));
  let r = .56;
  const to = (v, a) => { r += (v - r) * min(1, max(0, a)); };
  to(.42, .8 * front * max(spot(x, y, [0, 24], [7, 22]), spot(x, y, [48, 25], [14, 8], .5), .7 * spot(x, y, [0, 95], [30, 16]), .6 * spot(x, y, [0, -52], [12, 7])));
  to(.4, front * bell((y - CREASE(x) + 3) / 3) * ease(15, 22, x) * (1 - ease(46, 52, x)));
  if (z > 80 && x < MOUTH.corner) to(.17, ease(-.2, .6, min(MOUTH.top(x) - y, y - MOUTH.bottom(x))));
  to(.85, ease(HAIRLINE(angle) - 2, HAIRLINE(angle) + 8, y));
  return r;
}

/** A picture whose pixels are painted by their place on the head; uncovered pixels continue their neighbours. */
function bake(head, size, paint) {
  const n = size * size, place = new Float32Array(3 * n), out = new Float32Array(n).fill(-1);
  for (let t = 0; t < head.index.length; t += 3) {
    const v = head.index.slice(t, t + 3), p = v.map(i => toMm(head.position, i)), q = v.map(i => [head.uv[2 * i] * size - .5, head.uv[2 * i + 1] * size - .5]);
    const d = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (abs(d) < 1e-9) continue;
    const x0 = max(0, Math.ceil(min(...q.map(a => a[0])) - .5)), x1 = min(size - 1, floor(max(...q.map(a => a[0])) + .5)), y0 = max(0, Math.ceil(min(...q.map(a => a[1])) - .5)), y1 = min(size - 1, floor(max(...q.map(a => a[1])) + .5));
    const slack = .6 * max(...q.map((a, k) => hypot(a[0] - q[(k + 1) % 3][0], a[1] - q[(k + 1) % 3][1]))) / abs(d);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const b = ((x - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (y - q[0][1])) / d, c = ((q[1][0] - q[0][0]) * (y - q[0][1]) - (x - q[0][0]) * (q[1][1] - q[0][1])) / d, a = 1 - b - c;
      if (min(a, b, c) < -slack) continue;
      const at = [0, 1, 2].map(k => a * p[0][k] + b * p[1][k] + c * p[2][k]), r = hypot(at[0], at[2] + 10), i = y * size + x;
      // The outermost surface wins; a pixel just beside a triangle only if nothing else is there.
      const rank = min(a, b, c) < 0 ? r / 1000 : r;
      if (rank > out[i]) { out[i] = rank; place.set(at, 3 * i); }
    }
  }
  const colour = new Float32Array(3 * n), rgb = [0, 0, 0];
  let empty = [];
  for (let i = 0; i < n; i++) { if (out[i] < 0) { empty.push(i); continue; } paint(place[3 * i], place[3 * i + 1], place[3 * i + 2], rgb); colour[3 * i] = rgb[0]; colour[3 * i + 1] = rgb[1]; colour[3 * i + 2] = rgb[2]; }
  while (empty.length && empty.length < n) {
    const filled = [], left = [];
    for (const i of empty) {
      const x = i % size, y = floor(i / size), sum = [0, 0, 0]; let k = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + b) * size + x + a; if (x + a >= 0 && x + a < size && y + b >= 0 && y + b < size && out[j] >= 0) { k++; for (let m = 0; m < 3; m++) sum[m] += colour[3 * j + m]; } }
      if (k) filled.push([i, sum.map(v => v / k)]); else left.push(i);
    }
    for (const [i, v] of filled) { out[i] = 0; colour.set(v, 3 * i); }
    empty = left;
  }
  const png = new PNG({ width: size, height: size });
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) png.data[4 * i + k] = min(255, max(0, round(colour[3 * i + k]))); png.data[4 * i + 3] = 255; }
  return png;
}

/**
 * Lays the head out anew, darkens its hollows by vertex colours (`occlusion`: the v4 head's map, by its old UVs) and
 * paints its pictures: colour, roughness (with occlusion 1) and a faint glow like that of the second face, black at
 * the neck, where the body does not glow.
 */
export function paintPhoto(head, occlusion) {
  const n = head.position.length / 3, isles = Array.from({ length: n }, (_, i) => [head.uv[2 * i], head.uv[2 * i + 1]]), front = frontOf(Array.from({ length: n }, (_, i) => toMm(head.position, i)), head.index);
  const color = new Float32Array(3 * n).fill(1);
  for (let i = 0; i < n; i++) {
    const [u, v] = isles[i], [x0, y, z] = toMm(head.position, i), x = abs(x0);
    if (v > .84 && u > .29 && u < .64) continue; // the neck
    const r = occlusion.data[4 * (min(occlusion.height - 1, floor(v * occlusion.height)) * occlusion.width + min(occlusion.width - 1, floor(u * occlusion.width)))] / 255;
    const shade = x > 60 ? r ** 1.5 : 1;
    let red = 0;
    // Inside of the lips.
    if (z > 70 && x < 31 && y < 0 && y > -42 && v > .84) red = .75;
    else if (z > 80 && x < 26 && y < -8 && y > -32 && (front(x0, y) ?? z) - z > 2.5) red = .6;
    color.set([1, .62, .58].map(k => shade * lerp(1, k * .2, red)), 3 * i);
  }
  const extra = layOut(head);
  head.color = Float32Array.from([...color, ...extra.flatMap(i => Array.from(color.subarray(3 * i, 3 * i + 3)))]);
  const paint = painter(), face = bake(head, 1024, paint);
  const gloss = bake(head, 256, (x, y, z, out) => { out[0] = 255; out[1] = 255 * roughnessAt(x, y, z); out[2] = 0; });
  const glow = bake(head, 256, (x, y, z, out) => { paint(x, y, z, out); const f = ease(-88, -56, y); for (let k = 0; k < 3; k++) out[k] *= f; });
  return { face, gloss, glow };
}

/** Both eyes' picture: warm brown iris (radius 6 mm) under the lid's shadow, the light high in the middle. */
export function eyePicture({ width = 512, height = 256 } = {}) {
  const png = new PNG({ width, height });
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const x = ((i + .5) / width - .5) * EYE_MAP.wide, y = (.5 - (j + .5) / height) * EYE_MAP.high, r = hypot(x, y), a = atan2(y, x), c = [222, 211, 203];
    const tint = (to, t) => { for (let k = 0; k < 3; k++) c[k] += (to[k] - c[k]) * min(1, max(0, t)); };
    tint([196, 146, 130], .6 * ease(7.5, 13, abs(x)));
    tint([108, 74, 64], .6 * ease(11, 16, abs(x)));
    tint([200, 150, 138], .25 * max(0, noise(x * .9, y * 2.2, 31)) * ease(7, 12, abs(x)));
    // Iris: dark rim, warm fibres, lighter below where the light leaves it again.
    const iris = 1 - ease(5.85, 6.2, r);
    if (iris > 0) {
      const fibre = .6 * noise(a * 17, r * .7, 33) + .4 * noise(a * 41, r * 1.3, 34), rgb = [64, 38, 25];
      const mix = (to, t) => { for (let k = 0; k < 3; k++) rgb[k] += (to[k] - rgb[k]) * min(1, max(0, t)); };
      mix([100, 61, 35], .7 * bell((r - 3) / 1.1));
      mix([126, 79, 45], .6 * bell((r - 3.9) / 1.5) * ease(.1, .95, -sin(a)));
      for (let k = 0; k < 3; k++) rgb[k] *= 1 + .3 * fibre;
      mix([30, 18, 14], .9 * ease(4.5, 5.9, r));
      mix([12, 8, 8], 1 - ease(1.95, 2.35, r));
      tint(rgb, iris);
    }
    const shadow = 1 - .66 * ease(-1.2, 4, y + .012 * x * x) - .1 * ease(1, 5, -y);
    for (let k = 0; k < 3; k++) c[k] *= shadow;
    for (const [cx, cy, size, t] of [[1.5, 1.6, .85, 1], [3, 2, .4, .95], [0, 1.4, .32, .9], [-1.7, -2.5, 1.3, .16]]) tint([255, 250, 244], t * (1 - ease(size * .7, size * 1.15, hypot((x - cx) / 1.15, y - cy))));
    png.data.set([...c.map(v => min(255, max(0, round(v)))), 255], 4 * (j * width + i));
  }
  return png;
}

/**
 * Upper lashes as tapered blades (opaque, so nothing has to be sorted) on a dark band along the lid's rim: short and
 * inwards at the nose, long and swept outwards at the corner. In the same black the dark of the mouth.
 */
export function photoLashes(head, { count = 36, seed = 21 } = {}) {
  const points = Array.from({ length: head.position.length / 3 }, (_, i) => toMm(head.position, i)), front = frontOf(points, head.index);
  const position = [], normal = [], uv = [], index = [];
  const put = (side, [x, y, z], [nx, ny, nz]) => { position.push(...toM([side * x, y, z])); const l = hypot(nx, ny, nz) || 1; normal.push(side * nx / l, ny / l, nz / l); uv.push(.5, .5); return position.length / 3 - 1; };
  random(seed);
  // The lid's outer rim: the lowest place where its front has come out fully.
  const rim = s => {
    const x = lerp(EYE.inner[0], EYE.outer[0], s), y0 = lidLine(x, true), zs = Array.from({ length: 13 }, (_, k) => front(x, y0 + .25 * k) ?? -Infinity), far = max(...zs), k = zs.findIndex(z => z > far - .35);
    return [x, y0 + .25 * k, zs[k] + .05];
  };
  for (const side of [1, -1]) {
    const face = (a, b, c) => index.push(...(side > 0 ? [a, b, c] : [a, c, b]));
    // The band: where the roots stand, a little over the eye.
    const steps = 12, rows = Array.from({ length: steps + 1 }, (_, k) => { const s = lerp(.1, 1.02, k / steps), [x, y, z] = rim(s), w = sin(PI * min(1, .12 + s * .8)); return [put(side, [x, y + .45 * w, z], [0, .5, 1]), put(side, [x + .5 * s, y - .35 * w, z + 1.3 * w], [0, .2, 1])]; });
    for (let k = 0; k < steps; k++) { const [a, b] = rows[k], [c, d] = rows[k + 1]; face(a, b, d); face(a, d, c); }
    for (let k = 0; k < count; k++) {
      const s = lerp(.1, 1, k / (count - 1)) + .008 * (random() - .5), root = rim(min(1, s)), long = lerp(5, 11.5, ease(-.1, 1, s)) * lerp(.8, 1.08, random()) * (k % 3 === 1 ? .76 : 1);
      const fan = lerp(-.4, 1.22, s ** 1.2) + .12 * (random() - .5), out = [sin(fan), cos(fan)], broad = lerp(.62, .84, s);
      const at = t => [root[0] + long * out[0] * (.16 * t + .66 * t * t), root[1] + long * (out[1] * (.1 * t + .6 * t * t) - .06 * t * (1 - t)), root[2] + long * .74 * t * (1 - .44 * t)];
      const cuts = [0, .36, .7], pairs = cuts.map(t => { const p = at(t), w = broad * (1 - .72 * t) / 2, nx = [out[1], -out[0]]; return [put(side, [p[0] - w * nx[0], p[1] - w * nx[1], p[2]], [0, -.3, 1]), put(side, [p[0] + w * nx[0], p[1] + w * nx[1], p[2]], [0, -.3, 1])]; });
      const tip = put(side, at(1), [0, -.3, 1]);
      for (let m = 0; m + 1 < pairs.length; m++) { const [a, b] = pairs[m], [c, d] = pairs[m + 1]; face(a, b, d); face(a, d, c); }
      face(pairs.at(-1)[0], pairs.at(-1)[1], tip);
    }
  }
  // The dark behind her teeth.
  const back = Array.from({ length: 7 }, (_, k) => { const x = 9 * (k - 3), z = 88 - .02 * x * x; return [put(1, [x, -10, z], [0, 0, 1]), put(1, [x, -27, z - 4], [0, 0, 1])]; });
  for (let k = 0; k < 6; k++) { const [a, b] = back[k], [c, d] = back[k + 1]; index.push(b, d, a, d, c, a); }
  return { position: Float64Array.from(position), normal: Float64Array.from(normal), uv: Float32Array.from(uv), index };
}

/** A fine ring through her left nostril. */
export function photoRing({ at = [11.2, 15.6, 103.4], radius = 4.95, wire = .46, turn = -.35, around = 26, sides = 6 } = {}) {
  const position = [], normal = [], uv = [], index = [];
  for (let i = 0; i <= around; i++) for (let j = 0; j <= sides; j++) {
    const a = 2 * PI * i / around, b = 2 * PI * j / sides, r = radius + wire * cos(b), n = [cos(a) * cos(b), sin(a) * cos(b), sin(b)];
    const spin = ([x, y, z]) => [x * cos(turn) + z * sin(turn), y, z * cos(turn) - x * sin(turn)];
    position.push(...toM(spin([r * cos(a), r * sin(a), wire * sin(b)]).map((v, k) => v + at[k]))); normal.push(...spin(n)); uv.push(.5, .5);
    if (i < around && j < sides) { const k = i * (sides + 1) + j; index.push(k, k + sides + 1, k + sides + 2, k, k + sides + 2, k + 1); }
  }
  return { position: Float64Array.from(position), normal: Float64Array.from(normal), uv: Float32Array.from(uv), index };
}

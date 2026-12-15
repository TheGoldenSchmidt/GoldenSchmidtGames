/**
 * Mili's chin-length bob with a wispy fringe, after the photo of her third face (mili-photo.mjs: measured there, made
 * here). One surface round the head gives the cut; on it lie a dark under layer, overlapping locks, fine lighter strands
 * and the wisps of the fringe, all opaque. Lengths in mm as in mili-photo.mjs, azimuths in degrees from the front.
 */
import * as T from "three";
import { PNG } from "pngjs";
import { bell, curve, ease } from "./mili-photo.mjs";

const { abs, cos, floor, max, min, PI, sign, sin } = Math;
const lerp = T.MathUtils.lerp, random = T.MathUtils.seededRandom;

// ---------- the cut ----------
/** The upright axis the distances are measured from (z); the crown lies a little before it. */
const AXIS = -15, CROWN = 6, AROUND = [0, 24, 38, 52, 70, 90, 135, 180];
/** The outer surface in rows from the crown to the ends: how far along a strand, then distance from the axis and height at each azimuth. */
const CUT = [
  [0, [0, 0, 0, 0, 0, 0, 0, 0], [195, 195, 195, 195, 195, 195, 195, 195]],
  [.07, [24, 24, 24, 24, 24, 24, 24, 24], [192.5, 192.5, 192.5, 192.5, 192, 192, 192, 191.5]],
  [.15, [52, 51, 50, 49, 48.5, 48, 48, 48], [186, 185.5, 185, 184.5, 184, 183.5, 183, 182.5]],
  [.24, [81, 79, 77, 74, 71.5, 70, 72, 75], [170, 169, 168, 167, 166, 165.5, 164.5, 163.5]],
  [.35, [104, 102, 98, 95, 92, 91, 95, 101], [141, 140, 139, 138, 137, 136, 134.5, 134]],
  [.46, [115, 113, 109, 106, 104.5, 104, 110, 116], [109, 108, 104, 101, 99, 98, 96, 95]],
  [.6, [121, 118, 113, 111, 113, 115.5, 118, 121], [64, 62, 60, 58, 57, 55, 52, 50]],
  [.75, [110, 109, 107.5, 109, 117, 121.5, 121, 120], [14, 14, 13, 12, 11, 10, 6, 5]],
  [.88, [105, 104, 103, 105, 114, 118.5, 114, 109], [-34, -34, -34, -35, -35, -36, -38, -38]],
  [.955, [98, 97, 96, 97, 104, 107.5, 102, 96], [-64, -64, -64, -64, -64, -64, -64, -64]],
  [1, [82, 81, 80, 82, 88, 91, 86, 81], [-82, -82, -82, -82, -81, -80, -78, -78]]
].map(([at, r, y]) => ({ at, r: curve(AROUND.map((a, i) => [a, r[i]])), y: curve(AROUND.map((a, i) => [a, y[i]])) }));
/** Where the curtain begins beside the fringe, and how far its strands move back below the temple to free the face. */
const PARTED = 24, LOWER = curve([[0, 0], [12, 17], [18, 34], [PARTED, 48], [40, 58], [60, 71], [90, 95], [180, 180]]);
/** Place `t` (0 crown … 1 end) on the strand that leaves the crown at `q` (positive: her left). */
function place(q, t) {
  const a = abs(q), y = curve(CUT.map(row => [row.at, row.y(a)]))(t);
  const turn = lerp(LOWER(a), a, ease(-45, 125, y)), r = curve(CUT.map(row => [row.at, row.r(turn)]))(t), angle = sign(q) * turn * PI / 180;
  return new T.Vector3(r * sin(angle), y, lerp(CROWN, AXIS, ease(0, .3, t)) + r * cos(angle));
}
/** The same place with the directions down the strand and across it, and the outward normal (up at the crown). */
function surface(q, t) {
  const p = place(q, t), along = place(q, min(1, t + .01)).sub(place(q, max(0, t - .01))), across = place(q + .5, max(.03, t)).sub(place(q - .5, max(.03, t)));
  return { p, along: along.normalize(), across: across.normalize(), normal: new T.Vector3().crossVectors(along, across).normalize().lerp(new T.Vector3(0, 1, 0), 1 - ease(.02, .07, t)).normalize() };
}
/** How far along the strand at `q` the height `y` is reached. */
function reach(q, y) { let lo = .2, hi = 1; for (let k = 0; k < 20; k++) { const t = (lo + hi) / 2; if (place(q, t).y > y) lo = t; else hi = t; } return lo; }

// ---------- strands ----------
/**
 * Everything bends at the same places along the strands (more of them where the cut curves): so the layers keep their
 * distance and do not cut through each other.
 */
const KNOTS = [.06, .13, .19, .26, .34, .43, .52, .61, .7, .79, .87, .935];
/** One tile of the texture covers this many mm across the strands. */
const TILE = 62;
/**
 * The fringe's main wisps as in the photo: azimuth, height of the tip, width. Finer ones fill in
 * between them.
 */
const FRINGE = [[-23.6, 50, 9], [-21.6, 57, 8], [-18.6, 69, 9], [-15.6, 64, 8.5], [-12.4, 68, 7], [-9.2, 62.5, 8.5], [-5.4, 66, 7], [-3, 72, 5],
  [1.4, 61, 7.5], [3.7, 66, 6.5], [6.4, 72, 5], [10.4, 76, 5.5], [14.2, 74, 7], [18, 72, 8], [21, 63, 8], [23.4, 52, 9]];

/** Returns points (m) with normals, u across and `tones` along the strands (0 root … 1 tip), light and dark in `values`. */
export function bob() {
  const pos = [], normal = [], uv = [], index = [], tones = [], values = [];
  const point = (p, n, u, tone, value) => { pos.push(p.x / 1000, 1.6 + p.y / 1000, p.z / 1000); normal.push(n.x, n.y, n.z); uv.push(u, 0); tones.push(tone); values.push(value); return tones.length - 1; };

  // Under layer: closed and dark, seen between the locks and from below (below the ears its faces look inwards, so that
  // no light from the front falls on them). In front it ends jagged at the hairline.
  const INSIDE = .42, vec = i => new T.Vector3(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  function face(a, b, c, towards) { const n = vec(b).sub(vec(a)).cross(vec(c).sub(vec(a))); if (n.lengthSq() > 0) index.push(a, ...(n.dot(towards) < 0 ? [c, b] : [b, c])); }
  function sheet(qs, end, value) {
    const ends = qs.map(end), common = KNOTS.filter(t => t < min(...ends) - .01);
    const grid = qs.map((q, i) => [0, ...common, ends[i]].map(t => {
      const { p, normal: n } = surface(q, t), inner = t > INSIDE;
      return { n, inner, i: point(p.addScaledVector(n, -1.5 * ease(.03, .2, t)), inner ? n.clone().multiplyScalar(-.4).setY(-1).normalize() : n, q * 1.9 / TILE, t, value(t)) };
    }));
    for (let i = 0; i + 1 < qs.length; i++) for (let j = 0; j + 1 < grid[i].length; j++) {
      const [a, b, c, d] = [grid[i][j], grid[i + 1][j], grid[i][j + 1], grid[i + 1][j + 1]], towards = d.inner ? d.n.clone().negate() : d.n;
      face(a.i, c.i, b.i, towards); face(b.i, c.i, d.i, towards);
    }
  }
  const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n));
  const shade = t => lerp(.7, .4, ease(.2, .6, t));
  random(7);
  const jag = Array.from({ length: 64 }, () => random());
  for (const side of [1, -1]) sheet(steps(PARTED + 1, 180, 17).map(q => side * q), (q, i) => .94 + .02 * (i % 2), shade);
  sheet(steps(-PARTED - 1, PARTED + 1, 30), (q, i) => reach(q, (i % 2 ? 131 : 118) + 8 * jag[i]), () => .7);

  /**
   * A lock on the surface: from `from` to `to` along it, `width` at its widest, lifted by `lift`, rounded across and
   * running out to a point (or to `blunt` of its width, its corners cut back by `chisel`). `drift`: how its azimuth
   * changes on the way (degrees). `shingle`: one edge higher than the other, so that neighbours overlap like tiles
   * instead of cutting each other; `dip`: how far its edges sink otherwise. `rise`: share of its length it grows in,
   * `tip`: how much lighter it ends.
   */
  function lock({ q, from = .004, to, width, lift = 1.5, drift = () => 0, value = 1, tone = t => t, u = random(), taper = .78, blunt = 0, chisel = [0, 0], sides = 2, spread = 34, shingle = 0, dip = 1, rise = 0, tip = 1 }) {
    let last = null;
    const ts = [from, ...KNOTS.filter(t => t > from + .015 && t < to - .015), to], rows = ts.length - 1;
    for (let j = 0; j <= rows; j++) {
      const t = ts[j], s = (t - from) / (to - from), middle = surface(q + drift(s), t), single = (j === rows && !blunt) || (!j && rise);
      const half = .5 * width * min(1, .12 + Math.hypot(middle.p.x, middle.p.z - AXIS) / 96) * (1 - (1 - blunt) * ease(taper, 1, s) ** 1.3) * (rise ? ease(0, rise, s) : 1), up = (typeof lift === "function" ? lift(s) : lift) * ease(0, .12, t), row = [];
      for (let i = 0; i <= (single ? 0 : sides); i++) {
        const e = single ? 0 : 2 * i / sides - 1, tilt = e * spread * PI / 180, { p, normal: n, across } = j === rows && e ? surface(q + drift(s), t - chisel[e < 0 ? 0 : 1]) : middle;
        const at = p.clone().addScaledVector(across, e * half).addScaledVector(n, up + e * shingle * ease(0, .2, t) - (shingle ? 0 : abs(e) * min(dip, half)));
        row.push(point(at, n.clone().multiplyScalar(cos(tilt)).addScaledVector(across, sin(tilt)).normalize(), u + e * half / TILE, tone(t), value * (1 - .2 * abs(e)) * lerp(1, tip, ease(.4, 1, s))));
      }
      if (last) for (let i = 0; i + 1 < max(last.length, row.length); i++) {
        const n = middle.normal;
        if (row.length === 1) face(last[i], row[0], last[i + 1], n);
        else if (last.length === 1) face(last[0], row[i], row[i + 1], n);
        else { face(last[i], row[i], last[i + 1], n); face(last[i + 1], row[i], row[i + 1], n); }
      }
      last = row;
    }
  }

  // The curtain. Below: broad locks side by side, cut blunt. Above: narrower ones at all lengths, gathering in tufts.
  random(11);
  for (const side of [1, -1]) for (let k = 0; k < 19; k++) {
    const q = side * lerp(PARTED + 2, 178, (k + .5 * random()) / 18.5), swing = 2.5 * (random() - .5);
    lock({ q, to: lerp(.955, .985, random()), width: lerp(19, 23, random()), lift: 1, shingle: .9 * side, value: lerp(.66, .88, random()), drift: s => swing * s * s, taper: .88, blunt: .62, chisel: [.004 + .018 * random(), .004 + .018 * random()] });
  }
  random(17);
  const TUFT = 14, upper = [];
  for (const side of [1, -1]) for (let k = 0; k < 26; k++) upper.push(side * lerp(PARTED + 1, 179, (k + .8 * random()) / 25.8));
  for (const q of upper) {
    const tuft = (floor(q / TUFT) + .5) * TUFT - q, swing = .35 * tuft + 4 * (random() - .5), phase = 6 * random(), wave = lerp(.5, 1.6, random()), height = lerp(2.9, 3.7, random());
    lock({ q, to: lerp(.94, 1, random()), width: lerp(7, 14, random()), lift: height, dip: .8, value: lerp(.82, 1.08, random()), drift: s => swing * s * s + wave * sin(phase + 5 * s) * ease(.1, .5, s), taper: lerp(.78, .88, random()), blunt: .3, chisel: [.01 + .02 * random(), .01 + .02 * random()] });
  }
  // Fine strands over them, some parting from the ends.
  random(23);
  for (let k = 0; k < 28; k++) {
    const q = (k % 2 ? -1 : 1) * lerp(PARTED + 1, 176, (floor(k / 2) + random()) / 14), phase = 6 * random(), out = 2.5 * random() ** 2, swing = 9 * (random() - .5);
    lock({ q, from: lerp(.05, .22, random()), to: lerp(.9, 1, random()), width: lerp(2.6, 5, random()), lift: s => lerp(2, 4.3, ease(0, .25, s)) + out * ease(.7, 1, s), dip: 2.2, rise: .12, value: lerp(.96, 1.16, random()),
      drift: s => swing * s * s + 1.8 * sin(phase + 4 * s) * ease(0, .5, s), taper: .6 });
  }
  // Strands framing the face: from the temple along the cheek, ending between cheekbone and jaw.
  random(31);
  for (const side of [1, -1]) for (let k = 0; k < 7; k++) {
    const bend = 2.5 * (random() - .5);
    lock({ q: side * (PARTED - 2 + 1.1 * k), from: .2, to: lerp(.7, .96, (k + random()) / 7), width: lerp(4, 8, random()), lift: 5.2 + .4 * k, dip: .3, value: lerp(.8, 1.06, random()), taper: .5, rise: .2,
      drift: s => side * (bend * s * s - 1.2 * sin(2.5 * s)) });
  }

  // The fringe: main wisps and many fine ones of all lengths between them.
  random(43);
  for (const [q, y, width] of FRINGE) {
    const bend = 4 * (random() - .5), from = q + 2.2 * (random() - .5);
    lock({ q: from, from: .12 + .1 * random(), to: reach(q, y - 3), width: .68 * width, lift: s => 1.4 + 3 * ease(0, .5, s), dip: .6, rise: .25, value: lerp(.84, 1.04, random()), tone: t => .9 * t, tip: 1.4, taper: .48, drift: s => (q - from) * s + bend * s * (1 - s) });
  }
  for (let k = 0; k < 48; k++) {
    const near = FRINGE[floor(random() * FRINGE.length)][0], q = lerp(lerp(-PARTED, PARTED, (k + random()) / 48), near, .25), bend = 7 * (random() - .5);
    lock({ q, from: .17 + .1 * random(), to: reach(q, lerp(100, 57, random() ** .7)), rise: .3, width: lerp(1.3, 3.4, random()), lift: 1.2 + 1.6 * random(), dip: .3, value: lerp(.76, 1.02, random()), tone: t => .9 * t, tip: 1.4, taper: .35, sides: 1, drift: s => bend * s * s });
  }
  return { pos, normal, uv, index, tones, values };
}

// ---------- texture ----------
/** Smooth noise over a circle of `n` places (repeats after one turn), −1 … 1. */
const hash = (i, s) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(s + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const ring = (x, n, s) => { const p = (x - floor(x)) * n, i = floor(p), f = p - i; return lerp(hash(i, s), hash((i + 1) % n, s), f * f * (3 - 2 * f)); };
/**
 * A band per hair colour, root at the top: fine strands across, dark at the root, lengths in the colour's own tone and
 * sun-lightened streaks from the middle down. `margin`: plain edge of each band (so the colours do not run together).
 */
export function bobMap(colors, { margin, toLinear, toSrgb }) {
  const w = 256, h = 256, out = new PNG({ width: w, height: h * colors.length });
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const v = min(1, max(0, ((y + .5) / h - margin) / (1 - 2 * margin))), u = x / w + .004 * sin(2 * PI * (v * 1.3 + x / w));
    const grain = .5 * ring(u, 23, 1) + .55 * ring(u, 61, 2) + .6 * ring(u, 118, 3);
    const streak = ease(-.1, .95, .5 * ring(u, 7, 4) + .85 * ring(u, 31, 5)) * ease(.2, .75, v), sheen = bell((v - .36) / .12);
    const light = 1 + .3 * grain + .14 * sheen * (.6 + .6 * ring(u, 61, 2));
    colors.forEach(({ root, length, shine }, k) => {
      const rgb = [0, 1, 2].map(i => lerp(lerp(toLinear(root[i]), toLinear(length[i]), ease(0, .5, v)), toLinear(shine[i]), .62 * streak) * light);
      out.data.set([...rgb.map(toSrgb), 255], 4 * ((k * h + y) * w + x));
    });
  }
  return out;
}

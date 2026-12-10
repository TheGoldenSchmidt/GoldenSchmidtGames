/**
 * Paint of "hot Mili (Claude)" from each texel's place on the source body (coordinates of
 * mili-body.mjs, before the shape changes, so the paint follows them): make-up after the
 * reference picture (arched brows, liner with a wing, lid shadow, blush, lips, a mole on her
 * left cheek), the scalp under the hair, nails, and two fine-line tattoos (a rose with leaves on
 * her left upper arm, a flower vine on her right forearm).
 *
 * Each function takes a place [x, y, z] and the colour so far ([r, g, b], 0–255) and returns the
 * new colour.
 */
import { clamp, smoothstep, noise3 } from "./sdf-model.mjs";
import { bell, lineAt, MOUTH } from "./mili-body.mjs";

const mixc = (a, b, t) => a.map((v, k) => v + (b[k] - v) * clamp(t, 0, 1));
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Distance to a polyline and the position along it (0…1) plus the interpolated third value of its points. */
function alongLine(points, x, y) {
  let best = Infinity, along = 0, value = 0, total = 0;
  const lengths = [0];
  for (let k = 1; k < points.length; k++) { total += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]); lengths.push(total); }
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0, a0 = 0] = points[k], [x1, y1, a1 = 0] = points[k + 1], dx = x1 - x0, dy = y1 - y0;
    const t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
    if (d < best) { best = d; along = (lengths[k] + t * (lengths[k + 1] - lengths[k])) / total; value = a0 + (a1 - a0) * t; }
  }
  return { d: best, along, value };
}

// ---------- face (left side; the right mirrors) ----------
/** Upper and lower lid margin of the left eye (source), inner → outer corner. */
export const UPPER = [[.0177, 1.6528], [.0233, 1.6597], [.0274, 1.6613], [.0332, 1.6621], [.0397, 1.6623], [.046, 1.6619], [.0493, 1.6609], [.0517, 1.6569]];
const LOWER = [[.0177, 1.6528], [.025, 1.6485], [.0304, 1.6483], [.037, 1.6482], [.0408, 1.6486], [.046, 1.6494], [.0501, 1.653], [.0517, 1.6569]];
const OUTER = UPPER[UPPER.length - 1], WING_TIP = [.0702, 1.6688];
/** Brow centre line with its half thickness: a full head, a high arch at two thirds, a fine tail. */
const BROW = [[.0118, 1.6718, .0056], [.021, 1.6748, .0054], [.031, 1.6782, .005], [.0405, 1.6815, .0044], [.048, 1.6834, .0037], [.0538, 1.682, .0029], [.0595, 1.678, .002], [.065, 1.672, .0011], [.0702, 1.6655, .0003]];
/** Lip outline (source): top of the upper lip (with the cupid's bow) and bottom of the lower lip. */
const LIP_TOP = [[0, 1.5931], [.0032, 1.5948], [.0062, 1.5959], [.012, 1.5938], [.019, 1.5906], [.0255, 1.5866]];
const LIP_BOTTOM = [[0, 1.5728], [.008, 1.5735], [.016, 1.5768], [.022, 1.5822], [.0255, 1.5866]];
/** Mole on her left cheek, below the outer corner of the eye. */
const MOLE = [.0548, 1.6335, .0705];

/**
 * Scalp (source place): `above` the height over the hairline (a centre part, low at the temples
 * and behind the ears), `ear` 1 on the ears (they stay skin, the hairline runs around them).
 */
export function scalp([x, y, z]) {
  const ax = Math.abs(x), theta = Math.atan2(ax, z + .01), at = [[0, 1.738], [.5, 1.726], [.85, 1.703], [1.15, 1.684], [1.4, 1.648], [1.75, 1.62], [2.3, 1.56], [3.2, 1.55]];
  const line = lineAt(at, theta) + .0012 * noise3(x * 900, y * 300, z * 900);
  const ear = smoothstep(.071, .075, ax) * smoothstep(1.6, 1.612, y) * (1 - smoothstep(1.7, 1.712, y)) * smoothstep(-.056, -.046, z) * (1 - smoothstep(.004, .012, z));
  return { above: y - line, ear };
}

export function paintFace([x, y, z], c, C) {
  const ax = Math.abs(x), front = z > .02;
  // Scalp under the hair.
  {
    const { above, ear } = scalp([x, y, z]), hair = smoothstep(-.0025, .0025, above) * (1 - ear);
    if (hair > 0) c = mixc(c, mixc(C.hairRoot, C.scalp, .35 + .3 * hash(x * 4000, y * 4000)), hair);
  }
  if (!front) return c;
  // Even skin below the eyes (the source map has dark circles there), a touch lighter.
  {
    const glow = bell(Math.hypot((ax - .034) / 1.6, y - 1.634), 0, .012) * smoothstep(1.6485, 1.6455, y);
    if (glow > 0) c = mixc(c, C.skin.map(v => Math.min(255, v * 1.04)), .85 * glow);
  }
  // Soft warm shadow on the lid, deeper towards the outer corner, up into the crease.
  const upper = lineAt(UPPER, ax), lower = lineAt(LOWER, ax);
  if (ax > .012 && ax < .072 && y > upper - .001 && y < upper + .018) {
    const lid = bell(y - upper, .004, .0075) * smoothstep(.014, .03, ax) * (1 - smoothstep(.064, .072, ax));
    c = mixc(c, C.shadow, .42 * lid * (.6 + .4 * smoothstep(.03, .055, ax)));
  }
  // Brows: dark and full, fine hair strokes along the brow.
  {
    const { d, along, value: half } = alongLine(BROW, ax, y);
    const strokes = .93 + .07 * noise3(ax * 3000 * (1 - along * .3), (y - ax * .4) * 700, 3);
    const edge = half + .00025 * noise3(ax * 2200, y * 2200, 7);
    // The head starts square, feathered by short upward hairs (no round cap before it).
    const head = smoothstep(BROW[0][0] - .0002, BROW[0][0] + .0016 + .0012 * noise3(y * 2600, 1, 5), ax);
    const a = (1 - smoothstep(edge - .0005, edge + .0002, d)) * head * strokes;
    if (a > 0) c = mixc(c, C.brow, a * (.86 + .14 * smoothstep(0, .15, along)));
  }
  // Upper liner: thin at the inner corner, thicker outside, then the wing up to its tip.
  if (ax > .015 && ax < .072 && y > lower - .002 && y < upper + .006) {
    const t = clamp((ax - UPPER[0][0]) / (OUTER[0] - UPPER[0][0]), 0, 1), thick = .0008 + .0024 * t ** 1.3;
    let a = ax <= OUTER[0] ? (1 - smoothstep(thick - .0003, thick + .0002, y - upper)) * smoothstep(-.0012, -.0004, y - upper) * smoothstep(.0205, .025, ax) : 0;
    // Wing: between the line from the outer corner to the tip and the lid line extended to it.
    if (ax > OUTER[0] - .006) {
      const s = clamp((ax - OUTER[0]) / (WING_TIP[0] - OUTER[0]), 0, 1);
      const bottom = OUTER[1] + (WING_TIP[1] - OUTER[1]) * s - .0002, top = OUTER[1] + .0046 * (1 - s) ** .8 + (WING_TIP[1] - OUTER[1]) * s;
      const inside = smoothstep(bottom - .0003, bottom + .0002, y) * (1 - smoothstep(top - .0003, top + .0002, y)) * (ax < WING_TIP[0] ? 1 : 0);
      a = Math.max(a, inside * (ax >= OUTER[0] - .002 ? 1 : smoothstep(OUTER[0] - .006, OUTER[0] - .002, ax)));
    }
    // Lower lash line on the outer half, smudged.
    if (ax > .03 && ax <= OUTER[0] + .001) a = Math.max(a, .55 * smoothstep(.03, .045, ax) * (1 - smoothstep(.0003, .0011, Math.abs(y - lower + .0005))));
    if (a > 0) c = mixc(c, C.liner, a);
  }
  // Blush on the apples of the cheeks.
  c = mixc(c, C.blush, .3 * bell(Math.hypot((ax - .048) / 1.3, y - 1.614), 0, .011) * smoothstep(.045, .07, z));
  c = mixc(c, C.blush, .16 * bell(Math.hypot(ax, y - 1.614), 0, .007) * smoothstep(.095, .11, z));
  // Lips: overlined a little, darker at the border, a highlight on the lower lip.
  if (ax < .03 && y > 1.565 && y < 1.6) {
    const top = lineAt(LIP_TOP, ax), bottom = lineAt(LIP_BOTTOM, ax);
    const inLip = smoothstep(bottom - .0006, bottom + .0004, y) * (1 - smoothstep(top - .0004, top + .0006, y)) * (1 - smoothstep(MOUTH.half - .001, MOUTH.half + .001, ax));
    if (inLip > 0) {
      const border = Math.min(Math.abs(y - top), Math.abs(y - bottom)), deep = smoothstep(.0035, .0005, border);
      let lip = mixc(y > lineAt(MOUTH.top, ax) ? C.lipUpper : C.lips, C.lipLine, .35 * deep);
      // Where the lips meet (their edges in the source): a darker line; the lower lip catches light in the middle.
      const edge = Math.max(lineAt(MOUTH.bottom, ax) - y, y - lineAt(MOUTH.top, ax));
      lip = mixc(lip, C.lipLine, .4 * (1 - smoothstep(.0002, .0005, edge)));
      lip = mixc(lip, C.lipShine, .45 * bell(ax, 0, .009) * bell(y, 1.5795, .0028));
      c = mixc(c, lip, inLip);
    }
  }
  // The corners of the mouth: a fine dark crease where the lips meet, running out a little.
  if (ax > MOUTH.half - .004 && ax < MOUTH.half + .004 && Math.abs(y - MOUTH.corner) < .002) {
    const along = smoothstep(MOUTH.half + .004, MOUTH.half + .0005, ax), line = 1 - smoothstep(.0003, .0009, Math.abs(y - MOUTH.corner));
    c = mixc(c, C.lipLine, .55 * along * line);
  }
  // Mole on her left cheek.
  if (x > 0) c = mixc(c, C.mole, 1 - smoothstep(.0007, .0012, Math.hypot(x - MOLE[0], y - MOLE[1], z - MOLE[2])));
  return c;
}

// ---------- body ----------
/** Arm frame of the T-pose: the arm runs along ±X at shoulder height. */
const ARM_AXIS = { y: 1.418, z: -.055 };

/**
 * Tattoo line art in centimetres on an unrolled arm: s along the arm (from the elbow towards the
 * shoulder, or from the wrist towards the elbow), t around it (0 on the outer side).
 */
const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const spiral = (cx, cy, r0, r1, turns, a0 = 0) => Array.from({ length: 40 }, (_, i) => { const t = i / 39, a = a0 + t * turns * 2 * Math.PI, r = r0 + (r1 - r0) * t; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
/** A leaf: two arcs between base and tip plus a centre vein. */
function leaf([bx, by], angle, length, width) {
  const ca = Math.cos(angle), sa = Math.sin(angle), at = (u, v) => [bx + u * ca - v * sa, by + u * sa + v * ca];
  const side = k => Array.from({ length: 11 }, (_, i) => { const u = i / 10; return at(u * length, k * width * Math.sin(Math.PI * u) * (1 - .25 * u)); });
  return [side(1), side(-1), Array.from({ length: 6 }, (_, i) => at(i / 5 * length * .85, 0))];
}
const curve = points => { const out = []; for (let k = 0; k < points.length - 1; k++) { const [a, b] = [points[k], points[k + 1]]; for (let i = 0; i < 6; i++) out.push([a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6]); } out.push(points[points.length - 1]); return out; };
/** A rose seen from the side: a spiral heart, cupped petals around it and two outer petals. */
function rose(cx, cy, k) {
  return [
    spiral(cx, cy + .15 * k, .12 * k, .55 * k, 1.4, 1.2),
    arc(cx, cy - .05 * k, .95 * k, 200, 340), arc(cx - .55 * k, cy + .25 * k, .75 * k, 75, 230), arc(cx + .55 * k, cy + .25 * k, .75 * k, -50, 105),
    arc(cx, cy - .35 * k, 1.45 * k, 195, 345), arc(cx - 1.05 * k, cy - .1 * k, .8 * k, 140, 260), arc(cx + 1.05 * k, cy - .1 * k, .8 * k, -80, 40),
    arc(cx, cy + .55 * k, .5 * k, 20, 160)
  ];
}
/** Rose tattoo of her left upper arm: a rose with leaves, a bud and a stem towards the elbow. */
const ROSE = [
  ...rose(0, 11.2, 1.25),
  curve([[0, 9.2], [-.3, 7.8], [.2, 6.4], [.1, 4.6], [-.4, 3.2]]),
  ...leaf([-.1, 8.3], 2.6, 2.4, .7), ...leaf([.15, 7.2], .5, 2.2, .65), ...leaf([.05, 5.2], 2.9, 1.9, .55),
  ...rose(-.55, 2.6, .62), ...leaf([-.3, 3.6], .25, 1.5, .45)
];
/** Flower vine of her right forearm: a thin stem with leaves and two small blossoms. */
function blossom(cx, cy, r) { return Array.from({ length: 5 }, (_, i) => arc(cx + r * .9 * Math.cos(i * 1.2566 + .3), cy + r * .9 * Math.sin(i * 1.2566 + .3), r * .62, (i * 72 + 17) - 120, (i * 72 + 17) + 120, 10)).concat([arc(cx, cy, r * .22, 0, 360, 10)]); }
const VINE = [
  curve([[.4, 2.5], [-.4, 5], [.5, 7.5], [-.2, 10], [.6, 12.5], [.2, 14.5]]),
  ...leaf([.1, 4.2], .7, 1.3, .38), ...leaf([-.2, 5.6], 2.5, 1.2, .35), ...leaf([.3, 8.3], .5, 1.25, .36), ...leaf([-.1, 9.4], 2.7, 1.1, .33), ...leaf([.4, 11.6], .6, 1.0, .3),
  ...blossom(-.9, 6.6, .75), ...blossom(.9, 13.1, .6), curve([[-.2, 6.1], [-.8, 6.4]]), curve([[.45, 12.6], [.85, 12.9]])
];
/** Distance in cm to the nearest stroke of a drawing. */
function inkDistance(drawing, s, t) {
  let best = Infinity;
  for (const line of drawing) {
    for (let k = 0; k < line.length - 1; k++) {
      const [x0, y0] = line[k], [x1, y1] = line[k + 1], dx = x1 - x0, dy = y1 - y0;
      if (Math.min(x0, x1) - .3 > t || Math.max(x0, x1) + .3 < t || Math.min(y0, y1) - .3 > s || Math.max(y0, y1) + .3 < s) continue;
      const u = clamp(((t - x0) * dx + (s - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      best = Math.min(best, Math.hypot(t - x0 - u * dx, s - y0 - u * dy));
    }
  }
  return best;
}

/** Tattoo regions on the T-posed arms: where they lie and how the arm is unrolled there. */
export const TATTOOS = [
  // Her left upper arm, outer side (up in the T-pose, a little to the back): from 4 cm above the elbow.
  { name: "rose", side: 1, from: .392, to: .2, angle: -20, drawing: ROSE, scale: 1, width: .055 },
  // Her right forearm, the thumb side (forwards in the T-pose): from 3 cm before the wrist.
  { name: "vine", side: -1, from: .615, to: .43, angle: 75, drawing: VINE, scale: 1, width: .05 }
];
/** Unrolled place on a tattoo's arm (cm): along the arm from its start, around it from the outer side. */
export function tattooCoords(tattoo, [x, y, z]) {
  const along = (tattoo.from - Math.abs(x) * 1) * 100 * Math.sign(tattoo.from - tattoo.to);
  const a = Math.atan2(z - ARM_AXIS.z, y - ARM_AXIS.y) * 180 / Math.PI * tattoo.side - tattoo.angle;
  const r = Math.hypot(z - ARM_AXIS.z, y - ARM_AXIS.y);
  const around = ((a + 540) % 360 - 180) * Math.PI / 180 * r * 100;
  return { s: along, t: around };
}
export function paintTattoo(tattoo, place, c, C) {
  if (Math.sign(place[0]) !== tattoo.side) return c;
  const { s, t } = tattooCoords(tattoo, place);
  if (s < 0 || s > 16 || Math.abs(t) > 6) return c;
  const d = inkDistance(tattoo.drawing, s, t);
  const a = 1 - smoothstep(.035, .075, d);
  return a > 0 ? mixc(c, C.ink, .85 * a) : c;
}

/** High side ponytail. Local coordinates in mm, measured from the v4 chin plane (+Z forward).
 * All locks share one skinned mesh and one strand texture. No additional render passes. */
import * as T from "three";
import { PNG } from "pngjs";

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const ease = (lo, hi, x) => T.MathUtils.smoothstep(x, lo, hi);
const curve = points => new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
const honey = new T.Color(0xffce96), root = new T.Color(0x512d1b);
/** Vertex colour from root to tip; `tone` and `value` keep the two parts apart for hair coloured by texture. */
const shade = (t, value) => Object.assign(root.clone().lerp(honey, t).multiplyScalar(value), { tone: t, value });

/** `rows`, `sides`: how finely the twelve big locks of the tail are cut. */
export function ponytail({ rows: tailRows = 34, sides: tailSides = 6 } = {}) {
  const pos = [], col = [], uv = [], index = [], tones = [], values = [];
  function strip(rows, sides, point) {
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
      const [p, color, u, v] = point(j / rows, i / sides);
      const n = pos.length / 3;
      pos.push(p.x / 1000, 1.6 + p.y / 1000, p.z / 1000);
      col.push(color.r, color.g, color.b); tones.push(color.tone); values.push(color.value);
      uv.push(u, v);
      if (i && j) index.push(n - sides - 2, n - 1, n, n - sides - 2, n, n - sides - 1);
    }
  }

  // Swept panels from the temples and nape towards the same high tie, part just off centre.
  const tie = [-19, 170, -80];
  const guides = [
    [[0, 117, 84], [0, 157, 77], [0, 187, 39], [0, 191, -22], [0, 174, -80]],
    [[34, 117, 75], [43, 149, 67], [50, 173, 21], [45, 181, -37], [12, 168, -81]],
    [[62, 99, 51], [76, 134, 43], [78, 154, -7], [67, 156, -61], [17, 162, -86]],
    [[73, 72, 32], [91, 94, 23], [96, 114, -26], [80, 133, -81], [18, 159, -88]],
    [[79, 37, 15], [95, 55, 6], [101, 80, -39], [77, 112, -94], [14, 156, -91]],
    [[77, 23, -10], [96, 35, -39], [90, 62, -77], [62, 98, -110], [11, 150, -94]],
    [[70, -9, -32], [82, 6, -61], [76, 47, -99], [51, 96, -116], [8, 148, -97]],
    [[45, -23, -61], [56, 4, -93], [45, 44, -119], [32, 99, -122], [5, 147, -99]],
    [[0, -32, -65], [0, -2, -105], [0, 46, -124], [0, 100, -128], [0, 145, -100]]
  ].map(curve);
  for (const sign of [-1, 1]) strip(12, 40, (t, u) => {
    const s = u * 8, i = Math.min(7, Math.floor(s));
    const p = guides[i].getPoint(t).lerp(guides[i + 1].getPoint(t), s - i);
    const wave = cos(u * tau * 11 + t * 1.2), width = sin(t * PI);
    p.x = sign * p.x + 4 * (1 - t) * (1 - u) - 19 * t ** 3;
    const radial = new T.Vector3(p.x, p.y - 65, p.z + 12).normalize();
    p.addScaledVector(radial, -3 + 5 * ease(0, .13, t) + width * (4 + 1.7 * wave));
    return [p, shade(.025 + .45 * ease(.01, .7, t), .8 + .17 * wave), 3 * u + .08 * sin(PI * t) * sin(tau * u * 2), t];
  });

  // A flattened curling lock with a tapered end. Parallel-transport the cross section
  // so highlights stay continuous when the tangent changes direction over the shoulder.
  function lock(path, rows, sides, width, flat, tone, twist, seed) {
    const strand = curve(path), frames = strand.computeFrenetFrames(rows, false);
    strip(rows, sides, (t, u) => {
      const j = Math.round(rows * t), p = strand.getPointAt(t), r = width(t), a = tau * u + twist * t;
      p.addScaledVector(frames.normals[j], r * cos(a));
      p.addScaledVector(frames.binormals[j], flat * r * sin(a));
      return [p, tone(t, u), seed + u * .64, t * 1.5];
    });
  }

  // Full flowing tail and overlapping waves over her right shoulder.
  const tail = [tie, [-58, 204, -104], [-104, 170, -124], [-121, 95, -103], [-139, 14, -52],
    [-126, -54, 12], [-129, -119, 86], [-103, -176, 145], [-120, -235, 190], [-98, -293, 208], [-131, -369, 208]];
  for (let k = 0; k < 12; k++) {
    const angle = k * 2.4, core = k === 0;
    const path = tail.map(([x, y, z], i) => {
      const t = i / 10, a = angle + t * 2.7;
      const r = core ? 0 : (k < 7 ? 23 : 36) * ease(-.6, 1.8, i);
      return [x + r * cos(a) + 15 * sin(i * 1.6 + angle) * (.5 + t),
        y + r * sin(a) * (1 - ease(1, 4, i)) + t ** 4 * (28 + 41 * cos(angle)),
        z + r * sin(a) * ease(1, 4, i) + 12 * cos(i * 1.5 + angle) * t];
    });
    path[0] = tie;
    const radius = core ? 32 : k < 7 ? 23 : 10;
    lock(path, tailRows, tailSides, t => radius * (.52 + .48 * ease(0, .13, t)) * (1 - .99 * ease(.61, 1, t)),
      core ? .9 : .61, (t, u) => shade(.46 + .53 * ease(0, .47, t), (.72 + .26 * cos(angle)) * (.9 + .1 * cos(tau * u))), 3 * sin(angle), .31 * k);
  }

  // The face-framing pieces separate from the roots, sweep outside the brow and turn
  // back in below the cheek. Finer ribbons follow the curl without covering the eyes.
  for (const sign of [-1, 1]) {
    const fringe = [[9, 146, 67], [32, 144, 86], [56, 111, 86], [69, 76, 80], [85, 39, 62],
      [81, 1, 63], [73, -35, 72], [89, -87, 88], [74, -126, 91]];
    for (let k = 0; k < 3; k++) {
      const path = fringe.map(([x, y, z], i) => [sign * (x + (k === 1 ? 9 : k === 2 ? -7 : 0) + 3 * sin(i + sign)) + 6 * (1 - ease(0, 3, i)),
        y - (sign < 0 ? 29 : 0) * (i / 8) ** 2 + k * i, z + 4 * sin(k * i) - 2 * k]);
      lock(path, 23, 5, t => (k === 0 ? 14 : 4) * (1 - .99 * ease(.12, 1, t)), .46,
        (t, u) => shade(.07 + .92 * ease(0, .38, t), .87 + .12 * cos(tau * u)), 2.5 * sign, .45 * k);
    }
  }
  // A few light, narrow wisps break up the silhouette at the outside of the tail.
  for (let k = 0; k < 4; k++) {
    const path = tail.map(([x, y, z], i) => [
      x - (27 + 6 * k + 5 * sin(i * 2 + k)) * ease(0, 2, i),
      y - k * i, z + (20 - k * 11) * ease(0, 3, i)
    ]);
    lock(path, 26, 3, t => (1 - .99 * t) * (2.5 + .5 * k), .58, t => shade(.35 + .6 * t, .97), 1.2, .14 * k);
  }

  // A wound lock encircles the tie and covers the meeting point of the panels.
  lock([[0, 157, -71], tie, [-36, 185, -90]], 5, 12, t => 24 + 3 * sin(PI * t), 1,
    t => shade(.35, .7 + .25 * sin(t * PI)), 1.5, 0);

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return { pos, normal: geo.attributes.normal.array, uv, col, index, tones, values };
}

/** A repeating grain running along the locks. The vertex tint supplies dark roots and highlights. */
export function strandMap() {
  const texture = new PNG({ width: 256, height: 256 });
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const v = tau * y / 256, u = tau * x / 256 + .012 * sin(v + x * .02);
    const l = 218 + 13 * sin(7 * u + .3 * cos(v)) + 17 * sin(33 * u) + 13 * cos(61 * u) + 14 * sin(86 * u + sin(v)) + 8 * sin(2 * v);
    texture.data.set([Math.min(255, l + 9), Math.min(255, l), Math.min(255, l - 9), 255], 4 * (y * 256 + x));
  }
  return texture;
}

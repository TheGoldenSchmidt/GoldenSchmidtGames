/** Portrait sculpt in the v4 bind pose (+Z forward). Distances below in mm, heights relative to 1.60 m. */
import * as T from "three";
import { PNG } from "pngjs";

const ease = (lo, hi, t) => T.MathUtils.smoothstep(t, lo, hi);
const bell = d => Math.exp(-d * d);

// The original left eye slopes down, the right one slopes up. Level their inner corners,
// lift both outer corners and let the upper lids rest further over the irises.
function eyeLine(p) {
  const x = Math.abs(p.x), y = p.y;
  const weight = ease(6, 20, x) * (1 - ease(54, 72, x)) * bell((y - 49) / 17) * ease(57, 73, p.z);
  const tilt = p.x > 0 ? .16 * (x - 29) : -.007 * (x - 30) - 1.4;
  p.y += weight * (tilt - .22 * (y - (p.x > 0 ? 48 : 51)));
  p.y -= 4.5 * ease(16, 36, y) * (1 - ease(60, 106, y)) * ease(35, 69, p.z);
  return p;
}

const closest = (p, collar) => collar.reduce((a, b) => p.distanceToSquared(a.point) < p.distanceToSquared(b.point) ? a : b);

export function sculptPortrait(reshape, collar) {
  const head = reshape("Head_Skin", p => {
    if (p.y < 1.52) {
      const match = closest(p, collar);
      const blend = 1 - ease(1.4925, 1.52, p.y);
      p.x = T.MathUtils.lerp(p.x, match.point.x, blend);
      p.z = T.MathUtils.lerp(p.z, match.point.z, blend);
      return p;
    }
    p.multiplyScalar(1000); p.y -= 1600;
    eyeLine(p);
    const x = Math.abs(p.x), y = p.y;
    // Keep the lip seam closed. Fill out the vermilion and broaden the lobes around the Cupid's bow.
    const mouth = ease(79, 97, p.z) * (1 - ease(22, 43, x)) * ease(-55, -34, y) * (1 - ease(-10, 0, y));
    const seam = -23.5 + 2.8 * bell((x - 13) / 9), dy = y - seam;
    const upper = bell((dy - 8) / 7), lower = bell((dy + 8) / 7);
    p.x *= 1 + .175 * mouth + .058 * ease(41, 63, x) * ease(10, 48, p.z) * bell((y - 10) / 55);
    p.y += 6 * bell((y + 61) / 26) * ease(25, 82, p.z);
    const bow = 2.1 * bell(x / 6) * bell(dy / 7) - .45 * bell((x - 12) / 6) * bell(dy / 6);
    p.y += mouth * (1.4 + 1.4 * upper - lower * 3.4 + 2.2 * ease(16, 29, x) + bow);
    const corner = bell((x - 26) / 5.5) * bell((y + 23) / 6) * ease(73, 87, p.z);
    p.y -= .62 * corner * (y + 23);
    p.z += mouth * (1.75 * upper + 3.15 * lower + 2.2 * bell(dy / 14));
    // A soft cheek plane under the eye, tapering out before the nose and ear.
    p.z += 3.2 * bell((x - 48) / 23) * bell((y - 20) / 24) * ease(40, 78, p.z);
    p.y += 1600;
    return p.multiplyScalar(.001);
  });

  const { position, normal } = head.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) >= 1.516) continue;
    const p = new T.Vector3().fromBufferAttribute(position, i);
    const n = new T.Vector3().fromBufferAttribute(normal, i);
    n.lerp(closest(p, collar).normal, 1 - ease(1.494, 1.516, p.y)).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }

  head.computeTangents();

  for (const eye of ["Eye_L_Mesh", "Eye_R_Mesh"]) reshape(eye, p => {
    p.y -= .0045;
    return p;
  });

  // Place the brow cards on the new forehead, following a lower, gently peaked arch.
  const face = new T.Mesh(head, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const ray = new T.Raycaster();
  reshape("Eyebrows", (p, u, v) => {
    const sign = Math.sign(p.x);
    p.x = sign * (.014 + .053 * u);
    const arch = 65.8 + 9 * Math.sin(2.3 * u) - 5 * ease(.63, 1, u);
    p.y = 1.6 + (arch + (sign < 0 ? 2 : 0) + (.5 - v) * (12.3 - 3.4 * u)) / 1000;
    ray.set(new T.Vector3(p.x, p.y, .15), new T.Vector3(0, 0, -1));
    p.z = ray.intersectObject(face)[0].point.z + .00165;
    return p;
  });

  // v4 uses the same 95 control points on each eye. Curl the top fan up and out,
  // keep the fine lower fringe short. The keyed shapes follow the same fan.
  reshape("Eyelashes", (p, u, v, index) => {
    p.multiplyScalar(1000); p.y -= 1600;
    eyeLine(p);
    const i = index % 95, side = Math.sign(p.x), x = Math.abs(p.x);
    const outside = ease(23, 55, x);
    const top = v < (side > 0 ? .64 : .43);
    if (top) {
      const mid = (i >= 47 && i <= 57) || (i >= 89 && i <= 91);
      const row = i >= 58 && i <= 66 ? 1 : mid ? .48 : .05;
      p.x += side * row * outside * 5.2;
      p.y += row * (3.2 + 5.3 * outside) + .4;
      p.z += row * 3.2 + 2.7 + 1.8 * outside;
    } else {
      p.y += i >= 77 ? .5 : 0;
      p.z += 1.85;
    }
    p.y += 1600;
    return p.multiplyScalar(.001);
  });
}

/** Warm brown irises on the two UV islands of the mobile eyeballs. Two soft catchlights
 * remain legible under the game's hemispheric lighting even without an environment map. */
export function eyes() {
  const map = new PNG({ width: 512, height: 512 });
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const left = x < y, dx = (x - (left ? 147 : 360)) / 62, dy = (y - (left ? 351 : 160)) / 62;
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const fiber = Math.sin(54 * a + r) + .45 * Math.sin(91 * a - 4 * r) + .67 * Math.cos(37 * a + 8 * r);
    const light = (.79 + .38 * dy + .1 * fiber) * ease(.34, .43, r) * (1 - ease(.77, .98, r));
    const glint = bell(Math.hypot(dx + .29, dy + .15) / .114) + .76 * bell(Math.hypot(dx + .47, dy + .11) / .052);
    const rgb = [127, 112, 106].map((s, k) => {
      const brown = [15, 9, 8][k] + [77, 46, 26][k] * light;
      return Math.min(255, T.MathUtils.lerp(brown, s, ease(.96, 1.03, r)) + 290 * glint);
    });
    map.data.set([...rgb, 255], 4 * (y * 512 + x));
  }
  return map;
}
/** Two fans in the UV space of the eyelash cards. Draw the narrow lid line and tapered,
 * overlapping clusters in one cutout texture, avoiding extra draw calls. */
export function lashes() {
  const size = 768, png = new PNG({ width: size, height: size });
  function stroke(a, b, r) {
    const [x, y] = a, dx = b[0] - x, dy = b[1] - y, count = Math.ceil(Math.hypot(dx, dy) * 2);
    for (let k = 0; k <= count; k++) {
      const px = x + dx * k / count, py = y + dy * k / count;
      for (let j = Math.floor(py - r); j <= py + r + 1; j++) for (let i = Math.floor(px - r); i <= px + r + 1; i++) {
        const offset = (j * size + i) * 4;
        const alpha = Math.min(1, r + .5 - Math.hypot(i - px, j - py));
        if (alpha * 255 > png.data[offset + 3]) png.data.set([25, 12, 9, Math.round(255 * alpha)], offset);
      }
    }
  }
  for (const top of [true, false]) for (const left of [true, false]) {
    const rim = top ? [[70,475],[145,468],[188,460],[266,434],[347,432],[411,451],[476,488],[515,539],[551,581]]
                    : [[427,801],[484,807],[523,828],[588,849],[651,857],[724,852],[795,825],[835,795],[888,729]];
    const tip = top ? [[88,405],[127,383],[180,357],[252,327],[334,308],[410,307],[535,336],[634,385],[723,458]]
                    : [[396,881],[468,922],[516,941],[576,961],[647,971],[722,971],[839,944],[893,922],[977,852]];
    const at = (u, t) => {
      const s = T.MathUtils.clamp(u * 8, 0, 7.999), i = Math.floor(s);
      return [0, 1].map(k => {
        const sample = row => T.MathUtils.lerp(row[i][k], row[i + 1][k], s - i);
        const offset = left ? 0 : (top ? [4, -270] : [-39, -207])[k];
        return (T.MathUtils.lerp(sample(rim), sample(tip), t) + offset) * size / 1000;
      });
    };
    for (let i = 1; i <= 100; i++) stroke(at((i - 1) / 100, .04), at(i / 100, .04), top ? 3.4 + i * .046 : 1);
    const count = top ? 47 : 29;
    for (let i = 1; i < count; i++) {
      const u = i / count, height = (top ? .75 + .24 * u : .95) * (.88 + .115 * Math.sin(17 * i));
      let last = at(u, .02);
      for (let k = 1; k <= 10; k++) {
        const t = k / 10, p = at(u + (.05 * u + .018 * Math.sin(7 * i)) * t - .028 * Math.sin(t * Math.PI), height * t);
        stroke(last, p, (top ? 3.35 + .7 * u : 2.35) * (1 - .9 * t)); last = p;
      }
    }
  }
  return png;
}
/** Soft fill in shadow and a narrow, broken gloss reflection along the lip UVs.
 * The upper and lower lips are separate islands, the mouth opening is left dark. */
export function makeup() {
  const size = 512, map = new PNG({ width: size, height: size });
  for (let i = 0; i < size * size; i++) map.data.writeUInt32BE(0x714431ff, 4 * i);
  for (let y = 606; y < 706; y += 2) for (let x = 468; x < 556; x += 2) {
    const u = x - 511, edge = Math.abs(u), lift = 1 - ease(16, 29, edge);
    const top = 626 - 3 * bell((edge - 7) / 5) + .019 * u * u;
    const bottom = 690 - .028 * u * u;
    const color = lift * (ease(top - 3, top + 2, y) * (1 - ease(632, 640, y)) + ease(672, 679, y) * (1 - ease(bottom - 3, bottom + 2, y)));
    const flecks = (.72 + .24 * Math.sin(x * 3.9) + .23 * Math.cos(3 * x + y));
    const shine = flecks * (bell((y - top - 1.5) / 1.5) * bell((u - 4) / 7.5) +
      bell((y - 679 + .012 * u * u) / 1.95) * (bell((u + 7) / 7) + .55 * bell((u - 7) / 4)));
    const rgb = [113, 68, 49].map((c, i) => Math.min(255, c + color * [50, 8, 24][i] + 92 * shine));
    map.data.set([...rgb, 255], 4 * (y / 2 * size + x / 2));
  }
  return map;
}

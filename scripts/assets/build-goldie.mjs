/**
 * MC Goldie, new version ("lab_goldie_forge") → public/models/lab/goldie_forge.glb.
 * Varsity jacket in the player colour with black leather sleeves, cap with a golden G, gold-rimmed shades,
 * heavy chain with a medallion, wide jeans, trainers, golden microphone at the hip: own shapes (sdf-model.mjs),
 * painted into one atlas (atlas-paint.mjs). Head, fists and the trainers' form come from Lil Schmidt's forge
 * model (scripts/assets/forge/lil.py; head and hands after Quaternius' CC0 base man), reshaped and repainted;
 * skeleton and clips are Wikinger Max'.
 * Run: node scripts/assets/build-goldie.mjs [--grob] [--scratch <dir>]   (--grob: coarse and quick, to look at shapes)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { clamp, mix, smoothstep, smin, smax, roundCone, tube, roundBox, frame, torus, profile, union, noise3, gradient, surfaceNets, simplify, spline } from "./sdf-model.mjs";
import { readGlb, imageBytes, withoutImages, embed } from "./glb-embed.mjs";
import { codec, unwrap, pack, paintAtlas, halved } from "./atlas-paint.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } };

const ROUGH = process.argv.includes("--grob"), SIZE = ROUGH ? 1024 : 2048, cell = h => ROUGH ? h * 1.7 : h;
const OUT = process.argv.includes("--scratch") ? process.argv[process.argv.indexOf("--scratch") + 1] : "public/models";
const started = Date.now(), log = text => console.log(`${((Date.now() - started) / 1000).toFixed(1)} s  ${text}`);

// ---------- what comes from Lil Schmidt's model ----------
const sourceBytes = readFileSync("public/models/lab/lil_forge.glb"), source = readGlb(sourceBytes);
const gltf = await new GLTFLoader().parseAsync(withoutImages(sourceBytes), "");
gltf.scene.updateMatrixWorld(true);
const old = {}; gltf.scene.traverse(o => { if (o.isSkinnedMesh) old[o.name] = o; });
const SKIN = old.main.skeleton, BONES = SKIN.bones.map(b => b.name), boneIndex = Object.fromEntries(BONES.map((n, i) => [n, i]));
/** Connected parts of a mesh in the standing T-pose, by their first vertex. */
function partsOf(mesh) {
  const G = mesh.geometry, P = G.attributes.position, n = P.count, up = Int32Array.from({ length: n }, (_, i) => i), at = new Map(), v = new T.Vector3(), q = new T.Vector3(), m = new T.Vector3();
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, position = new Float64Array(3 * n), normal = new Float64Array(3 * n), weights = [];
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i); m.fromBufferAttribute(G.attributes.normal, i); q.copy(v).addScaledVector(m, .001 * 1);
    mesh.applyBoneTransform(i, v); mesh.applyBoneTransform(i, q); v.toArray(position, 3 * i); q.sub(v).normalize().toArray(normal, 3 * i);
    const k = [0, 1, 2].map(c => Math.round(position[3 * i + c] * 5000)).join(); if (at.has(k)) up[find(i)] = find(at.get(k)); else at.set(k, i);
    const w = new Map(); for (let c = 0; c < 4; c++) { const s = G.attributes.skinWeight.getComponent(i, c); if (s > 0) { const b = BONES[G.attributes.skinIndex.getComponent(i, c)]; w.set(b, (w.get(b) ?? 0) + s); } } weights.push(w);
  }
  const I = G.index.array; for (let i = 0; i < I.length; i += 3) { up[find(I[i])] = find(I[i + 1]); up[find(I[i + 1])] = find(I[i + 2]); }
  return first => {
    const root = find(first), map = new Map(), part = { position: [], normal: [], index: [], oldUv: [], weights: [] };
    for (let i = 0; i < I.length; i += 3) if (find(I[i]) === root) for (let k = 0; k < 3; k++) {
      const s = I[i + k]; if (!map.has(s)) { map.set(s, map.size); part.position.push(...position.subarray(3 * s, 3 * s + 3)); part.normal.push(...normal.subarray(3 * s, 3 * s + 3)); part.oldUv.push(G.attributes.uv.getX(s), G.attributes.uv.getY(s)); part.weights.push(weights[s]); }
      part.index.push(map.get(s));
    }
    return part;
  };
}
const main = partsOf(old.main), tint = partsOf(old.tint);
const from = { head: main(5435), beard: main(6458), hoodie: main(2198), fist: main(0), shoe: main(3958), laces: [4669, 4617, 4562, 4521].map(main), sole: tint(559), pants: tint(423), hem: tint(454), cuff: tint(0) };
const jpeg = await codec();
const OLD = Object.fromEntries(await Promise.all(["Farbe", "Relief", "Material"].map(async name => [name, await jpeg.decode(imageBytes(source, source.json.images.findIndex(i => i.name === name)))])));
const sample = (im, u, v) => {
  const x = clamp(u * im.width - .5, 0, im.width - 1.001), y = clamp(v * im.height - .5, 0, im.height - 1.001), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q, k) => im.data[4 * (q * im.width + p) + k];
  return [0, 1, 2].map(k => mix(mix(at(i, j, k), at(i + 1, j, k), a), mix(at(i, j + 1, k), at(i + 1, j + 1, k), a), b));
};
/** The old model's colour and material at a painted point; its finer normal goes into `t.n`. */
function taken(part, p, t) {
  const ids = [0, 1, 2].map(k => part.index[3 * t.tri + k]), uv = [0, 1].map(c => ids.reduce((s, i, k) => s + t.bary[k] * part.oldUv[2 * i + c], 0));
  const V = ids.map(i => part.position.slice(3 * i, 3 * i + 3)), U = ids.map(i => part.oldUv.slice(2 * i, 2 * i + 2)), e1 = V[1].map((v, k) => v - V[0][k]), e2 = V[2].map((v, k) => v - V[0][k]);
  const a = U[1][0] - U[0][0], b = U[2][0] - U[0][0], c = U[1][1] - U[0][1], d = U[2][1] - U[0][1], n = t.n, dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  // Gradients of u and v on the triangle, laid into the smooth surface.
  const g11 = dot(e1, e1), g12 = dot(e1, e2), g22 = dot(e2, e2), det = g11 * g22 - g12 * g12;
  if (det > 1e-18) {
    const grad = (r, s) => { const x = (r * g22 - s * g12) / det, y = (s * g11 - r * g12) / det, g = e1.map((v, k) => v * x + e2[k] * y), h = dot(g, n); return g.map((v, k) => v - h * n[k]); };
    const Tu = grad(a, b), Tv = grad(c, d).map(v => -v), l = Math.sqrt(Math.max(dot(Tu, Tu), dot(Tv, Tv))) || 1, r = sample(OLD.Relief, ...uv).map(v => v / 127.5 - 1);
    const m = [0, 1, 2].map(k => r[0] * Tu[k] / l + r[1] * Tv[k] / l + r[2] * n[k]), ml = Math.hypot(...m) || 1; t.n = m.map(v => v / ml);
  }
  const [r, g, bl] = sample(OLD.Farbe, ...uv), [ao, rough, metal] = sample(OLD.Material, ...uv);
  t.r = r; t.g = g; t.b = bl; t.rough = rough / 255; t.metal = metal / 255; t.shade = Math.min(1, ao / 255) * t.light;
}

// ---------- shapes ----------
const { abs, hypot, sin, cos, atan2, exp, PI, max, min, sign, sqrt } = Math;
const fbm = (x, y, z, s, n = 3) => { let v = 0, a = .5; for (let i = 0; i < n; i++) { v += a * noise3(x * s, y * s, z * s); s *= 2.03; a *= .5; } return v; };
const bump = (v, c, w) => exp(-(((v - c) / w) ** 2)), line = (d, w, soft) => 1 - smoothstep(w, w + soft, abs(d));
/** Section of a loft: superellipse with half axes a, b around z = c. */
const section = (x, z, a, b, c, p = 2.35) => { const u = abs(x) / a, v = abs(z - c) / b, k = (u ** p + v ** p) ** (1 / p); if (k < 1e-4) return -min(a, b); const g = k ** (1 - p) * hypot(u ** (p - 1) / a, v ** (p - 1) / b); return (k - 1) / max(g, 1e-6); };
/** Soft folds of cloth along lines in the x/y plane: [x0, y0, x1, y1, height, width]. */
const drape = list => { const L = list.map(([a, b, c, d, h, w]) => [a, b, c - a, d - b, 1 / ((c - a) ** 2 + (d - b) ** 2), h, w]); return (x, y) => { let s = 0; for (const [a, b, u, v, i, h, w] of L) { const r = ((x - a) * u + (y - b) * v) * i, k = clamp(r, 0, 1), d = ((x - a - k * u) ** 2 + (y - b - k * v) ** 2) / (w * w); if (d < 6) s += h * exp(-d) * (.35 + .65 * sin(PI * clamp(r, .02, .98))); } return s; }; };
/** Creases around a limb: [place along it, slant, angle of the middle, spread, height, width]. */
const creases = list => (s, a) => { let v = 0; for (const [c, slant, mid, spread, h, w] of list) { let q = a - mid; q -= 2 * PI * Math.round(q / (2 * PI)); const d = (s - c - slant * sin(q)) / w; if (abs(d) < 2.6) v += h * exp(-d * d) * exp(-((q / spread) ** 2)); } return v; };

// Jacket: wide body, sleeves along the T-pose's arms.
const TORSO = profile([[.80, .206, .150, -.004], [.87, .226, .168, -.002], [.95, .228, .168, 0], [1.08, .224, .163, .001], [1.20, .228, .164, 0], [1.29, .228, .160, -.004], [1.36, .206, .143, -.008], [1.42, .150, .112, -.013], [1.47, .100, .090, -.018], [1.52, .076, .074, -.020]]);
const SLEEVE = profile([[.08, .072], [.16, .086], [.24, .094], [.32, .095], [.44, .093], [.54, .094], [.60, .092], [.645, .078], [.675, .054]]);
const frontFolds = drape([[.19, 1.33, .10, 1.10, .008, .020], [.21, 1.24, .13, .98, .007, .020], [.20, 1.02, .08, .93, .007, .017], [.21, .96, .10, .895, .006, .015], [.10, 1.36, .13, 1.18, .005, .017], [-.18, 1.35, -.09, 1.14, .008, .021], [-.21, 1.20, -.12, 1.00, .007, .019], [-.20, 1.05, -.09, .94, .007, .018], [-.21, .97, -.09, .90, .006, .015]]);
const backFolds = drape([[-.17, 1.33, -.05, 1.24, .007, .020], [.17, 1.32, .06, 1.22, .007, .021], [-.20, 1.13, -.06, 1.03, .008, .021], [.20, 1.09, .05, .98, .008, .021], [-.18, .98, .02, .925, .008, .018], [.19, .95, -.03, .90, .007, .016]]);
const armFolds = [creases([[.30, .035, 1.2, 1.1, .008, .017], [.365, -.030, -1.4, 1.1, .008, .017], [.42, .020, .3, 1.3, .010, .015], [.455, -.022, 2.8, 1.2, .011, .014], [.49, .024, -.6, 1.3, .009, .014], [.535, -.020, 1.7, 1.2, .010, .014], [.575, .016, -2.2, 1.3, .010, .013], [.610, -.012, .2, 1.5, .009, .011], [.636, .010, 2.6, 1.4, .008, .010]]),
  creases([[.29, -.034, 1.6, 1.1, .008, .018], [.35, .030, -1.0, 1.1, .009, .016], [.415, -.022, .6, 1.3, .010, .015], [.45, .020, 3.0, 1.2, .010, .014], [.50, -.024, -.2, 1.3, .010, .014], [.545, .018, 2.1, 1.2, .009, .014], [.585, -.014, -1.7, 1.4, .010, .012], [.618, .012, .8, 1.5, .008, .011], [.640, -.008, -2.8, 1.4, .007, .009]])];
const armAngle = (y, z) => atan2(z, y - 1.417);
/** The jacket as one closed body (with sleeves). */
function jacket(x, y, z) {
  const ax = abs(x), [a, b, c] = TORSO(y), body = section(x, z, a, b, c);
  let d = body, arm = 1;
  if (ax > .06 && y > 1.2) { const [r] = SLEEVE(ax); arm = max(hypot((y - 1.417) * (y < 1.417 ? .97 : 1), z + .004) - r, ax - .685); d = smin(body, arm, .045); }
  const s = smoothstep(.17, .27, ax) * smoothstep(1.24, 1.30, y), fold = (z > 0 ? frontFolds(x, y) * smoothstep(0, .05, z) : backFolds(x, y) * smoothstep(0, .05, -z)) * (1 - s) + (s > 0 ? s * armFolds[x > 0 ? 0 : 1](ax, armAngle(y, z)) : 0);
  // Cloth bags over the ribbed hem.
  return d - fold - .010 * bump(y, .905, .034) * (1 - s) - .0022 * fbm(x, y, z, 13);
}
/** Half the width of the open front. */
const openAt = y => y < 1.10 ? mix(.050, .054, smoothstep(.84, 1.10, y)) : mix(.054, .096, smoothstep(1.10, 1.44, y));
const TEE = profile([[.78, .196, .158, .002], [.90, .192, .154, .002], [1.00, .184, .144, .002], [1.15, .176, .140, .004], [1.30, .172, .137, .004], [1.38, .150, .118, .002], [1.43, .112, .098, .000], [1.47, .084, .084, -.002], [1.52, .074, .076, -.006]]);
const teeFolds = drape([[.05, 1.30, .02, 1.12, .004, .013], [-.055, 1.24, -.01, 1.04, .005, .014], [.055, 1.08, -.02, .95, .005, .013], [-.05, .98, .04, .88, .005, .012], [.03, 1.18, .05, .98, .003, .012]]);
const teeBody = (x, y, z) => { const [a, b, c] = TEE(y); return section(x, z, a, b, c, 2.2) - teeFolds(x, y) * (z > 0) - .0012 * fbm(x, y, z, 20); };
/** The room of the open front and of the neck. */
const opening = (x, y, z) => min(max(abs(x) - openAt(y), -z, -(teeBody(x, y, z) + .006)), max(min(hypot(x / .090, (z + .008) / .084) * .087 - .087, max(abs(x) - openAt(y) + .012, -z)), 1.400 - y));
const SEAM = y => .218 + .055 * smoothstep(1.30, 1.50, y) * smoothstep(1.62, 1.50, y);
const HEM = .876;
const coat = (x, y, z) => smax(smax(max(jacket(x, y, z), HEM - .012 - y), abs(x) - SEAM(y), .004), -opening(x, y, z), .007);
// A corded edge covers the seam at the shoulder.
const arm = (x, y, z) => { const j = jacket(x, y, z), e = abs(x) - SEAM(y); return min(max(j - .0012, -.006 - e), hypot(e * .8, j - .0005) - .0050); };
const sleeve = (x, y, z) => x < .1 ? .1 : arm(x, y, z), sleeveR = (x, y, z) => x > -.1 ? .1 : arm(x, y, z);
const ribs = (a, n, h) => h * abs(sin(a * n)) ** .7;
const hem = (x, y, z, k = 1) => {
  const s = clamp((y - .826) / (HEM - .826), 0, 1), a = atan2(x, z), d = section(x, z, .212, .158, -.003) - (k ? ribs(a, 44, .0030) : .0018) - .010 * sqrt(max(0, sin(PI * s)));
  return smax(max(d, .826 - y, y - HEM - .006), -opening(x, y, z), .006);
};
const cuffShape = (x, y, z, k = 1) => { const r = mix(.0600, .0475, smoothstep(.655, .690, x)) + (k ? ribs(armAngle(y, z), 16, .0024) : .0015); return max(max(hypot(y - 1.414, z - .004) - r, .652 - x, x - .716), -max(hypot(y - 1.413, z - .009) - .041, .69 - x)); };
const COLLAR = spline([[0, 1.488, -.106], [.050, 1.487, -.092], [.086, 1.482, -.046], [.099, 1.472, .010], [.098, 1.448, .060], [.090, 1.408, .100]], 5);
const collarRun = [...COLLAR.slice(1).reverse().map(([x, y, z]) => [-x, y, z]), ...COLLAR];
const collarBand = union(.016, tube(collarRun, collarRun.map(() => .0135)), tube(collarRun.map(([x, y, z]) => [x * .96, y + .026, z * .96 - .002]), collarRun.map(() => .0110)));
const collar = (x, y, z, k = 1) => collarBand(x, y, z) - (k ? ribs(atan2(x, z + .02), 34, .0022) : .0013);
/** 0 at the collar's lower edge, 1 at the upper. */
const acrossCollar = ([x, y, z]) => { let low = 9, high = 9; for (const [a, b, c] of collarRun) { low = min(low, hypot(x - a, y - b, z - c)); high = min(high, hypot(x - a * .96, y - b - .026, z - c * .96 + .002)); } return clamp(.5 + (low - high) / .052, 0, 1); };
/** The same shape without its ribs, for the mesh: they are relief only. */
const plain = f => (x, y, z) => f(x, y, z, 0);
const tee = (x, y, z) => { const ax = abs(x), neck = .0008; return max(teeBody(x, y, z) - neck, ax - (y > 1.40 ? .13 : openAt(y) + .016), y < 1.40 ? -z + .02 : -9, .800 - y, y - 1.437 - .55 * max(ax - .025, 0) - .10 * max(-z, 0), -(teeBody(x, y, z) + .012)); };

// Jeans: one leg, mirrored; cloth piles up on the trainers.
const LEG = profile([[.05, .137, .114, .004], [.12, .135, .117, .004], [.22, .131, .113, .002], [.36, .127, .108, .008], [.47, .125, .107, .012], [.60, .120, .112, .006], [.74, .108, .114, 0], [.80, .100, .106, -.001], [.86, .092, .100, -.002], [.98, .086, .094, -.002]]);
const HIPS = profile([[.72, .150, .110, -.004], [.80, .197, .140, -.004], [.90, .194, .140, -.002], [1.0, .186, .132, 0]]);
const legFolds = [creases([[.100, .012, .3, 1.7, .010, .012], [.138, -.014, -.5, 1.6, .013, .013], [.178, .016, .8, 1.5, .013, .014], [.222, -.018, -.2, 1.3, .011, .015], [.150, .012, 2.9, 1.5, .012, .014], [.205, -.016, 3.4, 1.4, .011, .015], [.275, .022, 1.3, 1.0, .008, .016], [.43, .020, PI, 1.0, .008, .014], [.475, -.016, PI + .3, 1.1, .010, .014], [.52, .018, PI - .2, 1.0, .008, .014], [.545, -.020, .3, .9, .006, .018], [.40, .018, -.3, .9, .006, .017], [.66, .040, 1.4, .8, .006, .022]]),
  creases([[.098, -.012, -.2, 1.7, .011, .012], [.134, .013, .6, 1.6, .012, .013], [.172, -.016, -.7, 1.5, .013, .014], [.214, .018, .3, 1.3, .012, .015], [.146, -.012, 3.3, 1.5, .012, .014], [.200, .016, 2.8, 1.4, .011, .015], [.262, -.022, 1.1, 1.0, .009, .016], [.44, -.020, PI, 1.0, .009, .014], [.482, .016, PI - .3, 1.1, .009, .014], [.53, -.018, PI + .2, 1.0, .008, .014], [.55, .020, -.2, .9, .006, .018], [.41, -.018, .3, .9, .006, .017], [.68, -.040, 1.6, .8, .006, .022]])];
const lapFolds = drape([[.03, .815, .17, .86, .008, .013], [.03, .795, .18, .80, .008, .013], [.035, .765, .17, .725, .007, .015], [.04, .735, .14, .655, .006, .016]]);
const jeans = (x, y, z) => {
  const ax = abs(x), [cx, r, cz] = LEG(y), a = atan2(ax - cx, z - cz), side = x > 0 ? 0 : 1, leg = section(ax - cx, z, r, r * 1.03, cz, 2.2) - legFolds[side](y, a);
  const [ha, hb, hc] = HIPS(max(y, .72)), hips = max(section(x, z, ha, hb, hc, 2.4), .765 - y);
  let d = smin(leg, hips, .035) - (lapFolds(ax + (side ? .006 : 0), y)) * smoothstep(0, .06, abs(z)) * smoothstep(.62, .68, y) - .002 * fbm(x, y, z, 14);
  const low = .066 - .10 * clamp(z, -.12, .06) * -.12;
  d = smax(d, low - y, .006);
  // Hollow below: the trainers stand inside.
  return max(d, y - .985, -max(section(ax - cx, z, r - .013, r - .011, cz, 2.2), y - .125));
};

// Cap: turned a little to the side.
const TURN = .20, TIP = .10, capFrame = (x, y, z) => { const u = x * cos(TURN) - (z - .010) * sin(TURN), w = x * sin(TURN) + (z - .010) * cos(TURN), v = y - 1.717; return [u, v * cos(TIP) + w * sin(TIP), -v * sin(TIP) + w * cos(TIP)]; };
const CROWN = profile([[-.02, .1285, .1480, .004], [.02, .1300, .1510, .005], [.055, .1295, .1500, .004], [.088, .1215, .1400, .001], [.114, .1050, .1200, -.002], [.134, .0800, .0920, -.004], [.147, .0520, .0600, -.005], [.1545, .0250, .0290, -.005], [.1570, .0080, .0090, -.005]]);
const crownAt = (u, v, w) => { const [a, b, c] = CROWN(v); return max(section(u, w, a, b, c, 2.08) * .92, v - .1565, -.016 - v); };
const seams = (u, w) => { const a = atan2(u, w) * 3 / PI, k = abs(a - Math.round(a)); return k * PI / 3 * hypot(u, w); };
const crown = (x, y, z) => { const [u, v, w] = capFrame(x, y, z); return min(crownAt(u, v, w) + .0014 * bump(seams(u, w), 0, .0030) * (v < .148), hypot(u, (v - .1555) * 1.5, w + .005) - .0105); };
const brimAt = (u, v, w) => { const y0 = .004 - 1.35 * u * u - .10 * max(w - .12, 0), out = (hypot(u / .114, (w - .085) / .150) - 1) * .11; return smax(max(out, .07 - w), abs(v - y0) - .0042, .004); };
const brim = (x, y, z) => { const [u, v, w] = capFrame(x, y, z); return max(brimAt(u, v, w), -(crownAt(u, v, w) + .006)); };
/** The G: an open ring with a bar, height 2·R, stroke half width `w`. */
const letterG = (u, v, R, w) => { const a = atan2(v, u), r = hypot(u, v), e = .82, ring = a > 0 && a < e ? hypot(u - R * cos(e), v - R * sin(e)) : abs(r - R), k = clamp(u, .10 * R, R); return min(ring, hypot(u - k, v)) - w; };
const badge = (x, y, z) => { const [u, v, w] = capFrame(x, y, z), g = letterG(u, v - .064, .0235, .0066); return w < 0 ? .05 : smax(crownAt(u, v, w) - .0065, g, .003); };

// Shades: flat top, golden rim, dark glasses.
const faceZ = x => .1835 - 2.1 * x * x, SHADE_Y = 1.667;
const glassAt = (x, y) => { const u = abs(x) - .0445, v = y - SHADE_Y - (y > SHADE_Y ? 0 : .10 * u), hw = .0365, hh = v > 0 ? .0205 : .0245, r = v > 0 ? .006 : .017, a = abs(u) - hw + r, b = abs(v) - hh + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };
const rims = (x, y, z) => {
  const g = glassAt(x, y), w = z - faceZ(x) + .05 * (y - SHADE_Y), rim = hypot(g - .0018, w) - .0040, bridge = hypot(y - SHADE_Y - .0165 + 2 * x * x, w - .001) - .0036 + max(0, abs(x) - .012);
  const top = max(hypot(y - SHADE_Y - .0235, w) - .0042, abs(x) - .079), ax = abs(x), arm = min(roundCone([.0800, SHADE_Y + .0200, .1700], [.1130, SHADE_Y + .014, .098], .0046, .0040)(ax, y, z), roundCone([.1130, SHADE_Y + .014, .098], [.1175, SHADE_Y + .004, .010], .0040, .0034)(ax, y, z));
  return smin(min(rim, top, max(bridge, ax - .016)), arm, .003);
};
/** The glasses as curved sheets inside the rims. */
function glasses() {
  const out = { position: [], normal: [], index: [] }, n = 28, rows = 4;
  for (const s of [1, -1]) {
    const base = out.position.length / 3, c = [s * .0445, SHADE_Y - .001], put = (x, y) => { out.position.push(x, y, faceZ(x) - .05 * (y - SHADE_Y)); out.normal.push(...unit([4.2 * x, .05, 1])); };
    put(...c);
    for (let j = 1; j <= rows; j++) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, d = [cos(a), sin(a)]; let r = .01; for (let k = 0; k < 40; k++) r -= clamp(glassAt(c[0] + d[0] * r, c[1] + d[1] * r) - .001, -.004, .004) * .8; put(c[0] + d[0] * r * j / rows, c[1] + d[1] * r * j / rows); }
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; out.index.push(base, base + 1 + i, base + 1 + k); for (let j = 0; j < rows - 1; j++) { const a = base + 1 + j * n + i, b = base + 1 + j * n + k; out.index.push(a, a + n, b, b, a + n, b + n); } }
  }
  return out;
}

// Chain, medallion.
const chestAt = (x, y) => { let lo = .02, hi = .30; for (let i = 0; i < 22; i++) { const z = (lo + hi) / 2; if (min(coat(x, y, z), tee(x, y, z)) < .0068) lo = z; else hi = z; } return hi; };
const strand = spline([[.084, 1.452, .030], [.083, 1.425, .080], [.074, 1.372, .12], [.056, 1.302, .15], [.030, 1.236, .17], [0, 1.208, .17]], 24).map(([x, y, z]) => [x, y, y < 1.43 ? chestAt(x, y) : z]);
for (let k = 0; k < 14; k++) for (let i = 1; i < strand.length - 1; i++) strand[i][2] = max(strand[i][2], (strand[i - 1][2] + strand[i + 1][2]) / 2);
const HANG = [0, 1.150, chestAt(0, 1.15) + .006], TILT = frame(-.05, 0, 0);
const inMedal = (x, y, z) => { const p = [x - HANG[0], y - HANG[1], z - HANG[2]]; return [0, 3, 6].map(r => TILT[r] * p[0] + TILT[r + 1] * p[1] + TILT[r + 2] * p[2]); };
const medallion = (x, y, z) => {
  const [u, v, w] = inMedal(x, y, z), r = hypot(u, v), disc = smax(r - .0520, abs(w) - .0048, .003), rim = hypot(r - .0485, w - .0040) - .0046, g = smax(letterG(u, v, .0225, .0062), abs(w - .005) - .0052, .002);
  return min(disc, rim, g, torus([0, .058, .001], .0085, .0034, frame(0, 0, PI / 2))(u, v, w));
};
/** One link of the chain as a ring mesh: `at`, along `t`, facing `n`. */
function link(at, t, n, long = .0142, wide = .0098, thick = .0043, round = 11, sides = 5) {
  const s = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], out = { position: [], normal: [], index: [] };
  for (let i = 0; i < round; i++) for (let j = 0; j < sides; j++) {
    const a = i / round * 2 * PI, b = j / sides * 2 * PI, e = [cos(a) * long, sin(a) * wide], l = hypot(cos(a) * wide, sin(a) * long), o = [cos(a) * wide / l, sin(a) * long / l];
    const N = [0, 1, 2].map(k => (o[0] * t[k] + o[1] * s[k]) * cos(b) + n[k] * sin(b)); out.position.push(...[0, 1, 2].map(k => at[k] + e[0] * t[k] + e[1] * s[k] + thick * N[k])); out.normal.push(...N);
    const p = i * sides + j, q = i * sides + (j + 1) % sides, u = ((i + 1) % round) * sides + j, v = ((i + 1) % round) * sides + (j + 1) % sides; out.index.push(p, u, q, q, u, v);
  }
  return out;
}
function join(list) { const out = { position: [], normal: [], index: [] }; for (const m of list) { const base = out.position.length / 3; out.position.push(...m.position); out.normal.push(...m.normal); for (const i of m.index) out.index.push(base + i); } return out; }
const unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l); };
function chain() {
  const run = [...strand.map(([x, y, z]) => [-x, y, z]), ...strand.slice(0, -1).reverse()], links = []; let past = 0, next = .004, k = 0;
  for (let i = 1; i < run.length; i++) {
    const a = run[i - 1], b = run[i], d = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    while (next <= past + d) {
      const s = (next - past) / d, p = a.map((v, j) => mix(v, b[j], s)), t = unit(b.map((v, j) => v - a[j])), g = p[1] > 1.43 ? unit([p[0], .4, p[2]]) : gradient((x, y, z) => min(coat(x, y, z), tee(x, y, z)), ...p, .006), h = g.reduce((q, v, j) => q + v * t[j], 0), n = unit(g.map((v, j) => v - h * t[j]));
      const side = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], turn = k++ % 2 ? .95 : -.12; links.push(link(p, t, n.map((v, j) => v * cos(turn) + side[j] * sin(turn)))); next += .0198;
    }
    past += d;
  }
  return join(links);
}

// Golden microphone behind his left hip, in a leather loop.
const MIC = [.196, .800, -.112], MIC_ROT = frame(-.25, 0, -.16), micAt = (x, y, z) => { const p = [x - MIC[0], y - MIC[1], z - MIC[2]]; return [0, 3, 6].map(r => MIC_ROT[r] * p[0] + MIC_ROT[r + 1] * p[1] + MIC_ROT[r + 2] * p[2]); };
const mic = (x, y, z) => { const [u, v, w] = micAt(x, y, z), r = hypot(u, w); return min(hypot(u, v, w) - .0255, smax(max(abs(v + .072) - .058, r - mix(.0105, .0170, smoothstep(-.13, -.02, v))), -9, .002), max(abs(v + .008) - .0042, r - .0268), max(abs(v + .050) - .010, r - .0185)); };
const buttons = [.905, .985, 1.065, 1.145, 1.225, 1.305];

// ---------- meshes ----------
const parts = [];
const add = (name, material, mesh, more) => { const p = { name, material, density: 1, ...mesh, ...more }; parts.push(p); log(`${name}: ${mesh.position.length / 3} Punkte`); return p; };
const box = (a, b) => [a, b];
/** A shape as a light mesh: fine net, then simplified (`error` metres, at most `ratio` of the triangles left where that allows). */
const model = (f, bounds, h, error, reach) => { const dense = surfaceNets(f, bounds, cell(h)); return simplify(dense, f, { maxError: error, reach }); };

/** Nearest old points lend their bones. */
function weightsFrom(donors, keep = () => true) {
  const P = [], W = []; for (const d of donors) for (let i = 0; i < d.weights.length; i++) if (keep(d.position[3 * i], d.position[3 * i + 1], d.position[3 * i + 2])) { P.push(d.position[3 * i], d.position[3 * i + 1], d.position[3 * i + 2]); W.push(d.weights[i]); }
  return (x, y, z) => {
    const best = []; for (let i = 0; i < W.length; i++) { const d = (P[3 * i] - x) ** 2 + (P[3 * i + 1] - y) ** 2 + (P[3 * i + 2] - z) ** 2; if (best.length < 6 || d < best[5][0]) { best.push([d, i]); best.sort((a, b) => a[0] - b[0]); if (best.length > 6) best.pop(); } }
    const w = new Map(); for (const [d, i] of best) { const s = 1 / (d + 1e-6); for (const [b, v] of W[i]) w.set(b, (w.get(b) ?? 0) + v * s); } return w;
  };
}
const rigid = bone => () => new Map([[bone, 1]]);
const cloth = weightsFrom([from.hoodie, from.hem]), legs = weightsFrom([from.pants]);

const widen = q => {
  // Broader jaw and nose, fuller lips than Lil Schmidt's.
  const [x, y, z] = q, front = smoothstep(.02, .10, z), jaw = bump(y, 1.555, .045) * front, nose = bump(y, 1.622, .016) * bump(x, 0, .030) * smoothstep(.13, .16, z), lips = bump(y, 1.578, .014) * bump(x, 0, .034) * smoothstep(.12, .145, z);
  // Under the cap the skull gives way.
  const under = 1 - .07 * smoothstep(1.700, 1.725, y);
  return [x * (1 + .07 * jaw + .16 * nose) * under, y, z * under + .0032 * lips + .0012 * nose];
};
const reshaped = (part, f) => { const out = { ...part, position: [] }; for (let i = 0; i < part.position.length; i += 3) out.position.push(...f(part.position.slice(i, i + 3))); return out; };
const cut = (part, keep) => { const map = new Map(), out = { position: [], normal: [], index: [], oldUv: [], weights: [] }; for (let i = 0; i < part.index.length; i += 3) { const ids = part.index.slice(i, i + 3); if (!ids.every(v => keep(part.position[3 * v], part.position[3 * v + 1], part.position[3 * v + 2]))) continue; for (const s of ids) { if (!map.has(s)) { map.set(s, map.size); out.position.push(...part.position.slice(3 * s, 3 * s + 3)); out.normal.push(...part.normal.slice(3 * s, 3 * s + 3)); out.oldUv.push(...part.oldUv.slice(2 * s, 2 * s + 2)); out.weights.push(part.weights[s]); } out.index.push(map.get(s)); } } return out; };

// ---------- colours ----------
const set = (t, c, rough, metal = 0) => { t.r = c >> 16; t.g = c >> 8 & 255; t.b = c & 255; t.rough = rough; t.metal = metal; };
const blend = (t, c, k, rough, metal) => { if (k <= 0) return; t.r = mix(t.r, c >> 16, k); t.g = mix(t.g, c >> 8 & 255, k); t.b = mix(t.b, c & 255, k); if (rough !== undefined) t.rough = mix(t.rough, rough, k); if (metal !== undefined) t.metal = mix(t.metal, metal, k); };
const shade = (t, k) => { t.r *= k; t.g *= k; t.b *= k; };
/** Baked form: darker where hollow and hidden, lighter on edges. */
const form = (t, dark = .42, bright = .14) => shade(t, mix(1 - dark, 1, smoothstep(0, .9, t.light)) * (1 - .45 * t.hollow) * (1 + bright * smoothstep(.12, .5, t.edge)));
const GOLD = 0xe7a72c, gold = (t, rough = .24) => { set(t, GOLD, rough, .55); blend(t, 0x7a4612, .55 * t.hollow + .5 * (1 - smoothstep(.1, .8, t.light)), .5); blend(t, 0xffdf8a, .55 * smoothstep(.15, .6, t.edge)); };
const stitch = (along, across, every = .009, w = .0011) => line(across, w, .0006) * smoothstep(.22, .30, abs(((along / every) % 1 + 1) % 1 - .5) < .33 ? 1 : 0);
const SKIN_TONE = [142, 90, 60], OLD_SKIN = [189, 134, 95];
const darker = t => { t.r *= SKIN_TONE[0] / OLD_SKIN[0]; t.g *= SKIN_TONE[1] / OLD_SKIN[1]; t.b *= SKIN_TONE[2] / OLD_SKIN[2]; };
/** Capital letters of strokes in a cell 1 high. */
const STROKES = { G: [[[.62, .80], [.48, 1], [.14, 1], [0, .84], [0, .16], [.14, 0], [.48, 0], [.62, .16], [.62, .46], [.34, .46]]], O: [[[.14, 0], [.48, 0], [.62, .16], [.62, .84], [.48, 1], [.14, 1], [0, .84], [0, .16], [.14, 0]]], L: [[[0, 1], [0, 0], [.56, 0]]], D: [[[0, 0], [.42, 0], [.62, .2], [.62, .8], [.42, 1], [0, 1], [0, 0]]], I: [[[0, 0], [0, 1]]], E: [[[.56, 1], [0, 1], [0, 0], [.56, 0]], [[0, .5], [.44, .5]]], M: [[[0, 0], [0, 1], [.38, .45], [.76, 1], [.76, 0]]], C: [[[.62, .80], [.48, 1], [.14, 1], [0, .84], [0, .16], [.14, 0], [.48, 0], [.62, .20]]] };
const WIDTH = { I: 0, M: .76, L: .56, E: .56 };
function word(text, gap = .36) { let x = 0; const S = []; for (const c of text) { for (const run of STROKES[c]) for (let i = 1; i < run.length; i++) S.push([run[i - 1][0] + x, run[i - 1][1], run[i][0] + x, run[i][1]]); x += (WIDTH[c] ?? .62) + gap; } const w = x - gap; return { w, at: (u, v) => { let d = 9; for (const [a, b, c, e] of S) { const p = c - a, q = e - b, k = clamp(((u + w / 2 - a) * p + (v - b) * q) / (p * p + q * q), 0, 1); d = min(d, hypot(u + w / 2 - a - k * p, v - b - k * q)); } return d; } }; }
const GOLDIE = word("GOLDIE"), MC = word("MC");

// ---------- the parts ----------
const R0 = .30, all = .52;
const wool = (p, t) => {
  // Neutral: takes the player colour.
  const [x, y, z] = p, ax = abs(x); set(t, 0xdedede, .88);
  shade(t, 1 + .10 * fbm(x, y, z, 260, 2) + .05 * fbm(x, y, z, 9)); t.lift = .00022 * fbm(x, y, z, 420, 2);
  const armhole = SEAM(y) - ax, w = openAt(y) - ax, top = max(stitch(y + z, armhole - .009), z > 0 && y < 1.40 ? stitch(y, w + .024) : 0, stitch(ax + abs(z), y - HEM - .010));
  t.lift -= .0014 * line(armhole - .004, .0010, .0022) + (z > 0 ? .0010 * line(w + .020, .0008, .0016) : 0); shade(t, 1 - .30 * line(armhole - .004, .0010, .0030)); blend(t, 0xf6f6f6, .75 * top); t.lift += .0004 * top;
  form(t, .46, .10);
};
add("jacke", "tint", model(coat, box([-.30, .85, -.215], [.30, 1.56, .215]), .0062, .0038, () => .085), { f: coat, paint: wool, bones: cloth, density: .95 });
const leather = (p, t) => {
  const [x, y, z] = p, ax = abs(x), a = armAngle(y, z); set(t, 0x211d22, .40); shade(t, 1 + .25 * fbm(x, y, z, 30)); const grain = fbm(x, y, z, 330, 2); t.lift = .00030 * grain; t.rough += .10 * fbm(x, y, z, 45) + .05 * grain;
  blend(t, 0x5b525c, .55 * smoothstep(.10, .5, t.edge)); 
  // Golden piping along the arm's top, seams beside it.
  const top = (a - .55) * .094, pipe = line(top, .0034, .0008) * smoothstep(.645, .63, ax); blend(t, GOLD, pipe, .34, .45); t.lift += .0012 * pipe; blend(t, 0x4a434c, .6 * max(stitch(ax, top - .008), stitch(ax, top + .008)), .6); form(t, .40, .10);
};
add("aermel_l", "main", model(sleeve, box([.20, 1.27, -.135], [.70, 1.56, .135]), .0055, .0028, x => .058), { f: sleeve, paint: leather, bones: cloth, density: .85 });
add("aermel_r", "main", model(sleeveR, box([-.70, 1.27, -.135], [-.20, 1.56, .135]), .0055, .0028, x => .058), { f: sleeveR, paint: leather, bones: cloth, density: .85 });
/** Knitted bands: black with two golden stripes; `s` 0–1 across the band. */
const knit = (t, s, a, n) => { set(t, 0x232025, .92); const g = max(line(s - .30, .085, .02), line(s - .68, .085, .02)); blend(t, 0xe2a531, g, .85, .08); shade(t, .72 + .40 * abs(sin(a * n)) ** .8); form(t, .40, .10); };
add("bund", "main", model(plain(hem), box([-.25, .815, -.19], [.25, .895, .19]), .0052, .0013, () => .05), { f: hem, paint: (p, t) => knit(t, (p[1] - .826) / (HEM - .826), atan2(p[0], p[2]), 44), bones: weightsFrom([from.hem]), density: .9, fine: 8e-4 });
const cuff = add("buendchen_l", "main", model(plain(cuffShape), box([.64, 1.33, -.08], [.725, 1.50, .085]), .0040, .0012), { f: cuffShape, paint: (p, t) => knit(t, (p[0] - .655) / .058, armAngle(p[1], p[2]), 16), bones: weightsFrom([from.cuff].map(c => mirrorPart(c)).concat(from.cuff)), density: .9, fine: 8e-4 });
add("kragen", "main", model(plain(collar), box([-.135, 1.36, -.14], [.135, 1.55, .14]), .0042, .0013), { f: collar, paint: (p, t) => knit(t, acrossCollar(p), atan2(p[0], p[2] + .02), 34), bones: cloth, density: 1, fine: 8e-4 });
add("shirt", "main", model(tee, box([-.15, .78, -.12], [.15, 1.50, .17]), .0056, .0046, () => .08), { f: teeBody, paint: ([x, y, z], t) => {
  set(t, 0xefeae0, .86); shade(t, 1 + .06 * fbm(x, y, z, 300, 2)); t.lift = .00012 * fbm(x, y, z, 500, 2); const e = y - 1.437 - .55 * max(abs(x) - .025, 0) - .10 * max(-z, 0) + .014; const rib = line(e, .0008, .0012); t.lift -= .0008 * rib; shade(t, 1 - .22 * rib); form(t, .50, .06);
}, bones: cloth, density: .8 });
// The badge on the back: felt with golden letters.
const patchAt = (x, y) => [-x, y - 1.185], back = (x, y, z) => z > 0 ? .1 : smax(jacket(x, y, z) - .0040, hypot(...patchAt(x, y)) - .102, .003);
add("abzeichen", "main", model(back, box([-.115, 1.07, -.20], [.115, 1.30, -.10]), .0052, .0018, () => .05), { f: back, bones: cloth, density: 1.35, paint: ([x, y, z], t) => {
  const [u, v] = patchAt(x, y), r = hypot(u, v), th = atan2(u, v), under = atan2(u, -v); set(t, 0x1d1a1f, .95); shade(t, 1 + .3 * fbm(x, y, z, 260, 2)); t.lift = .0003 * fbm(x, y, z, 420, 2);
  const h = .0165, up = GOLDIE.at(th * .0765 / h, (r - .0680) / h) * h - .0030, low = MC.at(under * .0765 / h, (.0850 - r) / h) * h - .0030, g = letterG(u, v, .0300, .0088), star = min(...[-1, 1].map(s => { const c = [s * .0765, -.010], a = atan2(u - c[0], v - c[1]), q = hypot(u - c[0], v - c[1]); return q - .0042 * (1 + .45 * cos(5 * a)); }));
  const mark = min(up, low, g, star, abs(r - .0980) - .0026, abs(r - .0565) - .0013), k = 1 - smoothstep(-.0004, .0008, mark); blend(t, GOLD, k, .42, .30); blend(t, 0xffd877, k * .55 * smoothstep(-.02, .06, v)); shade(t, 1 - .5 * (1 - smoothstep(.0008, .0030, mark)) * (1 - k)); t.lift += .0011 * (1 - smoothstep(-.0016, .0006, mark)); shade(t, 1 + .10 * k * sin((u * .6 + v) * 2600)); form(t, .30, .05);
} });
const welts = (x, y, z) => { const u = abs(x) - .138, v = y - 1.005, c = cos(.32), s = sin(.32), a = abs(u * c + v * s) - .0085, b = abs(-u * s + v * c) - .052; return z < 0 ? .1 : smax(jacket(x, y, z) - .0036, max(a, b), .002); };
add("taschen", "main", model(welts, box([-.18, .93, .08], [.18, 1.08, .20]), .0046, .0012), { f: welts, bones: cloth, density: 1, paint: (p, t) => { leather(p, t); const u = abs(p[0]) - .138, v = p[1] - 1.005; blend(t, GOLD, .9 * stitch(-u * .31 + v * .95, abs(u * .95 + v * .31) - .0062), .5, .3); } });
add("knoepfe", "main", join(buttons.flatMap(y => [1, -1].map(s => { const x = s * (openAt(y) + .0135), f = (a, b, c) => coat(a, b, c); let z = .3; for (let i = 0; i < 60; i++) z -= clamp(f(x, y, z), -.01, .01); const n = gradient(f, x, y, z, .006); return dome([x, y, z], n, .0078, .0036); }))), { bones: cloth, density: 1, paint: (p, t) => gold(t) });
function dome(at, n, r, h) { const u = unit([n[2], 0, -n[0]]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], out = { position: [], normal: [], index: [] }, rows = [[1, -.6, 1, 0], [1, .35, .9, .45], [.72, .9, .45, .9], [0, 1, 0, 1]], N = 10; for (const [a, b, c, d] of rows) for (let i = 0; i < N; i++) { const w = i / N * 2 * PI, o = [0, 1, 2].map(k => u[k] * cos(w) + v[k] * sin(w)); out.position.push(...[0, 1, 2].map(k => at[k] + o[k] * a * r + n[k] * b * h)); out.normal.push(...unit([0, 1, 2].map(k => o[k] * c + n[k] * d))); } for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; out.index.push(a, b, a + N, b, b + N, a + N); } return out; }

const denim = ([x, y, z], t) => {
  const ax = abs(x), [cx, r, cz] = LEG(y), a = atan2(ax - cx, z - cz); set(t, 0x202c4e, .90); const worn = max(bump(a, .1, .8) * (bump(y, .62, .15) + .8 * bump(y, .45, .07)), bump(abs(a), PI, .7) * .5 * bump(y, .70, .10));
  blend(t, 0x6079a8, .50 * clamp(worn + .35 * fbm(x, y, z, 26), 0, 1)); blend(t, 0x7c93bd, .50 * smoothstep(.08, .4, t.edge)); shade(t, 1 + .16 * fbm(x * .4, y * 1.6, z * .4, 330, 2)); t.lift = .00022 * fbm(x, y, z, 460, 2);
  const outer = (a - PI / 2) * r, inner = (a + PI / 2) * r, seam = max(line(outer, .0009, .0016), y < .72 ? line(inner, .0009, .0016) : 0), low = y - .088, turn = line(low, .0008, .0016), pocket = z > 0 && y > .74 ? hypot(ax - .215, y - .925) - .115 : 1;
  t.lift -= .0012 * seam + .0009 * turn; shade(t, 1 - .4 * seam - .3 * turn); const thread = max(stitch(y, outer - .006), stitch(y, outer - .011), stitch(a * r, low + .004), stitch(ax + y, pocket + .004), stitch(ax + y, pocket + .009)); blend(t, 0xd79a3a, .85 * thread, .7); t.lift += .0003 * thread; shade(t, 1 - .4 * line(pocket, .0008, .0016)); form(t, .50, .12);
};
add("jeans", "main", model(jeans, box([-.275, .045, -.17], [.275, 1.0, .185]), .0062, .0045, (x, y) => y > .36 && y < .58 || y > .74 ? .045 : .08), { f: jeans, paint: denim, bones: legs, density: .75 });

const inCap = p => capFrame(...p);
add("cap", "main", model(crown, box([-.15, 1.67, -.17], [.15, 1.90, .185]), .0050, .0017), { f: crown, bones: rigid("Head"), density: 1.05, paint: (p, t) => {
  const [u, v, w] = inCap(p), s = seams(u, w); set(t, 0x1f1b24, .84); shade(t, 1 + .18 * fbm(...p, 300, 2)); t.lift = .00018 * fbm(...p, 480, 2); const th = max(stitch(v + hypot(u, w), s - .0055), v > -.006 ? 0 : 0); blend(t, 0xc8902c, .8 * th * (v < .150), .6); t.lift += .0003 * th;
  // Eyelets in the panels, the button in gold.
  const a = atan2(u, w) * 3 / PI, k = a - Math.floor(a) - .5, eye = hypot(k * PI / 3 * hypot(u, w), (v - .098) * 1.3); if (eye < .0060) { blend(t, GOLD, 1, .4, .4); if (eye < .0028) { set(t, 0x08070a, .9); t.lift -= .001; } } if (v > .15 && hypot(u, w + .005) < .0125) gold(t, .3); form(t, .42, .16);
} });
add("schirm", "tint", model(brim, box([-.15, 1.64, .05], [.17, 1.76, .27]), .0042, .0010), { f: brim, bones: rigid("Head"), density: 1.05, reach: .004, paint: (p, t) => {
  const [u, v, w] = inCap(p), out = (hypot(u / .114, (w - .085) / .150) - 1) * .11, up = v > .004 - 1.35 * u * u - .10 * max(w - .12, 0); set(t, up ? 0xe4e4e4 : 0x8c8c8c, .82); shade(t, 1 + .12 * fbm(...p, 300, 2)); if (up) for (let k = 0; k < 6; k++) { const s = stitch(atan2(u, w) * .15, out + .006 + .0095 * k, .007, .0009); blend(t, 0xffffff, .7 * s); t.lift += .0003 * s; } form(t, .34, .12);
} });
add("cap_g", "main", model(badge, box([-.06, 1.73, .11], [.08, 1.82, .19]), .0026, .0009), { f: badge, bones: rigid("Head"), density: 1.6, reach: .004, paint: (p, t) => { gold(t, .30); shade(t, 1 + .08 * sin((p[0] + p[1]) * 3000)); } });
add("brille", "main", model(rims, box([-.13, 1.635, -.01], [.13, 1.71, .20]), .0025, .0010), { f: rims, bones: rigid("Head"), density: 1.3, reach: .004, paint: (p, t) => gold(t, .20) });
add("glas", "main", glasses(), { bones: rigid("Head"), density: 1.4, paint: ([x, y], t) => {
  const v = (y - SHADE_Y) / .024; set(t, 0x120d14, .07, .15); blend(t, 0x6a3a12, .75 * smoothstep(.3, -1, v)); const s = x + .55 * (y - SHADE_Y) - .0445 * sign(x); blend(t, 0xf2dcc0, .34 * max(line(s + .010, .0045, .001), line(s - .001, .0018, .001)));
} });

const head = reshaped(cut(from.head, (x, y) => y < 1.80), widen);
add("kopf", "main", head, { bones: null, density: 1.45, paint: (p, t) => {
  taken(head, p, t); const [x, y, z] = p, dark = (t.r + t.g + t.b) / 418, hair = 1 - smoothstep(.45, .62, dark); darker(t); t.rough = mix(t.rough, .46, .5);
  // Warm light on cheeks and forehead, darker lips, a dense short beard along the jaw.
  const lip = hypot(x / .026, (y - 1.5785) / .0105) < 1.15 && z > .13 ? 1 - smoothstep(.75, 1.15, hypot(x / .026, (y - 1.5785) / .0105)) : 0; blend(t, 0x7c3f34, .55 * lip, .38);
  blend(t, 0x9c6038, .35 * bump(abs(x), .058, .028) * bump(y, 1.625, .022) * smoothstep(.08, .13, z)); const jaw = smoothstep(1.600, 1.560, y - .55 * max(abs(x) - .055, 0)) * smoothstep(1.500, 1.520, y) * smoothstep(-.005, .03, z) * (1 - lip), rough = .10 * noise3(x * 500, y * 400, z * 500), chin = smoothstep(1.08, .84, hypot(x / .046, (y - 1.553) / .050) + rough) * smoothstep(1.6035, 1.5985, y + .22 * abs(x) + .02 * rough) * smoothstep(.09, .11, z) * (1 - lip); blend(t, 0x120c0c, .80 * chin, .8); blend(t, 0x1a1110, .62 * jaw * (.7 + .5 * noise3(x * 900, y * 700, z * 900)), .75); t.lift = .00015 * jaw * noise3(x * 1100, y * 800, z * 1100);
  if (hair > 0) shade(t, 1 - .25 * hair); shade(t, mix(.62, 1, smoothstep(0, .8, t.light)));
} });
const goatee = reshaped(cut(from.beard, (x, y, z) => abs(x) < .047 && z > .10), widen);
add("bart", "main", goatee, { bones: null, density: 1.0, paint: (p, t) => { taken(goatee, p, t); shade(t, .55); blend(t, 0x0f0a0b, .35); } });
const fist = from.fist;
const fistR = add("faust_r", "main", fist, { bones: null, density: 1.1, paint: (p, t) => { taken(fist, p, t); darker(t); blend(t, 0x8d5a3a, .22 * smoothstep(.1, .5, t.edge)); shade(t, mix(.6, 1, t.light)); } });
const shoeR = add("schuh_r", "main", from.shoe, { bones: null, density: .8, paint: (p, t) => {
  const s = from.shoe; taken(s, p, t); const [x, y, z] = p, side = abs(abs(x) - .1415); set(t, 0xf3f0e8, .46); t.shade = undefined; shade(t, 1 + .04 * fbm(x, y, z, 60)); const toe = smoothstep(.118, .122, z + .35 * (y - .06)), heel = smoothstep(-.050, -.056, z + .25 * (y - .06)), wing = line(y - (.066 + .30 * z), .0085, .001) * (z > -.052 ? 1 : 0) * (z < .10 ? 1 : 0) * smoothstep(.030, .036, side);
  blend(t, GOLD, max(toe * .0, heel, wing), .30, .45); blend(t, 0xd9d2c4, toe, .5); t.lift = -.0009 * (line(z + .35 * (y - .06) - .120, .0008, .0016) + line(z + .25 * (y - .06) + .053, .0008, .0016)) + .0006 * wing; form(t, .40, .05);
} });
const soleR = add("sohle_r", "main", from.sole, { bones: null, density: .7, paint: (p, t) => { taken(from.sole, p, t); set(t, 0xf5f2ea, .55); t.shade = undefined; const [x, y, z] = p; blend(t, GOLD, line(y - .030, .0035, .0008), .35, .35); t.lift = -.0008 * line(y - .012, .0012, .0012) + .0006 * (y < .010 ? sign(sin(z * 420)) : 0); form(t, .36, .05); } });
const lacesR = add("senkel_r", "main", join(from.laces), { weights: from.laces.flatMap(l => l.weights), oldUv: from.laces.flatMap(l => l.oldUv), bones: null, density: .7, paint: (p, t) => { set(t, 0x25212a, .8); form(t, .3, .1); } });

add("kette", "main", chain(), { bones: weightsFrom([from.hoodie], (x, y, z) => abs(x) < .14 && z > .0), density: .75, paint: (p, t) => gold(t, .22) });
add("medaillon", "main", model(medallion, box([-.06, 1.085, HANG[2] - .02], [.06, 1.225, HANG[2] + .025]), .0028, .0010), { f: medallion, bones: rigid("UpperChest"), density: 1.7, reach: .004, paint: (p, t) => {
  const [u, v, w] = inMedal(...p), r = hypot(u, v), g = letterG(u, v, .0225, .0062); gold(t, .22);
  // The field behind the G is black, the rim is set with stones.
  if (w > .002 && r < .0435 && g > .0002) { set(t, 0x17131a, .35, .1); shade(t, 1 + .4 * t.light); }
  const a = atan2(u, v) * 26 / (2 * PI), k = a - Math.round(a), gem = hypot(k * 2 * PI / 26 * r, r - .0485); if (w > .004 && gem < .0046) { set(t, 0xf4fbff, .08, .1); const f = ((Math.floor((atan2(k, r - .0485) / PI + 1) * 3) * 37) % 5) / 5; blend(t, 0x9fc6e6, .55 * f); t.lift = .0012 * smoothstep(.0046, .002, gem); if (gem > .0038) blend(t, 0x6a3d10, .8); }
} });
add("mikrofon", "main", model(mic, box([.13, .64, -.19], [.27, .85, -.03]), .0036, .0012), { f: mic, bones: rigid("Hips"), density: 1.1, reach: .004, paint: (p, t) => {
  const [u, v, w] = micAt(...p); gold(t, .24); if (v > -.003) { const a = atan2(u, w), b = Math.asin(clamp(v / .0255, -1, 1)), mesh = max(abs(sin(a * 14 + b * 16)), abs(sin(a * 14 - b * 16))); shade(t, .55 + .55 * smoothstep(.82, .98, mesh)); t.lift = .0010 * smoothstep(.8, 1, mesh); t.rough = .38; } if (abs(v + .050) < .0115) { set(t, 0x1c181d, .5); form(t); }
} });
const bracelets = join([[.7225, .0050], [.7350, .0038], [.7460, .0038]].map(([x, r]) => { const out = { position: [], normal: [], index: [] }, n = 26, m = 7; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i / n * 2 * PI, b = j / m * 2 * PI, o = [0, cos(a), sin(a)], N = [sin(b), o[1] * cos(b), o[2] * cos(b)]; out.position.push(-(x + r * N[0]), 1.413 + .0400 * o[1] + r * N[1], .009 + .0375 * o[2] + r * N[2]); out.normal.push(-N[0], N[1], N[2]); const p = i * m + j, q = i * m + (j + 1) % m, u = ((i + 1) % n) * m + j, v = ((i + 1) % n) * m + (j + 1) % m; out.index.push(p, q, u, q, v, u); } return out; }));
add("armreifen", "main", bracelets, { bones: rigid("HandR"), density: .8, paint: (p, t) => gold(t, .22) });

/** A part on the other side, with the same picture. */
function mirrorPart(p) { const swap = n => n.replace(/[LR]$/, s => s === "L" ? "R" : "L"), out = { ...p, position: p.position.map((v, i) => i % 3 ? v : -v), normal: p.normal.map((v, i) => i % 3 ? v : -v), index: [] }; for (let i = 0; i < p.index.length; i += 3) out.index.push(p.index[i], p.index[i + 2], p.index[i + 1]); if (p.weights) out.weights = p.weights.map(w => new Map([...w].map(([b, v]) => [swap(b), v]))); return out; }

// ---------- light, weights, atlas ----------
const capsule = roundCone([0, 1.60, .02], [0, 1.68, .025], .098, .112), leg = (x, y, z) => { const [cx, r, cz] = LEG(y); return max(section(abs(x) - cx, z, r, r, cz, 2.2), .06 - y); };
const scene = (x, y, z) => { let d = abs(x) < .4 || y > 1.2 ? jacket(x, y, z) : 1; d = max(d, HEM - .03 - y, -opening(x, y, z)); d = min(d, y < 1 ? min(leg(x, y, z), max(teeBody(x, y, z), .8 - y)) : max(teeBody(x, y, z), y - 1.43)); if (y > 1.38) { d = min(d, capsule(x, y, z), collarBand(x, y, z)); if (y > 1.60) d = min(d, crown(x, y, z), brim(x, y, z)); } return min(d, y + .02); };
const REACH = [.010, .024, .055, .11];
for (const p of parts) {
  p.light = []; const n = p.position.length / 3;
  for (let i = 0; i < n; i++) { const P = p.position.slice(3 * i, 3 * i + 3), N = p.normal.slice(3 * i, 3 * i + 3), base = clamp(scene(...P), -.012, 0); let hidden = 0, weight = 0; REACH.forEach((r, k) => { const w = 1 / (k + 1); hidden += w * clamp((r - (scene(P[0] + N[0] * r, P[1] + N[1] * r, P[2] + N[2] * r) - base)) / r, 0, 1.1); weight += w; }); p.light.push(clamp(1 - 1.15 * hidden / weight + .12, 0, 1)); }
  if (p.bones) p.weights = Array.from({ length: n }, (_, i) => p.bones(...p.position.slice(3 * i, 3 * i + 3)));
  p.charts = unwrap(p).map(c => ({ ...c, density: p.density }));
}
log("Gewichte, Licht und Abwicklung");
const scale = pack(parts.flatMap(p => p.charts), SIZE, 4); log(`Atlas ${SIZE}: ${scale.toFixed(0)} Punkte je Meter, ${parts.reduce((s, p) => s + p.charts.length, 0)} Stücke`);
const atlas = paintAtlas(parts, SIZE); log("Texturen gemalt");

// ---------- export ----------
const twins = [cuff, fistR, shoeR, soleR, lacesR];
function geometryOf(list) {
  const position = [], normal = [], uv = [], skinIndex = [], skinWeight = [], indices = [];
  const emit = (p, twin) => {
    const m = twin ? mirrorPart(p) : p, map = new Map();
    p.charts.forEach((c, k) => { for (const tri of c.tris) for (let q = 0; q < 3; q++) {
      const i = m.index[3 * tri + q], key = `${i},${k}`;
      if (!map.has(key)) {
        map.set(key, position.length / 3); position.push(...m.position.slice(3 * i, 3 * i + 3)); normal.push(...m.normal.slice(3 * i, 3 * i + 3));
        const o = p.position.slice(3 * i, 3 * i + 3), on = (A, a0) => (o[0] * A[0] + o[1] * A[1] + o[2] * A[2] - a0) * c.s; uv.push((c.x + on(c.U, c.u0)) / SIZE, (c.y + on(c.V, c.v0)) / SIZE);
        const top = [...m.weights[i]].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, v]) => s + v, 0), w = [0, 1, 2, 3].map(j => top[j] ? Math.round(top[j][1] / sum * 65535) : 0); w[0] += 65535 - w.reduce((a, b) => a + b, 0);
        for (let j = 0; j < 4; j++) { skinIndex.push(top[j] ? boneIndex[top[j][0]] : 0); skinWeight.push(w[j]); }
      }
      indices.push(map.get(key));
    } });
  };
  for (const p of list) { emit(p); if (twins.includes(p)) emit(p, true); }
  const g = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n), short = v => Math.round(clamp(v, 0, 1) * 65535);
  g.setAttribute("position", f(position, 3)); g.setAttribute("normal", new T.BufferAttribute(Int8Array.from(normal, v => Math.round(clamp(v, -1, 1) * 127)), 3, true)); g.setAttribute("uv", new T.BufferAttribute(Uint16Array.from(uv, short), 2, true)); g.setAttribute("skinIndex", new T.BufferAttribute(Uint8Array.from(skinIndex), 4)); g.setAttribute("skinWeight", new T.BufferAttribute(Uint16Array.from(skinWeight), 4, true));
  g.setIndex(position.length / 3 > 65535 ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1)); return g;
}
for (const name of ["main", "tint"]) {
  const was = old[name], g = geometryOf(parts.filter(p => p.material === name)), mesh = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ name })); mesh.name = name; was.parent.add(mesh); was.parent.remove(was); mesh.bind(SKIN, new T.Matrix4());
  log(`${name}: ${g.attributes.position.count} Punkte, ${g.index.count / 3} Dreiecke`);
}
gltf.scene.updateMatrixWorld(true);
const named = o => Array.isArray(o) ? o.map(named) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => k === "index" && typeof v === "number" ? ["image", source.json.images[source.json.textures[v].source].name] : [k, named(v)])) : o;
const materials = Object.fromEntries(source.json.materials.map(m => [m.name, named(m)]));
const images = { Farbe: [atlas.color, .86], Relief: [atlas.relief, .84], Material: [halved(atlas.stuff), .84] };
for (const [name, [im, q]] of Object.entries(images)) images[name] = { mimeType: "image/jpeg", bytes: await jpeg.encode(im, q) };
await jpeg.close();
const exported = Buffer.from(await new GLTFExporter().parseAsync(gltf.scene, { binary: true, animations: gltf.animations, onlyVisible: false }));
const glb = embed(exported, { images, materials, sampler: source.json.samplers[0], copyright: "MC Goldie / GoldenSchmidtGames. Head and hands after Quaternius' Universal Base Characters (CC0)." });
mkdirSync(`${OUT}/lab`, { recursive: true }); writeFileSync(`${OUT}/lab/goldie_forge.glb`, glb);
log(`goldie_forge.glb: ${(glb.length / 1e6).toFixed(2)} MB (Bilder ${Object.values(images).map(i => (i.bytes.length / 1e3).toFixed(0)).join(", ")} kB)`);

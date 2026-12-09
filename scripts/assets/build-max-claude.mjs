/**
 * "Wikinger Max (Claude)": a second, independent model of Wikinger Max, modelled from a photo
 * in this script (signed distance shapes, see sdf-model.mjs) on Max's prototype skeleton.
 * Only the bones (names, hierarchy, rest pose) and the clips come from max_hornhelm.glb; the
 * finger and thumb pivots sit where this model's open hands bend (the clips only turn them).
 *
 * - public/models/lab/max_claude.glb       skinned meshes "fabric" and "hardware", skeleton, Max's clips
 * - public/models/tex/lab/max_claude.png   colour palette (one cell per colour)
 *
 * Developer gallery only, not precached. Run: node scripts/assets/build-max-claude.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import {
  clamp, smoothstep, smin, smax, sphere, ellipsoid, roundCone, tube, roundBox, frame, torus, halfSpace, profile, loft,
  union, intersect, subtract, offset, scaled, noise3, gradient, project, surfaceNets, simplify, sweep, spline, palettePng
} from "./sdf-model.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const FILE = "max_claude";
const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

// ---------- colours (from the photo; one palette cell each) ----------
const COLORS = {
  skin: "#eebf9c", jacket: "#a891da", piping: "#27232c", hoodie: "#ece3d0", jeans: "#bcc5d1", shoe: "#f3f0ea", sole: "#d4cdc0",
  hat: "#6d4128", band: "#b39143", stud: "#d2b061", horn: "#f2ead9", glasses: "#c49770", eye: "#2a1c16", light: "#ffffff",
  brow: "#5f3b24", beard: "#8b5734", mouth: "#8f4136", bag: "#84707e", zip: "#3a3337", strap: "#25222a", cord: "#f8f4ec", aglet: "#cbc3b6"
};
const PALETTE = Object.keys(COLORS), uvOf = name => (PALETTE.indexOf(name) + .5) / PALETTE.length;

// ---------- skeleton (Max's prototype rig) ----------
const max = await load("public/models/max_hornhelm.glb");
const rig = max.scene.getObjectByName("Max_Rig").clone(true);
const root = new T.Group(); root.name = FILE; root.add(rig); root.updateMatrixWorld(true);
const bones = []; rig.traverse(o => { if (o.isBone) bones.push(o); });
const bone = name => bones.find(b => b.name === name);
const J = Object.fromEntries(bones.map(b => [b.name, b.getWorldPosition(new T.Vector3()).toArray()]));

// Open hands: the finger group bends at the knuckles, the thumb at its root near the wrist.
const HAND = { knuckle: .789, thumb: [.711, 1.405, .034] };
for (const [s, k] of [["L", 1], ["R", -1]]) {
  const place = (name, world) => { const b = bone(name); b.position.copy(b.parent.worldToLocal(new T.Vector3(...world))); };
  place(`Fingers${s}`, [k * HAND.knuckle, 1.414, .004]);
  place(`Thumb${s}`, [k * HAND.thumb[0], HAND.thumb[1], HAND.thumb[2]]);
}
root.updateMatrixWorld(true);
for (const b of bones) J[b.name] = b.getWorldPosition(new T.Vector3()).toArray();

// ---------- skin weights ----------
const index = Object.fromEntries(bones.map((b, i) => [b.name, i]));
/** Weight shares along a chain: `links` = [[bone, end, halfBlend], …, [lastBone]] with ends increasing in `t`. */
function chain(t, links, total, add) {
  let below = 1;
  for (let i = 0; i < links.length; i++) {
    const [name, end, blend] = links[i], above = end === undefined ? 0 : smoothstep(end - blend, end + blend, t);
    add(name, (below - above) * total); below = above;
  }
}
/**
 * Body, clothing and hood: the spine by height, arms by distance from the middle, legs per side
 * below the hips. Hanging garments (jacket, hoodie) follow the thighs only partly.
 */
function bodyWeights(x, y, z, { hanging = false, headFrom = 1.53 } = {}) {
  const w = new Map(), add = (name, v) => { if (v > 1e-4) w.set(name, (w.get(name) ?? 0) + v); };
  const ax = Math.abs(x), S = x >= 0 ? "L" : "R";
  const arm = smoothstep(.11, .21, ax) * Math.max(smoothstep(1.3, 1.38, y), smoothstep(.21, .27, ax));
  const leg = (1 - smoothstep(.72, .92, y)) * (1 - arm) * (hanging ? .6 : 1);
  const torso = Math.max(0, 1 - arm - leg);
  chain(y, [["Hips", 1, .06], ["Spine", 1.21, .06], ["Chest", 1.32, .05], ["UpperChest", 1.43, .04], ["Neck", headFrom, .03], ["Head"]], torso, add);
  chain(ax, [[`Shoulder${S}`, .201, .05], [`UpperArm${S}`, .466, .045], [`LowerArm${S}`, .695, .015], [`Hand${S}`]], arm, add);
  for (const [side, share] of [["L", smoothstep(-.02, .02, x)], ["R", 1 - smoothstep(-.02, .02, x)]]) {
    if (share * leg < 1e-4) continue;
    const toes = smoothstep(.105, .145, z);
    chain(-y, [[`UpperLeg${side}`, -.47, .05], [`LowerLeg${side}`, -.121, .03], ["foot"]], share * leg, (name, v) => {
      if (name === "foot") { add(`Foot${side}`, v * (1 - toes)); add(`Toes${side}`, v * toes); } else add(name, v);
    });
  }
  return w;
}
const rigid = name => () => new Map([[name, 1]]);

// ---------- shapes ----------
/** Mirrors a shape of the left side (+X) to the right. */
const R = f => (x, y, z) => f(-x, y, z);
const both = f => union(0, f, R(f));
/** Plush or fleece: a little noise on the surface, fading out below `calm` (where it meets the collar). */
const fleece = (f, a = .0016, scale = 70, calm = -1) => (x, y, z) => f(x, y, z) + a * smoothstep(calm, calm + .06, y) * noise3(x * scale, y * scale, z * scale);

// Head group (head, hood, hat, face) a little larger than life for a readable face on phones.
const HEAD_SCALE = 1.08, HEAD_PIVOT = [0, 1.47, 0];
const H = f => scaled(f, HEAD_PIVOT, HEAD_SCALE);
const hp = p => p.map((v, i) => HEAD_PIVOT[i] + (v - HEAD_PIVOT[i]) * HEAD_SCALE);

// Face and neck.
const skull = union(.03,
  ellipsoid([0, 1.664, -.006], [.087, .11, .101]),
  ellipsoid([0, 1.598, .02], [.077, .074, .084]),
  sphere([0, 1.541, .057], .033),
  roundCone([0, 1.42, -.014], [0, 1.56, -.006], .051, .049));
const face = union(.014, skull, roundCone([0, 1.651, .092], [0, 1.611, .116], .0105, .0155), both(sphere([.041, 1.606, .07], .031)));
const head = H(face);
/** Point on the face surface seen from the front at (x, y). */
const onFace = (x, y, out = 0) => { let z = .25; for (let i = 0; i < 60 && head(x, y, z) > 1e-4; i++) z -= Math.max(head(x, y, z), 2e-4); return [x, y, z + out]; };

// Hood: fleece around the face, opening cut out in front.
const hood = H(fleece(subtract(.016,
  union(.05, ellipsoid([0, 1.658, -.03], [.112, .136, .13]), roundCone([0, 1.465, -.056], [0, 1.56, -.052], .086, .08)),
  ellipsoid([0, 1.612, .112], [.08, .108, .1])), .0009, 60, 1.49));

// Plush viking hat: brown dome tilted back, golden band and centre stripe, studs, two horns.
const HAT = [0, 1.723, -.022], BRIM = [0, 1.713, .1], BRIM_N = new T.Vector3(0, 1, -.33).normalize().toArray();
const domeShape = ellipsoid(HAT, [.131, .119, .143]), above = halfSpace(BRIM, BRIM_N);
const brimHeight = (x, y, z) => (x - BRIM[0]) * BRIM_N[0] + (y - BRIM[1]) * BRIM_N[1] + (z - BRIM[2]) * BRIM_N[2];
const dome = H(fleece(intersect(.012, domeShape, above), .0018, 55));
const band = H(intersect(.003, offset(domeShape, .008), (x, y, z) => { const h = brimHeight(x, y, z); return Math.max(-h - .002, h - .028); }));
const stripe = H(intersect(.003, offset(domeShape, .007), (x, y, z) => Math.abs(x) - .019, above));
const studAt = (angle, height) => {
  const dir = [Math.sin(angle), 0, Math.cos(angle)];
  let p = [HAT[0] + dir[0] * .2, 0, HAT[2] + dir[2] * .2];
  p[1] = BRIM[1] + height - .33 * (BRIM[2] - p[2]);
  return project(offset(domeShape, .008), p);
};
const studs = H(union(0, ...[-2.4, -1.75, -1.1, -.45, .45, 1.1, 1.75, 2.4].map(a => sphere(studAt(a, .015), .0085)),
  ...[[.0, 1.85, .065], [.0, 1.865, 0], [0, 1.85, -.065]].map(p => sphere(project(offset(domeShape, .007), p), .009))));
const HORN = spline([[.1, 1.748, -.012], [.162, 1.772, -.006], [.2, 1.826, .004], [.214, 1.894, .018], [.198, 1.958, .032]], 4);
const hornRadius = HORN.map((_, i) => .043 * (1 - i / HORN.length) ** .9 + .004);
const hornShape = tube(HORN, hornRadius, .004);
const horns = H(fleece(both(hornShape), .001, 80));
const hornDir = new T.Vector3(...HORN[3]).sub(new T.Vector3(...HORN[1])).normalize();
const cuffRot = (() => { const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), hornDir), m = new T.Matrix4().makeRotationFromQuaternion(q).invert().elements; return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]; })();
// The cuff sits where the horn leaves the dome.
const cuffIndex = HORN.findIndex(p => domeShape(...p) > .004), cuffAt = HORN[cuffIndex];
const cuffs = H(both(torus(cuffAt, hornRadius[cuffIndex] + .003, .0095, cuffRot)));

// Eyes, brows, mustache, mouth and beard.
const EYE_X = .034, EYE_Y = 1.639;
const eyeAt = onFace(EYE_X * HEAD_SCALE, hp([0, EYE_Y, 0])[1], -.0035);
const eyes = both(ellipsoid(eyeAt, [.0088, .0118, .007]));
const lights = both(sphere([eyeAt[0] - .003, eyeAt[1] + .004, eyeAt[2] + .0065], .0024));
const brow = spline([[.017, 1.669], [.035, 1.676], [.053, 1.67]].map(([x, y]) => onFace(x * HEAD_SCALE, hp([0, y, 0])[1], .0025)), 4);
const brows = both(tube(brow, brow.map((_, i) => .0042 + .0012 * Math.sin(Math.PI * i / (brow.length - 1))), .002));
const MOUTH_Y = hp([0, 1.564, 0])[1];
const smile = spline([[-.022, .006], [-.01, .001], [0, 0], [.01, .001], [.022, .006]].map(([x, dy]) => onFace(x * HEAD_SCALE, MOUTH_Y + dy, .0005)), 3);
const mouth = tube(smile, smile.map(() => .0036));
const stache = spline([[-.036, -.01], [-.022, .0035], [-.01, .009], [0, .008], [.01, .009], [.022, .0035], [.036, -.01]].map(([x, dy]) => onFace(x * HEAD_SCALE, MOUTH_Y + .017 + dy, .0035)), 3);
const mustache = tube(stache, stache.map((_, i) => .0045 + .0035 * Math.sin(Math.PI * i / (stache.length - 1))), .003);
const beard = intersect(.004, offset(head, .0065),
  union(.03, ellipsoid(hp([0, 1.548, .032]), [.1, .074, .1]), both(ellipsoid(hp([.075, 1.6, .0]), [.03, .07, .05]))),
  (x, y, z) => -ellipsoid([0, MOUTH_Y - .001, .1], [.028, .0085, .03])(x, y, z),
  // Ends under the jaw, not on the neck.
  (x, y, z) => hp([0, 1.503, 0])[1] + .45 * (.055 - z) - y);
const bearded = fleece(beard, .0011, 140);

// Glasses: two rounded frames tilted with the face, a bridge and temples into the hood.
/** Closed loop of a rounded rectangle (half sizes hx, hy, corner radius r) in the frame `rot` at `c`. */
function roundedLoop(c, hx, hy, r, rot, per = 6) {
  const pts = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= per; i++) {
    const a = (a0 + 90 * i / per) * Math.PI / 180, lx = sx * (hx - r) + r * Math.cos(a), ly = sy * (hy - r) + r * Math.sin(a);
    pts.push([0, 1, 2].map(k => c[k] + lx * rot[k] + ly * rot[3 + k]));
  }
  pts.push(pts[0]);
  return pts;
}
const LENS = [eyeAt[0] + .001, eyeAt[1] + .002, onFace(eyeAt[0], eyeAt[1])[2] + .016];
const lensRight = [-LENS[0], LENS[1], LENS[2]];
const lensRot = [frame(0, .2, .03), frame(0, -.2, -.03)];
const lensLoops = [roundedLoop(LENS, .028, .0215, .014, lensRot[0]), roundedLoop(lensRight, .028, .0215, .014, lensRot[1])];
const bridge = spline([[LENS[0] - .027, LENS[1] + .007, LENS[2] + .004], [0, LENS[1] + .011, LENS[2] + .008], [lensRight[0] + .027, LENS[1] + .007, LENS[2] + .004]], 4);
const temple = side => spline([[side * (LENS[0] + .029), LENS[1] + .009, LENS[2] - .006], [side * .083, LENS[1] + .012, LENS[2] - .03], [side * .094, LENS[1] + .012, .0]], 6);

// Torso garments. Rows: [y, half width, half depth, z centre].
const JACKET_ROWS = [[.775, .196, .142, .004], [.9, .192, .138, .008], [1.05, .188, .133, .015], [1.2, .194, .138, .018], [1.31, .188, .128, .01], [1.39, .168, .112, -.002], [1.44, .126, .092, -.01], [1.478, .084, .078, -.014]];
const sleeve = tube([[.1, 1.426, -.008], [.2, 1.421, -.004], [.466, 1.417, 0], [.664, 1.417, .008]], [.071, .073, .062, .053], .02);
const cuff = roundCone([.655, 1.417, .008], [.688, 1.417, .009], .047, .046);
const jacketBody = union(.04, loft(JACKET_ROWS, .014), union(.006, sleeve, cuff), R(union(.006, sleeve, cuff)));
const opening = profile([[.77, .104], [1.0, .092], [1.2, .079], [1.38, .064], [1.53, .052]]);
const front = (x, y, z) => Math.max(Math.abs(x) - opening(y)[0], -z);
const hoodieShape = loft(JACKET_ROWS.map(([y, a, b, c]) => [y + (y < .8 ? .018 : 0), a - .012, b - .015, c - .002]), .016);
const hoodie = fleece(hoodieShape, .0013, 60);
// Collar: a band 12 mm thick that follows hood and hoodie around the neck, with a flat top edge.
const NECK_TOP = 1.486;
const neckCore = union(.01, hood, hoodieShape);
const jacketOuter = union(.02, jacketBody, intersect(.004, offset(neckCore, .0135), (x, y, z) => y - NECK_TOP, (x, y, z) => 1.36 - y));
const neckHole = intersect(.01, offset(neckCore, .0015), (x, y, z) => 1.38 - y);
const jacket = subtract(.005, subtract(.004, jacketOuter, neckHole), front);
// Black piping along both front edges, wrapped over the cut.
const piping = intersect(.002, offset(jacketOuter, .0032), (x, y, z) => Math.abs(Math.abs(x) - opening(y)[0] - .0035) - .0055, (x, y, z) => .02 - z, (x, y, z) => y - 1.468);

// Jeans and sneakers.
const pelvis = loft([[.74, .168, .104, .0], [.86, .172, .108, .0], [1.0, .165, .104, .0]], .025);
const legL = tube([[.106, .8, .0], [.123, .47, .014], [.132, .13, .004], [.133, .082, .0]], [.094, .075, .07, .072]);
const jeans = union(.04, pelvis, legL, R(legL));
const FOOT_X = .133;
// Sneakers: low toe box, padded collar, flat sole with a little toe spring.
const shoeUpper = intersect(.005, union(.022,
  ellipsoid([FOOT_X, .06, -.05], [.046, .05, .052]),
  ellipsoid([FOOT_X, .057, .04], [.051, .047, .086]),
  ellipsoid([FOOT_X + .004, .043, .13], [.05, .032, .076]),
  roundCone([FOOT_X, .066, -.036], [FOOT_X, .116, -.022], .05, .047)), (x, y, z) => .021 - y);
const footprint = (x, z) => smin(Math.hypot((x - FOOT_X) / .055, (z + .05) / .06) - 1, Math.hypot((x - FOOT_X - .003) / .058, (z - .09) / .125) - 1, .3) * .055;
const soleBottom = z => Math.max(0, (z - .15) * .28);
const sole = (x, y, z) => { const r = .005, d2 = footprint(x, z) - .004 + r, dy = Math.max(y - .026, soleBottom(z) - y) + r; return Math.hypot(Math.max(d2, 0), Math.max(dy, 0)) + Math.min(Math.max(d2, dy), 0) - r; };
const shoes = both(shoeUpper), soles = both(sole);
// Laces across the instep.
const laces = [.064, .084, .104].map(z => { const top = project(shoeUpper, [FOOT_X, .12, z], .0025); return [[FOOT_X - .02, top[1] - .006, z - .002], [FOOT_X, top[1], z], [FOOT_X + .02, top[1] - .006, z - .002]].map(p => project(shoeUpper, p, .0025)); });

// Open, relaxed hands (left; the right one is mirrored).
const WRIST = J.HandL;
const palm = union(.012,
  roundBox([.741, 1.413, .006], [.047, .0135, .041], .012),
  ellipsoid([.724, 1.405, .03], [.03, .016, .02]),
  roundCone([.69, 1.416, .008], [.712, 1.415, .007], .028, .03));
/** A finger from its knuckle: segment lengths, radii, cumulative curl (towards the palm) and spread. */
function finger(z, lengths, radii, curls, spread) {
  const pts = [[HAND.knuckle - .006, 1.414, z]];
  let angle = 0;
  lengths.forEach((l, i) => {
    angle += curls[i];
    const [x, y, zz] = pts[pts.length - 1];
    pts.push([x + l * Math.cos(angle) * Math.cos(spread), y - l * Math.sin(angle), zz + l * Math.cos(angle) * Math.sin(spread)]);
  });
  return { pts, shape: tube(pts, radii, .003) };
}
const deg = Math.PI / 180;
const FINGERS = [
  finger(.028, [.043, .026, .022], [.0098, .0091, .0084, .0076], [12 * deg, 22 * deg, 15 * deg], 5 * deg),
  finger(.008, [.047, .029, .023], [.0101, .0094, .0086, .0078], [10 * deg, 22 * deg, 15 * deg], 0),
  finger(-.012, [.044, .027, .022], [.0097, .009, .0083, .0075], [11 * deg, 23 * deg, 16 * deg], -4 * deg),
  finger(-.03, [.034, .021, .019], [.0087, .008, .0074, .0068], [13 * deg, 24 * deg, 16 * deg], -10 * deg)
];
const THUMB = [[.706, 1.406, .03], [.734, 1.399, .061], [.757, 1.396, .078], [.776, 1.398, .089]];
const thumb = tube(THUMB, [.0135, .0118, .0104, .0089], .004);
const fingers = union(0, ...FINGERS.map(f => f.shape));
const handL = union(.007, union(.006, palm, fingers), thumb);
/** Palm and wrist follow the hand (blending into the forearm), fingers and thumb their own bones. */
function handWeights(x, y, z) {
  const S = x >= 0 ? "L" : "R", lx = Math.abs(x), tau = .0035;
  const dp = palm(lx, y, z), df = fingers(lx, y, z), dt = thumb(lx, y, z), m = Math.min(dp, df, dt);
  const wp = Math.exp(-(dp - m) / tau), wf = Math.exp(-(df - m) / tau), wt = Math.exp(-(dt - m) / tau), sum = wp + wf + wt;
  const w = new Map(), add = (name, v) => { if (v > 1e-4) w.set(name, (w.get(name) ?? 0) + v); };
  const hand = smoothstep(WRIST[0] - .016, WRIST[0] + .014, lx);
  add(`LowerArm${S}`, wp / sum * (1 - hand)); add(`Hand${S}`, wp / sum * hand);
  add(`Fingers${S}`, wf / sum); add(`Thumb${S}`, wt / sum);
  return w;
}

// Belt bag on the left front, hanging from a strap over the right shoulder.
const BAG_ROT = frame(0, 0, 24 * deg), bagHalf = [.105, .052, .029];
const bagCentre = (() => { let c = [.112, .995, .3]; while (union(.01, jacket, hoodie)(c[0], c[1], c[2] - bagHalf[2] - .002) > 0) c[2] -= .002; return c; })();
const bagLocal = (lx, ly, lz) => [bagCentre[0] + BAG_ROT[0] * lx + BAG_ROT[3] * ly + BAG_ROT[6] * lz, bagCentre[1] + BAG_ROT[1] * lx + BAG_ROT[4] * ly + BAG_ROT[7] * lz, bagCentre[2] + BAG_ROT[2] * lx + BAG_ROT[5] * ly + BAG_ROT[8] * lz];
const bag = union(.02, roundBox(bagCentre, bagHalf, .026, BAG_ROT), roundBox(bagLocal(0, -.004, .004), [.096, .044, .026], .024, BAG_ROT));
const outer = union(.006, jacket, hoodie, hood);

// ---------- pieces ----------
const B = (x0, y0, z0, x1, y1, z1) => [[x0, y0, z0], [x1, y1, z1]];
const headBox = (pad = 0) => B(-.16 - pad, 1.4, -.2, .16 + pad, 1.92 + pad, .2);
const pieces = [
  // Where hood and collar cross, the depth buffer draws the seam: neither hides the other's triangles.
  { name: "jacket", color: "jacket", f: jacket, box: B(-.75, .74, -.19, .75, 1.56, .2), h: .006, weights: p => bodyWeights(...p, { hanging: true }), keepUnder: ["hood"] },
  { name: "piping", color: "piping", f: piping, box: B(-.15, .76, .04, .15, 1.53, .19), h: .0032, weights: p => bodyWeights(...p, { hanging: true }), occluder: false },
  { name: "hoodie", color: "hoodie", f: hoodie, box: B(-.2, .77, -.16, .2, 1.52, .17), h: .009, weights: p => bodyWeights(...p, { hanging: true }) },
  { name: "hood", color: "hoodie", f: hood, box: B(-.15, 1.38, -.2, .15, 1.88, .19), h: .0065, weights: p => bodyWeights(...p), keepUnder: ["jacket", "hoodie"] },
  { name: "head", color: "skin", f: head, box: headBox(), h: .0042, weights: p => bodyWeights(...p, { headFrom: 1.5 }) },
  { name: "beard", color: "beard", f: bearded, box: B(-.12, 1.48, -.04, .12, 1.7, .16), h: .0032, weights: rigid("Head") },
  { name: "mustache", color: "beard", f: mustache, box: B(-.06, 1.55, .06, .06, 1.62, .15), h: .0018, weights: rigid("Head"), occluder: false },
  { name: "mouth", color: "mouth", f: mouth, box: B(-.04, 1.55, .07, .04, 1.6, .14), h: .0014, weights: rigid("Head"), occluder: false },
  { name: "eyes", color: "eye", material: "hardware", f: eyes, box: B(-.06, 1.63, .06, .06, 1.68, .14), h: .0016, weights: rigid("Head"), occluder: false },
  { name: "lights", color: "light", material: "hardware", f: lights, box: B(-.06, 1.63, .07, .06, 1.69, .14), h: .0009, weights: rigid("Head"), occluder: false },
  { name: "brows", color: "brow", f: brows, box: B(-.08, 1.66, .05, .08, 1.71, .14), h: .0018, weights: rigid("Head"), occluder: false },
  { name: "hat", color: "hat", f: dome, box: B(-.17, 1.62, -.2, .17, 1.92, .17), h: .0075, weights: rigid("Head") },
  { name: "band", color: "band", f: band, box: B(-.17, 1.62, -.2, .17, 1.82, .17), h: .0042, weights: rigid("Head"), occluder: false },
  { name: "stripe", color: "band", f: stripe, box: B(-.04, 1.66, -.2, .04, 1.92, .17), h: .0042, weights: rigid("Head"), occluder: false },
  { name: "studs", color: "stud", material: "hardware", f: studs, box: B(-.17, 1.62, -.2, .17, 1.94, .17), h: .0024, weights: rigid("Head"), occluder: false },
  { name: "horns", color: "horn", f: horns, box: B(-.3, 1.68, -.08, .3, 2.12, .1), h: .0055, weights: rigid("Head") },
  { name: "cuffs", color: "band", f: cuffs, box: B(-.26, 1.7, -.07, .26, 1.88, .08), h: .0035, weights: rigid("Head"), occluder: false },
  { name: "jeans", color: "jeans", f: jeans, box: B(-.27, .0, -.15, .27, 1.04, .15), h: .011, weights: p => bodyWeights(...p), cullAbove: .86 },
  { name: "shoes", color: "shoe", f: shoes, box: B(-.2, .005, -.12, .2, .15, .24), h: .0055, weights: p => bodyWeights(...p) },
  { name: "soles", color: "sole", f: soles, box: B(-.21, -.01, -.13, .21, .04, .25), h: .0045, weights: p => bodyWeights(...p) },
  { name: "handL", color: "skin", f: handL, box: B(.67, 1.36, -.05, .84, 1.46, .11), h: .0034, weights: p => handWeights(...p), cullable: false },
  { name: "handR", color: "skin", f: R(handL), box: B(-.84, 1.36, -.05, -.67, 1.46, .11), h: .0034, weights: p => handWeights(...p), cullable: false },
  { name: "bag", color: "bag", f: bag, box: B(bagCentre[0] - .14, bagCentre[1] - .1, bagCentre[2] - .07, bagCentre[0] + .14, bagCentre[1] + .1, bagCentre[2] + .07), h: .005, weights: () => bodyWeights(...bagCentre) }
];

// Thin parts as swept geometry on the body: strap, bag zipper, hood cords, glasses temples.
const surfaceUp = (f, path) => i => gradient(f, ...path[i]);
const onSurface = (f, points, out) => points.map(p => project(f, p, out));
// The strap leaves the bag at both ends and lies on the clothes in between.
const strapEnds = [bagLocal(-.104, .022, -.002), bagLocal(.104, .02, -.002)];
const strapPath = spline([strapEnds[0], [-.025, 1.15, .17], [-.075, 1.28, .15], [-.115, 1.4, .1], [-.14, 1.49, .0], [-.115, 1.41, -.11],
  [.0, 1.24, -.15], [.13, 1.08, -.14], [.21, 1.0, -.03], strapEnds[1]], 10).map(p => {
  const onClothes = project(outer, p, .003), t = smoothstep(.015, .07, Math.min(...strapEnds.map(e => Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]))));
  return p.map((v, i) => v + (onClothes[i] - v) * t);
});
const zipPath = [-1, -.6, -.2, .2, .6, 1].map(t => bagLocal(t * .088, bagHalf[1] - .006, .004));
const cords = [.031, -.031].map((x, i) => onSurface(union(.004, hoodie, hood), spline([[x * HEAD_SCALE, 1.5, .11], [x * 1.05, 1.43, .14], [x * 1.12, 1.33, .14], [x * 1.2, 1.2 + i * .03, .14]], 6), .0035));
const swept = [
  { name: "strap", color: "strap", ...sweep(strapPath, { rw: .016, rh: .0024, sides: 12, up: surfaceUp(outer, strapPath) }), weights: p => bodyWeights(...p) },
  { name: "zip", color: "zip", ...sweep(spline(zipPath, 4), { rw: .0032, sides: 6, up: () => BAG_ROT.slice(6, 9) }), weights: () => bodyWeights(...bagCentre) },
  ...cords.map((path, i) => ({ name: `cord${i}`, color: "cord", ...sweep(path, { rw: .0034, sides: 7, up: surfaceUp(hoodie, path) }), weights: p => bodyWeights(...p) })),
  ...cords.map((path, i) => { const end = path[path.length - 1]; return { name: `aglet${i}`, color: "aglet", ...sweep([0, 1, 2].map(k => [end[0], end[1] - .007 * k, end[2] + .0005 * k]), { rw: .0045, sides: 7, up: () => [0, 0, 1] }), weights: p => bodyWeights(...p) }; }),
  ...lensLoops.map((loop, i) => ({ name: `lens${i}`, color: "glasses", material: "hardware", ...sweep(loop, { rw: .0024, rh: .0021, sides: 6, up: () => lensRot[i].slice(6, 9) }), weights: rigid("Head") })),
  { name: "bridge", color: "glasses", material: "hardware", ...sweep(bridge, { rw: .0024, rh: .002, sides: 6, up: () => [0, 0, 1] }), weights: rigid("Head") },
  ...laces.flatMap(side => [side, side.map(([x, y, z]) => [-x, y, z])]).map((path, i) => ({ name: `lace${i}`, color: "aglet", ...sweep(spline(path, 3), { rw: .0035, rh: .0018, sides: 6, up: k => gradient(shoes, ...spline(path, 3)[k]) }), weights: p => bodyWeights(...p) })),
  ...[1, -1].map(side => ({ name: `temple${side}`, color: "glasses", material: "hardware", ...sweep(temple(side), { rw: .0026, rh: .0034, sides: 6, up: () => [0, 1, 0] }), weights: rigid("Head") }))
];

// ---------- meshing, hidden surfaces, skinning ----------
const started = Date.now();
for (const piece of pieces) Object.assign(piece, surfaceNets(piece.f, piece.box, piece.h));
const occluders = pieces.filter(p => p.occluder !== false);
const MARGIN = .004;
for (const piece of pieces) {
  if (piece.cullable === false) continue;
  const keep = [], pos = piece.position, inside = new Uint8Array(pos.length / 3);
  for (let v = 0; v < inside.length; v++) {
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    if (piece.cullAbove !== undefined && y < piece.cullAbove) continue;
    inside[v] = occluders.some(o => o !== piece && !piece.keepUnder?.includes(o.name) && o.f(x, y, z) < -MARGIN) ? 1 : 0;
  }
  for (let t = 0; t < piece.index.length; t += 3) {
    const [a, b, c] = [piece.index[t], piece.index[t + 1], piece.index[t + 2]];
    if (!(inside[a] && inside[b] && inside[c])) keep.push(a, b, c);
  }
  piece.before = piece.index.length / 3; piece.index = keep;
}
// Fewer triangles where the surface is flat; new vertices stay on the shape.
for (const piece of pieces) Object.assign(piece, simplify(piece, piece.f, { maxError: piece.error ?? 4e-4 }));

const parts = { fabric: [], hardware: [] };
for (const piece of [...pieces, ...swept]) (parts[piece.material ?? "fabric"]).push(piece);
const stats = [];
function geometryOf(list) {
  const position = [], normal = [], uv = [], skinIndex = [], skinWeight = [], indices = [];
  for (const piece of list) {
    // Only vertices that a kept triangle uses.
    const used = new Map(), u = uvOf(piece.color);
    for (const v of piece.index) if (!used.has(v)) {
      used.set(v, position.length / 3);
      const p = piece.position.slice(3 * v, 3 * v + 3);
      position.push(...p); normal.push(...piece.normal.slice(3 * v, 3 * v + 3)); uv.push(u, .5);
      const w = [...piece.weights(p)].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((s2, [, v2]) => s2 + v2, 0);
      for (let k = 0; k < 4; k++) { skinIndex.push(w[k] ? index[w[k][0]] : 0); skinWeight.push(w[k] ? w[k][1] / sum : 0); }
    }
    for (const v of piece.index) indices.push(used.get(v));
    stats.push(`${piece.name} ${piece.index.length / 3}${piece.before ? "/" + piece.before : ""}`);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(skinIndex, 4));
  g.setAttribute("skinWeight", new T.Float32BufferAttribute(skinWeight, 4));
  g.setIndex(position.length / 3 > 65535 ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1));
  return g;
}
const model = new T.Group(); model.name = "Max_Claude"; root.add(model);
const skeleton = new T.Skeleton(bones);
for (const [name, list] of Object.entries(parts)) {
  const mesh = new T.SkinnedMesh(geometryOf(list), new T.MeshStandardMaterial({ name }));
  mesh.name = name; model.add(mesh); mesh.bind(skeleton, new T.Matrix4());
}
root.updateMatrixWorld(true);

const scene = new T.Scene(); scene.add(root);
const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: max.animations, onlyVisible: false });
mkdirSync("public/models/lab", { recursive: true }); mkdirSync("public/models/tex/lab", { recursive: true });
writeFileSync(`public/models/lab/${FILE}.glb`, Buffer.from(glb));
writeFileSync(`public/models/tex/lab/${FILE}.png`, palettePng(PALETTE.map(k => COLORS[k])));
const triangles = model.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
console.log(`${FILE}.glb ${(glb.byteLength / 1024).toFixed(0)} KB, ${triangles} Dreiecke, ${bones.length} Knochen, ${((Date.now() - started) / 1000).toFixed(1)} s`);
console.log(stats.join(", "));

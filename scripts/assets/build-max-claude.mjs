/**
 * "Wikinger Max (Claude)": a second, independent model of Wikinger Max, modelled from a photo
 * in this script (signed distance shapes, see sdf-model.mjs) on Max's prototype skeleton.
 * Only the bones (names, hierarchy, rest pose) and the clips come from max_hornhelm.glb; the
 * finger and thumb pivots sit where this model's open hands bend (the clips only turn them).
 *
 * - public/models/lab/max_claude.glb       skinned meshes "fabric" and "hardware", skeleton, Max's clips
 * - public/models/tex/lab/max_claude.png   colour palette (one cell per colour)
 *
 * With --quaternius-kopf the same figure gets the reshaped head of Quaternius' male base character
 * instead of the modelled one (max-quaternius-head.mjs): public/models/lab/max_claude_q.glb and
 * tex/lab/max_claude_q.png ("Wikinger Max (Q-Kopf)").
 *
 * Developer gallery only, not precached. Run: node scripts/assets/build-max-claude.mjs [--quaternius-kopf]
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import {
  clamp, smoothstep, smin, smax, sphere, ellipsoid, roundCone, tube, roundBox, frame, torus, halfSpace, profile, loft,
  union, intersect, subtract, offset, scaled, noise3, gradient, project, surfaceNets, simplify, sweep, spline, imagePng, rgb
} from "./sdf-model.mjs";
import { quaterniusHead, paintQuaterniusFace, CHIN } from "./max-quaternius-head.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const QHEAD = process.argv.includes("--quaternius-kopf");
const FILE = QHEAD ? "max_claude_q" : "max_claude";
const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

// ---------- colours (from the photos; one palette cell each) ----------
const COLORS = {
  skin: "#efc19f", jacket: "#a891da", piping: "#27232c", hoodie: "#ece3d0", jeans: "#bcc5d1", shoe: "#f3f0ea", sole: "#d4cdc0",
  hat: "#6d4128", band: "#b39143", stud: "#d2b061", horn: "#f2ead9", glasses: "#d3d9dc", light: "#ffffff",
  bag: "#84707e", zip: "#3a3337", strap: "#25222a", cord: "#f8f4ec", aglet: "#cbc3b6",
  // Quaternius head: teeth and the inside of the mouth as plain colours.
  ...(QHEAD ? { teeth: "#efe9df", mouth: "#3a1519" } : {})
};
const PALETTE = Object.keys(COLORS);

// ---------- texture atlas ----------
// 512 px square. On top a band of colour cells, 16 px each, so they stay clean down to the
// 1 px mip level; below it the eyes (iris and pupil, both eyes share it) and the face, painted
// from the face's own shape: stubble, brows, lash lines, lips and teeth.
// Quaternius head: 1024 × 512, on the left the source's face, scalp and neck (Q_BOX), on the right
// the colour cells and the eyes.
const [ATLAS_W, ATLAS_H] = QHEAD ? [1024, 512] : [512, 512], CELL = 16;
const PALETTE_AT = QHEAD ? [528, 0] : [0, 0];
const EYE_BOX = QHEAD ? [528, 24, 128, 128] : [0, 16, 96, 96], FACE_BOX = [0, 112, 512, 400], Q_BOX = [0, 0, 512, 512];
// v = 1 is the top row (the app loads the texture with flipY).
const texU = px => px / ATLAS_W, texV = py => 1 - py / ATLAS_H;
const cellUV = name => [texU(PALETTE_AT[0] + PALETTE.indexOf(name) * CELL + CELL / 2), texV(PALETTE_AT[1] + CELL / 2)];

// ---------- skeleton (Max's prototype rig) ----------
const max = await load("public/models/max_hornhelm.glb");
const rig = max.scene.getObjectByName("Max_Rig").clone(true);
// Import notes from the source file (FBX transform data) would only be dead weight in the export.
rig.traverse(o => { o.userData = {}; });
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
// Head group (head, hood, hat, face) a little larger than life for a readable face on phones.
// Face shapes are written in head coordinates (before the scale); `hp` maps a point to the model.
const HEAD_SCALE = 1.08, HEAD_PIVOT = [0, 1.47, 0];
const H = f => scaled(f, HEAD_PIVOT, HEAD_SCALE);
const hp = p => p.map((v, i) => HEAD_PIVOT[i] + (v - HEAD_PIVOT[i]) * HEAD_SCALE);
const unhp = p => p.map((v, i) => HEAD_PIVOT[i] + (v - HEAD_PIVOT[i]) / HEAD_SCALE);
/** Depth of a face shape seen from the front at (x, y). */
const depthAt = (f, x, y) => { let z = .22; for (let i = 0; i < 120; i++) { const d = f(x, y, z); if (d < 1e-5) break; z -= Math.max(d, 5e-5); } return z; };

// Face after the photos: round full cheeks and jaw, straight nose, broad smile showing the teeth,
// short stubble (painted), dark straight brows (painted), grey-blue eyes.
const EYE = { x: .034, y: 1.638, w: .0116, top: .0052, bottom: .0031 };
const MOUTH = { y: 1.566, w: .0245, upper: .0012, lower: .0062, curve: 7 };
const skull = union(.03,
  ellipsoid([0, 1.664, -.006], [.087, .11, .101]),
  ellipsoid([0, 1.598, .02], [.078, .075, .084]),
  ellipsoid([0, 1.553, .022], [.062, .04, .062]),
  sphere([0, 1.539, .054], .029),
  roundCone([0, 1.42, -.014], [0, 1.56, -.006], .051, .049));
const cheeks = both(sphere([.042, 1.605, .063], .029));
const face0 = union(.014, skull, cheeks);
const zBrow = depthAt(face0, EYE.x, EYE.y + .023), zLip = depthAt(face0, 0, MOUTH.y);
const browRidge = both(ellipsoid([EYE.x, EYE.y + .022, zBrow - .0062], [.023, .0072, .01]));
const lips = union(.005,
  ellipsoid([0, MOUTH.y + .0058, zLip - .0032], [.021, .0046, .0072]),
  ellipsoid([0, MOUTH.y - .0086, zLip - .0036], [.0185, .0058, .0082]));
const nose = union(.007, roundCone([0, 1.652, .089], [0, 1.611, .11], .0084, .0122), both(sphere([.0112, 1.604, .097], .0082)));
const face1 = union(.006, union(.01, union(.012, face0, browRidge), lips), nose);
// Eyes: an almond opening (two circle arcs, pointed corners) shows the eyeball set behind the lids.
const zEye = depthAt(face1, EYE.x, EYE.y);
const EYEBALL = { r: .0124, c: [EYE.x, EYE.y, zEye - .0014 - .0124] };
/** Front of the eyeball at (x, y): the lids are opened only to just behind it, so no gap shows from the side. */
const eyeballFront = (x, y) => { const dx = Math.abs(x) - EYE.x, dy = y - EYE.y, d2 = EYEBALL.r ** 2 - dx * dx - dy * dy; return EYEBALL.c[2] + Math.sqrt(Math.max(0, d2)); };
const Rt = (EYE.w ** 2 + EYE.top ** 2) / (2 * EYE.top), Rb = (EYE.w ** 2 + EYE.bottom ** 2) / (2 * EYE.bottom);
/** Signed distance to the eye opening in the face plane (both eyes). */
const eyeLens = (x, y) => { const dx = Math.abs(x) - EYE.x, dy = y - EYE.y; return Math.max(Math.hypot(dx, dy - (EYE.top - Rt)) - Rt, Math.hypot(dx, dy - (Rb - EYE.bottom)) - Rb); };
// Mouth: a broad smile, the upper edge almost straight, the lower one round; corners up.
const mouthEdges = x => { const t = Math.max(0, 1 - (x / MOUTH.w) ** 2), base = MOUTH.y + MOUTH.curve * x * x; return [base + MOUTH.upper * t, base - MOUTH.lower * t ** .8]; };
const mouthOpen = (x, y) => { const [up, low] = mouthEdges(x); return Math.max(y - up, low - y, Math.abs(x) - MOUTH.w); };
const faceShape = subtract(.0013, face1,
  (x, y, z) => Math.max(eyeLens(x, y), eyeballFront(x, y) - .0008 - z),
  (x, y, z) => Math.max(mouthOpen(x, y), zLip - .0035 - z));
const head = H(faceShape);
/** Point on the face surface (model coordinates) seen from the front at head coordinates (x, y). */
const onFace = (x, y, out = 0) => hp([x, y, depthAt(faceShape, x, y) + out / HEAD_SCALE]);

// Eyeballs behind the lids; iris and pupil come from the atlas. A highlight on each, light from the upper left.
const eyeballs = H(both(sphere(EYEBALL.c, EYEBALL.r)));
const eyeFront = depthAt(sphere(EYEBALL.c, EYEBALL.r), EYE.x, EYE.y);

// Quaternius head (--quaternius-kopf): its eye fronts where the modelled ones are, a little wider
// (fuller face) and as deep. Its eyes get the same painted iris; teeth and mouth plain colours.
const qHead = QHEAD ? await quaterniusHead({
  eyeAt: [0, hp([0, EYE.y, 0])[1], hp([0, 0, eyeFront])[2] + .002], scale: [1.1, 1.1, 1.06], cellUV,
  faceUV: (u, v) => [texU(Q_BOX[0] + u / .5 * Q_BOX[2]), texV(Q_BOX[1] + v / .5 * Q_BOX[3])]
}) : null;
const qEyeUV = (x, y) => {
  const { centre, radius } = qHead.eye, a = clamp((Math.abs(x) - centre[0]) / radius, -1, 1), b = clamp((y - centre[1]) / radius, -1, 1);
  return [texU(EYE_BOX[0] + (a + 1) / 2 * EYE_BOX[2]), texV(EYE_BOX[1] + (1 - b) / 2 * EYE_BOX[3])];
};
const qLightAt = side => {
  const { centre, radius } = qHead.eye, c = qHead.toModel([side * centre[0], centre[1], centre[2]]), d = [.3, .32, .9], l = Math.hypot(...d);
  return c.map((v, k) => v + d[k] / l * (radius * 1.08 - .0003));
};
const lights = QHEAD ? union(0, sphere(qLightAt(1), .0017), sphere(qLightAt(-1), .0017))
  : H(union(0, ...[EYE.x, -EYE.x].map(x => sphere([x + .0036, EYE.y + .0034, eyeFront - .0008], .0016))));
const LIGHTS_BOX = QHEAD ? (() => { const a = qLightAt(1), b2 = qLightAt(-1); return [[b2[0] - .006, a[1] - .006, a[2] - .006], [a[0] + .006, a[1] + .006, a[2] + .006]]; })() : [[-.06, 1.63, .07], [.06, 1.69, .14]];

// Hood around the face, opening cut out in front.
const hoodOuter = union(.05, ellipsoid([0, 1.658, -.03], [.112, .136, .13]), roundCone([0, 1.465, -.056], [0, 1.56, -.052], .086, .08));
const hoodOpening = ellipsoid([0, 1.612, .112], [.08, .108, .1]);
const hood = H(subtract(.016, hoodOuter, hoodOpening));

// Plush viking hat: brown dome tilted back, golden band and centre stripe, studs, two horns.
const HAT = [0, 1.723, -.022], BRIM = [0, 1.713, .1], BRIM_N = new T.Vector3(0, 1, -.33).normalize().toArray();
const domeShape = ellipsoid(HAT, [.131, .119, .143]), above = halfSpace(BRIM, BRIM_N);
const brimHeight = (x, y, z) => (x - BRIM[0]) * BRIM_N[0] + (y - BRIM[1]) * BRIM_N[1] + (z - BRIM[2]) * BRIM_N[2];
const dome = H(intersect(.012, domeShape, above));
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
const horns = H(both(hornShape));
const hornDir = new T.Vector3(...HORN[3]).sub(new T.Vector3(...HORN[1])).normalize();
const cuffRot = (() => { const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), hornDir), m = new T.Matrix4().makeRotationFromQuaternion(q).invert().elements; return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]; })();
// The cuff sits where the horn leaves the dome.
const cuffIndex = HORN.findIndex(p => domeShape(...p) > .004), cuffAt = HORN[cuffIndex];
const cuffs = H(both(torus(cuffAt, hornRadius[cuffIndex] + .003, .0095, cuffRot)));

// Glasses: clear acetate navigator frames (straight top, round lower corners), a brow bar over
// the nose, temples into the hood.
/** Closed loop of a rectangle with its own radius per corner ([outer top, inner top, inner bottom, outer bottom]); `out` = sign of the outer side in the frame. */
function lensLoop(c, hx, hy, radii, rot, out, per = 5) {
  const pts = [];
  for (const [sx, sy, a0, k] of [[1, 1, 0, out > 0 ? 0 : 1], [-1, 1, 90, out > 0 ? 1 : 0], [-1, -1, 180, out > 0 ? 2 : 3], [1, -1, 270, out > 0 ? 3 : 2]]) {
    const r = radii[k];
    for (let i = 0; i <= per; i++) {
      const a = (a0 + 90 * i / per) * Math.PI / 180, lx = sx * (hx - r) + r * Math.cos(a), ly = sy * (hy - r) + r * Math.sin(a);
      pts.push([0, 1, 2].map(j => c[j] + lx * rot[j] + ly * rot[3 + j]));
    }
  }
  pts.push(pts[0]);
  return pts;
}
const eyeOut = QHEAD ? qHead.toModel([qHead.eye.centre[0], qHead.eye.centre[1], qHead.eye.front]) : onFace(EYE.x, EYE.y);
// On the Quaternius face the frame sits a little lower and further out, in front of its brows.
const LENS = [eyeOut[0] + .0015, eyeOut[1] + (QHEAD ? .0005 : .003), eyeOut[2] + (QHEAD ? .026 : .019)], LENS_HALF = [.0265, .0178];
const lensRight = [-LENS[0], LENS[1], LENS[2]];
const lensRot = [frame(0, .2, .03), frame(0, -.2, -.03)];
const lensLoops = [lensLoop(LENS, ...LENS_HALF, [.004, .004, .009, .0165], lensRot[0], 1), lensLoop(lensRight, ...LENS_HALF, [.004, .004, .009, .0165], lensRot[1], -1)];
const barY = LENS[1] + LENS_HALF[1] - .0005;
const browBar = spline([[LENS[0] - .02, barY, LENS[2] + .0015], [0, barY + .0004, LENS[2] + .005], [-LENS[0] + .02, barY, LENS[2] + .0015]], 5);
const temple = side => spline([[side * (LENS[0] + .0262), barY - .001, LENS[2] - .006], [side * (LENS[0] + .031), barY, LENS[2] - .024], [side * (LENS[0] + .036), barY, .01]], 6);

// ---------- painted face and eyes ----------
const ZC = -.01, THETA = 95 * Math.PI / 180, FACE_Y = [1.44, 1.76];
/** Atlas coordinates of a head vertex: cylinder around the head's upright axis, from the front. */
function faceUV(p) {
  const [x, y, z] = unhp(p), theta = clamp(Math.atan2(x, z - ZC), -THETA, THETA), yy = clamp(y, FACE_Y[0], FACE_Y[1]);
  return [texU(FACE_BOX[0] + (theta / (2 * THETA) + .5) * FACE_BOX[2]), texV(FACE_BOX[1] + (FACE_Y[1] - yy) / (FACE_Y[1] - FACE_Y[0]) * FACE_BOX[3])];
}
/** Atlas coordinates of an eyeball vertex: straight from the front, the same picture for both eyes. */
function eyeUV(p) {
  const [x, y] = unhp(p), a = clamp((Math.abs(x) - EYE.x) / EYEBALL.r, -1, 1), b = clamp((y - EYE.y) / EYEBALL.r, -1, 1);
  return [texU(EYE_BOX[0] + (a + 1) / 2 * EYE_BOX[2]), texV(EYE_BOX[1] + (1 - b) / 2 * EYE_BOX[3])];
}
const C = Object.fromEntries(Object.entries({
  skin: COLORS.skin, blush: "#e79c86", stubble: "#4a372d", brow: "#36221a", lash: "#2a1c17", lip: "#c8847a", lipInner: "#9c5450",
  teeth: "#f3eee4", gap: "#d4cabd", mouth: "#4a1c21", tongue: "#a84b54",
  sclera: "#f5f2ec", scleraEdge: "#ddd3c9", irisOut: "#4d6a76", irisMid: "#7593a0", irisIn: "#9db3ad", limbus: "#33464e", pupil: "#101214"
}).map(([k, v]) => [k, rgb(v)]));
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t, 0, 1));
const hash2 = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) & 0xffff) / 65535; };
/** Distance to a polyline in the face plane. */
const toPolyline = (pts, x, y) => { let best = Infinity, at = 0; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < best) { best = d; at = (i + t) / (pts.length - 1); } } return [best, at]; };
const BROW = [[.012, 1.6585], [.025, 1.6628], [.04, 1.6642], [.055, 1.6604]];
// Upper edge of the stubble from the middle to the sideburns (half width → height).
const STUBBLE_EDGE = [[0, 1.592], [.016, 1.5895], [.026, 1.584], [.038, 1.585], [.05, 1.595], [.062, 1.612], [.072, 1.638], [.082, 1.66], [.1, 1.668]];
const edgeAt = ax => { for (let i = 1; i < STUBBLE_EDGE.length; i++) if (ax <= STUBBLE_EDGE[i][0]) { const [a, ya] = STUBBLE_EDGE[i - 1], [b, yb] = STUBBLE_EDGE[i]; return ya + (yb - ya) * (ax - a) / (b - a); } return STUBBLE_EDGE[STUBBLE_EDGE.length - 1][1]; };
/** Lips: a band around the mouth, wider below; tapers into the corners. */
const lipBand = (x, y) => { const t = Math.max(0, 1 - (x / (MOUTH.w + .003)) ** 2), [up, low] = mouthEdges(x); return Math.max(y - up - .0036 * t ** .7, low - .0052 * t ** .7 - y, Math.abs(x) - MOUTH.w - .0025); };
/** Colour of the face at a point of its surface (head coordinates); i, j: texel for grain. */
function paintFace([x, y, z], i, j) {
  const ax = Math.abs(x), theta = Math.atan2(ax, z - ZC);
  let c = blend(C.skin, C.blush, .24 * (1 - smoothstep(.004, .024, Math.hypot(ax - .047, y - 1.598))));
  // Mouth: teeth across the upper part, dark below with a hint of tongue; the inner lip at the edge.
  const open = mouthOpen(x, y);
  if (open < .0004 && z < zLip - .0006) {
    const [up, low] = mouthEdges(x), teethLine = up - (up - low) * .6;
    if (z > zLip - .0026) return blend(C.lipInner, C.mouth, smoothstep(zLip - .0012, zLip - .0026, z));
    if (y > teethLine) { const g = Math.abs(((x + .0021) % .0042 + .0042) % .0042 - .0021); return blend(C.teeth, C.gap, (1 - smoothstep(.00018, .0004, g)) * smoothstep(up - .0006, up - .0018, y)); }
    return blend(C.mouth, C.tongue, 1 - smoothstep(.6, 1, Math.hypot(x / .012, (y - low) / .0034)));
  }
  const lip = 1 - smoothstep(-.0005, .0003, lipBand(x, y));
  // Stubble below the cheek line, densest on chin and upper lip, fading under the jaw and behind the sideburns.
  const edge = edgeAt(ax) + .0018 * noise3(x * 700, y * 700, 1.7);
  // On the cheeks the stubble thins out upwards; around mouth and chin the edge is sharper.
  const soft = .004 + .008 * smoothstep(.026, .05, ax);
  const beard = smoothstep(edge + soft * .5, edge - soft, y) * smoothstep(1.49, 1.515, y) * (1 - smoothstep(1.2, 1.38, theta)) * (1 - lip);
  const dense = Math.max(1 - smoothstep(.01, .034, Math.hypot(x, y - 1.537)), (1 - smoothstep(.018, .03, ax)) * smoothstep(MOUTH.y + .002, MOUTH.y + .007, y));
  // Short hairs: a light tint plus dark dots.
  const grain = clamp(.5 + .35 * noise3(x * 1500, y * 1500, z * 1500) + .5 * (hash2(i, j) - .5), 0, 1);
  c = blend(c, C.stubble, beard * (.2 + .2 * dense) * (.35 + 1.3 * grain));
  c = blend(c, C.lip, lip * .9);
  // Brows: thick inside, thin outside, hairy edge.
  const [db, along] = toPolyline(BROW, ax, y), thick = .0033 - .0015 * along;
  c = blend(c, C.brow, (1 - smoothstep(thick - .0006, thick + .0004, db + .0004 * noise3(x * 2500, y * 600, 3))) * (.88 + .12 * hash2(i + 7, j)));
  // Lash lines along the upper lid (heavier) and the lower lid, only on the face: the lid walls map onto the
  // texels just inside the opening and stay skin. They fade towards the inner corner.
  const e = eyeLens(x, y);
  if (e > 0 && e < .0018 && ax < EYE.x + EYE.w + .002) {
    const upper = (y > EYE.y - .0012 ? 1 : .35) * smoothstep(EYE.x - EYE.w, EYE.x - EYE.w + .005, ax);
    c = blend(c, C.lash, upper * (1 - smoothstep(.0007 * upper + .0003, .0012 * upper + .0005, e)));
  }
  return c;
}
/** Colour of the eye at (a, b) in eyeball radii from its centre. */
function paintEye(a, b, irisSize = .54, pupilSize = .2) {
  const k = .54 / irisSize, r0 = Math.hypot(a, b), r = r0 * k, ang = Math.atan2(b, a), px = 2 / EYE_BOX[2] * k;
  let c = blend(C.sclera, C.scleraEdge, smoothstep(.6, 1, r0));
  const streak = .5 + .5 * noise3(Math.cos(ang) * 5, Math.sin(ang) * 5, r * 7);
  let iris = blend(C.irisIn, C.irisMid, smoothstep(.2, .34, r));
  iris = blend(iris, C.irisOut, smoothstep(.34, .52, r) * .8);
  iris = blend(iris, C.limbus, smoothstep(.45, .54, r) * .85);
  iris = blend(iris, C.irisOut, (streak - .5) * .5);
  c = blend(c, iris, 1 - smoothstep(.54 - px, .54 + px, r));
  c = blend(c, C.pupil, 1 - smoothstep(pupilSize * k - px, pupilSize * k + px, r));
  // The upper lid shades the top of the eyeball.
  return blend(c, [90, 70, 64], smoothstep(.15, .55, b) * .22);
}
function paintAtlas() {
  const img = new Uint8Array(ATLAS_W * ATLAS_H * 4), put = (i, j, [r, g, b]) => { const o = (j * ATLAS_W + i) * 4; img[o] = r; img[o + 1] = g; img[o + 2] = b; img[o + 3] = 255; };
  for (let j = 0; j < ATLAS_H; j++) for (let i = 0; i < ATLAS_W; i++) put(i, j, C.skin);
  PALETTE.forEach((name, k) => { for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) put(PALETTE_AT[0] + k * CELL + i, PALETTE_AT[1] + j, rgb(COLORS[name])); });
  const [ex, ey, ew, eh] = EYE_BOX;
  // The Quaternius eyeballs are larger than a real one: a smaller iris on them.
  for (let j = 0; j < eh; j++) for (let i = 0; i < ew; i++) put(ex + i, ey + j, paintEye((i + .5) / ew * 2 - 1, 1 - (j + .5) / eh * 2, ...(QHEAD ? [.43, .15] : [])));
  if (QHEAD) {
    paintQuaterniusFace({ box: Q_BOX, put, skin: C.skin, stubble: C.stubble, brow: rgb("#3a2a21"), paintData: qHead.paintData });
    return imagePng(ATLAS_W, ATLAS_H, img);
  }
  const [fx, fy, fw, fh] = FACE_BOX;
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
    const theta = ((i + .5) / fw - .5) * 2 * THETA, y = FACE_Y[1] - (j + .5) / fh * (FACE_Y[1] - FACE_Y[0]);
    // March from outside towards the axis onto the face.
    let r = .2, hit = false;
    for (let k = 0; k < 120 && r > .005; k++) { const d = faceShape(Math.sin(theta) * r, y, ZC + Math.cos(theta) * r); if (d < 2e-5) { hit = true; break; } r -= Math.max(d, 4e-5); }
    if (hit) put(fx + i, fy + j, paintFace([Math.sin(theta) * r, y, ZC + Math.cos(theta) * r], i, j).map(v => Math.round(clamp(v, 0, 255))));
  }
  return imagePng(ATLAS_W, ATLAS_H, img);
}

// Torso garments. Rows: [y, half width, half depth, z centre].
const JACKET_ROWS = [[.775, .208, .15, .004], [.9, .199, .143, .008], [1.05, .188, .133, .015], [1.2, .194, .138, .018], [1.31, .188, .128, .01], [1.39, .168, .112, -.002], [1.44, .126, .092, -.01], [1.478, .084, .078, -.014]];
const sleeve = tube([[.1, 1.426, -.008], [.2, 1.421, -.004], [.466, 1.417, 0], [.664, 1.417, .008]], [.071, .073, .062, .053], .02);
const cuff = roundCone([.655, 1.417, .008], [.688, 1.417, .009], .047, .046);
const jacketBody = union(.04, loft(JACKET_ROWS, .014), union(.006, sleeve, cuff), R(union(.006, sleeve, cuff)));
const opening = profile([[.77, .104], [1.0, .092], [1.2, .079], [1.38, .064], [1.53, .052]]);
const front = (x, y, z) => Math.max(Math.abs(x) - opening(y)[0], -z);
const hoodieShape = loft(JACKET_ROWS.map(([y, a, b, c]) => [y + (y < .8 ? .018 : 0), a - .012, b - .015, c - .002]), .016);
const hoodie = hoodieShape;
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
// Quaternius neck below the chin: hood and hoodie hide it, and when the head turns it would poke out
// between hood, hoodie and jacket. Right under the chin only what the clothes cover or the hood opening
// shows stays; further down the neck goes entirely.
if (QHEAD) {
  const covers = [H(hoodOuter), hoodie, jacket], opening = H(hoodOpening), belowChin = qHead.toModel([0, CHIN, 0])[1] - .004;
  const exposed = p => p[1] < belowChin - .012 || (p[1] < belowChin && opening(...p) > 0 && covers.every(f => f(...p) > -.001));
  const P = qHead.head.position, at = v => [P[3 * v], P[3 * v + 1], P[3 * v + 2]], keep = [];
  for (let t = 0; t < qHead.head.index.length; t += 3) { const tri = qHead.head.index.slice(t, t + 3); if (!tri.some(v => exposed(at(v)))) keep.push(...tri); }
  qHead.head.index = keep;
}
const pieces = [
  // Where hood and collar cross, the depth buffer draws the seam: neither hides the other's triangles.
  { name: "jacket", color: "jacket", f: jacket, box: B(-.75, .74, -.19, .75, 1.56, .2), h: .006, error: 1.2e-3, weights: p => bodyWeights(...p, { hanging: true }), keepUnder: ["hood"] },
  { name: "piping", color: "piping", f: piping, box: B(-.15, .76, .04, .15, 1.53, .19), h: .0032, error: 1.8e-3, weights: p => bodyWeights(...p, { hanging: true }), occluder: false },
  { name: "hoodie", color: "hoodie", f: hoodie, box: B(-.2, .77, -.16, .2, 1.52, .17), h: .009, error: 1.5e-3, weights: p => bodyWeights(...p, { hanging: true }) },
  { name: "hood", color: "hoodie", f: hood, box: B(-.15, 1.38, -.2, .15, 1.88, .19), h: .0065, error: 1.4e-3, weights: p => bodyWeights(...p), keepUnder: ["jacket", "hoodie"] },
  // Face and neck, fine enough for lids and lips; the back of the head lies in the hood.
  { name: "head", f: head, uv: faceUV, box: B(-.115, 1.44, -.04, .115, 1.82, .17), h: .0024, error: 3e-4, weights: p => bodyWeights(...p, { headFrom: 1.5 }) },
  { name: "eyeballs", material: "hardware", f: eyeballs, uv: eyeUV, box: B(-.06, 1.62, .04, .06, 1.66, .13), h: .0013, error: 2e-4, weights: rigid("Head"), occluder: false },
  { name: "lights", color: "light", material: "hardware", f: lights, box: LIGHTS_BOX, h: .0008, weights: rigid("Head"), occluder: false },
  { name: "hat", color: "hat", f: dome, box: B(-.17, 1.62, -.2, .17, 1.92, .17), h: .0075, error: 1.5e-3, weights: rigid("Head") },
  { name: "band", color: "band", f: band, box: B(-.17, 1.62, -.2, .17, 1.82, .17), h: .0042, error: 2e-3, weights: rigid("Head"), occluder: false },
  { name: "stripe", color: "band", f: stripe, box: B(-.04, 1.66, -.2, .04, 1.92, .17), h: .0042, error: 1.5e-3, weights: rigid("Head"), occluder: false },
  { name: "studs", color: "stud", material: "hardware", f: studs, box: B(-.17, 1.62, -.2, .17, 1.94, .17), h: .0032, weights: rigid("Head"), occluder: false },
  { name: "horns", color: "horn", f: horns, box: B(-.3, 1.68, -.08, .3, 2.12, .1), h: .0055, error: 1.8e-3, weights: rigid("Head") },
  { name: "cuffs", color: "band", f: cuffs, box: B(-.26, 1.7, -.07, .26, 1.88, .08), h: .0042, error: 2e-3, weights: rigid("Head"), occluder: false },
  { name: "jeans", color: "jeans", f: jeans, box: B(-.27, .0, -.15, .27, 1.04, .15), h: .011, error: 2e-3, weights: p => bodyWeights(...p), cullAbove: .86 },
  { name: "shoes", color: "shoe", f: shoes, box: B(-.2, .005, -.12, .2, .15, .24), h: .0055, error: 1.8e-3, weights: p => bodyWeights(...p) },
  { name: "soles", color: "sole", f: soles, box: B(-.21, -.01, -.13, .21, .04, .25), h: .0045, error: 2e-3, weights: p => bodyWeights(...p) },
  { name: "handL", color: "skin", f: handL, box: B(.67, 1.34, -.05, .9, 1.46, .12), h: .0028, error: 3e-4, weights: p => handWeights(...p), cullable: false },
  { name: "handR", color: "skin", f: R(handL), box: B(-.9, 1.34, -.05, -.67, 1.46, .12), h: .0028, error: 3e-4, weights: p => handWeights(...p), cullable: false },
  { name: "bag", color: "bag", f: bag, box: B(bagCentre[0] - .14, bagCentre[1] - .1, bagCentre[2] - .07, bagCentre[0] + .14, bagCentre[1] + .1, bagCentre[2] + .07), h: .005, error: 1.4e-3, weights: () => bodyWeights(...bagCentre) }
].filter(piece => !(QHEAD && (piece.name === "head" || piece.name === "eyeballs")));

// Thin parts as swept geometry on the body: strap, bag zipper, hood cords, glasses temples.
const surfaceUp = (f, path) => i => gradient(f, ...path[i]);
const onSurface = (f, points, out) => points.map(p => project(f, p, out));
// The strap leaves the bag at both ends and lies on the clothes in between.
const strapEnds = [bagLocal(-.104, .022, -.002), bagLocal(.104, .02, -.002)];
const strapPath = spline([strapEnds[0], [-.025, 1.15, .17], [-.075, 1.28, .15], [-.115, 1.4, .1], [-.14, 1.49, .0], [-.115, 1.41, -.11],
  [.0, 1.24, -.15], [.13, 1.08, -.14], [.21, 1.0, -.03], strapEnds[1]], 6).map(p => {
  const onClothes = project(outer, p, .003), t = smoothstep(.015, .07, Math.min(...strapEnds.map(e => Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]))));
  return p.map((v, i) => v + (onClothes[i] - v) * t);
});
const zipPath = [-1, -.6, -.2, .2, .6, 1].map(t => bagLocal(t * .088, bagHalf[1] - .006, .004));
const cords = [.031, -.031].map((x, i) => onSurface(union(.004, hoodie, hood), spline([[x * HEAD_SCALE, 1.5, .11], [x * 1.05, 1.43, .14], [x * 1.12, 1.33, .14], [x * 1.2, 1.2 + i * .03, .14]], 6), .0035));
const swept = [
  { name: "strap", color: "strap", ...sweep(strapPath, { rw: .016, rh: .0024, sides: 8, up: surfaceUp(outer, strapPath) }), weights: p => bodyWeights(...p) },
  { name: "zip", color: "zip", ...sweep(spline(zipPath, 4), { rw: .0032, sides: 6, up: () => BAG_ROT.slice(6, 9) }), weights: () => bodyWeights(...bagCentre) },
  ...cords.map((path, i) => ({ name: `cord${i}`, color: "cord", ...sweep(path, { rw: .0034, sides: 6, up: surfaceUp(hoodie, path) }), weights: p => bodyWeights(...p) })),
  ...cords.map((path, i) => { const end = path[path.length - 1]; return { name: `aglet${i}`, color: "aglet", ...sweep([0, 1, 2].map(k => [end[0], end[1] - .007 * k, end[2] + .0005 * k]), { rw: .0045, sides: 7, up: () => [0, 0, 1] }), weights: p => bodyWeights(...p) }; }),
  ...lensLoops.map((loop, i) => ({ name: `lens${i}`, color: "glasses", material: "hardware", ...sweep(loop, { rw: .0031, rh: .0027, sides: 6, up: () => lensRot[i].slice(6, 9) }), weights: rigid("Head") })),
  { name: "browbar", color: "glasses", material: "hardware", ...sweep(browBar, { rw: .0036, rh: .003, sides: 6, up: () => [0, 0, 1] }), weights: rigid("Head") },
  ...laces.flatMap(side => [side, side.map(([x, y, z]) => [-x, y, z])]).map((path, i) => ({ name: `lace${i}`, color: "aglet", ...sweep(spline(path, 3), { rw: .0035, rh: .0018, sides: 6, up: k => gradient(shoes, ...spline(path, 3)[k]) }), weights: p => bodyWeights(...p) })),
  ...[1, -1].map(side => ({ name: `temple${side}`, color: "glasses", material: "hardware", ...sweep(temple(side), { rw: .0028, rh: .0042, sides: 6, up: () => [0, 1, 0] }), weights: rigid("Head") })),
  // The Quaternius head as it comes (no meshing): its own triangles and texture coordinates.
  ...(QHEAD ? [
    { name: "qhead", ...qHead.head, weights: p => bodyWeights(...p, { headFrom: 1.5 }) },
    { name: "qeyes", material: "hardware", ...qHead.eyes, uvs: Array.from({ length: qHead.eyes.source.length / 3 }, (_, i) => qEyeUV(qHead.eyes.source[3 * i], qHead.eyes.source[3 * i + 1])).flat(), weights: rigid("Head") },
    ...qHead.teethPaths.map((path, i) => ({ name: `tooth${i}`, color: "teeth", ...sweep(path, { rw: .0032, rh: .0012, sides: 8, up: () => [0, 0, 1] }), weights: rigid("Head") }))
  ] : [])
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
for (const piece of pieces) Object.assign(piece, simplify(piece, piece.f, { maxError: piece.error ?? 1e-3 }));

const parts = { fabric: [], hardware: [] };
for (const piece of [...pieces, ...swept]) (parts[piece.material ?? "fabric"]).push(piece);
const stats = [];
function geometryOf(list) {
  const position = [], normal = [], uv = [], skinIndex = [], skinWeight = [], indices = [];
  for (const piece of list) {
    // Only vertices that a kept triangle uses.
    const used = new Map(), cell = piece.uv || piece.uvs ? undefined : cellUV(piece.color);
    for (const v of piece.index) if (!used.has(v)) {
      used.set(v, position.length / 3);
      const p = Array.from(piece.position.slice(3 * v, 3 * v + 3));
      position.push(...p); normal.push(...piece.normal.slice(3 * v, 3 * v + 3));
      uv.push(...(cell ?? (piece.uvs ? [piece.uvs[2 * v], piece.uvs[2 * v + 1]] : piece.uv(p))));
      // Four strongest bones, weights in 1/65535 that add up exactly.
      const w = [...piece.weights(p)].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((s2, [, v2]) => s2 + v2, 0);
      const q = [0, 1, 2, 3].map(k => w[k] ? Math.round(w[k][1] / sum * 65535) : 0); q[0] += 65535 - q.reduce((a, b) => a + b, 0);
      for (let k = 0; k < 4; k++) { skinIndex.push(w[k] ? index[w[k][0]] : 0); skinWeight.push(q[k]); }
    }
    for (const v of piece.index) indices.push(used.get(v));
    stats.push(`${piece.name} ${piece.index.length / 3}${piece.before ? "/" + piece.before : ""}`);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  // Compact: texture coordinates and weights as normalised 16 bit, bone numbers as bytes.
  g.setAttribute("uv", new T.BufferAttribute(Uint16Array.from(uv, v => Math.round(clamp(v, 0, 1) * 65535)), 2, true));
  g.setAttribute("skinIndex", new T.BufferAttribute(Uint8Array.from(skinIndex), 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(Uint16Array.from(skinWeight), 4, true));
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
// The app filters a painted texture smoothly (with mipmaps) instead of as flat colour cells.
root.userData.paintedTexture = true;

const scene = new T.Scene(); scene.add(root);
const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: max.animations, onlyVisible: false });
mkdirSync("public/models/lab", { recursive: true }); mkdirSync("public/models/tex/lab", { recursive: true });
writeFileSync(`public/models/lab/${FILE}.glb`, Buffer.from(glb));
const atlas = paintAtlas();
writeFileSync(`public/models/tex/lab/${FILE}.png`, atlas);
const triangles = model.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
console.log(`${FILE}.glb ${(glb.byteLength / 1024).toFixed(0)} KB + Textur ${(atlas.length / 1024).toFixed(0)} KB, ${triangles} Dreiecke, ${bones.length} Knochen, ${((Date.now() - started) / 1000).toFixed(1)} s`);
console.log(stats.join(", "));

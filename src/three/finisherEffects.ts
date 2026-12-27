import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Brush } from "./effectBrush";
import { find, place } from "./fatality";
import { crater, ease, randomFrom } from "./impactEffects";
import { W, coins, crownPlate, cut, dice, gather, painter, trail } from "./specialEffectsBase";
import { GOLD, GOLD_DEEP, GOLD_LIGHT, GOLD_WARM, SHADOW, SHADOW_MID, UP, VIOLET, VIOLET_LIGHT, beamTexture, bits, clamp, flash, glow, gold, hand, lerp, shock, smoke, smooth, swirlTexture, tube, wayOf, type Double, type Own, type Part, type Stage } from "./specialParts";
import { MAW, STATUE } from "./finishScene";

/**
 * Effects of what used to end a fight in Golden Kombat: the supers Goldene Faust and Tausend Schatten, the fatalities
 * Goldene Statue and Schattenschlund before finishers.ts took over. Only the Kampf-Pilot still shows them, for
 * comparison; specialScene.ts has their moments.
 */
const DUST = 0xd8c6a0, TURN = Math.PI * 2;
const foeAt = (stage: Stage, t: number, up: number, out: T.Vector3) => { const foe = stage.scene.foe!, [z, y] = foe.way(t); return out.set(0, up + y, foe.at + z); };
/** Streaks of speed beside a body that rushes forward until `to`. */
function rush(stage: Stage, to: number, outer: number, inner: number, seed: number): Part {
  if (stage.calm) return () => {};
  const rolls = dice(seed, 16, 4);
  return painter(stage, (t, brush) => {
    if (t < .02 || t > to + .12) return;
    const [front] = stage.scene.way!(t), fade = Math.min(1, (t - .02) / .05) * (1 - smooth(t, to - .04, to + .12));
    rolls.forEach(([high, near, long, late], i) => {
      const reach = .5 + 1.3 * long, slip = .5 * ((t * 5 + late) % 1);
      brush.band(8, (row, k) => { W(front - .15 - slip - reach * k, .18 + 1.5 * high, (near - .5) * .9, row.p); row.wide = .020 * (1 - k) + .002; row.cover = Math.sin(Math.PI * Math.min(1, k * 1.5 + .12)); }, i % 3 ? outer : inner, .8 * fade);
    });
  });
}
/** A blow that lands: rays burst out of the place, a ring runs away from it. */
function burst(stage: Stage, t: number, at: T.Vector3, size: number, outer: number, inner: number, seed: number): Part {
  const rolls = dice(seed, 14, 3), way = new T.Vector3(), p = new T.Vector3();
  return painter(stage, (now, brush) => {
    const u = (now - t) / .22; if (u < 0 || u >= 1) return;
    const r = size * (.35 + .65 * ease(u)), fade = (1 - u) ** 1.3;
    brush.spot(at, size * (stage.calm ? .5 : .9), outer, .8 * fade);
    if (stage.calm) return;
    brush.ring(at, W(r, 0), W(0, r), .86, inner, .85 * fade, .5);
    rolls.forEach(([round, long, thick], i) => { const a = (i + round * .7) / 14 * TURN, half = size * (.16 + .30 * long) * (1 - .4 * u); W(Math.cos(a), Math.sin(a), 0, way); brush.splinter(p.copy(at).addScaledVector(way, r * (.55 + .35 * long)), way, half, .014 + .022 * thick, i % 3 ? inner : outer, fade); });
  });
}

// ---- Goldene Faust -------------------------------------------------------------------------------

/** The gauntlet of the Garde, about 1 wide: it strikes along +Y, the back of the hand faces +Z. */
function gauntlet(own: Own, metal: T.Material, deep: T.Material) {
  const group = new T.Group(), box = (w: number, h: number, d: number, r: number) => own.keep(new RoundedBoxGeometry(w, h, d, 3, r));
  const add = (shape: T.BufferGeometry, look: T.Material, x: number, y: number, z: number, tilt = 0) => { const m = new T.Mesh(shape, look); m.position.set(x, y, z); m.rotation.x = tilt; m.castShadow = true; group.add(m); return m; };
  add(box(.96, .78, .56, .16), metal, 0, -.02, .02);
  const front = box(.225, .34, .62, .09), under = box(.215, .52, .27, .09), knuckle = own.keep(new T.SphereGeometry(.135, 12, 10)), plate = box(.20, .30, .10, .04);
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .238; add(front, metal, x, .47, -.05); add(under, metal, x, .20, -.36); add(knuckle, deep, x, .40, .25); add(plate, deep, x, .14, .31, -.06); }
  const thumb = add(box(.25, .60, .25, .10), metal, .30, .22, -.55, -.12); thumb.rotation.z = .62;
  // The cuff opens towards the elbow; its rims and the crown are darker gold.
  add(own.keep(new T.CylinderGeometry(.42, .64, .62, 20, 1, true)), metal, 0, -.66, 0); add(own.keep(new T.CylinderGeometry(.40, .40, .16, 20)), deep, 0, -.40, 0);
  for (const [r, y] of [[.44, -.38], [.64, -.97]]) add(own.keep(new T.TorusGeometry(r, .055, 8, 28)), deep, 0, y, 0, Math.PI / 2);
  const crown = add(crownPlate(own), deep, 0, -.66, .56, -.33); crown.scale.set(.17, .17, .08);
  return group;
}
/** Goldene Faust: gold closes around the fist, bigger with every blow; the third one is as big as a man and throws the opponent out in a tail of gold. */
export function goldFist(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, hits = scene.blows!, metal = gold(own, .36), deep = own.keep(new T.MeshStandardMaterial({ color: 0xc77a14, roughness: .36, metalness: .45, emissive: GOLD_DEEP, emissiveIntensity: .22 }));
  metal.side = T.DoubleSide;
  const sizes = [.27, .34, .62], parts: Part[] = [rush(stage, scene.cast, GOLD, GOLD_LIGHT, 201), smoke(stage, { t: 0, at: W(0, .10), color: DUST, count: 12, size: .30, out: .5, up: .15, life: .5, opacity: .7, seed: 202 })];
  const elbow = (s: "L" | "R") => find(stage.figure, `LowerArm${s}`, `lowerarm_${s.toLowerCase()}`), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), x = new T.Vector3(), z = new T.Vector3(), m = new T.Matrix4(), spark = glow(own, GOLD_LIGHT);
  hits.forEach((hit, i) => {
    // The hand that is further ahead when the blow lands.
    stage.sample(hit); const far = (s: "L" | "R") => { const p = place(hand(stage.figure, s), a); return i === 2 ? p.y : p.z; }, side = far("L") > far("R") ? "L" as const : "R" as const;
    const from = i ? hits[i - 1] + .10 : .03, last = i === 2, until = hit + (last ? .26 : .13), size = sizes[i], fist = wayOf(stage, hand(stage.figure, side), from, until), arm = wayOf(stage, elbow(side), from, until);
    const glove = gauntlet(own, metal, deep), center = new T.Vector3(), grown = (t: number) => size * (calm ? 1 : last ? .45 * ease((t - from) / .07) + .55 * ease((t - hit + .10) / .10) : ease((t - from) / .08)); object.add(glove);
    /** Along the forearm; the hand is inside the glove, of the giant one it holds the cuff. */
    const place3 = (t: number, out: T.Vector3) => { fist(t, a); arm(t, b); c.subVectors(a, b).normalize(); return out.copy(a).addScaledVector(c, (last ? .62 : .10) * grown(t)); };
    parts.push(t => {
      const off = (t - until + .06) / .06; glove.visible = t >= from && t < until; if (!glove.visible) return;
      place3(t, glove.position); const steep = clamp(c.y, 0, 1) ** 2; z.set(0, 1 - steep, steep * 1.2).addScaledVector(c, -(c.y * (1 - steep) + c.z * steep * 1.2)).normalize(); x.crossVectors(c, z); glove.quaternion.setFromRotationMatrix(m.makeBasis(x, c, z));
      glove.scale.setScalar(Math.max(.01, grown(t) * (off > 0 && !calm ? 1 + .25 * ease(off) : 1))); metal.emissiveIntensity = .30 + 1.1 * (1 - smooth(Math.abs(t - hit), 0, .12));
    });
    const path = (t: number, out: T.Vector3) => place3(t, out), wind = gather(203 + i, hit - .03 - from, .55 + .35 * i, GOLD, GOLD_LIGHT, calm), at = place3(hit, new T.Vector3()).clone().addScaledVector(c, size * .55);
    parts.push(trail(stage, path, Math.max(from, hit - .12), until, size * (last ? .46 : .55), [GOLD, GOLD_WARM], last ? .13 : .10), painter(stage, (t, brush) => wind(t - from, place3(Math.max(from, t), center), brush)));
    parts.push(flash(stage, hit, at, GOLD, last ? 2.8 : 1.5 + .3 * i, last ? .26 : .18), burst(stage, hit, at, last ? 1.25 : .62 + .14 * i, GOLD, GOLD_LIGHT, 210 + i), bits(stage, { t: hit, at, count: last ? 70 : 34, speed: last ? 3.6 : 2.6, up: last ? 1.6 : .5, life: last ? .65 : .4, size: .030, along: W(last ? 1.6 : 1.2, last ? 1.2 : .1), look: spark, long: 5, seed: 220 + i }));
    if (!last) return;
    // The floor gives under the last blow, and the glove falls apart into coins on the way up.
    const ground = scene.way!(hit)[0], crack = crater({ t: hit - .02, x: 0, z: ground, size: .30 }, 23, calm); object.add(crack.object); own.keep(crack);
    parts.push(t => crack.update(t), shock(stage, hit, ground, 1.7, GOLD_LIGHT, .42), coins(stage, metal, { t: until, at: place3(until - .001, new T.Vector3()).clone(), count: 34, speed: 1.7, up: 1.6, life: .85, size: .055, seed: 230 }), flash(stage, until, place3(until - .001, new T.Vector3()).clone(), GOLD, 1.8, .2));
  });
  // The thrown opponent draws a tail of gold and falls among coins.
  const away = hits[2] + .02, down = scene.marks!.find(k => k.kind === "footDown")!.t, land = foeAt(stage, down, .12, new T.Vector3()).clone();
  parts.push(trail(stage, (t, out) => { foeAt(stage, t, .95, out); }, away, down, .21, [GOLD, GOLD_WARM], .26), shock(stage, down, land.z, 1.1, GOLD, .34), smoke(stage, { t: down, at: land, color: DUST, count: 14, size: .36, out: .7, up: .2, life: .6, opacity: .7, seed: 231 }));
  for (let t = away + .05, i = 0; t < down; t += .06, i++) parts.push(coins(stage, metal, { t, at: foeAt(stage, t, .95, new T.Vector3()).clone(), count: 3, speed: .7, up: .5, life: .6, size: .045, seed: 240 + i }));
  return parts;
}

// ---- Tausend Schatten ----------------------------------------------------------------------------

/** What a shadow is made of: nearly black, violet where its outline turns away from the eye. */
function shade(own: Own) {
  const look = own.keep(new T.MeshStandardMaterial({ color: 0x0d0618, roughness: 1, emissive: VIOLET, emissiveIntensity: 1.5, transparent: true }));
  look.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance *= pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.8);"); };
  look.customProgramCacheKey = () => "shadow-double";
  return look;
}
/** One appearance of a shadow: when, where it goes from and to, which way it looks and which moment of the attack it shows. */
interface Ghost { from: number; to: number; at: (t: number, out: T.Vector3) => void; turn: number; moment: (t: number) => number; cover: number }
/** Tausend Schatten: the fighter splits up while rushing in; with every blow more of its shadows strike from all sides, at last all at once. */
export function thousandShadows(stage: Stage): Part[] {
  const { own, object, scene, calm, double } = stage, hits = scene.blows!, spot = new T.Vector3(), parts: Part[] = [rush(stage, scene.cast, VIOLET, VIOLET_LIGHT, 301)];
  const around = (hit: number, degrees: number, blow: number, cover = .95): Ghost => {
    // Steps out of the dark a little behind its place and glides in; what it strikes is any of the four blows.
    const a = degrees * Math.PI / 180, reach = blow === 3 ? 1.02 : .86;
    return { from: hit - .11, to: hit + .12, turn: a, cover, moment: t => hits[blow] + (t - hit), at: (t, out) => { const d = reach + .55 * (1 - ease((t - hit + .11) / .10)); foeAt(stage, hit, 0, spot); out.set(-Math.sin(a) * d, 0, spot.z - Math.cos(a) * d); } };
  };
  const behind = (i: number): Ghost => ({ from: .02 + .02 * i, to: scene.cast + .05 + .02 * i, turn: 0, cover: .75 - .13 * i, moment: t => Math.max(0, t - .045 * i), at: (t, out) => out.set(0, 0, scene.way!(Math.max(0, t - .055 * i))[0] - .16 * i * smooth(t, 0, .1)) });
  // Every double is used again and again; no two of its appearances overlap.
  const plan: Ghost[][] = calm ? [[around(hits[1], -60, 1), around(hits[3], -60, 3)], [around(hits[2], 180, 2), around(hits[3], 180, 3)]] : [
    [behind(1), around(hits[1], -62, 0), around(hits[3], -38, 3)], [behind(2), around(hits[1], 180, 2), around(hits[3], 180, 3)],
    [behind(3), around(hits[2], -118, 1), around(hits[3], -92, 3)], [behind(4), around(hits[2], -40, 3), around(hits[3], -142, 3)], [around(hits[0], -70, 1), around(hits[2], 180, 0), around(hits[3], 48, 3, .72)]];
  const ghosts: Double[] = double ? plan.map(() => own.keep(double())) : [];
  ghosts.forEach((ghost, i) => {
    const look = shade(own); object.add(ghost.group);
    ghost.group.traverse(o => { const mesh = o as T.Mesh; if (!mesh.isMesh) return; const side = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).side; if (side === T.BackSide) mesh.visible = false; mesh.castShadow = false; mesh.material = Array.isArray(mesh.material) ? mesh.material.map(() => look) : look; });
    parts.push(t => {
      const now = plan[i].find(g => t >= g.from && t < g.to); ghost.group.visible = Boolean(now); if (!now) return;
      now.at(t, ghost.group.position); ghost.group.rotation.y = now.turn; ghost.pose(now.moment(t));
      look.opacity = now.cover * (calm ? 1 : Math.min(1, (t - now.from) / .04) * (1 - smooth(t, now.to - .07, now.to)));
    });
    // Each one leaves a wisp where it dissolves.
    if (!calm) plan[i].forEach((g, k) => { if (g.from < .09) return; const at = new T.Vector3(); g.at(g.to, at); at.y = .95; parts.push(smoke(stage, { t: g.to - .05, at, color: SHADOW_MID, count: 5, size: .42, out: .16, up: .22, life: .38, tall: 1.2, opacity: .6, seed: 310 + i * 7 + k })); });
  });
  // The blows themselves: cuts of violet light through the opponent, more with each one.
  const cuts = [[-24], [28, -52], [-8, 62], [38, -38, 90, 4]], place2 = hits.map((t, i) => foeAt(stage, t, i === 3 ? 1.25 : 1.2, new T.Vector3()).clone()), at = new T.Vector3();
  parts.push(painter(stage, (t, brush) => hits.forEach((hit, i) => cuts[i].forEach((degrees, k) => {
    const u = (t - hit - .018 * k) / (i === 3 ? .30 : .20); if (u < 0 || u >= 1) return;
    const open = calm ? 1 : ease(u * 3), fade = (1 - u) ** 1.2, half = (i === 3 ? 1.15 : .72) * open;
    cut(brush, at.copy(place2[i]).add(W(0, (k % 2 ? -.06 : .08), .30, spot)), degrees, half, .10, (i === 3 ? .085 : .055) * (1 - .5 * u), VIOLET, VIOLET_LIGHT, fade);
  }))));
  const spark = glow(own, VIOLET_LIGHT), down = scene.marks!.find(k => k.kind === "footDown")!.t, land = foeAt(stage, down, .12, new T.Vector3()).clone(), floor = place2[3].z;
  hits.forEach((t, i) => parts.push(flash(stage, t, place2[i], VIOLET, i === 3 ? 2.6 : 1.3, i === 3 ? .24 : .15), bits(stage, { t, at: place2[i], count: i === 3 ? 60 : 24, speed: i === 3 ? 3.4 : 2.4, up: .6, life: .45, size: .026, look: spark, long: 6, seed: 340 + i })));
  parts.push(burst(stage, hits[3], place2[3], 1.15, VIOLET, VIOLET_LIGHT, 350), shock(stage, hits[3], floor, 1.6, VIOLET, .4), smoke(stage, { t: hits[3] + .02, at: new T.Vector3(0, .25, floor), color: SHADOW, count: 18, size: .5, out: .95, up: .35, life: .75, seed: 351 }));
  parts.push(trail(stage, (t, out) => { foeAt(stage, t, .95, out); }, hits[3] + .02, down, .21, [SHADOW_MID, VIOLET], .24), shock(stage, down, land.z, 1.1, VIOLET, .34), smoke(stage, { t: down, at: land, color: SHADOW_MID, count: 14, size: .36, out: .7, up: .2, life: .6, seed: 352 }));
  return parts;
}

// ---- Goldene Statue ------------------------------------------------------------------------------

/** Gold that covers a body up to a height (m) and cracks: light shines out of an ever wider net of gaps. */
function gilding(own: Own) {
  const look = own.keep(new T.MeshStandardMaterial({ color: GOLD, roughness: .28, metalness: .45, emissive: GOLD_DEEP, emissiveIntensity: .30 })), values = { uTop: { value: 0 }, uCrack: { value: 0 }, uFrom: { value: new T.Vector3() } };
  look.onBeforeCompile = s => {
    Object.assign(s.uniforms, values);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n varying vec3 vPlace;").replace("#include <project_vertex>", "#include <project_vertex>\n vPlace = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPlace; uniform float uTop, uCrack; uniform vec3 uFrom;
      vec3 seat(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      float gaps(vec3 p) { vec3 c = floor(p), f = fract(p); float a = 8., b = 8.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 o = vec3(float(i), float(j), float(k)); float d = length(o + seat(c + o) - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }`)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (vPlace.y > uTop) discard;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1., .82, .42) * 2.2 * smoothstep(.09, 0., uTop - vPlace.y);
      if (uCrack > 0.) totalEmissiveRadiance += vec3(1., .80, .40) * 2. * (1. - smoothstep(.065 * uCrack, .065 * uCrack + .03, gaps((vPlace - uFrom) * 5.5))) * smoothstep(0., .25, uCrack);`);
  };
  look.customProgramCacheKey = () => "gilding";
  // Drawn over the very same surface.
  look.polygonOffset = true; look.polygonOffsetFactor = -2; look.polygonOffsetUnits = -4;
  return { look, values };
}
/** Coins the statue bursts into: they fly in the game's parabolas and stay where they fall. */
function treasure(stage: Stage, metal: T.Material, t0: number, z: number): Part {
  const { own, object, calm } = stage, count = 60, mesh = own.keep(new T.InstancedMesh(own.keep(new T.CylinderGeometry(.075, .075, .020, 16)), metal, count)); mesh.castShadow = true; mesh.frustumCulled = false; object.add(mesh);
  const g = 14, list = dice(402, count, 8).map(([a, b, c, d, e, f, h, i]) => { const y = .2 + b * 1.5, vy = 1.5 + d * 4.8; return { x: (e - .5) * .4, z: z + (a - .5) * .5, y, vx: (f - .5) * 2.8, vz: (c - .5) * 4.4, vy, land: (vy + Math.sqrt(vy * vy + 2 * g * y)) / g, spin: 9 + 12 * h, turn: i * TURN }; });
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  return t => {
    mesh.visible = t >= t0; if (!mesh.visible) return;
    list.forEach((c, i) => { const u = calm ? c.land : Math.min(t - t0, c.land), rest = u >= c.land; p.set(c.x + c.vx * u, Math.max(.012 + i * 1e-4, c.y + c.vy * u - g / 2 * u * u), c.z + c.vz * u); q.setFromEuler(rest ? e.set(0, c.turn, 0) : e.set(c.turn + c.spin * u, c.turn, c.spin * .7 * u)); mesh.setMatrixAt(i, m.compose(p, q, one)); });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
/** Goldene Statue: light falls on the loser, a ring climbs up the body and leaves gold behind; the statue cracks and bursts into coins. */
export function statueFinish(stage: Stage): Part[] {
  const { own, object, scene, calm, foe } = stage, start = scene.cast, z = scene.foe!.at, still = start + STATUE.still, crack = start + STATUE.crack, end = scene.end, metal = gold(own, .34), { look, values } = gilding(own), at = (y: number) => new T.Vector3(0, y, z);
  if (foe) {
    // The gold shares the skeleton of the figure it covers; hair, hat and chain get theirs as well.
    const under: T.Mesh[] = []; foe.traverse(o => { const mesh = o as T.Mesh; if (mesh.isMesh && (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).side !== T.BackSide) under.push(mesh); });
    const skins = under.map(mesh => {
      const skin = (mesh as T.SkinnedMesh).isSkinnedMesh ? new T.SkinnedMesh(mesh.geometry, look) : new T.Mesh(mesh.geometry, look);
      if (skin instanceof T.SkinnedMesh) skin.bind((mesh as T.SkinnedMesh).skeleton, (mesh as T.SkinnedMesh).bindMatrix);
      skin.morphTargetInfluences = mesh.morphTargetInfluences; skin.morphTargetDictionary = mesh.morphTargetDictionary; skin.visible = mesh.visible; skin.frustumCulled = false;
      // Hangs on the mesh itself, so it goes where that goes.
      skin.userData.gilding = true; mesh.add(skin); return skin;
    });
    own.keep({ dispose() { for (const skin of skins) skin.removeFromParent(); } });
  }
  const light = own.keep(beamTexture()), shaft = [[.62, 5.2, .75], [.34, 5.4, 1]].map(([r, high, cover]) => { const made = own.keep(new T.MeshBasicMaterial({ map: light, color: r < .5 ? GOLD_LIGHT : GOLD, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false })), mesh = new T.Mesh(own.keep(new T.CylinderGeometry(r, r, high, 32, 1, true)), made); mesh.position.copy(at(high / 2)); object.add(mesh); return { mesh, made, cover }; });
  const hoop = new T.Group(); object.add(hoop); for (const [r, thick] of [[.56, .040], [.70, .016]]) { const ring = new T.Mesh(own.keep(new T.TorusGeometry(r, thick, 10, 56)), metal); ring.rotation.x = Math.PI / 2; ring.castShadow = true; hoop.add(ring); }
  const teeth = own.keep(new T.OctahedronGeometry(.045, 0)); for (let i = 0; i < 12; i++) { const a = i / 12 * TURN, gem = new T.Mesh(teeth, metal); gem.position.set(Math.cos(a) * .63, .02, Math.sin(a) * .63); hoop.add(gem); }
  const height = (t: number) => .04 + 1.98 * smooth(t, start + STATUE.rise[0], start + STATUE.rise[1]), wide = W(1, 0), deep = W(0, 0, 1), motes = dice(403, 26, 3), p = new T.Vector3();
  const parts: Part[] = [t => {
    object.localToWorld(values.uFrom.value.set(0, 0, z)); values.uTop.value = t < start + STATUE.rise[0] ? -1 : t >= start + STATUE.rise[1] ? 9 : height(t); values.uCrack.value = calm ? 0 : smooth(t, crack, end);
    look.emissiveIntensity = .30 + .5 * (1 - smooth(Math.abs(t - still), 0, .25)) + .9 * smooth(t, end - .25, end);
    const on = smooth(t, start, start + .3) * (1 - smooth(t, start + 1.2, start + STATUE.light[1])); for (const s of shaft) { s.mesh.visible = on > .01; s.made.opacity = on * s.cover * .8; s.mesh.scale.set(.7 + .3 * on, 1, .7 + .3 * on); if (!calm) s.mesh.rotation.y = t * (s.cover === 1 ? .9 : -.6); }
    const u = (t - start - STATUE.rise[0]) / (STATUE.rise[1] - STATUE.rise[0]); hoop.visible = u > 0 && u < 1.06; if (hoop.visible) { hoop.position.copy(at(height(t))); const k = Math.min(1, u * 9) * (1 - smooth(u, 1, 1.06)); hoop.scale.setScalar(Math.max(.01, k * (1.7 - .7 * Math.min(1, u * 9)))); if (!calm) hoop.rotation.y = t * 3.2; }
  }, painter(stage, (t, brush) => {
    const y = height(t), u = (t - start - STATUE.rise[0]) / (STATUE.rise[1] - STATUE.rise[0]);
    // A pool of light under the feet, the glow of the ring, gold dust that rises with it.
    const on = smooth(t, start, start + .25) * (1 - smooth(t, end - .1, end + .3)); if (on > .01) brush.ring(p.set(0, .015, z), wide.clone().multiplyScalar(.95), deep.clone().multiplyScalar(.95), 0, GOLD, .42 * on, .9);
    if (u > 0 && u < 1) { brush.ring(at(y), wide.clone().multiplyScalar(.80), deep.clone().multiplyScalar(.80), .55, GOLD_LIGHT, .75 * Math.min(1, u * 8), .85); if (!calm) motes.forEach(([round, far, late], i) => { const k = (t * .9 + late) % 1, a = round * TURN + t * 1.6; brush.spot(p.set(Math.cos(a) * (.45 + .35 * far), y - .1 + .75 * k, z + Math.sin(a) * (.45 + .35 * far)), .030 + .025 * far, i % 2 ? GOLD_LIGHT : GOLD, .95 * (1 - k)); }); }
  }), flash(stage, start, at(.2), GOLD, 1.6, .25), flash(stage, still, at(1.1), GOLD_LIGHT, 1.9, .3), bits(stage, { t: still, at: at(1.0), count: 40, speed: 1.6, up: .5, life: .6, size: .026, look: glow(own, GOLD_LIGHT), long: 4, seed: 404 })];
  // Splinters fall out of the cracks before it all goes.
  const flakes = randomFrom(405); if (!calm) for (let i = 0; i < 9; i++) { const u = i / 9; parts.push(bits(stage, { t: lerp(crack + .15, end - .04, u), at: new T.Vector3((flakes() - .5) * .3, .3 + 1.3 * flakes(), z + (flakes() - .5) * .3), count: 5, speed: 1.1, up: .3, life: .5, size: .030, heavy: 1, look: metal, seed: 406 + i })); }
  parts.push(flash(stage, end, at(1.0), GOLD_LIGHT, 3.4, .30), flash(stage, end, at(1.0), GOLD, 2.4, .45), burst(stage, end, at(1.0), 1.5, GOLD, GOLD_LIGHT, 420), shock(stage, end, z, 2.0, GOLD_LIGHT, .5), smoke(stage, { t: end, at: at(.2), color: 0xe2c78c, count: 16, size: .5, out: .9, up: .35, life: .8, opacity: .6, seed: 421 }));
  parts.push(treasure(stage, metal, end, z), bits(stage, { t: end, at: () => at(.2 + 1.5 * flakes()).add(new T.Vector3((flakes() - .5) * .4, 0, (flakes() - .5) * .4)), count: 70, speed: 2.4, up: 1.8, life: 1.0, size: .070, heavy: 1.1, shape: own.keep(new T.TetrahedronGeometry(1, 0)), look: metal, seed: 422 }), bits(stage, { t: end, at: at(1.0), count: 60, speed: 3.6, up: 1, life: .55, size: .030, look: glow(own, GOLD_LIGHT), long: 6, seed: 423 }));
  return parts;
}

// ---- Schattenschlund -----------------------------------------------------------------------------

/** Schattenschlund: the floor opens into a dark whirl with fangs, arms of shadow wind around the loser and pull them down, it snaps shut. */
export function shadowMaw(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, start = scene.cast, z = scene.foe!.at, shut = scene.end, closed = start + MAW.shut[1], SIZE = 1.15, FLAT = .72, near = new T.Vector3(), ahead = (side: "L" | "R") => place(hand(stage.figure, side), near).z;
  stage.sample(start + .5); const front = hand(stage.figure, ahead("L") > ahead("R") ? "L" : "R"), palm = stage.live ? (_: number, out: T.Vector3) => object.worldToLocal(place(front, out)) : wayOf(stage, front, 0, scene.length);
  const open = (t: number) => (calm ? Number(t >= start) : ease((t - start) / (MAW.open[1] - MAW.open[0]))) * (1 - smooth(t, shut, closed)), pool = new T.Group(); pool.position.set(0, .012, z); object.add(pool);
  const flat = (r: number, look: T.Material, y: number, inner = 0) => { const mesh = new T.Mesh(own.keep(inner ? new T.RingGeometry(inner, r, 56) : new T.CircleGeometry(r, 56)), look); mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; pool.add(mesh); return mesh; };
  flat(1, own.keep(new T.MeshBasicMaterial({ color: 0x07020f, toneMapped: false })), 0);
  const whirls = [[501, 20, .85, 1.7, .95], [502, 12, 1, -1.1, .55]].map(([seed, wisps, cover, spin, r], i) => { const map = own.keep(swirlTexture(seed, wisps)), look = own.keep(new T.MeshBasicMaterial({ map, color: i ? VIOLET_LIGHT : VIOLET, transparent: true, opacity: cover * .55, depthWrite: false, toneMapped: false })), mesh = flat(r, look, .004 + .002 * i, .16); // The wisps run round the middle.
    const uv = mesh.geometry.attributes.uv, pos = mesh.geometry.attributes.position; for (let k = 0; k < uv.count; k++) { const a = Math.atan2(pos.getY(k), pos.getX(k)), d = Math.hypot(pos.getX(k), pos.getY(k)); uv.setXY(k, a / TURN * 2, d * 1.1); } return { map, spin }; });
  // Fangs stand around the edge; they rise while the loser sinks and bite when it shuts.
  const FANGS = 15, fang = own.keep(new T.ConeGeometry(.095, 1, 5)); fang.translate(0, .5, 0); const dark = own.keep(new T.MeshStandardMaterial({ color: 0x1a0f2c, roughness: .35, emissive: 0x4a1c8a, emissiveIntensity: .45, flatShading: true })), jaw = own.keep(new T.InstancedMesh(fang, dark, FANGS)); jaw.castShadow = true; jaw.frustumCulled = false; object.add(jaw);
  const rolls = dice(503, FANGS, 2), m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), lean = new T.Vector3(), foot = new T.Vector3();
  const arms = Array.from({ length: 6 }, (_, i) => ({ body: tube(own, object, SHADOW, 56, 8), rim: tube(own, object, VIOLET, 56, 6), a: (i + .3) / 6 * TURN, wind: (i % 2 ? 1 : -1) * (6.2 + 1.1 * (i % 3)), high: .52 + .11 * ((i * 2) % 5) }));
  const reach = (t: number) => (calm ? Number(t >= start + MAW.reach[0]) : smooth(t, start + MAW.reach[0], start + MAW.reach[1])) * (1 - smooth(t, start + 2.6, start + 3)), pull = (t: number) => smooth(t, scene.hit, scene.hit + MAW.sink[1] - MAW.sink[0]);
  const flames = dice(504, 34, 3), a1 = new T.Vector3(), b1 = new T.Vector3(), c1 = new T.Vector3(), d1 = new T.Vector3(), held = new T.Vector3();
  const parts: Part[] = [t => {
    const r = SIZE * open(t), bite = calm ? Number(t >= shut) : ease((t - shut) / .10); pool.visible = r > .01; pool.scale.set(r * FLAT, 1, r); whirls.forEach(w => { if (!calm) w.map.offset.set(t * w.spin * .35, -t * .5); });
    // While it shuts the fangs lean over the middle and sink away with the edge.
    const up = (calm ? 1 : smooth(t, start + .35, start + 1.0)) * (.42 + .30 * pull(t)) * (1 - smooth(t, shut + .16, closed)); jaw.visible = t >= start + .2 && up > .01;
    if (jaw.visible) { for (let i = 0; i < FANGS; i++) { const a = (i + .3 * rolls[i][0]) / FANGS * TURN, k = r * 1.02; foot.set(Math.sin(a) * k * FLAT, 0, z + Math.cos(a) * k); lean.set(-Math.sin(a) * FLAT, 0, -Math.cos(a)).multiplyScalar(.28 + .95 * bite).add(UP).normalize(); q.setFromUnitVectors(UP, lean); jaw.setMatrixAt(i, m.compose(foot, q, s.set(1.1, up * (.75 + .55 * rolls[i][1]) * (1 + .35 * bite), 1.1))); } jaw.instanceMatrix.needsUpdate = true; }
    const long = reach(t), down = pull(t), sway = calm ? 0 : t; for (const arm of arms) for (const [part, wide, cover] of [[arm.rim, 1.45, .55], [arm.body, 1, 1]] as const) {
      part.mesh.visible = long > .02; if (!part.mesh.visible) continue;
      // Out of the edge up in a bow, then in windings around the body; with it they go down.
      part.set((k, out) => { const w = k * long, around = arm.a + arm.wind * Math.max(0, w - .25) + .16 * Math.sin(sway * 5 + arm.a * 3 + w * 5) * w, far = lerp(.80 * r, .25, smooth(w, .05, .42)) + .05 * Math.sin(w * 9 + arm.a), high = (.42 * Math.sin(Math.min(1, w * 2.6) * Math.PI / 2) + 1.55 * arm.high * smooth(w, .2, 1.05)) * (1 - .82 * down); out.set(Math.sin(around) * far * lerp(FLAT, 1, w), high, z + Math.cos(around) * far); }, k => (.074 * (1 - k) ** .7 + .006) * wide, () => cover);
    }
  }, painter(stage, (t, brush) => {
    const r = SIZE * open(t); if (r > .02) {
      brush.ring(p.set(0, .022, z), W(r * 1.10, 0), W(0, 0, r * FLAT * 1.10), .80, VIOLET, .95 * Math.min(1, r * 3), .6); brush.ring(p, W(r * 1.02, 0), W(0, 0, r * FLAT * 1.02), .95, VIOLET_LIGHT, .9, .5);
      // Flames of shadow lick over the edge.
      if (!calm) flames.forEach(([round, tall, late], i) => { const a = (i + round) / flames.length * TURN, u = (t * 1.7 + late) % 1, high = (.10 + .30 * tall) * Math.sin(Math.PI * u), w = .035, on = (k: number, y: number, side: number, out: T.Vector3) => out.set(Math.sin(a + side) * r * k * FLAT, y, z + Math.cos(a + side) * r * k); brush.patch(on(1.03, .02, -w, a1), on(1.03, .02, w, b1), on(1.08, high, 0, c1), on(1.08, high, .004, d1), i % 3 ? SHADOW_MID : VIOLET, .9, .15); });
    }
    // The winner holds it open with the stretched hand.
    const on = smooth(t, start - .05, start + .2) * (1 - smooth(t, shut + .1, closed)); if (on > .01) { palm(t, held); brush.spot(held, .34, VIOLET, .75 * on); brush.spot(held, .13, VIOLET_LIGHT, .95 * on); if (!calm) for (let i = 0; i < 3; i++) { const a = t * 9 + i * TURN / 3; brush.band(12, (row, k) => { const b = a - k * 2.2; row.p.copy(held).add(W(.05 * Math.cos(b), .17 * Math.sin(b), .17 * Math.cos(b), a1)); row.wide = .016 * (1 - k) + .001; row.cover = 1 - k; }, i ? VIOLET : VIOLET_LIGHT, .9 * on); } }
  })];
  const ground = new T.Vector3(0, .12, z), spark = glow(own, VIOLET_LIGHT);
  parts.push(flash(stage, start, ground, VIOLET, 1.6, .25), shock(stage, start, z, 1.5, VIOLET, .5), smoke(stage, { t: start + .05, at: ground, color: SHADOW_MID, count: 16, size: .44, out: 1.0, up: .25, life: .9, opacity: .7, seed: 505 }));
  parts.push(flash(stage, shut + .08, ground.clone().setY(.4), VIOLET, 2.6, .25), burst(stage, shut + .08, ground.clone().setY(.45), 1.0, VIOLET, VIOLET_LIGHT, 506), shock(stage, shut + .10, z, 1.9, VIOLET, .45), smoke(stage, { t: shut + .08, at: ground, color: SHADOW, count: 24, size: .55, out: .8, up: .8, life: 1.0, tall: .4, seed: 507 }), smoke(stage, { t: shut + .10, at: ground, color: 0x5a2f96, count: 10, size: .4, out: .5, up: 1.0, life: .8, opacity: .6, seed: 508 }), bits(stage, { t: shut + .08, at: ground, count: 50, speed: 1.6, up: 3.4, life: .8, size: .028, look: spark, long: 5, seed: 509 }));
  return parts;
}

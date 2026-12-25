import * as T from "three";
import { createBrush, type Brush } from "./effectBrush";
import { find } from "./fatality";
import { comet, ease, randomFrom } from "./impactEffects";
import { GOLD, GOLD_LIGHT, GOLD_WARM, SHADOW, SHADOW_MID, UP, VIOLET, VIOLET_LIGHT, bits, blade, clamp, darkSteel, flash, foot, glow, gold, hand, lerp, moved, shock, smoke, smooth, wayOf, type Own, type Part, type Stage } from "./specialParts";

/**
 * Effects of the six special attacks both factions had from the start, as the games draw them in Unity
 * (KombatGame.SpecialsBase.cs): the Goldene Garde throws a struck coin, raises a sun of gold and carries a crown of light
 * up on its fist; the Schattenklan throws a star of sickles, slides behind a bow of shadow and walks through the floor.
 * Places are given as seen from the side: along the fighting line, up, and towards the viewer.
 */
export const W = (along: number, up: number, near = 0, out = new T.Vector3()) => out.set(-near, up, along);
const DUST = 0xd8c6a0, BRONZE = 0xb4690f, TURN = Math.PI * 2;
/** Repeatable numbers per part: the same part always flies the same way. */
export const dice = (seed: number, count: number, faces: number) => { const random = randomFrom(seed); return Array.from({ length: count }, () => Array.from({ length: faces }, random)); };
/** Paints into one mesh for every picture; `eye` turns the bands to the camera. */
export function painter({ own, object }: Stage, draw: (t: number, brush: Brush) => void): Part {
  const brush = createBrush(own, object);
  return (t, eye) => { brush.begin(eye); draw(t, brush); brush.end(); };
}
/** A group in the picture plane of the side view: x along the line, y up, z towards the viewer. */
function plane(parent: T.Object3D) { const g = new T.Group(); g.rotation.y = -Math.PI / 2; parent.add(g); return g; }
/** The crown of the Garde as a flat plate, about 2 wide and 1.6 high. */
export function crownPlate(own: Own) {
  const shape = new T.Shape([[-.9, -.7], [.9, -.7], [1.08, .55], [.5, .02], [0, .9], [-.5, .02], [-1.08, .55]].map(([x, y]) => new T.Vector2(x, y))), plate = own.keep(new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }));
  plate.translate(0, 0, -.5); return plate;
}
/** Light that streams into the hand while an attack is wound up. */
export function gather(seed: number, end: number, reach: number, outer: number, inner: number, calm: boolean) {
  const rolls = dice(seed, 11, 3), at = new T.Vector3();
  return (t: number, to: T.Vector3, brush: Brush) => {
    if (t < 0 || t > end) return;
    const full = smooth(t, 0, end); brush.spot(at.copy(to), (.3 + .5 * full) / 2, outer, .8 * full);
    if (!calm) rolls.forEach(([late, round, out], i) => {
      const start = .5 * end * late, u = (t - start) / (end * .95 - start); if (u <= 0 || u >= 1) return;
      const a = (i + round) / 11 * TURN, far = reach * (.55 + .45 * out);
      brush.band(7, (row, k) => { const w = Math.max(0, u - .3 * k), r = far * (1 - w * w), c = a + 2.4 * w; W(Math.cos(c) * r, Math.sin(c) * r * .85, .06, row.p).add(to); row.wide = .024 * (1 - k) + .002; row.cover = 1 - k; }, i % 3 ? outer : inner, Math.min(1, u * 4));
    });
  };
}
/** Where a thrown thing is: in the hand, out of it onto the straight way of the shot, at the body it hits. */
function flight(stage: Stage, lift: T.Vector3, hold: (t: number, out: T.Vector3) => T.Vector3) {
  const { scene } = stage, { cast, hit } = scene, from = hold(cast, new T.Vector3()).clone().add(lift), start = W(.7, 1.3), to = W(scene.foe!.at - .24, 1.3, .12), straight = new T.Vector3();
  return { from, to, at: (t: number, out: T.Vector3) => t < cast ? hold(t, out).add(lift) : out.copy(stage.fight?.on && t < cast + .06 ? hold(cast, from).add(lift) : from).lerp(straight.copy(start).lerp(to, clamp((t - cast) / (hit - cast), 0, 1)), Math.min(1, (t - cast) / .06)) };
}
export const trail = (stage: Stage, way: (t: number, out: T.Vector3) => void, from: number, to: number, size: number, colors: [number, number], reach: number): Part => {
  if (stage.calm) return () => {};
  const tail = comet(way, from, to, size, colors, reach); stage.object.add(tail.object); stage.own.keep(tail); return t => tail.update(t);
};
/** Little coins that tumble, fall and shrink. */
export const coins = (stage: Stage, metal: T.Material, c: { t: number; late?: (i: number) => number; at: T.Vector3 | ((i: number) => T.Vector3); count: number; speed: number; up: number; life: number; size: number; along?: T.Vector3; seed: number }) =>
  bits(stage, { ...c, heavy: 1.1, look: metal, shape: stage.own.keep(new T.CylinderGeometry(1, 1, .22, 12)) });
/** A cut of light seen from the side: a lens along a bow, bright inside. */
export function cut(brush: Brush, at: T.Vector3, degrees: number, half: number, bend: number, wide: number, outer: number, inner: number, cover: number) {
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), p = new T.Vector3();
  for (const layer of [0, 1]) brush.band(18, (row, u) => { const k = u * 2 - 1, lens = 1 - k * k; row.p.copy(at).add(W(c * half * k - s * bend * lens, s * half * k + c * bend * lens, .02 * layer, p)); row.wide = wide * lens * (layer ? .42 : 1) + .001; row.cover = Math.min(1, lens * 2.5); }, layer ? inner : outer, cover, layer ? .4 : .8);
}

// ---- Goldene Garde -------------------------------------------------------------------------------

/** Goldtaler: light runs together in the hand and becomes a heavy struck coin; it flies tumbling, sheds small ones and bursts into a shower of them. */
export function goldCoin(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, hit } = scene, hold = wayOf(stage, hand(stage.figure, "R"), 0, cast + .02), shot = flight(stage, W(.06, .10, .05), hold);
  const metal = gold(own), bronze = own.keep(new T.MeshStandardMaterial({ color: BRONZE, roughness: .4, metalness: .4, emissive: 0x5a2f00, emissiveIntensity: .35 }));
  const coin = plane(object), tilt = new T.Group(), spin = new T.Group(); tilt.rotation.z = -.244; coin.add(tilt); tilt.add(spin);
  const face = new T.Mesh(own.keep(new T.CylinderGeometry(.225, .225, .06, 36)), metal), rim = new T.Mesh(own.keep(new T.TorusGeometry(.225, .034, 8, 40)), metal), crown = new T.Mesh(crownPlate(own), bronze);
  face.rotation.x = Math.PI / 2; crown.scale.set(.115, .115, .085); spin.add(face, rim, crown); for (const m of [face, rim]) m.castShadow = true;
  const wind = gather(3, cast, .75, GOLD, GOLD_LIGHT, calm), at = new T.Vector3(), glint = new T.Vector3(), along = W(1, 0), tall = W(0, 1);
  const parts: Part[] = [trail(stage, shot.at, cast, hit, .25, [GOLD, GOLD_WARM], .14), t => {
    const grown = ease((t - .07) / .13); coin.visible = grown > .01 && t < hit; if (!coin.visible) return;
    shot.at(t, coin.position); coin.scale.setScalar(grown); spin.rotation.y = calm ? .436 : t * 20.1;
  }, painter(stage, (t, brush) => {
    wind(t, hold(t, at), brush);
    const grown = ease((t - .07) / .13), out = (t - hit) / .24;
    if (grown > .01 && t < hit) {
      shot.at(t, at); brush.spot(at, .56 * grown, GOLD, .55);
      // It flashes whenever a side turns to the eye.
      const shine = calm ? 0 : clamp((Math.abs(Math.cos(t * 20.1)) - .72) / .28, 0, 1); if (shine > 0) { glint.copy(at).add(W(-.10, .13, .16)); brush.splinter(glint, along, .30 * shine, .022, GOLD_LIGHT, 1); brush.splinter(glint, tall, .36 * shine, .022, GOLD_LIGHT, 1); }
    }
    if (out > 0 && out < 1) { const r = calm ? .4 : .15 + .60 * ease(out); brush.ring(at.copy(shot.to).add(W(0, 0, .1, glint)), W(r, 0), W(0, r), .84, GOLD_LIGHT, .85 * (1 - out) ** 1.4, .5); }
  })];
  parts.push(flash(stage, cast, shot.from, GOLD, 1.0), flash(stage, hit, shot.to, GOLD, 1.6, .2));
  // Small change falls off it on its way.
  const late = (i: number) => .04 * (i >> 1); parts.push(coins(stage, metal, { t: cast + .05, late, at: i => shot.at(cast + .05 + late(i), new T.Vector3()).clone(), count: 2 * Math.ceil((hit - cast - .05) / .04), speed: .5, up: .9, life: .5, size: .040, along: W(1, 0), seed: 91 }));
  parts.push(coins(stage, metal, { t: hit, at: shot.to, count: 28, speed: 2.1, up: 1.3, life: .7, size: .052, along: W(-.7, .3), seed: 101 }), bits(stage, { t: hit, at: shot.to, count: 34, speed: 2.8, up: .6, life: .42, size: .028, look: glow(own, GOLD_LIGHT), long: 5, seed: 102 }));
  return parts;
}

/** Goldschild: a sun of gold stands in front of the body, full and bright as long as it catches a hit; the caught blow bursts it towards the attacker, gold follows the fist of the counter. */
export function goldShield(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, hit } = scene, at = W(.50, 1.06, .14), size = .68, metal = gold(own);
  const normal = W(1, 0, .95).normalize(), x = new T.Vector3().crossVectors(UP, normal).normalize(), burst = at.clone().add(W(.1, 0, .1)), signs = dice(6, 24, 3), plates = dice(107, 22, 9);
  // Rims and the crown of the Garde, solid.
  const sun = new T.Group(); sun.position.copy(at); sun.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, UP, normal)); object.add(sun);
  for (const [r, thick] of [[1, .040], [.82, .028], [.38, .026]]) { const hoop = new T.Mesh(own.keep(new T.TorusGeometry(r, thick, 8, 48)), metal); hoop.castShadow = true; sun.add(hoop); }
  const crown = new T.Mesh(crownPlate(own), metal); crown.scale.set(.21, .21, .07); sun.add(crown);
  const radius = (t: number) => size * ((calm ? 1 : .35 + .65 * ease(t / cast)) + (calm ? 0 : .12 * Math.sin(clamp((t - cast) / .14, 0, 1) * Math.PI)));
  const p = new T.Vector3(), q = new T.Vector3(), a1 = new T.Vector3(), b1 = new T.Vector3(), c1 = new T.Vector3(), d1 = new T.Vector3();
  const parts: Part[] = [t => { sun.visible = t < hit; if (sun.visible) sun.scale.setScalar(radius(t)); }, painter(stage, (t, brush) => {
    const on = (a: number, k: number, r: number, out: T.Vector3) => out.copy(at).addScaledVector(x, Math.cos(a) * r * k).addScaledVector(UP, Math.sin(a) * r * k);
    if (t < hit) {
      const r = radius(t), cover = .35 + .65 * smooth(t, cast - .02, cast + .03), turn = calm ? 0 : t * 1.5, stroke = (a: T.Vector3, b: T.Vector3, w: number) => { p.subVectors(b, a).cross(normal).normalize().multiplyScalar(w); brush.patch(a1.copy(a).sub(p), b1.copy(a).add(p), c1.copy(b).sub(p), d1.copy(b).add(p), GOLD_LIGHT, cover, cover); };
      brush.spot(at, 1.55 * r, GOLD, .45 * cover);
      const wide = x.clone().multiplyScalar(r), high = q.copy(UP).multiplyScalar(r).clone();
      brush.ring(at, wide, high, 0, GOLD, .26 * cover); brush.ring(at, wide, high, .55, GOLD_WARM, .38 * cover, .95);
      for (let i = 0; i < 16; i++) { const a = i / 16 * TURN - turn * .6, w = i % 2 ? .07 : .10, tip = i % 2 ? .62 : .77; brush.patch(on(a - w, .40, r, a1), on(a + w, .40, r, b1), on(a, tip, r, c1), on(a, tip, r, d1), i % 2 ? GOLD : GOLD_LIGHT, .95 * cover, .7 * cover); }
      // Signs run around between the two outer rims.
      signs.forEach(([way, low, high], i) => { const a = i / 24 * TURN + turn, d = way < .5 ? -.05 : .05, s = new T.Vector3(), e = new T.Vector3(); stroke(on(a, .85, r, s), on(a, .945, r, e), .006); stroke(on(a, .87 + .05 * low, r, s), on(a + d, .87 + .05 * high, r, e), .005); });
      if (!calm) { const k = t / .26 % 1, w = r * (.35 + .65 * k); brush.ring(at, x.clone().multiplyScalar(w), p.copy(UP).multiplyScalar(w).clone(), .92, GOLD_LIGHT, .7 * (1 - k) * cover, .5); }
      return;
    }
    const off = t - hit;
    if (calm) { const k = 1 - off / .2; if (k > 0) brush.ring(at, x.clone().multiplyScalar(size), UP.clone().multiplyScalar(size), .8, GOLD_LIGHT, .8 * k, .4); return; }
    for (const i of [0, 1]) { const u = (off - .05 * i) / .30; if (u <= 0 || u >= 1) continue; const r = size * (.8 + 1.1 * ease(u)); brush.ring(p.copy(burst).add(W(.5 * u, 0, 0, q)).clone(), x.clone().multiplyScalar(r), UP.clone().multiplyScalar(r), .86, i ? GOLD : GOLD_LIGHT, .75 * (1 - u) ** 1.6, .5); }
    // The plates of the shield fly at the attacker.
    plates.forEach((d, i) => {
      const u = off / (.42 * (.6 + .6 * d[0])); if (u >= 1) return;
      const a = (i + d[1]) / 22 * TURN, k = .10 * (.6 + .8 * d[3]) * (1 - u * u), out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a));
      p.copy(at).addScaledVector(out, size * (.35 + .6 * d[2]) + (1.1 + 1.5 * d[4]) * off * (1 - .35 * u)).add(W((1.4 + 2.2 * d[5]) * off * (1 - .35 * u), -2.6 * off * off, 0, q));
      const turn = new T.Quaternion().setFromAxisAngle(q.set(d[7] - .5, d[8] - .5, .3).normalize(), (8.7 + 12 * d[6]) * off), w = x.clone().applyQuaternion(turn).multiplyScalar(k), h = UP.clone().applyQuaternion(turn).multiplyScalar(k * 1.3), fade = 1 - u * u;
      brush.patch(a1.copy(p).sub(w).sub(h), b1.copy(p).add(w).addScaledVector(h, -.4), c1.copy(p).addScaledVector(w, -.5).add(h), d1.copy(p).addScaledVector(w, .8).addScaledVector(h, .7), i % 3 ? GOLD_WARM : GOLD_LIGHT, fade, .8 * fade);
    });
  })];
  parts.push(flash(stage, hit, burst, GOLD, 1.6, .18), bits(stage, { t: hit, at: burst, count: 40, speed: 2.8, up: .5, life: .45, size: .030, along: W(2.2, .2), look: glow(own, GOLD_LIGHT), long: 5, seed: 108 }));
  // The counter is a hook of the front hand.
  parts.push(trail(stage, wayOf(stage, hand(stage.figure, "L"), hit, hit + .30), hit, hit + .28, .20, [GOLD, GOLD_WARM], .12));
  return parts;
}

/** Kronensturz: light breaks out of the floor, gold winds up around the body and a crown rises on the fist; at the top it shatters and falls. */
export function goldCrown(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, lift = scene.cast, top = scene.end - .01, fist = wayOf(stage, hand(stage.figure, "R"), 0, top), hips = stage.fight && wayOf(stage, find(stage.figure, "Hips", "pelvis"), 0, top), body = (t: number, out: T.Vector3) => { if (hips) return hips(t, out); const [x, y] = scene.way!(t); return W(x, y + .9, 0, out); };
  const metal = gold(own), over = (t: number, out: T.Vector3) => { fist(t, out).y += .13; return out; }, at = over(top, new T.Vector3()).clone(), high = at.clone(), ground = W(scene.way!(lift)[0], .10), rays = dice(12, 40, 3), wind = gather(13, lift + .04, .42, GOLD, GOLD_LIGHT, calm);
  // The solid part of the crown: two rims and a pearl on every point.
  const crown = new T.Group(); object.add(crown); const SPIKES = 7, LOW = -.30, BAND = .30, HIGH = 1.25, pearl = own.keep(new T.OctahedronGeometry(.13, 0));
  for (const [y, r] of [[LOW, 1], [BAND, 1.06]]) { const hoop = new T.Mesh(own.keep(new T.TorusGeometry(r, .035, 6, 40)), metal); hoop.rotation.x = Math.PI / 2; hoop.position.y = y; crown.add(hoop); }
  for (let i = 0; i < SPIKES; i++) { const a = (i + .5) / SPIKES * TURN, m = new T.Mesh(pearl, metal); m.position.set(Math.cos(a) * 1.28, HIGH, Math.sin(a) * 1.28); crown.add(m); }
  const p = new T.Vector3(), q = new T.Vector3(), a1 = new T.Vector3(), b1 = new T.Vector3(), c1 = new T.Vector3(), d1 = new T.Vector3();
  const light = (brush: Brush, place: T.Vector3, r: number, turn: number, cover: number) => {
    const on = (a: number, y: number, k: number, out: T.Vector3) => out.set(place.x + Math.cos(a) * r * k, place.y + y * r, place.z + Math.sin(a) * r * k);
    brush.spot(place, 2.2 * r, GOLD, .65 * cover);
    for (let i = 0; i < SPIKES; i++) {
      const a = i / SPIKES * TURN + turn, b = a + TURN / SPIKES, mid = (a + b) / 2, ink = Math.cos(mid) > 0 ? GOLD : GOLD_WARM;
      for (const [u, v] of [[a, mid], [mid, b]]) brush.patch(on(u, LOW, 1, a1), on(v, LOW, 1, b1), on(u, BAND, 1.06, c1), on(v, BAND, 1.06, d1), ink, .9 * cover, .9 * cover);
      brush.patch(on(a, BAND, 1.06, a1), on(b, BAND, 1.06, b1), on(mid, HIGH, 1.28, c1), on(mid, HIGH, 1.28, d1), GOLD_LIGHT, .95 * cover, .85 * cover);
    }
  };
  const size = (t: number) => .24 * (calm ? 1 : ease((t - lift - .02) / .12)), turned = (t: number) => calm ? .2 : t * 6;
  const parts: Part[] = [trail(stage, fist, lift + .04, top, .20, [GOLD, GOLD_WARM], .11), t => { crown.visible = t > lift + .02 && t < top; if (!crown.visible) return; over(t, crown.position); crown.scale.setScalar(Math.max(.01, size(t))); crown.rotation.y = -turned(t); }, painter(stage, (t, brush) => {
    if (t < lift) wind(t, fist(t, p), brush);
    const up = (t - lift + .02) / .42;
    if (up > 0 && up < 1) {
      // Stripes of light shoot out of the ground and fade upwards.
      const cover = .6 * Math.min(1, up * 8) * (1 - up) ** 1.2, k = 1 - .35 * up, on = (a: number, r: number, y: number, out: T.Vector3) => out.set(ground.x + Math.cos(a) * r * k, y, ground.z + Math.sin(a) * r * k);
      rays.forEach(([round, thick, high], i) => { const a = round * TURN, w = (.05 + .30 * thick) / 2, tall = 2.1 * (.35 + .65 * high); brush.patch(on(a - w, .46, 0, a1), on(a + w, .46, 0, b1), on(a - w, .40, tall, c1), on(a + w, .40, tall, d1), i % 3 ? GOLD_WARM : GOLD_LIGHT, cover, 0); });
    }
    // Two ribbons wind up around the body.
    const rest = t < top ? 1 : 1 - (t - top) / .16, since = Math.min(.30, Math.min(t, top) - lift);
    if (!calm && rest > 0 && since > .02) for (const i of [0, 1]) brush.band(34, (row, k) => {
      const a = i * Math.PI + 7.5 * k - t * 17, r = .34 + .16 * k; body(Math.min(t, top) - since * k, row.p); row.p.add(W(Math.cos(a) * r, .55 - 1.35 * k * Math.min(1, since / .2), -Math.sin(a) * r, q));
      row.wide = .052 * Math.sin(Math.PI * clamp(k, .02, .98)) ** .7; row.cover = 1 - .75 * k;
    }, i ? GOLD_LIGHT : GOLD_WARM, .95 * rest, .55);
    if (t > lift + .02 && t < top) light(brush, over(t, p), size(t), turned(t), 1);
    // At the top of the way it breaks.
    if (stage.fight?.on && t < top) over(t, at);
    const off = (t - top) / .14; if (off >= 0 && off < 1 && !calm) light(brush, at, .24 * (1 + 1.1 * ease(off)), turned(t), 1 - off);
  })];
  const spark = glow(own, GOLD_LIGHT);
  parts.push(shock(stage, lift, ground.z, 1.1, GOLD, .36), smoke(stage, { t: lift, at: ground, color: DUST, count: 14, size: .32, out: .60, up: .18, life: .6, opacity: .7, seed: 111 }), bits(stage, { t: lift, at: ground, count: 22, speed: 1.2, up: 3, life: .5, size: .026, look: spark, long: 5, seed: 112 }));
  const there = moved(stage, g => { g.position.copy(at).sub(high); });
  parts.push(flash(stage, top, at, GOLD, 1.5, .2), coins(there, metal, { t: top, at: high, count: 18, speed: 1.3, up: .9, life: .75, size: .048, seed: 113 }), bits(there, { t: top, at: high, count: 30, speed: 1.9, up: .5, life: .5, size: .028, look: spark, long: 5, seed: 114 }));
  return parts;
}

// ---- Schattenklan --------------------------------------------------------------------------------

/** Schattenklinge: three sickles join to a star in the hand, whirl through the air and cut a cross where they hit. */
export function shadowBlade(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, hit } = scene, hold = wayOf(stage, hand(stage.figure, "R"), 0, cast + .02), shot = flight(stage, W(.05, .06, .05), hold);
  const steel = darkSteel(own), star = plane(object), lean = new T.Group(), wheel = new T.Group(); lean.rotation.y = -.28; star.add(lean); lean.add(wheel);
  for (let i = 0; i < 3; i++) { const arm = new T.Group(), b = blade(own, steel); arm.rotation.z = i * TURN / 3; b.position.set(.02, .155, 0); b.rotation.z = .489; b.scale.setScalar(.92); arm.add(b); wheel.add(arm); }
  const eye = new T.Mesh(own.keep(new T.TorusGeometry(.061, .020, 6, 18)), steel); wheel.add(eye);
  const spin = (t: number) => calm ? .35 : -t * 33.2, wind = gather(21, cast, .75, VIOLET, VIOLET_LIGHT, calm), p = new T.Vector3(), q = new T.Vector3(), leaned = Math.cos(.28);
  const parts: Part[] = [t => { const grown = ease((t - .04) / .10); star.visible = grown > .01 && t < hit; if (!star.visible) return; shot.at(t, star.position); star.scale.setScalar(grown); wheel.rotation.z = spin(t); }, painter(stage, (t, brush) => {
    wind(t, hold(t, p), brush);
    // A dark lane with a bright seam and two threads that wind around it.
    const rest = 1 - Math.max(0, t - hit) / .09, now = Math.min(t, hit), tail = Math.max(cast, t - .17);
    if (!calm && t > cast && rest > 0 && tail < now) for (let layer = 0; layer < 4; layer++) brush.band(30, (row, k, i) => {
      const w = layer < 2 ? 0 : .15 * Math.sin(Math.PI * Math.min(1, k * 1.5)) * Math.sin(k * 13 + t * 45 + (layer - 2) * Math.PI);
      shot.at(now - (now - tail) * k, row.p); row.p.add(W(0, w, .02 * layer, q)); row.wide = [.24, .13, .020, .020][layer] * (1 - k) ** .75 * Math.min(1, Math.sqrt(i / 4)); row.cover = (1 - k) ** 1.1 * rest;
    }, [VIOLET, SHADOW, VIOLET_LIGHT, VIOLET_LIGHT][layer], layer ? .95 : .8, layer ? .5 : .85);
    const grown = ease((t - .04) / .10);
    if (grown > .01 && t < hit) {
      shot.at(t, p); brush.spot(p, .56 * grown, VIOLET, .5); brush.spot(p, .30 * grown, SHADOW, .7);
      // Light the points draw into the air.
      if (!calm) for (let i = 0; i < 3; i++) { const head = spin(t) + i * TURN / 3 + 1.658, r = .37 * grown; brush.band(14, (row, k) => { const a = head + 1.75 * k; row.p.copy(p).add(W(Math.cos(a) * r * leaned, Math.sin(a) * r, .03, q)); row.wide = .045 * grown * (1 - k) + .002; row.cover = 1 - k; }, i ? VIOLET : VIOLET_LIGHT, .95, .6); }
    }
    // A cross of two cuts, one just after the other.
    for (const i of [0, 1]) { const u = (t - hit - .035 * i) / .26; if (u >= 0 && u < 1) cut(brush, p.copy(shot.to).add(W(0, 0, .15 + .05 * i, q)).clone(), i ? -46 : 38, .85 * (calm ? 1 : ease(u * 2.2)), i ? -.10 : .10, .085 * (1 - .75 * u), VIOLET, VIOLET_LIGHT, (1 - u) ** .8); }
  })];
  parts.push(smoke(stage, { t: .02, at: hold(.05, p).clone(), color: SHADOW_MID, count: 6, size: .22, out: .16, up: .10, life: .35, opacity: .6, seed: 121 }), smoke(stage, { t: cast, at: shot.from, color: SHADOW_MID, count: 9, size: .26, out: .30, up: .08, life: .4, opacity: .7, seed: 122 }), flash(stage, cast, shot.from, VIOLET, .9));
  parts.push(flash(stage, hit, shot.to, VIOLET, 1.4, .18), smoke(stage, { t: hit, at: shot.to, color: SHADOW, count: 12, size: .34, out: .40, up: .15, life: .5, tall: .3, opacity: .75, seed: 123 }), bits(stage, { t: hit, at: shot.to, count: 28, speed: 2.6, up: .4, life: .4, size: .028, along: W(1.3, .1), look: glow(own, VIOLET_LIGHT), long: 5, seed: 124 }));
  return parts;
}

/** Sichelrutsch: a bow of shadow like a sickle cuts along the floor in front of the foot and leaves a burning seam. */
export function shadowSlide(stage: Stage): Part[] {
  const { own, scene, calm } = stage, { cast: go, end: stop } = scene, fade = .14, feet = (["R", "L"] as const).map(side => wayOf(stage, foot(stage.figure, side), 0, stop)), p = new T.Vector3(), q = new T.Vector3();
  // The bow runs in front of the foot that leads.
  const lead = (t: number) => Math.max(...feet.map(way => way(t, p).z)), start = -.15, far = (t: number) => Math.max(0, lead(Math.min(t, stop)) - start), speed = far(stop) / (stop - go), tongues = dice(131, 18, 4);
  const parts: Part[] = [painter(stage, (t, brush) => {
    const on = smooth(t, go - .03, go + .05), late = Math.max(0, t - go), way = far(t), rest = t < stop ? 1 : 1 - (t - stop) / fade;
    // The seam in the floor, burning out from where it began.
    if (way > .05 && t > go - .03 && t < stop + .7) for (let layer = 0; layer < 3; layer++) brush.band(26, (row, k) => { W(start + way * k, .012 + .004 * layer, .02 * Math.sin(k * 31), row.p); row.wide = [.17, .085, .024][layer] * Math.min(1, Math.min(k, 1 - k) * 9 + .1); row.cover = 1 - smooth(late - k * way / speed, .18, .62); }, [VIOLET, SHADOW, VIOLET_LIGHT][layer], [.75, .95, .95][layer] * on, layer === 1 ? .25 : .7, UP);
    // Tongues of shadow lick out of it where the foot has passed.
    if (!calm) tongues.forEach(([where, life, high, wide], i) => {
      const d = (i + .3 + .5 * where) * way / 16, u = (late - d / speed) / (.26 + .18 * life); if (d > way || u <= 0 || u >= 1) return;
      const tall = (.22 + .34 * high) * Math.sin(Math.PI * Math.min(1, u * 1.15));
      brush.band(7, (row, k) => { W(start + d - .30 * k * k * (1 - .4 * u) + .03 * Math.sin(t * 26 + i + k * 5) * k, .01 + tall * k, (wide - .5) * .22, row.p); row.wide = .062 * (1 - k) ** .8 + .002; row.cover = 1 - k * k; }, [VIOLET_LIGHT, VIOLET, SHADOW][i % 3], .9 * (1 - u * u), .5);
    });
    if (rest <= 0 || t < go - .03) return;
    // The bow: thick at the floor, its point curling back over the leg.
    const r = .62, at = lead(Math.min(t, stop)) + .04;
    for (let layer = 0; layer < 3; layer++) brush.band(22, (row, k) => {
      const a = lerp(-.62, 1.95, k), flick = calm ? 0 : .02 * Math.sin(k * 14 - t * 70 + layer), wide = r * [.34, .21, .05][layer] * Math.sin(Math.PI * clamp(k * .93 + .05, 0, 1)) ** .8 + .001, out = layer === 2 ? wide * 3.2 : 0;
      W(at + Math.cos(a) * (r + out) - r * .62, Math.max(.01, .02 + r * .52 + Math.sin(a) * (r * .92 + out) + flick), .12 + .02 * layer, row.p); row.wide = wide; row.cover = Math.min(1, k * 7 + .3) * (1 - .55 * k * k);
    }, [VIOLET, SHADOW, VIOLET_LIGHT][layer], on * rest * (layer ? .95 : .85), layer ? .3 : .8);
  })];
  parts.push(smoke(stage, { t: go - .03, at: W(-.2, .08), color: DUST, count: 12, size: .30, out: .42, up: .16, life: .55, opacity: .75, seed: 132 }));
  for (let i = 0; i < 6; i++) { const d = .2 + (far(stop) - .3) * i / 5, t = go + d / speed; const here = moved(stage, (g, f) => { g.visible = f.far > start + d - .1; }); parts.push(smoke(here, { t, at: W(start + d, .10, -.05), color: i % 2 ? SHADOW : SHADOW_MID, count: 4, size: .30, out: .16, up: .10, life: .45, opacity: .6, seed: 133 + i }), bits(here, { t, at: W(start + d, .04, .1), count: 7, speed: 1, up: 1.5, life: .3, size: .022, along: W(-1.2, 0), look: glow(own, VIOLET_LIGHT), long: 5, seed: 140 + i })); }
  if (scene.foe) parts.push(flash(stage, scene.hit, W(scene.foe.at - .2, .30, .1, q).clone(), VIOLET, 1.1, .16));
  return parts;
}

/** Schattenschritt: sinks into its own shadow, the shadow runs along the floor under the opponent, and the figure comes up behind. */
export function shadowStep(stage: Stage): Part[] {
  const { own, scene, calm } = stage, away = scene.cast, back = scene.hidden![1], z = scene.way!(back + .05)[0], hit = scene.hit, over = hit + .08, { fight } = stage, p = new T.Vector3(), q = new T.Vector3(), tongues = dice(151, 7, 1);
  // The dark place in the floor: a whirl with a bright rim, flames of shadow around it.
  const pool = (brush: Brush, x: number, t: number, open: number, shut: number, hot: number) => {
    if (t < 0 || shut <= 0) return;
    const r = .62 * Math.max(.01, open * (1 + (calm || t >= hot ? 0 : .05 * Math.sin(t * 40)))), turn = calm ? 0 : t * 9, on = (a: number, k: number, y: number, out: T.Vector3) => W(x + Math.cos(a) * r * k, y, -Math.sin(a) * r * k, out), flat = (y: number, k: number, inner: number, color: number, cover: number, soft: number) => brush.ring(W(x, y, 0, p), W(r * k, 0), W(0, 0, r * k), inner, color, cover, soft);
    flat(.018, 1, 0, SHADOW, .97 * shut, .12);
    for (const layer of [0, 1]) {
      for (let arm = 0; arm < 5; arm++) brush.band(14, (row, k) => { on(arm / 5 * TURN + k * 3.4 - turn, .11 + .69 * k, .021 + .002 * layer, row.p); row.wide = (layer ? .013 : .034) * open; }, layer ? VIOLET_LIGHT : VIOLET, shut * (layer ? .95 : .6), .5, UP);
      flat(.022 + .002 * layer, layer ? .85 : .90, layer ? .95 : .86, layer ? VIOLET_LIGHT : VIOLET, shut * (layer ? .95 : .6), .5);
    }
    if (t > hot + .06) return;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TURN + (calm ? 0 : t * 1.6), tall = (.14 + .30 * smooth(t, 0, hot) * (.6 + .4 * Math.sin(i * 2.4 + (calm ? 0 : t * 31)))) * open;
      for (const layer of [0, 1]) brush.band(4, (row, k) => { on(a, .76, .02, row.p); row.p.add(W(Math.cos(a) * .3, 1, -Math.sin(a) * .3, q).multiplyScalar(tall * k * (layer ? 1 : 1.12))); row.wide = (layer ? .055 : .075) * (1 - k); row.cover = 1 - .4 * k; }, layer ? SHADOW_MID : VIOLET, shut * (layer ? .95 : .7), layer ? .1 : .6);
    }
  };
  const strike = wayOf(stage, hand(stage.figure, "R"), back, over), blow = strike(hit, new T.Vector3()).clone().add(W(0, .02, .15));
  // In a fight it comes out where the rules put it, as far away as the opponent stands.
  const there = moved(stage, (g, f) => { g.position.z = f.far - z; });
  const parts: Part[] = [painter(stage, (t, brush) => {
    const to = fight?.on ? fight.far : z; if (fight?.on && t >= hit && t < over) strike(hit, blow).add(W(0, .02, .15, q));
    pool(brush, 0, t, calm ? 1 : ease(t / .12), 1 - smooth(t, .30, .48), .18);
    // The shadow runs along the floor; its lane stays a moment, so one sees where it went.
    const run = calm ? 1 : smooth(t, away - .06, back - .02), lane = smooth(t, away - .06, away) * (1 - smooth(t, .44, .72));
    for (let layer = 0; layer < 3; layer++) brush.band(30, (row, k) => { W(to * run * k, .014 + .003 * layer, calm ? 0 : .05 * Math.sin(k * to * 5 - t * 32 + layer * .7) * Math.sin(Math.PI * k), row.p); row.wide = [.30, .20, .030][layer] * (.45 + .55 * k); row.cover = clamp(k * 1.4 + .15 + run - smooth(t, .34, .60) * 1.3, 0, 1); }, [VIOLET, SHADOW, VIOLET_LIGHT][layer], lane * (layer ? .95 : .7), layer === 1 ? .2 : .7, UP);
    // Its head: a hump with tongues that lean back.
    if (!calm && run > 0 && run < 1) tongues.forEach(([side], i) => { const x = to * run - .10 * i, tall = (.52 - .05 * i) * (.8 + .2 * Math.sin(t * 60 + i * 2)); brush.band(7, (row, k) => { W(x - .45 * k * k, .01 + tall * k, (side - .5) * .25, row.p); row.wide = .11 * (1 - k) ** .8 + .002; row.cover = 1 - .6 * k; }, i % 2 ? VIOLET : SHADOW, .95, .35); });
    const up = t - back + .04; pool(brush, to, up, calm ? 1 : ease(up / .07), 1 - smooth(t, .50, .72), .12);
    const u = (t - hit) / .22; if (u >= 0 && u < 1) cut(brush, blow, 62, .72 * (calm ? 1 : ease(u * 2.5)), -.22, .10 * (1 - .75 * u), VIOLET, VIOLET_LIGHT, (1 - u) ** .8);
  }), trail(stage, strike, hit - .05, over, .16, [VIOLET, VIOLET_LIGHT], .09)];
  const spark = glow(own, VIOLET_LIGHT);
  parts.push(smoke(stage, { t: .12, at: W(0, .25), color: SHADOW, count: 16, size: .46, out: .45, up: .55, life: .5, tall: .3, opacity: .8, seed: 152 }), bits(stage, { t: .15, at: W(0, .15), count: 20, speed: 1.2, up: 2, life: .4, size: .024, look: spark, long: 5, seed: 153 }));
  parts.push(shock(there, back - .01, z, 1, VIOLET, .30), smoke(there, { t: back - .02, at: W(z, .45), color: SHADOW, count: 18, size: .50, out: .50, up: .60, life: .55, tall: .8, opacity: .8, seed: 154 }), bits(there, { t: back - .01, at: W(z, .2), count: 22, speed: 1.4, up: 3, life: .45, size: .026, look: spark, long: 5, seed: 155 }));
  parts.push(flash(stage, hit, blow, VIOLET, 1.1, .16));
  return parts;
}

import * as T from "three";
import { FLAME, BEHIND, SMOKE, blaze, embers, joint, puffs, scorch, tape, type Puff } from "./fireEffects";
import { randomFrom } from "./impactEffects";
import { EMBER, HOT, burst, course, ease, glow, read, ring, spotOf, starShape, trail, type Read } from "./miliEffects";
import { flash, shock, smoke, type Part, type Stage } from "./specialParts";

/**
 * Effects of two special attacks of the Flammenteufel, Flammenhaken and Sternschnuppe. Moments and ways come from
 * specialScene.ts in the pilot's preview and from miliFight.ts in a match; like everything here they are functions of the
 * timeline position, and `calm` keeps the fire and drops flashes and sparks.
 */
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), FORWARD = V(0, 0, 1), HIGH = V(0, 1, 0);
const HIPS = ["Hips", "pelvis"];
/** Whoever is blown away drags the fire along. */
function dragged(stage: Stage, from: number, to: number, seed: number): Part[] {
  if (!stage.foe) return [];
  const body = tape(stage.sample, { hips: joint(stage.foe, HIPS, .08) }, from, to, 30) as unknown as Read;
  return [puffs(stage, trail(body, "hips", from + .02, to, { n: 50, size: .15, life: .30, spread: .10, carry: .08, rise: .14, seed }), BEHIND)];
}

/** Flammenhaken: fire bursts out of the ground as she jumps, her heel draws a wheel of flames up and over, and it hangs in the air for a moment. */
export function fireHook(stage: Stage): Part[] {
  const { scene, calm } = stage, { cast: lift, hit, end, lands } = scene, at = read(stage, lands! + .1), foot = spotOf(at, "footL", lift).setY(.05), random = randomFrom(401);
  const blow = spotOf(at, "footR", hit + .035), over = end + .02, chin = stage.scene.foe ? V(0, 1.55, stage.scene.foe.at - .16) : blow;
  // The jet that throws her up, a little behind the kicking heel.
  const jet: Puff[] = Array.from({ length: 44 }, () => ({ t: lift - .04 + .11 * random(), life: .22 + .16 * random(), at: foot.clone().add(V((random() - .5) * .26, .05 * random(), .10 + (random() - .5) * .26)), v: V((random() - .5) * .7, 4.2 + 4.2 * random(), .5 + (random() - .5) * .6), size: .12 + .07 * random(), rise: .2, heat: 1, long: 2.2, grow: 1.2 }));
  const parts: Part[] = [
    puffs(stage, [...trail(at, "footR", .05, over, { n: 200, size: .125, life: .46, spread: .025, carry: .05, rise: .05, heat: .92, grow: 1, seed: 402 }), ...jet, ...trail(at, "hips", over - .06, lands! - .02, { n: 30, size: .11, life: .24, spread: .10, carry: -.04, heat: .8, seed: 403 })], BEHIND),
    // The hot edge of the wheel, close behind the heel, and a second one from the other foot.
    puffs(stage, [...trail(at, "footR", .06, over - .02, { n: 110, size: .085, life: .24, spread: .012, carry: .10, heat: 1.25, long: 1.9, seed: 404 }), ...trail(at, "footL", lift + .02, over, { n: 50, size: .07, life: .2, spread: .015, carry: .08, heat: .95, seed: 405 }), ...ring(lift - .02, foot, { n: 30, speed: 2.1, size: .13, life: .42, seed: 406 })], FLAME),
    scorch(stage, lift - .02, foot.x, foot.z, .40, .9), shock(stage, lift, foot.z, .95, HOT, .3),
    smoke(stage, { t: lift, at: foot.clone().setY(.08), color: 0xb9a488, count: 12, size: .28, out: .5, up: .15, life: .6, opacity: .55, seed: 407 }),
    embers(stage, { t: lift, at: foot, count: 34, speed: 1.3, up: 3.2, life: .7, seed: 408 }), embers(stage, { t: hit + .03, at: blow, count: 46, speed: 2.1, up: 2.6, life: .7, seed: 409 }),
    ...dragged(stage, hit + .04, hit + .62, 410)
  ];
  if (stage.foe) parts.push(puffs(stage, burst(hit, chin, { n: 30, speed: 4, size: .13, life: .26, wide: .8, along: HIGH, over: .02, seed: 411 }), BEHIND), flash(stage, hit, chin, 0xfff0c8, 1.3, .16));
  parts.push(blaze(stage, EMBER, (t, out) => { at("footR", Math.min(t, over), out); return course([[.02, 0], [lift, 1.5], [hit + .05, 1.9], [over, .9], [over + .3, 0]], t) * (calm ? .8 : 1); }));
  // Where her feet come down again a little fire runs out.
  const down = spotOf(at, "footL", lands! + .05).setY(.05); parts.push(puffs(stage, ring(lands!, down, { n: 20, speed: 1.3, size: .10, life: .34, r: .1, seed: 412 }), FLAME));
  return parts;
}

/** Objects that lie behind the figure for the camera; a match mirrors them with her side (miliFight.ts). */
export const BEHIND_HER = "Dahinter";
/** The fall the numbers of the flames below are made for (s); a longer one gets as many more. */
const FALL = .19;
/** Sternschnuppe on its way down: rolled up she is a ball of fire with a long tail, then she opens into a star. */
export function starFall(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { hit, lands } = scene, end = lands!, more = Math.max(1, end / FALL), many = (n: number) => Math.round(n * more), at = read(stage, end + .12), random = randomFrom(421), opens = hit, parts: Part[] = [];
  const [z0, y0] = scene.way!(0), [z1, y1] = scene.way!(.04), fall = V(0, (y1 - y0) / .04, (z1 - z0) / .04), back = fall.clone().normalize().negate();
  // The tail reaches back to where she came from; it leaves the body against its flight.
  const tail: Puff[] = Array.from({ length: many(150) }, (_, i) => { const t = -.06 + (end + .05) * i / many(150), p = at("hips", Math.max(0, t), V()).clone(); if (t < 0) p.addScaledVector(fall, t); return { t, life: .16 + .16 * random(), at: p.add(V((random() - .5) * .34, (random() - .5) * .34, (random() - .5) * .34)), v: back.clone().multiplyScalar(1.2 + 1.8 * random()), size: .22 + .13 * random(), rise: .05, heat: .9, long: 1.9, grow: .9 }; });
  const ball: Puff[] = Array.from({ length: 60 }, (_, i) => ({ t: -.04 + (opens + .06) * i / 60, life: .10 + .05 * random(), at: V((random() - .5) * .3, (random() - .5) * .3, (random() - .5) * .3), v: V(0, .5, 0), size: .24 + .08 * random(), heat: 1.05, long: 1.1, grow: 1, on: (t: number, out: T.Vector3) => at("hips", t, out) }));
  parts.push(puffs(stage, [...tail, ...ball], BEHIND));
  // Five points: hands, feet and head each draw a flame of their own as she opens.
  parts.push(puffs(stage, (["palmL", "palmR", "footL", "footR", "head"] as const).flatMap((name, i) => trail(at, name, opens - .03, end, { n: many(name === "footL" ? 90 : 60), size: name === "footL" ? .13 : .08, life: .15, spread: .02, carry: .05, heat: 1.1, long: 1.8, grow: .9, seed: 422 + i })), FLAME));
  // The star itself: a flat light behind her that flares up as she opens and stays with her until the ground.
  const behind = new T.Group(); behind.name = BEHIND_HER; object.add(behind);
  const shape = own.keep(starShape()), looks = [glow(own, 0xffa02e, .8), glow(own, 0xfff0b8, .9)], stars = looks.map(look => { const m = new T.Mesh(shape, look); m.rotation.y = -Math.PI / 2; m.renderOrder = -1; behind.add(m); return m; });
  parts.push(t => {
    const open = calm ? Number(t >= opens) : ease((t - opens + .02) / .07), gone = (t - end) / .16;
    stars.forEach((m, i) => {
      m.visible = t >= opens - .02 && gone < 1; if (!m.visible) return;
      at("hips", Math.min(t, end), m.position); m.position.x += .42; m.position.y += .04; m.rotation.x = calm ? 0 : t * 2.2;
      m.scale.set(1, 1, .02).multiplyScalar(Math.max(.001, open) * (i ? .62 : 1.02) * (1 + .5 * Math.max(0, gone))); looks[i].opacity = (i ? .9 : .7) * (1 - Math.max(0, gone)) ** 1.5;
    });
  });
  return parts;
}
/** Where the Sternschnuppe strikes the ground: a low ring, five tongues to all sides, a glowing mark. */
export function starLanding(stage: Stage, end: number, spot: T.Vector3): Part[] {
  const random = randomFrom(427), tongues: Puff[] = [];
  for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + k * Math.PI * .4, d = V(Math.cos(a), 0, Math.sin(a)); for (let i = 0; i < 22; i++) { const u = i / 22; tongues.push({ t: end + .10 * u + .02 * random(), life: .20 + .14 * random(), at: spot.clone().addScaledVector(d, .2 + .9 * u), v: d.clone().multiplyScalar(1.1).setY(1.9 * (1 - u) + 1.1 * random()), size: (.15 - .07 * u) * (.8 + .5 * random()), rise: .14, heat: 1.05, long: 1.7, grow: 1.2 }); } }
  const pillar: Puff[] = Array.from({ length: 26 }, () => ({ t: end + .04 * random(), life: .22 + .16 * random(), at: spot.clone().add(V((random() - .5) * .4, .05, (random() - .5) * .4)), v: V((random() - .5) * 1.1, 2.2 + 3 * random(), (random() - .5) * 1.1), size: .15 + .08 * random(), rise: .2, heat: 1.05, long: 1.7, grow: 1.2 }));
  return [puffs(stage, pillar, BEHIND), puffs(stage, [...tongues, ...ring(end, spot, { n: 34, speed: 2.4, size: .14, life: .44, seed: 431 })], FLAME), scorch(stage, end, spot.x, spot.z, .62, 1.1), shock(stage, end, spot.z, 1.3, HOT, .34),
    puffs(stage, burst(end + .12, spot.clone().setY(.3), { n: 12, speed: 1, size: .26, life: .8, wide: 1, along: HIGH, rise: .5, grow: 2, over: .2, seed: 432 }), SMOKE),
    embers(stage, { t: end, at: spot.clone().setY(.1), count: 70, speed: 2.2, up: 3.2, life: .8, seed: 433 }), flash(stage, end, spot.clone().setY(.3), 0xfff0c8, 2, .18)];
}
/** Sternschnuppe from the fall to the ground, as the preview shows it. */
export function fireStar(stage: Stage): Part[] {
  const { scene } = stage, { hit, lands } = scene, end = lands!, at = read(stage, end + .12), parts = [...starFall(stage), ...starLanding(stage, end, spotOf(at, "hips", end).setY(.05))];
  if (stage.foe) { const chest = V(0, 1.2, scene.foe!.at - .2); parts.push(puffs(stage, burst(hit, chest, { n: 26, speed: 3.2, size: .12, life: .24, wide: .9, along: FORWARD, over: .02, seed: 434 }), FLAME), embers(stage, { t: hit, at: chest, count: 34, speed: 2, up: .8, along: V(0, 0, 1.6), life: .55, seed: 435 }), flash(stage, hit, chest, 0xfff0c8, 1.1, .14)); }
  parts.push(blaze(stage, EMBER, (t, out) => { at("hips", Math.min(t, end), out); if (t > end) out.setY(.5); return course([[-.1, .9], [hit, 1.3], [end, 2.1], [end + .5, 0]], t); }));
  return parts;
}

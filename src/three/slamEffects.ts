import * as T from "three";
import { find } from "./fatality";
import { crater, ease } from "./impactEffects";
import { GOLD, GOLD_LIGHT, GOLD_WARM, SHADOW, SHADOW_MID, UP, VIOLET, VIOLET_LIGHT, bits, blade, clamp, darkSteel, flash, glow, hand, lerp, shock, smoke, smooth, wayOf, type Part, type Stage } from "./specialParts";
import { W, dice, painter, trail } from "./specialEffectsBase";

/**
 * Effects of the slams, the specials that come down on the opponent from the air (air, down and Spezial), as Unity draws
 * them (KombatGame.SpecialsDraw.cs). Meteorschlag of the Flammenteufel: miliFight.ts.
 */

/** Meteorhammer: gold pours off both fists and the turning body, then light bursts out of the broken ground. */
export function goldHammer(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { hit } = scene, z = .42, ground = W(z, .05), hips = wayOf(stage, find(stage.figure, "Hips", "pelvis"), 0, hit);
  const [right, left] = (["R", "L"] as const).map(side => wayOf(stage, hand(stage.figure, side), 0, hit)), p = new T.Vector3(), q = new T.Vector3();
  const fists = (t: number, out: T.Vector3) => right(t, out).add(left(t, q)).multiplyScalar(.5), beams = dice(161, 9, 3), foot = new T.Vector3(), along = new T.Vector3();
  const hole = crater({ t: hit, x: 0, z, size: .46, bare: Boolean(stage.fight) }, 5, calm); object.add(hole.object); own.keep(hole);
  const parts: Part[] = [trail(stage, hips, 0, hit, .30, [GOLD, GOLD_WARM], .13), trail(stage, fists, 0, hit, .34, [GOLD_WARM, GOLD_LIGHT], .16), t => hole.update(t), painter(stage, (t, brush) => {
    if (t < hit) {
      const full = smooth(t, 0, hit * .8); fists(t, p); brush.spot(p, .5 * (.5 + .9 * full), GOLD, .75 * full); brush.spot(p.add(W(0, 0, .05, foot)), .22 * full, GOLD_LIGHT, .9 * full);
      return;
    }
    // Beams of light stand out of the cracks for a moment.
    beams.forEach(([life, high, near], i) => {
      const u = (t - hit - .02 * (i % 3)) / (.34 + .16 * life); if (u < 0 || u >= 1) return;
      const lean = (i - 4) / 4, tall = (.7 + .7 * high) * (calm ? .8 : ease(u * 3)) * (1 - .45 * lean * lean); W(lean * .55, 1, 0, along).normalize(); W(z + lean * .42, 0, .06 - .1 * near, foot).addScaledVector(along, tall / 2);
      brush.splinter(foot, along, tall / 2, .055 * (1 - u), i % 2 ? GOLD_WARM : GOLD_LIGHT, 1 - u * u);
    });
  })];
  parts.push(flash(stage, hit, ground.clone().setY(.4), GOLD, 2.8, .22), shock(stage, hit, z, 2.3, GOLD, .42), shock(stage, hit + .07, z, 1.5, GOLD_WARM, .4));
  parts.push(bits(stage, { t: hit, at: ground.clone().setY(.15), count: 60, speed: 3, up: 3.4, life: .7, size: .034, look: glow(own, GOLD_LIGHT), long: 5, seed: 162 }));
  return parts;
}

/**
 * Sichelmond: a sickle as big as the figure turns over with it and bites into the ground; from there blades of shadow break
 * out one after the other to both sides, as far as the second blow of the rules reaches (`scene.reach`, at `blows[1]`).
 */
export function shadowMoon(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { hit, end } = scene, z = scene.way!(hit)[0] + .35, reach = scene.reach!, wave = scene.blows![1], hips = wayOf(stage, find(stage.figure, "Hips", "pelvis"), 0, hit), steel = darkSteel(own);
  const plane = new T.Group(); plane.rotation.y = -Math.PI / 2; object.add(plane);
  const sickle = () => { const b = blade(own, steel); b.visible = false; plane.add(b); return b; }, RADIUS = .215, R = 1.02;
  const moon = sickle(), at = new T.Vector3(), low = W(z, R * .72), p = new T.Vector3(), q = new T.Vector3();
  const angle = (t: number) => lerp(195, -48, calm ? 1 : clamp(t / hit, 0, 1) ** 1.25), sunk = (t: number) => 1 - smooth(t, hit + .10, hit + .32), grown = (t: number) => (.35 + .65 * ease(t / .14)) * sunk(t);
  /** Belly up and behind at first, over the head, then down in front with the fists. */
  const middle = (t: number, out: T.Vector3) => { if (t >= hit) return out.copy(low); hips(t, out).y += .22; return out.setX(0).lerp(low, smooth(t, hit - .10, hit)); };
  const N = 5, rolls = dice(171, N, 3), late = hit + .03, run = end - hit - .10, sides = [1, -1] as const, back = (t: number) => smooth(t, end + .02, end + .24);
  const claws = sides.flatMap(side => rolls.map(([high, near, lean], i) => {
    const d = reach * (.26 + .70 * i / (N - 1)), tall = (.42 + .38 * i / (N - 1)) * (.92 + .16 * high), body = sickle(); body.scale.setScalar(tall * 1.08 / RADIUS); body.scale.z = 2.6;
    // More than half in the ground, so one horn stands out of it like a claw that leans outwards.
    body.rotation.set(0, side > 0 ? 0 : Math.PI, 0); body.rotateZ((228 + 12 * (lean - .5)) * Math.PI / 180); body.position.set(z + side * (d + tall * 1.08 * .42), 0, .05 - .16 * (near - .5));
    return { body, side, i, d, tall, from: late + run * (d / reach) * .92 };
  }));
  const parts: Part[] = [t => {
    const g = grown(t); moon.visible = t >= 0 && g > .02; if (moon.visible) { middle(t, at); moon.position.set(at.z, at.y, -.16); moon.rotation.z = angle(t) * Math.PI / 180; moon.scale.set(R / RADIUS * g, R / RADIUS * g, R / RADIUS * .7 * g); }
    for (const c of claws) {
      const age = t - c.from, up = (calm ? 1 : Math.min(1.12, 1.2 * ease(age / .09)) - .12 * smooth(age, .09, .16)) * (1 - back(t));
      c.body.visible = age > 0 && up > .01; if (c.body.visible) c.body.position.y = c.tall * (up - 1) - .02;
    }
  }, painter(stage, (t, brush) => {
    const g = grown(t);
    if (t >= 0 && g > .02) {
      middle(t, at); brush.spot(p.copy(at).add(W(0, 0, -.4, q)), 1.45 * R * g, VIOLET, .55);
      // Light its edge draws through the air: from the front tip back along the circle, as far as it has turned.
      const sweep = Math.min(2.6, clamp(t / hit, 0, 1) ** 1.25 * 4.2), head = (angle(t) + 35) * Math.PI / 180;
      if (!calm) for (let layer = 0; layer < 3; layer++) brush.band(40, (row, k, i) => {
        const a = head + sweep * k, r = R * g * [.97, .86, 1.04][layer]; row.p.copy(at).add(W(Math.cos(a) * r, Math.sin(a) * r, .05 + .02 * layer, q)); row.wide = R * [.24, .15, .03][layer] * (1 - k) ** .7 * Math.min(1, i / 4) + .001; row.cover = (1 - k) ** 1.2;
      }, [VIOLET, SHADOW, VIOLET_LIGHT][layer], layer === 1 ? .8 : .9, layer ? .45 : .8);
    }
    const rest = 1 - back(t), front = reach * clamp((t - late) / run, 0, 1); if (t <= late || rest <= 0) return;
    // The seams it runs along, and the glow around every claw.
    for (const side of sides) for (let layer = 0; layer < 3; layer++) brush.band(14, (row, k) => { W(z + side * front * k, .012 + .004 * layer, .03 * Math.sin(k * 23), row.p); row.wide = [.20, .10, .028][layer] * Math.min(1, (1 - k) * 6 + .15); }, [VIOLET, SHADOW, VIOLET_LIGHT][layer], rest * (layer ? .95 : .8), layer === 1 ? .25 : .7, UP);
    for (const c of claws) if (t > c.from) brush.spot(W(z + c.side * c.d, c.tall * .45, -.25, p), .9 * c.tall, VIOLET, .6 * rest * Math.min(1, (t - c.from) / .06));
  })];
  const ground = W(z, .06), spark = glow(own, VIOLET_LIGHT);
  parts.push(smoke(stage, { t: 0, at: W(0, scene.way!(0)[1] + .9), color: SHADOW_MID, count: 10, size: .34, out: .36, up: .10, life: .45, tall: .5, opacity: .7, seed: 172 }), flash(stage, hit, ground.clone().setY(.36), VIOLET, 2.3, .2), shock(stage, hit, z, 1.9, VIOLET, .38));
  parts.push(smoke(stage, { t: hit, at: ground, color: SHADOW, count: 14, size: .42, out: .60, up: .22, life: .7, opacity: .8, seed: 173 }), bits(stage, { t: hit, at: ground, count: 36, speed: 2.4, up: 2.8, life: .5, size: .030, look: spark, long: 5, seed: 174 }));
  // Sparks where the claws break out, all of one side in one go.
  for (const side of sides) parts.push(bits(stage, { t: claws[0].from, late: i => claws[i % N].from - claws[0].from, at: i => W(z + side * claws[i % N].d, .05, .1), count: 8 * N, speed: 1.1, up: 2.4, life: .35, size: .024, along: W(side * 1.2, 0), look: spark, long: 5, seed: 176 + side }));
  for (const c of claws) if (c.i % 2 === 0) parts.push(smoke(stage, { t: c.from, at: W(z + c.side * c.d, .08), color: c.i % 4 ? SHADOW_MID : SHADOW, count: 4, size: .30, out: .22, up: .16, life: .45, opacity: .7, seed: 180 + c.i + c.side }));
  return parts;
}

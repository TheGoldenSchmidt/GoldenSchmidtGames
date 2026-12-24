import * as T from "three";
import { burnAway } from "./burnAway";
import { flash, shock, type Part, type Stage } from "./specialParts";
import { BEHIND, CLOUD, FLAME, SMOKE, blaze, embers, joint, palm, puffs, scorch, tape, type Puff } from "./fireEffects";
import { owner, randomFrom, type Effect } from "./impactEffects";
import { KISS_LOOK, burst, course, ring } from "./miliEffects";
import type { BurnSpec } from "./miliScene";
import { skeletonBody } from "./skeletonBody";

/**
 * The Hot Mili's fatality: a great cloud drifts over, a burning kiss flies after it, the cloud goes up, the loser burns
 * down to the bones, which look at themselves and fall apart. The clips carry both bodies (`kissStrike`, `kissVictim`),
 * the catalogue the moments (`pairs`). A function of the timeline position throughout.
 */
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), GONE = .46;
const LIMBS = [["neck", "head"], ["hips", "neck"], ["hips", "neck"], ["armL", "handL"], ["armR", "handR"], ["hips", "footL"], ["hips", "footR"]] as const;

/** `sample` poses both figures at a timeline position (s) and updates their world matrices; `height` is that of the loser. */
export function createFireKiss(parent: T.Object3D, attacker: T.Object3D, victim: T.Object3D, height: number, spec: BurnSpec, length: number, sample: (t: number) => void, calm: boolean): Effect {
  const own = owner(), object = new T.Group(); object.name = `Effekt ${spec.id}`; parent.add(object);
  const stage = { own, object, calm, sample, figure: attacker, foe: victim, scene: { cast: 0, hit: 0, end: 0, length, from: 0, to: 0 } } satisfies Stage;
  const [from, until] = spec.puff.map(ms => ms / 1000), sent = spec.kiss / 1000, lit = spec.ignite / 1000, bones = spec.bones / 1000, falls = spec.collapse / 1000, random = randomFrom(201), wob = (k: number) => (random() - .5) * 2 * k, parts: Part[] = [];
  const her = tape(sample, { palm: palm(attacker, "R"), hips: joint(attacker, ["Hips"]) }, 0, lit, 40), s = (n: string) => n.toLowerCase();
  const it = tape(sample, { head: joint(victim, ["Head"], .10), neck: joint(victim, ["Neck", "neck_01"]), hips: joint(victim, ["Hips", "pelvis"]), ...Object.fromEntries((["L", "R"] as const).flatMap(k => [[`arm${k}`, joint(victim, [`UpperArm${k}`, `upperarm_${s(k)}`])], [`hand${k}`, joint(victim, [`Hand${k}`, `hand_${s(k)}`])], [`foot${k}`, joint(victim, [`Foot${k}`, `foot_${s(k)}`])]])) } as Record<"head" | "neck" | "hips" | "armL" | "armR" | "handL" | "handR" | "footL" | "footR", (out: T.Vector3) => void>, from, falls, 40);
  const stand = it("hips", lit, V()).clone().setY(0), fire: Puff[] = [], back: Puff[] = [], gas: Puff[] = [], kissed: Puff[] = [], soot: Puff[] = [], touch = V(0, 1.34, stand.z * .5);

  // The cloud: a burst with every shake, wide and thick around the loser when it has arrived.
  for (let i = 0; i < 104; i++) {
    const t = from + (until - from) * i / 104, far = random() ** .6, life = .95 + .75 * random(), seat = her("hips", t, V()).add(V(wob(.05), .02 + wob(.04), .19)).clone(), rest = V(wob(.30 + .18 * far), .55 + 1.05 * random() + .1 * far, T.MathUtils.lerp(touch.z, stand.z + .42, far));
    const size = .19 + .13 * far * random() + .06, goes = lit + rest.distanceTo(touch) / 6.5; gas.push({ t, life, at: seat, v: rest.clone().sub(seat).multiplyScalar(2 / life), size, grow: 1.75, until: goes });
    // Every puff of it goes up in flames when the fire gets there.
    if (i % 5 < 4) fire.push({ t: goes, life: .36 + .24 * random(), at: rest, v: rest.clone().sub(touch).normalize().multiplyScalar(1.7).add(V(wob(.8), .9 + random(), wob(.8))), size: size * 1.35, rise: .35, heat: 1.05, grow: 1.6, long: 1.2 });
  }
  for (let i = 0; i < 40; i++) { const t = from + (until - from) * i / 40; gas.push({ t, life: .5, at: her("hips", t, V()).add(V(wob(.04), .02 + wob(.03), .17)).clone(), v: V(wob(.5), .2 + wob(.4), 2.2 + 1.2 * random()), size: .10, grow: 2 }); }
  parts.push(flash(stage, from, her("hips", from, V()).clone().add(V(0, 0, .22)), 0xb6e83a, .9, .16));

  // The kiss: a flame on the fingertips, then a heart of fire that sails into the cloud.
  const tip = her("palm", sent, V()).clone().add(V(0, .05, .08)), way = (t: number, out: T.Vector3) => { const u = T.MathUtils.clamp((t - sent) / (lit - sent), 0, 1); return out.copy(tip).lerp(touch, u).add(V(0, .10 * Math.sin(u * Math.PI) + (calm ? 0 : .03 * Math.sin(u * 14)), 0)); };
  for (let i = 0; i < 30; i++) { const t = sent - .42 + .42 * i / 30; kissed.push({ t, life: .24, at: her("palm", t, V()).add(V(wob(.012), .045, wob(.012))).clone(), v: V(wob(.1), .25, wob(.1)), size: .05 + .02 * i / 30, rise: .12, heat: 1.1, long: 1.7, grow: 1 }); }
  for (let i = 0; i < 64; i++) { const t = sent + (lit - sent) * (i + random()) / 64; kissed.push({ t, life: .26 + .12 * random(), at: way(t, V()).clone().add(V(wob(.05), wob(.05), wob(.04))), v: V(wob(.3), .35 + .3 * random(), -.5 * random()), size: .095, rise: .14, heat: 1.05, long: 1.6, grow: 1 }); }
  const shape = own.keep(heartShape()), look = own.keep(new T.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2038, emissiveIntensity: 1.5, roughness: .35 })), core = own.keep(new T.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false })), heart = new T.Group(), inner = new T.Mesh(shape, core);
  inner.scale.set(.55, .55, 1.2); heart.add(new T.Mesh(shape, look), inner); object.add(heart);
  parts.push(t => { heart.visible = t >= sent && t < lit; if (!heart.visible) return; const u = (t - sent) / (lit - sent); way(t, heart.position); heart.rotation.set(0, -Math.PI / 2 + (calm ? 0 : .5 * Math.sin(u * 9)), 0); heart.scale.setScalar((.06 + .075 * Math.min(1, u * 3)) * (calm ? 1 : 1 + .14 * Math.sin(t * 38))); });

  // The blast, then the body as a torch: flames shed from the limbs wherever they are.
  const heartOf = V(0, 1.05, stand.z);
  fire.push(...burst(lit + .06, heartOf, { n: 80, speed: 4.6, size: .32, life: .46, wide: 1, over: .1, from: .3, rise: .5, seed: 202 }), ...ring(lit + .06, V(0, .08, stand.z), { n: 54, speed: 4.2, size: .2, life: .55, r: .2, up: .5, seed: 203 }));
  const p = V(), q = V(), body = (t: number) => { const [a, b] = LIMBS[Math.floor(random() * LIMBS.length)]; return it(a, t, p).lerp(it(b, t, q), random()).clone(); };
  for (let i = 0; i < 380; i++) { const u = i / 380, t = lit + .08 + (bones + .12 - lit) * u, big = u < .75 ? 1 : 1 - (u - .75) * 2.4, near = i % 3 === 0; (near ? fire : back).push({ t, life: (near ? .26 : .42) + .22 * random(), at: body(t).add(V(wob(.09), wob(.06), wob(.09))), v: V(wob(.35), 1.1 + .8 * random(), wob(.35)), size: (near ? .06 + .05 * random() : .15 + .11 * random()) * big, rise: .42, heat: near ? .85 : .95, long: near ? 1.9 : 1.5, grow: near ? 1 : 1.25 }); }
  // Little flames that live on on the bones and in the heap.
  for (let i = 0; i < 46; i++) { const t = bones + .1 + (falls - bones) * i / 46; fire.push({ t, life: .3, at: body(t).add(V(wob(.03), 0, wob(.03))), v: V(0, .5, 0), size: .055 + .03 * random(), rise: .15, heat: .85, long: 1.7, grow: 1 }); }
  for (let i = 0; i < 70; i++) { const t = falls + .35 + (length - falls - .35) * i / 70, a = random() * 6.283, r = .30 * Math.sqrt(random()); fire.push({ t, life: .42, at: V(Math.cos(a) * r, .03, stand.z + Math.sin(a) * r), v: V(0, .5, 0), size: .06 + .05 * random(), rise: .16, heat: .82, long: 1.7, grow: 1 }); }
  for (let i = 0; i < 26; i++) { const t = lit + .22 + (bones - lit) * i / 26; soot.push({ t, life: 1.1 + .5 * random(), at: V(wob(.25), 1.5 + wob(.2), stand.z + wob(.25)), v: V(wob(.4), 1, wob(.4)), size: .26 + .12 * random(), rise: .5, grow: 2 }); }
  for (let i = 0; i < 22; i++) { const t = bones + (length - bones) * i / 22, low = t > falls + .25; soot.push({ t, life: 1.2, at: low ? V(wob(.2), .15, stand.z + wob(.2)) : it("head", Math.min(t, falls), V()).clone(), v: V(wob(.15), .5, wob(.15)), size: .09, rise: .5, grow: 2.4 }); }
  parts.push(scorch(stage, lit + .1, 0, stand.z, .85, 1.6), puffs(stage, gas, { ...CLOUD, opacity: .72 }), puffs(stage, soot, { ...SMOKE, push: -.6 }), puffs(stage, back, BEHIND), puffs(stage, fire, FLAME), puffs(stage, kissed, { ...KISS_LOOK, push: -.12 }));
  parts.push(embers(stage, { t: lit + .05, at: heartOf, count: 130, speed: 3.2, up: 2.6, life: 1.1, size: .017, seed: 204 }), embers(stage, { t: bones, at: heartOf, count: 40, speed: 1, up: 1.8, life: .9, seed: 205 }), embers(stage, { t: falls + .3, at: V(0, .1, stand.z), count: 36, speed: 1.1, up: 1.9, life: .7, seed: 206 }));
  parts.push(flash(stage, lit, touch, 0xfff0c8, 1.8, .16), flash(stage, lit + .07, heartOf, 0xffe0a0, 4.2, .26), shock(stage, lit + .06, stand.z, 2, 0xffc65a, .42));
  parts.push(blaze(stage, 0xff7a1e, (t, out) => { out.set(-.55, 1.15, stand.z - .35); if (t < lit) way(t, out); return course([[sent - .4, 0], [sent, .25], [lit - .01, .4], [lit + .06, 2.6], [lit + .3, 1.5], [bones - .1, 1.2], [bones + .25, .3], [falls + .4, .3], [length, .15]], t); }));

  // Flesh to bones. The skeleton is there from the blast on, the holes in the body show it.
  sample(lit); const skeleton = skeletonBody(victim, own), burn = burnAway(victim, height);
  if (skeleton) { object.add(skeleton.group); sample(falls); skeleton.release(-Math.PI / 2); }
  const smooth = T.MathUtils.smoothstep;
  parts.push(t => {
    burn.set(smooth(t, lit + .03, lit + .5), t < lit + GONE ? 0 : Math.min(1, (t - lit - GONE) / (bones - lit - GONE)));
    if (!skeleton) return;
    skeleton.group.visible = t >= lit + GONE; if (!skeleton.group.visible) return;
    skeleton.inside(t < bones);
    skeleton.jaw(course([[lit, .55], [bones - .1, .5], [bones + .1, .04], [bones + .5, .04], [bones + .56, .32], [falls - .08, .12], [falls, .4]], t));
    if (t < falls) skeleton.follow(); else skeleton.fall(t - falls);
  });
  return { object, update(t) { for (const part of parts) part(t); }, dispose() { object.removeFromParent(); burn.dispose(); own.dispose(); } };
}

function heartShape() {
  const shape = new T.Shape(); shape.moveTo(0, -1); shape.bezierCurveTo(-.35, -.62, -1.15, -.18, -1.08, .42); shape.bezierCurveTo(-1.02, .95, -.28, 1.08, 0, .52); shape.bezierCurveTo(.28, 1.08, 1.02, .95, 1.08, .42); shape.bezierCurveTo(1.15, -.18, .35, -.62, 0, -1);
  return new T.ExtrudeGeometry(shape, { depth: .5, bevelEnabled: true, bevelSize: .14, bevelThickness: .16, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -.25);
}

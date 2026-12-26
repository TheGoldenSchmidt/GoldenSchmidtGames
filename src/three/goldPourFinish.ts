import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { throwPiece } from "./dismember";
import { noiseTexture } from "./fireEffects";
import type { Finish } from "./finishers";
import { HAMMER, bone, heldWeapon, palmOf, pool, recorder, scatter, splash, stream, wet } from "./gore";
import { place } from "./fatality";
import { crater, drops, ease, type Drop } from "./impactEffects";
import { crackedLook } from "./plates";
import { uprightOf } from "./skeletonBody";
import { crownPlate, dice, gather, painter, trail } from "./specialEffectsBase";
import { GOLD, GOLD_DEEP, GOLD_LIGHT, GOLD_WARM, clamp, flash, foot, lerp, smoke, smooth, tube, type Own, type Part } from "./specialParts";

/**
 * "Goldene Statue", fatality of the Goldene Garde: the winner empties a crucible of molten gold over the kneeling
 * loser, who freezes in the middle of his scream. Two blows of a golden hammer take the statue apart, inside it is still
 * a body; the head rolls to the winner's boot and does not survive that either.
 */
const HOT = 0xff8a14, BONE = 0xefdfc2, HEIGHT = 1.65;

/** Gold that runs down a figure from the top: glowing where it runs, set above; later it cracks and bleeds. */
function goldCoat(own: Own, figure: T.Object3D, blood: T.Color) {
  const values = { uFront: { value: 9 }, uHeat: { value: 1 }, uCrack: { value: 0 }, uBlood: { value: blood }, uRuns: { value: own.keep(noiseTexture()) } }, skins: { skin: T.Mesh; on: T.Mesh }[] = [], under: T.Mesh[] = [], box = new T.Box3(), all = new T.Box3();
  figure.updateMatrixWorld(true); figure.traverse(o => { const mesh = o as T.Mesh; if (mesh.isMesh && !mesh.userData.gilding && (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).side !== T.BackSide) under.push(mesh); });
  const restOf = (mesh: T.Mesh) => (mesh as T.SkinnedMesh).isSkinnedMesh ? uprightOf((mesh as T.SkinnedMesh).skeleton).multiply((mesh as T.SkinnedMesh).bindMatrix) : figure.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  for (const mesh of under) if ((mesh as T.SkinnedMesh).isSkinnedMesh) { mesh.geometry.computeBoundingBox(); all.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(restOf(mesh))); }
  const low = all.min.y, tall = Math.max(1e-6, all.max.y - low);
  for (const mesh of under) {
    const skinned = (mesh as T.SkinnedMesh).isSkinnedMesh ? mesh as T.SkinnedMesh : undefined, k = skinned ? HEIGHT / tall : 1, rest = new T.Matrix4().makeScale(k, k, k).multiply(new T.Matrix4().makeTranslation(0, skinned ? -low : 0, 0)).multiply(restOf(mesh));
    const look = own.keep(new T.MeshStandardMaterial({ color: 0xffb327, roughness: .26, metalness: .5, emissive: GOLD_DEEP, emissiveIntensity: .30, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    look.onBeforeCompile = s => {
      Object.assign(s.uniforms, values, { uRest: { value: rest }, uThick: { value: .007 / rest.getMaxScaleOnAxis() } });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n uniform mat4 uRest; uniform float uThick; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vRest = (uRest * vec4(position, 1.)).xyz; transformed += normalize(normal) * uThick;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRest; uniform float uFront, uHeat, uCrack; uniform vec3 uBlood; uniform sampler2D uRuns;
      vec3 seat(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      float gaps(vec3 p) { vec3 c = floor(p), f = fract(p); float a = 8., b = 8.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 o = vec3(float(i), float(j), float(k)); float d = length(o + seat(c + o) - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }`)
        .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      float runs = texture2D(uRuns, vec2(atan(vRest.x, vRest.z) * .32, vRest.y * .16)).r * .7 + texture2D(uRuns, vec2(vRest.x * 1.7 + .3, vRest.z * 1.7 + vRest.y * .1)).r * .3;
      float deep = vRest.y - uFront + (runs - .5) * .55; if (deep < 0.) discard;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
      float gap = 0.; if (uCrack > 0.) { float g = gaps(vRest * 6.); gap = 1. - smoothstep(.075 * uCrack, .075 * uCrack + .02, g); float weep = smoothstep(.62, .8, texture2D(uRuns, vec2(atan(vRest.x, vRest.z) * .9, vRest.y * .35)).r) * uCrack; diffuseColor.rgb = mix(diffuseColor.rgb, uBlood, max(gap, weep * .85)); }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance *= 1. - gap; totalEmissiveRadiance += vec3(1., .62, .16) * 1.5 * smoothstep(.10, 0., deep) + vec3(1., .34, .03) * uHeat * (.35 + .65 * smoothstep(.75, 0., deep));`);
    };
    look.customProgramCacheKey = () => "gold-coat";
    const skin = skinned ? new T.SkinnedMesh(mesh.geometry, look) : new T.Mesh(mesh.geometry, look); if (skin instanceof T.SkinnedMesh) skin.bind(skinned!.skeleton, skinned!.bindMatrix);
    skin.morphTargetInfluences = mesh.morphTargetInfluences; skin.morphTargetDictionary = mesh.morphTargetDictionary; skin.frustumCulled = false; skin.userData.gilding = true; mesh.add(skin); skins.push({ skin, on: mesh });
  }
  own.keep({ dispose() { for (const { skin } of skins) skin.removeFromParent(); } });
  return { values, /** The coat loses what the body under it has lost. */ follow() { for (const { skin, on } of skins) { skin.visible = values.uFront.value < 5; skin.geometry = on.geometry; } } };
}

export function goldPourScene(f: Finish): Part[] {
  const { own, object, stage, calm, random, sec, blows, fluid, winner, loser, spec } = f, many = calm ? .4 : 1, parts: Part[] = [], V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), pour = sec("pour"), empty = sec("empty"), burst = sec("burst"), still = sec("still"), crack = sec("crack"), stomp = sec("stomp");
  const bloody = new T.Color(fluid.glow ? 0xff5a08 : 0x6e0408), shell = crackedLook(own, { color: 0xffb327, glow: fluid.glow ?? 0xb0060a, scale: 4.5, heat: .8, metal: .5, rough: .28, wide: .2 }).look, bright = own.keep(new T.MeshStandardMaterial({ color: 0xffb93a, roughness: .24, metalness: .5, emissive: GOLD_DEEP, emissiveIntensity: .35 }));
  // The parts are gold outside and flesh inside; the outline stays what it is.
  const joint = f.cut(look => look.side === T.BackSide ? look : shell), pieces = joint.fragments; stage.sample(0); const coat = goldCoat(own, loser.group, bloody), g = loser.group;
  parts.push(t => {
    joint.set(t); const u = clamp((t - pour - .06) / (still - pour), 0, 1); coat.values.uFront.value = t < pour + .06 ? 9 : lerp(HEIGHT + .22, -.45, u ** .85); coat.values.uHeat.value = calm ? .15 : .15 + 1.0 * (1 - smooth(t, empty - .1, still + .9)); coat.values.uCrack.value = .30 * smooth(t, crack, crack + .5) + .7 * Number(t >= blows[0]); coat.follow();
  });
  const spot = recorder(stage.sample, .2, burst, { head: bone(g, "Head"), neck: bone(g, "Neck", "neck_01"), chest: bone(g, "UpperChest", "spine_03", "Chest"), hips: bone(g, "Hips", "pelvis"), elbowL: bone(g, "LowerArmL", "lowerarm_l"), handL: bone(g, "HandL", "hand_l"), elbowR: bone(g, "LowerArmR", "lowerarm_r"), handR: bone(g, "HandR", "hand_r") });
  const on = (name: string, t: number) => spot(name, t, V(0, 0, 0)), one = V(0, 0, 0), two = V(0, 0, 0), list: Drop[] = [], molten: Drop[] = [];

  // ---- The punch that brings him down
  const gut = on("hips", blows0(spec)).lerp(on("chest", blows0(spec)), .5); list.push(...splash(random, blows0(spec), on("head", blows0(spec)), 14 * many, V(0, .6, -1.2), .7, .010)); parts.push(flash(stage, blows0(spec), gut, GOLD_LIGHT, .9, .12));

  // ---- The crucible: black iron with a glowing rim, brought up out of light, tipped, thrown away
  const forge = sec("forge"), tilt = sec("tilt"), toss = sec("toss"), pot = new T.Group(), iron = crackedLook(own, { color: 0x3b2f2a, glow: HOT, scale: 7, heat: .55, metal: .4, rough: .6, wide: .12 }).look, lava = own.keep(new T.MeshStandardMaterial({ color: 0xffb42a, emissive: HOT, emissiveIntensity: 1.1, roughness: .25 })), rim = own.keep(new T.MeshStandardMaterial({ color: 0xffa62e, emissive: 0xff6a08, emissiveIntensity: .8, roughness: .4, metalness: .4 })); object.add(pot);
  const cup = new T.Mesh(own.keep(new T.LatheGeometry([[0, -.15], [.09, -.15], [.125, -.12], [.150, -.02], [.160, .10], [.175, .13], [.150, .135], [.138, .10], [.12, 0], [0, -.09]].map(([x, y]) => new T.Vector2(x, y)), 26)), iron), melt = new T.Mesh(own.keep(new T.CircleGeometry(.142, 24)), lava), hoop = new T.Mesh(own.keep(new T.TorusGeometry(.166, .013, 8, 30)), rim); cup.castShadow = true; melt.rotation.x = -Math.PI / 2; melt.position.y = .088; hoop.rotation.x = Math.PI / 2; hoop.position.y = .128; pot.add(cup, melt, hoop);
  const ear = own.keep(new T.TorusGeometry(.055, .015, 8, 16)); for (const s of [-1, 1]) { const m = new T.Mesh(ear, iron); m.position.set(s * .195, .03, 0); m.castShadow = true; pot.add(m); } const badge = new T.Mesh(crownPlate(own), bright); badge.scale.set(.05, .05, .02); badge.position.set(-.163, .02, 0); badge.rotation.y = Math.PI / 2; pot.add(badge);
  const palmL = palmOf(winner.group, "L"), palmR = palmOf(winner.group, "R"), hold = (out: T.Vector3) => palmL(out).lerp(palmR(two), .5), lean = (t: number) => [[tilt, 0], [pour, 74], [pour + .3, 104], [empty, 126], [toss, 60]].reduce((v, [at, to], i, all) => i ? lerp(v, to, smooth(t, all[i - 1][0], at)) : v, 0) * Math.PI / 180;
  stage.sample(toss); const thrownFrom = hold(V(0, 0, 0)).clone(), flown = V(1.3, 2.4, -1.9);
  parts.push(t => {
    const grown = calm ? Number(t >= forge) : ease((t - forge) / .25); pot.visible = grown > .01; if (!pot.visible) return; melt.visible = t < pour + .5; melt.scale.setScalar(lerp(1, .5, smooth(t, pour, pour + .5)));
    if (t < toss) { hold(pot.position); pot.rotation.set(lean(t), 0, 0); pot.scale.setScalar(grown); return; }
    const u = t - toss, land = (flown.y + Math.sqrt(flown.y ** 2 + 19.62 * (thrownFrom.y - .16))) / 9.81, k = Math.min(u, land), hop = clamp(u - land, 0, .3); pot.position.copy(thrownFrom).addScaledVector(flown, k + .4 * hop); pot.position.y = u < land ? thrownFrom.y + flown.y * k - 4.905 * k * k : .165 + 1.47 * hop - 4.9 * hop * hop; pot.rotation.set(lean(toss) - 7 * k, 0, 1.57 * smooth(u, land - .1, land + .3)); pot.scale.setScalar(1);
  });
  const wind = gather(501, tilt - forge - .2, .8, GOLD, GOLD_LIGHT, calm), grip = V(0, 0, 0); parts.push(painter(stage, (t, brush) => { if (t < forge || t > toss) return; hold(grip); wind(t - forge, grip, brush); const hot = smooth(t, forge, forge + .2); brush.spot(grip.setY(grip.y + .1), .42 + (calm ? 0 : .03 * Math.sin(t * 37)), HOT, .35 * hot); }));
  // The gold that falls: from the lip in a bow onto the crown of the head, and on down him.
  const lip = (t: number, out: T.Vector3) => { hold(out); const a = lean(t); out.y += .13 * Math.cos(a) - .15 * Math.sin(a); out.z += .13 * Math.sin(a) + .15 * Math.cos(a); return out; }, skull = joint.fragments.find(p => p.piece === "head"), crown = (skull?.reach ?? .15) * .75, outer = tube(own, object, HOT, 22, 9), inner = tube(own, object, 0xffe08a, 22, 9);
  parts.push(t => {
    const run = t >= pour - .02 && t < empty + .22; outer.mesh.visible = inner.mesh.visible = run; if (!run) return;
    lip(Math.min(t, empty), one); spot("head", t, two); two.y += crown; const front = clamp((t - pour + .02) / .14, 0, 1), end = clamp((t - empty) / .2, 0, 1);
    for (const [line, k] of [[outer, 1], [inner, .5]] as const) line.set((s, out) => { const u = lerp(end, front, s); out.copy(one).lerp(two, u); out.y = one.y + (two.y - one.y) * u * u; if (!calm) out.x += .008 * Math.sin(u * 14 - t * 30); }, s => k * (.046 - .016 * s + (calm ? 0 : .006 * Math.sin(s * 11 - t * 38))) * (1 - .6 * end), () => .97);
  });
  molten.push(...stream(random, pour + .1, empty + .1, 230 * many, (t, out) => { spot("head", t, out); out.y += crown * .9; }, (_, out) => { const a = random() * 6.283, r = .5 + 1.1 * random(); out.set(Math.cos(a) * r, .7 + 1.1 * random(), Math.sin(a) * r); }, .3, .013), ...stream(random, pour + .35, still + .2, 90 * many, (t, out) => { spot(["handL", "handR", "elbowL", "elbowR", "chest"][Math.floor(random() * 5)], t, out); }, (_, out) => out.set(0, -.1, 0), .35, .012));
  const under = on("hips", still).setY(0), hotPool = own.keep(new T.MeshStandardMaterial({ color: 0xffb42a, roughness: .2, metalness: .45, emissive: 0xff6a00, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); parts.push(pool(own, object, hotPool, under.clone().add(V(-.04, 0, .06)), [[pour + .4, .34], [empty, .50]], 502, .006), t => { hotPool.emissiveIntensity = .12 + .9 * (1 - smooth(t, empty, still + 1.2)); });
  // He steams and burns.
  for (let i = 0; i < 6; i++) { const t = lerp(pour + .1, still, i / 6), at = on(i % 2 ? "chest" : "head", t); parts.push(smoke(stage, { t, at: at.setY(at.y + .1), color: i % 3 ? 0xd9d2c6 : 0x5a4a42, count: 6, size: .30, out: .22, up: .95, life: 1.0, opacity: .55, seed: 510 + i })); }
  parts.push(flash(stage, still, on("chest", still), GOLD_LIGHT, 1.3, .24), smoke(stage, { t: still, at: on("chest", still), color: 0xd9d2c6, count: 9, size: .4, out: .4, up: .7, life: .9, opacity: .4, seed: 520 }));
  // The scream is over; blood finds its way through the cracks.
  list.push(...stream(random, crack + .15, blows[0], 46 * many, (t, out) => { spot(["neck", "chest", "chest", "hips", "elbowL", "elbowR"][Math.floor(random() * 6)], t, out); out.add(one.set((random() - .5) * .26 - .06, (random() - .5) * .2, (random() - .5) * .22)); }, (_, out) => out.set(0, 0, 0), .15, .009));

  // ---- The hammer
  const callAt = spec.weapon.from / 1000, hammer = new T.Group(), dark = own.keep(new T.MeshStandardMaterial({ color: 0x5a2f16, roughness: .6 })), steel = own.keep(new T.MeshStandardMaterial({ color: 0xffb327, roughness: .22, metalness: .5, emissive: GOLD_DEEP, emissiveIntensity: .4 })), clean = steel.color.clone(); object.add(hammer);
  const add = (shape: T.BufferGeometry, look: T.Material, x = 0, y = 0, z = 0) => { const m = new T.Mesh(own.keep(shape), look); m.position.set(x, y, z); m.castShadow = true; hammer.add(m); return m; };
  add(new T.CylinderGeometry(.021, .025, .98, 12), dark, 0, .27, 0); for (const y of [-.21, .10, .52]) add(new T.CylinderGeometry(.031, .031, .05, 14), steel, 0, y, 0); add(new RoundedBoxGeometry(.21, .21, .25, 3, .02), steel, 0, HAMMER, 0);
  for (const s of [-1, 1]) { add(new RoundedBoxGeometry(.26, .26, .10, 3, .025), steel, 0, HAMMER, s * .165); const star: T.Vector2[] = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, r = i % 2 ? .05 : .092; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); }), sun = add(new T.ExtrudeGeometry(new T.Shape(star), { depth: .012, bevelEnabled: false }), bright, s * .105, HAMMER, 0); sun.rotation.y = s * Math.PI / 2; }
  add(new T.ConeGeometry(.045, .10, 8), steel, 0, HAMMER + .15, 0);
  const wield = heldWeapon(winner.group, hammer, spec.weapon, HAMMER, f.plan.goals), tip = V(0, 0, 0); parts.push(t => { hammer.visible = t >= callAt; if (!hammer.visible) return; wield(t, tip); hammer.scale.multiplyScalar(Math.max(.01, calm ? 1 : ease((t - callAt) / .2))); steel.color.copy(clean).lerp(bloody, .42 * [0, .6, 1, 1][blows.filter(b => t >= b).length]); steel.emissiveIntensity = .4 + 1.4 * (1 - smooth(t, callAt, callAt + .35)); });
  stage.sample(callAt + .1); parts.push(flash(stage, callAt, wield(callAt + .1, V(0, 0, 0)).clone(), GOLD_LIGHT, 1.7, .26));

  // ---- First blow: both arms go.
  const [first, second] = f.plan.goals, limb = (a: string, b: string, k: number) => (t: number, out: T.Vector3) => { spot(a, first.t - .03, one); spot(b, first.t - .03, two); out.copy(two).sub(one).normalize().multiplyScalar(k); void t; };
  for (const s of ["L", "R"]) list.push(...splash(random, first.t, on(`elbow${s}`, first.t), 60 * many, V(0, 1.0, 1.5), 1.5, .015), ...stream(random, first.t + .02, second.t, 190 * many, (t, out) => { spot(`elbow${s}`, t, out); }, limb(`elbow${s}`, `hand${s}`, 2.7), .45, .013, 12));
  const shard = own.keep(new T.CylinderGeometry(.6, .6, .16, 5)), coin = own.keep(new T.CylinderGeometry(1, 1, .24, 14)); parts.push(flash(stage, first.t, first.goal, 0xffffff, 1.3, .14), scatter(own, object, { t: first.t, at: first.goal, box: .3, list: Math.round(26 * many), shape: shard, look: shell, speed: 2.0, up: 1.6, along: V(0, 0, .9), size: .055, vary: .6, lie: .14, flat: true, seed: 531 }), smoke(stage, { t: first.t, at: first.goal, color: fluid.color, count: 9, size: .3, out: .45, up: .2, life: .45, opacity: .7, seed: 532 }));

  // ---- Second blow: nothing stays whole.
  stage.sample(stomp); const boot = foot(winner.group, "R"), heel = place(boot, V(0, 0, 0)).clone(), aim = V(heel.x, 0, heel.z + .10), flights = pieces.filter(p => p !== skull).map((p, i) => {
    const r = dice(540 + i, 1, 6)[0], early = p.at < burst - .01, out = p.from.clone().sub(second.goal); if (out.lengthSq() < 1e-4) out.set(0, 0, 1); out.normalize(); const low = /^(shin|thigh)/.test(p.piece), s = p.piece.endsWith("L") ? 1 : -1;
    const v = early ? V(s * .8 - .25, 2.9 + .5 * r[0], 1.5 + .5 * r[1]) : p.piece === "chest" ? V(-.4, 1.5, 1.5) : p.piece === "belly" ? V(.2, .6, .8) : low ? out.multiply(V(1.4, 0, 1.2)).add(V(s * .7, .7 + .8 * r[0], .4 * r[1])) : out.multiply(V(1.6, 1, 1.2)).add(V(s * 1.1, 1.7 + r[0], .5 + r[1]));
    const thrown = throwPiece(p, v, V(1, (r[3] - .5) * .8, (r[4] - .5) * .8), (low ? 3 : 8) + 4 * r[5]); list.push(...stream(random, p.at + .02, Math.min(thrown.landed, p.at + .8), 20 * many, (t, o) => { thrown.at(t - p.at, o); }, (_, o) => o.set(0, .3, 0), .9, .011)); return thrown;
  }); parts.push(t => { for (const p of flights) p.set(t); });
  const inside = second.goal.clone(), hole = crater({ t: second.t + .02, x: 0, z: under.z, size: .34 }, 41, calm); own.keep(hole); object.add(hole.object); parts.push(t => hole.update(t));
  list.push(...splash(random, burst, inside, 280 * many, V(0, 1.9, .7), 2.9, .020, .3)); parts.push(flash(stage, burst, inside, GOLD_LIGHT, 2.8, .2), smoke(stage, { t: burst, at: inside, color: fluid.color, count: 24, size: .55, out: 1.15, up: .25, tall: .8, life: .7, opacity: .75, seed: 550 }), scatter(own, object, { t: burst, at: inside, box: .4, list: Math.round(80 * many), shape: shard, look: shell, speed: 2.7, up: 2.4, size: .075, vary: .7, lie: .14, flat: true, seed: 551 }), scatter(own, object, { t: burst, at: inside, box: .3, list: 24, shape: coin, look: bright, speed: 2.4, up: 3.0, size: .048, vary: .2, lie: .13, flat: true, seed: 552 }),
    scatter(own, object, { t: burst, at: inside, box: .3, list: Math.round(38 * many), shape: own.keep(new T.DodecahedronGeometry(.6, 0)), look: own.keep(new T.MeshStandardMaterial({ roughness: .3, emissive: fluid.glow ?? 0x000000, emissiveIntensity: fluid.glow ? .7 : 0 })), speed: 2.3, up: 2.2, size: .056, vary: .7, seed: 553, colors: fluid.glow ? [0xff7a10, 0xc94c08] : [0x8f1518, 0xb23a34, 0x5e0d10] }), scatter(own, object, { t: burst, at: inside, box: .2, list: 9, shape: own.keep(new T.TorusGeometry(.9, .09, 6, 12, 2.1)), look: own.keep(new T.MeshStandardMaterial({ color: BONE, roughness: .55 })), speed: 2.0, up: 2.3, size: .115, vary: .3, lie: .12, seed: 554 }));
  parts.push(pool(own, object, wet(own, fluid.glow ? 0xe0600c : 0x7d0a10, fluid.glow ? 0x8a2a00 : 0), under.clone().add(V(-.12, 0, .10)), [[first.t + .3, .22], [burst + .2, .74]], 503, .009));

  // ---- The head: up, over, to the winner's boot, and under it.
  const arrive = burst + .62, size = skull ? Math.min(skull.reach * .82, .17) : .12, q = new T.Quaternion(), roll = new T.Quaternion(), X = V(1, 0, 0), face = new T.Quaternion().setFromEuler(new T.Euler(.25, Math.PI / 2, 0, "YXZ")), flat = V(1, 1, 1);
  const headAt = (t: number, out: T.Vector3) => { const from = skull!.from, u = t - burst, up = 2.3, land = (up + Math.sqrt(up * up + 19.62 * Math.max(.01, from.y - size))) / 9.81, k = clamp(u / (arrive - burst), 0, 1); out.copy(from).lerp(aim, 1 - (1 - k) ** 1.4); out.x = lerp(from.x, aim.x, smooth(k, 0, 1)) - .42 * Math.sin(k * Math.PI); out.y = u < land ? from.y + up * u - 4.905 * u * u : size + .10 * Math.abs(Math.sin(clamp((u - land) / .28, 0, 1) * Math.PI)); return out; };
  parts.push(t => {
    if (!skull || t < burst) return; headAt(t, skull.group.position); const k = clamp((t - burst) / (arrive - burst), 0, 1); q.identity().slerp(face, smooth(k, .2, 1)); skull.group.quaternion.copy(roll.setFromAxisAngle(X, -(1 - (1 - k) ** 1.4) * Math.PI * 4)).multiply(q);
    // The boot comes down: flat at once, then only what is left of it.
    const press = clamp((t - stomp + .034) / .05, 0, 1); flat.set(1 + .5 * press, 1 - .86 * press, 1 + .5 * press); skull.group.scale.copy(flat).applyQuaternion(q.copy(skull.group.quaternion).invert()); for (const c of ["x", "y", "z"] as const) skull.group.scale[c] = Math.abs(skull.group.scale[c]); skull.group.scale.set(1 + .5 * press, 1 + .5 * press, 1 + .5 * press); squash.scale.set(1, 1 - .9 * press, 1); squash.position.y = 0; skull.group.visible = t < stomp + .05;
  });
  const squash = new T.Group(); if (skull) { object.remove(skull.group); squash.add(skull.group); object.add(squash); }
  if (skull) list.push(...stream(random, burst + .02, arrive, 40 * many, (t, out) => { headAt(t, out); }, (_, o) => o.set(0, .3, 0), .8, .010));
  const crush = aim.clone().setY(.07); list.push(...splash(random, stomp, crush, 190 * many, V(0, 1.0, .3), 2.6, .017, .16)); parts.push(flash(stage, stomp, crush, 0xffffff, 1.2, .12), smoke(stage, { t: stomp, at: crush, color: fluid.color, count: 12, size: .32, out: .7, up: .15, life: .5, opacity: .75, seed: 560 }), scatter(own, object, { t: stomp, at: crush, box: .18, list: Math.round(34 * many), shape: shard, look: shell, speed: 1.9, up: 1.5, size: .055, vary: .6, lie: .14, flat: true, seed: 561 }), scatter(own, object, { t: stomp, at: crush, box: .16, list: Math.round(18 * many), shape: own.keep(new T.DodecahedronGeometry(.6, 0)), look: own.keep(new T.MeshStandardMaterial({ roughness: .3 })), speed: 1.7, up: 1.4, size: .045, vary: .6, seed: 562, colors: fluid.glow ? [0xff7a10] : [0xc98a86, 0x8f1518, 0xb23a34] }), scatter(own, object, { t: stomp, at: crush, box: .1, list: 9, shape: own.keep(new T.BoxGeometry(.6, .9, .5)), look: own.keep(new T.MeshStandardMaterial({ color: 0xfff6e2, roughness: .3 })), speed: 1.9, up: 1.7, size: .022, vary: .2, seed: 563 }), pool(own, object, wet(own, fluid.glow ? 0xe0600c : 0x7d0a10, fluid.glow ? 0x8a2a00 : 0), aim, [[stomp, .16], [stomp + .15, .30]], 504, .011));
  // Both eyes get away.
  const eye = own.keep(new T.SphereGeometry(.026, 14, 12)), white = own.keep(new T.MeshStandardMaterial({ color: 0xfffaf0, roughness: .15 })), iris = own.keep(new T.MeshStandardMaterial({ color: 0x1d120c, roughness: .1 })); for (const [vx, vy, vz] of [[-1.15, 1.7, .55], [-.75, 2.2, 1.0]]) {
    const ball = new T.Group(), pupil = new T.Mesh(eye, iris); pupil.scale.set(.55, .55, .3); pupil.position.x = -.020; pupil.rotation.y = Math.PI / 2; ball.add(new T.Mesh(eye, white), pupil); object.add(ball);
    const land = (vy + Math.sqrt(vy * vy + 19.62 * .05)) / 9.81; parts.push(t => { const u = t - stomp; ball.visible = u >= 0; if (u < 0) return; const k = Math.min(u, land), rolled = Math.max(0, u - land), slow = .55 * (1 - Math.exp(-rolled * 2.2)); ball.position.set(crush.x + vx * (k + slow), u < land ? crush.y + vy * u - 4.905 * u * u : .026 + .16 * Math.abs(Math.sin(Math.min(1, rolled / .24) * Math.PI)), crush.z + vz * (k + slow)); ball.rotation.set(9 * k + 5 * slow, 0, 0); });
  }

  const rain = drops(list, fluid), hot = drops(molten, { color: 0xffa51e, glow: 0xff7a00 }); for (const d of [rain, hot]) { own.keep(d); object.add(d.object); parts.push(t => d.update(t)); }
  if (!calm) for (const { t: b } of f.plan.goals) { const way = Array.from({ length: 12 }, (_, i) => { const t = b - .12 + i * .02; stage.sample(t); return wield(t, V(0, 0, 0)).clone(); }); parts.push(trail(stage, (t, out) => { const k = clamp((t - b + .12) / .02, 0, 11), i = Math.min(10, Math.floor(k)); out.copy(way[i]).lerp(way[i + 1], k - i); }, b - .12, b + .08, .17, [GOLD, GOLD_WARM], .07)); }
  return parts;
}
/** The punch comes before the blows of the hammer (s). */
const blows0 = (spec: Finish["spec"]) => spec.contacts[0].ms / 1000;

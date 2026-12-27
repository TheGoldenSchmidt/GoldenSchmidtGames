import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { throwPiece } from "./dismember";
import { find } from "./fatality";
import type { Finish } from "./finishers";
import { CLUB, bone, heldWeapon, links, pool, recorder, scatter, splash, stream, wet, wounds } from "./gore";
import type { Brush } from "./effectBrush";
import { drops, ease, type Drop } from "./impactEffects";
import { crackedLook } from "./plates";
import { W, dice, painter, trail } from "./specialEffectsBase";
import { SHADOW, SHADOW_MID, VIOLET, VIOLET_LIGHT, clamp, darkSteel, flash, lerp, smoke, smooth, type Own, type Part, type Stage } from "./specialParts";

/**
 * "Galgen", fatality of the Schattenklan: a gallows grows out of the shadow behind the loser, the noose takes him by the
 * neck and hoists him, and the winner beats him with a spiked club like a piñata until he bursts. The head stays in the noose.
 */
const BONE = 0xefdfc2, MEAT = [0x8f1518, 0xb23a34, 0x5e0d10, 0xc45a50];
/** Dark wood that only exists above the ground. */
function oldWood(own: Own) {
  const made = crackedLook(own, { color: 0x4b3436, glow: VIOLET, scale: 2.6, heat: .5, rough: .92, wide: .1 }), { look } = made, before = look.onBeforeCompile;
  look.onBeforeCompile = (s, r) => {
    before.call(look, s, r); s.vertexShader = s.vertexShader.replace("void main() {", "varying float vHigh;\nvoid main() {").replace("#include <project_vertex>", "#include <project_vertex>\n vHigh = (modelMatrix * vec4(transformed, 1.)).y;");
    s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float vHigh;\nvoid main() {\n if (vHigh < 0.) discard;");
  };
  look.customProgramCacheKey = () => "old-wood"; return made;
}
/** A strand of rope: many of them, each turned against the last, look laid. */
const strand = (own: Own) => { const g = own.keep(new T.CapsuleGeometry(.62, 1.5, 3, 6)); g.rotateZ(.62); g.translate(.25, 0, 0); return g; };

export function gallowsScene(f: Finish): Part[] {
  const { own, object, stage, calm, random, sec, blows, fluid, winner, loser, spec } = f, rope = f.plan.rope!, { hook } = rope, many = calm ? .4 : 1, parts: Part[] = [], burst = sec("burst"), end = sec("end"), V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const joint = f.cut(), pieces = joint.fragments, red = wet(own, fluid.glow ? 0xe0600c : 0x7d0a10, fluid.glow ? 0x8a2a00 : 0);
  parts.push(t => joint.set(t));

  // ---- The gallows: post, arm, brace and feet, crooked and bound with iron. It leans a little out of the picture plane, so the body swings past the post.
  const { look: wood, heat } = oldWood(own), iron = darkSteel(own), frame = new T.Group(), H = hook.y; frame.position.set(0, 0, hook.z); frame.rotation.y = .30; object.add(frame);
  const beam = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0, look: T.Material = wood) => { const g = own.keep(new T.BoxGeometry(w, h, d, 1, Math.max(1, Math.round(h / .3)), Math.max(1, Math.round(d / .3)))), p = g.attributes.position, r = dice(Math.round(1000 * (w + h + d)), p.count, 2); const seen = new Map<string, number[]>(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); let o = seen.get(k); if (!o) seen.set(k, o = r[i]); p.setX(i, p.getX(i) + (o[0] - .5) * .018); p.setY(i, p.getY(i) + (o[1] - .5) * .018); } g.computeVertexNormals(); const m = new T.Mesh(g, look); m.position.set(x, y, z); m.rotation.x = tilt; m.castShadow = m.receiveShadow = true; frame.add(m); return m; };
  const back = 1.06; beam(.15, H + .16, .15, 0, (H + .16) / 2, back, -.012); beam(.12, .13, 1.52, 0, H + .07, .50, .012); beam(.09, .09, .86, 0, H - .26, .78, .82); beam(.72, .10, .13, 0, .05, back); beam(.12, .10, .80, 0, .05, back - .05); beam(.08, .40, .08, 0, .20, back - .24, .72);
  for (const [y, z] of [[H - .02, back], [.30, back], [1.25, back]]) beam(.17, .05, .17, 0, y, z, 0, iron); for (const z of [-.02, -.20]) beam(.14, .15, .05, 0, H + .07, z, 0, iron);
  const horn = own.keep(new T.ConeGeometry(.045, .26, 6)); for (const [x, y, z, a, b] of [[0, H + .10, -.36, -1.75, 0], [0, H + .26, back, .1, 0], [.05, H + .20, .62, .25, -.2], [-.04, H + .20, .16, -.2, .2]]) { const m = new T.Mesh(horn, iron); m.position.set(x, y, z); m.rotation.set(a, 0, b); m.castShadow = true; frame.add(m); }
  const ring = new T.Mesh(own.keep(new T.TorusGeometry(.045, .012, 8, 18)), iron); ring.position.set(0, H - .02, 0); ring.rotation.y = Math.PI / 2; frame.add(ring);
  const rise = sec("rise"), stand = sec("stand"); parts.push(t => {
    const u = clamp((t - rise) / (stand - rise), 0, 1), up = u < .72 ? .86 * ease(u / .72) : lerp(.86, 1, smooth(u, .72, .9)) + .02 * Math.sin((u - .9) * 30) * smooth(u, .88, .9) * (1 - u) * 10;
    frame.visible = t >= rise; frame.position.y = -(H + .35) * (1 - (calm ? Number(u > 0) : up)); const shake = calm || u <= 0 || u >= 1 ? 0 : .012 * (1 - u); frame.position.x = shake * Math.sin(t * 90);
    // Every blow goes through the wood.
    const last = blows.filter(b => t >= b).at(-1), jolt = last === undefined || calm ? 0 : Math.exp(-(t - last) * 7) * Math.sin((t - last) * 46); frame.rotation.x = .010 * jolt; heat.value = .35 + 1.6 * (1 - smooth(t, stand, stand + .5)) + .9 * Math.abs(jolt);
  });

  // ---- Rope and noose
  const hemp = own.keep(new T.MeshStandardMaterial({ color: 0xb08a56, roughness: .95 })), laid = strand(own), line = links(own, object, laid, hemp, 34, 2.1), tail = links(own, frame, laid, hemp, 60, 2.1), loop = links(own, object, laid, hemp, 26, 2.1), knot = links(own, object, own.keep(new T.TorusGeometry(1, .42, 6, 14).rotateX(Math.PI / 2)), hemp, 6);
  const wide = clamp((joint.joint("head", "chest")?.wide ?? .07) * 1.18, .055, .13), headPiece = pieces.find(p => p.piece === "head"), open = Math.max(.17, Math.min(.3, (headPiece?.reach ?? .2) * 1.12)), noose = sec("noose"), hoist = sec("hoist"), drop = noose - .42;
  tail.set((s, out) => { const run = s * (back + H - 1.25); return run < back ? out.set(.0, H - .01 + .02 * Math.sin(s * 40), run) : out.set(-.085, H - (run - back), back - .03); }, () => .013);
  const center = V(0, 0, 0), side = V(0, 0, 0), behind = V(0, 0, 0), up = V(0, 0, 0), tie = V(0, 0, 0), at = V(0, 0, 0), turn = new T.Quaternion(), crownY = (headPiece ? headPiece.reach * 2 : .4);
  parts.push(t => {
    const on = t >= stand - .1; for (const l of [line, loop, knot]) l.mesh.visible = on; if (!on) return;
    // It comes down over the head, closes, and from then on goes where the neck goes.
    const down = smooth(t, drop, noose - .06), shut = smooth(t, noose - .07, noose), r = lerp(open, wide, shut);
    if (t < burst) { center.copy(rope.neck); turn.copy(rope.turn); } else { rope.at(t, center); turn.setFromAxisAngle(side.set(1, 0, 0), -rope.angle(t - .03) * 1.1); }
    if (down < 1) { center.lerp(at.set(0, hook.y - .20, hook.z), 1 - down); if (down < .75) center.y = Math.max(center.y, rope.neck.y + crownY * .8 * (1 - down / .75)); }
    side.set(1, 0, 0).applyQuaternion(turn); behind.set(0, 0, 1).applyQuaternion(turn); up.set(0, 1, 0).applyQuaternion(turn); const steep = .62 * shut;
    loop.set((s, out) => { const a = s * Math.PI * 2 + Math.PI / 2; out.copy(center).addScaledVector(side, Math.cos(a) * r).addScaledVector(behind, Math.sin(a) * r).addScaledVector(up, r * steep * Math.sin(a)); }, () => .0135);
    tie.copy(center).addScaledVector(behind, r).addScaledVector(up, r * steep + .01); at.copy(hook).sub(tie).normalize();
    knot.set((s, out) => out.copy(tie).addScaledVector(at, .13 * s), () => .024, .55); line.set((s, out) => out.copy(tie).lerp(hook, s), () => .0135);
  });

  // ---- The winner's club: it grows out of the shadow in his hand.
  const club = new T.Group(), haft = own.keep(new T.MeshStandardMaterial({ color: 0x2c1c26, roughness: .7 })), core = own.keep(new T.MeshStandardMaterial({ color: 0x3a2836, roughness: .6, emissive: 0x2a0d4a, emissiveIntensity: .5 })), clean = core.color.clone(), gore = new T.Color(fluid.glow ? 0xc24a08 : 0x6d0a0e), steel = darkSteel(own), spikes = steel.clone(); own.keep(spikes); object.add(club);
  const body = new T.Mesh(own.keep(new T.LatheGeometry([[0, -.17], [.030, -.165], [.034, -.13], [.021, -.10], [.021, .20], [.030, .34], [.058, .44], [.086, .56], [.098, .68], [.092, .80], [.066, .88], [0, .90]].map(([x, y]) => new T.Vector2(x, y)), 18)), core); body.castShadow = true; club.add(body);
  const wrap = new T.Mesh(own.keep(new T.CylinderGeometry(.027, .027, .24, 12)), haft); wrap.position.y = .02; club.add(wrap); for (const [y, r] of [[.46, .068], [.86, .075]]) { const band = new T.Mesh(own.keep(new T.TorusGeometry(r, .012, 6, 22)), steel); band.position.y = y; band.rotation.x = Math.PI / 2; club.add(band); }
  const thorn = own.keep(new T.ConeGeometry(.019, .095, 6)), thorns = own.keep(new T.InstancedMesh(thorn, spikes, 22)), m = new T.Matrix4(), q = new T.Quaternion(); thorns.castShadow = true; thorns.frustumCulled = false; for (let i = 0; i < 21; i++) { const row = Math.floor(i / 7), a = (i % 7 + row * .5) / 7 * Math.PI * 2, y = .55 + row * .12, r = [.105, .125, .118][row], d = V(Math.cos(a), row === 2 ? .25 : 0, Math.sin(a)).normalize(); thorns.setMatrixAt(i, m.compose(V(Math.cos(a) * r, y, Math.sin(a) * r), q.setFromUnitVectors(V(0, 1, 0), d), V(1, 1, 1))); } thorns.setMatrixAt(21, m.compose(V(0, .93, 0), q.identity(), V(1.2, 1.2, 1.2))); club.add(thorns);
  const wield = heldWeapon(winner.group, club, spec.weapon, CLUB, f.plan.goals), clubAt = sec("club"), tip = V(0, 0, 0);
  parts.push(t => { club.visible = t >= clubAt; if (!club.visible) return; wield(t, tip); const grown = calm ? 1 : ease((t - clubAt) / .22); club.scale.multiplyScalar(Math.max(.01, grown)); const dirt = [0, .45, .7, .85, 1][blows.filter(b => t >= b).length]; core.color.copy(clean).lerp(gore, dirt * .9); spikes.color.setHex(0x2a2140).lerp(gore, dirt * .7); core.roughness = .6 - .35 * dirt; });

  // ---- Shadow on the ground: from his hands over to the gallows, and the two pools he goes through.
  const sink = sec("sink"), emerge = sec("emerge"), feet = V(0, 0, 0), rootAt = (t: number) => { stage.sample(t); return winner.group.getWorldPosition(V(0, 0, 0)); }, start = rootAt(0), rose = rootAt(emerge + .4), rolls = dice(31, 16, 3);
  // Where he goes down lies further off in a fight.
  const there: Stage = { ...stage, object: new T.Group() }; object.add(there.object); parts.push(() => { there.object.position.z = f.plan.from; });
  const disc = (brush: Brush, t: number, z: number, x: number, r: number, k: number) => { if (k <= .01) return; feet.set(x, .012, z); const wobble = calm ? 0 : .04 * Math.sin(t * 9); brush.ring(feet, W(r * k * (1 + wobble), 0), W(0, 0, r * k * (1 - wobble) * .8), 0, VIOLET, .55, .6); brush.ring(feet, W(r * k * .86, 0), W(0, 0, r * k * .7), 0, SHADOW, .97, .25); };
  parts.push(painter(there, (t, brush) => disc(brush, t, start.z, 0, .50, smooth(t, sink - .25, sink) * (1 - smooth(t, emerge - .02, emerge + .3)))), painter(stage, (t, brush) => {
    disc(brush, t, hook.z + 1.02, .30, .62, smooth(t, rise - .05, rise + .25) * (1 - .35 * smooth(t, stand, stand + .6))); disc(brush, t, hook.z, 0, .52, smooth(t, rise + .1, rise + .5) * (1 - smooth(t, 3.4, 4.2)));
    disc(brush, t, rose.z, 0, .52, smooth(t, emerge - .28, emerge) * (1 - smooth(t, emerge + .45, emerge + .9)));
    // Cracks of shadow that run ahead over the floor.
    const u = clamp((t - rise + .12) / .30, 0, 1), off = 1 - smooth(t, stand - .1, stand + .5); if (u > 0 && off > .01) for (const k of [-1, 0, 1]) brush.band(14, (row, s) => { const v = s * u, z = lerp(start.z + f.plan.from + .35, hook.z + .9, v); row.p.set(k * .10 + .06 * Math.sin(v * 17 + k * 2) + .16 * v, .014, z); row.wide = (.05 + .035 * Math.sin(v * 31 + k)) * (k ? .6 : 1) * (1 - .5 * s); row.cover = Math.min(1, s * 6); }, k ? VIOLET : SHADOW, .9 * off, .4, V(0, 1, 0));
    // Wisps climb up the wood while it grows.
    const grow = smooth(t, rise, rise + .1) * (1 - smooth(t, stand, stand + .5)); if (grow > .01 && !calm) rolls.forEach(([late, x, long], i) => { const w = (t * 1.6 + late) % 1, z = hook.z + 1.0 + (x - .5) * .5; brush.band(6, (row, s) => { const y = 1.9 * w - .35 * s * (1 + long); row.p.set(.30 + .16 * Math.sin(i + w * 7 + s * 2), Math.max(.01, y), z + .06 * Math.sin(w * 9 + s * 3 + i)); row.wide = .035 * (1 - s) * (1 - w) + .002; row.cover = 1 - s; }, i % 3 ? SHADOW_MID : VIOLET_LIGHT, grow * (1 - w) * .9); });
  }), smoke(stage, { t: rise, at: V(.3, .1, hook.z + 1), color: SHADOW_MID, count: 16, size: .5, out: .7, up: .5, life: .9, opacity: .8, seed: 32 }), smoke(there, { t: sink + .1, at: V(0, .25, start.z), color: SHADOW_MID, count: 16, size: .42, out: .4, up: .8, life: .6, seed: 33 }), smoke(stage, { t: emerge, at: V(0, .2, rose.z), color: SHADOW_MID, count: 16, size: .44, out: .45, up: .9, life: .6, seed: 34 }), smoke(stage, { t: noose - .01, at: rope.at(noose, V(0, 0, 0)).clone().setY(hook.y - .3), color: SHADOW_MID, count: 7, size: .2, out: .3, up: .2, life: .4, seed: 35 }));

  // ---- Where he bleeds: taken once over the whole scene.
  const g = loser.group, spot = recorder(stage.sample, noose, burst, { knee: bone(g, "LowerLegR", "calf_r"), shin: bone(g, "FootR", "foot_r"), elbow: bone(g, "LowerArmL", "lowerarm_l"), wrist: bone(g, "HandL", "hand_l"), belly: bone(g, "Hips", "pelvis"), chest: bone(g, "UpperChest", "spine_03", "Chest"), head: bone(g, "Head") }), list: Drop[] = [], one = V(0, 0, 0), two = V(0, 0, 0), on = (name: string, t: number) => spot(name, t, V(0, 0, 0));
  const hits = f.plan.goals, away = [V(0, 1.6, 2.4), V(-.4, 1.2, 2.8), V(0, 2.2, 2.6), V(0, 2.6, 2.2)];
  hits.forEach(({ t, goal }, i) => {
    const front = goal.clone().add(V(-.06, 0, -.08)); if (i < 3) list.push(...splash(random, t, front, [46, 70, 80][i] * many, away[i], 1.7, .017), ...splash(random, t, on("head", t), [14, 10, 16][i] * many, V(-.5, .8, -1.2), .8, .010));
    parts.push(flash(stage, t, front, 0xffffff, [.8, .9, 1.0, 1.9][i], .12), smoke(stage, { t, at: front, color: fluid.color, count: [7, 9, 10, 26][i], size: [.22, .26, .3, .62][i], out: [.35, .4, .45, 1.25][i], up: .2, life: [.4, .4, .45, .75][i], tall: [.2, .25, .3, .9][i], opacity: .75, seed: 41 + i }));
  });
  // What the spikes leave on him.
  const front = (i: number, up = 0) => hits[i].goal.clone().add(V(0, up, 0)), raw = own.keep(new T.MeshStandardMaterial({ color: fluid.glow ? 0xd8560a : 0x7a0d10, roughness: .2, emissive: fluid.glow ?? 0x2a0203, emissiveIntensity: .5 }));
  parts.push(wounds(own, g, [["Hips", "pelvis"], ["Spine", "spine_01"], ["Chest", "spine_02"], ["UpperChest", "spine_03"], ["Head"]].map(n => find(g, ...n)), stage.sample, [{ t: hits[0].t, at: front(0), size: .040, count: 9, spread: .13 }, { t: hits[0].t, at: on("head", hits[0].t).add(V(0, .06, 0)), size: .022, count: 3, spread: .035 }, { t: hits[1].t, at: front(1, .06), size: .050, count: 8, spread: .14 }, { t: hits[1].t, at: on("head", hits[1].t).add(V(0, .10, 0)), size: .026, count: 5, spread: .06 },
    { t: hits[2].t, at: front(2), size: .055, count: 12, spread: .15 }, { t: hits[2].t, at: on("belly", hits[2].t).add(V(0, .10, 0)), size: .095, count: 5, spread: .08 }], raw, burst, 95));
  // The stumps: a jet with every beat of the heart, then a drip.
  const limb = (a: string, b: string, power: number) => (t: number, out: T.Vector3) => { spot(a, t, one); spot(b, t, two); out.copy(two).sub(one).normalize().multiplyScalar(power).add(V(0, .3, 0)); };
  list.push(...stream(random, blows[1], burst, 210 * many, (t, out) => spot("knee", t, out), limb("knee", "shin", 1.5), .5, .012, 13), ...stream(random, blows[2], burst, 170 * many, (t, out) => spot("elbow", t, out), limb("elbow", "wrist", 1.7), .5, .012, 13));

  // ---- What the third blow lets out hangs down and swings behind.
  const bowel = own.keep(new T.MeshStandardMaterial({ color: fluid.glow ? 0xf08a2c : 0xc9675f, roughness: .22, emissive: fluid.glow ?? 0x2a0506, emissiveIntensity: fluid.glow ? .5 : .35 })), bean = own.keep(new T.SphereGeometry(.62, 10, 8)), guts = links(own, object, bean, bowel, 44, .6), gutsAt = blows[2], root = V(0, 0, 0), fell: T.Vector3[] = [];
  const hang = (t: number, s: number, out: T.Vector3) => { const late = Math.max(gutsAt, Math.min(burst, t) - .16 * s), long = .62 * ease((Math.min(t, burst) - gutsAt) / .5); spot("belly", late, out); const w = rope.angle(late); out.add(root.set(-.10 + .055 * Math.sin(s * 23), .06 - long * s, -.09 + .06 * Math.cos(s * 19)).applyAxisAngle(two.set(1, 0, 0), -w)); return out; };
  for (let i = 0; i <= 44; i++) fell.push(hang(burst - .001, i / 44, V(0, 0, 0)).clone());
  const heap = dice(52, 45, 2); parts.push(t => {
    guts.mesh.visible = t >= gutsAt; if (!guts.mesh.visible) return;
    guts.set((s, out) => { if (t < burst) { hang(t, s, out); return; } const i = Math.round(s * 44), u = t - burst, h = heap[i], k = Math.min(1, u / .6); out.copy(fell[i]); out.x += (-.32 + .22 * Math.sin(s * 14)) * k + .02 * h[0]; out.z += (.42 + .26 * Math.cos(s * 14)) * k; out.y = Math.max(.024 + .025 * h[1], fell[i].y + 1.1 * u - 4.9 * u * u); }, s => .036 * (.85 + .3 * Math.abs(Math.sin(s * 60))) * Math.min(1, (t - gutsAt) * 12));
  });
  list.push(...stream(random, gutsAt, burst, 90 * many, (t, out) => { hang(t, random(), out); }, (_, out) => out.set(0, -.2, 0), .3, .010));

  // ---- Parts on their way
  const flights = pieces.filter(p => p.piece !== "head").map((p, i) => {
    const r = dice(60 + i, 1, 6)[0], last = p.at >= burst - .01, core0 = hits[3].goal, out = p.from.clone().sub(core0); if (out.lengthSq() < 1e-4) out.set(0, 1, 0); out.normalize();
    const v = p.piece === "shinR" ? V(-.55, 2.5, 1.9) : p.piece === "forearmL" ? V(-.35, 3.3, 1.5) : p.piece === "chest" ? V(-1.0, 1.5, 1.5) : p.piece === "belly" ? V(-.55, .9, .55) : out.multiply(V(1.8, 1.7, 1.5)).add(V((r[0] - .5) * 1.4 - .3, 1.5 + 1.6 * r[1], .55 + .7 * (r[2] - .4)));
    const heavy = p.piece === "chest" || p.piece === "belly", thrown = throwPiece(p, v, V(1, (r[3] - .5) * .8, (r[4] - .5) * .8), (heavy ? 4 : 8 + 6 * r[5]) * (r[3] > .3 ? 1 : -1));
    const from = p.at; list.push(...stream(random, from + .02, Math.min(thrown.landed, from + .8), (last ? 16 : 26) * many, (t, o) => { thrown.at(t - from, o); }, (_, o) => o.set(0, .3, 0), .9, .010), ...splash(random, thrown.landed, thrown.at(thrown.landed - from, V(0, 0, 0)).setY(.05), 9 * many, V(0, .9, 0), .9, .010));
    return thrown;
  });
  parts.push(t => { for (const p of flights) p.set(t); });

  // ---- The head keeps hanging, and what is left of the spine under it.
  const hung = rope.neck.clone(), turned0 = new T.Quaternion(), now = V(0, 0, 0), swung = (t: number, out: T.Quaternion) => out.setFromAxisAngle(root.set(1, 0, 0), -rope.angle(t - .03) * 1.1); stage.sample(burst); hung.copy(rope.neck); swung(burst, turned0).invert();
  const vertebra = (() => { const parts3 = [new T.CylinderGeometry(.5, .56, .62, 10), new T.ConeGeometry(.2, .8, 5).rotateX(1.9).translate(0, -.05, .62), new T.ConeGeometry(.16, .6, 5).rotateZ(1.75).translate(-.56, 0, .1), new T.ConeGeometry(.16, .6, 5).rotateZ(-1.75).translate(.56, 0, .1)].map(x => x.toNonIndexed()); const all = own.keep(mergeGeometries(parts3)!); for (const x of parts3) x.dispose(); return all; })();
  const ivory = own.keep(new T.MeshStandardMaterial({ color: fluid.glow ? 0xffc070 : 0xe9c9ae, roughness: .4, emissive: fluid.glow ?? 0x3a0506, emissiveIntensity: .3 })), spine = links(own, object, vertebra, ivory, 9), spineAt = (t: number, s: number, out: T.Vector3) => { const w = rope.angle(t - .03 - .13 * s) * (1 + .9 * s), long = .36 * s; rope.at(t, out); out.y -= .02 + long * Math.cos(w); out.z += long * Math.sin(w) + .02; return out; };
  parts.push(t => {
    const off = t >= burst; spine.mesh.visible = off; if (!off || !headPiece) return;
    swung(t, turn).multiply(turned0); rope.at(t, now); headPiece.group.quaternion.copy(turn); headPiece.group.position.copy(headPiece.from).sub(hung).applyQuaternion(turn).add(now);
    spine.set((s, out) => spineAt(t, s, out), s => .052 * (1 - .42 * s), 1.02);
  });
  list.push(...stream(random, burst + .02, end + .6, 120 * many, (t, out) => { spineAt(Math.min(t, end), .55 + .45 * random(), out); }, (_, out) => out.set(0, -.3, 0), .35, .010));

  // ---- The piñata bursts: blood, flesh, ribs, and a few sweets.
  const heart = hits[3].goal.clone(); list.push(...splash(random, burst, heart, 330 * many, V(0, 1.7, .9), 3.1, .021, .3), ...splash(random, burst, heart, 60 * many, V(-1.6, 1.2, -.6), 1.6, .016, .3));
  const lump = own.keep(new T.DodecahedronGeometry(.6, 0)), flesh = own.keep(new T.MeshStandardMaterial({ roughness: .3, emissive: fluid.glow ?? 0x000000, emissiveIntensity: fluid.glow ? .7 : 0 })), rib = own.keep(new T.TorusGeometry(.9, .09, 6, 12, 2.1)), bones = own.keep(new T.MeshStandardMaterial({ color: BONE, roughness: .55 }));
  parts.push(scatter(own, object, { t: burst, at: heart, box: .3, list: Math.round(46 * many), shape: lump, look: flesh, speed: 2.4, up: 2.4, along: V(0, .2, .5), size: .058, vary: .7, seed: 71, colors: fluid.glow ? [0xff7a10, 0xc94c08, 0xffa030] : MEAT }), scatter(own, object, { t: burst, at: heart, box: .2, list: 10, shape: rib, look: bones, speed: 2.1, up: 2.6, along: V(-.2, 0, .4), size: .12, vary: .3, seed: 72, lie: .12, flat: false }));
  const sweet = (() => { const all = [new T.SphereGeometry(.5, 10, 8).scale(1, .8, .8), new T.ConeGeometry(.42, .5, 8, 1, true).rotateZ(Math.PI / 2).translate(-.68, 0, 0), new T.ConeGeometry(.42, .5, 8, 1, true).rotateZ(-Math.PI / 2).translate(.68, 0, 0)], g0 = own.keep(mergeGeometries(all)!); for (const x of all) x.dispose(); return g0; })();
  parts.push(scatter(own, object, { t: burst, at: heart, box: .3, list: Math.round(30 * (calm ? .6 : 1)), shape: sweet, look: own.keep(new T.MeshStandardMaterial({ roughness: .25, side: T.DoubleSide })), speed: 2.3, up: 3.4, along: V(-.5, 0, .1), size: .075, vary: .2, seed: 73, lie: .42, flat: true, colors: [0xff4f8b, 0x35c6ff, 0xffd43a, 0x6be05a, 0xff7a2a] }));
  parts.push(pool(own, object, red, V(-.05, 0, hook.z + .15), [[blows[1] + .25, .10], [blows[2] + .2, .20], [burst + .25, .72]], 81), pool(own, object, red, V(-.55, 0, hook.z + .85), [[burst + .45, .30]], 82, .006), pool(own, object, red, V(.35, 0, hook.z - .45), [[burst + .5, .22]], 83, .006));
  const rain = drops(list, fluid); own.keep(rain); object.add(rain.object); parts.push(t => rain.update(t));

  // ---- The club leaves a dark tail behind when it is swung.
  if (!calm) for (const b of blows) { const way = Array.from({ length: 13 }, (_, i) => { stage.sample(b - .13 + i * .02); return wield(b - .13 + i * .02, V(0, 0, 0)).clone(); }); parts.push(trail(stage, (t, out) => { const k = clamp((t - b + .13) / .02, 0, 12), i = Math.min(11, Math.floor(k)); out.copy(way[i]).lerp(way[i + 1], k - i); }, b - .13, b + .09, .13, [VIOLET, VIOLET_LIGHT], .07)); }
  return parts;
}

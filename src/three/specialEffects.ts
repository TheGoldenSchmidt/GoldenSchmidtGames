import * as T from "three";
import { find, place } from "./fatality";
import { cloudTexture, comet, crater, ease, owner, randomFrom, type Effect } from "./impactEffects";
import { characterKit, riggedFigure } from "./riggedFigure";
import { goldFist, shadowMaw, statueFinish, thousandShadows } from "./finisherEffects";
import { fireHook, fireStar } from "./flameSpecials";
import { shadowMoon } from "./slamEffects";
import { goldCoin, goldCrown, goldShield, shadowBlade, shadowSlide, shadowStep } from "./specialEffectsBase";
import { GOLD, GOLD_DEEP, GOLD_LIGHT, GOLD_WARM, HIDDEN, SHADOW, SHADOW_MID, UP, VIOLET, VIOLET_LIGHT, beamTexture, bits, blade, chest, clamp, darkSteel, flash, foot, glow, gold, hand, lerp, moved, shock, smoke, smooth, swirlTexture, tube, wayOf, type Actors, type Own, type Part, type Stage } from "./specialParts";
import type { SpecialId, SpecialScene } from "./specialScene";

/**
 * Effects of Golden Kombat's special attacks in the pilot's preview: the Goldene Garde binds, guards and falls in gold,
 * the Schattenklan throws a chain of links, tears the ground open and vanishes in smoke. The clips carry the bodies
 * (src/figures/combatPilot6.json), specialScene.ts the moments of the rules. Like impactEffects.ts everything is a
 * function of the timeline position; `calm` (reduced motion) keeps what the attack is and drops what only moves.
 * The six specials both factions had from the start: specialEffectsBase.ts. The fire of the Flammenteufel: flameSpecials.ts.
 */

// ---- Goldene Garde -------------------------------------------------------------------------------

/** Goldbann: a coin of light flies out, opens into three bands that close around the opponent and burst when the spell ends. */
export function goldBind(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, hit, end } = scene, from = new T.Vector3(), to = chest(scene, hit, new T.Vector3());
  stage.sample(cast); place(hand(stage.figure, "R"), from); from.z = stage.fight ? .7 : from.z + .12;
  const open = hit + .05, at = (t: number, out: T.Vector3) => { const u = clamp((t - cast) / (open - cast), 0, 1); return out.copy(from).lerp(to, u); };
  // The coin: rim, star and two rings of light that turn against each other.
  const coin = new T.Group(), disc = new T.Group(), metal = gold(own), light = glow(own, GOLD_LIGHT, .95), rim = own.keep(new T.TorusGeometry(.150, .022, 8, 32)), plate = own.keep(new T.CylinderGeometry(.150, .150, .030, 32)), star = own.keep(new T.OctahedronGeometry(.085, 0));
  const face = new T.Mesh(plate, metal); face.rotation.x = Math.PI / 2; const core = new T.Mesh(star, light); core.scale.set(1, 1, .32);
  disc.add(face, new T.Mesh(rim, metal), core); coin.add(disc); object.add(coin);
  const halos = [.25, .31].map((r, i) => { const mesh = new T.Mesh(own.keep(new T.TorusGeometry(r, .010, 6, 48)), light); mesh.rotation.y = i ? .9 : -.9; coin.add(mesh); return mesh; });
  const parts: Part[] = [flash(stage, cast - .02, from, GOLD, .85), flash(stage, open, to, GOLD, 1.5, .22), smokeRing(stage, open, to)];
  if (!calm) { const trail = comet(at, cast, open, .17, [GOLD, GOLD_WARM], .14); object.add(trail.object); parts.push(t => trail.update(t)); own.keep(trail); }
  // The bands carry signs, so one sees them turn.
  const signs = own.keep(bandTexture()), bands = [{ y: .56, r: .31, lean: .16, way: 1 }, { y: .98, r: .36, lean: -.13, way: -1 }, { y: 1.34, r: .40, lean: .10, way: 1 }].map((b, i) => {
    const look = own.keep(new T.MeshBasicMaterial({ map: signs, transparent: true, side: T.DoubleSide, depthWrite: false, toneMapped: false })), group = new T.Group(), band = new T.Mesh(own.keep(new T.CylinderGeometry(1, 1, .11, 48, 1, true)), look);
    const edges = [-1, 1].map(s => { const e = new T.Mesh(own.keep(new T.TorusGeometry(1, .020, 6, 48)), metal); e.rotation.x = Math.PI / 2; e.position.y = .058 * s; return e; });
    group.add(band, ...edges); object.add(group); return { ...b, group, band, look, edges, delay: i * .03 };
  });
  const spot = new T.Vector3();
  parts.push(t => {
    coin.visible = t >= cast - .05 && t < open; if (coin.visible) { at(t, coin.position); coin.scale.setScalar(ease((t - cast + .05) / .06)); if (!calm) { disc.rotation.y = Math.PI / 2 + Math.sin(t * 34) * .9; halos[0].rotation.x = t * 16; halos[1].rotation.x = -t * 13; } else disc.rotation.y = 1.1; }
    chest(scene, t, spot);
    for (const b of bands) {
      const u = (t - open - b.delay) / .13, off = (t - end) / .16; b.group.visible = u >= 0 && off < 1 && stage.fight?.caught !== false; if (!b.group.visible) continue;
      const shut = calm ? 1 : ease(u), snap = calm ? 0 : Math.max(0, 1 - Math.abs(u - 1.15) * 2.4) * .07, burst = ease(off), r = b.r * (lerp(2.5, 1, shut) - snap) * (1 + .9 * burst);
      b.group.position.set(spot.x, lerp(1.16, b.y, shut), spot.z); b.group.scale.set(r, 1, r); b.group.rotation.set(b.lean, 0, lerp(b.lean * 5, b.lean * .6, shut));
      if (!calm) { b.band.rotation.y = b.way * (t - open) * 2.6; b.group.position.y += Math.sin(t * 7 + b.y * 5) * .008; }
      b.look.opacity = Math.min(1, u * 3) * (1 - burst); for (const e of b.edges) e.visible = off < .25;
    }
  });
  const spark = glow(own, GOLD_LIGHT);
  parts.push(bits(stage, { t: open, at: to, count: 30, speed: 2.4, up: .6, life: .45, size: .026, look: spark, long: 5, seed: 5 }));
  parts.push(bits(stage, { t: end, at: new T.Vector3(to.x, .98, to.z), count: 46, speed: 2.1, up: .9, life: .5, size: .028, look: spark, long: 4, seed: 6 }));
  return parts;
}
/** A thin ring of light that opens towards the camera. */
function smokeRing({ own, object, calm }: Stage, t: number, at: T.Vector3): Part {
  const look = glow(own, GOLD_LIGHT), ring = new T.Mesh(own.keep(new T.RingGeometry(.88, 1, 48)), look); ring.position.copy(at); ring.rotation.y = -Math.PI / 2; object.add(ring);
  return now => { const u = (now - t) / .22; ring.visible = !calm && u >= 0 && u < 1; if (ring.visible) { ring.scale.setScalar(.12 + .55 * ease(u)); look.opacity = .8 * (1 - u) ** 1.5; } };
}
/** Signs of a binding spell on a band of gold. */
function bandTexture() {
  const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 64; const ctx = canvas.getContext("2d")!, random = randomFrom(21);
  ctx.fillStyle = "rgba(255,190,60,.80)"; ctx.fillRect(0, 0, 1024, 64); ctx.strokeStyle = "#fffbe0"; ctx.lineWidth = 6; ctx.lineCap = ctx.lineJoin = "round";
  for (let i = 0; i < 24; i++) {
    const x = i * 1024 / 24 + 21; ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, 52);
    for (let k = 0; k < 2; k++) { const y = 16 + 28 * random(), d = random() < .5 ? -1 : 1; ctx.moveTo(x, y); ctx.lineTo(x + 11 * d, y + (random() < .5 ? -9 : 9)); }
    ctx.stroke();
  }
  const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace; texture.wrapS = T.RepeatWrapping; return texture;
}

/** Goldstatue: a golden guardian with shield and spear rises out of the ground in a beam of light and bursts into coins. */
export function goldStatue(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, end } = scene, z = 1.1, metal = gold(own, .26), deep = own.keep(new T.MeshStandardMaterial({ color: 0xc87a16, roughness: .38, metalness: .4, emissive: 0x7a4200, emissiveIntensity: .25 }));
  const all = new T.Group(); all.position.set(0, 0, z); object.add(all);
  const solid = (shape: T.BufferGeometry, look: T.Material, x: number, y: number, d: number) => { const m = new T.Mesh(own.keep(shape), look); m.position.set(x, y, d); m.castShadow = true; all.add(m); return m; };
  solid(new T.CylinderGeometry(.40, .46, .10, 8), deep, 0, .05, 0); solid(new T.CylinderGeometry(.33, .37, .10, 8), metal, 0, .15, 0);
  // The guardian is one of the base humans in the guard of the Garde, cast in gold.
  const man = riggedFigure(characterKit(), "rig_malik", 0, GOLD, 1.55);
  if (stage.guard) man.preview(stage.guard); man.pose(0, 0); man.group.position.y = .20;
  man.group.traverse(o => { const mesh = o as T.Mesh; if (mesh.isMesh) { mesh.castShadow = true; mesh.material = Array.isArray(mesh.material) ? mesh.material.map(() => metal) : metal; } });
  all.add(man.group); own.keep(man);
  // Shield of the sun in front, the spear beside it.
  const shield = new T.Group(); shield.position.set(-.10, 1.02, .36); shield.rotation.set(.05, .1, 0); all.add(shield);
  const part = (shape: T.BufferGeometry, look: T.Material, y = 0, d = 0) => { const m = new T.Mesh(own.keep(shape), look); m.position.set(0, y, d); m.castShadow = true; shield.add(m); return m; };
  const dome = part(new T.SphereGeometry(.62, 28, 10, 0, Math.PI * 2, 0, .62), metal, 0, -.50); dome.rotation.x = Math.PI / 2; (metal as T.MeshStandardMaterial).side = T.DoubleSide;
  part(new T.TorusGeometry(.36, .028, 8, 36), deep, 0, .005); part(new T.TorusGeometry(.15, .016, 6, 28), deep, 0, .105);
  for (let i = 0; i < 8; i++) { const ray = part(new T.ConeGeometry(.026, .16, 4), deep), a = i * Math.PI / 4; ray.position.set(Math.cos(a) * .25, Math.sin(a) * .25, .075); ray.rotation.z = a - Math.PI / 2; }
  const spear = solid(new T.CylinderGeometry(.018, .018, 2.0, 8), deep, .30, 1.20, .16), tip = solid(new T.ConeGeometry(.055, .26, 4), metal, .30, 2.30, .16); tip.scale.z = .4; spear.castShadow = true;
  // Light out of the ground.
  const beamMap = own.keep(beamTexture()), beamLook = own.keep(new T.MeshBasicMaterial({ map: beamMap, color: GOLD_LIGHT, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false })), beam = new T.Mesh(own.keep(new T.CylinderGeometry(.50, .60, 2.5, 32, 1, true)), beamLook); beam.position.set(0, 1.25, z); object.add(beam);
  const top = new T.Vector3(0, 1.0, z), ground = new T.Vector3(0, .12, z), coin = own.keep(new T.CylinderGeometry(1, 1, .22, 12)), random = randomFrom(31);
  return [
    t => {
      const u = (t - cast) / .13; all.visible = u >= 0 && t < end; if (all.visible) { const up = calm ? 1 : ease(u), over = calm ? 0 : Math.sin(clamp((u - .7) / 1.1, 0, 1) * Math.PI) * .05; all.position.y = lerp(-2.3, 0, up) + over; const shake = calm ? 0 : smooth(t, end - .22, end) * .012; all.position.x = Math.sin(t * 190) * shake; }
      const b = (t - cast + .05) / .5; beam.visible = b >= 0 && b < 1; if (beam.visible) { beamLook.opacity = .8 * Math.min(1, b * 8) * (1 - b) ** 1.2; beam.scale.set(1 - .35 * b, 1, 1 - .35 * b); }
      metal.emissiveIntensity = .26 + (calm ? 0 : .9 * (1 - smooth(t, cast, cast + .35)) + 1.1 * smooth(t, end - .2, end));
    },
    shock(stage, cast, z, 1.0, GOLD_LIGHT, .4), smoke(stage, { t: cast, at: ground, color: 0xd9c08c, count: 16, size: .42, out: .75, up: .22, life: .7, seed: 32 }),
    bits(stage, { t: cast + .02, at: ground, count: 26, speed: 1.3, up: 2.6, life: .5, size: .026, look: glow(own, GOLD_LIGHT), long: 4, seed: 33 }),
    // Its time is over: the statue falls apart into coins.
    flash(stage, end, top, GOLD, 2.2, .22), shock(stage, end, z, 1.1, GOLD, .35),
    bits(stage, { t: end, at: () => new T.Vector3((random() - .5) * .5, .15 + random() * 1.7, z + (random() - .5) * .5), count: 90, speed: 1.5, up: 1.5, life: .7, size: .050, heavy: 1.1, shape: coin, look: metal, seed: 34 })
  ];
}

/** Goldsturz: falls like a comet of gold, fist first, and breaks the ground. */
export function goldDive(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, lands = scene.lands!, fist = wayOf(stage, hand(stage.figure, "R"), 0, lands), body = wayOf(stage, find(stage.figure, "Hips", "pelvis"), 0, lands), down = fist(lands, new T.Vector3()).clone(), at = new T.Vector3(0, .04, down.z), parts: Part[] = [];
  // The fall begins with the clip: the tail reaches back to where the figure hung in the air.
  const before = (way: (t: number, out: T.Vector3) => T.Vector3) => (t: number, out: T.Vector3) => { way(Math.max(0, t), out); if (t < 0) { const [z, y] = scene.way!(0), [z1, y1] = scene.way!(.03); out.z += (z1 - z) / .03 * t; out.y += (y1 - y) / .03 * t; } };
  const above = stage.fight ? (way: (t: number, out: T.Vector3) => T.Vector3) => (t: number, out: T.Vector3) => { way(t, out); } : before;
  if (!calm) for (const [way, size, reach] of [[body, .27, .10], [fist, .21, .08]] as const) { const tail = comet(above(way), -.2, lands, size, [GOLD, GOLD_WARM], reach); object.add(tail.object); own.keep(tail); parts.push(t => tail.update(t)); }
  const hole = crater({ t: lands, x: 0, z: down.z, size: .42, bare: Boolean(stage.fight) }, 9, calm); object.add(hole.object); own.keep(hole);
  parts.push(t => hole.update(t), flash(stage, lands, at.clone().setY(.25), GOLD, 1.7, .2), shock(stage, lands, down.z, 1.5, GOLD, .4), bits(stage, { t: lands, at, count: 44, speed: 2.2, up: 2.6, life: .55, size: .030, look: glow(own, GOLD_LIGHT), long: 5, seed: 41 }));
  if (scene.foe) parts.push(flash(stage, scene.hit, chest(scene, scene.hit, new T.Vector3()).setY(1.45), GOLD, .9, .12));
  return parts;
}

// ---- Schattenklan --------------------------------------------------------------------------------

/** The sickle at the end of the chain: a dark crescent with a violet edge, its points towards the thrower (local -X). */
function sickle(own: Own) {
  const group = new T.Group(), steel = darkSteel(own), blades = blade(own, steel);
  const shaft = new T.Mesh(own.keep(new T.CylinderGeometry(.020, .026, .20, 8)), steel); shaft.rotation.z = Math.PI / 2; shaft.position.x = .04;
  const eye = new T.Mesh(own.keep(new T.TorusGeometry(.036, .012, 6, 16)), steel); eye.position.x = -.085;
  group.add(blades, shaft, eye); return group;
}

/** Schattenkette: the sickle whirls at the hand, shoots out on a chain of links, hooks the opponent and is hauled back. */
export function chainHook(stage: Stage): Part[] {
  const { own, object, scene, figure, calm } = stage, { cast, hit, end } = scene, { fight } = stage, wrist = hand(figure, "R"), gone = end + .20, links = fight ? 100 : 56, pitch = .084;
  const steel = own.keep(new T.MeshStandardMaterial({ color: 0x4a3d6b, roughness: .26, metalness: .45, emissive: 0x2a1050, emissiveIntensity: .4 })), link = own.keep(new T.TorusGeometry(.036, .0135, 6, 14)); link.scale(1.62, 1, 1);
  const chain = own.keep(new T.InstancedMesh(link, steel, links)); chain.frustumCulled = false; chain.castShadow = true; object.add(chain);
  const head = sickle(own); object.add(head);
  const aura = tube(own, object, VIOLET, 40, 8), dark = tube(own, object, SHADOW, 40, 8);
  const from = new T.Vector3(), tip = new T.Vector3(), aim = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3(), along = new T.Vector3(), side = new T.Vector3(1, 0, 0), over = new T.Vector3(), m = new T.Matrix4(), roll = new T.Quaternion(), turn = new T.Quaternion(), one = new T.Vector3(1, 1, 1), X = new T.Vector3(1, 0, 0);
  const whirl = (t: number, out: T.Vector3) => { const r = .36 * smooth(t, .02, .15), a = 1.9 - (cast - t) * -30; return out.set(-.10, Math.sin(a) * r, Math.cos(a) * r); };
  // How far the chain swings to and fro: snaking on its way, trembling once it is taut.
  const swing = (t: number) => t < hit ? .10 * (1 - .75 * smooth(t, cast, hit)) : t < end ? .022 * Math.exp(-(t - hit) * 16) : .07 * smooth(t, end, gone);
  const curve = (t: number, s: number, out: T.Vector3) => { out.copy(tip).lerp(from, s); const w = swing(t) * Math.sin(Math.PI * s); out.y += w * Math.sin(s * 15 - t * 55) - (t > end ? .22 * Math.sin(Math.PI * s) * smooth(t, end, gone) : 0); out.x += w * Math.cos(s * 13 - t * 47); return out; };
  const draw: Part = t => {
    const seen = t > .03 && t < gone && Boolean(wrist) && !(calm && t < cast); chain.visible = head.visible = aura.mesh.visible = dark.mesh.visible = seen; if (!seen) return;
    place(wrist, from); if (fight?.on) object.worldToLocal(from);
    chest(scene, t, aim); aim.z -= .13; aim.y += .06;
    if (t < cast) { whirl(t, tip).add(from); along.subVectors(tip, from); if (along.lengthSq() < 1e-6) along.set(0, 0, 1); along.normalize(); }
    else if (t < hit) { const u = fight ? Math.min(1, (t - cast) / .05) : (t - cast) / (hit - cast); whirl(cast, tip).add(from); tip.lerp(aim, u); along.set(0, 0, 1); }
    else if (t < end) { tip.copy(aim); along.set(0, 0, 1); }
    else { const u = ease((t - end) / (gone - end)); tip.copy(aim).lerp(from, u); along.set(0, -.6 * u, 1).normalize(); }
    // The blade: turning while it whirls, then hooked behind what it caught.
    over.crossVectors(along, side).normalize(); m.makeBasis(along, over, q.crossVectors(along, over)); head.quaternion.setFromRotationMatrix(m);
    head.position.copy(tip); head.scale.setScalar(t < cast ? smooth(t, .03, .12) : t > end ? 1 - .8 * smooth(t, end, gone) : 1);
    if (!calm && t >= cast && t < hit) head.quaternion.multiply(roll.setFromAxisAngle(X, (t - cast) * 40));
    // Links lie one behind the other from the blade to the hand, each turned a quarter against the last.
    const n = 48; let length = 0; const steps: number[] = [0]; curve(t, 0, p);
    for (let i = 1; i <= n; i++) { curve(t, i / n, q); length += q.distanceTo(p); steps.push(length); p.copy(q); }
    let k = 1;
    for (let i = 0; i < links; i++) {
      const d = .10 + (i + .5) * pitch; if (d > length) { chain.setMatrixAt(i, HIDDEN); continue; }
      while (k < n && steps[k] < d) k++;
      const s = (k - 1 + (d - steps[k - 1]) / Math.max(1e-6, steps[k] - steps[k - 1])) / n; curve(t, s, p); curve(t, Math.min(1, s + .01), q); along.subVectors(p, q); if (along.lengthSq() < 1e-10) along.set(0, 0, 1); along.normalize();
      turn.setFromUnitVectors(X, along).multiply(roll.setFromAxisAngle(X, (i % 2 ? .25 : .75) * Math.PI)); chain.setMatrixAt(i, m.compose(p, turn, one));
    }
    chain.instanceMatrix.needsUpdate = true;
    const lit = (t < cast ? .5 * smooth(t, .03, cast) : 1) * (1 - smooth(t, end, gone)), wave = (s: number, b: number) => calm ? 1 : 1 + .35 * Math.sin(s * 26 + t * 60 + b);
    dark.set((s, out) => curve(t, s, out), s => .072 * wave(s, 0) * (.6 + .4 * (1 - s)), () => .30 * lit); aura.set((s, out) => curve(t, s, out), s => .115 * wave(s, 2) * (.55 + .45 * (1 - s)), s => .17 * lit * (1 - .5 * s));
  };
  const middle = chest(scene, hit, new T.Vector3()).setZ(scene.foe!.at - .2), parts: Part[] = [draw];
  stage.sample(cast); const start = place(wrist, new T.Vector3()).clone();
  // In a fight the opponent stands nearer or further away.
  const there = moved(stage, (g, f) => { g.position.z = f.mark - middle.z; g.visible = f.caught; });
  // Smoke comes off the chain where it was thrown and hauled back.
  for (let i = 0; i < 6; i++) parts.push(smoke(moved(stage, (g, f) => { g.position.z = (f.far - middle.z) * i / 5; }), { t: cast + i * .012, at: start.clone().lerp(middle, i / 5), color: i % 2 ? SHADOW : SHADOW_MID, count: 4, size: .30, out: .12, up: .06, life: .45, opacity: .45, seed: 51 + i }));
  parts.push(smoke(stage, { t: .05, at: start.clone().add(q.set(0, -.05, -.25)), color: SHADOW_MID, count: 6, size: .24, out: .22, up: .15, life: .35, opacity: .55, seed: 58 }));
  parts.push(flash(there, hit, middle, VIOLET, 1.1, .16), bits(there, { t: hit, at: middle, count: 26, speed: 2.4, up: .4, life: .35, size: .026, along: new T.Vector3(0, .2, -1.2), look: glow(own, VIOLET_LIGHT), long: 5, seed: 59 }));
  const near = chest(scene, end, new T.Vector3()); parts.push(smoke(moved(stage, (g, f) => { g.position.z = f.far - scene.foe!.at; g.visible = f.caught; }), { t: end, at: near.setY(.10), color: 0xb9a98c, count: 8, size: .26, out: .35, up: .10, life: .45, opacity: .6, seed: 60 }));
  return parts;
}

/** Schattenfontäne: a shadow runs along the floor, a sign opens under the opponent, then the pillar breaks out of it. */
export function shadowGeyser(here: Stage): Part[] {
  // In a fight everything around the opponent stands where the rules mark the ground.
  const at = here.scene.foe!.at, stage = moved(here, (g, f) => { g.position.z = f.far - at; });
  const { own, object, scene, calm } = stage, { cast, hit, end } = scene, z = scene.foe!.at, fade = .30, high = 2.75;
  stage.sample(cast); const palm = place(hand(stage.figure, "R"), new T.Vector3()).clone();
  // Crack of shadow from the hand to the opponent.
  const runLook = own.keep(new T.MeshBasicMaterial({ color: SHADOW, transparent: true, depthWrite: false, toneMapped: false })), edgeLook = glow(own, VIOLET), random = randomFrom(71), n = 14, z0 = palm.z + .05;
  const jag = Array.from({ length: n + 1 }, (_, i) => ({ z: lerp(z0, z, i / n), x: i && i < n ? (random() - .5) * .16 : 0, w: .055 + .035 * random() }));
  const strip = (wide: number) => { const at: number[] = [], index: number[] = []; jag.forEach((j, i) => { at.push(j.x - j.w * wide, 0, j.z, j.x + j.w * wide, 0, j.z); if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }); const g = own.keep(new T.BufferGeometry()); g.setAttribute("position", new T.Float32BufferAttribute(at, 3)); g.setIndex(index); return g; };
  const crack = new T.Mesh(strip(1), runLook), rim = new T.Mesh(strip(1.9), edgeLook); crack.position.y = .014; rim.position.y = .011; for (const c of [crack, rim]) { (c.material as T.MeshBasicMaterial).side = T.DoubleSide; here.object.add(c); }
  here.fight?.before.push(() => { const k = Math.max(.02, (here.fight!.far - z0) / (z - z0)); for (const c of [crack, rim]) { c.scale.z = k; c.position.z = z0 * (1 - k); } });
  // The sign: a dark pool with a turning whirl, flames of shadow licking out of it.
  const pool = new T.Group(); pool.position.set(0, .016, z); object.add(pool);
  const whirlLook = own.keep(new T.MeshBasicMaterial({ map: own.keep(whirlTexture()), transparent: true, depthWrite: false, toneMapped: false })), whirl = new T.Mesh(own.keep(new T.CircleGeometry(.62, 40)), whirlLook); whirl.rotation.x = -Math.PI / 2; pool.add(whirl);
  const lick = own.keep(new T.ConeGeometry(.055, 1, 5)); lick.translate(0, .5, 0); const lickLook = own.keep(new T.MeshBasicMaterial({ color: SHADOW_MID, transparent: true, opacity: .9, toneMapped: false })), licks = own.keep(new T.InstancedMesh(lick, lickLook, 16)); licks.frustumCulled = false; pool.add(licks);
  // The pillar: a dark core, two sheaths of violet wisps turning against each other, ribbons around it.
  const pillar = new T.Group(); pillar.position.set(0, 0, z); object.add(pillar);
  const profile = (k: number) => Array.from({ length: 13 }, (_, i) => { const s = i / 12; return new T.Vector2(k * (.30 + .26 * (1 - s) ** 5 + .06 * s ** 2 + .02 * Math.sin(s * 19)) * (1 - .55 * s ** 9), s); });
  const layers = [{ k: .88, color: SHADOW, alpha: .94, map: undefined, spin: 0, rise: 0 }, { k: 1.06, color: VIOLET, alpha: .95, map: swirlTexture(72), spin: 1.9, rise: 4.2 }, { k: 1.26, color: SHADOW_MID, alpha: .85, map: swirlTexture(73, 18), spin: -1.3, rise: 3.0 }, { k: 1.38, color: VIOLET_LIGHT, alpha: .75, map: swirlTexture(74, 9), spin: 2.6, rise: 5.5 }].map(l => {
    if (l.map) { own.keep(l.map); l.map.repeat.set(2, 1.4); }
    const look = own.keep(new T.MeshBasicMaterial({ color: l.color, map: l.map ?? null, vertexColors: true, transparent: true, depthWrite: false, side: l.map ? T.DoubleSide : T.FrontSide, toneMapped: false })), shape = own.keep(new T.LatheGeometry(profile(l.k), 28)), at = shape.attributes.position, mesh = new T.Mesh(shape, look);
    // The upper end is not cut off, it dissolves.
    shape.setAttribute("color", new T.BufferAttribute(Float32Array.from({ length: at.count * 4 }, (_, i) => i % 4 < 3 ? 1 : 1 - smooth(at.getY(i >> 2), .66, 1)), 4));
    mesh.renderOrder = l.map ? 2 : 1; pillar.add(mesh); return { ...l, look, mesh };
  });
  const tongues = Array.from({ length: 7 }, (_, i) => ({ body: tube(own, pillar, i % 2 ? VIOLET : SHADOW, 26, 6), a: i / 7 * Math.PI * 2, r: .34 + .10 * random(), top: 1.0 + .22 * random(), wind: (i % 2 ? 1 : -1) * (3.2 + 1.4 * random()) }));
  const crown = Array.from({ length: 11 }, (_, i) => ({ body: tube(own, pillar, i % 2 ? SHADOW : VIOLET, 14, 6), a: i / 11 * Math.PI * 2 + .4 * random(), out: .22 + .30 * random(), up: .34 + .36 * random() }));
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s3 = new T.Vector3(), out1 = new T.Vector3(), tilt = new T.Vector3();
  const hole = crater({ t: hit, x: 0, z, size: .36, hole: true, bare: Boolean(stage.fight) }, 13, calm); object.add(hole.object); own.keep(hole);
  const base = new T.Vector3(0, .12, z), parts: Part[] = [t => {
    const run = calm ? 1 : clamp((t - cast + .02) / .07, 0, 1), dry = 1 - smooth(t, hit - .02, hit + .22); crack.visible = rim.visible = t >= cast - .02 && dry > 0; const shown = Math.max(1, Math.round(run * n)) * 6; for (const c of [crack, rim]) c.geometry.setDrawRange(0, shown); runLook.opacity = .92 * dry; edgeLook.opacity = .85 * dry;
    const open = calm ? 1 : ease((t - cast - .03) / .16), shut = 1 - smooth(t, end + .10, end + fade + .15); pool.visible = t >= cast + .03 && shut > 0;
    if (pool.visible) {
      whirl.scale.setScalar(Math.max(.01, open * (1 + (calm ? 0 : .05 * Math.sin(t * 40) * (t < hit ? 1 : 0))))); if (!calm) whirl.rotation.z = (t - cast) * 9; whirlLook.opacity = shut;
      licks.visible = t < hit + .06; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + (calm ? 0 : t * 1.6), r = .47 * open, tall = (.14 + .30 * smooth(t, cast, hit) * (.6 + .4 * Math.sin(i * 2.4 + (calm ? 0 : t * 31)))) * open; p.set(Math.cos(a) * r, 0, Math.sin(a) * r); tilt.set(Math.cos(a) * .3, 1, Math.sin(a) * .3).normalize(); q.setFromUnitVectors(UP, tilt); licks.setMatrixAt(i, m.compose(p, q, s3.set(1, tall, 1))); } licks.instanceMatrix.needsUpdate = true;
    }
    const u = (t - hit) / .09, off = clamp((t - end) / fade, 0, 1); pillar.visible = u >= 0 && off < 1; if (!pillar.visible) return;
    const up = calm ? 1 : ease(u), wide = (calm ? 1 : 1.35 - .35 * ease((t - hit) / .16)) * (1 - .55 * ease(off));
    for (const l of layers) { l.mesh.scale.set(wide, high * up, wide); if (l.map) { l.map.offset.set(calm ? 0 : (t - hit) * l.spin, calm ? 0 : -(t - hit) * l.rise); } l.look.opacity = l.alpha * (1 - off) ** (l.map ? .8 : 1.6); }
    for (const g of tongues) g.body.set((s, out) => { const a = g.a + s * g.wind + (calm ? 0 : (t - hit) * 9 * Math.sign(g.wind)), r = (g.r + .16 * (1 - s) ** 3 + .10 * s) * wide * (1 + .5 * off); out.set(Math.cos(a) * r, s * high * g.top * up, Math.sin(a) * r); }, s => .042 * Math.sin(Math.PI * Math.min(1, s * 1.04 + .02)) ** .6 * (1 - .4 * s), s => .92 * (1 - off) * (1 - s ** 4));
    // On top it falls apart into tongues that bend outwards.
    for (const c of crown) c.body.set((s, out) => { const a = c.a + (calm ? 0 : (t - hit) * 4), r = (.20 + c.out * s * s) * wide; out1.set(Math.cos(a) * r, high * up * .93 + c.up * (s - .55 * s * s) * 1.6, Math.sin(a) * r); out.copy(out1); }, s => .058 * (1 - s) ** .8 * wide + .003, s => .9 * (1 - off) * (1 - s ** 2));
  }];
  parts.push(t => hole.update(t));
  if (!calm) parts.push(smoke(here, { t: cast - .06, at: palm.clone().setY(.10), color: SHADOW_MID, count: 8, size: .24, out: .28, up: .12, life: .45, seed: 75 }));
  parts.push(flash(stage, hit, base.clone().setY(.35), VIOLET, 2.0, .2), shock(stage, hit, z, 1.35, VIOLET, .36));
  parts.push(smoke(stage, { t: hit + .02, at: base, color: SHADOW, count: 18, size: .44, out: .75, up: .35, life: .85, seed: 76 }), smoke(stage, { t: end - .02, at: new T.Vector3(0, 1.5, z), color: SHADOW_MID, count: 16, size: .60, out: .34, up: .55, life: .6, tall: 2.1, opacity: .65, seed: 77 }));
  parts.push(bits(stage, { t: hit, at: base, count: 34, speed: 1.7, up: 4.6, life: .7, size: .028, look: glow(own, VIOLET_LIGHT), long: 5, seed: 78 }));
  return parts;
}
/** A whirl seen from above: dark in the middle, arms of violet, a bright rim. */
function whirlTexture() {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256; const ctx = canvas.getContext("2d")!, fill = ctx.createRadialGradient(128, 128, 0, 128, 128, 126);
  for (const [at, c] of [[0, "rgba(10,4,22,1)"], [.7, "rgba(24,10,44,.96)"], [.86, "rgba(60,24,110,.9)"], [1, "rgba(60,24,110,0)"]] as const) fill.addColorStop(at, c);
  ctx.fillStyle = fill; ctx.fillRect(0, 0, 256, 256); ctx.lineCap = "round";
  for (let arm = 0; arm < 5; arm++) for (const [w, c] of [[13, "rgba(120,50,220,.45)"], [5, "rgba(190,120,255,.95)"]] as const) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i <= 30; i++) { const s = i / 30, a = arm / 5 * Math.PI * 2 + s * 3.4, r = 14 + 88 * s; ctx[i ? "lineTo" : "moveTo"](128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } ctx.stroke(); }
  for (const [w, c] of [[14, "rgba(140,60,255,.5)"], [5, "rgba(220,170,255,1)"]] as const) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(128, 128, 106, 0, Math.PI * 2); ctx.stroke(); }
  const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace; return texture;
}

/** Schattensprung: sinks into itself, is gone in smoke, comes down out of a second cloud with a shadow behind the heel. */
export function portKick(stage: Stage): Part[] {
  const { own, scene, calm } = stage, [away, back] = scene.hidden!, lands = scene.lands!, [x, high] = scene.way!(back + .002), here = new T.Vector3(0, .85, 0), there = new T.Vector3(0, high + .85, x), parts: Part[] = [];
  // In a fight it begins in the air and comes out over the opponent, wherever that one stands.
  const start = moved(stage, (g, f) => { g.position.y = f.lift; }), over = moved(stage, (g, f) => { g.position.z = f.far - x; });
  // What stays for a blink: the shadow of the figure, drawn together to a line.
  const shade = ({ object }: Stage, at: T.Vector3, t: number, life: number, opening: boolean): Part => {
    const map = own.keep(cloudTexture()), make = (c: number, w: number) => { const look = own.keep(new T.SpriteMaterial({ map, color: c, transparent: true, depthWrite: false, toneMapped: false })), s = new T.Sprite(look); s.position.copy(at); object.add(s); return { s, look, w }; }, both = [make(VIOLET, 1.25), make(SHADOW, 1), make(SHADOW, .8)];
    return now => { const u = (now - t) / life; for (const { s, look, w } of both) { s.visible = u >= 0 && u < 1; if (!s.visible) continue; const k = opening ? ease(u * 2) : 1 - ease(u) * .9; s.scale.set(1.15 * w * (calm ? 1 : Math.max(.06, k)), 2.1 * w * (calm ? 1 : opening ? .7 + .3 * k : 1 + .5 * ease(u)), 1); look.opacity = Math.min(1, (1 - u) * 2.2); } };
  };
  const ring = ({ object }: Stage, t: number, at: T.Vector3): Part => { const look = glow(own, VIOLET), mesh = new T.Mesh(own.keep(new T.TorusGeometry(1, .022, 6, 48)), look); mesh.rotation.x = Math.PI / 2; mesh.position.copy(at); object.add(mesh); return now => { const u = (now - t) / .26; mesh.visible = !calm && u >= 0 && u < 1; if (mesh.visible) { mesh.scale.setScalar(.25 + .75 * ease(u)); look.opacity = .9 * (1 - u); } }; };
  parts.push(shade(start, here, away - .05, .16, false), shade(over, there, back - .045, .16, true), ring(start, away, here), ring(over, back - .02, there));
  parts.push(smoke(start, { t: away - .04, at: here, color: SHADOW, count: 22, size: .72, out: .42, up: .25, life: .6, tall: 1.2, opacity: .8, seed: 81 }), smoke(start, { t: away, at: here, color: VIOLET, count: 6, size: .30, out: .45, up: .45, life: .4, tall: 1.2, opacity: .5, seed: 82 }));
  parts.push(smoke(over, { t: back - .045, at: there, color: SHADOW, count: 20, size: .70, out: .45, up: -.10, life: .55, tall: 1.1, opacity: .8, seed: 83 }));
  const spark = glow(own, VIOLET_LIGHT); parts.push(bits(start, { t: away, at: here, count: 22, speed: 1.8, up: .5, life: .4, size: .024, look: spark, long: 5, seed: 84 }), bits(over, { t: back - .02, at: there, count: 22, speed: 2, up: 0, life: .4, size: .024, look: spark, long: 5, seed: 85 }));
  if (!calm) for (const [side, size] of [["R", .20], ["L", .11]] as const) { const fall = comet(wayOf(stage, foot(stage.figure, side), back + .01, lands), back + .01, lands, size, [0x5a21a8, VIOLET_LIGHT], .13); stage.object.add(fall.object); own.keep(fall); parts.push(t => fall.update(t)); }
  if (scene.foe) { const at = chest(scene, scene.hit, new T.Vector3()).setY(1.55); parts.push(flash(stage, scene.hit, at, VIOLET, 1.2, .16), bits(stage, { t: scene.hit, at, count: 24, speed: 2.3, up: .4, life: .35, size: .026, look: spark, long: 5, seed: 86 })); }
  parts.push(smoke(over, { t: lands, at: new T.Vector3(0, .08, x), color: SHADOW_MID, count: 12, size: .32, out: .55, up: .12, life: .5, opacity: .75, seed: 87 }), shock(over, lands, x, .9, VIOLET, .28));
  return parts;
}

// ---- both factions -------------------------------------------------------------------------------

/** Vorstoß and Ausweichschritt: dust from the foot that pushes off, streaks along the floor, dust where it brakes. */
function steps(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, way = scene.way!, far = way(9)[0], dir = Math.sign(far), push = foot(stage.figure, dir > 0 ? "R" : "L");
  stage.sample(.034); const from = place(push, new T.Vector3()).clone().setY(.07), dust = 0xd8c6a0;
  const parts: Part[] = [smoke(stage, { t: .02, at: from, color: dust, count: 14, size: .30, out: .32, up: .20, life: .55, opacity: .8, seed: 91 }), smoke(stage, { t: .10, at: new T.Vector3(0, .06, far * .5), color: dust, count: 7, size: .20, out: .16, up: .10, life: .45, opacity: .6, seed: 92 }), smoke(stage, { t: scene.end, at: new T.Vector3(0, .06, far * .72), color: dust, count: 9, size: .22, out: .22, up: .10, life: .45, opacity: .65, seed: 93 })];
  if (calm) return parts;
  // Air that is torn along: thin streaks behind the body.
  const random = randomFrom(94), streaks = Array.from({ length: 7 }, (_, i) => ({ body: tube(own, object, 0xffffff, 12, 5), y: .25 + 1.25 * i / 6, x: (random() - .5) * .5, late: .02 * random(), long: .45 + .5 * random() }));
  parts.push(t => { for (const s of streaks) { const u = (t - .03 - s.late) / .24, seen = u > 0 && u < 1; s.body.mesh.visible = seen; if (!seen) continue; const head = way(t)[0] - dir * .22, tail = Math.min(Math.abs(head), s.long); s.body.set((k, out) => out.set(s.x, s.y, head - dir * tail * k), k => .010 * (1 - k) + .001, k => .6 * (1 - k) * Math.sin(Math.PI * u)); } });
  return parts;
}

/** The ultis come from the game: ultiStage.ts. */
const MAKE: Record<Exclude<SpecialId, "sunAnvil" | "thousandBlades" | "hellEmbrace">, (stage: Stage) => Part[]> = { goldBind, goldStatue, goldDive, chainHook, shadowGeyser, portKick, shadowMoon, dashStep: steps, backStep: steps,
  goldCoin, goldShield, goldCrown, shadowBlade, shadowSlide, shadowStep, fireHook, fireStar, goldFist, thousandShadows, statueFinish, shadowMaw };

/** `sample` poses the figures at a timeline position (s) and updates their world matrices. */
export function createSpecial(parent: T.Object3D, id: keyof typeof MAKE, scene: SpecialScene, actors: Actors, sample: (t: number) => void, calm: boolean): Effect {
  const own = owner(), object = new T.Group(); object.name = `Effekt ${id}`; parent.add(object);
  const parts = MAKE[id]({ ...actors, own, object, scene, sample, calm });
  return { object, update(t, eye) { for (const part of parts) part(t, eye); }, dispose() { object.removeFromParent(); own.dispose(); } };
}

import * as T from "three";
import { find, place } from "./fatality";
import { cloudTexture, comet, crater, ease, owner, randomFrom, type Effect } from "./impactEffects";
import { characterKit, riggedFigure } from "./riggedFigure";
import type { SpecialId, SpecialScene } from "./specialScene";

/**
 * Effects of Golden Kombat's special attacks in the pilot's preview: the Goldene Garde binds, guards and falls in gold,
 * the Schattenklan throws a chain of links, tears the ground open and vanishes in smoke. The clips carry the bodies
 * (src/figures/combatPilot6.json), specialScene.ts the moments of the rules. Like impactEffects.ts everything is a
 * function of the timeline position; `calm` (reduced motion) keeps what the attack is and drops what only moves.
 */
const GOLD = 0xffb52e, GOLD_DEEP = 0xd9860f, GOLD_LIGHT = 0xfff0ae, GOLD_WARM = 0xffd65a, SHADOW = 0x150b26, SHADOW_MID = 0x33204f, VIOLET = 0x9b45ff, VIOLET_LIGHT = 0xdcb0ff;
const UP = new T.Vector3(0, 1, 0), HIDDEN = new T.Matrix4().makeScale(0, 0, 0), clamp = T.MathUtils.clamp, smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
type Own = ReturnType<typeof owner>;
type Part = (t: number) => void;
/** Everything one special needs to draw itself; `group` stands and moves with the clip, hands and feet are read from it. */
interface Stage { own: Own; object: T.Group; scene: SpecialScene; figure: T.Object3D; sample: (t: number) => void; calm: boolean; guard?: T.AnimationClip }

// ---- small parts ---------------------------------------------------------------------------------

const glow = (own: Own, color: number, opacity = 1) => own.keep(new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
const gold = (own: Own, lit = .32) => own.keep(new T.MeshStandardMaterial({ color: GOLD, roughness: .3, metalness: .42, emissive: GOLD_DEEP, emissiveIntensity: lit }));
/** A round spot of light. */
function lightTexture() {
  const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = 64, ctx = canvas.getContext("2d")!, fill = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 1], [.25, .8], [.55, .28], [1, 0]]) fill.addColorStop(at, `rgba(255,255,255,${a})`);
  ctx.fillStyle = fill; ctx.fillRect(0, 0, size, size); return new T.CanvasTexture(canvas);
}
/** Slanted wisps that close around a tube; it turns by moving the texture. */
function swirlTexture(seed: number, wisps = 26) {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256; const ctx = canvas.getContext("2d")!, random = randomFrom(seed);
  ctx.lineCap = "round";
  for (let i = 0; i < wisps; i++) {
    const x = random() * 256, y = random() * 256, long = 70 + 120 * random(), wide = 4 + 16 * random();
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) for (const [w, a] of [[1, .16], [.55, .3], [.22, .75]]) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = wide * w; ctx.beginPath(); ctx.moveTo(x + dx, y + dy);
      ctx.quadraticCurveTo(x + dx + long * .5, y + dy - long * .25, x + dx + long, y + dy - long * .85); ctx.stroke();
    }
  }
  const texture = new T.CanvasTexture(canvas); texture.wrapS = texture.wrapT = T.RepeatWrapping; return texture;
}

/** Soft clouds that swell away from `at`. */
interface Smoke { t: number; at: T.Vector3; color: number; count: number; size: number; out: number; up: number; life: number; tall?: number; opacity?: number; seed: number }
function smoke({ own, object, calm }: Stage, s: Smoke): Part {
  const random = randomFrom(s.seed), map = own.keep(cloudTexture()), count = calm ? Math.ceil(s.count / 3) : s.count;
  const list = Array.from({ length: count }, (_, i) => {
    const look = own.keep(new T.SpriteMaterial({ map, color: new T.Color(s.color).multiplyScalar(.75 + .6 * random()), transparent: true, depthWrite: false, rotation: random() * 6, toneMapped: false })), sprite = new T.Sprite(look), a = (i + random()) / count * Math.PI * 2;
    object.add(sprite);
    return { sprite, look, from: new T.Vector3(s.at.x + Math.cos(a) * s.size * .3, s.at.y + (s.tall ?? 0) * (random() - .5), s.at.z + Math.sin(a) * s.size * .3), way: new T.Vector3(Math.cos(a) * s.out * (.5 + random()), s.up * (.3 + random()), Math.sin(a) * s.out * (.5 + random())), size: s.size * (.7 + .6 * random()), turn: (random() - .5) * 3, life: s.life * (.65 + .5 * random()), rest: look.rotation };
  });
  return now => {
    for (const p of list) {
      const u = (now - s.t) / p.life; p.sprite.visible = u >= 0 && u < 1; if (!p.sprite.visible) continue;
      const e = calm ? .5 : ease(u); p.sprite.position.copy(p.from).addScaledVector(p.way, e); p.sprite.scale.setScalar(p.size * (.5 + 1.0 * e));
      p.look.rotation = p.rest + p.turn * e; p.look.opacity = (s.opacity ?? .85) * Math.min(1, u * 14) * (1 - u) ** 1.3;
    }
  };
}

/** A flash of light at one place. */
function flash({ own, object, calm }: Stage, t: number, at: T.Vector3, color: number, size: number, life = .16): Part {
  const map = own.keep(lightTexture()), make = (c: number, k: number) => { const look = own.keep(new T.SpriteMaterial({ map, color: c, transparent: true, depthWrite: false, toneMapped: false })), s = new T.Sprite(look); s.position.copy(at); object.add(s); return { s, look, k }; };
  const both = [make(color, 1), make(0xffffff, .5)];
  return now => { const u = (now - t) / life; for (const { s, look, k } of both) { s.visible = !calm && u >= 0 && u < 1; if (s.visible) { s.scale.setScalar(size * k * (.6 + .8 * ease(u * 1.5))); look.opacity = (1 - u) ** 1.2; } } };
}

/** Splinters, sparks or coins thrown from `at`: they fly, fall and burn out. */
interface Bits { t: number; at: T.Vector3 | (() => T.Vector3); count: number; speed: number; up: number; life: number; size: number; along?: T.Vector3; heavy?: number; shape?: T.BufferGeometry; look: T.Material; long?: number; seed: number }
function bits({ own, object, calm }: Stage, b: Bits): Part {
  if (calm) return () => {};
  const random = randomFrom(b.seed), mesh = own.keep(new T.InstancedMesh(b.shape ?? own.keep(new T.OctahedronGeometry(1, 0)), b.look, b.count)); mesh.frustumCulled = false; object.add(mesh);
  const list = Array.from({ length: b.count }, () => {
    const a = random() * Math.PI * 2, h = random() * 2 - 1, r = Math.sqrt(1 - h * h), v = new T.Vector3(Math.cos(a) * r, h, Math.sin(a) * r).multiplyScalar(b.speed * (.35 + .9 * random())); v.y += b.up * (.4 + .8 * random());
    if (b.along) v.addScaledVector(b.along, .5 + random());
    return { from: typeof b.at === "function" ? b.at() : b.at.clone(), v, life: b.life * (.55 + .6 * random()), size: b.size * (.5 + .9 * random()), axis: new T.Vector3(random() - .5, random() - .5, random() - .5).normalize(), spin: 8 + 14 * random() };
  });
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), v = new T.Vector3(), s = new T.Vector3(), g = 9.81 * (b.heavy ?? .6);
  return now => {
    const t = now - b.t; mesh.visible = t >= 0 && t < b.life * 1.2; if (!mesh.visible) return;
    list.forEach((d, i) => {
      const u = t / d.life; if (u >= 1) { mesh.setMatrixAt(i, HIDDEN); return; }
      p.copy(d.from).addScaledVector(d.v, t * (1 - .35 * u)); p.y -= g / 2 * t * t; const k = d.size * (1 - u ** 3);
      if (p.y < k) p.y = k;
      if (b.long) { v.copy(d.v); v.y -= g * t; q.setFromUnitVectors(UP, v.normalize()); s.set(k * .5, k * b.long * (1 - .6 * u), k * .5); } else { q.setFromAxisAngle(d.axis, d.spin * t); s.setScalar(k); }
      mesh.setMatrixAt(i, m.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/** A ring of light that runs over the floor. */
function shock({ own, object, calm }: Stage, t: number, z: number, size: number, color: number, life = .32): Part {
  const look = glow(own, color), ring = new T.Mesh(own.keep(new T.RingGeometry(.84, 1, 56)), look); ring.rotation.x = -Math.PI / 2; ring.position.set(0, .024, z); object.add(ring);
  return now => { const u = (now - t) / life; ring.visible = !calm && u >= 0 && u < 1; if (ring.visible) { ring.scale.setScalar(size * (.25 + .85 * ease(u))); look.opacity = .9 * (1 - u); } };
}

/** A tube through moving points: `set` places it anew, with the radius and the strength along the way. */
function tube(own: Own, parent: T.Object3D, color: number, rows: number, sides = 8) {
  const shape = own.keep(new T.BufferGeometry()), position = new T.BufferAttribute(new Float32Array(rows * sides * 3), 3), shade = new T.BufferAttribute(new Float32Array(rows * sides * 4), 4), index: number[] = [], c = new T.Color(color);
  for (let r = 0; r + 1 < rows; r++) for (let k = 0; k < sides; k++) { const a = r * sides + k, b = r * sides + (k + 1) % sides; index.push(a, a + sides, b, b, a + sides, b + sides); }
  shape.setAttribute("position", position); shape.setAttribute("color", shade); shape.setIndex(index);
  const mesh = new T.Mesh(shape, own.keep(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); mesh.frustumCulled = false; parent.add(mesh);
  const points = Array.from({ length: rows }, () => new T.Vector3()), along = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), out = new T.Vector3();
  return {
    mesh,
    set(point: (s: number, out: T.Vector3) => void, radius: (s: number) => number, strength: (s: number) => number) {
      points.forEach((p, i) => point(i / (rows - 1), p));
      points.forEach((p, i) => {
        along.copy(points[Math.min(rows - 1, i + 1)]).sub(points[Math.max(0, i - 1)]); if (along.lengthSq() < 1e-10) along.set(0, 0, 1); along.normalize();
        u.set(1, 0, 0).addScaledVector(along, -along.x).normalize(); v.crossVectors(along, u);
        const s = i / (rows - 1), r = radius(s), a = strength(s);
        for (let k = 0; k < sides; k++) { const w = k / sides * Math.PI * 2, n = i * sides + k; out.copy(p).addScaledVector(u, Math.cos(w) * r).addScaledVector(v, Math.sin(w) * r); position.setXYZ(n, out.x, out.y, out.z); shade.setXYZW(n, c.r, c.g, c.b, a); }
      });
      position.needsUpdate = shade.needsUpdate = true;
    }
  };
}

const hand = (figure: T.Object3D, side: "L" | "R") => find(figure, `Hand${side}`, `hand_${side.toLowerCase()}`), foot = (figure: T.Object3D, side: "L" | "R") => find(figure, `Foot${side}`, `foot_${side.toLowerCase()}`);
/** Way of a bone between two times, sampled once. */
function wayOf(stage: Stage, bone: T.Object3D | undefined, from: number, to: number, steps = 40) {
  const way = Array.from({ length: steps + 1 }, (_, i) => { stage.sample(from + (to - from) * i / steps); return place(bone, new T.Vector3()).clone(); });
  return (t: number, out: T.Vector3) => { const f = clamp((t - from) / (to - from), 0, 1) * steps, i = Math.min(steps - 1, Math.floor(f)); return out.copy(way[i]).lerp(way[i + 1], f - i); };
}
const chest = (scene: SpecialScene, t: number, out: T.Vector3) => { const [z, y] = scene.foe?.way(t) ?? [0, 0]; return out.set(0, 1.16 + y, (scene.foe?.at ?? 1) + z); };

// ---- Goldene Garde -------------------------------------------------------------------------------

/** Goldbann: a coin of light flies out, opens into three bands that close around the opponent and burst when the spell ends. */
function goldBind(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, hit, end } = scene, from = new T.Vector3(), to = chest(scene, hit, new T.Vector3());
  stage.sample(cast); place(hand(stage.figure, "R"), from); from.z += .12;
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
      const u = (t - open - b.delay) / .13, off = (t - end) / .16; b.group.visible = u >= 0 && off < 1; if (!b.group.visible) continue;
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
function goldStatue(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, end } = scene, z = 1.1, metal = gold(own, .26), deep = own.keep(new T.MeshStandardMaterial({ color: 0xc87a16, roughness: .38, metalness: .4, emissive: 0x7a4200, emissiveIntensity: .25 }));
  const all = new T.Group(); all.position.set(0, 0, z); object.add(all);
  const solid = (shape: T.BufferGeometry, look: T.Material, x: number, y: number, d: number) => { const m = new T.Mesh(own.keep(shape), look); m.position.set(x, y, d); m.castShadow = true; all.add(m); return m; };
  solid(new T.CylinderGeometry(.40, .46, .10, 8), deep, 0, .05, 0); solid(new T.CylinderGeometry(.33, .37, .10, 8), metal, 0, .15, 0);
  // The guardian is one of the base humans in the guard of the Garde, cast in gold.
  const man = riggedFigure(characterKit(), "rig_jonas", 0, GOLD, 1.55);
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
/** Light that is strong at the ground and fades upwards, in stripes. */
function beamTexture() {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 128; const ctx = canvas.getContext("2d")!, random = randomFrom(12);
  for (let i = 0; i < 46; i++) { const x = random() * 256, w = 2 + 12 * random(), high = 128 * (.35 + .65 * random()), fill = ctx.createLinearGradient(0, 128, 0, 128 - high); fill.addColorStop(0, "rgba(255,255,255,.75)"); fill.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = fill; ctx.fillRect(x, 128 - high, w, high); }
  return new T.CanvasTexture(canvas);
}

/** Goldsturz: falls like a comet of gold, fist first, and breaks the ground. */
function goldDive(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, lands = scene.lands!, fist = wayOf(stage, hand(stage.figure, "R"), 0, lands), body = wayOf(stage, find(stage.figure, "Hips", "pelvis"), 0, lands), down = fist(lands, new T.Vector3()).clone(), at = new T.Vector3(0, .04, down.z), parts: Part[] = [];
  // The fall begins with the clip: the tail reaches back to where the figure hung in the air.
  const before = (way: (t: number, out: T.Vector3) => T.Vector3) => (t: number, out: T.Vector3) => { way(Math.max(0, t), out); if (t < 0) { const [z, y] = scene.way!(0), [z1, y1] = scene.way!(.03); out.z += (z1 - z) / .03 * t; out.y += (y1 - y) / .03 * t; } };
  if (!calm) for (const [way, size, reach] of [[body, .27, .10], [fist, .21, .08]] as const) { const tail = comet(before(way), -.2, lands, size, [GOLD, GOLD_WARM], reach); object.add(tail.object); own.keep(tail); parts.push(t => tail.update(t)); }
  const hole = crater({ t: lands, x: 0, z: down.z, size: .42 }, 9, calm); object.add(hole.object); own.keep(hole);
  parts.push(t => hole.update(t), flash(stage, lands, at.clone().setY(.25), GOLD, 1.7, .2), shock(stage, lands, down.z, 1.5, GOLD, .4), bits(stage, { t: lands, at, count: 44, speed: 2.2, up: 2.6, life: .55, size: .030, look: glow(own, GOLD_LIGHT), long: 5, seed: 41 }));
  if (scene.foe) parts.push(flash(stage, scene.hit, chest(scene, scene.hit, new T.Vector3()).setY(1.45), GOLD, .9, .12));
  return parts;
}

// ---- Schattenklan --------------------------------------------------------------------------------

/** The sickle at the end of the chain: a dark crescent with a violet edge, its points towards the thrower (local -X). */
function sickle(own: Own) {
  const crescent = (r: number, thick: number) => {
    const shape = new T.Shape(), a0 = 1.55, a1 = -2.05, n = 26;
    for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    for (let i = n; i >= 0; i--) { const s = i / n, a = lerp(a0, a1, s), k = r - thick * Math.sin(Math.PI * s) ** .75; shape.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
    return shape;
  };
  const group = new T.Group(), steel = own.keep(new T.MeshStandardMaterial({ color: 0x2a2140, roughness: .28, metalness: .5, emissive: 0x3b1470, emissiveIntensity: .35 }));
  const blade = new T.Mesh(own.keep(new T.ExtrudeGeometry(crescent(.215, .095), { depth: .022, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1 })), steel); blade.position.z = -.011; blade.castShadow = true;
  const edge = new T.Mesh(own.keep(new T.ExtrudeGeometry(crescent(.236, .050), { depth: .010, bevelEnabled: false })), glow(own, VIOLET)); edge.position.z = -.005;
  const shaft = new T.Mesh(own.keep(new T.CylinderGeometry(.020, .026, .20, 8)), steel); shaft.rotation.z = Math.PI / 2; shaft.position.x = .04;
  const eye = new T.Mesh(own.keep(new T.TorusGeometry(.036, .012, 6, 16)), steel); eye.position.x = -.085;
  group.add(edge, blade, shaft, eye); return group;
}

/** Schattenkette: the sickle whirls at the hand, shoots out on a chain of links, hooks the opponent and is hauled back. */
function chainHook(stage: Stage): Part[] {
  const { own, object, scene, figure, calm } = stage, { cast, hit, end } = scene, wrist = hand(figure, "R"), gone = end + .20, links = 56, pitch = .084;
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
    place(wrist, from);
    chest(scene, t, aim); aim.z -= .13; aim.y += .06;
    if (t < cast) { whirl(t, tip).add(from); along.subVectors(tip, from); if (along.lengthSq() < 1e-6) along.set(0, 0, 1); along.normalize(); }
    else if (t < hit) { const u = (t - cast) / (hit - cast); whirl(cast, tip).add(from); tip.lerp(aim, u); along.set(0, 0, 1); }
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
  // Smoke comes off the chain where it was thrown and hauled back.
  for (let i = 0; i < 6; i++) parts.push(smoke(stage, { t: cast + i * .012, at: start.clone().lerp(middle, i / 5), color: i % 2 ? SHADOW : SHADOW_MID, count: 4, size: .30, out: .12, up: .06, life: .45, opacity: .45, seed: 51 + i }));
  parts.push(smoke(stage, { t: .05, at: start.clone().add(q.set(0, -.05, -.25)), color: SHADOW_MID, count: 6, size: .24, out: .22, up: .15, life: .35, opacity: .55, seed: 58 }));
  parts.push(flash(stage, hit, middle, VIOLET, 1.1, .16), bits(stage, { t: hit, at: middle, count: 26, speed: 2.4, up: .4, life: .35, size: .026, along: new T.Vector3(0, .2, -1.2), look: glow(own, VIOLET_LIGHT), long: 5, seed: 59 }));
  const near = chest(scene, end, new T.Vector3()); parts.push(smoke(stage, { t: end, at: near.setY(.10), color: 0xb9a98c, count: 8, size: .26, out: .35, up: .10, life: .45, opacity: .6, seed: 60 }));
  return parts;
}

/** Schattenfontäne: a shadow runs along the floor, a sign opens under the opponent, then the pillar breaks out of it. */
function shadowGeyser(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, { cast, hit, end } = scene, z = scene.foe!.at, fade = .30, high = 2.75;
  stage.sample(cast); const palm = place(hand(stage.figure, "R"), new T.Vector3()).clone();
  // Crack of shadow from the hand to the opponent.
  const runLook = own.keep(new T.MeshBasicMaterial({ color: SHADOW, transparent: true, depthWrite: false, toneMapped: false })), edgeLook = glow(own, VIOLET), random = randomFrom(71), n = 14, z0 = palm.z + .05;
  const jag = Array.from({ length: n + 1 }, (_, i) => ({ z: lerp(z0, z, i / n), x: i && i < n ? (random() - .5) * .16 : 0, w: .055 + .035 * random() }));
  const strip = (wide: number) => { const at: number[] = [], index: number[] = []; jag.forEach((j, i) => { at.push(j.x - j.w * wide, 0, j.z, j.x + j.w * wide, 0, j.z); if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }); const g = own.keep(new T.BufferGeometry()); g.setAttribute("position", new T.Float32BufferAttribute(at, 3)); g.setIndex(index); return g; };
  const crack = new T.Mesh(strip(1), runLook), rim = new T.Mesh(strip(1.9), edgeLook); crack.position.y = .014; rim.position.y = .011; for (const c of [crack, rim]) { (c.material as T.MeshBasicMaterial).side = T.DoubleSide; object.add(c); }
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
  const hole = crater({ t: hit, x: 0, z, size: .36, hole: true }, 13, calm); object.add(hole.object); own.keep(hole);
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
  if (!calm) parts.push(smoke(stage, { t: cast - .06, at: palm.clone().setY(.10), color: SHADOW_MID, count: 8, size: .24, out: .28, up: .12, life: .45, seed: 75 }));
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
function portKick(stage: Stage): Part[] {
  const { own, object, scene, calm } = stage, [away, back] = scene.hidden!, lands = scene.lands!, [x, high] = scene.way!(back + .002), here = new T.Vector3(0, .85, 0), there = new T.Vector3(0, high + .85, x), parts: Part[] = [];
  // What stays for a blink: the shadow of the figure, drawn together to a line.
  const shade = (at: T.Vector3, t: number, life: number, opening: boolean): Part => {
    const map = own.keep(cloudTexture()), make = (c: number, w: number) => { const look = own.keep(new T.SpriteMaterial({ map, color: c, transparent: true, depthWrite: false, toneMapped: false })), s = new T.Sprite(look); s.position.copy(at); object.add(s); return { s, look, w }; }, both = [make(VIOLET, 1.25), make(SHADOW, 1), make(SHADOW, .8)];
    return now => { const u = (now - t) / life; for (const { s, look, w } of both) { s.visible = u >= 0 && u < 1; if (!s.visible) continue; const k = opening ? ease(u * 2) : 1 - ease(u) * .9; s.scale.set(1.15 * w * (calm ? 1 : Math.max(.06, k)), 2.1 * w * (calm ? 1 : opening ? .7 + .3 * k : 1 + .5 * ease(u)), 1); look.opacity = Math.min(1, (1 - u) * 2.2); } };
  };
  const ring = (t: number, at: T.Vector3): Part => { const look = glow(own, VIOLET), mesh = new T.Mesh(own.keep(new T.TorusGeometry(1, .022, 6, 48)), look); mesh.rotation.x = Math.PI / 2; mesh.position.copy(at); object.add(mesh); return now => { const u = (now - t) / .26; mesh.visible = !calm && u >= 0 && u < 1; if (mesh.visible) { mesh.scale.setScalar(.25 + .75 * ease(u)); look.opacity = .9 * (1 - u); } }; };
  parts.push(shade(here, away - .05, .16, false), shade(there, back - .045, .16, true), ring(away, here), ring(back - .02, there));
  parts.push(smoke(stage, { t: away - .04, at: here, color: SHADOW, count: 22, size: .72, out: .42, up: .25, life: .6, tall: 1.2, opacity: .8, seed: 81 }), smoke(stage, { t: away, at: here, color: VIOLET, count: 6, size: .30, out: .45, up: .45, life: .4, tall: 1.2, opacity: .5, seed: 82 }));
  parts.push(smoke(stage, { t: back - .045, at: there, color: SHADOW, count: 20, size: .70, out: .45, up: -.10, life: .55, tall: 1.1, opacity: .8, seed: 83 }));
  const spark = glow(own, VIOLET_LIGHT); parts.push(bits(stage, { t: away, at: here, count: 22, speed: 1.8, up: .5, life: .4, size: .024, look: spark, long: 5, seed: 84 }), bits(stage, { t: back - .02, at: there, count: 22, speed: 2, up: 0, life: .4, size: .024, look: spark, long: 5, seed: 85 }));
  if (!calm) for (const [side, size] of [["R", .20], ["L", .11]] as const) { const fall = comet(wayOf(stage, foot(stage.figure, side), back + .01, lands), back + .01, lands, size, [0x5a21a8, VIOLET_LIGHT], .13); object.add(fall.object); own.keep(fall); parts.push(t => fall.update(t)); }
  if (scene.foe) { const at = chest(scene, scene.hit, new T.Vector3()).setY(1.55); parts.push(flash(stage, scene.hit, at, VIOLET, 1.2, .16), bits(stage, { t: scene.hit, at, count: 24, speed: 2.3, up: .4, life: .35, size: .026, look: spark, long: 5, seed: 86 })); }
  parts.push(smoke(stage, { t: lands, at: new T.Vector3(0, .08, x), color: SHADOW_MID, count: 12, size: .32, out: .55, up: .12, life: .5, opacity: .75, seed: 87 }), shock(stage, lands, x, .9, VIOLET, .28));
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

const MAKE: Record<SpecialId, (stage: Stage) => Part[]> = { goldBind, goldStatue, goldDive, chainHook, shadowGeyser, portKick, dashStep: steps, backStep: steps };

/** `sample` poses the figures at a timeline position (s) and updates their world matrices; `guard` is the pose the golden guardian stands in. */
export function createSpecial(parent: T.Object3D, id: SpecialId, scene: SpecialScene, figure: T.Object3D, sample: (t: number) => void, calm: boolean, guard?: T.AnimationClip): Effect {
  const own = owner(), object = new T.Group(); object.name = `Effekt ${id}`; parent.add(object);
  const parts = MAKE[id]({ own, object, scene, figure, sample, calm, guard });
  return { object, update(t) { for (const part of parts) part(t); }, dispose() { object.removeFromParent(); own.dispose(); } };
}

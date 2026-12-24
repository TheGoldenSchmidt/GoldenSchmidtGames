import * as T from "three";
import type { Faction } from "../../shared/matches/goldenKombat";
import { FLAME, puffs, type Puff } from "./fireEffects";
import { owner, randomFrom } from "./impactEffects";
import { bend, crackedLook, middleOf, outline, plate, seedsIn, shatter, sickle } from "./plates";

/**
 * The shield a blocking fighter holds up, one per faction: the gilded crown shield of the Goldene Garde, the crossed
 * sickles of the Schattenklan, the Flammenteufel's slab of glowing rock. It opens in a tenth of a second, jerks back
 * and lights up when a blow lands on it, and folds away again. No glow of its own beyond that: it is a thing, not a spell.
 */
export interface ShieldPose { up: boolean; /** Behind it somebody crouches. */ low: boolean; x: number; y: number; face: 1 | -1; /** ms since the last blow it caught. */ hit: number; /** The Goldschild special: larger, and it shines. */ strong?: boolean }
export interface KombatShield { group: T.Group; update(p: ShieldPose, dt: number, clock: number): void; dispose(): void }

/** Turned from the opponent towards the camera, so that its face can be read (rad). */
const TURN = .72, OPEN = .1, FOLD = .13;
const SHAPE = outline(-.30, .40, -.33, .30, -.32, .02, -.25, -.22, -.12, -.40, 0, -.48, .12, -.40, .25, -.22, .32, .02, .33, .30, .30, .40, .14, .42, 0, .47, -.14, .42);
const grown = (shape: readonly T.Vector2[], k: number) => { const m = middleOf(shape); return shape.map(p => p.clone().sub(m).multiplyScalar(k).add(m)); };

export function createShield(faction: Faction, parent: T.Object3D, calm: boolean): KombatShield {
  const own = owner(), group = new T.Group(), body = new T.Group(); group.add(body); parent.add(group); group.visible = false; group.name = `Schild ${faction}`;
  const add = (g: T.BufferGeometry, look: T.Material, z = 0) => { const mesh = new T.Mesh(g, look); mesh.position.z = z; body.add(mesh); return mesh; };
  /** Moves the parts while it opens (0 … 1). */
  let unfold: (k: number) => void, lit: (k: number, clock: number) => void;
  if (faction === "garde") {
    const metal = (color: number, rough: number, glow: number) => own.keep(new T.MeshStandardMaterial({ color, roughness: rough, metalness: .55, emissive: glow, emissiveIntensity: .35 }));
    const rim = metal(0xffcf57, .24, 0xb56c08), field = metal(0xd18a1c, .42, 0x6b3a04), light = metal(0xfff1c4, .3, 0xc98f2a), k = .55;
    add(bend(plate(own, SHAPE, .02, .008), k), field); add(bend(plate(own, SHAPE, .055, .012, [grown(SHAPE, .85)]), k), rim);
    // Rays from the crown to the rim, the crown on a disc.
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = .013, r0 = .15, r1 = i % 2 ? .25 : .30; add(bend(plate(own, outline(c * r0 + s * n, s * r0 - c * n, c * r1, s * r1, c * r0 - s * n, s * r0 + c * n), .008, .003), k), rim, .022); }
    add(bend(plate(own, outline(-.135, -.075, .135, -.075, .165, .105, .075, .02, 0, .145, -.075, .02, -.165, .105), .03, .008), k), light, .03);
    add(bend(plate(own, outline(-.135, -.115, .135, -.115, .135, -.09, -.135, -.09), .03, .006), k), light, .03);
    const stud = own.keep(new T.SphereGeometry(.02, 12, 8)); for (const [x, y] of [[-.285, .33], [.285, .33], [-.285, .03], [.285, .03], [0, -.425], [0, .415]]) { const m = add(stud, light, .055 - k * x * x); m.position.x = x; m.position.y = y; }
    unfold = u => body.scale.set(.12 + .88 * u, .55 + .45 * u, 1); lit = u => { rim.emissiveIntensity = .35 + 1.5 * u; light.emissiveIntensity = .35 + 1.8 * u; field.emissiveIntensity = .35 + 1.2 * u; };
  } else if (faction === "schatten") {
    const steel = own.keep(new T.MeshStandardMaterial({ color: 0x4a3b66, roughness: .34, metalness: .6, emissive: 0x1d0f38, emissiveIntensity: .8 })), edge = own.keep(new T.MeshStandardMaterial({ color: 0xc79bff, roughness: .3, emissive: 0x9b45ff, emissiveIntensity: 1.1 })), dark = own.keep(new T.MeshStandardMaterial({ color: 0x1c1330, roughness: .5, metalness: .4, emissive: 0x120822, emissiveIntensity: .8 }));
    // A dark, narrow plate behind two sickles that cross and close like shears.
    add(bend(plate(own, outline(-.17, .30, -.22, .04, -.13, -.28, 0, -.44, .13, -.28, .22, .04, .17, .30, 0, .42), .02, .008), .6), dark, -.03);
    const blades = [1, -1].map(side => {
      const arm = new T.Group(); arm.scale.x = side; body.add(arm);
      for (const [shape, depth, look, z] of [[sickle(.50, .30, .16), .022, steel, side > 0 ? .02 : 0], [sickle(.50, .305, .268), .030, edge, side > 0 ? .016 : -.004]] as const) { const m = new T.Mesh(plate(own, shape, depth, .005), look); m.position.set(-.02, 0, z); arm.add(m); }
      return arm;
    });
    const eye = add(plate(own, outline(0, -.07, .045, 0, 0, .07, -.045, 0), .04, .01), edge, .035);
    unfold = u => { blades.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (.34 + 1.5 * (1 - u)); }); eye.scale.setScalar(Math.max(.01, u)); body.scale.setScalar(.5 + .5 * u); }; lit = u => { edge.emissiveIntensity = 1.1 + 2.6 * u; steel.emissiveIntensity = .8 + 1.4 * u; };
  } else {
    // Slabs of dark rock held together by what glows between them, two horns on top.
    const shape = outline(-.36, .56, -.33, .18, -.33, -.08, -.22, -.32, -.02, -.47, .18, -.34, .32, -.10, .33, .18, .36, .56, .20, .34, 0, .27, -.20, .34), rock = crackedLook(own, { color: 0x3b2420, glow: 0xff5a10, scale: 2.4, heat: .55, wide: .25 }), melt = own.keep(new T.MeshBasicMaterial({ color: 0xff6a14, toneMapped: false }));
    const back = add(plate(own, grown(shape, .95), .012, 0), melt), slabs = shatter(shape, seedsIn(shape, 11, 23), .017).map((p, i) => { const m = middleOf(p), mesh = add(plate(own, p.map(q => q.clone().sub(m)), .035 + .018 * (i % 3), .010), rock.look); return { mesh, at: m, tilt: (i % 2 ? 1 : -1) * .07 }; });
    const random = randomFrom(29), tongues: Puff[] = Array.from({ length: 34 }, (_, i) => { const u = i % 3 === 2 ? 0 : i % 3 ? 1 : -1; return { t: .7 * i / 34, life: .34 + .2 * random(), at: new T.Vector3(u ? u * (.30 + .05 * random()) : (random() - .5) * .4, u ? .42 : .24, .02), v: new T.Vector3((random() - .5) * .2, .5 + .3 * random(), 0), size: .06 + .03 * random(), rise: .1, long: 1.5, heat: .85 }; }), burn = puffs({ own, object: body, calm }, tongues, FLAME, .7);
    unfold = u => { slabs.forEach(s => { const out = 1 + .9 * (1 - u); s.mesh.position.set(s.at.x * out, s.at.y * out, 0); s.mesh.rotation.set(s.tilt * u + (1 - u) * 2, s.tilt, 0); }); back.scale.setScalar(Math.max(.01, u)); body.scale.setScalar(.6 + .4 * u); };
    lit = (u, clock) => { rock.heat.value = .55 + 2 * u; melt.color.setRGB(1, .28 + .45 * u, .03 + .35 * u); burn(clock); };
  }
  let open = 0, y = 1.02;
  return {
    group,
    update(p, dt, clock) {
      const goal = p.low ? .56 : 1.04; open = Math.min(1, Math.max(0, open + dt / (p.up ? OPEN : -FOLD))); if (!p.up && open <= 0) { group.visible = false; return; }
      if (!group.visible) y = goal; y += (goal - y) * Math.min(1, dt * 18); group.visible = true;
      const u = 1 - (1 - open) ** 3, pop = p.up ? 1 + .10 * Math.sin(Math.min(1, open) * Math.PI) : 1, jolt = p.hit < 220 ? Math.sin(Math.min(1, p.hit / 60) * Math.PI / 2) * (1 - p.hit / 220) : 0, size = (p.strong ? 1.22 : 1) * pop;
      group.position.set(p.x + p.face * (.46 - .10 * jolt), p.y + y, .16); group.rotation.set(0, p.face * (Math.PI / 2 - TURN), 0); group.scale.setScalar(size * (p.low ? .88 : 1));
      body.rotation.set(-.05 - .16 * jolt, 0, p.face * .05 * jolt); unfold(u); lit(Math.max(jolt * (calm ? .4 : 1), p.strong ? .55 : 0), clock);
    },
    dispose() { group.removeFromParent(); own.dispose(); }
  };
}

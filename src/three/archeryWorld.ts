import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { AM, arrowsOf, clearnessAt, shootsIn, windAt, type ArrowGame, type Conditions } from "../../shared/matches/arrowMasters";
import type { MatchWorld, MatchWorldFrame } from "../matches/client";
import { BANK, drawOf, flightPoint, lightning, MOODS, paintFace, poseOf, shownArrows, type BowLocal } from "../matches/games/archeryView";
import { pacedFrames } from "../pacedFrames";
import { PLAYER_COLORS, SceneKit } from "./sceneKit";
import { batchScenery } from "./staticBatch";

/**
 * Arrow Masters in 3D: a tournament meadow seen through the archer's eyes. The own bow hangs on the camera, the
 * target stands at the distance of the round, pennants beside it show the wind. Weather changes sky, light, colours,
 * view and what falls from above. Flight, wind and points come from the rules. World: y up, the target lies towards −z.
 */
const GROUND = 0, EYE = AM.eyeHeight;
const forward = new T.Vector3(0, 0, -1);

/** Several plain meshes as one geometry with vertex colours. */
function painted(parts: { geometry: T.BufferGeometry; color: number; at?: [number, number, number]; turn?: [number, number, number]; scale?: [number, number, number] }[]) {
  const object = new T.Object3D(), color = new T.Color();
  const list = parts.map(p => {
    const geometry = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone(); p.geometry.dispose();
    object.position.set(...(p.at ?? [0, 0, 0])); object.rotation.set(...(p.turn ?? [0, 0, 0])); object.scale.set(...(p.scale ?? [1, 1, 1])); object.updateMatrix(); geometry.applyMatrix4(object.matrix);
    color.set(p.color); const count = geometry.getAttribute("position").count, colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3)); geometry.deleteAttribute("uv"); return geometry;
  });
  const merged = mergeGeometries(list, false)!; list.forEach(g => g.dispose()); return merged;
}

export function createArcheryWorld(host: HTMLElement, read: () => MatchWorldFrame, onError: () => void): MatchWorld {
  const kit = new SceneKit(host, onError), { scene, camera } = kit;
  camera.near = .05; camera.far = 460; camera.rotation.order = "YXZ"; scene.add(camera);
  const hemisphere = scene.children.find((o): o is T.HemisphereLight => o instanceof T.HemisphereLight)!, [sun, fill] = scene.children.filter((o): o is T.DirectionalLight => o instanceof T.DirectionalLight);
  scene.add(sun.target);
  const textures: T.Texture[] = [];
  const canvasTexture = (w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) => { const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; paint(canvas.getContext("2d")!); const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace; textures.push(texture); return texture; };

  // Sky: a dome whose colours follow the weather, with slow clouds.
  const domeGeometry = new T.SphereGeometry(400, 24, 16), domeMaterial = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false });
  domeGeometry.setAttribute("color", new T.BufferAttribute(new Float32Array(domeGeometry.getAttribute("position").count * 3), 3));
  const dome = new T.Mesh(domeGeometry, domeMaterial); scene.add(dome);
  const cloudMaterial = new T.MeshLambertMaterial({ fog: false }), CLOUDS = 7, PUFFS = 6, clouds = new T.InstancedMesh(new T.SphereGeometry(1, 14, 10), cloudMaterial, CLOUDS * PUFFS); clouds.frustumCulled = false; scene.add(clouds);

  // Ground and mown lane: two tones every five metres, so the distance can be read.
  const groundMaterial = new T.MeshStandardMaterial({ roughness: 1 }), ground = new T.Mesh(new T.PlaneGeometry(620, 620), groundMaterial); ground.rotation.x = -Math.PI / 2; ground.position.set(0, GROUND - .02, -120); ground.receiveShadow = true; scene.add(ground);
  const stripes = canvasTexture(4, 64, ctx => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 4, 32); ctx.fillStyle = "#dfe3d2"; ctx.fillRect(0, 32, 4, 32); });
  stripes.wrapS = stripes.wrapT = T.RepeatWrapping; stripes.repeat.set(1, 9); stripes.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
  const laneMaterial = new T.MeshStandardMaterial({ roughness: 1, map: stripes }), lane = new T.Mesh(new T.PlaneGeometry(6.4, 90), laneMaterial); lane.rotation.x = -Math.PI / 2; lane.position.set(0, GROUND, -45); lane.receiveShadow = true; scene.add(lane);

  // Fixed scenery: posts every ten metres, pavilions, fence and the castle behind the meadow.
  const place = new T.Group(); scene.add(place);
  for (let z = 10; z <= 80; z += 10) for (const x of [-3.5, 3.5]) { kit.cylinder(place, 0xe9dcc0, x, .35, -z, .06, .7); kit.cylinder(place, 0xe0453c, x, .72, -z, .075, .12); }
  const tent = (x: number, z: number, r: number, a: number, b: number) => {
    const wall = new T.CylinderGeometry(r, r * 1.04, 2.2, 14, 1, true), roof = new T.ConeGeometry(r * 1.12, 2, 14, 1, true);
    for (const [geometry, y] of [[wall, 1.1], [roof, 3.2]] as const) {
      const flat = geometry.toNonIndexed(), count = flat.getAttribute("position").count, colors = new Float32Array(count * 3), color = new T.Color(); geometry.dispose();
      const normal = flat.getAttribute("position");
      for (let i = 0; i < count; i += 3) {
        const mx = (normal.getX(i) + normal.getX(i + 1) + normal.getX(i + 2)) / 3, mz = (normal.getZ(i) + normal.getZ(i + 1) + normal.getZ(i + 2)) / 3, part = Math.floor((Math.atan2(mz, mx) + Math.PI) / (Math.PI * 2) * 14);
        color.set(part % 2 ? a : b); for (let k = 0; k < 3; k++) color.toArray(colors, (i + k) * 3);
      }
      flat.setAttribute("color", new T.BufferAttribute(colors, 3));
      const mesh = new T.Mesh(flat, stripeMaterial); mesh.position.set(x, y, z); scene.add(mesh);
    }
    kit.cylinder(place, 0x6d4526, x, 4.4, z, .05, .6); kit.box(place, b, x + .35, 4.55, z, .7, .3, .03);
  };
  const stripeMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: T.DoubleSide });
  tent(-9.5, -88, 2.6, 0xf7f0dc, 0x3d6fb5); tent(8.8, -92, 2.9, 0xf7f0dc, 0xc9443a); tent(15.5, -86, 2.3, 0xf7f0dc, 0xe0a93a); tent(-16, -84, 2.2, 0xf7f0dc, 0x7a4fa8);
  const castle = new T.Group(); castle.position.set(-17, 0, -205); place.add(castle);
  for (const [x, z, r, h] of [[-15, 0, 4, 17], [15, 0, 4, 15], [-5, -7, 3.4, 23], [7, -9, 5, 29]]) { kit.cylinder(castle, 0xb3adbd, x, h / 2 + 6, z, r, h); kit.cylinder(castle, 0x9d97a9, x, h + 6, z, r * 1.14, 1.4); kit.cone(castle, 0x4a5f9e, x, h + 10.5, z, r * 1.2, 8); }
  kit.box(castle, 0xa7a1b2, 0, 11, 0, 30, 11, 3); kit.box(castle, 0x4a3524, 0, 8.6, 1.6, 4.6, 6.6, .4);
  for (let i = 0; i < 10; i++) kit.box(castle, 0xa7a1b2, -13.5 + i * 3, 17.2, 0, 1.5, 1.6, 3);
  batchScenery(place);
  // Hills, trees and bank take the colour of the weather (snow lies on them), therefore their own materials.
  const leafMaterial = new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), trunkMaterial = new T.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }), hillMaterial = new T.MeshStandardMaterial({ roughness: 1 }), bankMaterial = new T.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const hills = new T.InstancedMesh(new T.SphereGeometry(1, 28, 12), hillMaterial, 7), dummy = new T.Object3D();
  [[-95, -190, 85, 26], [-20, -225, 70, 17], [70, -205, 90, 24], [150, -170, 80, 30], [-170, -150, 80, 32], [10, -290, 170, 40], [-120, -290, 120, 46]].forEach(([x, z, r, h], i) => { dummy.position.set(x, -4, z); dummy.scale.set(r, h, r * .6); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); hills.setMatrixAt(i, dummy.matrix); });
  hills.frustumCulled = false; scene.add(hills);
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 74; i++) { const side = i % 2 ? 1 : -1, z = -8 - (i * 1.37 + (i * 7 % 5) * 2.3) % 112; spots.push([side * (11 + (i * 5.3) % 24 + (z < -82 ? 6 : 0)), z, .85 + (i * 3 % 7) * .11]); }
  for (let i = 0; i < 22; i++) spots.push([-44 + i * 4.2, -112 - (i * 5 % 7) * 1.8, 1.05 + (i * 3 % 5) * .12]);
  const firs = spots.filter((_, i) => i % 3 !== 0), rounds = spots.filter((_, i) => i % 3 === 0);
  const plant = (geometry: T.BufferGeometry, material: T.Material, list: typeof spots, shape: (s: number) => [number, number, number, number]) => {
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, z, s], i) => { const [y, sx, sy, sz] = shape(s); dummy.position.set(x, y, z); dummy.rotation.set(0, i * 1.7, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  };
  plant(new T.CylinderGeometry(1, 1.2, 1, 7), trunkMaterial, spots, s => [.8 * s, .17 * s, 1.6 * s, .17 * s]);
  plant(new T.ConeGeometry(1, 1, 8), leafMaterial, firs, s => [2.2 * s, 1.35 * s, 2.6 * s, 1.35 * s]);
  plant(new T.ConeGeometry(1, 1, 8), leafMaterial, firs, s => [3.7 * s, .95 * s, 2.3 * s, .95 * s]);
  plant(new T.IcosahedronGeometry(1, 1), leafMaterial, rounds, s => [2.9 * s, 1.6 * s, 1.75 * s, 1.6 * s]);

  // The target on its stand with two pennants, the earth bank behind it.
  const butt = new T.Group(); scene.add(butt);
  const straw = new T.Mesh(new T.CylinderGeometry(1.03, 1.03, .3, 40), new T.MeshStandardMaterial({ color: 0xd9b566, roughness: 1 })); straw.rotation.x = Math.PI / 2; straw.position.set(0, EYE, -.17); straw.castShadow = true; butt.add(straw);
  const faceTexture = canvasTexture(1024, 1024, ctx => { ctx.translate(512, 512); paintFace(ctx, 508); }); faceTexture.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
  const face = new T.Mesh(new T.CircleGeometry(AM.radius, 64), new T.MeshStandardMaterial({ map: faceTexture, roughness: .85, emissive: 0xffffff, emissiveMap: faceTexture, emissiveIntensity: .22 })); face.position.set(0, EYE, -.01); face.receiveShadow = true; butt.add(face);
  const wood = 0x7a4c2a;
  for (const x of [-1, 1]) kit.beam(butt, wood, new T.Vector3(x * .15, EYE + 1.25, -.42), new T.Vector3(x * .95, 0, -.3), .11);
  kit.beam(butt, wood, new T.Vector3(0, EYE + 1.2, -.45), new T.Vector3(0, 0, -1.5), .11); kit.box(butt, wood, 0, .5, -.36, 1.5, .1, .1);
  const bank = new T.Mesh(new T.IcosahedronGeometry(1, 3), bankMaterial); bank.position.set(0, -.2, -BANK - 1.7); bank.scale.set(8, 3.7, 2.2); bank.receiveShadow = true; butt.add(bank);
  const flagMaterial = new T.MeshStandardMaterial({ color: 0xe0453c, roughness: .8, side: T.DoubleSide }), SEGMENTS = 9;
  const flags = [-1.75, 1.75].map(x => {
    kit.cylinder(butt, 0xe9dcc0, x, 1.65, -.3, .035, 3.3); kit.ball(butt, 0xffd44a, x, 3.34, -.3, .075);
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, SEGMENTS, 1), flagMaterial); mesh.position.set(x, 3.2, -.3); mesh.castShadow = true; mesh.frustumCulled = false; butt.add(mesh); return mesh;
  });
  /** Pennant: hangs in calm air and streams out as the wind grows. */
  const wave = (mesh: T.Mesh, wind: number, time: number, reduced: boolean) => {
    const position = mesh.geometry.getAttribute("position") as T.BufferAttribute, lift = Math.min(1, Math.abs(wind) / 5.5), side = wind < 0 ? -1 : 1, row = SEGMENTS + 1;
    let x = 0, y = 0;
    for (let i = 0; i < row; i++) {
      const u = i / SEGMENTS, ripple = reduced ? 0 : Math.sin(u * 7 - time * (.004 + lift * .012)) * u, angle = (1 - lift) * 1.35 + ripple * (.12 + lift * .22), half = .27 * (1 - u * .92);
      position.setXYZ(i, x + Math.sin(angle) * half * side, y - .27 + Math.cos(angle) * half, ripple * .16); position.setXYZ(row + i, x - Math.sin(angle) * half * side, y - .27 - Math.cos(angle) * half, ripple * .16);
      x += Math.cos(angle) * 1.45 / SEGMENTS * side; y -= Math.sin(angle) * 1.45 / SEGMENTS;
    }
    position.needsUpdate = true; mesh.geometry.computeVertexNormals();
  };

  // Arrows: shaft and head in one mesh, the feathers in the player's colour. The tip is the origin, the shaft leads back to +z.
  const arrowGeometry = painted([
    { geometry: new T.CylinderGeometry(.011, .011, .76, 8), color: 0xe2c794, at: [0, 0, .42], turn: [Math.PI / 2, 0, 0] },
    { geometry: new T.ConeGeometry(.017, .08, 8), color: 0x55596b, at: [0, 0, 0], turn: [-Math.PI / 2, 0, 0] },
    { geometry: new T.CylinderGeometry(.013, .012, .035, 8), color: 0xfff9ed, at: [0, 0, .8], turn: [Math.PI / 2, 0, 0] }
  ]), arrowMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: .6 });
  const vane = new T.BufferGeometry(); {
    const points: number[] = [];
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2, x = Math.cos(a), y = Math.sin(a), p = (r: number, z: number) => [x * r, y * r, z]; points.push(...p(.01, .56), ...p(.06, .66), ...p(.055, .77), ...p(.01, .56), ...p(.055, .77), ...p(.01, .77)); }
    vane.setAttribute("position", new T.Float32BufferAttribute(points, 3)); vane.computeVertexNormals();
  }
  const vaneMaterials = PLAYER_COLORS.map(color => new T.MeshStandardMaterial({ color, roughness: .7, side: T.DoubleSide, emissive: color, emissiveIntensity: .25 }));
  const makeArrow = (style: number) => { const group = new T.Group(), body = new T.Mesh(arrowGeometry, arrowMaterial), feathers = new T.Mesh(vane, vaneMaterials[style % vaneMaterials.length]); body.castShadow = true; group.add(body, feathers); return group; };
  const arrows = new Map<string, T.Group>(), direction = new T.Vector3();

  // The own bow hangs on the camera; its size on the screen stays the same while the view zooms.
  const own = read().cur.players.find(p => p.id === read().viewer), rig = new T.Group(), bow = new T.Group(); camera.add(rig); rig.add(bow);
  const limb = (side: number) => new T.TubeGeometry(new T.CatmullRomCurve3([[0, .05, 0], [0, .16, -.018], [0, .28, .012], [0, .375, .07], [0, .41, .052]].map(([x, y, z]) => new T.Vector3(x, y * side, z))), 24, .0085, 8);
  const limbs = [1, -1].map(side => { const mesh = new T.Mesh(limb(side), kit.material(0x9a5f30)); bow.add(mesh); const wrap = kit.cylinder(bow, 0xffd44a, 0, side * .1, -.008, .0105, .02); wrap.castShadow = false; return mesh; });
  kit.cylinder(bow, 0x4a2a18, 0, 0, 0, .0125, .13);
  // Glove around the grip and the sleeve down to the lower left.
  const sleeve = own ? PLAYER_COLORS[own.style % PLAYER_COLORS.length] : 0x7a4c2a;
  kit.ball(bow, 0xa87043, -.006, -.012, .006, .03, .04, .032); for (let i = 0; i < 4; i++) kit.ball(bow, 0xa87043, .014, .016 - i * .019, .012, .017, .0105, .02);
  kit.beam(bow, 0x6b4226, new T.Vector3(-.016, -.03, .02), new T.Vector3(-.06, -.12, .07), .05); kit.beam(bow, sleeve, new T.Vector3(-.055, -.11, .065), new T.Vector3(-.2, -.44, .22), .085);
  const stringGeometry = new T.BufferGeometry(); stringGeometry.setAttribute("position", new T.BufferAttribute(new Float32Array(9), 3));
  const string = new T.Line(stringGeometry, new T.LineBasicMaterial({ color: 0xfff9ed, transparent: true, opacity: .8 })); string.frustumCulled = false; bow.add(string);
  const nocked = makeArrow(own?.style ?? 0); nocked.children.forEach(c => { c.castShadow = false; }); bow.add(nocked);
  // The hand on the string: three fingers in front of it, the arm comes in from the lower right.
  const hand = new T.Group(); hand.scale.setScalar(.62); bow.add(hand);
  kit.ball(hand, 0xa87043, .034, -.014, .022, .03, .034, .026); for (let i = 0; i < 3; i++) kit.ball(hand, 0xa87043, .008, .012 - i * .017, .002, .021, .0085, .0105); kit.ball(hand, 0xb67c4c, .02, .022, .02, .011, .02, .012);
  kit.beam(hand, 0x6b4226, new T.Vector3(.045, -.028, .03), new T.Vector3(.1, -.095, .06), .05); kit.beam(hand, sleeve, new T.Vector3(.095, -.088, .058), new T.Vector3(.34, -.42, .16), .085);
  rig.traverse(o => { o.castShadow = false; o.receiveShadow = false; });

  // Rain as short lines, snow and leaves as points around the camera.
  const DROPS = 260, FLAKES = 240, boxSize = [22, 16, 34] as const;
  const seedAt = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const rainGeometry = new T.BufferGeometry(); rainGeometry.setAttribute("position", new T.BufferAttribute(new Float32Array(DROPS * 6), 3));
  const rain = new T.LineSegments(rainGeometry, new T.LineBasicMaterial({ color: 0xdcebf5, transparent: true, opacity: .6, fog: false }));
  const flakeGeometry = new T.BufferGeometry(); flakeGeometry.setAttribute("position", new T.BufferAttribute(new Float32Array(FLAKES * 3), 3));
  const dot = canvasTexture(32, 32, ctx => { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(16, 16, 14, 0, Math.PI * 2); ctx.fill(); });
  const flakeMaterial = new T.PointsMaterial({ map: dot, size: .11, transparent: true, depthWrite: false, fog: false }), flakes = new T.Points(flakeGeometry, flakeMaterial);
  for (const mesh of [rain, flakes]) { mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); }
  const wrap = (v: number, size: number) => ((v % size) + size) % size - size / 2;

  const color = new T.Color(), other = new T.Color(), fog = scene.fog as T.Fog;
  let dressed = "", leftAt = 0;
  const grip = new T.Vector3(.02, 0, .3);
  /** Colours, light and the place of the target for the conditions of a round. */
  const dress = (c: Conditions) => {
    const mood = MOODS[c.weather], colors = domeGeometry.getAttribute("color") as T.BufferAttribute, points = domeGeometry.getAttribute("position");
    for (let i = 0; i < points.count; i++) { const t = Math.max(0, Math.min(1, points.getY(i) / 400 * 1.9)); color.set(mood.horizon).lerp(other.set(mood.sky), Math.sqrt(t)); colors.setXYZ(i, color.r, color.g, color.b); }
    colors.needsUpdate = true;
    groundMaterial.color.set(mood.ground); laneMaterial.color.set(mood.lane); leafMaterial.color.set(mood.leaves); bankMaterial.color.set(mood.bank); hillMaterial.color.set(mood.ground).lerp(other.set(mood.leaves), .45); cloudMaterial.color.set(mood.cloud); cloudMaterial.emissive.set(mood.cloud).multiplyScalar(.42);
    fog.color.set(mood.horizon); fog.near = mood.near; fog.far = mood.far; scene.background = null;
    sun.intensity = mood.sun; hemisphere.intensity = mood.ambient; fill.intensity = mood.sun * .3;
    butt.position.z = -c.distance; sun.target.position.set(0, 0, -c.distance); sun.position.set(-13, 26, 20 - c.distance);
    flakeMaterial.color.set(c.weather === "snow" ? 0xffffff : 0xa8762c); flakeMaterial.size = c.weather === "snow" ? .11 : .15; flakeGeometry.setDrawRange(0, c.weather === "snow" ? FLAKES : 26);
  };

  const frames = pacedFrames();
  const animate = () => {
    const f = read(), g = f.cur.game as ArrowGame, c = g.conditions, local = f.local as BowLocal, now = f.t, { clientWidth: w, clientHeight: h } = host;
    const key = `${c.weather}:${c.distance}:${c.wind}`; if (key !== dressed) { dressed = key; dress(c); }
    const pose = poseOf({ ...f, local }, w || 1, h || 1), wind = windAt(c, f.simTime), flash = lightning(c, f.simTime, f.reduced);
    camera.position.set(pose.x, EYE + pose.y, -pose.z); camera.rotation.set(pose.pitch, -pose.yaw, 0); camera.fov = 2 * Math.atan((h || 1) / 2 / pose.focal) * 180 / Math.PI; camera.updateProjectionMatrix();
    dome.position.copy(camera.position);
    if (c.weather === "fog") { const clear = Math.max(clearnessAt(c, f.simTime), pose.watch); fog.far = Math.min(320, c.distance / Math.max(.05, 1 - clear * .93)); }
    if (c.weather === "storm") { const mood = MOODS.storm; hemisphere.intensity = mood.ambient + flash * 2.4; domeMaterial.color.setScalar(1 + flash * 1.1); } else domeMaterial.color.setScalar(1);
    for (let i = 0; i < CLOUDS * PUFFS; i++) {
      const n = Math.floor(i / PUFFS), part = i % PUFFS - 2.5, big = 1 + n % 3 * .3, drift = f.reduced ? 0 : now / 1000 * (.4 + wind * .35), high = 1 - Math.abs(part) / 3.4;
      dummy.position.set(wrap(n * 83 + drift, 580) + part * 8.5 * big, 62 + n * 29 % 58 + high * 4 * big, -240 - n * 17 % 60 - (i * 7 % 5)); dummy.rotation.set(0, 0, 0); dummy.scale.set((7 + high * 4) * big, (2.6 + high * 6.5) * big, 6 * big); dummy.updateMatrix(); clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true; clouds.visible = c.weather !== "fog";
    flags.forEach((flag, i) => wave(flag, wind, now + i * 700, f.reduced));

    // Arrows of the round: in flight, in the face, in the ground or the bank.
    const seen = new Set<string>();
    for (const a of shownArrows(g, f.viewer, local, f.simTime, now)) {
      seen.add(a.key);
      let mesh = arrows.get(a.key);
      if (!mesh) { mesh = makeArrow(f.cur.players.find(p => p.id === a.owner)?.style ?? 0); arrows.set(a.key, mesh); scene.add(mesh); }
      const p = flightPoint(a, c), start = a.owner === f.viewer ? Math.max(0, 1 - a.ms / 260) : 0;
      mesh.position.set(p.x + start * .05, EYE + p.y - start * .05, -p.z - (a.points && p.stuck ? .06 : 0));
      direction.set(-p.vx, -p.vy, p.vz).normalize(); mesh.quaternion.setFromUnitVectors(forward, direction.negate());
      const shake = p.stuck && !f.reduced ? Math.max(0, 1 - (a.ms - a.flightMs) / 420) : 0; if (shake) mesh.rotateX(Math.sin(a.ms * .11) * shake * .07);
      // Far away an arrow would be thinner than a pixel.
      const size = Math.max(1, Math.min(2.6, Math.abs(p.z - pose.z) / pose.focal * 85)); mesh.scale.set(size, size, 1);
    }
    for (const [id, mesh] of arrows) if (!seen.has(id)) { scene.remove(mesh); arrows.delete(id); }

    // Own bow: down at the side, raised to draw, out of sight while watching the target.
    const zoom = local.zoom ?? 0, draw = drawOf(local, now), shots = g.archers[f.viewer]?.shots ?? 0, may = shootsIn(g, f.viewer) && g.phase === "aim", raise = zoom * zoom * (3 - 2 * zoom);
    rig.visible = shootsIn(g, f.viewer) && pose.watch < .35;
    const k = Math.tan(camera.fov * Math.PI / 360) / .466; rig.scale.set(k, k, 1); rig.position.set(0, -pose.watch * .8, 0);
    bow.position.set(-.075 - (1 - raise) * .02, -.075 - (1 - raise) * .16, -1); bow.rotation.set(0, 0, -.1 - (1 - raise) * .5);
    limbs.forEach((mesh, i) => { mesh.rotation.x = (i ? -1 : 1) * draw * .16; });
    const twang = local.shotAt && !f.reduced ? Math.max(0, 1 - (now - local.shotAt) / 320) * Math.sin(now * .12) * .012 : 0;
    const tip = (side: number) => { const a = side * draw * .16, y = .405 * side, z = .055; return [0, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)] as const; };
    const nockY = -draw * .035, nockX = draw * .05, nockZ = .06 + draw * .5, line = stringGeometry.getAttribute("position") as T.BufferAttribute, [, topY, topZ] = tip(1), [, lowY, lowZ] = tip(-1);
    line.setXYZ(0, 0, topY, topZ); line.setXYZ(1, nockX + twang, nockY, nockZ); line.setXYZ(2, 0, lowY, lowZ); line.needsUpdate = true;
    // After the shot the hand stays where it let go and sinks with the bow.
    if (local.drawAt) grip.set(nockX, nockY, nockZ); hand.visible = raise > .02; hand.position.copy(grip); hand.position.x += (1 - raise) * .22; hand.position.y -= (1 - raise) * .3;
    if (local.reloadAt && now >= local.reloadAt) leftAt = local.reloadAt;
    const settle = f.reduced ? 1 : Math.max(0, Math.min(1, (now - leftAt) / 200));
    nocked.visible = may && shots < arrowsOf(g) && !(local.reloadAt && now < local.reloadAt);
    // The arrow points from the string past the grip into the picture.
    nocked.position.set(.02, .012, -.24 - (1 - settle) * -.1); direction.set(nockX - .02, nockY - .012, nockZ + .24).normalize(); nocked.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), direction); nocked.scale.set(.75, .75, (nockZ + .24) / .81);

    // What the weather carries through the air.
    rain.visible = !f.reduced && (c.weather === "rain" || c.weather === "storm") && pose.watch < .98; flakes.visible = !f.reduced && (c.weather === "snow" || c.weather === "wind");
    const t = now / 1000;
    if (rain.visible) {
      rain.position.copy(camera.position).add(new T.Vector3(0, 0, -21)); const p = rainGeometry.getAttribute("position") as T.BufferAttribute, tilt = wind * .045;
      for (let i = 0; i < DROPS; i++) { const y = wrap(seedAt(i, 1) * boxSize[1] - t * 17, boxSize[1]), x = wrap(seedAt(i, 2) * boxSize[0] + t * wind * .8, boxSize[0]), z = (seedAt(i, 3) - .5) * boxSize[2]; p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, x - tilt * .9, y + .9, z); }
      p.needsUpdate = true;
    }
    if (flakes.visible) {
      flakes.position.copy(camera.position).add(new T.Vector3(0, 0, -21)); const p = flakeGeometry.getAttribute("position") as T.BufferAttribute, snow = c.weather === "snow";
      for (let i = 0; i < FLAKES; i++) { const sway = Math.sin(t * 1.3 + i) * .5, y = wrap(seedAt(i, 1) * boxSize[1] - t * (snow ? 1.3 + i % 3 * .3 : .5), boxSize[1]), x = wrap(seedAt(i, 2) * boxSize[0] + t * wind * (snow ? .7 : 1.4) + sway, boxSize[0]); p.setXYZ(i, x, y, (seedAt(i, 3) - .5) * boxSize[2]); }
      p.needsUpdate = true;
    }
    host.dataset.camera = pose.watch > .5 ? "target" : zoom > .5 ? "sight" : "eye"; host.dataset.weather = c.weather; host.dataset.arrows = String(seen.size);
    kit.render(); frames.request(animate);
  };
  frames.request(animate);
  return { dispose: () => { frames.cancel(); textures.forEach(texture => texture.dispose()); kit.dispose(); } };
}

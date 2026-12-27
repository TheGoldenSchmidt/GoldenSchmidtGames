/**
 * Page for scripts/assets/render-doppelgaenger-sprites.mjs: draws TheGoldenSchmidt from the app's own model in
 * eight directions and the market's stalls, as transparent sheets. Not part of the app build.
 */
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { characterKit, loadCharacterKit, riggedFigure } from "../../../src/three/riggedFigure";
import { PITCH, PROP_CELL, PROPS, SHEET } from "../../../src/matches/games/doppelSheet";
import { STALLS } from "../../../shared/matches/doppelgaenger";

const FIGURE = "rig_sonnenschmied", INK = "#1c1a2e", SCALE = 2;

/** Renderer, scene and camera whose cell shows `span` units; the origin on the ground lands at `foot` of the height. */
function studio(cell: number, span: number, foot: number, degrees: number, light = 1) {
  const pitch = degrees * Math.PI / 180, size = cell * SCALE, renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false); renderer.setClearColor(0, 0); renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, .1, 40);
  const look = new T.Vector3(0, (foot - .5) * span / Math.cos(pitch), 0);
  camera.position.set(0, look.y + Math.sin(pitch) * 12, Math.cos(pitch) * 12); camera.lookAt(look);
  scene.add(new T.HemisphereLight(0xfff6e2, 0x9a86a8, 2.6 * light));
  const sun = new T.DirectionalLight(0xfff0cc, 2.8 * light); sun.position.set(-3, 6, 4); scene.add(sun);
  const rim = new T.DirectionalLight(0xcfe0ff, 1.4); rim.position.set(3, 4, -5); scene.add(rim);
  const shape = document.createElement("canvas"); shape.width = shape.height = size; const sc = shape.getContext("2d")!;
  /** Renders the scene into a cell, on a dark silhouette that keeps it readable at 30 to 50 px on any ground. */
  const shot = (ctx: CanvasRenderingContext2D, x: number, y: number, line: number) => {
    renderer.render(scene, camera);
    sc.globalCompositeOperation = "source-over"; sc.clearRect(0, 0, size, size); sc.drawImage(renderer.domElement, 0, 0);
    sc.globalCompositeOperation = "source-in"; sc.fillStyle = INK; sc.fillRect(0, 0, size, size);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, cell, cell); ctx.clip();
    for (let i = 0; i < 12; i++) ctx.drawImage(shape, x + Math.cos(i / 6 * Math.PI) * line, y + Math.sin(i / 6 * Math.PI) * line, cell, cell);
    ctx.drawImage(renderer.domElement, x, y, cell, cell); ctx.restore();
  };
  return { scene, shot };
}
function board(width: number, height: number) {
  const out = document.createElement("canvas"); out.width = width; out.height = height;
  const ctx = out.getContext("2d")!; ctx.imageSmoothingQuality = "high";
  return { ctx, url: () => out.toDataURL("image/webp", .84) };
}

async function figures() {
  await loadCharacterKit([FIGURE]);
  const own = characterKit().own.TheGoldenSchmidt_Sonnenschmied_Mobile!.clips, fight = (await new GLTFLoader().loadAsync("/models/combat.max.glb")).animations;
  const clip = (name: string, list = own) => { const found = list.find(c => c.name === name); if (!found) throw new Error(`Clip ${name} fehlt`); return found; };
  const frames: { clip: T.AnimationClip; at: number; center?: number; back?: number }[] = [
    { clip: clip("idle"), at: 0 },
    ...Array.from({ length: SHEET.walk.count }, (_, i) => ({ clip: clip("walk"), at: i / SHEET.walk.count })),
    ...[.22, .45, .7].map(at => ({ clip: clip("punch"), at })),
    // Falling moves the body away from its place: the pictures bring it back over the figure's spot.
    ...[[.22, 0, 0], [.42, 1, 1], [.98, 1, .5]].map(([at, center, back]) => ({ clip: clip("death", fight), at, center, back }))
  ];
  if (frames.length !== SHEET.cols) throw new Error(`${frames.length} Bilder statt ${SHEET.cols}`);
  const { scene, shot } = studio(SHEET.cell, SHEET.span, SHEET.foot, PITCH.figures, 1.5), { ctx, url } = board(SHEET.cols * SHEET.cell, SHEET.dirs * SHEET.cell);
  const fig = riggedFigure(characterKit(), FIGURE, 0, 0x398fe2, SHEET.tall); scene.add(fig.group);
  const box = new T.Box3(), point = new T.Vector3();
  frames.forEach(({ clip: c, at, center = 0, back = 0 }, col) => {
    fig.preview(c); fig.update(0, Math.min(at, .999)); for (let i = 0; i < 20; i++) fig.settle(1 / 30);
    for (let dir = 0; dir < SHEET.dirs; dir++) {
      const a = dir / SHEET.dirs * Math.PI * 2;
      fig.group.position.set(0, 0, 0); fig.group.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); fig.group.updateMatrixWorld(true);
      box.makeEmpty(); fig.group.traverse(o => { if ((o as T.Bone).isBone) box.expandByPoint(o.getWorldPosition(point)); }); box.getCenter(point);
      // Lying bodies sit a little behind the spot, so the sheet's cell holds them whole.
      fig.group.position.set(-point.x * center, 0, -point.z * center - back); fig.group.updateMatrixWorld(true);
      shot(ctx, col * SHEET.cell, dir * SHEET.cell, 1.6);
    }
  });
  return url();
}

/* The market: low tables, a fountain and crates, so nobody disappears behind them. */
const material = (color: number, roughness = .85, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
const mesh = (geometry: T.BufferGeometry, color: number | T.Material, x: number, y: number, z: number) => { const m = new T.Mesh(geometry, typeof color === "number" ? material(color) : color); m.position.set(x, y, z); return m; };
/** Small repeatable variation, so every run draws the same picture. */
const vary = (i: number, amount: number) => (Math.sin(i * 12.9898) * 43758.5453 % 1) * amount;

function table(w: number, d: number, cloth: [number, number]) {
  const group = new T.Group(), h = .62, stripes = Math.round(w / .32);
  group.add(mesh(new T.BoxGeometry(w - .08, h - .05, d - .08), 0x6b4a34, 0, h / 2, 0));
  for (let i = 0; i < stripes; i++) {
    const width = w / stripes, x = -w / 2 + width * (i + .5), color = cloth[i % 2];
    group.add(mesh(new T.BoxGeometry(width, .06, d), color, x, h, 0));
    // The cloth hangs over the front edge in scallops.
    group.add(mesh(new T.BoxGeometry(width, .26, .03), color, x, h - .12, d / 2 + .01));
    const drop = mesh(new T.CylinderGeometry(width / 2, width / 2, .03, 12), color, x, h - .25, d / 2 + .01); drop.rotation.x = Math.PI / 2; group.add(drop);
  }
  return { group, top: h + .03 };
}
function crate(size: number, x: number, z: number, y = 0, turn = 0) {
  const group = new T.Group(); group.position.set(x, y, z); group.rotation.y = turn;
  group.add(mesh(new T.BoxGeometry(size, size * .72, size), 0xa8703f, 0, size * .36, 0));
  for (const s of [-1, 1]) for (const k of [.14, .58]) { group.add(mesh(new T.BoxGeometry(size * 1.05, size * .1, .05), 0xd39a5c, 0, size * k, s * size / 2)); group.add(mesh(new T.BoxGeometry(.05, size * .1, size * 1.05), 0xd39a5c, s * size / 2, size * k, 0)); }
  return group;
}
const heap = (group: T.Group, colors: number[], cx: number, cz: number, y: number, r: number, cols: number, rows: number) => {
  for (let i = 0; i < cols * rows; i++) group.add(mesh(new T.IcosahedronGeometry(r, 1), colors[i % colors.length], cx + (i % cols - (cols - 1) / 2) * r * 1.85 + vary(i, .03), y + r * .8 + (i % 3 === 1 ? r * .5 : 0), cz + (Math.floor(i / cols) - (rows - 1) / 2) * r * 1.8 + vary(i + 9, .03)));
};
const MARKET: Record<typeof PROPS.kinds[number], (w: number, d: number) => T.Group> = {
  fruit(w, d) {
    const { group, top } = table(w, d, [0xb8455a, 0xfff1d6]);
    [[0xf08a2c, 0xf5a142], [0xc8352f, 0xdc4a3a], [0x8fbf3f, 0xa7d04f]].forEach((colors, i) => { const x = (i - 1) * w / 3.05; group.add(mesh(new T.BoxGeometry(w / 3.5, .1, d * .72), 0x8a5a34, x, top + .03, -.04)); heap(group, colors, x, -.04, top + .06, .115, 4, 5); });
    return group;
  },
  bread(w, d) {
    const { group, top } = table(w, d, [0xe0a43a, 0xfff1d6]);
    for (let i = 0; i < 5; i++) { const loaf = mesh(new T.IcosahedronGeometry(.2, 2), i % 2 ? 0xc07a3a : 0xd8954a, -w / 2 + .36 + i * .29, top + .1, -.3); loaf.scale.set(.75, .7, 1.7); loaf.rotation.y = .5; group.add(loaf); }
    for (let i = 0; i < 5; i++) group.add(mesh(new T.TorusGeometry(.13, .055, 6, 14).rotateX(Math.PI / 2), 0xa8602c, -w / 2 + .35 + i * .31, top + .06, .36));
    const cheese = mesh(new T.CylinderGeometry(.36, .36, .22, 20, 1, false, .5, 5.4), 0xf6cf5a, w / 2 - .62, top + .11, -.12); group.add(cheese);
    group.add(mesh(new T.CylinderGeometry(.2, .2, .16, 18), 0xe9b94a, w / 2 - .3, top + .08, .4));
    return group;
  },
  pots(w, d) {
    const { group, top } = table(w, d, [0x3f6fb0, 0xfff1d6]);
    const profile = [[0, 0], [.13, 0], [.2, .14], [.19, .26], [.1, .36], [.13, .42]].map(([x, y]) => new T.Vector2(x, y));
    [0xd9694a, 0xf2e2c4, 0x6b8fd0, 0xe8a24e, 0xc4523f].forEach((color, i) => { const pot = mesh(new T.LatheGeometry(profile, 14), color, -w / 2 + .4 + i * .6, top, i % 2 ? -.3 : -.12); pot.scale.setScalar(i % 2 ? 1.15 : .95); (pot.material as T.Material).side = T.DoubleSide; group.add(pot); });
    for (let i = 0; i < 4; i++) group.add(mesh(new T.CylinderGeometry(.17, .1, .09, 14), [0xf2e2c4, 0xd9694a, 0x6b8fd0, 0xe8a24e][i], -w / 2 + .62 + i * .62, top + .05, .42));
    return group;
  },
  cloth(w, d) {
    const { group, top } = table(w, d, [0x8a5cc0, 0xfff1d6]);
    [0xe6557a, 0xf2c14e, 0x5aa7d6, 0xf4ead4, 0xdf7a3c, 0x9a6ad0].forEach((color, i) => { const roll = mesh(new T.CylinderGeometry(.13, .13, d * .8, 12).rotateX(Math.PI / 2), color, -w / 2 + .3 + i * .29, top + .12, -.02); group.add(roll); });
    [[0xf2c14e, .16], [0xe6557a, .32], [0xf4ead4, .48]].forEach(([color, y], i) => group.add(mesh(new T.BoxGeometry(.78 - i * .06, .14, .6), color, w / 2 - .6, top + y - .09, -.05)));
    return group;
  },
  fountain(w) {
    const group = new T.Group(), r = w / 2, stone = 0xd9d2de, water = new T.MeshStandardMaterial({ color: 0x5cb8d8, roughness: .15, metalness: .1, emissive: 0x1d5a78, emissiveIntensity: .35 });
    group.add(mesh(new T.CylinderGeometry(r * 1.02, r * 1.06, .16, 8), 0xb9b0c4, 0, .08, 0));
    const rim = new T.Shape(); rim.absarc(0, 0, r * .98, 0, Math.PI * 2); const hole = new T.Path(); hole.absarc(0, 0, r * .78, 0, Math.PI * 2); rim.holes.push(hole);
    group.add(mesh(new T.ExtrudeGeometry(rim, { depth: .42, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2), stone, 0, .12, 0));
    group.add(mesh(new T.CylinderGeometry(r * .8, r * .8, .04, 24), water, 0, .42, 0));
    group.add(mesh(new T.CylinderGeometry(.14, .2, .8, 8), stone, 0, .6, 0)); group.add(mesh(new T.CylinderGeometry(.46, .2, .16, 10), stone, 0, .98, 0)); group.add(mesh(new T.CylinderGeometry(.38, .38, .03, 16), water, 0, 1.06, 0));
    group.add(mesh(new T.IcosahedronGeometry(.13, 1), material(0xf1aa4c, .35, .6), 0, 1.2, 0));
    return group;
  },
  crates(w, d) {
    const group = new T.Group();
    group.add(crate(.72, -w / 2 + .38, -d / 2 + .4, 0, .06), crate(.66, w / 2 - .36, -d / 2 + .38, 0, -.1), crate(.6, -w / 2 + .36, d / 2 - .32, 0, .12));
    const barrel = mesh(new T.CylinderGeometry(.27, .27, .62, 14), 0x9a6236, w / 2 - .34, .31, d / 2 - .33); group.add(barrel);
    for (const y of [.12, .5]) group.add(mesh(new T.CylinderGeometry(.285, .285, .06, 14), 0x4b4766, w / 2 - .34, y, d / 2 - .33));
    group.add(mesh(new T.CylinderGeometry(.23, .23, .02, 14), 0xc78a52, w / 2 - .34, .63, d / 2 - .33));
    heap(group, [0xe8963a, 0xd97b2c], -w / 2 + .38, -d / 2 + .4, .5, .13, 2, 2);
    return group;
  }
};
async function market() {
  const { scene, shot } = studio(PROP_CELL, PROPS.span, PROPS.foot, PITCH.market), { ctx, url } = board(PROPS.kinds.length * PROP_CELL, PROP_CELL);
  PROPS.kinds.forEach((kind, i) => {
    const r = STALLS.find(s => s.kind === (kind === "fountain" || kind === "crates" ? kind : "stall"))!, prop = MARKET[kind](r.x1 - r.x0, r.y1 - r.y0);
    scene.add(prop); shot(ctx, i * PROP_CELL, 0, 1.6); scene.remove(prop);
  });
  return url();
}

/** Picture for the game's tile: a cut of the square, put together from the two sheets. Look for the one with the ring. */
async function preview(figureSheet: string, marketSheet: string) {
  const open = async (url: string) => { const image = new Image(); image.src = url; await image.decode(); return image; };
  const [people, props] = await Promise.all([open(figureSheet), open(marketSheet)]), W = 800, H = 320, s = 50, { ctx, url } = board(W, H);
  ctx.fillStyle = "#a9775f"; ctx.fillRect(0, 0, W, H);
  for (let row = 0; row < 12; row++) for (let col = -1; col < 13; col++) { ctx.fillStyle = ["#c99a7d", "#c39275", "#cfa286", "#bd8b6f"][Math.floor(Math.abs(vary(row * 37 + col, 4)))]; ctx.beginPath(); ctx.roundRect((col + (row % 2) / 2) * 68, row * 28 + 1, 66, 26, 4); ctx.fill(); }
  const stall = (cell: number, x: number, y: number) => { const size = PROPS.span * s; ctx.drawImage(props, cell * PROP_CELL, 0, PROP_CELL, PROP_CELL, x - size / 2, y - PROPS.foot * size, size, size); };
  const figure = (x: number, y: number, dir: number, picture: number) => { const size = SHEET.span * s; ctx.fillStyle = "#1c1a2e4d"; ctx.beginPath(); ctx.ellipse(x, y, 23, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.drawImage(people, picture * SHEET.cell, dir * SHEET.cell, SHEET.cell, SHEET.cell, x - size / 2, y - SHEET.foot * size, size, size); };
  stall(0, 128, 132); stall(3, 668, 128);
  figure(300, 108, 2, 0); figure(486, 100, 3, 3); figure(400, 176, 1, 5); figure(566, 196, 2, 2); figure(228, 214, 0, 4);
  ctx.lineWidth = 5; ctx.strokeStyle = "#fff3b0"; ctx.beginPath(); ctx.ellipse(326, 262, 32, 19, 0, 0, Math.PI * 2); ctx.stroke();
  figure(326, 262, 2, 6); figure(474, 280, 1, 0); figure(88, 268, 1, 7); figure(708, 270, 3, 5);
  return url();
}

Object.assign(window, { figures, market, preview });
document.body.dataset.ready = "true";

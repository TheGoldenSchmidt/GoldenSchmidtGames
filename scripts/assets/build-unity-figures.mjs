/**
 * MC Goldie, Lil Schmidt and Kiki Komet for the Unity games → public/models/lab/unity_<name>.glb.
 *
 * The web view assembles these figures at runtime (src/three/riggedFigure.ts): shaders paint garments on the body, a cloth
 * layer, chains and caps are generated. Unity loads files (LabFigures.cs), so this script builds each figure with the
 * app's own code in a browser, cuts body and cloth along the borders of their colours and writes plain parts:
 * fixed colours as materials, parts in the player's colour as materials called "tint" (their brightness is the share
 * of the colour, see GSGToon.shader). The skeleton is Malik's, so his animator plays all states and fight clips.
 *
 *   node scripts/assets/build-unity-figures.mjs [rig_id …]     (about ten seconds; PLAYWRIGHT_CHROMIUM_PATH as in the tests)
 */
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";

const FIGURES = ["rig_mc_goldie", "rig_lil_schmidt", "rig_kiki_komet"].filter(id => process.argv.length < 3 || process.argv.slice(2).includes(id));

const page = `
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { loadCharacterKit, riggedFigure, RIGGED_SPECS } from "./src/three/riggedFigure";
import { HOODIE } from "./src/three/garments";

/** Geometry as plain lists: every attribute per vertex, skin as bone → weight. */
function open(geometry) {
  const names = Object.keys(geometry.attributes).filter(n => !n.startsWith("skin") && !n.startsWith("tangent"));
  const index = geometry.index ? [...geometry.index.array] : [...Array(geometry.attributes.position.count).keys()], si = geometry.attributes.skinIndex, sw = geometry.attributes.skinWeight;
  const verts = Array.from({ length: geometry.attributes.position.count }, (_, i) => {
    const v = { skin: undefined }; for (const n of names) { const a = geometry.attributes[n]; v[n] = Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)); }
    if (si) { v.skin = new Map(); for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) v.skin.set(si.getComponent(i, k), (v.skin.get(si.getComponent(i, k)) ?? 0) + w); } }
    return v;
  });
  return { names, index, verts };
}
const mid = (a, b, t, names) => {
  const v = {}; for (const n of names) v[n] = a[n].map((x, k) => x + (b[n][k] - x) * t);
  if (a.skin) { v.skin = new Map(); for (const [s, k] of [[a.skin, 1 - t], [b.skin, t]]) for (const [bone, w] of s) v.skin.set(bone, (v.skin.get(bone) ?? 0) + w * k); }
  return v;
};
/** Cuts every triangle along field = 0, so that afterwards each one lies on one side. */
function cut(mesh, field) {
  const f = mesh.verts.map(field), out = [], made = new Map(), { index, verts, names } = mesh;
  const cross = (i, j) => {
    const [a, b] = i < j ? [i, j] : [j, i], key = a + ":" + b;
    if (!made.has(key)) { made.set(key, verts.length); verts.push(mid(verts[a], verts[b], f[a] / (f[a] - f[b]), names)); f.push(0); }
    return made.get(key);
  };
  for (let t = 0; t < index.length; t += 3) {
    let tri = [index[t], index[t + 1], index[t + 2]]; const side = tri.map(i => Math.abs(f[i]) < 1e-6 ? 0 : Math.sign(f[i]));
    if (!(side.includes(1) && side.includes(-1))) { out.push(...tri); continue; }
    if (side.includes(0)) { while (Math.abs(f[tri[0]]) >= 1e-6) tri = [tri[1], tri[2], tri[0]]; const m = cross(tri[1], tri[2]); out.push(tri[0], tri[1], m, tri[0], m, tri[2]); continue; }
    // One corner alone on its side.
    while (Math.sign(f[tri[0]]) === Math.sign(f[tri[1]]) || Math.sign(f[tri[0]]) === Math.sign(f[tri[2]])) tri = [tri[1], tri[2], tri[0]];
    const p = cross(tri[0], tri[1]), q = cross(tri[0], tri[2]); out.push(tri[0], p, q, p, tri[1], tri[2], p, tri[2], q);
  }
  mesh.index = out;
}
/** The triangles sorted by \`of(centre of the triangle)\`, each part a geometry with only its own vertices. */
function parts(mesh, of) {
  const groups = new Map();
  for (let t = 0; t < mesh.index.length; t += 3) {
    const tri = mesh.index.slice(t, t + 3), c = {}; for (const n of mesh.names) c[n] = mesh.verts[tri[0]][n].map((x, k) => (x + mesh.verts[tri[1]][n][k] + mesh.verts[tri[2]][n][k]) / 3);
    const key = of(c); if (key === undefined) continue; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(...tri);
  }
  return [...groups].map(([key, index]) => {
    const map = new Map(), verts = []; const next = index.map(i => { if (!map.has(i)) { map.set(i, verts.length); verts.push(mesh.verts[i]); } return map.get(i); });
    return { key, geometry: pack(verts, next) };
  });
}
function pack(verts, index) {
  const g = new T.BufferGeometry(), flat = (n, size) => new T.Float32BufferAttribute(verts.flatMap(v => v[n].slice(0, size)), size);
  g.setAttribute("position", flat("position", 3)); g.setAttribute("normal", flat("normal", 3)); g.normalizeNormals(); if (verts[0].uv) g.setAttribute("uv", flat("uv", 2));
  if (verts[0].skin) {
    const bones = new Uint8Array(verts.length * 4), weights = new Uint8Array(verts.length * 4);
    verts.forEach((v, i) => {
      const top = [...v.skin].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, w]) => s + w, 0); let left = 255;
      top.forEach(([bone, w], k) => { const q = Math.min(left, Math.round(w / sum * 255)); bones[i * 4 + k] = bone; weights[i * 4 + k] = q; left -= q; }); weights[i * 4] += left;
    });
    g.setAttribute("skinIndex", new T.BufferAttribute(bones, 4)); g.setAttribute("skinWeight", new T.BufferAttribute(weights, 4, true));
  }
  g.setIndex(index); return g;
}

const uniformsOf = m => { const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" }; m.onBeforeCompile(shader); return shader.uniforms; };
/** A colour seen with a white and a black player: fixed, or a share of the player's colour. */
function paint(light, dark, extra = {}) {
  const share = light.r - dark.r, tint = share > .01, m = new T.MeshStandardMaterial({ roughness: .8, metalness: 0, ...extra });
  if (tint) m.color.setRGB(...Array(3).fill(Math.max(0, (share - .55) / .9)), T.LinearSRGBColorSpace); else m.color.copy(light);
  m.name = tint ? "tint" : "farbe_" + light.getHexString(); return m;
}
const texture = map => { map.userData.mimeType = "image/jpeg"; return map; };

window.figure = async id => {
  const kit = await loadCharacterKit([id]), spec = RIGGED_SPECS[id], [white, black] = [0xffffff, 0x000000].map(c => riggedFigure(kit, id, 0, c, 1.6));
  const model = white.group.children[0], twin = black.group.children[0], pairs = [], mine = [], other = [];
  model.traverse(o => o.isMesh && mine.push(o)); twin.traverse(o => o.isMesh && other.push(o)); mine.forEach((m, i) => pairs.push([m, other[i]]));
  const report = {}, used = new Map(), shared = m => { const key = m.name + (m.map?.uuid ?? "") + m.color.getHexString() + m.side; if (!used.has(key)) used.set(key, m); return used.get(key); };
  for (const [mesh, dark] of pairs) {
    const material = mesh.material, parent = mesh.parent;
    // Comic outlines are Unity's own material.
    if (material.side === T.BackSide) { parent.remove(mesh); continue; }
    const uniforms = uniformsOf(material), night = uniformsOf(dark.material);
    const place = (geometry, look, name) => {
      const part = mesh.isSkinnedMesh ? new T.SkinnedMesh(geometry, look) : new T.Mesh(geometry, look); part.name = name;
      part.position.copy(mesh.position); part.quaternion.copy(mesh.quaternion); part.scale.copy(mesh.scale);
      if (mesh.isSkinnedMesh) part.bind(mesh.skeleton, mesh.bindMatrix); parent.add(part); report[name] = (report[name] ?? 0) + geometry.index.count / 3;
    };
    if (uniforms.gaOn) {
      const on = [...uniforms.gaOn.value.toArray(), ...uniforms.gbOn.value.toArray()], wide = uniforms.gWide.value.toArray(), keys = ["cShirt", "cSleeves", "cShorts", "cLegs", "cShoes", "cGloves"], hidden = uniforms.gNoFeet.value > .5;
      const body = open(mesh.geometry), region = v => [...v._ga, ...v._gb];
      for (const v of body.verts) { const n = new T.Vector3(...v.normal).normalize(), d = v._ga.reduce((s, x, k) => s + x * on[k] * wide[k], 0); v.position = v.position.map((x, k) => x + n.getComponent(k) * d); }
      keys.forEach((_, k) => { if (on[k] || (k === 4 && hidden)) cut(body, v => region(v)[k] - .5); });
      for (const { key, geometry } of parts(body, c => { const r = region(c); if (hidden && r[4] > .5) return undefined; let at = "skin"; keys.forEach((name, k) => { if (on[k] && r[k] > .5) at = name; }); return at; }))
        place(geometry, shared(key === "skin" ? Object.assign(new T.MeshStandardMaterial({ map: texture(material.map), roughness: .62 }), { name: "haut" }) : paint(uniforms[key].value, night[key].value)), "Koerper_" + key);
    } else if (uniforms.cHoodie) {
      const cloth = open(mesh.geometry), bones = mesh.skeleton.bones, at = name => new T.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[bones.findIndex(b => b.name === name)].clone().invert());
      const shoulder = at("upperarm_l"), hand = at("hand_l"), hip = at("thigh_l"), foot = at("foot_l"), cuffX = shoulder.x + (hand.x - shoulder.x) * HOODIE.cuff - HOODIE.cuffBand, [p0, p1, w0, w1] = HOODIE.pocket;
      const hem = p => HOODIE.hem + HOODIE.band - p[1], cuff = p => Math.abs(p[0]) - cuffX, legZ = p => hip.z + (foot.z - hip.z) * Math.min(1, Math.max(0, (hip.y - p[1]) / (hip.y - foot.y))), stripe = p => .022 - Math.abs(p[2] - legZ(p)), out = p => Math.abs(p[0]) - hip.x;
      const pocket = p => Math.min(w0 + (w1 - w0) * Math.min(1, Math.max(0, (p[1] - p0) / (p1 - p0))) - Math.abs(p[0]), p[1] - p0, p1 - p[1]), front = p => p[2] - HOODIE.centre;
      const hoodie = v => v.piece[0] < .5, only = (which, f) => v => hoodie(v) === which ? f(v.position) : 1;
      for (const f of [only(true, hem), only(true, cuff), only(true, p => front(p) > 0 ? pocket(p) : -1), only(false, stripe), only(false, out)]) cut(cloth, f);
      const looks = { cHoodie: paint(uniforms.cHoodie.value, night.cHoodie.value, { side: T.DoubleSide }), cTrim: paint(uniforms.cTrim.value, night.cTrim.value, { side: T.DoubleSide }), cPants: paint(uniforms.cPants.value, night.cPants.value, { side: T.DoubleSide }), cStripe: paint(uniforms.cStripe.value, night.cStripe.value, { side: T.DoubleSide }),
        pocket: paint(uniforms.cHoodie.value.clone().multiplyScalar(.86), night.cHoodie.value.clone().multiplyScalar(.86), { side: T.DoubleSide }) };
      for (const { key, geometry } of parts(cloth, c => { const p = c.position; return hoodie(c) ? hem(p) > 0 || cuff(p) > 0 ? "cTrim" : front(p) > 0 && pocket(p) > 0 ? "pocket" : "cHoodie" : stripe(p) > 0 && out(p) > 0 ? "cStripe" : "cPants"; }))
        place(geometry, shared(looks[key]), "Stoff_" + key);
    } else {
      const plain = open(mesh.geometry), look = material.map ? Object.assign(new T.MeshStandardMaterial({ map: texture(material.map), color: material.color, roughness: .8 }), { name: material.map === kit.textures["eye.jpg"] ? "auge" : "haar" }) : paint(material.color, dark.material.color, { side: material.side });
      place(pack(plain.verts, plain.index), shared(look), (look.name === "haar" ? "Haar_" : look.name === "auge" ? "Auge_" : "Teil_") + mesh.id);
    }
    parent.remove(mesh);
  }
  // Standing pose for the height; everything else comes from Malik's animator.
  const idle = kit.clips.find(c => c.name === "idle"), stand = new T.AnimationClip("idle", .1, idle.tracks.filter(t => t.name.endsWith(".quaternion") || t.name.endsWith(".position")).map(t => { const n = t.getValueSize(), first = [...t.values.slice(0, n)]; return new t.constructor(t.name, [0, .1], [...first, ...first]); }));
  model.position.set(0, 0, 0); model.scale.set(1, 1, 1); model.name = "Modell"; model.removeFromParent();
  // Rest pose of the bones instead of the last frame of the stage (their scales are the comic proportions).
  model.traverse(o => { if (o.isSkinnedMesh) { const keep = o.skeleton.bones.map(b => b.scale.clone()); o.skeleton.pose(); o.skeleton.bones.forEach((b, i) => b.scale.copy(keep[i])); } });
  const glb = await new GLTFExporter().parseAsync(model, { binary: true, animations: [stand], onlyVisible: false, maxTextureSize: 1024 });
  let text = ""; const bytes = new Uint8Array(glb); for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { data: btoa(text), report };
};
window.ready = true;`;

const bundle = await build({ stdin: { contents: page, resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "esm", target: "es2022", define: { "import.meta.env.BASE_URL": '"/"', "import.meta.env.DEV": "false", "import.meta.env.PROD": "true", "import.meta.env": "{}" }, logLevel: "error" });
const TYPES = { ".glb": "model/gltf-binary", ".jpg": "image/jpeg", ".png": "image/png" };
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)).replace(/^[\\/]+/, "");
  if (!path) return response.setHeader("content-type", "text/html").end('<!doctype html><script type="module" src="/bundle.js"></script>');
  if (path === "bundle.js") return response.setHeader("content-type", "text/javascript").end(bundle.outputFiles[0].text);
  try { response.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream").end(await readFile(join("public", path))); } catch { response.writeHead(404).end(); }
}).listen(0, "127.0.0.1");
await new Promise(done => server.once("listening", done));
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
try {
  const tab = await browser.newPage(); tab.on("pageerror", e => console.error(e)); tab.on("console", m => m.type() === "error" && console.error(m.text()));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`); await tab.waitForFunction(() => window.ready, undefined, { timeout: 30000 });
  for (const id of FIGURES) {
    const { data, report } = await tab.evaluate(name => window.figure(name), id), file = `public/models/lab/unity_${id.slice(4)}.glb`, bytes = Buffer.from(data, "base64");
    await writeFile(file, bytes); console.log(`${file}: ${(bytes.length / 1024).toFixed(0)} KB, ${Object.values(report).reduce((a, b) => a + b, 0)} Dreiecke`, report);
  }
} finally { await browser.close(); server.close(); }

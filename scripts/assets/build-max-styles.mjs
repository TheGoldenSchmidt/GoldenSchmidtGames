/**
 * Writes the animation styles of the prototype figure "Wikinger Max" for the figure gallery
 * (see scripts/assets/max-animation-styles.mjs): animation-only GLBs whose tracks bind to
 * Max's bones by name.
 *
 * - public/models/lab/max_hornhelm.claude.glb      Claude's clips (names as in the model file)
 * - public/models/lab/max_hornhelm.quaternius.glb  the game clips of anims.glb, transferred
 *
 * Not precached: the gallery loads them on demand. Run: node scripts/assets/build-max-styles.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { MAX_BONES, claudeClips, quaterniusClips } from "./max-animation-styles.mjs";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = `data:application/octet-stream;base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); }); } };

const OUT = "public/models/lab";
const load = path => { const b = readFileSync(path); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

/** A bare copy of Max's bone hierarchy (names and rest transforms) for the exporter to bind to. */
function skeletonOf(root) {
  const copy = node => {
    const out = new T.Object3D(); out.name = node.name;
    out.position.copy(node.position); out.quaternion.copy(node.quaternion); out.scale.copy(node.scale);
    for (const child of node.children) if (child.isBone || child.children.some(c => c.isBone) || MAX_BONES.includes(child.name)) out.add(copy(child));
    return out;
  };
  const hips = root.getObjectByName("Hips"), scene = new T.Scene();
  scene.add(copy(hips));
  return scene;
}

async function write(name, scene, clips) {
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false });
  writeFileSync(`${OUT}/${name}`, Buffer.from(glb));
  console.log(name, `${(glb.byteLength / 1024).toFixed(0)} KB`, clips.map(c => `${c.name} ${c.duration.toFixed(2)}s`).join(", "));
}

const max = await load("public/models/max_hornhelm.glb"), anims = await load("public/models/anims.glb");
mkdirSync(OUT, { recursive: true });
const bones = skeletonOf(max.scene);
await write("max_hornhelm.claude.glb", bones, claudeClips(max.scene));
await write("max_hornhelm.quaternius.glb", bones, quaterniusClips(max.scene, anims.scene, anims.animations));

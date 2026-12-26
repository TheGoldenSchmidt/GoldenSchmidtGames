/**
 * Fight packs of the broad figures (BROAD_PACKS in src/three/animationStyles.ts): the kit pack is cleared for
 * slim bodies; on Lil Schmidt and MC Goldie arms and legs would stand in the trunk. Each file
 * only holds the tracks that differ from fight_anims.glb and is loaded only when that figure fights.
 * Run after build-fight-anims.mjs, all figures or one, from the repository root:
 *   npx tsx scripts/assets/build-broad-fight.mjs [rig_mc_goldie]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { compactGlb } from "./compact-glb.mjs";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GAME } from "./combat-pilot8-poses.mjs";
import { solidClips } from "./solid-clips.ts";
import { BROAD_PACKS } from "../../src/three/animationStyles.ts";

globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); } };

const data = readFileSync("unity/GoldenSchmidtUnity/Assets/GSG/Models/fight_anims.glb");
const pack = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
const loops = new Set([...GAME.filter(e => e.loop).map(e => e.id), "pistolIdle", "swordIdle", "spellIdle", "hang", "ninjaAir", "dizzy", "dance"]);
const only = process.argv[2];
for (const [id, file] of Object.entries(BROAD_PACKS)) {
  if (only && only !== id) continue;
  const clips = await solidClips(pack.animations.map(c => c.clone()), [id], loops);
  // New keys are the corrected ones; everything else comes from the kit pack.
  const own = clips.flatMap((c, i) => {
    const before = pack.animations[i].tracks, tracks = c.tracks.filter(t => { const b = before.find(o => o.name === t.name); return !b || b.values.length !== t.values.length || t.values.some((v, k) => v !== b.values[k]); });
    return tracks.length ? [new T.AnimationClip(c.name, c.duration, tracks)] : [];
  });
  const glb = await new GLTFExporter().parseAsync(pack.scene, { binary: true, animations: own, onlyVisible: false });
  writeFileSync(`public/models/${file}`, compactGlb(glb));
  console.log(`${file} ${(glb.byteLength / 1024).toFixed(0)} KB, ${own.length} Clips, ${own.reduce((n, c) => n + c.tracks.length, 0)} Spuren`);
}

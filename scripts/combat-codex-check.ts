import assert from "node:assert/strict";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { codexFile, withVariants } from "../src/three/combatPilot";

/** Run the same frame and combo checks with just the gallery alternatives overlaid. */
export function codexCheck<E extends { id: string; start: string; end: string; markers: Record<string, unknown> }>(
  load: (file: string) => Promise<GLTF>, pilot: E[], variants: E[]
) {
  const ids = variants.map(e => e.id);
  assert.ok(ids.length && new Set(ids).size === ids.length);
  for (const e of variants) {
    const base = pilot.find(p => p.id === e.id);
    assert.ok(base, e.id);
    assert.deepEqual([e.start, e.end], [base.start, base.end], e.id);
    assert.ok(!e.markers.follow || !e.markers.contact ||
      (e.markers.follow as { ms: number }).ms - (e.markers.contact as { ms: number }[])[0].ms <= 67, e.id);
  }
  async function pack(file: string) {
    const base = await load(file), extra = await load(codexFile(file));
    assert.deepEqual(extra.animations.map(c => c.name), ids);
    assert.deepEqual(extra.scene.children.map(n => n.name), base.scene.children.map(n => n.name));
    for (const clip of extra.animations) {
      const original = base.animations.find(c => c.name === clip.name)!;
      assert.notDeepEqual(clip.tracks.map(t => t.values), original.tracks.map(t => t.values), clip.name);
    }
    return { ...extra, animations: withVariants(base.animations, extra.animations) };
  }
  return { pack, entries: pilot.map(e => variants.find(v => v.id === e.id) ?? e) };
}

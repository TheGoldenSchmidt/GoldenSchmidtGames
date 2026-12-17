import { Texture } from "three";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MOVES as duel } from "../shared/matches/goldenKombat";
import { MOVES as platform } from "../shared/matches/schulterkampf";
import { clips } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { items, moves } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";

const root = "unity/GoldenSchmidtUnity/Assets/GSG/";
async function model(path: string) {
  const data = await readFile(path);
  const loader = new GLTFLoader();
  loader.register(() => ({ name: "testTexture", loadTexture: async () => new Texture() }));
  return loader.parseAsync(Uint8Array.from(data).buffer, "");
}

const load = async (path: string) => (await model(path)).animations;

export async function checkUnityCombatClips() {
  const special = ["landLag", "getup", "charge", "roll", "block", "blockLow", "broken"];
  const mapped = [...moves, ...items].map(m => m.act).concat(special);
  assert.deepEqual(mapped.sort(), Object.keys(platform).sort(), "Alle Züge genau einmal zuordnen");
  const ids = new Set(clips.map(c => c.id));
  assert.equal(ids.size, 42);
  assert.equal(clips.length, ids.size);
  for (const [rig, file] of [["kit", "fight_anims"], ["max", "max_fight"]]) {
    const pack = await load(root + "Models/" + file + ".glb");
    assert.equal(new Set(pack.map(c => c.name)).size, pack.length);
    const bases = rig === "kit" ? ["body_m", "body_f"] : ["max_hornhelm", "TheGoldenSchmidt_Sonnenschmied_Mobile"];
    const sources = rig === "kit" ? [...await load("public/models/anims.glb"), ...pack] : pack;
    for (const id of [...items.map(m => m.clip), "pistolIdle", "swordIdle", "spellIdle", "ninjaStart", "ninjaAir", "hitHead"]) {
      assert.ok(sources.some(c => c.name === id && c.duration > 0), rig + " / " + id);
    }
    for (const base of bases) {
      const { scene } = await model("public/models/" + base + ".glb");
      for (const c of pack) for (const t of c.tracks) {
        assert.ok(scene.getObjectByName(t.name.split(".")[0]), base + " / " + c.name + " / " + t.name);
        assert.ok(t.values.every(Number.isFinite), t.name);
      }
    }
    const visited = new Set<string>();
    for (const stage of ["", "2"]) {
      const prefix = "public/models/lab/combat-pilot" + stage;
      const pilot = await load(prefix + "." + rig + ".glb");
      const variants = await load(prefix + "-codex." + rig + ".glb");
      const catalog = JSON.parse(await readFile("src/figures/combatPilot" + stage + ".json", "utf8"));
      const codex = JSON.parse(await readFile("src/figures/combatPilot" + stage + "Codex.json", "utf8"));
      for (const entry of catalog.clips) {
        const { id } = entry;
        const variant = codex.clips.find((v: { id: string }) => v.id === id);
        const source = (variant ? variants : pilot).find(c => c.name === id)!;
        const actual = pack.find(c => c.name === id)!;
        assert.ok(actual?.validate(), id);
        assert.deepEqual(actual.tracks.map(t => [t.name, t.times, t.values]), source.tracks.map(t => [t.name, t.times, t.values]), id);
        const meta = clips.find(c => c.id === id)!;
        assert.equal(meta.ms, Math.round(actual.duration * 1000));
        const ref = variant ?? entry;
        if (ref.markers.contact) assert.ok(Math.abs(meta.peak! - ref.markers.contact[0].phase) < .001, id);
        if (id === "superPunch") assert.ok(Math.abs(meta.start! - ref.chain.in.phase) < .001);
        visited.add(id);
      }
    }
    assert.deepEqual(visited, ids);
  }
  for (const m of moves) {
    assert.ok(ids.has(m.clip), m.act);
    if ("hits" in platform[m.act as keyof typeof platform]) assert.ok(clips.find(c => c.id === m.clip)?.peak !== undefined, m.act);
  }
  const view = await readFile(root + "Scripts/Runtime/Kombat/KombatGame.Views.cs", "utf8");
  const strikes = new Map(Array.from(view.matchAll(/\["(\w+)"\] = new\[\] \{ ([^}]+) \}/g),
    m => [m[1], JSON.parse("[" + m[2] + "]") as string[]]));
  for (const [act, move] of Object.entries(duel)) {
    if (!("hits" in move) || act === "gFS" || act === "sRutsch") continue;
    const steps = strikes.get(act);
    assert.equal(steps?.length, move.hits.length, act);
    for (const id of steps!) assert.ok(clips.find(c => c.id === id)?.peak, act + " / " + id);
  }
  console.log("Unity-Kampfclips: beide Skelette, alle Pilotspuren und Kontaktmarken, Kampffolgen geprüft.");
}

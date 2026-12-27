import { Texture } from "three";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MOVES as duel } from "../shared/matches/goldenKombat";
import { MOVES as platform } from "../shared/matches/schulterkampf";
import { clips } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { scenes } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FinishScenes.json";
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
  assert.equal(ids.size, 73);
  assert.equal(clips.length, ids.size);
  for (const [rig, file] of [["kit", "fight_anims"], ["max", "max_fight"]]) {
    const pack = await load(root + "Models/" + file + ".glb");
    assert.equal(new Set(pack.map(c => c.name)).size, pack.length);
    const bases = rig === "kit" ? ["body_m", "body_f"] : ["max_hornhelm", "TheGoldenSchmidt_Sonnenschmied_Mobile", "lab/schmidt_forge", "lab/wikinger_forge", "lab/kroesus", "lab/goldie_forge", "lab/lil_forge"];
    const sources = rig === "kit" ? [...await load("public/models/anims.glb"), ...pack] : pack;
    // The kit bodies carry weapons only; the fire moves belong to the figures of the Flammenteufel.
    const own = rig === "kit" ? items.filter(m => !["fireBall", "fireLeap"].includes(m.clip)) : items;
    for (const id of [...own.map(m => m.clip), "pistolIdle", "swordIdle", "spellIdle", "ninjaStart", "ninjaAir", "hitHead"]) {
      assert.ok(sources.some(c => c.name === id && c.duration > 0), rig + " / " + id);
    }
    for (const m of own) {
      if (!m.frames) continue;
      const duration = sources.find(c => c.name === m.clip)!.duration;
      assert.ok(Math.abs(m.frames / 30 - duration) < .001, rig + " / " + m.act + " Quelllänge");
      assert.ok(m.first! >= 0 && m.first! < m.last! && m.last! <= m.frames, m.act);
      if (m.act === "climb") assert.equal(m.first, 10, "Hängepose des Max-Rigs");
      else assert.ok(m.first! < m.contact! && m.contact! < m.last!, m.act);
    }
    const jump = sources.find(c => c.name === "ninjaStart");
    assert.ok(jump && Math.abs(jump.duration * 30 - 29) < .01, rig + " / Doppelsprung");
    const slide = sources.find(c => c.name === "slideStart");
    assert.ok(slide && Math.abs(slide.duration * 30 - 25) < .01, rig + " / Rutsche");
    for (const base of bases) {
      const { scene } = await model("public/models/" + base + ".glb");
      for (const c of pack) for (const t of c.tracks) {
        assert.ok(scene.getObjectByName(t.name.split(".")[0]), base + " / " + c.name + " / " + t.name);
        assert.ok(t.values.every(Number.isFinite), t.name);
      }
    }
    const visited = new Set<string>();
    let checked = 0;
    // Stage 5 replaces its predecessors, stage 4 adds the Meteorhammer and "Nägel mit Köpfen", stage 6 the specials and steps of Golden Kombat, stage 7 the Sichelmond, stage 8 the specials that used to borrow a clip, stage 9 the gallows and the poured gold; stages 3 to 9 have no Codex variants. The packs hold the older clips in
    // the new guard and with the arms and legs out of the body: trunk and head move as in the pilot, limbs by their own keys.
    const trunk = /^(pelvis|spine_0\d|neck_01|Head|Hips|Spine|Chest|Neck)\./;
    for (const stage of ["5", "", "2", "3", "4", "6", "7", "8", "9"]) {
      const prefix = "public/models/lab/combat-pilot" + stage;
      const pilot = await load(prefix + "." + rig + ".glb");
      const alone = ["3", "4", "5", "6", "7", "8", "9"].includes(stage);
      const variants = alone ? [] : await load(prefix + "-codex." + rig + ".glb");
      const catalog = JSON.parse(await readFile("src/figures/combatPilot" + stage + ".json", "utf8"));
      const codex = alone ? { clips: [] } : JSON.parse(await readFile("src/figures/combatPilot" + stage + "Codex.json", "utf8"));
      for (const entry of catalog.clips) {
        const { id } = entry;
        if (visited.has(id)) continue;
        const variant = codex.clips.find((v: { id: string }) => v.id === id);
        const source = (variant ? variants : pilot).find(c => c.name === id)!;
        const actual = pack.find(c => c.name === id)!;
        assert.ok(actual?.validate(), id);
        for (const t of source.tracks) {
          const own = actual.tracks.find(a => a.name === t.name);
          assert.ok(own, id + " / " + t.name);
          if (!trunk.test(t.name)) continue;
          checked++;
          // The roll lies on its hands, which the new guard holds elsewhere: the ground correction lifts it a little.
          const lifted = (i: number) => id === "roll" && t.name.endsWith(".position") && i % 3 === 2; // Up in the space of both root bones.
          assert.ok(own.values.length === t.values.length && own.values.every((v, i) => Math.abs(v - t.values[i]) < (lifted(i) ? .04 : 1e-4)), id + " / " + t.name);
        }
        const meta = clips.find(c => c.id === id)!;
        assert.equal(meta.ms, Math.round(actual.duration * 1000));
        const ref = variant ?? entry;
        if (ref.markers.contact) assert.ok(Math.abs(meta.peak! - ref.markers.contact[0].phase) < .001, id);
        if (ref.chain) {
          assert.ok(Math.abs(meta.linkIn! - ref.chain.in.phase) < .001, id + " Einstieg");
          assert.ok(Math.abs(meta.linkOut! - ref.chain.out.phase) < .001, id + " Ausstieg");
        }
        if (ref.markers.release) assert.ok(Math.abs(meta.release! - ref.markers.release.phase) < .001, id + " Loslassen");
        if (ref.path && meta.path) {
          assert.equal(meta.path!.length, 2 * ref.path.length, id + " Weg je Bild");
          assert.ok(ref.path.flat().every((v: number, i: number) => Math.abs(v - meta.path![i]) < .001), id + " Weg");
        }
        if (ref.markers.ground) assert.ok(Math.abs(meta.ground! - ref.markers.ground.phase) < .001, id + " Boden");
        if (id === "superPunch") assert.ok(Math.abs(meta.start! - ref.chain.in.phase) < .001);
        visited.add(id);
      }
    }
    assert.deepEqual(visited, ids);
    // The fatality plays both clips on one clock: ways of both, the distance, and blows and catch where the pilot has them.
    const fatality = JSON.parse(await readFile("src/figures/combatPilot4.json", "utf8")).pairs.find((p: { attacker: string }) => p.attacker === "nailStrike"), strike = clips.find(c => c.id === "nailStrike")!, victim = clips.find(c => c.id === "nailVictim")!;
    assert.deepEqual(strike.blows, fatality.contacts.map((c: { ms: number }) => c.ms));
    assert.equal(strike.caught, fatality.headCaught);
    assert.equal(victim.grip, fatality.distance);
    assert.ok(strike.path!.length && victim.path!.length && strike.ms === victim.ms, "Nägel mit Köpfen: Wege und gemeinsame Uhr");
    // The big fatalities read what happens when from a file of their own: the same scenes as in the pilot.
    const wanted = JSON.parse(await readFile("src/figures/combatPilot9.json", "utf8")).scenes;
    assert.deepEqual(scenes.map(s => s.id), wanted.map((s: { id: string }) => s.id));
    for (const [i, s] of scenes.entries()) {
      const w = wanted[i], [by, on] = [s.attacker, s.victim].map(id => clips.find(c => c.id === id)!);
      assert.deepEqual({ attacker: s.attacker, victim: s.victim, distance: s.distance, blows: s.blows }, { attacker: w.attacker, victim: w.victim, distance: w.distance, blows: w.blows }, s.id);
      assert.deepEqual(Object.fromEntries(s.moments.map(m => [m.key, m.ms])), w.moments, s.id + " Ablauf");
      assert.deepEqual(s.contacts, w.contacts.map((c: { ms: number }) => c.ms), s.id + " Berührungen");
      assert.deepEqual(s.cuts.map(c => ({ at: c.ms, parts: c.parts })), w.cuts, s.id + " Schnitte");
      assert.deepEqual(s.swing.map(k => [k.ms, k.deg, ...k.turn ? ["out"] : []]), w.swing ?? [], s.id + " Pendeln");
      assert.deepEqual([s.both, s.keys], [w.weapon.both.flat(), w.weapon.keys.flat()], s.id + " Waffe");
      assert.ok(by.path!.length && on.path!.length && by.ms === on.ms && by.ms === w.moments.end, s.id + ": Wege und gemeinsame Uhr");
    }
    assert.ok(checked > 4 * ids.size, rig + ": Rumpfspuren verglichen");
  }
  for (const m of moves) {
    assert.ok(ids.has(m.clip), m.act);
    if ("hits" in platform[m.act as keyof typeof platform]) assert.ok(clips.find(c => c.id === m.clip)?.peak !== undefined, m.act);
  }
  const view = await readFile(root + "Scripts/Runtime/Kombat/KombatMotion.cs", "utf8");
  const strikes = new Map(Array.from(view.matchAll(/\["(\w+)"\] = new\[\] \{ ([^}]+) \}/g),
    m => [m[1], JSON.parse("[" + m[2] + "]") as string[]]));
  for (const [act, move] of Object.entries(duel)) {
    if (!("hits" in move)) continue;
    const steps = strikes.get(act);
    assert.equal(steps?.length, "slam" in move ? 1 : move.hits.length, act);
    if (act === "gFS") assert.deepEqual(steps, ["hammerFist"]);
    if (act === "gDT") assert.deepEqual(steps, ["sweep"]);
    if (act === "gDive") assert.deepEqual(steps, ["goldDive"]);
    if (act === "sPort") assert.deepEqual(steps, ["portKick"]);
    if (act === "sMond") assert.deepEqual(steps, ["shadowMoon"]);
    for (const [own, clip] of [["gSturz", "goldCrown"], ["sSchritt", "shadowStep"], ["sRutsch", "shadowSlide"]]) if (act === own) assert.deepEqual(steps, [clip]);
    for (const id of steps!) assert.ok(clips.find(c => c.id === id)?.peak, act + " / " + id);
  }
  for (const [act, clip] of [["jabRun", "jabRun"], ["airUp", "airUp"]]) assert.equal(moves.find(m => m.act === act)?.clip, clip, act);
  assert.match(view, /clips\[act == "gThrow" \? "throwOver" : "throwPush"\]/, "Würfe beider Fraktionen");
  for (const [act, clip] of [["gTaler", "goldCoin"], ["sKlinge", "shadowBlade"], ["gBann", "goldBind"], ["gStatue", "goldStatue"], ["sKette", "chainHook"], ["sFontaene", "shadowGeyser"]]) assert.ok(view.includes(`["${act}"] = "${clip}"`), act);
  assert.match(view, /"gSchild" => "goldShield", "gKonter" => "goldCounter"/, "Goldschild und Konter");
  // Times of the clips only the Flammenteufel have are written down in the view: they must be those of the pack.
  const mili = JSON.parse(await readFile("src/figures/combatPilotMili.json", "utf8")).clips as { id: string; ms: number; markers: { contact: { phase: number }[] } }[];
  for (const [act, id] of [["fHaken", "fireHook"], ["fDive", "fireStar"]]) {
    const own = view.match(new RegExp(`\\["${act}"\\] = \\("k_${id}", ([^,]+), ([^,]+), (\\d+)\\)`))!, value = (x: string) => x.replace(/[fd]/g, "").split("/").map(p => p.split("*").map(Number).reduce((a, b) => a * b)).reduce((a, b) => a / b), clip = mili.find(c => c.id === id)!;
    assert.ok(own && Math.abs(value(own[1]) - clip.markers.contact[0].phase) < .001 && Math.abs(value(own[2]) - clip.markers.contact[0].phase * clip.ms) < 1 && Number(own[3]) === clip.ms, `${act}: eigener Clip`);
  }
  assert.match(view, /"dashStep" : "backStep"/, "Vorstoß und Ausweichschritt");
  const views = await readFile(root + "Scripts/Runtime/Kombat/KombatGame.Views.cs", "utf8");
  assert.match(views, /act == "gThrow" \? "throwOver" : "throwPush"/, "Wurf beider Fraktionen");
  assert.match(views, /act == "gThrow" \? "thrown" : "thrownPush"/, "Geworfene Figur je Wurf");
  console.log("Unity-Kampfclips: beide Skelette, Rumpfspuren, Kontaktmarken und Wurfwege des Piloten, Kampffolgen geprüft.");
}

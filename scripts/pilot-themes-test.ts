/**
 * Order of the Kampf-Pilot (src/figures/pilotThemes.ts): every animation of the generated catalogues has exactly one
 * place, "Im Spiel" names the very clip the games play (their fight packs decide), every version finds its clip in its
 * pack on both skeletons, and the grades stay under the keys they have always had.
 * Run alone with `npx tsx scripts/pilot-themes-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog1 from "../src/figures/combatPilot.json";
import codex1 from "../src/figures/combatPilotCodex.json";
import catalog2 from "../src/figures/combatPilot2.json";
import codex2 from "../src/figures/combatPilot2Codex.json";
import catalog3 from "../src/figures/combatPilot3.json";
import catalog4 from "../src/figures/combatPilot4.json";
import catalog5 from "../src/figures/combatPilot5.json";
import catalog6 from "../src/figures/combatPilot6.json";
import catalog7 from "../src/figures/combatPilot7.json";
import catalog8 from "../src/figures/combatPilot8.json";
import catalog9 from "../src/figures/combatPilot9.json";
import mili from "../src/figures/combatPilotMili.json";
import { FATALITIES, MOVE_LIST } from "../shared/matches/goldenKombat";
import { MILI_THEMES, PARTS, THEMES, gameEntry, isBurn, isGrip, isWaiting, itemsOf, type Item, type Pack, type Version } from "../src/figures/pilotThemes";
import { MILI_PACK } from "../src/three/animationStyles";
import { codexFile, pilotFile } from "../src/three/combatPilot";
import type { FigureId } from "../src/three/riggedFigure";
import { MILI_SCENES } from "../src/three/miliScene";
import { SPECIAL_SCENES, type SpecialScene } from "../src/three/specialScene";
import { GAME as MADE } from "./assets/combat-pilot9-poses.mjs";
import { glb } from "./combat-pilot5-test";

interface Catalog { clips: { id: string; ms: number }[]; combos?: { id: string }[]; pairs?: { id: string; attacker: string; victim: string }[] }
const STAGES = [catalog1, catalog2, catalog3, catalog4, catalog5, catalog6, catalog7, catalog8, catalog9] as unknown as Catalog[], CODEX = [codex1, codex2] as unknown as Catalog[], MILI = mili as unknown as Catalog;
const FRAME_MS = 1000 / catalog1.fps, GAME_MODELS = "../../unity/GoldenSchmidtUnity/Assets/GSG/Models";
const unique = <X>(all: X[]) => [...new Set(all)], sorted = (all: Iterable<string>) => [...all].sort();
/** Scenes without a clip of their own on the shared skeletons: ultis, two fatalities and the moves of the Flammenteufel. */
const BORROWED = Object.keys(SPECIAL_SCENES).filter(id => !STAGES.some(s => s.clips.some(c => c.id === id)));
/** Scenes of the Flammenteufel, whose theme only The Hot Mili has. */
const FLAMES = ["fireHook", "fireStar", "hellEmbrace"];
/** Specials that had borrowed moves before their own clips: these stay as the old version. */
const FORMERLY = ["goldCoin", "goldShield", "goldCrown", "shadowBlade", "shadowStep", "shadowSlide"];

/** Fatalities made anew: the one the games had before stays as the old version. */
const REMADE = { statueFinish: "goldPour", shadowMaw: "gallows" };

/** How far two clips are apart: mean angle (rad) of the bones both turn, over the whole length. */
function apart(a: T.AnimationClip, b: T.AnimationClip) {
  const at = (c: T.AnimationClip, name: string, u: number) => {
    const track = c.tracks.find(t => t.name === name) as unknown as { createInterpolant(): T.Interpolant } | undefined;
    return track && new T.Quaternion().fromArray(Array.from(track.createInterpolant().evaluate(u * c.duration) as ArrayLike<number>));
  };
  let sum = 0, count = 0;
  for (const { name } of a.tracks.filter(t => t.name.endsWith(".quaternion"))) for (let i = 0; i <= 12; i++) {
    const p = at(a, name, i / 12), q = at(b, name, i / 12); if (!p || !q) continue;
    sum += p.normalize().angleTo(q.normalize()); count++;
  }
  assert.ok(count, `${a.name}: keine gemeinsamen Knochen`);
  return sum / count;
}

export async function checkPilotThemes() {
  const items = itemsOf(THEMES), keys = items.map(i => i.key), clips = unique([...STAGES, ...CODEX].flatMap(c => c.clips.map(x => x.id)));
  const combos = unique(STAGES.flatMap(c => (c.combos ?? []).map(x => x.id))), pairs = STAGES.flatMap(c => c.pairs ?? []);

  // Everything once, nothing left over.
  assert.equal(new Set(keys).size, keys.length, `Doppelt einsortiert: ${keys.filter((k, i) => keys.indexOf(k) !== i)}`);
  const wanted = [...clips.filter(id => !(id in PARTS)), ...combos.map(id => `kombo:${id}`), ...pairs.map(p => `paar:${p.id}`), ...BORROWED.filter(id => !FLAMES.includes(id))];
  assert.deepEqual(wanted.filter(k => !keys.includes(k)), [], "Ohne Platz in THEMES");
  assert.deepEqual(keys.filter(k => !wanted.includes(k)), [], "In THEMES, aber in keinem Katalog");
  assert.equal(THEMES.length, 10); assert.equal(new Set(THEMES.map(t => t.id)).size, 10);
  for (const theme of THEMES) {
    assert.ok(theme.groups.length && theme.groups.every(g => g.items.length), `${theme.name}: leere Gruppe`);
    const names = itemsOf([theme]).map(i => i.name); assert.equal(new Set(names).size, names.length, `${theme.name}: gleiche Namen`);
  }
  // Every special attack of both factions stands in the theme of its faction, with a scene.
  for (const [theme, faction] of [["garde", "garde"], ["schatten", "schatten"]] as const) {
    const shown = THEMES.find(t => t.id === theme)!.groups[0].items, listed = MOVE_LIST[faction].specials.filter(m => m.boost).map(m => m.name);
    assert.deepEqual(listed.filter(name => !shown.some(i => i.name.startsWith(name))), [], `${theme}: ohne Platz im Kampf-Pilot`);
    assert.ok(shown.every(i => listed.some(name => i.name.startsWith(name))), `${theme}: kein Spezialangriff`);
    // The Meteorhammer has a clip that shows it without an opponent, the statue needs none.
    for (const i of shown) assert.ok(i.special && SPECIAL_SCENES[i.special].foe || ["goldStatue", "meteorHammer"].includes(i.key), `${i.key}: Szene mit Gegner`);
  }
  // The three kinds stay apart: each group holds what the games' lists name.
  for (const [faction, themes] of [["garde", THEMES], ["schatten", THEMES], ["flammen", MILI_THEMES]] as const) {
    const groups = themes.find(t => t.id === faction)!.groups, group = (name: string) => groups.find(g => g.name === name)?.items.flatMap(i => unique([i.name, ...i.versions.flatMap(v => v.name ?? [])])) ?? [];
    assert.deepEqual(group("Ulti"), MOVE_LIST[faction].ultis.map(m => m.name), `${faction}: Ulti`);
    for (const { name } of FATALITIES[faction]) assert.ok(group("Fatality").some(n => n.startsWith(name)), `${faction}: ${name} fehlt`);
    const listed = [...MOVE_LIST[faction].specials, ...MOVE_LIST[faction].ultis, ...FATALITIES[faction]].map(m => m.name);
    for (const name of group("Nicht im Spiel")) assert.ok(!listed.includes(name), `${faction}: ${name} ist im Spiel`);
  }
  assert.deepEqual(sorted([...items.filter(i => i.special).map(i => i.special!), ...FLAMES]), sorted(Object.keys(SPECIAL_SCENES)));
  assert.deepEqual(itemsOf(MILI_THEMES.slice(0, 1)).filter(i => i.special).map(i => i.special), FLAMES);
  // The second half of a clip belongs to an item whose scene plays both.
  for (const [part, whole] of Object.entries(PARTS)) { const i = items.find(x => x.key === whole)!, { finish } = i.versions[0]; assert.ok(clips.includes(part) && (finish ? [finish.attacker, finish.victim] : (SPECIAL_SCENES[i.special!] as SpecialScene).own!.map(c => c.id)).includes(part), `${part}: gehört zu ${whole}`); }
  // Both remade fatalities: first the scene of the games under its name there, then the one they had before.
  assert.deepEqual(Object.fromEntries(items.filter(i => i.versions.some(v => v.finish)).map(i => [i.key, i.versions[0].finish?.id])), REMADE);
  for (const [key, id] of Object.entries(REMADE)) {
    const { name, versions: [played, before, ...more] } = items.find(i => i.key === key)!;
    assert.equal(more.length, 0); assert.equal(name, played.finish!.name); assert.ok(Object.values(FATALITIES).flat().some(f => f.name === name), `${key}: ${name} ist nicht im Spiel`);
    assert.deepEqual([before.id, before.finish, before.acts, before.grade], ["vorher", undefined, "act", undefined]);
    // The grade given before the approval stays.
    assert.deepEqual(played.grade, { store: "gsg-combat-pilot9-ratings", key: `paar:${id}` });
  }

  // The games' clips as their generator lists them: same names, same data as shown under "Im Spiel".
  const waiting = items.filter(i => i.kind === "clip" && isWaiting(i.key)).map(i => i.key);
  assert.deepEqual(sorted(items.filter(i => i.kind === "clip").map(i => i.key)), sorted([...(MADE as { id: string }[]).map(e => e.id).filter(id => !(id in PARTS)), ...waiting]));
  assert.deepEqual(waiting, [], "Wartet auf Abnahme");

  // Versions: first the one of the games (or a new one that waits), never the same twice, the old one last; sequences and pairs only use known clips.
  for (const i of items) {
    const waits = waiting.includes(i.key); assert.equal(i.versions[0].id, waits ? "neu" : "spiel", i.key); assert.equal(i.versions[0].pack.from, waits ? "stage" : "spiel", i.key);
    if (FORMERLY.includes(i.key)) assert.deepEqual(i.versions.map(v => [v.id, v.pack.from, v.acts]), [["spiel", "spiel", "own"], ["vorher", "spiel", "act"]], i.key);
    else assert.ok(i.versions.every(v => !v.acts || i.kind === "scene"), `${i.key}: spielt seinen eigenen Clip`);
    assert.equal(new Set(i.versions.map(v => v.id)).size, i.versions.length, `${i.key}: Fassung doppelt`);
    assert.ok(!i.versions.some(v => v.id === "vorher") || i.versions.at(-1)!.id === "vorher", `${i.key}: Vorgänger zuletzt`);
    for (const v of i.versions) for (const id of v.combo ? [...v.combo.steps, ...v.combo.reactions] : []) assert.equal(v.step!(id)?.id, id, `${i.key} / ${v.id}: Schritt ${id}`);
    if (i.pair) for (const id of [i.pair.attacker, i.pair.victim]) assert.equal(gameEntry(id).id, id);
    if (i.kind === "pair") assert.equal(isGrip(i.pair), i.key !== "paar:nail");
  }
  const versions = items.flatMap(i => i.versions.map(v => ({ i, v })));
  for (const [n, c] of [...STAGES.map((s, k) => [`stage${k + 1}`, s] as const), ...CODEX.map((s, k) => [`codex${k + 1}`, s] as const)]) for (const { id } of c.clips.filter(x => !(x.id in PARTS))) {
    const i = items.find(x => x.key === id)!, data = c.clips.find(x => x.id === id);
    assert.equal(i.versions.filter(v => v.entry as unknown === data).length, 1, `${id}: Fassung aus ${n} fehlt`);
  }

  // Every grade keeps the key its stage gave it; only what the pilot never had gets a store of its own.
  const store = (n: number) => `gsg-combat-pilot${n ? n + 1 : ""}-ratings`;
  const before = [...STAGES.flatMap((c, n) => [...c.clips.filter(x => !(x.id in PARTS)).map(x => `${store(n)} ${x.id}`), ...(c.pairs ?? []).map(p => `${store(n)} paar:${p.id}`)]), ...CODEX.flatMap((c, n) => c.clips.map(x => `${store(n)} codex:${x.id}`))];
  const now = versions.filter(({ v }) => v.grade).map(({ v }) => `${v.grade!.store} ${v.grade!.key}`), spiel = now.filter(k => k.startsWith("gsg-combat-pilot-spiel-ratings"));
  assert.equal(new Set(now).size, now.length, "Zwei Fassungen teilen eine Note");
  // A clip the games play keeps the store of the stage it came from.
  assert.deepEqual(before.filter(k => !now.includes(k)), [], "Bisherige Noten nicht mehr erreichbar");
  assert.ok(spiel.every(k => BORROWED.includes(k.split(" ")[1]) || k.split(" ")[1].startsWith("kombo:")), "Eigener Speicher nur für Szenen und Folgen aus Spielclips");
  for (const [n, c] of STAGES.entries()) for (const { id } of c.combos ?? []) assert.ok(now.includes(`${store(n)} kombo:${id}`), `Folge ${id} aus Stufe ${n + 1}: Note nicht mehr erreichbar`);
  assert.ok(versions.every(({ v }) => Boolean(v.grade) === (v.id !== "vorher")), "Nur die Fassung vor dem Pilot bleibt ohne Note");

  // The packs: each version's clip is there, as long as its data say, on both skeletons; the games' pack holds the version named "Im Spiel".
  let compared = 0;
  for (const [figure, pack] of [["rig_malik", "fight_anims.glb"], ["rig_max", "max_fight.glb"]] as [FigureId, string][]) {
    const loaded = new Map<string, Promise<T.AnimationClip[]>>(), load = (file: string) => { let c = loaded.get(file); if (!c) loaded.set(file, c = glb(file).then(g => g.animations)); return c; };
    const fileOf = (p: Pack) => p.from === "spiel" ? `${GAME_MODELS}/${pack}` : p.from === "alt" ? figure === "rig_max" ? "combat.max.glb" : "combat.kit.glb" : p.from === "stage" ? pilotFile(figure, p.tier)! : codexFile(pilotFile(figure, p.tier)!);
    const clipOf = async (v: Version, i: Item) => { const c = (await load(fileOf(v.pack))).find(x => x.name === v.clip); assert.ok(c, `${figure} / ${i.key} / ${v.id}: ${v.clip} fehlt in ${fileOf(v.pack)}`); return c; };
    for (const { i, v } of versions) {
      if (v.combo) { const names = new Set((await load(fileOf(v.pack))).map(c => c.name)), base = v.pack.from === "codex" ? new Set((await load(pilotFile(figure, v.pack.tier)!)).map(c => c.name)) : names;
        for (const id of [...v.combo.steps, ...v.combo.reactions, ...(v.combo.after ?? [])]) assert.ok(names.has(id) || base.has(id), `${figure} / ${i.key} / ${v.id}: ${id} fehlt`); }
      if (!v.clip) continue;
      const clip = await clipOf(v, i);
      if (v.entry) assert.ok(Math.abs(clip.duration * 1000 - v.entry.ms) <= FRAME_MS / 2 + 1, `${figure} / ${i.key} / ${v.id}: ${Math.round(clip.duration * 1000)} ms statt ${v.entry.ms} ms`);
    }
    for (const i of items.filter(x => x.kind === "clip")) {
      const { entry } = i.versions[0], played = await clipOf(i.versions[0], i), made: { from: string; apart: number; own: boolean }[] = [];
      for (const [n, c] of [...STAGES.map((s, k) => [{ from: "stage", tier: k + 1 }, s] as const), ...CODEX.map((s, k) => [{ from: "codex", tier: k + 1 }, s] as const)]) {
        const own = c.clips.find(x => x.id === i.key); if (!own) continue;
        const clip = (await load(fileOf(n as Pack))).find(x => x.name === i.key)!;
        made.push({ from: `${n.from} ${n.tier}`, apart: apart(played, clip), own: own as unknown === entry });
      }
      made.sort((a, b) => a.apart - b.apart); if (made.length > 1) compared++;
      if (process.env.PILOT_DEBUG) console.log(figure, i.key, made.map(m => `${m.from}${m.own ? "*" : ""} ${m.apart.toFixed(3)}`).join(", "));
      assert.ok(made[0].own, `${figure} / ${i.key}: im Spiel läuft ${made[0].from}, angezeigt wird ${made.find(m => m.own)!.from}`);
    }
  }

  // The Hot Mili: her faction's theme and the same ten from her own pack, with her own names, sequences and grades.
  const hers = new Set((await glb(MILI_PACK)).animations.map(c => c.name)), own = itemsOf(MILI_THEMES);
  assert.deepEqual(MILI_THEMES.map(t => t.id), ["flammen", ...THEMES.map(t => t.id)]);
  assert.equal(new Set(own.map(i => i.key)).size, own.length, "Mili: doppelt einsortiert");
  // Nothing of the others is missing; her own throw brings its opponent along and stands for the throw for two.
  assert.deepEqual(items.filter(i => i.kind !== "combo" && !own.some(x => x.key === i.key)).map(i => i.key), ["paar:throwPush"]);
  for (const theme of MILI_THEMES) {
    assert.ok(theme.groups.length && theme.groups.every(g => g.items.length), `Mili / ${theme.name}: leere Gruppe`);
    const names = itemsOf([theme]).map(i => i.name); assert.equal(new Set(names).size, names.length, `Mili / ${theme.name}: gleiche Namen`);
  }
  // Her fire, her throw and her fatality: whoever is hit has the clips for it on both skeletons.
  assert.deepEqual(own.filter(i => isBurn(i.pair)).map(i => i.key), MILI.pairs!.map(p => `paar:${p.id}`));
  for (const rival of ["rig_malik", "rig_max"] as FigureId[]) {
    const burnt = new Set((await glb(pilotFile(rival, "mili")!)).animations.map(c => c.name));
    for (const p of MILI.pairs!) assert.ok(burnt.has(p.victim), `${rival} / ${p.id}: ${p.victim} fehlt`);
    for (const c of MILI.clips) for (const x of MILI_SCENES[c.id].foe?.clips ?? []) assert.ok(burnt.has(x.id), `${rival} / ${c.id}: ${x.id} fehlt`);
  }
  assert.deepEqual(own.filter(i => i.kind === "combo").map(i => i.key), MILI.combos!.map(c => `kombo:${c.id}`));
  for (const i of own) {
    // Her own two specials also show the borrowed moves they had; everything else has the one version the games play.
    const own8 = ["fireHook", "fireStar"].includes(i.key), played = i.versions[0];
    assert.deepEqual(i.versions.map(v => v.id), own8 ? ["spiel", "vorher"] : ["spiel"], `Mili / ${i.key}: Fassungen`); assert.deepEqual(played.grade, { store: own8 ? "gsg-combat-pilot8-ratings" : "gsg-combat-pilot-mili-ratings", key: i.key });
    if (own8) assert.deepEqual(i.versions.map(v => v.acts), ["own", "act"]);
    for (const v of i.versions) if (v.acts) for (const c of (SPECIAL_SCENES[i.special!] as SpecialScene)[v.acts]!) assert.ok(hers.has(c.id) || c.id === "slideStart", `Mili / ${i.key}: ${c.id} fehlt`);
    const { clip, combo, step } = played;
    for (const id of [...(clip ? [clip] : []), ...(combo ? [...combo.steps, ...combo.reactions] : []), ...(i.pair ? [i.pair.attacker, ...(isBurn(i.pair) ? [] : [i.pair.victim])] : [])]) assert.ok(hers.has(id), `Mili / ${i.key}: ${id} fehlt`);
    for (const id of combo?.steps ?? []) assert.equal(step!(id).id, id);
  }
  for (const c of MILI.clips) assert.equal(own.find(i => i.key === c.id)?.versions[0].entry as unknown, c, `Mili / ${c.id}: eigene Daten`);

  // Scenes only use clips of the packs (the slide of the jumping games comes with the figures).
  const kit = new Set([...(await glb(`${GAME_MODELS}/fight_anims.glb`)).animations.map(c => c.name), "slideStart"]);
  for (const [id, scene] of Object.entries(SPECIAL_SCENES)) for (const c of ["act" in scene ? scene.act ?? [] : [], "foe" in scene ? scene.foe?.clips ?? [] : []].flat()) assert.ok(kit.has(c.id), `${id}: ${c.id} fehlt`);
  for (const [file, scenes] of [[`${GAME_MODELS}/fight_anims.glb`, FORMERLY], [`${GAME_MODELS}/max_fight.glb`, [...FORMERLY, "fireHook", "fireStar"]], [MILI_PACK, [...FORMERLY, "fireHook", "fireStar"]]] as const) {
    const names = new Set((await glb(file)).animations.map(c => c.name));
    for (const id of scenes) for (const c of (SPECIAL_SCENES[id as keyof typeof SPECIAL_SCENES] as SpecialScene).own!) assert.ok(names.has(c.id), `${file} / ${id}: ${c.id} fehlt`);
  }
  console.log(`Kampf-Pilot: ${items.length} Animationen in ${THEMES.length} Themen, ${versions.length} Fassungen je Skelett, Spielfassung gegen die Spielpakete (${compared} Vergleiche), Noten und The Hot Mili geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkPilotThemes();

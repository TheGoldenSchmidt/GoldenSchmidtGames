/**
 * Golden Kombat in the web view (src/matches/games/kombatMotion.ts, kombatWorld.ts): every action of the rules has a
 * clip whose blow falls into its hit window, every clip exists in the packs the figures load, and whole bot matches
 * always yield a valid pose. The Hot Mili's fire (src/three/miliFight.ts) belongs to clips she has.
 * Run alone with `npx tsx scripts/kombat-motion-test.ts`; golden-kombat-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import type { CharacterId } from "../shared/characters";
import { advanceMatch, botMatchInput, createMatch, setMatchControl } from "../shared/matches/framework";
import { isThrow, MOVES, type KombatGame, type Move } from "../shared/matches/goldenKombat";
import type { MatchState } from "../shared/matches/types";
import { CLIPS, kombatPose, MOTIONS, newMemory, phaseOf, STAND_IN, stopPose } from "../src/matches/games/kombatMotion";
import { FIRE_CLIPS } from "../src/three/miliFight";

/** Names of the animations in a GLB. */
async function names(file: string) {
  const data = await readFile(new URL(`../${file}`, import.meta.url));
  return ((JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8")) as { animations?: { name: string }[] }).animations ?? []).map(a => a.name);
}
const MODELS = "public/models/", ASSETS = "unity/GoldenSchmidtUnity/Assets/GSG/Models/";

export async function checkKombatMotion() {
  // Every action: steps without gaps over its whole length, every blow at its contact.
  for (const [act, move] of Object.entries(MOVES) as [string, Move][]) {
    if (act === "fatality") continue;
    const steps = MOTIONS[act as keyof typeof MOTIONS]!;
    assert.ok(steps?.length, `${act}: ohne Bewegung`);
    if (move.hits) assert.equal(steps.length, move.hits.length, `${act}: ein Clip je Treffer`);
    assert.equal(steps.at(-1)!.end, move.ms, `${act}: bis zum Ende`);
    for (const [i, s] of steps.entries()) {
      if (i) assert.equal(s.start, steps[i - 1].end, `${act}: Lücke vor Treffer ${i}`);
      const hit = move.hits?.[i];
      if (hit) assert.ok(s.contact >= hit.from - 1 && s.contact <= hit.to + 1, `${act}: Kontakt ${s.contact} außerhalb ${hit.from}–${hit.to}`);
      if (move.shot && !move.hits) assert.equal(s.contact, move.shot.at, `${act}: Geschoss verlässt die Hand`);
      if (isThrow(act as never)) continue;
      let last = -1;
      for (let t = s.start; t <= s.end; t += 10) { const p = phaseOf(s, t, false, false); assert.ok(p >= last - 1e-9 && p >= 0 && p <= 1, `${act}: läuft rückwärts bei ${t} ms`); last = p; }
      if (s.contact >= 0) assert.ok(Math.abs(phaseOf(s, s.contact, false, true) - s.peak) < 1e-6, `${act}: Schlag ausgeführt beim Kontakt`);
    }
  }

  // Every clip of the view is in the packs, for a figure of each kind.
  const source = await readFile(new URL("../src/matches/games/kombatMotion.ts", import.meta.url), "utf8") + await readFile(new URL("../src/matches/games/kombatWorld.ts", import.meta.url), "utf8");
  const used = new Set([...Object.values(MOTIONS).flatMap(steps => steps!.map(s => s.clip)), ...Array.from(source.matchAll(/"(\w+)"/g), m => m[1]).filter(id => CLIPS.has(id)), "air", "kissStrike"]);
  for (const id of ["advance", "airHit", "blockLowHit", "cheer", "dizzy", "fightIdle", "goldStatue", "jumpStart", "shadowGeyser", "thrown", "thrownPush"]) assert.ok(used.has(id), `Nicht erfasst: ${id}`);
  const kit = [...await names(`${ASSETS}fight_anims.glb`), ...await names(`${MODELS}anims.glb`)], max = [...await names(`${ASSETS}max_fight.glb`), ...await names(`${MODELS}max_hornhelm.glb`)], mili = [...await names(`${MODELS}lab/mili.fight.glb`), ...await names(`${MODELS}lab/mili.glb`)];
  for (const id of used) {
    assert.ok(mili.includes(id), `The Hot Mili: ${id}`);
    for (const [figure, pack] of [["Kit", kit], ["Max", max]] as const) assert.ok(pack.includes(id) || pack.includes(STAND_IN[id]), `${figure}: ${id}`);
  }
  // The scenes of the fatalities, and how her opponents answer.
  for (const pack of [kit, max, mili]) for (const id of ["nailStrike", "nailVictim"]) assert.ok(pack.includes(id), id);
  for (const file of ["mili-foe.kit.glb", "mili-foe.max.glb"]) { const foe = await names(`${MODELS}lab/${file}`); for (const id of ["gassed", "kissVictim"]) assert.ok(foe.includes(id) && mili.includes(id), `${file}: ${id}`); }

  // Her fire: only for clips she has, and every strike and special of the Flammenteufel burns (the poison cloud included).
  const fire = new Set(FIRE_CLIPS.map(id => id.split(":")[0]));
  for (const id of fire) assert.ok(mili.includes(id) && CLIPS.has(id), `Feuer: ${id}`);
  for (const [act, move] of Object.entries(MOVES) as [string, Move][]) if (act.startsWith("f") && act !== "fatality" && (move.hits || move.shot || isThrow(act as never))) for (const s of MOTIONS[act as keyof typeof MOTIONS]!) assert.ok(fire.has(s.clip), `${act}: ${s.clip} ohne Feuer`);

  // Whole matches: always a known clip at a valid phase, the thrown fighter held by the thrower, hidden only on the way.
  const seen = new Set<string>(); let hidden = 0;
  for (const [i, pair] of ([["lab_mili", "rig_max"], ["lab_kroesus", "lab_mili"], ["rig_sonnenschmied", "rig_lil_schmidt"], ["lab_mili", "rig_mc_goldie"], ["rig_malik", "lab_mili"], ["lab_mili", "lab_mili"]] as [CharacterId, CharacterId][]).entries()) {
    const s = createMatch("goldenkombat", pair.map((characterId, k) => ({ id: `m${i}${k}`, style: k, bot: true, characterId })), 40 + i) as MatchState<KombatGame>, ids = s.players.map(p => p.id), seq: Record<string, number> = {};
    const memory = Object.fromEntries(ids.map(id => [id, newMemory(s.game.players[id])]));
    while (!s.done && s.time < 300000) {
      for (const id of ids) setMatchControl(s, id, botMatchInput(s, id), seq[id] = (seq[id] ?? 0) + 1, s.time);
      advanceMatch(s, s.time + 50);
      for (const id of ids) {
        const me = s.game.players[id], foe = s.game.players[ids.find(o => o !== id)!];
        if (me.act === "fatality" || me.stun === "fatal") continue;
        for (const pose of [kombatPose(me, foe, s.game, s.time, memory[id]), stopPose(me, foe, memory[id], Boolean(me.act), "heavy")]) {
          assert.ok(mili.includes(pose.clip), `${me.act || me.stun}: ${pose.clip}`);
          assert.ok(Number.isFinite(pose.phase) && pose.phase >= 0 && pose.phase <= 1 && pose.blend >= 0, `${me.act || me.stun}: Phase ${pose.phase}`);
          seen.add(pose.clip); if (pose.hidden) hidden++;
        }
      }
    }
    assert.ok(s.done, `Partie ${i} endet`);
  }
  for (const id of ["throwPush", "thrownPush", "fireBall", "fireLeap", "gasThrow", "gassed", "knockdown", "getUp", "cheer"]) assert.ok(seen.has(id), `In allen Partien nie zu sehen: ${id}`);
  assert.ok(hidden > 0, "Teleport verschwindet kurz");
  console.log(`Golden Kombat im Web: ${Object.keys(MOTIONS).length} Aktionen mit Clip und Kontakt im Trefferfenster, ${used.size} Clips in allen Paketen, ${seen.size} davon in sechs Partien gespielt.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkKombatMotion();

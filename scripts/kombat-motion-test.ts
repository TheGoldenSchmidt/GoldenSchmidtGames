/**
 * Golden Kombat in the web view (src/matches/games/kombatMotion.ts, kombatWorld.ts): every action of the rules has a
 * clip whose blow falls into its hit window, every clip exists in the packs the figures load, and whole bot matches
 * always yield a valid pose. The ultis are staged on their own (kombatUlti.ts): their blows show on the beats of the rules. The Hot Mili's fire (src/three/miliFight.ts) belongs to clips she has.
 * Run alone with `npx tsx scripts/kombat-motion-test.ts`; golden-kombat-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import type { CharacterId } from "../shared/characters";
import { advanceMatch, botMatchInput, createMatch, setMatchControl } from "../shared/matches/framework";
import { FATALITIES, GK, isThrow, isUlti, MOVES, type KombatGame, type Move } from "../shared/matches/goldenKombat";
import type { MatchState } from "../shared/matches/types";
import { CLIPS, kombatPose, MOTIONS, newMemory, phaseOf, STAND_IN, stopPose } from "../src/matches/games/kombatMotion";
import { ULTI_ACTS, ULTIS, ultiPlace, ultiPose, valueAt } from "../src/matches/games/kombatUlti";
import { FINISHERS, isStaged, loserWay, stiffens, type StagedFatality } from "../src/three/finishScene";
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
    if (act === "fatality" || isUlti(act as never)) continue;
    const steps = MOTIONS[act as keyof typeof MOTIONS]!;
    assert.ok(steps?.length, `${act}: ohne Bewegung`);
    // A slam is one movement, whatever breaks out of the ground after it: struck when it lands, already off the ground at its start: the Meteorhammer jumps itself, the Sichelmond is made for the air.
    if (move.slam) { assert.equal(steps.length, 1, `${act}: ein Clip`); assert.equal(steps[0].contact, move.slam[1], `${act}: schlägt mit der Landung ein`); const air = act === "sMond"; assert.equal(steps[0].clip, air ? "shadowMoon" : "meteorHammer", `${act}: Clip`); assert.ok((air ? steps[0].first === 0 : steps[0].first > .1) && steps[0].first < steps[0].peak, `${act}: beginnt in der Luft`); }
    else if (move.hits) assert.equal(steps.length, move.hits.length, `${act}: ein Clip je Treffer`);
    assert.equal(steps.at(-1)!.end, move.ms, `${act}: bis zum Ende`);
    for (const [i, s] of steps.entries()) {
      if (i) assert.equal(s.start, steps[i - 1].end, `${act}: Lücke vor Treffer ${i}`);
      const hit = move.hits?.[i];
      if (hit) assert.ok(s.contact >= hit.from - 1 && s.contact <= hit.to + 1, `${act}: Kontakt ${s.contact} außerhalb ${hit.from}–${hit.to}`);
      if (move.shot && !move.hits) assert.equal(s.contact, move.shot.at, `${act}: Geschoss verlässt die Hand`);
      if (isThrow(act as never)) continue;
      let last = -1;
      for (let t = s.start; t <= s.end; t += 10) { const p = phaseOf(s, t, false, false); assert.ok(p >= last - 1e-9 && p >= 0 && p <= 1, `${act}: läuft rückwärts bei ${t} ms`); last = p; }
      // What hits until it lands or slides out keeps the pace of its clip and holds the last pose.
      if (["gDive", "sPort", "fDive", "gSturz", "fHaken", "sRutsch"].includes(act)) { const { ms } = CLIPS.get(s.clip)!; for (let t = 0; t <= move.ms; t += 10) assert.ok(Math.abs(phaseOf(s, t, false, false) - Math.min(1, t / ms)) < 1e-4, `${act}: nicht in Echtzeit bei ${t} ms`); }
      if (s.contact >= 0) assert.ok(Math.abs(phaseOf(s, s.contact, false, true) - s.peak) < 1e-6, `${act}: Schlag ausgeführt beim Kontakt`);
    }
  }

  // Every special has a movement of its own.
  for (const [act, clip] of Object.entries({ gTaler: "goldCoin", gSchild: "goldShield", gKonter: "goldCounter", gSturz: "goldCrown", sKlinge: "shadowBlade", sSchritt: "shadowStep", sRutsch: "shadowSlide", fHaken: "fireHook", fDive: "fireStar" })) assert.deepEqual(MOTIONS[act as keyof typeof MOTIONS]!.map(s => s.clip), [clip], act);
  const shield = MOTIONS.gSchild![0]; assert.ok(phaseOf(shield, GK.parry[1], false, false) < .75, "Goldschild: steht, solange er fängt");

  // The ultis: cuts in order, each blow of the attacker at its peak on a beat, the opponent answers it, and both end where the rules go on.
  assert.deepEqual([...ULTI_ACTS].sort(), Object.keys(MOVES).filter(a => isUlti(a as never)).sort(), "Jede Ulti ist inszeniert");
  const PEAKS: Record<string, number> = { cross: .29, uppercut: .35, hammerFist: .47, meteorHammer: .52 }, STRUCK: Record<(typeof ULTI_ACTS)[number], readonly number[]> = { gUlti: [1500, 2060, 3200], sUlti: [3040], fUlti: [2120, 3320] };
  for (const act of ULTI_ACTS) {
    const plan = ULTIS[act], move = MOVES[act] as Move, beats = move.hits!.map(h => h.from);
    assert.equal(plan.last, beats.at(-1), `${act}: letzter Schlag`); assert.ok(plan.length >= move.ms, `${act}: Szene mindestens so lang wie die Regeln`);
    for (const role of ["by", "on"] as const) {
      const { cuts, gone } = plan[role];
      assert.equal(cuts[0].from, 0, `${act}/${role}: beginnt mit dem Ersttreffer`); if (gone) assert.ok(gone[0] < gone[1] && gone[1] < plan.last, `${act}: rechtzeitig zurück`);
      for (const [i, c] of cuts.entries()) { if (i) assert.ok(c.from > cuts[i - 1].from, `${act}/${role}: Schnitt ${i} in Reihenfolge`); for (const p of [c.a, c.b]) assert.ok(p >= 0 && p <= 1, `${act}/${role}: Phase ${p}`); }
      for (let t = 0; t <= plan.length; t += 10) {
        const pose = ultiPose(act, role, t, move.ms), at = ultiPlace(act, role, t);
        assert.ok(pose.phase >= 0 && pose.phase <= 1 && at.every(Number.isFinite) && valueAt(plan.zoom, t) >= 1, `${act}/${role}: ${t} ms`);
      }
    }
    for (const beat of STRUCK[act]) { assert.ok(beats.includes(beat), `${act}: ${beat} ms ist ein Schlag der Regeln`); const pose = ultiPose(act, "by", beat, move.ms); assert.ok(Math.abs(pose.phase - PEAKS[pose.clip]) < .02, `${act}: ${pose.clip} bei ${beat} ms auf ${pose.phase}`); }
    for (const beat of beats.slice(0, -1)) assert.ok(plan.on.cuts.some(c => Math.abs(c.from - beat) <= 15), `${act}: Gegner antwortet auf den Schlag bei ${beat} ms`);
    assert.deepEqual([ultiPlace(act, "by", move.ms), valueAt(plan.zoom, plan.length)], [[0, 0], 1], `${act}: am Ende zurück am Platz`);
  }

  // Goldene Statue and Schattenschlund: laid out within the reach of the rules, over before the scene is, and nothing jumps.
  const staged = Object.values(FATALITIES).flat().filter(f => isStaged(f.id)); assert.equal(staged.length, Object.keys(FINISHERS).length, "Jede gestellte Fatality gibt es in den Regeln");
  for (const def of staged) {
    const id = def.id as StagedFatality, plan = FINISHERS[id], length = (def.ms ?? GK.fatalityMs) / 1000;
    assert.ok(plan.at >= def.min && plan.at <= def.max, `${id}: Abstand ${plan.at} m`);
    assert.ok(plan.takes < plan.hit && plan.hit < plan.gone && plan.gone <= plan.end && plan.end < plan.until && plan.until < length, `${id}: Ablauf`);
    for (let t = 0, [x, y] = loserWay(id, 0); t < plan.gone; t += 1 / 60) { const [away, up] = loserWay(id, t); assert.ok(up <= y && y - up < .06 && Math.abs(away - x) < .04, `${id}: Verlierer springt bei ${t.toFixed(2)} s`); [x, y] = [away, up]; }
    assert.ok(id !== "schlund" || loserWay(id, plan.gone)[1] < -2, "Schlund: ganz verschluckt");
  }
  assert.ok(stiffens(0) === 0 && stiffens(FINISHERS.statue.hit) === stiffens(9) && stiffens(9) < 1, "Statue: erstarrt und bleibt es");

  // Every clip of the view is in the packs, for a figure of each kind.
  const source = await readFile(new URL("../src/matches/games/kombatMotion.ts", import.meta.url), "utf8") + await readFile(new URL("../src/matches/games/kombatWorld.ts", import.meta.url), "utf8");
  const used = new Set([...Object.values(MOTIONS).flatMap(steps => steps!.map(s => s.clip)), ...Array.from(source.matchAll(/"(\w+)"/g), m => m[1]).filter(id => CLIPS.has(id)), "air", "kissStrike", ...Object.values(FINISHERS).map(f => f.clip), ...ULTI_ACTS.flatMap(act => [...ULTIS[act].by.cuts, ...ULTIS[act].on.cuts].map(c => c.clip)), "airPunch", "kickHigh"]);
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
  for (const [act, move] of Object.entries(MOVES) as [string, Move][]) if (act.startsWith("f") && act !== "fatality" && !isUlti(act as never) && (move.hits || move.shot || isThrow(act as never))) for (const s of MOTIONS[act as keyof typeof MOTIONS]!) assert.ok(fire.has(s.clip), `${act}: ${s.clip} ohne Feuer`);

  // Whole matches: always a known clip at a valid phase, the thrown fighter held by the thrower, hidden only on the way.
  const seen = new Set<string>(); let hidden = 0, ultis = 0;
  for (const [i, pair] of ([["lab_mili", "rig_max"], ["lab_kroesus", "lab_mili"], ["rig_sonnenschmied", "rig_lil_schmidt"], ["lab_mili", "rig_mc_goldie"], ["rig_malik", "lab_mili"], ["lab_mili", "lab_mili"]] as [CharacterId, CharacterId][]).entries()) {
    const s = createMatch("goldenkombat", pair.map((characterId, k) => ({ id: `m${i}${k}`, style: k, bot: true, characterId })), 40 + i) as MatchState<KombatGame>, ids = s.players.map(p => p.id), seq: Record<string, number> = {};
    const memory = Object.fromEntries(ids.map(id => [id, newMemory(s.game.players[id])]));
    while (!s.done && s.time < 300000) {
      for (const id of ids) setMatchControl(s, id, botMatchInput(s, id), seq[id] = (seq[id] ?? 0) + 1, s.time);
      advanceMatch(s, s.time + 50);
      for (const id of ids) {
        const me = s.game.players[id], foe = s.game.players[ids.find(o => o !== id)!];
        if (me.act === "fatality" || me.stun === "fatal") continue;
        if (me.stun === "ulti") { ultis++; assert.ok(foe && isUlti(foe.act), "In der Ulti hält der Gegner die Szene"); }
        for (const pose of [kombatPose(me, foe, s.game, s.time, memory[id]), stopPose(me, foe, memory[id], Boolean(me.act), "heavy")]) {
          assert.ok(mili.includes(pose.clip), `${me.act || me.stun}: ${pose.clip}`);
          assert.ok(Number.isFinite(pose.phase) && pose.phase >= 0 && pose.phase <= 1 && pose.blend >= 0, `${me.act || me.stun}: Phase ${pose.phase}`);
          seen.add(pose.clip); if (pose.hidden) hidden++;
        }
      }
    }
    assert.ok(s.done, `Partie ${i} endet`);
  }
  for (const id of ["throwPush", "thrownPush", "fireBall", "fireLeap", "gasThrow", "goldCoin", "gassed", "knockdown", "getUp", "cheer"]) assert.ok(seen.has(id), `In allen Partien nie zu sehen: ${id}`);
  assert.ok(hidden > 0, "Teleport verschwindet kurz"); assert.ok(ultis > 0, "In allen Partien keine Ulti");
  console.log(`Golden Kombat im Web: ${Object.keys(MOTIONS).length} Aktionen mit Clip und Kontakt im Trefferfenster, ${ULTI_ACTS.length} inszenierte Ultis, ${used.size} Clips in allen Paketen, ${seen.size} davon in sechs Partien gespielt.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkKombatMotion();

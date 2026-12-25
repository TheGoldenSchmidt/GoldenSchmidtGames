import assert from "node:assert/strict";
import { fightPose } from "../src/matches/games/fightMotion";
import { items, moves } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";
import { clips } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { advanceMatch, botMatchInput, createMatch, matchStandings, publicMatch, removeMatchPlayer, setMatchControl } from "../shared/matches/framework";
import { fightCombo } from "../src/matches/games/hitFeedback";
import { unitySchulterkampfSnapshot } from "../src/unityMatch";
import { chargedMove, FIGHT_COMBOS, MOVES, SHOTS, SK, schulterkampf, schulterkampfVoll, type Brawler, type FightGame } from "../shared/matches/schulterkampf";
import { emit, NEUTRAL_MATCH_INPUT, type MatchInput, type MatchState } from "../shared/matches/types";
import { isPlayableMini, miniFamily, miniPool, NEW_MATCH_IDS } from "../shared/minigameCatalog";
import { createPartyGame } from "../shared/party";
import { GAMES } from "../shared/games";

type FS = MatchState<FightGame>;
const make = (count = 2, id: "schulterkampf" | "schulterkampfvoll" = "schulterkampfvoll", seed = 7) => {
  const s = createMatch(id, Array.from({ length: count }, (_, i) => ({ id: `p${i}`, style: i })), seed) as FS;
  s.game.nextItem = 1e9; // no items unless a test drops them
  return s;
};
const seqs = new WeakMap<FS, Map<string, number>>();
/** One control packet: held values plus optional taps (A, B) and a command (1 jump, 2 dodge, 3 pick up/throw). */
function send(s: FS, id: string, values: Partial<MatchInput> = {}, taps: { a?: boolean; b?: boolean; cmd?: number } = {}) {
  const own = seqs.get(s) ?? new Map<string, number>(); seqs.set(s, own);
  const p = s.players.find(q => q.id === id)!, n = (own.get(id) ?? 0) + 1; own.set(id, n);
  setMatchControl(s, id, { ...NEUTRAL_MATCH_INPUT, ...values, ca: p.usedA + (taps.a ? 1 : 0), cb: p.usedB + (taps.b ? 1 : 0), cn: p.usedN + (taps.cmd ? 1 : 0), n: taps.cmd ?? 0 }, n, s.time);
}
const tick = (s: FS) => advanceMatch(s, s.time + 50);
const run = (s: FS, ms: number, each?: () => void) => { const end = s.time + ms; while (s.time < end && !s.done) { each?.(); tick(s); } };
const put = (s: FS, id: string, values: Partial<Brawler>) => Object.assign(s.game.players[id], values);
const me = (s: FS, id = "p0") => s.game.players[id];
const far = (s: FS) => put(s, "p1", { x: 7, y: 0, ground: 0 });

// Katalog: Minispiel im Pool, Fassung mit drei Leben nur über die eigene Kachel.
{
  for (const n of [2, 3, 4, 5, 6]) { assert.ok(miniPool(n, false).includes("schulterkampf")); assert.ok(!miniPool(n, true).includes("schulterkampfvoll")); }
  assert.ok(NEW_MATCH_IDS.includes("schulterkampf") && !NEW_MATCH_IDS.includes("schulterkampfvoll"));
  assert.ok(isPlayableMini("schulterkampf") && !isPlayableMini("schulterkampfvoll"));
  assert.equal(miniFamily("schulterkampfvoll"), "schulterkampf");
  assert.ok(GAMES.some(g => g.id === "schulterkampf" && g.status === "ready"));
  const party = createPartyGame([{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], undefined, true, 1, 0, "schulterkampf");
  assert.equal(party.mini?.id, "schulterkampfvoll", "Die Kachel startet den Kampf mit drei Leben");
  assert.equal(party.competition?.rounds, 1);
  assert.equal(party.mini?.look?.renderer, "unity");
  assert.equal(party.mini?.look?.view, "side");
  for (const bots of [1, 3, 5]) {
    const players = [{ id: "p", name: "Gast" }, ...Array.from({ length: bots }, (_, i) => ({ id: "b" + i, name: "Bot " + i, bot: true }))];
    for (const mode of ["schulterkampf", "free-minigame"] as const) {
      const solo = createPartyGame(players, undefined, true, 1, 0, mode, { miniId: "schulterkampf" });
      assert.equal(solo.mini?.id, mode === "schulterkampf" ? "schulterkampfvoll" : "schulterkampf");
      assert.deepEqual(solo.mini?.look, { renderer: "web", view: "side" }, "Bot-Kampf startet ohne Unity-Download");
      assert.equal(solo.players.filter(p => p.bot).length, bots);
    }
  }
  assert.throws(() => createPartyGame([{ id: "a", name: "A" }], undefined, true, 1, 0, "schulterkampf"));
  assert.equal(schulterkampf.meta.seconds, 152); assert.equal(schulterkampfVoll.meta.seconds, 422);
}

// Start: getrennte Plätze auf der Bühne, Leben je Fassung, Blick zur Mitte.
{
  for (const count of [2, 4, 6]) {
    const s = make(count), all = Object.values(s.game.players);
    assert.equal(new Set(all.map(p => p.x)).size, count);
    assert.ok(all.every(p => p.ground === 0 && p.y === 0 && p.lives === 3 && p.dmg === 0 && p.x > SK.stage.x0 && p.x < SK.stage.x1));
    assert.ok(all.every(p => p.face === (p.x > 0 ? -1 : 1)));
  }
  assert.ok(Object.values(make(2, "schulterkampf").game.players).every(p => p.lives === 2));
}

// Down plus a late press still belongs to the attack/guard on each platform.
for (const id of ["schulterkampf", "schulterkampfvoll"] as const) {
  const burst = make(6, id);
  for (let i = 0; i < 12; i++) emit(burst, "hit", "", ["p1"]);
  burst.time = 100;
  assert.equal(publicMatch(burst, "p0").events.length, 12, "auch bei einem ausgelassenen Takt");
  burst.time = 150;
  assert.equal(publicMatch(burst, "p0").events.length, 6, "danach normales Ereignisbudget");
  for (const [i, platform] of SK.platforms.entries()) for (const block of [false, true]) {
    const s = make(2, id); far(s);
    put(s, "p0", { ground: i + 1, x: (platform.x0 + platform.x1) / 2, y: platform.y });
    run(s, 150, () => send(s, "p0", { y: 1 }));
    send(s, "p0", { y: 1 }, block ? { cmd: 2 } : { a: true }); tick(s);
    assert.equal(me(s).act, block ? "blockLow" : "down");
    assert.equal(me(s).ground, i + 1);
    run(s, 150, () => send(s, "p0", { y: 1 }));
    assert.equal(me(s).ground, i + 1);
  }
  for (const [input, act] of [[{ x: -1 }, "rempler"], [{ y: -1 }, "rakete"], [{ y: 1 }, "stampfer"], [{}, "sunPulse"]] as const) {
    const s = make(2, id); far(s);
    send(s, "p0", { x: 1, hb: true }, { b: true }); tick(s);
    run(s, 400, () => send(s, "p0", { x: 1, hb: true }));
    send(s, "p0", input); tick(s);
    assert.equal(me(s).act, act, "Richtung erst beim Loslassen");
    if (act === "rempler") assert.equal(me(s).face, -1);
  }
}
{
  const s = make(), b = me(s);
  assert.deepEqual([.49, .5, 1].map(power => chargedMove(b, 0, power)), ["superPunch", "sunPulse", "sunQuake"]);
  b.weapon = "sword"; assert.equal(chargedMove(b, 0, 1), "rempler");
  b.ground = -1; b.sideUsed = b.upUsed = true;
  assert.equal(chargedMove(b, 1, 1), ""); assert.equal(chargedMove(b, 2, 1), "");
  assert.deepEqual(FIGHT_COMBOS.garde.map(row => row.input), ["3× Angriff", "1 oder 2× Angriff, dann ↑ + Angriff", "1 oder 2× Angriff, dann ↓ + Angriff", "2× Angriff, dann ←/→ + Angriff", "3× Angriff"]);
  const contact = (at: number, target = "p1", kind = "hit", by = "p0") =>
    ({ seq: s.events.length + 1, kind, at, ids: [target], text: "", hit: { by, x: 0, y: 1, move: "jab1", cls: "light" } });
  s.events.push(contact(100)); s.events.push(contact(100, "p2")); s.events.push(contact(100, "p2"));
  assert.equal(fightCombo(s.events, "p0", 150), 0);
  s.events.push(contact(650, "p1", "bighit"));
  assert.equal(fightCombo(s.events, "p0", 650), 2);
  assert.equal(fightCombo(s.events, "p0", 1401), 0);
  assert.deepEqual(unitySchulterkampfSnapshot(s).events.map(e => e.at), [100, 100, 100, 650]);
  s.events.push(contact(700, "p1", "block"), contact(800));
  assert.equal(fightCombo(s.events, "p0", 800), 0);
  s.events.push(contact(1351)); assert.equal(fightCombo(s.events, "p0", 1351), 0);
  s.events.push(contact(1400, "p0", "hit", "p1"), contact(1450));
  assert.equal(fightCombo(s.events, "p0", 1450), 0);
}

// Laufen, Sprung, Doppelsprung, schnelles Fallen, Plattformen.
{
  const s = make(); far(s); put(s, "p0", { x: -3 });
  run(s, 600, () => send(s, "p0", { x: 1 }));
  assert.ok(me(s).x > -3 + SK.run * .4 && me(s).face === 1, `läuft ${me(s).x}`);
  const t = make(); far(t); put(t, "p0", { x: -4.5 });
  send(t, "p0", {}, { cmd: 1 }); let top = 0;
  run(t, 900, () => { top = Math.max(top, me(t).y); send(t, "p0"); });
  assert.ok(Math.abs(top - SK.jump ** 2 / (2 * SK.gravity)) < .25, `Sprunghöhe ${top}`);
  assert.equal(me(t).ground, 0, "landet wieder");
  // Doppelsprung trägt auf die Plattform (2,9 m), ein einfacher nicht.
  const u = make(); far(u); put(u, "p0", { x: -4.4 });
  send(u, "p0", {}, { cmd: 1 }); run(u, 250, () => send(u, "p0"));
  send(u, "p0", {}, { cmd: 1 }); assert.equal(me(u).airJumps, 1); tick(u); assert.equal(me(u).airJumps, 0, "Doppelsprung verbraucht");
  run(u, 1200, () => send(u, "p0"));
  assert.equal(me(u).ground, 1, "steht auf der linken Plattform");
  // Stick nach unten: durch die Plattform fallen.
  run(u, 700, () => send(u, "p0", { y: 1 }));
  assert.equal(me(u).ground, 0, "durchgefallen auf die Bühne");
  // Schnelles Fallen.
  const v = make(); far(v); put(v, "p0", { y: 6, ground: -1, vy: 0 });
  run(v, 100, () => send(v, "p0", { y: 1 }));
  assert.equal(me(v).vy, -SK.fastFall);
}

// Kante: festhalten, Schutzzeit einmal pro Flug, hochklettern, besetzt, loslassen.
{
  const s = make(); far(s); put(s, "p0", { x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 });
  run(s, 100, () => send(s, "p0"));
  assert.equal(me(s).ledge, -1, "hält sich links fest");
  assert.ok(me(s).invUntil > s.time, "Schutz beim Greifen");
  assert.ok(Math.abs(me(s).x - (SK.stage.x0 - SK.halfW - .05)) < 1e-9);
  run(s, 600, () => send(s, "p0", { x: 1 }));
  assert.equal(me(s).ledge, 0); assert.equal(me(s).ground, 0, "hochgeklettert"); assert.ok(me(s).x > SK.stage.x0);
  // Besetzt: ein zweiter greift dieselbe Kante nicht.
  const t = make(3); put(t, "p2", { x: 7, y: 0 });
  put(t, "p0", { x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 }); put(t, "p1", { x: SK.stage.x0 - .8, y: -1.5, ground: -1, vy: -2 });
  run(t, 60, () => { send(t, "p0"); send(t, "p1"); });
  assert.equal([me(t, "p0").ledge, me(t, "p1").ledge].filter(l => l === -1).length, 1, "nur einer an der Kante");
  // Loslassen mit Stick nach unten, danach kurz kein Wiedergreifen.
  const u = make(); far(u); put(u, "p0", { x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 });
  run(u, 100, () => send(u, "p0")); run(u, 100, () => send(u, "p0", { y: 1 }));
  assert.equal(me(u).ledge, 0); assert.ok(me(u).y < -1.3, "fällt");
  // Zu lange gehangen: lässt los.
  const w = make(); far(w); put(w, "p0", { x: SK.stage.x1 + .6, y: -1.2, ground: -1, vy: -2 });
  run(w, SK.ledgeMax + 200, () => send(w, "p0"));
  assert.equal(me(w).ledge, 0, "lässt nach der Haltezeit los");
}

// Treffer: Schaden, Kombo, Rückstoß wächst mit dem Schaden, Trefferstarre.
{
  const s = make(); put(s, "p0", { x: 0 }); put(s, "p1", { x: 1, face: -1 });
  send(s, "p0", {}, { a: true }); run(s, 200, () => send(s, "p0"));
  assert.equal(me(s, "p1").dmg, 3, "Jab"); assert.equal(me(s).act, "jab1");
  send(s, "p0", {}, { a: true }); run(s, 200, () => send(s, "p0"));
  assert.equal(me(s).act, "jab2", "Kombo geht weiter"); assert.equal(me(s, "p1").dmg, 6);
  assert.ok(me(s, "p1").hitUntil > s.time - 200, "Trefferstarre");
  const launch = (dmg: number) => {
    const t = make(); put(t, "p0", { x: 0 }); put(t, "p1", { x: 1.1, dmg });
    send(t, "p0", { x: 1 }, { a: true }); run(t, 300, () => send(t, "p0"));
    return Math.hypot(me(t, "p1").vx, me(t, "p1").vy);
  };
  assert.ok(launch(100) > launch(0) * 2, "mehr Schaden, weiterer Flug");
  // Bei 150 % wirft der seitliche Schlag von der Kante aus der Arena.
  const t = make(); put(t, "p0", { x: 6 }); put(t, "p1", { x: 7, dmg: 150 });
  send(t, "p0", { x: 1 }, { a: true }); run(t, 2500, () => send(t, "p0"));
  assert.equal(me(t, "p1").lives, 2, "K.o."); assert.equal(me(t, "p0").kos, 1, "K.o. für den Schläger");
  assert.ok(t.events.some(e => e.kind === "out" && e.ids[0] === "p1"));
}

// K.o., Rückkehr mit Schutz, Ausscheiden, Sieger und Spielende.
{
  const s = make(2, "schulterkampf"); far(s); put(s, "p0", { x: -20, ground: -1 });
  tick(s);
  assert.equal(me(s).lives, 1); assert.ok(me(s).respawnAt > 0); assert.equal(me(s).kos, 0);
  assert.equal(me(s, "p1").kos, 0, "ohne Treffer keine Gutschrift");
  run(s, SK.respawnMs + 100);
  assert.equal(me(s).respawnAt, -1); assert.equal(me(s).y < SK.spawnY + .1, true); assert.ok(me(s).invUntil > s.time, "Rückkehrschutz"); assert.equal(me(s).dmg, 0);
  put(s, "p0", { x: 20, ground: -1, invUntil: 0 }); tick(s);
  assert.equal(me(s).outAt >= 0, true, "ausgeschieden");
  assert.equal(s.game.winner, "p1"); assert.ok(!s.done, "kurzer Nachlauf");
  run(s, SK.endDelay + 100);
  assert.ok(s.done);
  const st = matchStandings(s);
  assert.equal(st[0].id, "p1"); assert.equal(st[0].place, 1); assert.equal(st[1].place, 2);
  // Nach oben nur in der Trefferstarre.
  const t = make(); far(t); put(t, "p0", { y: 16, ground: -1 }); tick(t);
  assert.equal(me(t).lives, 3, "ohne Treffer kein K.o. nach oben");
}

// Game poses are driven by the same contact markers in the web view and Unity.
{
  const catalog = new Map(clips.map(c => [c.id, c]));
  const b = me(make());
  for (const move of moves) {
    const key = move.act as keyof typeof MOVES;
    assert.ok(catalog.has(move.clip) && MOVES[key], move.act);
    b.act = key;
    const hit = MOVES[key].hits?.[0];
    const shot = "shot" in move ? SHOTS[move.shot as keyof typeof SHOTS] : undefined;
    if (!hit && !shot) continue;
    const contact = shot ? shot.at : move.hold ? hit!.from : (hit!.from + hit!.to) / 2;
    const pose = fightPose(b, b.actAt + contact, -1, false);
    assert.equal(pose.clip, move.clip);
    assert.ok(Math.abs(pose.phase! - catalog.get(move.clip)!.peak!) < 1e-6, move.act);
  }
  for (const m of items) {
    const { act, clip } = m;
    b.act = act as keyof typeof MOVES;
    const { ms, hits } = MOVES[b.act], at = "shot" in m ? SHOTS[m.shot as keyof typeof SHOTS].at : hits ? (hits[0].from + hits[0].to) / 2 : act === "drink" ? 800 : 85;
    const phases = (m.contact !== undefined ? [[0, m.first], [at, m.contact], [ms, m.last]] : m.frames ? [[0, m.first], [ms, m.last]] : [[0, 0], [ms, 1]]) as number[][];
    for (const [t, frame] of phases) {
      const pose = fightPose(b, b.actAt + t, -1, false);
      assert.equal(pose.clip, clip); assert.ok(Math.abs(pose.phase! - frame / (m.frames ?? 1)) < .002, `${act} bei ${t} ms: ${pose.phase}`);
    }
  }
  b.act = "blockLow";
  assert.equal(fightPose(b, b.actAt + 80, b.actAt, false).clip, "blockLowHit");
  const high = { seq: 1, at: 100, kind: "hit", ids: [b.id], text: "", hit: { by: "p1", move: "kickHigh", x: 1, y: 1.6, cls: "medium" } };
  const stunned = { ...b, hitUntil: 900 };
  assert.equal(fightPose(stunned, 200, -1, false, high).clip, "hitHead");
  const airborne = { ...stunned, ground: -1, tumble: true };
  assert.equal(fightPose(airborne, 200, -1, false, high).clip, "airHit");
  assert.equal(fightPose(airborne, 550, -1, false, high).clip, "ninjaAir");
  b.act = "stampfer";
  assert.equal(fightPose(b, 600, -1, false).phase, fightPose(b, 1400, -1, false).phase);
}

// Eingaberichtung beim Tipp, echte Deckungshöhen, Parade und Durchfallen.
{
  const duel = (direction: Partial<MatchInput>, guard: number) => {
    const s = make();
    put(s, "p0", { x: 0 }); put(s, "p1", { x: .9, face: -1 });
    send(s, "p0", direction, { a: true });
    send(s, "p1", { y: guard }, { cmd: 2 });
    tick(s);
    const attack = me(s).act, block = me(s, "p1").act;
    run(s, 280, () => { send(s, "p0"); send(s, "p1"); });
    return { attack, block, target: me(s, "p1") };
  };
  const low = duel({ y: 1 }, 1);
  assert.equal(low.attack, "down"); assert.equal(low.block, "blockLow");
  assert.equal(low.target.dmg, 0); assert.equal(low.target.shield, 65);
  assert.equal(duel({ y: 1 }, 0).target.dmg, 7, "Tiefer Kick trifft unter hoher Deckung");
  const high = duel({ y: -1 }, 1);
  assert.equal(high.attack, "up"); assert.equal(high.target.dmg, 7, "Kinnhaken trifft über tiefer Deckung");
  assert.equal(duel({ y: -1 }, 0).target.dmg, 0);
  assert.equal(duel({ x: .7, y: -.7 }, 1).attack, "kickHigh");
  assert.equal(duel({ x: 1 }, 1).target.dmg, 0, "Mittlere Treffer auf beiden Höhen blockbar");
  const early = duel({}, -1);
  assert.equal(early.block, "parry"); assert.equal(early.target.dmg, 0); assert.equal(early.target.shield, SK.shieldMax);
  assert.equal(duel({ y: 1 }, -1).target.dmg, 7, "Parade zu früh");
  const s = make(); put(s, "p0", { ground: 1, x: -4, y: SK.platforms[0].y });
  run(s, 150, () => send(s, "p0", { y: 1 }));
  send(s, "p0", { y: 1 }, { cmd: 2 }); tick(s);
  assert.equal(me(s).ground, 1); assert.equal(me(s).act, "blockLow");
  send(s, "p0", {}, { cmd: 1 }); tick(s);
  assert.equal(me(s).ground, -1, "Sprung löst auch den tiefen Block");
}

// Neutrale Spezialtaste. Die Welle trifft je Ziel nur einmal und kann unterbrochen werden.
{
  for (const [ms, act, damage] of [[100, "superPunch", 11], [500, "sunPulse", 13], [850, "sunQuake", 16]] as const) {
    const s = make(3);
    put(s, "p0", { x: 0 }); put(s, "p1", { x: 1 }); put(s, "p2", { x: -1.7 });
    send(s, "p0", { hb: true }, { b: true });
    run(s, ms, () => send(s, "p0", { hb: true }));
    send(s, "p0"); tick(s); assert.equal(me(s).act, act);
    run(s, 900);
    assert.equal(me(s, "p1").dmg, damage, act);
    assert.equal(me(s, "p2").dmg, act === "sunQuake" ? damage : 0, "Nur das Beben wirkt nach hinten");
  }
  const s = make(); put(s, "p0", { x: 0 }); put(s, "p1", { x: .9 });
  send(s, "p0", { hb: true }, { b: true });
  run(s, 850, () => send(s, "p0", { hb: true }));
  send(s, "p1", {}, { a: true }); run(s, 950);
  assert.equal(me(s, "p1").dmg, 0, "Treffer beim Ausholen unterbricht das Beben");
}

// Spezial: aufladen macht stärker, Rakete einmal pro Flug und danach hilflos, Stampfer.
{
  const charge = (ms: number) => {
    const t = make(); put(t, "p0", { x: 0 }); put(t, "p1", { x: 2.5 });
    send(t, "p0", { x: 1, hb: true }, { b: true }); run(t, ms, () => send(t, "p0", { x: 1, hb: true }));
    run(t, 400, () => send(t, "p0", { x: 1 }));
    return me(t, "p1").dmg;
  };
  const weak = charge(0), strong = charge(SK.chargeMax + 100);
  assert.equal(weak, MOVES.rempler.hits![0].dmg); assert.ok(strong > weak * 1.3, `aufgeladen ${strong} > ${weak}`);
  const s = make(); far(s); put(s, "p0", { x: -9, y: -3, ground: -1, vy: -2, airJumps: 0 });
  send(s, "p0", { y: -1 }, { b: true }); run(s, 200, () => send(s, "p0", { y: -1 }));
  assert.equal(me(s).act, "rakete"); assert.ok(me(s).vy > 10, "steigt"); assert.ok(me(s).upUsed);
  run(s, 450, () => send(s, "p0", { y: -1 }));
  assert.ok(me(s).helpless, "hilflos nach der Rakete");
  send(s, "p0", { y: -1 }, { b: true }); tick(s);
  assert.notEqual(me(s).act, "rakete", "keine zweite Rakete");
  const t = make(); put(t, "p0", { x: 0, y: 3, ground: -1 }); put(t, "p1", { x: 0.2 });
  send(t, "p0", { y: 1 }, { b: true }); run(t, 600, () => send(t, "p0", { y: 1 }));
  assert.ok(me(t, "p1").dmg >= 6, `Stampfer trifft ${me(t, "p1").dmg}`);
}

// Ausweichen: Block hält Schaden ab und bricht, Rolle macht unverwundbar.
{
  const s = make(); put(s, "p0", { x: 0 }); put(s, "p1", { x: 1, face: -1 });
  send(s, "p1", {}, { cmd: 2 }); tick(s);
  assert.equal(me(s, "p1").act, "block");
  send(s, "p0", {}, { a: true }); run(s, 200, () => { send(s, "p0"); send(s, "p1"); });
  assert.equal(me(s, "p1").dmg, 0, "geblockt"); assert.ok(me(s, "p1").shield < SK.shieldMax);
  put(s, "p1", { shield: 5 }); put(s, "p0", { act: "", queue: [] }); put(s, "p1", { act: "block", actAt: s.time, hitIds: [] });
  send(s, "p0", { x: 1 }, { a: true }); run(s, 300, () => send(s, "p0"));
  assert.equal(me(s, "p1").act, "broken", "Schild gebrochen"); assert.ok(s.events.some(e => e.kind === "break"));
  const t = make(); put(t, "p0", { x: 0 }); put(t, "p1", { x: 1.1, face: -1 });
  send(t, "p1", { x: -1 }, { cmd: 2 }); tick(t);
  assert.equal(me(t, "p1").act, "roll");
  send(t, "p0", {}, { a: true }); run(t, 200, () => { send(t, "p0"); send(t, "p1"); });
  assert.equal(me(t, "p1").dmg, 0, "Rolle unverwundbar");
  // Abklingzeit: sofort danach keine zweite Rolle.
  run(t, 300); send(t, "p1", { x: 1 }, { cmd: 2 }); tick(t);
  assert.notEqual(me(t, "p1").act, "roll");
}

// Waffen: erscheinen, aufheben, Schwert, Blaster mit Nachladen, Bombe, Trank, Werfen.
{
  const s = make(); far(s); put(s, "p0", { x: 0 }); s.game.nextItem = s.time + 50;
  tick(s);
  assert.equal(s.game.items.length, 1, "Waffe fällt"); assert.ok(s.events.some(e => e.kind === "spawn"));
  run(s, 1500);
  assert.ok(s.game.items[0].ground, "liegt");
  const drop = (kind: "sword" | "blaster" | "wand" | "bomb" | "potion", ammo = 1, mags = 0) => {
    const t = make(); far(t); put(t, "p0", { x: 0 });
    t.game.items = [{ id: 99, kind, x: .3, y: 0, vy: 0, ground: true, until: 1e9, ammo, mags }];
    send(t, "p0", {}, { cmd: 3 }); tick(t);
    assert.equal(me(t).weapon, kind); assert.equal(t.game.items.length, 0);
    run(t, 300, () => send(t, "p0"));
    return t;
  };
  const sword = drop("sword"); put(sword, "p1", { x: 1.2 });
  send(sword, "p0", {}, { a: true }); run(sword, 300, () => send(sword, "p0"));
  assert.equal(me(sword, "p1").dmg, MOVES.sword1.hits![0].dmg, "Schwerthieb mit mehr Reichweite");
  const gun = drop("blaster", 2, 1); put(gun, "p1", { x: 6 });
  send(gun, "p0", {}, { a: true }); run(gun, 600, () => send(gun, "p0"));
  assert.equal(me(gun).ammo, 1); assert.equal(me(gun, "p1").dmg, 4, "Schuss trifft auf Distanz");
  send(gun, "p0", {}, { a: true }); run(gun, 400, () => send(gun, "p0"));
  assert.equal(me(gun).ammo, 0);
  send(gun, "p0", {}, { a: true }); tick(gun); assert.equal(me(gun).act, "reload", "leer: nachladen");
  run(gun, MOVES.reload.ms + 100, () => send(gun, "p0"));
  assert.equal(me(gun).ammo, 6); assert.equal(me(gun).mags, 0); assert.ok(gun.events.some(e => e.kind === "reload"));
  for (let i = 0; i < 6; i++) { send(gun, "p0", {}, { a: true }); run(gun, 300, () => send(gun, "p0")); }
  send(gun, "p0", {}, { a: true }); tick(gun);
  assert.equal(me(gun).weapon, "", "ohne Magazine ist der Blaster weg");
  const potion = drop("potion"); put(potion, "p0", { dmg: 50 });
  send(potion, "p0", {}, { a: true }); run(potion, 1100, () => send(potion, "p0"));
  assert.equal(me(potion).dmg, 50 - SK.heal); assert.equal(me(potion).weapon, "");
  const bomb = drop("bomb"); put(bomb, "p1", { x: 4 });
  send(bomb, "p0", { x: 1 }, { a: true }); run(bomb, 2500, () => send(bomb, "p0"));
  assert.ok(bomb.events.some(e => e.kind === "boom"), "Bombe explodiert"); assert.ok(me(bomb, "p1").dmg >= 13, `Bombe trifft ${me(bomb, "p1").dmg}`);
  const thrown = drop("sword"); put(thrown, "p1", { x: 3.5 });
  send(thrown, "p0", { x: 1 }, { cmd: 3 }); run(thrown, 800, () => send(thrown, "p0"));
  assert.equal(me(thrown).weapon, ""); assert.ok(me(thrown, "p1").dmg >= 6, "geworfenes Schwert trifft");
  run(thrown, 1500); assert.equal(thrown.game.items.length, 1, "liegt danach wieder");
  const wand = drop("wand", 1); put(wand, "p1", { x: 4 });
  send(wand, "p0", {}, { a: true }); run(wand, 1000, () => send(wand, "p0"));
  assert.equal(me(wand).weapon, "", "Zauberstab leer"); assert.ok(me(wand, "p1").dmg >= 9, "Feuerball trifft");
}

// Zeitablauf: Leben, dann weniger Schaden; Aufgeben.
{
  const s = make(3, "schulterkampf"); put(s, "p0", { lives: 2, dmg: 80 }); put(s, "p1", { lives: 2, dmg: 20 }); put(s, "p2", { lives: 1, dmg: 0 });
  advanceMatch(s, schulterkampf.meta.seconds * 1000);
  assert.ok(s.done);
  const st = matchStandings(s);
  assert.deepEqual(st.map(r => r.id), ["p1", "p0", "p2"]);
  const t = make(3); removeMatchPlayer(t, "p2");
  assert.ok(me(t, "p2").outAt >= 0);
  assert.equal(matchStandings(t).at(-1)!.id, "p2");
}

// Öffentliche Sicht: fremde Warteschlangen leer, die eigene bleibt; Bots spielen ganze Partien, deterministisch und JSON-fest.
{
  const s = make(); send(s, "p0", {}, { a: true });
  assert.equal(me(s).queue.length, 1);
  assert.equal((publicMatch(s, "p1").game as FightGame).players.p0.queue.length, 0);
  assert.equal((publicMatch(s, "p0").game as FightGame).players.p0.queue.length, 1, "own waiting press for the prediction");
  const play = (count: number, seed: number, restart = false) => {
    let t = createMatch("schulterkampf", Array.from({ length: count }, (_, i) => ({ id: `b${i}`, style: i, bot: true })), seed) as FS;
    let seq = 0, kos = 0;
    while (!t.done && t.time < schulterkampf.meta.seconds * 1000) {
      seq++;
      for (const p of t.players) if (!p.gone) setMatchControl(t, p.id, botMatchInput(t, p.id), seq, t.time);
      tick(t);
      if (restart && seq === 400) t = JSON.parse(JSON.stringify(t)) as FS;
    }
    kos = Object.values(t.game.players).reduce((n, p) => n + p.falls, 0);
    return { t, kos };
  };
  for (const count of [2, 4, 6]) {
    const { t, kos } = play(count, 11 + count);
    assert.ok(t.done, `${count} Bots beenden das Spiel`);
    assert.ok(kos >= 2, `${count} Bots: ${kos} K.o.`);
    assert.ok(Object.values(t.game.players).some(p => p.dealt > 30), "Bots treffen");
  }
  const a = play(4, 5), b = play(4, 5), c = play(4, 5, true);
  assert.deepEqual(a.t.game, b.t.game, "deterministisch");
  assert.deepEqual(c.t.game, a.t.game, "JSON-Neustart");
}

console.log("Super Schulterkampf erfolgreich: Katalog und eigene Kachel, Startplätze und Leben, Laufen, Sprung und Doppelsprung, Plattformen und Durchfallen, schnelles Fallen, Kanten (Greifen, Schutz, Klettern, besetzt, Loslassen, Haltezeit), Treffer mit Kombo und wachsendem Rückstoß, K.o. mit Gutschrift, Rückkehr mit Schutz, Ausscheiden und Sieger, Aufladen, Rakete, Stampfer, Block und Schildbruch, Rolle, Waffen (Erscheinen, Aufheben, Schwert, Blaster mit Nachladen, Bombe, Trank, Werfen, Zauberstab), Zeitablauf, Aufgeben, öffentliche Sicht, Bots mit 2/4/6, Determinismus und JSON-Neustart.");

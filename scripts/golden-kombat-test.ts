import assert from "node:assert/strict";
import { advanceMatch, botMatchInput, createMatch, matchStandings, publicMatch, removeMatchPlayer, setMatchControl } from "../shared/matches/framework";
import { ACT, FACTIONS, FATALITIES, fatalityArrows, fatalityOf, figureFaction, GK, GK_CMD, goldenKombat, MOVES, type Faction, type KombatGame, type Kombatant } from "../shared/matches/goldenKombat";
import { CHARACTERS, type CharacterId } from "../shared/characters";
import { NEUTRAL_MATCH_INPUT, type MatchInput, type MatchState } from "../shared/matches/types";
import { isPlayableMini, miniPool, NEW_MATCH_IDS, PLAYABLE_MINI_IDS } from "../shared/minigameCatalog";
import { fixedMini, isTileMode, MINIGAME_DEFAULTS } from "../shared/minigameModes";
import { hasLookChoice, isMiniLook, matchIdForLook } from "../shared/minigameLooks";
import { createPartyGame } from "../shared/party";
import { GAMES } from "../shared/games";
import { checkKombatMotion } from "./kombat-motion-test";
import { checkKombatSpecials } from "./kombat-specials-test";

type KS = MatchState<KombatGame>;
const seqs = new WeakMap<KS, Map<string, number>>();
/** One control packet: held values plus optional taps (A = Schlag, B = Tritt) and a command. */
function send(s: KS, id: string, values: Partial<MatchInput> = {}, taps: { a?: boolean; b?: boolean; cmd?: number } = {}) {
  const own = seqs.get(s) ?? new Map<string, number>(); seqs.set(s, own);
  const p = s.players.find(q => q.id === id)!, n = (own.get(id) ?? 0) + 1; own.set(id, n);
  setMatchControl(s, id, { ...NEUTRAL_MATCH_INPUT, ...values, ca: p.usedA + (taps.a ? 1 : 0), cb: p.usedB + (taps.b ? 1 : 0), cn: p.usedN + (taps.cmd ? 1 : 0), n: taps.cmd ?? 0 }, n, s.time);
}
const tick = (s: KS) => advanceMatch(s, s.time + 50);
const run = (s: KS, ms: number, each?: () => void) => { const end = s.time + ms; while (s.time < end && !s.done) { each?.(); tick(s); } };
const me = (s: KS, id = "p0") => s.game.players[id];
const put = (s: KS, id: string, values: Partial<Kombatant>) => Object.assign(s.game.players[id], values);
const hold = (s: KS, values: Partial<MatchInput> = {}, other: Partial<MatchInput> = {}) => () => { send(s, "p0", values); send(s, "p1", other); };
const pick = (f: Faction) => GK_CMD[f];
const seat = (id: string, style: number, f: Faction) => ({ id, style, ...(f === "flammen" ? { characterId: "lab_mili" as const } : {}) });

/** A match in its first fight: both picked, the intro is over. */
function fight(a: Faction = "garde", b: Faction = "schatten", seed = 3): KS {
  const s = createMatch("goldenkombat", [seat("p0", 0, a), seat("p1", 1, b)], seed) as KS;
  send(s, "p0", {}, { cmd: pick(a) }); send(s, "p1", {}, { cmd: pick(b) });
  run(s, GK.vsMs + GK.introMs + 200, hold(s));
  assert.equal(s.game.phase, "fight");
  return s;
}
/** Places both fighters on the floor at the given positions, facing each other. */
function place(s: KS, x0: number, x1: number) {
  put(s, "p0", { x: x0, y: 0, vx: 0, vy: 0, ground: true, face: x1 > x0 ? 1 : -1 });
  put(s, "p1", { x: x1, y: 0, vx: 0, vy: 0, ground: true, face: x1 > x0 ? -1 : 1 });
}

// Katalog: eigene Kachel für zwei, nie im Minispiel-Pool.
{
  const game = GAMES.find(g => g.id === "golden-kombat");
  assert.ok(game && game.status === "ready" && game.minPlayers === 2 && game.maxPlayers === 2);
  for (const n of [2, 3, 6]) for (const classic of [true, false]) assert.ok(!miniPool(n, classic).includes("goldenkombat"));
  assert.ok(!NEW_MATCH_IDS.includes("goldenkombat") && !PLAYABLE_MINI_IDS.includes("goldenkombat") && !isPlayableMini("goldenkombat"));
  assert.equal(fixedMini("golden-kombat", MINIGAME_DEFAULTS), "goldenkombat");
  assert.ok(isTileMode("golden-kombat") && isTileMode("schulterkampf") && !isTileMode("free-minigame"));
  const party = createPartyGame([{ id: "a", name: "A" }, { id: "b", name: "B" }], undefined, true, 1, 0, "golden-kombat");
  assert.equal(party.mini?.id, "goldenkombat");
  assert.equal(party.competition?.rounds, 1);
  assert.deepEqual(party.mini?.look, { renderer: "unity", view: "side" });
  assert.ok(isMiniLook("goldenkombat", { renderer: "web", view: "side" }) && isMiniLook("goldenkombat", { renderer: "unity", view: "side" }) && hasLookChoice("goldenkombat"));
  assert.equal(matchIdForLook("goldenkombat", { renderer: "web", view: "side" }), "goldenkombat");
  assert.throws(() => createPartyGame([{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], undefined, true, 1, 0, "golden-kombat"), /Golden Kombat braucht 2 Spieler/);
  assert.throws(() => createMatch("goldenkombat", [{ id: "a", style: 0 }, { id: "b", style: 1 }, { id: "c", style: 2 }], 1));
  assert.equal(goldenKombat.meta.players.join(), "2");
  // Jede Kette führt zu einem bekannten Zug.
  for (const [act, def] of Object.entries(MOVES)) for (const next of Object.values((def as { next?: Record<string, string> }).next ?? {})) if (typeof next === "string") assert.ok(next in MOVES, `${act} → ${next}`);
}

// Fraktionswahl: Wahl bleibt fest, nach Ablauf entscheidet der Zufall, dann VS und Runde 1.
{
  const s = createMatch("goldenkombat", [{ id: "p0", style: 0 }, { id: "p1", style: 1 }], 9) as KS;
  assert.equal(s.game.phase, "select");
  send(s, "p0", {}, { cmd: GK_CMD.schatten }); tick(s);
  send(s, "p0", {}, { cmd: GK_CMD.garde }); tick(s);
  assert.equal(me(s).faction, "schatten", "erste Wahl gilt");
  send(s, "p0", {}, { a: true }); tick(s);
  assert.equal(me(s).act, "", "in der Wahl kein Angriff");
  run(s, GK.selectMs, hold(s));
  assert.ok(me(s, "p1").faction === "garde" || me(s, "p1").faction === "schatten", "zufällige Fraktion nach Ablauf");
  assert.equal(s.game.phase, "vs");
  run(s, GK.vsMs + 100, hold(s));
  assert.equal(s.game.phase, "intro"); assert.equal(s.game.round, 1);
  send(s, "p0", { x: 1 }); run(s, 500, hold(s, { x: 1 }));
  assert.equal(me(s).x, -GK.startX, "in der Ansage bewegt sich niemand");
  run(s, GK.introMs, hold(s));
  assert.equal(s.game.phase, "fight");
}

// Bewegung: Fraktionstempo, rückwärts langsamer, Sprung, Blickrichtung zum Gegner.
{
  const s = fight("garde", "schatten");
  place(s, -4.4, 4.4);
  run(s, 1000, hold(s, { x: 1 }, { x: -1 }));
  assert.ok(Math.abs(me(s).x - (-4.4 + GK.walk.garde)) < .1, `Garde läuft ${me(s).x}`);
  assert.ok(Math.abs(me(s, "p1").x - (4.4 - GK.walk.schatten)) < .1, `Schatten läuft ${me(s, "p1").x}`);
  place(s, -3, 3);
  run(s, 1000, hold(s, { x: -1 }));
  assert.ok(Math.abs(me(s).x - (-3 - GK.back.garde)) < .1, "rückwärts langsamer");
  place(s, -2, 2);
  let top = 0;
  send(s, "p0", { y: -1 }); run(s, 120, hold(s, { y: -1 }));
  run(s, 900, () => { top = Math.max(top, me(s).y); send(s, "p0"); send(s, "p1"); });
  assert.ok(Math.abs(top - GK.jumpVy ** 2 / (2 * GK.gravity)) < .2, `Sprunghöhe ${top}`);
  assert.ok(me(s).ground);
  // Über den Gegner springen: danach schauen beide wieder zueinander.
  place(s, -.5, .5);
  run(s, 100, hold(s, { x: 1, y: -1 }));
  run(s, 900, hold(s));
  assert.ok(me(s).x > me(s, "p1").x, "übersprungen");
  run(s, 100, hold(s));
  assert.equal(me(s).face, -1); assert.equal(me(s, "p1").face, 1);
  // Wände und größter Abstand.
  place(s, -6, 2);
  run(s, 3000, hold(s, { x: -1 }, { x: 1 }));
  assert.ok(me(s).x >= GK.arena.x0 + GK.halfW - 1e-9 && Math.abs(me(s, "p1").x - me(s).x) <= GK.maxGap + 1e-6);
}

// Kombo-Kette Goldkette: drei Treffer in Folge, Name wird angesagt, Schaden skaliert.
{
  const s = fight("garde", "schatten");
  place(s, -.6, .6);
  send(s, "p0", {}, { a: true }); tick(s);
  send(s, "p0", {}, { a: true }); tick(s);
  run(s, 150, hold(s));
  send(s, "p0", {}, { b: true });
  let names: string[] = [];
  run(s, 900, () => { hold(s)(); names.push(...s.events.filter(e => e.kind === "combo").map(e => e.text)); });
  const o = me(s, "p1");
  assert.equal(o.hp, GK.hp - 4 - 5 - 8, `Schaden ${o.hp}`);
  assert.ok(names.includes("Goldkette"));
  assert.equal(me(s).dealt, 17);
  run(s, 800, hold(s));
  assert.equal(o.combo, 0, "Kombo endet, sobald der Gegner frei ist");
}

// Block: mittel stehend gehalten, tief nur geduckt, Überkopf nur stehend; hoch fliegt über Geduckte.
{
  const check = (act: "gT1" | "gDT" | "gFS" | "gS1", guard: Partial<MatchInput>, expect: "block" | "hit" | "miss") => {
    const s = fight("garde", "schatten");
    place(s, -.7, .7);
    run(s, 100, hold(s, {}, guard));
    const input = act === "gT1" ? {} : act === "gDT" ? { y: 1 } : act === "gFS" ? { x: 1 } : {};
    send(s, "p0", input, act === "gT1" || act === "gDT" ? { b: true } : { a: true }); send(s, "p1", guard);
    let blocked = false;
    run(s, 700, () => { send(s, "p0"); send(s, "p1", guard); blocked ||= me(s, "p1").stun === "block"; });
    const o = me(s, "p1");
    if (expect === "block") { assert.ok(blocked, `${act} geblockt`); assert.equal(o.hp, GK.hp, `${act} ohne Schaden`); }
    else if (expect === "hit") assert.ok(o.hp < GK.hp, `${act} trifft`);
    else assert.equal(o.hp, GK.hp, `${act} verfehlt`);
  };
  check("gT1", { ha: true }, "block");
  check("gT1", { ha: true, y: 1 }, "block");
  check("gDT", { ha: true }, "hit");
  check("gDT", { ha: true, y: 1 }, "block");
  check("gFS", { ha: true, y: 1 }, "hit");
  check("gFS", { ha: true }, "block");
  check("gS1", { y: 1 }, "miss");
  check("gT1", {}, "hit");
}

// Aufwärtshaken schleudert hoch, Jonglieren hebt weniger, nach der Landung liegt der Gegner kurz.
{
  const s = fight("garde", "schatten");
  place(s, -.7, .7);
  send(s, "p0", { y: 1 }, { a: true });
  let peak = 0, downSeen = false;
  run(s, 1800, () => { hold(s)(); peak = Math.max(peak, me(s, "p1").y); downSeen ||= me(s, "p1").stun === "down"; });
  assert.ok(peak > 2, `Höhe ${peak}`);
  assert.ok(downSeen, "liegt nach der Landung");
  assert.equal(me(s, "p1").hp, GK.hp - 13);
  // Am Boden liegend kann niemand getroffen werden.
  place(s, -.7, .7); put(s, "p1", { stun: "down", stunUntil: s.time + 500 });
  send(s, "p0", {}, { b: true }); run(s, 400, hold(s));
  assert.equal(me(s, "p1").hp, GK.hp - 13);
}

// Spezialangriffe: Goldtaler (einer zugleich), Zusammenstoß zweier Projektile, Teleport, Rutschtritt, Goldschild.
{
  const s = fight("garde", "schatten");
  place(s, -4, 4);
  send(s, "p0", {}, { cmd: GK_CMD.special }); tick(s);
  run(s, 300, hold(s));
  assert.equal(s.game.shots.length, 1);
  send(s, "p0", {}, { cmd: GK_CMD.special }); run(s, 700, hold(s));
  assert.ok(s.game.shots.length <= 1, "nur ein eigener Taler");
  run(s, 1200, hold(s));
  assert.equal(me(s, "p1").hp, GK.hp - 8, "Taler trifft");
  // Zusammenstoß.
  const c = fight("garde", "schatten");
  place(c, -4, 4);
  send(c, "p0", {}, { cmd: GK_CMD.special }); send(c, "p1", {}, { cmd: GK_CMD.special });
  run(c, 1500, hold(c));
  assert.equal(me(c).hp, GK.hp); assert.equal(me(c, "p1").hp, GK.hp);
  assert.ok(c.events.some(e => e.kind === "clash") || c.eventSeq > 0);
  // Schattenschritt: erscheint hinter der Garde und trifft.
  const t = fight("schatten", "garde");
  place(t, -3, 1);
  send(t, "p0", { y: 1 }, { cmd: GK_CMD.special }); tick(t);
  run(t, 350, hold(t));
  assert.ok(me(t).x > me(t, "p1").x, `hinter dem Gegner: ${me(t).x}`);
  run(t, 500, hold(t));
  assert.equal(me(t, "p1").hp, GK.hp - 9);
  // Sichelrutsch ist tief: stehender Block hilft nicht.
  const r = fight("schatten", "garde");
  place(r, -2.5, 0);
  send(r, "p0", { x: -1 }, { cmd: GK_CMD.special }); send(r, "p1", { ha: true });
  run(r, 800, hold(r, {}, { ha: true }));
  assert.equal(me(r, "p1").hp, GK.hp - 8, "Rutschtritt trifft stehend Blockende");
  // Goldschild fängt einen Tritt und kontert.
  const k = fight("garde", "schatten");
  place(k, -.6, .6);
  send(k, "p0", { x: -1 }, { cmd: GK_CMD.special }); tick(k);
  send(k, "p1", {}, { b: true });
  run(k, 900, hold(k));
  assert.equal(me(k).hp, GK.hp, "Garde unverletzt");
  assert.equal(me(k, "p1").hp, GK.hp - 12, "Konter trifft");
  assert.ok(k.events.some(e => e.kind === "parry") || me(k, "p1").stun !== "");
}

// Wurf schlägt Block, verfehlt aus der Ferne; Super nur mit voller Leiste; Ausbrecher kostet halbe Leiste.
{
  const s = fight("garde", "schatten");
  place(s, -.6, .6);
  run(s, 100, hold(s, {}, { ha: true }));
  send(s, "p0", {}, { cmd: GK_CMD.throw }); send(s, "p1", { ha: true });
  run(s, 400, hold(s, {}, { ha: true }));
  assert.equal(me(s, "p1").stun, "held", "der Griff hält den Blockenden");
  run(s, 300, hold(s, {}, { ha: true }));
  assert.equal(me(s, "p1").hp, GK.hp - 12, "Wurf trifft trotz Block");
  assert.ok(me(s, "p1").x < me(s).x, "über die Schulter geworfen");
  const w = fight("garde", "schatten");
  place(w, -2, 2);
  send(w, "p0", {}, { cmd: GK_CMD.throw }); run(w, 700, hold(w));
  assert.equal(me(w, "p1").hp, GK.hp);
  // Super.
  const u = fight("garde", "schatten");
  place(u, -1.5, 1.5);
  send(u, "p0", {}, { cmd: GK_CMD.super }); run(u, 300, hold(u));
  assert.equal(me(u).act, "", "ohne volle Leiste kein Super");
  put(u, "p0", { meter: GK.meterMax });
  send(u, "p0", {}, { cmd: GK_CMD.super }); run(u, 4600, hold(u));
  assert.equal(me(u).meter, 0);
  assert.equal(me(u, "p1").hp, GK.hp - 8 - 4 - 5 - 5 - 12, "die ganze Ulti");
  // Die Ulti hat nur eine Variante, gleich welche Richtung gedrückt ist.
  for (const [faction, act] of [["garde", "gSuper"], ["schatten", "sSuper"], ["flammen", "fSuper"]] as const) for (const [x, y] of [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0]]) {
    const one = fight(faction, "garde");
    place(one, -1.5, 1.5); put(one, "p0", { meter: GK.meterMax });
    send(one, "p0", { x, y, hb: true }, { cmd: GK_CMD.super }); tick(one);
    assert.equal(me(one).act, act, `${faction} ${x}/${y}`);
  }
  // Meteorhammer (in der Luft ↓ + Spezial): landet aus jeder Höhe nach einer halben Sekunde, ohne die Leiste zu brauchen.
  const slam = (faction: Faction, distance: number, other: Partial<MatchInput> = {}, { at = 200, jumpAt = -1 } = {}) => {
    const m = fight(faction, "garde");
    place(m, 0, distance); send(m, "p0", {}, { cmd: GK_CMD.jump });
    const act = ACT[faction].AirDown, start = m.time; let from = -1, landed = -1, jumped = false;
    run(m, at + 1500, () => {
      const t = m.time - start;
      if (from < 0 && t >= at) { from = 0; send(m, "p0", { y: 1, hb: true }, { cmd: GK_CMD.specialV2 }); } else send(m, "p0");
      if (!jumped && jumpAt >= 0 && t >= at + jumpAt) { jumped = true; send(m, "p1", {}, { cmd: GK_CMD.jump }); } else send(m, "p1", other);
      const b = me(m); if (b.act === act) { if (!from) from = b.actAt; if (landed < 0 && b.ground) landed = m.time - from; }
    });
    assert.ok(from > 0, `${act} startet`); assert.ok(Math.abs(landed - MOVES[act as "gMeteor"].slam[1]) <= 50, `${act} aus ${at} ms: landet nach ${landed} ms`);
    assert.equal(me(m).act, ""); assert.ok(me(m).ground);
    return m;
  };
  for (const at of [0, 100, 350, 500]) slam("garde", 6, {}, { at });
  assert.equal(me(slam("garde", 2.2), "p1").hp, GK.hp - 13, "voller Treffer");
  assert.equal(me(slam("garde", 2.2, { ha: true }), "p1").hp, GK.hp - 3, "stehend geblockt");
  assert.equal(me(slam("garde", 2.2, { ha: true, y: 1 }), "p1").hp, GK.hp - 13, "geduckte Deckung hilft nicht");
  assert.equal(me(slam("garde", 2.2, {}, { jumpAt: 300 }), "p1").hp, GK.hp, "übersprungen");
  assert.equal(me(slam("garde", 6), "p1").hp, GK.hp, "zu weit weg");
  assert.ok(me(slam("garde", 2.2)).meter > 0, "füllt die Leiste wie jeder Spezialangriff");
  assert.equal(me(slam("flammen", 2.2), "p1").hp, GK.hp - 12, "Meteorschlag");
  // Sichelmond: erst hoch, dann tief. Eine Deckung allein hält nur einen der beiden Schläge.
  assert.equal(me(slam("schatten", 1.4), "p1").hp, GK.hp - 12, "beide Schläge");
  assert.equal(me(slam("schatten", 1.4, { ha: true }), "p1").hp, GK.hp - 1 - 5, "stehend: die Klingen treffen");
  assert.equal(me(slam("schatten", 1.4, { ha: true, y: 1 }), "p1").hp, GK.hp - 7 - 5, "geduckt: schon der Schlag von oben trifft");
  assert.equal(me(slam("schatten", 2.6), "p1").hp, GK.hp - 5, "weiter weg reichen nur die Klingen");
  // Ausbrecher.
  const b = fight("schatten", "garde");
  place(b, -.6, .6); put(b, "p1", { meter: 60 });
  send(b, "p0", {}, { a: true }); run(b, 150, hold(b));
  assert.equal(me(b, "p1").stun, "hit");
  send(b, "p1", { ha: true }, { cmd: GK_CMD.block }); tick(b);
  assert.equal(me(b, "p1").act, "breaker"); assert.ok(me(b, "p1").meter < 15);
  assert.equal(me(b).stun, "hit", "Angreifer wird zurückgestoßen");
  // Ohne Leiste bleibt der Block-Tipp wirkungslos.
  const n = fight("schatten", "garde");
  place(n, -.6, .6);
  send(n, "p0", {}, { a: true }); run(n, 150, hold(n));
  send(n, "p1", { ha: true }, { cmd: GK_CMD.block }); tick(n);
  assert.notEqual(me(n, "p1").act, "breaker");
}

// Runden: K.o. zählt, Zeitende nach Energie, Unentschieden ohne Punkt, Leiste bleibt.
{
  const s = fight();
  put(s, "p1", { hp: 3 }); put(s, "p0", { meter: 40 });
  place(s, -.7, .7);
  send(s, "p0", {}, { b: true }); run(s, 300, hold(s));
  assert.equal(s.game.phase, "ko"); assert.equal(me(s).rounds, 1); assert.equal(s.game.roundWinner, "p0");
  assert.ok(s.game.flawless, "ohne eigenen Schaden");
  run(s, GK.koMs + 100, hold(s));
  assert.equal(s.game.round, 2); assert.equal(s.game.phase, "intro");
  assert.equal(me(s).hp, GK.hp); assert.ok(me(s).meter >= 40, "Leiste bleibt");
  assert.equal(me(s).x, -GK.startX);
  run(s, GK.introMs + 100, hold(s));
  put(s, "p0", { hp: 40 }); put(s, "p1", { hp: 60 });
  run(s, GK.roundMs + 100, hold(s));
  assert.equal(s.game.roundEnd, "time"); assert.equal(me(s, "p1").rounds, 1);
  run(s, GK.koMs + GK.introMs + 200, hold(s));
  put(s, "p0", { hp: 50 }); put(s, "p1", { hp: 50 });
  run(s, GK.roundMs + 100, hold(s));
  assert.equal(s.game.roundWinner, ""); assert.equal(me(s).rounds, 1); assert.equal(me(s, "p1").rounds, 1);
  // Nach fünf Runden ohne zwei Siege entscheiden die Punkte.
  const m = fight();
  put(m, "p0", { rounds: 1 }); put(m, "p1", { rounds: 1 }); m.game.round = GK.maxRounds;
  put(m, "p0", { hp: 70 }); put(m, "p1", { hp: 70 });
  run(m, GK.roundMs + GK.koMs + 300, hold(m));
  assert.equal(m.game.phase, "end"); assert.equal(m.game.winner, undefined, "Gleichstand bis zum Schaden");
  run(m, GK.endMs + 100, hold(m));
  assert.ok(m.done);
  assert.equal(matchStandings(m)[0].place, 1); assert.equal(matchStandings(m)[1].place, 1, "geteilter Platz");
}

/** A match at FINISH IT!: p0 has won two rounds, p1 stands dizzy. */
function finishIt(a: Faction, distance: number) {
  const s = fight(a, "schatten");
  put(s, "p0", { rounds: 1 }); put(s, "p1", { hp: 2 });
  place(s, -.7, .7);
  send(s, "p0", {}, { b: true }); run(s, 300, hold(s));
  run(s, 1500, hold(s));
  assert.equal(s.game.phase, "finish"); assert.equal(me(s, "p1").stun, "dizzy"); assert.ok(s.game.phaseAt >= 0);
  assert.equal(s.game.winner, "p0"); assert.equal(me(s).rounds, 2);
  place(s, -distance / 2, distance / 2);
  run(s, 100, hold(s));
  return s;
}
/** Enters a direction sequence (relative to p0's facing) with neutral gaps, then a button. */
function enter(s: KS, seq: readonly number[], button: "a" | "b") {
  const face = me(s).face;
  for (const d of seq) {
    const v = d === 1 ? { x: face } : d === 2 ? { x: -face } : d === 3 ? { y: 1 } : { y: -1 };
    send(s, "p0", v); tick(s); tick(s);
    send(s, "p0"); tick(s); tick(s);
  }
  send(s, "p0", {}, button === "a" ? { a: true } : { b: true });
  run(s, 200, hold(s));
}

// Fatality: richtige Eingabe im richtigen Abstand; sonst beendet ein normaler Treffer den Kampf.
{
  const [statue, nail] = FATALITIES.garde, [gallows] = FATALITIES.schatten;
  assert.deepEqual(fatalityArrows(statue, 1), ["→", "→", "↓"]);
  assert.deepEqual(fatalityArrows(nail, 1), ["↓", "→", "↓"]);
  assert.deepEqual(fatalityArrows(gallows, -1), ["→", "↓", "→"]);
  const s = finishIt("garde", 1.4);
  assert.equal(fatalityOf(s.game), undefined);
  enter(s, statue.seq, statue.button);
  assert.equal(s.game.phase, "fatality"); assert.equal(s.game.finisher, "fatality"); assert.ok(me(s).fatality);
  assert.equal(fatalityOf(s.game), statue);
  assert.equal(me(s, "p1").stun, "fatal");
  run(s, statue.ms! + GK.endMs + 200, hold(s));
  assert.ok(s.done);
  const top = matchStandings(s)[0];
  assert.equal(top.id, "p0"); assert.match(top.detail ?? "", /Fatality/); assert.equal(top.score, 2);
  // Die zweite der Garde: eigene Folge, gleiche Taste. Ein älterer Stand ohne Kennung zeigt die erste.
  const hammer = finishIt("garde", 1.4);
  enter(hammer, nail.seq, nail.button);
  assert.equal(hammer.game.phase, "fatality"); assert.equal(hammer.game.fatality, "nagel"); assert.equal(fatalityOf(hammer.game), nail);
  assert.equal(fatalityOf({ ...hammer.game, fatality: undefined }), statue);
  const away = finishIt("garde", 2.4);
  enter(away, nail.seq, nail.button);
  assert.notEqual(away.game.finisher, "fatality");
  // Schattenklan aus der Ferne.
  const far = finishIt("schatten", 3.6);
  enter(far, gallows.seq, gallows.button);
  assert.equal(far.game.finisher, "fatality"); assert.equal(fatalityOf(far.game), gallows);
  // Falscher Abstand: der Tritt ist ein normaler Treffer.
  const near = finishIt("schatten", .8);
  enter(near, gallows.seq, gallows.button);
  assert.equal(near.game.finisher, "hit"); assert.equal(near.game.phase, "end");
  // Falsche Folge.
  const wrong = finishIt("garde", 1.4);
  enter(wrong, [1, 3, 1], "a");
  assert.notEqual(wrong.game.finisher, "fatality");
  // Nichts tun: nach Ablauf fällt der Gegner von selbst.
  const idle = finishIt("garde", 2);
  run(idle, GK.finishMs + 100, hold(idle));
  assert.equal(idle.game.phase, "end"); assert.equal(idle.game.finisher, ""); assert.equal(me(idle, "p1").stun, "ko");
  // Der Verlierer kann in FINISH IT! nichts tun.
  const still = finishIt("garde", 1.2);
  send(still, "p1", {}, { a: true }); run(still, 400, hold(still, {}, { x: -1 }));
  assert.equal(me(still, "p1").act, ""); assert.equal(me(still).hp, GK.hp);
}

// Sicht: fremde wartende Tipps und Richtungsverlauf bleiben verborgen; Aufgeben beendet den Kampf.
{
  const s = fight();
  place(s, -2, 2);
  send(s, "p0", { x: 1 }); tick(s);
  put(s, "p0", { queue: [{ k: "a", x: 0, y: 0, at: s.time }] });
  const other = publicMatch(s, "p1").game as KombatGame, own = publicMatch(s, "p0").game as KombatGame;
  assert.equal(other.players.p0.queue.length, 0); assert.equal(other.players.p0.hist.length, 0);
  assert.equal(own.players.p0.queue.length, 1); assert.ok(own.players.p0.hist.length >= 1);
  removeMatchPlayer(s, "p1");
  assert.ok(s.done); assert.equal(matchStandings(s)[0].id, "p0"); assert.equal(s.game.winner, "p0");
}

// Feste Fraktionen: Die Figur bestimmt sie; wer eine freie Figur spielt, wählt Garde oder Schattenklan.
{
  const own = createMatch("goldenkombat", [{ id: "p0", style: 0, characterId: "lab_mili" }, { id: "p1", style: 1, characterId: "lab_goldie_forge" }], 4) as KS;
  tick(own);
  assert.equal(own.game.phase, "vs", "ohne Wahl weiter");
  assert.deepEqual([me(own).faction, me(own, "p1").faction], ["flammen", "schatten"]);
  for (const [figure, faction] of [["rig_sonnenschmied", "garde"], ["lab_schmidt_forge", "garde"], ["rig_max", "garde"], ["lab_max_forge", "garde"], ["lab_goldie_forge", "schatten"], ["lab_lil_forge", "schatten"], ["lab_kroesus", "flammen"], ["lab_mili", "flammen"]] as const)
    assert.equal(figureFaction(figure), faction, figure);
  assert.ok(CHARACTERS.every(c => figureFaction(c.id)), "jede wählbare Figur gehört zu einer Fraktion");
  for (const faction of FACTIONS) assert.ok(CHARACTERS.filter(c => figureFaction(c.id) === faction).length >= 2, `${faction}: mindestens zwei Figuren`);
  const free = createMatch("goldenkombat", [{ id: "p0", style: 0, characterId: "rig_max" }, { id: "p1", style: 1, characterId: "rig_malik" }], 4) as KS;
  send(free, "p0", {}, { cmd: GK_CMD.schatten }); send(free, "p1", {}, { cmd: GK_CMD.flammen }); tick(free);
  assert.deepEqual([me(free).faction, me(free, "p1").faction, free.game.phase], ["garde", "", "select"], "feste Figur bleibt, Flammenteufel sind nicht wählbar");
  send(free, "p1", {}, { cmd: GK_CMD.schatten }); tick(free);
  assert.equal(me(free, "p1").faction, "schatten"); assert.equal(free.game.phase, "vs");
}

// Brennender Luftkuss: eigene Folge, aus der Entfernung, längere Szene.
{
  const [kiss] = FATALITIES.flammen;
  const s = finishIt("flammen", 2.4);
  enter(s, kiss.seq, kiss.button);
  assert.equal(s.game.phase, "fatality"); assert.equal(fatalityOf(s.game), kiss);
  run(s, GK.fatalityMs + 200, hold(s));
  assert.equal(s.game.phase, "fatality", "die Szene dauert länger als die Grundzeit");
  run(s, kiss.ms! - GK.fatalityMs, hold(s));
  assert.equal(s.game.phase, "end");
  const near = finishIt("flammen", 1.1);
  enter(near, kiss.seq, kiss.button);
  assert.equal(near.game.finisher, "hit", "aus der Nähe ein normaler Treffer");
}

// Bots: komplette Partien enden rechtzeitig, deterministisch und nach JSON-Neustart identisch.
{
  let seen = new Set<string>();
  const play = (ids: [string, string], seed: number, restartAt?: number, figures: (CharacterId | undefined)[] = []) => {
    seen = new Set();
    let s = createMatch("goldenkombat", ids.map((id, i) => ({ id, style: i, bot: true, ...(figures[i] ? { characterId: figures[i] } : {}) })), seed) as KS;
    const seq: Record<string, number> = {};
    while (!s.done && s.time < goldenKombat.meta.seconds * 1000) {
      for (const id of ids) setMatchControl(s, id, botMatchInput(s, id), seq[id] = (seq[id] ?? 0) + 1, s.time);
      advanceMatch(s, s.time + 50);
      for (const id of ids) { const b = s.game.players[id]; seen.add(b.act); if (b.boost) seen.add("boost"); if (b.comeback) seen.add("comeback"); }
      if (restartAt !== undefined && s.time === restartAt) s = JSON.parse(JSON.stringify(s));
    }
    return s;
  };
  let fatalities = 0, meteors = 0, dashes = 0, evades = 0, boosts = 0, comebacks = 0;
  const winners = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const ids: [string, string] = [`bot-a${i}`, `bot-b${i}`];
    const s = play(ids, 100 + i);
    assert.ok(s.done && s.time < goldenKombat.meta.seconds * 1000, `Bot-Partie ${i} endet vor dem Zeitlimit`);
    assert.ok(s.game.winner, "Bots spielen bis zur Entscheidung");
    winners.add(s.game.players[s.game.winner!].faction);
    if (s.game.finisher === "fatality") fatalities++;
    meteors += seen.has("gMeteor") ? 1 : 0;
    dashes += seen.has("gDash") || seen.has("sDash") ? 1 : 0;
    evades += seen.has("gEvade") || seen.has("sEvade") ? 1 : 0;
    boosts += seen.has("boost") ? 1 : 0;
    comebacks += seen.has("comeback") ? 1 : 0;
    if (i < 2) {
      const again = play(ids, 100 + i, 30000);
      assert.deepEqual(again.game, s.game, "Neustart aus JSON setzt exakt fort");
    }
  }
  assert.ok(fatalities >= 2, `Bots zeigen Fatalities (${fatalities})`);
  assert.ok(meteors >= 1, "Bots schlagen auch mit dem Meteorhammer zu");
  assert.ok(dashes >= 4 && evades >= 4, `Bots stoßen vor und weichen aus (${dashes}, ${evades})`);
  assert.ok(boosts >= 4 && comebacks >= 4, `Bots verstärken Spezialangriffe und erreichen das Comeback (${boosts}, ${comebacks})`);
  assert.equal(winners.size, 2, "beide Fraktionen gewinnen");
  // Flammenteufel gegen beide anderen Fraktionen: Die Bots nutzen alle eigenen Züge, und das Kräfteverhältnis stimmt.
  const used = new Set<string>(), won = { flammen: 0, garde: 0, schatten: 0 };
  let kisses = 0;
  for (let i = 0; i < 24; i++) {
    const rival = i % 2 ? "rig_max" as const : "lab_goldie_forge" as const, first = i % 4 < 2;
    const s = play([`f${i}`, `r${i}`], 500 + i, i === 0 ? 30000 : undefined, first ? ["lab_mili", rival] : [rival, "lab_mili"]);
    assert.ok(s.done && s.game.winner, `Flammen-Partie ${i}`);
    won[s.game.players[s.game.winner!].faction as Faction]++;
    if (s.game.fatality === "luftkuss") kisses++;
    for (const act of seen) used.add(act);
  }
  // Rare moves (the dive comes in about one round of forty) may need more matches than the balance does.
  const moves = ["fBall", "fGift", "fSprung", "fPuls", "fHaken", "fDive", "fSuper", "fMeteor", "fThrow", "fDash", "fEvade", "fR4", "fS3", "fFS2"];
  for (let i = 24; i < 96 && moves.some(act => !used.has(act)); i++) { play([`f${i}`, `r${i}`], 500 + i, undefined, ["lab_mili", "rig_max"]); for (const act of seen) used.add(act); }
  for (const act of moves) assert.ok(used.has(act), `Bots nutzen ${act}`);
  assert.ok(kisses >= 1, "Bots zeigen den Brennenden Luftkuss");
  assert.ok(won.flammen >= 7 && won.flammen <= 17, `Flammenteufel gewinnen ${won.flammen} von 24 (Garde ${won.garde}, Schattenklan ${won.schatten})`);
}

// Die Web-Ansicht zeigt jeden Zug mit einem passenden Clip.
await checkKombatMotion();
checkKombatSpecials();

console.log("Golden Kombat erfolgreich: Katalog und eigene Kachel, Fraktionswahl, Laufen, Sprung und Überspringen, Wände und Abstand, Kombo-Ketten mit Ansage und Skalierung, Block hoch/mittel/tief/Überkopf, Aufwärtshaken und Jonglieren, Goldtaler, Zusammenstoß, Schattenschritt, Sichelrutsch, Goldschild-Konter, Wurf, Super, Ausbrecher, Runden mit K.o., Zeitende und Unentschieden, Punkteentscheid, FINISH IT! mit Fatality, falschem Abstand, falscher Folge und Ablauf, öffentliche Sicht, Aufgeben, Bots, Determinismus und JSON-Neustart.");

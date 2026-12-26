/** Super Schulterkampf scenarios: one family per rule area. */
import assert from "node:assert/strict";
import { matchStandings } from "../../shared/matches/framework";
import { MOVES, SHOTS, SK } from "../../shared/matches/schulterkampf";
import { DOWN, LEFT, RIGHT, UP, UP_LEFT, UP_RIGHT, actsOf, command, eventsOf, final, hold, least, most, series, tapA, tapB } from "./helpers";
import type { PutValue, Scenario } from "./runner";

const JUMP = 1, DODGE = 2, ITEM = 3;
/** Two fighters on the main stage: p0 at x0 looking right, p1 at x1 looking left. */
const at = (x0: number, x1: number, a: Record<string, PutValue> = {}, b: Record<string, PutValue> = {}) => ({ 0: { x: x0, face: 1, ...a }, 1: { x: x1, face: -1, ...b } });
const alone = (a: Record<string, PutValue>) => ({ 0: { x: 0, face: 1, ...a }, 1: { x: 7, face: -1 } });
const charge = (t: number, dir: Partial<{ x: number; y: number }> = {}) => ({ t, p: 0, hold: { hb: true, ...dir }, tap: { b: 1 } });
const sk = (sc: Omit<Scenario, "game"> & { game?: Scenario["game"] }): Scenario => ({ game: "schulterkampfvoll", ...sc });

export const SCHULTERKAMPF_SCENARIOS: Scenario[] = [
  // ---- Angriffe am Boden und in der Luft
  sk({ id: "sk-jab", family: "angriff", title: "Schlag trifft mittig", put: at(0, .9), cues: [tapA(0, 0)], ms: 400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jab1"]); assert.equal(final(r, 1).dmg, 3); assert.equal(eventsOf(r, "hit", 1).length, 1); } }),
  sk({ id: "sk-kinnhaken", family: "angriff", title: "Angriff oben: Kinnhaken schleudert hoch", put: at(0, .9), cues: [tapA(0, 0, UP)], ms: 500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["up"]); assert.equal(final(r, 1).dmg, 7); assert.ok(most(r, 1, "vy") > 6, "steil nach oben"); } }),
  sk({ id: "sk-laufschlag", family: "angriff", title: "Angriff seitlich (auch im Laufen): Schlag mit Schritt, kein Tritt", put: at(0, 1.2), cues: [tapA(0, 0, RIGHT)], ms: 500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jabRun"]); assert.equal(final(r, 1).dmg, 3); assert.ok(final(r, 0).x > .3, "Schritt nach vorn"); } }),
  sk({ id: "sk-lauf-daumen", family: "angriff", title: "Laufen mit leicht angehobenem Daumen: weiter Schlag mit Schritt, kein hoher Kick", put: at(0, 1.2), cues: [tapA(0, 0, { x: .95, y: -.3 })], ms: 500,
    check: r => assert.deepEqual(actsOf(r, 0), ["jabRun"]) }),
  sk({ id: "sk-tiefer-kick", family: "angriff", title: "Angriff unten: tiefer Kick", put: at(0, .9), cues: [tapA(0, 0, DOWN)], ms: 600,
    check: r => { assert.deepEqual(actsOf(r, 0), ["down"]); assert.equal(final(r, 1).dmg, 7); } }),
  sk({ id: "sk-hoher-kick", family: "angriff", title: "Angriff schräg oben: hoher Kick", put: at(0, .9), cues: [tapA(0, 0, UP_RIGHT)], ms: 650,
    check: r => { assert.deepEqual(actsOf(r, 0), ["kickHigh"]); assert.equal(final(r, 1).dmg, 9); } }),
  sk({ id: "sk-luft", family: "angriff", title: "Luftangriff, danach Landeverzögerung", put: at(0, .9, { y: 1, ground: -1 }), cues: [tapA(0, 0)], ms: 600,
    check: r => { assert.deepEqual(actsOf(r, 0).slice(0, 2), ["air", "landLag"]); assert.equal(final(r, 1).dmg, 7); } }),
  sk({ id: "sk-luft-hoch", family: "angriff", title: "Luftangriff oben trifft einen Gegner darüber", put: at(0, .3, { y: .2, ground: -1, vy: 8 }, { y: 1.6, ground: -1 }), cues: [tapA(0, 0, UP)], ms: 400,
    check: r => { assert.equal(actsOf(r, 0)[0], "airUp"); assert.equal(final(r, 1).dmg, 7); } }),
  sk({ id: "sk-luft-runter", family: "angriff", title: "Luftangriff unten trifft einen stehenden Gegner", put: at(.2, .2, { y: 2, ground: -1 }), cues: [tapA(0, 0, DOWN)], ms: 500,
    check: r => { assert.equal(actsOf(r, 0)[0], "airDown"); assert.equal(final(r, 1).dmg, 9); } }),

  // ---- Ketten
  sk({ id: "sk-jab-kette", family: "kette", title: "Schlag, Schlag, Schlag: 3 + 3 + 6", put: at(0, .9), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0)], ms: 800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jab1", "jab2", "jab3"]); assert.equal(final(r, 1).dmg, 12); } }),
  sk({ id: "sk-jab-kette-reichweite", family: "kette", title: "Aus 1 m verfehlt der dritte Schlag: der Rückstoß trägt aus der Reichweite", put: at(0, 1), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0)], ms: 800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jab1", "jab2", "jab3"]); assert.equal(final(r, 1).dmg, 6); } }),
  sk({ id: "sk-frontkick-abschluss", family: "kette", title: "Schlag, Schlag, seitlich: Frontkick als Abschluss", put: at(0, .9), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0, RIGHT)], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jab1", "jab2", "side"]); assert.equal(eventsOf(r, "hit", 1).at(-1)?.hit?.move, "side"); } }),
  sk({ id: "sk-laufkette", family: "kette", title: "Im Laufen dreimal Angriff: Laufschlag, Gerade, Frontkick", put: at(0, 1.4), cues: [tapA(0, 0, RIGHT), tapA(150, 0, RIGHT), tapA(300, 0, RIGHT)], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jabRun", "jab2", "side"]); assert.ok(final(r, 1).dmg >= 11, `Schaden ${final(r, 1).dmg}`); } }),
  sk({ id: "sk-kette-gepuffert", family: "kette", title: "Zu früher zweiter Schlag wartet im Puffer", put: at(0, 1), cues: [tapA(0, 0), tapA(50, 0)], ms: 600,
    check: r => assert.deepEqual(actsOf(r, 0), ["jab1", "jab2"]) }),
  sk({ id: "sk-kette-zu-spaet", family: "kette", title: "Nach dem Ende beginnt die Kette neu", put: alone({}), cues: [tapA(0, 0), tapA(350, 0)], ms: 800,
    check: r => assert.deepEqual(actsOf(r, 0), ["jab1", "jab1"]) }),
  sk({ id: "sk-schwert-kette", family: "kette", title: "Schwert: drei Hiebe", put: at(0, 1.2, { weapon: "sword" }), cues: [tapA(0, 0), tapA(200, 0), tapA(400, 0)], ms: 1200,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sword1", "sword2", "sword3"]); assert.ok(final(r, 1).dmg >= 13, `Schwerttreffer ${final(r, 1).dmg}`); } }),

  // ---- Aufladen
  sk({ id: "sk-superschlag", family: "laden", title: "Spezial kurz: Superschlag", put: at(0, 1), cues: [charge(0), hold(100, 0, { hb: false })], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "superPunch"]); assert.equal(final(r, 1).dmg, 11); } }),
  sk({ id: "sk-sonnenpuls", family: "laden", title: "Spezial ab 0,4 s: Sonnenpuls", put: at(0, 1), cues: [charge(0), hold(500, 0, { hb: false })], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "sunPulse"]); assert.equal(final(r, 1).dmg, 13); } }),
  sk({ id: "sk-sonnenbeben", family: "laden", title: "Volle Ladung: Sonnenbeben trifft vorn und hinten", players: 3,
    put: { 0: { x: 0, face: 1 }, 1: { x: 1, face: -1 }, 2: { x: -1.7, face: 1 } }, cues: [charge(0)], ms: 1800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "sunQuake"]); assert.equal(final(r, 1).dmg, 16); assert.equal(final(r, 2).dmg, 16); } }),
  sk({ id: "sk-rempler", family: "laden", title: "Spezial seitlich ungeladen: Rempler", put: at(0, 2.5), cues: [{ t: 0, p: 0, hold: { x: 1 }, tap: { b: 1 } }], ms: 700,
    check: r => { assert.deepEqual(actsOf(r, 0), ["rempler"], "losgelassen im selben Schritt"); assert.equal(final(r, 1).dmg, 9); } }),
  sk({ id: "sk-rempler-voll", family: "laden", title: "Voll geladener Rempler macht mehr Schaden", put: at(0, 2.5), cues: [charge(0, { x: 1 })], ms: 1500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "rempler"]); assert.equal(final(r, 1).dmg, 13); } }),
  sk({ id: "sk-rakete", family: "laden", title: "Rakete einmal pro Flug, danach hilflos", put: alone({ x: -9, y: -3, ground: -1, vy: -2, airJumps: 0 }),
    cues: [{ t: 0, p: 0, hold: { y: -1 }, tap: { b: 1 } }, { t: 700, p: 0, tap: { b: 1 } }], ms: 900,
    check: r => { assert.equal(actsOf(r, 0).filter(a => a === "rakete").length, 1); assert.ok(series(r, 0).some(me => me.helpless), "hilflos"); assert.ok(most(r, 0, "vy") > 15); } }),
  sk({ id: "sk-stampfer", family: "laden", title: "Stampfer aus der Luft", put: at(0, .2, { y: 3, ground: -1 }), cues: [{ t: 0, p: 0, hold: { y: 1 }, tap: { b: 1 } }], ms: 900,
    check: r => { assert.ok(actsOf(r, 0).includes("stampfer")); assert.ok(final(r, 1).dmg >= 6, `Stampfer ${final(r, 1).dmg}`); } }),

  // ---- Abwehr
  sk({ id: "sk-block", family: "abwehr", title: "Block hält Mitte ab und kostet Schild", put: at(0, 1), cues: [command(0, 1, DODGE), tapA(50, 0)], ms: 400,
    check: r => { assert.equal(final(r, 1).dmg, 0); assert.equal(least(r, 1, "shield"), SK.shieldMax - 3 * SK.shieldCost); assert.equal(eventsOf(r, "block", 1).length, 1); } }),
  sk({ id: "sk-block-gegen-tief", family: "abwehr", title: "Hoher Block: tiefer Kick trifft", put: at(0, .9), cues: [command(0, 1, DODGE), tapA(0, 0, DOWN)], ms: 400,
    check: r => assert.equal(final(r, 1).dmg, 7) }),
  sk({ id: "sk-tiefblock", family: "abwehr", title: "Tiefer Block hält den tiefen Kick", put: at(0, .9), cues: [command(0, 1, DODGE, DOWN), tapA(0, 0, DOWN)], ms: 400,
    check: r => { assert.deepEqual(actsOf(r, 1), ["blockLow"]); assert.equal(final(r, 1).dmg, 0); assert.equal(least(r, 1, "shield"), 65); } }),
  sk({ id: "sk-tiefblock-gegen-hoch", family: "abwehr", title: "Tiefer Block: Kinnhaken trifft", put: at(0, .9), cues: [command(0, 1, DODGE, DOWN), tapA(0, 0, UP)], ms: 400,
    check: r => assert.equal(final(r, 1).dmg, 7) }),
  sk({ id: "sk-parade", family: "abwehr", title: "Parade unter 160 ms schützt ohne Schildkosten", put: at(0, .9), cues: [command(0, 1, DODGE, UP), tapA(0, 0)], ms: 400,
    check: r => { assert.deepEqual(actsOf(r, 1), ["parry"]); assert.equal(final(r, 1).dmg, 0); assert.equal(least(r, 1, "shield"), SK.shieldMax); } }),
  sk({ id: "sk-parade-zu-spaet", family: "abwehr", title: "Parade zu früh für den späten tiefen Kick", put: at(0, .9), cues: [command(0, 1, DODGE, UP), tapA(0, 0, DOWN)], ms: 500,
    check: r => assert.equal(final(r, 1).dmg, 7) }),
  sk({ id: "sk-schildbruch", family: "abwehr", title: "Leerer Schild bricht", put: at(0, 1.2, {}, { shield: 5 }), cues: [command(0, 1, DODGE), tapA(50, 0, RIGHT)], ms: 600,
    check: r => { assert.ok(actsOf(r, 1).includes("broken")); assert.equal(eventsOf(r, "break", 1).length, 1); } }),
  sk({ id: "sk-rolle", family: "abwehr", title: "Rolle macht unverwundbar", put: at(0, 1.1), cues: [command(0, 1, DODGE, LEFT), tapA(0, 0)], ms: 450,
    check: r => { assert.deepEqual(actsOf(r, 1), ["roll"]); assert.equal(final(r, 1).dmg, 0); } }),
  sk({ id: "sk-rolle-abklingzeit", family: "abwehr", title: "Zweite Rolle erst nach 900 ms", put: alone({}),
    cues: [command(0, 0, DODGE, RIGHT), command(500, 0, DODGE, LEFT), command(1000, 0, DODGE, LEFT)], ms: 1500,
    check: r => assert.deepEqual(actsOf(r, 0), ["roll", "roll"]) }),
  sk({ id: "sk-luftausweichen", family: "abwehr", title: "Ausweichen in der Luft einmal pro Flug", put: alone({ y: 3, ground: -1 }),
    cues: [command(0, 0, DODGE, RIGHT), command(400, 0, DODGE, LEFT)], ms: 800,
    check: r => { assert.equal(actsOf(r, 0).filter(a => a === "airDodge").length, 1); assert.ok(series(r, 0)[0].vx > 5, "Schwung zur Seite"); } }),

  // ---- Waffen und Gegenstände
  sk({ id: "sk-aufheben", family: "waffe", title: "Aufheben in Reichweite", put: alone({}), items: [{ kind: "sword", x: .3, y: 0, ammo: 0, mags: 0 }], cues: [command(0, 0, ITEM)], ms: 300,
    check: r => { assert.equal(final(r, 0).weapon, "sword"); assert.equal(r.s.game.items.length, 0); assert.equal(eventsOf(r, "pickup", 0).length, 1); } }),
  sk({ id: "sk-blaster", family: "waffe", title: "Blaster: zwei Schuss, dann nachladen", put: at(0, 6, { weapon: "blaster", ammo: 2, mags: 1 }), cues: [tapA(0, 0), tapA(400, 0), tapA(800, 0)], ms: 2600,
    check: r => { assert.equal(final(r, 1).dmg, 8); assert.equal(final(r, 0).ammo, 6); assert.equal(final(r, 0).mags, 0); assert.equal(eventsOf(r, "reload", 0).length, 1); } }),
  sk({ id: "sk-blaster-leer", family: "waffe", title: "Leerer Blaster ohne Magazin fällt weg", put: alone({ weapon: "blaster", ammo: 0, mags: 0 }), cues: [tapA(0, 0)], ms: 200,
    check: r => { assert.equal(final(r, 0).weapon, ""); assert.equal(eventsOf(r, "empty", 0).length, 1); } }),
  sk({ id: "sk-zauberstab", family: "waffe", title: "Feuerball, danach ist der Stab leer", put: at(0, 4, { weapon: "wand", ammo: 1 }), cues: [tapA(0, 0)], ms: 1200,
    check: r => { assert.equal(final(r, 1).dmg, 9); assert.equal(final(r, 0).weapon, ""); } }),
  sk({ id: "sk-bombe", family: "waffe", title: "Wurfbombe explodiert", put: at(0, 4, { weapon: "bomb", ammo: 1 }), cues: [tapA(0, 0, RIGHT)], ms: 2600,
    check: r => { assert.equal(eventsOf(r, "boom").length, 1); assert.ok(final(r, 1).dmg >= 13, `Bombe ${final(r, 1).dmg}`); } }),
  sk({ id: "sk-trank", family: "waffe", title: "Kräutertrank heilt 30 %", put: alone({ weapon: "potion", ammo: 1, dmg: 50 }), cues: [tapA(0, 0)], ms: 1100,
    check: r => { assert.equal(final(r, 0).dmg, 50 - SK.heal); assert.equal(final(r, 0).weapon, ""); } }),
  sk({ id: "sk-werfen", family: "waffe", title: "Geworfenes Schwert trifft und liegt wieder", put: at(0, 3.5, { weapon: "sword" }), cues: [command(0, 0, ITEM, RIGHT)], ms: 2500,
    check: r => { assert.equal(final(r, 0).weapon, ""); assert.ok(final(r, 1).dmg >= 6); assert.equal(r.s.game.items.length, 1); } }),
  sk({ id: "sk-zufallswaffe", family: "waffe", title: "Waffe fällt vom Himmel und bleibt liegen", put: alone({}), randomItems: true, putGame: { nextItem: start => start + 50 }, cues: [], ms: 2000,
    check: r => { assert.equal(eventsOf(r, "spawn").length, 1); assert.equal(r.s.game.items.length, 1); assert.ok(r.s.game.items[0].ground); } }),

  // ---- Kanten und Plattformen
  sk({ id: "sk-kante-klettern", family: "kante", title: "Kante greifen, Schutz, hochklettern", put: alone({ x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 }), cues: [hold(150, 0, RIGHT)], ms: 800,
    check: r => { assert.equal(series(r, 0)[1].ledge, -1); assert.ok(series(r, 0)[1].invUntil > 0); assert.equal(final(r, 0).ledge, 0); assert.equal(final(r, 0).ground, 0); } }),
  sk({ id: "sk-kante-sprung", family: "kante", title: "Von der Kante abspringen", put: alone({ x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 }), cues: [command(200, 0, JUMP)], ms: 600,
    check: r => { assert.ok(most(r, 0, "vy") > 10, "Sprung"); assert.equal(eventsOf(r, "ledge", 0).length, 1); } }),
  sk({ id: "sk-kante-loslassen", family: "kante", title: "Loslassen mit Stick nach unten", put: alone({ x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 }), cues: [hold(200, 0, DOWN)], ms: 1500,
    check: r => { assert.equal(eventsOf(r, "ledge", 0).length, 1); assert.equal(final(r, 0).lives, 2, "fällt aus der Arena"); } }),
  sk({ id: "sk-kante-schutz-einmal", family: "kante", title: "Kantenschutz nur beim ersten Greifen eines Flugs", put: alone({ x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 }),
    cues: [{ t: 150, p: 0, dir: DOWN }, command(250, 0, JUMP)], ms: 1500,
    check: r => {
      const grabs = series(r, 0).filter((me, i, all) => me.ledge && !all[i - 1]?.ledge);
      assert.equal(grabs.length, 2, "greift zweimal");
      assert.equal(grabs[1].invUntil, grabs[0].invUntil, "zweites Greifen ohne neuen Schutz");
    } }),
  sk({ id: "sk-durchfallen", family: "kante", title: "Durch die Plattform fallen", put: alone({ x: -4, y: SK.platforms[0].y, ground: 1 }), cues: [hold(0, 0, DOWN)], ms: 1000,
    check: r => { assert.equal(series(r, 0)[2].ground, 1, "kurze Gnadenzeit"); assert.equal(final(r, 0).ground, 0); } }),
  sk({ id: "sk-plattform-tiefblock", family: "kante", title: "Tiefer Block auf der Plattform statt Durchfallen", put: alone({ x: -4, y: SK.platforms[0].y, ground: 1 }), cues: [hold(0, 0, DOWN), command(150, 0, DODGE)], ms: 500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["blockLow"]); assert.ok(series(r, 0).every(me => me.ground === 1)); } }),

  // ---- K.o., Rückkehr, Sieg
  sk({ id: "sk-ko-gutschrift", family: "ko", title: "K.o. mit Gutschrift, Rückkehr mit Schutz", put: at(6, 7, {}, { dmg: 150 }), cues: [tapA(0, 0, RIGHT)], ms: 4500,
    check: r => {
      assert.equal(final(r, 1).lives, 2); assert.equal(final(r, 0).kos, 1); assert.equal(eventsOf(r, "out", 1).length, 1);
      assert.equal(final(r, 1).respawnAt, -1); assert.equal(final(r, 1).dmg, 0); assert.ok(series(r, 1).some(me => me.respawnAt > 0));
    } }),
  sk({ id: "sk-ko-ohne-gutschrift", family: "ko", title: "Selbst gefallen: keine Gutschrift", put: alone({ x: -20, ground: -1 }), cues: [], ms: 100,
    check: r => { assert.equal(final(r, 0).lives, 2); assert.equal(final(r, 1).kos, 0); } }),
  sk({ id: "sk-ausgeschieden-sieger", family: "ko", title: "Letztes Leben verloren: Sieger und Nachlauf", game: "schulterkampf", put: alone({ x: 20, ground: -1, lives: 1 }), cues: [], ms: 2000,
    check: r => { assert.ok(final(r, 0).outAt >= 0); assert.equal(r.s.game.winner, "p1"); assert.ok(r.s.done); assert.equal(eventsOf(r, "lost", 0).length, 1); } }),
  sk({ id: "sk-pool-zeitlimit", family: "ko", title: "Pool-Fassung: 2 Leben, nach 2,5 min Leben, dann Schaden", game: "schulterkampf", players: 3,
    put: { 0: { lives: 2, dmg: 80 }, 1: { lives: 2, dmg: 20 }, 2: { lives: 1 } }, cues: [], ms: 153000,
    check: r => { assert.equal(r.s.game.lives, 2); assert.ok(r.s.done); assert.equal(r.s.time, 152000); assert.deepEqual(matchStandings(r.s).map(row => row.id), ["p1", "p0", "p2"]); } }),

  // ---- Eingaben: wann eine Eingabe greift, wartet oder verfällt (Tabelle in docs/minigames/kampfanimationen.md)
  sk({ id: "sk-kette-ins-leere", family: "eingabe", title: "Die Kette läuft auch ins Leere weiter", put: alone({}), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0)], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["jab1", "jab2", "jab3"]); assert.equal(eventsOf(r, "hit").length, 0); } }),
  sk({ id: "sk-kette-richtung", family: "eingabe", title: "Angriff mit ↑ oder ↓ im Kettenfenster: Abschluss sofort", put: alone({}), cues: [tapA(0, 0), tapA(150, 0, UP)], ms: 900,
    check: r => {
      assert.deepEqual(actsOf(r, 0), ["jab1", "up"]);
      const jab = series(r, 0).find(me => me.act === "jab1"), up = series(r, 0).find(me => me.act === "up");
      assert.ok(up.actAt - jab.actAt < MOVES.jab1.ms, "noch während des Schlags");
    } }),
  sk({ id: "sk-kette-ende-wartet", family: "eingabe", title: "Nach dem letzten Kettenschlag wartet ein Angriff auf dessen Ende", put: alone({}), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0), tapA(600, 0, UP)], ms: 1300,
    check: r => {
      assert.deepEqual(actsOf(r, 0), ["jab1", "jab2", "jab3", "up"]);
      const jab = series(r, 0).find(me => me.act === "jab3"), up = series(r, 0).find(me => me.act === "up");
      assert.equal(up.actAt - jab.actAt, MOVES.jab3.ms, "erst nach dem Schlag");
    } }),
  sk({ id: "sk-puffer-verfaellt", family: "eingabe", title: "Eine Eingabe wartet höchstens 200 ms, dann verfällt sie", put: alone({}), cues: [tapA(0, 0), tapB(50, 0)], ms: 900,
    check: r => assert.deepEqual(actsOf(r, 0), ["jab1"]) }),
  sk({ id: "sk-sprung-vor-angriff", family: "eingabe", title: "Sprung und Angriff im selben Schritt: erst der Sprung, dann der Luftangriff", put: alone({}), cues: [{ t: 0, p: 0, tap: { a: 1, cmd: [JUMP] } }], ms: 700,
    check: r => { assert.equal(actsOf(r, 0)[0], "air"); assert.ok(most(r, 0, "y") > SK.stage.top + 1, "in der Luft"); } }),
  sk({ id: "sk-trefferstarre", family: "eingabe", title: "In der Trefferstarre wartet ein Angriff und folgt danach", put: at(0, .9), cues: [tapA(0, 0), tapA(250, 1)], ms: 800,
    check: r => {
      const jab = series(r, 1).find(me => me.act === "jab1");
      assert.ok(jab, "Angriff nach der Starre"); assert.ok(jab.actAt >= jab.hitUntil && jab.actAt - r.start > 250, "wartet auf das Ende der Starre");
    } }),
  sk({ id: "sk-sprung-aus-deckung", family: "eingabe", title: "Sprung beendet die Deckung sofort", put: alone({}), cues: [command(0, 0, DODGE), command(150, 0, JUMP)], ms: 500,
    check: r => { assert.deepEqual(actsOf(r, 0), ["block"]); assert.equal(series(r, 0)[3].act, "", "Deckung endet"); assert.equal(series(r, 0)[3].ground, -1, "im selben Schritt in der Luft"); } }),
  sk({ id: "sk-kante-spezial", family: "eingabe", title: "An der Kante verfällt Spezial, ein Angriff klettert hoch", put: alone({ x: SK.stage.x0 - .6, y: -1.2, ground: -1, vy: -2 }),
    cues: [tapB(200, 0), tapA(350, 0)], ms: 900,
    check: r => {
      assert.deepEqual(actsOf(r, 0), ["climb"]); assert.equal(final(r, 0).ledge, 0); assert.equal(final(r, 0).ground, 0);
      assert.ok(series(r, 0).find(me => me.act === "climb").actAt - r.start >= 350, "erst der Angriff klettert");
    } }),
  sk({ id: "sk-luftsprung", family: "eingabe", title: "Ein Luftsprung je Flug", put: alone({}), cues: [command(0, 0, JUMP), command(250, 0, JUMP), command(450, 0, JUMP)], ms: 900,
    check: r => { assert.equal(eventsOf(r, "airjump", 0).length, 1); assert.equal(series(r, 0)[9].airJumps, 0); } }),

  // ---- Gleichzeitigkeit: alle Kontakte eines Teilschritts gegen den Zustand davor, dann zusammen
  sk({ id: "sk-trade-spiegel", family: "gleichzeitig", title: "Gespiegelte gleichzeitige Schläge treffen beide", put: at(-.45, .45), cues: [tapA(0, 0), tapA(0, 1)], ms: 400,
    check: r => {
      assert.equal(final(r, 0).dmg, 3); assert.equal(final(r, 1).dmg, 3);
      assert.equal(eventsOf(r, "hit", 0).length, 1); assert.equal(eventsOf(r, "hit", 1).length, 1);
      assert.equal(final(r, 0).lastHitBy, "p1"); assert.equal(final(r, 1).lastHitBy, "p0");
    } }),
  sk({ id: "sk-dreifach", family: "gleichzeitig", title: "Drei Schläge zugleich: die Mitte nimmt beide, trifft selbst; Gutschrift bei Gleichstand nach ID", players: 3,
    put: { 0: { x: -.9, face: 1 }, 1: { x: 0, face: 1 }, 2: { x: .9, face: -1 } }, cues: [tapA(0, 0), tapA(0, 1), tapA(0, 2)], ms: 400,
    check: r => {
      assert.equal(final(r, 0).dmg, 0); assert.equal(final(r, 1).dmg, 6); assert.equal(final(r, 2).dmg, 3);
      assert.equal(eventsOf(r, "hit", 1).length, 2, "zwei Treffer, ein Rückstoß");
      assert.equal(final(r, 1).lastHitBy, "p0"); assert.equal(final(r, 2).lastHitBy, "p1");
      assert.equal(final(r, 0).dealt + final(r, 2).dealt, 6);
    } }),
  sk({ id: "sk-doppel-aus", family: "gleichzeitig", title: "Beide fliegen zugleich mit dem letzten Leben hinaus: kein Sieger", game: "schulterkampf",
    put: at(-.6, .6, { dmg: 150, lives: 1 }, { dmg: 150, lives: 1 }), cues: [tapA(0, 0, UP_RIGHT), tapA(0, 1, UP_LEFT)], ms: 5000,
    check: r => {
      assert.ok(final(r, 0).outAt >= 0 && final(r, 0).outAt === final(r, 1).outAt, "im selben Schritt ausgeschieden");
      assert.equal(r.s.game.winner, undefined); assert.ok(r.s.done); assert.equal(eventsOf(r, "win").length, 0);
      assert.equal(final(r, 0).kos, 1); assert.equal(final(r, 1).kos, 1);
    } }),
  sk({ id: "sk-befehle-nacheinander", family: "gleichzeitig", title: "Sprung und Ausweichen im selben Moment: Sprung, dann Ausweichen in der Luft", put: alone({}), cues: [command(0, 0, [JUMP, DODGE])], ms: 400,
    check: r => { assert.ok(series(r, 0).some(me => me.ground === -1), "gesprungen"); assert.deepEqual(actsOf(r, 0), ["airDodge"]); } }),

  // ---- Fraktionen: dieselben Eingaben, eigene Züge
  ...([["schatten", ["sJab1", "sJab2", "sJab3", "sJab4"], 12], ["flammen", ["fJab1", "fJab2", "fJab3"], 13]] as const).map(([faction, acts, dmg]) =>
    sk({ id: `sk-${faction}-kette`, family: "fraktion", title: `${faction}: eigene Schlagfolge bis zum Ende`, put: at(0, .9, { faction }), cues: [0, 150, 300, 450].map(t => tapA(t, 0)), ms: 1000,
      check: r => { assert.deepEqual(actsOf(r, 0).slice(0, acts.length), acts); assert.equal(final(r, 1).dmg >= dmg - 3, true, `Schaden ${final(r, 1).dmg}`); } })),
  ...([["schatten", ["sRun", "sUp", "sHigh", "sDown"]], ["flammen", ["fRun", "fUp", "fHigh", "fDown"]]] as const).flatMap(([faction, acts]) => ([["lauf", RIGHT], ["oben", UP], ["schraeg", UP_RIGHT], ["unten", DOWN]] as const).map(([name, dir], i) =>
    sk({ id: `sk-${faction}-${name}`, family: "fraktion", title: `${faction}: Angriff ${name}`, put: at(0, .95, { faction }), cues: [tapA(0, 0, dir)], ms: 700,
      check: r => { assert.deepEqual(actsOf(r, 0), [acts[i]]); assert.equal(final(r, 1).dmg, MOVES[acts[i]].hits![0].dmg); } }))),
  ...([["schatten", ["sAir", "sAirUp", "sAirDown"]], ["flammen", ["fAir", "fAirUp", "fAirDown"]]] as const).map(([faction, acts]) =>
    sk({ id: `sk-${faction}-luft`, family: "fraktion", title: `${faction}: Luftangriffe nach vorn, oben und unten`, players: 3,
      put: { 0: { x: 0, y: 1, ground: -1, face: 1, faction }, 1: { x: -4, y: 1.5, ground: -1, face: 1, faction }, 2: { x: 4, y: 1.5, ground: -1, face: 1, faction } }, cues: [tapA(0, 0), tapA(0, 1, UP), tapA(0, 2, DOWN)], ms: 600,
      check: r => acts.forEach((act, i) => assert.deepEqual(actsOf(r, i).slice(0, 2), [act, "landLag"])) })),
  sk({ id: "sk-schatten-seite", family: "fraktion", title: "Schattenklan: zwei Schläge, dann seitlich der Schulterstoß", put: at(0, .9, { faction: "schatten" }), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0, RIGHT)], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sJab1", "sJab2", "sSide"]); assert.equal(eventsOf(r, "hit", 1).at(-1)?.hit?.move, "sSide"); } }),
  sk({ id: "sk-flammen-seite", family: "fraktion", title: "Flammenteufel: zwei Schläge, dann seitlich die Feuerramme", put: at(0, .9, { faction: "flammen" }), cues: [tapA(0, 0), tapA(150, 0), tapA(300, 0, RIGHT)], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fJab1", "fJab2", "fSide"]); assert.equal(eventsOf(r, "hit", 1).at(-1)?.hit?.move, "fSide"); } }),
  sk({ id: "sk-schattenkette", family: "fraktion", title: "Schattenkette greift aus 3 m und zieht heran", put: at(0, 3, { faction: "schatten" }), cues: [charge(0), hold(50, 0, { hb: false })], ms: 900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "sKette"]); assert.equal(final(r, 1).dmg, 6); assert.ok(final(r, 1).x < 1.8, `herangezogen auf ${final(r, 1).x}`); } }),
  sk({ id: "sk-schattenfontaene", family: "fraktion", title: "Schattenfontäne aus dem Boden: der hohe Block hält sie nicht", put: at(0, 2.2, { faction: "schatten" }), cues: [charge(0), hold(500, 0, { hb: false }), command(750, 1, DODGE)], ms: 1400,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "sFontaene"]); assert.equal(final(r, 1).dmg, 12); } }),
  sk({ id: "sk-schattenwelle", family: "fraktion", title: "Schattenwelle läuft vom Klan weg: vorn nacheinander, hinten nichts", players: 4,
    put: { 0: { x: 0, face: 1, faction: "schatten" }, 1: { x: 1.3, face: -1 }, 2: { x: 4.3, face: -1 }, 3: { x: -1.5, face: 1 } }, cues: [charge(0)], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "sWelle"]); assert.deepEqual([1, 2, 3].map(i => final(r, i).dmg), [15, 15, 0]);
      const [near, far] = [1, 2].map(i => eventsOf(r, "hit", i).concat(eventsOf(r, "bighit", i))[0].at); assert.ok(far > near, "außen später"); } }),
  sk({ id: "sk-schattenschritt", family: "fraktion", title: "Schattenschritt: unverwundbar durch den Gegner hindurch", put: at(0, 1.6, { faction: "schatten" }), cues: [{ t: 0, p: 0, hold: { x: 1 }, tap: { b: 1 } }, hold(50, 0, { x: 0 })], ms: 700,
    check: r => { assert.deepEqual(actsOf(r, 0), ["sSchritt"]); assert.ok(final(r, 0).x > 2.2 && final(r, 0).x < 4.5, `steht bei ${final(r, 0).x}`); assert.equal(final(r, 1).dmg, 9); assert.ok(final(r, 1).x < 1.6, "nach hinten weg"); } }),
  sk({ id: "sk-schattensprung", family: "fraktion", title: "Schattensprung rettet von unten zur Kante", put: { 0: { x: -8.4, y: -4.5, ground: -1, vy: -4, airJumps: 0, face: 1, faction: "schatten" }, 1: { x: 6, face: -1 } },
    cues: [{ t: 0, p: 0, hold: { y: -1 }, tap: { b: 1 } }], ms: 1200, check: r => { assert.ok(actsOf(r, 0).includes("sSprung")); assert.ok(final(r, 0).y >= -2 && final(r, 0).outAt < 0, `Höhe ${final(r, 0).y}`); } }),
  sk({ id: "sk-nachtsturz", family: "fraktion", title: "Nachtsturz: trifft beim Aufprall ringsum", put: at(0, 1.3, { y: 3, ground: -1, faction: "schatten" }), cues: [{ t: 0, p: 0, hold: { y: 1 }, tap: { b: 1 } }], ms: 900,
    check: r => { assert.ok(actsOf(r, 0).includes("sSturzLand")); assert.equal(final(r, 1).dmg, 5); } }),
  sk({ id: "sk-feuerball", family: "fraktion", title: "Feuerball: Flammenteufel treffen ohne Gegenstand aus der Ferne", put: at(0, 5, { faction: "flammen" }), cues: [charge(0), hold(50, 0, { hb: false })], ms: 1100,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "fBall"]); assert.equal(eventsOf(r, "hit", 1)[0]?.hit?.move, "glut"); assert.equal(final(r, 1).dmg, SHOTS.glut.hit.dmg); assert.equal(final(r, 0).weapon, ""); } }),
  sk({ id: "sk-feuerball-block", family: "fraktion", title: "Der Block hält den Feuerball", put: at(0, 3, { faction: "flammen" }), cues: [charge(0), hold(50, 0, { hb: false }), command(300, 1, DODGE)], ms: 900,
    check: r => { assert.equal(eventsOf(r, "block", 1).length, 1); assert.equal(final(r, 1).dmg, 0); } }),
  sk({ id: "sk-feuerwalze", family: "fraktion", title: "Feuerwalze ab 0,4 s: große, langsame Flamme", put: at(0, 4, { faction: "flammen" }), cues: [charge(0), hold(500, 0, { hb: false })], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "fWalze"]); assert.equal(final(r, 1).dmg, SHOTS.walze.hit.dmg); } }),
  sk({ id: "sk-glutmeteor", family: "fraktion", title: "Volle Ladung: Glutmeteor vor den Füßen", put: at(0, 2.8, { faction: "flammen" }), cues: [charge(0)], ms: 1900,
    check: r => { assert.deepEqual(actsOf(r, 0), ["charge", "fMeteor"]); assert.equal(final(r, 1).dmg, 16); } }),
  sk({ id: "sk-glutsprung", family: "fraktion", title: "Glutsprung: erst weg, dann der Schlag ringsum", put: at(0, 3, { faction: "flammen" }), cues: [{ t: 0, p: 0, hold: { x: 1 }, tap: { b: 1 } }, hold(50, 0, { x: 0 }), tapA(50, 1)], ms: 800,
    check: r => { assert.deepEqual(actsOf(r, 0), ["fSprung"]); assert.equal(final(r, 1).dmg, 10); assert.equal(final(r, 0).dmg, 0); } }),
  sk({ id: "sk-flammenhaken", family: "fraktion", title: "Flammenhaken steigt und lässt hilflos fallen", put: alone({ faction: "flammen" }), cues: [{ t: 0, p: 0, hold: { y: -1 }, tap: { b: 1 } }], ms: 1500,
    check: r => { assert.equal(actsOf(r, 0)[0], "fHaken"); assert.ok(most(r, 0, "y") > 4.5, "hoch"); assert.ok(series(r, 0).some(me => me.helpless), "hilflos"); } }),
  sk({ id: "sk-hoellensturz", family: "fraktion", title: "Höllensturz: weiter Aufprall", put: at(0, 2, { y: 3, ground: -1, faction: "flammen" }), cues: [{ t: 0, p: 0, hold: { y: 1 }, tap: { b: 1 } }], ms: 1000,
    check: r => { assert.ok(actsOf(r, 0).includes("fSturzLand")); assert.equal(final(r, 1).dmg, 7); } }),
  sk({ id: "sk-fraktion-waffe", family: "fraktion", title: "Mit einer Waffe kämpfen alle gleich", put: at(0, 1.2, { weapon: "sword", faction: "flammen" }, { weapon: "sword", faction: "schatten" }), cues: [tapA(0, 0)], ms: 500,
    check: r => assert.deepEqual(actsOf(r, 0), ["sword1"]) }),
];

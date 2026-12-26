/**
 * Fight training (developer view): the partner's modes, the training rules, the tools and the overlay
 * data, driven through the same functions as the developer view (src/matches/fightTraining.ts).
 */
import "./kombat-matrix-test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createMatch, publicMatch } from "../shared/matches/framework";
import { NEUTRAL_MATCH_INPUT, type MatchInput, type MatchState } from "../shared/matches/types";
import { inWindow } from "../shared/matches/combat/contact";
import { circleTouchesBox, TRAINING_MODES, trainingModeAt, type TrainingMode } from "../shared/matches/combat/training";
import { hash } from "../shared/matches/types";
import { MOVES, setFightDamage, SK, type FightGame } from "../shared/matches/schulterkampf";
import { GK, GK_CMD, MOVES as KOMBAT_MOVES, setKombatValues, type KombatGame, type Faction } from "../shared/matches/goldenKombat";
import { dpadVector, FIGHT_LAYOUT, stickVector } from "../src/matches/fightControls";
import { unityGoldenKombatSnapshot, unitySchulterkampfSnapshot } from "../src/unityMatch";
import { createTraining, fillMeter, PARTNER, setTrainingMode, setTrainingValue, trainingControl, trainingDebug, trainingStep, trainingValue, type TrainingGame } from "../src/matches/fightTraining";

import { unityHitView } from "../src/matches/games/combatDebug";
import { newInputTape, readInputs } from "../src/matches/inputTape";
import { FIGHT_MOVE_NAMES, KOMBAT_MOVE_NAMES } from "../src/matches/moveNames";

const ME = "dev";
let checks = 0;
const ok = (value: unknown, message: string) => { assert.ok(value, message); checks++; };

/** A training session with a scripted developer: `script(t)` returns the developer's packet changes. */
function session(game: TrainingGame, mode: TrainingMode, factions?: Parameters<typeof createTraining>[0]["factions"]) {
  const s = createTraining({ game, mode, me: ME, factions });
  let seq = 0;
  const input: MatchInput = { ...NEUTRAL_MATCH_INPUT };
  const contacts: NonNullable<FightGame["training"]>["last"][] = [];
  const run = (ms: number, script: (t: number) => Partial<MatchInput> & { a?: boolean; b?: boolean; cmd?: number } = () => ({})) => {
    const start = s.time;
    while (s.time - start < ms) {
      const { a, b, cmd, ...held } = script(s.time - start);
      Object.assign(input, held);
      if (a) input.ca++;
      if (b) input.cb++;
      if (cmd !== undefined) { input.cn++; input.n = cmd; }
      trainingControl(s, ME, { ...input }, ++seq);
      const before = (s.game as FightGame | KombatGame).training?.last;
      trainingStep(s);
      const last = (s.game as FightGame | KombatGame).training?.last;
      if (last && last !== before) contacts.push(last);
    }
  };
  return { s, run, contacts, fighter: (id: string) => (s.game as { players: Record<string, any> }).players[id] };
}

// K08: the same thumb directions must trigger the same actual moves, not just sector names.
// Order: neutral, right, up-right, up, up-left, left, down-left, down, down-right.
{
  let cases = 0;
  const directions = [[0, 0], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]];
  function checkMoves(faction: Faction | "platform", press: { a?: boolean; b?: boolean; cmd?: number; ha?: boolean }, expected: string) {
    for (const scale of Object.values(FIGHT_LAYOUT.scale)) {
      for (const pad of ["stick", "dpad"] as const) {
        const radius = scale * (pad === "stick" ? FIGHT_LAYOUT.stick : FIGHT_LAYOUT.dpad) / 2;
        const moves = directions.map(([dx, dy]) => {
          const vector = (pad === "stick" ? stickVector : dpadVector)(dx * radius * .8, dy * radius * .8, radius);
          const fight = faction === "platform" ? session("schulterkampfvoll", "stehen") : session("goldenkombat", "stehen", [faction, "garde"]);
          fight.run(50, () => ({ ...vector, ...press }));
          const player = fight.fighter(ME);
          return player.guard ? "guard" : player.act;
        });
        assert.deepEqual(moves, expected.split(" "), `${faction}, ${pad} × ${scale} bei ${JSON.stringify(press)}`);
        cases += moves.length;
      }
    }
  }
  checkMoves("platform", { a: true }, "jab1 jabRun kickHigh up kickHigh jabRun down down down");
  checkMoves("platform", { cmd: 2 }, "block roll parry parry parry roll blockLow blockLow blockLow");
  checkMoves("garde", { a: true }, "gS1 gFS gS1 gS1 gS1 gBS gDS gDS gDS");
  checkMoves("garde", { b: true }, "gT1 gFT gT1 gT1 gT1 gBT gDT gDT gDT");
  checkMoves("garde", { cmd: GK_CMD.special }, "gTaler gBann gStatue gStatue gStatue gSchild gSturz gSturz gSturz");
  checkMoves("schatten", { a: true }, "sS1 sFS sS1 sS1 sS1 sBS sDS sDS sDS");
  checkMoves("schatten", { b: true }, "sT1 sFT sT1 sT1 sT1 sBT sDT sDT sDT");
  checkMoves("schatten", { cmd: GK_CMD.special }, "sKlinge sKette sFontaene sFontaene sFontaene sRutsch sSchritt sSchritt sSchritt");
  for (const faction of ["garde", "schatten"] as const)
    checkMoves(faction, { cmd: GK_CMD.block, ha: true }, Array(directions.length).fill("guard").join(" "));
  console.log(`Kampfsteuerung geprüft. In allen ${cases} Fällen mit Joystick oder Richtungstasten stimmen Zug oder Deckung.`);
}

// ---- normal matches are untouched ------------------------------------------------------------
for (const id of ["schulterkampf", "schulterkampfvoll", "goldenkombat"] as const) {
  const s = createMatch(id, [{ id: "a", style: 0 }, { id: "b", style: 1, bot: true }], 1);
  const snapshot = id === "goldenkombat" ? unityGoldenKombatSnapshot : unitySchulterkampfSnapshot;
  ok(!("training" in snapshot(publicMatch(s, "a"))), `${id}: Unity behält die Vorhersage im Raum`);
  if (id !== "schulterkampfvoll") {
    const training = createTraining({ game: id, mode: "stehen", me: ME });
    trainingStep(training);
    const step = snapshot(publicMatch(training, ME));
    ok(step.training === true && step.time === 50, `${id}: Unity übernimmt den einzelnen Trainingsschritt`);
  }
  ok(!("training" in (s.game as object)) && !("training" in (publicMatch(s, "a").game as object)), `${id}: normale Partie ohne Training`);
}
assert.throws(() => setFightDamage(createMatch("schulterkampfvoll", [{ id: "a", style: 0 }, { id: "b", style: 1 }], 1) as any, "a", 50), /Nur im Training/); checks++;
assert.throws(() => setKombatValues(createMatch("goldenkombat", [{ id: "a", style: 0 }, { id: "b", style: 1 }], 1) as any, "a", { hp: 5 }), /Nur im Training/); checks++;

// ---- "zufall" picks the other modes deterministically -----------------------------------------
{
  const seen = new Set<string>();
  for (let t = 0; t < 30000; t += 500) seen.add(trainingModeAt({ mode: "zufall" }, PARTNER, t, hash));
  ok(seen.size >= 4 && !seen.has("zufall"), `Zufall wechselt zwischen den Modi (${[...seen].join(", ")})`);
  ok(trainingModeAt({ mode: "zufall" }, PARTNER, 4100, hash) === trainingModeAt({ mode: "zufall" }, PARTNER, 5900, hash), "Zufall hält einen Modus zwei Sekunden");
}

// ---- Super Schulterkampf -----------------------------------------------------------------------
const tapEvery = (period: number, extra: Partial<MatchInput> = {}) => (t: number) => t % period === 0 ? { a: true, ...extra } : {};
const near = (x: number) => (game: TrainingGame, mode: TrainingMode) => { const run = session(game, mode); run.fighter(ME).x = x; run.fighter(PARTNER).x = x + .9; run.fighter(ME).face = 1; return run; };
{
  const run = session("schulterkampfvoll", "stehen");
  ok(run.fighter(PARTNER) && run.s.players.find(p => p.id === PARTNER)?.bot, "Schulterkampf: Partner ist ein Bot der Partie");
  const x = run.fighter(PARTNER).x;
  run.run(5000);
  const p = run.s.players.find(q => q.id === PARTNER)!;
  ok(p.usedA + p.usedB + p.usedN === 0 && Math.abs(run.fighter(PARTNER).x - x) < .01, "Schulterkampf „Steht“: keine Taste, kein Schritt");
  ok((run.s.game as FightGame).items.length === 0, "Schulterkampf-Training: keine Gegenstände");
}
{
  const run = session("schulterkampfvoll", "blocken");
  run.run(300);
  let open = 0;
  for (let i = 0; i < 60; i++) { run.run(50); if (run.fighter(PARTNER).act !== "block") open++; }
  ok(open === 0, `Schulterkampf „Blockt hoch“: Deckung ohne Lücke (${open} offene Schritte)`);
}
{
  const run = near(-2)("schulterkampfvoll", "blocken");
  run.run(600);
  run.run(1500, tapEvery(350));
  const own = run.contacts.filter(c => c!.by === ME);
  ok(own.length >= 3 && own.every(c => c!.outcome === "Block") && run.fighter(PARTNER).dmg === 0, `Schulterkampf „Blockt hoch“: ${own.length} Schläge ohne Lücke geblockt`);
}
{
  const run = near(-2)("schulterkampfvoll", "blocken-tief");
  run.run(600);
  run.run(700, tapEvery(700, { y: 1 }));
  ok(run.contacts.some(c => c!.by === ME && c!.act === "down" && c!.outcome === "Block"), "Schulterkampf „Blockt tief“: tiefer Kick geblockt");
  run.run(700, () => ({ y: 0 }));
  run.run(700, tapEvery(700, { y: -1 }));
  ok(run.contacts.some(c => c!.by === ME && c!.act === "up" && c!.outcome === "Treffer"), "Schulterkampf „Blockt tief“: Kinnhaken trifft");
}
{
  const run = session("schulterkampfvoll", "springen");
  let jumps = 0, air = false;
  for (let i = 0; i < 60; i++) { run.run(50); const up = run.fighter(PARTNER).ground < 0; if (up && !air) jumps++; air = up; }
  ok(jumps >= 2, `Schulterkampf „Springt“: ${jumps} Sprünge in 3 s`);
}
{
  const run = session("schulterkampfvoll", "angreifen");
  run.run(4000);
  ok(run.fighter(ME).dmg > 0 && run.contacts.some(c => c!.by === PARTNER && c!.outcome === "Treffer"), `Schulterkampf „Greift an“: ${run.fighter(ME).dmg} % Schaden`);
  // Every recorded contact: the rules' circle touches the rules' body box.
  ok(run.contacts.length > 0 && run.contacts.every(c => !c!.hit || circleTouchesBox(c!.hit, c!.body)), "Schulterkampf: letzter Kontakt = Kreis berührt Körperbox");
}
{
  const run = session("schulterkampfvoll", "stehen");
  run.fighter(ME).x = 40; run.fighter(ME).lastHitBy = PARTNER; run.fighter(ME).lastHitAt = 0;
  run.run(100);
  ok(run.fighter(ME).lives === 3 && run.fighter(ME).falls === 1 && run.fighter(ME).respawnAt > 0, "Schulterkampf-Training: Sturz kostet kein Leben");
  run.run(4000);
  ok(run.fighter(ME).respawnAt < 0 && !run.s.done && (run.s.game as FightGame).endAt < 0, "Schulterkampf-Training: Rückkehr, Partie läuft weiter");
  setTrainingValue(run.s, PARTNER, 120);
  ok(trainingValue(run.s, PARTNER) === 120, "Schulterkampf: Schaden setzen");
  setTrainingMode(run.s, "angreifen");
  ok((run.s.game as FightGame).training!.mode === "angreifen", "Schulterkampf: Modus wechseln");
}
// Overlay data: the jab's circle exists exactly in its window and comes from the rules' move data.
{
  const run = session("schulterkampfvoll", "stehen");
  run.run(100, t => t === 0 ? { a: true } : {});
  const me = run.fighter(ME), seen: string[] = [];
  for (let i = 0; i < 6; i++) {
    const d = trainingDebug(run.s, ME), f = d.fighters.find(x => x.id === ME)!, t = run.s.time - me.actAt, box = MOVES.jab1.hits![0];
    const overlay = unityHitView(d);
    assert.deepEqual(overlay.boxes.filter(b => b.kind !== "last").map(b => b.fighter), d.fighters.map(b => b.id));
    assert.deepEqual(overlay.circles.filter(c => c.kind === "hit").map(c => c.fighter), d.fighters.flatMap(b => b.hits.map(() => b.id)));
    assert.ok([...overlay.boxes, ...overlay.circles].every(shape => shape.kind !== "last" || !shape.fighter));
    if (me.act === "jab1") {
      ok(f.hits.length === (inWindow(t, box.from, box.to) ? 1 : 0), `Overlay Schulterkampf: Trefferkreis nur im Fenster (t = ${t} ms)`);
      if (f.hits.length) ok(f.hits[0].x === me.x + me.face * box.x && f.hits[0].y === me.y + box.y && f.hits[0].r === box.r, "Overlay Schulterkampf: Kreis aus den Zugdaten");
      seen.push(f.phase);
      ok(f.body.x0 === me.x - SK.halfW && f.body.y1 === me.y + SK.height, "Overlay Schulterkampf: Körperbox der Regeln");
    }
    run.run(50);
  }
  ok(seen.includes("Anlauf") && seen.includes("aktiv") && seen.includes("Nachlauf"), `Overlay Schulterkampf: Phasen ${seen.join(" → ")}`);
  const blockRun = session("schulterkampfvoll", "blocken");
  blockRun.run(300);
  ok(trainingDebug(blockRun.s, ME).fighters.find(f => f.id === PARTNER)!.guard === "hoch", "Overlay Schulterkampf: Deckung hoch");
}
{
  // A second tap while the jab runs waits in the queue; the overlay lists it for the own view only.
  const run = session("schulterkampfvoll", "stehen");
  run.run(50, () => ({ a: true }));
  run.run(50, () => ({ cmd: 1 }));
  ok(trainingDebug(run.s, ME).queue.join() === "Sprung" && trainingDebug(run.s, PARTNER).queue.length === 0, `Overlay Schulterkampf: eigene Warteschlange (${trainingDebug(run.s, ME).queue.join()})`);
}

// ---- Golden Kombat -----------------------------------------------------------------------------
{
  const run = session("goldenkombat", "stehen", ["schatten", "garde"]);
  const g = run.s.game as KombatGame;
  ok(g.phase === "fight" && g.players[ME].faction === "schatten" && g.players[PARTNER].faction === "garde", "Golden Kombat: Training startet sofort im Kampf mit den gewählten Fraktionen");
  run.run(65000);
  ok(g.phase === "fight" && g.round === 1, "Golden Kombat-Training: keine Rundenzeit");
}
const gkNear = (mode: TrainingMode) => { const run = session("goldenkombat", mode, ["garde", "garde"]); run.fighter(ME).x = -.6; run.fighter(PARTNER).x = .6; return run; };
{
  const run = gkNear("blocken");
  run.run(200);
  run.run(1600, tapEvery(400));
  const own = run.contacts.filter(c => c!.by === ME);
  ok(own.length >= 2 && own.every(c => c!.outcome === "Block"), `Golden Kombat „Blockt hoch“: ${own.length} Schläge geblockt`);
  ok(trainingDebug(run.s, ME).fighters.find(f => f.id === PARTNER)!.guard === "hoch", "Overlay Golden Kombat: Deckung hoch");
}
{
  const run = gkNear("blocken-tief");
  run.run(200);
  ok(trainingDebug(run.s, ME).fighters.find(f => f.id === PARTNER)!.guard === "tief", "Golden Kombat „Blockt tief“: Deckung geduckt");
  const body = trainingDebug(run.s, ME).fighters.find(f => f.id === PARTNER)!.body;
  ok(Math.abs(body.y1 - body.y0 - GK.crouch) < 1e-9, "Overlay Golden Kombat: geduckte Körperbox");
}
{
  const run = session("goldenkombat", "springen", ["garde", "garde"]);
  let jumps = 0, air = false;
  for (let i = 0; i < 60; i++) { run.run(50); const up = !run.fighter(PARTNER).ground; if (up && !air) jumps++; air = up; }
  ok(jumps >= 2, `Golden Kombat „Springt“: ${jumps} Sprünge in 3 s`);
}
{
  const run = session("goldenkombat", "angreifen", ["garde", "schatten"]);
  run.run(5000);
  ok(run.fighter(ME).hp < GK.hp, `Golden Kombat „Greift an“: Energie ${run.fighter(ME).hp}`);
  ok(run.contacts.length > 0 && run.contacts.every(c => !c!.hit || circleTouchesBox(c!.hit, c!.body)), "Golden Kombat: letzter Kontakt = Kreis berührt Körperbox");
  setTrainingValue(run.s, ME, 1);
  run.run(6000);
  const g = run.s.game as KombatGame;
  ok(g.phase === "fight" && g.players[PARTNER].rounds === 0 && run.fighter(ME).hp > 1, "Golden Kombat-Training: K.o. füllt die Energie, keine Runde");
}
{
  const run = session("goldenkombat", "stehen", ["garde", "garde"]);
  run.run(100, t => t === 0 ? { a: true } : {});
  const me = run.fighter(ME), seen: string[] = [];
  for (let i = 0; i < 10 && me.act; i++) {
    const f = trainingDebug(run.s, ME).fighters.find(x => x.id === ME)!;
    seen.push(f.phase);
    ok(f.hits.length <= 1 && (f.phase === "aktiv") === (f.hits.length === 1), `Overlay Golden Kombat: Kreis nur aktiv (${f.phase})`);
    run.run(50);
  }
  ok(seen.includes("aktiv") && seen.includes("Nachlauf"), `Overlay Golden Kombat: Phasen ${seen.join(" → ")}`);
}

// ---- input display ------------------------------------------------------------------------------
// The strip shows what the rules read and what became of it, for real sequences of both games.
{
  type Cue = [at: number, change: Partial<MatchInput> & { a?: 1; b?: 1; cmd?: number }];
  /** Plays cues (multiples of 50 ms) and returns the strip: arrows, buttons, `+` for a continued combo, `!` for its end, `×` for no move. */
  const strip = (game: TrainingGame, faction: Faction, ms: number, cues: Cue[], meter = false) => {
    const run = session(game, "stehen", [faction, "garde"]), s = run.s, tape = newInputTape(), input: MatchInput = { ...NEUTRAL_MATCH_INPUT };
    let seq = 0;
    if (meter) fillMeter(s, ME);
    for (const from = s.time; s.time - from < ms;) {
      for (const [, { a, b, cmd, ...held }] of cues.filter(c => c[0] === s.time - from)) {
        Object.assign(input, held); if (a) input.ca++; if (b) input.cb++; if (cmd !== undefined) { input.cn++; input.n = cmd; }
        trainingControl(s, ME, { ...input }, ++seq); readInputs(tape, s, ME);
      }
      trainingStep(s); readInputs(tape, s, ME);
    }
    return tape.entries.map(e => `${e.linked ? "+" : ""}${e.arrows}${e.block ? "Block " : ""}${e.key} ${{ move: "", end: "! ", none: "× ", wait: "? " }[e.state]}${e.text}`.trim()).join(" | ");
  };
  const shows = (title: string, actual: string, expected: string) => { assert.equal(actual, expected, `Eingabeanzeige: ${title}`); checks++; };
  const hb = true, G = "goldenkombat", S = "schulterkampfvoll";
  shows("Goldkette", strip(G, "garde", 1200, [[0, { hb, a: 1 }], [150, { a: 1 }], [350, { a: 1 }]]), "A Schlag | +A Zweiter Schlag | +A ! Goldkette");
  shows("Schattenwirbel mit Richtung in der Folge", strip(G, "schatten", 1500, [[0, { hb, a: 1 }], [150, { x: 1, a: 1 }], [300, { x: 0, a: 1 }], [500, { a: 1 }]]),
    "A Schlag | +→A Zweiter Tritt | +A Dritter Schlag | +A ! Schattenwirbel");
  shows("Feuerrad", strip(G, "flammen", 1200, [[0, { hb, a: 1 }], [150, { x: 1, a: 1 }], [300, { x: 0, a: 1 }], [500, { a: 1 }]]), "A Schlag | +→A Zweiter Tritt | +A Dritter Schlag | +A ! Feuerrad");
  shows("Schräg ist ein eigener Angriff", strip(G, "garde", 600, [[0, { hb, x: 1, y: 1, a: 1 }]]), "↘A Tritt");
  shows("Richtung kurz nach dem Tippen", strip(G, "garde", 600, [[0, { hb, a: 1 }], [50, { x: 1 }]]), "→A Überkopfschlag");
  shows("Zu früh getippt", strip(G, "garde", 900, [[0, { hb, x: -1, a: 1 }], [50, { a: 1 }]]), "←A Rückwärtsschlag | ←A × zu früh");
  shows("Ulti ohne Leiste", strip(G, "garde", 300, [[0, { hb, cmd: GK_CMD.super }]]), "Ulti × Leiste nicht voll");
  shows("Volle Leiste mit ↑: dieselbe Ulti", strip(G, "garde", 300, [[0, { hb, y: -1, cmd: GK_CMD.super }]], true), "↑Ulti Amboss der Sonne");
  for (const [faction, name] of [["garde", "Meteorhammer"], ["schatten", "Sichelmond"], ["flammen", "Meteorschlag"]] as const)
    shows(name, strip(G, faction, 700, [[0, { hb, cmd: GK_CMD.jump }], [200, { y: 1, cmd: GK_CMD.specialV2 }]]), `Sprung Sprung | ↓Spezial ${name}`);
  shows("Verstärkt", strip(G, "garde", 600, [[0, { hb, ha: true, cmd: GK_CMD.block }], [100, { cmd: GK_CMD.specialV2 }], [200, { ha: false }]], true), "Block Deckung | Block Spezial Goldtaler verstärkt");
  shows("Doppeltipp und Wurf", strip(G, "garde", 600, [[0, { hb, x: 1, cmd: GK_CMD.dash }], [150, { x: 0, cmd: GK_CMD.throw }]]), "→→ Vorstoß | Wurf Wurf");
  shows("Sprung und Luftangriff", strip(G, "garde", 700, [[0, { hb, x: 1, cmd: GK_CMD.jump }], [200, { x: 0, a: 1 }]]), "→Sprung Sprung | A Luftschlag");
  shows("Alte Belegung", strip(G, "garde", 900, [[0, { a: 1 }], [150, { a: 1 }], [350, { b: 1 }]]), "Schlag Schlag | +Schlag Zweiter Schlag | +Tritt ! Goldkette");
  shows("Schulterkampf: Abschluss mit Richtung", strip(S, "garde", 900, [[0, { a: 1 }], [150, { a: 1 }], [300, { x: 1, a: 1 }]]), "A Schlag | +A Gerade | +→A ! Frontkick");
  shows("Schulterkampf: losgelassene Ladung", strip(S, "garde", 1800, [[0, { b: 1, hb }], [600, { x: 0, hb: false }]]), "Spezial Sonnenpuls");
  shows("Schulterkampf: dritter Sprung", strip(S, "garde", 700, [[0, { cmd: 1 }], [250, { cmd: 1 }], [450, { cmd: 1 }]]), "Sprung Sprung | Sprung Luftsprung | Sprung × kein Sprung übrig");
  {
    // The partner attacks: a tap right after his hit runs out while the hit still holds.
    const run = session(G, "angreifen", ["garde", "garde"]), s = run.s, tape = newInputTape(), me = () => run.fighter(ME);
    for (let i = 0; i < 200 && me().stun !== "hit"; i++) trainingStep(s);
    trainingControl(s, ME, { ...NEUTRAL_MATCH_INPUT, hb, ca: 1 }, 1); readInputs(tape, s, ME);
    for (let i = 0; i < 6; i++) { trainingStep(s); readInputs(tape, s, ME); }
    shows("Getroffen", tape.entries.map(e => `${e.key} ${e.state} ${e.text}`).join(), "A none getroffen");
  }

  // Every move a press can start has a name; the rest happens to a fighter.
  // An ulti runs on its own once its first blow has landed; the display names it from that blow on.
  const passive = { gk: ["gKonter", "gUlti", "sUlti", "fUlti", "land", "getup", "fatality"], sk: ["landLag", "getup", "stampfLand", "sSturzLand", "fSturzLand", "broken"] };
  assert.deepEqual(Object.keys(KOMBAT_MOVES).filter(act => !KOMBAT_MOVE_NAMES[act as keyof typeof KOMBAT_MOVES]).sort(), passive.gk.sort(), "Golden Kombat: Züge ohne Namen");
  assert.deepEqual(Object.keys(MOVES).filter(act => !FIGHT_MOVE_NAMES[act as keyof typeof MOVES]).sort(), passive.sk.sort(), "Super Schulterkampf: Züge ohne Namen");
  checks += 2;
}

// ---- determinism -------------------------------------------------------------------------------
const digest = (game: TrainingGame, mode: TrainingMode) => {
  const run = session(game, mode, game === "goldenkombat" ? ["garde", "schatten"] : undefined);
  run.run(8000, tapEvery(450, { x: .6 }));
  return createHash("sha1").update(JSON.stringify(run.s.game)).digest("hex");
};
for (const mode of TRAINING_MODES) for (const game of ["schulterkampfvoll", "goldenkombat"] as const)
  ok(digest(game, mode) === digest(game, mode), `${game} „${mode}“ läuft deterministisch`);

console.log(`Kampftraining erfolgreich: ${TRAINING_MODES.length} Partnermodi je Spiel, Trainingsregeln (keine Leben, keine Rundenzeit, Energie füllt auf), Werte setzen, Overlay aus Regeldaten, Eingabeanzeige mit erkanntem Zug; ${checks} Prüfungen.`);
void ({} as MatchState);

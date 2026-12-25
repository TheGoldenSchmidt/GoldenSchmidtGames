import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BA, DIR4 } from "../shared/matches/bombArena";
import { BUMPER, BUMPER_RULES, ITEMS } from "../shared/matches/bumperMayhem";
import { FL } from "../shared/matches/floorIsLava";
import type { RingRules } from "../shared/matches/ringCore";
import { SB, SNOW_TREES, SNOW_WALLS } from "../shared/matches/snowball";
import { SUMO, sumoRules } from "../shared/matches/sumoSmash";
import { TT } from "../shared/matches/tankTrouble";
import { RACE_EVENT, RACE_ROW } from "../shared/race";

/**
 * Unity repeats the numbers of these games in C# because the local test rounds run without the room.
 * This test reads both sources, so a changed value on one side fails here instead of on a phone.
 * It compares numbers only, not the behaviour, and says nothing about the age of the committed WebGL build.
 */
const RUNTIME = "unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/";
const read = (file: string) => readFileSync(file, "utf8").replace(/\/\/.*$/gm, "");
const number = (code: string, scope: Record<string, number>) => new Function(...Object.keys(scope), `return (${code.replace(/(\d|\.)f\b/g, "$1")})`)(...Object.values(scope)) as number;

/** All `const int/float` of one class, optionally with assignments like `radius = 5.5f;`. */
function constants(file: string, owner: string) {
  const code = read(RUNTIME + file), start = code.search(new RegExp(`class ${owner}\\b`));
  assert.ok(start >= 0, `${file}: Klasse ${owner} fehlt`);
  const next = code.slice(start + 1).search(/\n    (?:public |internal |sealed |abstract |static |partial )*(?:class|struct) /), body = code.slice(start, next < 0 ? undefined : start + 1 + next);
  const values: Record<string, number> = {};
  for (const [, list] of body.matchAll(/const (?:int|float) ([^;]+);/g)) for (const part of list.split(",")) { const [name, value] = part.split("="); if (!/[A-Za-z]\.[A-Z]/.test(value)) values[name.trim()] = number(value, values); }
  for (const [, name, value] of body.matchAll(/(?:^|[\s,])([a-z]\w*) = ([\d.]+f?(?: \* [A-Z]\w*)?|[A-Z]\w*)(?=[;,])/g)) if (!(name in values)) try { values[name] = number(value, values); } catch { /* not a number */ }
  return { body, values };
}
/** Numbers of an array literal behind `name = …;` in either language. */
function list(code: string, name: string, scope: Record<string, number> = {}) {
  const literal = code.match(new RegExp(`\\b${name}(?::[^=]+)? = ([^;]+);`))?.[1];
  assert.ok(literal, `${name} fehlt`);
  return literal.match(/-?(?:[A-Za-z]\w*(?:\.\w+)?|\d*\.?\d+f?)(?: [-+] \d*\.?\d+f?)?/g)!.filter(x => /^-?(?:half|Half|Size|SB\.size|[\d.])/.test(x)).map(x => number(x.replace("SB.size", "Size").replace("half", "Half"), scope));
}
let compared = 0;
const same = (actual: unknown, expected: unknown, what: string) => { compared++; assert.deepEqual(actual, expected, `${what}: C# ${JSON.stringify(actual)}, shared ${JSON.stringify(expected)}`); };
const pairs = (label: string, values: Record<string, number>, expected: Record<string, number>) => { for (const [name, value] of Object.entries(expected)) same(values[name], value, `${label}.${name}`); };
const upper = (source: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map(key => [key[0].toUpperCase() + key.slice(1), source[key] as number]));

const ring = (rules: RingRules) => ({ radius: rules.radius, minRadius: rules.minRadius, shrinkFrom: rules.shrinkFrom, shrinkTo: rules.shrinkTo, respawn: rules.respawn, shield: rules.shield, credit: rules.credit,
  regular: rules.regular, suddenMax: rules.suddenMax, suddenRadius: rules.suddenRadius });
const sumo = constants("Ring/RingSim.cs", "SumoRules").values;
pairs("Sumo", sumo, { ...upper(SUMO, ["speed", "accel", "dash", "dashMs", "knock", "stunMs", "slide", "bump", "bumpStunMs", "cooldown"]), ...ring(sumoRules), body: SUMO.body, actionCooldown: SUMO.cooldown });
same(sumo.ClashTie, list(read("shared/matches/sumoSmash.ts"), "CLASH_TIE")[0], "Sumo.ClashTie");

const { accel, stunMs, ...bumperRest } = BUMPER;
pairs("Bumper", constants("Ring/RingSim.cs", "BumperRules").values, { ...upper(bumperRest, Object.keys(bumperRest)), AccelK: accel, StunPer: stunMs, ...ring(BUMPER_RULES), body: BUMPER.body, actionCooldown: BUMPER.cooldown,
  ItemFirst: ITEMS.first, ItemMin: ITEMS.every[0], ItemMax: ITEMS.every[1], ...upper(ITEMS, ["pick", "spread", "megaMs", "megaScale", "megaKick", "megaTake", "oilMs", "oilRadius", "oilArm", "oilStun", "waveRadius", "waveKnock", "waveStun"]) });
same(constants("Ring/RingSim.cs", "RingRules").values.lives, sumoRules.lives, "Ring.lives");
same(BUMPER_RULES.lives, sumoRules.lives, "Ring.lives (Bumper)");

const bombs = constants("Bombs/BombSim.cs", "BombSim"), { rounds, ...bombRest } = BA;
pairs("Bomb Arena", bombs.values, { ...upper(bombRest, Object.keys(bombRest)), RoundsTotal: rounds });
same(list(bombs.body, "Dir4"), DIR4.flat(), "Bomb Arena.Dir4");
same(list(bombs.body, "Spawns"), list(read("shared/matches/bombArena.ts"), "SPAWNS"), "Bomb Arena.Spawns");

const snow = constants("Snow/SnowSim.cs", "SnowSim"), snowScope = { Size: SB.size, Half: SB.size / 2 }, snowTs = read("shared/matches/snowball.ts"), { aimMemory, ...snowRest } = SB;
assert.ok(aimMemory > 0); // Only the room needs it: throws arrive there without their aim.
pairs("Schneeball", snow.values, upper(snowRest, Object.keys(snowRest)));
same(list(snow.body, "PilePlaces", snowScope), list(snowTs, "PILES", snowScope), "Schneeball.PilePlaces");
same(list(snow.body, "Spawns", snowScope), list(snowTs, "SPAWNS", snowScope), "Schneeball.Spawns");
const rects = [...snow.body.matchAll(/new Rect2\(([\d.f, ]+)\)/g)].map(match => match[1].split(",").map(value => number(value, {})));
same(rects, SNOW_WALLS.slice(0, SNOW_WALLS.length / 2).map(wall => [wall.x0, wall.x1, wall.y0, wall.y1]), "Schneeball.Walls");
same(list(snow.body, "trees"), SNOW_TREES.slice(0, SNOW_TREES.length / 2).flatMap(tree => [tree.x, tree.y]), "Schneeball.Trees");

const tanks = constants("Tanks/TankSim.cs", "TankSim");
pairs("Tank Trouble", tanks.values, { ...upper(TT, ["cols", "rows", "hp", "killsToWin", "regular", "overtime", "respawn", "cooldown", "rapidCooldown", "cell", "speed", "bulletSpeed", "bulletLife", "bounces", "ownerGrace", "spawnShield", "powerEvery", "powerMs", "shieldMs", "substeps"]),
  Edge: TT.wall, TankRadius: TT.tank, BulletRadius: TT.bullet });
same(list(tanks.body, "Triple"), [-TT.tripleSpread, 0, TT.tripleSpread], "Tank Trouble.Triple");
const tankSpawns = list(read("shared/matches/tankTrouble.ts").replace(/\.map\(\(\[c, r\]\)[^;]+/, ""), "SPAWNS");
same(list(tanks.body, "Spawns"), Array.from({ length: tankSpawns.length / 2 }, (_, i) => tankSpawns[i * 2] + tankSpawns[i * 2 + 1] * TT.cols), "Tank Trouble.Spawns");

// Floor is Lava counts in seconds and in Unity metres (one tile = 1.5 m); jump and air values are its own physics.
const runner = constants("Lava/LavaRunner.cs", "LavaRunner"), lava = constants("Lava/LavaGame.cs", "LavaGame"), tile = runner.values.Tile, near = (value: number) => Math.round(value * 1e6) / 1e6;
pairs("Floor is Lava", lava.values, { Cols: FL.cols, Rows: FL.rows, Floors: FL.floors, CrackTime: FL.crackMs / 1000, RegenTime: FL.regenMs / 1000, RegenShare: FL.regenShare, StartGrace: FL.startGrace / 1000, RoundMax: FL.roundMax / 1000,
  PauseTime: FL.pause / 1000, TiebreakMax: FL.tiebreakMax / 1000, WinBonus: FL.winBonus, PushCredit: FL.pushCredit / 1000, Rounds: FL.rounds });
same(list(lava.body, "RingAt"), FL.ringAt.map(ms => ms / 1000), "Floor is Lava.RingAt");
for (const [name, value] of Object.entries({ speed: FL.speed * tile, diveSpeed: FL.diveSpeed * tile, shoveSpeed: FL.shoveSpeed * tile, knock: FL.knock * tile, inertia: FL.inertia, slide: FL.slide, jumpTime: FL.jumpMs / 1000, jumpCooldown: FL.jumpCooldown / 1000,
  diveTime: FL.diveMs / 1000, proneTime: FL.proneMs / 1000, diveCooldown: FL.diveCooldown / 1000, shoveTime: FL.shoveMs / 1000, shoveCooldown: FL.shoveCooldown / 1000, slideTime: FL.slideMs / 1000 })) same(near(runner.values[name]), near(value), `Lava-Figur.${name}`);

// Length of a vehicle report and of an event in the messages between the race build and the room.
same(constants("Racing/Core/RaceGuest.cs", "RaceGuest").values.Fields, RACE_ROW, "Rennen.Fields");
same(constants("Racing/Core/KartNet.cs", "KartSim").values.EventFields, RACE_EVENT, "Rennen.EventFields");

assert.ok(compared > 150, `Nur ${compared} Werte verglichen`);
console.log(`Unity-Werte stimmen mit shared/ überein (${compared} Vergleiche).`);

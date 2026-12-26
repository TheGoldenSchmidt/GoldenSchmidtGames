import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SOUNDS } from "../src/matches/sfx";
import { readSoundBank } from "../src/matches/soundBank";

const load = (path: string) => { const file = readFileSync(path); return readSoundBank(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer); };
const unity = load("unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/Klaenge.bytes"), web = load("src/assets/audio/klaenge.bin");

// Every sound a game asks for exists.
for (const [kind, { clip }] of Object.entries(SOUNDS)) assert.ok(web.get(clip)?.length, `Web: Klang „${clip}“ für „${kind}“ fehlt`);
const root = "unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime";
const used = new Set<string>();
for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".cs") || !statSync(join(root, file)).isFile()) continue;
  const source = readFileSync(join(root, file), "utf8");
  // First argument only, without the values it is chosen by: Play(kind == "ko" ? "ko" : "gong", …).
  for (const [, call] of source.matchAll(/(?:Sfx\.(?:Play|Menu|Clip)|\b[Ss]ound|s\.Source)\(((?:[^,();]|\([^()]*\))+)/g))
    for (const [, name] of call.replace(/(?:==|!=|StartsWith\()\s*"\w*"/g, "").matchAll(/(?<!case )"(\w+)"(?!\s*=>)/g)) used.add(name);
}
assert.ok(used.size > 50, "Klangaufrufe gefunden");
for (const name of used) assert.ok(unity.has(name), `Unity: Klang „${name}“ fehlt`);

// Levels: nothing clips, nothing is silent, no click at start or end; loops join without a step.
const loops = new Set(["engineCar", "engineCarOff", "engineKart", "engineKartOff", "skid", "gravel", "wind", "crowd"]);
for (const [name, list] of [...unity, ...web]) for (const { samples, rate } of list) {
  const peak = samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  assert.ok(peak > .1 && peak < 1, `${name}: Spitze ${peak.toFixed(2)}`);
  assert.ok([16000, 22050, 32000].includes(rate), `${name}: Rate ${rate}`);
  if (loops.has(name)) {
    let step = 0;
    for (let i = 1; i < samples.length; i++) step = Math.max(step, Math.abs(samples[i] - samples[i - 1]));
    assert.ok(Math.abs(samples[0] - samples[samples.length - 1]) <= step, `${name}: Naht hörbar`);
  } else assert.ok(Math.abs(samples[samples.length - 1]) < .03, `${name}: endet mit Knacken`);
}
// Blows need energy where phone speakers can play it (above 300 Hz), not only a low thump.
for (const name of ["slap", "punch", "smash", "guard", "bump"]) for (const { samples, rate } of unity.get(name)!) {
  const a = Math.exp(-2 * Math.PI * 300 / rate); let low = 0, high = 0, all = 0;
  for (const v of samples) { low = v * (1 - a) + low * a; high += (v - low) ** 2; all += v * v; }
  assert.ok(high / all > .2, `${name}: zu dumpf für Handylautsprecher (${(100 * high / all).toFixed(0)} %)`);
}
console.log(`Klangbank geprüft: Unity ${unity.size} Klänge, Web ${web.size}, ${used.size} im Unity-Code benutzt`);

/**
 * Baut die Klangbank aller Spiele aus freien Aufnahmen: schneidet, filtert, schichtet und pegelt sie.
 *   node scripts/assets/build-sounds.mjs <Quellordner> [Ordner für WAV-Hörproben]
 *
 * Quellordner (Herkunft und Lizenzen: src/assets/audio/QUELLEN.md):
 *   sounds/  „public/sounds“ aus `npm pack game-sound-effects@0.2.5`
 *   kit/     „sounds“ aus `npm pack @fastmotion/sfx@0.7.0`
 *   stk/     data/sfx aus dem Debian-Paket supertuxkart-data
 *
 * Ergebnis: eine Bank für Unity und eine kleinere für die Web-Minispiele. Format: "GSGS", u16 Anzahl, je Klang
 * u8 Namenslänge, Name, u16 Abtastrate, u32 Abtastwerte, i16 Startwert, u8 Startstufe, danach je Klang IMA-ADPCM
 * (vier Bit je Wert, unteres Halbbyte zuerst). So klingen Schleifen auch im Browser ohne Lücke.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [source, listen] = process.argv.slice(2);
if (!source) throw Error("Aufruf: node scripts/assets/build-sounds.mjs <Quellordner> [Hörproben]");
const RATE = 32000, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const db = gain => 10 ** (gain / 20);

// ---- Rechnen mit Klängen (Float32Array, eine Spur) ----------------------------------------------

const files = new Map();
function read(path) {
  const [set, ...rest] = path.split(":"), name = rest.join(":");
  if (!files.has(path)) {
    const file = join(source, set, name + { sounds: ".mp3", kit: ".flac", stk: ".ogg" }[set]);
    const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
    files.set(path, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)));
  }
  return files.get(path);
}

function biquad(x, [b0, b1, b2, a0, a1, a2]) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function cut(x, f, high, q = .707) {
  const w = TAU * f / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), k = high ? 1 + c : 1 - c;
  return biquad(x, [k / 2, high ? -k : k, k / 2, 1 + al, -2 * c, 1 - al]);
}
const hp = (x, f) => cut(x, f, true), lp = (x, f) => cut(x, f, false);
function peakEq(x, f, gain, q = 1) {
  const w = TAU * f / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40);
  return biquad(x, [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]);
}
/** Schneller und höher (`speed` > 1) oder langsamer und tiefer, wie ein Tonband. */
function tape(x, speed) {
  if (speed === 1) return x;
  const from = speed > 1 ? lp(x, Math.min(15500, 15500 / speed)) : x, y = new Float32Array(Math.floor(x.length / speed));
  for (let i = 0; i < y.length; i++) { const p = i * speed, j = Math.floor(p), k = p - j; y[i] = from[j] * (1 - k) + (from[j + 1] ?? 0) * k; }
  return y;
}
/** Lautester Abschnitt von 40 ms; tiefe Töne zählen kaum, weil kleine Lautsprecher sie nicht wiedergeben. */
function loudness(x, floor = 220) {
  const y = floor ? hp(x, floor) : x, n = Math.min(y.length, Math.round(RATE * .04)); let sum = 0, best = 0;
  for (let i = 0; i < y.length; i++) { sum += y[i] ** 2; if (i >= n) sum -= y[i - n] ** 2; best = Math.max(best, sum); }
  return Math.sqrt(best / n);
}
const peak = x => x.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
const scale = (x, k) => x.map(v => v * k);

/** Eine Schicht: Ausschnitt [from, to] in Sekunden, Tempo, Filter; danach auf gleiche Lautheit gebracht. */
function layer([file, gain, o = {}]) {
  let x = typeof file === "string" ? read(file) : file;
  x = x.slice(Math.round((o.from ?? 0) * RATE), o.to ? Math.round(o.to * RATE) : undefined);
  if (o.hp) x = hp(x, o.hp);
  if (o.lp) x = lp(x, o.lp);
  if (o.eq) x = peakEq(x, ...o.eq);
  x = tape(x, o.speed ?? 1);
  const out = Math.min(x.length, Math.round((o.fade ?? .02) * RATE)), y = scale(x, gain * .25 / Math.max(1e-4, loudness(x, 0)));
  for (let i = 0; i < out; i++) y[y.length - 1 - i] *= (i / out) ** 1.5;
  if (o.from) for (let i = 0; i < 64; i++) y[i] *= i / 64;
  return { at: Math.round((o.at ?? 0) * RATE), x: y };
}

/** Schichten mischen, weich sättigen, auf Ziellautheit bringen, Ende abschneiden. */
function mix(layers, { level = .2, drive = 1.2, end } = {}) {
  const parts = layers.map(layer); let y = new Float32Array(Math.max(...parts.map(p => p.at + p.x.length)));
  for (const { at, x } of parts) for (let i = 0; i < x.length; i++) y[at + i] += x[i];
  y = hp(y, 32);
  const top = peak(y); y = y.map(v => Math.tanh(v / top * drive));
  y = scale(y, Math.min(level / loudness(y), 1.35 / peak(y))).map(v => Math.abs(v) < .6 ? v : Math.sign(v) * (.6 + .24 * Math.tanh((Math.abs(v) - .6) / .24)));
  let last = end ? Math.min(y.length, Math.round(end * RATE)) : y.length; const quiet = .004 * peak(y);
  while (last > 200 && Math.abs(y[last - 1]) < quiet) last--;
  y = y.slice(0, last);
  const fade = Math.min(y.length >> 1, Math.round(RATE * (end ? .09 : .012)));
  for (let i = 0; i < fade; i++) y[y.length - 1 - i] *= i / fade;
  return { rate: RATE, x: y };
}

/** Ende in den Anfang blenden: eine Schleife ohne Naht. */
function seam(x, seconds) {
  const n = Math.round(seconds * RATE), y = x.slice(0, x.length - n);
  for (let i = 0; i < n; i++) { const k = i / n; y[i] = x[i] * Math.sqrt(k) + x[y.length + i] * Math.sqrt(1 - k); }
  return y;
}
function loop(x, level, rate = RATE) {
  const y = rate === RATE ? x : tape(lp(x, rate * .45), RATE / rate), rms = Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length);
  return { rate, loop: true, x: scale(y, Math.min(level / rms, .84 / peak(y))) };
}
function dice(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; }; }

// ---- Schleifen --------------------------------------------------------------------------------

/** Vierzylinder bei rund 2600 Umdrehungen: ganze Umläufe, an der ähnlichsten Stelle geschlossen. */
function engineCycles(cycles) {
  const x = read("stk:engine_small"), one = RATE / 21.8, from = Math.round(.3 * RATE), n = 2048; let best = Infinity, length = 0;
  for (let l = Math.round(one * cycles - 60); l < one * cycles + 60; l++) {
    let off = 0; for (let i = 0; i < n; i++) off += (x[from + i] - x[from + l + i]) ** 2;
    if (off < best) { best = off; length = l; }
  }
  const fade = 700; return seam(x.slice(from, from + length + fade), fade / RATE);
}
/** Schleifen dreimal hintereinander filtern und die Mitte nehmen, damit auch das Filter ohne Naht läuft. */
function shaped(x, work) {
  const three = new Float32Array(x.length * 3); for (let i = 0; i < 3; i++) three.set(x, i * x.length);
  return work(three).slice(x.length, x.length * 2);
}
const saturate = (x, drive) => { const top = peak(x); return x.map(v => Math.tanh(v / top * drive)); };

function gravel() {
  const random = dice(11), n = Math.round(1.6 * RATE), y = new Float32Array(n);
  // Viele kleine Steine: kurze Rauschkörner verschiedener Höhe über einem Rollen.
  for (let g = 0; g < 900; g++) {
    const at = Math.floor(random() * n), length = 40 + random() * 260, loud = random() ** 3, tone = .15 + random() * .8; let low = 0;
    for (let i = 0; i < length; i++) { low += ((random() * 2 - 1) - low) * tone; y[(at + i) % n] += low * loud * (1 - i / length) ** 2; }
  }
  let roll = 0; const bed = Float32Array.from({ length: n + 3200 }, () => (roll += ((random() * 2 - 1) - roll) * .06) * 1.1), under = seam(bed, .1);
  return shaped(y.map((v, i) => v + under[i]), x => hp(lp(x, 6500), 120));
}
function wind() {
  const random = dice(5), n = Math.round(2.4 * RATE); let a = 0, b = 0;
  const x = Float32Array.from({ length: n }, (_, i) => { a += ((random() * 2 - 1) - a) * .12; b += (a - b) * .25; return b * (.82 + .18 * Math.sin(i / n * TAU * 3)); });
  return hp(seam(x, .4), 90);
}

// ---- Rezepte ------------------------------------------------------------------------------------

const S = name => `sounds:${name}`, W = name => `kit:${name}`, T = name => `stk:${name}`;
const nr = i => `00${i}`.slice(-3), each = (numbers, make) => numbers.map(make);
const [punchM, punchH, softH, softM] = ["Punch_medium", "Punch_heavy", "Soft_heavy", "Soft_medium"].map(kind => i => S(`impact-sounds/impact${kind}_${nr(i)}`));
const impact = (kind, i) => S(`impact-sounds/impact${kind}_${nr(i)}`), oga = name => S(`opengameart/${name}`);

const clips = {
  // ---- Kampf: ein tiefer Körper, ein Klatschen in der Mitte (Handylautsprecher), ein Druckstoß ----
  punch: [
    mix([[punchM(0), 1], [W("interface/click-clap-firm"), .6, { speed: .8 }], [W("impacts/impact-heavy-firm"), .7, { speed: 1.15 }]], { drive: 1.7, end: .24 }),
    mix([[punchM(1), 1], [oga("slap-1"), .55, { speed: .95, to: .15, fade: .08 }], [W("impacts/impact-medium-hard"), .7]], { drive: 1.7, end: .24 }),
    mix([[punchM(2), 1], [S("rpg-audio/chop"), .55, { speed: .85, from: .02 }], [W("impacts/impact-heavy-firm"), .7]], { drive: 1.7, end: .24 }),
    mix([[punchM(3), 1], [oga("clap-2"), .5, { speed: .8 }], [W("impacts/impact-medium-firm"), .8]], { drive: 1.7, end: .24 })
  ],
  slap: [
    mix([[oga("slap-1"), 1, { to: .2, fade: .1 }], [punchM(4), .5]], { drive: 1.4, end: .2 }),
    mix([[W("interface/click-clap-firm"), 1, { speed: .92 }], [oga("clap-1"), .5], [W("impacts/impact-medium-soft"), .7]], { drive: 1.4, end: .18 }),
    mix([[oga("clap-2"), .9, { speed: .9 }], [W("interface/click-clap-medium"), .8], [punchM(1), .45]], { drive: 1.4, end: .18 })
  ],
  smash: each([0, 1, 2], i => mix([
    [punchH([1, 3, 4][i]), 1], [oga(`ground_slam-${[2, 3, 5][i]}`), .75, { from: .015, fade: .12 }], [oga(["slap-1", "clap-2", "slap-1"][i]), .5, { speed: [.72, .62, .8][i], to: .2, fade: .1 }],
    [W("impacts/impact-deep-firm"), .55, { to: .5, fade: .3 }], [S(`sci-fi-sounds/explosionCrunch_${nr([0, 1, 3][i])}`), .3, { hp: 250, to: .45, fade: .3 }]
  ], { level: .26, drive: 2, end: .6 })),
  guard: each([0, 1, 3], i => mix([
    [impact("Plate_medium", i), .8], [W("mechanical/mechanical-shutter-heavy"), .7, { speed: .8 }], [punchM(i), .6], [impact("Metal_light", i), .3, { speed: .8 }]
  ], { level: .17, drive: 1.4, end: .28 })),
  parry: each([1, 2], i => mix([
    [oga("clang-4"), .8], [oga(`clang-${i}`), .55, { speed: 1.55, to: .8, fade: .6 }], [impact("Metal_medium", i), .5], [W("shimmers/shimmer-short-bright"), .22]
  ], { level: .17, end: .55 })),
  shatter: each([0, 2], i => mix([
    [impact("Glass_heavy", i), .8], [impact("Plate_heavy", i), .8], [oga("ground_slam-5"), .6], [impact("Mining", i), .5], [W("impacts/impact-heavy-hard"), .6]
  ], { level: .24, drive: 1.6, end: .8 })),
  swing: [
    mix([[W("swishes-and-zips/swish-hard"), 1], [W("foley/foley-fabric-touch"), .25]], { level: .12 }),
    mix([[W("whooshes/whoosh-fast-hard"), 1, { from: .03 }], [W("foley/foley-fabric-touch"), .2]], { level: .12 }),
    mix([[W("whooshes/whoosh-fast-medium"), 1, { from: .03, speed: .9 }]], { level: .12 }),
    mix([[W("swishes-and-zips/zip-out-hard"), .7], [W("swishes-and-zips/swish-medium"), 1]], { level: .12 })
  ],
  heave: [
    mix([[W("whooshes/whoosh-medium-hard"), 1, { from: .07 }], [W("swishes-and-zips/swish-soft"), .4, { speed: .7 }]], { level: .15, end: .42 }),
    mix([[W("whooshes/whoosh-fast-hard"), 1, { from: .03, speed: .62 }]], { level: .15, end: .38 })
  ],
  blade: [
    mix([[S("rpg-audio/knifeSlice"), 1, { from: .08 }], [W("swishes-and-zips/swish-hard"), .7]], { level: .14, end: .3 }),
    mix([[S("rpg-audio/knifeSlice2"), 1, { from: .14 }], [W("whooshes/whoosh-fast-hard"), .7, { from: .04 }]], { level: .14, end: .3 }),
    mix([[S("rpg-audio/drawKnife1"), 1], [W("swishes-and-zips/swish-hard"), .8, { at: .03 }]], { level: .14, end: .3 })
  ],
  cut: [
    mix([[S("rpg-audio/knifeSlice"), .8, { from: .12 }], [punchM(2), .8], [oga("clap-2"), .4]], { drive: 1.5, end: .28 }),
    mix([[S("rpg-audio/knifeSlice2"), .8, { from: .2 }], [punchM(3), .8], [oga("slap-1"), .4, { to: .15, fade: .08 }]], { drive: 1.5, end: .28 })
  ],
  fire: [
    mix([[W("whooshes/whoosh-medium-hard"), .9, { speed: .8, lp: 4500, from: .08 }], [S("sci-fi-sounds/thrusterFire_000"), .8, { from: .4, to: 1, fade: .4, hp: 90 }], [oga("campfire-2"), .5, { from: 1.9, to: 2.6, fade: .3, hp: 300 }]], { level: .17, end: .7 }),
    mix([[W("whooshes/whoosh-fast-hard"), .9, { speed: .55, lp: 4000 }], [S("sci-fi-sounds/thrusterFire_002"), .8, { from: 1.2, to: 1.8, fade: .4, hp: 90 }], [oga("campfire-3"), .5, { from: .7, to: 1.4, fade: .3, hp: 300 }]], { level: .17, end: .65 })
  ],
  burst: [
    mix([[S("sci-fi-sounds/explosionCrunch_002"), .9, { from: .1 }], [W("impacts/impact-deep-hard"), .8], [W("impacts/impact-heavy-hard"), .8], [oga("campfire-3"), .35, { from: .7, to: 1.6, fade: .5, hp: 300, at: .1 }]], { level: .24, drive: 1.6, end: 1 }),
    mix([[S("sci-fi-sounds/explosionCrunch_001"), .9], [oga("ground_slam-2"), .8], [W("booms-and-bass/boom-hit-strong"), .7, { to: .8, fade: .4 }], [S("sci-fi-sounds/thrusterFire_001"), .4, { from: 1, to: 1.8, fade: .5, hp: 200 }]], { level: .24, drive: 1.8, end: 1 })
  ],
  ink: [
    mix([[oga("portal-4"), .7], [W("reverse-whooshes/reverse-whoosh-short-strong"), .5, { speed: .8, to: .4 }], [oga("splash-4"), .6, { at: .04 }], [W("pops/pop-large-bubble"), .5]], { level: .16, end: .55 }),
    mix([[W("everyday-props/props-splash"), .6, { speed: .6 }], [oga("squish-4"), .5, { speed: .6 }], [W("whooshes/whoosh-medium-medium"), .7, { from: .08, speed: .8 }]], { level: .16, end: .55 })
  ],
  vanish: [
    mix([[W("whooshes/whoosh-fast-hard"), .9, { speed: 1.2, from: .04 }], [W("appear-and-vanish/appear-poof"), .7], [oga("portal-3"), .3, { hp: 400, speed: .8 }]], { level: .14, end: .4 }),
    mix([[W("reverse-whooshes/reverse-whoosh-short-strong"), .9, { from: .14, speed: 1.2 }], [W("appear-and-vanish/appear-poof"), .7, { speed: 1.1, at: .12 }]], { level: .14, end: .42 })
  ],
  gold: [
    mix([[impact("Bell_heavy", 1), .9, { speed: 1.5, to: .9, fade: .7 }], [oga("clang-2"), .5, { speed: 1.4, to: .6, fade: .5 }], [W("shimmers/shimmer-short-bright"), .35]], { level: .13, end: .7 }),
    mix([[impact("Bell_heavy", 0), .9, { speed: 1.4, to: .9, fade: .7 }], [oga("clang-3"), .5, { speed: 1.35, to: .6, fade: .5 }], [W("shimmers/shimmer-short-soft"), .4]], { level: .13, end: .7 })
  ],
  gore: [
    mix([[oga("squish-5"), 1], [oga("splash-4"), .6], [punchM(2), .7]], { level: .18, drive: 1.5, end: .5 }),
    mix([[oga("squish-3"), 1], [oga("splash-4"), .6, { speed: .85 }], [punchM(3), .7]], { level: .18, drive: 1.5, end: .5 })
  ],
  grab: [mix([[W("foley/foley-fabric-touch"), 1], [S("rpg-audio/cloth1"), .5, { to: .25, fade: .1 }], [punchM(4), .5]], { level: .12, end: .24 })],
  cannon: each([0, 3], i => mix([[punchH(i), 1], [S(`sci-fi-sounds/explosionCrunch_${nr(i)}`), .7, { hp: 150, to: .3, fade: .2 }], [oga("clap-1"), .5, { speed: .8 }]], { level: .19, drive: 1.8, end: .32 })),
  gong: [mix([[impact("Bell_heavy", 1), 1, { speed: .62 }], [oga("clang-3"), .5, { speed: .62 }], [W("impacts/impact-deep-hard"), .8], [punchH(0), .5]], { level: .22, end: 1.9 })],
  ko: [mix([[W("cinematic-hits/cinematic-slam-big"), 1, { to: 1.6, fade: .8 }], [punchH(2), .9], [oga("ground_slam-2"), .8], [S("sci-fi-sounds/explosionCrunch_001"), .5, { hp: 200 }], [impact("Bell_heavy", 0), .25, { speed: .5 }]], { level: .27, drive: 2, end: 1.6 })],
  shot: [mix([[S("sci-fi-sounds/laserSmall_001"), .9], [S("sci-fi-sounds/laserSmall_000"), .6], [oga("clap-1"), .4]], { level: .14 }), mix([[S("sci-fi-sounds/laserSmall_002"), .9, { speed: 1.2 }], [S("sci-fi-sounds/laserSmall_003"), .5], [oga("clap-1"), .4]], { level: .14, end: .28 })],
  reload: [mix([[W("mechanical/mechanical-ratchet-light"), .8], [W("mechanical/mechanical-latch-heavy"), 1, { at: .3 }]], { level: .11 })],
  spell: [mix([[oga("magic-3"), .7, { from: .1, to: .7, fade: .4 }], [W("shimmers/shimmer-short-bright"), .6], [W("whooshes/whoosh-medium-hard"), .6, { from: .08 }]], { level: .14, end: .6 })],

  // ---- Allgemein: dieselben Namen wie bisher ----
  thud: each([0, 1, 2], i => mix([[softH(i), 1], [oga(`ground_slam-${[1, 3, 1][i]}`), .6, { fade: .15 }], [W("everyday-props/props-book-close"), .6, { speed: [1, .85, 1.15][i] }]], { level: .19, drive: 1.6, end: .36 })),
  break: each([0, 1, 2], i => mix([[impact("Mining", i), .9], [oga(`wood_chop-${[2, 3, 4][i]}`), .8], [impact("Plank_medium", i), .6], [S("sci-fi-sounds/explosionCrunch_000"), .3, { hp: 400, to: .5, fade: .3 }]], { level: .21, drive: 1.6, end: .5 })),
  crack: each([0, 1, 2], i => mix([[oga(["wood_chop-2", "wood_chop-4", "twig_snap-1"][i]), 1, i === 2 ? { from: .12, speed: .7 } : {}], [impact("Wood_medium", i), .7], [impact("Mining", i + 2), .35]], { level: .17, end: .28 })),
  splash: [
    mix([[oga("splash-2"), 1], [W("everyday-props/props-splash"), .5], [softM(1), .4]], { level: .16, end: .6 }),
    mix([[oga("splash-5"), 1], [W("everyday-props/props-splash"), .5, { speed: .8 }], [softM(2), .4]], { level: .16, end: .6 })
  ],
  sizzle: [mix([[S("freesound/frying_sizzle-2"), 1, { from: 3, to: 3.9, fade: .6 }], [oga("hiss-1"), .5, { fade: .4 }], [oga("campfire-2"), .3, { from: 2, to: 2.7, fade: .4, hp: 400 }]], { level: .11, end: .85 })],
  click: [mix([[W("interface/click-button-firm"), .8], [W("interface/click-tap-firm"), 1]], { level: .11 })],
  move: [mix([[W("interface/click-toggle-soft"), 1], [W("interface/click-tap-medium"), .6]], { level: .07 })],
  back: [mix([[W("interface/click-toggle-off-firm"), 1], [W("interface/click-tap-soft"), .7]], { level: .09 })],
  shove: each([0, 1, 2], i => mix([[W("foley/foley-fabric-touch"), .8, { speed: [1, 1.15, .9][i] }], [W("swishes-and-zips/swish-medium"), .8, { speed: [1, .9, 1.1][i] }], [punchM([4, 0, 2][i]), .55]], { level: .13, end: .24 })),
  whoosh: [
    mix([[W("whooshes/whoosh-medium-hard"), 1, { from: .06 }]], { level: .14 }),
    mix([[W("whooshes/whoosh-medium-medium"), 1, { from: .07 }], [W("whooshes/whoosh-fast-hard"), .4, { at: .06, speed: .8 }]], { level: .14 }),
    mix([[W("whooshes/whoosh-slow-hard"), 1, { from: .2, speed: 1.6 }]], { level: .14 })
  ],
  dive: [mix([[W("whooshes/whoosh-fast-medium"), 1, { speed: .75, from: .03 }], [S("rpg-audio/cloth2"), .35]], { level: .13, end: .34 }), mix([[W("whooshes/whoosh-medium-medium"), 1, { speed: 1.3, from: .08 }], [S("rpg-audio/cloth4"), .35]], { level: .13, end: .34 })],
  jump: each([0, 1, 2], i => mix([[W("swishes-and-zips/swish-soft"), 1, { speed: [1, 1.12, .92][i] }], [W("foley/foley-fabric-touch"), .5], [S(`impact-sounds/footstep_carpet_${nr(i)}`), .5]], { level: .11, end: .22 })),
  land: each([0, 1, 2], i => mix([[softM(i), .9], [S(`impact-sounds/footstep_concrete_${nr(i)}`), .8], [W("foley/foley-fabric-touch"), .3, { speed: .9 }]], { level: .13, end: .22 })),
  rumble: [
    mix([[W("booms-and-bass/bass-rumble-short"), 1], [oga("thunder-1"), .9, { from: .65, to: 1.9, fade: .7 }], [oga("ground_slam-1"), .6], [oga("ground_slam-4"), .35, { at: .16, speed: .7 }]], { level: .19, drive: 1.8, end: 1.25 }),
    mix([[W("booms-and-bass/bass-rumble-short"), 1, { speed: 1.15 }], [oga("thunder-1"), .9, { from: 1.1, to: 2.2, fade: .7, speed: .9 }], [oga("ground_slam-5"), .6, { speed: .8 }]], { level: .19, drive: 1.8, end: 1.2 })
  ],
  tick: [mix([[W("interface/click-clip-firm"), .9], [W("impacts/impact-light-hard"), .8, { speed: 1.3 }]], { level: .11, end: .08 })],
  count: [mix([[W("tones/tone-step-3"), 1], [W("interface/click-clip-firm"), .5]], { level: .13, end: .34 })],
  go: [mix([[W("tones/tone-ding-mid"), 1], [W("tones/tone-step-3"), .7], [W("shimmers/shimmer-short-bright"), .5], [W("booms-and-bass/boom-hit-soft"), .4, { to: .35, fade: .25 }]], { level: .16, end: .6 })],
  warn: [mix([[W("notifications/notification-attention-clear"), 1, { speed: .84 }], [W("impacts/impact-light-firm"), .4]], { level: .12, end: .5 })],
  blip: [mix([[W("pops/pop-medium-out"), 1], [W("interface/click-toggle-soft"), .4]], { level: .11 })],
  chime: [mix([[W("notifications/notification-success-clear"), 1], [W("shimmers/shimmer-short-soft"), .4]], { level: .12, end: .6 })],
  sting: [mix([[W("notifications/notification-success-fanfare"), 1], [W("celebration/celebration-popper"), .3, { hp: 400, to: .3, fade: .2 }], [W("booms-and-bass/boom-hit-soft"), .5, { to: .4, fade: .3 }]], { level: .16, end: .55 })],
  fanfare: [mix([[W("logo-stings/sting-bright-short"), 1], [W("celebration/celebration-applause-small"), .5, { at: .25, to: 2.2, fade: 1 }], [W("celebration/celebration-popper"), .5, { at: .12 }]], { level: .16, end: 2.4 })],
  lose: [mix([[W("notifications/notification-failure-fall"), 1], [W("digital/digital-power-down"), .35, { hp: 120 }]], { level: .13, end: .95 })],

  // ---- Rennen ----
  boost: [
    mix([[T("nitro"), .9, { from: 3.6, to: 4.5, fade: .6, hp: 100 }], [W("whooshes/whoosh-slow-hard"), 1, { from: .24, speed: 1.3 }], [W("impacts/impact-heavy-firm"), .6]], { level: .2, drive: 1.4, end: .9 }),
    mix([[T("nitro"), .9, { from: 1.4, to: 2.3, fade: .6, hp: 100 }], [W("whooshes/whoosh-medium-hard"), 1, { from: .1, speed: .75 }], [W("impacts/impact-heavy-firm"), .6, { speed: .9 }]], { level: .2, drive: 1.4, end: .9 })
  ],
  chirp: [mix([[T("skid"), 1, { from: .15, to: .42, fade: .16, speed: 1.12 }], [punchM(4), .3]], { level: .13 }), mix([[T("skid"), 1, { from: .9, to: 1.18, fade: .16, speed: 1.05 }], [punchM(2), .3]], { level: .13 })],
  spin: [mix([[T("skid"), 1, { from: .3, to: 1.15, fade: .5, speed: .92 }], [W("bounce-spin-zoom/move-spin"), .5, { from: .2, speed: 1.2 }], [punchM(1), .7]], { level: .18, end: .9 })],
  bump: each([0, 1, 3], i => mix([[impact("Tin_medium", i), .8, { speed: .8 }], [impact("Plate_light", i), .7], [punchM(i), .8], [S(`rpg-audio/metalPot${i % 3 + 1}`), .25, { to: .3, fade: .2 }]], { level: .18, drive: 1.6, end: .3 })),
  crash: each([1, 2], i => mix([[oga(`car_crash-${i}`), .9, { to: .9, fade: .5 }], [W("impacts/impact-heavy-hard"), .9], [impact("Plate_heavy", i), .6]], { level: .22, drive: 1.6, end: .85 })),
  susp: each([1, 3], i => mix([[softH(i), 1], [impact("Plate_light", i), .5], [W("mechanical/mechanical-latch-heavy"), .5, { speed: .8 }], [oga("ground_slam-3"), .4]], { level: .16, drive: 1.5, end: .36 })),
  coin: [mix([[W("money/money-coin-drop"), 1, { to: .4, fade: .25 }], [W("tones/tone-ding-high"), .6, { to: .35, fade: .25 }]], { level: .11 }), mix([[W("money/money-coin-stack"), .8, { to: .3, fade: .2 }], [W("tones/tone-ding-high"), .7, { speed: 1.12, to: .35, fade: .25 }]], { level: .11 })],
  box: each([0, 1], i => mix([[impact("Glass_light", i), .8], [W("pops/pop-large-out"), .9], [W("shimmers/shimmer-short-sparkle"), .4]], { level: .15, end: .42 })),
  anvil: [mix([[impact("Metal_heavy", 1), 1], [oga("clang-1"), .7, { speed: .62, to: .9, fade: .6 }], [W("impacts/impact-deep-hard"), .9], [oga("ground_slam-2"), .8]], { level: .25, drive: 1.8, end: 1.2 })],
  zap: [mix([[oga("thunder-1"), .9, { from: .7, to: 1.5, fade: .6, hp: 200, speed: 1.3 }], [oga("electric-1"), .5, { to: .6, fade: .3 }], [W("digital/digital-power-down"), .5, { at: .1 }]], { level: .19, drive: 1.6, end: .9 })],
  armor: [mix([[W("shimmers/shimmer-medium-bright"), .8], [W("notifications/notification-success-flourish"), 1], [impact("Bell_heavy", 0), .4, { speed: 1.3, to: .5, fade: .4 }]], { level: .16, end: .9 })],
  dice: [mix([[S("casino-audio/die-throw-1"), 1]], { level: .15, end: .3 }), mix([[S("casino-audio/die-throw-2"), 1]], { level: .15, end: .45 })],
  squash: [mix([[softH(0), 1], [oga("squish-4"), .5], [W("bounce-spin-zoom/move-bounce"), .4, { to: .35, fade: .25 }], [punchH(2), .7]], { level: .2, drive: 1.6, end: .4 })],
  spring: [mix([[W("bounce-spin-zoom/move-spring"), 1], [oga("drum-2"), .7]], { level: .16, end: .5 })],

  // ---- Schleifen ----
  engineCar: [loop(shaped(engineCycles(24), x => saturate(peakEq(peakEq(hp(x, 50), 260, 5, .8), 1100, 5, .9), 2.6)), .3)],
  engineCarOff: [loop(shaped(engineCycles(24), x => lp(peakEq(saturate(hp(x, 45), 1.1), 170, 4, .8), 750)), .26)],
  engineKart: [loop(shaped(engineCycles(24), x => saturate(peakEq(peakEq(hp(x, 130), 900, 8, .8), 2300, 6, 1), 3.4)), .27)],
  engineKartOff: [loop(shaped(engineCycles(24), x => lp(peakEq(saturate(hp(x, 90), 1.3), 420, 5, .8), 1300)), .24)],
  skid: [loop(shaped(read("stk:skid").slice(0, 48000), x => peakEq(hp(x, 350), 950, 3, .8)), .24)],
  gravel: [loop(gravel(), .22, 22050)],
  wind: [loop(wind(), .22, 16000)],
  crowd: [loop(hp(seam(read(oga("crowd-1")).slice(6 * RATE, 13 * RATE), 1), 120), .16, 16000)]
};

/** Web-Minispiele: Name dort → Klang hier. */
const WEB = ["tick", "go", "shot", "punch", "slap", "smash", "guard", "parry", "shatter", "swing", "fire", "burst", "chime", "lose", "fanfare", "jump", "boost", "blip", "gong", "bump", "ink", "splash"];

// ---- IMA-ADPCM ------------------------------------------------------------------------------------

const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const NEXT = [-1, -1, -1, -1, 2, 4, 6, 8];
const step = (state, code) => {
  const size = STEPS[state.index]; let move = size >> 3;
  if (code & 4) move += size; if (code & 2) move += size >> 1; if (code & 1) move += size >> 2;
  return { value: clamp(state.value + (code & 8 ? -move : move), -32768, 32767), index: clamp(state.index + NEXT[code & 7], 0, 88) };
};
function encode({ x, loop: loops }) {
  const at = i => Math.round(clamp(x[i], -1, 1) * 32767), codes = new Uint8Array(x.length); let state = { value: 0, index: 0 }, noise = 0, power = 0;
  const choose = i => {
    // Zwei Werte vorausschauen: weniger Rauschen an steilen Flanken.
    let best = 0, least = Infinity;
    const size = STEPS[state.index], off = at(i) - state.value, raw = Math.min(7, Math.floor(Math.abs(off) * 4 / size));
    for (let c = Math.max(0, raw - 1); c <= Math.min(7, raw + 2); c++) {
      const code = c | (off < 0 ? 8 : 0), a = step(state, code); let error = (a.value - at(i)) ** 2;
      if (i + 1 < x.length) { const s = STEPS[a.index], o = at(i + 1) - a.value, r = Math.min(7, Math.floor(Math.abs(o) * 4 / s)); error += (step(a, r | (o < 0 ? 8 : 0)).value - at(i + 1)) ** 2; }
      if (error < least) { least = error; best = code; }
    }
    return best;
  };
  // Schleifen beginnen in dem Zustand, in dem sie enden.
  if (loops) for (let i = x.length - 2000; i < x.length; i++) state = step(state, choose(i));
  const start = state;
  for (let i = 0; i < x.length; i++) { codes[i] = choose(i); state = step(state, codes[i]); noise += (state.value - at(i)) ** 2; power += at(i) ** 2; }
  const bytes = Buffer.alloc((x.length + 1) >> 1); for (let i = 0; i < x.length; i++) bytes[i >> 1] |= codes[i] << (i & 1 ? 4 : 0);
  return { bytes, start, snr: 10 * Math.log10(power / Math.max(1, noise)) };
}

function bank(names, most = 9) {
  const heads = [], bodies = [], report = [];
  for (const name of names) for (const [i, clip] of clips[name].slice(0, most).entries()) {
    const { bytes, start, snr } = encode(clip), label = Buffer.from(name), head = Buffer.alloc(1 + label.length + 8);
    head[0] = label.length; label.copy(head, 1); head.writeUInt16LE(clip.rate, 1 + label.length); head.writeUInt32LE(clip.x.length, 3 + label.length);
    head.writeInt16LE(start.value, 7 + label.length); heads.push(head, Buffer.from([start.index])); bodies.push(bytes);
    report.push({ name, i, clip, snr, bytes: bytes.length });
  }
  const top = Buffer.alloc(6); top.write("GSGS"); top.writeUInt16LE(report.length, 4);
  return { data: Buffer.concat([top, ...heads, ...bodies]), report };
}

const unity = bank(Object.keys(clips)), web = bank(WEB, 2);
mkdirSync("src/assets/audio", { recursive: true });
writeFileSync("unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/Klaenge.bytes", unity.data);
writeFileSync("src/assets/audio/klaenge.bin", web.data);
for (const { name, i, clip, snr } of unity.report) {
  const x = clip.x, mid = lp(hp(x, 300), 5000), energy = v => v.reduce((s, a) => s + a * a, 0);
  console.log(`${(name + (clips[name].length > 1 ? i + 1 : "")).padEnd(15)} ${(x.length / clip.rate).toFixed(2)} s  Spitze ${peak(x).toFixed(2)}  Lautheit ${loudness(x).toFixed(3)}  Handyanteil ${(100 * energy(mid) / energy(x)).toFixed(0).padStart(3)} %  Abstand ${snr.toFixed(0)} dB`);
}
console.log(`Unity ${(unity.data.length / 1024).toFixed(0)} KiB (${unity.report.length} Klänge), Web ${(web.data.length / 1024).toFixed(0)} KiB (${web.report.length} Klänge)`);

if (listen) {
  mkdirSync(listen, { recursive: true });
  for (const { name, i, clip } of unity.report) {
    const turns = clip.loop ? 3 : 1, pcm = Buffer.alloc(clip.x.length * turns * 2), head = Buffer.alloc(44);
    for (let k = 0; k < clip.x.length * turns; k++) pcm.writeInt16LE(Math.round(clamp(clip.x[k % clip.x.length], -1, 1) * 32767), k * 2);
    head.write("RIFF"); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
    head.writeUInt32LE(clip.rate, 24); head.writeUInt32LE(clip.rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
    writeFileSync(join(listen, `${name}${i + 1}.wav`), Buffer.concat([head, pcm]));
  }
}

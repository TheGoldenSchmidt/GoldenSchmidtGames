import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/**
 * Dynamic resolution of the Unity page (TemplateData/boot.js) on a virtual clock: a simulated phone
 * with vsync, a fixed CPU time and a GPU time per megapixel share, optionally capped to 30 frames per
 * second like iOS low power mode, optionally with a 120 Hz screen. The engine's main loop runs as in the
 * build: ticks on animation frames, drawing on every second one at 120 Hz.
 */
const SOURCE = "unity/GoldenSchmidtUnity/Assets/WebGLTemplates/GSG/TemplateData/boot.js", SHIPPED = "public/unity/spiele/TemplateData/boot.js";
const code = readFileSync(SOURCE, "utf8");
assert.equal(readFileSync(SHIPPED, "utf8"), code, "Ausgelieferte boot.js entspricht der Vorlage");

async function phone(options: { gpu: number; capped: (t: number) => boolean; stored?: string; hz?: number; every?: number; queue?: boolean; cpu?: (frame: number) => number; search?: string }) {
  let now = 0, frames: ((t: number) => void)[] = [];
  const store = new Map<string, string>(options.stored ? [["gsg-unity-resolution", options.stored]] : []);
  const element = (): any => ({ dataset: {}, style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, querySelector: () => element() });
  const window: any = { devicePixelRatio: 3, WebGL2RenderingContext: class {}, location: { search: options.search ?? "", origin: "" }, addEventListener() {}, setTimeout: () => 0,
    requestAnimationFrame: (f: (t: number) => void) => frames.push(f),
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } };
  window.parent = window;
  let script: any;
  const document = { getElementById: element, createElement: element, addEventListener() {}, visibilityState: "visible", body: { appendChild: (s: any) => { script = s; } } };
  const module = { devicePixelRatio: 0 };
  // Like the engine's loop: every tick counts, every `every`-th one draws (`MainLoop_runner` is the build's name for it).
  let free = 0, draws = 0, count = 0; const tickAt = (t: number) => options.capped(t) ? 1000 / 30 : 1000 / (options.hz ?? 60), every = options.every ?? (options.hz ?? 60) / 60;
  window.createUnityInstance = async (_canvas: unknown, config: any) => {
    function MainLoop_runner() {
      if (++count % every === 0) {
        config.preMainLoop(); draws++;
        // A frame waits (to the next refresh) until the graphics chip has finished the one before.
        const tick = tickAt(now);
        // With `queue` one more may be in flight, as on real phones: a chip slightly too slow then misses single refreshes.
        const spare = options.queue ? tick : 0;
        if (free > now + spare) now = Math.ceil((free - spare) / tick - 1e-6) * tick;
        const work = options.gpu * window.gsgResolution.ratio ** 2;
        free = options.queue ? Math.max(free, now) + work : now + work;
        // Time the processor needs regardless of the resolution: the next refreshes pass meanwhile.
        const cpu = options.cpu?.(draws) ?? 0;
        if (cpu > tick) now += Math.floor(cpu / tick) * tick;
      }
      window.requestAnimationFrame(MainLoop_runner);
    }
    window.gsgResolution = { ratio: config.devicePixelRatio };
    window.requestAnimationFrame(MainLoop_runner);
    return { Module: module };
  };
  vm.runInNewContext(code, { window, document, console, performance: { now: () => now }, requestAnimationFrame: (f: (t: number) => void) => window.requestAnimationFrame(f), setTimeout: () => 0, clearTimeout() {} });
  script.onload(); await new Promise(done => setImmediate(done));
  const seen: number[] = [];
  return {
    store, seen, fps(ms: number) { const from = draws; this.run(ms); return (draws - from) / ms * 1000; }, ratio: () => window.gsgResolution.ratio as number,
    run(ms: number) {
      const end = now + ms;
      while (now < end) {
        const tick = tickAt(now);
        now = (Math.floor(now / tick + 1e-6) + 1) * tick;
        const due = frames, at = now; frames = []; for (const f of due) f(at);
        if (seen.at(-1) !== window.gsgResolution.ratio) seen.push(window.gsgResolution.ratio);
      }
    }
  };
}

// Schnelles Handy: höchste Stufe, aber nie über ×1,5 (Wärme), auch mit gemerkter ×2 von früher. Langsame Grafik: Stufe, die 60 Bilder/s hält.
const fast = await phone({ gpu: 2, capped: () => false }); fast.run(60000);
assert.deepEqual(fast.seen, [1.5]);
const before = await phone({ gpu: 2, capped: () => false, stored: "2" }); before.run(30000);
assert.deepEqual(before.seen, [1.5]);
const slow = await phone({ gpu: 9, capped: () => false }); slow.run(120000);
assert.equal(slow.ratio(), 1.25);

// Stromsparmodus (30 Bilder/s vom System): ×1 bringt nichts, also zurück auf ×1,5 und dort bleiben; danach wieder die höchste Stufe.
const saver = await phone({ gpu: 2, capped: t => t < 120000 }); saver.run(118000);
assert.deepEqual(saver.seen, [1.5, 1.25, 1, 1.5], "Ein Versuch, danach ruhig");
assert.equal(saver.store.get("gsg-unity-resolution"), "1.5");
saver.run(40000); assert.equal(saver.ratio(), 1.5, "Ohne Stromsparmodus weiter ×1,5");
const kept = await phone({ gpu: 2, capped: () => true, stored: "1" }); kept.run(30000);
assert.deepEqual(kept.seen, [1, 1.5], "Gemerkte Stufe ×1 löst sich ebenso");

// Wirklich zu langsame Grafik (30 Bilder/s erst bei ×1): genau ein Versuch, dann wieder die schnellste Stufe.
const weak = await phone({ gpu: 25, capped: () => false }); weak.run(180000);
assert.equal(weak.ratio(), 1); assert.equal(weak.seen.filter((v, i) => i > 0 && v > weak.seen[i - 1]).length, 1);
// Ruckeln, das der Median nicht sieht: 20 ms je Bild lassen jede vierte bis fünfte Aktualisierung aus. Eine Stufe tiefer läuft es rund und bleibt dort.
const judder = await phone({ gpu: 9.5, queue: true, capped: () => false }); const roughFps = judder.fps(4000); judder.run(120000);
assert.ok(roughFps < 50, `Ausgangslage ruckelt (${roughFps})`); assert.equal(judder.ratio(), 1.25); assert.ok(judder.fps(5000) > 59, "Danach flüssig");
assert.ok(judder.seen.length <= 6, "Kein ständiges Umschalten");
// Bremst der Prozessor, hilft keine Stufe: ein Versuch, dann wieder das scharfe Bild (höchstens alle zwei Minuten erneut).
const processor = await phone({ gpu: 2, queue: true, cpu: frame => frame % 3 ? 0 : 20, capped: () => false }); processor.run(110000);
assert.deepEqual(processor.seen, [1.5, 1.25, 1.5], "Prozessorlast kostet keine Schärfe");
// Einzelne Hänger (Laden, Effekte) sind kein Ruckeln.
const hitches = await phone({ gpu: 2, queue: true, cpu: frame => frame % 60 ? 0 : 90, capped: () => false }); hitches.run(60000);
assert.deepEqual(hitches.seen, [1.5]);
// Gewollt gebremste Engine (Laden, Leerlauf: ein Bild alle vier Takte) ist keine langsame Grafik.
const idle = await phone({ gpu: 2, every: 4, capped: () => false }); idle.run(30000);
assert.deepEqual(idle.seen, [1.5]);
// 120-Hz-Bildschirm: Die Seite bekommt weiter kurze Bildabstände, gemessen wird deshalb, was die Engine zeichnet.
const fast120 = await phone({ gpu: 2, hz: 120, capped: () => false }); fast120.run(20000);
assert.deepEqual(fast120.seen, [1.5]); assert.ok(Math.abs(fast120.fps(5000) - 60) < 1, "120 Hz: flüssig bleibt scharf");
const slow120 = await phone({ gpu: 9, hz: 120, capped: () => false }); slow120.run(120000);
assert.ok(slow120.ratio() < 1.5, "120 Hz: zu langsame Grafik senkt die Auflösung");
assert.ok(slow120.fps(5000) > 42, "120 Hz: danach wieder flüssig");
// „Energie sparen“ der App: höchstens ×1,25 bei gewollten 30 Bildern/s; eine langsame Grafik geht trotzdem noch tiefer.
const thrifty = await phone({ gpu: 2, every: 2, capped: () => false, search: "?spiel=sumo&sparen=1", stored: "1.5" }); thrifty.run(60000);
assert.deepEqual(thrifty.seen, [1.25]); assert.ok(Math.abs(thrifty.fps(5000) - 30) < 1);
const thriftySlow = await phone({ gpu: 32, every: 2, capped: () => false, search: "?spiel=online&sparen=1" }); thriftySlow.run(60000);
assert.equal(thriftySlow.ratio(), 1);
console.log("Unity-Auflösung erfolgreich: höchstens ×1,5, passende Stufe bei langsamer Grafik, ×1,5 im Stromsparmodus, nur ein Versuch auf schwachen Handys, Ruckeln trotz gutem Median erkannt, auf 120 Hz nach den gezeichneten Bildern gemessen.");

// Läuft hier mit: Bildtakt der Web-Ansichten und Werte der C#-Ports gegen shared/.
await import("./paced-frames-test");
await import("./unity-port-constants-test");

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/**
 * Dynamic resolution of the Unity page (TemplateData/boot.js) on a virtual clock: a simulated phone
 * with vsync, a fixed CPU time and a GPU time per megapixel share, optionally capped to 30 frames per
 * second like iOS low power mode.
 */
const SOURCE = "unity/GoldenSchmidtUnity/Assets/WebGLTemplates/GSG/TemplateData/boot.js", SHIPPED = "public/unity/spiele/TemplateData/boot.js";
const code = readFileSync(SOURCE, "utf8");
assert.equal(readFileSync(SHIPPED, "utf8"), code, "Ausgelieferte boot.js entspricht der Vorlage");

async function phone(options: { gpu: number; capped: (t: number) => boolean; stored?: string }) {
  let now = 0, frames: ((t: number) => void)[] = [];
  const store = new Map<string, string>(options.stored ? [["gsg-unity-resolution", options.stored]] : []);
  const element = (): any => ({ dataset: {}, style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, querySelector: () => element() });
  const window: any = { devicePixelRatio: 3, WebGL2RenderingContext: class {}, location: { search: "", origin: "" }, addEventListener() {}, setTimeout: () => 0,
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } };
  window.parent = window;
  let script: any;
  const document = { getElementById: element, createElement: element, addEventListener() {}, visibilityState: "visible", body: { appendChild: (s: any) => { script = s; } } };
  const module = { devicePixelRatio: 0 };
  window.createUnityInstance = async () => ({ Module: module });
  vm.runInNewContext(code, { window, document, console, performance: { now: () => now }, requestAnimationFrame: (f: (t: number) => void) => frames.push(f), setTimeout: () => 0, clearTimeout() {} });
  script.onload(); await new Promise(done => setImmediate(done));
  const seen: number[] = [];
  return {
    store, seen, ratio: () => window.gsgResolution.ratio as number,
    run(ms: number) {
      const end = now + ms;
      while (now < end) {
        const work = options.gpu * window.gsgResolution.ratio ** 2, tick = options.capped(now) ? 1000 / 30 : 1000 / 60;
        now += Math.max(1, Math.ceil(work / tick)) * tick;
        const due = frames; frames = []; for (const f of due) f(now);
        if (seen.at(-1) !== window.gsgResolution.ratio) seen.push(window.gsgResolution.ratio);
      }
    }
  };
}

// Schnelles Handy: bleibt scharf. Langsame Grafik: Stufe, die 60 Bilder/s hält.
const fast = await phone({ gpu: 2, capped: () => false }); fast.run(60000);
assert.deepEqual(fast.seen, [2]);
const slow = await phone({ gpu: 6.5, capped: () => false }); slow.run(120000);
assert.equal(slow.ratio(), 1.5);

// Stromsparmodus (30 Bilder/s vom System): ×1 bringt nichts, also zurück auf ×1,5 und dort bleiben; danach wieder volle Schärfe.
const saver = await phone({ gpu: 2, capped: t => t < 120000 }); saver.run(118000);
assert.deepEqual(saver.seen, [2, 1.75, 1.5, 1.25, 1, 1.5], "Ein Versuch, danach ruhig");
assert.equal(saver.store.get("gsg-unity-resolution"), "1.5");
saver.run(40000); assert.equal(saver.ratio(), 2, "Ohne Stromsparmodus wieder ×2");
const kept = await phone({ gpu: 2, capped: () => true, stored: "1" }); kept.run(30000);
assert.deepEqual(kept.seen, [1, 1.5], "Gemerkte Stufe ×1 löst sich ebenso");

// Wirklich zu langsame Grafik (30 Bilder/s erst bei ×1): genau ein Versuch, dann wieder die schnellste Stufe.
const weak = await phone({ gpu: 25, capped: () => false }); weak.run(180000);
assert.equal(weak.ratio(), 1); assert.equal(weak.seen.filter((v, i) => i > 0 && v > weak.seen[i - 1]).length, 1);
console.log("Unity-Auflösung erfolgreich: scharf auf schnellen Handys, passende Stufe bei langsamer Grafik, ×1,5 im Stromsparmodus, Rückkehr zu ×2 und nur ein Versuch auf schwachen Handys.");

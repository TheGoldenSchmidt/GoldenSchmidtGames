/**
 * Contact sheets of the combat pilot clips for visual review (docs/minigames/kampfanimationen-pilot.md).
 * Renders the clips on the gallery figures in a local Vite page with headless Chromium and writes one
 * PNG per figure and clip: a row per view (and per comparison with the existing clip), a cell per frame.
 *
 *   node scripts/assets/render-combat-sheets.mjs --stage=2 --clips=getUp,roll --figures=rig_malik,rig_max
 *
 * --stage=1…9         pilot stage (default 1)
 * --clips=a,b|all     clip ids of the stage (default all)
 * --figures=a,b       figure ids (default rig_malik,rig_max); Kit and Max skeleton both covered
 * --views=side,front  side, mirror, angle, front (default side; side is the game's view)
 * --frames=marks      frame 0, every marker and the last frame (default); a number for evenly spaced
 *                     frames; all for every frame at 30 fps
 * --mili              The Hot Mili's own clips (combatPilotMili.json), figure lab_mili
 * --codex             pilot and alternative on one clock, with the same camera and markers of the alternative
 * --old               add a row with the existing clip (from stage 4 on: the clip of the older stage it replaces) at the same phase
 * --size=200 --cols=12 cell size in px and cells per line
 * --out=DIR           output folder (default: <system temp>/gsg-combat-sheets)
 *
 * Needs the Chromium of Playwright (PLAYWRIGHT_CHROMIUM_PATH if it is not the bundled one); no app build.
 */
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, "../..");
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? "true"]; }));
const stage = Number(args.stage ?? 1);
if (![1, 2, 3, 4, 5, 6, 7, 8, 9].includes(stage)) throw new Error("--stage=1 bis 9");
const catalogueOf = suffix => JSON.parse(readFileSync(join(repo, "src/figures", `combatPilot${stage === 1 ? "" : stage}${suffix}.json`), "utf8"));
const pilot = args.mili ? JSON.parse(readFileSync(join(repo, "src/figures/combatPilotMili.json"), "utf8")) : catalogueOf(""), catalogue = args.codex ? catalogueOf("Codex") : pilot;
const FPS = catalogue.fps;
const ids = !args.clips || args.clips === "all" ? catalogue.clips.map(c => c.id) : args.clips.split(",");
const figures = (args.figures ?? (args.mili ? "lab_mili" : "rig_malik,rig_max")).split(","), views = (args.views ?? "side").split(",");
const size = Number(args.size ?? 200), cols = Number(args.cols ?? 12), out = resolve(args.out ?? join(tmpdir(), "gsg-combat-sheets"));
for (const v of views) if (!["side", "mirror", "angle", "front"].includes(v)) throw new Error(`Unbekannte Ansicht ${v}`);

/** Frames to show and their labels: frame, ms and the markers that fall on it. */
function frames(entry) {
  const last = Math.round(entry.ms / 1000 * FPS), at = new Map();
  const add = (frame, name) => { const f = Math.max(0, Math.min(last, frame)); at.set(f, [...(at.get(f) ?? []), ...(name ? [name] : [])]); };
  const mode = args.frames ?? "marks";
  if (mode === "all") for (let f = 0; f <= last; f++) add(f);
  else if (mode !== "marks") { const n = Math.max(2, Number(mode)); for (let i = 0; i < n; i++) add(Math.round(i * last / (n - 1))); }
  else { add(0); add(last); }
  for (const [name, value] of Object.entries(entry.markers ?? {})) for (const m of [value].flat()) add(Math.round(m.ms / 1000 * FPS), name);
  if (entry.chain) { add(Math.round(entry.chain.in.ms / 1000 * FPS), "chain.in"); add(Math.round(entry.chain.out.ms / 1000 * FPS), "chain.out"); }
  if (args.codex && mode === "marks") {
    // Include the in-betweens that show the drive into the strike or the different falls.
    const impact = entry.markers.contact?.[0]?.ms;
    if (impact) for (const before of [2, 1]) add(Math.round(impact / 1000 * FPS) - before, "Antrieb");
    else if (entry.markers.ground || entry.markers.footUp || entry.start === "DOWN") for (let i = 2; i < last; i += 3) add(i, "Zwischenbild");
  }
  const list = [...at].sort((a, b) => a[0] - b[0]).filter(([f, names]) => mode !== "marks" || names.length || f === 0 || f === last);
  return { times: list.map(([f]) => f / FPS), labels: list.map(([f, names]) => [`Bild ${f}`, `${Math.round(f / FPS * 1000)} ms`, ...new Set(names)].join(", ")) };
}

const server = await createServer({
  configFile: false, root: join(here, "combat-sheets"), publicDir: join(repo, "public"), logLevel: "warn",
  server: { port: 5199, host: "127.0.0.1", fs: { allow: [repo] } }, optimizeDeps: { noDiscovery: true, include: [] }
});
await server.listen();
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}) });
try {
  const page = await browser.newPage();
  page.on("console", m => { if (m.type() === "error") console.error("Seite:", m.text()); });
  page.on("pageerror", e => console.error("Seite:", e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector("body[data-ready]", { state: "attached" });
  await page.evaluate(f => window.sheets.ready(f), figures);
  for (const figure of figures) for (const id of ids) {
    const entry = catalogue.clips.find(c => c.id === id);
    if (!entry) throw new Error(`${id} ist kein Clip der Stufe ${stage}`);
    const rows = views.flatMap(view => [
      ...(args.codex ? [
        { label: `${figure} · ${entry.name} (${id}) · Pilot · ${pilot.clips.find(e => e.id === id).ms} ms · ${view}`, tier: stage, clip: id, view },
        { label: `Codex · ${entry.ms} ms · ${view} · gleicher Start`, tier: stage, clip: id, view, codex: true }
      ] : [{ label: `${entry.name} (${id}), neu, ${view}`, tier: stage, clip: id, view }]),
      ...(args.old && entry.old ? [{ label: `bisher ${entry.old}, gleiche Phase, ${view}`, tier: entry.oldStage ?? 0, clip: entry.old, view, phase: true }] : [])
    ]);
    const { times, labels } = frames(entry);
    const url = await page.evaluate(s => window.sheets.sheet(s), { figure, rows, times, labels, duration: entry.ms / 1000, size, cols });
    const file = join(out, `stufe${stage}`, figure, `${id}.png`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    console.log(file);
  }
} finally {
  await browser.close();
  await server.close();
}

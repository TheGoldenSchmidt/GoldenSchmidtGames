/**
 * Renders the pictures of the minigame Doppelgänger into src/assets/doppelgaenger/: figuren.webp from the approved
 * model of TheGoldenSchmidt (eight directions, standing, walking, striking and falling) and markt.webp with the
 * stalls, modelled in doppelgaenger-sprites/sheet.ts, and vorschau.webp for the game's tile. Layout: src/matches/games/doppelSheet.ts.
 *
 *   node scripts/assets/render-doppelgaenger-sprites.mjs [output folder]
 *
 * Needs the Chromium of Playwright (PLAYWRIGHT_CHROMIUM_PATH if it is not the bundled one); no app build.
 */
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, "../..");
const out = resolve(process.argv[2] ?? join(repo, "src/assets/doppelgaenger"));
const server = await createServer({
  configFile: false, root: join(here, "doppelgaenger-sprites"), publicDir: join(repo, "public"), logLevel: "warn",
  server: { port: 5198, host: "127.0.0.1", fs: { allow: [repo] } }, optimizeDeps: { noDiscovery: true, include: [] }
});
await server.listen();
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}) });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.on("pageerror", e => console.error("Seite:", e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector("body[data-ready]", { state: "attached" });
  mkdirSync(out, { recursive: true });
  const sheets = [];
  for (const [name, draw] of [["figuren.webp", "figures"], ["markt.webp", "market"], ["vorschau.webp", "preview"]]) {
    const url = await page.evaluate(([d, done]) => window[d](...done), [draw, draw === "preview" ? sheets : []]), bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    sheets.push(url); writeFileSync(join(out, name), bytes);
    console.log(`${join(out, name)}: ${Math.round(bytes.length / 1024)} KiB`);
  }
} finally {
  await browser.close();
  await server.close();
}

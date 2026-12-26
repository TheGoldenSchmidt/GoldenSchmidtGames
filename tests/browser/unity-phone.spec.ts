import { expect, test, type Page } from "@playwright/test";

// What a phone does around the Unity build: app switch, silent pocket, notch and home indicator.
test.beforeEach(({}, info) => { test.skip(info.project.name !== "phone", "Nur Smartphone"); test.setTimeout(180000); });

const BUILD = "/unity/spiele/index.html?spiel=";
type Build = { gsgUnity?: { Module: { pauseMainLoop(): void; resumeMainLoop(): void } }; contexts: AudioContext[] };

/** The browser stops drawing a hidden page: events of leaving and coming back reach the engine without a frame in between. */
const away = (page: Page, hidden: boolean) => page.evaluate(hidden => {
  const engine = (window as unknown as Build).gsgUnity!.Module;
  if (!hidden) engine.resumeMainLoop();
  Object.defineProperty(document, "visibilityState", { value: hidden ? "hidden" : "visible", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
  if (hidden) engine.pauseMainLoop();
}, hidden);
const audio = (page: Page) => page.evaluate(() => (window as unknown as Build).contexts.map(context => context.state).join());
/** Whether the match clock runs: the time bar at the very top, a moment apart (scenery also moves while paused). */
async function moves(page: Page) {
  const clip = { x: 200, y: 4, width: 190, height: 5 }, first = await page.screenshot({ clip });
  await page.waitForTimeout(2000);
  return !first.equals(await page.screenshot({ clip }));
}

test("App-Wechsel im laufenden Spiel: Pause statt Weiterlaufen, Ton schläft, danach reagiert die Bedienung", async ({ page }, info) => {
  await page.addInitScript(() => {
    const Native = window.AudioContext, contexts: AudioContext[] = []; (window as unknown as Build).contexts = contexts;
    window.AudioContext = class extends Native { constructor(options?: AudioContextOptions) { super(options); contexts.push(this); } };
  });
  await page.goto(`${BUILD}sumo`);
  await page.waitForFunction(() => (window as unknown as Build).gsgUnity, null, { timeout: 150000 });
  await page.waitForTimeout(2500);
  await page.touchscreen.tap(195, 540); // „Los geht's“
  await page.waitForTimeout(6000);
  expect(await moves(page)).toBe(true);
  await expect.poll(() => audio(page)).toBe("running");
  await away(page, true);
  await expect.poll(() => audio(page)).toBe("suspended");
  await away(page, false);
  await expect.poll(() => audio(page)).toBe("running");
  await page.waitForTimeout(2000);
  await page.screenshot({ path: info.outputPath("pause.png") });
  expect(await moves(page), "Pausentafel, das Spiel steht").toBe(false);
  await page.touchscreen.tap(195, 406); // „Weiter“
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath("weiter.png") });
  expect(await moves(page), "Nach „Weiter“ läuft es").toBe(true);
});

test("Notch und Home-Leiste: Das Unity-Bild endet davor, auch im gedrehten Rahmen", async ({ page }, info) => {
  const cdp = await page.context().newCDPSession(page), box = async (selector: string) => {
    const b = (await page.locator(selector).boundingBox())!;
    return [b.x, b.y, b.x + b.width, b.y + b.height].map(Math.round);
  };
  const insets = (top: number, right: number, bottom: number, left: number) => cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets: { top, right, bottom, left } } as never);
  await page.goto("/");
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^GoldenSchmidts Tricky Tracks/ }).first().tap();
  const frame = ".unity-game__frame", exit = ".unity-game__exit";
  await expect(page.locator(frame)).toBeVisible();
  expect(await box(frame), "Ohne Aussparung das ganze Bild").toEqual([0, 0, 390, 844]);
  // Hochkant gehalten, Bild um 90° gedreht: Statusleiste links im Bild, Home-Leiste rechts.
  await insets(59, 0, 34, 0);
  expect(await box(frame)).toEqual([0, 49, 390, 820]);
  const [, , , bottom] = await box(exit); expect(bottom).toBeLessThanOrEqual(844 - 34);
  await page.waitForTimeout(9000);
  await page.screenshot({ path: info.outputPath("hochkant.png") });
  // Handy gedreht.
  await page.setViewportSize({ width: 844, height: 390 });
  await insets(0, 59, 21, 59);
  expect(await box(frame)).toEqual([49, 0, 795, 379]);
  const [, , right] = await box(exit); expect(right).toBeLessThanOrEqual(844 - 59);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: info.outputPath("quer.png") });
  // Dasselbe für den Rahmen eines Raum-Minispiels (hochkant, quer, gedreht).
  const room = (landscape: boolean) => page.evaluate(landscape => {
    document.querySelector(".probe")?.remove();
    document.body.insertAdjacentHTML("beforeend", `<div class="unity-match probe${landscape ? " is-landscape" : ""}"><iframe></iframe></div>`);
  }, landscape);
  await room(true); expect(await box(".probe iframe")).toEqual([49, 0, 795, 379]);
  await page.setViewportSize({ width: 390, height: 844 }); await insets(59, 0, 34, 0);
  await room(true); expect(await box(".probe iframe")).toEqual([0, 49, 390, 820]);
  await room(false); expect(await box(".probe iframe")).toEqual([0, 49, 390, 820]);
});

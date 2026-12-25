import { test, expect } from "@playwright/test";
import { RELEASED_UNITY_GAMES, UNITY_GAMES, isReleasedUnityGame } from "../../src/unityGames";
import { loginTestOwner } from "./account-session";

// One shared WebGL build in the app's own frame (?spiel= picks the game): test area for admins and developers, released games for everyone.
test("Unity-Testbereich: ohne Entwicklerkonto keine Unity-Testeinträge", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  await page.goto("/");
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await expect(page.getByRole("button", { name: /^Inselparty/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Unity-Minispiele/ })).toHaveCount(0);
});

test("Rennspiele: ohne Konto sichtbar, Regeln lesbar, ohne Internet gesperrt", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  await page.goto("/");
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await expect(page.getByRole("heading", { name: "Rennspiele" })).toBeVisible();
  for (const game of RELEASED_UNITY_GAMES) {
    await expect(page.getByRole("button", { name: `${game.name} ${game.note}` })).toBeEnabled();
    await page.getByRole("button", { name: `Regeln für ${game.name}` }).tap();
    await expect(page.getByRole("dialog", { name: game.name })).toContainText("Zufallsstrecke");
    await page.getByRole("dialog", { name: game.name }).getByRole("button", { name: "Schließen" }).tap();
  }
  await page.screenshot({ path: info.outputPath("rennspiele.png"), fullPage: true });
  await page.context().setOffline(true);
  for (const game of RELEASED_UNITY_GAMES) await expect(page.getByRole("button", { name: `${game.name} ${game.note}` })).toBeDisabled();
  await expect(page.getByText("Die Rennspiele brauchen eine Internetverbindung.")).toBeVisible();
});

for (const game of UNITY_GAMES) test(`Unity ${game.name}: Eintrag, Start im App-Rahmen unter der CSP, Rückkehr`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/CSP-VERSTOSS|\[GSG\] Unbekanntes Spiel/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e => console.log(`CSP-VERSTOSS ${e.violatedDirective} ${e.blockedURI}`)));
  // Released games start without an account, test entries only for developers and admins.
  const released = isReleasedUnityGame(game.id);
  if (!released) await loginTestOwner(page.request);
  await page.goto("/");
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  if (!released) await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  // Name plus the start of the description: "Tower Tumble" must not also match "Tower Tumble – Survival".
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const entry = page.getByRole("button", { name: new RegExp(`^${escape(game.name)} ${escape((released ? game.note : game.text).split(" ")[0])}`) });
  await expect(entry).toBeVisible();
  await entry.tap();
  const frame = page.locator("iframe.unity-game__frame");
  await expect(frame).toHaveAttribute("src", new RegExp(`^/unity/spiele/index\\.html\\?spiel=${game.id}(&|$)`));
  const unity = page.frameLocator("iframe.unity-game__frame");
  await expect(unity.getByText(/Unity wird geladen/)).toBeAttached();
  const handle = await frame.elementHandle();
  const content = await handle!.contentFrame();
  await content!.waitForFunction(() => (window as unknown as { gsgUnity?: unknown }).gsgUnity, null, { timeout: 150000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: info.outputPath(`${game.id}.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("button", { name: `${game.name} verlassen` }).tap();
  await expect(entry).toBeVisible();
  expect(errors).toEqual([]);
});

// Most figures are not in the build: Unity loads the app's own file (public/models/lab) when one plays (LabFigures.cs).
for (const figure of [{ id: "lab_mili", file: "mili", motion: /→ 1\.6 m, \d+ Clips/ }, { id: "lab_lil_forge", file: "lil_forge", motion: /→ 1\.6 m, Zustände von rig_max/ }]) test(`Unity zeigt ${figure.id}: lädt die Datei der App unter der CSP`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/CSP-VERSTOSS/.test(m.text()) || (/\[GSG\] lab_/.test(m.text()) && !/geladen/.test(m.text()))) errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e => console.log(`CSP-VERSTOSS ${e.violatedDirective} ${e.blockedURI}`)));
  const loaded = page.waitForEvent("console", { predicate: m => new RegExp(`\\[GSG\\] ${figure.id}: geladen`).test(m.text()), timeout: 150000 });
  const file = page.waitForResponse(r => r.url().endsWith(`/models/lab/${figure.file}.glb`), { timeout: 150000 });
  await page.goto(`/unity/spiele/index.html?spiel=sumo&figur=${figure.id}`);
  expect((await file).status()).toBe(200);
  expect((await loaded).text()).toMatch(figure.motion);
  // Start the round (Unity UI: "Los geht's" sits at the bottom of the intro card) so the screenshot shows the figure.
  await page.touchscreen.tap(195, 540);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: info.outputPath(`${figure.id}.png`) });
  expect(errors).toEqual([]);
});

// Dynamic resolution starts at the step this phone settled on last time; a lost WebGL context offers a reload.
test.describe("Unity-Build auf einem Handy mit doppelter Pixeldichte", () => {
  test.use({ deviceScaleFactor: 2 });
  test("startet mit der gemerkten Auflösungsstufe und bietet nach Grafikverlust Neu laden an", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "Nur Smartphone");
    test.setTimeout(240000);
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { try { if (!localStorage.getItem("gsg-unity-resolution")) localStorage.setItem("gsg-unity-resolution", "1.25"); } catch { /* ignore */ } });
    await page.goto("/unity/spiele/index.html?spiel=sumo");
    await page.waitForFunction(() => (window as unknown as { gsgUnity?: unknown }).gsgUnity, null, { timeout: 150000 });
    const resolution = () => page.evaluate(() => (window as unknown as { gsgResolution: { ratio: number; levels: number[] } }).gsgResolution);
    expect((await resolution()).levels).toEqual([1.5, 1.25, 1]);
    expect((await resolution()).ratio).toBe(1.25);
    await page.evaluate(() => (document.getElementById("unity-canvas") as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
    await expect(page.getByText("Grafik unterbrochen")).toBeVisible();
    const retry = page.getByRole("button", { name: "Neu laden" });
    await expect(retry).toBeVisible();
    const box = (await retry.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: info.outputPath("unity-context-lost.png") });
    await retry.tap();
    await page.waitForFunction(() => (window as unknown as { gsgUnity?: unknown }).gsgUnity, null, { timeout: 150000 });
    await expect(page.getByText("Grafik unterbrochen")).toBeHidden();
    expect(errors).toEqual([]);
  });
});

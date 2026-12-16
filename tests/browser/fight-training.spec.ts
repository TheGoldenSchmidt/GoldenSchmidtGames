import { test, expect, type Page } from "@playwright/test";
import { loginTestOwner } from "./account-session";

const stage = (page: Page) => page.locator(".fight-training-stage");
const time = async (page: Page) => Number(await stage(page).getAttribute("data-time"));
async function openMenu(page: Page) {
  const menu = page.locator(".match-menu");
  if (await menu.getAttribute("open") === null) await menu.locator("summary").tap();
  return page.locator(".fight-training-menu");
}

test("Kampftraining im Web: Trainingspartner, Trefferbild, Werte, Pause, Einzelschritt und Zurücksetzen in beiden Kampfspielen", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  // Works without a connection: everything runs on this device.
  await page.context().setOffline(true);
  await page.getByRole("radio", { name: /^Web/ }).check();
  await page.getByRole("radio", { name: "Blockt hoch" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--schulterkampfvoll")).toBeVisible();
  await expect.poll(() => time(page)).toBeGreaterThan(500);
  await expect(stage(page)).toHaveAttribute("data-mode", "blocken");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300); await page.screenshot({ path: info.outputPath("schulterkampf-training.png") });

  // The partner attacks: the rules judge contacts, the overlay shows the last one.
  const menu = await openMenu(page);
  await menu.getByRole("button", { name: "Greift an" }).tap();
  await expect(stage(page)).toHaveAttribute("data-mode", "angreifen");
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 15000 });
  await page.screenshot({ path: info.outputPath("schulterkampf-treffer.png") });
  // Values: own damage straight to 150 %.
  await (await openMenu(page)).getByRole("button", { name: "150" }).first().tap();
  await expect(page.locator(".match-hud__info [role=status]")).toContainText("150 %");
  // Pause holds the time, a single step adds exactly one step of 50 ms.
  await (await openMenu(page)).getByRole("button", { name: "Pause" }).tap();
  await expect(stage(page)).toHaveAttribute("data-paused", "true");
  const paused = await time(page); await page.waitForTimeout(300);
  expect(await time(page)).toBe(paused);
  await (await openMenu(page)).getByRole("button", { name: "Einzelschritt" }).tap();
  await expect.poll(() => time(page)).toBe(paused + 50);
  // Reset: a fresh match that runs again.
  await (await openMenu(page)).getByRole("button", { name: "Zurücksetzen" }).tap();
  await expect(stage(page)).toHaveAttribute("data-paused", "false");
  await expect.poll(() => time(page)).toBeLessThan(paused);
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();

  // Golden Kombat with chosen factions, straight into the fight.
  await page.getByRole("radio", { name: "Golden Kombat" }).check();
  await page.getByRole("combobox", { name: "Deine Fraktion" }).selectOption("schatten");
  await page.getByRole("radio", { name: "Greift an" }).check();
  await expect(page.getByRole("radio", { name: /^Web/ })).toBeChecked();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--goldenkombat")).toBeVisible();
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 15000 });
  await page.getByRole("button", { name: "Schlag" }).tap();
  await page.waitForTimeout(200); await page.screenshot({ path: info.outputPath("golden-kombat-training.png") });
  await (await openMenu(page)).getByRole("button", { name: "Trefferbild aus" }).tap();
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();
  await page.getByRole("button", { name: "Zurück" }).first().tap();
  await expect(page.getByRole("button", { name: /Kampftraining/ })).toBeVisible();
  expect(errors).toEqual([]);
});

/** The persistent Unity frame of the training view has loaded its build. */
async function unityLoaded(page: Page) {
  await expect.poll(() => page.frames().some(f => f.url().includes("spiel=online")), { timeout: 30000 }).toBe(true);
  const frame = page.frames().find(f => f.url().includes("spiel=online"))!;
  await frame.waitForFunction(() => (window as unknown as { gsgUnity?: unknown }).gsgUnity, null, { timeout: 150000 });
}

// Unity draws the training like a room's Unity rendering: figures and animations from the build, the rules and the
// partner stay in TypeScript on this device; Unity's own HUD steers, the data panel lies above it.
test("Kampftraining mit Unity-Darstellung: Figuren wählen, Unity-HUD steuert, Trefferdaten, Wechsel zu Web und zurück", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(300000);
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  await expect(page.getByRole("radio", { name: /^Unity/ })).toBeChecked();
  await page.getByRole("combobox", { name: "Deine Figur" }).selectOption("rig_max");
  await page.getByRole("combobox", { name: "Figur des Partners" }).selectOption("rig_sonnenschmied");
  await page.getByRole("radio", { name: "Greift an" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(stage(page)).toHaveAttribute("data-renderer", "unity");
  await unityLoaded(page);
  await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
  await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
  await expect(page.locator(".unity-match")).toHaveClass(/is-landscape/);
  // The data panel comes from the rules; the partner's attacks are judged there.
  await expect(page.getByLabel("Trefferdaten")).toContainText("Schritt");
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 20000 });
  // Unity's attack button (big one in the corner of the landscape frame) reaches the training's rules.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchEnd", points: [number, number][]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
  const attack: [number, number] = [390 - 339, 792];
  await expect.poll(async () => {
    await touch("touchStart", [attack]); await page.waitForTimeout(80); await touch("touchEnd", []);
    return stage(page).getAttribute("data-last");
  }, { timeout: 20000, intervals: [250] }).toMatch(/^du:/);
  await page.screenshot({ path: info.outputPath("schulterkampf-unity-training.png") });
  // Web with the hit overlay and back to Unity: the frame stays loaded.
  await (await openMenu(page)).getByRole("button", { name: "Web + Trefferbild" }).tap();
  await expect(stage(page)).toHaveAttribute("data-renderer", "web");
  await expect(page.locator(".match-game")).not.toHaveClass(/is-unity/);
  await (await openMenu(page)).getByRole("button", { name: "Unity", exact: true }).tap();
  await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 60000 });
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();

  // Golden Kombat in Unity: straight into the fight with the chosen factions.
  await page.getByRole("radio", { name: "Golden Kombat" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--goldenkombat")).toHaveClass(/is-unity-hud/, { timeout: 60000 });
  await expect(page.getByLabel("Trefferdaten")).toContainText("Schritt");
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 20000 });
  await page.waitForTimeout(500); await page.screenshot({ path: info.outputPath("golden-kombat-unity-training.png") });
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();
  expect(errors).toEqual([]);
});

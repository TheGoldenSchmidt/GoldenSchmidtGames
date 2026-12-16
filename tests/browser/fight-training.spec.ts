import { test, expect, type Page } from "@playwright/test";
import { loginTestOwner } from "./account-session";

const stage = (page: Page) => page.locator(".fight-training-stage");
const time = async (page: Page) => Number(await stage(page).getAttribute("data-time"));
async function openMenu(page: Page) {
  const menu = page.locator(".match-menu");
  if (await menu.getAttribute("open") === null) await menu.locator("summary").tap();
  return page.locator(".fight-training-menu");
}

test("Kampftraining: Trainingspartner, Trefferbild, Werte, Pause, Einzelschritt und Zurücksetzen in beiden Kampfspielen", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  // Works without a connection: everything runs on this device.
  await page.context().setOffline(true);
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

import { test, expect } from "@playwright/test";
test("Vier Spezialplätze im Botspiel und gemeinsame Effektauswertung", async ({
  page,
}) => {
  test.setTimeout(50000);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await button(/Rich’s Universe/).click();
  await button(/Die Fünf Wege/).click();
  await button(/Best of 3/).click();
  await page.getByText("Armee anpassen", {exact:true}).click();
  const slots = page.locator(".special-choice select");
  await expect(slots).toHaveCount(4);
  await expect(slots.nth(1).locator('option[value="B"]')).toHaveJSProperty("disabled", true);
  for (const [i, k] of ["bow", "bolt", "captain", "flag"].entries())
    await slots.nth(i).selectOption(k);
  await expect(button("Bogenschütze, 1 verfügbar")).toBeVisible();
  await button("Zufällig aufstellen").click();
  await button("Aufstellung bestätigen").click();
  await button("Taktikzug abschließen").click({ timeout: 15000 });
  await expect(
    page.getByLabel("Clash-Auswertung", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await button("Nächste Partie").click();
  if (!(await slots.first().isVisible())) await page.getByText("Armee anpassen", {exact:true}).click();
  await expect(slots.nth(0)).toHaveValue("bow");
  await slots.nth(0).selectOption("guard");
  await slots.nth(1).selectOption("assassin");
  await expect(slots.nth(2).locator('option[value="I"]')).toHaveJSProperty(
    "disabled",
    true,
  );
});

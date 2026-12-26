import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { selectEntryCharacter } from "./select-entry-character";
import { selectLobbyGame } from "./select-lobby-game";

async function enterRoom(page: Page, name: string, code?: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(profile => { if (!localStorage.getItem("spielraum.profile.v1")) localStorage.setItem("spielraum.profile.v1", JSON.stringify(profile)); }, { id: randomUUID(), username: name });
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).click();
  await page.getByRole("button", { name: code ? /^Raum beitreten/ : /^Raum erstellen/ }).click();
  await selectEntryCharacter(page, code ? "TheGoldenSchmidt" : "Wikinger Max");
  if (code) await page.getByRole("textbox", { name: "Raumcode" }).fill(code);
  await page.getByRole("button", { name: code ? "Raum beitreten" : "Neuen Raum erstellen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
}
const ready = (page: Page) => page.getByRole("button", { name: "Ich bin bereit", exact: true });

test("Zu dritt bei zwei Plätzen: eine Person setzt aus, ein kurzer Abriss lässt das Spiel stehen", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240_000);
  const contexts = await Promise.all([1, 2].map(() => browser.newContext({ viewport: page.viewportSize()!, isMobile: true, hasTouch: true })));
  const [ben, cleo] = await Promise.all(contexts.map(context => context.newPage()));
  let drop = async () => {};
  await ben.routeWebSocket(/\/socket\.io\//, route => {
    const upstream = route.connectToServer();
    drop = async () => { await Promise.all([route.close(), upstream.close()]); };
  });
  try {
    await enterRoom(page, "Anna");
    const code = await page.locator(".room-code strong").innerText();
    await enterRoom(ben, "Ben", code);
    await enterRoom(cleo, "Cleo", code);
    // Qwixx nimmt alle drei auf, ohne dass der Host die Spielerzahl ändert.
    await expect(page.getByText("3 von 3 Plätzen besetzt", { exact: true })).toBeVisible();
    await selectLobbyGame(page, "golden-kombat");
    for (const device of [page, ben, cleo]) await expect(device.getByText("3 Personen für 2 Plätze", { exact: true })).toBeVisible();
    await ready(ben).click();
    await expect(cleo.getByRole("button", { name: "Du setzt diese Partie aus", exact: true })).toBeDisabled();
    await cleo.screenshot({ path: info.outputPath("kein-platz.png"), fullPage: true });
    await ready(page).click();

    await expect(cleo.getByRole("heading", { name: "Kurze Pause", exact: true })).toBeVisible();
    await expect(cleo.getByRole("list", { name: "In dieser Partie" }).getByRole("listitem")).toHaveText(["Anna", "Ben"]);
    expect(await cleo.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await cleo.screenshot({ path: info.outputPath("aussetzen.png"), fullPage: true });

    // Kurzer Abriss: Bens Spiel wird nicht neu aufgebaut.
    const intro = ben.locator(".party-mini-intro");
    await expect(intro).toBeVisible();
    await intro.evaluate(element => { element.setAttribute("data-same", "yes"); });
    await drop();
    await expect(ben.locator(".party-connection")).toBeVisible();
    await expect(ben.locator(".party-connection")).toHaveCount(0, { timeout: 10_000 });
    await expect(ben.locator('.party-mini-intro[data-same="yes"]')).toBeVisible();

    await page.getByRole("button", { name: "Spielmenü öffnen", exact: true }).click();
    await page.getByRole("button", { name: "Partie für alle beenden", exact: true }).click();
    await expect(cleo.getByText("Die Partie ist vorbei.", { exact: true })).toBeVisible();
    await cleo.getByRole("button", { name: "Zurück zur Lobby", exact: true }).click();
    for (const device of [page, ben, cleo]) await expect(device.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
  } finally { for (const context of contexts) await context.close(); }
});

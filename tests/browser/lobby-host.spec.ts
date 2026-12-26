import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { MINIS } from "../../shared/party";
import { selectEntryCharacter } from "./select-entry-character";
import { selectLobbyGame } from "./select-lobby-game";

/** Host role handed over in the lobby, and "Raum erstellen" with the game played last. */
const gameChoice = (page: Page) => page.locator("summary").filter({ hasText: "Spiel auswählen" });

async function openRoomForm(page: Page, join = false) {
  await page.getByRole("button", { name: /Online spielen/ }).tap();
  await page.getByRole("button", { name: join ? /^Raum beitreten/ : /^Raum erstellen/ }).tap();
}
async function enterRoom(page: Page, name: string, code?: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(profile => { if (!localStorage.getItem("spielraum.profile.v1")) localStorage.setItem("spielraum.profile.v1", JSON.stringify(profile)); }, { id: randomUUID(), username: name });
  await page.goto("/");
  await openRoomForm(page, Boolean(code));
  await selectEntryCharacter(page, code ? "TheGoldenSchmidt" : "Wikinger Max");
  if (code) await page.getByRole("textbox", { name: "Raumcode" }).fill(code);
  await page.getByRole("button", { name: code ? "Raum beitreten" : "Neuen Raum erstellen", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
}

test("Host-Rolle weitergeben; danach schlägt „Raum erstellen“ das zuletzt gespielte Spiel vor", async ({ page, browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  try {
    const ben = await context.newPage();
    await enterRoom(page, "Anna");
    const handOver = page.getByRole("button", { name: "Host-Rolle weitergeben", exact: true });
    await expect(handOver).toHaveCount(0); // Nobody else is here yet.
    await enterRoom(ben, "Ben", await page.locator(".room-code strong").innerText());
    await expect(ben.getByRole("button", { name: "Host-Rolle weitergeben", exact: true })).toHaveCount(0);

    await handOver.tap();
    const choice = page.getByRole("group", { name: "Wer soll Host sein?" });
    await page.screenshot({ path: info.outputPath("host-waehlen.png"), fullPage: true });
    await choice.getByRole("button", { name: "Abbrechen", exact: true }).tap();
    await expect(page.locator(".player-row").filter({ hasText: "Anna (du)" })).toContainText("Host");
    await handOver.tap();
    await choice.getByRole("button", { name: "Ben", exact: true }).tap();

    await expect(ben.locator(".player-row").filter({ hasText: "Ben (du)" })).toContainText("Host");
    await expect(page.locator(".player-row").filter({ hasText: "Anna (du)" })).not.toContainText("Host");
    await expect(handOver).toHaveCount(0);
    await expect(page.getByLabel("Spielerzahl")).toBeDisabled();
    await expect(ben.getByRole("button", { name: "Host-Rolle weitergeben", exact: true })).toBeVisible();
    expect(await ben.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await selectLobbyGame(ben, "durak");
    await expect(gameChoice(page)).toContainText("Durak");
    for (const device of [page, ben]) await device.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    for (const device of [page, ben]) await expect(device.locator(".durak-players")).toBeVisible();
    // A new start of the app: whoever creates the next room finds the game already chosen.
    await page.evaluate(() => localStorage.removeItem("spielraum.active-room.v1"));
    await page.reload();
    await openRoomForm(page);
    await expect(gameChoice(page)).toContainText("Durak");
    await page.getByRole("button", { name: "Neuen Raum erstellen", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    await expect(gameChoice(page)).toContainText("Durak");
  } finally { await context.close(); }
});

test("Vorauswahl: Minispiele kommen samt Minispiel zurück, Unbekanntes führt zu Qwixx", async ({ page }) => {
  await page.goto("/");
  const start = async (last: object) => {
    await page.evaluate(value => localStorage.setItem("spielraum.last-game.v1", JSON.stringify(value)), last);
    await page.reload();
    await openRoomForm(page);
  };
  for (const last of [{ gameId: "binokel" }, { gameId: "gibt-es-nicht" }, []]) {
    await start(last);
    await expect(gameChoice(page)).toContainText("Qwixx");
  }
  await start({ gameId: "free-minigame", miniId: "crates" });
  await expect(gameChoice(page)).toContainText(MINIS.crates.name);
  await selectEntryCharacter(page, "Wikinger Max");
  await page.getByRole("button", { name: "Neuen Raum erstellen", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
  await expect(gameChoice(page)).toContainText(MINIS.crates.name);
});

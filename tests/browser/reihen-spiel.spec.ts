import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { selectEntryCharacter } from "./select-entry-character";
import { selectLobbyGame } from "./select-lobby-game";

async function enterRoom(page: Page, name: string, code?: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(profile => localStorage.setItem("spielraum.profile.v1", JSON.stringify(profile)), { id: randomUUID(), username: name });
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).click();
  await page.getByRole("button", { name: code ? /^Raum beitreten/ : /^Raum erstellen/ }).click();
  await selectEntryCharacter(page, code ? "TheGoldenSchmidt" : "Wikinger Max");
  if (code) await page.getByRole("textbox", { name: "Raumcode" }).fill(code);
  await page.getByRole("button", { name: code ? "Raum beitreten" : "Neuen Raum erstellen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
}

async function place(page: Page, lines: number[]) {
  await expect(page.getByRole("heading", { name: "Figuren verteilen", exact: true })).toBeVisible();
  for (let line = 0; line < 3; line++) {
    for (let n = 0; n < lines[line]; n++) await page.getByRole("button", { name: `Mehr Figuren auf Linie ${line + 1}`, exact: true }).tap();
  }
  await expect(page.getByText("Noch zu verteilen: 0")).toBeVisible();
  await page.getByRole("button", { name: "Aufstellung verdecken", exact: true }).tap();
}

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("Das Reihen Spiel auf zwei Handys: verdeckt aufstellen, gemeinsam enthüllen, Stichentscheid", async ({ page, browser }, info) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await enterRoom(page, "Anna");
    await selectLobbyGame(page, "reihen-spiel");
    const level = page.getByRole("combobox", { name: "Stufe" });
    await expect(level).toHaveValue("1");
    await expect(page.getByRole("combobox", { name: "Spielerzahl" })).toHaveValue("2");
    const code = await page.locator(".room-code strong").innerText();
    await enterRoom(guest, "Ben", code);
    await expect(guest.getByRole("combobox", { name: "Stufe" })).toBeDisabled();
    for (const device of [page, guest]) await device.getByRole("button", { name: "Ich bin bereit", exact: true }).click();

    // Both set up at the same time on their own phones; no intro, no handing over.
    await expect(guest.getByRole("heading", { name: "Figuren verteilen", exact: true })).toBeVisible();
    await place(page, [6, 4, 3]);
    await expect(page.getByRole("heading", { name: "Aufstellung verdeckt", exact: true })).toBeVisible();
    const annaSeat = guest.locator(".reihen-online__seat--schiefer");
    await expect(annaSeat).toContainText("Anna");
    await expect(annaSeat).toContainText("Aufstellung verdeckt");
    expect(await noOverflow(guest)).toBe(true);
    await guest.screenshot({ path: info.outputPath("aufstellung-320.png"), fullPage: true });
    await place(guest, [3, 4, 6]);

    for (const device of [page, guest]) await expect(device.getByRole("heading", { name: "Beide stehen bereit", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("bereit.png"), fullPage: true });
    await page.getByRole("button", { name: "Linie 1 enthüllen", exact: true }).tap();
    await expect(guest.getByRole("heading", { name: "Linie 1", exact: true })).toBeVisible();
    await expect(guest.getByRole("status").filter({ hasText: "Anna gewinnt die Linie. 3 Figuren bleiben übrig." })).toBeVisible();
    await expect(page.getByText("Du gewinnst die Linie. 3 Figuren bleiben übrig.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Gewonnene Linien: du 1, Ben 0" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("linie-1.png"), fullPage: true });
    await guest.getByRole("button", { name: "Linie 2 enthüllen", exact: true }).tap();
    await expect(page.getByText("Gleichstand. Beide Seiten verlieren ihre Figuren; niemand gewinnt die Linie.")).toBeVisible();
    await page.getByRole("button", { name: "Linie 3 enthüllen", exact: true }).tap();
    await expect(guest.getByText("Du gewinnst die Linie. 3 Figuren bleiben übrig.")).toBeVisible();
    await guest.getByRole("button", { name: "Gesamtergebnis", exact: true }).tap();

    // Equal lines: a secret rock-paper-scissors decides.
    for (const device of [page, guest]) await expect(device.getByRole("group", { name: "Deine geheime Wahl" })).toBeVisible();
    await page.getByRole("button", { name: "Papier" }).tap();
    await expect(page.getByText("Du hast Papier gewählt. Warte auf Ben.")).toBeVisible();
    await expect(annaSeat).toContainText("Hat gewählt");
    await guest.getByRole("button", { name: "Stein" }).tap();
    await expect(page.getByRole("heading", { name: "Du gewinnst!", exact: true })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "Anna gewinnt!", exact: true })).toBeVisible();
    await expect(guest.getByText("Im Stichentscheid hast du Stein gewählt, Anna Papier.")).toBeVisible();
    await guest.screenshot({ path: info.outputPath("ergebnis-320.png"), fullPage: true });
    expect(await noOverflow(guest)).toBe(true);

    await page.getByRole("button", { name: "Zurück zur Lobby", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

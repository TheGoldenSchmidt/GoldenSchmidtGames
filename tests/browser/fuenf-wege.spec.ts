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
  await selectEntryCharacter(page, code ? "Morty Smith" : "Prime Rick");
  if (code) await page.getByRole("textbox", { name: "Raumcode" }).fill(code);
  await page.getByRole("button", { name: code ? "Raum beitreten" : "Neuen Raum erstellen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
}

/** Tapping empty fields in order fills them with Soldaten, then Bannerträger, Spion und Späher. */
async function placeOnWays(page: Page, wayNumbers: number[]) {
  await expect(page.getByRole("heading", { name: "Armee aufstellen", exact: true })).toBeVisible();
  for (const way of wayNumbers) {
    for (let field = 1; field <= 5; field++) {
      await page.getByRole("button", { name: new RegExp(`^Dein Feld, Weg ${way}, Feld ${field},`) }).tap();
    }
  }
  await expect(page.getByText("15 / 15 Figuren")).toBeVisible();
}

const noOverflow = (page: Page) => page.evaluate(() => {
  const screen = document.querySelector(".wege-online")!;
  return document.documentElement.scrollWidth <= innerWidth && screen.scrollWidth <= screen.clientWidth;
});

/** The game scrolls inside its own fixed layer: grow the viewport for a picture of the whole screen. */
async function shot(page: Page, path: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => document.querySelector(".wege-online")!.scrollHeight);
  await page.setViewportSize({ width: size.width, height });
  await page.screenshot({ path });
  await page.setViewportSize(size);
}

test("Die Fünf Wege auf zwei Handys: verdeckt aufstellen, privat tauschen, gleichzeitig aufdecken", async ({ page, browser }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await enterRoom(page, "Anna");
    await selectLobbyGame(page, "fuenf-wege");
    await expect(page.getByRole("combobox", { name: "Serie" })).toHaveValue("1");
    await expect(page.getByRole("combobox", { name: "Spielerzahl" })).toHaveValue("2");
    const code = await page.locator(".room-code strong").innerText();
    await enterRoom(guest, "Ben", code);
    await expect(guest.getByRole("combobox", { name: "Serie" })).toBeDisabled();
    for (const device of [page, guest]) await device.getByRole("button", { name: "Ich bin bereit", exact: true }).click();

    // Both set up at the same time on their own phones; no intro, no handing over.
    for (const device of [page, guest]) await expect(device.getByText("Planungsphase")).toBeVisible();
    await page.getByRole("button", { name: "Zufällig aufstellen", exact: true }).tap();
    await expect(page.getByText("15 / 15 Figuren")).toBeVisible();
    // Anna: Wege III bis V. Ben: Wege I bis III und Priorität 5 auf Weg I.
    await placeOnWays(guest, [1, 2, 3]);
    await guest.getByRole("combobox", { name: "Deine Priorität für Weg 1" }).selectOption("5");
    await expect(guest.getByRole("combobox", { name: "Deine Priorität für Weg 5" })).toHaveValue("1");
    expect(await noOverflow(guest)).toBe(true);
    await shot(guest, info.outputPath("aufstellung-320.png"));
    await guest.getByRole("button", { name: "Aufstellung bestätigen", exact: true }).tap();
    await expect(guest.getByRole("heading", { name: "Aufstellung verdeckt", exact: true })).toBeVisible();
    await expect(page.locator(".wege-online__banner--schiefer")).toContainText("Aufstellung verdeckt");

    // Anna clears the random army and places hers by hand.
    for (let i = 0; i < 25; i++) {
      const placed = page.locator(".wege-online__field button.tile").filter({ hasNotText: "·" }).first();
      if (!(await placed.count())) break;
      await placed.tap();
    }
    await expect(page.getByText("0 / 15 Figuren")).toBeVisible();
    await placeOnWays(page, [3, 4, 5]);
    await page.getByRole("button", { name: "Aufstellung bestätigen", exact: true }).tap();

    for (const device of [page, guest]) {
      await expect(device.getByText("Taktikphase · 1/10")).toBeVisible();
      await expect(device.getByRole("heading", { name: "Weg 5 · Vorderer Abschnitt", exact: true })).toBeVisible();
    }
    await expect(guest.getByRole("img", { name: "Anna, Weg 5, Feld 1, Soldat" })).toBeVisible();
    await expect(guest.getByRole("img", { name: "Anna, Weg 4, Feld 1, verdeckt" })).toBeVisible();
    await expect(guest.getByLabel("Priorität von Anna für Weg 1: verdeckt")).toBeVisible();
    await shot(page, info.outputPath("taktik.png"));

    // Private tactic moves: Anna swaps two figures, Ben two priorities.
    await page.getByRole("button", { name: "Figuren tauschen (2)", exact: true }).tap();
    const swappable = page.locator(".wege-online__field button.tile:enabled");
    await swappable.nth(0).tap();
    await swappable.nth(1).tap();
    await expect(page.getByRole("button", { name: "Figuren tauschen (1)", exact: true })).toBeVisible();
    await guest.getByRole("button", { name: "Prioritäten tauschen (1)", exact: true }).tap();
    await guest.getByRole("button", { name: "Priorität 5 auf Weg 1 tauschen" }).tap();
    await guest.getByRole("button", { name: "Priorität 2 auf Weg 2 tauschen" }).tap();
    await expect(guest.getByRole("button", { name: "Prioritäten tauschen (0)", exact: true })).toBeDisabled();
    await expect(guest.getByLabel("Deine Priorität für Weg 1: 2")).toBeVisible();

    // The back button asks before leaving, above the game screen.
    await page.getByRole("button", { name: "Zurück", exact: true }).tap();
    await expect(page.getByRole("dialog", { name: "Partie verlassen?" })).toBeVisible();
    await page.getByRole("button", { name: "Weiterspielen", exact: true }).tap();

    for (let step = 1; step < 10; step++) {
      for (const device of [page, guest]) await expect(device.getByText(`Taktikphase · ${step}/10`)).toBeVisible();
      if (step === 5) await expect(guest.getByLabel("Priorität von Anna für Weg 5: 5")).toBeVisible();
      await page.getByRole("button", { name: "Taktikzug abschließen", exact: true }).tap();
      await expect(page.getByRole("status").filter({ hasText: "Taktikzug abgeschlossen. Warte auf Ben." })).toBeVisible();
      await expect(guest.locator(".wege-online__banner--bronze")).toContainText("Taktikzug abgeschlossen");
      await guest.getByRole("button", { name: "Taktikzug abschließen", exact: true }).tap();
    }

    // Ben wins Weg I to III (2 + 5 + 3), Anna Weg IV and V (4 + 5): Best of 1 decided.
    await expect(guest.getByRole("heading", { name: "Du gewinnst die Serie", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ben gewinnt die Serie", exact: true })).toBeVisible();
    await expect(page.getByText("Siegespunkte dieser Partie: du 9, Ben 10.")).toBeVisible();
    await expect(guest.getByText("Clashphase")).toBeVisible();
    expect(await noOverflow(guest)).toBe(true);
    await shot(guest, info.outputPath("ergebnis-320.png"));

    await page.getByRole("button", { name: "Zurück zur Lobby", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

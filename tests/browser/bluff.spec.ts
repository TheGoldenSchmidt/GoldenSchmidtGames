import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { selectEntryCharacter } from "./select-entry-character";
import { selectLobbyGame } from "./select-lobby-game";

async function enter(page: Page, name: string, code?: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(profile => localStorage.setItem("spielraum.profile.v1", JSON.stringify(profile)), { id: randomUUID(), username: name });
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).tap();
  await page.getByRole("button", { name: code ? /^Raum beitreten/ : /^Raum erstellen/ }).tap();
  await selectEntryCharacter(page, code ? "TheGoldenSchmidt" : "Wikinger Max");
  if (code) await page.getByRole("textbox", { name: "Raumcode" }).fill(code);
  await page.getByRole("button", { name: code ? "Raum beitreten" : "Neuen Raum erstellen", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
}

const draft = (page: Page) => page.getByRole("textbox", { name: "Dein Bluff" });
const send = (page: Page) => page.getByRole("button", { name: "Bluff abgeben" });
const choices = (page: Page) => page.getByRole("list", { name: "Alle Antworten" }).getByRole("button");
const vote = (page: Page) => page.getByRole("button", { name: "Tipp abgeben" });
const fits = (page: Page) => page.locator(".bluff").evaluate(el => el.scrollWidth <= el.clientWidth);

test("Bluffbande auf zwei Handys mit privatem Bluff, gesperrtem Selbsttipp und Endstand", async ({ page, browser }, info) => {
  test.setTimeout(90000);
  const guest = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const errors: string[] = [];
  for (const phone of [page, guest]) phone.on("pageerror", e => errors.push(e.message));
  // Fragen und Lösungen in den Testbildern unkenntlich machen.
  const shot = (phone: Page, file: string) => phone.screenshot({ fullPage: true, path: info.outputPath(file),
    style: ".bluff-question h1, .bluff-option.is-right > span, .bluff-option[aria-pressed=false]:not(.is-own) > span { filter: blur(6px) }" });
  try {
    await enter(page, "Anna");
    await selectLobbyGame(page, "bluff");
    const length = page.getByRole("combobox", { name: "Runden" });
    await expect(length).toHaveValue("6");
    await length.selectOption("3");
    await enter(guest, "BenMitSehrLangemNamen123", await page.locator(".room-code strong").innerText());
    await expect(guest.getByRole("combobox", { name: "Runden" })).toBeDisabled();
    for (const phone of [page, guest]) await phone.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();

    for (let i = 1; i <= 3; i++) {
      const first = i === 1, mine = "Tarnantwort", other = first ? "X".repeat(80) : "Noch ein Bluff";
      await expect(guest.getByText(`Runde ${i} von 3`)).toBeVisible();
      await expect(send(page)).toBeDisabled();
      if (first) {
        await shot(guest, "schreiben-320.png");
        await draft(guest).fill("   ");
        await expect(send(guest)).toBeDisabled();
      }
      await draft(page).fill(mine);
      if (first) await shot(page, "schreiben.png");
      await send(page).tap();
      await expect(page.getByText(/Warte auf Ben/)).toBeVisible();
      await expect(guest.getByText(mine)).toHaveCount(0);
      await draft(guest).fill(other);
      await send(guest).tap();
      for (const phone of [page, guest]) {
        await expect(choices(phone)).toHaveCount(3);
        await expect(choices(phone).filter({ hasText: phone === page ? mine : other })).toBeDisabled();
        await expect(vote(phone)).toBeDisabled();
        expect(await fits(phone)).toBe(true);
      }
      await choices(guest).filter({ hasText: mine }).tap();
      if (first) await shot(guest, "wahl-320.png");
      await vote(guest).tap();
      await expect(guest.getByText("Dein Tipp steht fest")).toBeVisible();
      await expect(page.getByText(/Getippt von|Richtige Antwort/)).toHaveCount(0);
      await choices(page).filter({ hasNotText: /Tarnantwort|XXXX|Noch ein Bluff/ }).tap();
      await vote(page).tap();
      await expect(page.locator(".bluff-verdict")).toContainText("+3 Punkte");
      await expect(guest.locator(".bluff-verdict")).toContainText("+0 Punkte");
      await expect(page.getByRole("link", { name: /Quelle ansehen/ })).toHaveAttribute("href", /^https?:/);
      await expect(guest.getByRole("button", { name: /Nächste Runde|Zum Ergebnis/ })).toHaveCount(0);
      if (first) {
        await shot(guest, "aufloesung-320.png");
        await page.setViewportSize({ width: 780, height: 360 });
        await shot(page, "aufloesung-quer.png");
      }
      for (const phone of [page, guest]) expect(await fits(phone)).toBe(true);
      await page.getByRole("button", { name: i === 3 ? "Zum Ergebnis" : "Nächste Runde" }).tap();
    }
    await expect(guest.getByRole("heading", { name: "Anna gewinnt!" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Du gewinnst!" })).toBeVisible();
    await expect(guest.getByText("9 Punkte", { exact: true })).toBeVisible();
    await shot(guest, "ende-320.png");
    await guest.getByRole("button", { name: "Zurück zur Lobby" }).tap();
    for (const phone of [page, guest]) await expect(phone.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally { await guest.close(); }
});

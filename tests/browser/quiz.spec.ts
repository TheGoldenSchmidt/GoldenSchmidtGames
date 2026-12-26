import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { QuizQuestion } from "../../shared/quizPack/types";
import { selectEntryCharacter } from "./select-entry-character";
import { selectLobbyGame } from "./select-lobby-game";

const pack = ["wikidata", "uebersetzt", "logik"].flatMap(name => JSON.parse(readFileSync(`shared/quizPack/${name}.json`, "utf8")) as QuizQuestion[]);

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

const plates = (page: Page) => page.getByRole("list", { name: "Antworten", exact: true }).getByRole("button");
/** Die Lösung steht vor der Auflösung nicht auf dem Handy; der Test sucht sie im Paket. */
async function solve(page: Page) {
  const text = await page.getByRole("heading", { level: 1 }).textContent(), same = pack.filter(question => question.text === text);
  if (same[0].kind === "estimate") return { kind: "estimate" as const, value: same[0].solution };
  const shown = await plates(page).locator(":scope > span").allTextContents();
  const clues = await page.getByRole("list", { name: "Angaben", exact: true }).getByRole("listitem").allTextContents();
  const question = same.find(entry => entry.kind === "choice" && entry.answers.every(answer => shown.includes(answer)) && (entry.clues ?? []).join() === clues.join())!;
  return { kind: "choice" as const, value: shown.indexOf(question.kind === "choice" ? question.answers[0] : "") };
}
async function answer(page: Page, solution: Awaited<ReturnType<typeof solve>>, right: boolean) {
  if (solution.kind === "choice") {
    await plates(page).nth(right ? solution.value : (solution.value + 1) % 4).tap();
    await page.getByRole("button", { name: "Antwort festlegen", exact: true }).tap();
  } else {
    await page.getByRole("textbox", { name: /^Deine Schätzung/ }).fill(String(right ? solution.value : solution.value + 40));
    await page.getByRole("button", { name: /festlegen$/ }).tap();
  }
}
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("Goldwissen auf zwei Handys: verdeckt antworten, gemeinsam auflösen, melden, Ergebnis", async ({ page, browser }, info) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await enterRoom(page, "Anna");
    await selectLobbyGame(page, "quiz");
    const length = page.getByRole("combobox", { name: "Fragen", exact: true });
    await expect(length).toHaveValue("12");
    await length.selectOption("8");
    const topics = page.getByRole("combobox", { name: "Fragenart" });
    await expect(topics).toHaveValue("wissen");
    await expect(topics.getByRole("option")).toHaveText(["Wissen", "Logik", "Beides"]);
    await topics.selectOption("beides");
    await expect(length).toHaveValue("8");
    await page.screenshot({ path: info.outputPath("lobby.png"), fullPage: true });
    const code = await page.locator(".room-code strong").innerText();
    await enterRoom(guest, "Ben", code);
    await expect(guest.getByRole("combobox", { name: "Fragen", exact: true })).toBeDisabled();
    await expect(guest.getByRole("combobox", { name: "Fragen", exact: true })).toHaveValue("8");
    await expect(guest.getByRole("combobox", { name: "Fragenart" })).toHaveValue("beides");
    for (const device of [page, guest]) await device.getByRole("button", { name: "Ich bin bereit", exact: true }).click();

    for (let index = 0; index < 8; index++) {
      for (const device of [page, guest]) await expect(device.getByText(`Frage ${index + 1} von 8`, { exact: true })).toBeVisible();
      const solution = await solve(page), first = index === 0;
      expect(solution.kind).toBe(index % 3 === 2 ? "estimate" : "choice");
      if (first) {
        await expect(guest.getByRole("button", { name: "Antwort festlegen", exact: true })).toBeDisabled();
        for (const plate of await plates(guest).all()) expect((await plate.boundingBox())!.height).toBeGreaterThanOrEqual(56);
      }
      // „Beides“ mischt bei acht Fragen an vierter und achter Stelle ein Logikrätsel ein.
      await expect(guest.getByRole("list", { name: "Angaben", exact: true })).toHaveCount(index === 3 || index === 7 ? 1 : 0);
      if (index === 3) await guest.screenshot({ path: info.outputPath("raetsel-320.png"), fullPage: true });
      if (index === 2) await guest.screenshot({ path: info.outputPath("schaetzen-320.png"), fullPage: true });
      await answer(page, solution, true);
      if (first) {
        await expect(page.getByText("Festgelegt. Es fehlt noch Ben.")).toBeVisible();
        await expect(guest.getByRole("list", { name: "Wer hat geantwortet?" }).getByRole("listitem").filter({ hasText: "Anna" })).toContainText("fertig");
        await expect(guest.getByText("Richtige Antwort")).toHaveCount(0);
        await guest.screenshot({ path: info.outputPath("frage-320.png"), fullPage: true });
        await page.screenshot({ path: info.outputPath("festgelegt.png"), fullPage: true });
      }
      if (index === 3) await page.getByRole("button", { name: "Ohne Ben auflösen", exact: true }).tap();
      else await answer(guest, solution, false);
      await expect(page.getByText(solution.kind === "choice" ? "Richtig! +2 Punkte" : "Volltreffer! +3 Punkte")).toBeVisible();
      await expect(guest.getByText(index === 3 ? "Keine Antwort von dir." : solution.kind === "choice" ? "Leider falsch." : "Andere lagen näher dran.")).toBeVisible();
      if (first) {
        await expect(guest.getByRole("img", { name: "Gewählt von Anna" })).toBeVisible();
        await expect(guest.getByRole("link", { name: /Quelle ansehen/ })).toHaveAttribute("href", /^https?:/);
        await guest.getByRole("button", { name: "Frage melden", exact: true }).tap();
        await expect(page.getByRole("button", { name: "Frage gemeldet", exact: true })).toBeDisabled();
        await guest.screenshot({ path: info.outputPath("aufloesung-320.png"), fullPage: true });
      }
      if (index === 2) {
        await expect(guest.getByRole("img", { name: /^Gesucht: .*Anna: .*Ben: / })).toBeVisible();
        await page.screenshot({ path: info.outputPath("zahlenstrahl.png"), fullPage: true });
        await guest.screenshot({ path: info.outputPath("zahlenstrahl-320.png"), fullPage: true });
      }
      expect(await noOverflow(guest)).toBe(true);
      await expect(guest.getByRole("button", { name: /Nächste Frage|Zum Ergebnis/ })).toHaveCount(0);
      await page.getByRole("button", { name: index === 7 ? "Zum Ergebnis" : "Nächste Frage", exact: true }).tap();
    }

    await expect(page.getByRole("heading", { name: "Du gewinnst!", exact: true })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "Anna gewinnt!", exact: true })).toBeVisible();
    await expect(guest.getByRole("region", { name: "Gemeldete Fragen" }).getByRole("listitem")).toHaveCount(1);
    await guest.screenshot({ path: info.outputPath("ergebnis-320.png"), fullPage: true });
    expect(await noOverflow(guest)).toBe(true);
    await guest.getByRole("button", { name: "Zurück zur Lobby", exact: true }).tap();
    for (const device of [page, guest]) await expect(device.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

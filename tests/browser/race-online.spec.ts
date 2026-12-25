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

const unity = (page: Page) => page.frames().find(frame => frame.url().includes("/unity/spiele/"))!;
/** Zählt im Unity-Fenster, was die App hineinreicht. */
const listen = (page: Page) => page.addInitScript(() => {
  if (!location.pathname.startsWith("/unity/")) return;
  const heard: Record<string, number> = {}, turns: number[] = []; Object.assign(window, { heard, turns });
  window.addEventListener("message", event => { const { type, turn } = event.data?.payload ?? {}; if (type) heard[type] = (heard[type] ?? 0) + 1; if (type === "race-turn") turns.push(turn); });
});
/** Meldet eine Zielzeit wie der Unity-Build. */
const goal = (device: Page, seat: number, time: number) => unity(device).evaluate(payload => window.parent.postMessage({ source: "gsg-unity", payload }, location.origin), { type: "race-goal", seat, time });
/** Die Ladetafel ist weg und das Unity-Fenster da: Das Rennen läuft. */
async function driving(page: Page) {
  await expect(page.locator("iframe.unity-game__frame")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".race-board")).toHaveCount(0, { timeout: 150_000 });
}
/** Versus: Plätze in der Reihenfolge, in der das Fenster sie fahren lässt. */
const turns = (page: Page) => unity(page).evaluate(() => (window as unknown as { turns: number[] }).turns);
// Ganze Rennen dauern in der Softwaregrafik zu lange: Der Test meldet die Zielzeit wie der Unity-Build.
const goal = (page: Page, seat: number, time: number, fuel?: number) => unity(page).evaluate(payload => window.parent.postMessage({ source: "gsg-unity", payload }, location.origin), { type: "race-goal", seat, time, fuel });
const heard = (page: Page, type: string) => unity(page).evaluate(name => (window as unknown as { heard: Record<string, number> }).heard[name] ?? 0, type);

async function table(page: Page, guest: Page, game: "kart" | "tricky-tracks", options: Record<string, string>, shot: string) {
  await listen(page); await listen(guest);
  await enterRoom(page, "Anna");
  await selectLobbyGame(page, game);
  for (const [name, value] of Object.entries(options)) {
    const select = page.getByRole("combobox", { name, exact: true });
    await select.selectOption(value); await expect(select).toHaveValue(value);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: shot, fullPage: true });
  await enterRoom(guest, "Ben", await page.locator(".room-code strong").innerText());
  for (const [name, value] of Object.entries(options)) {
    await expect(guest.getByRole("combobox", { name, exact: true })).toBeDisabled();
    await expect(guest.getByRole("combobox", { name, exact: true })).toHaveValue(value);
  }
  for (const device of [page, guest]) await device.getByRole("button", { name: "Ich bin bereit", exact: true }).click();
}

test("GoldenSchmidts Kart Adventure auf zwei Handys: gemeinsamer Start, gegenseitige Meldungen, Wiederbeitritt", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(300_000);
  const errors: string[] = [], context = await browser.newContext({ viewport: { width: 740, height: 360 }, isMobile: true, hasTouch: true }), guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await table(page, guest, "kart", { Rennen: "3", "Länge": "kurz", Strecken: "fest", Bots: "ja" }, info.outputPath("lobby.png"));
    for (const device of [page, guest]) {
      await expect(device.getByText("Rennen 1 von 3", { exact: true })).toBeVisible();
      await expect(device.getByRole("list", { name: "Strecken des Grand Prix" }).getByRole("listitem")).toHaveCount(3);
    }
    await guest.screenshot({ path: info.outputPath("laden.png") });
    // Beide haben gebaut: Die Tafel verschwindet, die Fahrmeldungen der anderen kommen an.
    for (const device of [page, guest]) await driving(device);
    for (const device of [page, guest]) {
      await expect.poll(() => heard(device, "race"), { timeout: 60_000 }).toBeGreaterThan(5);
      expect(await heard(device, "race-go")).toBe(1);
    }
    for (const [name, device] of [["anna", page], ["ben", guest]] as const) await device.screenshot({ path: info.outputPath(`rennen-${name}.png`) });

    await guest.reload();
    await driving(guest);
    await expect.poll(() => heard(guest, "race"), { timeout: 60_000 }).toBeGreaterThan(5);
    await guest.screenshot({ path: info.outputPath("zurueck.png") });
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test("GoldenSchmidts Tricky Tracks auf zwei Handys: Zielstand, Zwischenstand, Grand Prix beenden, Lobby", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(300_000);
  const errors: string[] = [], context = await browser.newContext({ viewport: { width: 740, height: 360 }, isMobile: true, hasTouch: true }), guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await table(page, guest, "tricky-tracks", { Rennen: "3", "Länge": "kurz", Strecken: "gemischt" }, info.outputPath("lobby.png"));
    for (const device of [page, guest]) await driving(device);
    await page.waitForTimeout(20_000);
    await goal(page, 0, 13);
    await expect(page.getByText("Im Ziel: 0:13,00")).toBeVisible();
    await expect(page.getByText("Ben fährt noch.")).toBeVisible();
    await expect(guest.getByRole("timer", { name: /Das Rennen endet in/ })).toBeVisible();
    await guest.screenshot({ path: info.outputPath("noch-unterwegs.png") });
    await goal(guest, 1, 14.5);
    for (const device of [page, guest]) await expect(device.getByRole("list", { name: "Gesamtwertung" }).getByRole("listitem")).toHaveText([/1.*Anna.*0:13,00.*10/, /2.*Ben.*0:14,50.*7/], { timeout: 15_000 });
    await expect(guest.getByRole("button", { name: "Nächstes Rennen" })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("zwischenstand.png") });
    await page.getByRole("button", { name: "Nächstes Rennen" }).click();
    for (const device of [page, guest]) await expect(device.getByText("Rennen 2 von 3", { exact: true })).toBeVisible();
    // Zweites Rennen im selben Unity-Fenster, danach hört der Host auf.
    for (const device of [page, guest]) await driving(device);
    await page.waitForTimeout(20_000);
    await goal(guest, 1, 12.5); await goal(page, 0, 13);
    for (const device of [page, guest]) await expect(device.getByRole("list", { name: "Gesamtwertung" }).getByRole("listitem")).toHaveText([/1.*Anna.*0:13,00.*17/, /1.*Ben.*0:12,50.*17/], { timeout: 15_000 });
    await page.getByRole("button", { name: "Grand Prix beenden" }).click();
    for (const device of [page, guest]) await expect(device.getByRole("heading", { name: "Geteilter Sieg!" })).toBeVisible();
    await guest.screenshot({ path: info.outputPath("ergebnis.png") });
    await page.getByRole("button", { name: "Zurück zur Lobby" }).click();
    await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test("GoldenSchmidts Tricky Tracks im Versus: Es fährt immer eine Person, wer keine Zeit schafft, verliert", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(300_000);
  const errors: string[] = [], context = await browser.newContext({ viewport: { width: 740, height: 360 }, isMobile: true, hasTouch: true }), guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await table(page, guest, "tricky-tracks", { Modus: "versus", Rennen: "1", "Länge": "kurz" }, info.outputPath("lobby.png"));
    for (const device of [page, guest]) await expect(device.getByText(/^Versus: .* zuerst, die anderen schauen zu\.$/)).toBeVisible({ timeout: 30_000 });
    await guest.screenshot({ path: info.outputPath("laden.png") });
    for (const device of [page, guest]) await driving(device);
    for (const device of [page, guest]) await expect.poll(() => turns(device)).toHaveLength(1);
    const [first] = await turns(page), second = 1 - first, devices = [page, guest], names = ["Anna", "Ben"];
    expect(await turns(guest)).toEqual([first]);
    await page.waitForTimeout(20_000);
    // Wer nicht dran ist, kann keine Zeit melden.
    await goal(devices[second], second, 12, 60);
    await expect(devices[second].getByRole("alert")).toBeVisible();
    await goal(devices[first], first, 13, 90);
    for (const device of devices) await expect.poll(() => turns(device), { timeout: 15_000 }).toEqual([first, second]);
    await expect(page.locator(".race-goal, .race-ends")).toHaveCount(0);
    await page.waitForTimeout(6_000);
    await goal(devices[second], second, 0, 0);
    for (const device of devices) await expect(device.getByRole("list", { name: "Ergebnis" }).getByRole("listitem")).toHaveText([new RegExp(`1.*${names[first]}.*0:13,00`), new RegExp(`2.*${names[second]}.*keine Zeit`)], { timeout: 20_000 });
    await expect(devices[first].getByRole("heading", { name: "Du gewinnst!" })).toBeVisible();
    await guest.screenshot({ path: info.outputPath("ergebnis.png") });
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test("Zielzeit nach dem Rennende: keine Fehlermeldung über der Wertung", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 740, height: 360 }, isMobile: true, hasTouch: true }), guest = await context.newPage();
  try {
    await table(page, guest, "tricky-tracks", { Rennen: "1", "Länge": "kurz", Strecken: "fest" }, info.outputPath("lobby.png"));
    await expect(guest.locator("iframe.unity-game__frame")).toBeAttached({ timeout: 30_000 });
    await page.getByRole("button", { name: "Rennen beenden", exact: true }).click();
    for (const device of [page, guest]) await expect(device.getByRole("heading", { name: "Vor dem ersten Ziel beendet" })).toBeVisible();
    await expect.poll(() => guest.frames().some(frame => frame.url().includes("/unity/spiele/"))).toBe(true);
    await goal(guest, 1, 14);
    // Die Antwort des Raums ist längst da, wenn die Meldung erscheinen würde.
    await guest.waitForTimeout(2_000);
    await expect(guest.locator(".race-error")).toHaveCount(0);
  } finally { await context.close(); }
});

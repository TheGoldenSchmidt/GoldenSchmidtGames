import { test, expect } from "@playwright/test";
import { ADMIN_CHARACTERS, CHARACTERS } from "../../shared/characters";
import { loginTestOwner } from "./account-session";
import { matchStarted, onlineSession } from "./party-session";
import { selectEntryCharacter } from "./select-entry-character";

test("Admins wählen The Hot Mili: Proberaum, Figurenwahl, Vorschau und Lobby", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(90000);
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Practice room (course figures need a skeleton): Mili is loaded and shown, not a base human.
  await loginTestOwner(page.request);
  await page.goto("/");
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Proberaum Eine Insel/ }).tap();
  const world = page.getByRole("img", { name: "3D-Proberaum" });
  await expect(world).toHaveAttribute("data-ready", "true");
  await page.getByRole("button", { name: "Proberaum-Werkzeuge" }).tap();
  const choice = page.getByRole("combobox", { name: "Deine Figur" });
  await expect(choice.locator("option", { hasText: "Hot Mili" })).toHaveText(["The Hot Mili"]);
  await choice.selectOption("lab_mili");
  await expect(page.getByRole("button", { name: "Animation beenden" })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Schlagen", exact: true }).tap();
  await expect(world).toHaveAttribute("data-figures", /"lab_mili"/, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("proberaum-mili.png") });
  await page.getByRole("button", { name: "Proberaum verlassen" }).tap();

  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).tap();
  await page.getByRole("button", { name: /^Raum erstellen/ }).tap();
  await selectEntryCharacter(page, "The Hot Mili");
  await page.getByRole("button", { name: "Neuen Raum erstellen" }).tap();

  // Lobby: the drafts behind all approved figures, portrait from characters/lab/.
  const summary = page.locator(".room summary").filter({ hasText: "Deine Spielfigur" });
  await expect(summary).toContainText("The Hot Mili");
  await expect(page.locator(".player-row").first()).toContainText("The Hot Mili");
  await summary.click();
  const grid = page.getByRole("group", { name: "Deine Spielfigur", exact: true });
  await expect(grid.getByRole("button")).toHaveCount(CHARACTERS.length + ADMIN_CHARACTERS.length);
  await expect(grid.getByRole("button").nth(CHARACTERS.length)).toHaveText("The Hot Mili");
  expect(await grid.locator(`img[src="/characters/lab/lab_mili.png"]`).evaluate((img: HTMLImageElement) => img.complete ? img.naturalWidth : -1), "Porträt").toBeGreaterThan(0);

  // The shared preview loads her model.
  const canvas = page.locator(".party-character-canvas");
  await expect(canvas).toHaveAttribute("data-character", "lab_mili", { timeout: 30000 });
  await expect(canvas).toHaveAttribute("data-webgl", "ready");
  await page.screenshot({ path: info.outputPath("lobby-mili.png") });
  await selectEntryCharacter(page, "Malik");
  await summary.click();
  await expect(canvas).not.toHaveAttribute("data-character", "lab_mili");

  expect(errors).toEqual([]);
});

test("Mitspieler ohne Admin-Rolle sehen The Hot Mili im Spiel", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(90000);
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The page is a guest (player 0, Malik); an admin's device chose Mili for player 1.
  const session = await onlineSession(page, false, ["rig_malik", "lab_mili"], false, "free-minigame", { miniId: "sumo" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 20000 });
    await expect.poll(async () => JSON.parse(await world.getAttribute("data-figures") ?? "{}"), { timeout: 30000 }).toEqual({ [session.ids[0]]: "rig_malik", [session.ids[1]]: "lab_mili" });
    await expect.poll(async () => Number(await world.getAttribute("data-frames")), { timeout: 5000 }).toBeGreaterThan(20);
    await page.screenshot({ path: info.outputPath("sumo-mili.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Super Schulterkampf mit The Hot Mili und Krösus: eigene Kampfclips, Schläge auf beiden Seiten", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(120000);
  const errors: string[] = [], packs = new Set<string>();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/fight/.test(r.url()) && r.url().endsWith(".glb")) packs.add(r.url().split("/").pop()!); });
  const session = await onlineSession(page, false, ["lab_mili", "lab_kroesus"], false, "free-minigame", { miniId: "schulterkampf" });
  try {
    await page.getByRole("group", { name: "Variante" }).getByRole("button", { name: /Web/ }).tap();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-game--schulterkampf .match-world");
    await expect(world).toHaveAttribute("data-fight-clip", "fightIdle", { timeout: 60000 });
    // Her pack beside the one of the Max skeleton; the base humans' pack stays out.
    expect([...packs].some(f => f === "mili.fight.glb") && [...packs].some(f => f.startsWith("max_fight")), [...packs].join()).toBe(true);
    await page.screenshot({ path: info.outputPath("schulterkampf-haltung.png") });
    const attack = page.getByRole("button", { name: "Angriff", exact: true });
    await attack.tap();
    await expect(world).toHaveAttribute("data-fight-clip", "punch");
    await page.screenshot({ path: info.outputPath("schulterkampf-funkenschlag.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Super Schulterkampf mit MC Goldie: breite Figuren laden ihre Arm- und Beinspuren", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(120000);
  const errors: string[] = [], packs = new Set<string>();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/fight/.test(r.url()) && r.url().endsWith(".glb")) packs.add(r.url().split("/").pop()!); });
  const session = await onlineSession(page, false, ["rig_mc_goldie", "rig_malik"], false, "free-minigame", { miniId: "schulterkampf" });
  try {
    await page.getByRole("group", { name: "Variante" }).getByRole("button", { name: /Web/ }).tap();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-game--schulterkampf .match-world");
    await expect(world).toHaveAttribute("data-fight-clip", "fightIdle", { timeout: 60000 });
    // MC Goldie's own tracks on top of the shared pack, nobody else's.
    expect([...packs].filter(f => f.endsWith(".fight.glb"))).toEqual(["mc_goldie.fight.glb"]);
    expect([...packs].some(f => f.startsWith("fight_anims")), [...packs].join()).toBe(true);
    await page.getByRole("button", { name: "Angriff", exact: true }).tap();
    await expect(world).toHaveAttribute("data-fight-clip", "punch");
    await page.screenshot({ path: info.outputPath("schulterkampf-goldie.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Ohne Admin-Rolle fehlt The Hot Mili in der Figurenwahl", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).tap();
  await page.getByRole("button", { name: /^Raum erstellen/ }).tap();
  await page.locator("summary").filter({ hasText: "Deine Spielfigur" }).click();
  const grid = page.getByRole("group", { name: "Deine Spielfigur", exact: true });
  await expect(grid.getByRole("button")).toHaveCount(CHARACTERS.length);
  await expect(grid.getByRole("button", { name: /Hot Mili|\(neu\)|Krösus/ })).toHaveCount(0);
});

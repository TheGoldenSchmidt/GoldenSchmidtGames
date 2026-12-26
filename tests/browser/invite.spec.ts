import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { RoomState } from "../../shared/types";
import { request } from "./party-session";
import { selectEntryCharacter } from "./select-entry-character";

/** Invitation link of an internet room: shared from the lobby, it opens the join form with the room code. */
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function otherRoom(hosts: Socket[]) {
  const host = io("http://127.0.0.1:4177", { transports: ["websocket"] });
  hosts.push(host);
  await expect.poll(() => host.connected).toBe(true);
  return request<RoomState>(host, "room:create", { playerId: randomUUID(), characterId: "rig_max", name: "Berta" });
}
/** Replaces the share menu, which a headless browser does not have. */
const withShareMenu = (page: Page, cancel = false) => page.addInitScript(cancelled => {
  const shared: ShareData[] = [];
  Object.assign(window, { shared });
  Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => {
    shared.push(data);
    if (cancelled) throw new DOMException("Abgebrochen", "AbortError");
  } });
}, cancel);
const sharedData = (page: Page) => page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared);

async function createRoom(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).tap();
  await page.getByRole("button", { name: /^Raum erstellen/ }).tap();
  await selectEntryCharacter(page, "Wikinger Max");
  await page.getByRole("button", { name: "Neuen Raum erstellen", exact: true }).tap();
  const code = page.getByRole("button", { name: "Raumcode kopieren" }).locator("strong");
  await expect(code).toHaveText(/^[A-Z0-9]{5}$/);
  return (await code.textContent())!;
}

test("Einladung teilen: Der Link enthält nur den Raumcode, und wer ihn öffnet, ist mit Name und Figur im Raum", async ({ page, browser }, info) => {
  await withShareMenu(page);
  const code = await createRoom(page);
  expect(await noOverflow(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("lobby.png") });
  await page.getByRole("button", { name: "Freunde einladen", exact: true }).tap();
  await expect.poll(() => sharedData(page)).toHaveLength(1);
  const [{ url, text }] = await sharedData(page);
  expect(url).toBe(`${new URL(page.url()).origin}/?raum=${code}`);
  expect(text).toBe(`Spiel mit! Raum ${code}`);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    const friend = await context.newPage();
    await friend.goto(url!);
    await expect(friend.getByRole("heading", { name: "Raum beitreten" })).toBeVisible();
    await expect(friend.getByRole("textbox", { name: "Raumcode" })).toHaveValue(code);
    const join = friend.getByRole("button", { name: "Raum beitreten", exact: true });
    await expect(join).toBeDisabled();
    await expect(friend.getByText("Wähle zuerst deine Spielfigur.")).toBeVisible();
    // A later reload must not open the invitation again.
    expect(new URL(friend.url()).search).toBe("");
    await friend.getByRole("textbox", { name: "Dein Name" }).fill("Clara");
    await selectEntryCharacter(friend, "TheGoldenSchmidt");
    expect(await noOverflow(friend)).toBe(true);
    await friend.screenshot({ path: info.outputPath("einladung.png"), fullPage: true });
    await join.tap();
    await expect(friend.locator(".player-row").filter({ hasText: "Clara (du)" })).toBeVisible();
    await expect(page.locator(".player-row").filter({ hasText: "Clara" })).toBeVisible();
    // The name stays with the guest profile; the reload rejoins the room.
    await friend.reload();
    await expect(friend.locator(".player-row").filter({ hasText: "Clara (du)" })).toBeVisible();
    expect(await friend.evaluate(() => JSON.parse(localStorage.getItem("spielraum.profile.v1")!).username)).toBe("Clara");
    await friend.getByRole("button", { name: "Party verlassen", exact: true }).tap();
    await expect(friend.getByRole("button", { name: /Online spielen/ })).toBeVisible();
  } finally { await context.close(); }
});

test("Ohne Teilen-Menü wird der Link kopiert, ein geschlossenes Menü meldet nichts", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { configurable: true, value: undefined }));
  const code = await createRoom(page);
  await page.getByRole("button", { name: "Freunde einladen", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Link kopiert", exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(page.url()).origin}/?raum=${code}`);
  await expect(page.getByRole("button", { name: "Freunde einladen", exact: true })).toBeVisible();
  // Neither share menu nor clipboard: the lobby names the code instead of claiming that it was copied.
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
  await page.getByRole("button", { name: "Freunde einladen", exact: true }).tap();
  await expect(page.getByRole("alert")).toContainText(`Nenne deinen Freunden den Raumcode ${code}`);

  const other = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const cancelled = await other.newPage();
    await withShareMenu(cancelled, true);
    await createRoom(cancelled);
    await cancelled.getByRole("button", { name: "Freunde einladen", exact: true }).tap();
    await expect.poll(() => sharedData(cancelled)).toHaveLength(1);
    await expect(cancelled.getByRole("button", { name: "Freunde einladen", exact: true })).toBeVisible();
    await expect(cancelled.getByRole("alert")).toHaveCount(0);
  } finally { await other.close(); }
});

test("Einladung, während man noch in einem Raum ist: nichts geschieht ungefragt", async ({ page }, info) => {
  const hosts: Socket[] = [];
  try {
    const own = await createRoom(page), next = await otherRoom(hosts);
    const lobby = (code: string) => expect(page.getByRole("button", { name: "Raumcode kopieren" }).locator("strong")).toHaveText(code);
    // The link to the own room just leads back into it.
    await page.goto(`/?raum=${own.toLowerCase()}`);
    await lobby(own);
    // Another room: first the question, with the way back to the own room.
    await page.goto(`/?raum=${next.code}`);
    await expect(page.getByText(`Du bist noch in Raum ${own}.`)).toBeVisible();
    await page.screenshot({ path: info.outputPath("noch-im-raum.png"), fullPage: true });
    await page.getByRole("button", { name: `Zurück in Raum ${own}` }).tap();
    await lobby(own);
    // The back gesture leads there as well.
    await page.goto(`/?raum=${next.code}`);
    await expect(page.getByText(`Du bist noch in Raum ${own}.`)).toBeVisible();
    await page.goBack();
    await lobby(own);
    await page.goto(`/?raum=${next.code}`);
    await page.getByRole("button", { name: "Raum beitreten", exact: true }).tap();
    await lobby(next.code);
    await page.reload();
    await lobby(next.code);
  } finally { hosts.forEach(host => host.disconnect()); }
});

test("Unvollständiger Link öffnet das Startmenü, ein geschlossener Raum nennt den Grund", async ({ page }) => {
  await page.goto("/?raum=AB1");
  await expect(page.getByRole("button", { name: /Online spielen/ })).toBeVisible();
  await page.goto("/?raum=ZZZZZ");
  await selectEntryCharacter(page, "TheGoldenSchmidt");
  await page.getByRole("button", { name: "Raum beitreten", exact: true }).tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Raumcode" })).toHaveValue("ZZZZZ");
  await page.getByRole("button", { name: "Zurück", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Online spielen" })).toBeVisible();
});

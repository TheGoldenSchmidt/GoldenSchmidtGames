import { selectLobbyGame, selectWorkshopMini } from "./select-lobby-game";
import { selectEntryCharacter } from "./select-entry-character";
import { test, expect, type Page } from "@playwright/test";
import { botRoomMini, matchStarted, onlineSession } from "./party-session";
import type { MatchState } from "../../shared/matches/types";
import type { QuickDrawGame } from "../../shared/matches/quickDraw";
import type { TrailsGame } from "../../shared/matches/lightTrails";
import type { PongGame } from "../../shared/matches/neonPong";
import type { TankGame } from "../../shared/matches/tankTrouble";
import type { BombGame } from "../../shared/matches/bombArena";
import type { LavaGame } from "../../shared/matches/floorIsLava";
import type { ParcoursGame } from "../../shared/matches/parcours";
import type { RingGame } from "../../shared/matches/ringCore";
import type { RunGame } from "../../shared/matches/chaosRun";
import { AM, solveAim, WEATHERS, windAt, type ArrowGame } from "../../shared/matches/arrowMasters";
import type { TowerGame } from "../../shared/matches/towerTumble";
import type { HookGame } from "../../shared/matches/hookWars";
import type { RacerGame } from "../../shared/matches/neonRacer";
import type { SnowGame } from "../../shared/matches/snowball";
import type { KombatGame } from "../../shared/matches/goldenKombat";
import type { FightGame } from "../../shared/matches/schulterkampf";
import { CHARACTERS } from "../../shared/characters";
import { miniPool } from "../../shared/minigameCatalog";

/**
 * Neue Match-Minispiele: nur Smartphone (Projekt `phone`). Diese Fälle prüfen die eigenen Welten der
 * App und spielen deshalb die Web-Ansicht (`onlineSession(…, web = true)`); Unity: `unity-*.spec.ts`.
 */

test("Lobby: Rundenzahl aus fertigen Minispielen, Minispiel in Bearbeitung und 320 Pixel ohne Überlauf", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).click();
  await page.getByRole("button", { name: /^Raum erstellen/ }).click();
  await selectEntryCharacter(page, "TheGoldenSchmidt");
  await page.getByRole("button", { name: "Neuen Raum erstellen" }).click();
  await selectLobbyGame(page, "goldenschmidt");
  // Höchstens so viele Runden wie fertige Minispiele (jeder Parcours-Lauf einzeln).
  await expect(page.getByRole("combobox", { name: "Anzahl Minispiele" }).locator("option")).toHaveCount(miniPool(2).length);
  await selectWorkshopMini(page, "Arrow Masters");
  await expect(page.getByRole("combobox", { name: "Minispiel", exact: true })).toHaveValue("arrows");
  await selectLobbyGame(page, "party");
  await expect(page.locator(".lobby-settings").getByRole("checkbox")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("lobby-320.png"), fullPage: true });
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`Quick Draw: Anleitung, Countdown, Schuss per Tipp und Ergebnis (${reducedMotion})`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion });
    const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
    const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "quickdraw" }, undefined, true);
    try {
      await expect(page.getByRole("heading", { name: "Quick Draw", exact: true })).toBeVisible();
      await expect(page.getByText(/Fehlstart/).first()).toBeVisible();
      await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
      await session.action({ type: "ready" }, session.ids[1]);
      await expect(page.locator(".match-stage canvas")).toBeVisible();
      await expect(page.locator(".match-countdown")).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`countdown-${reducedMotion}.png`) });
      await matchStarted(page);
      const trigger = page.getByRole("button", { name: "Ziehen und schießen", exact: true });
      await expect(trigger).toBeEnabled();
      // Warten, bis die Autorität das Signal freigibt, dann wie ein Mensch reagieren.
      const signal = async () => ((await session.state()).partyGame!.mini!.match as MatchState<QuickDrawGame>).game.rounds[0].signalAt;
      await expect.poll(signal, { timeout: 8000, intervals: [50] }).toBeGreaterThan(0);
      await page.waitForTimeout(250);
      await page.screenshot({ path: testInfo.outputPath(`signal-${reducedMotion}.png`) });
      await trigger.tap();
      await expect(trigger).toBeDisabled();
      await expect.poll(async () => {
        const g = ((await session.state()).partyGame!.mini!.match as MatchState<QuickDrawGame>).game;
        return g.rounds[0].resolvedAt !== undefined || Boolean(g.rounds[0].shots[session.ids[0]]);
      }).toBe(true);
      const own = async () => ((await session.state()).partyGame!.mini!.match as MatchState<QuickDrawGame>).game.rounds[0].shots[session.ids[0]];
      await expect.poll(async () => (await own())?.early).toBe(false);
      // Die zweite Person gibt auf: das Duell endet, Ergebnis und Rückkehr.
      await session.action({ type: "finish" }, session.ids[1]);
      await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
      await expect(page.getByRole("list", { name: "Minispielergebnis", exact: true })).toContainText("Bestzeit");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`result-${reducedMotion}.png`), fullPage: true });
      // Online rooms return to their lobby after the game.
      await page.getByRole("button", { name: "Zurück zur Lobby", exact: true }).tap();
      await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
      expect(errors).toEqual([]);
    } finally { session.close(); }
  });
}

// Intro sequence: a few seconds of the level with bots, only on this phone; afterwards the picture with a replay button.
for (const motion of ["no-preference", "reduce"] as const) test(`Intro-Spielszene (${motion}): Floor is Lava zeigt das Level mit Bots, ohne den Raum zu berühren`, async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: motion });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "lava" }, undefined, true);
  try {
    const teaser = page.locator(".mini-teaser"), replay = teaser.getByRole("button", { name: "Spielszene ansehen", exact: true });
    const height = (await teaser.boundingBox())!.height;
    // With reduced motion it plays only on request.
    if (motion === "reduce") { await expect(teaser).toHaveAttribute("data-state", "done"); await replay.tap(); }
    await expect(teaser).toHaveAttribute("data-state", "playing", { timeout: 30000 });
    await expect(page.getByRole("img", { name: "Spielszene: Floor is Lava", exact: true })).toHaveAttribute("data-webgl", "ready");
    await page.waitForTimeout(2000);
    await page.screenshot({ path: testInfo.outputPath(`teaser-lava-${motion}.png`) });
    // Played on this phone only: the room still waits in the intro, without a match.
    const g = (await session.state()).partyGame!;
    expect(g.phase).toBe("mini-intro"); expect(g.mini!.match).toBeUndefined();
    await expect(replay).toBeVisible({ timeout: 40000 });
    // Same height before, during and after: the buttons below never move.
    expect((await teaser.boundingBox())!.height).toBe(height);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Quick Draw: Übungsrunde mit allen im Raum, danach Fehlstart vor dem Signal", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "quickdraw" }, undefined, true);
  try {
    // Only the host starts the practice round: the same game with both people in the room, no bots.
    await page.getByRole("button", { name: "Übungsrunde für alle starten", exact: true }).tap();
    await expect(page.locator(".match-stage canvas")).toBeVisible();
    await expect(page.locator(".match-standings li")).toHaveCount(2);
    await expect(page.locator(".match-hud h2")).toContainText("Übung · zählt nicht");
    expect((await session.state()).partyGame!.mini!.match!.players.map(p => [p.id, p.bot])).toEqual(session.ids.map(id => [id, undefined]));
    await page.screenshot({ path: testInfo.outputPath("practice.png") });
    // Full screen: the host ends the practice round for everyone through the minigame menu.
    await page.locator(".match-menu summary").tap();
    await page.getByRole("button", { name: "Übung für alle beenden", exact: true }).tap();
    await expect(page.getByText("Übungsrunde vorbei", { exact: false })).toBeVisible();
    expect((await session.state()).partyGame!.competition!.history).toEqual([]);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await page.getByRole("button", { name: "Ziehen und schießen", exact: true }).tap();
    const round = async () => ((await session.state()).partyGame!.mini!.match as MatchState<QuickDrawGame>).game.rounds[0];
    await expect.poll(async () => (await round()).shots[session.ids[0]]?.early).toBe(true);
    await expect.poll(async () => (await round()).winners).toEqual([session.ids[1]]);
    await expect(page.locator(".match-feedback")).toContainText(/Fehlstart|Treffer|Kein gültiger/);
  } finally { session.close(); }
});

test("Übungsrunde: Noch eine Übungsrunde startet ein frisches Spiel mit neuer Bühne", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "trails" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Übungsrunde für alle starten", exact: true }).tap();
    await matchStarted(page);
    // The other person leaves the practice: it ends for everyone and nothing counts.
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByText("Übungsrunde vorbei", { exact: false })).toBeVisible();
    expect((await session.state()).partyGame!.competition!.history).toEqual([]);
    await page.getByRole("button", { name: "Noch eine Übungsrunde starten", exact: true }).tap();
    // New stage: countdown, no old result, the first heat again.
    await expect(page.locator(".match-done")).toHaveCount(0);
    await expect(page.locator(".match-countdown")).toBeVisible();
    await matchStarted(page);
    await expect(page.locator(".match-hud p[role=status]")).toContainText(/Durchgang 1/);
    expect((await session.state()).partyGame!.mini!.practice).toMatchObject({ active: true, rounds: 2 });
    await page.screenshot({ path: testInfo.outputPath("practice-again.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Light Trails: Stick und Halteknöpfe lenken den eigenen Gleiter stufenlos", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "trails" }, undefined, true);
  try {
    await expect(page.getByRole("heading", { name: "Light Trails", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const rider = async () => ((await session.state()).partyGame!.mini!.match as MatchState<TrailsGame>).game.riders[session.ids[0]];
    const start = await rider();
    // Stick towards the field centre: the heading changes smoothly (not by 90°).
    const stick = (await page.getByRole("group", { name: "Bewegungsstick" }).boundingBox())!;
    const cx = stick.x + stick.width / 2, cy = stick.y + stick.height / 2, dx = 15 - start.x, dy = 24 - start.y, n = Math.hypot(dx, dy) || 1;
    await page.mouse.move(cx, cy); await page.mouse.down();
    await page.mouse.move(cx + dx / n * 40, cy + dy / n * 40, { steps: 3 });
    await expect.poll(async () => Math.abs(Math.atan2(Math.sin((await rider()).a - start.a), Math.cos((await rider()).a - start.a))), { timeout: 3000 }).toBeGreaterThan(.3);
    await page.mouse.up();
    // Holding "Links" turns left for as long as it is held.
    const left = (await page.getByRole("button", { name: "Links", exact: true }).boundingBox())!;
    const before = (await rider()).a;
    await page.mouse.move(left.x + left.width / 2, left.y + left.height / 2); await page.mouse.down();
    await expect.poll(async () => Math.atan2(Math.sin(before - (await rider()).a), Math.cos(before - (await rider()).a)), { timeout: 3000 }).toBeGreaterThan(.3);
    await page.mouse.up();
    await page.screenshot({ path: testInfo.outputPath("trails.png") });
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const players of [2, 4] as const) test(`Neon Pong ${players === 2 ? "1v1" : "2v2"}: Finger zieht den eigenen Schläger, eigenes Tor unten`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const characters = CHARACTERS.slice(0, players).map(c => c.id);
  const session = await onlineSession(page, false, characters, false, "free-minigame", { miniId: "pong" });
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    for (const id of session.ids.slice(1)) await session.action({ type: "ready" }, id);
    await matchStarted(page);
    const slider = page.getByRole("slider", { name: "Schläger bewegen" }), box = (await slider.boundingBox())!;
    const paddle = async () => ((await session.state()).partyGame!.mini!.match as MatchState<PongGame>).game.paddles.find(p => p.id === session.ids[0])!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + 4, box.y + box.height / 2, { steps: 5 });
    await expect.poll(async () => { const p = await paddle(); return Math.abs(p.x - p.min) < .2; }, { timeout: 4000 }).toBe(true);
    await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
    await expect.poll(async () => { const p = await paddle(); return Math.abs(p.x - p.max) < .2; }, { timeout: 4000 }).toBe(true);
    await expect(page.getByRole("status").filter({ hasText: players === 4 ? "2 gegen 2" : "noch" }).first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`pong-${players}.png`) });
    for (const id of session.ids.slice(1)) if ((await session.state()).partyGame!.phase === "mini-play") await session.action({ type: "finish" }, id);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});


/** Swipes horizontally across the camera area and returns how far the chase camera turned (radians). */
async function swipeCamera(page: import("@playwright/test").Page, area: { x: number; y: number }, dx = 120) {
  const world = page.locator(".match-world"), before = Number(await world.getAttribute("data-yaw"));
  await page.mouse.move(area.x, area.y); await page.mouse.down();
  await page.mouse.move(area.x + dx, area.y, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(150);
  return Number(await world.getAttribute("data-yaw")) - before;
}

for (const motion of ["no-preference", "reduce"] as const) test(`Tank Trouble 2.5D (${motion}): Figuren in den Panzern, Stick fährt, Laser beim Zielen, Loslassen schießt`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "tanks" }, undefined, true);
  try {
    // Web view from above (set by the session before the page loaded).
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready");
    const chosen = Object.fromEntries((await session.state()).partyGame!.players.map(p => [p.id, p.characterId]));
    await expect.poll(async () => JSON.parse(await world.getAttribute("data-figures") ?? "{}")).toEqual(chosen);
    const tank = async () => ((await session.state()).partyGame!.mini!.match as MatchState<TankGame>).game.tanks[session.ids[0]];
    const start = await tank();
    const stick = page.getByRole("group", { name: "Bewegungsstick" }), box = (await stick.boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2, toCentre = Math.sign(5.6 - start.x) || 1;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 40 * toCentre, cy - 10, { steps: 3 });
    await expect.poll(async () => Math.hypot((await tank()).x - start.x, (await tank()).y - start.y), { timeout: 4000 }).toBeGreaterThan(.3);
    await page.mouse.up();
    await expect(world).toHaveAttribute("data-laser", "off");
    const aim = page.getByRole("group", { name: "Zielen und schießen" }), area = (await aim.boundingBox())!;
    await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2); await page.mouse.down();
    // Aim into the field (towards its centre) so laser and bullet are visible.
    const here = await tank(), ax = Math.sign(5.6 - here.x) || 1, ay = Math.sign(8.8 - here.y) || 1;
    await page.mouse.move(area.x + area.width / 2 + 50 * ax, area.y + area.height / 2 + 15 * ay, { steps: 3 });
    await expect(world).toHaveAttribute("data-laser", "on");
    await page.screenshot({ path: testInfo.outputPath(`tanks-3d-aim-${motion}.png`) });
    await page.mouse.up();
    await expect.poll(async () => (await tank()).lastShot, { timeout: 4000 }).toBeGreaterThan(0);
    await expect(world).toHaveAttribute("data-laser", "off");
    await page.waitForTimeout(250);
    await page.screenshot({ path: testInfo.outputPath(`tanks-3d-shot-${motion}.png`) });
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const motion of ["no-preference", "reduce"] as const) test(`Tank Trouble – Turmsicht (${motion}): Kamera hinter dem Panzer, Stick und Zielen relativ zur Kamera, Schuss`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "tanks" }, undefined, true);
  try {
    // Turmsicht is Tank Trouble in 3rd person, here with the app's own web rendering (the host picks in the intro).
    await page.getByRole("group", { name: "Variante" }).getByRole("button", { name: /Web/ }).tap();
    await page.getByRole("group", { name: "Ansicht" }).getByRole("button", { name: /3rd Person/ }).tap();
    await expect(page.getByRole("group", { name: "Ansicht" }).getByRole("button", { name: /3rd Person/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready");
    await expect(world).toHaveAttribute("data-camera", "chase");
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<TankGame>;
    const own = async () => (await match()).players.find(p => p.id === session.ids[0])!.input;
    /** Cosine between a field direction and the camera's view direction. */
    const forward = async (x: number, y: number) => { const yaw = Number(await world.getAttribute("data-yaw")); return (x * Math.sin(yaw) - y * Math.cos(yaw)) / (Math.hypot(x, y) || 1); };
    // Stick up = drive where the camera looks.
    const stick = (await page.getByRole("group", { name: "Bewegungsstick" }).boundingBox())!;
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2); await page.mouse.down();
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2 - 45, { steps: 3 });
    await expect.poll(async () => { const input = await own(); return forward(input.x, input.y); }, { timeout: 3000 }).toBeGreaterThan(.9);
    await page.mouse.up();
    // Swiping on the upper right turns the camera – also while the left thumb holds the stick.
    const stage = (await page.locator(".match-stage").boundingBox())!;
    expect(Math.abs(await swipeCamera(page, { x: stage.x + stage.width - 130, y: stage.y + stage.height * .2 }, 100))).toBeGreaterThan(.4);
    {
      const pad = (await page.getByRole("group", { name: "Bewegungsstick" }).boundingBox())!, client = await page.context().newCDPSession(page);
      const sx = pad.x + pad.width / 2, sy = pad.y + pad.height / 2, cx = stage.x + stage.width - 130, cy = stage.y + stage.height * .2;
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number; id: number }[]) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(p => ({ x: p.x, y: p.y, id: p.id })) });
      const before = Number(await world.getAttribute("data-yaw"));
      await touch("touchStart", [{ x: sx, y: sy, id: 1 }]);
      await touch("touchMove", [{ x: sx, y: sy - 40, id: 1 }]);
      await touch("touchStart", [{ x: sx, y: sy - 40, id: 1 }, { x: cx, y: cy, id: 2 }]);
      for (let k = 1; k <= 6; k++) await touch("touchMove", [{ x: sx, y: sy - 40, id: 1 }, { x: cx + k * 18, y: cy, id: 2 }]);
      await expect.poll(async () => { const input = await own(); return Math.hypot(input.x, input.y); }, { timeout: 3000 }).toBeGreaterThan(.5);
      await touch("touchEnd", []);
      expect(Math.abs(Number(await world.getAttribute("data-yaw")) - before)).toBeGreaterThan(.3);
    }
    // Drag up on the right half = aim ahead; release fires.
    const aim = (await page.getByRole("group", { name: "Zielen und schießen" }).boundingBox())!;
    await page.mouse.move(aim.x + aim.width / 2, aim.y + aim.height / 2); await page.mouse.down();
    await page.mouse.move(aim.x + aim.width / 2, aim.y + aim.height / 2 - 60, { steps: 3 });
    await expect(world).toHaveAttribute("data-laser", "on");
    await expect.poll(async () => { const input = await own(); return forward(input.ax, input.ay); }, { timeout: 3000 }).toBeGreaterThan(.9);
    await page.screenshot({ path: testInfo.outputPath(`tankview-aim-${motion}.png`) });
    await page.mouse.up();
    await expect.poll(async () => (await match()).game.tanks[session.ids[0]].lastShot, { timeout: 4000 }).toBeGreaterThan(0);
    // This device only receives what the own tank sees: the opponent is there only with a free line of sight.
    const view = await match(), mine = view.game.tanks[session.ids[0]], other = view.game.tanks[session.ids[1]];
    if (other) expect(Math.hypot(other.x - mine.x, other.y - mine.y)).toBeLessThanOrEqual(6.01);
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const motion of ["no-preference", "reduce"] as const) test(`Bomb Arena 2.5D (${motion}): Figuren im 3D-Feld, Stick läuft, Bombe zerstört Kisten`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "bombs" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready");
    // The chosen figures of both players stand in the field.
    const chosen = Object.fromEntries((await session.state()).partyGame!.players.map(p => [p.id, p.characterId]));
    await expect.poll(async () => JSON.parse(await world.getAttribute("data-figures") ?? "{}")).toEqual(chosen);
    await expect(page.locator(".match-canvas")).toHaveCount(0);
    const game = async () => ((await session.state()).partyGame!.mini!.match as MatchState<BombGame>).game;
    await page.getByRole("button", { name: "Bombe", exact: true }).tap();
    await expect.poll(async () => (await game()).bombs.filter(b => b.owner === session.ids[0]).length).toBe(1);
    const start = (await game()).bombers[session.ids[0]];
    const stick = page.getByRole("group", { name: "Bewegungsstick" }), box = (await stick.boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    // Vom Start (1,1) führt der freie Weg nach rechts oder unten.
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 45, cy, { steps: 3 });
    await expect.poll(async () => (await game()).bombers[session.ids[0]].cx !== start.cx, { timeout: 4000 }).toBe(true);
    await page.mouse.up();
    await page.screenshot({ path: testInfo.outputPath(`bombs-3d-${motion}.png`) });
    // The bomb goes off after its fuse; flames burn only briefly, so wait for the bomb to vanish.
    await expect.poll(async () => (await game()).bombs.filter(b => b.owner === session.ids[0]).length, { timeout: 4000 }).toBe(0);
    await page.screenshot({ path: testInfo.outputPath(`bombs-3d-boom-${motion}.png`) });
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const [miniId, name] of [["bombs", "Bomb Arena"], ["tanks", "Tank Trouble"], ["lava", "Floor is Lava"], ["sumo", "Sumo Smash"], ["bumpercars", "Bumper Mayhem"], ["chaosrun", "Chaos Run"]] as const) test(`${name} 2.5D mit sechs Figuren: alle stehen im Feld, Zeichenaufwand bleibt begrenzt`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const six = ["rig_max", "rig_sonnenschmied", "lab_goldie_forge", "lab_max_forge", "lab_kroesus", "lab_schmidt_forge"] as const;
  const session = await onlineSession(page, false, [...six], false, "free-minigame", { miniId }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    for (const other of session.ids.slice(1)) await session.action({ type: "ready" }, other);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect.poll(async () => { const looks = Object.values(JSON.parse(await world.getAttribute("data-figures") ?? "{}")) as string[]; return looks.sort(); }, { timeout: 20000 })
      .toEqual([...six].sort());
    // Measure while all figures are still on the field (in Floor is Lava idle players soon sink): the field alone takes 6 to 12 calls.
    let calls = 0;
    await expect.poll(async () => calls = Number(await world.getAttribute("data-draw-calls")), { timeout: 5000 }).toBeGreaterThan(20);
    const triangles = Number(await world.getAttribute("data-triangles"));
    console.log(`${name} 2.5D, six figures:`, { calls, triangles });
    expect(calls).toBeLessThan(180);
    await page.screenshot({ path: testInfo.outputPath(`${miniId}-3d-six.png`) });
    for (const other of session.ids.slice(1)) await session.action({ type: "finish" }, other);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const [miniId, name] of [["bombs", "Bomb Arena"], ["tanks", "Tank Trouble"], ["lava", "Floor is Lava"], ["sumo", "Sumo Smash"], ["bumpercars", "Bumper Mayhem"], ["chaosrun", "Chaos Run"]] as const) test(`${name} ohne WebGL: die 2D-Fläche übernimmt, das Spiel läuft bis zum Ergebnis`, async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (original as (...a: unknown[]) => RenderingContext | null).call(this, kind, ...rest);
    } as typeof original;
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-canvas")).toBeVisible();
    await expect(page.locator(".match-world")).toHaveCount(0);
    if (miniId === "bombs") {
      await page.getByRole("button", { name: "Bombe", exact: true }).tap();
      await expect.poll(async () => ((await session.state()).partyGame!.mini!.match as MatchState<BombGame>).game.bombs.length).toBe(1);
    }
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

/** Floor is Lava online against an idle opponent: one life per round, so rounds end after about 4 s. */
async function lavaSession(page: Page, motion: "no-preference" | "reduce") {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "lava" }, undefined, true);
  await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
  await session.action({ type: "ready" }, session.ids[1]);
  await matchStarted(page);
  const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<LavaGame>;
  const me = async () => (await match()).game.runners[session.ids[0]];
  /** Waits until the own figure is in play, at most `within` ms after a round started. */
  const inPlay = async (within = Infinity) => { await expect.poll(async () => { const m = await match(); return m.game.phase === "play" && m.game.runners[session.ids[0]].alive && m.time - m.game.roundStart < within; }, { timeout: 20000, intervals: [100] }).toBe(true); return me(); };
  return { session, match, me, inPlay };
}

for (const motion of ["no-preference", "reduce"] as const) test(`Floor is Lava 2.5D (${motion}): Figuren auf Tempelplatten, Verfolgerkamera, Übersicht und Wischen`, async ({ page }, testInfo) => {
  const { session, match, inPlay } = await lavaSession(page, motion);
  try {
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready");
    const chosen = Object.fromEntries((await session.state()).partyGame!.players.map(p => [p.id, p.characterId]));
    await expect.poll(async () => JSON.parse(await world.getAttribute("data-figures") ?? "{}")).toEqual(chosen);
    // Chase camera while the own figure is in the game. A round lasts only a few seconds here (one life, idle
    // opponent), so each check runs right at the start of a round and is retried in the next one if the round ended.
    const own = async () => (await match()).players.find(p => p.id === session.ids[0])!.input;
    const overview = page.getByRole("button", { name: "Übersicht", exact: true });
    const stage = (await page.locator(".match-stage").boundingBox())!, pad = (await page.getByRole("group", { name: "Bewegungsstick" }).boundingBox())!;
    const done = { chase: false, stick: false, toggle: false, swipe: false };
    for (let attempt = 0; attempt < 4 && !Object.values(done).every(Boolean); attempt++) {
      await inPlay(2500);
      // The page learns about the new round a moment after the authority.
      done.chase ||= await expect(world).toHaveAttribute("data-camera", "chase", { timeout: 1500 }).then(() => true, () => false);
      if (!done.stick) {
        // The stick is relative to the camera: up runs where the camera looks.
        await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await page.mouse.down();
        await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2 - 45, { steps: 3 });
        done.stick = await expect.poll(async () => { const yaw = Number(await world.getAttribute("data-yaw")), input = await own(); return input.x * Math.sin(yaw) - input.y * Math.cos(yaw); }, { timeout: 1500 }).toBeGreaterThan(.9).then(() => true, () => false);
        await page.mouse.up();
        if (done.stick) await page.screenshot({ path: testInfo.outputPath(`lava-3d-chase-${motion}.png`) });
      }
      if (!done.toggle) {
        await overview.tap({ force: true });
        const off = await expect(world).toHaveAttribute("data-camera", "overview", { timeout: 1500 }).then(() => true, () => false) && await overview.getAttribute("aria-pressed") === "true";
        await overview.tap({ force: true });
        done.toggle = off && await expect(world).toHaveAttribute("data-camera", "chase", { timeout: 1500 }).then(() => true, () => false);
      }
      if (!done.swipe && await world.getAttribute("data-camera") === "chase") {
        // Swiping on the free stage turns the camera (hint until the first swipe).
        done.swipe = Math.abs(await swipeCamera(page, { x: stage.x + 60, y: stage.y + stage.height * .45 })) > .5;
      }
    }
    expect(done).toEqual({ chase: true, stick: true, toggle: true, swipe: true });
    await expect(page.getByText("wischen: Kamera drehen")).toHaveCount(0);
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
  } finally { session.close(); }
});

for (const motion of ["no-preference", "reduce"] as const) test(`Floor is Lava 2.5D (${motion}): Schubsen, Springen, Durchfallen und Lava ohne Rückkehr in der Übungsrunde`, async ({ page }, testInfo) => {
  // Alone against a bot: the host starts a practice round in the web view, the bot practises along like in the real game.
  // The buttons' cooldown ring shows accepted actions. Software rendering of the full-screen 3D view is slow here; the practice may need a second round.
  test.setTimeout(150000);
  await page.emulateMedia({ reducedMotion: motion });
  await botRoomMini(page, "lava", true);
  await page.getByRole("button", { name: "Übungsrunde für alle starten", exact: true }).tap();
  const status = page.locator(".match-hud p[role=status]");
  await expect(page.locator(".match-countdown")).toHaveCount(0, { timeout: 15000 });
  // One life per round: a round ends as soon as the own figure is in the lava, so act at the start of a round.
  // A slow page may miss every chance in the short practice: then the host starts another practice round.
  const again = page.getByRole("button", { name: "Noch eine Übungsrunde starten", exact: true });
  const cooling = async (name: string) => { const button = page.getByRole("button", { name, exact: true }); await expect.poll(async () => { if (await again.count()) { await again.tap(); return false; } if (!await button.count()) return false; if (await button.evaluate(e => e.classList.contains("is-cooling"))) return true; await button.tap({ force: true }); return false; }, { timeout: 45000, intervals: [100] }).toBe(true); };
  await cooling("Schubsen");
  await cooling("Springen");
  await page.screenshot({ path: testInfo.outputPath(`lava-practice-actions-${motion}.png`) });
  // Standing still: the slab crumbles, the figure drops a floor and finally lands in the lava – out until the next round.
  await expect(status).toContainText("raus", { timeout: 15000 });
  await page.screenshot({ path: testInfo.outputPath(`lava-practice-out-${motion}.png`) });
  // No return within the round; the next round (if any) brings the figure back into play.
  const round = Number((await status.textContent())!.match(/Runde (\d)/)![1]);
  if (round < 3) await expect(status).toContainText(new RegExp(`Runde ${round + 1}/3 · \\d+ s · Etage`), { timeout: 15000 });
});

for (const motion of ["no-preference", "reduce"] as const) test(`Sumo Smash 2.5D (${motion}): animierte Figuren, Kamera rahmt alle, Stoß`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "sumo" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 15000 });
    await expect.poll(async () => Object.keys(JSON.parse(await world.getAttribute("data-figures") ?? "{}")).sort()).toEqual([...session.ids].sort());
    const fighter = async () => ((await session.state()).partyGame!.mini!.match as MatchState<RingGame>).game.fighters[session.ids[0]];
    const start = await fighter();
    // Walk towards the centre, then dash.
    const stick = page.getByRole("group", { name: "Bewegungsstick" }), box = (await stick.boundingBox())!;
    const len = Math.hypot(start.x, start.y) || 1;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - start.x / len * 40, box.y + box.height / 2 - start.y / len * 40, { steps: 3 });
    await expect.poll(async () => Math.hypot((await fighter()).x - start.x, (await fighter()).y - start.y), { timeout: 4000 }).toBeGreaterThan(.4);
    await page.screenshot({ path: testInfo.outputPath(`sumo-3d-walk-${motion}.png`) });
    await page.getByRole("button", { name: "Stoß", exact: true }).tap();
    await expect.poll(async () => (await fighter()).actionAt, { timeout: 3000 }).toBeGreaterThan(0);
    await page.mouse.up();
    await page.waitForTimeout(200);
    await page.screenshot({ path: testInfo.outputPath(`sumo-3d-dash-${motion}.png`) });
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const [miniId, name] of [["sumo", "Sumo Smash"], ["bombs", "Bomb Arena"]] as const) test(`${name}: gewählte Figuren mit nachgeladenem Modell stehen im Spiel`, async ({ page }, testInfo) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, ["lab_lil_forge", "lab_mili"], false, "free-minigame", { miniId }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 20000 });
    await expect.poll(async () => JSON.parse(await world.getAttribute("data-figures") ?? "{}"), { timeout: 20000 }).toEqual({ [session.ids[0]]: "lab_lil_forge", [session.ids[1]]: "lab_mili" });
    await expect.poll(async () => Number(await world.getAttribute("data-frames")), { timeout: 5000 }).toBeGreaterThan(20);
    await page.screenshot({ path: testInfo.outputPath(`${miniId}-rigged-choice.png`) });
    expect(errors).toEqual([]);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const [miniId, button] of [["sumo", "Stoß"], ["bumpercars", "Turbo"]] as const) test(`${miniId === "sumo" ? "Sumo Smash" : "Bumper Mayhem"}: Stick bewegt, ${button}-Knopf löst die Aktion aus`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const me = async () => ((await session.state()).partyGame!.mini!.match as MatchState<RingGame>).game.fighters[session.ids[0]];
    const start = await me();
    const stick = page.getByRole("group", { name: "Bewegungsstick" }), box = (await stick.boundingBox())!;
    // Richtung Mitte steuern (Start oben am Ring).
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40, { steps: 3 });
    await expect.poll(async () => Math.hypot((await me()).x - start.x, (await me()).y - start.y), { timeout: 4000 }).toBeGreaterThan(.4);
    await page.getByRole("button", { name: button, exact: true }).tap();
    await expect.poll(async () => (await me()).actionAt, { timeout: 3000 }).toBeGreaterThan(0);
    await page.mouse.up();
    await page.screenshot({ path: testInfo.outputPath(`${miniId}.png`) });
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const motion of ["no-preference", "reduce"] as const) test(`Chaos Run 2.5D (${motion}): Figuren in eigenen Spuren, Tippen springt, wischen rutscht, Fortschritt läuft`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "chaosrun" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 20000 });
    await expect.poll(async () => Object.keys(JSON.parse(await world.getAttribute("data-figures") ?? "{}")).sort(), { timeout: 20000 }).toEqual([...session.ids].sort());
    const me = async () => ((await session.state()).partyGame!.mini!.match as MatchState<RunGame>).game.runners[session.ids[0]];
    const zone = page.getByRole("group", { name: /Tippen zum Springen/ }), box = (await zone.boundingBox())!;
    await zone.tap({ position: { x: box.width / 2, y: box.height / 3 } });
    await expect.poll(async () => (await me()).jumpAt, { timeout: 3000 }).toBeGreaterThan(0);
    await page.waitForTimeout(900);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3 + 60, { steps: 4 }); await page.mouse.up();
    await expect.poll(async () => (await me()).slideUntil, { timeout: 3000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await me()).best, { timeout: 3000 }).toBeGreaterThan(5);
    await page.screenshot({ path: testInfo.outputPath(`chaosrun-3d-${motion}.png`) });
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

test("Arrow Masters: aus eigener Sicht spannen, zielen und treffen, danach zeigt die Auswertung alle Treffer", async ({ page }, testInfo) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "arrows" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const [me, other] = session.ids, match = async () => (await session.state()).partyGame!.mini!.match as MatchState<ArrowGame>, game = async () => (await match()).game;
    const world = page.locator(".match-world"), area = page.getByRole("group", { name: "Bogen spannen und zielen" });
    await expect(world).toHaveAttribute("data-webgl", "ready");
    const { conditions } = await game(), weather = WEATHERS[conditions.weather].name;
    expect((await game()).round).toBe(1);
    await expect.poll(async () => (await game()).phase, { timeout: 15000 }).toBe("aim");
    await expect(page.locator(".bow-info")).toContainText(`${conditions.distance} m`); await expect(page.locator(".bow-info")).toContainText(weather);
    await expect(world).toHaveAttribute("data-weather", conditions.weather);
    const box = (await area.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height * .6;

    // Tapping only does not shoot.
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up();
    await expect(page.getByText("Länger halten, bis der Bogen gespannt ist")).toBeVisible();
    expect((await game()).archers[me].shots).toBe(0);

    // Holding draws the bow; the sight is dragged until it lies where the wind and the distance want it.
    await page.mouse.down(); await expect(world).toHaveAttribute("data-camera", "sight");
    await expect(page.locator(".bow-sight")).toHaveClass(/is-full/);
    let px = x, py = y, off = Infinity;
    for (let i = 0; i < 9 && off > .012; i++) {
      const s = await match(), input = s.players.find(p => p.id === me)!.input, goal = solveAim(conditions, windAt(conditions, s.time)), dx = goal.yaw - input.ax * AM.aimRange, dy = goal.pitch - input.ay * AM.aimRange;
      off = Math.hypot(dx, dy); if (off <= .012) break;
      px += dx * 1900; py -= dy * 1900; await page.mouse.move(px, py, { steps: 6 }); await page.waitForTimeout(250);
    }
    await page.screenshot({ path: testInfo.outputPath("arrows-aim.png") });
    await page.mouse.up();
    await expect.poll(async () => (await game()).arrows.filter(a => a.owner === me && a.landed).length, { timeout: 5000 }).toBe(1);
    const [first] = (await game()).arrows.filter(a => a.owner === me);
    expect(first.points, "gezielt getroffen").toBeGreaterThan(0);
    await expect(page.getByRole("img", { name: `Deine Treffer: ${first.points}` })).toBeVisible();

    // The other one shoots three arrows: hidden until the own ones are used up.
    let seq = 1;
    for (let n = 1; n <= 3; n++) {
      const s = await match(), aim = solveAim(conditions, windAt(conditions, s.time));
      await session.control(other, { x: 0, y: 0, ax: aim.yaw / AM.aimRange, ay: aim.pitch / AM.aimRange, ha: false, hb: false, ca: 0, cb: 0, cn: n, n: 100 }, seq++); await page.waitForTimeout(700);
    }
    expect((await game()).archers[other].shots).toBe(3);
    expect((await game()).arrows.some(a => a.owner === other), "fremde Pfeile verraten den Wind nicht").toBe(false);
    for (let n = 2; n <= 3; n++) {
      await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up();
      await expect.poll(async () => (await game()).archers[me].shots).toBe(n);
    }
    const board = page.locator(".bow-board");
    await expect(board).toBeVisible({ timeout: 15000 }); await expect(board.getByRole("heading", { name: /^Durchgang 1/ })).toBeVisible(); await expect(board.getByRole("listitem")).toHaveCount(2);
    await expect(world).toHaveAttribute("data-camera", "target"); await expect(world).toHaveAttribute("data-arrows", "6");
    const after = await game(); expect(after.points[me]).toBe(after.arrows.filter(a => a.owner === me).reduce((sum, a) => sum + a.points, 0));
    await page.screenshot({ path: testInfo.outputPath("arrows-board.png") });

    // The next round has another distance and other weather.
    await expect.poll(async () => (await game()).round, { timeout: 15000 }).toBe(2);
    const next = (await game()).conditions; expect(next.distance).not.toBe(conditions.distance); expect(next.weather).not.toBe(conditions.weather);
    await expect(page.locator(".bow-card")).toContainText(`${next.distance} Meter`);
    await session.action({ type: "finish" }, other);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

test("Tower Tumble: alle bauen gleichzeitig, Pfeile verschieben, Drehen und Fallen setzen den Stein auf", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "tower" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const tower = async (id: string) => ((await session.state()).partyGame!.mini!.match as MatchState<TowerGame>).game.towers[id];
    await expect.poll(async () => (await tower(session.ids[0]))?.piece?.k, { timeout: 5000 }).toBeTruthy();
    expect((await tower(session.ids[1])).piece, "Beide bauen gleichzeitig").toBeTruthy();
    const start = (await tower(session.ids[0])).piece!;
    const commands = async () => ((await session.state()).partyGame!.mini!.match as MatchState<TowerGame>).players.find(p => p.id === session.ids[0])!.usedN;
    const before = await commands();
    // Three taps: one half cell each (rules test covers the exact positions; here the piece may land early on a slow machine).
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Links", exact: true }).tap();
    await expect.poll(commands, { timeout: 3000 }).toBe(before + 3);
    const moved = (await tower(session.ids[0])).piece;
    if (moved?.n === start.n) expect(moved.tx).toBeCloseTo(start.tx - 1.5, 5);
    // Holding repeats the step.
    const right = (await page.getByRole("button", { name: "Rechts", exact: true }).boundingBox())!;
    await page.mouse.move(right.x + right.width / 2, right.y + right.height / 2); await page.mouse.down();
    await expect.poll(commands, { timeout: 3000 }).toBeGreaterThan(before + 6);
    await page.mouse.up();
    await page.waitForTimeout(300); // a command sent just before release may still be on its way
    const settled = await commands(); await page.waitForTimeout(400);
    expect(await commands(), "Loslassen stoppt die Wiederholung").toBe(settled);
    const turned = (await tower(session.ids[0])).piece!.r;
    await page.getByRole("button", { name: "Drehen" }).tap();
    await expect.poll(async () => (await tower(session.ids[0])).piece!.r).toBe((turned + 1) % 4);
    await page.screenshot({ path: testInfo.outputPath("tower-aim.png") });
    // Hold the drop button until the piece has landed.
    const drop = page.getByRole("button", { name: "Fallen" }), d = (await drop.boundingBox())!;
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2); await page.mouse.down();
    await expect.poll(async () => (await tower(session.ids[0])).placed, { timeout: 5000 }).toBeGreaterThan(0);
    await page.mouse.up();
    await page.waitForTimeout(600);
    await page.screenshot({ path: testInfo.outputPath("tower-landed.png") });
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

test("Hook Wars: Stick läuft, rechts ziehen schießt den Haken, loslassen löst ihn", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "hooks" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const me = async () => ((await session.state()).partyGame!.mini!.match as MatchState<HookGame>).game.bots[session.ids[0]];
    const start = await me();
    const stick = page.getByRole("group", { name: "Bewegungsstick" }), box = (await stick.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 3 });
    await expect.poll(async () => (await me()).x - start.x, { timeout: 4000 }).toBeGreaterThan(.3);
    await page.mouse.up();
    // Haken nach rechts oben: Richtung des Ankers über der Startplattform.
    const pad = page.getByRole("group", { name: "Greifhaken zielen und halten" }), area = (await pad.boundingBox())!;
    await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2); await page.mouse.down();
    await page.mouse.move(area.x + area.width / 2 + 30, area.y + area.height / 2 - 60, { steps: 3 });
    await expect.poll(async () => (await me()).lastShot?.at ?? -1, { timeout: 4000 }).toBeGreaterThan(0);
    await page.screenshot({ path: testInfo.outputPath("hooks.png") });
    await page.mouse.up();
    await expect.poll(async () => (await me()).hook, { timeout: 3000 }).toBeUndefined();
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const motion of ["no-preference", "reduce"] as const) test(`Hindernis-Parcours Türenlotto (${motion}): Verfolgerkamera, Laufen, Springen, Hechten, Ducken, Festhalten`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "tuerenlotto" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 20000 });
    await expect(world).toHaveAttribute("data-camera", "chase");
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<ParcoursGame>;
    const me = async () => (await match()).game.racers[session.ids[0]];
    const start = await me();
    // Stick up runs forward along the course (the camera looks forward at the start).
    const stick = (await page.getByRole("group", { name: "Bewegungsstick" }).boundingBox())!;
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2); await page.mouse.down();
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2 - 45, { steps: 3 });
    await expect.poll(async () => (await me()).z - start.z, { timeout: 4000 }).toBeGreaterThan(1.5);
    await page.mouse.up();
    const stage = (await page.locator(".match-stage").boundingBox())!;
    expect(Math.abs(await swipeCamera(page, { x: stage.x + 60, y: stage.y + stage.height * .3 }))).toBeGreaterThan(.5);
    await page.getByRole("button", { name: "Springen", exact: true }).tap();
    await expect.poll(async () => (await match()).players.find(p => p.id === session.ids[0])!.usedA, { timeout: 3000 }).toBeGreaterThan(0);
    await page.screenshot({ path: testInfo.outputPath(`parcours-jump-${motion}.png`) });
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Hechten", exact: true }).tap();
    await expect.poll(async () => (await match()).players.find(p => p.id === session.ids[0])!.usedB, { timeout: 3000 }).toBeGreaterThan(0);
    await page.waitForTimeout(900);
    // Holding buttons: duck and hold on.
    for (const [name, key] of [["Ducken", "hb"], ["Festhalten", "ha"]] as const) {
      const b = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      await expect.poll(async () => (await match()).players.find(p => p.id === session.ids[0])!.input[key], { timeout: 3000 }).toBe(true);
      await page.mouse.up();
      await expect.poll(async () => (await match()).players.find(p => p.id === session.ids[0])!.input[key], { timeout: 3000 }).toBe(false);
    }
    await page.screenshot({ path: testInfo.outputPath(`parcours-run-${motion}.png`) });
    expect(Number(await world.getAttribute("data-draw-calls"))).toBeLessThan(300);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

for (const [miniId, name] of [["tuerenlotto", "Türenlotto"], ["kreiselkurs", "Kreiselkurs"], ["wippenwerk", "Wippenwerk"], ["glibberflut", "Glibberflut"], ["geisterpfad", "Geisterpfad"], ["fallklappen", "Fallklappen"], ["windkanal", "Windkanal"], ["kletterwand", "Kletterwand"], ["standhaft", "Standhaft"]] as const) test(`${name} mit sechs Figuren: Strecke und Figuren stehen, Zeichenaufwand begrenzt`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const six = ["rig_max", "rig_sonnenschmied", "lab_goldie_forge", "lab_max_forge", "lab_kroesus", "lab_schmidt_forge"] as const;
  const session = await onlineSession(page, false, [...six], false, "free-minigame", { miniId }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    for (const other of session.ids.slice(1)) await session.action({ type: "ready" }, other);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect.poll(async () => Object.keys(JSON.parse(await world.getAttribute("data-figures") ?? "{}")).length, { timeout: 20000 }).toBe(6);
    await expect.poll(async () => Number(await world.getAttribute("data-draw-calls")), { timeout: 5000 }).toBeGreaterThan(20);
    const calls = Number(await world.getAttribute("data-draw-calls")), triangles = Number(await world.getAttribute("data-triangles"));
    console.log(`${name}, six figures:`, { calls, triangles });
    expect(calls).toBeLessThan(300);
    await page.screenshot({ path: testInfo.outputPath(`${miniId}-six.png`) });
    for (const other of session.ids.slice(1)) await session.action({ type: "finish" }, other);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

test("Hindernis-Parcours ohne WebGL: die 2D-Draufsicht übernimmt, das Spiel läuft bis zum Ergebnis", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (original as (...a: unknown[]) => RenderingContext | null).call(this, kind, ...rest);
    } as typeof original;
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "kreiselkurs" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-canvas")).toBeVisible();
    await expect(page.locator(".match-world")).toHaveCount(0);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

test("Testmodus (?messung): Messfeld mit FPS, Netz und Kamera-Reglern, Werte bleiben auf dem Gerät", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gsg-messung", "1"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "kreiselkurs" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const panel = page.getByRole("complementary", { name: "Messwerte für den Gerätetest" });
    await expect(panel).toBeVisible();
    await expect.poll(async () => Number((await panel.getByRole("button", { name: /^Messung/ }).textContent())!.match(/(\d+) FPS/)?.[1] ?? 0), { timeout: 5000 }).toBeGreaterThan(0);
    await expect(panel.getByText(/Netz: \d+ ms/)).toBeVisible();
    const distance = panel.getByRole("slider").first();
    await distance.fill("1.3");
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("gsg-messung-kamera-kreiselkurs") ?? "{}").camDistK)).toBe(1.3);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
  } finally { session.close(); }
});

test("Hindernis-Parcours: wer raus ist, schaut zu und wechselt die gezeigte Person", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, ["rig_max", "rig_sonnenschmied", "lab_goldie_forge"], false, "free-minigame", { miniId: "kreiselkurs" }, ["Anna", "Ben", "Clara"], true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    for (const other of session.ids.slice(1)) await session.action({ type: "ready" }, other);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-watch", session.ids[0], { timeout: 20000 });
    // Keep the others "racing": they send neutral input; this device gives up.
    await session.action({ type: "finish" }, session.ids[0]);
    const next = page.getByRole("button", { name: "Nächste Person zeigen" });
    await expect(next).toBeVisible();
    await expect.poll(() => world.getAttribute("data-watch")).not.toBe(session.ids[0]);
    const first = await world.getAttribute("data-watch");
    expect([session.ids[1], session.ids[2]]).toContain(first);
    await next.tap();
    await expect.poll(() => world.getAttribute("data-watch")).not.toBe(first);
    await page.screenshot({ path: testInfo.outputPath("parcours-watch.png") });
  } finally { session.close(); }
});

test("Tower Tumble – Survival: keine Ziellinie, drei Leben in der Anzeige, Pfeile schieben", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "towersurvival" }, undefined, true);
  try {
    await expect(page.getByRole("heading", { name: "Tower Tumble – Survival", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-hud p[role=status]")).toContainText("3 von 3 Leben");
    const tower = async () => ((await session.state()).partyGame!.mini!.match as MatchState<TowerGame>).game.towers[session.ids[0]];
    await expect.poll(async () => Boolean((await tower()).piece), { timeout: 3000 }).toBe(true);
    const before = (await tower()).piece!.tx;
    await page.getByRole("button", { name: "Rechts", exact: true }).tap();
    await expect.poll(async () => (await tower()).piece?.tx ?? before).toBeGreaterThan(before);
    await page.screenshot({ path: testInfo.outputPath("tower-survival.png") });
  } finally { session.close(); }
});

test("Neon Racer: Gas fährt, Lenkrad lenkt, Bremse hält, Item-Knopf ohne Item gesperrt", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "racer" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<RacerGame>;
    const car = async () => (await match()).game.cars[session.ids[0]];
    const input = async () => (await match()).players.find(p => p.id === session.ids[0])!.input;
    await expect(page.getByRole("button", { name: "Kein Item", exact: true })).toBeDisabled();
    const start = (await car()).prog;
    const gas = (await page.getByRole("button", { name: "Gas", exact: true }).boundingBox())!;
    await page.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2); await page.mouse.down();
    await expect.poll(async () => (await car()).prog - start, { timeout: 4000 }).toBeGreaterThan(4);
    await page.screenshot({ path: testInfo.outputPath("racer-gas.png") });
    await page.mouse.up();
    await expect.poll(async () => (await input()).ha).toBe(false);
    // Lenkrad: oben anfassen und nach rechts drehen.
    const wheel = (await page.getByRole("slider", { name: "Lenkrad" }).boundingBox())!, cx = wheel.x + wheel.width / 2, cy = wheel.y + wheel.height / 2;
    await page.mouse.move(cx, cy - wheel.height * .4); await page.mouse.down();
    await page.mouse.move(cx + wheel.width * .4, cy, { steps: 6 });
    await expect.poll(async () => (await input()).x).toBeGreaterThan(.5);
    await page.mouse.up();
    await expect.poll(async () => (await input()).x).toBe(0);
    const brake = page.getByRole("button", { name: "Bremse", exact: true }), box = (await brake.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await expect.poll(async () => (await input()).hb).toBe(true);
    await page.mouse.up();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Neon Racer – Kippen: im Hochformat gedrehtes Querformat, Kippen lenkt, ohne Sensor Pfeiltasten", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "racertilt" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    // The app is locked to portrait: the game itself turns and fills the screen sideways.
    const game = page.locator(".match-game--racertilt");
    expect(await game.evaluate(e => getComputedStyle(e).transform)).not.toBe("none");
    const box = (await game.boundingBox())!, viewport = page.viewportSize()!;
    expect(Math.abs(box.width - viewport.width)).toBeLessThan(2); expect(Math.abs(box.height - viewport.height)).toBeLessThan(2);
    const canvas = await page.locator(".match-canvas").evaluate(e => [e.clientWidth, e.clientHeight]);
    expect(canvas[0]).toBeGreaterThan(canvas[1]);
    const input = async () => ((await session.state()).partyGame!.mini!.match as MatchState<RacerGame>).players.find(p => p.id === session.ids[0])!.input;
    // Gas with the right thumb (bottom of the turned screen).
    const gas = (await page.getByRole("button", { name: "Gas", exact: true }).boundingBox())!;
    await page.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2); await page.mouse.down();
    await expect.poll(async () => (await input()).ha).toBe(true);
    await page.mouse.up();
    // Sensor: the first sample is the rest position; turning the phone clockwise steers right.
    await page.getByRole("button", { name: "Bewegungssteuerung starten", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Lenkrad ausrichten", exact: true })).toBeVisible();
    // Held sideways with the top edge left (as the turned game asks): gamma −90, beta is the turn.
    const sample = (beta: number) => page.evaluate(b => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: b, gamma: -90 })), beta);
    await sample(0); await page.waitForTimeout(100); await sample(20);
    await expect.poll(async () => (await input()).x).toBeGreaterThan(.5);
    await sample(-20);
    await expect.poll(async () => (await input()).x).toBeLessThan(-.5);
    await page.screenshot({ path: testInfo.outputPath("racer-tilt-turned.png") });
    // A phone that does rotate: no extra turn, same controls.
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await game.evaluate(e => getComputedStyle(e).transform)).toBe("none");
    // Without a sensor signal (fresh start, no events): arrow buttons appear.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.getByRole("button", { name: "Bewegungssteuerung starten", exact: true }).tap();
    const right = page.getByRole("button", { name: "Rechts lenken", exact: true });
    await expect(right).toBeVisible({ timeout: 6000 });
    const rb = (await right.boundingBox())!;
    await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2); await page.mouse.down();
    await expect.poll(async () => (await input()).x).toBe(1);
    await page.mouse.up();
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Schneeballschlacht-Übungsrunde: Kamera startet hinter der Figur mit Blick zur Mitte, Gegner in Sicht wird markiert", async ({ page }, testInfo) => {
  test.setTimeout(180000);
  // Alone against a bot: the host starts the practice round in the web view.
  await botRoomMini(page, "snowball", true);
  await page.getByRole("button", { name: "Übungsrunde für alle starten", exact: true }).tap();
  const world = page.locator(".match-world");
  await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 20000 });
  // Start in the corner, facing the centre: the camera looks the same way (not at the arena wall).
  await expect.poll(async () => Number(await world.getAttribute("data-yaw"))).toBeCloseTo(Math.atan2(1, -1), 1); // headingOf(fx, fy) for the facing (1, 1)
  await page.screenshot({ path: testInfo.outputPath("snow-practice-start.png") });
  // Against the idle figure the bot is in range from about 5 s but only in the narrow cone of the starting view
  // (±11°) shortly before its third hit ends the round. So the figure aims around with the real aim pad (the cone
  // then follows the aim) until the opponent is marked; a decided round is followed by another one from the host.
  const again = page.getByRole("button", { name: "Noch eine Übungsrunde starten", exact: true }), pad = page.getByRole("group", { name: "Zielen und werfen" });
  const lock = async () => await world.getAttribute("data-lock").catch(() => null) ?? "";
  let center: { x: number; y: number } | undefined, angle = 0;
  await expect.poll(async () => {
    if (await again.count()) { if (center) { await page.mouse.up(); center = undefined; } await again.tap(); return ""; }
    if (await lock()) return lock();
    if (!center) {
      if (await page.locator(".match-countdown").count() || !await pad.count()) return "";
      const box = (await pad.boundingBox())!; center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(center.x, center.y); await page.mouse.down();
    }
    angle += .3; await page.mouse.move(center.x + Math.cos(angle) * 55, center.y + Math.sin(angle) * 55);
    return lock();
  }, { timeout: 90000, intervals: [50] }).not.toBe("");
  await page.screenshot({ path: testInfo.outputPath("snow-practice-lock.png") });
  if (center) await page.mouse.up();
});

test("Super Schulterkampf – Web: im Hochformat quer gedreht, Stick nach rechts läuft rechts, Angriff und Sprung zählen", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "schulterkampf" });
  try {
    await page.getByRole("group", { name: "Variante" }).getByRole("button", { name: /Web/ }).tap();
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const game = page.locator(".match-game--schulterkampf");
    await expect(game).toBeVisible();
    // Portrait turns the game by 90°: laid out in landscape, its width runs down the screen.
    const view = page.viewportSize()!;
    expect(await game.evaluate(el => [el.offsetWidth, el.offsetHeight])).toEqual([view.height, view.width]);
    expect(await game.evaluate(el => new DOMMatrixReadOnly(getComputedStyle(el).transform).b)).toBeCloseTo(1);
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<FightGame>;
    const own = async () => (await match()).players.find(p => p.id === session.ids[0])!;
    // Right in the turned game is down on the screen.
    const stick = (await page.getByRole("group", { name: "Joystick" }).boundingBox())!;
    const world = game.locator(".match-world");
    await expect(world).toHaveAttribute("data-fight-clip", "fightIdle", { timeout: 15000 });
    // The rotated stick points down on a swipe to the left of the phone screen.
    const cdp = await page.context().newCDPSession(page);
    for (const [direction, button, clip] of [[1, "Block", "blockLow"], [-1, "Angriff", "uppercut"]] as const) {
      const area = (await game.getByRole("button", { name: button, exact: true }).boundingBox())!;
      const origin = { id: 1, x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 };
      const held = { ...origin, x: origin.x - direction * 38 };
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [origin] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [held] });
      await expect.poll(async () => (await own()).input.y * direction, { timeout: 3000 }).toBeGreaterThan(.6);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [held, { id: 2, x: area.x + area.width / 2, y: area.y + area.height / 2 }] });
      await expect(world).toHaveAttribute("data-fight-clip", clip);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.screenshot({ path: testInfo.outputPath(`schulterkampf-${clip}.png`) });
      await expect(world).toHaveAttribute("data-fight-clip", "fightIdle");
    }
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2); await page.mouse.down();
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2 + 45, { steps: 3 });
    await expect.poll(async () => (await own()).input.x, { timeout: 3000 }).toBeGreaterThan(.7);
    expect(Math.abs((await own()).input.y)).toBeLessThan(.3);
    await page.mouse.up();
    const before = await own();
    await page.getByRole("button", { name: "Angriff", exact: true }).tap();
    await expect.poll(async () => (await own()).usedA, { timeout: 3000 }).toBeGreaterThan(before.usedA);
    await page.getByRole("button", { name: "Sprung", exact: true }).tap();
    await expect.poll(async () => (await own()).usedN, { timeout: 3000 }).toBeGreaterThan(before.usedN);
    await page.screenshot({ path: testInfo.outputPath("schulterkampf-web.png") });
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally { session.close(); }
});


test("Golden Kombat: quer gedreht, Fraktion der Figur, Stick, Angriff, Block halten und Kombo-Liste", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  // The web view with its own controls (the last argument); Unity is covered in unity-match.spec.ts.
  const session = await onlineSession(page, false, undefined, false, "golden-kombat", undefined, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const game = page.locator(".match-game--goldenkombat");
    await expect(game).toBeVisible();
    const view = page.viewportSize()!;
    expect(await game.evaluate(el => [el.offsetWidth, el.offsetHeight])).toEqual([view.height, view.width]);
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<KombatGame>;
    const own = async () => (await match()).players.find(p => p.id === session.ids[0])!;
    const fighter = async () => (await match()).game.players[session.ids[0]];
    // Jede Figur gehört fest zu einer Fraktion: Es geht ohne Fraktionswahl in den Kampf.
    expect((await fighter()).faction).toBe("garde");
    await expect(page.getByRole("button", { name: /^Schattenklan/ })).toHaveCount(0);
    await expect.poll(async () => (await match()).game.phase, { timeout: 10000 }).toBe("fight");
    // Rechts im gedrehten Spiel ist auf dem Bildschirm unten.
    const stick = (await page.getByRole("group", { name: "Joystick" }).boundingBox())!;
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2); await page.mouse.down();
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2 + 45, { steps: 3 });
    await expect.poll(async () => (await own()).input.x, { timeout: 3000 }).toBeGreaterThan(.7);
    await page.mouse.up();
    const before = await own();
    await page.getByRole("button", { name: "Angriff", exact: true }).tap();
    await expect.poll(async () => (await own()).usedA, { timeout: 3000 }).toBeGreaterThan(before.usedA);
    // Block wirkt, solange der Finger liegt.
    const block = (await page.getByRole("button", { name: "Block", exact: true }).boundingBox())!;
    await page.mouse.move(block.x + block.width / 2, block.y + block.height / 2); await page.mouse.down();
    await expect.poll(async () => (await own()).input.ha, { timeout: 3000 }).toBe(true);
    await page.mouse.up();
    await expect.poll(async () => (await own()).input.ha, { timeout: 3000 }).toBe(false);
    await expect(page.getByRole("button", { name: "Ulti", exact: true })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath("golden-kombat-kampf.png") });
    await page.getByRole("button", { name: "Kombos", exact: true }).tap();
    const list = page.getByRole("region", { name: "Kombos der Goldene Garde" });
    await expect(list).toContainText("Goldkette");
    // The three kinds of attack stand apart from each other.
    await expect(list.getByRole("heading", { level: 4 })).toHaveText(["Kombos", "Spezialangriffe", "Ulti", "Fatality", "Allgemein"]);
    await page.screenshot({ path: testInfo.outputPath("golden-kombat-web.png") });
    await page.getByRole("button", { name: "Schließen", exact: true }).tap();
    await session.action({ type: "finish" }, session.ids[1]);
    // Ein Einzelkampf ohne Einsätze: Ergebnis wie beim freien Minispiel, kein Punktepodest.
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
    await expect(page.getByText("Kampf gewonnen!")).toBeVisible();
    await expect(page.locator(".gs-podium")).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Golden Kombat im Web: der eigene Schlag beginnt vor der Antwort des Raums", async ({ page }) => {
  // A quarter of a second each way: the room answers a tap after more than 500 ms.
  const WAY = 250;
  await page.routeWebSocket(/socket\.io/, ws => {
    const server = ws.connectToServer();
    ws.onMessage(m => { setTimeout(() => server.send(m), WAY); });
    server.onMessage(m => { setTimeout(() => ws.send(m), WAY); });
  });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  // Fixed factions: straight into the fight.
  const session = await onlineSession(page, false, ["rig_sonnenschmied", "lab_goldie_forge"], false, "golden-kombat", undefined, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-fight-clip", "fightIdle", { timeout: 20000 });
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<KombatGame>;
    await expect.poll(async () => (await match()).game.phase, { timeout: 15000 }).toBe("fight");
    const attack = page.getByRole("button", { name: "Angriff", exact: true });
    await expect(attack).toBeEnabled();
    await expect(world).toHaveAttribute("data-fight-clip", "fightIdle");
    // Measured on the page, from the touch to the first frame with another clip.
    const answer = world.evaluate(el => new Promise<number>(resolve => {
      let from = 0;
      addEventListener("pointerdown", () => { from = performance.now(); }, { once: true, capture: true });
      const look = () => { if (from && (el as HTMLElement).dataset.fightClip !== "fightIdle") resolve(performance.now() - from); else requestAnimationFrame(look); };
      look();
    }));
    await attack.tap();
    expect(await answer).toBeLessThan(2 * WAY - 50);
    await expect.poll(async () => (await match()).players.find(p => p.id === session.ids[0])!.usedA).toBe(1);
    // Then both agree again.
    await expect(world).toHaveAttribute("data-fight-clip", "fightIdle");
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

for (const motion of ["no-preference", "reduce"] as const) test(`Schneeballschlacht 3D (${motion}): Zielen zeigt die Wurflinie, Loslassen wirft, Antippen formt und wirft`, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: motion });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "snowball" }, undefined, true);
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-webgl", "ready", { timeout: 20000 });
    await expect(world).toHaveAttribute("data-camera", "chase");
    const chosen = Object.fromEntries((await session.state()).partyGame!.players.map(p => [p.id, p.characterId]));
    await expect.poll(async () => JSON.parse(await world.getAttribute("data-figures") ?? "{}")).toEqual(chosen);
    const me = async () => ((await session.state()).partyGame!.mini!.match as MatchState<SnowGame>).game.players[session.ids[0]];
    expect((await me()).balls).toBe(1);
    const pad = (await page.getByRole("group", { name: "Zielen und werfen" }).boundingBox())!;
    await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await page.mouse.down();
    await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2 - 60, { steps: 4 });
    await expect(world).toHaveAttribute("data-aim", "on");
    await page.screenshot({ path: testInfo.outputPath(`snow-aim-${motion}.png`) });
    await page.mouse.up();
    await expect.poll(async () => (await me()).balls).toBe(0);
    await expect(page.locator(".tank-aim-hint")).toContainText("formen");
    // Formen: einmal antippen und stillstehen – füllt bis zu zwei Bälle ohne Halten.
    await page.getByRole("button", { name: "Formen", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Formt …", exact: true })).toBeVisible();
    await expect.poll(async () => (await me()).balls, { timeout: 6000 }).toBe(2);
    await page.screenshot({ path: testInfo.outputPath(`snow-formed-${motion}.png`) });
    // Kurz antippen wirft ohne Ziehen (auf den Nächsten in Sicht, sonst in Blickrichtung).
    await page.getByRole("group", { name: "Zielen und werfen" }).tap();
    await expect.poll(async () => (await me()).balls).toBe(1);
    expect(Number(await world.getAttribute("data-draw-calls") ?? 0)).toBeLessThan(400);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});
